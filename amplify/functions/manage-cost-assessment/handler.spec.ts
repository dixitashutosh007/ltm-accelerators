/**
 * Cost IQ save and resume (CQ1): ownership taken from the token, no cross-user access, server-computed result, immutable
 * completion, delete with the activity pointer, 24-month expiry. Runs against the in-memory store.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { createHandler } from './handler';
import { memoryStore, type CostIqAssessmentStore } from './store';
import { memoryStore as finopsMemoryStore, type FinOpsAssessmentStore } from '../manage-finops-assessment/store';
import { evaluateFinOpsIqV3 } from '../../../packages/engine-core/src/accelerators/finops-iq/v3/evaluate';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setActivityStore } from '../_shared/activity-recorder.mjs';
import { setPermissionSource, setDomainStore } from '../_shared/access';
import { createRequire } from 'node:module';
import { gunzipSync, gzipSync } from 'node:zlib';
import { createHandler as reportHandler } from '../cost-iq-report/handler';
import { readCalculations } from '../../../packages/engine-core/src/accelerators/cost-iq/calculation';
import { INDICATIVE_LIBRARY } from '../../../packages/engine-core/src/accelerators/cost-iq/indicative';

const require = createRequire(import.meta.url);
const engine = require('../../../packages/engine-core/src/accelerators/cost-iq/evaluate.cjs');

// These tests cover the service, not release control (cost-iq-release.spec.ts): they run as a development environment,
// where the draft Cost IQ release is permitted (Phase 2 increment 1, D4).
process.env.COST_IQ_RELEASE_ENVIRONMENT = 'development';

const ME = 'consultant@example.com';
const NOW = new Date('2026-11-04T10:00:00Z');
const OTHER = { email: 'other@example.com', sub: 's2', 'cognito:groups': ['Consultant'] };
const ADMIN = { email: 'admin@example.com', sub: 's3', 'cognito:groups': ['Admin'] };
let store: CostIqAssessmentStore;
let finopsStore: FinOpsAssessmentStore;
let handler: ReturnType<typeof createHandler>;
let activity: { recordAssessment: ReturnType<typeof vi.fn>; removeAssessment: ReturnType<typeof vi.fn> };
let scored: any[];

const NO_FINOPS = 'nofinops@example.com';
setPermissionSource(async email => (email === NO_FINOPS ? { take: ['cost-iq'] } : { take: ['cost-iq', 'finops-iq'] }));
setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) });

const event = (method: 'GET' | 'POST', opts: { body?: unknown; query?: Record<string, string>; claims?: Record<string, unknown> } = {}): any => ({
  rawPath: '/api/cost-iq/assessment', headers: {},
  requestContext: { requestId: 'r1', http: { method }, authorizer: { jwt: { claims: opts.claims ?? { email: ME, sub: 's1', 'cognito:groups': ['Consultant'] } } } },
  body: opts.body === undefined ? undefined : JSON.stringify(opts.body), isBase64Encoded: false, queryStringParameters: opts.query
});
const call = async (e: any) => { const r = (await handler(e)) as APIGatewayProxyStructuredResultV2; return { status: r.statusCode, body: JSON.parse(String(r.body)) }; };
const snapshot = (over: Record<string, unknown> = {}) => ({
  assessmentId: 'CIQ-0001-abcd', releaseId: 'COSTIQ-0.7.8', methodologyVersion: '6.6.0', status: 'in_progress', clientName: 'Example Bank',
  selectedAreasJson: JSON.stringify(['Infrastructure']), answersJson: JSON.stringify({ 'CORE-04': '25M_50M' }), subjectiveJson: '{}', startedAt: '2026-11-04T09:00:00Z', ...over
});
const save = (over: Record<string, unknown> = {}, action = 'save', claims?: Record<string, unknown>, progress?: unknown) =>
  call(event('POST', { body: { action, snapshot: snapshot(over), progress }, claims }));

beforeEach(() => {
  store = memoryStore();
  scored = [];
  finopsStore = finopsMemoryStore() as any;
  handler = createHandler(store, () => NOW, args => { scored.push(args); return { headlines: { costIQ: 61 } }; }, finopsStore);
  activity = { recordAssessment: vi.fn(async () => {}), removeAssessment: vi.fn(async () => {}) };
  setActivityStore(activity as any);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
});

describe('Cost IQ assessment API', () => {
  it('saves a draft, lists it without answers, and resumes it with answers', async () => {
    const saved = await save({}, 'save', undefined, { stage: 'Cloud', percent: 30 });
    expect(saved.status).toBe(200);
    expect(saved.body.data).toMatchObject({ assessmentId: 'CIQ-0001-abcd', respondentEmail: ME, status: 'in_progress' });
    const list = await call(event('GET'));
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].answersJson).toBeUndefined();
    const one = await call(event('GET', { query: { assessmentId: 'CIQ-0001-abcd' } }));
    expect(JSON.parse(one.body.data.answersJson)).toEqual({ 'CORE-04': '25M_50M' });
    expect(activity.recordAssessment).toHaveBeenCalledWith(ME, expect.objectContaining({ accelerator: 'cost-iq', stage: 'Cloud', percent: 30 }));
  });

  it('takes the owner from the token, not the body', async () => {
    const r = await save({ respondentEmail: 'victim@example.com' });
    expect(r.body.data.respondentEmail).toBe(ME);
  });

  it('computes the result on completion from the saved answers and ignores any result the browser sends', async () => {
    const done = await save({ resultJson: JSON.stringify({ headlines: { costIQ: 100 } }) }, 'complete');
    expect(done.status).toBe(200);
    expect(scored).toEqual([{ answers: { 'CORE-04': '25M_50M' }, scope: { selectedAreas: ['Infrastructure'] } }]);
    const one = await call(event('GET', { query: { assessmentId: 'CIQ-0001-abcd' } }));
    expect(JSON.parse(one.body.data.resultJson).headlines.costIQ).toBe(61);
    expect(one.body.data).toMatchObject({ status: 'completed', completedAt: NOW.toISOString() });
    expect(activity.recordAssessment).toHaveBeenLastCalledWith(ME, expect.objectContaining({ status: 'completed', stage: 'Completed', percent: 100 }));
  });

  it('keeps a completed assessment immutable', async () => {
    await save({}, 'complete');
    expect((await save({ answersJson: '{"CORE-04":"50M_100M"}' })).status).toBe(409);
  });

  it('sets expiry 24 months after the change', async () => {
    const r = await save();
    expect(r.body.data.expiresAt).toBe(Math.floor(new Date('2028-11-04T10:00:00Z').getTime() / 1000));
  });

  it("does not let another user read, overwrite, list or delete an assessment", async () => {
    await save();
    expect((await call(event('GET', { query: { assessmentId: 'CIQ-0001-abcd' }, claims: OTHER }))).status).toBe(404);   // L-1
    expect((await save({ clientName: 'Hijack' }, 'save', OTHER)).status).toBe(403);
    expect((await call(event('GET', { claims: OTHER }))).body.data).toEqual([]);
    expect((await call(event('POST', { body: { action: 'delete', assessmentId: 'CIQ-0001-abcd' }, claims: OTHER }))).status).toBe(404);   // L-1
    expect(await store.get('CIQ-0001-abcd')).not.toBeNull();
  });

  it('refuses a normal user records saved before CQ1, which have no owner', async () => {
    await store.create({ assessmentId: 'CIQ-legacy-01', acceleratorId: 'cost-iq', releaseId: 'r', methodologyVersion: 'm', status: 'in_progress', selectedAreasJson: '[]', answersJson: '{}', startedAt: 'x', updatedAt: 'x' });
    expect((await call(event('GET', { query: { assessmentId: 'CIQ-legacy-01' } }))).status).toBe(404);   // L-1
    expect((await call(event('POST', { body: { action: 'delete', assessmentId: 'CIQ-legacy-01', reason: 'Not mine to delete' } }))).status).toBe(404);   // L-1
    // An Admin can read it and soft-delete it, but not save it: saving is a Consultant's (WP3, OD-5), and there is no owner.
    expect((await call(event('GET', { query: { assessmentId: 'CIQ-legacy-01' }, claims: ADMIN }))).status).toBe(200);
    expect((await save({ assessmentId: 'CIQ-legacy-01' }, 'save', ADMIN)).body.error).toBe('consultant_role_required');
    expect((await call(event('POST', { body: { action: 'delete', assessmentId: 'CIQ-legacy-01', reason: 'Ownerless record from before CQ1' }, claims: ADMIN }))).status).toBe(200);
    expect(activity.removeAssessment).not.toHaveBeenCalled();
  });

  it('lets an Admin read any assessment and soft-delete it with a reason (WP3, D-2)', async () => {
    await save();
    expect((await call(event('GET', { query: { assessmentId: 'CIQ-0001-abcd' }, claims: ADMIN }))).status).toBe(200);
    expect((await call(event('POST', { body: { action: 'delete', assessmentId: 'CIQ-0001-abcd' }, claims: ADMIN }))).body.error).toBe('reason_required');
    expect((await call(event('POST', { body: { action: 'delete', assessmentId: 'CIQ-0001-abcd', reason: 'Duplicate of another draft' }, claims: ADMIN }))).status).toBe(200);
    expect((await store.get('CIQ-0001-abcd'))?.deletedBy).toBe('admin@example.com');
  });

  it("delete is a soft delete: the record is kept and hidden, and the owner's activity pointer is removed (WP3, OWN-3)", async () => {
    await save();
    const del = await call(event('POST', { body: { action: 'delete', assessmentId: 'CIQ-0001-abcd', reason: 'Started by mistake' } }));
    expect(del.body.data).toEqual({ assessmentId: 'CIQ-0001-abcd', deleted: true, deletedAt: NOW.toISOString() });
    const kept = await store.get('CIQ-0001-abcd');
    expect(kept).toMatchObject({ deletedAt: NOW.toISOString(), deletedBy: ME, deletionReason: 'Started by mistake' });
    expect(kept?.answersJson).toBeTruthy();
    expect((await call(event('GET', { query: { assessmentId: 'CIQ-0001-abcd' } }))).status).toBe(410);
    expect((await call(event('GET'))).body.data).toEqual([]);
    expect(activity.removeAssessment).toHaveBeenCalledWith(ME, 'cost-iq', 'CIQ-0001-abcd');
  });

  it('treats an expired record as deleted', async () => {
    await store.create({ assessmentId: 'CIQ-expired-1', acceleratorId: 'cost-iq', releaseId: 'r', methodologyVersion: 'm', status: 'in_progress', respondentEmail: ME, selectedAreasJson: '[]', answersJson: '{}', startedAt: 'x', updatedAt: 'x', expiresAt: 1 });
    expect((await call(event('GET', { query: { assessmentId: 'CIQ-expired-1' } }))).status).toBe(404);
    expect((await call(event('GET'))).body.data).toEqual([]);
  });

  it('validates the snapshot', async () => {
    expect((await save({ assessmentId: 'x' })).status).toBe(400);
    // D1 (Phase 2 increment 1): version fields from the browser are no longer required; the server stamps its own (tests below).
    expect((await save({ selectedAreasJson: '{}' })).status).toBe(400);
    expect((await save({ answersJson: '[1]' })).status).toBe(400);
    expect((await save({ answersJson: 'not json' })).status).toBe(400);
    expect((await save({ answersJson: JSON.stringify({ blob: 'x'.repeat(210_000) }) })).status).toBe(400);
  });
});

describe('Cost IQ links a FinOps IQ result as its cloud line (shared value model, stage 2)', () => {
  const SCENARIOS: any[] = JSON.parse(readFileSync(join(__dirname, '../../../docs/cio-readiness/finops-iq/design/reference-scenarios.json'), 'utf8')).scenarios;
  const CODE: Record<string, string> = { R: 'run', W: 'walk', C: 'crawl', N: 'not_yet', U: 'unknown' };
  const REPORTS = ['cost_by_owner', 'forecast', 'anomaly_alerts', 'unit_cost_trend', 'commitment_coverage'];
  const UN08: Record<string, any> = { run: REPORTS, walk: REPORTS.slice(0, 3), crawl: REPORTS.slice(0, 1), not_yet: [], unknown: 'unknown' };
  const run = () => {
    for (const sc of SCENARIOS) {
      const answers = Object.fromEntries(Object.entries<string>(sc.inputs.answers).map(([q, c]) => [q, q === 'UN-08' ? UN08[CODE[c]] : CODE[c]]));
      const r = evaluateFinOpsIqV3({ mode: sc.mode, facts: sc.inputs.facts, answers: answers as any, assessmentDate: '2026-10-14' });
      if (r.value.moneyShown && r.value.status === 'quantified') return r;
    }
    throw new Error('no reference scenario shows money');
  };
  const finopsRecord = (over: Record<string, unknown> = {}) => ({
    assessmentId: 'FIQ-0001-done', clientName: 'Example Bank', respondentEmail: ME, status: 'completed', mode: 'workshop', engineVersion: 'x',
    requestJson: '{}', startedAt: '2026-10-14T00:00:00Z', completedAt: '2026-10-14T01:00:00Z', resultJson: JSON.stringify(run()), ...over
  }) as any;
  const link = (claims?: Record<string, unknown>, ids: { a?: string; f?: string } = {}) =>
    call(event('POST', { body: { action: 'link_finops', reason: 'Recorded in a test', assessmentId: ids.a ?? 'CIQ-0001-abcd', finopsAssessmentId: ids.f ?? 'FIQ-0001-done' }, claims }));

  it("lists the caller's completed FinOps IQ assessments, and only theirs", async () => {
    await finopsStore.create(finopsRecord());
    await finopsStore.create(finopsRecord({ assessmentId: 'FIQ-0002-draft', status: 'in_progress', resultJson: null }));
    await finopsStore.create(finopsRecord({ assessmentId: 'FIQ-0003-other', respondentEmail: OTHER.email }));
    const list = await call(event('GET', { query: { finopsSessions: '1' } }));
    expect(list.body.data.map((x: any) => x.assessmentId)).toEqual(['FIQ-0001-done']);
    expect(list.body.data[0].resultJson).toBeUndefined();
  });

  it("stores FinOps IQ's own figures as the summary, and never recomputes them", async () => {
    await save();
    await finopsStore.create(finopsRecord());
    const r = await link();
    expect(r.status).toBe(200);
    const one = await call(event('GET', { query: { assessmentId: 'CIQ-0001-abcd' } }));
    expect(one.body.data.finopsAssessmentId).toBe('FIQ-0001-done');
    const summary = JSON.parse(one.body.data.finopsSummaryJson);
    const engine = run();
    expect(summary.schema).toBe('finops-iq-cost-summary/1');
    expect(summary.status).toBe('quantified');
    expect(summary.cases.expected.grossRunRate.value).toBe(engine.value.totals!.expected.grossRunRate.value);
    expect(scored).toEqual([]);
  });

  it('refuses another user\'s FinOps IQ assessment, an unfinished one, and a caller with no FinOps IQ access', async () => {
    await save();
    await finopsStore.create(finopsRecord({ assessmentId: 'FIQ-0003-other', respondentEmail: OTHER.email }));
    await finopsStore.create(finopsRecord({ assessmentId: 'FIQ-0002-draft', status: 'in_progress', resultJson: null }));
    expect((await link(undefined, { f: 'FIQ-0003-other' })).status).toBe(404);   // R-1: as if it did not exist
    expect((await link(undefined, { f: 'FIQ-0002-draft' })).status).toBe(409);
    expect((await link(undefined, { f: 'FIQ-9999-none' })).status).toBe(404);
    const noFinops = { email: NO_FINOPS, sub: 's9', 'cognito:groups': ['Consultant'] };
    await call(event('POST', { body: { action: 'save', snapshot: snapshot({ assessmentId: 'CIQ-0009-nofin' }) }, claims: noFinops }));
    await finopsStore.create(finopsRecord({ assessmentId: 'FIQ-0009-nofin', respondentEmail: NO_FINOPS }));
    expect((await link(noFinops, { a: 'CIQ-0009-nofin', f: 'FIQ-0009-nofin' })).status).toBe(403);
    expect((await call(event('GET', { query: { finopsSessions: '1' }, claims: noFinops }))).status).toBe(403);
    expect(JSON.parse((await call(event('GET', { query: { assessmentId: 'CIQ-0001-abcd' } }))).body.data.finopsSummaryJson ?? 'null')).toBeNull();
  });

  it("does not let a user link into someone else's Cost IQ assessment", async () => {
    await save();
    await finopsStore.create(finopsRecord());
    await finopsStore.create(finopsRecord({ assessmentId: 'FIQ-0004-oth2', respondentEmail: OTHER.email }));
    expect((await link(OTHER, { f: 'FIQ-0004-oth2' })).status).toBe(404);   // L-1: the Cost IQ record is not disclosed
  });

  it('links after completion without touching the answers or the Cost IQ result', async () => {
    await save({}, 'complete');
    await finopsStore.create(finopsRecord());
    const before = (await call(event('GET', { query: { assessmentId: 'CIQ-0001-abcd' } }))).body.data;
    expect((await link()).status).toBe(200);
    const after = (await call(event('GET', { query: { assessmentId: 'CIQ-0001-abcd' } }))).body.data;
    expect(after.status).toBe('completed');
    expect(after.answersJson).toBe(before.answersJson);
    expect(after.resultJson).toBe(before.resultJson);
    expect(after.finopsAssessmentId).toBe('FIQ-0001-done');
    expect((await save({ answersJson: JSON.stringify({ 'CORE-04': 'GT1B' }) })).status).toBe(409);
  });

  it('lets the owner unlink, which removes the summary', async () => {
    await save();
    await finopsStore.create(finopsRecord());
    await link();
    expect((await call(event('POST', { body: { action: 'unlink_finops', reason: 'Recorded in a test', assessmentId: 'CIQ-0001-abcd' } }))).status).toBe(200);
    const one = await call(event('GET', { query: { assessmentId: 'CIQ-0001-abcd' } }));
    expect(one.body.data.finopsAssessmentId ?? null).toBeNull();
    expect(one.body.data.finopsSummaryJson ?? null).toBeNull();
  });

  describe('non-cloud lever evidence', () => {
    const evidence = (over: Record<string, unknown> = {}) => ({ currency: 'GBP', internalRatePerFteMonth: 9000, levers: { 'LEV-11': { unusedAnnualCost: 800000, addressableSpend: 2000000 } }, ...over });
    const setEv = (e: unknown, claims?: Record<string, unknown>) => call(event('POST', { body: { action: 'set_lever_evidence', reason: 'Recorded in a test', assessmentId: 'CIQ-0001-abcd', evidence: e }, claims }));

    it('stores the measured figures for the owner without touching answers or result, keeps them across a save, and clears them', async () => {
      await save({ clientCurrency: 'GBP' });
      const before = (await call(event('GET', { query: { assessmentId: 'CIQ-0001-abcd' } }))).body.data;
      expect((await setEv(evidence())).status).toBe(200);
      const after = (await call(event('GET', { query: { assessmentId: 'CIQ-0001-abcd' } }))).body.data;
      expect(JSON.parse(after.leverEvidenceJson).levers['LEV-11'].unusedAnnualCost).toBe(800000);
      expect(after.answersJson).toBe(before.answersJson);
      await save({ clientCurrency: 'GBP', answersJson: JSON.stringify({ 'CORE-04': 'LT5M' }) });
      expect(JSON.parse((await call(event('GET', { query: { assessmentId: 'CIQ-0001-abcd' } }))).body.data.leverEvidenceJson).currency).toBe('GBP');
      expect((await setEv(null)).status).toBe(200);
      expect((await call(event('GET', { query: { assessmentId: 'CIQ-0001-abcd' } }))).body.data.leverEvidenceJson ?? null).toBeNull();
    });

    it('refuses unknown levers, negative or non-numeric money, a share above one, and a currency other than the assessment\'s', async () => {
      await save({ clientCurrency: 'GBP' });
      for (const bad of [evidence({ levers: { 'LEV-09': { unusedAnnualCost: 1 } } }), evidence({ levers: { 'LEV-11': { unusedAnnualCost: -1 } } }), evidence({ levers: { 'LEV-11': { unusedAnnualCost: '9' } } }),
        evidence({ levers: { 'LEV-11': { unusedAnnualCost: 1, renewingYear1Share: 1.5 } } }), evidence({ internalRatePerFteMonth: -3 }), evidence({ currency: 'USD' }), 'x'])
        expect((await setEv(bad)).status, JSON.stringify(bad)).toBe(400);
    });

    it('refuses someone else\'s assessment', async () => {
      await save({ clientCurrency: 'GBP' });
      expect((await setEv(evidence(), OTHER)).status).toBe(404);   // L-1
    });
  });

  it('keeps the linked summary when the assessment is saved again, and carries nothing consultant-only', async () => {
    await save();
    await finopsStore.create(finopsRecord());
    await link();
    await save({ answersJson: JSON.stringify({ 'CORE-04': '50M_100M' }) });
    const one = await call(event('GET', { query: { assessmentId: 'CIQ-0001-abcd' } }));
    expect(one.body.data.finopsAssessmentId).toBe('FIQ-0001-done');
    expect(one.body.data.finopsSummaryJson).not.toContain('"hypothesis"');
  });
});


/**
 * Phase 2, increment 1 (D1, D2) at the service: the server stamps the versions, completion stores calculation revision 1,
 * later supported changes append revisions without rewriting earlier ones, and the report is reproduced from them. Runs the
 * real engine and the real report service against the in-memory store.
 */
describe('Cost IQ release integrity: versions and calculations (Phase 2, increment 1)', () => {
  const releaseLib = require('../../../packages/engine-core/src/accelerators/cost-iq/release.cjs');
  const SERVER = releaseLib.validateRelease().versions;
  const AREAS = ['Infrastructure', 'Applications', 'Network', 'Data', 'Vendors & Commercials'];
  const ANSWERS = {
    'CORE-01': ['ON_PREM', 'NETWORK', 'DATA', 'EXTERNAL'], 'CTX-01': 'GBP', 'CORE-04': '25M_50M', 'CORE-05': ['INFRA', 'NETWORK', 'DATA', 'EXTERNAL', 'APPS'],
    'CORE-33': 'E', 'ADP-11': 1, 'ADP-75': 'UNMANAGED', 'ADP-79': 'UNGOVERNED', 'ADP-14': 'FIXED', 'BASE:DATA_PLATFORM_SPEND': 2_000_000
  };
  const F009 = ['asset inventory', 'utilization/capacity data', 'refresh/lifecycle plan'];
  const ID = 'CIQ-0009-calc';
  let report: ReturnType<typeof reportHandler>;
  const snap = (over: Record<string, unknown> = {}) => ({ assessmentId: ID, clientName: 'Example Bank', clientCurrency: 'GBP', selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify(ANSWERS), ...over });
  const post = (body: unknown, claims?: Record<string, unknown>) => call(event('POST', { body, claims }));
  const get = async () => (await store.get(ID))!;
  const revisions = async () => (readCalculations(await get()) as any).revisions as any[];
  const csv = async (query: Record<string, string> = {}) => {
    const r = (await report(event('GET', { query: { assessmentId: ID, format: 'csv', view: 'consultant', ...query }, claims: { email: ME, sub: 's1', 'cognito:groups': '[Consultant]' } }))) as APIGatewayProxyStructuredResultV2;
    return { status: r.statusCode, body: String(r.body), revision: (r.headers as any)?.['X-Cost-Iq-Calculation'] };
  };
  const lever = (feasibility: Record<string, string>, evidence: Record<string, string[]> = { 'F-009': F009 }) => ({ action: 'set_lever_evidence', reason: 'Recorded in a test', assessmentId: ID, evidence: { currency: 'GBP', levers: {}, feasibility, evidence } });

  beforeEach(() => {
    handler = createHandler(store, () => NOW, undefined, finopsStore);
    report = reportHandler(store, () => NOW);
  });

  it('D1: stamps the server\'s release and methodology; tampered, invalid or missing browser values change nothing', async () => {
    for (const versions of [{ releaseId: 'COSTIQ-9.9.9', methodologyVersion: '99.0.0' }, { releaseId: 42, methodologyVersion: { v: 1 } }, {}, { releaseId: '', methodologyVersion: '' }]) {
      const saved = await post({ action: 'save', snapshot: snap(versions) });
      expect(saved.status, JSON.stringify(versions)).toBe(200);
      expect(saved.body.data).toMatchObject({ releaseId: SERVER.releaseId, methodologyVersion: SERVER.methodologyVersion });
    }
    const done = await post({ action: 'complete', snapshot: snap({ releaseId: 'COSTIQ-0.0.1', methodologyVersion: '1.0.0' }) });
    expect(done.status).toBe(200);
    expect(await get()).toMatchObject({ releaseId: SERVER.releaseId, methodologyVersion: SERVER.methodologyVersion });
    const [r1] = await revisions();
    expect(r1).toMatchObject({ revision: 1, basis: 'completion', reason: 'completed', createdBy: ME, versions: SERVER, completion: { releaseId: SERVER.releaseId, methodologyVersion: SERVER.methodologyVersion } });
  });

  it('D1: a completed record keeps the versions it was completed under; a later save cannot restamp it', async () => {
    await post({ action: 'complete', snapshot: snap() });
    await store.update({ assessmentId: ID, releaseId: 'COSTIQ-1.1.0', methodologyVersion: '6.7.1' });
    expect((await post({ action: 'save', snapshot: snap() })).body.error).toBe('assessment_immutable');
    expect(await get()).toMatchObject({ releaseId: 'COSTIQ-1.1.0', methodologyVersion: '6.7.1' });
  });

  it('9.5.0: the method and profile the consultant chose are scored at completion, stored with the result, and fixed after it', async () => {
    const chosen = { ...ANSWERS, 'BASE:SCORING_METHOD': 'amplitude', 'BASE:MERIDIAN': 'regulated' };
    expect((await post({ action: 'save', snapshot: snap({ answersJson: JSON.stringify({ ...ANSWERS, 'BASE:SCORING_METHOD': 'fulcrum' }) }) })).status).toBe(200);
    const refused = await post({ action: 'complete', snapshot: snap({ answersJson: JSON.stringify({ ...ANSWERS, 'BASE:SCORING_METHOD': 'fulcrum' }) }) });
    expect(refused.status).toBe(400);
    expect(JSON.stringify(refused.body)).toContain('needs_spend_split');
    expect((await post({ action: 'save', snapshot: snap({ answersJson: JSON.stringify({ ...ANSWERS, 'BASE:MERIDIAN': 'not-a-profile' }) }) })).status).toBe(400);
    expect((await post({ action: 'complete', snapshot: snap({ answersJson: JSON.stringify(chosen) }) })).status).toBe(200);
    const result = JSON.parse((await get()).resultJson!);
    expect(result.scoring).toMatchObject({ method: { id: 'amplitude', name: 'Amplitude' }, meridian: { id: 'regulated', label: 'Regulated' } });
    expect((await post({ action: 'save', snapshot: snap({ answersJson: JSON.stringify(ANSWERS) }) })).body.error).toBe('assessment_immutable');
    const [r1] = await revisions();
    expect(r1).toMatchObject({ revision: 1, basis: 'completion' });
    expect((await csv()).status).toBe(200);
  });

  it('D2: the page gets a list of revisions, never the stored calculations', async () => {
    await post({ action: 'save', snapshot: snap() });
    expect((await call(event('GET', { query: { assessmentId: ID } }))).body.data.calculation).toBeUndefined();
    const done = await post({ action: 'complete', snapshot: snap() });
    expect(done.body.data.calculationsJson).toBeUndefined();
    const one = (await call(event('GET', { query: { assessmentId: ID } }))).body.data;
    expect(one.calculationsJson).toBeUndefined();
    expect(one.calculation).toMatchObject({ status: 'recorded', current: 1, revisions: [{ revision: 1, basis: 'completion', releaseId: SERVER.releaseId }] });
    expect(JSON.stringify((await call(event('GET'))).body.data)).not.toContain('calculations');
  });

  it('D2: evidence before completion makes no revision; completion calculates with it', async () => {
    await post({ action: 'save', snapshot: snap() });
    expect((await post(lever({ 'F-009': 'MEDIUM' }))).status).toBe(200);
    expect((await get()).calculationsJson ?? null).toBeNull();
    await post({ action: 'complete', snapshot: snap() });
    const [r1] = await revisions();
    expect(r1.calculation.findings.find((f: any) => f.id === 'F-009').consultant).toMatchObject({ feasibility: 'MEDIUM', evidenceGate: { status: 'supplied' } });
  });

  it('D2: each change after completion appends a revision; earlier ones are kept and still reported as they were', async () => {
    await post({ action: 'complete', snapshot: snap() });
    const first = await csv();
    expect(first).toMatchObject({ status: 200, revision: '1' });
    expect((await post(lever({ 'F-009': 'MEDIUM' }))).status).toBe(200);
    expect((await post(lever({ 'F-009': 'LOW' }))).status).toBe(200);
    expect((await post({ action: 'set_lever_evidence', reason: 'Recorded in a test', assessmentId: ID, evidence: null })).status).toBe(200);
    const revs = await revisions();
    expect(revs.map(r => [r.revision, r.previousRevision, r.basis, r.reason])).toEqual([[1, null, 'completion', 'completed'], [2, 1, 'revision', 'lever_evidence'], [3, 2, 'revision', 'lever_evidence'], [4, 3, 'revision', 'lever_evidence']]);
    const f009 = (r: any) => r.calculation.findings.find((f: any) => f.id === 'F-009').consultant;
    expect([f009(revs[1]).feasibility, f009(revs[2]).feasibility, f009(revs[3]).evidenceGate.status]).toEqual(['MEDIUM', 'LOW', 'hypothesis']);
    expect((await csv()).revision).toBe('4');
    // Revision 1 is reported exactly as it was before any later change.
    expect(await csv({ revision: '1' })).toEqual(first);
    expect((await csv({ revision: '9' })).status).toBe(404);
    expect((await csv({ revision: 'x' })).status).toBe(400);
  });

  it('D2: a completed report keeps its figures when the sizing rates change afterwards', async () => {
    // The exact annual spend is recorded, so the report carries amounts (WP2 B-1: a band alone gives shares only).
    await post({ action: 'complete', snapshot: snap({ answersJson: JSON.stringify({ ...ANSWERS, 'BASE:SPEND': 30_000_000 }) }) });
    await post(lever({ 'F-009': 'MEDIUM', 'F-033': 'HIGH' }));
    const before = await csv();
    expect(before.status).toBe(200);
    expect(before.body).toMatch(/\d{4,}/);
    const saved = JSON.stringify(INDICATIVE_LIBRARY.findings);
    try {
      for (const f of Object.values<any>(INDICATIVE_LIBRARY.findings)) f.rate = [f.rate[0] * 3, f.rate[1] * 3];
      expect(await csv()).toEqual(before);
    } finally {
      for (const [id, f] of Object.entries<any>(JSON.parse(saved))) (INDICATIVE_LIBRARY.findings as any)[id].rate = f.rate;
    }
  });

  it('D2: linking and unlinking FinOps IQ after completion are revisions too, with the summary as it was', async () => {
    const SCENARIOS: any[] = JSON.parse(readFileSync(join(__dirname, '../../../docs/cio-readiness/finops-iq/design/reference-scenarios.json'), 'utf8')).scenarios;
    const CODE: Record<string, string> = { R: 'run', W: 'walk', C: 'crawl', N: 'not_yet', U: 'unknown' };
    const REPORTS = ['cost_by_owner', 'forecast', 'anomaly_alerts', 'unit_cost_trend', 'commitment_coverage'];
    const UN08: Record<string, any> = { run: REPORTS, walk: REPORTS.slice(0, 3), crawl: REPORTS.slice(0, 1), not_yet: [], unknown: 'unknown' };
    const result = SCENARIOS.map(sc => evaluateFinOpsIqV3({ mode: sc.mode, facts: sc.inputs.facts, answers: Object.fromEntries(Object.entries<string>(sc.inputs.answers).map(([q, c]) => [q, q === 'UN-08' ? UN08[CODE[c]] : CODE[c]])) as any, assessmentDate: '2026-10-14' })).find(r => r.value.moneyShown && r.value.status === 'quantified')!;
    await finopsStore.create({ assessmentId: 'FIQ-0009-done', clientName: 'Example Bank', respondentEmail: ME, status: 'completed', mode: 'workshop', engineVersion: 'x', requestJson: '{}', startedAt: '2026-10-14T00:00:00Z', completedAt: '2026-10-14T01:00:00Z', resultJson: JSON.stringify(result) } as any);
    await post({ action: 'complete', snapshot: snap() });
    expect((await post({ action: 'link_finops', reason: 'Recorded in a test', assessmentId: ID, finopsAssessmentId: 'FIQ-0009-done' })).status).toBe(200);
    expect((await post({ action: 'unlink_finops', reason: 'Recorded in a test', assessmentId: ID })).status).toBe(200);
    const revs = await revisions();
    expect(revs.map(r => r.reason)).toEqual(['completed', 'finops_link', 'finops_unlink']);
    expect(revs[1].calculation.finops).toMatchObject({ status: 'quantified' });
    expect(revs[1].inputs.finopsAssessmentId).toBe('FIQ-0009-done');
    expect(revs[2].calculation.finops).toBeNull();
    // With a quantified FinOps IQ line and no billing recorded, F-033 is not counted here (VM2), and that decision is kept.
    expect(revs[1].calculation.indicative.ownership).toEqual([expect.objectContaining({ findingId: 'F-033', owner: 'unknown' })]);
    expect(revs[2].calculation.indicative.ownership).toEqual([expect.objectContaining({ findingId: 'F-033', owner: 'cost-iq' })]);
  });

  it('D2: an assessment completed before calculations has no report until one is recorded, and that one says it is retrospective', async () => {
    await post({ action: 'save', snapshot: snap() });
    expect((await post({ action: 'record_calculation', reason: 'Recorded in a test', assessmentId: ID })).body.error).toBe('assessment_not_completed');
    // Completed before this increment: a result and no calculation.
    await store.update({ assessmentId: ID, status: 'completed', completedAt: NOW.toISOString(), releaseId: 'COSTIQ-1.1.0', methodologyVersion: '6.7.1', resultJson: JSON.stringify(engine.evaluateCostIq({ answers: ANSWERS, scope: { selectedAreas: AREAS } })) });
    const refused = await csv();
    expect(refused.status).toBe(409);
    expect(JSON.parse(refused.body)).toMatchObject({ error: 'calculation_missing' });
    expect((await post({ action: 'record_calculation', reason: 'Recorded in a test', assessmentId: ID }, OTHER)).status).toBe(404);   // L-1
    const recorded = await post({ action: 'record_calculation', reason: 'Recorded in a test', assessmentId: ID });
    expect(recorded.status).toBe(200);
    expect(recorded.body.data.calculation).toMatchObject({ current: 1, revisions: [{ revision: 1, basis: 'retrospective', reason: 'recorded' }] });
    const [r1] = await revisions();
    expect(r1).toMatchObject({ basis: 'retrospective', versions: SERVER, completion: { releaseId: 'COSTIQ-1.1.0', methodologyVersion: '6.7.1' } });
    expect((await csv()).status).toBe(200);
    expect((await post({ action: 'record_calculation', reason: 'Recorded in a test', assessmentId: ID })).body.error).toBe('calculation_exists');
  });

  it('D2: evidence recorded on an assessment completed before calculations makes a retrospective revision 1', async () => {
    await post({ action: 'save', snapshot: snap() });
    await store.update({ assessmentId: ID, status: 'completed', completedAt: NOW.toISOString(), resultJson: JSON.stringify(engine.evaluateCostIq({ answers: ANSWERS, scope: { selectedAreas: AREAS } })) });
    expect((await post(lever({ 'F-009': 'HIGH' }))).status).toBe(200);
    expect((await revisions()).map(r => [r.revision, r.basis, r.reason])).toEqual([[1, 'retrospective', 'lever_evidence']]);
  });

  it('D2: a stored calculation that fails verification is refused, never replaced with today\'s rules', async () => {
    await post({ action: 'complete', snapshot: snap() });
    await store.update({ assessmentId: ID, leverEvidenceJson: JSON.stringify({ currency: 'GBP', levers: {}, feasibility: { 'F-009': 'HIGH' } }) });
    const r = await csv();
    expect(r.status).toBe(409);
    expect(JSON.parse(r.body)).toMatchObject({ error: 'calculation_invalid' });
    await store.update({ assessmentId: ID, leverEvidenceJson: null, calculationsJson: '{"schema":"cost-iq-calculations/1","encoding":"gzip-base64","current":1,"revisions":"AAAA"}' });
    expect(JSON.parse((await csv()).body)).toMatchObject({ error: 'calculation_invalid' });
    // And no action builds on a corrupt history.
    expect((await post(lever({ 'F-009': 'LOW' }))).body.error).toBe('calculation_invalid');
  });

  it('Follow-up: a history whose envelope and revisions disagree is refused by the report and by every change', async () => {
    await post({ action: 'complete', snapshot: snap() });
    await post(lever({ 'F-009': 'MEDIUM' }));
    const env = JSON.parse((await get()).calculationsJson!);
    await store.update({ assessmentId: ID, calculationsJson: JSON.stringify({ ...env, count: 7 }) });
    expect(JSON.parse((await csv()).body)).toMatchObject({ error: 'calculation_invalid' });
    expect(JSON.parse((await csv({ revision: '1' })).body)).toMatchObject({ error: 'calculation_invalid' });
    expect((await post(lever({ 'F-009': 'LOW' }))).body.error).toBe('calculation_invalid');
  });

  it('D2: a change that raced another one is refused, so no revision is lost', async () => {
    await post({ action: 'complete', snapshot: snap() });
    const real = store;
    const stale = { ...real, get: async (id: string) => { const r = await real.get(id); await real.update({ assessmentId: id, updatedAt: '2026-11-04T10:59:59Z' }); return r; } } as CostIqAssessmentStore;
    handler = createHandler(stale, () => NOW, undefined, finopsStore);
    const r = await post(lever({ 'F-009': 'LOW' }));
    expect(r).toMatchObject({ status: 409, body: { error: 'assessment_changed' } });
    expect((await revisions()).map(x => x.revision)).toEqual([1]);
  });

  it('Final corrections: a corrupted older revision invalidates the history for the report, the summary and any change', async () => {
    await post({ action: 'complete', snapshot: snap() });
    await post(lever({ 'F-009': 'MEDIUM' }));
    expect((await csv()).status).toBe(200);
    const env = JSON.parse((await get()).calculationsJson!);
    const body = JSON.parse(gunzipSync(Buffer.from(env.revisions, 'base64')).toString('utf8'));
    body.revisions[0].createdBy = 'someone-else@example.com';
    await store.update({ assessmentId: ID, calculationsJson: JSON.stringify({ ...env, revisions: gzipSync(Buffer.from(JSON.stringify(body))).toString('base64') }) });
    expect(JSON.parse((await csv()).body)).toMatchObject({ error: 'calculation_invalid' });
    expect(JSON.parse((await csv({ revision: '2' })).body)).toMatchObject({ error: 'calculation_invalid' });
    expect((await call(event('GET', { query: { assessmentId: ID } }))).body.data.calculation).toMatchObject({ status: 'invalid' });
    expect((await post(lever({ 'F-009': 'LOW' }))).body.error).toBe('calculation_invalid');
  });
});
