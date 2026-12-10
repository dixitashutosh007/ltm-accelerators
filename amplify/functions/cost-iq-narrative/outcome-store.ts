/**
 * What the narrative worker may do to an assessment (WP3 review, finding 2): read it, and record the narrative outcome.
 * Nothing else. The worker runs without a caller and is not a governed action (the request it serves was audited by the
 * narrative service, in the same write as its pending state), so it must not be able to change any other field: not the
 * answers, the result, the calculations, the deletion fields, retention, or the audit outbox.
 *
 * In production this is enforced by IAM, not only by this code (amplify/backend.ts): the worker's role is denied every
 * Data API mutation on Cost IQ models and may call dynamodb:UpdateItem on the assessment table only when the request
 * names no attribute but assessmentId and narrativeJson (dynamodb:Attributes) and returns no values. The outcome write below
 * is that one request. scripts/check-backend-synth.cjs checks the synthesized policy.
 */
import { DynamoDBClient, UpdateItemCommand, type UpdateItemCommandInput } from '@aws-sdk/client-dynamodb';
import { appSyncStore, type CostIqAssessmentRecord, type CostIqAssessmentStore } from '../manage-cost-assessment/store';

export interface NarrativeWorkerStore {
  get(assessmentId: string): Promise<CostIqAssessmentRecord | null>;
  /** Sets narrativeJson on an existing assessment; touches no other field. */
  recordOutcome(assessmentId: string, narrativeJson: string): Promise<void>;
}

/** The attributes the worker's outcome write names; the IAM condition allows exactly these. */
export const NARRATIVE_OUTCOME_ATTRIBUTES = ['assessmentId', 'narrativeJson'] as const;

/** The single DynamoDB request the worker makes: one attribute set, on a record that exists, nothing returned. */
export const narrativeOutcomeUpdate = (table: string, assessmentId: string, narrativeJson: string): UpdateItemCommandInput => ({
  TableName: table,
  Key: { assessmentId: { S: assessmentId } },
  UpdateExpression: 'SET #narrative = :narrative',
  ConditionExpression: 'attribute_exists(#id)',
  ExpressionAttributeNames: { '#narrative': 'narrativeJson', '#id': 'assessmentId' },
  ExpressionAttributeValues: { ':narrative': { S: narrativeJson } },
  ReturnValues: 'NONE'
});

/** Production: reads through the Data API (a query; the worker has no Cost IQ mutation there) and writes the outcome to the table. */
export function deployedNarrativeWorkerStore(env = process.env, send: (input: UpdateItemCommandInput) => Promise<unknown> = defaultSend()): NarrativeWorkerStore {
  return {
    get: id => appSyncStore.get(id),
    async recordOutcome(assessmentId, narrativeJson) {
      const table = env.COST_IQ_ASSESSMENT_TABLE;
      if (!table) throw new Error('COST_IQ_ASSESSMENT_TABLE is not set');
      await send(narrativeOutcomeUpdate(table, assessmentId, narrativeJson));
    }
  };
}

function defaultSend() {
  let client: DynamoDBClient | null = null;
  return (input: UpdateItemCommandInput) => (client ??= new DynamoDBClient({})).send(new UpdateItemCommand(input));
}

/** Tests and the local dev server: the same narrow capability over an in-memory store. */
export const narrativeWorkerStoreOver = (store: CostIqAssessmentStore): NarrativeWorkerStore => ({
  get: id => store.get(id),
  async recordOutcome(assessmentId, narrativeJson) { await store.update({ assessmentId, narrativeJson }); }
});
