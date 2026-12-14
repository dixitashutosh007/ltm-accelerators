/**
 * Cost IQ WP2.1: one input contract, enforced the same way by the scoring API (POST /api/evaluate/cost-iq) and by the
 * assessment API's save and complete (POST /api/cost-iq/assessment), through the real handlers.
 *   - The same refused input gives the same 400 invalid_input with the same { path, code } list on every route.
 *   - A refused request has no side effect: no record created or changed, no audit event, no activity update.
 *   - Evidence cannot come in with the answers (answers._evidence) or as a side field (evidence, options, feasibilityEvidence).
 *   - The spend split: each share is 0-100 on its own; the total must be 95-105 to score or complete, not to save a draft.
 *   - Errors carry codes only: no stack trace, no internal message.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { handler as evaluate } from './evaluate-cost-iq/handler';
import { createHandler as manage } from './manage-cost-assessment/handler';
import { memoryStore, type CostIqAssessmentStore } from './manage-cost-assessment/store';
import { memoryAuditStore } from './manage-cost-assessment/audit';
import { setPermissionSource, setDomainStore } from './_shared/access';
import { setActivityStore } from './_shared/activity-recorder.mjs';

process.env.COST_IQ_RELEASE_ENVIRONMENT = 'development';
setPermissionSource(async () => ({ take: ['cost-iq'], accelerators: { 'cost-iq': { take: true, full: true } } }));
setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) });

const C = { email: 'c@example.com', sub: 'sub-c', 'cognito:groups': ['Consultant'] };
const NOW = new Date('2026-12-13T10:00:00Z');
const AREAS = ['Infrastructure', 'Applications'];
const VALID = { 'CORE-01': ['ON_PREM'], 'CTX-01': 'GBP', 'CORE-04': '25M_50M', 'CORE-05': ['INFRA', 'APPS'], 'ADP-37': 60, 'ADP-11': 1, 'BASE:SPEND': 30_000_000 };

let store: CostIqAssessmentStore;
let audit: ReturnType<typeof memoryAuditStore>;
let activity: { recordAssessment: any; removeAssessment: any };
let M: ReturnType<typeof manage>;
let n = 0;

type Res = { status: number; body: any; raw: string };
const ev = (path: string, body: unknown): any => ({
  rawPath: path, headers: {}, body: JSON.stringify(body), isBase64Encoded: false,
  requestContext: { requestId: 'wp2', http: { method: 'POST', path }, authorizer: { jwt: { claims: C } } }
});
const run = async (h: (e: any) => Promise<any>, e: any): Promise<Res> => {
  const r = (await h(e)) as APIGatewayProxyStructuredResultV2; const raw = String(r.body);
  return { status: r.statusCode ?? 0, body: JSON.parse(raw), raw };
};
const score = (answers: unknown, scope: unknown = { selectedAreas: AREAS }, extra: Record<string, unknown> = {}) =>
  run(evaluate, ev('/api/evaluate/cost-iq', { answers, scope, ...extra }));
const snapshot = (id: string, answers: unknown, over: Record<string, unknown> = {}) => ({
  assessmentId: id, releaseId: 'r', methodologyVersion: 'm', clientName: 'Example Bank', clientCurrency: 'GBP',
  selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify(answers), subjectiveJson: '{}', startedAt: '2026-12-13T09:00:00Z', ...over
});
const save = (id: string, answers: unknown, over: Record<string, unknown> = {}) => run(M, ev('/api/cost-iq/assessment', { action: 'save', snapshot: snapshot(id, answers, over) }));
const complete = (id: string, answers: unknown, over: Record<string, unknown> = {}) => run(M, ev('/api/cost-iq/assessment', { action: 'complete', snapshot: snapshot(id, answers, over) }));
const fresh = () => `CIQ-wp2-${String(++n).padStart(4, '0')}`;

/** Refused the same way on all three routes, with nothing written. */
async function refusedEverywhere(answers: unknown, expected: { path: string; code: string }[], opts: { draftAccepts?: boolean } = {}) {
  const recorded = activity.recordAssessment.mock.calls.length;
  const a = await score(answers);
  expect(a.status).toBe(400);
  expect(a.body.error).toBe('invalid_input');
  expect(a.body.errors).toEqual(expected);
  for (const [action, call] of [['save', save], ['complete', complete]] as const) {
    if (action === 'save' && opts.draftAccepts) continue;
    const id = fresh(); const events = audit.all().length;
    const r = await call(id, answers);
    expect(r.status, action).toBe(400);
    expect(r.body).toEqual({ ok: false, error: 'invalid_input', errors: expected, requestId: 'wp2' });
    expect(await store.get(id), action).toBeNull();
    expect(audit.all().length).toBe(events);
  }
  expect(activity.recordAssessment.mock.calls.length).toBe(recorded);
}

beforeEach(() => {
  store = memoryStore(); audit = memoryAuditStore(); n = 0;
  M = manage(store, () => NOW, undefined, undefined, audit);
  activity = { recordAssessment: vi.fn(async () => {}), removeAssessment: vi.fn(async () => {}) };
  setActivityStore(activity as any);
  for (const k of ['error', 'info', 'warn'] as const) vi.spyOn(console, k).mockImplementation(() => {});
});

describe('Cost IQ WP2.1: valid input is accepted on every route', () => {
  it('scores, saves and completes the same valid answers', async () => {
    expect((await score(VALID)).status).toBe(200);
    const id = fresh();
    expect((await save(id, VALID)).status).toBe(200);
    expect((await complete(id, VALID)).status).toBe(200);
    expect((await store.get(id))!.status).toBe('completed');
  });
});

describe('Cost IQ WP2.1: schema and type validation, the same on every route', () => {
  it.each([
    ['an unknown question', { ...VALID, A1: 'x' }, [{ path: 'answers.A1', code: 'unknown_key' }]],
    ['an option the question does not have', { ...VALID, 'CORE-04': '1B_PLUS' }, [{ path: 'answers.CORE-04', code: 'not_option' }]],
    ['a list answer with a foreign option', { ...VALID, 'CORE-01': ['ON_PREM', 'MARS'] }, [{ path: 'answers.CORE-01', code: 'not_option_list' }]],
    ['a repeated option', { ...VALID, 'CORE-01': ['ON_PREM', 'ON_PREM'] }, [{ path: 'answers.CORE-01', code: 'duplicate_option' }]],
    ['a slider given as a numeric string', { ...VALID, 'ADP-37': '60' }, [{ path: 'answers.ADP-37', code: 'not_number' }]],
    ['an object where an option belongs', { ...VALID, 'CORE-04': { $ne: null } }, [{ path: 'answers.CORE-04', code: 'not_option' }]],
    ['a zero exact spend', { ...VALID, 'BASE:SPEND': 0 }, [{ path: 'answers.BASE:SPEND', code: 'out_of_range' }]],
    ['a negative exact spend', { ...VALID, 'BASE:SPEND': -1 }, [{ path: 'answers.BASE:SPEND', code: 'out_of_range' }]],
    ['a spend given as text', { ...VALID, 'BASE:SPEND': '40000000' }, [{ path: 'answers.BASE:SPEND', code: 'not_number' }]],
    ['an evidence level the methodology does not have', { ...VALID, 'EV:ADP-75': 'TRUST_ME' }, [{ path: 'answers.EV:ADP-75', code: 'not_option' }]],
    ['evidence for a question that does not exist', { ...VALID, 'EV:NOPE-1': 'VALIDATED' }, [{ path: 'answers.EV:NOPE-1', code: 'unknown_key' }]],
    ['feasibility for a finding that does not exist', { ...VALID, 'FEAS:F-999': 'LOW' }, [{ path: 'answers.FEAS:F-999', code: 'unknown_key' }]]
  ])('refuses %s', async (_label, answers, expected) => {
    await refusedEverywhere(answers, expected);
  });

  it('refuses answers that are not an object, and an unknown focus area', async () => {
    const a = await score(['CORE-04']);
    expect(a.status).toBe(400);
    expect(a.body.errors).toEqual([{ path: 'answers', code: 'not_object' }]);
    const b = await score(VALID, { selectedAreas: ['Cloud'] });
    expect(b.body.errors).toEqual([{ path: 'scope.selectedAreas[0]', code: 'unknown_area' }]);
    const id = fresh();
    const c = await save(id, VALID, { selectedAreasJson: JSON.stringify(['Cloud']) });
    expect(c.status).toBe(400);
    expect(c.body.error).toBe('invalid_input');
    expect(await store.get(id)).toBeNull();
  });

  it('refuses a note on an unknown key, and a note that is not text', async () => {
    for (const notes of [{ A1: 'x' }, { 'CORE-04': 5 }]) {
      const id = fresh();
      const r = await save(id, VALID, { subjectiveJson: JSON.stringify(notes) });
      expect(r.status).toBe(400);
      expect(r.body.error).toBe('invalid_input');
      expect(await store.get(id)).toBeNull();
    }
  });

  it('does not change an existing draft when a later save is refused', async () => {
    const id = fresh();
    expect((await save(id, VALID)).status).toBe(200);
    const before = await store.get(id); const events = audit.all().length;
    expect((await save(id, { ...VALID, A1: 'x' })).status).toBe(400);
    expect((await complete(id, { ...VALID, 'ADP-37': 1000 })).status).toBe(400);
    expect(await store.get(id)).toEqual(before);
    expect(audit.all().length).toBe(events);
  });

  it('answers with codes only: no stack trace and no internal message', async () => {
    for (const r of [await score({ _evidence: { x: 1 } }), await save(fresh(), { 'ADP-37': 'x' }), await complete(fresh(), { A1: 1 })]) {
      expect(r.raw).not.toMatch(/\bat\s+\S+\s+\(|Error:|\.cjs|\.ts\b|stack/);
      for (const e of r.body.errors) expect(Object.keys(e).sort()).toEqual(['code', 'path']);
    }
  });
});

describe('Cost IQ WP2.1: evidence cannot be supplied with the answers or beside them', () => {
  it('refuses answers._evidence on every route (it used to open evidence gates on completion)', async () => {
    await refusedEverywhere({ ...VALID, _evidence: { 'F-009': ['asset inventory'] } }, [{ path: 'answers._evidence', code: 'reserved_key' }]);
  });

  it('refuses any other reserved key', async () => {
    await refusedEverywhere({ ...VALID, __proto__x: 1 }, [{ path: 'answers.__proto__x', code: 'reserved_key' }]);
  });

  it.each(['evidence', 'options', 'feasibilityEvidence'])('the scoring API refuses a top-level %s field', async field => {
    const r = await score(VALID, { selectedAreas: AREAS }, { [field]: { 'F-009': ['asset inventory'] } });
    expect(r.status).toBe(400);
    expect(r.body.errors).toEqual([{ path: field, code: 'unsupported_field' }]);
  });

  it('the scoring API refuses evidence placed inside scope', async () => {
    const r = await score(VALID, { selectedAreas: AREAS, evidence: { 'F-009': ['asset inventory'] } });
    expect(r.status).toBe(400);
    expect(r.body.errors).toEqual([{ path: 'scope.evidence', code: 'unsupported_field' }]);
  });
});

describe('Cost IQ WP2.1: spend split, each share and the total', () => {
  const split = (shares: Record<string, number>) => ({ ...VALID, ...Object.fromEntries(Object.entries(shares).map(([k, v]) => [`BASE:SHARE:${k}`, v])) });

  it('refuses a single share above 100 even when the total looks right (103% and 0%)', async () => {
    await refusedEverywhere(split({ INFRA: 103, APPS: 0 }), [{ path: 'answers.BASE:SHARE:INFRA', code: 'out_of_range' }]);
  });

  it('refuses a negative share and a share for a category the bank does not have', async () => {
    await refusedEverywhere(split({ INFRA: 110, APPS: -10 }), [{ path: 'answers.BASE:SHARE:INFRA', code: 'out_of_range' }, { path: 'answers.BASE:SHARE:APPS', code: 'out_of_range' }]);
    await refusedEverywhere(split({ INFRA: 100, MOON: 0 }), [{ path: 'answers.BASE:SHARE:MOON', code: 'unknown_key' }]);
  });

  it('refuses a total outside 95-105 to score or complete, but lets a draft be saved while it is being entered', async () => {
    for (const shares of [{ INFRA: 50, APPS: 44.9 }, { INFRA: 60, APPS: 45.1 }]) {
      await refusedEverywhere(split(shares), [{ path: 'answers.BASE:SHARE:*', code: 'share_total' }], { draftAccepts: true });
      expect((await save(fresh(), split(shares))).status).toBe(200);
    }
  });

  it('accepts the boundaries, 95 and 105, on every route', async () => {
    for (const shares of [{ INFRA: 50, APPS: 45 }, { INFRA: 60, APPS: 45 }]) {
      expect((await score(split(shares))).status).toBe(200);
      const id = fresh();
      expect((await save(id, split(shares))).status).toBe(200);
      expect((await complete(id, split(shares))).status).toBe(200);
    }
  });
});
