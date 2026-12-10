/**
 * What the narrative worker may do to an assessment (WP3 review, finding 2): read it, and record the narrative outcome.
 * Nothing else. The worker runs without a caller and is not a governed action (the request it serves was audited by the
 * narrative service, in the same write as its pending state), so it must not be able to change any other field: not the
 * answers, the result, the calculations, the deletion fields, retention, or the audit outbox.
 *
 * In production this is enforced by IAM, not only by this code (amplify/backend.ts): the worker's role is denied every
 * Data API mutation on Cost IQ models and may call dynamodb:UpdateItem on the assessment table only when the request
 * names no attribute but assessmentId, narrativeJson and narrativeGenerationId (dynamodb:Attributes) and returns no values. The outcome write below
 * is that one request. scripts/check-backend-synth.cjs checks the synthesized policy.
 */
import { DynamoDBClient, UpdateItemCommand, type UpdateItemCommandInput } from '@aws-sdk/client-dynamodb';
import { appSyncStore, isConcurrentChange, type CostIqAssessmentRecord, type CostIqAssessmentStore } from '../manage-cost-assessment/store';

/** 'recorded', or 'stale' when the generation is no longer the pending one (nothing was written). */
export type OutcomeWrite = 'recorded' | 'stale';

export interface NarrativeWorkerStore {
  get(assessmentId: string): Promise<CostIqAssessmentRecord | null>;
  /**
   * Sets narrativeJson and clears the pending generation token, only while the assessment's token is still `generationId`;
   * touches no other field. WP3 review (finding 5): switching AI off, deleting the assessment and a newer generation each
   * clear or replace the token in their own audited write, so a worker they overtook writes nothing.
   */
  recordOutcome(assessmentId: string, generationId: string, narrativeJson: string): Promise<OutcomeWrite>;
}

/** The attributes the worker's outcome write names; the IAM condition allows exactly these. */
export const NARRATIVE_OUTCOME_ATTRIBUTES = ['assessmentId', 'narrativeJson', 'narrativeGenerationId'] as const;

/**
 * The single DynamoDB request the worker makes: the outcome set and the token removed, on a record that exists and whose
 * token is still this generation's, nothing returned.
 */
export const narrativeOutcomeUpdate = (table: string, assessmentId: string, generationId: string, narrativeJson: string): UpdateItemCommandInput => ({
  TableName: table,
  Key: { assessmentId: { S: assessmentId } },
  UpdateExpression: 'SET #narrative = :narrative REMOVE #generation',
  ConditionExpression: 'attribute_exists(#id) AND #generation = :generation',
  ExpressionAttributeNames: { '#narrative': 'narrativeJson', '#generation': 'narrativeGenerationId', '#id': 'assessmentId' },
  ExpressionAttributeValues: { ':narrative': { S: narrativeJson }, ':generation': { S: generationId } },
  ReturnValues: 'NONE'
});

const isConditionFailure = (error: unknown) => (error as any)?.name === 'ConditionalCheckFailedException' || isConcurrentChange(error);

/** Production: reads through the Data API (a query; the worker has no Cost IQ mutation there) and writes the outcome to the table. */
export function deployedNarrativeWorkerStore(env = process.env, send: (input: UpdateItemCommandInput) => Promise<unknown> = defaultSend()): NarrativeWorkerStore {
  return {
    get: id => appSyncStore.get(id),
    async recordOutcome(assessmentId, generationId, narrativeJson) {
      const table = env.COST_IQ_ASSESSMENT_TABLE;
      if (!table) throw new Error('COST_IQ_ASSESSMENT_TABLE is not set');
      try { await send(narrativeOutcomeUpdate(table, assessmentId, generationId, narrativeJson)); return 'recorded'; }
      catch (error) { if (isConditionFailure(error)) return 'stale'; throw error; }
    }
  };
}

function defaultSend() {
  let client: DynamoDBClient | null = null;
  return (input: UpdateItemCommandInput) => (client ??= new DynamoDBClient({})).send(new UpdateItemCommand(input));
}

/** Tests and the local dev server: the same narrow, token-conditional capability over an in-memory store. */
export const narrativeWorkerStoreOver = (store: CostIqAssessmentStore): NarrativeWorkerStore => ({
  get: id => store.get(id),
  async recordOutcome(assessmentId, generationId, narrativeJson) {
    try { await store.update({ assessmentId, narrativeJson, narrativeGenerationId: null }, { expectedNarrativeGenerationId: generationId }); return 'recorded'; }
    catch (error) { if (isConditionFailure(error)) return 'stale'; throw error; }
  }
});
