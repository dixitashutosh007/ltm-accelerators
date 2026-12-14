/**
 * Historical reports keep the content, figures, assumptions, wording and interpretation they were issued with. A report is
 * regenerated from the calculation stored with the assessment (never recalculated), and its wording follows the engine version
 * stored inside that calculation's digest, never this build's.
 *
 * WP2.2 (B-2) owner decision (ii): calculations made before engine 10.7.0 keep the wording they were issued with; from 10.7.0
 * they get the B-2 reconciliation wording. Figures are the same either way.
 *
 * Two fixtures stand for calculations already issued, each with the SHA-256 of every output main rendered from them (full
 * report in both editions, CIO brief, CSV in both editions). Each output rendered now must hash the same, with only the report
 * renderer version (current build metadata) normalised:
 * - engine 10.5.0, made by main at f651726 before B-2: band only, exact spend, overlapping findings, a measured licence lever
 *   and a FinOps IQ cloud line;
 * - engine 10.7.0, made by main at bc66c26 before WP2 B-1: the same five, with recorded data-platform spend on the cloud-line
 *   assessment, and exact spend with recorded data-platform spend.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildCalculation, appendCalculation, calculationFor, reportInputFromCalculation, type CalculationRecord } from '../src/accelerators/cost-iq/calculation';
import { b2WordingFor, costIqBacklog, costIqBrief, costIqReport, sizingFor, type CostIqReportInput } from '../src/accelerators/cost-iq/report';
import { RECONCILIATION_SCHEMA } from '../src/accelerators/cost-iq/reconciliation';
import { checkCostIqReport } from '../src/report-checks/accelerators';
import { walkSegments, type ReportDocument } from '../src/report/model';

const require = createRequire(import.meta.url);
const adapter = require('../src/accelerators/cost-iq/evaluate.cjs');
const release = require('../src/accelerators/cost-iq/release.cjs');
const DIR = join(__dirname, 'fixtures/cost-iq-historical');
const fixture = (engine: string) => ({
  records: JSON.parse(readFileSync(join(DIR, `calculations-engine-${engine}.json`), 'utf8')).records as Record<string, CalculationRecord>,
  hashes: JSON.parse(readFileSync(join(DIR, `outputs-engine-${engine}.sha256.json`), 'utf8')).outputs as Record<string, Record<string, string>>
});
const ISSUED = { '10.5.0': fixture('10.5.0'), '10.7.0': fixture('10.7.0') };
const RECORDS = ISSUED['10.5.0'].records;
const opts = { client: 'Example Client', preparedBy: 'LTM consultant', dataProvidedBy: 'Example Client' };

const inputOf = (record: CalculationRecord): CostIqReportInput => {
  const found = calculationFor(record, null);
  if (!found.ok) throw new Error(found.detail);
  const answers = JSON.parse(record.answersJson!), selectedAreas = JSON.parse(record.selectedAreasJson!);
  return reportInputFromCalculation(record, found.calc, { scope: adapter.scopeCounts({ answers, scope: { selectedAreas } }), assessmentDate: String(record.completedAt).slice(0, 10) });
};
const outputs = (i: CostIqReportInput) => ({
  reportClient: JSON.stringify(costIqReport(i, { ...opts, view: 'client' })),
  reportConsultant: JSON.stringify(costIqReport(i, { ...opts, view: 'consultant' })),
  brief: JSON.stringify(costIqBrief(i, opts)),
  csvClient: JSON.stringify(costIqBacklog(i, 'client')),
  csvConsultant: JSON.stringify(costIqBacklog(i, 'consultant'))
});
const hash = (s: string) => createHash('sha256').update(s.replace(/report renderer \d+\.\d+\.\d+/g, 'report renderer X')).digest('hex');
/** The same record, recalculated now (engine 10.7.0 or later), as a new calculation would be. */
const recalculated = (record: CalculationRecord): CalculationRecord => {
  const check = release.validateRelease();
  const { calculationsJson: _old, ...rest } = record as any;
  const appended = appendCalculation({ calculationsJson: null }, buildCalculation(rest, { revision: 1, previousRevision: null, basis: 'completion', reason: 'completed', createdAt: '2026-12-01T10:00:00Z', createdBy: 'consultant@example.com', release: check.release, versions: check.versions } as any));
  if (!appended.ok) throw new Error(appended.error);
  return { ...rest, calculationsJson: appended.calculationsJson };
};
const traced = (doc: ReportDocument) => {
  const m = new Map<string, number>();
  walkSegments(doc, s => { if (typeof s !== 'string' && s.trace) m.set(s.trace.field, (s.trace as any).value); });
  return m;
};
/** A traced amount of the indicative value (any money field, and the spend behind it). */
const MONEY = /^indicative\.(spend\.|.*\.(low|high|baseLow|baseHigh|practicalLow|practicalHigh)$)/;
const B2_TEXT = ['Overlapping findings in one category count once', 'Evidence-supported view', 'A separate view, not', 'It is a separate view of the findings', `reconciliation ${RECONCILIATION_SCHEMA}`, 'Counted for Finding'];

describe('a historical report is the one main issued', () => {
  it('every historical output (full report in both editions, CIO brief, CSV in both editions) is the one main rendered', () => {
    for (const [engine, { records, hashes }] of Object.entries(ISSUED)) {
      expect(Object.keys(records).sort()).toEqual(Object.keys(hashes).sort());
      for (const [name, record] of Object.entries(records)) {
        const found = calculationFor(record, null);
        expect(found.ok && found.calc.versions.engineVersion, `${engine} ${name}`).toBe(engine);
        const now = outputs(inputOf(record));
        for (const [k, v] of Object.entries(now)) expect(hash(v), `${engine} ${name} ${k}`).toBe(hashes[name][k]);
      }
    }
  });

  it('the 10.7.0 fixture holds what WP2 B-1 changes for new calculations: amounts from a band, from recorded data-platform spend on a band, and from exact spend', () => {
    const ind = (name: string) => (calculationFor(ISSUED['10.7.0'].records[name], null) as any).calc.calculation.indicative;
    const band = ind('band-only'), exact = ind('exact-spend'), cloud = ind('finops-cloud-line'), both = ind('exact-spend-data-platform');
    expect([band.basis.spend, cloud.basis.spend, exact.basis.spend, both.basis.spend]).toEqual(['band', 'band', 'exact', 'exact']);
    // Money from the band alone, in every total, and a practical amount from it.
    for (const t of [band.total, band.supportedTotal, band.practicalTotal]) expect(t.low > 0 && t.high > 0).toBe(true);
    // F-033 sized in money from recorded data-platform spend set against the band, and against exact spend.
    for (const r of [cloud, both]) expect(r.lines.find((l: any) => l.findingId === 'F-033')).toMatchObject({ baseKind: 'recorded', recordedSpend: 2_000_000, ownedShare: 0.4, low: 68_000, high: 96_000 });
    expect(exact.total.low > 0 && both.practicalTotal.low > 0).toBe(true);
    // A measured licence lever and a FinOps IQ cloud line, which B-1 does not change.
    const calc = (name: string) => (calculationFor(ISSUED['10.7.0'].records[name], null) as any).calc.calculation;
    expect(calc('measured-licence').nonCloud.status).toBe('quantified');
    expect(calc('finops-cloud-line').finops.status).toBe('quantified');
  });
});

describe('B-2 wording follows the version stored in the calculation', () => {
  it('reads the stored engine version: before 10.7.0 keeps the old wording; 10.7.0 and later, or a draft with no calculation, the new', () => {
    const at = (engineVersion: unknown) => b2WordingFor({ calculation: { versions: { engineVersion } } as any });
    expect([at('10.5.0'), at('10.6.9'), at('9.99.99'), at(undefined), at(''), at('10.7'), at('x.y.z')]).toEqual([false, false, false, false, false, false, false]);
    expect([at('10.7.0'), at('10.7.1'), at('10.10.0'), at('11.0.0')]).toEqual([true, true, true, true]);
    expect(b2WordingFor({ calculation: undefined })).toBe(true);
    for (const r of Object.values(RECORDS)) expect(calculationFor(r, null).ok && (calculationFor(r, null) as any).calc.versions.engineVersion).toBe('10.5.0');
  });

  it('the fixture covers what B-2 rewords: overlap, the evidence and practical rows, a measured licence lever and a cloud line', () => {
    const all = Object.values(RECORDS).map(r => outputs(inputOf(r)).reportConsultant).join('');
    for (const t of ['Overlaps Finding', 'Overlaps another finding in the same category', 'Of which, named evidence supplied', 'Practical estimate', 'Value range: total', 'Cloud line (from FinOps IQ)']) expect(all).toContain(t);
    for (const t of B2_TEXT) expect(all).not.toContain(t);
  });

  it('the same assessment recalculated under 10.7.0 or later gets the B-2 wording, the schema and the reconciliation CSV columns, with the same shares', () => {
    const before = inputOf(RECORDS.overlap), after = inputOf(recalculated(RECORDS.overlap));
    expect(b2WordingFor(before)).toBe(false);
    expect(b2WordingFor(after)).toBe(true);
    const docs = { old: costIqReport(before, { ...opts, view: 'consultant' }), now: costIqReport(after, { ...opts, view: 'consultant' }) };
    const text = JSON.stringify(docs.now);
    for (const t of ['Overlapping findings in one category count once', 'Evidence-supported view', 'A separate view, not', 'Counted for Finding', `reconciliation ${RECONCILIATION_SCHEMA}`]) expect(text).toContain(t);
    expect(JSON.stringify(costIqBrief(after, opts))).toContain(`reconciliation ${RECONCILIATION_SCHEMA}`);
    expect(costIqReport(after, { ...opts, view: 'client' }).meta.version).toContain(`reconciliation ${RECONCILIATION_SCHEMA}`);
    expect(costIqReport(before, { ...opts, view: 'client' }).meta.version).not.toContain('reconciliation');
    // The figures: every share in the old-wording report equals the new one's. Recalculated now, the calculation is also made
    // under WP2 B-1 (engine 10.8.0), so this band-only assessment has no amounts; an exact-spend one keeps every figure.
    const o = traced(docs.old), n = traced(docs.now);
    for (const [field, v] of o) if (!MONEY.test(field)) expect(n.get(field), field).toBe(v);
    expect([...n.keys()].filter(field => MONEY.test(field))).toEqual([]);
    const shares = (t: any) => t && { findingIds: t.findingIds, shareLow: t.shareLow, shareHigh: t.shareHigh };
    for (const k of ['economic', 'evidenceSupported', 'practical'] as const) expect(shares(sizingFor(after).rec.totals[k]), k).toEqual(shares(sizingFor(before).rec.totals[k]));
    const exact = { old: traced(costIqReport(inputOf(RECORDS['exact-spend']), { ...opts, view: 'consultant' })), now: traced(costIqReport(inputOf(recalculated(RECORDS['exact-spend'])), { ...opts, view: 'consultant' })) };
    expect([...exact.old.keys()].filter(field => MONEY.test(field)).length).toBeGreaterThan(5);
    for (const [field, v] of exact.old) if (field !== 'indicative.spend.high') expect(exact.now.get(field), field).toBe(v);
    // The CSV: the earlier columns, then the reconciliation columns only for the new calculation; no amounts under B-1 here.
    const csvOld = costIqBacklog(before, 'consultant'), csvNew = costIqBacklog(after, 'consultant');
    expect(csvOld.header).toHaveLength(14);
    expect(csvNew.header.slice(0, 14)).toEqual(csvOld.header);
    expect(csvNew.header).toContain('Reconciliation schema');
    const amounts = ['Indicative low a year', 'Indicative high a year', 'Indicative currency'].map(h => csvOld.header.indexOf(h));
    csvOld.rows.forEach((r, k) => { expect(r).toHaveLength(14); r.forEach((v, j) => expect(csvNew.rows[k][j], `row ${k} column ${j}`).toBe(amounts.includes(j) ? '' : v)); });
  });

  it('old and new wording both pass the report checks, in the full report and the brief', () => {
    for (const record of [RECORDS.overlap, recalculated(RECORDS.overlap), RECORDS['finops-cloud-line']]) {
      const i = inputOf(record);
      for (const view of ['client', 'consultant'] as const) expect(checkCostIqReport(costIqReport(i, { ...opts, view }), i, view, '2026-12-13').failures, view).toEqual([]);
      expect(checkCostIqReport(costIqBrief(i, opts), i, 'client', '2026-12-13', 'brief').failures).toEqual([]);
    }
  });
});
