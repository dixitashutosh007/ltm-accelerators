/**
 * Cost IQ report and backlog (CQ5), on the Advisory API behind the Cognito JWT authorizer and the accelerator access
 * check, as the FinOps IQ and Sovereign IQ report services:
 *   GET /api/cost-iq/report?assessmentId=...&format=pdf     the report PDF
 *                          &format=csv                      the backlog CSV
 *                          &format=brief                    the two-page CIO brief (PDF, always client edition)
 *                          &view=client                     client edition
 *                          &revision=N                      an earlier calculation revision (default: the current one)
 * Only a completed assessment has a report. Phase 2, increment 1 (D2, D3): it is built from the result stored at completion
 * and the calculation the server stored with it (calculation.ts): the money, evidence gates, feasibility, ownership, FinOps
 * IQ summary, sizing parameters and versions as calculated then, never recomputed with today's rules. A completed
 * assessment with no calculation, or one that fails verification, has no report until a consultant records one; nothing
 * falls back to the current rules. Read-only.
 *
 * WP3 (blueprint §5.2 rows 21 to 23; OD-3, D-4): staff only (_shared/cost-iq-access.ts: a consultant is in the Consultant
 * group or granted Cost IQ in Access Control, 15 Dec 2026). The consultant edition goes to a Consultant on
 * their own assessment, or an Admin + Consultant on any. The client edition, CIO brief and CSV go to the owner, or to an
 * Admin + Consultant on another's assessment; an Admin-only user gets none of another user's documents (oversight is
 * through the Tier A and B views). A deleted assessment has no documents (410).
 *
 * Sales Preview condition 3 (owner decision, 14 Dec 2026): the client edition, the CIO brief and the client CSV are refused
 * (403 client_edition_pending_counsel_review) until the deployment sets COST_IQ_CLIENT_EDITIONS=enabled after counsel
 * review (_shared/cost-iq-client-editions.ts). The consultant edition, PDF and CSV, is unchanged.
 */
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { randomUUID } from 'node:crypto';
import { corsHeaders } from '../_shared/http';
import { canClientDocuments, canConsultantEdition, canRead, costIqIdentity, isStaff, withCostIqStaff } from '../_shared/cost-iq-access';
import { checkCostIqReport } from '../../../packages/engine-core/src/report-checks/accelerators';
import { failureMessage } from '../../../packages/engine-core/src/report-checks';
import { costIqBacklog, costIqBrief, costIqReport } from '../../../packages/engine-core/src/accelerators/cost-iq/report';
import { calculationFor, reportInputFromCalculation } from '../../../packages/engine-core/src/accelerators/cost-iq/calculation';
import { scopeCounts } from '../../../packages/engine-core/src/accelerators/cost-iq/evaluate.cjs';
import { costIqRelease } from '../_shared/cost-iq-release';
import { CLIENT_EDITION_REFUSAL, clientEditionsEnabled } from '../_shared/cost-iq-client-editions';
import { renderPdf } from '../../../packages/engine-core/src/report/pdf';
import { toCsv } from '../../../packages/engine-core/src/report/csv';
import { appSyncStore, type CostIqAssessmentStore } from '../manage-cost-assessment/store';

const FORMATS = new Set(['pdf', 'csv', 'brief']);

const fileName = (client: string, date: string, view: string, ext: string, kind = '') =>
  `cost-iq-${kind}${client.normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).toLowerCase() || 'assessment'}-${date}${view === 'client' ? '-client' : ''}.${ext}`;

const parse = <T>(json: string | null | undefined, fallback: T): T => { try { return json ? (JSON.parse(json) as T) : fallback; } catch { return fallback; } };

export function createHandler(store: CostIqAssessmentStore, now: () => Date = () => new Date()) {
  return async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
    const requestId = event.requestContext?.requestId || randomUUID();
    const headers = { ...corsHeaders(event, 'OPTIONS,GET', 'X-Request-Id'), 'X-Request-Id': requestId, 'Access-Control-Expose-Headers': 'Content-Disposition,X-Request-Id,X-Cost-Iq-Calculation' };
    const respond = (statusCode: number, body: Record<string, unknown>): APIGatewayProxyResultV2 => ({ statusCode, headers, body: JSON.stringify({ ...body, requestId }) });
    const method = event.requestContext?.http?.method || 'GET';
    if (method === 'OPTIONS') return respond(200, {});
    const who = costIqIdentity(event);
    if (!who) return respond(403, { ok: false, error: 'forbidden' });
    if (!isStaff(who)) return respond(403, { ok: false, error: 'cost_iq_staff_required', message: 'Cost IQ is for LTM consultants and administrators.' });
    // D4: the report renderer is part of the release; a draft serves permitted callers only.
    const gate = costIqRelease(event);
    if (!gate.ok) return respond(gate.status, { ok: false, error: gate.error, message: gate.message });
    if (method !== 'GET') return respond(405, { ok: false, error: 'method_not_allowed' });

    const q = event.queryStringParameters ?? {};
    const format = q.format || 'pdf';
    // The consultant edition (statement-of-work draft, consultant notes, internal IDs) goes to consultants only (M8, WP3);
    // without a view, each caller gets the edition for their role.
    if (q.view === 'consultant' && !who.consultant && format !== 'brief') return respond(403, { ok: false, error: 'consultant_role_required', message: 'The consultant edition is for LTM consultants. Download the client edition instead.' });
    if (!q.assessmentId) return respond(400, { ok: false, error: 'assessmentId is required' });
    if (!FORMATS.has(format)) return respond(400, { ok: false, error: 'format: expected pdf, brief or csv' });
    if (q.revision !== undefined && !/^[1-9]\d{0,3}$/.test(q.revision)) return respond(400, { ok: false, error: 'revision: expected a calculation revision number' });
    try {
      const item = await store.get(q.assessmentId);
      if (!item) return respond(404, { ok: false, error: 'assessment_not_found' });
      // L-1: an assessment the caller may not read answers as one that does not exist.
      if (!canRead(who, item)) return respond(404, { ok: false, error: 'assessment_not_found' });
      if (item.deletedAt) return respond(410, { ok: false, error: 'assessment_deleted', message: 'This assessment has been deleted, so it has no report.' });
      // D-4: an Admin-only user oversees another user's assessment through the Tier A and B views, not its documents.
      if (!canClientDocuments(who, item)) return respond(403, { ok: false, error: 'report_access_denied', message: 'Reports of another user\'s assessment are for consultants who are also administrators.' });
      const view = q.view === 'client' || format === 'brief' || !canConsultantEdition(who, item) ? 'client' : 'consultant';
      if (q.view === 'consultant' && format !== 'brief' && view !== 'consultant') return respond(403, { ok: false, error: 'consultant_role_required', message: 'The consultant edition is for LTM consultants. Download the client edition instead.' });
      // Sales Preview condition 3 (14 Dec 2026): client documents wait for counsel review. Checked after the access checks
      // above, so a caller who may not see the assessment still gets 404 or 403 for that reason, not this one.
      if ((format === 'brief' || view === 'client') && !clientEditionsEnabled()) {
        console.warn('[CostIqReport] client edition refused pending counsel review', { requestId, assessmentId: q.assessmentId, format });
        return respond(403, { ok: false, ...CLIENT_EDITION_REFUSAL });
      }
      if (item.status !== 'completed' || !item.resultJson) return respond(409, { ok: false, error: 'assessment_not_completed', message: 'Complete the assessment to produce its report.' });

      // D2: the stored, verified calculation, or no report. Never the current rules in its place.
      const found = calculationFor(item, q.revision ? Number(q.revision) : null);
      if (!found.ok) {
        console.error('[CostIqReport] no usable calculation', { requestId, assessmentId: q.assessmentId, error: found.error, detail: found.detail });
        const message = found.error === 'calculation_missing'
          ? 'This assessment was completed before calculations were stored. A consultant must record its calculation before a report can be issued; it will be marked as recorded after completion.'
          : found.error === 'calculation_revision_not_found' ? 'That calculation revision does not exist for this assessment.'
            : 'The stored calculation for this assessment could not be verified, so no report is issued.';
        return respond(found.error === 'calculation_revision_not_found' ? 404 : 409, { ok: false, error: found.error, message });
      }
      const answers = parse<Record<string, unknown>>(item.answersJson, {});
      const selectedAreas = parse<string[]>(item.selectedAreasJson, []);
      const date = String(item.completedAt ?? now().toISOString()).slice(0, 10);
      const input = reportInputFromCalculation(item, found.calc, { scope: scopeCounts({ answers, scope: { selectedAreas }, methodologyVersion: item.methodologyVersion }), assessmentDate: date });
      const client = item.clientName || 'the organisation';
      if (format === 'csv') {
        return {
          statusCode: 200,
          headers: { ...headers, 'X-Cost-Iq-Calculation': String(found.calc.revision), 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${fileName(client, date, view, 'csv')}"`, 'Cache-Control': 'no-store' },
          body: toCsv(costIqBacklog(input, view))
        };
      }
      // The narrative goes in only when the engagement's AI switch is on and the stored one passed the grounding check.
      const stored2 = item.aiEnabled ? parse<any>(item.narrativeJson, null) : null;
      const narrative = stored2?.status === 'ok' ? { narrative: stored2.narrative, modelId: stored2.modelId, generatedAt: stored2.generatedAt } : null;
      // The CIO brief (B2) is a client document whoever asks for it, built from the same traced figures and checked the same way.
      const brief = format === 'brief';
      const edition = brief ? 'client' : view;
      const doc = brief
        ? costIqBrief(input, { client, preparedBy: 'LTM', dataProvidedBy: client, aiEnabled: !!item.aiEnabled })
        : costIqReport(input, { client, preparedBy: view === 'client' || !item.respondentEmail ? (view === 'client' ? 'LTM' : 'LTM consultant') : `LTM consultant (${item.respondentEmail})`, dataProvidedBy: client, view, aiEnabled: !!item.aiEnabled, narrative });
      // Layer 1 report checks (REPORT-VALIDATION.md): a report that fails any check is not issued.
      const checked = checkCostIqReport(doc, input, edition, now().toISOString().slice(0, 10), brief ? 'brief' : 'report');
      if (checked.status === 'fail') {
        console.error('[CostIqReport] report checks failed', { requestId, assessmentId: q.assessmentId, view: edition, format, failures: checked.failures });
        return respond(422, { ok: false, error: 'report_checks_failed', message: failureMessage(checked), failures: checked.failures });
      }
      const pdf = await renderPdf(doc);
      return {
        statusCode: 200,
        headers: { ...headers, 'X-Cost-Iq-Calculation': String(found.calc.revision), 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${fileName(client, date, edition, 'pdf', brief ? 'brief-' : '')}"`, 'Cache-Control': 'no-store', 'X-Report-Checks': `pass ${checked.checks.join(' ')}` },
        body: pdf.toString('base64'),
        isBase64Encoded: true
      };
    } catch (error: any) {
      console.error('[CostIqReport]', { requestId, error });
      return respond(500, { ok: false, error: 'internal_report_error', message: 'The report could not be produced. Please try again.' });
    }
  };
}

// WP3: only Cost IQ staff (Cognito Consultant or Admin group) reach the handler (_shared/cost-iq-access.ts).
export const handler = withCostIqStaff(createHandler(appSyncStore));
