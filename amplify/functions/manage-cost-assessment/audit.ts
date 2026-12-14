/**
 * Cost IQ audit trail (WP3; OWN-2, OWN-3, OD-6, K-7). One event per governed action: who, when, what, why, and the values
 * before and after. Events are append-only: this module has a create and a read, and no update or delete path exists in
 * code (the tests check that no Cost IQ service sends either mutation). Each event keeps for 24 months from the time it was
 * written (OD-7, I-5); the assessment's own deletion or time to live does not remove it.
 *
 * Only identifiers, reason text, status values, consultant-input values and digests are recorded; no client answers,
 * narrative or report content (OD-7).
 *
 * Atomicity (WP3 review, finding 1): a governed change and its audit events are written together, in one conditional write
 * of the assessment item. The events go into the item's audit outbox (auditOutboxJson) in the same write as the change, so
 * either both are stored or neither is (DynamoDB writes one item atomically). After the write the outbox is delivered to the
 * audit table: each append is idempotent by eventId (an event already there counts as delivered), and delivered events are
 * then removed from the outbox with a write conditional on the item being unchanged. Anything not delivered stays in the
 * outbox: the next governed write carries it forward and delivers it, a read of the record or its audit trail tries again,
 * and the audit trail served to an Admin is the table and the outbox together. If the outbox is full (the audit table has
 * been unavailable for many changes), governed writes are refused rather than made without an audit record.
 */
import { createHash, randomUUID } from 'node:crypto';
import { graphql } from '../_shared/resilience-data';
import { expiresAt } from '../../../packages/engine-core/src/accelerators/finops-iq/v3/retention';
import { appSyncStore, type CostIqAssessmentRecord, type CostIqAssessmentStore } from './store';

export type CostIqAuditAction =
  | 'created' | 'completed' | 'consultant_inputs_changed'
  | 'lever_evidence_changed' | 'finops_linked' | 'finops_unlinked' | 'calculation_recorded'
  | 'ai_enabled' | 'ai_disabled' | 'narrative_requested'
  | 'soft_deleted' | 'restored'
  // WP2 B-3 Part 1: a consultant confirmed an exact spend outside its band; a save changed what a confirmation was bound to.
  | 'spend_confirmed' | 'spend_confirmation_cleared';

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

/** A digest for the audit trail, e.g. of the final answer set at completion (owner decision on draft reasons). */
export const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

/** Most audit events an assessment may hold undelivered; beyond this, governed writes are refused (fail closed). */
export const MAX_OUTBOX = 50;

export class AuditBacklogError extends Error {
  constructor() { super('audit_backlog'); this.name = 'AuditBacklogError'; }
}

/** The events waiting in a record's outbox; an unreadable outbox is kept as-is and counted full, so nothing is overwritten. */
export function readOutbox(record: Pick<CostIqAssessmentRecord, 'auditOutboxJson'> | null | undefined): CostIqAuditEvent[] | null {
  if (!record?.auditOutboxJson) return [];
  try { const v = JSON.parse(record.auditOutboxJson); return Array.isArray(v) ? v : null; } catch { return null; }
}

/** The outbox after adding `events` to what `item` already holds; refuses rather than drop events. */
export function outboxWith(item: Pick<CostIqAssessmentRecord, 'auditOutboxJson'> | null, events: CostIqAuditEvent[]): string | null {
  const pending = readOutbox(item);
  if (pending === null || pending.length + events.length > MAX_OUTBOX) throw new AuditBacklogError();
  const all = [...pending, ...events];
  return all.length ? JSON.stringify(all) : null;
}

/** An append that failed because the event is already in the table (DynamoDB's conditional create, or the memory store's). */
export const isDuplicateAudit = (err: unknown) => /ConditionalCheckFailed|conditional request failed|audit event exists/i.test(String((err as any)?.message ?? err ?? ''));

/**
 * Delivers a written record's outbox to the audit table and removes what was delivered. Never throws: an event that cannot
 * be delivered now stays in the outbox for the next attempt. The record's updatedAt is kept, so the clean-up does not
 * count as a change, and it is conditional on that updatedAt, so it cannot overwrite a newer write.
 */
export async function deliverOutbox(store: CostIqAssessmentStore, audit: CostIqAuditStore, written: CostIqAssessmentRecord): Promise<{ delivered: number; pending: number }> {
  const pending = readOutbox(written);
  if (!pending?.length) return { delivered: 0, pending: 0 };
  const delivered = new Set<string>();
  for (const event of pending) {
    try { await audit.append(event); delivered.add(event.eventId); }
    catch (err) {
      if (isDuplicateAudit(err)) { delivered.add(event.eventId); continue; }
      console.warn('[CostIqAudit] delivery deferred; the event stays in the outbox', { assessmentId: written.assessmentId, eventId: event.eventId });
      break;
    }
  }
  if (!delivered.size) return { delivered: 0, pending: pending.length };
  const remaining = pending.filter(e => !delivered.has(e.eventId));
  try {
    await store.update({ assessmentId: written.assessmentId, auditOutboxJson: remaining.length ? JSON.stringify(remaining) : null, updatedAt: written.updatedAt }, { expectedUpdatedAt: written.updatedAt });
  } catch {
    // Changed since: the newer write carried these events forward; they are delivered again later (idempotently).
  }
  return { delivered: delivered.size, pending: remaining.length };
}

/**
 * The governed write: `change` and its audit `events` in one conditional write (create when `item` is null, otherwise an
 * update conditional on `item.updatedAt`), then delivery. Throws AuditBacklogError before writing if the outbox is full.
 */
export async function commitWithAudit(
  store: CostIqAssessmentStore, audit: CostIqAuditStore, item: CostIqAssessmentRecord | null,
  change: Partial<CostIqAssessmentRecord> & { assessmentId: string }, events: CostIqAuditEvent[]
): Promise<CostIqAssessmentRecord> {
  const auditOutboxJson = outboxWith(item, events);
  const written = item
    ? await store.update({ ...change, auditOutboxJson }, { expectedUpdatedAt: item.updatedAt })
    : await store.create({ ...(change as CostIqAssessmentRecord), auditOutboxJson });
  await deliverOutbox(store, audit, written);
  return written;
}

/** An assessment's audit trail: the table and any events still in the outbox, each once, oldest first. */
export async function auditTrail(audit: CostIqAuditStore, record: CostIqAssessmentRecord): Promise<CostIqAuditEvent[]> {
  const stored = await audit.listByAssessment(record.assessmentId);
  const seen = new Set(stored.map(e => e.eventId));
  return oldestFirst([...stored, ...(readOutbox(record) ?? []).filter(e => !seen.has(e.eventId))]);
}
