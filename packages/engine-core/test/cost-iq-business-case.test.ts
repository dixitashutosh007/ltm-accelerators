/**
 * E1, the business case per lever (engine 11.6.0, owner decisions of 29 Dec 2026): every sized lever, labelled by its evidence;
 * totals over the evidence-supported levers only; phasing A-09 read from the measured licence lever; an advisory step costed as
 * itself, and a step serving several levers costed once. Computed with the calculation and stored, never at report time.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { appendCalculation, buildCalculation, calculationFor, reportInputFromCalculation, type CalculationRecord } from '../src/accelerators/cost-iq/calculation';
import { costIqBrief, costIqReport } from '../src/accelerators/cost-iq/report';
import { evaluateBusinessCase, payback, RUNNING_SHARE, WEEKS_PER_MONTH, YEAR_ONE_SHARE, YEAR_THREE_SHARE, YEAR_TWO_SHARE } from '../src/accelerators/cost-iq/business-case';
import { checkCostIqReport } from '../src/report-checks/accelerators';
import { walkSegments, type ReportDocument } from '../src/report/model';

const require = createRequire(import.meta.url);
const adapter = require('../src/accelerators/cost-iq/evaluate.cjs');
const release = require('../src/accelerators/cost-iq/release.cjs');
const LEVERS = require('../src/accelerators/cost-iq/non-cloud-levers.json');
const RECORDS: Record<string, CalculationRecord> = JSON.parse(readFileSync(join(__dirname, 'fixtures/cost-iq-historical/calculations-engine-10.7.0.json'), 'utf8')).records;
const opts = { client: 'Example Client', preparedBy: 'LTM consultant', dataProvidedBy: 'Example Client' };
const check = release.validateRelease();
const ctx = { revision: 1, previousRevision: null, basis: 'completion' as const, reason: 'completed' as const, createdAt: '2026-12-29T12:00:00Z', createdBy: 'consultant@example.com', release: check.release, versions: check.versions };

/** The exact-spend record, completed again by this build with the given lever evidence. */
function completed(evidence: Record<string, unknown> | null) {
  const { calculationsJson: _old, ...rest } = RECORDS['exact-spend-data-platform'] as any;
  const base = JSON.parse(rest.leverEvidenceJson);
  const record = { ...rest, leverEvidenceJson: JSON.stringify({ ...base, ...evidence }) };
  const appended = appendCalculation({ calculationsJson: null }, buildCalculation(record, ctx));
  if (!appended.ok) throw new Error(appended.error);
  const full = { ...record, calculationsJson: appended.calculationsJson };
  const found = calculationFor(full);
  if (!found.ok) throw new Error(found.detail);
  const answers = JSON.parse(full.answersJson), selectedAreas = JSON.parse(full.selectedAreasJson);
  const input = reportInputFromCalculation(full, found.calc, { scope: adapter.scopeCounts({ answers, scope: { selectedAreas } }), assessmentDate: '2026-12-29' });
  return { calc: found.calc, input };
}
const text = (doc: ReportDocument) => { const out: string[] = []; walkSegments(doc, s => out.push(typeof s === 'string' ? s : s.text)); return out.join('').replace(/\s+/g, ' '); };
const traced = (doc: ReportDocument) => { const m = new Map<string, number>(); walkSegments(doc, s => { if (typeof s !== 'string' && s.trace) m.set(s.trace.field, s.trace.value); }); return m; };

/** A minimal indicative result and reconciliation for the pure function. */
const line = (id: string, low: number | null, high: number | null, status: 'hypothesis' | 'supplied') => ({ findingId: id, low, high, evidenceStatus: status, confidence: 'Low', lever: id });
const rec = (rows: Array<[string, boolean, boolean]>) => ({ findings: rows.map(([findingId, economic, evidenceSupported]) => ({ findingId, inclusion: { economic, evidenceSupported, practical: false } })) }) as any;
const ind = (lines: any[]) => ({ currency: 'GBP', lines }) as any;

describe('E1: the business case per lever', () => {
  it('phases as A-09, read from the measured licence lever, so there is one source', () => {
    const l = LEVERS.levers.find((x: any) => x.id === 'LEV-11');
    expect([YEAR_ONE_SHARE, YEAR_TWO_SHARE, YEAR_THREE_SHARE, RUNNING_SHARE]).toEqual([l.ramp.year1ShareWithoutRenewalData, l.ramp.year2Share, l.ramp.year3Share, l.ongoingShareOfOneOff]);
    expect([YEAR_ONE_SHARE, YEAR_TWO_SHARE, YEAR_THREE_SHARE, RUNNING_SHARE]).toEqual([0.25, 1, 1, 0.2]);
  });

  it('costs the step at the client\'s rate: one-off cost, payback and net over three years', () => {
    const step = { recommendationId: 'R-001', offeringType: 'advisory' as const, effortFteWeeks: [4, 8] as [number, number] };
    const b = evaluateBusinessCase(ind([line('F-001', 100_000, 300_000, 'supplied')]), rec([['F-001', true, true]]), () => step, { perFteMonth: 13_000, currency: 'GBP' });
    const weekly = 13_000 / WEEKS_PER_MONTH, l = b.lines[0];
    expect(b.rated).toBe(true);
    expect([l.oneOffLow, l.oneOffHigh]).toEqual([Math.round(4 * weekly), Math.round(8 * weekly)]);
    // Net: run × (0.25 + 1 + 1) less the one-off cost and three years of a fifth of it.
    expect(l.net3High).toBe(Math.round(300_000 * 2.25 - l.oneOffLow! * 1.6));
    expect(l.net3Low).toBe(Math.round(100_000 * 2.25 - l.oneOffHigh! * 1.6));
    expect([l.paybackBest, l.paybackWorst]).toEqual([payback(300_000, l.oneOffLow!), payback(100_000, l.oneOffHigh!)]);
    expect(b.total).toMatchObject({ findingIds: ['F-001'], runLow: 100_000, runHigh: 300_000, net3Low: l.net3Low, net3High: l.net3High });
  });

  it('payback counts year one at a quarter of the run rate and the running cost each year; none beyond three years', () => {
    expect(payback(120_000, 0)).toBe(1);
    // 10,000 a month at a quarter is 2,500: 10,000 one-off plus 2,000 running is covered in month 5.
    expect(payback(120_000, 10_000)).toBe(5);
    expect(payback(1_000, 1_000_000)).toBeNull();
    expect(payback(0, 1)).toBeNull();
  });

  it('shows every sized lever but totals only the evidence-supported ones; a lever without an amount or not counted is left out', () => {
    const b = evaluateBusinessCase(ind([line('F-001', 100, 200, 'supplied'), line('F-002', 300, 600, 'hypothesis'), line('F-003', null, null, 'supplied'), line('F-004', 50, 90, 'supplied')]),
      rec([['F-001', true, true], ['F-002', true, false], ['F-003', true, true], ['F-004', false, false]]), () => null, null);
    expect(b.lines.map(l => [l.findingId, l.inTotal])).toEqual([['F-002', false], ['F-001', true]]);
    expect(b.total).toMatchObject({ findingIds: ['F-001'], runLow: 100, runHigh: 200 });
  });

  it('costs a step shared by several levers once, on the larger lever', () => {
    const step = { recommendationId: 'R-007', offeringType: 'implementation' as const, effortFteWeeks: [2, 4] as [number, number] };
    const b = evaluateBusinessCase(ind([line('F-001', 100, 200, 'supplied'), line('F-002', 300, 600, 'supplied')]), rec([['F-001', true, true], ['F-002', true, true]]), () => step, { perFteMonth: 10_000, currency: 'GBP' });
    expect(b.lines.map(l => [l.findingId, l.sharedWith, l.oneOffHigh! > 0])).toEqual([['F-002', null, true], ['F-001', 'F-002', false]]);
  });

  it('without the client\'s own rate, or with one in another currency, shows effort only and says why', () => {
    const step = () => ({ recommendationId: 'R-001', offeringType: 'advisory' as const, effortFteWeeks: [4, 8] as [number, number] });
    const none = evaluateBusinessCase(ind([line('F-001', 100, 200, 'supplied')]), rec([['F-001', true, true]]), step, null);
    const usd = evaluateBusinessCase(ind([line('F-001', 100, 200, 'supplied')]), rec([['F-001', true, true]]), step, { perFteMonth: 10_000, currency: 'USD' });
    for (const b of [none, usd]) {
      expect(b.rated).toBe(false);
      expect(b.lines[0]).toMatchObject({ effortFteWeeks: [4, 8], oneOffLow: null, net3Low: null, paybackBest: null });
      expect(b.total.net3Low).toBeNull();
    }
    expect(none.notRated).toContain('does not assume a salary');
    expect(usd.notRated).toContain('no exchange rate is assumed');
  });

  it('is computed with the calculation and stored; the full report shows it, every figure traced, and the report checks pass', () => {
    const { calc, input } = completed({ internalRatePerFteMonth: 12_000 });
    const b = calc.calculation.businessCase!;
    expect(b.rated).toBe(true);
    expect(b.lines.length).toBeGreaterThan(0);
    for (const l of b.lines) expect(l.runLow).toBeLessThanOrEqual(l.runHigh);
    // Its totals are a subset of the evidence-supported total.
    const supported = input.calculation!.indicative.supportedTotal;
    if (b.total.runHigh != null) expect(b.total.runHigh).toBeLessThanOrEqual(supported!.high!);
    const doc = costIqReport(input, { ...opts, view: 'consultant' });
    expect(text(doc)).toContain('Business case by lever');
    const t = traced(doc);
    expect(t.get('case.ratePerFteMonth')).toBe(12_000);
    for (const l of b.lines) if (l.net3High != null) expect(t.get(`case.lines[${l.findingId}].net3High`)).toBe(l.net3High);
    for (const view of ['client', 'consultant'] as const) expect(checkCostIqReport(costIqReport(input, { ...opts, view }), input, view, '2026-12-29').failures, view).toEqual([]);
    expect(checkCostIqReport(costIqBrief(input, opts), input, 'client', '2026-12-29', 'brief').failures).toEqual([]);
    // Not in the two-page brief.
    expect(text(costIqBrief(input, opts))).not.toContain('Business case by lever');
  });

  it('without a rate the report shows the effort and why there is no cost; a calculation made before E1 shows no business case', () => {
    const { input } = completed(null);
    const doc = text(costIqReport(input, { ...opts, view: 'consultant' }));
    expect(doc).toContain('Business case by lever');
    expect(doc).toContain('LTM does not assume a salary');
    const old = { ...input, calculation: { ...input.calculation!, businessCase: null } };
    expect(text(costIqReport(old, { ...opts, view: 'consultant' }))).not.toContain('Business case by lever');
  });
});
