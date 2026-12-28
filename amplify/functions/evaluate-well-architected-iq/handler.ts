import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { corsHeaders } from '../_shared/http';
import { clientView, evaluateWellArchitectedIq, parseWellArchitectedIqInput, LIMITS } from '../../../packages/engine-core/src/accelerators/well-architected-iq';
import { withAcceleratorAccess } from '../_shared/access';
import { connectorKeysFor } from '../_shared/waiq-connector-keys';

// Per-request CORS headers (origin allowlist). Lambda handles one request at a time, so this module-level value is safe.
let CORS_HEADERS: Record<string, string> = corsHeaders();

const reply = (statusCode: number, body: unknown): APIGatewayProxyResultV2 => ({ statusCode, headers: CORS_HEADERS, body: JSON.stringify(body) });

/**
 * POST /api/evaluate/well-architected-iq scores a Well-Architected IQ assessment (W2), dated today on the server.
 * ?view=client returns the client view (no rationales or document references), and is refused (409) while asked
 * questions are blank (calibration K2). Assessments are not stored here:
 * the page saves and loads them as files (W2 decision D7).
 */
const serve = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  CORS_HEADERS = corsHeaders(event, 'OPTIONS,POST');
  const method = event.requestContext?.http?.method || (event as any).httpMethod;
  if (method === 'OPTIONS') return { statusCode: 200, headers: CORS_HEADERS, body: '' };

  try {
    const raw = event.body ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf-8') : event.body) : '';
    const bytes = Buffer.byteLength(raw, 'utf-8');
    if (bytes > LIMITS.bodyBytes) return reply(413, { ok: false, error: 'Assessment payload is too large.' });
    let body: any = {};
    try {
      if (raw) body = JSON.parse(raw);
    } catch {
      return reply(400, { ok: false, error: 'Request body is not valid JSON.' });
    }
    // A bundle from LTM's live connector is checked against the connector's public key (W6a).
    let connectorKeys;
    try { connectorKeys = await connectorKeysFor(body); }
    catch (err: any) {
      console.error('[EvaluateWellArchitectedIq] connector key unavailable:', err?.name);
      return reply(503, { ok: false, error: 'signature_check_unavailable', message: "The live scan's signature could not be checked. Please try again." });
    }
    const parsed = parseWellArchitectedIqInput({ ...body, assessedOn: new Date().toISOString().slice(0, 10) }, { bodyBytes: bytes, connectorKeys });
    if (!parsed.ok) return reply(400, { ok: false, error: 'Invalid assessment payload.', details: parsed.errors.slice(0, 20) });
    const scored = evaluateWellArchitectedIq(parsed.value);
    if (event.queryStringParameters?.view !== 'client') return reply(200, { ok: true, data: scored });
    if (!scored.readyForClient) return reply(409, { ok: false, error: 'complete_before_issue', message: 'Complete every asked question before producing the client view.', details: scored.clientBlockers });
    return reply(200, { ok: true, data: clientView(scored) });
  } catch (error: any) {
    console.error('[EvaluateWellArchitectedIq] Error evaluating assessment:', error);
    // Details stay in the logs; internals are not returned to the browser.
    return reply(500, { ok: false, error: 'internal_evaluation_error', message: 'The assessment could not be scored. Please try again.' });
  }
};

// Only callers with access to the accelerator reach the handler (amplify/functions/_shared/access.ts).
export const handler = withAcceleratorAccess('well-architected-iq', serve);
