/**
 * Well-Architected IQ report and backlog (W4-DESIGN.md section 8), on the Advisory API behind the Cognito JWT
 * authorizer and the accelerator access check:
 *   POST /api/well-architected-iq/report?format=pdf|csv|sow&view=client|consultant
 * (sow: the statement of work draft as a PDF, consultant only.)
 * The body is the assessment the page holds (set-up and answers, as for /api/evaluate/well-architected-iq) plus
 * `report: { client, clientLogo?, preparedBy?, reviewedBy?, pilot? }`; the client edition needs both names (409 names_required). Assessments are not stored (W2 decision D7), so the server scores the answers again,
 * dated today, builds the report from that result, runs the report checks and returns the file. The client edition is
 * refused (409) until every asked question is answered and every override has a reason, and (409 not_released) until
 * counsel has approved the notices, the delivery library is released and, in workshop mode, every critical or high
 * finding has technical execution (W4c J8, J9). report.pilot, ticked by the consultant, gives an internal-pilot edition
 * marked "not for issue" instead. A report or backlog that fails a check is not issued (422).
 */
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { randomUUID } from 'node:crypto';
import { corsHeaders } from '../_shared/http';
import { withAcceleratorAccess } from '../_shared/access';
import { connectorKeysFor } from '../_shared/waiq-connector-keys';
import { evaluateWellArchitectedIq, parseWellArchitectedIqInput, LIMITS } from '../../../packages/engine-core/src/accelerators/well-architected-iq';
import { PILOT_MARK, clientIssueBlockers, wellArchitectedIqBacklog, wellArchitectedIqReport, wellArchitectedIqSow } from '../../../packages/engine-core/src/accelerators/well-architected-iq/report';
import { checkWellArchitectedIqBacklog, checkWellArchitectedIqReport, checkWellArchitectedIqSow } from '../../../packages/engine-core/src/report-checks/accelerators';
import { failureMessage } from '../../../packages/engine-core/src/report-checks';
import { renderPdf } from '../../../packages/engine-core/src/report/pdf';
import { toCsv } from '../../../packages/engine-core/src/report/csv';

const FORMATS = new Set(['pdf', 'csv', 'sow']);
/** A PNG or JPEG logo as a data URL, up to about 100 KB, as FinOps IQ accepts. */
const LOGO = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;
export const REPORT_LIMITS = { clientName: 200, personName: 120, logoChars: 150_000 } as const;
const CONTROL = /[\u0000-\u001F\u007F]/g;

/** The file name; an internal-pilot copy says so in its name too (W4c re-check R5). */
const fileName = (client: string, date: string, view: string, ext: string, kind: string, pilot = false) =>
  `well-architected-iq-${kind}-${client.normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).toLowerCase() || 'assessment'}-${date}${view === 'client' ? '-client' : ''}${pilot ? '-internal-pilot' : ''}.${ext}`;

const consultantEmail = (event: APIGatewayProxyEventV2): string | undefined => {
  const claims = (event.requestContext as any)?.authorizer?.jwt?.claims;
  return typeof claims?.email === 'string' ? claims.email : undefined;
};

const serve = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const requestId = event.requestContext?.requestId || randomUUID();
  const headers = { ...corsHeaders(event, 'OPTIONS,POST', 'X-Request-Id'), 'X-Request-Id': requestId, 'Access-Control-Expose-Headers': 'Content-Disposition,X-Request-Id,X-Report-Checks' };
  const respond = (statusCode: number, body: Record<string, unknown>): APIGatewayProxyResultV2 => ({ statusCode, headers, body: JSON.stringify({ ...body, requestId }) });
  const method = event.requestContext?.http?.method || (event as any).httpMethod;
  if (method === 'OPTIONS') return respond(200, {});
  if (method !== 'POST') return respond(405, { ok: false, error: 'method_not_allowed' });

  const q = event.queryStringParameters ?? {};
  const format = q.format || 'pdf';
  const view = q.view === 'client' ? 'client' : 'consultant';
  if (!FORMATS.has(format)) return respond(400, { ok: false, error: 'format: expected pdf, csv or sow' });
  if (format === 'sow' && view === 'client') return respond(400, { ok: false, error: 'The statement of work draft is for the consultant only.' });
  try {
    const raw = event.body ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf-8') : event.body) : '';
    if (Buffer.byteLength(raw, 'utf-8') > LIMITS.bodyBytes + REPORT_LIMITS.logoChars + 1_000) return respond(413, { ok: false, error: 'Assessment payload is too large.' });
    let body: any;
    try { body = raw ? JSON.parse(raw) : {}; } catch { return respond(400, { ok: false, error: 'Request body is not valid JSON.' }); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return respond(400, { ok: false, error: 'Request body must be an object.' });

    const { report = {}, ...assessment } = body;
    const client = typeof report.client === 'string' ? report.client.replace(CONTROL, ' ').trim() : '';
    if (!client || client.length > REPORT_LIMITS.clientName) return respond(400, { ok: false, error: `report.client: the client name is required, up to ${REPORT_LIMITS.clientName} characters` });
    const logo = report.clientLogo;
    if (logo !== undefined && logo !== null && logo !== '' && (typeof logo !== 'string' || logo.length > REPORT_LIMITS.logoChars || !LOGO.test(logo)))
      return respond(400, { ok: false, error: 'report.clientLogo: expected a PNG or JPEG image up to about 100 KB' });

    // The named preparer and reviewer (W4c re-check M3): optional strings, required for the client edition.
    const person = (v: unknown) => (typeof v === 'string' ? v.replace(CONTROL, ' ').trim() : '');
    const preparedBy = person(report.preparedBy), reviewedBy = person(report.reviewedBy);
    if (preparedBy.length > REPORT_LIMITS.personName || reviewedBy.length > REPORT_LIMITS.personName)
      return respond(400, { ok: false, error: `report.preparedBy and report.reviewedBy: up to ${REPORT_LIMITS.personName} characters` });

    const assessmentJson = JSON.stringify(assessment);
    // A bundle from LTM's live connector is checked against the connector's public key (W6a).
    let connectorKeys;
    try { connectorKeys = await connectorKeysFor(assessment); }
    catch (err: any) {
      console.error('[WellArchitectedIqReport] connector key unavailable', { requestId, error: err?.name });
      return respond(503, { ok: false, error: 'signature_check_unavailable', message: "The live scan's signature could not be checked. Please try again." });
    }
    const parsed = parseWellArchitectedIqInput({ ...assessment, assessedOn: new Date().toISOString().slice(0, 10) }, { bodyBytes: Buffer.byteLength(assessmentJson, 'utf-8'), connectorKeys });
    if (!parsed.ok) return respond(400, { ok: false, error: 'Invalid assessment payload.', details: parsed.errors.slice(0, 20) });
    const result = evaluateWellArchitectedIq(parsed.value);
    if (view === 'client' && !result.readyForClient)
      return respond(409, { ok: false, error: 'complete_before_issue', message: 'Complete every asked question, and give a reason for every override, before producing the client edition.', details: result.clientBlockers });

    const pilot = report.pilot === true;
    const blockers = clientIssueBlockers(result);
    if (view === 'client' && blockers.length && !pilot)
      return respond(409, { ok: false, error: 'not_released', message: 'The client edition is not yet released. Tick "Internal pilot" for an edition marked not for issue.', details: blockers });

    if (view === 'client' && (!preparedBy || !reviewedBy))
      return respond(409, { ok: false, error: 'names_required', message: 'Add "Prepared by" and "Reviewed by" before producing the client edition.' });

    const date = result.assessedOn;
    const pilotCopy = view === 'client' && pilot && blockers.length > 0;
    if (format === 'csv') {
      const backlog = wellArchitectedIqBacklog(result, view, { pilot });
      const checkedCsv = checkWellArchitectedIqBacklog(backlog, view, date, { pilot: pilotCopy });
      if (checkedCsv.status === 'fail') {
        console.error('[WellArchitectedIqReport] backlog checks failed', { requestId, view, failures: checkedCsv.failures });
        return respond(422, { ok: false, error: 'report_checks_failed', message: failureMessage(checkedCsv), failures: checkedCsv.failures });
      }
      return {
        statusCode: 200,
        headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${fileName(client, date, view, 'csv', 'backlog', pilotCopy)}"`, 'Cache-Control': 'no-store', 'X-Report-Checks': `pass ${checkedCsv.checks.join(' ')}` },
        body: toCsv(backlog)
      };
    }

    const email = consultantEmail(event);
    const opts = {
      client, dataProvidedBy: client,
      preparedBy: preparedBy || (view === 'consultant' && email ? `LTM consultant (${email})` : 'LTM'),
      ...(reviewedBy ? { reviewedBy } : {}),
      ...(logo ? { clientLogo: logo } : {})
    };
    const doc = format === 'sow' ? wellArchitectedIqSow(result, opts) : wellArchitectedIqReport(result, { ...opts, view, pilot });
    // Report checks (REPORT-VALIDATION.md): a report that fails any check is not issued.
    const checked = format === 'sow' ? checkWellArchitectedIqSow(doc, result, date) : checkWellArchitectedIqReport(doc, result, view, date);
    if (checked.status === 'fail') {
      console.error('[WellArchitectedIqReport] report checks failed', { requestId, view, failures: checked.failures });
      return respond(422, { ok: false, error: 'report_checks_failed', message: failureMessage(checked), failures: checked.failures });
    }
    const pdf = await renderPdf(doc, pilotCopy && format !== 'sow' ? { mark: PILOT_MARK } : {});
    return {
      statusCode: 200,
      headers: { ...headers, 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${fileName(client, date, view, 'pdf', format === 'sow' ? 'sow-draft' : 'report', pilotCopy && format !== 'sow')}"`, 'Cache-Control': 'no-store', 'X-Report-Checks': `pass ${checked.checks.join(' ')}` },
      body: pdf.toString('base64'),
      isBase64Encoded: true
    };
  } catch (error: any) {
    console.error('[WellArchitectedIqReport]', { requestId, error });
    return respond(500, { ok: false, error: 'internal_report_error', message: 'The report could not be produced. Please try again.' });
  }
};

// Only callers with access to the accelerator reach the handler (amplify/functions/_shared/access.ts).
export const handler = withAcceleratorAccess('well-architected-iq', serve);
