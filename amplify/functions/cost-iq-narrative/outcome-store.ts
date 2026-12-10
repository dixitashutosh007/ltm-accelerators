/**
 * What the narrative worker may do to an assessment (WP3 review, findings 2, 5, 6 and 7): read the few fields it needs, and
 * record the narrative outcome while its generation is still the pending one. Nothing else. The worker runs without a
 * caller and is not a governed action (the request it serves was audited by the narrative service, in the same write as
 * its pending state), so it must not be able to change any other field: not the answers, the result, the calculations, the
 * AI switch, the status, the deletion fields, retention, or the audit outbox.
 *
 * Which control enforces what:
 *   Enforced by IAM (amplify/backend.ts; checked on the synthesized policy by scripts/check-backend-synth.cjs):
 *     - no Data API mutation on any Cost IQ model;
 *     - dynamodb:UpdateItem on the assessment table only, naming no attribute but assessmentId, narrativeJson and
 *       narrativeGenerationId (dynamodb:Attributes), and with ReturnValues absent or NONE (dynamodb:ReturnValues).
 *   Enforced by this code only (tests in cost-iq-wp3-review2.spec.ts and cost-iq-wp3-review4.spec.ts):
 *     - ReturnValuesOnConditionCheckFailure is NONE (finding 6). DynamoDB has no IAM condition key for this parameter, so
 *       the policy alone would not stop a request that asked for ALL_OLD when its condition fails;
 *     - the outcome write is conditional on the generation token (finding 5);
 *     - the read selects only the fields below (finding 7). The worker's role can still run the full Data API query.
 *   The two code-only read paths expose nothing beyond what the worker's role may already read through the Data API.
 */
import { DynamoDBClient, UpdateItemCommand, type UpdateItemCommandInput } from '@aws-sdk/client-dynamodb';
import { graphql } from '../_shared/resilience-data';
import { isConcurrentChange, isLive, type CostIqAssessmentRecord, type CostIqAssessmentStore } from '../manage-cost-assessment/store';

/**
 * Finding 7: the only fields the worker reads. These are the eligibility checks (state, deletion, the AI switch, the generation
 * token, and expiresAt, because a record past its retention counts as deleted) and the result the narrative is written
 * from. Not the answers, the owner, the deletion details, the audit outbox or any other field.
 */
export const NARRATIVE_WORKER_READ_FIELDS = ['assessmentId', 'status', 'deletedAt', 'aiEnabled', 'resultJson', 'narrativeGenerationId', 'expiresAt'] as const;
export type NarrativeWorkerView = Pick<CostIqAssessmentRecord, typeof NARRATIVE_WORKER_READ_FIELDS[number]>;

/** The worker's own query: the same Data API field as the services use, with the narrow selection set. */
export const NARRATIVE_WORKER_QUERY = `query GetCostIqAssessmentForNarrative($assessmentId: String!) { getCostIqAssessment(assessmentId:$assessmentId) { ${NARRATIVE_WORKER_READ_FIELDS.join(' ')} } }`;

/** Only the worker's fields, from whatever record a store returned. */
const workerView = (r: Partial<CostIqAssessmentRecord> | null | undefined): NarrativeWorkerView | null =>
  r ? Object.fromEntries(NARRATIVE_WORKER_READ_FIELDS.filter(f => f in r).map(f => [f, (r as any)[f]])) as NarrativeWorkerView : null;

/** 'recorded', or 'stale' when the generation is no longer the pending one (nothing was written). */
export type OutcomeWrite = 'recorded' | 'stale';

export interface NarrativeWorkerStore {
  /** The worker's fields only (NARRATIVE_WORKER_READ_FIELDS), or null when there is no live record. */
  get(assessmentId: string): Promise<NarrativeWorkerView | null>;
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
  ReturnValues: 'NONE',
  // Finding 6: nothing is returned when the token no longer matches either. Code-enforced: no IAM condition key covers it.
  ReturnValuesOnConditionCheckFailure: 'NONE'
});

const isConditionFailure = (error: unknown) => (error as any)?.name === 'ConditionalCheckFailedException' || isConcurrentChange(error);

/**
 * Production: reads the worker's fields through the Data API (a query; the worker has no Cost IQ mutation there) and writes
 * the outcome to the table.
 */
export function deployedNarrativeWorkerStore(
  env = process.env,
  send: (input: UpdateItemCommandInput) => Promise<unknown> = defaultSend(),
  query: (q: string, variables: Record<string, unknown>) => Promise<any> = graphql
): NarrativeWorkerStore {
  return {
    async get(assessmentId) {
      const data = await query(NARRATIVE_WORKER_QUERY, { assessmentId });
      const r = data?.getCostIqAssessment ?? null;
      return isLive(r) ? workerView(r) : null;
    },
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
  get: async id => workerView(await store.get(id)),
  async recordOutcome(assessmentId, generationId, narrativeJson) {
    try { await store.update({ assessmentId, narrativeJson, narrativeGenerationId: null }, { expectedNarrativeGenerationId: generationId }); return 'recorded'; }
    catch (error) { if (isConditionFailure(error)) return 'stale'; throw error; }
  }
});
