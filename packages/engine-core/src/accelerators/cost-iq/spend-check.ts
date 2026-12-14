/**
 * WP2 B-3 Part 1 (engine 10.9.0): does the exact technology spend the consultant recorded (BASE:SPEND) agree with the spend
 * band the client chose (CORE-04)? When it does not, or when the two cannot be compared because they are in different
 * currencies, a consultant must confirm the figure, with a reason, before the assessment is completed or a new calculation
 * revision is made (manage-cost-assessment enforces this; the page only shows it).
 *
 * The check is pure and runs on the server from stored or submitted answers only; nothing the browser asserts is used.
 * - The band edges are the ones the client saw (`spendBand`): the reporting currency's labels where they exist, otherwise the
 *   US dollar band. Both edges are inside the band. "Above X" is X or more, with no upper edge; "Below X" is up to X.
 * - No currency is converted. A spend in one currency and a band in another are "not comparable", and only a consultant's
 *   confirmation lets the assessment go on.
 * - A confirmation is bound to the amount, the currency, the band and the result of the check. Any change to one of them
 *   makes it invalid; an unreadable confirmation is invalid (fail closed).
 */
import inputs from './consultant-inputs.json' with { type: 'json' };
import { spendBand } from './indicative';

export const SPEND_CONFIRMATION_SCHEMA = 'cost-iq-spend-confirmation/1';
/** The longest confirmation reason, in characters after normalisation. */
export const MAX_CONFIRMATION_REASON = 2000;

export type SpendCheckStatus = 'no_exact_spend' | 'no_band' | 'in_band' | 'out_of_band' | 'currency_not_comparable';

export interface SpendBandRef { id: string; currency: string; low: number; high: number | null }

export interface SpendCheck {
  status: SpendCheckStatus;
  /** True when a consultant must confirm the spend before completion or a new revision. */
  needsConfirmation: boolean;
  /** The exact spend, or null when none is recorded. */
  amount: number | null;
  /** The currency the exact spend is in (the reporting currency), or null when none is recorded. */
  currency: string | null;
  /** The band compared against, in the currency the client saw it in, or null when there is none. */
  band: SpendBandRef | null;
}

export interface SpendConfirmation {
  schema: typeof SPEND_CONFIRMATION_SCHEMA;
  amount: number;
  currency: string | null;
  band: SpendBandRef | null;
  status: SpendCheckStatus;
  reason: string;
  /** The authenticated consultant's address, from the token. */
  confirmedBy: string;
  /** Server time. */
  confirmedAt: string;
}

const SPEND_KEY: string = (inputs as any).keys.spend;

/** As the indicative sizing reads it (indicative.ts): a finite number, or a numeric string. Above zero to count. */
function exactSpend(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Band labels are whole amounts ("CHF 4.1M"), but 4.1 × 10^6 in floating point is 4,099,999.9999999995. Rounding to a whole
 * unit gives the edge the client read, so a spend of exactly CHF 4,100,000 is on the edge, not outside it.
 */
const edge = (n: number) => Math.round(n);

/** The check for these answers, with the spend in `currency` (the assessment's reporting currency, or null if it has none). */
export function spendCheck(answers: Record<string, unknown>, currency: string | null | undefined): SpendCheck {
  const amount = exactSpend(answers?.[SPEND_KEY]);
  const cur = typeof currency === 'string' && currency ? currency : null;
  const id = String(answers?.['CORE-04'] ?? '');
  const banded = id ? spendBand(answers, cur ?? undefined) : null;
  const band: SpendBandRef | null = banded ? { id, currency: banded.currency, low: edge(banded.low), high: banded.high == null ? null : edge(banded.high) } : null;
  const out = (status: SpendCheckStatus, needsConfirmation: boolean): SpendCheck => ({ status, needsConfirmation, amount, currency: cur, band });
  if (amount == null) return out('no_exact_spend', false);
  if (!band) return out('no_band', false);
  if (!cur || band.currency !== cur) return out('currency_not_comparable', true);
  const inside = amount >= band.low && (band.high == null || amount <= band.high);
  return inside ? out('in_band', false) : out('out_of_band', true);
}

/** The stored confirmation, or null when there is none or it cannot be read. */
export function readSpendConfirmation(json: string | null | undefined): SpendConfirmation | null {
  if (typeof json !== 'string' || !json) return null;
  let v: any;
  try { v = JSON.parse(json); } catch { return null; }
  if (!v || typeof v !== 'object' || v.schema !== SPEND_CONFIRMATION_SCHEMA) return null;
  if (typeof v.amount !== 'number' || typeof v.reason !== 'string' || !v.reason || typeof v.confirmedBy !== 'string' || !v.confirmedBy || typeof v.confirmedAt !== 'string') return null;
  return v as SpendConfirmation;
}

const sameBand = (a: SpendBandRef | null, b: SpendBandRef | null) =>
  a === b || (!!a && !!b && a.id === b.id && a.currency === b.currency && a.low === b.low && a.high === b.high);

/** True when `confirmation` was made for exactly this check: the same amount, currency, band and result. */
export function confirmationMatches(check: SpendCheck, confirmation: SpendConfirmation | null): boolean {
  return !!confirmation && confirmation.amount === check.amount && confirmation.currency === check.currency
    && confirmation.status === check.status && sameBand(confirmation.band ?? null, check.band);
}

/** True when the check needs no confirmation, or the stored one matches it. */
export function confirmationValid(check: SpendCheck, storedJson: string | null | undefined): boolean {
  return !check.needsConfirmation || confirmationMatches(check, readSpendConfirmation(storedJson));
}

/** A new confirmation of `check`, by the authenticated `confirmedBy` at server time `confirmedAt`. */
export function spendConfirmation(check: SpendCheck, reason: string, confirmedBy: string, confirmedAt: string): SpendConfirmation {
  if (!check.needsConfirmation || check.amount == null) throw new Error('nothing to confirm');
  return { schema: SPEND_CONFIRMATION_SCHEMA, amount: check.amount, currency: check.currency, band: check.band, status: check.status, reason, confirmedBy, confirmedAt };
}

/**
 * A confirmation reason: control characters become spaces and runs of space collapse, as for WP3 reasons. 1 to 2,000
 * characters after that.
 */
export function parseConfirmationReason(raw: unknown): { ok: true; reason: string } | { ok: false; error: 'confirmation_reason_required' | 'confirmation_reason_too_long' } {
  if (typeof raw !== 'string') return { ok: false, error: 'confirmation_reason_required' };
  const reason = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!reason) return { ok: false, error: 'confirmation_reason_required' };
  if (reason.length > MAX_CONFIRMATION_REASON) return { ok: false, error: 'confirmation_reason_too_long' };
  return { ok: true, reason };
}

/** What the page shows: whether a confirmation is outstanding. No amount or reason (those are consultant-level). */
export function spendCheckSummary(check: SpendCheck, storedJson: string | null | undefined) {
  const confirmed = check.needsConfirmation && confirmationMatches(check, readSpendConfirmation(storedJson));
  return { status: check.status, needsConfirmation: check.needsConfirmation, confirmed, outstanding: check.needsConfirmation && !confirmed };
}
