/**
 * Cost IQ indicative value (PRODUCT-GRADE-PLAN.md, A1; owner decision of 12 Nov 2026).
 *
 * Each raised cost finding gets an LTM planning range: the share of in-scope technology spend in its category, times a
 * planning rate. It is an LTM heuristic, labelled as such, and is replaced by a measured figure wherever the client supplies
 * one (non-cloud-levers.ts). Cloud and SaaS stay with FinOps IQ, so they are never sized here. Findings in one category
 * overlap, so a category counts once in the total.
 *
 * WP2 B-1 (owner decision of 13 Dec 2026, engine 10.8.0): a range is in money only when the consultant has recorded the exact
 * annual technology spend in scope; it is then the share times that figure. With only a spend band the range is a share of
 * spend in scope and carries no amount, and so does the data-platform finding sized on recorded spend (C1). The band stays the
 * reference that finding's share is set against, its edges read from the labels the client saw when choosing it. Calculations
 * made before 10.8.0 keep the amounts they stored (calculation.ts); nothing here recalculates them.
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
  /** The category's share of in-scope spend (the addressable base), and that base in `currency`; null without the exact spend (B-1). */
  baseShare: number; baseLow: number | null; baseHigh: number | null;
  /** Share of in-scope spend, as fractions. */
  shareLow: number; shareHigh: number;
  /** Annual run rate in `currency`; null unless the exact annual spend in scope was recorded (B-1). Before 10.8.0: null when no
   * spend band was given, or (high) when the band was open. */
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
  /** VM1: the evidence gate. Only `supplied` (every named item recorded) may enter the evidence-supported total. */
  evidenceStatus: 'hypothesis' | 'partial' | 'supplied';
  /** VM2: the share of the base Cost IQ owns when part of it may be sized by FinOps IQ (1 when Cost IQ owns it all). */
  ownedShare: number;
  /** C1: `category` is a share of in-scope spend; `recorded` is an annual amount the consultant recorded for this finding alone. */
  baseKind: 'category' | 'recorded';
  /** C1: the recorded amount before ownership, in the reporting currency; null for a category base. */
  recordedSpend: number | null;
}

/** What the engine result carries per finding for sizing (Phase 2); older saved results have none. */
export interface FindingSizingInputs {
  severityPosition?: number; feasibility?: string | null; confidence?: string | null;
  /** VM1: the finding's evidence gate status; absent on results saved before the gate, which then count as hypotheses. */
  evidenceStatus?: 'hypothesis' | 'partial' | 'supplied';
  /** VM3: the questions whose answers raised the finding. */
  triggerQuestions?: string[];
}
/** VM2: what is known about the linked FinOps IQ result, for findings whose spend it may also size. */
export interface IndicativeContext { finopsQuantified?: boolean }
/** VM2: who sizes a finding's spend where Cost IQ and FinOps IQ could both reach it, and why: recorded for audit. */
export interface OwnershipDecision { findingId: string; owner: 'cost-iq' | 'shared' | 'finops-iq' | 'unknown'; costIqShare: number; basis: string }
type Range = { shareLow: number; shareHigh: number; low: number | null; high: number | null };
export interface IndicativeResult {
  schema: typeof INDICATIVE_SCHEMA;
  libraryVersion: string;
  currency: string;
  /** The spend band's edges in `currency` (the exact spend at both ends when recorded); null when neither was given. Amounts
   * need the exact spend (B-1); the band is the reference a recorded base's share is set against. */
  spend: { low: number; high: number | null } | null;
  /** True when the client did not say which categories the spend figure includes, so every category is assumed. */
  categoriesAssumed: boolean;
  lines: IndicativeLine[];
  notSized: Array<{ findingId: string; reason: 'cloud' | 'enabler' | 'excluded' | 'measured' | 'finops' | 'overlap-unknown' | 'unquantified' | 'base-missing' | 'base-no-reference' | 'base-exceeds-spend' }>;
  /** Every counted indicative range: hypotheses until their evidence is supplied (VM1). */
  total: Range | null;
  /** VM1: the counted ranges whose named evidence has all been supplied; null when none has. */
  supportedTotal: Range | null;
  /** VM4 and C2: counted findings with named evidence supplied and a feasibility rating, at their practical range; null when none qualifies. */
  practicalTotal: Range | null;
  /** C2: of the counted findings, how many have evidence supplied, a rating, and both; complete only when every one has both. */
  practicalCoverage: { counted: number; evidenceSupplied: number; rated: number; eligible: number; complete: boolean };
  /** VM2: ownership decisions for spend FinOps IQ may also size. */
  ownership: OwnershipDecision[];
  /** What the range rests on (2.6): the band (shares only, B-1), or an exact figure the consultant recorded (shares and money);
   * assumed shares, or the client's split. */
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
const OVERLAP = ((library as any).finopsOverlap ?? {}) as Record<string, { billingKey: string; directShareKey: string }>;
const SIZING_TRIGGERS = ((library as any).sizingTriggers ?? {}) as Record<string, { questions: string[] }>;
const RECORDED_BASE = ((library as any).recordedBase ?? {}) as Record<string, { spendKey: string }>;
/** C1: a total in money, summed from its lines; null at an end where any line has no amount. */
const moneySum = (ls: Array<number | null>): number | null => (ls.some(v => v == null) ? null : ls.reduce((t: number, v) => t + (v as number), 0));

/**
 * VM2: who sizes a finding's spend when FinOps IQ may also reach it. FinOps IQ's summary does not say whether a platform is on
 * the cloud bill it sizes, so the consultant records where the spend is billed. Unknown overlap is never counted twice.
 */
export function overlapOwnership(findingId: string, answers: Record<string, unknown>, ctx: IndicativeContext): OwnershipDecision {
  const o = OVERLAP[findingId];
  if (!ctx.finopsQuantified) return { findingId, owner: 'cost-iq', costIqShare: 1, basis: 'No FinOps IQ figure is linked to this assessment, so nothing else sizes this spend.' };
  const billing = String(answers[o.billingKey] ?? '');
  if (billing === 'DIRECT') return { findingId, owner: 'cost-iq', costIqShare: 1, basis: 'The consultant recorded that this spend is contracted directly, outside the cloud bill FinOps IQ sizes.' };
  if (billing === 'CLOUD_BILL') return { findingId, owner: 'finops-iq', costIqShare: 0, basis: 'The consultant recorded that this spend is billed through the cloud provider, which FinOps IQ sizes.' };
  const share = asNumber(answers[o.directShareKey]);
  if (billing === 'MIXED' && share != null && share >= 0 && share <= 100) {
    return share === 0 ? { findingId, owner: 'finops-iq', costIqShare: 0, basis: 'The consultant recorded that none of this spend is contracted directly.' }
      : { findingId, owner: share === 100 ? 'cost-iq' : 'shared', costIqShare: share / 100, basis: `The consultant recorded that ${share}% of this spend is contracted directly; the rest is on the cloud bill FinOps IQ sizes.` };
  }
  return { findingId, owner: 'unknown', costIqShare: 0, basis: 'A FinOps IQ figure is linked, and where this spend is billed is not recorded, so it is not counted here in case FinOps IQ already sizes it.' };
}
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
export function evaluateIndicative(answers: Record<string, unknown>, raisedFindingIds: string[], reportingCurrency?: string, measured: string[] = [], sizing: Record<string, FindingSizingInputs> = {}, ctx: IndicativeContext = {}): IndicativeResult {
  // An exact spend figure the consultant recorded replaces the band (2.6); it is in the reporting currency.
  const exact = asNumber(answers[KEYS.spend]);
  const banded = spendBand(answers, reportingCurrency);
  const band = exact != null && exact > 0 ? { currency: String(reportingCurrency ?? answers['CTX-01'] ?? banded?.currency ?? 'USD'), low: exact, high: exact } : banded;
  // WP2 B-1: money only from the exact spend. A band alone sizes shares, never amounts, for every finding (F-033 included).
  const money = exact != null && exact > 0;
  const split = clientSplit(answers);
  const inc = Array.isArray(answers['CORE-05']) ? (answers['CORE-05'] as unknown[]).map(String).filter(x => CATEGORIES.includes(x)) : [];
  const assumed = split.status !== 'valid' && (!inc.length || (Array.isArray(answers['CORE-05']) && (answers['CORE-05'] as unknown[]).includes('UNKNOWN')));
  // The client's split replaces the assumed shares (2.6): a category with no share has no base.
  const shares: Record<string, number> = split.status === 'valid' ? Object.fromEntries(CATEGORIES.map(k => [k, split.parts![k] ?? 0])) : SHARES;
  const scope = split.status === 'valid' ? CATEGORIES.filter(k => shares[k] > 0) : assumed ? CATEGORIES : inc;
  const sum = scope.reduce((t, k) => t + shares[k], 0);
  const out: IndicativeResult = {
    schema: INDICATIVE_SCHEMA, libraryVersion: library.libraryVersion, currency: band?.currency ?? String(reportingCurrency ?? 'USD'), spend: band ? { low: band.low, high: band.high } : null, categoriesAssumed: assumed, lines: [], notSized: [], total: null, supportedTotal: null, practicalTotal: null, practicalCoverage: { counted: 0, evidenceSupplied: 0, rated: 0, eligible: 0, complete: false }, ownership: [],
    basis: { spend: exact != null && exact > 0 ? 'exact' : banded ? 'band' : 'none', shares: split.status === 'valid' ? 'split' : 'assumed', splitStatus: split.status }
  };
  for (const id of raisedFindingIds) {
    if (ELSEWHERE[id]) { out.notSized.push({ findingId: id, reason: 'cloud' }); continue; }
    const f = FINDINGS[id];
    if (!f) { out.notSized.push({ findingId: id, reason: 'enabler' }); continue; }
    if (measured.includes(id)) { out.notSized.push({ findingId: id, reason: 'measured' }); continue; }
    if (!scope.includes(f.category)) { out.notSized.push({ findingId: id, reason: 'excluded' }); continue; }
    // VM3: a finding raised only by answers that do not concern its spend category is a hypothesis with no defensible base.
    const allowed = SIZING_TRIGGERS[id]?.questions;
    if (allowed && Array.isArray(sizing[id]?.triggerQuestions) && !sizing[id]!.triggerQuestions!.some(q => allowed.includes(q))) { out.notSized.push({ findingId: id, reason: 'unquantified' }); continue; }
    // VM2: spend FinOps IQ may also size is counted only for the share Cost IQ owns.
    let owned = 1;
    if (OVERLAP[id]) {
      const d = overlapOwnership(id, answers, ctx);
      out.ownership.push(d);
      if (d.owner === 'finops-iq') { out.notSized.push({ findingId: id, reason: 'finops' }); continue; }
      if (d.owner === 'unknown') { out.notSized.push({ findingId: id, reason: 'overlap-unknown' }); continue; }
      owned = d.costIqShare;
    }
    // Severity (2.2): the lower half of the rate at position 0, the upper half at 1; the whole rate for results saved before Phase 2.
    const z = sizing[id] ?? {}, p = typeof z.severityPosition === 'number' ? Math.min(1, Math.max(0, z.severityPosition)) : null;
    const [r0, r1] = f.rate, span = r1 - r0;
    const rateLow = p == null ? r0 : r0 + span * p / 2, rateHigh = p == null ? r1 : r0 + span * (0.5 + p / 2);
    let share: number, shareLow: number, shareHigh: number, low: number | null, high: number | null, baseLow: number | null, baseHigh: number | null, recorded: number | null = null;
    if (RECORDED_BASE[id]) {
      // C1: sized only on the annual spend the consultant recorded for this finding (reporting currency), never on a category share.
      const amount = asNumber(answers[RECORDED_BASE[id].spendKey]);
      if (amount == null || !(amount > 0)) { out.notSized.push({ findingId: id, reason: 'base-missing' }); continue; }
      const cur = String(reportingCurrency ?? answers['CTX-01'] ?? '');
      if (!band || !cur || band.currency !== cur || !(band.low > 0 || (band.high ?? 0) > 0)) { out.notSized.push({ findingId: id, reason: 'base-no-reference' }); continue; }
      if (band.high != null && amount > band.high) { out.notSized.push({ findingId: id, reason: 'base-exceeds-spend' }); continue; }
      recorded = amount;
      const owned$ = amount * owned;
      // The recorded amount is a component of the spend in scope, so the smallest plausible spend is the greater of the band's
      // floor and the full recorded amount (before ownership). A closed band's largest is its top; an open band ("above X") has
      // no finite largest, so its lowest share of spend is 0%. Ownership applies to the numerator only. The money is unchanged.
      // B-1: the recorded amount alone gives no indicative amount; only the exact spend does.
      const minSpend = Math.max(band.low, amount);
      baseLow = baseHigh = money ? round(owned$) : null; low = money ? round(owned$ * rateLow) : null; high = money ? round(owned$ * rateHigh) : null;
      shareHigh = owned$ * rateHigh / minSpend;
      if (band.high != null) { share = owned$ / band.high; shareLow = owned$ * rateLow / band.high; }
      // Open band: the base share has no honest single value, so the conservative 0 is used; the report shows the recorded amount instead.
      else { share = 0; shareLow = 0; }
    } else {
      share = Math.min(1, shares[f.category] / sum) * owned;
      shareLow = share * rateLow; shareHigh = share * rateHigh;
      low = money && band ? round(band.low * shareLow) : null; high = money && band && band.high != null ? round(band.high * shareHigh) : null;
      baseLow = money && band ? round(band.low * share) : null; baseHigh = money && band && band.high != null ? round(band.high * share) : null;
    }
    const rated = z.feasibility && Object.prototype.hasOwnProperty.call(FEAS, z.feasibility) ? FEAS[z.feasibility] : null;
    // C5: a finding has a practical estimate only with its named evidence supplied and a rating, as in the aggregate (C2).
    const evidenceStatus = z.evidenceStatus ?? 'hypothesis';
    const factor = rated != null && evidenceStatus === 'supplied' ? rated : null;
    out.lines.push({
      findingId: id, category: f.category, lever: f.lever,
      baseShare: share, baseLow, baseHigh,
      shareLow, shareHigh, low, high,
      counted: false, rateLow, rateHigh, confidence: z.confidence ?? null, feasibility: rated == null ? null : z.feasibility!,
      practicalShareLow: factor == null ? null : shareLow * factor, practicalShareHigh: factor == null ? null : shareHigh * factor,
      practicalLow: factor == null || low == null ? null : round(low * factor), practicalHigh: factor == null || high == null ? null : round(high * factor),
      evidenceStatus, ownedShare: owned,
      baseKind: recorded == null ? 'category' : 'recorded', recordedSpend: recorded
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
    out.total = { shareLow, shareHigh, low: money ? moneySum(counted.map(l => l.low)) : null, high: money ? moneySum(counted.map(l => l.high)) : null };
    // VM4 and C2: a finding enters the practical total only with its named evidence supplied and a feasibility rating; an
    // unrated finding is never taken at its economic value, and a rated hypothesis is not taken at all.
    const eligible = counted.filter(l => l.evidenceStatus === 'supplied' && l.feasibility != null);
    out.practicalCoverage = {
      counted: counted.length, evidenceSupplied: counted.filter(l => l.evidenceStatus === 'supplied').length,
      rated: counted.filter(l => l.feasibility != null).length, eligible: eligible.length, complete: eligible.length === counted.length
    };
    if (eligible.length) {
      const pl = eligible.reduce((t, l) => t + l.practicalShareLow!, 0), ph = eligible.reduce((t, l) => t + l.practicalShareHigh!, 0);
      out.practicalTotal = { shareLow: pl, shareHigh: ph, low: money ? moneySum(eligible.map(l => l.practicalLow)) : null, high: money ? moneySum(eligible.map(l => l.practicalHigh)) : null };
    }
  }
  // VM1: the evidence-supported total counts, per category, the largest range whose named evidence is all supplied.
  const supported = out.lines.filter(l => l.evidenceStatus === 'supplied');
  if (supported.length) {
    const top = [...new Set(supported.map(l => l.category))].map(cat => supported.filter(l => l.category === cat).reduce((m, l) => (l.shareHigh > m.shareHigh ? l : m)));
    const sl = top.reduce((t, l) => t + l.shareLow, 0), sh = top.reduce((t, l) => t + l.shareHigh, 0);
    out.supportedTotal = { shareLow: sl, shareHigh: sh, low: money ? moneySum(top.map(l => l.low)) : null, high: money ? moneySum(top.map(l => l.high)) : null };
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
    if (l.recordedSpend != null) m.set(`${p}.recordedSpend`, l.recordedSpend);
    if (l.practicalShareLow != null) { m.set(`${p}.practicalShareLow`, l.practicalShareLow); m.set(`${p}.practicalShareHigh`, l.practicalShareHigh!); }
    if (l.practicalLow != null) m.set(`${p}.practicalLow`, l.practicalLow);
    if (l.practicalHigh != null) m.set(`${p}.practicalHigh`, l.practicalHigh);
  }
  if (r.total) {
    m.set('indicative.total.shareLow', r.total.shareLow); m.set('indicative.total.shareHigh', r.total.shareHigh);
    if (r.total.low != null) m.set('indicative.total.low', r.total.low);
    if (r.total.high != null) m.set('indicative.total.high', r.total.high);
  }
  if (r.supportedTotal) {
    m.set('indicative.supported.shareLow', r.supportedTotal.shareLow); m.set('indicative.supported.shareHigh', r.supportedTotal.shareHigh);
    if (r.supportedTotal.low != null) m.set('indicative.supported.low', r.supportedTotal.low);
    if (r.supportedTotal.high != null) m.set('indicative.supported.high', r.supportedTotal.high);
  }
  const cov = r.practicalCoverage;
  m.set('indicative.practical.counted', cov.counted); m.set('indicative.practical.evidenceSupplied', cov.evidenceSupplied);
  m.set('indicative.practical.rated', cov.rated); m.set('indicative.practical.eligible', cov.eligible);
  if (r.practicalTotal) {
    m.set('indicative.practical.shareLow', r.practicalTotal.shareLow); m.set('indicative.practical.shareHigh', r.practicalTotal.shareHigh);
    if (r.practicalTotal.low != null) m.set('indicative.practical.low', r.practicalTotal.low);
    if (r.practicalTotal.high != null) m.set('indicative.practical.high', r.practicalTotal.high);
  }
  return m;
}

export const INDICATIVE_LIBRARY = library;
