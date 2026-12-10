/**
 * Cost IQ WP3, independent review round 2.
 *   Finding 2 (code side): the narrative worker can read an assessment and set its narrativeJson, nothing else. The IAM side
 *     (no Data API mutation for the worker or any unrelated function; a table write limited by dynamodb:Attributes to
 *     assessmentId and narrativeJson) is checked on the synthesized templates by scripts/check-backend-synth.cjs.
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

  it('the outcome write names only assessmentId and narrativeJson, needs the record to exist, and returns nothing', () => {
    const u = narrativeOutcomeUpdate('CostIqAssessment-abc-NONE', ID, '{"status":"ok"}');
    const named = new Set([...Object.keys(u.Key!), ...Object.values(u.ExpressionAttributeNames!)]);
    expect([...named].sort()).toEqual([...NARRATIVE_OUTCOME_ATTRIBUTES].sort());
    expect(u.UpdateExpression).toBe('SET #narrative = :narrative');
    expect(u.ConditionExpression).toBe('attribute_exists(#id)');
    expect(u.ReturnValues).toBe('NONE');
    expect(Object.keys(u.ExpressionAttributeValues!)).toEqual([':narrative']);
  });
  it('the deployed worker store sends exactly that request to the configured table, and refuses without one', async () => {
    const sent: any[] = [];
    const s = deployedNarrativeWorkerStore({ COST_IQ_ASSESSMENT_TABLE: 'CostIqAssessment-abc-NONE' } as any, async i => { sent.push(i); });
    await s.recordOutcome(ID, '{"status":"error"}');
    expect(sent).toEqual([narrativeOutcomeUpdate('CostIqAssessment-abc-NONE', ID, '{"status":"error"}')]);
    await expect(deployedNarrativeWorkerStore({} as any, async () => {}).recordOutcome(ID, '{}')).rejects.toThrow(/COST_IQ_ASSESSMENT_TABLE/);
  });
  it('a worker run changes narrativeJson only: answers, result, calculations, deletion, retention, updatedAt and the audit outbox are untouched', async () => {
    await seedCompleted({ aiEnabled: true, auditOutboxJson: JSON.stringify([{ eventId: 'pending-1', assessmentId: ID, action: 'narrative_requested' }]) });
    const before = (await store.get(ID))!;
    for (const model of [boom]) await runGeneration(strict(narrativeWorkerStoreOver(store)), { model: () => model, now: () => NOW }, { assessmentId: ID, requestId: 'r' });
    const after = (await store.get(ID))!;
    const { narrativeJson: nb, ...restBefore } = before;
    const { narrativeJson: na, ...restAfter } = after;
    expect(restAfter).toEqual(restBefore);
    expect(JSON.parse(na!)).toMatchObject({ status: 'error' });
  });
  it('a deleted or switched-off assessment also gets only the outcome field', async () => {
    await seedCompleted({ aiEnabled: false, deletedAt: '2026-12-05T00:00:00Z' });
    const before = (await store.get(ID))!;
    await runGeneration(strict(narrativeWorkerStoreOver(store)), { model: () => boom, now: () => NOW }, { assessmentId: ID, requestId: 'r' });
    const { narrativeJson, ...rest } = (await store.get(ID))!;
    expect(rest).toEqual((({ narrativeJson: _, ...r }) => r)(before));
    expect(JSON.parse(narrativeJson!)).toMatchObject({ status: 'error', error: 'not_generatable' });
  });
  it('the worker does not use the Data API to write, and has no assessment store beyond read and outcome (source scan)', () => {
    const worker = readFileSync(join(__dirname, 'cost-iq-narrative-worker/handler.ts'), 'utf8');
    expect(worker).not.toMatch(/appSyncStore|updateCostIqAssessment|\.update\(/);
    expect(worker).toMatch(/deployedNarrativeWorkerStore\(\)/);
    const outcome = readFileSync(join(__dirname, 'cost-iq-narrative/outcome-store.ts'), 'utf8');
    expect(outcome).not.toMatch(/updateCostIqAssessment|graphql\(/);
    const narrative = readFileSync(join(__dirname, 'cost-iq-narrative/handler.ts'), 'utf8');
    const body = narrative.slice(narrative.indexOf('export async function runGeneration'), narrative.indexOf('export function createHandler'));
    expect(body).not.toMatch(/\.update\(|\.create\(/);
  });
});
