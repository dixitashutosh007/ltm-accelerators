/**
 * Cost IQ WP2.2 (owner decision B-2): the financial reconciliation (reconciliation.ts).
 * Overlap groups and their representatives, explicit exclusions, confidence and its evidence basis, three independently
 * added totals, the invariants (each fails closed), and one reconciled sizing behind the report, the CIO brief and the CSV.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { costIqBacklog, costIqBrief, costIqReport, sizingFor, type CostIqReportInput } from '../src/accelerators/cost-iq/report';
import { reconcile, reconciledFor, verifyReconciliation, ReconciliationError, RECONCILIATION_SCHEMA, type Reconciliation } from '../src/accelerators/cost-iq/reconciliation';
import { INDICATIVE_LIBRARY, type IndicativeResult } from '../src/accelerators/cost-iq/indicative';
import { checkCostIqReport } from '../src/report-checks/accelerators';
import { walkSegments, type ReportDocument } from '../src/report/model';

const require = createRequire(import.meta.url);
const adapter = require('../src/accelerators/cost-iq/evaluate.cjs');
const gate = require('../src/accelerators/cost-iq/evidence-gate.cjs');
const INPUTS = require('../src/accelerators/cost-iq/consultant-inputs.json');
const CONF: Record<string, string> = INPUTS.evidence.confidence;

const AREAS = ['Infrastructure', 'Applications', 'Network', 'Data', 'Vendors & Commercials', 'Workforce'];
// Raises F-009 (INFRA), F-010 and F-034 (both PEOPLE: they overlap), F-011 (EXTERNAL), F-029 (NETWORK); F-033 has no base.
// The exact annual spend is recorded, so the ranges carry money (WP2 B-1); a band alone gives null money, reconciled below and in cost-iq-b1-exact-spend.test.ts.
const BASE: Record<string, unknown> = {
  'CORE-01': ['ON_PREM', 'NETWORK', 'DATA', 'EXTERNAL', 'WORKFORCE'], 'CTX-01': 'GBP', 'CORE-04': '25M_50M', [INPUTS.keys.spend]: 30_000_000, 'CORE-05': ['INFRA', 'NETWORK', 'DATA', 'EXTERNAL', 'APPS', 'PEOPLE'],
  'CORE-33': 'E', 'ADP-11': 1, 'ADP-75': 'UNMANAGED', 'ADP-79': 'UNGOVERNED', 'ADP-35': 'FIXED', 'ADP-80': 'NOT_MEASURED', 'ADP-81': 'HISTORIC', 'CORE-35': 'MISMATCH', 'ADP-37': 60
};
const all = (id: string) => gate.requirementsFor(id) as string[];
const input = (answers: Record<string, unknown> = BASE, evidence: Record<string, string[]> = {}): CostIqReportInput => ({
  result: adapter.evaluateCostIq({ answers, scope: { selectedAreas: AREAS }, evidence }), answers, selectedAreas: AREAS,
  scope: adapter.scopeCounts({ answers, scope: { selectedAreas: AREAS } }), assessmentDate: '2026-12-13', currency: 'GBP', finops: null, finopsLinkedAt: null
});
// F-034's evidence supplied (not its group's representative); F-009's evidence supplied and rated; F-034 rated too.
const RICH = () => input({ ...BASE, 'FEAS:F-009': 'MEDIUM', 'FEAS:F-034': 'HIGH' }, { 'F-034': all('F-034'), 'F-009': all('F-009') });
const f = (rec: Reconciliation, id: string) => rec.findings.find(x => x.findingId === id)!;
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const codes = (rec: Reconciliation, ind: IndicativeResult, i: CostIqReportInput) => verifyReconciliation(rec, ind, i.result.findings, CONF).map(v => v.code);

describe('Cost IQ reconciliation: findings, overlap and exclusions', () => {
  it('reconciles every raised finding once, by its stable bank ID, in the order raised', () => {
    const i = input(), { rec } = sizingFor(i);
    expect(rec.schema).toBe(RECONCILIATION_SCHEMA);
    expect(rec.findings.map(x => x.findingId)).toEqual(i.result.findings.map((x: any) => x.id));
    for (const x of rec.findings) expect(x.findingId).toMatch(/^F-\d{3}$/);
  });

  it('overlapping findings: one group per spend category, the larger range represents it, the other names it and says why it is not counted', () => {
    const { rec, ind } = sizingFor(input());
    const people = rec.groups.find(g => g.category === 'PEOPLE')!;
    expect(people).toMatchObject({ groupId: 'category:PEOPLE', members: ['F-010', 'F-034'], representatives: { economic: 'F-010', evidenceSupported: null, practical: null } });
    const a = ind.lines.find(l => l.findingId === 'F-010')!, b = ind.lines.find(l => l.findingId === 'F-034')!;
    expect(a.shareHigh).toBeGreaterThan(b.shareHigh);
    expect(f(rec, 'F-034')).toMatchObject({ sized: true, overlapGroup: 'category:PEOPLE', representative: 'F-010', inclusion: { economic: false }, exclusions: { economic: 'overlap', evidenceSupported: 'evidence-not-supplied', practical: 'not-economic-representative' } });
    expect(f(rec, 'F-010')).toMatchObject({ representative: 'F-010', inclusion: { economic: true }, exclusions: { evidenceSupported: 'evidence-not-supplied', practical: 'evidence-not-supplied' } });
    expect(f(rec, 'F-010').exclusions.economic).toBeUndefined();
    expect(rec.totals.economic!.findingIds.filter(id => people.members.includes(id))).toEqual(['F-010']);
  });

  it('excluded findings carry the sizing\'s reason for every total, and no range', () => {
    const { rec } = sizingFor(input());
    expect(f(rec, 'F-033')).toMatchObject({ sized: false, overlapGroup: null, representative: null, range: null, base: null,
      inclusion: { economic: false, evidenceSupported: false, practical: false }, exclusions: { economic: 'base-missing', evidenceSupported: 'base-missing', practical: 'base-missing' } });
    // A raised finding the sizing library has no rate for (an enabler) is excluded as such.
    const enablers = rec.findings.filter(x => !x.sized && x.exclusions.economic === 'enabler').map(x => x.findingId);
    for (const id of enablers) expect(Object.keys((INDICATIVE_LIBRARY as any).findings)).not.toContain(id);
    for (const x of rec.findings) for (const t of ['economic', 'evidenceSupported', 'practical'] as const) expect(x.inclusion[t] || !!x.exclusions[t]).toBe(true);
  });

  it('records each finding\'s base, range, evidence (required, supplied, missing) and confidence with the evidence level behind it', () => {
    const { rec } = sizingFor(RICH());
    const x = f(rec, 'F-009');
    expect(x.base).toMatchObject({ kind: 'category', ownedShare: 1 });
    expect(x.range!.low).toBeGreaterThan(0);
    expect(x.evidence).toEqual({ status: 'supplied', required: all('F-009'), supplied: all('F-009'), missing: [], gateRecorded: true });
    expect(x.confidence).toMatchObject({ level: 'low', basis: { evidenceLevel: 'STATED' } });
    const y = f(rec, 'F-029');
    expect(y.evidence).toMatchObject({ status: 'hypothesis', supplied: [], missing: all('F-029') });
  });
});

describe('Cost IQ reconciliation: three independent totals', () => {
  it('each total has its own representatives: evidence-supported can count a finding the economic total does not', () => {
    const { rec, ind } = sizingFor(RICH());
    const people = rec.groups.find(g => g.category === 'PEOPLE')!;
    expect(people.representatives).toEqual({ economic: 'F-010', evidenceSupported: 'F-034', practical: null });
    expect(rec.totals.economic!.findingIds).toContain('F-010');
    expect(rec.totals.evidenceSupported!.findingIds.sort()).toEqual(['F-009', 'F-034']);
    // The practical total takes only economic representatives with evidence supplied and a rating.
    expect(rec.totals.practical!.findingIds).toEqual(['F-009']);
    expect(f(rec, 'F-034').exclusions.practical).toBe('not-economic-representative');
    expect(rec.coverage).toEqual(ind.practicalCoverage);
  });

  it('each total equals the sum of its own contributors, in share and money, and the total the sizing stored', () => {
    const { rec, ind } = sizingFor(RICH());
    const sum = (ids: string[], k: 'range' | 'practicalRange') => ids.reduce((t, id) => ({
      shareLow: t.shareLow + f(rec, id)[k]!.shareLow, shareHigh: t.shareHigh + f(rec, id)[k]!.shareHigh, low: t.low + f(rec, id)[k]!.low!, high: t.high + f(rec, id)[k]!.high!
    }), { shareLow: 0, shareHigh: 0, low: 0, high: 0 });
    const want = { economic: sum(rec.totals.economic!.findingIds, 'range'), evidenceSupported: sum(rec.totals.evidenceSupported!.findingIds, 'range'), practical: sum(rec.totals.practical!.findingIds, 'practicalRange') };
    for (const t of ['economic', 'evidenceSupported', 'practical'] as const) {
      expect(rec.totals[t]!.low).toBe(want[t].low);
      expect(rec.totals[t]!.high).toBe(want[t].high);
      expect(rec.totals[t]!.shareHigh).toBeCloseTo(want[t].shareHigh, 12);
    }
    expect(rec.totals.economic).toMatchObject(ind.total!);
    expect(rec.totals.evidenceSupported).toMatchObject(ind.supportedTotal!);
    expect(rec.totals.practical).toMatchObject(ind.practicalTotal!);
    expect(rec.totals.practical!.high!).toBeLessThanOrEqual(rec.totals.economic!.high!);
  });

  it('no evidence: an economic total only; the other two are null, not zero', () => {
    const { rec } = sizingFor(input());
    expect(rec.totals.economic).not.toBeNull();
    expect(rec.totals.evidenceSupported).toBeNull();
    expect(rec.totals.practical).toBeNull();
  });

  it('no spend band: shares reconcile, money is null throughout', () => {
    const { 'CORE-04': _b, [INPUTS.keys.spend]: _s, ...noBand } = BASE;
    const { rec } = sizingFor(input(noBand));
    expect(rec.totals.economic!.low).toBeNull();
    expect(rec.totals.economic!.shareHigh).toBeGreaterThan(0);
  });

  it('WP2 B-1: a spend band without the exact spend: shares reconcile, money is null throughout', () => {
    const { [INPUTS.keys.spend]: _s, ...bandOnly } = BASE;
    const { ind, rec } = sizingFor(input(bandOnly));
    expect([rec.totals.economic!.low, rec.totals.economic!.high]).toEqual([null, null]);
    expect(rec.totals.economic!.shareHigh).toBeGreaterThan(0);
    expect(rec.findings.filter(x => x.range).every(x => x.range!.low == null && x.range!.high == null)).toBe(true);
    expect(codes(rec, ind, input(bandOnly))).toEqual([]);
  });

  it('a result saved before Phase 2 (no consultant inputs on its findings) still reconciles: hypotheses, no confidence', () => {
    const i = input();
    const old = { ...i, result: { ...i.result, findings: i.result.findings.map(({ consultant, ...x }: any) => x) } };
    const { rec } = sizingFor(old as any);
    expect(rec.findings.every(x => x.evidence.status === 'hypothesis' && x.evidence.gateRecorded === false)).toBe(true);
    expect(rec.findings.every(x => x.confidence.level === null && x.confidence.basis === null)).toBe(true);
  });
});

describe('Cost IQ reconciliation: invariants fail closed', () => {
  it('a valid sizing has no violation', () => {
    const i = RICH(), { ind, rec } = sizingFor(i);
    expect(codes(rec, ind, i)).toEqual([]);
  });

  it('missing representative: a group with none, or one that is not its member', () => {
    const i = RICH(), { ind, rec } = sizingFor(i);
    const r1 = clone(rec); r1.groups.find(g => g.category === 'PEOPLE')!.representatives.economic = null;
    expect(codes(r1, ind, i)).toContain('missing_representative');
    const r2 = clone(rec); r2.groups.find(g => g.category === 'PEOPLE')!.representatives.economic = 'F-009';
    expect(codes(r2, ind, i)).toContain('missing_representative');
    const r3 = clone(rec); f(r3, 'F-010').overlapGroup = 'category:NOWHERE';
    expect(codes(r3, ind, i)).toContain('missing_representative');
  });

  it('double counting an overlap group is refused', () => {
    const i = RICH(), { ind, rec } = sizingFor(i);
    const r = clone(rec); f(r, 'F-034').inclusion.economic = true; delete f(r, 'F-034').exclusions.economic;
    expect(codes(r, ind, i)).toEqual(expect.arrayContaining(['double_counted', 'counted_mismatch']));
  });

  it('a sizing whose counted flags put two findings of one category in the total does not reconcile', () => {
    const i = RICH(), { ind } = sizingFor(i);
    const bad = clone(ind); bad.lines.find(l => l.findingId === 'F-034')!.counted = true;
    expect(() => reconciledFor(bad, i.result.findings, CONF)).toThrow(/counted_mismatch/);
  });

  it('an excluded finding with no reason, or a counted one with a reason, is refused', () => {
    const i = RICH(), { ind, rec } = sizingFor(i);
    const r1 = clone(rec); delete f(r1, 'F-033').exclusions.practical;
    expect(codes(r1, ind, i)).toContain('exclusion_reason_missing');
    const r2 = clone(rec); f(r2, 'F-009').exclusions.economic = 'overlap';
    expect(codes(r2, ind, i)).toContain('excluded_and_included');
  });

  it('confidence without evidence: a level with no evidence level behind it, or one the evidence level does not give', () => {
    const i = RICH();
    const strip = { ...i, result: { ...i.result, findings: i.result.findings.map((x: any) => (x.id === 'F-009' ? { ...x, consultant: { ...x.consultant, evidenceLevel: undefined, evidenceGate: { ...x.consultant.evidenceGate, answerEvidence: undefined } } } : x)) } };
    expect(() => sizingFor(strip as any)).toThrow(/confidence_without_evidence F-009/);
    const { ind, rec } = sizingFor(i);
    const r = clone(rec); f(r, 'F-009').confidence.level = 'high';
    expect(codes(r, ind, i)).toContain('confidence_mismatch');
  });

  it('evidence marked supplied without a recorded gate showing every item supplied is refused', () => {
    const i = RICH(), { ind, rec } = sizingFor(i);
    const r = clone(rec); f(r, 'F-009').evidence.missing = [all('F-009')[0]];
    expect(codes(r, ind, i)).toContain('evidence_basis_missing');
    const r2 = clone(rec); f(r2, 'F-029').inclusion.evidenceSupported = true; delete f(r2, 'F-029').exclusions.evidenceSupported;
    expect(codes(r2, ind, i)).toEqual(expect.arrayContaining(['evidence_not_supplied']));
  });

  it('a total that does not add up to its contributors, or differs from the stored one, is refused', () => {
    const i = RICH(), { ind, rec } = sizingFor(i);
    const r = clone(rec); r.totals.economic!.high! += 1;
    expect(codes(r, ind, i)).toContain('total_mismatch');
    const stored = clone(ind); stored.supportedTotal!.shareLow *= 1.01;
    expect(codes(reconcile(stored, i.result.findings), stored, i)).toContain('total_mismatch');
    const gone = clone(ind); gone.practicalTotal = null;
    expect(codes(reconcile(gone, i.result.findings), gone, i)).toContain('total_mismatch');
  });

  it('a practical total above the economic total, or practical coverage that does not follow, is refused', () => {
    const i = RICH(), { ind, rec } = sizingFor(i);
    const r = clone(rec); r.totals.practical!.high = r.totals.economic!.high! + 1;
    expect(codes(r, ind, i)).toContain('practical_exceeds_economic');
    const cov = clone(ind); cov.practicalCoverage.eligible += 1;
    expect(codes(reconcile(cov, i.result.findings), cov, i)).toContain('coverage_mismatch');
  });

  it('the sizing holding a finding that was not raised, or a raised finding missing, is refused', () => {
    const i = RICH(), { ind, rec } = sizingFor(i);
    const extra = clone(ind); extra.notSized.push({ findingId: 'F-999', reason: 'enabler' });
    expect(codes(reconcile(extra, i.result.findings), extra, i)).toContain('unknown_finding');
    const r = clone(rec); r.findings = r.findings.filter(x => x.findingId !== 'F-011');
    expect(codes(r, ind, i)).toContain('finding_missing');
  });

  it('fails closed in every output: report, CIO brief and CSV all refuse a stored sizing that does not reconcile', () => {
    const i = RICH(), { ind } = sizingFor(i);
    const bad = clone(ind); bad.total!.high! += 1000;
    const stored: CostIqReportInput = { ...i, calculation: {
      revision: 1, basis: 'completion', createdAt: '2026-12-13T00:00:00Z', completion: { completedAt: null, releaseId: null, methodologyVersion: null },
      versions: { releaseId: 'r', methodologyVersion: 'm', engineVersion: 'e', indicativeLibraryVersion: 'l', consultantInputsVersion: 'c' },
      indicative: bad, parameters: { indicativeLibrary: INDICATIVE_LIBRARY, consultantInputs: INPUTS }, report: null
    } };
    const opts = { client: 'Example Client', preparedBy: 'LTM', dataProvidedBy: 'Example Client' };
    expect(() => costIqReport(stored, { ...opts, view: 'client' })).toThrow(ReconciliationError);
    expect(() => costIqBrief(stored, opts)).toThrow(ReconciliationError);
    expect(() => costIqBacklog(stored, 'consultant')).toThrow(ReconciliationError);
    // The same stored calculation, untampered, is issued.
    expect(() => costIqBacklog({ ...stored, calculation: { ...stored.calculation!, indicative: ind } }, 'consultant')).not.toThrow();
  });
});

describe('Cost IQ reconciliation: one reconciled sizing behind the report, the CIO brief and the CSV', () => {
  const traced = (doc: ReportDocument) => {
    const m = new Map<string, number>();
    walkSegments(doc, s => { if (typeof s !== 'string' && s.trace) m.set(s.trace.field, (s.trace as any).value); });
    return m;
  };
  const num = (v: unknown) => (v === '' ? null : Number(v));

  it('every total the report and the brief show is the reconciled total, and the CSV rows add up to the same totals', () => {
    const i = RICH(), { rec } = sizingFor(i);
    const report = costIqReport(i, { client: 'Example Client', preparedBy: 'LTM consultant', dataProvidedBy: 'Example Client', view: 'consultant' });
    const brief = costIqBrief(i, { client: 'Example Client', preparedBy: 'LTM', dataProvidedBy: 'Example Client' });
    expect(checkCostIqReport(report, i, 'consultant', '2026-12-13').failures).toEqual([]);
    expect(checkCostIqReport(brief, i, 'client', '2026-12-13', 'brief').failures).toEqual([]);
    const T = rec.totals;
    const want: Record<string, number> = {
      'indicative.total.low': T.economic!.low!, 'indicative.total.high': T.economic!.high!,
      'indicative.supported.low': T.evidenceSupported!.low!, 'indicative.supported.high': T.evidenceSupported!.high!,
      'indicative.practical.low': T.practical!.low!, 'indicative.practical.high': T.practical!.high!
    };
    const inReport = traced(report), inBrief = traced(brief);
    for (const [field, v] of Object.entries(want)) expect(inReport.get(field), field).toBe(v);
    expect(inBrief.get('indicative.total.low')).toBe(T.economic!.low);
    expect(inBrief.get('indicative.total.high')).toBe(T.economic!.high);

    const csv = costIqBacklog(i, 'consultant');
    const col = (name: string) => csv.header.indexOf(name);
    const id = (r: unknown[]) => String(r[col('Finding ID')]);
    const add = (flag: string, lo: string, hi: string) => csv.rows.filter(r => r[col(flag)] === 'Yes').reduce((t, r) => ({ low: t.low + num(r[col(lo)])!, high: t.high + num(r[col(hi)])! }), { low: 0, high: 0 });
    expect(add('In economic total', 'Indicative low a year', 'Indicative high a year')).toEqual({ low: T.economic!.low, high: T.economic!.high });
    expect(add('In evidence-supported total', 'Indicative low a year', 'Indicative high a year')).toEqual({ low: T.evidenceSupported!.low, high: T.evidenceSupported!.high });
    expect(add('In practical total', 'Practical low a year', 'Practical high a year')).toEqual({ low: T.practical!.low, high: T.practical!.high });
    // Per finding, the CSV states the reconciliation's own flags and reasons.
    for (const r of csv.rows) {
      const x = f(rec, id(r));
      expect([r[col('In economic total')], r[col('In evidence-supported total')], r[col('In practical total')]]).toEqual([x.inclusion.economic, x.inclusion.evidenceSupported, x.inclusion.practical].map(b => (b ? 'Yes' : 'No')));
      expect(r[col('Not in economic total because')]).toBe(x.exclusions.economic ?? '');
      expect(r[col('Overlap group')]).toBe(x.overlapGroup ?? '');
      expect(r[col('Evidence status')]).toBe(x.evidence.status);
    }
    const f034 = csv.rows.find(r => id(r) === 'F-034')!, f010 = csv.rows.find(r => id(r) === 'F-010')!;
    expect(f034[col('Counted through finding number')]).toBe(f010[col('Finding number')]);
  });

  it('the client CSV keeps its existing columns in place and adds the reconciliation after them', () => {
    const csv = costIqBacklog(RICH(), 'client');
    expect(csv.header.slice(0, 13)).toEqual(['Finding number', 'Finding', 'Dimension', 'Severity', 'Why it matters', 'Evidence needed before sizing', 'Recommended step', 'LTM service', 'Offering type', 'Indicative low a year', 'Indicative high a year', 'Indicative currency', 'Status']);
    expect(csv.header).toContain('In practical total');
    for (const r of csv.rows) expect(r).toHaveLength(csv.header.length);
  });

  it('every output explains overlap by naming the representative, marks the other totals as separate views and names the schema', () => {
    const i = RICH(), { rec } = sizingFor(i);
    const opts = { client: 'Example Client', preparedBy: 'LTM', dataProvidedBy: 'Example Client' };
    const csv = costIqBacklog(i, 'consultant'), col = (n: string) => csv.header.indexOf(n);
    const no = (id: string) => csv.rows.find(r => r[col('Finding ID')] === id)![col('Finding number')];
    const group = rec.groups.find(g => g.category === 'PEOPLE')!;
    expect(group.representatives.economic).toBe('F-010');
    const covers = `Finding ${no('F-010')} covers Finding ${no('F-034')}`;
    const docs = { report: costIqReport(i, { ...opts, view: 'client' }), consultant: costIqReport(i, { ...opts, view: 'consultant' }), brief: costIqBrief(i, opts) };
    for (const [name, doc] of Object.entries(docs)) {
      const text = JSON.stringify(doc);
      expect(text, name).toContain(covers);
      expect(doc.meta.version, name).toContain(`reconciliation ${RECONCILIATION_SCHEMA}`);
      expect(text, name).toContain('not a part of the total above');
      expect(text, name).not.toContain('Of which');
    }
    // The full report's own rows: the overlapped finding names its representative, the representative names what it covers.
    const report = JSON.stringify(docs.report);
    expect(report).toContain(`Overlaps Finding ${no('F-010')}; counted once`);
    expect(report).toContain(`Counted for Finding ${no('F-034')} too`);
    // The CSV names the representative and the schema on every row.
    expect(csv.rows.find(r => r[col('Finding ID')] === 'F-034')![col('Counted through finding number')]).toBe(no('F-010'));
    for (const r of csv.rows) expect(r[col('Reconciliation schema')]).toBe(RECONCILIATION_SCHEMA);
  });
});
