/**
 * Cost IQ business case per lever (production plan 4.7; product-grade plan E1), rebuilt on engine 11.5.0 on 29 Dec 2026 with
 * the product owner's decisions of that day:
 * - every sized lever gets a case: a counted finding (economic total) with an amount, which from engine 10.8.0 (B-1) needs the
 *   exact annual spend in scope. Each line carries its evidence status and confidence. The case totals add up only the levers
 *   in the evidence-supported total, so no hypothesis enters a net figure;
 * - phasing and running cost follow A-09, the rule the measured licence lever uses, read from that lever (LEV-11) so there is
 *   one source: year one earns a quarter of the run rate, years two and three all of it, and a fifth of the one-off cost
 *   recurs each year. An LTM heuristic, confidence Low;
 * - the one-off cost is the effort of the first recommended step that addresses the finding (the delivery library's
 *   workstreams, in FTE-weeks), at the client's own cost of one FTE-month. An advisory step is costed as itself: the cost of the
 *   change it recommends is agreed once the saving is measured. A step serving several levers is costed once, on the first.
 *
 * Without the client's own rate, or with a rate in another currency, no cost, payback or net is computed: only the effort.
 * LTM never assumes a salary. It is computed when a calculation is recorded and stored with it (calculation.ts), so an
 * issued report never changes.
 */
import levers from './non-cloud-levers.json' with { type: 'json' };
import type { IndicativeResult } from './indicative';
import type { Reconciliation } from './reconciliation';

export const BUSINESS_CASE_SCHEMA = 'cost-iq-business-case/1';
const A09 = (levers.levers as any[]).find(l => l.id === 'LEV-11');
/** A-09, from the measured licence lever. */
export const YEAR_ONE_SHARE: number = A09.ramp.year1ShareWithoutRenewalData;
export const YEAR_TWO_SHARE: number = A09.ramp.year2Share;
export const YEAR_THREE_SHARE: number = A09.ramp.year3Share;
export const RUNNING_SHARE: number = A09.ongoingShareOfOneOff;
export const WEEKS_PER_MONTH = 52 / 12;

export interface CaseStep { recommendationId: string; offeringType: 'advisory' | 'implementation' | 'transformation'; effortFteWeeks: [number, number] }
export interface CaseLine {
  findingId: string;
  evidenceStatus: 'hypothesis' | 'partial' | 'supplied';
  confidence: string | null;
  /** True when the lever is in the evidence-supported total, so it enters the case totals. */
  inTotal: boolean;
  recommendationId: string | null;
  offeringType: CaseStep['offeringType'] | null;
  /** The finding whose line costs the step, when an earlier line already did. */
  sharedWith: string | null;
  effortFteWeeks: [number, number] | null;
  /** Annual run-rate saving, as the indicative range. */
  runLow: number; runHigh: number;
  /** In the client's currency, from the client's rate; null without it, or with no step. */
  oneOffLow: number | null; oneOffHigh: number | null;
  /** Month the saving first covers the one-off and running cost: best case (high saving, low cost) and worst; null if not within 36 months or not computable. */
  paybackBest: number | null; paybackWorst: number | null;
  /** Net over three years: low (low saving, high cost) and high (high saving, low cost). */
  net3Low: number | null; net3High: number | null;
}
export interface BusinessCase {
  schema: typeof BUSINESS_CASE_SCHEMA;
  currency: string;
  /** True when the client's own rate, in this currency, costed the steps. */
  rated: boolean;
  /** Why it is not rated, in words; null when rated. */
  notRated: string | null;
  ratePerFteMonth: number | null;
  phasing: { yearOne: number; yearTwo: number; yearThree: number; running: number };
  lines: CaseLine[];
  /** Over the levers in the evidence-supported total only; null when none, or a figure is not computable. */
  total: { findingIds: string[]; runLow: number | null; runHigh: number | null; oneOffLow: number | null; oneOffHigh: number | null; net3Low: number | null; net3High: number | null };
}

const earned = (run: number) => run * (YEAR_ONE_SHARE + YEAR_TWO_SHARE + YEAR_THREE_SHARE);
const net3 = (run: number, oneOff: number) => Math.round(earned(run) - oneOff - 3 * RUNNING_SHARE * oneOff);
/** The first month in which the saving earned so far covers the one-off cost and the running cost so far; null beyond 36. */
export function payback(run: number, oneOff: number): number | null {
  if (!(run > 0)) return null;
  let got = 0, cost = oneOff;
  for (let m = 1; m <= 36; m++) {
    got += (run / 12) * (m <= 12 ? YEAR_ONE_SHARE : m <= 24 ? YEAR_TWO_SHARE : YEAR_THREE_SHARE);
    if (m % 12 === 1) cost += RUNNING_SHARE * oneOff;
    if (got >= cost) return m;
  }
  return null;
}

/**
 * `stepFor` gives the first recommended step addressing a finding, or null. `rate` is the client's own cost of one FTE-month
 * and its currency, as recorded with the measured figures, or null.
 */
export function evaluateBusinessCase(ind: IndicativeResult, rec: Reconciliation, stepFor: (findingId: string) => CaseStep | null,
  rate: { perFteMonth: number; currency: string } | null | undefined): BusinessCase {
  const validRate = !!rate && Number.isFinite(rate.perFteMonth) && rate.perFteMonth > 0;
  const rated = validRate && rate!.currency === ind.currency;
  const notRated = rated ? null : !validRate
    ? 'The client\'s own cost of one FTE-month is not recorded; LTM does not assume a salary.'
    : `The client's cost of one FTE-month is recorded in ${rate!.currency}, and the ranges are in ${ind.currency}; no exchange rate is assumed.`;
  const weekly = rated ? rate!.perFteMonth / WEEKS_PER_MONTH : 0;
  const costed = new Map<string, string>();
  const byId = new Map(rec.findings.map(f => [f.findingId, f]));
  const lines: CaseLine[] = ind.lines
    .filter(l => l.low != null && l.high != null && byId.get(l.findingId)?.inclusion.economic)
    .sort((a, b) => (b.high! - a.high!) || a.findingId.localeCompare(b.findingId))
    .map(l => {
      const p = stepFor(l.findingId);
      const shared = p ? costed.get(p.recommendationId) ?? null : null;
      if (p && !shared) costed.set(p.recommendationId, l.findingId);
      const effort = p && !shared ? p.effortFteWeeks : null;
      // A shared step costs nothing on this line: it was costed on the first.
      const oneOffLow = rated && p ? (effort ? Math.round(effort[0] * weekly) : 0) : null;
      const oneOffHigh = rated && p ? (effort ? Math.round(effort[1] * weekly) : 0) : null;
      const ok = oneOffLow != null && oneOffHigh != null;
      return {
        findingId: l.findingId, evidenceStatus: l.evidenceStatus, confidence: l.confidence, inTotal: !!byId.get(l.findingId)?.inclusion.evidenceSupported,
        recommendationId: p?.recommendationId ?? null, offeringType: p?.offeringType ?? null, sharedWith: shared, effortFteWeeks: effort,
        runLow: l.low!, runHigh: l.high!, oneOffLow, oneOffHigh,
        paybackBest: ok ? payback(l.high!, oneOffLow!) : null, paybackWorst: ok ? payback(l.low!, oneOffHigh!) : null,
        net3Low: ok ? net3(l.low!, oneOffHigh!) : null, net3High: ok ? net3(l.high!, oneOffLow!) : null
      };
    });
  const counted = lines.filter(l => l.inTotal);
  const sum = (k: 'runLow' | 'runHigh' | 'oneOffLow' | 'oneOffHigh' | 'net3Low' | 'net3High') =>
    counted.length && counted.every(x => x[k] != null) ? counted.reduce((t, x) => t + (x[k] as number), 0) : null;
  return {
    schema: BUSINESS_CASE_SCHEMA, currency: ind.currency, rated, notRated, ratePerFteMonth: rated ? rate!.perFteMonth : null,
    phasing: { yearOne: YEAR_ONE_SHARE, yearTwo: YEAR_TWO_SHARE, yearThree: YEAR_THREE_SHARE, running: RUNNING_SHARE },
    lines,
    total: { findingIds: counted.map(l => l.findingId), runLow: sum('runLow'), runHigh: sum('runHigh'), oneOffLow: sum('oneOffLow'), oneOffHigh: sum('oneOffHigh'), net3Low: sum('net3Low'), net3High: sum('net3High') }
  };
}

/** The traced fields: case.lines[F-009].oneOffLow and so on, and case.total.*. */
export function businessCaseFigures(b: BusinessCase): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of b.lines) for (const k of ['runLow', 'runHigh', 'oneOffLow', 'oneOffHigh', 'paybackBest', 'paybackWorst', 'net3Low', 'net3High'] as const) if (l[k] != null) m.set(`case.lines[${l.findingId}].${k}`, l[k] as number);
  for (const [k, v] of Object.entries(b.total)) if (typeof v === 'number') m.set(`case.total.${k}`, v);
  if (b.ratePerFteMonth != null) m.set('case.ratePerFteMonth', b.ratePerFteMonth);
  return m;
}
