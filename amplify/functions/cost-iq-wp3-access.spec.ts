/**
 * Cost IQ WP3: access control, assessment governance and audit (blueprint §5.2 and §7 sets T-AC, T-EV, T-DEL; owner decisions
 * OWN-1 to OWN-3, OD-1 to OD-6, D-1, D-2, D-4 of 10 Dec 2026).
 *
 * The real handlers are driven with forged tokens, bodies, query strings and headers, as a direct API caller would send them.
 * Six identities: U (no identity), N (signed in, in neither group), C (Consultant), A (Admin only), AC (Admin + Consultant),
 * S (a SUPER_ADMIN_EMAILS address in neither group). Everyone holds a Cost IQ view permission only, which is not consultant access
 * (owner decision of 15 Dec 2026; a Take or Full grant is, tested in cost-iq-access-control.spec.ts). Group claims are sent in
 * the four forms API Gateway and Cognito produce.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createHandler as manage } from './manage-cost-assessment/handler';
import { createHandler as report } from './cost-iq-report/handler';
import { createHandler as narrative } from './cost-iq-narrative/handler';
import { memoryStore, type CostIqAssessmentStore } from './manage-cost-assessment/store';
import { memoryAuditStore, type CostIqAuditStore } from './manage-cost-assessment/audit';
import { withCompletionCalculation } from './manage-cost-assessment/spec-support';
import { setPermissionSource, setDomainStore } from './_shared/access';
import { setActivityStore } from './_shared/activity-recorder.mjs';
import { cognitoGroups, costIqIdentity, parseReason, withCostIqStaff, withoutTierC, TIER_C_MARKERS } from './_shared/cost-iq-access';
import { readCalculations } from '../../packages/engine-core/src/accelerators/cost-iq/calculation';

// These tests cover access, not the client-edition switch (Sales Preview condition 3, tested in
// cost-iq-report/client-editions.spec.ts): they run with client editions enabled, as a deployment would after counsel review.
process.env.COST_IQ_CLIENT_EDITIONS = 'enabled';

process.env.COST_IQ_RELEASE_ENVIRONMENT = 'development';
process.env.SUPER_ADMIN_EMAILS = 'boss@example.com';

const require = createRequire(import.meta.url);
const engine = require('../../packages/engine-core/src/accelerators/cost-iq/evaluate.cjs');
// Everyone may view Cost IQ and use FinOps IQ. Viewing Cost IQ must not stand in for consultant access (AC-01; owner decision of
// 15 Dec 2026: only Take or Full does).
setPermissionSource(async () => ({ take: ['finops-iq'], view: ['cost-iq', '*'], accelerators: { 'finops-iq': { take: true } } }));
setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) });

const id = (email: string, groups?: unknown) => ({ email, sub: `sub-${email}`, ...(groups === undefined ? {} : { 'cognito:groups': groups }) });
const C = id('c@example.com', ['Consultant']);
const C2 = id('c2@example.com', '[Consultant]');
const A = id('a@example.com', ['Admin']);
const AC = id('ac@example.com', '[Admin Consultant]');
const N = id('n@example.com');
const S = id('boss@example.com');
const NOW = new Date('2026-12-10T10:00:00Z');

const COMPLETED = 'CIQ-wp3-completed';
const DRAFT = 'CIQ-wp3-draft-0001';
const ANSWERS = {
  'CORE-01': ['ON_PREM', 'NETWORK', 'WORKFORCE', 'EXTERNAL'], 'CTX-01': 'GBP', 'CORE-04': '25M_50M', 'CORE-05': ['INFRA', 'NETWORK', 'PEOPLE', 'EXTERNAL', 'APPS'],
  'ADP-75': 'UNMANAGED', 'ADP-37': 60, 'CORE-33': 'E', 'ADP-11': 1, 'CORE-35': 'MISMATCH', 'ADP-80': 'NOT_MEASURED',
  // Consultant-level inputs (Tier C): baseline, split, evidence markers and feasibility.
  'BASE:SPEND': 30_000_000, 'BASE:SHARE:INFRA': 30, 'BASE:SHARE:NETWORK': 10, 'BASE:SHARE:PEOPLE': 35, 'BASE:SHARE:EXTERNAL': 15, 'BASE:SHARE:APPS': 10,
  'EV:ADP-75': 'VALIDATED', 'EV:CORE-33': 'EVIDENCED', 'FEAS:F-029': 'MEDIUM', 'FEAS:F-009': 'LOW'
};
const AREAS = ['Infrastructure', 'Applications', 'Network', 'Workforce'];
const LEVERS = { currency: 'GBP', internalRatePerFteMonth: 9000, levers: { 'LEV-11': { unusedAnnualCost: 800000, addressableSpend: 2000000 } } };

let store: CostIqAssessmentStore;
let audit: ReturnType<typeof memoryAuditStore>;
let activity: { recordAssessment: any; removeAssessment: any };
let jobs: unknown[];
type Res = { status: number; body: any; raw: string; headers: Record<string, any> };

const ev = (method: string, claims: Record<string, unknown> | null, opts: { body?: unknown; query?: Record<string, string>; headers?: Record<string, string> } = {}): any => ({
  rawPath: '/api/cost-iq/x', headers: opts.headers ?? {}, queryStringParameters: opts.query, body: opts.body === undefined ? undefined : JSON.stringify(opts.body), isBase64Encoded: false,
  requestContext: { requestId: 'wp3', http: { method, path: '/api/cost-iq/x' }, ...(claims ? { authorizer: { jwt: { claims } } } : {}) }
});
const run = async (h: (e: any) => Promise<any>, e: any): Promise<Res> => {
  const r = (await h(e)) as APIGatewayProxyStructuredResultV2;
  const raw = String(r.body ?? '');
  let body: any = null; try { body = JSON.parse(raw); } catch { body = null; }
  return { status: r.statusCode ?? 0, body, raw, headers: (r.headers ?? {}) as Record<string, any> };
};

let M: (e: any) => Promise<any>, R: (e: any) => Promise<any>, NA: (e: any) => Promise<any>;
const get = (who: any, query: Record<string, string>, h = () => M) => run(h(), ev('GET', who, { query }));
const post = (who: any, body: unknown, headers?: Record<string, string>) => run(M, ev('POST', who, { body, headers }));
const doc = (who: any, assessmentId: string, format: string, view?: string) => run(R, ev('GET', who, { query: { assessmentId, format, ...(view ? { view } : {}) } }));
const ai = (who: any, body: unknown) => run(NA, ev('POST', who, { body }));
const reason = 'Client supplied updated figures';

async function seedCompleted(assessmentId = COMPLETED, owner = C.email, finopsDetail = false) {
  const resultJson = JSON.stringify(await engine.evaluateCostIq({ answers: ANSWERS, scope: { selectedAreas: AREAS } }));
  await store.create(withCompletionCalculation({
    assessmentId, acceleratorId: 'cost-iq', releaseId: 'r', methodologyVersion: 'm', status: 'completed', respondentEmail: owner, clientName: 'Example Bank', clientCurrency: 'GBP',
    selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify(ANSWERS), resultJson, leverEvidenceJson: JSON.stringify(LEVERS),
    finopsSummaryJson: finopsDetail ? JSON.stringify({ secret: 'finops-detail' }) : null, aiEnabled: finopsDetail, narrativeJson: finopsDetail ? JSON.stringify({ status: 'ok', narrative: { summary: 'narrative text' } }) : null,
    startedAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T10:00:00Z', completedAt: '2026-12-01T10:00:00Z'
  } as any));
}
async function seedDraft(assessmentId = DRAFT, owner = C.email) {
  await store.create({
    assessmentId, acceleratorId: 'cost-iq', releaseId: 'r', methodologyVersion: 'm', status: 'in_progress', respondentEmail: owner, clientName: 'Example Bank',
    selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify(ANSWERS), startedAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:30:00Z'
  } as any);
}
const snapshot = (assessmentId: string, answers: Record<string, unknown> = ANSWERS) => ({ assessmentId, selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify(answers), clientName: 'Example Bank' });
const tierCLeak = (raw: string) => TIER_C_MARKERS.filter(m => raw.includes(m));

beforeEach(() => {
  store = memoryStore();
  audit = memoryAuditStore();
  jobs = [];
  activity = { recordAssessment: vi.fn(async () => {}), removeAssessment: vi.fn(async () => {}) };
  setActivityStore(activity as any);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  M = manage(store, () => NOW, undefined, undefined, audit);
  R = report(store, () => NOW);
  NA = narrative(store, { enabled: () => true, start: async j => { jobs.push(j); }, now: () => NOW, audit });
});

describe('T-AC: one group parser for every claim form (S-08)', () => {
  const claim = (g: unknown) => ({ requestContext: { authorizer: { jwt: { claims: { email: 'x@example.com', 'cognito:groups': g } } } } }) as any;
  it.each([
    ['array', ['Admin', 'Consultant']], ['bracketed', '[Admin Consultant]'], ['comma', 'Admin,Consultant'], ['comma and space', 'Admin, Consultant'], ['JSON string', '["Admin","Consultant"]']
  ])('reads %s', (_name, g) => {
    expect(cognitoGroups(claim(g))).toEqual(['Admin', 'Consultant']);
    expect(costIqIdentity(claim(g))).toEqual({ email: 'x@example.com', admin: true, consultant: true });
  });
  it('reads a single group, an empty claim and a missing claim', () => {
    expect(costIqIdentity(claim('Admin'))).toMatchObject({ admin: true, consultant: false });
    expect(costIqIdentity(claim('[Consultant]'))).toMatchObject({ admin: false, consultant: true });
    for (const g of ['', '[]', undefined, null]) expect(costIqIdentity(claim(g))).toMatchObject({ admin: false, consultant: false });
  });
  it('never infers a group from a similar name', () => {
    for (const g of [['Admins'], ['consultant'], ['ConsultantX'], '[AdminConsultant]', ['Pilot', 'super_admin']]) expect(costIqIdentity(claim(g))).toMatchObject({ admin: false, consultant: false });
  });
  it('follows renamed groups (ADMIN_GROUP, CONSULTANT_GROUP) and then ignores the default names', () => {
    process.env.ADMIN_GROUP = 'LtmAdmins'; process.env.CONSULTANT_GROUP = 'LtmConsultants';
    try {
      expect(costIqIdentity(claim('[LtmAdmins LtmConsultants]'))).toMatchObject({ admin: true, consultant: true });
      expect(costIqIdentity(claim(['Admin', 'Consultant']))).toMatchObject({ admin: false, consultant: false });
    } finally { delete process.env.ADMIN_GROUP; delete process.env.CONSULTANT_GROUP; }
  });
  it('gives a super-admin address no role without a group (OD-1)', () => {
    expect(costIqIdentity(claim(undefined))).toMatchObject({ admin: false, consultant: false });
    expect(costIqIdentity({ requestContext: { authorizer: { jwt: { claims: { email: 'BOSS@example.com' } } } } } as any)).toEqual({ email: 'boss@example.com', admin: false, consultant: false });
  });
});

describe('T-AC: §5.2 row 1, who reaches Cost IQ at all (OWN-1, OD-1, AC-01)', () => {
  const routes = () => ({
    'list own': (w: any) => run(M, ev('GET', w)),
    'read one': (w: any) => get(w, { assessmentId: COMPLETED }),
    'save': (w: any) => post(w, { action: 'save', snapshot: snapshot('CIQ-wp3-new-0001') }),
    'delete': (w: any) => post(w, { action: 'delete', assessmentId: DRAFT, reason }),
    'report': (w: any) => doc(w, COMPLETED, 'pdf'),
    'narrative': (w: any) => ai(w, { action: 'enable', assessmentId: COMPLETED })
  });
  it('the route guard answers 401 with no identity and 403 for N and S, before any handler runs', async () => {
    await seedCompleted(); await seedDraft();
    const inner = vi.fn(async () => ({ statusCode: 200, body: '{}' }));
    const guarded = withCostIqStaff(inner);
    expect((await run(guarded, ev('GET', null))).status).toBe(401);
    for (const who of [N, S, id('s2@example.com', []), id('s3@example.com', '[]')]) {
      const r = await run(guarded, ev('GET', who));
      expect(r.status).toBe(403);
      expect(r.body.error).toBe('cost_iq_staff_required');
    }
    expect(inner).not.toHaveBeenCalled();
    for (const who of [C, A, AC]) expect((await run(guarded, ev('GET', who))).status).toBe(200);
  });
  it('the handlers refuse N and S on every route by themselves, and change nothing', async () => {
    await seedCompleted(); await seedDraft();
    const before = JSON.stringify([await store.get(COMPLETED), await store.get(DRAFT)]);
    for (const who of [N, S]) {
      for (const [name, call] of Object.entries(routes())) {
        const r = await call(who);
        expect(r.status, `${name} as ${who.email}`).toBe(403);
        expect(r.raw, name).not.toContain('Example Bank');
      }
    }
    for (const [name, call] of Object.entries(routes())) expect((await call(null)).status, name).toBe(403);
    expect(JSON.stringify([await store.get(COMPLETED), await store.get(DRAFT)])).toBe(before);
    expect(audit.all()).toEqual([]);
  });
  it('the domain rules still refuse a blocked staff address, and an unreadable rule list refuses everyone (fail closed)', async () => {
    const inner = vi.fn(async () => ({ statusCode: 200, body: '{}' }));
    setDomainStore({ check: async () => ({ allowed: false, reason: 'blocked' }) });
    expect((await run(withCostIqStaff(inner), ev('GET', AC))).status).toBe(403);
    setDomainStore({ check: async () => ({ allowed: false, reason: 'rules_unavailable' }) });
    expect((await run(withCostIqStaff(inner), ev('GET', AC))).status).toBe(503);
    setDomainStore({ check: async () => { throw new Error('S3 down'); } });
    expect((await run(withCostIqStaff(inner), ev('GET', AC))).status).toBe(503);
    setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) });
    expect(inner).not.toHaveBeenCalled();
  });
});

describe('T-AC: §5.2 rows 2 to 8, create, read and tiers', () => {
  it('row 2-3: a Consultant and an Admin + Consultant create; an Admin alone cannot, and nothing is stored', async () => {
    expect((await post(C, { action: 'save', snapshot: snapshot('CIQ-wp3-byC-0001') })).status).toBe(200);
    expect((await post(AC, { action: 'save', snapshot: snapshot('CIQ-wp3-byAC-001') })).status).toBe(200);
    for (const action of ['save', 'complete']) {
      const r = await post(A, { action, snapshot: snapshot('CIQ-wp3-byA-0001') });
      expect(r.status).toBe(403);
      expect(r.body.error).toBe('consultant_role_required');
    }
    expect(await store.get('CIQ-wp3-byA-0001')).toBeNull();
  });
  it('rows 6-8: the owner sees Tier C; an Admin alone reads another record without any Tier C field (key scan)', async () => {
    await seedCompleted(COMPLETED, C.email, true);
    const own = await get(C, { assessmentId: COMPLETED });
    expect(own.status).toBe(200);
    expect(tierCLeak(own.raw).length).toBeGreaterThan(0);
    const admin = await get(A, { assessmentId: COMPLETED });
    expect(admin.status).toBe(200);
    expect(tierCLeak(admin.raw)).toEqual([]);
    expect(admin.raw).not.toContain('finops-detail');
    expect(admin.raw).not.toContain('narrative text');
    // Tier A and B remain: client, owner, status, the client answers, the scores and the revision list.
    expect(admin.body.data).toMatchObject({ assessmentId: COMPLETED, clientName: 'Example Bank', respondentEmail: C.email, status: 'completed', calculation: { status: 'recorded' } });
    expect(JSON.parse(admin.body.data.answersJson)['CORE-04']).toBe('25M_50M');
    expect(JSON.parse(admin.body.data.resultJson).headlines).toEqual(JSON.parse((await store.get(COMPLETED))!.resultJson!).headlines);
  });
  it('row 8: an Admin + Consultant reads Tier C on another record; another Consultant reads nothing', async () => {
    await seedCompleted();
    const ac = await get(AC, { assessmentId: COMPLETED });
    expect(ac.status).toBe(200);
    expect(JSON.parse(ac.body.data.answersJson)['EV:ADP-75']).toBe('VALIDATED');
    const other = await get(C2, { assessmentId: COMPLETED });
    expect(other.status).toBe(404);   // L-1: not disclosed
    expect(other.raw).not.toContain('Example Bank');
  });
  it('rows 4-5: lists are own-only, and the oversight list is for Admins, without Tier C for an Admin alone', async () => {
    await seedCompleted(); await seedDraft('CIQ-wp3-c2-draft', C2.email);
    expect((await run(M, ev('GET', C))).body.data.map((r: any) => r.assessmentId)).toEqual([COMPLETED]);
    expect((await get(C, { scope: 'all' })).status).toBe(403);
    const all = await get(A, { scope: 'all' });
    expect(all.status).toBe(200);
    expect(all.body.data.map((r: any) => r.assessmentId).sort()).toEqual([COMPLETED, 'CIQ-wp3-c2-draft'].sort());
    expect(tierCLeak(all.raw)).toEqual([]);
    expect((await get(AC, { scope: 'all' })).status).toBe(200);
  });
  it('groups forged in the body, query or headers are ignored', async () => {
    await seedCompleted();
    const forged = { 'x-cognito-groups': 'Consultant', 'cognito:groups': 'Consultant', 'x-amzn-oidc-data': 'Consultant', authorization: 'Bearer forged' };
    const r = await run(M, ev('GET', A, { query: { assessmentId: COMPLETED, groups: 'Consultant', role: 'consultant', view: 'consultant' }, headers: forged }));
    expect(tierCLeak(r.raw)).toEqual([]);
    const save = await post(A, { action: 'save', groups: ['Consultant'], role: 'Consultant', 'cognito:groups': ['Consultant'], snapshot: snapshot('CIQ-wp3-forged-01') }, forged);
    expect(save.body.error).toBe('consultant_role_required');
    for (const who of [N, S]) expect((await run(M, ev('GET', who, { query: { assessmentId: COMPLETED, groups: 'Admin' }, headers: { 'cognito:groups': 'Admin' } }))).status).toBe(403);
  });
  it('the projection removes every Tier C field from a record and is idempotent', () => {
    const rec: any = { answersJson: JSON.stringify(ANSWERS), resultJson: JSON.stringify({ findings: [{ id: 'F', consultant: { feasibility: 'LOW' } }], evidence: { confidence: 'low', levels: {}, findingEvidence: {} }, opportunities: [{ economic: { missingEvidence: ['x'], low: 1 } }], weighting: { method: 'spend-split', split: 'valid', splitTotal: 100, weights: {} } }), leverEvidenceJson: '{}', finopsSummaryJson: '{}', narrativeJson: '{}', aiEnabled: true };
    const once = withoutTierC(rec);
    expect(tierCLeak(JSON.stringify(once))).toEqual([]);
    expect(withoutTierC(once)).toEqual(once);
    expect(JSON.parse(once.resultJson).evidence).toEqual({ confidence: 'low' });
    expect(JSON.parse(once.resultJson).opportunities[0].economic).toEqual({ low: 1 });
    expect(JSON.parse(once.answersJson)['CORE-04']).toBe('25M_50M');
  });
});

describe('T-AC: §5.2 rows 9 to 14 and 20 to 23, consulting actions, audit reads and documents', () => {
  const actions = (assessmentId: string) => ({
    'lever evidence': { action: 'set_lever_evidence', assessmentId, evidence: LEVERS, reason },
    'clear lever evidence': { action: 'set_lever_evidence', assessmentId, evidence: null, reason },
    'unlink FinOps': { action: 'unlink_finops', assessmentId, reason },
    'link FinOps': { action: 'link_finops', assessmentId, finopsAssessmentId: 'FIQ-x', reason },
    'record calculation': { action: 'record_calculation', assessmentId, reason },
    'save over it': { action: 'save', snapshot: snapshot(assessmentId) }
  });
  it('an Admin alone is refused every consulting action with consultant_role_required (OD-5)', async () => {
    await seedCompleted();
    const before = JSON.stringify(await store.get(COMPLETED));
    for (const [name, body] of Object.entries(actions(COMPLETED))) {
      const r = await post(A, body);
      expect(r.status, name).toBe(403);
      expect(r.body.error, name).toBe('consultant_role_required');
    }
    for (const action of ['enable', 'disable', 'generate']) expect((await ai(A, { action, assessmentId: COMPLETED })).body.error).toBe('consultant_role_required');
    expect((await get(A, { finopsSessions: '1' })).body.error).toBe('consultant_role_required');
    expect(JSON.stringify(await store.get(COMPLETED))).toBe(before);
  });
  it('an Admin + Consultant cannot change another consultant\'s assessment (D-1), nor another Consultant', async () => {
    await seedCompleted(); await seedDraft();
    const before = JSON.stringify([await store.get(COMPLETED), await store.get(DRAFT)]);
    for (const who of [AC, C2]) {
      for (const [name, body] of [...Object.entries(actions(COMPLETED)), ...Object.entries(actions(DRAFT))]) {
        const r = await post(who, body);
        // AC may read the record, so D-1 refuses with 403; C2 may not, so it answers 404 (L-1), except save (id collision: 403).
        expect(r.status, `${name} as ${who.email}`).toBe(who === AC || name === 'save over it' ? 403 : 404);
      }
      for (const action of ['enable', 'disable', 'generate']) expect((await ai(who, { action, assessmentId: COMPLETED })).status).toBe(who === AC ? 403 : 404);
    }
    expect(JSON.stringify([await store.get(COMPLETED), await store.get(DRAFT)])).toBe(before);
    expect(jobs).toEqual([]);
    expect(audit.all()).toEqual([]);
  });
  it('row 20: Admins read the audit trail; a Consultant cannot, even for their own record', async () => {
    await seedCompleted();
    await post(C, { action: 'set_lever_evidence', assessmentId: COMPLETED, evidence: LEVERS, reason });
    expect((await get(C, { auditFor: COMPLETED })).body.error).toBe('admin_role_required');
    expect((await get(A, { auditFor: COMPLETED })).body.data).toHaveLength(1);
    expect((await get(AC, { auditFor: COMPLETED })).body.data).toHaveLength(1);
  });
  it('an Admin alone reads Tier C audit values as digests only; an Admin + Consultant reads them', async () => {
    await seedCompleted();
    await post(C, { action: 'set_lever_evidence', assessmentId: COMPLETED, evidence: null, reason });
    const a = await get(A, { auditFor: COMPLETED });
    expect(a.raw).not.toContain('LEV-11');
    expect(JSON.parse(a.body.data[0].beforeJson)).toMatchObject({ redacted: 'consultant_level' });
    expect(a.body.data[0]).toMatchObject({ action: 'lever_evidence_changed', actorEmail: C.email, actorRoles: 'Consultant', reason });
    expect((await get(AC, { auditFor: COMPLETED })).raw).toContain('LEV-11');
  });
  it('rows 21 to 23: documents by identity (M8, D-4)', async () => {
    await seedCompleted();
    const status = async (who: any, format: string, view?: string) => (await doc(who, COMPLETED, format, view)).status;
    // The owner, a Consultant: every document and the consultant edition.
    for (const f of ['pdf', 'brief', 'csv']) expect(await status(C, f), f).toBe(200);
    expect(await status(C, 'pdf', 'consultant')).toBe(200);
    // Admin + Consultant on another's record: every document (rows 21 to 23, AC column).
    for (const f of ['pdf', 'brief', 'csv']) expect(await status(AC, f), f).toBe(200);
    expect(await status(AC, 'pdf', 'consultant')).toBe(200);
    // Admin alone: none of another user's documents (D-4) and never the consultant edition.
    for (const f of ['pdf', 'brief', 'csv']) expect(await status(A, f), f).toBe(403);
    expect(await status(A, 'pdf', 'consultant')).toBe(403);
    // Another Consultant: nothing.
    for (const f of ['pdf', 'brief', 'csv']) expect(await status(C2, f), f).toBe(404);   // L-1
  });
});

describe('T-EV: consulting changes are Consultant-only, own record, with reason, revision and audit (OWN-2, S-05)', () => {
  it('a Consultant changes their lever evidence: new revision, audit event with actor, time, reason, before and after; revision 1 unchanged', async () => {
    await seedCompleted();
    const read = (r: any) => { const x = readCalculations(r); if (!x.ok) throw new Error(x.error); return x; };
    const rev1 = JSON.stringify(read(await store.get(COMPLETED)).revisions[0]);
    const r = await post(C, { action: 'set_lever_evidence', assessmentId: COMPLETED, evidence: null, reason: `  ${reason}\n` });
    expect(r.status).toBe(200);
    const after = read(await store.get(COMPLETED));
    expect(after.revisions.map(x => x.revision)).toEqual([1, 2]);
    expect(JSON.stringify(after.revisions[0])).toBe(rev1);
    const [e] = audit.all();
    expect(e).toMatchObject({ assessmentId: COMPLETED, action: 'lever_evidence_changed', actorEmail: C.email, actorRoles: 'Consultant', at: NOW.toISOString(), reason, calculationRevision: 2 });
    expect(JSON.parse(e.beforeJson!)).toEqual(LEVERS);
    expect(JSON.parse(e.afterJson!)).toBeNull();
    expect(e.expiresAt).toBeGreaterThan(Date.parse('2028-12-01') / 1000);
  });
  it('a missing, blank, short or overlong reason is refused with 400 and nothing is stored', async () => {
    await seedCompleted();
    const before = JSON.stringify(await store.get(COMPLETED));
    for (const bad of [undefined, null, '', '    ', 'abcd', 42, ['a reason'], { text: 'a reason' }, 'x'.repeat(501)]) {
      for (const action of ['set_lever_evidence', 'unlink_finops', 'record_calculation']) {
        const r = await post(C, { action, assessmentId: COMPLETED, evidence: null, reason: bad });
        expect(r.status, `${action} ${JSON.stringify(bad)?.slice(0, 20)}`).toBe(400);
        expect(['reason_required', 'reason_too_long']).toContain(r.body.error);
      }
    }
    expect(JSON.stringify(await store.get(COMPLETED))).toBe(before);
    expect(audit.all()).toEqual([]);
  });
  it('reason limits: 5 and 500 characters are accepted; control characters are removed', () => {
    expect(parseReason('abcde')).toEqual({ ok: true, reason: 'abcde' });
    expect(parseReason('x'.repeat(500))).toMatchObject({ ok: true });
    expect(parseReason('x'.repeat(501))).toEqual({ ok: false, error: 'reason_too_long' });
    expect(parseReason('a\u0000b\u0007c\nd e')).toEqual({ ok: true, reason: 'a b c d e' });
  });
  it('every consultant-input change on a draft is recorded with its values before and after; a save that changes none records nothing', async () => {
    expect((await post(C, { action: 'save', snapshot: snapshot('CIQ-wp3-ev-00001', { 'CORE-04': '25M_50M' }) })).status).toBe(200);
    expect(audit.all().map(e => e.action)).toEqual(['created']);
    await post(C, { action: 'save', snapshot: snapshot('CIQ-wp3-ev-00001', { 'CORE-04': '25M_50M', 'EV:CORE-04': 'EVIDENCED', 'FEAS:F-009': 'LOW' }), reason: 'Saw the contract register' });
    const changed = audit.all().filter(e => e.action === 'consultant_inputs_changed');
    expect(changed).toHaveLength(1);
    expect(JSON.parse(changed[0].beforeJson!)).toEqual({ 'EV:CORE-04': null, 'FEAS:F-009': null });
    expect(JSON.parse(changed[0].afterJson!)).toEqual({ 'EV:CORE-04': 'EVIDENCED', 'FEAS:F-009': 'LOW' });
    expect(changed[0].reason).toBe('Saw the contract register');
    // No-op: the same inputs again, and a client-answer change only.
    await post(C, { action: 'save', snapshot: snapshot('CIQ-wp3-ev-00001', { 'CORE-04': '50M_100M', 'EV:CORE-04': 'EVIDENCED', 'FEAS:F-009': 'LOW' }) });
    expect(audit.all().filter(e => e.action === 'consultant_inputs_changed')).toHaveLength(1);
    // Removing an input is a change too.
    await post(C, { action: 'save', snapshot: snapshot('CIQ-wp3-ev-00001', { 'CORE-04': '50M_100M', 'EV:CORE-04': 'EVIDENCED' }) });
    expect(JSON.parse(audit.all().filter(e => e.action === 'consultant_inputs_changed')[1].afterJson!)).toEqual({ 'FEAS:F-009': null });
  });
  it('completion is recorded with its calculation revision; the record stays immutable afterwards', async () => {
    await post(C, { action: 'save', snapshot: snapshot('CIQ-wp3-done-0001') });
    expect((await post(C, { action: 'complete', snapshot: snapshot('CIQ-wp3-done-0001') })).status).toBe(200);
    expect(audit.all().find(e => e.action === 'completed')).toMatchObject({ calculationRevision: 1, actorEmail: C.email });
    expect((await post(C, { action: 'save', snapshot: snapshot('CIQ-wp3-done-0001') })).body.error).toBe('assessment_immutable');
  });
  it('the AI switch and a narrative request are recorded, without the focus text (OD-7)', async () => {
    await seedCompleted();
    expect((await ai(C, { action: 'disable', assessmentId: COMPLETED })).status).toBe(200);
    expect((await ai(C, { action: 'enable', assessmentId: COMPLETED })).status).toBe(200);
    expect((await ai(C, { action: 'generate', assessmentId: COMPLETED, focus: 'private focus words' })).status).toBe(202);
    expect(audit.all().map(e => e.action)).toEqual(['ai_disabled', 'ai_enabled', 'narrative_requested']);
    expect(JSON.stringify(audit.all())).not.toContain('private focus words');
  });
});

describe('T-DEL: soft delete, restore and the immutable audit trail (OWN-3, OD-2, OD-6, D-2, S-04)', () => {
  it('row 15: a Consultant soft-deletes their own draft with a reason; it is kept, hidden and audited', async () => {
    await seedDraft();
    const r = await post(C, { action: 'delete', assessmentId: DRAFT, reason: 'Started by mistake' });
    expect(r.status).toBe(200);
    expect(await store.get(DRAFT)).toMatchObject({ deletedAt: NOW.toISOString(), deletedBy: C.email, deletionReason: 'Started by mistake', answersJson: JSON.stringify(ANSWERS) });
    expect(audit.all()).toEqual([expect.objectContaining({ action: 'soft_deleted', actorEmail: C.email, reason: 'Started by mistake' })]);
    expect(activity.removeAssessment).toHaveBeenCalledWith(C.email, 'cost-iq', DRAFT);
  });
  it('row 17: a Consultant cannot delete a completed assessment, even their own; an Admin can, with a reason', async () => {
    await seedCompleted();
    const own = await post(C, { action: 'delete', assessmentId: COMPLETED, reason });
    expect(own.status).toBe(403);
    expect(own.body.error).toBe('admin_role_required');
    expect((await store.get(COMPLETED))!.deletedAt).toBeFalsy();
    for (const who of [A, id('a2@example.com', '[Admin]'), id('a3@example.com', 'Admin')]) {
      await store.update({ assessmentId: COMPLETED, deletedAt: null, deletedBy: null, deletionReason: null });
      expect((await post(who, { action: 'delete', assessmentId: COMPLETED, reason: 'Client withdrew consent' })).status, JSON.stringify(who)).toBe(200);
    }
  });
  it('row 16: a Consultant cannot delete another\'s draft; an Admin can (D-2)', async () => {
    await seedDraft();
    expect((await post(C2, { action: 'delete', assessmentId: DRAFT, reason })).status).toBe(404);   // L-1
    expect((await post(AC, { action: 'delete', assessmentId: DRAFT, reason: 'Abandoned engagement' })).status).toBe(200);
  });
  it('a missing reason is refused, and a second delete answers 409', async () => {
    await seedDraft();
    expect((await post(C, { action: 'delete', assessmentId: DRAFT })).body.error).toBe('reason_required');
    expect((await post(C, { action: 'delete', assessmentId: DRAFT, reason: 'tiny' })).status).toBe(400);
    expect((await store.get(DRAFT))!.deletedAt).toBeFalsy();
    expect((await post(C, { action: 'delete', assessmentId: DRAFT, reason: 'Started by mistake' })).status).toBe(200);
    expect((await post(C, { action: 'delete', assessmentId: DRAFT, reason: 'Started by mistake' })).body.error).toBe('assessment_already_deleted');
  });
  it('a deleted assessment answers 410 to its owner on every route: read, save, consulting actions, documents and narrative', async () => {
    await seedCompleted();
    await post(A, { action: 'delete', assessmentId: COMPLETED, reason: 'Client withdrew consent' });
    expect((await get(C, { assessmentId: COMPLETED })).status).toBe(410);
    expect((await post(C, { action: 'save', snapshot: snapshot(COMPLETED) })).status).toBe(410);
    for (const action of ['set_lever_evidence', 'unlink_finops', 'record_calculation']) expect((await post(C, { action, assessmentId: COMPLETED, evidence: null, reason })).status, action).toBe(410);
    for (const f of ['pdf', 'brief', 'csv']) expect((await doc(C, COMPLETED, f)).status, f).toBe(410);
    for (const action of ['enable', 'generate']) expect((await ai(C, { action, assessmentId: COMPLETED })).status, action).toBe(410);
    expect((await run(M, ev('GET', C))).body.data).toEqual([]);
    expect(jobs).toEqual([]);
    // Someone who could never read it gets 404, not 410: neither the record nor its deletion is disclosed (L-1).
    expect((await get(C2, { assessmentId: COMPLETED })).status).toBe(404);
    // The Admin oversight list still shows it, marked deleted.
    expect((await get(A, { scope: 'all' })).body.data[0]).toMatchObject({ assessmentId: COMPLETED, deletedBy: A.email });
  });
  it('row 18: only an Admin restores, with a reason; history and calculations are intact afterwards', async () => {
    await seedCompleted();
    const before = await store.get(COMPLETED);
    await post(A, { action: 'delete', assessmentId: COMPLETED, reason: 'Client withdrew consent' });
    for (const who of [C, C2]) expect((await post(who, { action: 'restore', assessmentId: COMPLETED, reason })).body.error).toBe('admin_role_required');
    expect((await post(A, { action: 'restore', assessmentId: COMPLETED })).body.error).toBe('reason_required');
    const r = await post(A, { action: 'restore', assessmentId: COMPLETED, reason: 'Consent reconfirmed by the client' });
    expect(r.status).toBe(200);
    expect(tierCLeak(r.raw)).toEqual([]);
    const after = await store.get(COMPLETED);
    expect(after!.deletedAt).toBeNull();
    for (const k of ['answersJson', 'resultJson', 'calculationsJson', 'leverEvidenceJson', 'finopsSummaryJson', 'narrativeJson'] as const) expect(after![k], k).toBe(before![k]);
    expect(audit.all().map(e => [e.action, e.actorEmail, e.reason])).toEqual([
      ['soft_deleted', A.email, 'Client withdrew consent'], ['restored', A.email, 'Consent reconfirmed by the client']
    ]);
    expect((await doc(C, COMPLETED, 'pdf')).status).toBe(200);
    expect((await post(A, { action: 'restore', assessmentId: COMPLETED, reason })).body.error).toBe('assessment_not_deleted');
  });
  it('I-3: a Consultant cannot restore their own deleted draft', async () => {
    await seedDraft();
    await post(C, { action: 'delete', assessmentId: DRAFT, reason: 'Started by mistake' });
    expect((await post(C, { action: 'restore', assessmentId: DRAFT, reason })).status).toBe(403);
    expect((await post(AC, { action: 'restore', assessmentId: DRAFT, reason: 'Deleted the wrong draft' })).status).toBe(200);
  });
  it('the audit store has no update or delete, and stored events cannot be changed through what it returns', async () => {
    const store2: CostIqAuditStore = memoryAuditStore();
    expect(Object.keys(store2).sort()).toEqual(['all', 'append', 'listByAssessment']);
    await seedDraft();
    await post(C, { action: 'delete', assessmentId: DRAFT, reason: 'Started by mistake' });
    const [e] = await audit.listByAssessment(DRAFT);
    expect(() => { (e as any).reason = 'rewritten'; }).toThrow();
    expect((await audit.listByAssessment(DRAFT))[0].reason).toBe('Started by mistake');
    await expect(audit.append({ ...e })).rejects.toThrow(/exists/);
  });
  it('no Cost IQ service can update or delete an audit event, or hard-delete an assessment (source scan)', () => {
    const root = join(__dirname);
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|mts|js|mjs|cjs)$/.test(f) && !/\.spec\.|\.test\./.test(f)) files.push(p); } };
    walk(root);
    const offenders = files.filter(f => /updateCostIqAuditEvent|deleteCostIqAuditEvent|deleteCostIqAssessment|DeleteCostIqAssessment/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
    expect(files.some(f => /manage-cost-assessment[\\/]audit\.ts$/.test(f))).toBe(true);
  });
  it('the assessment store has no hard delete', () => {
    expect('delete' in memoryStore()).toBe(false);
  });
});
