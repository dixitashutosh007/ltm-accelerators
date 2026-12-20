/**
 * Cost IQ release control (Phase 2, increment 1: D4), on every server entry point: scoring and questions, the assessment
 * service (each action), the report service (each format) and the narrative service. An approved release serves every
 * authorised caller; a draft serves everyone only in a development environment and otherwise only the pilot allow-list,
 * matched on the verified token; a missing, malformed or inconsistent release refuses everyone. Nothing the browser sends
 * widens it. This build carries the approved Sales Preview release (COSTIQ-2.0.0-PREVIEW); the draft behaviour is still
 * tested, on a draft manifest the tests inject.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { createRequire } from 'node:module';
import { evaluate } from './evaluate-cost-iq/handler';
import { createHandler as manage } from './manage-cost-assessment/handler';
import { createHandler as report } from './cost-iq-report/handler';
import { createHandler as narrative } from './cost-iq-narrative/handler';
import { memoryStore, type CostIqAssessmentStore } from './manage-cost-assessment/store';
import { withCompletionCalculation } from './manage-cost-assessment/spec-support';
import { setPermissionSource, setDomainStore } from './_shared/access';
import { setCostIqManifestSource, costIqRelease } from './_shared/cost-iq-release';
import { withCostIqStaff } from './_shared/cost-iq-access';

const require = createRequire(import.meta.url);
// These tests cover release control, not the client-edition switch (Sales Preview condition 3, tested in
// cost-iq-report/client-editions.spec.ts): they run with client editions enabled, as a deployment would after counsel review.
process.env.COST_IQ_CLIENT_EDITIONS = 'enabled';
const engine = require('../../packages/engine-core/src/accelerators/cost-iq/evaluate.cjs');
const MANIFEST = require('../../packages/engine-core/src/accelerators/cost-iq/canon/RELEASE_MANIFEST.json');
// Cost IQ view only (not consultant access, owner decision of 15 Dec 2026) and FinOps IQ.
setPermissionSource(async () => ({ take: ['finops-iq'], view: ['cost-iq'] }));
setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) });

const PILOT = { email: 'pilot@example.com', sub: 's1', 'cognito:groups': ['Consultant'] };
const OTHER = { email: 'other@example.com', sub: 's2', 'cognito:groups': ['Consultant'] };
const ADMIN = { email: 'admin@example.com', sub: 's3', 'cognito:groups': ['Admin'] };
const NOW = new Date('2026-12-01T10:00:00Z');
const ID = 'CIQ-0001-rel';
let store: CostIqAssessmentStore;

const ev = (method: string, path: string, claims: Record<string, unknown>, body?: unknown, query?: Record<string, string>, headers: Record<string, string> = {}): any => ({
  rawPath: path, headers, queryStringParameters: query, body: body === undefined ? undefined : JSON.stringify(body), isBase64Encoded: false,
  requestContext: { requestId: 'r1', http: { method, path }, authorizer: { jwt: { claims } } }
});
const run = async (h: (e: any) => Promise<any>, e: any) => { const r = (await h(e)) as APIGatewayProxyStructuredResultV2; return { status: r.statusCode!, body: String(r.body ?? '') }; };

async function seed(owner: string) {
  // Answers that raise findings: an assessment with none has no CIO brief (a separate, pre-existing limit of the brief).
  const answers = { 'CORE-01': ['PUBLIC_CLOUD', 'ON_PREM'], 'CORE-16': 'TRUE', 'ADP-61': 'THEMES_ONLY', 'ADP-42': 'UNKNOWN' };
  const scope = { selectedAreas: ['Infrastructure', 'Applications'] };
  await store.create(withCompletionCalculation({
    assessmentId: ID, acceleratorId: 'cost-iq', releaseId: MANIFEST.releaseId, methodologyVersion: MANIFEST.methodology.masterVersion, status: 'completed', respondentEmail: owner, clientName: 'Example Bank',
    selectedAreasJson: JSON.stringify(scope.selectedAreas), answersJson: JSON.stringify(answers), resultJson: JSON.stringify(await engine.evaluateCostIq({ answers, scope })),
    startedAt: '2026-11-03T09:00:00Z', updatedAt: '2026-11-03T10:00:00Z', completedAt: '2026-11-03T10:00:00Z'
  } as any));
}

/** Every Cost IQ entry point, as one caller, with whatever the browser adds. `wrap` adds the deployed route guard. */
function routes(claims: Record<string, unknown>, extra: { body?: Record<string, unknown>; query?: Record<string, string>; headers?: Record<string, string> } = {}, wrap: (h: any) => any = h => h) {
  const evaluate_ = wrap(evaluate), m = wrap(manage(store, () => NOW)), r = wrap(report(store, () => NOW));
  const n = wrap(narrative(store, { enabled: () => false, start: async () => {}, now: () => NOW }));
  const q = (x: Record<string, string> = {}) => ({ ...x, ...(extra.query ?? {}) });
  const b = (x: Record<string, unknown>) => ({ ...x, ...(extra.body ?? {}) });
  const h = extra.headers ?? {};
  const snap = { assessmentId: 'CIQ-0002-new', selectedAreasJson: '[]', answersJson: '{}' };
  return {
    'questions': () => run(evaluate_, ev('GET', '/api/evaluate/cost-iq/questions', claims, undefined, q(), h)),
    'metadata': () => run(evaluate_, ev('GET', '/api/evaluate/cost-iq/metadata', claims, undefined, q(), h)),
    'score': () => run(evaluate_, ev('POST', '/api/evaluate/cost-iq', claims, b({ answers: { 'CORE-01': ['ON_PREM'] } }), q(), h)),
    'list': () => run(m, ev('GET', '/api/cost-iq/assessment', claims, undefined, q(), h)),
    'read one': () => run(m, ev('GET', '/api/cost-iq/assessment', claims, undefined, q({ assessmentId: ID }), h)),
    'create draft': () => run(m, ev('POST', '/api/cost-iq/assessment', claims, b({ action: 'save', snapshot: snap }), q(), h)),
    'complete': () => run(m, ev('POST', '/api/cost-iq/assessment', claims, b({ action: 'complete', snapshot: { ...snap, assessmentId: 'CIQ-0003-new' } }), q(), h)),
    'lever evidence': () => run(m, ev('POST', '/api/cost-iq/assessment', claims, b({ action: 'set_lever_evidence', reason: 'Recorded in a test', assessmentId: ID, evidence: null }), q(), h)),
    'record calculation': () => run(m, ev('POST', '/api/cost-iq/assessment', claims, b({ action: 'record_calculation', reason: 'Recorded in a test', assessmentId: ID }), q(), h)),
    'report PDF': () => run(r, ev('GET', '/api/cost-iq/report', claims, undefined, q({ assessmentId: ID }), h)),
    'report CSV': () => run(r, ev('GET', '/api/cost-iq/report', claims, undefined, q({ assessmentId: ID, format: 'csv' }), h)),
    'CIO brief': () => run(r, ev('GET', '/api/cost-iq/report', claims, undefined, q({ assessmentId: ID, format: 'brief' }), h)),
    // Switching off: it works whatever the AI service switch, so it shows the gate alone (switching on is refused while AI is off).
    'AI switch': () => run(n, ev('POST', '/api/cost-iq/narrative', claims, b({ action: 'disable', assessmentId: ID }), q(), h))
  };
}
const refusedEverywhere = async (claims: Record<string, unknown>, status: number, error: string, extra?: Parameters<typeof routes>[1]) => {
  for (const [name, go] of Object.entries(routes(claims, extra))) {
    const r = await go();
    expect(r.status, `${name}: ${r.body}`).toBe(status);
    expect(JSON.parse(r.body).error, name).toBe(error);
  }
};

/** Served: the release gate let the call through. The service then answers as usual (here every route succeeds except
 *  record calculation, which correctly says this completed assessment already has one). */
const served = async (claims: Record<string, unknown>) => {
  for (const [name, go] of Object.entries(routes(claims))) {
    const r = await go();
    if (name === 'record calculation') { expect(JSON.parse(r.body).error, name).toBe('calculation_exists'); continue; }
    expect(r.status, `${name}: ${r.body}`).toBeLessThan(400);
  }
};

const approved = () => ({ manifest: { ...MANIFEST, status: 'APPROVED', approval: { approvedBy: 'Practice lead', approvedOn: '2026-12-01', decision: 'APPROVED', note: '' } }, bankStatus: 'approved' });
/** The same release as a draft, with a draft bank: how the gate treats any release that is not approved. */
const DRAFT_MANIFEST = { ...MANIFEST, status: 'DRAFT_PENDING_PRACTICE_LEAD', approval: { approvedBy: null, approvedOn: null, decision: null, note: '' } };
const draft = () => ({ manifest: DRAFT_MANIFEST, bankStatus: 'draft' });
const NO_GROUP = { email: 'nogroup@example.com', sub: 's4' };

beforeEach(async () => {
  store = memoryStore();
  delete process.env.COST_IQ_RELEASE_ENVIRONMENT;
  delete process.env.COST_IQ_DRAFT_RELEASE_USERS;
  setCostIqManifestSource(null);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
  await seed(PILOT.email);
});
afterEach(() => { setCostIqManifestSource(null); delete process.env.COST_IQ_RELEASE_ENVIRONMENT; delete process.env.COST_IQ_DRAFT_RELEASE_USERS; });

// Methodology 9.2.0 (20 Dec 2026, Amplitude added as a comparison method): this build carries the draft release COSTIQ-2.4.0-PREVIEW. It records no approval identity: the product
// owner records the release decision in the manifest, and this block changes with it. Until then production serves pilot users only.
describe('the release this build carries: the 9.2.0 draft', () => {
  it('is COSTIQ-2.4.0-PREVIEW, a draft pending the product owner, with the fail-closed control kept', () => {
    expect(MANIFEST).toMatchObject({
      releaseId: 'COSTIQ-2.4.0-PREVIEW', status: 'DRAFT_PENDING_PRACTICE_LEAD', methodology: { masterVersion: '9.2.0' }, baseline: { questions: 143 },
      controls: { failClosedBeforeApprovedBundle: true },
      approval: { decision: 'PENDING' }
    });
    expect(MANIFEST.approval.approvedBy).toBeUndefined();
    expect(MANIFEST.approval.approvedOn).toBeUndefined();
    expect(MANIFEST.approval.note).not.toMatch(/validated by (the|a|its) practice lead/i);
  });

  it('in production serves a pilot user and refuses a Consultant who is not one, until the release decision is recorded', async () => {
    process.env.COST_IQ_RELEASE_ENVIRONMENT = 'production';
    process.env.COST_IQ_DRAFT_RELEASE_USERS = PILOT.email;
    expect(costIqRelease(ev('GET', '/', OTHER))).toMatchObject({ ok: false });
    await served(PILOT);
    expect((await routes(OTHER).questions()).status).toBe(403);
    // Once approved, the same release serves every authorised Consultant with no allow-list.
    setCostIqManifestSource(approved);
    delete process.env.COST_IQ_DRAFT_RELEASE_USERS;
    expect(costIqRelease(ev('GET', '/', OTHER))).toMatchObject({ ok: true, via: 'approved', check: { release: { releaseId: 'COSTIQ-2.4.0-PREVIEW', approved: true } } });
    const other = routes(OTHER);
    expect((await other.questions()).status).toBe(200);
    expect((await other['read one']()).status).toBe(404);   // L-1: another consultant's assessment is still not disclosed
  });

  it('still refuses the unauthenticated, users with no Cost IQ group, and blocked accounts, behind the deployed route guard', async () => {
    process.env.COST_IQ_RELEASE_ENVIRONMENT = 'production';
    const refused = async (claims: Record<string, unknown>, status: number, error: string) => {
      for (const [name, go] of Object.entries(routes(claims, {}, withCostIqStaff))) {
        const r = await go();
        expect(r.status, `${name}: ${r.body.slice(0, 200)}`).toBe(status);
        expect(JSON.parse(r.body).error, name).toBe(error);
      }
    };
    await refused({}, 401, 'authentication_required');
    // A Cost IQ view permission (held by everyone in this file) is not consultant access without the group.
    await refused(NO_GROUP, 403, 'cost_iq_staff_required');
    await refused({ ...NO_GROUP, 'cognito:groups': ['Viewer'] }, 403, 'cost_iq_staff_required');
    setDomainStore({ check: async () => ({ allowed: false, reason: 'blocked_domain' }) });
    try { await refused(OTHER, 403, 'account_blocked'); }
    finally { setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) }); }
  });

  it('still refuses client editions (client PDF, client CSV, CIO brief) pending counsel review when the switch is not enabled', async () => {
    process.env.COST_IQ_RELEASE_ENVIRONMENT = 'production';
    process.env.COST_IQ_DRAFT_RELEASE_USERS = PILOT.email;
    delete process.env.COST_IQ_CLIENT_EDITIONS;
    try {
      const client = routes(PILOT, { query: { view: 'client' } });
      for (const name of ['report PDF', 'report CSV', 'CIO brief'] as const) {
        const r = await client[name]();
        expect(r.status, name).toBe(403);
        expect(JSON.parse(r.body).error, name).toBe('client_edition_pending_counsel_review');
      }
    } finally { process.env.COST_IQ_CLIENT_EDITIONS = 'enabled'; }
  });

  it('keeps the AI service off: generating a narrative and switching it on for an engagement are refused', async () => {
    process.env.COST_IQ_RELEASE_ENVIRONMENT = 'production';
    process.env.COST_IQ_DRAFT_RELEASE_USERS = PILOT.email;
    const n = narrative(store, { enabled: () => false, start: async () => {}, now: () => NOW });
    for (const action of ['generate', 'enable']) {
      const r = await run(n, ev('POST', '/api/cost-iq/narrative', PILOT, { action, assessmentId: ID }));
      expect(r.status, action).toBe(503);
      expect(JSON.parse(r.body).error, action).toBe('ai_service_off');
    }
    expect((await store.get(ID))?.aiEnabled ?? false).toBe(false);
  });
});

describe('D4 a draft release in production', () => {
  beforeEach(() => { setCostIqManifestSource(draft); });

  it('the injected release is a draft that the gate validates', () => {
    expect(costIqRelease(ev('GET', '/', PILOT))).toMatchObject({ ok: false, status: 403, error: 'release_not_approved' });
  });

  it('is refused to an ordinary user on every entry point, and to an Admin who is not a pilot user', async () => {
    process.env.COST_IQ_RELEASE_ENVIRONMENT = 'production';
    process.env.COST_IQ_DRAFT_RELEASE_USERS = PILOT.email;
    await refusedEverywhere(OTHER, 403, 'release_not_approved');
    await refusedEverywhere(ADMIN, 403, 'release_not_approved');
  });

  it('is refused when no environment is set (production is assumed) and no allow-list is set', async () => {
    await refusedEverywhere(PILOT, 403, 'release_not_approved');
    process.env.COST_IQ_RELEASE_ENVIRONMENT = 'dev';
    await refusedEverywhere(PILOT, 403, 'release_not_approved');
  });

  it('serves an allow-listed pilot user on every entry point, matched on the token address in any case', async () => {
    process.env.COST_IQ_RELEASE_ENVIRONMENT = 'production';
    process.env.COST_IQ_DRAFT_RELEASE_USERS = ' someone@example.com , PILOT@Example.com ';
    await served(PILOT);
  });

  it('cannot be opened from the browser: body flags, query parameters, headers and claimed roles are ignored', async () => {
    process.env.COST_IQ_RELEASE_ENVIRONMENT = 'production';
    process.env.COST_IQ_DRAFT_RELEASE_USERS = PILOT.email;
    const forged = {
      body: { pilot: true, releaseStatus: 'APPROVED', environment: 'development', respondentEmail: PILOT.email },
      query: { pilot: '1', environment: 'development', email: PILOT.email },
      headers: { 'x-cost-iq-pilot': 'true', 'x-user-email': PILOT.email }
    };
    await refusedEverywhere({ ...OTHER, 'cognito:groups': ['Admin', 'Pilot', 'Consultant'], 'custom:pilot': 'true' }, 403, 'release_not_approved', forged);
    // The address must be the verified one: a pilot address elsewhere in the claims does not count.
    await refusedEverywhere({ ...OTHER, 'custom:email': PILOT.email, username: PILOT.email }, 403, 'release_not_approved', forged);
  });
});

describe('D4 a draft release in development', () => {
  beforeEach(() => { setCostIqManifestSource(draft); });

  it('serves every authorised user on every entry point', async () => {
    process.env.COST_IQ_RELEASE_ENVIRONMENT = 'development';
    await served(PILOT);
    // Another user reaches the services; ownership still keeps them out of the pilot's record.
    const other = routes(OTHER);
    expect((await other.questions()).status).toBe(200);
    expect((await other['read one']()).status).toBe(404);   // L-1: not disclosed
  });
});

describe('D4 an approved release', () => {
  it('serves every authorised user in production, with no allow-list', async () => {
    setCostIqManifestSource(approved);
    process.env.COST_IQ_RELEASE_ENVIRONMENT = 'production';
    expect(costIqRelease(ev('GET', '/', OTHER))).toMatchObject({ ok: true, via: 'approved' });
    await served(PILOT);
    expect((await routes(OTHER).questions()).status).toBe(200);
  });
});

describe('D4 a missing, malformed or inconsistent release fails closed', () => {
  const bad: Array<[string, () => { manifest: unknown; bankStatus?: string | null }]> = [
    ['no manifest', () => ({ manifest: null })],
    ['not an object', () => ({ manifest: 'COSTIQ' })],
    ['no release id', () => ({ manifest: { ...MANIFEST, releaseId: '' } })],
    ['no status', () => ({ manifest: { ...MANIFEST, status: undefined } })],
    ['unknown status', () => ({ manifest: { ...MANIFEST, status: 'PUBLISHED' } })],
    ['a Sales Preview status (not a release status)', () => ({ manifest: { ...MANIFEST, status: 'SALES_PREVIEW' } })],
    ['no fail-closed control', () => ({ manifest: { ...MANIFEST, controls: {} } })],
    ['another release than the bank', () => ({ manifest: { ...MANIFEST, releaseId: 'COSTIQ-9.9.9' } })],
    ['another methodology than the bank', () => ({ manifest: { ...MANIFEST, methodology: { ...MANIFEST.methodology, masterVersion: '6.6.0' } } })],
    ['another calibration than loaded', () => ({ manifest: { ...MANIFEST, methodology: { ...MANIFEST.methodology, findingCalibrationVersion: '7.1.1' } } })],
    ['another gate version than loaded', () => ({ manifest: { ...MANIFEST, methodology: { ...MANIFEST.methodology, opportunityGateVersion: '7.0.0' } } })],
    ['approved without an approver', () => ({ manifest: { ...MANIFEST, approval: { ...MANIFEST.approval, approvedBy: null } }, bankStatus: 'approved' })],
    ['approved without a date', () => ({ manifest: { ...MANIFEST, approval: { ...MANIFEST.approval, approvedOn: null } }, bankStatus: 'approved' })],
    ['approved without the decision', () => ({ manifest: { ...MANIFEST, approval: { ...MANIFEST.approval, decision: null } }, bankStatus: 'approved' })],
    ['approved while the bank is a draft', () => ({ manifest: approved().manifest, bankStatus: 'draft' })],
    ['a draft while the bank says approved', () => ({ manifest: DRAFT_MANIFEST, bankStatus: 'approved' })]
  ];
  it.each(bad)('%s: every entry point refuses everyone, in development too', async (_name, src) => {
    setCostIqManifestSource(src);
    process.env.COST_IQ_RELEASE_ENVIRONMENT = 'development';
    process.env.COST_IQ_DRAFT_RELEASE_USERS = PILOT.email;
    await refusedEverywhere(PILOT, 503, 'release_configuration_invalid');
  });
});
