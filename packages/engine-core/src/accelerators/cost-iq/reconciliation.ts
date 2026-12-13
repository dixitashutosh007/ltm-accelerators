/**
 * Cost IQ WP2.2 (owner decision B-2): the financial reconciliation of a sizing result, machine-readable.
 *
 * It computes no money. It takes the indicative result exactly as calculated (live, or as stored with a completed
 * assessment's calculation) and the findings it sized, and states for every raised finding:
 *   - its stable identifier (the bank's finding ID, F-nnn) and the overlap group it belongs to, with that group's
 *     representative for each total (findings in one spend category overlap; a category counts once);
 *   - whether it is in the economic, the evidence-supported and the practical total, and an explicit reason for each it is not in;
 *   - its base, range and practical range as sized;
 *   - its evidence status with the named evidence required, supplied and missing, and its confidence with the evidence level
 *     it rests on.
 * The three totals are then re-added from their own contributors, independently of each other, and every invariant is
 * checked. Any violation fails closed: `reconciledFor` throws, so no report, brief, backlog or calculation is issued from a
 * sizing that does not reconcile. The report, the CIO brief and the backlog CSV all read their totals and their "counted"
 * flags from this one object.
 *
 * Historical compatibility: the reconciliation is derived on read from the stored indicative result, which is never
 * recalculated; a calculation stored before WP2.2 reconciles the same way. Its rules are versioned by RECONCILIATION_SCHEMA.
 */
import type { IndicativeResult, IndicativeLine } from './indicative';

export const RECONCILIATION_SCHEMA = 'cost-iq-reconciliation/1';

export type TotalName = 'economic' | 'evidenceSupported' | 'practical';
export const TOTALS: TotalName[] = ['economic', 'evidenceSupported', 'practical'];

/** Why a finding is not in a total. The first group comes from the sizing (IndicativeResult.notSized); the rest are reconciliation's. */
export type ExclusionReason =
  | 'cloud' | 'enabler' | 'excluded' | 'measured' | 'finops' | 'overlap-unknown' | 'unquantified' | 'base-missing' | 'base-no-reference' | 'base-exceeds-spend'
  /** Another finding in the same overlap group represents it in this total (the group counts once, at the larger range). */
  | 'overlap'
  /** The finding's named evidence has not all been supplied. */
  | 'evidence-not-supplied'
  /** The finding has no feasibility rating. */
  | 'not-rated'
  /** The practical total takes only the economic total's representatives, each at its practical range. */
  | 'not-economic-representative';

export interface ReconciledRange { shareLow: number; shareHigh: number; low: number | null; high: number | null }

export interface ReconciledFinding {
  findingId: string;
  /** True when the sizing gave the finding an indicative range. */
  sized: boolean;
  /** `category:<CATEGORY>` for a sized finding; null when not sized. */
  overlapGroup: string | null;
  /** The finding that carries this finding's group in the economic total (itself when it does). */
  representative: string | null;
  inclusion: Record<TotalName, boolean>;
  /** One reason for every total the finding is not in; none for a total it is in. */
  exclusions: Partial<Record<TotalName, ExclusionReason>>;
  base: { kind: 'category' | 'recorded'; share: number; low: number | null; high: number | null; recordedSpend: number | null; ownedShare: number } | null;
  range: ReconciledRange | null;
  practicalRange: ReconciledRange | null;
  feasibility: string | null;
  evidence: { status: 'hypothesis' | 'partial' | 'supplied'; required: string[]; supplied: string[]; missing: string[]; gateRecorded: boolean };
  /** The finding's confidence and what it rests on: the weakest evidence level of the answers that raised it. */
  confidence: { level: string | null; basis: { evidenceLevel: string | null; answerEvidence: Record<string, string> } | null };
}

export interface OverlapGroup {
  groupId: string;
  category: string;
  members: string[];
  representatives: Record<TotalName, string | null>;
}

export interface ReconciledTotal extends ReconciledRange { findingIds: string[] }

export interface Reconciliation {
  schema: typeof RECONCILIATION_SCHEMA;
  currency: string;
  findings: ReconciledFinding[];
  groups: OverlapGroup[];
  /** Each null when nothing is in it. Never derived from another total. */
  totals: Record<TotalName, ReconciledTotal | null>;
  coverage: IndicativeResult['practicalCoverage'];
}

/** What reconciliation reads from each raised finding (CostIqResult.findings). */
export interface ReconcilableFinding {
  id: string;
  consultant?: {
    confidence?: string | null; evidenceLevel?: string | null;
    evidenceGate?: { status: string; required: string[]; supplied: string[]; missing: string[]; answerEvidence?: Record<string, string> } | null;
  } | null;
}

export interface ReconciliationViolation { code: string; findingId?: string; total?: TotalName; detail: string }

export class ReconciliationError extends Error {
  readonly violations: ReconciliationViolation[];
  constructor(violations: ReconciliationViolation[]) {
    super(`Cost IQ reconciliation failed: ${violations.slice(0, 5).map(v => `${v.code}${v.findingId ? ` ${v.findingId}` : ''}${v.total ? ` ${v.total}` : ''}`).join('; ')}`);
    this.name = 'ReconciliationError';
    this.violations = violations;
  }
}

const groupOf = (category: string) => `category:${category}`;
const rangeOf = (l: IndicativeLine): ReconciledRange => ({ shareLow: l.shareLow, shareHigh: l.shareHigh, low: l.low, high: l.high });
const practicalOf = (l: IndicativeLine): ReconciledRange | null => (l.practicalShareLow == null || l.practicalShareHigh == null ? null
  : { shareLow: l.practicalShareLow, shareHigh: l.practicalShareHigh, low: l.practicalLow, high: l.practicalHigh });
/** The largest upper share in a list, ties to the first (the sizing's rule). */
const largest = (ls: IndicativeLine[]) => ls.reduce((m, l) => (l.shareHigh > m.shareHigh ? l : m));
/** A money total from its parts: null at an end where any part has no amount (the sizing's rule). */
const moneySum = (vs: Array<number | null>): number | null => (vs.some(v => v == null) ? null : vs.reduce((t: number, v) => t + (v as number), 0));
const addUp = (ids: string[], ranges: ReconciledRange[], money: boolean): ReconciledTotal | null => (!ids.length ? null : {
  findingIds: ids,
  shareLow: ranges.reduce((t, r) => t + r.shareLow, 0), shareHigh: ranges.reduce((t, r) => t + r.shareHigh, 0),
  low: money ? moneySum(ranges.map(r => r.low)) : null, high: money ? moneySum(ranges.map(r => r.high)) : null
});

/**
 * Builds the reconciliation of an indicative result. It does not check it; `reconciledFor` does both.
 * `findings` are the raised findings in the order the engine raised them.
 */
export function reconcile(ind: IndicativeResult, findings: ReconcilableFinding[]): Reconciliation {
  const money = !!ind.spend;
  const lines = new Map(ind.lines.map(l => [l.findingId, l]));
  const notSized = new Map(ind.notSized.map(n => [n.findingId, n.reason]));
  const categories = [...new Set(ind.lines.map(l => l.category))];

  // Representatives, per overlap group and total: economic, the largest range in the group; evidence-supported, the largest
  // range among the group's findings with evidence supplied; practical, the economic representative when it qualifies.
  const groups: OverlapGroup[] = categories.map(cat => {
    const members = ind.lines.filter(l => l.category === cat);
    const economic = largest(members);
    const supported = members.filter(l => l.evidenceStatus === 'supplied');
    const practical = economic.evidenceStatus === 'supplied' && economic.feasibility != null && practicalOf(economic) ? economic : null;
    return { groupId: groupOf(cat), category: cat, members: members.map(l => l.findingId),
      representatives: { economic: economic.findingId, evidenceSupported: supported.length ? largest(supported).findingId : null, practical: practical?.findingId ?? null } };
  });
  const repOf = (l: IndicativeLine) => groups.find(g => g.category === l.category)!.representatives;

  const out: ReconciledFinding[] = findings.map(f => {
    const l = lines.get(f.id);
    const gate = f.consultant?.evidenceGate ?? null;
    const evidence = { status: (l?.evidenceStatus ?? (gate?.status as any) ?? 'hypothesis') as ReconciledFinding['evidence']['status'],
      required: [...(gate?.required ?? [])], supplied: [...(gate?.supplied ?? [])], missing: [...(gate?.missing ?? [])], gateRecorded: !!gate };
    const level = l ? l.confidence : (f.consultant?.confidence ?? null);
    const evidenceLevel = f.consultant?.evidenceLevel ?? null;
    const confidence = { level, basis: evidenceLevel == null && !gate?.answerEvidence ? null : { evidenceLevel, answerEvidence: { ...(gate?.answerEvidence ?? {}) } } };
    if (!l) {
      const reason = (notSized.get(f.id) ?? 'enabler') as ExclusionReason;
      return { findingId: f.id, sized: false, overlapGroup: null, representative: null,
        inclusion: { economic: false, evidenceSupported: false, practical: false }, exclusions: { economic: reason, evidenceSupported: reason, practical: reason },
        base: null, range: null, practicalRange: null, feasibility: null, evidence, confidence };
    }
    const reps = repOf(l);
    const inclusion = { economic: reps.economic === f.id, evidenceSupported: reps.evidenceSupported === f.id, practical: reps.practical === f.id };
    const exclusions: ReconciledFinding['exclusions'] = {};
    if (!inclusion.economic) exclusions.economic = 'overlap';
    if (!inclusion.evidenceSupported) exclusions.evidenceSupported = l.evidenceStatus !== 'supplied' ? 'evidence-not-supplied' : 'overlap';
    if (!inclusion.practical) exclusions.practical = !inclusion.economic ? 'not-economic-representative' : l.evidenceStatus !== 'supplied' ? 'evidence-not-supplied' : 'not-rated';
    return { findingId: f.id, sized: true, overlapGroup: groupOf(l.category), representative: reps.economic, inclusion, exclusions,
      base: { kind: l.baseKind ?? 'category', share: l.baseShare, low: l.baseLow, high: l.baseHigh, recordedSpend: l.recordedSpend ?? null, ownedShare: l.ownedShare ?? 1 },
      range: rangeOf(l), practicalRange: practicalOf(l), feasibility: l.feasibility, evidence, confidence };
  });

  // Each total is added up from its own contributors, never from another total.
  const pick = (t: TotalName) => out.filter(f => f.inclusion[t]);
  const totals: Reconciliation['totals'] = {
    economic: addUp(pick('economic').map(f => f.findingId), pick('economic').map(f => f.range!), money),
    evidenceSupported: addUp(pick('evidenceSupported').map(f => f.findingId), pick('evidenceSupported').map(f => f.range!), money),
    practical: addUp(pick('practical').map(f => f.findingId), pick('practical').map(f => f.practicalRange!), money)
  };
  return { schema: RECONCILIATION_SCHEMA, currency: ind.currency, findings: out, groups, totals, coverage: { ...ind.practicalCoverage } };
}

const SHARE_TOLERANCE = 1e-9;
const sameShare = (a: number, b: number) => Math.abs(a - b) <= SHARE_TOLERANCE * Math.max(1, Math.abs(a), Math.abs(b));

/**
 * Every invariant the reconciliation must hold, against the indicative result it came from. `confidenceMap` maps an evidence
 * level to the confidence it gives (consultant-inputs.json `evidence.confidence`, as stored with the calculation).
 */
export function verifyReconciliation(rec: Reconciliation, ind: IndicativeResult, findings: ReconcilableFinding[], confidenceMap: Record<string, string>): ReconciliationViolation[] {
  const v: ReconciliationViolation[] = [];
  const raised = findings.map(f => f.id);
  const byId = new Map(rec.findings.map(f => [f.findingId, f]));
  // 1. Identity: every raised finding once, and nothing the sizing holds for a finding that was not raised, or held twice.
  if (new Set(raised).size !== raised.length) v.push({ code: 'duplicate_finding', detail: 'a finding is raised more than once' });
  if (rec.findings.length !== new Set(rec.findings.map(f => f.findingId)).size) v.push({ code: 'duplicate_finding', detail: 'a finding is reconciled more than once' });
  for (const id of raised) if (!byId.has(id)) v.push({ code: 'finding_missing', findingId: id, detail: 'a raised finding is not reconciled' });
  const lineIds = ind.lines.map(l => l.findingId), notSizedIds = ind.notSized.map(n => n.findingId);
  for (const id of [...lineIds, ...notSizedIds]) if (!raised.includes(id)) v.push({ code: 'unknown_finding', findingId: id, detail: 'the sizing holds a finding that was not raised' });
  for (const id of lineIds) {
    if (lineIds.filter(x => x === id).length > 1) v.push({ code: 'duplicate_finding', findingId: id, detail: 'the sizing gives a finding two ranges' });
    if (notSizedIds.includes(id)) v.push({ code: 'sized_and_not_sized', findingId: id, detail: 'the sizing both sizes and excludes a finding' });
  }

  // 2. Overlap groups: one per sized category; each representative is a sized member of its group, and each member names it.
  for (const g of rec.groups) {
    const members = ind.lines.filter(l => groupOf(l.category) === g.groupId).map(l => l.findingId);
    if (!members.length) v.push({ code: 'empty_group', detail: `${g.groupId} has no sized finding` });
    for (const t of TOTALS) {
      const r = g.representatives[t];
      if (t === 'economic' && r == null) v.push({ code: 'missing_representative', total: t, detail: `${g.groupId} has no representative` });
      if (r != null && !members.includes(r)) v.push({ code: 'missing_representative', findingId: r, total: t, detail: `${g.groupId}'s representative is not a sized member of it` });
      const inIt = rec.findings.filter(f => f.overlapGroup === g.groupId && f.inclusion[t]).map(f => f.findingId);
      if (inIt.length > 1) v.push({ code: 'double_counted', total: t, detail: `${g.groupId} is counted ${inIt.length} times` });
      if (inIt.length !== (r == null ? 0 : 1) || (r != null && inIt[0] !== r)) v.push({ code: 'representative_mismatch', total: t, detail: `${g.groupId}: the findings counted do not match its representative` });
    }
    for (const id of g.members) { const f = byId.get(id); if (f && f.representative !== g.representatives.economic) v.push({ code: 'representative_mismatch', findingId: id, total: 'economic', detail: 'a member names another representative' }); }
  }
  for (const f of rec.findings) if (f.sized && !rec.groups.some(g => g.groupId === f.overlapGroup)) v.push({ code: 'missing_representative', findingId: f.findingId, detail: 'a sized finding is in no overlap group' });
  // The economic flag the sizing set ("counted") and the reconciliation's economic inclusion agree.
  for (const l of ind.lines) if (byId.get(l.findingId) && byId.get(l.findingId)!.inclusion.economic !== l.counted) v.push({ code: 'counted_mismatch', findingId: l.findingId, total: 'economic', detail: 'the sizing and the reconciliation disagree on whether the finding is counted' });

  // 3. Inclusion and exclusion: an explicit reason for each total a finding is not in, none for one it is in; the rules of each total.
  for (const f of rec.findings) {
    for (const t of TOTALS) {
      if (f.inclusion[t] && f.exclusions[t]) v.push({ code: 'excluded_and_included', findingId: f.findingId, total: t, detail: 'a counted finding has an exclusion reason' });
      if (!f.inclusion[t] && !f.exclusions[t]) v.push({ code: 'exclusion_reason_missing', findingId: f.findingId, total: t, detail: 'a finding not counted has no reason' });
    }
    if (!f.sized && TOTALS.some(t => f.inclusion[t])) v.push({ code: 'unsized_counted', findingId: f.findingId, detail: 'a finding without a range is counted' });
    if (f.inclusion.evidenceSupported && f.evidence.status !== 'supplied') v.push({ code: 'evidence_not_supplied', findingId: f.findingId, total: 'evidenceSupported', detail: 'a finding without its evidence supplied is in the evidence-supported total' });
    if (f.evidence.status === 'supplied' && (!f.evidence.gateRecorded || !f.evidence.required.length || f.evidence.missing.length || !f.evidence.required.every(x => f.evidence.supplied.includes(x)))) {
      v.push({ code: 'evidence_basis_missing', findingId: f.findingId, detail: 'evidence is marked supplied without a recorded gate showing every named item supplied' });
    }
    if (f.inclusion.practical && (!f.inclusion.economic || f.evidence.status !== 'supplied' || f.feasibility == null || !f.practicalRange)) {
      v.push({ code: 'practical_not_eligible', findingId: f.findingId, total: 'practical', detail: 'the practical total holds a finding that is not a rated, evidence-supplied economic representative' });
    }
    // 4. Confidence: a level only with the evidence it rests on, and the level that evidence gives.
    if (f.confidence.level != null) {
      const lvl = f.confidence.basis?.evidenceLevel;
      if (lvl == null) v.push({ code: 'confidence_without_evidence', findingId: f.findingId, detail: 'a confidence level is given with no evidence level behind it' });
      else if (confidenceMap[lvl] !== f.confidence.level) v.push({ code: 'confidence_mismatch', findingId: f.findingId, detail: `evidence level ${lvl} gives ${confidenceMap[lvl] ?? 'no'} confidence, not ${f.confidence.level}` });
    }
  }

  // 5. Totals: each re-added from its own contributors, and equal to the total the sizing stored.
  const money = !!ind.spend;
  const stored: Record<TotalName, IndicativeResult['total']> = { economic: ind.total, evidenceSupported: ind.supportedTotal, practical: ind.practicalTotal };
  for (const t of TOTALS) {
    const tot = rec.totals[t], ids = rec.findings.filter(f => f.inclusion[t]).map(f => f.findingId);
    const ranges = ids.map(id => (t === 'practical' ? byId.get(id)!.practicalRange : byId.get(id)!.range)).filter((r): r is ReconciledRange => !!r);
    const again = addUp(ids, ranges, money);
    if ((tot == null) !== (again == null)) { v.push({ code: 'total_mismatch', total: t, detail: 'the total is present without contributors, or missing with them' }); continue; }
    if ((stored[t] == null) !== (tot == null)) { v.push({ code: 'total_mismatch', total: t, detail: 'the reconciled total and the stored total disagree on whether there is one' }); continue; }
    if (!tot || !again) continue;
    if (tot.findingIds.join() !== ids.join()) v.push({ code: 'total_mismatch', total: t, detail: 'the total names other findings than those counted' });
    for (const [label, a, b] of [['shareLow', tot.shareLow, again.shareLow], ['shareHigh', tot.shareHigh, again.shareHigh], ['shareLow (stored)', tot.shareLow, stored[t]!.shareLow], ['shareHigh (stored)', tot.shareHigh, stored[t]!.shareHigh]] as const) {
      if (!sameShare(a, b)) v.push({ code: 'total_mismatch', total: t, detail: `${label}: ${a} is not ${b}` });
    }
    for (const [label, a, b] of [['low', tot.low, again.low], ['high', tot.high, again.high], ['low (stored)', tot.low, stored[t]!.low], ['high (stored)', tot.high, stored[t]!.high]] as const) {
      if (a !== b) v.push({ code: 'total_mismatch', total: t, detail: `${label}: ${a} is not ${b}` });
    }
  }
  // The practical total takes only economic representatives, so it can never exceed the economic total.
  const e = rec.totals.economic, p = rec.totals.practical;
  if (p && (!e || p.shareHigh > e.shareHigh * (1 + SHARE_TOLERANCE) || (p.high != null && e.high != null && p.high > e.high))) v.push({ code: 'practical_exceeds_economic', total: 'practical', detail: 'the practical total is above the economic total' });
  // Coverage counts follow from the economic representatives.
  const counted = rec.findings.filter(f => f.inclusion.economic);
  const cov = rec.coverage;
  const want = { counted: counted.length, evidenceSupplied: counted.filter(f => f.evidence.status === 'supplied').length, rated: counted.filter(f => f.feasibility != null).length, eligible: counted.filter(f => f.inclusion.practical).length };
  if (cov.counted !== want.counted || cov.evidenceSupplied !== want.evidenceSupplied || cov.rated !== want.rated || cov.eligible !== want.eligible || cov.complete !== (want.counted > 0 && want.eligible === want.counted)) {
    v.push({ code: 'coverage_mismatch', total: 'practical', detail: `coverage ${JSON.stringify(cov)} does not follow from the counted findings ${JSON.stringify(want)}` });
  }
  return v;
}

/** The reconciliation of an indicative result, checked. Throws ReconciliationError on any violation: nothing is issued from it. */
export function reconciledFor(ind: IndicativeResult, findings: ReconcilableFinding[], confidenceMap: Record<string, string>): Reconciliation {
  const rec = reconcile(ind, findings);
  const violations = verifyReconciliation(rec, ind, findings, confidenceMap);
  if (violations.length) throw new ReconciliationError(violations);
  return rec;
}
