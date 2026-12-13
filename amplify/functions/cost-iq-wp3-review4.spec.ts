/**
 * Cost IQ WP3, independent review round 4.
 *   Finding 6: the worker's outcome write sets ReturnValuesOnConditionCheckFailure to NONE. DynamoDB has no IAM condition key
 *     for that parameter, so this is a code-enforced control and these tests are what hold it.
 *   Finding 7: the worker reads only the fields it needs (eligibility and the result), through its own selection set; the
 *     services keep the full query.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  deployedNarrativeWorkerStore, narrativeOutcomeUpdate, narrativeWorkerStoreOver,
  NARRATIVE_WORKER_QUERY, NARRATIVE_WORKER_READ_FIELDS
} from './cost-iq-narrative/outcome-store';
import { FIELDS, memoryStore } from './manage-cost-assessment/store';

const ID = 'CIQ-review4-0001';
const FULL = {
  assessmentId: ID, acceleratorId: 'cost-iq', releaseId: 'r', methodologyVersion: 'm', status: 'completed', respondentEmail: 'c@example.com',
  clientName: 'Example Bank', clientSector: 'Banking', clientCurrency: 'GBP', startedAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T10:00:00Z',
  completedAt: '2026-12-01T10:00:00Z', expiresAt: 1_900_000_000, resultJson: '{"r":1}', selectedAreasJson: '[]', answersJson: '{"a":1}', subjectiveJson: '{"s":1}',
  finopsAssessmentId: 'F-1', finopsSummaryJson: '{}', leverEvidenceJson: '{}', aiEnabled: true, narrativeJson: '{"status":"pending"}', calculationsJson: '{}',
  auditOutboxJson: '[{"eventId":"e1"}]', deletedAt: null, deletedBy: 'admin@example.com', deletionReason: 'a reason', narrativeGenerationId: 'gen-1'
};
const SENSITIVE = ['auditOutboxJson', 'answersJson', 'subjectiveJson', 'respondentEmail', 'clientName', 'clientSector', 'deletedBy', 'deletionReason',
  'calculationsJson', 'leverEvidenceJson', 'finopsSummaryJson', 'finopsAssessmentId', 'selectedAreasJson', 'narrativeJson', 'updatedAt', 'startedAt'];
/** The fields a query selects on getCostIqAssessment (the selection set is flat). */
const selected = (q: string) => q.slice(q.indexOf('{', q.indexOf('getCostIqAssessment')) + 1, q.lastIndexOf('}', q.lastIndexOf('}') - 1)).trim().split(/\s+/);

describe('finding 6: no values come back from the outcome write, including when its condition fails', () => {
  it('the request is exactly this, with ReturnValuesOnConditionCheckFailure NONE (fails if it is omitted or changed)', () => {
    expect(narrativeOutcomeUpdate('T', ID, 'gen-1', '{"status":"ok"}')).toStrictEqual({
      TableName: 'T',
      Key: { assessmentId: { S: ID } },
      UpdateExpression: 'SET #narrative = :narrative REMOVE #generation',
      ConditionExpression: 'attribute_exists(#id) AND #generation = :generation',
      ExpressionAttributeNames: { '#narrative': 'narrativeJson', '#generation': 'narrativeGenerationId', '#id': 'assessmentId' },
      ExpressionAttributeValues: { ':narrative': { S: '{"status":"ok"}' }, ':generation': { S: 'gen-1' } },
      ReturnValues: 'NONE',
      ReturnValuesOnConditionCheckFailure: 'NONE'
    });
  });
  it('the deployed store sends it with NONE, both when the write succeeds and when the token no longer matches', async () => {
    const sent: any[] = [];
    const failed = Object.assign(new Error('The conditional request failed'), { name: 'ConditionalCheckFailedException' });
    const ok = deployedNarrativeWorkerStore({ COST_IQ_ASSESSMENT_TABLE: 'T' } as any, async i => { sent.push(i); });
    const stale = deployedNarrativeWorkerStore({ COST_IQ_ASSESSMENT_TABLE: 'T' } as any, async i => { sent.push(i); throw failed; });
    expect(await ok.recordOutcome(ID, 'gen-1', '{}')).toBe('recorded');
    expect(await stale.recordOutcome(ID, 'gen-1', '{}')).toBe('stale');
    expect(sent).toHaveLength(2);
    for (const i of sent) expect([i.ReturnValues, i.ReturnValuesOnConditionCheckFailure]).toEqual(['NONE', 'NONE']);
  });
  it('the worker code builds no other DynamoDB request and asks for no item values anywhere (source scan)', () => {
    const src = readFileSync(join(__dirname, 'cost-iq-narrative/outcome-store.ts'), 'utf8');
    expect(src.match(/ReturnValuesOnConditionCheckFailure: '[A-Z_]+'/g)).toEqual(["ReturnValuesOnConditionCheckFailure: 'NONE'"]);
    expect(src.match(/ReturnValues: '[A-Z_]+'/g)).toEqual(["ReturnValues: 'NONE'"]);
    expect(src).not.toMatch(/'(ALL_OLD|ALL_NEW|UPDATED_OLD|UPDATED_NEW)'/);
    expect(src).not.toMatch(/PutItem|DeleteItem|GetItem|BatchWrite|TransactWrite|ExecuteStatement/);
    expect(src.match(/new UpdateItemCommand\(/g)).toHaveLength(1);
  });
});

describe('finding 7: the worker reads only what it needs', () => {
  it('its query selects exactly the eligibility fields and the result, and nothing sensitive or unrelated', () => {
    expect(NARRATIVE_WORKER_QUERY).toMatch(/^query GetCostIqAssessmentForNarrative\(/);
    expect(NARRATIVE_WORKER_QUERY).not.toMatch(/mutation|\.\.\./);
    expect(selected(NARRATIVE_WORKER_QUERY)).toEqual(['assessmentId', 'status', 'deletedAt', 'aiEnabled', 'resultJson', 'narrativeGenerationId', 'expiresAt']);
    for (const f of SENSITIVE) expect(selected(NARRATIVE_WORKER_QUERY), f).not.toContain(f);
  });
  it('the services keep the full assessment query', () => {
    for (const f of ['answersJson', 'auditOutboxJson', 'respondentEmail', 'deletedBy', 'deletionReason', 'narrativeGenerationId']) expect(FIELDS.split(/\s+/)).toContain(f);
  });
  it('the deployed store runs that query and returns only those fields, even if more come back', async () => {
    const asked: Array<[string, Record<string, unknown>]> = [];
    const s = deployedNarrativeWorkerStore({} as any, async () => {}, async (q, v) => { asked.push([q, v]); return { getCostIqAssessment: FULL }; });
    const view = await s.get(ID);
    expect(asked).toEqual([[NARRATIVE_WORKER_QUERY, { assessmentId: ID }]]);
    expect(Object.keys(view!).sort()).toEqual([...NARRATIVE_WORKER_READ_FIELDS].sort());
    for (const f of SENSITIVE) expect(view, f).not.toHaveProperty(f);
  });
  it('a missing record, or one past its retention, reads as none', async () => {
    const none = deployedNarrativeWorkerStore({} as any, async () => {}, async () => ({ getCostIqAssessment: null }));
    expect(await none.get(ID)).toBeNull();
    const expired = deployedNarrativeWorkerStore({} as any, async () => {}, async () => ({ getCostIqAssessment: { ...FULL, expiresAt: 1_000_000_000 } }));
    expect(await expired.get(ID)).toBeNull();
  });
  it('the in-memory worker store (tests, local server) gives the worker the same narrow view', async () => {
    const store = memoryStore();
    await store.create(FULL as any);
    const view = await narrativeWorkerStoreOver(store).get(ID);
    expect(Object.keys(view!).sort()).toEqual([...NARRATIVE_WORKER_READ_FIELDS].filter(f => f in FULL).sort());
    for (const f of SENSITIVE) expect(view, f).not.toHaveProperty(f);
    expect(await narrativeWorkerStoreOver(store).get('missing')).toBeNull();
  });
  it('the worker reaches the assessment only through this store (source scan)', () => {
    const worker = readFileSync(join(__dirname, 'cost-iq-narrative-worker/handler.ts'), 'utf8');
    expect(worker).not.toMatch(/appSyncStore|graphql|FIELDS/);
    const outcome = readFileSync(join(__dirname, 'cost-iq-narrative/outcome-store.ts'), 'utf8');
    expect(outcome).not.toMatch(/appSyncStore|\bFIELDS\b|SUMMARY_FIELDS/);
  });
});
