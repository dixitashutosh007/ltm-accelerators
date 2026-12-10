/**
 * Cost IQ audit trail (WP3; OWN-2, OWN-3, OD-6, K-7). One event per governed action: who, when, what, why, and the values
 * before and after. Events are append-only: this module has a create and a read, and no update or delete path exists in
 * code (the tests check that no Cost IQ service sends either mutation). Each event keeps for 24 months from the time it was
 * written (OD-7, I-5); the assessment's own deletion or time to live does not remove it.
 *
 * Only identifiers, reason text, status values and consultant-input values are recorded; no client answers, narrative or
 * report content (OD-7).
 */
import { randomUUID } from 'node:crypto';
import { graphql } from '../_shared/resilience-data';
import { expiresAt } from '../../../packages/engine-core/src/accelerators/finops-iq/v3/retention';
import { appSyncStore, type CostIqAssessmentStore } from './store';

export type CostIqAuditAction =
  | 'created' | 'completed' | 'consultant_inputs_changed'
  | 'lever_evidence_changed' | 'finops_linked' | 'finops_unlinked' | 'calculation_recorded'
  | 'ai_enabled' | 'ai_disabled' | 'narrative_requested'
  | 'soft_deleted' | 'restored';

export interface CostIqAuditEvent {
  eventId: string;
  assessmentId: string;
  action: CostIqAuditAction;
  actorEmail: string;
  /** The actor's Cost IQ roles when they acted, e.g. "Admin Consultant". */
  actorRoles: string;
  at: string;
  reason?: string | null;
  /** JSON; only the fields the action changed. */
  beforeJson?: string | null;
  afterJson?: string | null;
  /** The calculation revision the action produced, if any. */
  calculationRevision?: number | null;
  expiresAt: number;
}

export interface CostIqAuditStore {
  /** Writes a new event; never replaces one. */
  append(event: CostIqAuditEvent): Promise<void>;
  /** Oldest first. */
  listByAssessment(assessmentId: string): Promise<CostIqAuditEvent[]>;
}

export const AUDIT_FIELDS = 'eventId assessmentId action actorEmail actorRoles at reason beforeJson afterJson calculationRevision expiresAt';

/** Builds an event for `who` at `at`. */
export function auditEvent(args: {
  assessmentId: string; action: CostIqAuditAction; who: { email: string; admin: boolean; consultant: boolean }; at: Date;
  reason?: string | null; before?: unknown; after?: unknown; calculationRevision?: number | null;
}): CostIqAuditEvent {
  const roles = [args.who.admin ? 'Admin' : '', args.who.consultant ? 'Consultant' : ''].filter(Boolean).join(' ');
  return {
    eventId: randomUUID(), assessmentId: args.assessmentId, action: args.action, actorEmail: args.who.email, actorRoles: roles,
    at: args.at.toISOString(), reason: args.reason ?? null,
    beforeJson: args.before === undefined ? null : JSON.stringify(args.before),
    afterJson: args.after === undefined ? null : JSON.stringify(args.after),
    calculationRevision: args.calculationRevision ?? null,
    expiresAt: expiresAt(args.at)
  };
}

const PAGE_SIZE = 200, MAX_PAGES = 50;
const oldestFirst = (items: CostIqAuditEvent[]) => [...items].sort((a, b) => a.at.localeCompare(b.at) || a.eventId.localeCompare(b.eventId));

export const appSyncAuditStore: CostIqAuditStore = {
  async append(event) {
    await graphql(`mutation CreateCostIqAuditEvent($input: CreateCostIqAuditEventInput!) { createCostIqAuditEvent(input:$input) { eventId } }`, { input: event });
  },
  async listByAssessment(assessmentId) {
    const items: CostIqAuditEvent[] = [];
    let nextToken: string | null = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const data: any = await graphql(`query ListCostIqAuditEvents($filter: ModelCostIqAuditEventFilterInput, $limit: Int, $nextToken: String) {
        listCostIqAuditEvents(filter:$filter, limit:$limit, nextToken:$nextToken) { items { ${AUDIT_FIELDS} } nextToken }
      }`, { filter: { assessmentId: { eq: assessmentId } }, limit: PAGE_SIZE, nextToken });
      items.push(...(data.listCostIqAuditEvents.items || []));
      nextToken = data.listCostIqAuditEvents.nextToken || null;
      if (!nextToken) break;
    }
    return oldestFirst(items);
  }
};

/** In memory, for tests and the local dev server. Frozen copies: a caller cannot change a stored event. */
export function memoryAuditStore(): CostIqAuditStore & { all(): CostIqAuditEvent[] } {
  const items: CostIqAuditEvent[] = [];
  const copy = <T>(v: T): T => Object.freeze(JSON.parse(JSON.stringify(v)));
  return {
    async append(event) {
      if (items.some(e => e.eventId === event.eventId)) throw new Error('conditional check failed: audit event exists');
      items.push(copy(event));
    },
    async listByAssessment(id) { return oldestFirst(items.filter(e => e.assessmentId === id)).map(copy); },
    all: () => items.map(copy)
  };
}

/**
 * The audit trail that goes with an assessment store: the Data API table for the deployed store, an in-memory trail for
 * the in-memory stores of the local dev server and the tests. Production services always use the deployed store.
 */
export const defaultAuditStore = (store: CostIqAssessmentStore): CostIqAuditStore => (store === appSyncStore ? appSyncAuditStore : memoryAuditStore());
