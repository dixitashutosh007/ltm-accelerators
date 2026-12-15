/**
 * Cost IQ save and resume (CQ1), on the Advisory API behind the Cognito JWT authorizer and the Cost IQ staff check
 * (WP3, _shared/cost-iq-access.ts). The browser used to call the Data API directly; it now comes here.
 *   GET  /api/cost-iq/assessment                    the caller's assessments, newest first (no answers; deleted ones omitted)
 *   GET  /api/cost-iq/assessment?scope=all          Admin oversight: every assessment, deleted ones included (Tiers A and B)
 *   GET  /api/cost-iq/assessment?assessmentId=...   one assessment, with answers and, once completed, its result
 *   GET  /api/cost-iq/assessment?auditFor=...       Admin: the assessment's audit trail
 *   POST /api/cost-iq/assessment  { action: 'save' | 'complete', snapshot, progress, reason? }
 *   POST /api/cost-iq/assessment  { action: 'delete', assessmentId, reason }   soft delete (restorable by an Admin)
 *   POST /api/cost-iq/assessment  { action: 'restore', assessmentId, reason }  Admin only
 *   GET  /api/cost-iq/assessment?finopsSessions=1   the caller's completed FinOps IQ assessments, to pick one as the cloud line
 *   POST /api/cost-iq/assessment  { action: 'link_finops', assessmentId, finopsAssessmentId, reason }   store FinOps IQ's versioned summary
 *   POST /api/cost-iq/assessment  { action: 'unlink_finops', assessmentId, reason }
 *   POST /api/cost-iq/assessment  { action: 'set_lever_evidence', assessmentId, evidence | null, reason }   the client's measured figures for the non-cloud levers
 *   POST /api/cost-iq/assessment  { action: 'record_calculation', assessmentId, reason }   a calculation for a completed assessment that has none (retrospective)
 *
 * WP3 (owner decisions of 10 Dec 2026, blueprint §5.2; 15 Dec 2026: Access Control, _shared/cost-iq-access.ts): creating,
 * saving and every consulting action need a consultant (Consultant group or a Cost IQ grant) and the caller's own record (OD-4, OD-5, D-1). Admins read any record at
 * Tiers A and B; consultant-level data (Tier C) goes to Consultants only (OD-3). Deletion is a soft delete with a reason:
 * a Consultant may delete their own unfinished assessment, an Admin any (OWN-3, OD-2, D-2); only an Admin restores (OD-6).
 * Every governed action writes an append-only audit event with actor, time, reason and the values before and after, in
 * the same conditional write as the change itself (audit.ts: transactional outbox).
 *
 * Phase 2, increment 1. The server stamps the release and methodology on every save from the configuration it runs
 * (release.cjs); version fields in the snapshot are ignored. Completion stores the result and calculation revision 1, the
 * money the report is built from (calculation.ts). A change after completion (evidence, feasibility or measured figures;
 * linking or unlinking FinOps IQ) appends a revision in the same write and never rewrites an earlier one. Every action is
 * refused when the release is not available to the caller (_shared/cost-iq-release.ts).
 * One estate has one cloud figure, computed by FinOps IQ: Cost IQ keeps only the summary it was given and never recomputes it.
 * Linking needs access to both accelerators and the FinOps IQ record. It is allowed after completion: the cloud line is
 * an import, and the answers and Cost IQ's own result stay immutable.
 * A record belongs to the address in the caller's token, never one named in the body (records saved before CQ1 have no owner
 * and only Admins can read them). The result is
 * computed here on completion from the saved answers, never taken from the browser. A completed assessment is immutable.
 * Every write sets expiresAt, 24 months after the change.
 */
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { createHash, randomUUID } from 'node:crypto';
import { corsHeaders } from '../_shared/http';
import { parseBody } from '../_shared/resilience-data';
import { holdsPermission } from '../_shared/access';
import {
  canChange, canLinkFinOpsSource, canOversee, canRead, canReadTierC, canRestore, canSoftDelete, costIqIdentity, isStaff, parseReason, withCostIqStaff,
  withoutTierC, CONSULTANT_KEY, type CostIqIdentity
} from '../_shared/cost-iq-access';
import {
  auditEvent, auditTrail, commitWithAudit, defaultAuditStore, deliverOutbox, sha256, AuditBacklogError,
  type CostIqAuditAction, type CostIqAuditEvent, type CostIqAuditStore
} from './audit';
import { recordAssessment, removeAssessmentActivity } from '../_shared/activity-recorder.mjs';
import { progressFor } from '../_shared/progress';
import { expiresAt } from '../../../packages/engine-core/src/accelerators/finops-iq/v3/retention';
import { CostIqInputError, evaluateCostIq, inputContract } from '../../../packages/engine-core/src/accelerators/cost-iq/evaluate.cjs';
import { parseNonCloudEvidence, reportingCurrency } from '../../../packages/engine-core/src/accelerators/cost-iq/non-cloud-levers';
import { costIqSummary } from '../../../packages/engine-core/src/accelerators/finops-iq/v3/cost-iq-summary';
import { appSyncStore as finopsAppSyncStore, type FinOpsAssessmentStore } from '../manage-finops-assessment/store';
import { appSyncStore, isConcurrentChange, type CostIqAssessmentRecord, type CostIqAssessmentStore } from './store';
import { costIqRelease } from '../_shared/cost-iq-release';
import { appendCalculation, buildCalculation, calculationSummary, currencyOf, nextRevision, readCalculations, type CalculationReason } from '../../../packages/engine-core/src/accelerators/cost-iq/calculation';
import {
  confirmationMatches, confirmationValid, parseConfirmationReason, readSpendConfirmation, spendCheck, spendCheckSummary, spendConfirmation,
  MAX_CONFIRMATION_REASON, type SpendCheck
} from '../../../packages/engine-core/src/accelerators/cost-iq/spend-check';

const ID = /^[A-Za-z0-9_-]{8,80}$/;
const MAX_JSON = 200_000;
const MAX_ANSWERS = 500;

/** WP2.1: the input contract's errors for a saved snapshot (answers, focus areas, notes), or null when it is valid. */
function contractErrors(stage: 'draft' | 'final', answers: unknown, areas: unknown, notes: unknown) {
  for (const check of [inputContract.validateAnswers(answers, { stage }), inputContract.validateAreas(areas), inputContract.validateNotes(notes)]) {
    if (!check.ok) return check.errors;
  }
  return null;
}

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');

/** Parses one of the JSON string fields; the browser keeps the shape it already had. */
function parseJson(raw: unknown, kind: 'array' | 'object', field: string): { ok: true; json: string; value: any } | { ok: false; error: string } {
  if (typeof raw !== 'string' || raw.length > MAX_JSON) return { ok: false, error: `${field}: expected a JSON string of at most ${MAX_JSON} characters.` };
  let value: any;
  try { value = JSON.parse(raw); } catch { return { ok: false, error: `${field}: not valid JSON.` }; }
  const isObj = value !== null && typeof value === 'object' && !Array.isArray(value);
  if (kind === 'array' ? !Array.isArray(value) : !isObj) return { ok: false, error: `${field}: expected ${kind === 'array' ? 'an array' : 'an object'}.` };
  return { ok: true, json: raw, value };
}

const answersOf = (json: string | null | undefined): Record<string, unknown> => {
  try { const v = JSON.parse(json || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
};
/**
 * WP2 B-3 Part 1: the spend check of a record, from its own answers and reporting currency (the currency the calculation
 * uses). Always computed here, from what is stored or about to be stored; never taken from the request.
 */
const spendCheckOf = (r: { clientCurrency?: string | null }, answers: Record<string, unknown>): SpendCheck =>
  spendCheck(answers, currencyOf(r as any, answers));
const SPEND_CONFIRMATION_REQUIRED = {
  error: 'spend_confirmation_required',
  message: 'The exact technology spend is outside the spend band, or in a currency the band cannot be compared with. A consultant must confirm it, with a reason, first.'
};

/**
 * What the page gets back: the record without the stored calculations, with a short list of their revisions instead. With a
 * reader (WP3), Tier C is removed unless that reader may see it on this record.
 */
export function publicRecord(r: CostIqAssessmentRecord | null, who?: CostIqIdentity): Record<string, unknown> | null {
  if (!r) return r;
  const tierC = !who || canReadTierC(who, r);
  const visible = tierC ? r : withoutTierC(r);
  const { calculationsJson, auditOutboxJson, narrativeGenerationId, ...rest } = visible;
  // B-3 Part 1: whether a spend confirmation is outstanding (no amount or reason). It is derived from the exact spend, a
  // consultant-level (Tier C) value, so only a reader who may see Tier C on this record gets it.
  const spend = tierC ? { spendCheck: spendCheckSummary(spendCheckOf(r, answersOf(r.answersJson)), r.spendConfirmationJson) } : {};
  return r.calculationsJson === undefined ? { ...rest, ...spend } : { ...rest, ...spend, calculation: calculationSummary(r) };
}

/** Audit actions whose values are consultant-level data (Tier C): an Admin-only reader gets digests, not the values. */
const TIER_C_ACTIONS = new Set<CostIqAuditAction>(['consultant_inputs_changed', 'lever_evidence_changed', 'finops_linked', 'finops_unlinked', 'spend_confirmed', 'spend_confirmation_cleared']);
const digest = (json: string | null | undefined) => json == null ? null : JSON.stringify({ redacted: 'consultant_level', sha256: createHash('sha256').update(json).digest('hex') });
/**
 * B-3 Part 1 (independent review): a spend-confirmation reason usually explains the exact spend, a consultant-level value, so
 * an Admin-only reader gets it redacted too. Only the response is changed; the stored event keeps the reason.
 */
const REASON_REDACTED_ACTIONS = new Set<CostIqAuditAction>(['spend_confirmed', 'spend_confirmation_cleared']);
export const REDACTED_REASON = '[redacted: consultant-level]';
export function auditForReader(e: CostIqAuditEvent, who: CostIqIdentity): CostIqAuditEvent {
  if (who.consultant || !TIER_C_ACTIONS.has(e.action)) return e;
  const redacted = { ...e, beforeJson: digest(e.beforeJson), afterJson: digest(e.afterJson) };
  return REASON_REDACTED_ACTIONS.has(e.action) && e.reason != null ? { ...redacted, reason: REDACTED_REASON } : redacted;
}

/** The consultant-only answer keys (BASE:, EV:, FEAS:) whose values differ between two answer sets, with both values. */
function consultantKeyChanges(before: Record<string, unknown>, after: Record<string, unknown>) {
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(k => CONSULTANT_KEY.test(k)).sort();
  const changed = keys.filter(k => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
  if (!changed.length) return null;
  return { before: Object.fromEntries(changed.map(k => [k, before[k] ?? null])), after: Object.fromEntries(changed.map(k => [k, after[k] ?? null])) };
}

export function createHandler(store: CostIqAssessmentStore, now: () => Date = () => new Date(), score: (args: any) => any = evaluateCostIq, finops: FinOpsAssessmentStore = finopsAppSyncStore, audit: CostIqAuditStore = defaultAuditStore(store)) {
  return async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
    const requestId = event.requestContext?.requestId || randomUUID();
    const respond = (statusCode: number, body: Record<string, unknown>): APIGatewayProxyResultV2 => ({
      statusCode,
      headers: { ...corsHeaders(event, 'OPTIONS,GET,POST', 'X-Request-Id'), 'X-Request-Id': requestId },
      body: JSON.stringify({ ...body, requestId })
    });
    const method = event.requestContext?.http?.method || 'POST';
    if (method === 'OPTIONS') return respond(200, {});
    // WP3: staff only (Consultant or Admin group, or a Cost IQ grant found by the route guard). The handler checks it again.
    const who = costIqIdentity(event);
    if (!who) return respond(403, { ok: false, error: 'forbidden' });
    if (!isStaff(who)) return respond(403, { ok: false, error: 'cost_iq_staff_required', message: 'Cost IQ is for LTM consultants and administrators.' });
    const consultantRequired = () => respond(403, { ok: false, error: 'consultant_role_required', message: 'This needs Cost IQ consultant access: the Consultant role, or Cost IQ access in Access Control.' });
    const userEmail = (_event?: unknown) => who.email;
    /** An audit event by this caller; it is stored only through `commit`, in the same write as the change it records. */
    const ev = (action: CostIqAuditAction, item: { assessmentId: string }, at: Date, extra: { reason?: string | null; before?: unknown; after?: unknown; calculationRevision?: number | null } = {}) =>
      auditEvent({ assessmentId: item.assessmentId, action, who, at, ...extra });
    // D4: the release this build carries must be approved, or this caller a permitted pilot user (fail closed).
    const gate = costIqRelease(event);
    if (!gate.ok) return respond(gate.status, { ok: false, error: gate.error, message: gate.message });
    const { release, versions } = gate.check;
    /**
     * A change to a completed assessment's sizing inputs, written with a new calculation revision in the same update. Earlier
     * revisions are kept. An assessment completed before calculations existed gets a retrospective one.
     */
    const withRevision = (item: CostIqAssessmentRecord, change: Partial<CostIqAssessmentRecord>, reason: CalculationReason, at: Date):
      { ok: true; change: Partial<CostIqAssessmentRecord> } | { ok: false; status: number; error: string; message?: string } => {
      if (item.status !== 'completed') return { ok: true, change };
      const next = nextRevision(item);
      if (!next.ok) return { ok: false, status: 409, error: 'calculation_invalid' };
      const merged = { ...item, ...change } as CostIqAssessmentRecord;
      // B-3 Part 1: no new revision while an exact spend outside its band is unconfirmed. Checked here, from the stored record,
      // for every path that makes a revision (lever evidence, FinOps IQ link and unlink, a retrospective calculation).
      if (!confirmationValid(spendCheckOf(merged, answersOf(merged.answersJson)), merged.spendConfirmationJson)) return { ok: false, status: 409, ...SPEND_CONFIRMATION_REQUIRED };
      const calc = buildCalculation(merged as any, {
        revision: next.revision, previousRevision: next.previous, basis: next.previous == null ? 'retrospective' : 'revision', reason,
        createdAt: at.toISOString(), createdBy: userEmail(event) || null, release, versions
      });
      const appended = appendCalculation(item, calc);
      if (!appended.ok) return { ok: false, status: 409, error: appended.error === 'calculation_history_full' ? 'calculation_history_full' : 'calculation_invalid' };
      return { ok: true, change: { ...change, calculationsJson: appended.calculationsJson } };
    };
    /**
     * Writes a change and its audit events atomically (audit.ts), only if nobody else changed the record since it was read,
     * so no revision and no audit event is lost. With no `item`, creates the record.
     */
    const commit = (item: CostIqAssessmentRecord | null, change: Partial<CostIqAssessmentRecord> & { assessmentId: string }, events: CostIqAuditEvent[]) =>
      commitWithAudit(store, audit, item, change, events);
    /**
     * WP3 review (finding 4): user activity is a side record, written after the change and its audit events are committed.
     * Once they are, the request has succeeded: an activity failure (including one while preparing the activity) is logged
     * and never turned into an error response, which would tell the caller a committed change had failed. Activity is
     * best effort, as the platform's recorder already is; the next save or restore writes it again.
     */
    const afterCommit = async (what: string, fn: () => Promise<unknown>) => {
      try { await fn(); }
      catch (error: any) { console.error('[ManageCostAssessment] activity not recorded; the committed change stands', { requestId, what, error: String(error?.message ?? error) }); }
    };
    /**
     * Loads a record for an action on it. Someone who may not read it gets the same 404 as for a record that does not exist,
     * whether or not it was deleted (review finding L-1: no disclosure that the id exists); a deleted record gets 410 unless
     * `allowDeleted`.
     */
    const load = async (id: unknown, label: string, opts: { allowDeleted?: boolean } = {}):
      Promise<{ ok: true; item: CostIqAssessmentRecord } | { ok: false; res: APIGatewayProxyResultV2 }> => {
      if (typeof id !== 'string' || !id) return { ok: false, res: respond(400, { ok: false, error: `${label} requires assessmentId.` }) };
      const item = await store.get(id);
      if (!item) return { ok: false, res: respond(404, { ok: false, error: 'assessment_not_found' }) };
      if (!canRead(who, item)) return { ok: false, res: respond(404, { ok: false, error: 'assessment_not_found' }) };
      if (item.deletedAt && !opts.allowDeleted) return { ok: false, res: respond(410, { ok: false, error: 'assessment_deleted', message: 'This assessment has been deleted. An administrator can restore it.' }) };
      return { ok: true, item };
    };
    /** A consulting action on an existing record: the Consultant group, the caller's own live record, and a reason. */
    const loadForChange = async (body: any, label: string, opts: { reason?: boolean } = {}): Promise<{ ok: true; item: CostIqAssessmentRecord; reason: string } | { ok: false; res: APIGatewayProxyResultV2 }> => {
      if (!who.consultant) return { ok: false, res: consultantRequired() };
      const got = await load(body?.assessmentId, label);
      if (!got.ok) return got;
      if (!got.item.respondentEmail) return { ok: false, res: respond(409, { ok: false, error: 'legacy_assessment_read_only' }) };
      if (!canChange(who, got.item)) return { ok: false, res: respond(403, { ok: false, error: 'assessment_access_denied', message: 'Only the consultant who owns this assessment can change it.' }) };
      if (opts.reason === false) return { ok: true, item: got.item, reason: '' };
      const reason = parseReason(body?.reason);
      if (!reason.ok) return { ok: false, res: respond(400, { ok: false, error: reason.error, message: 'Give a reason for this change (5 to 500 characters).' }) };
      return { ok: true, item: got.item, reason: reason.reason };
    };
    const revisionOf = (change: Partial<CostIqAssessmentRecord>) => {
      if (!change.calculationsJson) return null;
      const read = readCalculations(change as CostIqAssessmentRecord);
      return read.ok ? read.current : null;
    };
    try {
      if (method === 'GET') {
        const q = event.queryStringParameters ?? {};
        if (q.finopsSessions) {
          if (!who.consultant) return consultantRequired();
          if (!(await holdsPermission(event, 'finops-iq'))) return respond(403, { ok: false, error: 'finops_access_denied' });
          const done = (await finops.listByRespondent(userEmail(event))).filter(f => f.status === 'completed');
          return respond(200, { ok: true, data: done.map(f => ({ assessmentId: f.assessmentId, clientName: f.clientName, mode: f.mode, completedAt: f.completedAt ?? null })) });
        }
        if (q.scope === 'all') {
          if (!canOversee(who)) return respond(403, { ok: false, error: 'admin_role_required' });
          return respond(200, { ok: true, data: (await store.listAll()).map(r => publicRecord(r, who)) });
        }
        if (q.auditFor !== undefined) {
          if (!canOversee(who)) return respond(403, { ok: false, error: 'admin_role_required' });
          const got = await load(q.auditFor, 'auditFor', { allowDeleted: true });
          if (!got.ok) return got.res;
          await deliverOutbox(store, audit, got.item);
          return respond(200, { ok: true, data: (await auditTrail(audit, got.item)).map(e => auditForReader(e, who)) });
        }
        if (!q.assessmentId) {
          const mine = (await store.listByRespondent(userEmail(event))).filter(r => !r.deletedAt);
          return respond(200, { ok: true, data: mine.map(r => publicRecord(r, who)) });
        }
        const got = await load(q.assessmentId, 'GET');
        if (!got.ok) return got.res;
        await deliverOutbox(store, audit, got.item);
        return respond(200, { ok: true, data: publicRecord(got.item, who) });
      }
      if (method !== 'POST') return respond(405, { ok: false, error: 'method_not_allowed' });

      let body: any;
      try { body = parseBody(event); } catch { return respond(400, { ok: false, error: 'Request body is not valid JSON.' }); }
      const action = String(body?.action || 'save');

      if (action === 'delete') {
        const got = await load(body?.assessmentId, 'delete', { allowDeleted: true });
        if (!got.ok) return got.res;
        const item = got.item;
        if (item.deletedAt) return respond(409, { ok: false, error: 'assessment_already_deleted' });
        if (!canSoftDelete(who, item)) {
          return item.status === 'completed'
            ? respond(403, { ok: false, error: 'admin_role_required', message: 'Only an administrator can delete a completed assessment.' })
            : respond(403, { ok: false, error: 'assessment_access_denied' });
        }
        const reason = parseReason(body?.reason);
        if (!reason.ok) return respond(400, { ok: false, error: reason.error, message: 'Give a reason for deleting this assessment (5 to 500 characters).' });
        const at = now();
        // WP3 review (finding 5): deletion also cancels a pending narrative generation (its worker then writes nothing).
        await commit(item, { assessmentId: item.assessmentId, deletedAt: at.toISOString(), deletedBy: who.email, deletionReason: reason.reason, narrativeGenerationId: null, updatedAt: at.toISOString(), expiresAt: expiresAt(at) },
          [ev('soft_deleted', item, at, { reason: reason.reason, before: { status: item.status, deletedAt: null }, after: { status: item.status, deletedAt: at.toISOString(), deletedBy: who.email } })]);
        if (item.respondentEmail) await afterCommit('activity removal', () => removeAssessmentActivity(item.respondentEmail!, 'cost-iq', item.assessmentId));
        console.info('[ManageCostAssessment] soft-deleted', { requestId, assessmentId: item.assessmentId });
        return respond(200, { ok: true, data: { assessmentId: item.assessmentId, deleted: true, deletedAt: at.toISOString() } });
      }
      if (action === 'restore') {
        if (!canRestore(who)) return respond(403, { ok: false, error: 'admin_role_required', message: 'Only an administrator can restore a deleted assessment.' });
        const got = await load(body?.assessmentId, 'restore', { allowDeleted: true });
        if (!got.ok) return got.res;
        const item = got.item;
        if (!item.deletedAt) return respond(409, { ok: false, error: 'assessment_not_deleted' });
        const reason = parseReason(body?.reason);
        if (!reason.ok) return respond(400, { ok: false, error: reason.error, message: 'Give a reason for restoring this assessment (5 to 500 characters).' });
        const at = now();
        const data = await commit(item, { assessmentId: item.assessmentId, deletedAt: null, deletedBy: null, deletionReason: null, updatedAt: at.toISOString(), expiresAt: expiresAt(at) },
          [ev('restored', item, at, { reason: reason.reason, before: { deletedAt: item.deletedAt, deletedBy: item.deletedBy ?? null }, after: { deletedAt: null } })]);
        if (item.respondentEmail) await afterCommit('activity', () => recordAssessment(item.respondentEmail!, { accelerator: 'cost-iq', assessmentId: item.assessmentId, clientName: item.clientName, status: item.status, ...progressFor(item.status, undefined), startedAt: item.startedAt, completedAt: item.completedAt ?? null }));
        console.info('[ManageCostAssessment] restored', { requestId, assessmentId: item.assessmentId });
        return respond(200, { ok: true, data: publicRecord(data, who) });
      }
      if (action === 'set_lever_evidence') {
        const got = await loadForChange(body, 'set_lever_evidence');
        if (!got.ok) return got.res;
        const { item, reason } = got;
        const id = item.assessmentId;
        const at = now();
        let leverEvidenceJson: string | null = null;
        if (body.evidence !== null) {
          const parsed = parseNonCloudEvidence(body.evidence);
          if (!parsed.ok) return respond(400, { ok: false, error: parsed.error });
          // The figures are in the assessment's reporting currency; a different currency would be added to it unconverted.
          const reporting = reportingCurrency(item);
          if (reporting && reporting !== parsed.value.currency) return respond(400, { ok: false, error: `currency: the assessment reports in ${reporting}` });
          leverEvidenceJson = JSON.stringify(parsed.value);
        }
        const rev = withRevision(item, { leverEvidenceJson }, 'lever_evidence', at);
        if (!rev.ok) return respond(rev.status, { ok: false, error: rev.error, ...(rev.message ? { message: rev.message } : {}) });
        const data = await commit(item, { assessmentId: id, ...rev.change, updatedAt: at.toISOString(), expiresAt: expiresAt(at) },
          [ev('lever_evidence_changed', item, at, { reason, before: item.leverEvidenceJson ? JSON.parse(item.leverEvidenceJson) : null, after: leverEvidenceJson ? JSON.parse(leverEvidenceJson) : null, calculationRevision: revisionOf(rev.change) })]);
        console.info('[ManageCostAssessment] recorded lever evidence', { requestId, assessmentId: id });
        return respond(200, { ok: true, data: publicRecord(data, who) });
      }
      if (action === 'link_finops' || action === 'unlink_finops') {
        const got = await loadForChange(body, action);
        if (!got.ok) return got.res;
        const { item, reason } = got;
        const id = item.assessmentId;
        const at = now();
        if (action === 'unlink_finops') {
          const rev = withRevision(item, { finopsAssessmentId: null, finopsSummaryJson: null }, 'finops_unlink', at);
          if (!rev.ok) return respond(rev.status, { ok: false, error: rev.error, ...(rev.message ? { message: rev.message } : {}) });
          const data = await commit(item, { assessmentId: id, ...rev.change, updatedAt: at.toISOString(), expiresAt: expiresAt(at) },
            [ev('finops_unlinked', item, at, { reason, before: { finopsAssessmentId: item.finopsAssessmentId ?? null }, after: { finopsAssessmentId: null }, calculationRevision: revisionOf(rev.change) })]);
          return respond(200, { ok: true, data: publicRecord(data, who) });
        }
        const fid = body?.finopsAssessmentId;
        if (typeof fid !== 'string' || !fid) return respond(400, { ok: false, error: 'link_finops requires finopsAssessmentId.' });
        if (!(await holdsPermission(event, 'finops-iq'))) return respond(403, { ok: false, error: 'finops_access_denied' });
        const source = await finops.get(fid);
        // L-2 (owner decision, Option A): the caller's own FinOps IQ result only, by the canonical Cost IQ identity.
        // R-1: another user's result answers exactly as one that does not exist, whatever its status, so a guessed ID
        // reveals nothing (the L-1 pattern). Ownership is checked before status, so the 409 below is the owner's only.
        if (!source || !canLinkFinOpsSource(who, source)) return respond(404, { ok: false, error: 'finops_assessment_not_found' });
        if (source.status !== 'completed' || !source.resultJson) return respond(409, { ok: false, error: 'finops_assessment_not_completed' });
        const summary = costIqSummary(JSON.parse(source.resultJson));
        const rev = withRevision(item, { finopsAssessmentId: fid, finopsSummaryJson: JSON.stringify(summary) }, 'finops_link', at);
        if (!rev.ok) return respond(rev.status, { ok: false, error: rev.error, ...(rev.message ? { message: rev.message } : {}) });
        const data = await commit(item, { assessmentId: id, ...rev.change, updatedAt: at.toISOString(), expiresAt: expiresAt(at) },
          [ev('finops_linked', item, at, { reason, before: { finopsAssessmentId: item.finopsAssessmentId ?? null }, after: { finopsAssessmentId: fid }, calculationRevision: revisionOf(rev.change) })]);
        console.info('[ManageCostAssessment] linked FinOps IQ result', { requestId, assessmentId: id, finopsAssessmentId: fid });
        return respond(200, { ok: true, data: publicRecord(data, who) });
      }
      if (action === 'confirm_spend') {
        // WP2 B-3 Part 1: a consultant confirms an exact spend outside its band (or in a currency the band cannot be compared
        // with). The same rule as every consulting action (Consultant group, the caller's own live record), with its own reason
        // of 1 to 2,000 characters. The server binds the confirmation to its own reading of the stored record, the token's
        // address and server time; `amount` and `currency` in the body are only a precondition (the figure the consultant saw).
        const got = await loadForChange(body, 'confirm_spend', { reason: false });
        if (!got.ok) return got.res;
        const { item } = got;
        const id = item.assessmentId;
        const reason = parseConfirmationReason(body?.reason);
        if (!reason.ok) return respond(400, { ok: false, error: reason.error, message: `Give a reason for confirming the spend (1 to ${MAX_CONFIRMATION_REASON} characters).` });
        const seenCurrency = body?.currency === undefined ? undefined : body.currency;
        if (typeof body?.amount !== 'number' || !Number.isFinite(body.amount) || !(seenCurrency === null || typeof seenCurrency === 'string')) {
          return respond(400, { ok: false, error: 'confirm_spend requires amount (a number) and currency (a code, or null), as shown when confirming.' });
        }
        const check = spendCheckOf(item, answersOf(item.answersJson));
        if (check.amount !== body.amount || check.currency !== (seenCurrency || null)) {
          return respond(409, { ok: false, error: 'spend_changed', message: 'The saved spend or currency is not the one shown. Reload the assessment and confirm again.' });
        }
        if (!check.needsConfirmation) return respond(409, { ok: false, error: 'spend_confirmation_not_required', message: 'The exact spend is inside its band, so there is nothing to confirm.' });
        const at = now();
        const confirmation = spendConfirmation(check, reason.reason, who.email, at.toISOString());
        const { reason: _r, ...bound } = confirmation;
        const previous = readSpendConfirmation(item.spendConfirmationJson);
        const data = await commit(item, { assessmentId: id, spendConfirmationJson: JSON.stringify(confirmation), updatedAt: at.toISOString(), expiresAt: expiresAt(at) },
          [ev('spend_confirmed', item, at, { reason: reason.reason, before: previous ? (({ reason: _p, ...b }) => b)(previous) : null, after: bound })]);
        console.info('[ManageCostAssessment] spend confirmed', { requestId, assessmentId: id, status: check.status });
        return respond(200, { ok: true, data: publicRecord(data, who) });
      }
      if (action === 'record_calculation') {
        // D2: an assessment completed before calculations were stored has none, and its report is refused. A consultant may
        // record one explicitly; it is computed now, under this release, and marked retrospective, never passed off as the
        // calculation made at completion. Only for a completed assessment that has none.
        const got = await loadForChange(body, 'record_calculation');
        if (!got.ok) return got.res;
        const { item, reason } = got;
        const id = item.assessmentId;
        if (item.status !== 'completed' || !item.resultJson) return respond(409, { ok: false, error: 'assessment_not_completed' });
        const read = readCalculations(item);
        if (!read.ok) return respond(409, { ok: false, error: 'calculation_invalid' });
        if (read.revisions.length) return respond(409, { ok: false, error: 'calculation_exists', message: 'This assessment already has a calculation.' });
        const at = now();
        const rev = withRevision(item, {}, 'recorded', at);
        if (!rev.ok) return respond(rev.status, { ok: false, error: rev.error, ...(rev.message ? { message: rev.message } : {}) });
        const data = await commit(item, { assessmentId: id, ...rev.change, updatedAt: at.toISOString(), expiresAt: expiresAt(at) },
          [ev('calculation_recorded', item, at, { reason, before: { calculationRevision: null }, after: { calculationRevision: revisionOf(rev.change) }, calculationRevision: revisionOf(rev.change) })]);
        console.info('[ManageCostAssessment] recorded a retrospective calculation', { requestId, assessmentId: id, releaseId: release.releaseId });
        return respond(200, { ok: true, data: publicRecord(data, who) });
      }
      if (action !== 'save' && action !== 'complete') return respond(400, { ok: false, error: 'action: expected save, complete, delete, restore, link_finops, unlink_finops, set_lever_evidence, record_calculation or confirm_spend' });

      // OD-5, I-2: only Consultants create, save or complete assessments.
      if (!who.consultant) return consultantRequired();
      const s = body?.snapshot;
      if (!s || typeof s !== 'object' || Array.isArray(s)) return respond(400, { ok: false, error: 'snapshot is required.' });
      if (typeof s.assessmentId !== 'string' || !ID.test(s.assessmentId)) return respond(400, { ok: false, error: 'snapshot.assessmentId: 8 to 80 letters, digits, - or _.' });
      // D1: snapshot.releaseId and snapshot.methodologyVersion, if sent, are ignored: the server stamps its own.
      const areas = parseJson(s.selectedAreasJson, 'array', 'selectedAreasJson');
      const answers = parseJson(s.answersJson ?? '{}', 'object', 'answersJson');
      const subjective = parseJson(s.subjectiveJson ?? '{}', 'object', 'subjectiveJson');
      for (const p of [areas, answers, subjective]) if (!p.ok) return respond(400, { ok: false, error: p.error });
      if (Object.keys((answers as any).value).length > MAX_ANSWERS) return respond(400, { ok: false, error: 'too_many_answers' });
      // WP2.1: the input contract, before any record is read, so the answer is the same whether or not the ID exists (L-1).
      // A save in progress is checked at the draft stage (each value on its own); completion is checked at the final stage
      // (the spend split must also add up) on the answers it is about to score, whatever was accepted at earlier saves.
      const invalid = contractErrors(action === 'complete' ? 'final' : 'draft', (answers as any).value, (areas as any).value, (subjective as any).value);
      if (invalid) return respond(400, { ok: false, error: 'invalid_input', errors: invalid });
      let draftReason: string | null = null;
      if (body?.reason !== undefined && body?.reason !== null) {
        const r = parseReason(body.reason);
        if (!r.ok) return respond(400, { ok: false, error: r.error });
        draftReason = r.reason;
      }

      const existing = await store.get(s.assessmentId);
      if (existing) {
        if (!canRead(who, existing)) return respond(403, { ok: false, error: 'assessment_access_denied' });
        if (existing.deletedAt) return respond(410, { ok: false, error: 'assessment_deleted', message: 'This assessment has been deleted. An administrator can restore it.' });
        // Saved before owners were recorded: an Admin may read it, but there is no owner to save it under.
        if (!existing.respondentEmail) return respond(409, { ok: false, error: 'legacy_assessment_read_only' });
        // D-1: an Admin + Consultant reads another consultant's assessment but does not change it.
        if (!canChange(who, existing)) return respond(403, { ok: false, error: 'assessment_access_denied', message: 'Only the consultant who owns this assessment can change it.' });
      }
      if (existing?.status === 'completed') return respond(409, { ok: false, error: 'assessment_immutable' });

      const completing = action === 'complete';
      // B-3 Part 1: the spend check of the answers and currency being saved. A stored confirmation made for other values is
      // cleared with this save; completion needs a valid one, and is refused before anything is scored or written.
      const spend = spendCheckOf({ clientCurrency: clean(s.clientCurrency, 8) || null }, (answers as any).value);
      const storedConfirmation = existing?.spendConfirmationJson ?? null;
      const staleConfirmation = !!storedConfirmation && !confirmationMatches(spend, readSpendConfirmation(storedConfirmation));
      const confirmationAfter = staleConfirmation ? null : storedConfirmation;
      if (completing && !confirmationValid(spend, confirmationAfter)) return respond(409, { ok: false, ...SPEND_CONFIRMATION_REQUIRED, spendCheck: spendCheckSummary(spend, confirmationAfter) });

      const at = now();
      const record: CostIqAssessmentRecord = {
        assessmentId: s.assessmentId,
        acceleratorId: 'cost-iq',
        // D1: the release and methodology this server runs, validated against the configuration the engine loads; at
        // completion they are the ones the result and calculation below are made with.
        releaseId: versions.releaseId,
        methodologyVersion: versions.methodologyVersion,
        status: completing ? 'completed' : (s.status === 'draft' ? 'draft' : 'in_progress'),
        respondentEmail: existing?.respondentEmail ?? userEmail(event),
        clientName: clean(s.clientName, 120) || null,
        clientSector: clean(s.clientSector, 80) || null,
        clientCurrency: clean(s.clientCurrency, 8) || null,
        selectedAreasJson: (areas as any).json,
        answersJson: (answers as any).json,
        subjectiveJson: (subjective as any).json,
        resultJson: completing ? JSON.stringify(await score({ answers: (answers as any).value, scope: { selectedAreas: (areas as any).value } })) : (existing?.resultJson ?? null),
        startedAt: existing?.startedAt ?? (clean(s.startedAt, 40) || at.toISOString()),
        updatedAt: at.toISOString(),
        completedAt: completing ? at.toISOString() : null,
        expiresAt: expiresAt(at),
        // The snapshot never sets the confirmation; a save only keeps it (by leaving it out) or clears it.
        ...(staleConfirmation ? { spendConfirmationJson: null } : {})
      };
      if (completing) {
        // D2: calculation revision 1, from the record as it will be stored (answers, result, any evidence and FinOps IQ link).
        const full = { ...existing, ...record } as CostIqAssessmentRecord;
        const calc = buildCalculation(full as any, { revision: 1, previousRevision: null, basis: 'completion', reason: 'completed', createdAt: at.toISOString(), createdBy: userEmail(event) || null, release, versions });
        const appended = appendCalculation({ calculationsJson: null }, calc);
        if (!appended.ok) return respond(409, { ok: false, error: appended.error });
        record.calculationsJson = appended.calculationsJson;
      }
      // OWN-2 and the owner decision on draft reasons: every change to an evidence, feasibility or baseline input is recorded
      // with its values before and after, the actor and the time (a reason is optional while drafting); completion records a
      // digest of the final answer set. The events are written with the record, atomically.
      const previousAnswers = existing ? (() => { try { return JSON.parse(existing.answersJson || '{}'); } catch { return {}; } })() : {};
      const inputs = consultantKeyChanges(previousAnswers, (answers as any).value);
      const events: CostIqAuditEvent[] = [];
      if (!existing) events.push(ev('created', record, at, { after: { status: record.status } }));
      if (inputs) events.push(ev('consultant_inputs_changed', record, at, { reason: draftReason, before: inputs.before, after: inputs.after }));
      if (staleConfirmation) {
        const old = readSpendConfirmation(storedConfirmation);
        events.push(ev('spend_confirmation_cleared', record, at, {
          reason: draftReason,
          before: old ? (({ reason: _p, ...b }) => b)(old) : { unreadable: true },
          after: { confirmation: null, amount: spend.amount, currency: spend.currency, band: spend.band, status: spend.status }
        }));
      }
      if (completing) {
        events.push(ev('completed', record, at, {
          before: { status: existing?.status ?? null },
          after: { status: 'completed', answersSha256: sha256(record.answersJson), answerCount: Object.keys((answers as any).value).length, subjectiveSha256: sha256(record.subjectiveJson || '{}') },
          calculationRevision: 1
        }));
      }
      const data = await commit(existing, record, events);
      await afterCommit('activity', () => recordAssessment(record.respondentEmail!, { accelerator: 'cost-iq', assessmentId: record.assessmentId, clientName: record.clientName, status: record.status, ...progressFor(record.status, body?.progress), startedAt: record.startedAt, completedAt: record.completedAt }));
      // B-3 Part 1: a draft may be saved with a confirmation outstanding, and is told so.
      const outstanding = spendCheckSummary(spend, confirmationAfter).outstanding;
      const warnings = outstanding ? [{ code: SPEND_CONFIRMATION_REQUIRED.error, message: SPEND_CONFIRMATION_REQUIRED.message }] : [];
      return respond(200, { ok: true, data: publicRecord(data, who), warnings });
    } catch (error: any) {
      // The engine checks its input again (WP2.1): input it refuses is a client error, and nothing is saved.
      if (error instanceof CostIqInputError) return respond(400, { ok: false, error: 'invalid_input', errors: error.errors });
      if (error instanceof AuditBacklogError) {
        console.error('[ManageCostAssessment] audit outbox full; change refused', { requestId });
        return respond(503, { ok: false, error: 'audit_unavailable', message: 'The change could not be recorded in the audit trail, so it was not made. Please try again later.' });
      }
      if (isConcurrentChange(error)) return respond(409, { ok: false, error: 'assessment_changed', message: 'The assessment was changed by another request. Reload it and try again.' });
      console.error('[ManageCostAssessment]', { requestId, error });
      return respond(500, { ok: false, error: 'internal_assessment_persistence_error', message: 'The assessment could not be saved. Please try again.' });
    }
  };
}

// WP3: only Cost IQ staff (Cognito Consultant or Admin group) reach the handler (_shared/cost-iq-access.ts).
export const handler = withCostIqStaff(createHandler(appSyncStore));
