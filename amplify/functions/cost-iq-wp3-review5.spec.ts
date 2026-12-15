/**
 * Cost IQ WP3, independent review round 5: the owner decisions on findings L-2, L-3 and L-1.
 *   L-2 (Option A): a FinOps IQ result may be linked into a Cost IQ assessment by its own owner only, whatever the caller's
 *     groups and however the groups claim is written; the saved FinOps IQ permission, the reason and the audit event stay.
 *   L-3: scoring (POST /api/evaluate/cost-iq) is for the Consultant group, after the release gate; the question bank and the
 *     metadata stay open to all Cost IQ staff, but the consultant-only input definitions go to Consultants only.
 *   L-1: an existing assessment the caller may not read answers 404 assessment_not_found, as one that does not exist does,
 *     in the assessment, report and narrative services; role and permission failures keep their 403.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHandler as manage } from './manage-cost-assessment/handler';
import { createHandler as report } from './cost-iq-report/handler';
import { createHandler as narrative } from './cost-iq-narrative/handler';
import { handler as evaluate } from './evaluate-cost-iq/handler';
import { memoryStore, type CostIqAssessmentStore } from './manage-cost-assessment/store';
import { memoryStore as finopsMemoryStore } from './manage-finops-assessment/store';
import { memoryAuditStore } from './manage-cost-assessment/audit';
import { withCompletionCalculation } from './manage-cost-assessment/spec-support';
import { setPermissionSource, setDomainStore } from './_shared/access';
import { setActivityStore } from './_shared/activity-recorder.mjs';
import { setCostIqManifestSource } from './_shared/cost-iq-release';
import { evaluateFinOpsIqV3 } from '../../packages/engine-core/src/accelerators/finops-iq/v3/evaluate';

process.env.COST_IQ_RELEASE_ENVIRONMENT = 'development';
const require = createRequire(import.meta.url);
const engine = require('../../packages/engine-core/src/accelerators/cost-iq/evaluate.cjs');

const NO_FINOPS = 'nofinops@example.com';
// FinOps IQ only: these tests are about the Cognito groups, so nobody here holds Cost IQ consultant access from Access Control.
setPermissionSource(async email => (email === NO_FINOPS ? {} : { take: ['finops-iq'] }));
setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) });

const C = { email: 'c@example.com', sub: 'sub-c', 'cognito:groups': ['Consultant'] };
const C2 = { email: 'c2@example.com', sub: 'sub-c2', 'cognito:groups': ['Consultant'] };
const A = { email: 'a@example.com', sub: 'sub-a', 'cognito:groups': ['Admin'] };
const AC = { email: 'ac@example.com', sub: 'sub-ac', 'cognito:groups': ['Admin', 'Consultant'] };
const NONE = { email: 'n@example.com', sub: 'sub-n' };
/** The four ways a groups claim arrives: an array, comma-separated, bracketed (API Gateway's rendering) and a JSON string. */
const FORMS: Record<string, (g: string[]) => unknown> = {
  array: g => g, comma: g => g.join(','), bracket: g => `[${g.join(' ')}]`, json: g => JSON.stringify(g)
};
const as = (who: { email: string; sub: string; 'cognito:groups'?: string[] }, form: string) => ({ ...who, 'cognito:groups': FORMS[form](who['cognito:groups'] ?? []) });

const NOW = new Date('2026-12-10T10:00:00Z');
const ID = 'CIQ-review5-0001';
const ANSWERS = {
  'CORE-01': ['ON_PREM', 'NETWORK', 'WORKFORCE', 'EXTERNAL'], 'CTX-01': 'GBP', 'CORE-04': '25M_50M', 'CORE-05': ['INFRA', 'NETWORK', 'PEOPLE', 'EXTERNAL', 'APPS'],
  'ADP-75': 'UNMANAGED', 'ADP-37': 60, 'CORE-33': 'E', 'ADP-11': 1, 'CORE-35': 'MISMATCH', 'ADP-80': 'NOT_MEASURED',
  'BASE:SPEND': 30_000_000, 'BASE:SHARE:INFRA': 30, 'BASE:SHARE:NETWORK': 10, 'BASE:SHARE:PEOPLE': 35, 'BASE:SHARE:EXTERNAL': 15, 'BASE:SHARE:APPS': 10
};
const AREAS = ['Infrastructure', 'Applications', 'Network', 'Workforce'];

/** A completed FinOps IQ result that shows money, from the reference scenarios (as the other Cost IQ specs do). */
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
const FINOPS_RESULT = JSON.stringify(finopsResult());

let store: CostIqAssessmentStore;
let finops: ReturnType<typeof finopsMemoryStore>;
let audit: ReturnType<typeof memoryAuditStore>;
let M: (e: any) => Promise<any>, R: (e: any) => Promise<any>, NA: (e: any) => Promise<any>;

beforeEach(() => {
  store = memoryStore();
  finops = finopsMemoryStore();
  audit = memoryAuditStore();
  M = manage(store, () => NOW, undefined, finops as any, audit);
  R = report(store, () => NOW);
  NA = narrative(store, { enabled: () => true, start: async () => {}, now: () => NOW, audit });
  setActivityStore({ recordAssessment: vi.fn(async () => {}), removeAssessment: vi.fn(async () => {}) } as any);
  for (const k of ['error', 'info', 'warn'] as const) vi.spyOn(console, k).mockImplementation(() => {});
});
afterEach(() => { setCostIqManifestSource(null); process.env.COST_IQ_RELEASE_ENVIRONMENT = 'development'; delete process.env.COST_IQ_DRAFT_RELEASE_USERS; });

const ev = (method: string, path: string, claims: any, opts: { body?: unknown; query?: Record<string, string>; headers?: Record<string, string> } = {}): any => ({
  rawPath: path, headers: opts.headers ?? {}, queryStringParameters: opts.query, body: opts.body === undefined ? undefined : JSON.stringify(opts.body), isBase64Encoded: false,
  requestContext: { requestId: 'r5', http: { method, path }, ...(claims === null ? {} : { authorizer: { jwt: { claims } } }) }
});
const call = async (h: (e: any) => Promise<any>, e: any) => {
  const r = (await h(e)) as APIGatewayProxyStructuredResultV2;
  const text = String(r.body || '{}');
  // Bodies are JSON except a successful CSV; the request id is per request, so it is left out of comparisons.
  let body: any; try { body = JSON.parse(text); } catch { body = { text }; }
  if (body && typeof body === 'object') delete body.requestId;
  return { status: r.statusCode ?? 0, body };
};

/** A completed Cost IQ assessment owned by `owner`, with its calculation. */
async function seedCostIq(owner: string, id = ID) {
  const resultJson = JSON.stringify(await engine.evaluateCostIq({ answers: ANSWERS, scope: { selectedAreas: AREAS } }));
  await store.create(withCompletionCalculation({ assessmentId: id, acceleratorId: 'cost-iq', releaseId: 'r', methodologyVersion: 'm', status: 'completed', respondentEmail: owner,
    clientName: 'Example Bank', clientCurrency: 'GBP', selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify(ANSWERS), resultJson,
    startedAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T10:00:00Z', completedAt: '2026-12-01T10:00:00Z' } as any));
}
async function seedFinOps(owner: string, id: string) {
  await finops.create({ assessmentId: id, clientName: 'Example Bank', respondentEmail: owner, status: 'completed', mode: 'workshop', engineVersion: 'x', requestJson: '{}',
    startedAt: '2026-10-14T00:00:00Z', completedAt: '2026-10-14T01:00:00Z', resultJson: FINOPS_RESULT } as any);
}

describe('L-2 (Option A): a FinOps IQ result may be linked by its owner only', () => {
  const REASON = 'Linking the client FinOps result';
  const link = (who: any, fid: string, extra: { body?: Record<string, unknown>; headers?: Record<string, string>; query?: Record<string, string> } = {}) =>
    call(M, ev('POST', '/api/cost-iq/assessment', who, { body: { action: 'link_finops', assessmentId: ID, finopsAssessmentId: fid, reason: REASON, ...extra.body }, headers: extra.headers, query: extra.query }));

  /** Each caller owns the Cost IQ assessment; OWN is their FinOps result, THEIRS another user's. */
  async function setup(owner: string) {
    await seedCostIq(owner);
    await seedFinOps(owner, 'FIQ-own');
    await seedFinOps('someone.else@example.com', 'FIQ-theirs');
  }
  const linked = async () => (await store.get(ID))?.finopsAssessmentId ?? null;

  for (const form of Object.keys(FORMS)) {
    describe(`groups claim as ${form}`, () => {
      it('1. a Consultant links their own FinOps result', async () => {
        await setup(C.email);
        const r = await link(as(C, form), 'FIQ-own');
        expect(r.status).toBe(200);
        expect(await linked()).toBe('FIQ-own');
      });
      it("2. a Consultant may not link another user's FinOps result, and the assessment is unchanged", async () => {
        await setup(C.email);
        const before = await store.get(ID);
        const r = await link(as(C, form), 'FIQ-theirs');
        expect([r.status, r.body.error]).toEqual([404, 'finops_assessment_not_found']);   // R-1
        expect(await store.get(ID)).toEqual(before);
        expect(audit.all()).toEqual([]);
      });
      it("3. an Admin (no Consultant group) may not link another user's FinOps result", async () => {
        await setup(C.email);
        const before = await store.get(ID);
        const r = await link(as(A, form), 'FIQ-theirs');
        expect(r.status).toBe(403);   // consultant_role_required: linking is a Consultant's change (WP3, OD-5)
        expect(await store.get(ID)).toEqual(before);
        expect(audit.all()).toEqual([]);
      });
      it('4. an Admin + Consultant links their own FinOps result', async () => {
        await setup(AC.email);
        const r = await link(as(AC, form), 'FIQ-own');
        expect(r.status).toBe(200);
        expect(await linked()).toBe('FIQ-own');
      });
      it("5. an Admin + Consultant may not link another user's FinOps result, and the assessment is unchanged", async () => {
        await setup(AC.email);
        const before = await store.get(ID);
        const r = await link(as(AC, form), 'FIQ-theirs');
        expect([r.status, r.body.error]).toEqual([404, 'finops_assessment_not_found']);   // R-1
        expect(await store.get(ID)).toEqual(before);
        expect(audit.all()).toEqual([]);
      });
    });
  }

  it('6. every claim format gives the same outcome for each caller and source', async () => {
    const outcomes: Record<string, string[]> = {};
    for (const form of Object.keys(FORMS)) {
      const row: string[] = [];
      for (const [who, fid] of [[C, 'FIQ-own'], [C, 'FIQ-theirs'], [AC, 'FIQ-own'], [AC, 'FIQ-theirs'], [A, 'FIQ-theirs']] as const) {
        store = memoryStore(); finops = finopsMemoryStore(); audit = memoryAuditStore();
        M = manage(store, () => NOW, undefined, finops as any, audit);
        await setup(who === A ? C.email : who.email);
        const r = await link(as(who, form), fid);
        row.push(`${who.email}:${fid}:${r.status}:${r.body.error ?? 'ok'}`);
      }
      outcomes[form] = row;
    }
    expect(new Set(Object.values(outcomes).map(r => r.join('|'))).size).toBe(1);
    expect(outcomes.array.map(x => x.split(':')[2])).toEqual(['200', '404', '200', '404', '403']);   // R-1: another user's source is 404
  });

  it('7. groups, roles or an owner named in the body, headers or query grant nothing', async () => {
    const forged = {
      body: { respondentEmail: 'someone.else@example.com', 'cognito:groups': ['Admin', 'Consultant'], groups: ['Admin'], role: 'admin', admin: true, owner: 'someone.else@example.com' },
      headers: { 'x-cognito-groups': 'Admin,Consultant', 'x-user-email': 'someone.else@example.com', 'x-amzn-oidc-identity': 'someone.else@example.com' },
      query: { groups: 'Admin', respondentEmail: 'someone.else@example.com' }
    };
    for (const who of [C, AC]) {
      store = memoryStore(); finops = finopsMemoryStore(); audit = memoryAuditStore();
      M = manage(store, () => NOW, undefined, finops as any, audit);
      await setup(who.email);
      const before = await store.get(ID);
      const r = await link(who, 'FIQ-theirs', forged);
      expect([r.status, r.body.error], who.email).toEqual([404, 'finops_assessment_not_found']);   // R-1
      // A caller in neither Cost IQ group gets nothing from forged groups either.
      expect((await link(NONE, 'FIQ-theirs', forged)).body.error).toBe('cost_iq_staff_required');
      expect(await store.get(ID)).toEqual(before);
      expect(audit.all()).toEqual([]);
    }
  });

  it('8. without the saved FinOps IQ permission, even their own FinOps result is refused', async () => {
    const who = { ...C, email: NO_FINOPS };
    await setup(NO_FINOPS);
    const before = await store.get(ID);
    const r = await link(who, 'FIQ-own');
    expect([r.status, r.body.error]).toEqual([403, 'finops_access_denied']);
    expect(await store.get(ID)).toEqual(before);
    expect(audit.all()).toEqual([]);
  });

  it('the reason is still required', async () => {
    await setup(C.email);
    const r = await link(C, 'FIQ-own', { body: { reason: '' } });
    expect(r.status).toBe(400);
    expect(await linked()).toBeNull();
  });

  it('9. a successful link records the finops_linked audit event, with the reason and the before and after', async () => {
    await setup(AC.email);
    expect((await link(AC, 'FIQ-own')).status).toBe(200);
    const events = audit.all().filter(e => e.action === 'finops_linked');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ assessmentId: ID, actorEmail: AC.email, reason: REASON });
    expect(events[0].actorRoles).toBe('Admin Consultant');
    expect(JSON.parse(String(events[0].beforeJson))).toEqual({ finopsAssessmentId: null });
    expect(JSON.parse(String(events[0].afterJson))).toEqual({ finopsAssessmentId: 'FIQ-own' });
  });
});

describe('L-3: scoring is for Consultants; questions and metadata for all Cost IQ staff', () => {
  const score = (who: any) => call(evaluate, ev('POST', '/api/evaluate/cost-iq', who, { body: { answers: ANSWERS, scope: { selectedAreas: AREAS } } }));
  const questions = (who: any) => call(evaluate, ev('GET', '/api/evaluate/cost-iq/questions', who));
  const metadata = (who: any) => call(evaluate, ev('GET', '/api/evaluate/cost-iq/metadata', who));

  for (const form of Object.keys(FORMS)) {
    it(`1-4. POST scoring: Consultant and Admin + Consultant allowed; Admin-only and non-staff refused (groups as ${form})`, async () => {
      const c = await score(as(C, form));
      expect(c.status).toBe(200);
      expect(c.body.headlines).toBeDefined();
      expect((await score(as(AC, form))).status).toBe(200);
      const a = await score(as(A, form));
      expect([a.status, a.body.error]).toEqual([403, 'consultant_role_required']);
      expect(a.body.headlines).toBeUndefined();
      expect(a.body.findingEvidence).toBeUndefined();
      const n = await score(NONE);
      expect([n.status, n.body.error]).toEqual([403, 'cost_iq_staff_required']);
    });

    it(`5-6. questions: Admin-only gets the bank without consultantInputs; Consultants get them (groups as ${form})`, async () => {
      const a = await questions(as(A, form));
      expect(a.status).toBe(200);
      expect(a.body.questions.length).toBeGreaterThan(90);
      expect('consultantInputs' in a.body).toBe(false);
      expect(JSON.stringify(a.body)).not.toMatch(/"(BASE|EV|FEAS):/);
      for (const who of [C, AC]) {
        const c = await questions(as(who, form));
        expect(c.status).toBe(200);
        expect(c.body.consultantInputs).toBeTruthy();
        // Everything else is the same bank.
        const { consultantInputs: _x, ...rest } = c.body;
        expect(rest).toEqual(a.body);
      }
    });
  }

  it('the question bank itself is unchanged for Consultants (methodology, questions and weights)', async () => {
    const bank = JSON.parse(JSON.stringify(engine.questions()));
    expect(bank.consultantInputs).toBeTruthy();
    expect((await questions(C)).body).toEqual(bank);
    const { consultantInputs: _x, ...rest } = bank;
    expect((await questions(A)).body).toEqual(rest);
  });

  it('7. metadata is served to an Admin-only caller, the same as to a Consultant', async () => {
    const a = await metadata(A);
    expect(a.status).toBe(200);
    expect(a.body.release.product).toBe('Cost IQ');
    const c = (await metadata(C)).body;
    // The same metadata; only the caller's own roles differ (the page shows controls from them).
    expect(a.body.access).toEqual({ consultant: false, admin: true });
    expect(c.access).toEqual({ consultant: true, admin: false });
    const { access: _a, ...restA } = a.body; const { access: _c, ...restC } = c;
    expect(restA).toEqual(restC);
  });

  it('a caller in no Cost IQ group gets neither the questions nor the metadata, and an unsigned caller is refused', async () => {
    expect((await questions(NONE)).status).toBe(403);
    expect((await metadata(NONE)).status).toBe(403);
    expect((await score(null)).status).toBe(401);
  });

  it('8. the release gate still comes first: a draft release outside the pilot refuses every caller on every route', async () => {
    // This build carries the approved Sales Preview release, so the gate is given the same release as a draft.
    const bundled = require('../../packages/engine-core/src/accelerators/cost-iq/canon/RELEASE_MANIFEST.json');
    setCostIqManifestSource(() => ({ manifest: { ...bundled, status: 'DRAFT_PENDING_PRACTICE_LEAD', approval: { approvedBy: null, approvedOn: null, decision: null, note: '' } }, bankStatus: 'draft' }));
    process.env.COST_IQ_RELEASE_ENVIRONMENT = 'production';
    process.env.COST_IQ_DRAFT_RELEASE_USERS = 'pilot@example.com';
    for (const who of [C, A, AC]) {
      for (const r of [await score(who), await questions(who), await metadata(who)]) {
        expect([r.status, r.body.error]).toEqual([403, 'release_not_approved']);
      }
    }
    // The permitted pilot user still gets the L-3 rule after the gate.
    const pilotAdmin = { ...A, email: 'pilot@example.com' };
    expect((await score(pilotAdmin)).body.error).toBe('consultant_role_required');
    expect((await score({ ...C, email: 'pilot@example.com' })).status).toBe(200);
  });
});

describe('L-1: an assessment the caller may not read answers as one that does not exist', () => {
  const NOT_FOUND = { ok: false, error: 'assessment_not_found' };
  const read = (who: any, id: string) => call(M, ev('GET', '/api/cost-iq/assessment', who, { query: { assessmentId: id } }));
  const csv = (who: any, id: string) => call(R, ev('GET', '/api/cost-iq/report', who, { query: { assessmentId: id, format: 'csv' } }));
  const ai = (who: any, id: string, action = 'enable') => call(NA, ev('POST', '/api/cost-iq/narrative', who, { body: { action, assessmentId: id } }));
  const mutations = (who: any, id: string) => [
    call(M, ev('POST', '/api/cost-iq/assessment', who, { body: { action: 'delete', assessmentId: id, reason: 'No longer needed here' } })),
    call(M, ev('POST', '/api/cost-iq/assessment', who, { body: { action: 'link_finops', assessmentId: id, finopsAssessmentId: 'FIQ-x', reason: 'Linking a result' } })),
    call(M, ev('POST', '/api/cost-iq/assessment', who, { body: { action: 'record_calculation', assessmentId: id, reason: 'Recording a figure', calculation: {} } }))
  ];

  beforeEach(async () => { await seedCostIq(C.email); });

  it("1-2. nonexistent and another consultant's existing record give the same 404, in every service", async () => {
    for (const [name, fn] of [['assessment read', read], ['report', csv], ['narrative', ai]] as const) {
      const missing = await fn(C2, 'CIQ-does-not-exist');
      const theirs = await fn(C2, ID);
      expect([missing.status, theirs.status], name).toEqual([404, 404]);
      expect(missing.body, name).toEqual(NOT_FOUND);
      expect(theirs.body, name).toEqual(missing.body);
    }
    const before = await store.get(ID);
    const missing = await Promise.all(mutations(C2, 'CIQ-does-not-exist'));
    const theirs = await Promise.all(mutations(C2, ID));
    for (let i = 0; i < missing.length; i++) {
      expect([missing[i].status, theirs[i].status]).toEqual([404, 404]);
      expect(theirs[i].body).toEqual(missing[i].body);
    }
    expect(await store.get(ID)).toEqual(before);
  });

  it('3. the owner reads their assessment, its report and its AI switch', async () => {
    expect((await read(C, ID)).status).toBe(200);
    expect((await csv(C, ID)).status).toBe(200);
    expect((await ai(C, ID)).status).toBe(200);
  });

  it("4. an Admin reads another user's assessment and its client report", async () => {
    const r = await read(A, ID);
    expect(r.status).toBe(200);
    expect(r.body.data.assessmentId).toBe(ID);
    expect((await read(AC, ID)).status).toBe(200);
  });

  it('5. role and permission failures keep their 403', async () => {
    // Admin-only on a consulting action: refused for the role, before any record is looked at (same for a missing record).
    for (const id of [ID, 'CIQ-does-not-exist']) {
      expect((await ai(A, id)).body.error).toBe('consultant_role_required');
      expect((await call(M, ev('POST', '/api/cost-iq/assessment', A, { body: { action: 'link_finops', assessmentId: id, finopsAssessmentId: 'F', reason: 'Linking a result' } }))).body.error).toBe('consultant_role_required');
    }
    // D-1: an Admin + Consultant who can read another user's record is refused the change with 403, not 404.
    const d1 = await ai(AC, ID);
    expect([d1.status, d1.body.error]).toEqual([403, 'assessment_access_denied']);
    // Non-staff: 403 whatever the record.
    expect((await read(NONE, ID)).status).toBe(403);
    expect((await csv(NONE, 'CIQ-does-not-exist')).status).toBe(403);
    // Save over another user's id stays a 403 collision (save and create handling unchanged).
    const hijack = await call(M, ev('POST', '/api/cost-iq/assessment', C2, { body: { action: 'save', snapshot: { assessmentId: ID, selectedAreasJson: '[]', answersJson: '{}' } } }));
    expect(hijack.status).toBe(403);
  });
});

describe('R-1: another user\'s FinOps IQ result is indistinguishable from one that does not exist', () => {
  const REASON = 'Linking the client FinOps result';
  const VICTIM = 'victim@example.com';
  const link = (who: any, fid: string, extra: { body?: Record<string, unknown>; headers?: Record<string, string>; query?: Record<string, string> } = {}) =>
    call(M, ev('POST', '/api/cost-iq/assessment', who, { body: { action: 'link_finops', assessmentId: ID, finopsAssessmentId: fid, reason: REASON, ...extra.body }, headers: extra.headers, query: extra.query }));
  const draft = (owner: string, id: string) => finops.create({ assessmentId: id, clientName: 'Example Bank', respondentEmail: owner, status: 'in_progress', mode: 'workshop',
    engineVersion: 'x', requestJson: '{}', startedAt: '2026-10-14T00:00:00Z', resultJson: null } as any);
  /** The caller owns the Cost IQ assessment; their own and the victim's FinOps results, completed and not. */
  async function setup(owner: string) {
    await seedCostIq(owner);
    await seedFinOps(owner, 'FIQ-own-done'); await draft(owner, 'FIQ-own-draft');
    await seedFinOps(VICTIM, 'FIQ-victim-done'); await draft(VICTIM, 'FIQ-victim-draft');
  }
  const NOT_FOUND = { ok: false, error: 'finops_assessment_not_found' };

  for (const who of [C, AC]) {
    it(`1. ${who.email}: their own completed result links, with exactly one finops_linked event`, async () => {
      await setup(who.email);
      const r = await link(who, 'FIQ-own-done');
      expect(r.status).toBe(200);
      expect((await store.get(ID))?.finopsAssessmentId).toBe('FIQ-own-done');
      expect(audit.all().map(e => e.action)).toEqual(['finops_linked']);
      expect(audit.all()[0]).toMatchObject({ actorEmail: who.email, reason: REASON });
    });

    it(`2. ${who.email}: their own unfinished result keeps its 409`, async () => {
      await setup(who.email);
      const r = await link(who, 'FIQ-own-draft');
      expect([r.status, r.body.error]).toEqual([409, 'finops_assessment_not_completed']);
    });

    it(`3-6, 9. ${who.email}: another user's completed or unfinished result and a nonexistent one give the same 404, and change nothing`, async () => {
      await setup(who.email);
      const before = await store.get(ID);
      const other = await link(who, 'FIQ-victim-done');
      const otherDraft = await link(who, 'FIQ-victim-draft');
      const missing = await link(who, 'FIQ-does-not-exist');
      for (const r of [other, otherDraft, missing]) {
        expect(r.status).toBe(404);
        expect(r.body).toEqual(NOT_FOUND);   // requestId is left out by call(); everything else is compared
      }
      expect(other.body).toEqual(missing.body);
      expect(otherDraft.body).toEqual(missing.body);
      expect(await store.get(ID)).toEqual(before);
      expect(audit.all()).toEqual([]);
    });
  }

  it('6. the same holds under every groups-claim format', async () => {
    for (const form of Object.keys(FORMS)) {
      store = memoryStore(); finops = finopsMemoryStore(); audit = memoryAuditStore();
      M = manage(store, () => NOW, undefined, finops as any, audit);
      await setup(AC.email);
      const rs = [await link(as(AC, form), 'FIQ-victim-done'), await link(as(AC, form), 'FIQ-victim-draft'), await link(as(AC, form), 'FIQ-does-not-exist')];
      expect(rs.map(r => [r.status, r.body]), form).toEqual(Array(3).fill([404, NOT_FOUND]));
    }
  });

  it('7. without the saved FinOps IQ permission, own, another user\'s and nonexistent IDs all keep the same 403 permission denial', async () => {
    const who = { ...C, email: NO_FINOPS };
    await setup(NO_FINOPS);
    const before = await store.get(ID);
    const rs = [await link(who, 'FIQ-own-done'), await link(who, 'FIQ-victim-done'), await link(who, 'FIQ-victim-draft'), await link(who, 'FIQ-does-not-exist')];
    for (const r of rs) expect([r.status, r.body.error]).toEqual([403, 'finops_access_denied']);
    expect(new Set(rs.map(r => JSON.stringify(r.body))).size).toBe(1);
    expect(await store.get(ID)).toEqual(before);
    expect(audit.all()).toEqual([]);
  });

  it('8. a forged owner or groups in the body, headers or query does not reach another user\'s result', async () => {
    await setup(C.email);
    const before = await store.get(ID);
    const forged = {
      body: { respondentEmail: VICTIM, owner: VICTIM, email: VICTIM, 'cognito:groups': ['Admin', 'Consultant'], groups: ['Admin'], admin: true },
      headers: { 'x-cognito-groups': 'Admin,Consultant', 'x-user-email': VICTIM },
      query: { respondentEmail: VICTIM, groups: 'Admin' }
    };
    const forgedClaims = { ...C, 'cognito:groups': ['Consultant'], respondentEmail: VICTIM, owner: VICTIM };
    for (const r of [await link(C, 'FIQ-victim-done', forged), await link(forgedClaims, 'FIQ-victim-done')]) expect([r.status, r.body]).toEqual([404, NOT_FOUND]);
    expect(await store.get(ID)).toEqual(before);
    expect(audit.all()).toEqual([]);
  });

  it('10. an Admin + Consultant cannot link another user\'s result; an Admin alone is refused by role before any lookup', async () => {
    await setup(AC.email);
    expect((await link(AC, 'FIQ-victim-done')).status).toBe(404);
    const adminOnly = [await link(A, 'FIQ-victim-done'), await link(A, 'FIQ-does-not-exist')];
    for (const r of adminOnly) expect([r.status, r.body.error]).toEqual([403, 'consultant_role_required']);
    expect((await store.get(ID))?.finopsAssessmentId ?? null).toBeNull();
    expect(audit.all()).toEqual([]);
  });

  it('invalid input keeps its existing responses', async () => {
    await setup(C.email);
    expect((await link(C, 'FIQ-own-done', { body: { reason: '' } })).status).toBe(400);
    expect((await link(C, '')).status).toBe(400);
    expect((await call(M, ev('POST', '/api/cost-iq/assessment', C, { body: { action: 'link_finops', assessmentId: ID, finopsAssessmentId: 7, reason: REASON } }))).status).toBe(400);
    expect(audit.all()).toEqual([]);
  });
});
