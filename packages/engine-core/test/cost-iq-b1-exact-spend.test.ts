/**
 * WP2 B-1 (owner decision of 13 Dec 2026, engine 10.8.0): a new calculation shows an indicative amount only when the exact
 * annual technology spend in scope is recorded. With only a spend band every range is a share of spend, F-033 on recorded
 * data-platform spend included. Historical calculations keep the amounts and wording they were issued with; a new revision
 * follows B-1. Measured licence savings and the FinOps IQ cloud line are not changed.
 *
 * "Before" is the fixture main made at bc66c26 (engine 10.7.0, before B-1): the same answers, calculated then. "Now" is the
 * same record calculated by this build, as a completion or a new revision would be.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { appendCalculation, buildCalculation, calculationFor, reportInputFromCalculation, type CalculationRecord, type CostIqCalculation } from '../src/accelerators/cost-iq/calculation';
import { b1WordingFor, b2WordingFor, costIqBacklog, costIqBrief, costIqReport, indicativeFor, sizingFor, type CostIqReportInput } from '../src/accelerators/cost-iq/report';
import { verifyReconciliation } from '../src/accelerators/cost-iq/reconciliation';
import type { IndicativeResult } from '../src/accelerators/cost-iq/indicative';
import { checkCostIqReport } from '../src/report-checks/accelerators';
import { walkSegments, type ReportDocument } from '../src/report/model';

const require = createRequire(import.meta.url);
const adapter = require('../src/accelerators/cost-iq/evaluate.cjs');
const release = require('../src/accelerators/cost-iq/release.cjs');
const INPUTS = require('../src/accelerators/cost-iq/consultant-inputs.json');
const DIR = join(__dirname, 'fixtures/cost-iq-historical');
const BEFORE: Record<string, CalculationRecord> = JSON.parse(readFileSync(join(DIR, 'calculations-engine-10.7.0.json'), 'utf8')).records;
const HASHES: Record<string, Record<string, string>> = JSON.parse(readFileSync(join(DIR, 'outputs-engine-10.7.0.sha256.json'), 'utf8')).outputs;
const opts = { client: 'Example Client', preparedBy: 'LTM consultant', dataProvidedBy: 'Example Client' };
const check = release.validateRelease();
const ctx = (over: Record<string, unknown> = {}) => ({ revision: 1, previousRevision: null, basis: 'completion', reason: 'completed', createdAt: '2026-12-13T12:00:00Z', createdBy: 'consultant@example.com', release: check.release, versions: check.versions, ...over } as any);

const calcOf = (record: CalculationRecord, revision?: number): CostIqCalculation => {
  const found = calculationFor(record, revision);
  if (!found.ok) throw new Error(found.detail);
  return found.calc;
};
const inputOf = (record: CalculationRecord, revision?: number): CostIqReportInput => {
  const answers = JSON.parse(record.answersJson), selectedAreas = JSON.parse(record.selectedAreasJson);
  return reportInputFromCalculation(record, calcOf(record, revision), { scope: adapter.scopeCounts({ answers, scope: { selectedAreas } }), assessmentDate: String(record.completedAt).slice(0, 10) });
};
/** The same record, completed again by this build. */
const now = (record: CalculationRecord): CalculationRecord => {
  const { calculationsJson: _old, ...rest } = record as any;
  const appended = appendCalculation({ calculationsJson: null }, buildCalculation(rest, ctx()));
  if (!appended.ok) throw new Error(appended.error);
  return { ...rest, calculationsJson: appended.calculationsJson };
};
const indOf = (record: CalculationRecord) => calcOf(record).calculation.indicative as IndicativeResult;
const docs = (i: CostIqReportInput) => ({ client: costIqReport(i, { ...opts, view: 'client' }), consultant: costIqReport(i, { ...opts, view: 'consultant' }), brief: costIqBrief(i, opts) });
const text = (doc: ReportDocument) => { const out: string[] = []; walkSegments(doc, s => out.push(typeof s === 'string' ? s : s.text)); return out.join('').replace(/\s+/g, ' '); };
const traces = (doc: ReportDocument) => { const m = new Map<string, { value: number; unit: string }>(); walkSegments(doc, s => { if (typeof s !== 'string' && s.trace) m.set(s.trace.field, { value: s.trace.value, unit: s.trace.unit }); }); return m; };
/** Every amount of the indicative value a document shows. */
const indicativeAmounts = (doc: ReportDocument) => [...traces(doc)].filter(([f, t]) => f.startsWith('indicative.') && t.unit === 'currency').map(([f]) => f);
const amountsIn = (ind: IndicativeResult) => [
  ...ind.lines.flatMap(l => [l.low, l.high, l.baseLow, l.baseHigh, l.practicalLow, l.practicalHigh]),
  ...[ind.total, ind.supportedTotal, ind.practicalTotal].flatMap(t => (t ? [t.low, t.high] : []))
].filter(v => v != null);
const sharesOf = (ind: IndicativeResult) => ({
  lines: ind.lines.map(l => ({ id: l.findingId, kind: l.baseKind, counted: l.counted, baseShare: l.baseShare, shareLow: l.shareLow, shareHigh: l.shareHigh, rateLow: l.rateLow, rateHigh: l.rateHigh, practicalShareLow: l.practicalShareLow, practicalShareHigh: l.practicalShareHigh, evidence: l.evidenceStatus, feasibility: l.feasibility, owned: l.ownedShare, recorded: l.recordedSpend })),
  totals: [ind.total, ind.supportedTotal, ind.practicalTotal].map(t => t && { shareLow: t.shareLow, shareHigh: t.shareHigh }),
  notSized: ind.notSized, ownership: ind.ownership, coverage: ind.practicalCoverage, basis: ind.basis, spend: ind.spend, currency: ind.currency
});
const BAND_ONLY = ['band-only', 'overlap', 'measured-licence', 'finops-cloud-line'];
const EXACT = ['exact-spend', 'exact-spend-data-platform'];
const hash = (s: string) => createHash('sha256').update(s.replace(/report renderer \d+\.\d+\.\d+/g, 'report renderer X')).digest('hex');

describe('B-1: the version gate is read from the stored calculation', () => {
  it('10.8.0 and later get the B-1 wording; earlier, malformed or missing versions keep theirs; a draft has the current rule', () => {
    const at = (engineVersion: unknown) => b1WordingFor({ calculation: { versions: { engineVersion } } as any });
    expect([at('10.5.0'), at('10.7.0'), at('10.7.9'), at('9.99.99'), at(undefined), at(''), at('10.8'), at('x.y.z')]).toEqual([false, false, false, false, false, false, false, false]);
    expect([at('10.8.0'), at('10.8.1'), at('10.10.0'), at('11.0.0')]).toEqual([true, true, true, true]);
    expect(b1WordingFor({ calculation: undefined })).toBe(true);
    // B-2's gate reads the same way and is unchanged.
    expect([b2WordingFor({ calculation: { versions: { engineVersion: '10.7.0' } } as any }), b2WordingFor({ calculation: { versions: { engineVersion: '10.6.9' } } as any })]).toEqual([true, false]);
    // B-3 Part 1 moved the engine to 10.9.0 and methodology 8.0.0 to 10.10.0, neither changing any calculation; new
    // calculations still get the B-1 wording.
    // Methodology 9.0.0 (weighted scoring) moved it to 11.0.0, 9.1.0 (named scoring methods) to 11.1.0, step 4 (bank archive) to 11.2.0, 9.3.0 (Fulcrum's spend-weighting bounds) to 11.3.0, 9.4.0 (Meridians) to 11.4.0, 9.5.0 (method choice) to 11.5.0, and the shared report model's 'maturity' unit (Well-Architected IQ) to 11.5.1; the B-1 money rule is unchanged.
    expect(release.ENGINE_VERSION).toBe('11.5.1');
    for (const name of Object.keys(BEFORE)) expect(calcOf(now(BEFORE[name])).versions.engineVersion).toBe('11.5.1');
    expect(at(release.ENGINE_VERSION)).toBe(true);
  });
});

describe('B-1: a band alone gives percentages only', () => {
  it('band-only calculations carry no indicative amount in any line or total, F-033 included, and the same shares as before', () => {
    for (const name of BAND_ONLY) {
      const before = indOf(BEFORE[name]), after = indOf(now(BEFORE[name]));
      expect(amountsIn(before).length, `${name} had amounts before B-1`).toBeGreaterThan(0);
      expect(amountsIn(after), name).toEqual([]);
      expect(after.total!.shareHigh, name).toBeGreaterThan(0);
      // Shares, rates, counted findings, evidence, feasibility, ownership and coverage are what they were.
      expect(sharesOf(after), name).toEqual(sharesOf(before));
      expect(after.basis.spend, name).toBe('band');
    }
  });

  it('F-033 on recorded data-platform spend without the exact spend: shares only, with its base recorded', () => {
    const before = indOf(BEFORE['finops-cloud-line']).lines.find(l => l.findingId === 'F-033')!;
    const after = indOf(now(BEFORE['finops-cloud-line'])).lines.find(l => l.findingId === 'F-033')!;
    expect(before).toMatchObject({ low: 68_000, high: 96_000, baseLow: 800_000 });
    expect(after).toMatchObject({ baseKind: 'recorded', recordedSpend: 2_000_000, ownedShare: 0.4, low: null, high: null, baseLow: null, baseHigh: null, practicalLow: null, practicalHigh: null });
    expect([after.shareLow, after.shareHigh, after.baseShare]).toEqual([before.shareLow, before.shareHigh, before.baseShare]);
    const i = inputOf(now(BEFORE['finops-cloud-line']));
    for (const [view, doc] of Object.entries(docs(i))) {
      expect(indicativeAmounts(doc), view).toEqual([]);
      expect(traces(doc).has('indicative.findings[F-033].shareHigh') || view === 'brief', view).toBe(true);
    }
    const t = text(docs(i).client);
    expect(t).toContain('Cost IQ sizes only the directly contracted part, 40% of it, because the rest is on the cloud bill FinOps IQ sizes. Without the exact annual technology spend in scope, it is set against the spend band and given as a share of spend in scope, with no amount.');
    expect(t).toContain('The range is in money only when the exact annual technology spend in scope is also recorded');
  });

  it('every output says why there is no amount, and none shows one: report, CIO brief and CSV', () => {
    for (const name of BAND_ONLY) {
      const i = inputOf(now(BEFORE[name]));
      expect(b1WordingFor(i)).toBe(true);
      const d = docs(i);
      for (const [view, doc] of Object.entries(d)) {
        expect(indicativeAmounts(doc), `${name} ${view}`).toEqual([]);
        // The lead says it in the report and the brief alike; the report's value section gives the reason in full.
        expect(text(doc), `${name} ${view}`).toContain('of spend in scope a year; an amount needs the exact spend.');
        if (view !== 'brief') expect(text(doc), `${name} ${view}`).toContain('No amount is shown, because only a spend band was given: an amount needs the exact annual technology spend in scope, recorded by the consultant.');
        expect(text(doc), `${name} ${view}`).not.toContain('No spend band');
      }
      expect(text(d.brief), name).toContain('Needs the exact spend');
      expect(text(d.brief), name).toContain('as shares of spend only');
      const full = text(d.client);
      for (const t of ['No amount: exact annual spend not recorded', 'A range is in money only when the consultant has recorded the exact annual technology spend in scope', 'Overlap, spend and timing', 'in money only when the exact annual technology spend in scope is recorded']) expect(full, `${name}: ${t}`).toContain(t);
      for (const t of ['Spend band used', 'applied to both ends of the spend band', 'Money is the share times both ends of the spend band', 'narrows every range in proportion']) expect(full, `${name}: ${t}`).not.toContain(t);
      for (const view of ['client', 'consultant'] as const) {
        const csv = costIqBacklog(i, view);
        for (const h of ['Indicative low a year', 'Indicative high a year', 'Indicative currency', 'Practical low a year', 'Practical high a year']) {
          const k = csv.header.indexOf(h);
          expect(k, h).toBeGreaterThan(0);
          expect(csv.rows.map(r => r[k]).filter(v => v !== ''), `${name} ${view} ${h}`).toEqual([]);
        }
      }
    }
  });

  it('a draft (no stored calculation) follows the same rule', () => {
    const r = BEFORE['band-only'];
    const answers = JSON.parse(r.answersJson), selectedAreas = JSON.parse(r.selectedAreasJson);
    const draft: CostIqReportInput = { result: JSON.parse(r.resultJson!), answers, selectedAreas, scope: adapter.scopeCounts({ answers, scope: { selectedAreas } }), assessmentDate: '2026-12-13', currency: 'GBP', finops: null };
    expect(amountsIn(indicativeFor(draft))).toEqual([]);
    expect(indicativeAmounts(costIqReport(draft, { ...opts, view: 'client' }))).toEqual([]);
  });
});

describe('B-1: exact spend gives amounts', () => {
  it('exact-spend calculations carry the amounts main calculated before B-1, F-033 on recorded spend included', () => {
    for (const name of EXACT) {
      const { libraryVersion: v0, ...before } = indOf(BEFORE[name]);
      const { libraryVersion: v1, ...after } = indOf(now(BEFORE[name]));
      expect([v0, v1]).toEqual(['1.2.0', '1.3.0']);
      expect(after, name).toEqual(before);
      expect(after.basis.spend).toBe('exact');
      expect(after.total!.low! > 0 && after.total!.high! > 0, name).toBe(true);
    }
    const f033 = indOf(now(BEFORE['exact-spend-data-platform'])).lines.find(l => l.findingId === 'F-033')!;
    expect(f033).toMatchObject({ low: 68_000, high: 96_000, baseLow: 800_000, practicalLow: 68_000, practicalHigh: 96_000 });
  });

  it('the report names the exact spend behind the amounts, and every amount is the one calculated before B-1', () => {
    for (const name of EXACT) {
      const old = docs(inputOf(BEFORE[name])), cur = docs(inputOf(now(BEFORE[name])));
      const t = text(cur.client);
      expect(t).toContain('Exact annual technology spend in scope used: GBP 30.0m, as recorded by the consultant.');
      expect(t).toContain('Each amount is the share times the exact spend.');
      expect(t).toContain('The indicative ranges are LTM planning estimates from the answers and the exact spend, for prioritising the work.');
      expect(text(cur.brief)).toContain('The indicative ranges are LTM planning estimates from the answers and the exact spend, for prioritising the work.');
      expect(t).not.toContain('Spend band used');
      for (const view of ['client', 'consultant', 'brief'] as const) {
        const a = traces(old[view]), b = traces(cur[view]);
        expect(indicativeAmounts(cur[view]).length, `${name} ${view}`).toBeGreaterThan(0);
        for (const f of indicativeAmounts(old[view])) if (f !== 'indicative.spend.high') expect(b.get(f)?.value, `${name} ${view} ${f}`).toBe(a.get(f)!.value);
      }
    }
  });
});

describe('B-1: historical calculations and revisions', () => {
  it('a calculation made before B-1 keeps its amounts and its wording when the report is regenerated', () => {
    const i = inputOf(BEFORE['band-only']);
    expect(b1WordingFor(i)).toBe(false);
    const d = docs(i), t = text(d.client);
    expect(indicativeAmounts(d.client)).toEqual(expect.arrayContaining(['indicative.total.low', 'indicative.total.high', 'indicative.spend.low', 'indicative.practical.low']));
    expect(traces(d.client).get('indicative.total.low')!.value).toBe(indOf(BEFORE['band-only']).total!.low);
    for (const s of ['Spend band used', 'applied to both ends of the spend band chosen', 'Money is the share times both ends of the spend band', 'A narrower band, or the exact spend, narrows every range in proportion.']) expect(t).toContain(s);
    expect(t).not.toContain('No amount is shown');
  });

  it('a new revision of a pre-B-1 assessment follows B-1, and the earlier revision still renders as issued', () => {
    for (const name of ['band-only', 'finops-cloud-line']) {
      const r = BEFORE[name];
      const { calculationsJson: _c, ...rest } = r as any;
      const next = appendCalculation(r, buildCalculation(rest, ctx({ revision: 2, previousRevision: 1, basis: 'revision', reason: 'recorded' })));
      if (!next.ok) throw new Error(next.error);
      const two: CalculationRecord = { ...r, calculationsJson: next.calculationsJson };
      expect([calcOf(two, 1).versions.engineVersion, calcOf(two).versions.engineVersion]).toEqual(['10.7.0', release.ENGINE_VERSION]);
      // Revision 1 is the calculation issued before B-1: the same amounts, and every output exactly as main rendered it.
      expect(calcOf(two, 1).calculation.indicative).toEqual(indOf(r));
      const first = inputOf(two, 1);
      const out = { reportClient: JSON.stringify(costIqReport(first, { ...opts, view: 'client' })), reportConsultant: JSON.stringify(costIqReport(first, { ...opts, view: 'consultant' })), brief: JSON.stringify(costIqBrief(first, opts)), csvClient: JSON.stringify(costIqBacklog(first, 'client')), csvConsultant: JSON.stringify(costIqBacklog(first, 'consultant')) };
      for (const [k, v] of Object.entries(out)) expect(hash(v), `${name} ${k}`).toBe(HASHES[name][k]);
      // Revision 2 follows B-1.
      expect(amountsIn(calcOf(two).calculation.indicative)).toEqual([]);
      expect(indicativeAmounts(costIqReport(inputOf(two), { ...opts, view: 'client' }))).toEqual([]);
    }
  });
});

describe('B-1: measured figures are not changed', () => {
  it('the measured licence lever and the FinOps IQ cloud line are what they were, and shown with the same figures', () => {
    for (const name of ['measured-licence', 'finops-cloud-line', 'exact-spend-data-platform']) {
      const before = calcOf(BEFORE[name]).calculation, after = calcOf(now(BEFORE[name])).calculation;
      expect(after.nonCloud, name).toEqual(before.nonCloud);
      expect(after.finops, name).toEqual(before.finops);
      const a = traces(costIqReport(inputOf(BEFORE[name]), { ...opts, view: 'consultant' })), b = traces(costIqReport(inputOf(now(BEFORE[name])), { ...opts, view: 'consultant' }));
      const measured = [...a.keys()].filter(f => !f.startsWith('indicative.') && a.get(f)!.unit === 'currency');
      expect(measured.length, name).toBeGreaterThan(0);
      for (const f of measured) expect(b.get(f)?.value, `${name} ${f}`).toBe(a.get(f)!.value);
    }
    expect(calcOf(BEFORE['measured-licence']).calculation.nonCloud!.status).toBe('quantified');
    expect(calcOf(BEFORE['finops-cloud-line']).calculation.finops!.status).toBe('quantified');
  });
});

describe('B-1: B-2 reconciliation with no amounts', () => {
  it('totals carry shares and null amounts, every finding\'s range has null amounts, and the invariants hold', () => {
    for (const name of BAND_ONLY) {
      const i = inputOf(now(BEFORE[name]));
      const { ind, rec } = sizingFor(i);
      expect(verifyReconciliation(rec, ind, i.result.findings, INPUTS.evidence.confidence), name).toEqual([]);
      for (const k of ['economic', 'evidenceSupported', 'practical'] as const) {
        const t = rec.totals[k];
        if (!t) continue;
        expect([t.low, t.high], `${name} ${k}`).toEqual([null, null]);
        expect(t.shareHigh, `${name} ${k}`).toBeGreaterThanOrEqual(t.shareLow);
      }
      expect(rec.totals.economic!.shareHigh).toBeCloseTo(ind.total!.shareHigh, 12);
      for (const f of rec.findings) {
        if (f.range) expect([f.range.low, f.range.high], `${name} ${f.findingId}`).toEqual([null, null]);
        if (f.practicalRange) expect([f.practicalRange.low, f.practicalRange.high], `${name} ${f.findingId}`).toEqual([null, null]);
        if (f.base) expect([f.base.low, f.base.high], `${name} ${f.findingId}`).toEqual([null, null]);
      }
    }
  });

  it('band-only and exact-spend calculations made now pass the report checks in both editions and the CIO brief', () => {
    for (const name of [...BAND_ONLY, ...EXACT]) {
      const i = inputOf(now(BEFORE[name]));
      for (const view of ['client', 'consultant'] as const) expect(checkCostIqReport(costIqReport(i, { ...opts, view }), i, view, '2026-12-13').failures, `${name} ${view}`).toEqual([]);
      expect(checkCostIqReport(costIqBrief(i, opts), i, 'client', '2026-12-13', 'brief').failures, `${name} brief`).toEqual([]);
    }
  });
});


describe('B-1: a new report renders every section (PDF)', () => {
  // The B-1 notes moved the measured-licence report's value-management scores to the foot of a page, where the shared renderer
  // dropped them and left a blank page until #147 kept bar groups whole. The PDF must carry both score groups and no blank page.
  it('the measured-licence report keeps both score groups with their bars, and no page is blank', async () => {
    const pdfjs: any = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const { renderPdf } = await import('../src/report/pdf');
    const i = inputOf(now(BEFORE['measured-licence']));
    for (const view of ['client', 'consultant'] as const) {
      const pdf = await pdfjs.getDocument({ data: new Uint8Array(await renderPdf(costIqReport(i, { ...opts, view }))), verbosity: 0 }).promise;
      const pages: string[] = [];
      for (let n = 1; n <= pdf.numPages; n++) pages.push(((await (await pdf.getPage(n)).getTextContent()).items as Array<{ str: string }>).map(x => x.str).join(' ').replace(/\s+/g, ' '));
      // Each group's subheading is on the same page as its first bar (the scores section, not the dimension detail later on).
      expect(pages.filter(p => /Cost management \S/.test(p) && p.includes('Scores by dimension')).length, `${view}: cost management scores`).toBe(1);
      expect(pages.filter(p => /Value management Business Alignment \d+ \/ 100/.test(p)).length, `${view}: value management scores`).toBe(1);
      // A page with nothing but the running header and footer is blank.
      expect(pages.map((p, k) => (p.replace(/LTM Vantage|Responsible Advisory|Cost IQ|Example Client|Confidential|Page \d+ of \d+|[·\s]/g, '').length ? 0 : k + 1)).filter(Boolean), view).toEqual([]);
    }
  }, 120_000);
});
