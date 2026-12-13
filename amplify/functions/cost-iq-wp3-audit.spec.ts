/**
 * Cost IQ WP3 review, finding 1: no governed mutation can succeed without its audit event. Failures are injected into the
 * assessment write and into audit delivery for every governed action: create, save (consultant inputs), completion, lever
 * evidence, FinOps link and unlink, calculation recording, soft delete, restore, the AI switch and a narrative request.
 *
 * Invariant checked after every attempt: if the record changed, the action's event is in the audit table or in the record's
 * audit outbox (and the Admin's audit trail shows it); if the record did not change, the event is in neither.
 * Also: completion records a digest of the final answer set; finding 2's Tier C additions (finopsAssessmentId, subjectiveJson).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createHandler as manage } from './manage-cost-assessment/handler';
import { createHandler as narrative } from './cost-iq-narrative/handler';
import { memoryStore, type CostIqAssessmentRecord, type CostIqAssessmentStore } from './manage-cost-assessment/store';
import { memoryStore as finopsMemoryStore } from './manage-finops-assessment/store';
import { memoryAuditStore, readOutbox, MAX_OUTBOX, type CostIqAuditAction, type CostIqAuditEvent, type CostIqAuditStore } from './manage-cost-assessment/audit';
import { withCompletionCalculation } from './manage-cost-assessment/spec-support';
import { setPermissionSource, setDomainStore } from './_shared/access';
import { setActivityStore } from './_shared/activity-recorder.mjs';
import { TIER_C_MARKERS } from './_shared/cost-iq-access';
import { evaluateFinOpsIqV3 } from '../../packages/engine-core/src/accelerators/finops-iq/v3/evaluate';

process.env.COST_IQ_RELEASE_ENVIRONMENT = 'development';
const require = createRequire(import.meta.url);
const engine = require('../../packages/engine-core/src/accelerators/cost-iq/evaluate.cjs');
setPermissionSource(async () => ({ take: ['cost-iq', 'finops-iq'], accelerators: { 'cost-iq': { take: true, full: true } } }));
setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) });

const C = { email: 'c@example.com', sub: 'sub-c', 'cognito:groups': ['Consultant'] };
const A = { email: 'a@example.com', sub: 'sub-a', 'cognito:groups': ['Admin'] };
const NOW = new Date('2026-12-10T10:00:00Z');
const REASON = 'Client supplied updated figures';
const ANSWERS = {
  'CORE-01': ['ON_PREM', 'NETWORK', 'WORKFORCE', 'EXTERNAL'], 'CTX-01': 'GBP', 'CORE-04': '25M_50M', 'CORE-05': ['INFRA', 'NETWORK', 'PEOPLE', 'EXTERNAL', 'APPS'],
  'ADP-75': 'UNMANAGED', 'ADP-37': 60, 'CORE-33': 'E', 'ADP-11': 1, 'CORE-35': 'MISMATCH', 'ADP-80': 'NOT_MEASURED', 'CORE-41': 'E',
  'BASE:SPEND': 40_000_000, 'BASE:SHARE:INFRA': 30, 'BASE:SHARE:NETWORK': 10, 'BASE:SHARE:PEOPLE': 35, 'BASE:SHARE:EXTERNAL': 15, 'BASE:SHARE:APPS': 10,
  'EV:ADP-75': 'VALIDATED', 'FEAS:F-029': 'MEDIUM'
};
const AREAS = ['Infrastructure', 'Applications', 'Network', 'Workforce'];
const LEVERS = { currency: 'GBP', internalRatePerFteMonth: 9000, levers: { 'LEV-11': { unusedAnnualCost: 800000, addressableSpend: 2000000 } } };

/** A completed FinOps IQ result that shows money, from the reference scenarios (as handler.spec.ts does). */
function finopsResult() {
  const SCENARIOS: any[] = JSON.parse(readFileSync(join(__dirname, '../../docs/cio-readiness/finops-iq/design/reference-scenarios.json'), 'utf8')).scenarios;
  const CODE: Record<string, string> = { R: 'run', W: 'walk', C: 'crawl', N: 'not_yet', U: 'unknown' };
  const REPORTS = ['cost_by_owner', 'forecast', 'anomaly_alerts', 'unit_cost_trend', 'commitment_coverage'];
  const UN08: Record<string, any> = { run: REPORTS, walk: REPORTS.slice(0, 3), crawl: REPORTS.slice(0, 1), not_yet: [], unknown: 'unknown' };
  for (const sc of SCENARIOS) {
    const answers = Object.fromEntries(Object.entries<string>(sc.inputs.answers).map(([q, c]) => [q, q === 'UN-08' ? UN08[CODE[c]] : CODE[c]]));
    const r = evaluateFinOpsIqV3({ mode: sc.mode, facts: sc.inputs.facts, answers: answers as any, assessmentDate: '2026-10-14' });
    if (r.value.moneyShown && r.value.status === 'quantified') return r;
  }
  throw new Error('no reference scenario shows money');
}

/** Stores whose writes, or audit appends, can be made to fail on demand. */
let inner: CostIqAssessmentStore;
let store: CostIqAssessmentStore & { failWrites: boolean };
let table: ReturnType<typeof memoryAuditStore>;
let audit: CostIqAuditStore & { failAppends: boolean; appends: number };
let M: (e: any) => Promise<any>, NA: (e: any) => Promise<any>;

beforeEach(async () => {
  inner = memoryStore();
  store = {
    failWrites: false,
    get: id => inner.get(id), listByRespondent: e => inner.listByRespondent(e), listAll: () => inner.listAll(),
    async create(r) { if (store.failWrites) throw new Error('DynamoDB unavailable'); return inner.create(r); },
    async update(r, o) { if (store.failWrites) throw new Error('DynamoDB unavailable'); return inner.update(r, o); }
  };
  table = memoryAuditStore();
  audit = {
    failAppends: false, appends: 0,
    async append(e) { audit.appends++; if (audit.failAppends) throw new Error('AppSync unavailable'); return table.append(e); },
    listByAssessment: id => table.listByAssessment(id)
  };
  setActivityStore({ recordAssessment: vi.fn(async () => {}), removeAssessment: vi.fn(async () => {}) } as any);
  for (const k of ['error', 'info', 'warn'] as const) vi.spyOn(console, k).mockImplementation(() => {});
  const finops = finopsMemoryStore() as any;
  await finops.create({ assessmentId: 'FIQ-0001-done', clientName: 'Example Bank', respondentEmail: C.email, status: 'completed', mode: 'workshop', engineVersion: 'x', requestJson: '{}', startedAt: '2026-10-14T00:00:00Z', completedAt: '2026-10-14T01:00:00Z', resultJson: JSON.stringify(finopsResult()) });
  M = manage(store, () => NOW, undefined, finops, audit);
  NA = narrative(store, { enabled: () => true, start: async () => {}, now: () => NOW, audit });
});

const ev = (method: string, claims: any, opts: { body?: unknown; query?: Record<string, string> } = {}): any => ({
  rawPath: '/api/cost-iq/x', headers: {}, queryStringParameters: opts.query, body: opts.body === undefined ? undefined : JSON.stringify(opts.body), isBase64Encoded: false,
  requestContext: { requestId: 'aud', http: { method, path: '/api/cost-iq/x' }, authorizer: { jwt: { claims } } }
});
const call = async (h: (e: any) => Promise<any>, e: any) => {
  const r = (await h(e)) as APIGatewayProxyStructuredResultV2;
  return { status: r.statusCode ?? 0, body: JSON.parse(String(r.body)), raw: String(r.body) };
};
const post = (who: any, body: unknown) => call(M, ev('POST', who, { body }));
const get = (who: any, query: Record<string, string>) => call(M, ev('GET', who, { query }));
const snapshot = (assessmentId: string, answers: Record<string, unknown> = ANSWERS, extra: Record<string, unknown> = {}) =>
  ({ assessmentId, selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify(answers), clientName: 'Example Bank', ...extra });

const ID = 'CIQ-audit-00001';
async function seedDraft(over: Partial<CostIqAssessmentRecord> = {}) {
  await inner.create({ assessmentId: ID, acceleratorId: 'cost-iq', releaseId: 'r', methodologyVersion: 'm', status: 'in_progress', respondentEmail: C.email, clientName: 'Example Bank',
    selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify({ 'CORE-04': '25M_50M' }), startedAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:30:00Z', ...over } as any);
}
async function seedCompleted(over: Partial<CostIqAssessmentRecord> = {}, withCalculation = true) {
  const resultJson = JSON.stringify(await engine.evaluateCostIq({ answers: ANSWERS, scope: { selectedAreas: AREAS } }));
  const rec = { assessmentId: ID, acceleratorId: 'cost-iq', releaseId: 'r', methodologyVersion: 'm', status: 'completed', respondentEmail: C.email, clientName: 'Example Bank', clientCurrency: 'GBP',
    selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify(ANSWERS), resultJson, startedAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T10:00:00Z', completedAt: '2026-12-01T10:00:00Z', ...over } as any;
  await inner.create(withCalculation ? withCompletionCalculation(rec) : rec);
}

/** Every governed action: how to set it up, run it, and which audit action it must produce. */
const CASES: { name: string; action: CostIqAuditAction; setup: () => Promise<void>; act: () => Promise<{ status: number }>; ok: number }[] = [
  { name: 'create', action: 'created', setup: async () => {}, act: () => post(C, { action: 'save', snapshot: snapshot(ID) }), ok: 200 },
  { name: 'save (consultant inputs)', action: 'consultant_inputs_changed', setup: () => seedDraft(), act: () => post(C, { action: 'save', snapshot: snapshot(ID, { 'CORE-04': '25M_50M', 'EV:CORE-04': 'EVIDENCED' }) }), ok: 200 },
  { name: 'completion', action: 'completed', setup: () => seedDraft({ answersJson: JSON.stringify(ANSWERS) }), act: () => post(C, { action: 'complete', snapshot: snapshot(ID) }), ok: 200 },
  { name: 'lever evidence', action: 'lever_evidence_changed', setup: () => seedCompleted(), act: () => post(C, { action: 'set_lever_evidence', assessmentId: ID, evidence: LEVERS, reason: REASON }), ok: 200 },
  { name: 'FinOps link', action: 'finops_linked', setup: () => seedCompleted(), act: () => post(C, { action: 'link_finops', assessmentId: ID, finopsAssessmentId: 'FIQ-0001-done', reason: REASON }), ok: 200 },
  { name: 'FinOps unlink', action: 'finops_unlinked', setup: () => seedCompleted({ finopsAssessmentId: 'FIQ-0001-done' }), act: () => post(C, { action: 'unlink_finops', assessmentId: ID, reason: REASON }), ok: 200 },
  { name: 'calculation recording', action: 'calculation_recorded', setup: () => seedCompleted({}, false), act: () => post(C, { action: 'record_calculation', assessmentId: ID, reason: REASON }), ok: 200 },
  { name: 'soft delete', action: 'soft_deleted', setup: () => seedDraft(), act: () => post(C, { action: 'delete', assessmentId: ID, reason: REASON }), ok: 200 },
  { name: 'restore', action: 'restored', setup: () => seedDraft({ deletedAt: '2026-12-02T00:00:00Z', deletedBy: C.email, deletionReason: 'Started by mistake' }), act: () => post(A, { action: 'restore', assessmentId: ID, reason: REASON }), ok: 200 },
  { name: 'AI switch on', action: 'ai_enabled', setup: () => seedCompleted(), act: () => call(NA, ev('POST', C, { body: { action: 'enable', assessmentId: ID } })), ok: 200 },
  { name: 'AI switch off', action: 'ai_disabled', setup: () => seedCompleted({ aiEnabled: true }), act: () => call(NA, ev('POST', C, { body: { action: 'disable', assessmentId: ID } })), ok: 200 },
  { name: 'narrative request', action: 'narrative_requested', setup: () => seedCompleted({ aiEnabled: true }), act: () => call(NA, ev('POST', C, { body: { action: 'generate', assessmentId: ID } })), ok: 202 }
];

const snapshotOf = async () => JSON.stringify(await inner.get(ID));
/** The record without its outbox and updatedAt, to tell whether the governed change happened. */
const content = (r: CostIqAssessmentRecord | null) => { if (!r) return null; const { auditOutboxJson, updatedAt, expiresAt, ...rest } = r; return JSON.stringify(rest); };
const inTable = (action: CostIqAuditAction) => table.all().filter(e => e.assessmentId === ID && e.action === action);
const inOutbox = async (action: CostIqAuditAction) => (readOutbox(await inner.get(ID)) ?? []).filter(e => e.action === action);
const trail = async () => (await get(A, { auditFor: ID })).body.data as CostIqAuditEvent[];

describe('WP3 review finding 1: a governed change and its audit event are stored together or not at all', () => {
  for (const c of CASES) {
    it(`${c.name}: when the assessment write fails, nothing changes and no event exists anywhere`, async () => {
      await c.setup();
      const before = await snapshotOf();
      store.failWrites = true;
      const r = await c.act();
      store.failWrites = false;
      expect(r.status).toBe(500);
      expect(await snapshotOf()).toBe(before);
      expect(inTable(c.action)).toEqual([]);
      expect(await inOutbox(c.action)).toEqual([]);
      expect(audit.appends).toBe(0);
    });

    it(`${c.name}: when the audit table fails, the change is kept with its event in the outbox, shown to Admins, and delivered once later`, async () => {
      await c.setup();
      const before = content(await inner.get(ID));
      audit.failAppends = true;
      const r = await c.act();
      expect(r.status).toBe(c.ok);
      expect(content(await inner.get(ID))).not.toBe(before);
      expect(inTable(c.action)).toEqual([]);
      const pending = await inOutbox(c.action);
      expect(pending).toHaveLength(1);
      expect(pending[0]).toMatchObject({ assessmentId: ID, actorEmail: c.action === 'restored' ? A.email : C.email, at: NOW.toISOString() });
      // The Admin's audit trail includes the undelivered event (the read cannot deliver while the table is down).
      expect((await trail()).filter(e => e.action === c.action).map(e => e.eventId)).toEqual([pending[0].eventId]);
      // The table recovers: the next read delivers the outbox, exactly once, and empties it without counting as a change.
      audit.failAppends = false;
      const updatedAt = (await inner.get(ID))!.updatedAt;
      await trail();
      await trail();
      expect(inTable(c.action).map(e => e.eventId)).toEqual([pending[0].eventId]);
      expect((await inner.get(ID))!.auditOutboxJson ?? null).toBeNull();
      expect((await inner.get(ID))!.updatedAt).toBe(updatedAt);
      expect((await trail()).filter(e => e.action === c.action)).toHaveLength(1);
    });

    it(`${c.name}: with both stores working, the event is in the table and the outbox is empty`, async () => {
      await c.setup();
      expect((await c.act()).status).toBe(c.ok);
      expect(inTable(c.action)).toHaveLength(1);
      expect((await inner.get(ID))!.auditOutboxJson ?? null).toBeNull();
    });
  }

  it('undelivered events are carried forward by the next governed write and delivered with it, each once', async () => {
    await seedDraft();
    audit.failAppends = true;
    await post(C, { action: 'save', snapshot: snapshot(ID, { 'CORE-04': '25M_50M', 'EV:CORE-04': 'EVIDENCED' }) });
    await post(C, { action: 'save', snapshot: snapshot(ID, { 'CORE-04': '25M_50M', 'EV:CORE-04': 'VALIDATED' }) });
    expect(readOutbox(await inner.get(ID))).toHaveLength(2);
    audit.failAppends = false;
    await post(C, { action: 'save', snapshot: snapshot(ID, { 'CORE-04': '25M_50M', 'EV:CORE-04': 'EVIDENCED' }) });
    expect(inTable('consultant_inputs_changed').map(e => JSON.parse(e.afterJson!)['EV:CORE-04'])).toEqual(['EVIDENCED', 'VALIDATED', 'EVIDENCED']);
    expect((await inner.get(ID))!.auditOutboxJson ?? null).toBeNull();
  });

  it('a partial delivery removes only the events that reached the table; the rest stay in the outbox', async () => {
    await seedDraft();
    audit.failAppends = true;
    await post(C, { action: 'save', snapshot: snapshot(ID, { 'CORE-04': '25M_50M', 'EV:CORE-04': 'EVIDENCED' }) });
    // The table recovers for one append only: the carried-forward event is delivered, the new one is not.
    audit.failAppends = false;
    const append = audit.append;
    let allowed = 1;
    audit.append = async e => { if (allowed-- <= 0) throw new Error('AppSync unavailable'); return append(e); };
    expect((await post(C, { action: 'delete', assessmentId: ID, reason: REASON })).status).toBe(200);
    expect(inTable('consultant_inputs_changed')).toHaveLength(1);
    expect(inTable('soft_deleted')).toEqual([]);
    expect((readOutbox(await inner.get(ID)) ?? []).map(e => e.action)).toEqual(['soft_deleted']);
    audit.append = append;
    await trail();
    expect(inTable('soft_deleted')).toHaveLength(1);
    expect((await inner.get(ID))!.auditOutboxJson ?? null).toBeNull();
  });

  it('a delivery whose clean-up loses to a newer write is redelivered without a duplicate', async () => {
    await seedDraft();
    // The clean-up write fails once (as if another request wrote first): the delivered event stays in the outbox.
    const update = inner.update.bind(inner);
    let failCleanup = true;
    inner.update = async (r, o) => { if (failCleanup && Object.keys(r).length === 3 && 'auditOutboxJson' in r) { failCleanup = false; throw new Error('conditional check failed: changed since read'); } return update(r, o); };
    await post(C, { action: 'save', snapshot: snapshot(ID, { 'CORE-04': '25M_50M', 'EV:CORE-04': 'EVIDENCED' }) });
    expect(inTable('consultant_inputs_changed')).toHaveLength(1);
    expect(readOutbox(await inner.get(ID))).toHaveLength(1);
    await trail();
    expect(inTable('consultant_inputs_changed')).toHaveLength(1);
    expect((await inner.get(ID))!.auditOutboxJson ?? null).toBeNull();
  });

  it('when the outbox is full, governed changes are refused (503) and nothing is written', async () => {
    const full = Array.from({ length: MAX_OUTBOX }, (_, i) => ({ eventId: `e-${i}`, assessmentId: ID, action: 'consultant_inputs_changed', actorEmail: C.email, actorRoles: 'Consultant', at: NOW.toISOString(), expiresAt: 1 }));
    await seedDraft({ auditOutboxJson: JSON.stringify(full) });
    audit.failAppends = true;
    const before = await snapshotOf();
    const r = await post(C, { action: 'delete', assessmentId: ID, reason: REASON });
    expect(r.status).toBe(503);
    expect(r.body.error).toBe('audit_unavailable');
    expect(await snapshotOf()).toBe(before);
    // An unreadable outbox is never overwritten either.
    await inner.update({ assessmentId: ID, auditOutboxJson: 'not json' });
    expect((await post(C, { action: 'delete', assessmentId: ID, reason: REASON })).status).toBe(503);
    expect((await inner.get(ID))!.deletedAt ?? null).toBeNull();
  });

  it('the outbox is never sent to the browser, to the owner or to an Admin', async () => {
    await seedDraft();
    audit.failAppends = true;
    await post(C, { action: 'save', snapshot: snapshot(ID, { 'CORE-04': '25M_50M', 'EV:CORE-04': 'EVIDENCED' }) });
    for (const who of [C, A]) {
      const r = await get(who, { assessmentId: ID });
      expect(r.status).toBe(200);
      expect(r.raw).not.toContain('auditOutboxJson');
    }
    expect((await get(A, { scope: 'all' })).raw).not.toContain('auditOutboxJson');
    expect((await call(M, ev('GET', C))).raw).not.toContain('auditOutboxJson');
  });

  it('no service appends an audit event or writes an assessment outside the atomic commit (source scan)', () => {
    const src = (p: string) => readFileSync(join(__dirname, p), 'utf8');
    const manageSrc = src('manage-cost-assessment/handler.ts');
    expect(manageSrc).not.toMatch(/audit\.append\(|store\.update\(|store\.create\(/);
    const narrativeSrc = src('cost-iq-narrative/handler.ts');
    expect(narrativeSrc).not.toMatch(/audit\.append\(/);
    // The narrative handler's only direct writes are the worker's outcome and a failed start: neither is a governed action.
    const direct = narrativeSrc.split('\n').filter(l => /store\.update\(/.test(l));
    expect(direct.every(l => /narrativeJson: JSON\.stringify\((stored|\{ status: 'error')/.test(l))).toBe(true);
  });
});

describe('owner decision on draft reasons: completion records a digest of the final answer set', () => {
  it('the completed event carries the sha256 of the stored answers and of the context notes, and the answer count', async () => {
    await seedDraft({ answersJson: JSON.stringify(ANSWERS) });
    expect((await post(C, { action: 'complete', snapshot: snapshot(ID, ANSWERS, { subjectiveJson: JSON.stringify({ 'CORE-04': 'note' }) }) })).status).toBe(200);
    const stored = (await inner.get(ID))!;
    const [done] = inTable('completed');
    const sha = (t: string) => createHash('sha256').update(t).digest('hex');
    expect(JSON.parse(done.afterJson!)).toEqual({ status: 'completed', answersSha256: sha(stored.answersJson), answerCount: Object.keys(ANSWERS).length, subjectiveSha256: sha(stored.subjectiveJson!) });
    expect(done.calculationRevision).toBe(1);
    expect(done.afterJson).not.toContain('25M_50M');
  });
  it('draft saves need no reason; each consultant-input change still keeps before, after, actor and time', async () => {
    await seedDraft();
    expect((await post(C, { action: 'save', snapshot: snapshot(ID, { 'CORE-04': '25M_50M', 'BASE:SPEND': 1000 }) })).status).toBe(200);
    expect(inTable('consultant_inputs_changed')).toEqual([expect.objectContaining({ actorEmail: C.email, at: NOW.toISOString(), reason: null, beforeJson: JSON.stringify({ 'BASE:SPEND': null }), afterJson: JSON.stringify({ 'BASE:SPEND': 1000 }) })]);
  });
});

describe('WP3 review finding 2: the FinOps IQ link and consultant context notes are Tier C', () => {
  it('an Admin alone sees no finopsAssessmentId on the record or the oversight list; the owner does', async () => {
    await seedCompleted({ finopsAssessmentId: 'FIQ-0001-done' });
    const admin = await get(A, { assessmentId: ID });
    expect(admin.status).toBe(200);
    expect(admin.raw).not.toContain('FIQ-0001-done');
    expect(TIER_C_MARKERS.filter(m => admin.raw.includes(m))).toEqual([]);
    const all = await get(A, { scope: 'all' });
    expect(all.raw).not.toContain('FIQ-0001-done');
    expect(all.raw).not.toContain('finopsAssessmentId');
    expect((await get(C, { assessmentId: ID })).body.data.finopsAssessmentId).toBe('FIQ-0001-done');
  });
  it('subjectiveJson: a note on a client question is Tier B (an Admin reads it); a note on a BASE, EV or FEAS question is Tier C', async () => {
    await seedCompleted({ subjectiveJson: JSON.stringify({ 'CORE-04': 'client note', 'BASE:SPEND': 'baseline note', 'EV:ADP-75': 'evidence note', 'FEAS:F-029': 'feasibility note' }) });
    const admin = await get(A, { assessmentId: ID });
    expect(JSON.parse(admin.body.data.subjectiveJson)).toEqual({ 'CORE-04': 'client note' });
    for (const t of ['baseline note', 'evidence note', 'feasibility note']) expect(admin.raw).not.toContain(t);
    expect(Object.keys(JSON.parse((await get(C, { assessmentId: ID })).body.data.subjectiveJson))).toHaveLength(4);
  });
});
