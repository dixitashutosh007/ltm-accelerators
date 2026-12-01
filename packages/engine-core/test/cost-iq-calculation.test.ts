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
import { appendCalculation, buildCalculation, calculationFor, readCalculations, reportInputFromCalculation, MAX_CALCULATIONS_BYTES, type CalculationRecord } from '../src/accelerators/cost-iq/calculation';
import { costIqBacklog, costIqBrief, costIqReport, indicativeFor, withConsultantFeasibility, withSuppliedEvidence, type CostIqReportInput } from '../src/accelerators/cost-iq/report';
import { indicativeFigures, INDICATIVE_LIBRARY } from '../src/accelerators/cost-iq/indicative';
import CONSULTANT_INPUTS from '../src/accelerators/cost-iq/consultant-inputs.json' with { type: 'json' };
import MASTER_CONFIG from '../src/accelerators/cost-iq/canon/config/master-v6.6.json' with { type: 'json' };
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
// The evidence gate is CommonJS and reads the gates through require.
const GATES = require('../src/accelerators/cost-iq/canon/config/opportunity-recommendation-gates-v7.1.0.json');
const K = INPUTS.keys;

const AREAS = ['Infrastructure', 'Applications', 'Network', 'Data', 'Vendors & Commercials'];
const ANSWERS: Record<string, unknown> = {
  'CORE-01': ['ON_PREM', 'NETWORK', 'DATA', 'EXTERNAL'], 'CTX-01': 'GBP', 'CORE-04': '25M_50M',
  'CORE-05': ['INFRA', 'NETWORK', 'DATA', 'EXTERNAL', 'APPS'],
  'CORE-33': 'E', 'ADP-11': 1, 'ADP-75': 'UNMANAGED', 'ADP-79': 'UNGOVERNED', 'ADP-35': 'FIXED',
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
    expect(calc.versions).toMatchObject({ indicativeLibraryVersion: '1.2.0', consultantInputsVersion: '1.1.0', engineVersion: release.ENGINE_VERSION });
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
    expect(client).toBe(`Cost IQ methodology ${check.versions.methodologyVersion}`);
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
    expect(costIqReport(i, { ...opts, view: 'client' }).meta.version).toBe('Cost IQ methodology 6.7.1');
    expect(costIqReport(i, { ...opts, view: 'consultant' }).meta.version).toContain('Cost IQ 6.7.1 · release COSTIQ-1.1.0');
    expect(costIqReport(i, { ...opts, view: 'consultant' }).meta.version).toContain('sizing library 1.0.0');
  });

  it('a later revision under another release says what the assessment was completed under', () => {
    const record = completed({ releaseId: 'COSTIQ-1.1.0', methodologyVersion: '6.7.1' });
    const i = reportInput(record);
    expect(costIqReport(i, { ...opts, view: 'client' }).meta.version).toBe(`Cost IQ methodology 6.7.1, sized under ${check.versions.methodologyVersion}`);
    expect(costIqReport(i, { ...opts, view: 'consultant' }).meta.version).toContain('completed under COSTIQ-1.1.0');
  });
});

describe('D2 revisions, and what is refused', () => {
  const tamper = (record: CalculationRecord, edit: (revs: any[]) => void): CalculationRecord => {
    const env = JSON.parse(record.calculationsJson!);
    const revs = JSON.parse(gunzipSync(Buffer.from(env.revisions, 'base64')).toString('utf8'));
    edit(revs);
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
    expect(calculationFor(tamper(r, revs => { revs[0].calculation.indicative.total.high *= 2; }))).toMatchObject({ ok: false, error: 'calculation_invalid', detail: 'calculation digest does not match its content' });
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
    expect(MAX_CALCULATIONS_BYTES).toBeGreaterThan(r.calculationsJson!.length * 10);
  });
});

describe('Phase 1 corrections survive in the stored calculation (C1 to C5)', () => {
  const ind = () => indicativeFor(reportInput(completed()));
  it('C1, C4: F-033 is sized on its recorded base, never on the general data category; VM2: only the directly contracted share', () => {
    const l = ind().lines.find(x => x.findingId === 'F-033')!;
    expect(l).toMatchObject({ baseKind: 'recorded', recordedSpend: 2_000_000, ownedShare: 0.4, baseLow: 800_000 });
    expect(ind().lines.filter(x => x.findingId === 'F-033')).toHaveLength(1);
  });
  it('C2, C5: a finding is practical only with its evidence supplied and a rating; F-033 is rated but has no evidence, so it is not', () => {
    const i = ind();
    expect(i.lines.find(x => x.findingId === 'F-009')).toMatchObject({ evidenceStatus: 'supplied', feasibility: 'MEDIUM' });
    expect(i.lines.find(x => x.findingId === 'F-009')!.practicalLow).not.toBeNull();
    expect(i.lines.find(x => x.findingId === 'F-033')).toMatchObject({ evidenceStatus: 'hypothesis', feasibility: 'HIGH', practicalLow: null, practicalHigh: null });
    expect(i.practicalCoverage.complete).toBe(false);
  });
  it('C3: supplied evidence is reported as supplied and not verified, never as measured', () => {
    const text = JSON.stringify(costIqReport(reportInput(completed()), { ...opts, view: 'client' }));
    expect(text).toMatch(/not (verified|audited)/i);
    expect(text).not.toMatch(/measured saving from the evidence/i);
  });
});
