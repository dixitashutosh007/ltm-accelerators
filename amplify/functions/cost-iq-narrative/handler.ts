/**
 * Cost IQ AI narrative (CQ8; shared workstream WS-S1), on the Advisory API behind the Cognito JWT authorizer
 * and the accelerator access check:
 *   POST /api/cost-iq/narrative  { action: 'enable' | 'disable', assessmentId }       the per-engagement switch
 *   POST /api/cost-iq/narrative  { action: 'generate', assessmentId, focus? }          start writing the narrative (202)
 *   POST /api/cost-iq/narrative  { action: 'status' }                                   { serviceEnabled }: whether the service switch is on
 * The model call can outlast the API's 30-second limit, so 'generate' only records a pending state and starts the worker
 * function (cost-iq-narrative-worker) asynchronously; the page asks the assessment service until the stored state is
 * ok, rejected or error. A second 'generate' while one is pending (and under five minutes old) does not start another.
 * Off by default twice over: the service switch (AI_ENABLED) and the engagement switch, set by the consultant. While the
 * service switch is off, an engagement cannot be switched on (503 ai_service_off; owner decision of 16 Dec 2026), so the
 * report's data notice never says AI is used when nothing can be sent; switching off always works. The page reads 'status'
 * to show the controls only when the service is on (display only: every action is checked here). The
 * model sees the redacted, client-visible result only (narrative.ts); the client name is removed from the optional
 * focus. Output that fails the grounding check is retried once and otherwise rejected: no AI text is stored or shown.
 * Every call logs its input, focus and output with the model and the input hash (CloudWatch, retention per S10). The
 * engine result is never changed, so a completed assessment stays immutable.
 *
 * WP3 (I-2, OD-5, D-1): the switch and generation are consulting activities: the Consultant group and the caller's own
 * assessment only, never a deleted one (410). Each is recorded in the audit trail, in the same conditional write as the
 * change (the assessment's audit outbox, manage-cost-assessment/audit.ts).
 *
 * WP3 review (finding 5): each generation has its own token (narrativeGenerationId), set with the pending state and passed
 * to the worker. The worker records its outcome only while the assessment still holds that token (a conditional write).
 * Switching AI off, deleting the assessment and a newer generation clear or replace the token in their own audited write,
 * and a completed assessment never changes state, so a matching token means the generation is still the one wanted, on a
 * live, completed assessment with AI on. A worker overtaken by any of these exits without changing the assessment.
 */
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { randomUUID } from 'node:crypto';
import { expiresAt } from '../../../packages/engine-core/src/accelerators/finops-iq/v3/retention';
import { corsHeaders } from '../_shared/http';
import { parseBody } from '../_shared/resilience-data';
import { canChange, canRead, costIqIdentity, isStaff, withCostIqStaff } from '../_shared/cost-iq-access';
import { auditEvent, commitWithAudit, defaultAuditStore, AuditBacklogError, type CostIqAuditStore } from '../manage-cost-assessment/audit';
import { redact } from '../../../packages/engine-core/src/ai/grounding';
import { runNarrative, type NarrativeModel } from '../../../packages/engine-core/src/ai/narrative';
import { allowForCostBrief, costBrief, COST_LEXICON, COST_SYSTEM } from '../../../packages/engine-core/src/accelerators/cost-iq/narrative';
import type { CostIqResult } from '../../../packages/engine-core/src/accelerators/cost-iq/report';
import { appSyncStore, isConcurrentChange, type CostIqAssessmentRecord, type CostIqAssessmentStore } from '../manage-cost-assessment/store';
import type { NarrativeWorkerStore } from './outcome-store';
import { costIqRelease } from '../_shared/cost-iq-release';

const ACTIONS = new Set(['enable', 'disable', 'generate']);
const GENERATABLE = new Set(['completed']);
const MAX_FOCUS = 300;

const PENDING_FRESH_MS = 5 * 60 * 1000;

/** What the worker is given: the redacted focus, never the client name. */
export interface NarrativeJob { assessmentId: string; focus?: string; requestId: string; generationId: string }

/** The stored narrative state when it is pending, else null. */
const pendingNarrative = (item: CostIqAssessmentRecord): { status: 'pending'; startedAt: string } | null => {
  try { const n = item.narrativeJson ? JSON.parse(item.narrativeJson) : null; return n?.status === 'pending' ? n : null; } catch { return null; }
};

const stampAt = (now: () => Date) => { const at = now(); return { updatedAt: at.toISOString(), expiresAt: expiresAt(at) }; };

/**
 * The model call and its checks, run by the worker. Stores the outcome on the record (ok, rejected or error; never an
 * ungrounded draft as text) and logs the prompt and output with the model and the input hash.
 *
 * WP3 review (finding 2): the worker can read the record and set narrativeJson (clearing its own generation token), nothing
 * else (outcome-store.ts, enforced in IAM). The outcome does not move updatedAt or retention: the request that started it
 * did, in its audited write. Finding 5: a worker whose generation was superseded or cancelled, or whose assessment is no
 * longer eligible, writes nothing.
 */
export async function runGeneration(store: NarrativeWorkerStore, deps: { model: () => NarrativeModel; now?: () => Date }, job: NarrativeJob): Promise<Record<string, unknown> | null> {
  const now = deps.now ?? (() => new Date());
  const log = { requestId: job.requestId, assessmentId: job.assessmentId, generationId: job.generationId };
  // Finding 5: written only while this generation is still the pending one; otherwise nothing is changed.
  const finish = async (stored: Record<string, unknown>) => {
    if (await store.recordOutcome(job.assessmentId, job.generationId, JSON.stringify(stored)) === 'recorded') return stored;
    console.info('[CostIqNarrative] outcome not recorded: the generation was superseded or cancelled', log);
    return null;
  };
  const item = await store.get(job.assessmentId);
  // Checked again here, before the model is called: the worker runs some time after the request.
  if (!job.generationId || !item || item.narrativeGenerationId !== job.generationId) { console.info('[CostIqNarrative] generation superseded or cancelled; nothing written', log); return null; }
  if (item.deletedAt || !item.aiEnabled || !GENERATABLE.has(item.status) || !item.resultJson) { console.info('[CostIqNarrative] assessment no longer eligible; nothing written', log); return null; }
  try {
    const brief = costBrief(JSON.parse(item.resultJson) as CostIqResult);
    const result = await runNarrative({ system: COST_SYSTEM, input: brief, focus: job.focus, allow: allowForCostBrief(brief), lexicon: COST_LEXICON, model: deps.model(), now: deps.now });
    // Prompt and output log (S9 item 5): input, focus and output, matched to the result by its hash.
    console.info('[CostIqNarrative] generate', JSON.stringify({ requestId: job.requestId, assessmentId: job.assessmentId, modelId: result.modelId, inputHash: result.inputHash, status: result.status, attempts: result.attempts, violations: result.violations, error: result.error, input: brief, focus: job.focus, output: result.narrative }));
    return finish({ ...result, focus: job.focus ?? null });
  } catch (error: any) {
    console.error('[CostIqNarrative] worker failed', { ...log, error });
    return finish({ status: 'error', error: String(error?.name ?? 'worker_error'), generatedAt: now().toISOString(), narrative: null });
  }
}

export function createHandler(store: CostIqAssessmentStore, deps: { enabled: () => boolean; start: (job: NarrativeJob) => Promise<void>; now?: () => Date; audit?: CostIqAuditStore }) {
  const audit = deps.audit ?? defaultAuditStore(store);
  // Every change moves the 24-month retention, as in the assessment service.
  const stamp = () => stampAt(deps.now ?? (() => new Date()));
  return async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
    const requestId = event.requestContext?.requestId || randomUUID();
    const respond = (statusCode: number, body: Record<string, unknown>): APIGatewayProxyResultV2 => ({
      statusCode,
      headers: { ...corsHeaders(event, 'OPTIONS,POST', 'X-Request-Id'), 'X-Request-Id': requestId },
      body: JSON.stringify({ ...body, requestId })
    });
    const method = event.requestContext?.http?.method || 'POST';
    if (method === 'OPTIONS') return respond(200, {});
    const who = costIqIdentity(event);
    if (!who) return respond(403, { ok: false, error: 'forbidden' });
    if (!isStaff(who)) return respond(403, { ok: false, error: 'cost_iq_staff_required', message: 'Cost IQ is for LTM consultants and administrators.' });
    // Phase 2 increment 1 (D4): no Cost IQ service runs a draft release for a caller outside the permitted pilot.
    const gate = costIqRelease(event);
    if (!gate.ok) return respond(gate.status, { ok: false, error: gate.error, message: gate.message });
    if (method !== 'POST') return respond(405, { ok: false, error: 'method_not_allowed' });

    let body: any;
    try { body = parseBody(event); } catch { return respond(400, { ok: false, error: 'Request body is not valid JSON.' }); }
    const action = String(body?.action ?? '');
    // Whether the service switch is on, for the page: any Cost IQ staff member, no assessment and no data.
    if (action === 'status') return respond(200, { ok: true, data: { serviceEnabled: deps.enabled() } });
    if (!who.consultant) return respond(403, { ok: false, error: 'consultant_role_required', message: 'The AI narrative is for LTM consultants.' });
    if (!ACTIONS.has(action)) return respond(400, { ok: false, error: `action: expected one of ${[...ACTIONS].join(', ')}` });
    if (typeof body?.assessmentId !== 'string' || !body.assessmentId) return respond(400, { ok: false, error: 'assessmentId is required' });
    if (body.focus !== undefined && (typeof body.focus !== 'string' || body.focus.length > MAX_FOCUS)) return respond(400, { ok: false, error: `focus: text of at most ${MAX_FOCUS} characters` });
    try {
      const item = await store.get(body.assessmentId);
      if (!item) return respond(404, { ok: false, error: 'assessment_not_found' });
      // L-1: an assessment the caller may not read answers as one that does not exist.
      if (!canRead(who, item)) return respond(404, { ok: false, error: 'assessment_not_found' });
      if (item.deletedAt) return respond(410, { ok: false, error: 'assessment_deleted', message: 'This assessment has been deleted.' });

      // Saved before owners were recorded: read-only, so no AI switch or narrative on it (as in the assessment service).
      if (!item.respondentEmail) return respond(409, { ok: false, error: 'legacy_assessment_read_only' });
      // D-1: only the consultant who owns the assessment.
      if (!canChange(who, item)) return respond(403, { ok: false, error: 'assessment_access_denied', message: 'Only the consultant who owns this assessment can use the AI narrative on it.' });
      const at = (deps.now ?? (() => new Date()))();
      if (action === 'enable' && !deps.enabled()) return respond(503, { ok: false, error: 'ai_service_off', message: 'AI narrative is not available yet: it is switched off for this service, so it cannot be switched on for an engagement.' });
      if (action !== 'generate') {
        // Finding 5: switching AI off cancels a pending generation (its worker then writes nothing) in the same audited write.
        const cancel = action === 'disable'
          ? { narrativeGenerationId: null, ...(pendingNarrative(item) ? { narrativeJson: JSON.stringify({ status: 'error', error: 'cancelled', generatedAt: at.toISOString(), narrative: null }) } : {}) }
          : {};
        const data = await commitWithAudit(store, audit, item, { assessmentId: item.assessmentId, aiEnabled: action === 'enable', ...cancel, ...stamp() },
          [auditEvent({ assessmentId: item.assessmentId, action: action === 'enable' ? 'ai_enabled' : 'ai_disabled', who, at, before: { aiEnabled: !!item.aiEnabled }, after: { aiEnabled: action === 'enable' } })]);
        console.info('[CostIqNarrative] switch', { requestId, assessmentId: item.assessmentId, aiEnabled: data.aiEnabled });
        return respond(200, { ok: true, data: { assessmentId: item.assessmentId, aiEnabled: !!data.aiEnabled } });
      }
      if (!deps.enabled()) return respond(503, { ok: false, error: 'ai_service_off', message: 'AI narrative is switched off for this service.' });
      if (!item.aiEnabled) return respond(409, { ok: false, error: 'ai_off_for_engagement', message: 'Switch AI narrative on for this engagement first.' });
      if (!GENERATABLE.has(item.status) || !item.resultJson) return respond(409, { ok: false, error: 'assessment_not_completed', message: 'Complete the assessment first.' });

      const now = (deps.now ?? (() => new Date()))();
      const last = pendingNarrative(item);
      // A recent pending generation that still holds its token is left to finish; otherwise a new one replaces it.
      if (last && item.narrativeGenerationId && now.getTime() - Date.parse(last.startedAt) < PENDING_FRESH_MS) return respond(202, { ok: true, data: { status: 'pending', startedAt: last.startedAt } });

      const focus = body.focus?.trim() ? redact(body.focus.trim(), [item.clientName ?? '']) : undefined;
      // The focus note is not recorded in the audit trail: only that a narrative was requested (OD-7).
      // Finding 5: a new token for this generation, in the pending state and the worker's job; an older worker becomes stale.
      const generationId = randomUUID();
      await commitWithAudit(store, audit, item, { assessmentId: item.assessmentId, narrativeJson: JSON.stringify({ status: 'pending', startedAt: now.toISOString(), narrative: null }), narrativeGenerationId: generationId, ...stamp() },
        [auditEvent({ assessmentId: item.assessmentId, action: 'narrative_requested', who, at, after: { status: 'pending', focusGiven: !!focus } })]);
      try { await deps.start({ assessmentId: item.assessmentId, focus, requestId, generationId }); }
      catch (error: any) {
        console.error('[CostIqNarrative] could not start the worker', { requestId, generationId, error });
        // Only while this generation is still the pending one: never over a newer generation, a cancellation or a deletion.
        try {
          await store.update({ assessmentId: item.assessmentId, narrativeJson: JSON.stringify({ status: 'error', error: 'start_failed', generatedAt: now.toISOString(), narrative: null }), narrativeGenerationId: null, ...stamp() }, { expectedNarrativeGenerationId: generationId });
        } catch (failure) {
          if (!isConcurrentChange(failure)) throw failure;
          console.info('[CostIqNarrative] start failure not recorded: the generation was superseded or cancelled', { requestId, generationId });
        }
        return respond(502, { ok: false, error: 'narrative_failed', message: 'The narrative could not be started. Please try again.' });
      }
      return respond(202, { ok: true, data: { status: 'pending', startedAt: now.toISOString() } });
    } catch (error: any) {
      if (error instanceof AuditBacklogError) return respond(503, { ok: false, error: 'audit_unavailable', message: 'The change could not be recorded in the audit trail, so it was not made. Please try again later.' });
      if (isConcurrentChange(error)) return respond(409, { ok: false, error: 'assessment_changed', message: 'The assessment was changed by another request. Reload it and try again.' });
      console.error('[CostIqNarrative]', { requestId, error });
      return respond(500, { ok: false, error: 'internal_narrative_error', message: 'The narrative could not be written. Please try again.' });
    }
  };
}

// Starts the worker without waiting for it (an asynchronous invocation), so the API answers at once.
async function startWorker(job: NarrativeJob) {
  const { LambdaClient, InvokeCommand } = await import('@aws-sdk/client-lambda');
  const name = process.env.NARRATIVE_WORKER_FUNCTION;
  if (!name) throw new Error('NARRATIVE_WORKER_FUNCTION is not set');
  await new LambdaClient({}).send(new InvokeCommand({ FunctionName: name, InvocationType: 'Event', Payload: Buffer.from(JSON.stringify(job)) }));
}

// WP3: only Cost IQ staff (Cognito Consultant or Admin group) reach the handler (_shared/cost-iq-access.ts).
export const handler = withCostIqStaff(createHandler(appSyncStore, {
  enabled: () => process.env.AI_ENABLED === 'true',
  start: startWorker
}));
