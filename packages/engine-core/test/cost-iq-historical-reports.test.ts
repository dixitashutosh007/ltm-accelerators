/**
 * WP2.2 (B-2) owner decision (ii): a report regenerated from a calculation made before engine 10.7.0 keeps the wording and
 * interpretation it was issued with; calculations from 10.7.0 get the B-2 reconciliation wording. The version comes from the
 * stored calculation (inside its digest), never from this build. Figures are the same either way.
 *
 * The fixture holds five calculations made by main at f651726 (engine 10.5.0) and the SHA-256 of every output main rendered
 * from them: band only, exact spend, overlapping findings, a measured licence lever and a FinOps IQ cloud line. Each output
 * rendered now must hash the same, with only the report renderer version (current build metadata) normalised.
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
const RECORDS: Record<string, CalculationRecord> = JSON.parse(readFileSync(join(DIR, 'calculations-engine-10.5.0.json'), 'utf8')).records;
const HASHES: Record<string, Record<string, string>> = JSON.parse(readFileSync(join(DIR, 'outputs-engine-10.5.0.sha256.json'), 'utf8')).outputs;
const opts = { client: 'Example Client', preparedBy: 'LTM consultant', dataProvidedBy: 'Example Client' };

const inputOf = (record: CalculationRecord): CostIqReportInput => {
  const found = calculationFor(record, null);
  if (!found.ok) throw new Error(found.detail);
  const answers = JSON.parse(record.answersJson!), selectedAreas = JSON.parse(record.selectedAreasJson!);
  return reportInputFromCalculation(record, found.calc, { scope: adapter.scopeCounts({ answers, scope: { selectedAreas } }), assessmentDate: '2026-12-01' });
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
const B2_TEXT = ['Overlapping findings in one category count once', 'Evidence-supported view', 'A separate view, not', 'It is a separate view of the findings', `reconciliation ${RECONCILIATION_SCHEMA}`, 'Counted for Finding'];

describe('B-2 wording follows the version stored in the calculation', () => {
  it('reads the stored engine version: before 10.7.0 keeps the old wording; 10.7.0 and later, or a draft with no calculation, the new', () => {
    const at = (engineVersion: unknown) => b2WordingFor({ calculation: { versions: { engineVersion } } as any });
    expect([at('10.5.0'), at('10.6.9'), at('9.99.99'), at(undefined), at(''), at('10.7'), at('x.y.z')]).toEqual([false, false, false, false, false, false, false]);
    expect([at('10.7.0'), at('10.7.1'), at('10.10.0'), at('11.0.0')]).toEqual([true, true, true, true]);
    expect(b2WordingFor({ calculation: undefined })).toBe(true);
    for (const r of Object.values(RECORDS)) expect(calculationFor(r, null).ok && (calculationFor(r, null) as any).calc.versions.engineVersion).toBe('10.5.0');
  });

  it('every pre-10.7.0 output (full report in both editions, CIO brief, CSV in both editions) is the one main rendered', () => {
    for (const [name, record] of Object.entries(RECORDS)) {
      const now = outputs(inputOf(record));
      for (const [k, v] of Object.entries(now)) expect(hash(v), `${name} ${k}`).toBe(HASHES[name][k]);
    }
  });

  it('the fixture covers what B-2 rewords: overlap, the evidence and practical rows, a measured licence lever and a cloud line', () => {
    const all = Object.values(RECORDS).map(r => outputs(inputOf(r)).reportConsultant).join('');
    for (const t of ['Overlaps Finding', 'Overlaps another finding in the same category', 'Of which, named evidence supplied', 'Practical estimate', 'Value range: total', 'Cloud line (from FinOps IQ)']) expect(all).toContain(t);
    for (const t of B2_TEXT) expect(all).not.toContain(t);
  });

  it('the same assessment recalculated under 10.7.0 or later gets the B-2 wording, the schema and the reconciliation CSV columns, with the same figures', () => {
    const before = inputOf(RECORDS.overlap), after = inputOf(recalculated(RECORDS.overlap));
    expect(b2WordingFor(before)).toBe(false);
    expect(b2WordingFor(after)).toBe(true);
    const docs = { old: costIqReport(before, { ...opts, view: 'consultant' }), now: costIqReport(after, { ...opts, view: 'consultant' }) };
    const text = JSON.stringify(docs.now);
    for (const t of ['Overlapping findings in one category count once', 'Evidence-supported view', 'A separate view, not', 'Counted for Finding', `reconciliation ${RECONCILIATION_SCHEMA}`]) expect(text).toContain(t);
    expect(JSON.stringify(costIqBrief(after, opts))).toContain(`reconciliation ${RECONCILIATION_SCHEMA}`);
    expect(costIqReport(after, { ...opts, view: 'client' }).meta.version).toContain(`reconciliation ${RECONCILIATION_SCHEMA}`);
    expect(costIqReport(before, { ...opts, view: 'client' }).meta.version).not.toContain('reconciliation');
    // The figures: every traced value in the old-wording report equals the new one's.
    const o = traced(docs.old), n = traced(docs.now);
    for (const [field, v] of o) expect(n.get(field), field).toBe(v);
    expect(sizingFor(after).rec.totals).toEqual(sizingFor(before).rec.totals);
    // The CSV: the earlier columns, then the reconciliation columns only for the new calculation.
    const csvOld = costIqBacklog(before, 'consultant'), csvNew = costIqBacklog(after, 'consultant');
    expect(csvOld.header).toHaveLength(14);
    expect(csvNew.header.slice(0, 14)).toEqual(csvOld.header);
    expect(csvNew.header).toContain('Reconciliation schema');
    csvOld.rows.forEach((r, k) => { expect(r).toHaveLength(14); expect(csvNew.rows[k].slice(0, 14)).toEqual(r); });
  });

  it('old and new wording both pass the report checks, in the full report and the brief', () => {
    for (const record of [RECORDS.overlap, recalculated(RECORDS.overlap), RECORDS['finops-cloud-line']]) {
      const i = inputOf(record);
      for (const view of ['client', 'consultant'] as const) expect(checkCostIqReport(costIqReport(i, { ...opts, view }), i, view, '2026-12-13').failures, view).toEqual([]);
      expect(checkCostIqReport(costIqBrief(i, opts), i, 'client', '2026-12-13', 'brief').failures).toEqual([]);
    }
  });
});
