/**
 * Cost IQ WP3, independent review round 2.
 *   Finding 2 (code side): the narrative worker can read an assessment and set its narrativeJson, nothing else. The IAM side
 *     (no Data API mutation for the worker or any unrelated function; a table write limited by dynamodb:Attributes to
 *     assessmentId and narrativeJson, and since round 3 the generation token narrativeGenerationId) is checked on the synthesized templates by scripts/check-backend-synth.cjs.
 *   Finding 4: once a change and its audit events are committed, a failure to record user activity does not turn the
 *     response into an error.
 * Finding 1 (audit reads) is IAM only and is checked by scripts/check-backend-synth.cjs; finding 3 by tests/e2e/cost-iq.spec.ts.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The activity recorder is replaced so it can fail in ways the real one would not report (it catches store errors itself).
const activity = vi.hoisted(() => ({ record: vi.fn(), remove: vi.fn() }));
vi.mock('./_shared/activity-recorder.mjs', () => ({
  recordAssessment: (...a: unknown[]) => activity.record(...a),
  removeAssessmentActivity: (...a: unknown[]) => activity.remove(...a),
  recordLogin: async () => {},
  setActivityStore: () => {}
}));

import { createHandler as manage } from './manage-cost-assessment/handler';
import { runGeneration } from './cost-iq-narrative/handler';
import { deployedNarrativeWorkerStore, narrativeOutcomeUpdate, narrativeWorkerStoreOver, NARRATIVE_OUTCOME_ATTRIBUTES, type NarrativeWorkerStore } from './cost-iq-narrative/outcome-store';
import { memoryStore, type CostIqAssessmentRecord, type CostIqAssessmentStore } from './manage-cost-assessment/store';
import { memoryAuditStore } from './manage-cost-assessment/audit';
import { withCompletionCalculation } from './manage-cost-assessment/spec-support';
import { setPermissionSource, setDomainStore } from './_shared/access';
import type { NarrativeModel } from '../../packages/engine-core/src/ai/narrative';

process.env.COST_IQ_RELEASE_ENVIRONMENT = 'development';
const require = createRequire(import.meta.url);
const engine = require('../../packages/engine-core/src/accelerators/cost-iq/evaluate.cjs');
setPermissionSource(async () => ({ take: ['cost-iq'], accelerators: { 'cost-iq': { take: true, full: true } } }));
setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) });

const C = { email: 'c@example.com', sub: 'sub-c', 'cognito:groups': ['Consultant'] };
const A = { email: 'a@example.com', sub: 'sub-a', 'cognito:groups': ['Admin'] };
const NOW = new Date('2026-12-10T10:00:00Z');
const ID = 'CIQ-review2-0001';
const REASON = 'Client supplied updated figures';
const ANSWERS = { 'CORE-01': ['ON_PREM'], 'CTX-01': 'GBP', 'CORE-04': '25M_50M', 'CORE-05': ['INFRA'], 'BASE:SPEND': 40_000_000, 'EV:ADP-75': 'VALIDATED' };
const AREAS = ['Infrastructure', 'Applications'];

let store: CostIqAssessmentStore;
let audit: ReturnType<typeof memoryAuditStore>;
let M: (e: any) => Promise<any>;
const ev = (method: string, claims: any, body?: unknown, query?: Record<string, string>): any => ({
  rawPath: '/api/cost-iq/x', headers: {}, queryStringParameters: query, body: body === undefined ? undefined : JSON.stringify(body), isBase64Encoded: false,
  requestContext: { requestId: 'r2', http: { method, path: '/api/cost-iq/x' }, authorizer: { jwt: { claims } } }
});
const call = async (e: any) => { const r = (await M(e)) as APIGatewayProxyStructuredResultV2; return { status: r.statusCode ?? 0, body: JSON.parse(String(r.body)) }; };
const snapshot = (answers: Record<string, unknown> = ANSWERS) => ({ assessmentId: ID, selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify(answers), clientName: 'Example Bank' });
async function seedDraft(over: Partial<CostIqAssessmentRecord> = {}) {
  await store.create({ assessmentId: ID, acceleratorId: 'cost-iq', releaseId: 'r', methodologyVersion: 'm', status: 'in_progress', respondentEmail: C.email, clientName: 'Example Bank',
    selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify(ANSWERS), startedAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:30:00Z', ...over } as any);
}
async function seedCompleted(over: Partial<CostIqAssessmentRecord> = {}) {
  const resultJson = JSON.stringify(await engine.evaluateCostIq({ answers: ANSWERS, scope: { selectedAreas: AREAS } }));
  await store.create(withCompletionCalculation({ assessmentId: ID, acceleratorId: 'cost-iq', releaseId: 'r', methodologyVersion: 'm', status: 'completed', respondentEmail: C.email, clientName: 'Example Bank', clientCurrency: 'GBP',
    selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify(ANSWERS), resultJson, startedAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T10:00:00Z', completedAt: '2026-12-01T10:00:00Z', expiresAt: 1_900_000_000, ...over } as any));
}

beforeEach(() => {
  store = memoryStore();
  audit = memoryAuditStore();
  activity.record.mockReset(); activity.remove.mockReset();
  for (const k of ['error', 'info', 'warn'] as const) vi.spyOn(console, k).mockImplementation(() => {});
  M = manage(store, () => NOW, undefined, undefined, audit);
});

describe('finding 4: an activity failure after the commit does not report the committed change as failed', () => {
  const failures: [string, () => void][] = [
    ['rejects', () => { activity.record.mockRejectedValue(new Error('activity table down')); activity.remove.mockRejectedValue(new Error('activity table down')); }],
    ['throws before returning a promise', () => { activity.record.mockImplementation(() => { throw new Error('bad activity input'); }); activity.remove.mockImplementation(() => { throw new Error('bad activity input'); }); }]
  ];
  for (const [how, fail] of failures) {
    it(`create: the recorder ${how}; the response is 200 and the record and its audit event are stored`, async () => {
      fail();
      const r = await call(ev('POST', C, { action: 'save', snapshot: snapshot() }));
      expect(r.status).toBe(200);
      expect(r.body.ok).toBe(true);
      expect(await store.get(ID)).toMatchObject({ respondentEmail: C.email });
      expect(audit.all().map(e => e.action)).toEqual(['created', 'consultant_inputs_changed']);
      expect(activity.record).toHaveBeenCalled();
      expect(vi.mocked(console.error).mock.calls.some(c => String(c[0]).includes('activity not recorded'))).toBe(true);
    });
    it(`completion: the recorder ${how}; the response is 200 and the completion is stored and audited`, async () => {
      await seedDraft();
      fail();
      const r = await call(ev('POST', C, { action: 'complete', snapshot: snapshot() }));
      expect(r.status).toBe(200);
      expect((await store.get(ID))!.status).toBe('completed');
      expect(audit.all().map(e => e.action)).toContain('completed');
    });
    it(`soft delete: the recorder ${how}; the response is 200 and the deletion is stored and audited`, async () => {
      await seedDraft();
      fail();
      const r = await call(ev('POST', C, { action: 'delete', assessmentId: ID, reason: REASON }));
      expect(r.status).toBe(200);
      expect(r.body.data).toMatchObject({ deleted: true });
      expect((await store.get(ID))!.deletedAt).toBe(NOW.toISOString());
      expect(audit.all().map(e => e.action)).toEqual(['soft_deleted']);
      expect(activity.remove).toHaveBeenCalled();
    });
    it(`restore: the recorder ${how}; the response is 200 and the restore is stored and audited`, async () => {
      await seedDraft({ deletedAt: '2026-12-02T00:00:00Z', deletedBy: C.email, deletionReason: 'Started by mistake' });
      fail();
      const r = await call(ev('POST', A, { action: 'restore', assessmentId: ID, reason: REASON }));
      expect(r.status).toBe(200);
      expect((await store.get(ID))!.deletedAt ?? null).toBeNull();
      expect(audit.all().map(e => e.action)).toEqual(['restored']);
    });
  }
  it('a failure before the commit is still an error: nothing stored, no activity recorded', async () => {
    const failing: CostIqAssessmentStore = { ...store, create: async () => { throw new Error('DynamoDB unavailable'); }, update: async () => { throw new Error('DynamoDB unavailable'); } };
    M = manage(failing, () => NOW, undefined, undefined, audit);
    const r = await call(ev('POST', C, { action: 'save', snapshot: snapshot() }));
    expect(r.status).toBe(500);
    expect(await store.get(ID)).toBeNull();
    expect(audit.all()).toEqual([]);
    expect(activity.record).not.toHaveBeenCalled();
  });
  it('every activity call in the assessment service is behind the post-commit guard (source scan)', () => {
    const src = readFileSync(join(__dirname, 'manage-cost-assessment/handler.ts'), 'utf8');
    const calls = src.split('\n').filter(l => /\b(recordAssessment|removeAssessmentActivity)\(/.test(l) && !/^import /.test(l));
    expect(calls.length).toBe(3);
    for (const l of calls) expect(l).toMatch(/afterCommit\(/);
  });
});

describe('finding 2 (code side): the narrative worker sets narrativeJson and nothing else', () => {
  const boom: NarrativeModel = { id: 'x', async generate() { throw new Error('model down'); } };
  const strict = (inner: NarrativeWorkerStore) => new Proxy(inner, { get(t, k) { if (k !== 'get' && k !== 'recordOutcome' && k !== 'then') throw new Error(`worker used ${String(k)}`); return (t as any)[k]; } });

  it('the outcome write names only assessmentId, narrativeJson and the generation token, needs the record and the token, and returns nothing', () => {
    const u = narrativeOutcomeUpdate('CostIqAssessment-abc-NONE', ID, 'gen-1', '{"status":"ok"}');
    const named = new Set([...Object.keys(u.Key!), ...Object.values(u.ExpressionAttributeNames!)]);
    expect([...named].sort()).toEqual([...NARRATIVE_OUTCOME_ATTRIBUTES].sort());
    expect(NARRATIVE_OUTCOME_ATTRIBUTES).toEqual(['assessmentId', 'narrativeJson', 'narrativeGenerationId']);
    expect(u.UpdateExpression).toBe('SET #narrative = :narrative REMOVE #generation');
    expect(u.ConditionExpression).toBe('attribute_exists(#id) AND #generation = :generation');
    expect(u.ReturnValues).toBe('NONE');
    expect(u.ExpressionAttributeValues).toEqual({ ':narrative': { S: '{"status":"ok"}' }, ':generation': { S: 'gen-1' } });
  });
  it('the deployed worker store sends exactly that request to the configured table, reports a failed condition as stale, and refuses without a table', async () => {
    const sent: any[] = [];
    const s = deployedNarrativeWorkerStore({ COST_IQ_ASSESSMENT_TABLE: 'CostIqAssessment-abc-NONE' } as any, async i => { sent.push(i); });
    expect(await s.recordOutcome(ID, 'gen-1', '{"status":"error"}')).toBe('recorded');
    expect(sent).toEqual([narrativeOutcomeUpdate('CostIqAssessment-abc-NONE', ID, 'gen-1', '{"status":"error"}')]);
    const failed = Object.assign(new Error('The conditional request failed'), { name: 'ConditionalCheckFailedException' });
    expect(await deployedNarrativeWorkerStore({ COST_IQ_ASSESSMENT_TABLE: 't' } as any, async () => { throw failed; }).recordOutcome(ID, 'gen-1', '{}')).toBe('stale');
    await expect(deployedNarrativeWorkerStore({ COST_IQ_ASSESSMENT_TABLE: 't' } as any, async () => { throw new Error('throttled'); }).recordOutcome(ID, 'gen-1', '{}')).rejects.toThrow(/throttled/);
    await expect(deployedNarrativeWorkerStore({} as any, async () => {}).recordOutcome(ID, 'gen-1', '{}')).rejects.toThrow(/COST_IQ_ASSESSMENT_TABLE/);
  });
  it('a worker run changes narrativeJson and clears its own token only: answers, result, calculations, deletion, retention, updatedAt and the audit outbox are untouched', async () => {
    await seedCompleted({ aiEnabled: true, narrativeGenerationId: 'gen-1', auditOutboxJson: JSON.stringify([{ eventId: 'pending-1', assessmentId: ID, action: 'narrative_requested' }]) });
    const before = (await store.get(ID))!;
    for (const model of [boom]) await runGeneration(strict(narrativeWorkerStoreOver(store)), { model: () => model, now: () => NOW }, { assessmentId: ID, requestId: 'r', generationId: 'gen-1' });
    const after = (await store.get(ID))!;
    const { narrativeJson: nb, narrativeGenerationId: gb, ...restBefore } = before;
    const { narrativeJson: na, narrativeGenerationId: ga, ...restAfter } = after;
    expect(restAfter).toEqual(restBefore);
    expect([gb, ga]).toEqual(['gen-1', null]);
    expect(JSON.parse(na!)).toMatchObject({ status: 'error' });
  });
  it('a deleted or switched-off assessment is not changed at all by the worker (finding 5), even with a matching token', async () => {
    await seedCompleted({ aiEnabled: false, deletedAt: '2026-12-05T00:00:00Z', narrativeGenerationId: 'gen-1' });
    const before = (await store.get(ID))!;
    expect(await runGeneration(strict(narrativeWorkerStoreOver(store)), { model: () => boom, now: () => NOW }, { assessmentId: ID, requestId: 'r', generationId: 'gen-1' })).toBeNull();
    expect(await store.get(ID)).toEqual(before);
  });
  it('the worker does not use the Data API to write, and has no assessment store beyond read and outcome (source scan)', () => {
    const worker = readFileSync(join(__dirname, 'cost-iq-narrative-worker/handler.ts'), 'utf8');
    expect(worker).not.toMatch(/appSyncStore|updateCostIqAssessment|\.update\(/);
    expect(worker).toMatch(/deployedNarrativeWorkerStore\(\)/);
    const outcome = readFileSync(join(__dirname, 'cost-iq-narrative/outcome-store.ts'), 'utf8');
    expect(outcome).not.toMatch(/updateCostIqAssessment|graphql\(|`mutation|mutation [A-Z]\w*\(/);
    const narrative = readFileSync(join(__dirname, 'cost-iq-narrative/handler.ts'), 'utf8');
    const body = narrative.slice(narrative.indexOf('export async function runGeneration'), narrative.indexOf('export function createHandler'));
    expect(body).not.toMatch(/\.update\(|\.create\(/);
  });
});
