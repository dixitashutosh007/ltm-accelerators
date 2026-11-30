/**
 * Cost IQ indicative value (PRODUCT-GRADE-PLAN.md, A1; owner decision of 12 Nov 2026).
 *
 * Each raised cost finding gets an LTM planning range: the share of in-scope technology spend in its category, times a
 * planning rate, times both ends of the spend band the client chose. It is an LTM heuristic, labelled as such, and is
 * replaced by a measured figure wherever the client supplies one (non-cloud-levers.ts). Cloud and SaaS stay with FinOps IQ,
 * so they are never sized here. Findings in one category overlap, so a category counts once in the total.
 *
 * The band edges are read from the labels the client saw when choosing the band, so the money matches what they picked.
 */
import library from './indicative-ranges.json' with { type: 'json' };
import config from './canon/config/master-v6.6.json' with { type: 'json' };
import references from './published-references.json' with { type: 'json' };
import inputs from './consultant-inputs.json' with { type: 'json' };

export const INDICATIVE_SCHEMA = 'cost-iq-indicative/1';
export const INDICATIVE_ASSUMPTIONS = ['A-12', 'A-13', 'A-14'];

export interface IndicativeLine {
  findingId: string;
  category: string;
  /** The finding's lever, in words. */
  lever: string;
  /** The category's share of in-scope spend (the addressable base), and that base in `currency` at both ends of the band. */
  baseShare: number; baseLow: number | null; baseHigh: number | null;
  /** Share of in-scope spend, as fractions. */
  shareLow: number; shareHigh: number;
  /** Annual run rate in `currency`; null when no spend band was given, or (high) when the band is open. */
  low: number | null; high: number | null;
  /** False when another raised finding in the same category has the larger range, so this one is not added to the total. */
  counted: boolean;
  /** The planning rate used, after placing it by the severity of the answers (production plan 2.2), as fractions. */
  rateLow: number; rateHigh: number;
  /** Confidence from the weakest evidence behind the finding (2.3); null for results saved before Phase 2. */
  confidence: string | null;
  /** The consultant's feasibility rating and the practical range it gives (2.4); null when not rated. */
  feasibility: string | null;
  practicalShareLow: number | null; practicalShareHigh: number | null; practicalLow: number | null; practicalHigh: number | null;
}

/** What the engine result carries per finding for sizing (Phase 2); older saved results have none. */
export interface FindingSizingInputs { severityPosition?: number; feasibility?: string | null; confidence?: string | null }
export interface IndicativeResult {
  schema: typeof INDICATIVE_SCHEMA;
  libraryVersion: string;
  currency: string;
  /** The spend band's edges in `currency`; null when the client gave no band. */
  spend: { low: number; high: number | null } | null;
  /** True when the client did not say which categories the spend figure includes, so every category is assumed. */
  categoriesAssumed: boolean;
  lines: IndicativeLine[];
  notSized: Array<{ findingId: string; reason: 'cloud' | 'enabler' | 'excluded' | 'measured' }>;
  total: { shareLow: number; shareHigh: number; low: number | null; high: number | null } | null;
  /** The practical total (2.4): counted lines at their practical range, unrated lines at their economic range; null when nothing is rated. */
  practicalTotal: { shareLow: number; shareHigh: number; low: number | null; high: number | null } | null;
  /** What the money rests on (2.6): the band, or an exact figure the consultant recorded; assumed shares, or the client's split. */
  basis: { spend: 'band' | 'exact' | 'none'; shares: 'assumed' | 'split'; splitStatus: 'none' | 'valid' | 'invalid' };
}

const KEYS = inputs.keys;
const FEAS = inputs.feasibility.factors as Record<string, number>;
const asNumber = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

/** The client's split of in-scope spend by category in percent (2.6), with the same validity rule as the engine. */
export function clientSplit(answers: Record<string, unknown>): { status: 'none' | 'valid' | 'invalid'; parts: Record<string, number> | null } {
  const parts: Record<string, number> = {};
  for (const [k, v] of Object.entries(answers)) if (k.startsWith(KEYS.sharePrefix)) { const n = asNumber(v); if (n != null && n >= 0) parts[k.slice(KEYS.sharePrefix.length)] = n; }
  if (!Object.keys(parts).length) return { status: 'none', parts: null };
  const total = Object.values(parts).reduce((t, n) => t + n, 0);
  return total >= inputs.spendSplit.minTotal && total <= inputs.spendSplit.maxTotal ? { status: 'valid', parts } : { status: 'invalid', parts: null };
}

const SHARES = library.categoryShares as unknown as Record<string, number>;
const CATEGORIES = Object.keys(SHARES).filter(k => k !== 'note');
const FINDINGS = library.findings as unknown as Record<string, { category: string; rate: [number, number]; lever: string }>;
const ELSEWHERE = library.elsewhere as Record<string, string>;
const SPEND = (config as any).questions.find((q: any) => q.id === 'CORE-04');
const UNIT: Record<string, number> = { M: 1e6, bn: 1e9 };

/** The edges of a band label such as "EUR 4.5M to 22M", "Below GBP 3.7M" or "Above INR 95bn". */
export function bandEdges(label: string): { low: number; high: number | null } | null {
  const m = /^(Below|Above)?\s*[A-Z]{3}\s([\d.]+)(M|bn)(?:\s+to\s+([\d.]+)(M|bn))?$/.exec(String(label ?? '').trim());
  if (!m) return null;
  const a = Number(m[2]) * UNIT[m[3]];
  if (m[1] === 'Below') return { low: 0, high: a };
  if (m[1] === 'Above') return { low: a, high: null };
  return m[4] ? { low: a, high: Number(m[4]) * UNIT[m[5]] } : null;
}

/**
 * The spend band in the currency the client saw it in: the reporting currency's labels where they exist, otherwise the
 * US dollar band (the page shows US dollar bands for any currency without its own labels).
 */
export function spendBand(answers: Record<string, unknown>, reportingCurrency?: string): { currency: string; low: number; high: number | null } | null {
  const id = String(answers['CORE-04'] ?? '');
  const usd = (references as any).bandsUsd.spend[id] as [number, number | null] | undefined;
  if (!usd) return null;
  const cur = String(reportingCurrency ?? answers['CTX-01'] ?? '');
  const label = SPEND?.labelsByCurrency?.[cur]?.[id];
  const edges = label ? bandEdges(label) : null;
  return edges ? { currency: cur, ...edges } : { currency: 'USD', low: usd[0], high: usd[1] };
}

const round = (n: number) => Math.round(n);

/**
 * The indicative ranges for the raised findings. `measured` lists findings sized from the client's own figures, which
 * replace their range.
 */
export function evaluateIndicative(answers: Record<string, unknown>, raisedFindingIds: string[], reportingCurrency?: string, measured: string[] = [], sizing: Record<string, FindingSizingInputs> = {}): IndicativeResult {
  // An exact spend figure the consultant recorded replaces the band (2.6); it is in the reporting currency.
  const exact = asNumber(answers[KEYS.spend]);
  const banded = spendBand(answers, reportingCurrency);
  const band = exact != null && exact > 0 ? { currency: String(reportingCurrency ?? answers['CTX-01'] ?? banded?.currency ?? 'USD'), low: exact, high: exact } : banded;
  const split = clientSplit(answers);
  const inc = Array.isArray(answers['CORE-05']) ? (answers['CORE-05'] as unknown[]).map(String).filter(x => CATEGORIES.includes(x)) : [];
  const assumed = split.status !== 'valid' && (!inc.length || (Array.isArray(answers['CORE-05']) && (answers['CORE-05'] as unknown[]).includes('UNKNOWN')));
  // The client's split replaces the assumed shares (2.6): a category with no share has no base.
  const shares: Record<string, number> = split.status === 'valid' ? Object.fromEntries(CATEGORIES.map(k => [k, split.parts![k] ?? 0])) : SHARES;
  const scope = split.status === 'valid' ? CATEGORIES.filter(k => shares[k] > 0) : assumed ? CATEGORIES : inc;
  const sum = scope.reduce((t, k) => t + shares[k], 0);
  const out: IndicativeResult = {
    schema: INDICATIVE_SCHEMA, libraryVersion: library.libraryVersion, currency: band?.currency ?? String(reportingCurrency ?? 'USD'), spend: band ? { low: band.low, high: band.high } : null, categoriesAssumed: assumed, lines: [], notSized: [], total: null, practicalTotal: null,
    basis: { spend: exact != null && exact > 0 ? 'exact' : banded ? 'band' : 'none', shares: split.status === 'valid' ? 'split' : 'assumed', splitStatus: split.status }
  };
  for (const id of raisedFindingIds) {
    if (ELSEWHERE[id]) { out.notSized.push({ findingId: id, reason: 'cloud' }); continue; }
    const f = FINDINGS[id];
    if (!f) { out.notSized.push({ findingId: id, reason: 'enabler' }); continue; }
    if (measured.includes(id)) { out.notSized.push({ findingId: id, reason: 'measured' }); continue; }
    if (!scope.includes(f.category)) { out.notSized.push({ findingId: id, reason: 'excluded' }); continue; }
    const share = Math.min(1, shares[f.category] / sum);
    // Severity (2.2): the lower half of the rate at position 0, the upper half at 1; the whole rate for results saved before Phase 2.
    const z = sizing[id] ?? {}, p = typeof z.severityPosition === 'number' ? Math.min(1, Math.max(0, z.severityPosition)) : null;
    const [r0, r1] = f.rate, span = r1 - r0;
    const rateLow = p == null ? r0 : r0 + span * p / 2, rateHigh = p == null ? r1 : r0 + span * (0.5 + p / 2);
    const shareLow = share * rateLow, shareHigh = share * rateHigh;
    const factor = z.feasibility && Object.prototype.hasOwnProperty.call(FEAS, z.feasibility) ? FEAS[z.feasibility] : null;
    const low = band ? round(band.low * shareLow) : null, high = band && band.high != null ? round(band.high * shareHigh) : null;
    out.lines.push({
      findingId: id, category: f.category, lever: f.lever,
      baseShare: share, baseLow: band ? round(band.low * share) : null, baseHigh: band && band.high != null ? round(band.high * share) : null,
      shareLow, shareHigh, low, high,
      counted: false, rateLow, rateHigh, confidence: z.confidence ?? null, feasibility: factor == null ? null : z.feasibility!,
      practicalShareLow: factor == null ? null : shareLow * factor, practicalShareHigh: factor == null ? null : shareHigh * factor,
      practicalLow: factor == null || low == null ? null : round(low * factor), practicalHigh: factor == null || high == null ? null : round(high * factor)
    });
  }
  // One range per category: the finding with the largest upper share carries it (ties to the first raised).
  for (const cat of new Set(out.lines.map(l => l.category))) {
    const top = out.lines.filter(l => l.category === cat).reduce((m, l) => (l.shareHigh > m.shareHigh ? l : m));
    top.counted = true;
  }
  const counted = out.lines.filter(l => l.counted);
  if (counted.length) {
    const shareLow = counted.reduce((t, l) => t + l.shareLow, 0), shareHigh = counted.reduce((t, l) => t + l.shareHigh, 0);
    out.total = { shareLow, shareHigh, low: band ? round(band.low * shareLow) : null, high: band && band.high != null ? round(band.high * shareHigh) : null };
    if (counted.some(l => l.feasibility != null)) {
      const pl = counted.reduce((t, l) => t + (l.practicalShareLow ?? l.shareLow), 0), ph = counted.reduce((t, l) => t + (l.practicalShareHigh ?? l.shareHigh), 0);
      out.practicalTotal = { shareLow: pl, shareHigh: ph, low: band ? round(band.low * pl) : null, high: band && band.high != null ? round(band.high * ph) : null };
    }
  }
  return out;
}

/** Every figure the result carries, by the field name the report traces. */
export function indicativeFigures(r: IndicativeResult): Map<string, number> {
  const m = new Map<string, number>();
  if (r.spend) { m.set('indicative.spend.low', r.spend.low); if (r.spend.high != null) m.set('indicative.spend.high', r.spend.high); }
  for (const l of r.lines) {
    const p = `indicative.findings[${l.findingId}]`;
    m.set(`${p}.baseShare`, l.baseShare);
    if (l.baseLow != null) m.set(`${p}.baseLow`, l.baseLow);
    if (l.baseHigh != null) m.set(`${p}.baseHigh`, l.baseHigh);
    m.set(`${p}.shareLow`, l.shareLow); m.set(`${p}.shareHigh`, l.shareHigh);
    if (l.low != null) m.set(`${p}.low`, l.low);
    if (l.high != null) m.set(`${p}.high`, l.high);
    m.set(`${p}.rateLow`, l.rateLow); m.set(`${p}.rateHigh`, l.rateHigh);
    if (l.practicalShareLow != null) { m.set(`${p}.practicalShareLow`, l.practicalShareLow); m.set(`${p}.practicalShareHigh`, l.practicalShareHigh!); }
    if (l.practicalLow != null) m.set(`${p}.practicalLow`, l.practicalLow);
    if (l.practicalHigh != null) m.set(`${p}.practicalHigh`, l.practicalHigh);
  }
  if (r.total) {
    m.set('indicative.total.shareLow', r.total.shareLow); m.set('indicative.total.shareHigh', r.total.shareHigh);
    if (r.total.low != null) m.set('indicative.total.low', r.total.low);
    if (r.total.high != null) m.set('indicative.total.high', r.total.high);
  }
  if (r.practicalTotal) {
    m.set('indicative.practical.shareLow', r.practicalTotal.shareLow); m.set('indicative.practical.shareHigh', r.practicalTotal.shareHigh);
    if (r.practicalTotal.low != null) m.set('indicative.practical.low', r.practicalTotal.low);
    if (r.practicalTotal.high != null) m.set('indicative.practical.high', r.practicalTotal.high);
  }
  return m;
}

export const INDICATIVE_LIBRARY = library;
