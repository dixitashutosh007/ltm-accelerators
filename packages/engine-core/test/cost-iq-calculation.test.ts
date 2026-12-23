/**
 * Phase 2, increment 1 (D2, D3): a completed assessment's report is reproduced from the calculation stored at completion,
 * whatever later happens to rates, shares, factors, evidence rules, ownership rules or versions; and a missing or invalid
 * calculation is refused, never replaced with today's rules.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { gunzipSync, gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { appendCalculation, buildCalculation, calculationFor, calculationSummary, readCalculations, reportInputFromCalculation, stableJson, MAX_CALCULATIONS_BYTES, type CalculationRecord } from '../src/accelerators/cost-iq/calculation';
import { createHash } from 'node:crypto';
import { costIqBacklog, costIqBrief, costIqReport, indicativeFor, resolveCostIqField, withConsultantFeasibility, withSuppliedEvidence, type CostIqReportInput } from '../src/accelerators/cost-iq/report';
import { indicativeFigures, INDICATIVE_LIBRARY } from '../src/accelerators/cost-iq/indicative';
import CONSULTANT_INPUTS from '../src/accelerators/cost-iq/consultant-inputs.json' with { type: 'json' };
import MASTER_CONFIG from '../src/accelerators/cost-iq/canon/config/master-v6.6.json' with { type: 'json' };
import DELIVERY_LIBRARY from '../src/accelerators/cost-iq/delivery-library.json' with { type: 'json' };
import PUBLISHED_REFERENCES from '../src/accelerators/cost-iq/published-references.json' with { type: 'json' };
import { checkCostIqReport } from '../src/report-checks/accelerators';
import { evaluateFinOpsIqV3 } from '../src/accelerators/finops-iq/v3/evaluate';
import { costIqSummary } from '../src/accelerators/finops-iq/v3/cost-iq-summary';

const require = createRequire(import.meta.url);
const adapter = require('../src/accelerators/cost-iq/evaluate.cjs');
const release = require('../src/accelerators/cost-iq/release.cjs');
// The same module instances the sizing and the report read (ESM), so changing them below changes the live rules.
const library = INDICATIVE_LIBRARY as any;
const INPUTS = CONSULTANT_INPUTS as any;
const MASTER = MASTER_CONFIG as any;
const DELIVERY = DELIVERY_LIBRARY as any;
const REFERENCES = PUBLISHED_REFERENCES as any;
// The evidence gate is CommonJS and reads the gates through require.
const GATES = require('../src/accelerators/cost-iq/canon/config/opportunity-recommendation-gates-v7.1.0.json');
const K = INPUTS.keys;

const AREAS = ['Infrastructure', 'Applications', 'Network', 'Data', 'Vendors & Commercials'];
const ANSWERS: Record<string, unknown> = {
  'CORE-01': ['ON_PREM', 'NETWORK', 'DATA', 'EXTERNAL'], 'CTX-01': 'GBP', 'CORE-04': '25M_50M',
  'CORE-05': ['INFRA', 'NETWORK', 'DATA', 'EXTERNAL', 'APPS'],
  'CORE-33': 'E', 'ADP-11': 1, 'ADP-75': 'UNMANAGED', 'ADP-79': 'UNGOVERNED', 'ADP-14': 'FIXED',
  // C1 and VM2: F-033 on its recorded data platform spend, 40% contracted directly beside a quantified FinOps IQ line.
  [K.dataPlatformSpend]: 2_000_000, [K.dataPlatformBilling]: 'MIXED', [K.dataPlatformDirectShare]: 40
};
const F009 = ['asset inventory', 'utilization/capacity data', 'refresh/lifecycle plan'];
const LEVERS = { currency: 'GBP', levers: {}, evidence: { 'F-009': F009 }, feasibility: { 'F-009': 'MEDIUM', 'F-033': 'HIGH' } };

const SCENARIOS: any[] = JSON.parse(readFileSync(join(__dirname, '../../../docs/cio-readiness/finops-iq/design/reference-scenarios.json'), 'utf8')).scenarios;
const CODE: Record<string, string> = { R: 'run', W: 'walk', C: 'crawl', N: 'not_yet', U: 'unknown' };
const REPORTS = ['cost_by_owner', 'forecast', 'anomaly_alerts', 'unit_cost_trend', 'commitment_coverage'];
const UN08: Record<string, any> = { run: REPORTS, walk: REPORTS.slice(0, 3), crawl: REPORTS.slice(0, 1), not_yet: [], unknown: 'unknown' };
const SUMMARY = SCENARIOS.map(sc => costIqSummary(evaluateFinOpsIqV3({ mode: sc.mode, facts: sc.inputs.facts, answers: Object.fromEntries(Object.entries<string>(sc.inputs.answers).map(([q, c]) => [q, q === 'UN-08' ? UN08[CODE[c]] : CODE[c]])), assessmentDate: '2026-10-14' } as any))).find(s => s.status === 'quantified')!;

const check = release.validateRelease();
const ctx = (over: Record<string, unknown> = {}) => ({ revision: 1, previousRevision: null, basis: 'completion' as const, reason: 'completed' as const, createdAt: '2026-12-01T10:00:00Z', createdBy: 'consultant@example.com', release: check.release, versions: check.versions, ...over });

/** A record completed as the assessment service completes it, with calculation revision 1. */
function completed(over: Partial<CalculationRecord> = {}): CalculationRecord {
  const result = adapter.evaluateCostIq({ answers: ANSWERS, scope: { selectedAreas: AREAS } });
  const record: CalculationRecord = {
    assessmentId: 'CIQ-CALC-0001', answersJson: JSON.stringify(ANSWERS), selectedAreasJson: JSON.stringify(AREAS), resultJson: JSON.stringify(result),
    leverEvidenceJson: JSON.stringify(LEVERS), finopsSummaryJson: JSON.stringify(SUMMARY), finopsAssessmentId: 'FIQ-1', clientCurrency: 'GBP',
    completedAt: '2026-12-01T10:00:00Z', releaseId: check.versions.releaseId, methodologyVersion: check.versions.methodologyVersion, ...over
  };
  const appended = appendCalculation({ calculationsJson: null }, buildCalculation(record, ctx()));
  if (!appended.ok) throw new Error(appended.error);
  return { ...record, calculationsJson: appended.calculationsJson };
}

const reportInput = (record: CalculationRecord, revision?: number) => {
  const found = calculationFor(record, revision);
  if (!found.ok) throw new Error(found.detail);
  return reportInputFromCalculation(record, found.calc, { scope: adapter.scopeCounts({ answers: ANSWERS, scope: { selectedAreas: AREAS } }), assessmentDate: '2026-12-01' });
};
/** How the report service built its input before snapshots: from the live rules. */
const liveInput = (record: CalculationRecord): CostIqReportInput => {
  let result = JSON.parse(record.resultJson!);
  result = withConsultantFeasibility(result, LEVERS.feasibility);
  result = withSuppliedEvidence(result, LEVERS.evidence, ANSWERS);
  return { result, answers: ANSWERS, selectedAreas: AREAS, scope: { shown: 0, answered: 0 }, assessmentDate: '2026-12-01', currency: 'GBP', finops: SUMMARY, nonCloud: null };
};
const opts = { client: 'Example Client', preparedBy: 'LTM consultant', dataProvidedBy: 'Example Client' };
const outputs = (i: CostIqReportInput) => ({
  figures: [...indicativeFigures(indicativeFor(i))],
  client: JSON.stringify(costIqReport(i, { ...opts, view: 'client' })),
  consultant: JSON.stringify(costIqReport(i, { ...opts, view: 'consultant' })),
  brief: JSON.stringify(costIqBrief(i, opts)),
  backlog: JSON.stringify(costIqBacklog(i, 'consultant'))
});

/** Runs `fn` with the live libraries changed, and puts them back. */
function withLiveChanges<T>(fn: () => T): T {
  const saved = JSON.stringify({ findings: library.findings, categoryShares: library.categoryShares, finopsOverlap: library.finopsOverlap, factors: INPUTS.feasibility.factors, gate: GATES.findingGates['F-009'].evidenceRequired, master: MASTER.manifest.masterVersion, releaseId: MASTER.manifest.releaseId });
  try {
    for (const f of Object.values<any>(library.findings)) f.rate = [f.rate[0] * 2, f.rate[1] * 2];
    library.categoryShares.INFRA += 10;
    delete library.finopsOverlap['F-033'];
    INPUTS.feasibility.factors.MEDIUM = 0.1; INPUTS.feasibility.factors.HIGH = 0.2;
    GATES.findingGates['F-009'].evidenceRequired.push('a new evidence item');
    MASTER.manifest.masterVersion = '9.9.9'; MASTER.manifest.releaseId = 'COSTIQ-9.9.9';
    return fn();
  } finally {
    const s = JSON.parse(saved);
    for (const [id, f] of Object.entries<any>(s.findings)) library.findings[id].rate = f.rate;
    library.categoryShares.INFRA = s.categoryShares.INFRA;
    library.finopsOverlap['F-033'] = s.finopsOverlap['F-033'];
    Object.assign(INPUTS.feasibility.factors, s.factors);
    GATES.findingGates['F-009'].evidenceRequired.splice(0, Infinity, ...s.gate);
    MASTER.manifest.masterVersion = s.master; MASTER.manifest.releaseId = s.releaseId;
  }
}

describe('D2 the calculation stored at completion', () => {
  const record = completed();
  const calc = (readCalculations(record) as any).revisions[0];

  it('records the versions, the parameters, the evidence gates, feasibility, ownership and the money', () => {
    expect(calc).toMatchObject({ revision: 1, previousRevision: null, basis: 'completion', reason: 'completed', assessmentId: 'CIQ-CALC-0001' });
    expect(calc.versions).toEqual(check.versions);
    expect(calc.versions).toMatchObject({ indicativeLibraryVersion: '1.3.0', consultantInputsVersion: '1.3.0', engineVersion: release.ENGINE_VERSION });
    expect(calc.parameters.indicativeLibrary.findings['F-033'].rate).toEqual(library.findings['F-033'].rate);
    expect(calc.parameters.consultantInputs.feasibility.factors).toEqual(INPUTS.feasibility.factors);
    const f009 = calc.calculation.findings.find((f: any) => f.id === 'F-009').consultant;
    expect(f009.evidenceGate).toMatchObject({ status: 'supplied', missing: [] });
    expect(f009.feasibility).toBe('MEDIUM');
    expect(calc.calculation.indicative.ownership).toEqual([expect.objectContaining({ findingId: 'F-033', owner: 'shared', costIqShare: 0.4 })]);
    expect(calc.calculation.finops).toEqual(SUMMARY);
    expect(calc.inputs).toMatchObject({ finopsAssessmentId: 'FIQ-1', currency: 'GBP' });
    expect(calc.digest).toMatch(/^[0-9a-f]{64}$/);
  });

  it('gives the same report as the live rules on the day it is made', () => {
    expect(outputs(reportInput(record)).figures).toEqual(outputs(liveInput(record)).figures);
  });

  it('keeps every figure, the evidence gates, feasibility and ownership when rates, shares, factors, gate rules, ownership rules and versions change', () => {
    const before = outputs(reportInput(record));
    const after = withLiveChanges(() => {
      // The live rules really did move: recomputing now would give other money, gates and ownership.
      const live = liveInput(record);
      expect(indicativeFor(live).total).not.toEqual(indicativeFor(reportInput(record)).total);
      expect(live.result.findings.find(f => f.id === 'F-009')!.consultant!.evidenceGate!.status).toBe('partial');
      return outputs(reportInput(record));
    });
    expect(after).toEqual(before);
    const i = reportInput(record);
    expect(indicativeFor(i).ownership[0]).toMatchObject({ owner: 'shared', costIqShare: 0.4 });
    expect(i.result.findings.find(f => f.id === 'F-009')!.consultant!.evidenceGate!.status).toBe('supplied');
  });

  it('passes the report checks against the stored figures, not recomputed ones', () => {
    withLiveChanges(() => {
      const i = reportInput(record);
      for (const view of ['client', 'consultant'] as const) expect(checkCostIqReport(costIqReport(i, { ...opts, view }), i, view, '2026-12-01').failures).toEqual([]);
      expect(checkCostIqReport(costIqBrief(i, opts), i, 'client', '2026-12-01', 'brief').failures).toEqual([]);
    });
  });

  it('prints the assumption rates and factors the calculation used (A-12, A-13, A-16)', () => {
    const before = JSON.stringify(costIqReport(reportInput(record), { ...opts, view: 'consultant' }).sections.find(s => s.id === 'assumptions') ?? null);
    const rate = `${Math.round(library.findings['F-033'].rate[0] * 100)}% to ${Math.round(library.findings['F-033'].rate[1] * 100)}%`;
    expect(before).toContain(rate);
    const after = withLiveChanges(() => JSON.stringify(costIqReport(reportInput(record), { ...opts, view: 'consultant' }).sections.find(s => s.id === 'assumptions') ?? null));
    expect(after).toEqual(before);
  });
});

describe('D3 the versions on the report are the calculation\'s', () => {
  it('shows the methodology and release the assessment was sized under, not the ones this build carries', () => {
    const record = completed();
    const meta = (i: CostIqReportInput) => [costIqReport(i, { ...opts, view: 'client' }).meta.version, costIqReport(i, { ...opts, view: 'consultant' }).meta.version, costIqBrief(i, opts).meta.version];
    const [client, consultant, brief] = withLiveChanges(() => meta(reportInput(record)));
    expect(client).toBe(`Cost IQ methodology ${check.versions.methodologyVersion} · reconciliation cost-iq-reconciliation/1`);
    expect(brief).toBe(client);
    expect(consultant).toContain(`release ${check.versions.releaseId}`);
    expect(consultant).toContain(`engine ${release.ENGINE_VERSION}`);
    expect(consultant).toContain('calculation 1');
    expect(consultant).not.toContain('9.9.9');
  });

  it('an assessment completed under an older methodology keeps showing it', () => {
    const old = { ...check.versions, releaseId: 'COSTIQ-1.1.0', methodologyVersion: '6.7.1', indicativeLibraryVersion: '1.0.0' };
    const record0 = completed({ releaseId: 'COSTIQ-1.1.0', methodologyVersion: '6.7.1', calculationsJson: null } as any);
    const appended = appendCalculation({ calculationsJson: null }, buildCalculation(record0, ctx({ versions: old, release: { ...check.release, releaseId: 'COSTIQ-1.1.0' } })));
    const record = { ...record0, calculationsJson: (appended as any).calculationsJson };
    const i = reportInput(record);
    expect(costIqReport(i, { ...opts, view: 'client' }).meta.version).toBe('Cost IQ methodology 6.7.1 · reconciliation cost-iq-reconciliation/1');
    expect(costIqReport(i, { ...opts, view: 'consultant' }).meta.version).toContain('Cost IQ 6.7.1 · release COSTIQ-1.1.0');
    expect(costIqReport(i, { ...opts, view: 'consultant' }).meta.version).toContain('sizing library 1.0.0');
  });

  it('a later revision under another release says what the assessment was completed under', () => {
    const record = completed({ releaseId: 'COSTIQ-1.1.0', methodologyVersion: '6.7.1' });
    const i = reportInput(record);
    expect(costIqReport(i, { ...opts, view: 'client' }).meta.version).toBe(`Cost IQ methodology 6.7.1, sized under ${check.versions.methodologyVersion} · reconciliation cost-iq-reconciliation/1`);
    expect(costIqReport(i, { ...opts, view: 'consultant' }).meta.version).toContain('completed under COSTIQ-1.1.0');
  });
});

describe('D2 revisions, and what is refused', () => {
  /** Rewrites the stored history (expanded, then stored as a plain list, the format written before the follow-up). */
  const tamper = (record: CalculationRecord, edit: (revs: any[], env: any) => void): CalculationRecord => {
    const env = JSON.parse(record.calculationsJson!);
    const revs = JSON.parse(JSON.stringify((readCalculations(record) as any).revisions));
    edit(revs, env);
    return { ...record, calculationsJson: JSON.stringify({ ...env, revisions: gzipSync(Buffer.from(JSON.stringify(revs))).toString('base64') }) };
  };

  it('a later revision is appended; the earlier one is kept and can still be reported', () => {
    const r1 = completed();
    const changed = { ...r1, leverEvidenceJson: JSON.stringify({ ...LEVERS, feasibility: { 'F-009': 'LOW', 'F-033': 'HIGH' } }) };
    const r2calc = buildCalculation(changed, ctx({ revision: 2, previousRevision: 1, basis: 'revision', reason: 'lever_evidence' }));
    const appended = appendCalculation(r1, r2calc);
    expect(appended.ok).toBe(true);
    const r2 = { ...changed, calculationsJson: (appended as any).calculationsJson };
    const read = readCalculations(r2) as any;
    expect(read.revisions.map((r: any) => [r.revision, r.previousRevision, r.basis])).toEqual([[1, null, 'completion'], [2, 1, 'revision']]);
    expect(read.revisions[0]).toEqual((readCalculations(r1) as any).revisions[0]);
    const f = (i: CostIqReportInput) => indicativeFor(i).lines.find(l => l.findingId === 'F-009')!.feasibility;
    expect(f(reportInput(r2))).toBe('LOW');
    expect(f(reportInput(r2, 1))).toBe('MEDIUM');
    expect(appendCalculation(r2, r2calc)).toEqual({ ok: false, error: 'calculation revision out of order' });
  });

  it('a missing calculation is refused: nothing is computed with today\'s rules in its place', () => {
    expect(calculationFor({ ...completed(), calculationsJson: null })).toMatchObject({ ok: false, error: 'calculation_missing' });
    expect(calculationFor({ ...completed(), calculationsJson: '' })).toMatchObject({ ok: false, error: 'calculation_missing' });
  });

  it('an unreadable, altered or mismatched calculation is refused', () => {
    const r = completed();
    expect(calculationFor({ ...r, calculationsJson: 'not json' })).toMatchObject({ ok: false, error: 'calculation_invalid' });
    expect(calculationFor({ ...r, calculationsJson: JSON.stringify({ schema: 'other' }) })).toMatchObject({ ok: false, error: 'calculation_invalid' });
    // A figure changed after the fact breaks the digest.
    // Caught while reading the history (final corrections), before any revision is selected.
    expect(calculationFor(tamper(r, revs => { revs[0].calculation.indicative.total.high *= 2; }))).toMatchObject({ ok: false, error: 'calculation_invalid', detail: expect.stringMatching(/digest does not match its content/) });
    expect(calculationFor(tamper(r, revs => { revs[0].parameters.indicativeLibrary.findings['F-033'].rate = [0.5, 0.9]; }))).toMatchObject({ ok: false, error: 'calculation_invalid' });
    // Inputs other than the ones it was made from.
    expect(calculationFor({ ...r, answersJson: JSON.stringify({ ...ANSWERS, 'CORE-04': 'GT1B' }) })).toMatchObject({ ok: false, error: 'calculation_invalid' });
    expect(calculationFor({ ...r, assessmentId: 'CIQ-OTHER-01' })).toMatchObject({ ok: false, error: 'calculation_invalid', detail: 'calculation belongs to another assessment' });
    // The current revision must match the record's evidence and FinOps IQ summary.
    expect(calculationFor({ ...r, leverEvidenceJson: null })).toMatchObject({ ok: false, error: 'calculation_invalid', detail: 'the assessment changed after its current calculation' });
    expect(calculationFor({ ...r, finopsSummaryJson: null })).toMatchObject({ ok: false, error: 'calculation_invalid' });
    expect(calculationFor(r, 7)).toMatchObject({ ok: false, error: 'calculation_revision_not_found' });
  });

  it('refuses another revision rather than outgrow the record', () => {
    const r = completed();
    const next = buildCalculation(r, ctx({ revision: 2, previousRevision: 1, basis: 'revision', reason: 'lever_evidence' }));
    expect(appendCalculation(r, next, 100)).toEqual({ ok: false, error: 'calculation_history_full' });
    // Room for a working history: ten revisions fit, because unchanged parameters and delivery packages are stored once.
    let rec = r;
    for (let n = 2; n <= 10; n++) {
      const a = appendCalculation(rec, buildCalculation(rec, ctx({ revision: n, previousRevision: n - 1, basis: 'revision', reason: 'lever_evidence' })));
      expect(a.ok, `revision ${n}`).toBe(true);
      rec = { ...rec, calculationsJson: (a as any).calculationsJson };
    }
    expect(rec.calculationsJson!.length).toBeLessThan(MAX_CALCULATIONS_BYTES);
    expect((readCalculations(rec) as any).revisions).toHaveLength(10);
  });
});

describe('Phase 1 corrections survive in the stored calculation (C1 to C5)', () => {
  const ind = () => indicativeFor(reportInput(completed()));
  it('C1, C4: F-033 is sized on its recorded base, never on the general data category; VM2: only the directly contracted share', () => {
    const l = ind().lines.find(x => x.findingId === 'F-033')!;
    // WP2 B-1: on the spend band alone the recorded base gives a share of spend and no amount.
    expect(l).toMatchObject({ baseKind: 'recorded', recordedSpend: 2_000_000, ownedShare: 0.4, baseLow: null, low: null, high: null });
    expect(l.shareHigh).toBeGreaterThan(0);
    expect(ind().lines.filter(x => x.findingId === 'F-033')).toHaveLength(1);
    // With the exact annual spend recorded, the directly contracted part is the amount sized.
    const exact = completed({ answersJson: JSON.stringify({ ...ANSWERS, [K.spend]: 30_000_000 }), resultJson: JSON.stringify(adapter.evaluateCostIq({ answers: { ...ANSWERS, [K.spend]: 30_000_000 }, scope: { selectedAreas: AREAS } })) });
    expect(indicativeFor(reportInput(exact)).lines.find(x => x.findingId === 'F-033')).toMatchObject({ baseKind: 'recorded', recordedSpend: 2_000_000, ownedShare: 0.4, baseLow: 800_000 });
  });
  it('C2, C5: a finding is practical only with its evidence supplied and a rating; F-033 is rated but has no evidence, so it is not', () => {
    const i = ind();
    expect(i.lines.find(x => x.findingId === 'F-009')).toMatchObject({ evidenceStatus: 'supplied', feasibility: 'MEDIUM' });
    expect(i.lines.find(x => x.findingId === 'F-009')!.practicalShareLow).not.toBeNull();
    expect(i.lines.find(x => x.findingId === 'F-033')).toMatchObject({ evidenceStatus: 'hypothesis', feasibility: 'HIGH', practicalShareLow: null, practicalLow: null, practicalHigh: null });
    expect(i.practicalCoverage.complete).toBe(false);
  });
  it('C3: supplied evidence is reported as supplied and not verified, never as measured', () => {
    const text = JSON.stringify(costIqReport(reportInput(completed()), { ...opts, view: 'client' }));
    expect(text).toMatch(/not (verified|audited)/i);
    expect(text).not.toMatch(/measured saving from the evidence/i);
  });
});

/**
 * Increment 1 follow-up: the report values beyond the sizing (delivery durations and effort, the published reference and the
 * benchmark range, the answers to confirm, the scope counts) are fixed with the calculation; the history must be an
 * unbroken chain; and history written by Increment 1 stays readable.
 */
describe('Follow-up: delivery, references and scope are fixed with the calculation', () => {
  const WITH_REVENUE = { ...ANSWERS, 'CORE-03': '500M_1B' };
  const record = () => completed({ answersJson: JSON.stringify(WITH_REVENUE), resultJson: JSON.stringify(adapter.evaluateCostIq({ answers: WITH_REVENUE, scope: { selectedAreas: AREAS } })) });
  const input = (r: CalculationRecord, scope = { shown: 0, answered: 0 }) => { const f = calculationFor(r) as any; return reportInputFromCalculation(r, f.calc, { scope, assessmentDate: '2026-12-01' }); };
  const consultant = (i: CostIqReportInput) => JSON.stringify(costIqReport(i, { ...opts, view: 'consultant' }));
  const live = (r: CalculationRecord): CostIqReportInput => ({ ...liveInput(r), answers: WITH_REVENUE, result: withSuppliedEvidence(withConsultantFeasibility(JSON.parse(r.resultJson!), LEVERS.feasibility), LEVERS.evidence, WITH_REVENUE) });

  it('records them: scope counts, reference, benchmark range, answers to confirm, and the packages of this assessment\'s recommendations only', () => {
    const r = record(), calc = (readCalculations(r) as any).revisions[0];
    const recs = JSON.parse(r.resultJson!).recommendations.map((x: any) => x.id);
    expect(calc.report.scope).toEqual({ ...adapter.scopeCounts({ answers: WITH_REVENUE, scope: { selectedAreas: AREAS } }), areasAvailable: Object.keys(MASTER.settings.selection.areas).length });
    expect(calc.report.references).toEqual({ version: REFERENCES.version, spendToRevenue: REFERENCES.spendToRevenue });
    expect(calc.report.benchmark).toMatchObject({ low: expect.any(Number) });
    expect(calc.report.delivery.version).toBe(DELIVERY.version);
    expect(calc.report.delivery.packages.map((p: any) => p.recommendationId).sort()).toEqual(recs.filter((id: string) => DELIVERY.packages.some((p: any) => p.recommendationId === id)).sort());
    expect(calc.report.delivery.packages.length).toBeLessThan(DELIVERY.packages.length);
  });

  it('1. a change to the live delivery library does not change historical durations, effort or offerings', () => {
    const r = record();
    const before = { report: consultant(input(r)), backlog: JSON.stringify(costIqBacklog(input(r), 'consultant')) };
    const saved = JSON.stringify(DELIVERY.packages);
    try {
      for (const p of DELIVERY.packages) { p.offeringName = `${p.offeringName} (renamed)`; for (const w of p.workstreams) { w.durationWeeks = w.durationWeeks.map((n: number) => n * 5); w.effortFteWeeks = w.effortFteWeeks.map((n: number) => n * 5); } }
      expect(consultant(live(r))).toContain('(renamed)');
      expect(consultant(input(r))).toEqual(before.report);
      expect(JSON.stringify(costIqBacklog(input(r), 'consultant'))).toEqual(before.backlog);
    } finally { DELIVERY.packages.splice(0, Infinity, ...JSON.parse(saved)); }
  });

  it('2. a change to the published references does not change the historical benchmark', () => {
    const r = record();
    const before = consultant(input(r));
    const fig = (i: CostIqReportInput, f: string) => resolveCostIqField(i, f);
    const was = [fig(input(r), 'benchmark.average'), fig(input(r), 'benchmark.low'), fig(input(r), 'benchmark.high')];
    const saved = JSON.stringify({ s: REFERENCES.spendToRevenue, b: REFERENCES.bandsUsd });
    try {
      REFERENCES.spendToRevenue.averagePercent = 42; REFERENCES.spendToRevenue.source = 'Another publisher';
      for (const k of Object.keys(REFERENCES.bandsUsd.revenue)) REFERENCES.bandsUsd.revenue[k] = REFERENCES.bandsUsd.revenue[k].map((n: number | null) => (n == null ? n : n * 3));
      expect(fig(live(r), 'benchmark.average')).toBe(42);
      expect(fig(live(r), 'benchmark.low')).not.toBe(was[1]);
      expect([fig(input(r), 'benchmark.average'), fig(input(r), 'benchmark.low'), fig(input(r), 'benchmark.high')]).toEqual(was);
      expect(consultant(input(r))).toEqual(before);
    } finally { const x = JSON.parse(saved); Object.assign(REFERENCES.spendToRevenue, x.s); REFERENCES.bandsUsd = x.b; }
  });

  it('3. a change to the current scope-count logic does not change the historical scope counts', () => {
    const r = record(), calc = (readCalculations(r) as any).revisions[0];
    // The report service passes the counts the current logic gives today; the calculation's own are used instead.
    const i = input(r, { shown: 999, answered: 998 });
    expect(i.scope).toEqual(calc.report.scope);
    expect(resolveCostIqField(i, 'scope.shown')).toBe(calc.report.scope.shown);
    const saved = JSON.stringify(MASTER.settings.selection.areas);
    try {
      MASTER.settings.selection.areas['A new area'] = { label: 'A new area' };
      expect(resolveCostIqField(i, 'scope.areasAvailable')).toBe(calc.report.scope.areasAvailable);
      expect(consultant(input(r, { shown: 1, answered: 1 }))).toEqual(consultant(input(r)));
    } finally { MASTER.settings.selection.areas = JSON.parse(saved); }
  });

  it('names the delivery and reference versions in the consultant edition', () => {
    const v = costIqReport(input(record()), { ...opts, view: 'consultant' }).meta.version;
    expect(v).toContain(`delivery library ${DELIVERY.version}`);
    expect(v).toContain(`references ${REFERENCES.version}`);
  });
});

describe('Follow-up: the revision history must be an unbroken chain', () => {
  const two = () => {
    const r1 = completed();
    const a = appendCalculation(r1, buildCalculation(r1, ctx({ revision: 2, previousRevision: 1, basis: 'revision', reason: 'lever_evidence' }))) as any;
    return { ...r1, calculationsJson: a.calculationsJson };
  };
  const rewrite = (record: CalculationRecord, edit: (revs: any[], env: any) => void): CalculationRecord => {
    const env = JSON.parse(record.calculationsJson!);
    const revs = JSON.parse(JSON.stringify((readCalculations(record) as any).revisions));
    edit(revs, env);
    return { ...record, calculationsJson: JSON.stringify({ ...env, revisions: gzipSync(Buffer.from(JSON.stringify(revs))).toString('base64') }) };
  };
  const cases: Array<[string, (revs: any[], env: any) => void, RegExp]> = [
    ['a gap in the numbering', revs => { revs[1].revision = 3; }, /not numbered in sequence/],
    ['revision 1 following another', revs => { revs[0].previousRevision = 0; }, /revision 1 does not follow/],
    ['a later revision not following the one before', revs => { revs[1].previousRevision = null; }, /revision 2 does not follow revision 1/],
    ['a later revision claiming to be the completion', revs => { revs[1].basis = 'completion'; }, /revision 2: basis completion/],
    ['revision 1 that is neither completion nor retrospective', revs => { revs[0].basis = 'revision'; }, /revision 1: basis revision/],
    ['a revision of another assessment', revs => { revs[1].assessmentId = 'CIQ-OTHER-01'; }, /belongs to another assessment/],
    ['a current revision that is not the last', (_r, env) => { env.current = 1; }, /current revision does not match/],
    ['a count that does not match', (_r, env) => { env.count = 5; }, /count does not match/],
    ['a revision dropped from the middle', (revs, env) => { revs.splice(0, 1); env.count = 1; env.current = 2; }, /not numbered in sequence/],
    ['an unknown revision schema', revs => { revs[1].schema = 'other'; }, /schema not recognised/]
  ];
  it.each(cases)('6. rejects %s, and the report fails closed', (_name, edit, why) => {
    const bad = rewrite(two(), edit);
    const read = readCalculations(bad);
    expect(read.ok).toBe(false);
    expect((read as any).error).toMatch(why);
    expect(calculationFor(bad)).toMatchObject({ ok: false, error: 'calculation_invalid' });
    expect(appendCalculation(bad, buildCalculation(bad, ctx({ revision: 3, previousRevision: 2, basis: 'revision', reason: 'lever_evidence' }))).ok).toBe(false);
  });

  it('rejects a stored block that is referenced but missing', () => {
    const r = two();
    const env = JSON.parse(r.calculationsJson!);
    const body = JSON.parse(gunzipSync(Buffer.from(env.revisions, 'base64')).toString('utf8'));
    body.shared = {};
    const bad = { ...r, calculationsJson: JSON.stringify({ ...env, revisions: gzipSync(Buffer.from(JSON.stringify(body))).toString('base64') }) };
    expect(calculationFor(bad)).toMatchObject({ ok: false, error: 'calculation_invalid' });
  });

  it('stores each unchanged block once, and every revision still verifies on its own digest', () => {
    const r = two();
    const env = JSON.parse(r.calculationsJson!);
    const body = JSON.parse(gunzipSync(Buffer.from(env.revisions, 'base64')).toString('utf8'));
    expect(Object.keys(body.shared)).toHaveLength(3);
    expect(body.revisions.every((x: any) => typeof x.parameters.$shared === 'string')).toBe(true);
    expect(calculationFor(r, 1).ok).toBe(true);
    expect(calculationFor(r, 2).ok).toBe(true);
  });
});

describe('Follow-up: history written by Increment 1 stays readable (7)', () => {
  const FIXTURE = JSON.parse(readFileSync(join(__dirname, 'fixtures/cost-iq-calculation-increment1.json'), 'utf8'));
  const rec: CalculationRecord = FIXTURE.record;

  it('reads both revisions, verifies them, and reports the figures it reported then', () => {
    const read = readCalculations(rec) as any;
    expect(read.ok).toBe(true);
    expect(read.revisions.map((r: any) => [r.revision, r.previousRevision, r.basis])).toEqual([[1, null, 'completion'], [2, 1, 'revision']]);
    expect(read.revisions[0].report).toBeUndefined();
    for (const n of [1, 2]) expect(calculationFor(rec, n).ok, `revision ${n}`).toBe(true);
    const f = calculationFor(rec) as any;
    const i = reportInputFromCalculation(rec, f.calc, { scope: FIXTURE.scopeThen, assessmentDate: '2026-12-01' });
    expect([...indicativeFigures(indicativeFor(i))]).toEqual(FIXTURE.figuresThen);
    for (const view of ['client', 'consultant'] as const) expect(checkCostIqReport(costIqReport(i, { ...opts, view }), i, view, '2026-12-01').failures).toEqual([]);
  });

  it('says in the consultant edition that delivery, references and scope come from the current libraries', () => {
    const f = calculationFor(rec) as any;
    const i = reportInputFromCalculation(rec, f.calc, { scope: FIXTURE.scopeThen, assessmentDate: '2026-12-01' });
    expect(costIqReport(i, { ...opts, view: 'consultant' }).meta.version).toContain('delivery, references and scope counts from the current libraries (not recorded with this calculation)');
    expect(i.scope).toEqual(FIXTURE.scopeThen);
  });

  it('takes a new revision on top, written in the current format, with the old revisions unchanged', () => {
    const before = (readCalculations(rec) as any).revisions;
    const a = appendCalculation(rec, buildCalculation(rec, ctx({ revision: 3, previousRevision: 2, basis: 'revision', reason: 'lever_evidence' }))) as any;
    expect(a.ok).toBe(true);
    const after = (readCalculations({ calculationsJson: a.calculationsJson }) as any).revisions;
    expect(after.slice(0, 2)).toEqual(before);
    expect(after[2].report).toBeDefined();
  });
});

/**
 * Final corrections: every revision and every shared block is verified whenever the history is read, so one altered revision
 * invalidates the whole history; the R-003 package resolved beside a linked FinOps IQ result is stored and reused.
 */
describe('Final corrections: the whole history is verified on read', () => {
  const two = () => {
    const r1 = completed();
    const a = appendCalculation(r1, buildCalculation(r1, ctx({ revision: 2, previousRevision: 1, basis: 'revision', reason: 'lever_evidence' }))) as any;
    return { ...r1, calculationsJson: a.calculationsJson } as CalculationRecord;
  };
  /** Edits the stored (deduplicated) body as written, then re-encodes it. */
  const editStored = (record: CalculationRecord, edit: (body: any) => void): CalculationRecord => {
    const env = JSON.parse(record.calculationsJson!);
    const body = JSON.parse(gunzipSync(Buffer.from(env.revisions, 'base64')).toString('utf8'));
    edit(body);
    return { ...record, calculationsJson: JSON.stringify({ ...env, revisions: gzipSync(Buffer.from(JSON.stringify(body))).toString('base64') }) };
  };
  const failsClosed = (bad: CalculationRecord, why: RegExp) => {
    const read = readCalculations(bad);
    expect(read.ok).toBe(false);
    expect((read as any).error).toMatch(why);
    expect(calculationFor(bad)).toMatchObject({ ok: false, error: 'calculation_invalid' });
    expect(calculationFor(bad, 1)).toMatchObject({ ok: false, error: 'calculation_invalid' });
    expect(calculationFor(bad, 2)).toMatchObject({ ok: false, error: 'calculation_invalid' });
    expect(calculationSummary(bad)).toMatchObject({ status: 'invalid' });
    expect(appendCalculation(bad, buildCalculation(bad, ctx({ revision: 3, previousRevision: 2, basis: 'revision', reason: 'lever_evidence' }))).ok).toBe(false);
  };

  it('the untouched history reads, and both revisions verify', () => {
    const r = two();
    expect(readCalculations(r).ok).toBe(true);
    expect(calculationSummary(r)).toMatchObject({ status: 'recorded', current: 2 });
  });

  it('1, 5, 6. revision 1 altered while revision 2 is intact: the whole history, the current revision and any append are refused', () => {
    const bad = editStored(two(), body => { body.revisions[0].calculation.indicative.total.high += 1; });
    failsClosed(bad, /revision 1: digest does not match its content/);
  });

  it('2. an altered shared parameter block is refused', () => {
    const bad = editStored(two(), body => { body.shared[body.revisions[0].parameters.$shared].indicativeLibrary.findings['F-033'].rate = [0.5, 0.9]; });
    failsClosed(bad, /shared block does not match its reference/);
  });

  it('3. an altered shared delivery block is refused', () => {
    const bad = editStored(two(), body => { body.shared[body.revisions[0].report.delivery.$shared].packages[0].workstreams[0].durationWeeks = [40, 50]; });
    failsClosed(bad, /shared block does not match its reference/);
  });

  it('4. a referenced shared block that is missing is refused', () => {
    const bad = editStored(two(), body => { delete body.shared[body.revisions[1].report.references.$shared]; });
    failsClosed(bad, /referenced shared block is missing/);
  });

  it('an altered shared block stored under a fresh reference still fails, on the revisions\' own digests', () => {
    const bad = editStored(two(), body => {
      const old = body.revisions[0].parameters.$shared;
      const block = body.shared[old];
      block.consultantInputs.feasibility.factors.MEDIUM = 0.99;
      const id = createHash('sha256').update(stableJson(block), 'utf8').digest('hex');
      body.shared[id] = block; delete body.shared[old];
      for (const r of body.revisions) r.parameters.$shared = id;
    });
    failsClosed(bad, /revision 1: digest does not match its content/);
  });

  it('the plain-list history written by Increment 1 still reads and verifies in full', () => {
    const rec = JSON.parse(readFileSync(join(__dirname, 'fixtures/cost-iq-calculation-increment1.json'), 'utf8')).record;
    expect(readCalculations(rec)).toMatchObject({ ok: true, current: 2 });
  });
});

describe('Final corrections: the R-003 review package resolved beside FinOps IQ is stored', () => {
  const g = JSON.parse(readFileSync(join(__dirname, '../../../docs/cio-readiness/cost-iq/goldens.json'), 'utf8')).clients.find((c: any) => c.id === 'profile: cloud-heavy');
  const answers = { ...g.answers, 'CTX-01': 'GBP' };
  const base = (finops: any): CalculationRecord => {
    const areas = Object.keys(MASTER.settings.selection.areas);
    const result = adapter.evaluateCostIq({ answers, scope: { selectedAreas: areas } });
    expect(result.recommendations.some((x: any) => x.id === 'R-003')).toBe(true);
    const record: CalculationRecord = { assessmentId: 'CIQ-R003-0001', answersJson: JSON.stringify(answers), selectedAreasJson: JSON.stringify(areas), resultJson: JSON.stringify(result), finopsSummaryJson: finops ? JSON.stringify(finops) : null, finopsAssessmentId: finops ? 'FIQ-1' : null, clientCurrency: 'GBP', completedAt: '2026-12-01T10:00:00Z', releaseId: check.versions.releaseId, methodologyVersion: check.versions.methodologyVersion };
    const a = appendCalculation({ calculationsJson: null }, buildCalculation(record, ctx())) as any;
    return { ...record, calculationsJson: a.calculationsJson };
  };
  const first = (r: CalculationRecord) => (readCalculations(r) as any).revisions[0];
  const input = (r: CalculationRecord) => { const f = calculationFor(r) as any; return reportInputFromCalculation(r, f.calc, { scope: { shown: 0, answered: 0 }, assessmentDate: '2026-12-01' }); };
  /** The calculation as an earlier version of the R-003 logic would have stored it, re-hashed as the server would have. */
  const madeEarlier = (r: CalculationRecord): CalculationRecord => {
    const calc = JSON.parse(JSON.stringify(first(r)));
    const p = calc.report.delivery.resolved['R-003'];
    p.offeringName = 'FinOps IQ Result Review (earlier wording)';
    p.workstreams[0].durationWeeks = [2, 3]; p.workstreams[0].effortFteWeeks = [1, 2];
    p.sow.deliverables = ['Review note', 'Evidence register'];
    const { digest, ...body } = calc;
    calc.digest = createHash('sha256').update(stableJson(body), 'utf8').digest('hex');
    const a = appendCalculation({ calculationsJson: null }, calc) as any;
    return { ...r, calculationsJson: a.calculationsJson };
  };

  it('stores the resolved package when a quantified FinOps IQ result is linked, and nothing extra when it is not', () => {
    const linked = first(base(SUMMARY));
    expect(linked.calculation.finops).toMatchObject({ status: 'quantified' });
    expect(Object.keys(linked.report.delivery.resolved)).toEqual(['R-003']);
    expect(linked.report.delivery.resolved['R-003']).toMatchObject({ recommendationId: 'R-003', offeringName: 'Review of the Linked FinOps IQ Result', sow: { deliverables: ['Review note'] } });
    expect(first(base(null)).report.delivery.resolved).toEqual({});
  });

  it('historical reports and backlogs use the stored package, not today\'s R-003 logic', () => {
    const r = madeEarlier(base(SUMMARY));
    const i = input(r);
    const consultant = JSON.stringify(costIqReport(i, { ...opts, view: 'consultant' }));
    expect(consultant).toContain('FinOps IQ Result Review (earlier wording)');
    expect(consultant).toContain('Evidence register');
    expect(consultant).not.toContain('Review of the Linked FinOps IQ Result');
    expect(JSON.stringify(costIqBacklog(i, 'consultant'))).toContain('FinOps IQ Result Review (earlier wording)');
    // A report built without a calculation uses today's code.
    const live: CostIqReportInput = { ...i, calculation: null };
    expect(JSON.stringify(costIqReport(live, { ...opts, view: 'consultant' }))).toContain('Review of the Linked FinOps IQ Result');
    for (const view of ['client', 'consultant'] as const) expect(checkCostIqReport(costIqReport(i, { ...opts, view }), i, view, '2026-12-01').failures).toEqual([]);
  });

  it('a change to the live delivery library\'s R-003 entry leaves the stored resolved package as it was', () => {
    const r = base(SUMMARY);
    const before = JSON.stringify(costIqReport(input(r), { ...opts, view: 'consultant' }));
    const lib = DELIVERY.packages.find((p: any) => p.recommendationId === 'R-003');
    const saved = JSON.stringify(lib);
    try { lib.sow.objectives = ['Changed']; lib.offeringType = 'other'; expect(JSON.stringify(costIqReport(input(r), { ...opts, view: 'consultant' }))).toEqual(before); }
    finally { Object.assign(lib, JSON.parse(saved)); }
  });
});

describe('Final corrections: calculation and renderer versions are named separately', () => {
  it('the consultant edition names the stored calculation engine and the current report renderer; the client edition stays short', () => {
    const r = completed();
    const f = calculationFor(r) as any;
    const i = reportInputFromCalculation(r, f.calc, { scope: { shown: 0, answered: 0 }, assessmentDate: '2026-12-01' });
    const older = { ...i, calculation: { ...i.calculation!, versions: { ...i.calculation!.versions, engineVersion: '10.2.0' } } };
    const v = costIqReport(older, { ...opts, view: 'consultant' }).meta.version;
    expect(v).toContain('calculation engine 10.2.0');
    expect(v).toContain(`report renderer ${release.ENGINE_VERSION}`);
    // WP2.2 (B-2) owner decision (ii): a calculation made before engine 10.7.0 keeps the version line it was issued with.
    expect(v).not.toContain('reconciliation');
    expect(v).not.toMatch(/(^|· )engine /);
    expect(costIqReport(older, { ...opts, view: 'client' }).meta.version).toBe(`Cost IQ methodology ${check.versions.methodologyVersion}`);
    // The same calculation under 10.7.0 or later names the reconciliation schema in both editions.
    expect(costIqReport(i, { ...opts, view: 'consultant' }).meta.version).toContain('reconciliation cost-iq-reconciliation/1');
    expect(costIqReport(i, { ...opts, view: 'client' }).meta.version).toBe(`Cost IQ methodology ${check.versions.methodologyVersion} · reconciliation cost-iq-reconciliation/1`);
  });
});
