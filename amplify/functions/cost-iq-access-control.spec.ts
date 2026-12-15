/**
 * Cost IQ follows the in-app Access Control screen (owner decision of 15 Dec 2026, replacing OWN-1's "Cognito groups only").
 *
 * A Cost IQ consultant is in the Consultant group, or granted Cost IQ "Take assessment" or "Full" in Access Control (or cost-iq
 * or '*' in the take list). A view permission is not consultant access. The grant is read on the server from the saved
 * permissions by the route guard; nothing the caller sends can claim it. When the permissions cannot be read, nobody gains
 * consultant access from them: an Admin keeps oversight only and a caller with no group gets 503.
 *
 * The real handlers run behind the deployed route guard (withCostIqStaff). Everything a granted user then gets is what a
 * Consultant group member gets: their own assessments, Tier C on their own records only, no change to another consultant's
 * assessment, and the client-edition hold (Sales Preview condition 3) applies to them as to anyone.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { createRequire } from 'node:module';
import { createHandler as manage } from './manage-cost-assessment/handler';
import { createHandler as report } from './cost-iq-report/handler';
import { evaluate } from './evaluate-cost-iq/handler';
import { memoryStore, type CostIqAssessmentStore } from './manage-cost-assessment/store';
import { memoryAuditStore } from './manage-cost-assessment/audit';
import { withCompletionCalculation } from './manage-cost-assessment/spec-support';
import { setPermissionSource, setDomainStore, type Permissions } from './_shared/access';
import { setActivityStore } from './_shared/activity-recorder.mjs';
import { costIqIdentity, grantsCostIqConsultant, withCostIqStaff, TIER_C_MARKERS } from './_shared/cost-iq-access';

process.env.COST_IQ_RELEASE_ENVIRONMENT = 'development';
process.env.SUPER_ADMIN_EMAILS = 'boss@example.com';
const require = createRequire(import.meta.url);
const engine = require('../../packages/engine-core/src/accelerators/cost-iq/evaluate.cjs');

const id = (email: string, groups?: unknown) => ({ email, sub: `sub-${email}`, ...(groups === undefined ? {} : { 'cognito:groups': groups }) });
const G = id('granted@example.com');               // no group; Access Control: Cost IQ Take assessment
const F = id('full@example.com');                  // no group; Access Control: Cost IQ Full
const V = id('viewer@example.com');                // no group; Access Control: Cost IQ view only
const N = id('none@example.com');                  // no group; no saved permissions
const C = id('c@example.com', ['Consultant']);     // Consultant group; no saved permissions
const A = id('a@example.com', ['Admin']);          // Admin only; no Cost IQ grant
const AG = id('ag@example.com', ['Admin']);        // Admin; Access Control: Cost IQ Take assessment
const S = id('boss@example.com');                  // SUPER_ADMIN_EMAILS address, no group, no grant (OD-1)

let saved: Record<string, Permissions | null> = {};
let reads: string[] = [];
let unreadable = false;
const source = async (email: string) => {
  reads.push(email);
  if (unreadable) throw new Error('AccessDenied');
  return saved[email] ?? null;
};

const ANSWERS = {
  'CORE-01': ['ON_PREM', 'NETWORK', 'WORKFORCE', 'EXTERNAL'], 'CTX-01': 'GBP', 'CORE-04': '25M_50M', 'CORE-05': ['INFRA', 'NETWORK', 'PEOPLE', 'EXTERNAL', 'APPS'],
  'ADP-75': 'UNMANAGED', 'ADP-37': 60, 'CORE-33': 'E', 'ADP-11': 1, 'CORE-35': 'MISMATCH', 'ADP-80': 'NOT_MEASURED',
  'BASE:SPEND': 30_000_000, 'BASE:SHARE:INFRA': 30, 'BASE:SHARE:NETWORK': 10, 'BASE:SHARE:PEOPLE': 35, 'BASE:SHARE:EXTERNAL': 15, 'BASE:SHARE:APPS': 10,
  'EV:ADP-75': 'VALIDATED', 'EV:CORE-33': 'EVIDENCED', 'FEAS:F-029': 'MEDIUM', 'FEAS:F-009': 'LOW'
};
const AREAS = ['Infrastructure', 'Applications', 'Network', 'Workforce'];
const NOW = new Date('2026-12-15T10:00:00Z');

type Res = { status: number; body: any; raw: string };
const ev = (method: string, claims: Record<string, unknown> | null, opts: { body?: unknown; query?: Record<string, string>; headers?: Record<string, string>; path?: string } = {}): any => ({
  rawPath: opts.path ?? '/api/cost-iq/assessment', headers: opts.headers ?? {}, queryStringParameters: opts.query,
  body: opts.body === undefined ? undefined : JSON.stringify(opts.body), isBase64Encoded: false,
  requestContext: { requestId: 'iac', http: { method, path: opts.path ?? '/api/cost-iq/assessment' }, ...(claims ? { authorizer: { jwt: { claims } } } : {}) }
});
const run = async (h: (e: any) => Promise<any>, e: any): Promise<Res> => {
  const r = (await h(e)) as APIGatewayProxyStructuredResultV2;
  const raw = String(r.body ?? '');
  let body: any = null; try { body = JSON.parse(raw); } catch { body = null; }
  return { status: r.statusCode ?? 0, body, raw };
};

let store: CostIqAssessmentStore;
let M: (e: any) => Promise<any>, R: (e: any) => Promise<any>, E: (e: any) => Promise<any>;
const snapshot = (assessmentId: string) => ({ assessmentId, selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify(ANSWERS), clientName: 'Example Bank' });
async function seedCompleted(assessmentId: string, owner: string) {
  const resultJson = JSON.stringify(await engine.evaluateCostIq({ answers: ANSWERS, scope: { selectedAreas: AREAS } }));
  await store.create(withCompletionCalculation({
    assessmentId, acceleratorId: 'cost-iq', releaseId: 'r', methodologyVersion: 'm', status: 'completed', respondentEmail: owner, clientName: 'Example Bank', clientCurrency: 'GBP',
    selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify(ANSWERS), resultJson,
    startedAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T10:00:00Z', completedAt: '2026-12-01T10:00:00Z'
  } as any));
}

beforeEach(() => {
  saved = {
    [G.email]: { accelerators: { 'cost-iq': { take: true } } },
    [F.email]: { accelerators: { 'cost-iq': { full: true } } },
    [V.email]: { view: ['cost-iq', '*'], accelerators: { 'cost-iq': { take: false, full: false } } },
    [AG.email]: { take: ['cost-iq'] },
    [S.email]: { view: ['cost-iq'] }
  };
  reads = [];
  unreadable = false;
  setPermissionSource(source);
  setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) });
  setActivityStore({ recordAssessment: vi.fn(async () => {}), removeAssessment: vi.fn(async () => {}) } as any);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
  store = memoryStore();
  M = withCostIqStaff(manage(store, () => NOW, undefined, undefined, memoryAuditStore()));
  R = withCostIqStaff(report(store, () => NOW));
  E = withCostIqStaff(evaluate);
  delete process.env.COST_IQ_CLIENT_EDITIONS;
});
afterEach(() => { setPermissionSource(null); setDomainStore(null); vi.restoreAllMocks(); });

describe('which saved permissions make a Cost IQ consultant', () => {
  it.each([
    ['Take assessment', { accelerators: { 'cost-iq': { take: true } } }],
    ['Full', { accelerators: { 'cost-iq': { full: true } } }],
    ['cost-iq in the take list', { take: ['cost-iq'] }],
    ["'*' in the take list", { take: ['*'] }]
  ])('%s does', (_n, p) => expect(grantsCostIqConsultant(p as Permissions)).toBe(true));

  it.each([
    ['nothing saved', null],
    ['an empty record', {}],
    ['cost-iq in the view list', { view: ['cost-iq'] }],
    ["'*' in the view list", { view: ['*'] }],
    ['flags set to false', { accelerators: { 'cost-iq': { take: false, full: false } } }],
    ['flags that are not literally true', { accelerators: { 'cost-iq': { take: 'true', full: 1 } } }],
    ['the edit permission only', { accelerators: { 'cost-iq': { edit: true } }, edit: ['cost-iq'] }],
    ['another accelerator', { take: ['finops-iq', 'sovereign-iq'], accelerators: { 'finops-iq': { full: true } } }],
    ['a look-alike id', { take: ['cost-iq-v10', 'Cost-IQ', ' cost-iq'], accelerators: { 'Cost-IQ': { full: true } } }],
    ['a take list that is not a list', { take: 'cost-iq' }]
  ])('%s does not', (_n, p) => expect(grantsCostIqConsultant(p as any)).toBe(false));
});

describe('the route guard reads the grant on the server', () => {
  const seen = () => {
    const inner = vi.fn(async (e: any) => ({ statusCode: 200, body: JSON.stringify(costIqIdentity(e)) }));
    return { inner, guarded: withCostIqStaff(inner) };
  };

  it('a user with no group and a Take or Full grant reaches Cost IQ as a consultant, not an admin', async () => {
    for (const who of [G, F]) {
      const { inner, guarded } = seen();
      const r = await run(guarded, ev('GET', who));
      expect(r.status, who.email).toBe(200);
      expect(r.body).toEqual({ email: who.email, admin: false, consultant: true });
      expect(inner).toHaveBeenCalledTimes(1);
    }
  });

  it('a view permission, no saved permissions, or a super-admin address without a grant is still refused (403)', async () => {
    for (const who of [V, N, S, id('x@example.com', []), id('y@example.com', ['Viewer'])]) {
      const { inner, guarded } = seen();
      const r = await run(guarded, ev('GET', who));
      expect([r.status, r.body.error], who.email).toEqual([403, 'cost_iq_staff_required']);
      expect(r.body.message).toMatch(/Access Control/);
      expect(inner).not.toHaveBeenCalled();
    }
  });

  it('a super-admin address counts only through a grant, like anyone else (OD-1)', async () => {
    saved[S.email] = { accelerators: { 'cost-iq': { take: true } } };
    const { guarded } = seen();
    expect((await run(guarded, ev('GET', S))).body).toEqual({ email: S.email, admin: false, consultant: true });
  });

  it('an Admin without a grant keeps oversight only; an Admin with a grant is Admin + consultant', async () => {
    const { guarded } = seen();
    expect((await run(guarded, ev('GET', A))).body).toEqual({ email: A.email, admin: true, consultant: false });
    expect((await run(guarded, ev('GET', AG))).body).toEqual({ email: AG.email, admin: true, consultant: true });
  });

  it('a Consultant group member does not need the saved permissions (they are not read)', async () => {
    const { guarded } = seen();
    expect((await run(guarded, ev('GET', C))).body).toEqual({ email: C.email, admin: false, consultant: true });
    expect(reads).toEqual([]);
  });

  it('fails closed when the saved permissions cannot be read: no group 503, Admin without consultant access, Consultant unaffected', async () => {
    unreadable = true;
    for (const who of [G, F, N]) {
      const { inner, guarded } = seen();
      const r = await run(guarded, ev('GET', who));
      expect([r.status, r.body.error], who.email).toEqual([503, 'access_check_unavailable']);
      expect(inner).not.toHaveBeenCalled();
    }
    const { guarded } = seen();
    expect((await run(guarded, ev('GET', AG))).body).toEqual({ email: AG.email, admin: true, consultant: false });
    expect((await run(guarded, ev('GET', C))).body).toEqual({ email: C.email, admin: false, consultant: true });
  });

  it('checks the domain rules first: a blocked address is refused whatever it is granted, and its permissions are not read', async () => {
    setDomainStore({ check: async () => ({ allowed: false, reason: 'blocked' }) });
    const { inner, guarded } = seen();
    expect((await run(guarded, ev('GET', G))).body.error).toBe('account_blocked');
    expect(inner).not.toHaveBeenCalled();
    expect(reads).toEqual([]);
  });

  it('nothing the caller sends can claim consultant access', async () => {
    const { inner, guarded } = seen();
    const forged = ev('POST', { ...V, 'custom:costIqConsultant': 'true', permissions: '{"take":["cost-iq"]}' }, {
      body: { consultant: true, access: { consultant: true }, permissions: { take: ['cost-iq'] } },
      query: { consultant: 'true', access: 'consultant' },
      headers: { 'x-cost-iq-consultant': 'true', 'x-permissions': '{"take":["cost-iq"]}' }
    });
    expect((await run(guarded, forged)).status).toBe(403);
    expect(inner).not.toHaveBeenCalled();
    expect(reads).toEqual([V.email]);
  });

  it('a grant applies to the request the guard checked, never to another request or to a bare handler', async () => {
    const { guarded } = seen();
    const e = ev('GET', G);
    await run(guarded, e);
    expect(costIqIdentity(ev('GET', G))).toEqual({ email: G.email, admin: false, consultant: false });
    // The grant is withdrawn: the same request object, checked again, is refused.
    saved[G.email] = { view: ['cost-iq'] };
    expect((await run(guarded, e)).status).toBe(403);
    expect(costIqIdentity(e)).toMatchObject({ consultant: false });
  });
});

describe('a granted user is held to the Consultant rules (services behind the deployed guard)', () => {
  it('starts, saves and lists their own assessment', async () => {
    const saveRes = await run(M, ev('POST', G, { body: { action: 'save', snapshot: snapshot('CIQ-iac-g-0001') } }));
    expect(saveRes.status, saveRes.raw).toBe(200);
    const list = await run(M, ev('GET', G));
    expect(list.body.data.map((r: any) => r.assessmentId)).toEqual(['CIQ-iac-g-0001']);
    expect((await store.get('CIQ-iac-g-0001'))?.respondentEmail).toBe(G.email);
  });

  it('a view-only user and an Admin without a grant still cannot start one', async () => {
    expect((await run(M, ev('POST', V, { body: { action: 'save', snapshot: snapshot('CIQ-iac-v-0001') } }))).body.error).toBe('cost_iq_staff_required');
    expect((await run(M, ev('POST', A, { body: { action: 'save', snapshot: snapshot('CIQ-iac-a-0001') } }))).body.error).toBe('consultant_role_required');
    expect(await store.get('CIQ-iac-v-0001')).toBeNull();
    expect(await store.get('CIQ-iac-a-0001')).toBeNull();
  });

  it('cannot read or change another consultant\'s assessment', async () => {
    await seedCompleted('CIQ-iac-c-0001', C.email);
    const read = await run(M, ev('GET', G, { query: { assessmentId: 'CIQ-iac-c-0001' } }));
    expect(read.status).toBe(404);
    expect(read.raw).not.toContain('Example Bank');
    const change = await run(M, ev('POST', G, { body: { action: 'save', snapshot: snapshot('CIQ-iac-c-0001') } }));
    expect(change.status).toBeGreaterThanOrEqual(403);
    expect(change.raw).not.toContain('Example Bank');
  });

  it('gets Tier C on their own record; an Admin without consultant access gets none of it', async () => {
    await seedCompleted('CIQ-iac-g-0002', G.email);
    const own = await run(M, ev('GET', G, { query: { assessmentId: 'CIQ-iac-g-0002' } }));
    expect(own.status).toBe(200);
    expect(own.raw).toContain('"BASE:');
    const admin = await run(M, ev('GET', A, { query: { assessmentId: 'CIQ-iac-g-0002' } }));
    expect(admin.status).toBe(200);
    expect(TIER_C_MARKERS.filter(m => admin.raw.includes(m))).toEqual([]);
  });

  it('downloads their consultant edition; client editions stay held pending counsel review', async () => {
    await seedCompleted('CIQ-iac-g-0003', G.email);
    const consultant = await run(R, ev('GET', G, { query: { assessmentId: 'CIQ-iac-g-0003', format: 'pdf', view: 'consultant' } }));
    expect(consultant.status, consultant.raw.slice(0, 200)).toBe(200);
    const held: Record<string, string>[] = [{ format: 'pdf', view: 'client' }, { format: 'brief' }, { format: 'csv', view: 'client' }];
    for (const query of held) {
      const r = await run(R, ev('GET', G, { query: { assessmentId: 'CIQ-iac-g-0003', ...query } }));
      expect([r.status, r.body.error], JSON.stringify(query)).toEqual([403, 'client_edition_pending_counsel_review']);
    }
  });

  it('scores and receives the consultant inputs; the metadata tells the page the caller\'s roles', async () => {
    const q = await run(E, ev('GET', G, { path: '/api/evaluate/cost-iq/questions' }));
    expect(q.body.consultantInputs).toBeTruthy();
    const s = await run(E, ev('POST', G, { path: '/api/evaluate/cost-iq', body: { answers: ANSWERS, scope: { selectedAreas: AREAS } } }));
    expect(s.status).toBe(200);
    const meta = async (who: any) => (await run(E, ev('GET', who, { path: '/api/evaluate/cost-iq/metadata' }))).body.access;
    expect(await meta(G)).toEqual({ consultant: true, admin: false });
    expect(await meta(A)).toEqual({ consultant: false, admin: true });
    expect(await meta(AG)).toEqual({ consultant: true, admin: true });
    expect(await meta(C)).toEqual({ consultant: true, admin: false });
    expect((await run(E, ev('GET', V, { path: '/api/evaluate/cost-iq/metadata' }))).status).toBe(403);
  });
});
