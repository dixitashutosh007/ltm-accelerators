/**
 * Cost IQ WP3, independent review round 3, finding 5: a narrative worker that was overtaken does not change the assessment.
 * Each generation has its own token (narrativeGenerationId), set with the pending state and given to the worker; the
 * worker's outcome write, and the service's start_failed write, are conditional on the token still being current. Switching
 * AI off, soft deletion and a newer generation clear or replace the token in their own audited write.
 * The three races, played through the real services over the in-memory store:
 *   1. AI switched off while the worker runs;
 *   2. the assessment soft-deleted while the worker runs;
 *   3. an older worker finishing after a newer generation started (before and after the newer worker finishes),
 * and the start_failed path against the same three. The IAM side (the worker's table write names only assessmentId,
 * narrativeJson and narrativeGenerationId) is checked on the synthesized templates by scripts/check-backend-synth.cjs.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { createRequire } from 'node:module';
import { createHandler as narrative, runGeneration, type NarrativeJob } from './cost-iq-narrative/handler';
import { createHandler as manage } from './manage-cost-assessment/handler';
import { narrativeWorkerStoreOver } from './cost-iq-narrative/outcome-store';
import { memoryStore, type CostIqAssessmentRecord, type CostIqAssessmentStore } from './manage-cost-assessment/store';
import { memoryAuditStore } from './manage-cost-assessment/audit';
import { withCompletionCalculation } from './manage-cost-assessment/spec-support';
import { setPermissionSource, setDomainStore } from './_shared/access';
import { costBrief } from '../../packages/engine-core/src/accelerators/cost-iq/narrative';
import type { NarrativeModel, NarrativeOutput } from '../../packages/engine-core/src/ai/narrative';

process.env.COST_IQ_RELEASE_ENVIRONMENT = 'development';
const require = createRequire(import.meta.url);
const engine = require('../../packages/engine-core/src/accelerators/cost-iq/evaluate.cjs');
setPermissionSource(async () => ({ take: ['cost-iq'], accelerators: { 'cost-iq': { take: true, full: true } } }));
setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) });

const C = { email: 'c@example.com', sub: 'sub-c', 'cognito:groups': ['Consultant'] };
const A = { email: 'a@example.com', sub: 'sub-a', 'cognito:groups': ['Admin'] };
const T0 = new Date('2026-12-10T10:00:00Z');
const LATER = new Date(T0.getTime() + 6 * 60 * 1000);   // past the five minutes a pending generation is left to finish
const ID = 'CIQ-review3-0001';
const ANSWERS = { 'CORE-01': ['ON_PREM'], 'CTX-01': 'GBP', 'CORE-04': '25M_50M', 'CORE-05': ['INFRA'], 'BASE:SPEND': 40_000_000, 'EV:ADP-75': 'VALIDATED' };
const AREAS = ['Infrastructure', 'Applications'];

let store: CostIqAssessmentStore;
let audit: ReturnType<typeof memoryAuditStore>;
let jobs: NarrativeJob[];
let result: any;
let clock: Date;

const ev = (claims: any, body: unknown): any => ({
  rawPath: '/api/cost-iq/x', headers: {}, body: JSON.stringify(body), isBase64Encoded: false,
  requestContext: { requestId: 'r3', http: { method: 'POST', path: '/api/cost-iq/x' }, authorizer: { jwt: { claims } } }
});
const run = async (h: (e: any) => Promise<any>, e: any) => { const r = (await h(e)) as APIGatewayProxyStructuredResultV2; return { status: r.statusCode ?? 0, body: JSON.parse(String(r.body)) }; };
const start = async (j: NarrativeJob) => { jobs.push(j); };
const N = (startJob: (j: NarrativeJob) => Promise<void> = start) => narrative(store, { enabled: () => true, start: startJob, now: () => clock, audit });
const M = () => manage(store, () => clock, undefined, undefined, audit);
const ai = (action: 'enable' | 'disable' | 'generate', h = N(), focus?: string) => run(h, ev(C, { action, assessmentId: ID, ...(focus ? { focus } : {}) }));
// Only an Admin deletes a completed assessment (WP3, OD-2).
const del = () => run(M(), ev(A, { action: 'delete', assessmentId: ID, reason: 'Duplicate of another engagement' }));
const restore = () => run(M(), ev(A, { action: 'restore', assessmentId: ID, reason: 'Deleted in error by the consultant' }));
const raw = async () => (await store.get(ID))!;
const narrativeOf = async () => JSON.parse((await raw()).narrativeJson ?? 'null');

const grounded = (): NarrativeOutput => {
  const b = costBrief(result);
  return { summary: `The Cost IQ score is ${b.scores.costIQ}.`, priorities: b.findings.slice(0, 2).map(f => `${f.title}.`), nextSteps: b.recommendations.slice(0, 2).map(x => `The CIO to review: ${x.title}.`) };
};
/** A model that runs `during` while it is "thinking", i.e. between the worker's checks and its outcome write. */
const model = (during: () => Promise<unknown> = async () => {}) => {
  const calls = { n: 0 };
  const m: NarrativeModel = { id: 'stub-model', async generate() { calls.n++; await during(); return { output: grounded(), stopReason: 'end_turn', modelId: 'stub-model' }; } };
  return { m, calls };
};
const work = (m: NarrativeModel, job: NarrativeJob) => runGeneration(narrativeWorkerStoreOver(store), { model: () => m, now: () => clock }, job);

beforeEach(async () => {
  store = memoryStore(); audit = memoryAuditStore(); jobs = []; clock = T0;
  for (const k of ['error', 'info', 'warn'] as const) vi.spyOn(console, k).mockImplementation(() => {});
  result = await engine.evaluateCostIq({ answers: ANSWERS, scope: { selectedAreas: AREAS } });
  await store.create(withCompletionCalculation({ assessmentId: ID, acceleratorId: 'cost-iq', releaseId: 'r', methodologyVersion: 'm', status: 'completed', respondentEmail: C.email, clientName: 'Example Bank', clientCurrency: 'GBP',
    selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify(ANSWERS), resultJson: JSON.stringify(result), startedAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T10:00:00Z', completedAt: '2026-12-01T10:00:00Z', expiresAt: 1_900_000_000 } as any));
  expect((await ai('enable')).status).toBe(200);
});

describe('finding 5: each generation has its own token, in the pending state and the worker job', () => {
  it('generate sets a fresh token on the record and passes the same token to the worker; the browser never sees it', async () => {
    expect((await ai('generate')).status).toBe(202);
    const rec = await raw();
    expect(rec.narrativeGenerationId).toMatch(/^[0-9a-f-]{36}$/);
    expect(jobs.map(j => j.generationId)).toEqual([rec.narrativeGenerationId]);
    const page = await run(M(), { ...ev(C, undefined), body: undefined, requestContext: { requestId: 'r3', http: { method: 'GET', path: '/api/cost-iq/x' }, authorizer: { jwt: { claims: C } } }, queryStringParameters: { assessmentId: ID } });
    expect(page.status).toBe(200);
    expect(page.body.data.assessmentId).toBe(ID);
    expect(page.body.data).not.toHaveProperty('narrativeGenerationId');
  });
  it('the matching worker records its outcome once and clears the token; a retried delivery of the same job writes nothing', async () => {
    await ai('generate');
    const { m, calls } = model();
    expect(await work(m, jobs[0])).toMatchObject({ status: 'ok' });
    const done = await raw();
    expect(done.narrativeGenerationId).toBeNull();
    expect(JSON.parse(done.narrativeJson!).status).toBe('ok');
    expect(await work(m, jobs[0])).toBeNull();                 // Lambda retry or duplicate delivery
    expect(await raw()).toEqual(done);
    expect(calls.n).toBe(1);                                   // and the model is not called again
  });
});

describe('finding 5, race 1: AI switched off during generation', () => {
  it('switched off while the model runs: the worker exits without changing the assessment', async () => {
    await ai('generate');
    let afterDisable: CostIqAssessmentRecord | undefined;
    const { m } = model(async () => { expect((await ai('disable')).status).toBe(200); afterDisable = await raw(); });
    expect(await work(m, jobs[0])).toBeNull();
    expect(await raw()).toEqual(afterDisable);
    expect(afterDisable!.aiEnabled).toBe(false);
    expect(afterDisable!.narrativeGenerationId).toBeNull();
    expect(JSON.parse(afterDisable!.narrativeJson!)).toMatchObject({ status: 'error', error: 'cancelled', narrative: null });
  });
  it('switched off before the worker starts: no model call and no write', async () => {
    await ai('generate');
    await ai('disable');
    const before = await raw();
    const { m, calls } = model();
    expect(await work(m, jobs[0])).toBeNull();
    expect(calls.n).toBe(0);
    expect(await raw()).toEqual(before);
  });
  it('switched off and on again does not revive the old generation: its worker still writes nothing, and a new one can start at once', async () => {
    await ai('generate');
    await ai('disable');
    await ai('enable');
    const before = await raw();
    const { m } = model();
    expect(await work(m, jobs[0])).toBeNull();
    expect(await raw()).toEqual(before);
    expect((await ai('generate')).status).toBe(202);
    expect(jobs).toHaveLength(2);                              // not held back by the cancelled pending state
    expect(await work(m, jobs[1])).toMatchObject({ status: 'ok' });
  });
});

describe('finding 5, race 2: assessment soft-deleted during generation', () => {
  it('deleted while the model runs: the worker exits without changing the assessment', async () => {
    await ai('generate');
    let afterDelete: CostIqAssessmentRecord | undefined;
    const { m } = model(async () => { expect((await del()).status).toBe(200); afterDelete = await raw(); });
    expect(await work(m, jobs[0])).toBeNull();
    expect(await raw()).toEqual(afterDelete);
    expect(afterDelete!.deletedAt).toBeTruthy();
    expect(afterDelete!.narrativeGenerationId).toBeNull();
    expect(JSON.parse(afterDelete!.narrativeJson!).status).toBe('pending');   // the deleted record keeps what it had
  });
  it('deleted before the worker starts, or deleted and restored: the old worker never writes', async () => {
    await ai('generate');
    await del();
    const deleted = await raw();
    const { m, calls } = model();
    expect(await work(m, jobs[0])).toBeNull();
    expect(await raw()).toEqual(deleted);
    expect((await restore()).status).toBe(200);
    const restored = await raw();
    expect(await work(m, jobs[0])).toBeNull();
    expect(await raw()).toEqual(restored);
    expect(calls.n).toBe(0);
  });
  it('after a restore within five minutes, a new request starts a new generation rather than waiting on the cancelled one', async () => {
    await ai('generate');
    await del();
    await restore();
    const r = await ai('generate');
    expect(r.status).toBe(202);
    expect(jobs).toHaveLength(2);
    expect((await raw()).narrativeGenerationId).toBe(jobs[1].generationId);
    expect(await work(model().m, jobs[1])).toMatchObject({ status: 'ok' });
  });
});

describe('finding 5, race 3: an older worker finishing after a newer generation', () => {
  it('older worker finishes after the newer worker: the newer outcome stands', async () => {
    await ai('generate', N(), 'first request');
    clock = LATER;
    await ai('generate', N(), 'second request');
    expect(jobs.map(j => j.focus)).toEqual(['first request', 'second request']);
    expect(jobs[0].generationId).not.toBe(jobs[1].generationId);
    const { m } = model();
    expect(await work(m, jobs[1])).toMatchObject({ status: 'ok', focus: 'second request' });
    const newer = await raw();
    expect(await work(m, jobs[0])).toBeNull();
    expect(await raw()).toEqual(newer);
    expect(JSON.parse(newer.narrativeJson!).focus).toBe('second request');
  });
  it('older worker finishes while the newer one is still running: it writes nothing, and the newer one records', async () => {
    await ai('generate', N(), 'first request');
    clock = LATER;
    await ai('generate', N(), 'second request');
    const pendingNewer = await raw();
    const { m } = model();
    expect(await work(m, jobs[0])).toBeNull();
    expect(await raw()).toEqual(pendingNewer);
    expect(await work(m, jobs[1])).toMatchObject({ status: 'ok', focus: 'second request' });
  });
  it('a newer generation started while the older model call runs: the older worker writes nothing', async () => {
    await ai('generate', N(), 'first request');
    let pendingNewer: CostIqAssessmentRecord | undefined;
    const { m } = model(async () => { clock = LATER; await ai('generate', N(), 'second request'); pendingNewer = await raw(); });
    expect(await work(m, jobs[0])).toBeNull();
    expect(await raw()).toEqual(pendingNewer);
    expect(pendingNewer!.narrativeGenerationId).toBe(jobs[1].generationId);
  });
});

describe('finding 5: start_failed cannot overwrite a newer state', () => {
  it('start fails with no race: the error is recorded and the token cleared', async () => {
    const r = await ai('generate', N(async () => { throw new Error('no such function'); }));
    expect([r.status, r.body.error]).toEqual([502, 'narrative_failed']);
    const rec = await raw();
    expect(JSON.parse(rec.narrativeJson!)).toMatchObject({ status: 'error', error: 'start_failed' });
    expect(rec.narrativeGenerationId).toBeNull();
  });
  it('a newer generation started before the failure is recorded: the newer pending state and token stand', async () => {
    let newer: CostIqAssessmentRecord | undefined;
    const failing = N(async () => { clock = LATER; await ai('generate'); newer = await raw(); throw new Error('throttled'); });
    const r = await ai('generate', failing);
    expect(r.status).toBe(502);
    expect(await raw()).toEqual(newer);
    expect(newer!.narrativeGenerationId).toBe(jobs[0].generationId);
    expect(JSON.parse(newer!.narrativeJson!).status).toBe('pending');
    expect(await work(model().m, jobs[0])).toMatchObject({ status: 'ok' });   // and the newer worker can still record
  });
  it('AI switched off or the assessment deleted before the failure is recorded: that state stands', async () => {
    for (const [label, change] of [['disable', () => ai('disable')], ['delete', del]] as const) {
      let changed: CostIqAssessmentRecord | undefined;
      const r = await ai('generate', N(async () => { expect((await change()).status, label).toBe(200); changed = await raw(); throw new Error('throttled'); }));
      expect(r.status, label).toBe(502);
      expect(await raw(), label).toEqual(changed);
      if (label === 'disable') { await ai('enable'); clock = LATER; }
    }
  });
});
