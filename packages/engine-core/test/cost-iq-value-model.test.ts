/**
 * Value-model credibility fixes (30 Nov 2026), from the independent review:
 * VM1 evidence gating, VM2 F-033 and FinOps IQ overlap, VM3 F-011 activation and sizing, VM4 the practical total.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { checkReportInput, indicativeFor, type CostIqReportInput } from './support/cost-iq-phase2-support';
import { withSuppliedEvidence, withConsultantFeasibility, costIqBrief } from '../src/accelerators/cost-iq/report';
import { walkSegments } from '../src/report/model';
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
    // WP2.1: such keys are not questions or consultant inputs, so the engine refuses the input outright.
    expect(() => input({ ...BASE, 'asset inventory': 'yes', 'utilization/capacity data': 'yes', 'refresh/lifecycle plan': 'yes' })).toThrow(adapter.CostIqInputError);
    expect(() => input({ ...BASE, _evidence: { 'F-009': F009 } })).toThrow(/answers\._evidence reserved_key/);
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
    // WP2.1: the engine refuses requirement evidence that is not an item of the finding, rather than dropping it.
    expect(() => input(BASE, { 'F-009': ['a spreadsheet', ...F009.slice(0, 2)] })).toThrow(/evidence invalid_evidence/);
    expect(finding(input(BASE, { 'F-009': F009.slice(0, 2) }).result, 'F-009').consultant.evidenceGate.status).toBe('partial');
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

describe('VM2 and C1: F-033 ownership and its recorded data-platform base', () => {
  const K = INPUTS.keys;
  const DP = { 'BASE:DATA_PLATFORM_SPEND': 2_000_000 };
  // WP2 B-1: an amount needs the exact annual spend in scope; on the band alone F-033 is a share of spend with no amount.
  const EXACT = { [K.spend]: 30_000_000 };
  // Findings come from the questions only; the consultant's BASE: inputs are left out of the scoring run so the sizing below
  // can still be shown values the input contract refuses (WP2.1), as a stored record from before the contract may hold them.
  const questionsOnly = (a: Record<string, unknown>) => Object.fromEntries(Object.entries(a).filter(([k]) => !k.startsWith('BASE:')));
  const sizing = (answers: Record<string, unknown>) => {
    const r = run(questionsOnly(answers));
    return Object.fromEntries(r.findings.map((f: any) => [f.id, { ...f.consultant, evidenceStatus: 'hypothesis', triggerQuestions: (f.activation?.evidenceSignals ?? []).map((s: any) => s.questionId) } as FindingSizingInputs]));
  };
  const ind = (answers: Record<string, unknown>, finopsQuantified: boolean) => evaluateIndicative(answers, run(questionsOnly(answers)).findings.map((f: any) => f.id), 'GBP', [], sizing(answers), { finopsQuantified });
  const f033 = (r: ReturnType<typeof ind>) => r.lines.find(l => l.findingId === 'F-033');
  const reason = (r: ReturnType<typeof ind>) => r.notSized.find(n => n.findingId === 'F-033')?.reason;

  it('uses the keys the page records', () => {
    expect(library.finopsOverlap['F-033']).toEqual({ billingKey: K.dataPlatformBilling, directShareKey: K.dataPlatformDirectShare });
    expect(library.recordedBase['F-033'].spendKey).toBe(K.dataPlatformSpend);
  });

  it('missing data-platform spend: no range, and never the general data category in its place', () => {
    for (const fin of [false, true]) {
      const r = ind({ ...BASE, [K.dataPlatformBilling]: 'DIRECT' }, fin);
      expect(f033(r)).toBeUndefined();
      expect(reason(r)).toBe('base-missing');
    }
    // The general data category is still in scope for other findings; F-033 simply has no base.
    expect(ind(BASE, false).lines.some(l => l.findingId === 'F-033')).toBe(false);
  });

  it('valid direct-contract spend: the existing rate applied to that amount alone, as money only with the exact spend (B-1)', () => {
    const r = ind({ ...BASE, ...DP, ...EXACT, [K.dataPlatformBilling]: 'DIRECT' }, true), l = f033(r)!;
    expect(l).toMatchObject({ baseKind: 'recorded', recordedSpend: 2_000_000, ownedShare: 1, baseLow: 2_000_000, baseHigh: 2_000_000 });
    expect(l.rateLow).toBeGreaterThanOrEqual(library.findings['F-033'].rate[0]); expect(l.rateHigh).toBeLessThanOrEqual(library.findings['F-033'].rate[1]);
    expect(l.low).toBe(Math.round(2_000_000 * l.rateLow)); expect(l.high).toBe(Math.round(2_000_000 * l.rateHigh));
    expect(library.findings['F-033'].rate).toEqual([0.05, 0.12]);
    // B-1: the same finding on the spend band alone has the same rate and base, as a share of spend with no amount.
    const banded = f033(ind({ ...BASE, ...DP, [K.dataPlatformBilling]: 'DIRECT' }, true))!;
    expect(banded).toMatchObject({ baseKind: 'recorded', recordedSpend: 2_000_000, ownedShare: 1, rateLow: l.rateLow, rateHigh: l.rateHigh, baseLow: null, baseHigh: null, low: null, high: null });
    expect(banded.shareHigh).toBeGreaterThan(0);
  });

  it('cloud-bill ownership: FinOps IQ sizes it and Cost IQ does not', () => {
    const r = ind({ ...BASE, ...DP, [K.dataPlatformBilling]: 'CLOUD_BILL' }, true);
    expect(f033(r)).toBeUndefined();
    expect(reason(r)).toBe('finops');
    expect(r.ownership[0]).toMatchObject({ owner: 'finops-iq', costIqShare: 0 });
  });

  it('mixed spend with a valid direct share: only the directly contracted part is sized', () => {
    const l = f033(ind({ ...BASE, ...DP, ...EXACT, [K.dataPlatformBilling]: 'MIXED', [K.dataPlatformDirectShare]: 40 }, true))!;
    expect(l).toMatchObject({ ownedShare: 0.4, recordedSpend: 2_000_000, baseLow: 800_000 });
    expect(l.high).toBe(Math.round(800_000 * l.rateHigh));
    expect(f033(ind({ ...BASE, ...DP, [K.dataPlatformBilling]: 'MIXED', [K.dataPlatformDirectShare]: 40 }, true))).toMatchObject({ ownedShare: 0.4, recordedSpend: 2_000_000, baseLow: null, high: null });
  });

  it('mixed spend with an invalid or missing share: unknown ownership, not sized', () => {
    for (const sh of [undefined, 140, -5, 'x']) {
      const r = ind({ ...BASE, ...DP, [K.dataPlatformBilling]: 'MIXED', ...(sh === undefined ? {} : { [K.dataPlatformDirectShare]: sh }) }, true);
      expect(f033(r), String(sh)).toBeUndefined();
      expect(reason(r), String(sh)).toBe('overlap-unknown');
    }
  });

  it('unknown overlap (FinOps IQ linked, billing not recorded): not sized, even with an amount', () => {
    const r = ind({ ...BASE, ...DP }, true);
    expect(reason(r)).toBe('overlap-unknown');
  });

  it('zero, negative or non-numeric amounts give no range', () => {
    // WP2.1: the input contract refuses the negative and non-numeric amounts before scoring; the sizing still gives no range
    // for them, which is what a record saved before the contract would show.
    for (const v of [-1_000_000, 'two million', '']) expect(() => run({ ...BASE, [K.dataPlatformSpend]: v }), String(v)).toThrow(adapter.CostIqInputError);
    for (const v of [0, -1_000_000, 'two million', '', null]) {
      const r = ind({ ...BASE, [K.dataPlatformSpend]: v, [K.dataPlatformBilling]: 'DIRECT' }, false);
      expect(f033(r), String(v)).toBeUndefined();
      expect(reason(r), String(v)).toBe('base-missing');
    }
  });

  it('an amount larger than the in-scope spend, or with no spend band, gives no range', () => {
    expect(reason(ind({ ...BASE, [K.dataPlatformSpend]: 90_000_000 }, false))).toBe('base-exceeds-spend');
    const { 'CORE-04': _, ...noBand } = BASE;
    expect(reason(ind({ ...noBand, ...DP }, false))).toBe('base-no-reference');
  });

  it('no FinOps IQ result linked: Cost IQ owns the recorded amount, whatever billing says', () => {
    for (const extra of [{}, { [K.dataPlatformBilling]: 'CLOUD_BILL' }]) {
      const l = f033(ind({ ...BASE, ...DP, ...extra }, false))!;
      expect(l).toMatchObject({ ownedShare: 1, recordedSpend: 2_000_000 });
    }
  });

  it('suppressing or re-basing F-033 leaves every other finding untouched', () => {
    const a = ind({ ...BASE, ...DP, [K.dataPlatformBilling]: 'DIRECT' }, true), b = ind({ ...BASE, ...DP, [K.dataPlatformBilling]: 'CLOUD_BILL' }, true);
    const others = (r: typeof a) => r.lines.filter(l => l.findingId !== 'F-033').map(l => [l.findingId, l.shareLow, l.shareHigh, l.low, l.high]);
    expect(others(b)).toEqual(others(a));
    expect(others(ind(BASE, false))).toEqual(others(a));
  });

  it('totals add the recorded amount exactly, in money', () => {
    const r = ind({ ...BASE, ...DP, ...EXACT, [K.dataPlatformBilling]: 'DIRECT' }, true);
    const counted = r.lines.filter(l => l.counted);
    expect(r.total!.low).toBe(counted.reduce((t, l) => t + l.low!, 0));
    expect(r.total!.high).toBe(counted.reduce((t, l) => t + l.high!, 0));
  });

  it('the report states the recorded base, its owner and its limits, and passes the checks', () => {
    const i = input({ ...BASE, ...DP, ...EXACT });
    const { text, failures } = checkReportInput(i, 'client');
    expect(failures).toEqual([]);
    expect(text).toContain('Recorded');
    expect(text).toContain('entered by the consultant and not verified by LTM');
    expect(text).toContain('The general data category is not used for this range');
    expect(text).toContain('A-19');
    // B-1: on the band alone the base is named without an amount, and the report says why.
    const banded = checkReportInput(input({ ...BASE, ...DP }), 'client');
    expect(banded.failures).toEqual([]);
    expect(banded.text).toContain('entered by the consultant and not verified by LTM. Without the exact annual technology spend in scope, it is set against the spend band and given as a share of spend in scope, with no amount.');
    expect(text).toContain('No FinOps IQ figure is linked to this assessment, so nothing else sizes this spend.');
    const missing = checkReportInput(input(BASE), 'client');
    expect(missing.failures).toEqual([]);
    expect(missing.text).toContain('none was recorded');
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


describe('C2 practical estimate: evidence supplied and a feasibility rating', () => {
  // The exact annual spend is recorded, so the practical estimate carries money (WP2 B-1).
  const answers = { ...BASE, [INPUTS.keys.spend]: 30_000_000 };
  const counted = () => indicativeFor(input(answers)).lines.filter(l => l.counted).map(l => l.findingId);
  const evidenceFor = (ids: string[]) => Object.fromEntries(ids.map(id => [id, gate.requirementsFor(id)]));
  const build = (ratings: Record<string, string>, evidence: Record<string, string[]>) => {
    const i = input(answers);
    const result = withConsultantFeasibility(withSuppliedEvidence(i.result, evidence, i.answers), ratings);
    const j = { ...i, result };
    return { i: j, ind: indicativeFor(j) };
  };

  it('all counted findings with evidence supplied and rated: complete', () => {
    const ids = counted();
    expect(ids.length).toBeGreaterThan(2);
    const { ind } = build(Object.fromEntries(ids.map(id => [id, 'MEDIUM'])), evidenceFor(ids));
    expect(ind.practicalCoverage).toEqual({ counted: ids.length, evidenceSupplied: ids.length, rated: ids.length, eligible: ids.length, complete: true });
    expect(ind.practicalTotal!.shareHigh).toBeCloseTo(ind.total!.shareHigh * 0.75, 12);
  });

  it('evidence supplied but not rated: not in the practical estimate', () => {
    const ids = counted();
    const { ind } = build({}, evidenceFor(ids));
    expect(ind.practicalTotal).toBeNull();
    expect(ind.practicalCoverage).toMatchObject({ evidenceSupplied: ids.length, rated: 0, eligible: 0, complete: false });
  });

  it('rated but no evidence supplied: not in the practical estimate, and the report says why', () => {
    const ids = counted();
    const { i, ind } = build(Object.fromEntries(ids.map(id => [id, 'HIGH'])), {});
    expect(ind.practicalTotal).toBeNull();
    expect(ind.practicalCoverage).toMatchObject({ evidenceSupplied: 0, rated: ids.length, eligible: 0 });
    const { text, failures } = checkReportInput(i, 'client');
    expect(failures).toEqual([]);
    expect(text).toContain('No practical estimate is given yet: it needs a finding with its named evidence supplied and a feasibility rating');
  });

  it('partial evidence with a rating: not in the practical estimate', () => {
    const { ind } = build({ 'F-009': 'HIGH' }, { 'F-009': [F009[0]] });
    expect(ind.lines.find(l => l.findingId === 'F-009')!.evidenceStatus).toBe('partial');
    expect(ind.practicalTotal).toBeNull();
  });

  it('mixed states: only findings with both count, the total is provisional, and its coverage is stated', () => {
    const ids = counted();
    const [both, ratedOnly, evidenceOnly] = ids;
    const { i, ind } = build({ [both]: 'LOW', [ratedOnly]: 'HIGH' }, evidenceFor([both, evidenceOnly]));
    const l = ind.lines.find(x => x.findingId === both)!;
    expect(ind.practicalCoverage).toEqual({ counted: ids.length, evidenceSupplied: 2, rated: 2, eligible: 1, complete: false });
    expect(ind.practicalTotal!.shareHigh).toBeCloseTo(l.shareHigh * 0.5, 12);
    expect(ind.practicalTotal!.high).toBe(l.practicalHigh);
    const { text, failures } = checkReportInput(i, 'client');
    expect(failures).toEqual([]);
    const t = text.replace(/\s+/g, ' ');
    expect(t).toContain('Provisional practical estimate, covering only findings with named evidence supplied and a feasibility rating');
    expect(t).toContain(`of the ${ids.length} counted findings, 2 have their named evidence supplied, 2 are rated for feasibility, and 1 have both`);
    expect(t).toContain('Practical estimate, provisional');
  });

  it('no finding satisfies both: no practical estimate', () => {
    const ids = counted();
    const { ind } = build({ [ids[0]]: 'HIGH' }, evidenceFor([ids[1]]));
    expect(ind.practicalTotal).toBeNull();
    expect(ind.practicalCoverage.eligible).toBe(0);
  });

  it('zero feasibility: a practical estimate of zero, complete when every counted finding has both', () => {
    const ids = counted();
    const { ind } = build(Object.fromEntries(ids.map(id => [id, 'BLOCKED'])), evidenceFor(ids));
    expect(ind.practicalTotal).toMatchObject({ shareLow: 0, shareHigh: 0, low: 0, high: 0 });
    expect(ind.practicalCoverage.complete).toBe(true);
  });

  it('old saved results without an evidence status: hypotheses, so ratings give no practical estimate', () => {
    const ids = counted();
    const i = input(answers);
    const old = { ...i.result, findings: i.result.findings.map(({ consultant, ...f }: any) => f) };
    const j = { ...i, result: withConsultantFeasibility(old as any, Object.fromEntries(ids.map(id => [id, 'HIGH']))) };
    const r = indicativeFor(j);
    expect(r.lines.every(l => l.evidenceStatus === 'hypothesis')).toBe(true);
    expect(r.practicalTotal).toBeNull();
    expect(r.practicalCoverage).toMatchObject({ rated: ids.length, eligible: 0 });
    expect(checkReportInput(j, 'client').failures).toEqual([]);
  });

  it('a rating on a finding with no economic range adds nothing and is not counted', () => {
    const a2 = { ...answers, 'ADP-69': 'INCONSISTENT' };
    const i = input(a2);
    expect(indicativeFor(i).notSized).toContainEqual({ findingId: 'F-024', reason: 'enabler' });
    const r = indicativeFor({ ...i, result: withConsultantFeasibility(withSuppliedEvidence(i.result, evidenceFor(['F-024']), a2), { 'F-024': 'HIGH' }) });
    expect(r.practicalTotal).toBeNull();
    expect(r.practicalCoverage.rated).toBe(0);
  });
});

describe('C3 financial terms in the report and the CIO brief', () => {
  const ids = () => indicativeFor(input(BASE)).lines.filter(l => l.counted).map(l => l.findingId);
  const all = (view: 'client' | 'consultant', evidence: Record<string, string[]>) => {
    const i = input(BASE);
    const j = { ...i, result: withSuppliedEvidence(i.result, evidence, i.answers) };
    return { j, text: checkReportInput(j, view).text.replace(/\s+/g, ' ') };
  };
  const briefText = (j: CostIqReportInput) => {
    const doc = costIqBrief(j, { client: 'Example Client', preparedBy: 'LTM', dataProvidedBy: 'Example Client' });
    const out: string[] = [];
    walkSegments(doc, (s: any) => out.push(typeof s === 'string' ? s : s.text));
    return out.join(' ').replace(/\s+/g, ' ');
  };
  const OLD = [/replaces? (?:a|the|its) range with a measured figure/i, /measured figure replaces/i, /turns its range into a measured figure/i, /replaced by a measured figure/i, /measured figures that replace the indicative ranges/i, /until the evidence below gives a measured figure/i];

  for (const view of ['client', 'consultant'] as const) {
    it(`${view} report: no wording says supplied evidence produces a measured figure, and the terms are defined`, () => {
      const { text } = all(view, Object.fromEntries(ids().map(id => [id, gate.requirementsFor(id)])));
      for (const re of OLD) expect(text, String(re)).not.toMatch(re);
      expect(text).toContain('An indicative range is replaced only by a measured opportunity calculated from the client\'s own data');
      expect(text).toContain('the software-licence lever outside SaaS (from the client\'s licence reconciliation)');
      expect(text).toContain('it does not by itself make the range a measured saving, and LTM does not verify the evidence');
      expect(text).toContain('Evidence supplied is not evidence verified: LTM does not audit it');
      expect(text).toContain('Named evidence supplied: all');
      expect(text).toContain('The range is still an indicative estimate');
      expect(text).toContain('It is still an indicative estimate, not a measured saving');
      expect(text).not.toMatch(/\bmeasured opportunit(?:y|ies) (?:is|are) \w+ (?:GBP|USD)/);
    });
  }

  it('the CIO brief uses the same terms', () => {
    const { j } = all('client', Object.fromEntries(ids().map(id => [id, gate.requirementsFor(id)])));
    const t = briefText(j);
    for (const re of OLD) expect(t, String(re)).not.toMatch(re);
    expect(t).toContain('Only a measured opportunity from the client\'s own data replaces a range; supplied evidence is not verified by LTM and is not a measured saving');
    expect(t).toContain('It is still an indicative estimate, not a measured saving');
  });

  it('with no evidence, every range is called a hypothesis, in the report and the brief', () => {
    const { j, text } = all('client', {});
    expect(text).toContain('Every range is a hypothesis');
    expect(briefText(j)).toContain('Every range is a hypothesis');
  });
});

describe('C4 F-033 share of spend: denominators against the spend band', () => {
  const K = INPUTS.keys;
  const [r0, r1] = library.findings['F-033'].rate as [number, number];
  // Severity fixed at the middle so the rate used is known: lower and upper quarter points of the rate.
  const rateLow = r0 + (r1 - r0) * 0.25, rateHigh = r0 + (r1 - r0) * 0.75;
  const sized = (band: string, amount: number, extra: Record<string, unknown> = {}, finopsQuantified = false) => {
    const answers = { ...BASE, 'CORE-04': band, [K.dataPlatformSpend]: amount, ...extra };
    return evaluateIndicative(answers, ['F-033'], 'GBP', [], { 'F-033': { severityPosition: 0.5, triggerQuestions: ['ADP-79'] } }, { finopsQuantified });
  };
  const l = (r: ReturnType<typeof sized>) => r.lines.find(x => x.findingId === 'F-033');
  const reason = (r: ReturnType<typeof sized>) => r.notSized.find(n => n.findingId === 'F-033')?.reason;

  // Open band "above GBP 750M": no finite largest spend, so the lowest share is 0%; the highest divides by max(floor, amount).
  it('open band, recorded amount below the floor: sized, not rejected (a component of the total)', () => {
    const x = l(sized('GT1B', 500e6))!;
    expect(x).toBeDefined();
    expect(reason(sized('GT1B', 500e6))).toBeUndefined();
    expect(x.shareLow).toBe(0);
    expect(x.shareHigh).toBeCloseTo(500e6 * rateHigh / 750e6, 12);
  });

  it('open band, recorded amount equal to the floor', () => {
    const x = l(sized('GT1B', 750e6))!;
    expect(x.shareLow).toBe(0);
    expect(x.shareHigh).toBeCloseTo(rateHigh, 12);
  });

  it('open band, recorded amount above the floor: the upper share divides by the recorded amount', () => {
    const x = l(sized('GT1B', 800e6))!;
    expect(x.shareLow).toBe(0);
    expect(x.shareHigh).toBeCloseTo(800e6 * rateHigh / Math.max(750e6, 800e6), 12);
    expect(x.shareHigh).toBeLessThan(800e6 * rateHigh / 750e6);
  });

  it('open band: the lowest share is 0%, never the recorded amount over itself, so the minimum is not overstated', () => {
    for (const amount of [100e6, 500e6, 750e6, 800e6, 2e9]) {
      const x = l(sized('GT1B', amount))!;
      expect(x.shareLow, String(amount)).toBe(0);
      expect(x.shareLow, String(amount)).toBeLessThan(amount * rateLow / amount);
      expect(x.baseShare, String(amount)).toBe(0);
      expect(x.shareHigh, String(amount)).toBeCloseTo(amount * rateHigh / Math.max(750e6, amount), 12);
      expect(x.shareHigh, String(amount)).toBeLessThanOrEqual(rateHigh + 1e-12);
    }
  });

  it('open band, mixed ownership: the owned amount is the numerator, the full recorded amount constrains the denominator', () => {
    const extra = { [K.dataPlatformBilling]: 'MIXED', [K.dataPlatformDirectShare]: 40 };
    const below = l(sized('GT1B', 500e6, extra, true))!, above = l(sized('GT1B', 1e9, extra, true))!;
    expect(below.shareHigh).toBeCloseTo(200e6 * rateHigh / 750e6, 12);
    expect(above.shareHigh).toBeCloseTo(400e6 * rateHigh / 1e9, 12);
    expect(above.shareHigh).not.toBeCloseTo(400e6 * rateHigh / 750e6, 6);
    expect([below.shareLow, above.shareLow]).toEqual([0, 0]);
  });

  it('an amount within a closed band, below its floor, is kept, with the floor as the smallest spend', () => {
    const x = l(sized('25M_50M', 10e6))!;   // band GBP 19M to 37M
    expect(x.shareHigh).toBeCloseTo(10e6 * rateHigh / 19e6, 12);
    expect(x.shareLow).toBeCloseTo(10e6 * rateLow / 37e6, 12);
  });

  it('an amount between the floor and the top: the full recorded amount is the smallest spend (the correction)', () => {
    const x = l(sized('25M_50M', 25e6))!;
    const before = 25e6 * rateHigh / 19e6;   // the old denominator, the band's floor
    expect(x.shareHigh).toBeCloseTo(25e6 * rateHigh / 25e6, 12);
    expect(x.shareHigh).toBeLessThan(before);
    expect(x.shareHigh).toBeLessThanOrEqual(rateHigh + 1e-12);   // never more than the rate itself
    expect(x.shareLow).toBeCloseTo(25e6 * rateLow / 37e6, 12);
  });

  it('an amount equal to the top is kept; above the top is not sized', () => {
    expect(l(sized('25M_50M', 37e6))!.shareHigh).toBeCloseTo(rateHigh, 12);
    expect(reason(sized('25M_50M', 37.5e6))).toBe('base-exceeds-spend');
  });

  it('mixed ownership: the owned share is the numerator, the full recorded amount the denominator', () => {
    const x = l(sized('25M_50M', 25e6, { [K.dataPlatformBilling]: 'MIXED', [K.dataPlatformDirectShare]: 40 }, true))!;
    expect(x.ownedShare).toBe(0.4);
    expect(x.shareHigh).toBeCloseTo(10e6 * rateHigh / 25e6, 12);
    expect(x.shareHigh).not.toBeCloseTo(10e6 * rateHigh / 10e6, 6);
  });

  it('the money range is unchanged by the correction, and (WP2 B-1) is given only with the exact spend', () => {
    // On a band, closed or open, the range is a share of spend with no amount.
    for (const [band, amount] of [['25M_50M', 10e6], ['25M_50M', 25e6], ['25M_50M', 37e6], ['GT1B', 500e6], ['GT1B', 750e6], ['GT1B', 800e6]] as const) {
      const x = l(sized(band, amount))!;
      expect([x.low, x.high, x.baseLow, x.baseHigh], `${band} ${amount}`).toEqual([null, null, null, null]);
      expect(x.shareHigh).toBeGreaterThan(0);
    }
    // With the exact spend, the money is the owned amount times the rate, whatever the denominators.
    for (const amount of [10e6, 25e6, 30e6]) {
      const x = l(sized('25M_50M', amount, { [K.spend]: 30e6 }))!;
      expect([x.low, x.high, x.baseLow]).toEqual([Math.round(amount * rateLow), Math.round(amount * rateHigh), Math.round(amount)]);
    }
    const m = l(sized('25M_50M', 25e6, { [K.spend]: 30e6, [K.dataPlatformBilling]: 'MIXED', [K.dataPlatformDirectShare]: 40 }, true))!;
    expect([m.low, m.high]).toEqual([Math.round(10e6 * rateLow), Math.round(10e6 * rateHigh)]);
  });
});

describe('C4 open band in the report', () => {
  it('a recorded amount under an open band reports, passes the checks, and shows 0% as its lowest share', () => {
    const answers = { ...BASE, 'CORE-04': 'GT1B', [INPUTS.keys.dataPlatformSpend]: 500e6 };
    const i = input(answers);
    const l = indicativeFor(i).lines.find(x => x.findingId === 'F-033')!;
    expect(l).toMatchObject({ baseKind: 'recorded', shareLow: 0 });
    const { failures, text } = checkReportInput(i, 'client');
    expect(failures).toEqual([]);
    expect(text).not.toContain('base-below-open-band');
  });
});

describe('C5 practical value on each finding follows the same gate as the total', () => {
  const F029 = gate.requirementsFor('F-029');
  const build = (ratings: Record<string, string>, evidence: Record<string, string[]>, answers: Record<string, unknown> = BASE) => {
    const i = input(answers);
    const j = { ...i, result: withConsultantFeasibility(withSuppliedEvidence(i.result, evidence, i.answers), ratings) };
    return { j, ind: indicativeFor(j), text: checkReportInput(j, 'client').text.replace(/\s+/g, ' '), failures: checkReportInput(j, 'client').failures };
  };
  const line = (ind: ReturnType<typeof indicativeFor>, id: string) => ind.lines.find(l => l.findingId === id)!;

  it('rated, no evidence: no practical value on the finding, and the reason is given', () => {
    const { ind, text, failures } = build({ 'F-029': 'HIGH' }, {});
    expect(failures).toEqual([]);
    expect(line(ind, 'F-029')).toMatchObject({ feasibility: 'HIGH', practicalShareHigh: null, practicalHigh: null });
    expect(text).not.toContain('after the consultant\'s feasibility view');
    expect(text).toContain('Not calculated: a practical estimate needs all its named evidence supplied (A-16).');
  });

  it('partially evidenced and rated: no practical value', () => {
    const { ind, text } = build({ 'F-009': 'HIGH' }, { 'F-009': [F009[0]] });
    expect(line(ind, 'F-009')).toMatchObject({ evidenceStatus: 'partial', practicalShareHigh: null });
    expect(text).not.toContain('after the consultant\'s feasibility view');
    expect(text).toContain('Not calculated: a practical estimate needs all its named evidence supplied (A-16).');
  });

  it('evidence supplied, not rated: no practical value', () => {
    const { ind, text } = build({}, { 'F-029': F029 });
    expect(line(ind, 'F-029')).toMatchObject({ evidenceStatus: 'supplied', feasibility: null, practicalShareHigh: null });
    expect(text).toContain('Not calculated: a practical estimate needs a feasibility rating (A-16).');
  });

  it('evidence supplied and rated: the practical value is shown on the finding', () => {
    const { ind, text, failures } = build({ 'F-029': 'MEDIUM' }, { 'F-029': F029 });
    expect(failures).toEqual([]);
    const l = line(ind, 'F-029');
    expect(l.practicalShareHigh).toBeCloseTo(l.shareHigh * 0.75, 12);
    expect(text).toContain('Practical value');
    expect(text).toContain('after the consultant\'s feasibility view: some constraints (A-16).');
  });

  it('finding rows and the total agree, for every mix of evidence and rating, in shares and (with the exact spend) in money', () => {
    const ids = indicativeFor(input(BASE)).lines.filter(l => l.counted).map(l => l.findingId);
    const mixes: Array<[Record<string, string>, Record<string, string[]>]> = [
      [Object.fromEntries(ids.map(id => [id, 'HIGH'])), {}],
      [Object.fromEntries(ids.map(id => [id, 'LOW'])), Object.fromEntries(ids.map(id => [id, gate.requirementsFor(id)]))],
      [{ [ids[0]]: 'MEDIUM', [ids[1]]: 'HIGH' }, { [ids[0]]: gate.requirementsFor(ids[0]), [ids[2]]: gate.requirementsFor(ids[2]) }],
      [{ 'F-009': 'HIGH' }, { 'F-009': [F009[0]] }]
    ];
    const exact = { ...BASE, [INPUTS.keys.spend]: 30_000_000 };
    for (const answers of [BASE, exact]) for (const [ratings, evidence] of mixes) {
      const { ind } = build(ratings, evidence, answers);
      for (const l of ind.lines) expect(l.practicalShareHigh != null, l.findingId).toBe(l.evidenceStatus === 'supplied' && l.feasibility != null);
      const withPractical = ind.lines.filter(l => l.counted && l.practicalShareHigh != null);
      expect(withPractical.length).toBe(ind.practicalCoverage.eligible);
      if (!withPractical.length) { expect(ind.practicalTotal).toBeNull(); continue; }
      expect(ind.practicalTotal!.shareHigh).toBeCloseTo(withPractical.reduce((t, l) => t + l.practicalShareHigh!, 0), 12);
      // WP2 B-1: on the band alone no line and no total carries an amount.
      expect(ind.practicalTotal!.high).toBe(answers === exact ? withPractical.reduce((t, l) => t + l.practicalHigh!, 0) : null);
      if (answers === BASE) expect(ind.lines.every(l => l.practicalHigh == null && l.high == null)).toBe(true);
    }
  });
});
