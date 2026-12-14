/**
 * Where Cost IQ assessments are kept: the CostIqAssessment model in Amplify Data in production; the local dev server and
 * the tests use the in-memory store behind the same interface. Only this service reads or writes the model (CQ1): the
 * browser no longer calls the Data API, so ownership is enforced here, not by group rules.
 */
import { graphql } from '../_shared/resilience-data';

export interface CostIqAssessmentRecord {
  assessmentId: string;
  acceleratorId: string;
  releaseId: string;
  methodologyVersion: string;
  status: string;
  /** From the caller's token. Records saved before CQ1 have none and are visible to Admins only. */
  respondentEmail?: string | null;
  clientName?: string | null;
  clientSector?: string | null;
  clientCurrency?: string | null;
  selectedAreasJson: string;
  answersJson: string;
  subjectiveJson?: string | null;
  resultJson?: string | null;
  startedAt: string;
  updatedAt: string;
  completedAt?: string | null;
  /** The FinOps IQ result linked as the cloud line: its id and the versioned summary as it was when linked (JSON). */
  finopsAssessmentId?: string | null;
  finopsSummaryJson?: string | null;
  /** The client's measured figures for the non-cloud levers (JSON, `NonCloudEvidence`). */
  leverEvidenceJson?: string | null;
  /**
   * WP2 B-3 Part 1: the consultant's confirmation of an exact spend outside its band, or in a currency the band cannot be
   * compared with (JSON, `SpendConfirmation` in spend-check.ts). Written only by confirm_spend, from the server's own reading
   * of the record, the token's address and server time; cleared by a save that changes what it was bound to.
   */
  spendConfirmationJson?: string | null;
  /** The consultant's per-engagement AI switch (off unless set) and the last narrative that passed the grounding check (CQ8). */
  aiEnabled?: boolean | null;
  narrativeJson?: string | null;
  /**
   * Phase 2 increment 1 (D2): the calculation revisions, compressed (calculation.ts). Written by the server at completion and
   * with every later change to the sizing inputs; never sent to the browser, which gets a short list of revisions instead.
   */
  calculationsJson?: string | null;
  /** Epoch seconds 24 months after the last change; DynamoDB time to live deletes the record then. */
  expiresAt?: number | null;
  /**
   * WP3 soft delete (OWN-3, OD-2, OD-6): set when the record is deleted, cleared when an Admin restores it. A deleted record
   * keeps its answers, result and calculations; every service refuses it except the Admin's oversight list and restore.
   */
  deletedAt?: string | null;
  deletedBy?: string | null;
  deletionReason?: string | null;
  /**
   * WP3 audit outbox (audit.ts): audit events written in the same write as the change they record, until they are delivered
   * to the audit table. Never sent to the browser.
   */
  auditOutboxJson?: string | null;
  /**
   * WP3 review (finding 5): the token of the narrative generation now pending (cost-iq-narrative/handler.ts). Set with the
   * pending state; cleared by the outcome, a newer generation, switching AI off and deletion. Never sent to the browser.
   */
  narrativeGenerationId?: string | null;
}

export interface UpdateConditions { expectedUpdatedAt?: string; expectedNarrativeGenerationId?: string }

export interface CostIqAssessmentStore {
  get(assessmentId: string): Promise<CostIqAssessmentRecord | null>;
  /** Newest first, without answers and result. */
  listByRespondent(email: string): Promise<CostIqAssessmentRecord[]>;
  create(record: CostIqAssessmentRecord): Promise<CostIqAssessmentRecord>;
  /**
   * With `expectedUpdatedAt`, writes only if the record still has that updatedAt; with `expectedNarrativeGenerationId`, only
   * if the pending narrative generation is still that one. Otherwise throws a concurrent-change error.
   */
  update(record: Partial<CostIqAssessmentRecord> & { assessmentId: string }, opts?: UpdateConditions): Promise<CostIqAssessmentRecord>;
  /** Every live record, newest first, without answers and result: the Admin's oversight list (§5.2 row 5). */
  listAll(): Promise<CostIqAssessmentRecord[]>;
  // No delete: deletion is a soft delete through update (WP3, OWN-3). Permanent purge is a separate retention process.
}

export const SUMMARY_FIELDS = 'assessmentId acceleratorId releaseId methodologyVersion status respondentEmail clientName clientSector clientCurrency startedAt updatedAt completedAt expiresAt resultJson finopsAssessmentId deletedAt deletedBy deletionReason';
export const FIELDS = `${SUMMARY_FIELDS} selectedAreasJson answersJson subjectiveJson finopsAssessmentId finopsSummaryJson leverEvidenceJson spendConfirmationJson aiEnabled narrativeJson calculationsJson auditOutboxJson narrativeGenerationId`;

/** A conditional write that lost to another change (DynamoDB's conditional check, or the in-memory store's). */
export const isConcurrentChange = (err: unknown) => /ConditionalCheckFailed|conditional check failed: changed/i.test(String((err as any)?.message ?? err ?? ''));
const PAGE_SIZE = 200, MAX_PAGES = 50;

/** TTL deletes within days, not at once: a record past expiresAt counts as already deleted. */
export const isLive = (r: CostIqAssessmentRecord | null | undefined, now = Date.now()): r is CostIqAssessmentRecord =>
  !!r && (r.expiresAt == null || r.expiresAt * 1000 > now);
export const newestFirst = (items: CostIqAssessmentRecord[]) =>
  [...items].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

export const appSyncStore: CostIqAssessmentStore = {
  async get(assessmentId) {
    const data = await graphql(`query GetCostIqAssessment($assessmentId: String!) { getCostIqAssessment(assessmentId:$assessmentId) { ${FIELDS} } }`, { assessmentId });
    return isLive(data.getCostIqAssessment) ? data.getCostIqAssessment : null;
  },
  async listByRespondent(email) {
    const items: CostIqAssessmentRecord[] = [];
    let nextToken: string | null = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const data: any = await graphql(`query ListCostIqAssessments($filter: ModelCostIqAssessmentFilterInput, $limit: Int, $nextToken: String) {
        listCostIqAssessments(filter:$filter, limit:$limit, nextToken:$nextToken) { items { ${SUMMARY_FIELDS} } nextToken }
      }`, { filter: { respondentEmail: { eq: email } }, limit: PAGE_SIZE, nextToken });
      items.push(...(data.listCostIqAssessments.items || []));
      nextToken = data.listCostIqAssessments.nextToken || null;
      if (!nextToken) break;
    }
    return newestFirst(items.filter(r => isLive(r)));
  },
  async create(record) {
    const data = await graphql(`mutation CreateCostIqAssessment($input: CreateCostIqAssessmentInput!) { createCostIqAssessment(input:$input) { ${FIELDS} } }`, { input: record });
    return data.createCostIqAssessment;
  },
  async update(record, opts) {
    const conditions = [
      ...(opts?.expectedUpdatedAt ? [{ updatedAt: { eq: opts.expectedUpdatedAt } }] : []),
      ...(opts?.expectedNarrativeGenerationId ? [{ narrativeGenerationId: { eq: opts.expectedNarrativeGenerationId } }] : [])
    ];
    if (conditions.length) {
      const condition = conditions.length === 1 ? conditions[0] : { and: conditions };
      const data = await graphql(`mutation UpdateCostIqAssessment($input: UpdateCostIqAssessmentInput!, $condition: ModelCostIqAssessmentConditionInput) { updateCostIqAssessment(input:$input, condition:$condition) { ${FIELDS} } }`, { input: record, condition });
      return data.updateCostIqAssessment;
    }
    const data = await graphql(`mutation UpdateCostIqAssessment($input: UpdateCostIqAssessmentInput!) { updateCostIqAssessment(input:$input) { ${FIELDS} } }`, { input: record });
    return data.updateCostIqAssessment;
  },
  async listAll() {
    const items: CostIqAssessmentRecord[] = [];
    let nextToken: string | null = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const data: any = await graphql(`query ListCostIqAssessments($limit: Int, $nextToken: String) {
        listCostIqAssessments(limit:$limit, nextToken:$nextToken) { items { ${SUMMARY_FIELDS} } nextToken }
      }`, { limit: PAGE_SIZE, nextToken });
      items.push(...(data.listCostIqAssessments.items || []));
      nextToken = data.listCostIqAssessments.nextToken || null;
      if (!nextToken) break;
    }
    return newestFirst(items.filter(r => isLive(r)));
  }
};

/** An in-memory store for tests and the local dev server, optionally backed by a JSON file. */
export function memoryStore(persist?: { load: () => CostIqAssessmentRecord[]; save: (items: CostIqAssessmentRecord[]) => void }): CostIqAssessmentStore {
  const items = new Map<string, CostIqAssessmentRecord>((persist?.load() ?? []).map(r => [r.assessmentId, r]));
  const save = () => persist?.save([...items.values()]);
  const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
  const summary = ({ answersJson, selectedAreasJson, subjectiveJson, finopsSummaryJson, leverEvidenceJson, spendConfirmationJson, narrativeJson, calculationsJson, auditOutboxJson, narrativeGenerationId, ...rest }: CostIqAssessmentRecord) => copy(rest) as CostIqAssessmentRecord;
  return {
    async get(id) { const r = items.get(id); return isLive(r) ? copy(r) : null; },
    async listByRespondent(email) {
      return newestFirst([...items.values()].filter(r => r.respondentEmail === email && isLive(r))).map(summary);
    },
    async listAll() { return newestFirst([...items.values()].filter(r => isLive(r))).map(summary); },
    async create(record) {
      if (items.has(record.assessmentId)) throw new Error('conditional check failed: record exists');
      items.set(record.assessmentId, copy(record)); save(); return copy(record);
    },
    async update(record, opts) {
      const existing = items.get(record.assessmentId);
      if (!existing) throw new Error('conditional check failed: no record');
      if (opts?.expectedUpdatedAt && existing.updatedAt !== opts.expectedUpdatedAt) throw new Error('conditional check failed: changed since read');
      if (opts?.expectedNarrativeGenerationId && existing.narrativeGenerationId !== opts.expectedNarrativeGenerationId) throw new Error('conditional check failed: changed since read');
      const r = { ...existing, ...record };
      items.set(r.assessmentId, r); save(); return copy(r);
    }
  };
}
