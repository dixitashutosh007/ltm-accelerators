/**
 * Value-model credibility fixes (30 Nov 2026), from the independent review:
 * VM1 evidence gating, VM2 F-033 and FinOps IQ overlap, VM3 F-011 activation and sizing, VM4 the practical total.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { checkReportInput, indicativeFor, type CostIqReportInput } from './support/cost-iq-phase2-support';
import { withSuppliedEvidence, withConsultantFeasibility } from '../src/accelerators/cost-iq/report';
import { evaluateIndicative, type FindingSizingInputs } from '../src/accelerators/cost-iq/indicative';
import { parseNonCloudEvidence } from '../src/accelerators/cost-iq/non-cloud-levers';

const require = createRequire(import.meta.url);
const adapter = require('../src/accelerators/cost-iq/evaluate.cjs');
const gate = require('../src/accelerators/cost-iq/evidence-gate.cjs');
const library = require('../src/accelerators/cost-iq/indicative-ranges.json');
const INPUTS = require('../src/accelerators/cost-iq/consultant-inputs.json');
const AREAS = ['Infrastructure', 'Applications', 'Network', 'Data', 'Vendors & Commercials'];

const BASE: Record<string, unknown> = {
  'CORE-01': ['ON_PREM', 'NETWORK', 'DATA', 'EXTERNAL'], 'CTX-01': 'GBP', 'CORE-04': '25M_50M',
  'CORE-05': ['INFRA', 'NETWORK', 'DATA', 'EXTERNAL', 'APPS'],
  'CORE-33': 'E', 'ADP-11': 1, 'ADP-75': 'UNMANAGED', 'ADP-79': 'UNGOVERNED', 'ADP-35': 'FIXED'
};
const F009 = ['asset inventory', 'utilization/capacity data', 'refresh/lifecycle plan'];
const run = (answers: Record<string, unknown>, evidence: Record<string, string[]> = {}) => adapter.evaluateCostIq({ answers, scope: { selectedAreas: AREAS }, evidence });
const input = (answers: Record<string, unknown>, evidence: Record<string, string[]> = {}, finops: any = null): CostIqReportInput =>
  ({ result: run(answers, evidence), answers, selectedAreas: AREAS, scope: adapter.scopeCounts({ answers, scope: { selectedAreas: AREAS } }), assessmentDate: '2026-11-30', currency: 'GBP', finops, finopsLinkedAt: null });
const finding = (r: any, id: string) => r.findings.find((f: any) => f.id === id);
const opp = (r: any, id: string) => r.opportunities.find((o: any) => o.findingId === id);
const line = (i: CostIqReportInput, id: string) => indicativeFor(i).lines.find(l => l.findingId === id);

describe('VM1 evidence gating', () => {
  it('a finding raised without evidence is a hypothesis: not evidence-supplied, and in no supported total', () => {
    const i = input(BASE);
    expect(finding(i.result, 'F-009').consultant.evidenceGate).toMatchObject({ status: 'hypothesis', supplied: [], missing: F009 });
    expect(opp(i.result, 'F-009').economic).toMatchObject({ status: 'evidence-required', quantificationAllowed: false });
    const ind = indicativeFor(i);
    expect(ind.lines.every(l => l.evidenceStatus === 'hypothesis')).toBe(true);
    expect(ind.total).not.toBeNull();
    expect(ind.supportedTotal).toBeNull();
    const { text, failures } = checkReportInput(i, 'client');
    expect(failures).toEqual([]);
    expect(text).toContain('Every range is a hypothesis: none of the evidence the findings name has been supplied yet');
  });

  it('an answer marker ("checked against data") raises confidence but supplies no named evidence', () => {
    const i = input({ ...BASE, 'EV:CORE-33': 'VALIDATED', 'EV:ADP-11': 'VALIDATED' });
    const f = finding(i.result, 'F-009');
    expect(f.consultant.confidence).toBe('high');
    expect(f.consultant.evidenceGate.status).toBe('hypothesis');
    expect(f.consultant.evidenceGate.answerEvidence).toMatchObject({ 'CORE-33': 'VALIDATED', 'ADP-11': 'VALIDATED' });
    expect(opp(i.result, 'F-009').economic.status).toBe('evidence-required');
    expect(indicativeFor(i).supportedTotal).toBeNull();
  });

  it('an answer whose key is an evidence phrase does not count as that evidence (the old phrase route is closed)', () => {
    const i = input({ ...BASE, 'asset inventory': 'yes', 'utilization/capacity data': 'yes', 'refresh/lifecycle plan': 'yes' });
    expect(finding(i.result, 'F-009').consultant.evidenceGate.status).toBe('hypothesis');
    expect(opp(i.result, 'F-009').economic.status).toBe('evidence-required');
  });

  it('partial evidence keeps the finding a hypothesis and out of the supported total', () => {
    const i = input(BASE, { 'F-009': [F009[0]] });
    expect(finding(i.result, 'F-009').consultant.evidenceGate).toMatchObject({ status: 'partial', supplied: [F009[0]], missing: F009.slice(1) });
    expect(opp(i.result, 'F-009').economic).toMatchObject({ status: 'evidence-required', missingEvidence: F009.slice(1) });
    expect(line(i, 'F-009')!.evidenceStatus).toBe('partial');
    expect(indicativeFor(i).supportedTotal).toBeNull();
    expect(checkReportInput(i, 'client').text).toContain('Hypothesis: 1 of 3 named evidence items supplied');
  });

  it('every named item supplied: evidence-supplied, and only that range enters the supported total', () => {
    const i = input(BASE, { 'F-009': F009 });
    expect(opp(i.result, 'F-009').economic.status).toBe('evidence-supplied');
    const ind = indicativeFor(i), l = ind.lines.find(x => x.findingId === 'F-009')!;
    expect(l.evidenceStatus).toBe('supplied');
    expect(ind.supportedTotal).toMatchObject({ shareLow: l.shareLow, shareHigh: l.shareHigh });
    expect(ind.supportedTotal!.shareHigh).toBeLessThan(ind.total!.shareHigh);
    const { text, failures } = checkReportInput(i, 'consultant');
    expect(failures).toEqual([]);
    expect(text).toContain('rests on findings whose named evidence the client has supplied');
    expect(text).toContain('Named evidence supplied: all 3 items');
  });

  it('unknown items never count, and the stored record refuses them', () => {
    const i = input(BASE, { 'F-009': ['a spreadsheet', ...F009.slice(0, 2)] });
    expect(finding(i.result, 'F-009').consultant.evidenceGate.status).toBe('partial');
    expect(parseNonCloudEvidence({ currency: 'GBP', levers: {}, evidence: { 'F-009': ['a spreadsheet'] } }).ok).toBe(false);
    expect(parseNonCloudEvidence({ currency: 'GBP', levers: {}, evidence: { 'X-1': [] } }).ok).toBe(false);
    expect(parseNonCloudEvidence({ currency: 'GBP', levers: {}, evidence: { 'F-009': F009 } })).toMatchObject({ ok: true, value: { evidence: { 'F-009': F009 } } });
  });

  it('several questions raising one finding map their markers to it, and the gate still needs its own items', () => {
    const answers = { ...BASE, 'CORE-01': [...(BASE['CORE-01'] as string[]), 'WORKFORCE'], 'ADP-80': 'NOT_MEASURED', 'ADP-81': 'HISTORIC', 'EV:ADP-80': 'EVIDENCED', 'EV:ADP-81': 'VALIDATED' };
    const r = adapter.evaluateCostIq({ answers, scope: { selectedAreas: [...AREAS, 'Workforce'] } });
    const g = finding(r, 'F-034').consultant.evidenceGate;
    expect(Object.keys(g.answerEvidence).sort()).toEqual(['ADP-80', 'ADP-81']);
    expect(g.required).toHaveLength(2);
    expect(g.status).toBe('hypothesis');
    const both = gate.requirementsFor('F-034');
    const r2 = adapter.evaluateCostIq({ answers, scope: { selectedAreas: [...AREAS, 'Workforce'] }, evidence: { 'F-034': both } });
    expect(finding(r2, 'F-034').consultant.evidenceGate.status).toBe('supplied');
  });

  it('evidence recorded after scoring gives the same gate as evidence given at scoring, and the report and sizing agree', () => {
    const atScoring = input(BASE, { 'F-009': F009 });
    const later = input(BASE);
    const merged = { ...later, result: withSuppliedEvidence(later.result, { 'F-009': F009 }, later.answers) };
    expect(finding(merged.result, 'F-009').consultant.evidenceGate).toEqual(finding(atScoring.result, 'F-009').consultant.evidenceGate);
    expect(opp(merged.result, 'F-009').economic).toEqual(opp(atScoring.result, 'F-009').economic);
    expect(indicativeFor(merged).supportedTotal).toEqual(indicativeFor(atScoring).supportedTotal);
    expect(checkReportInput(merged, 'client').failures).toEqual([]);
  });

  it('a result saved before the gate (no gate on its findings) reports every range as a hypothesis', () => {
    const i = input(BASE, { 'F-009': F009 });
    const old = { ...i, result: { ...i.result, findings: i.result.findings.map(({ consultant, ...f }: any) => f) } };
    expect(indicativeFor(old as any).supportedTotal).toBeNull();
    expect(checkReportInput(old as any, 'client').failures).toEqual([]);
  });
});

describe('VM2 F-033 and FinOps IQ', () => {
  const K = INPUTS.keys;
  const sizing = (answers: Record<string, unknown>) => {
    const r = run(answers);
    return Object.fromEntries(r.findings.map((f: any) => [f.id, { ...f.consultant, evidenceStatus: 'hypothesis', triggerQuestions: (f.activation?.evidenceSignals ?? []).map((s: any) => s.questionId) } as FindingSizingInputs]));
  };
  const ind = (answers: Record<string, unknown>, finopsQuantified: boolean) => evaluateIndicative(answers, run(answers).findings.map((f: any) => f.id), 'GBP', [], sizing(answers), { finopsQuantified });

  it('uses the keys the page records', () => {
    expect(library.finopsOverlap['F-033']).toEqual({ billingKey: K.dataPlatformBilling, directShareKey: K.dataPlatformDirectShare });
  });

  it('FinOps IQ owns the spend: F-033 is not sized again, and the decision is recorded', () => {
    const r = ind({ ...BASE, [K.dataPlatformBilling]: 'CLOUD_BILL' }, true);
    expect(r.lines.some(l => l.findingId === 'F-033')).toBe(false);
    expect(r.notSized).toContainEqual({ findingId: 'F-033', reason: 'finops' });
    expect(r.ownership).toEqual([expect.objectContaining({ findingId: 'F-033', owner: 'finops-iq', costIqShare: 0 })]);
  });

  it('Cost IQ owns the spend: the whole range stays', () => {
    const r = ind({ ...BASE, [K.dataPlatformBilling]: 'DIRECT' }, true);
    expect(r.lines.find(l => l.findingId === 'F-033')!.ownedShare).toBe(1);
    expect(r.ownership[0]).toMatchObject({ owner: 'cost-iq', costIqShare: 1 });
  });

  it('partial overlap: only the directly contracted share is sized', () => {
    const whole = ind({ ...BASE, [K.dataPlatformBilling]: 'DIRECT' }, true).lines.find(l => l.findingId === 'F-033')!;
    const part = ind({ ...BASE, [K.dataPlatformBilling]: 'MIXED', [K.dataPlatformDirectShare]: 40 }, true).lines.find(l => l.findingId === 'F-033')!;
    expect(part.ownedShare).toBe(0.4);
    expect(part.baseShare).toBeCloseTo(whole.baseShare * 0.4, 12);
    expect(part.shareHigh).toBeCloseTo(whole.shareHigh * 0.4, 12);
  });

  it('unknown overlap (FinOps IQ linked, billing not recorded or share missing): not counted here', () => {
    for (const extra of [{}, { [K.dataPlatformBilling]: 'MIXED' }, { [K.dataPlatformBilling]: 'MIXED', [K.dataPlatformDirectShare]: 140 }]) {
      const r = ind({ ...BASE, ...extra }, true);
      expect(r.lines.some(l => l.findingId === 'F-033')).toBe(false);
      expect(r.notSized).toContainEqual({ findingId: 'F-033', reason: 'overlap-unknown' });
      expect(r.ownership[0].owner).toBe('unknown');
    }
  });

  it('no quantified FinOps IQ result: Cost IQ owns it, whatever billing says', () => {
    for (const extra of [{}, { [K.dataPlatformBilling]: 'CLOUD_BILL' }]) {
      const r = ind({ ...BASE, ...extra }, false);
      expect(r.lines.find(l => l.findingId === 'F-033')!.ownedShare).toBe(1);
      expect(r.ownership[0]).toMatchObject({ owner: 'cost-iq' });
    }
    expect(indicativeFor(input(BASE, {}, null)).lines.some(l => l.findingId === 'F-033')).toBe(true);
  });

  it('suppressing F-033 leaves every other finding and the data category itself untouched', () => {
    const a = ind({ ...BASE, [K.dataPlatformBilling]: 'DIRECT' }, true), b = ind({ ...BASE, [K.dataPlatformBilling]: 'CLOUD_BILL' }, true);
    const others = (r: typeof a) => r.lines.filter(l => l.findingId !== 'F-033').map(l => [l.findingId, l.shareLow, l.shareHigh]);
    expect(others(b)).toEqual(others(a));
    expect(b.lines.length).toBe(a.lines.length - 1);
  });

  it('the report states who sizes the spend', () => {
    const i = input(BASE);
    const { text } = checkReportInput(i, 'client');
    expect(text).toContain('No FinOps IQ figure is linked to this assessment, so nothing else sizes this spend.');
  });
});

describe('VM3 F-011 activation and sizing', () => {
  const ONLY = { 'CORE-01': ['PUBLIC_CLOUD', 'EXTERNAL', 'ON_PREM'], 'CTX-01': 'GBP', 'CORE-04': '25M_50M', 'CORE-05': ['EXTERNAL', 'CLOUD', 'INFRA'] };
  const f011 = (answers: Record<string, unknown>) => {
    const i = input(answers);
    return { raised: !!finding(i.result, 'F-011'), ind: indicativeFor(i) };
  };

  it('raised only by cloud and SaaS commitment flexibility: an unquantified hypothesis, not sized against external services', () => {
    const r = f011({ ...ONLY, 'CORE-28': 'E' });
    expect(r.raised).toBe(true);
    expect(r.ind.lines.some(l => l.findingId === 'F-011')).toBe(false);
    expect(r.ind.notSized).toContainEqual({ findingId: 'F-011', reason: 'unquantified' });
  });

  it('raised only by generic supplier governance or procurement: unquantified', () => {
    for (const a of [{ 'CORE-37': 'LIMITED' }, { 'ADP-44': 'LOCKED' }, { 'ADP-48': 'LOCAL' }]) {
      const r = f011({ ...ONLY, ...a });
      expect(r.raised, JSON.stringify(a)).toBe(true);
      expect(r.ind.notSized, JSON.stringify(a)).toContainEqual({ findingId: 'F-011', reason: 'unquantified' });
    }
  });

  it('raised by managed-service or outsourcing answers: sized against external services', () => {
    for (const a of [{ 'ADP-35': 'FIXED' }, { 'ADP-14': 'FIXED' }, { 'ADP-36': 'NONE' }, { 'ADP-35': 'FIXED', 'CORE-28': 'E' }]) {
      const l = f011({ ...ONLY, ...a }).ind.lines.find(x => x.findingId === 'F-011');
      expect(l?.category, JSON.stringify(a)).toBe('EXTERNAL');
    }
  });

  it('external services outside the spend in scope: excluded, as before', () => {
    const r = f011({ ...ONLY, 'CORE-05': ['CLOUD', 'INFRA'], 'ADP-35': 'FIXED' });
    expect(r.ind.notSized).toContainEqual({ findingId: 'F-011', reason: 'excluded' });
  });

  it('a saved result without trigger detail is sized as before (no trigger list means no restriction)', () => {
    const r = evaluateIndicative({ ...ONLY }, ['F-011'], 'GBP', [], {});
    expect(r.lines.find(l => l.findingId === 'F-011')?.category).toBe('EXTERNAL');
  });
});

describe('VM4 practical total', () => {
  const answers = { ...BASE };
  const sized = () => indicativeFor(input(answers)).lines.filter(l => l.counted).map(l => l.findingId);
  const withRatings = (ratings: Record<string, string>, evidence: Record<string, string[]> = {}) => {
    const i = input(answers, evidence);
    return { i: { ...i, result: withConsultantFeasibility(i.result, ratings) }, ind: indicativeFor({ ...i, result: withConsultantFeasibility(i.result, ratings) }) };
  };

  it('all rated: complete, and the sum of the rated practical ranges', () => {
    const ids = sized();
    expect(ids.length).toBeGreaterThan(2);
    const { ind } = withRatings(Object.fromEntries(ids.map(id => [id, 'MEDIUM'])));
    expect(ind.practicalCoverage).toEqual({ rated: ids.length, sized: ids.length, complete: true });
    expect(ind.practicalTotal!.shareHigh).toBeCloseTo(ind.total!.shareHigh * 0.75, 12);
  });

  it('some rated: provisional, and unrated findings are not in it at their economic value', () => {
    const ids = sized();
    const { i, ind } = withRatings({ [ids[0]]: 'HIGH' });
    const rated = ind.lines.find(l => l.findingId === ids[0])!;
    expect(ind.practicalCoverage).toEqual({ rated: 1, sized: ids.length, complete: false });
    expect(ind.practicalTotal!.shareHigh).toBeCloseTo(rated.shareHigh, 12);
    expect(ind.practicalTotal!.shareHigh).toBeLessThan(ind.total!.shareHigh);
    const { text, failures } = checkReportInput(i, 'client');
    expect(failures).toEqual([]);
    expect(text.replace(/\s+/g, ' ')).toContain(`Provisional practical value, for the 1 of ${ids.length} sized findings`);
    expect(text).toContain('Practical value, provisional');
  });

  it('none rated: no practical total', () => {
    const { ind } = withRatings({});
    expect(ind.practicalTotal).toBeNull();
    expect(ind.practicalCoverage).toMatchObject({ rated: 0, complete: false });
  });

  it('zero feasibility: a practical total of zero, complete when all are blocked', () => {
    const ids = sized();
    const { ind } = withRatings(Object.fromEntries(ids.map(id => [id, 'BLOCKED'])));
    expect(ind.practicalTotal).toMatchObject({ shareLow: 0, shareHigh: 0 });
    expect(ind.practicalCoverage.complete).toBe(true);
  });

  it('a rating on a finding with no economic range adds nothing and is not counted as coverage', () => {
    const a2 = { ...answers, 'ADP-69': 'INCONSISTENT' };
    const i = input(a2);
    expect(indicativeFor(i).notSized).toContainEqual({ findingId: 'F-024', reason: 'enabler' });
    const ind = indicativeFor({ ...i, result: withConsultantFeasibility(i.result, { 'F-024': 'HIGH' }) });
    expect(ind.practicalTotal).toBeNull();
    expect(ind.practicalCoverage.rated).toBe(0);
  });

  it('mixed evidence and feasibility: the practical total follows ratings, the supported total follows evidence', () => {
    const ids = sized();
    const unratedSupplied = 'F-009', ratedHypothesis = ids.find(id => id !== 'F-009')!;
    const { i, ind } = withRatings({ [ratedHypothesis]: 'LOW' }, { 'F-009': F009 });
    const sup = ind.lines.find(l => l.findingId === unratedSupplied)!, rated = ind.lines.find(l => l.findingId === ratedHypothesis)!;
    expect(ind.supportedTotal!.shareHigh).toBeCloseTo(sup.shareHigh, 12);
    expect(ind.practicalTotal!.shareHigh).toBeCloseTo(rated.shareHigh * 0.5, 12);
    expect(checkReportInput(i, 'consultant').failures).toEqual([]);
  });
});
