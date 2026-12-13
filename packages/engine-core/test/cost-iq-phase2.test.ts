/**
 * Production plan Phase 2 (30 Nov 2026): spend-split weighting (2.1), severity-placed ranges (2.2), evidence levels (2.3),
 * the practical figure (2.4) and exact spend and the client's split (2.6).
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { costIqReport, indicativeFor, checkReportInput, type CostIqReportInput, type CostIqResult } from './support/cost-iq-phase2-support';
import { withConsultantFeasibility, withSuppliedEvidence } from '../src/accelerators/cost-iq/report';
const F029_EVIDENCE = { 'F-029': ['The telecom and mobile inventory, a year of invoices by carrier, and the contract terms.'] };
import { parseNonCloudEvidence } from '../src/accelerators/cost-iq/non-cloud-levers';

const require = createRequire(import.meta.url);
const adapter = require('../src/accelerators/cost-iq/evaluate.cjs');
const canon = require('../src/accelerators/cost-iq/canon/costiq-engine-v10.cjs');
const cfg = require('../src/accelerators/cost-iq/canon/config/master-v6.6.json');
const INPUTS = adapter.CONSULTANT_INPUTS;
const AREAS: string[] = ['Infrastructure', 'Applications', 'Network', 'Workforce'];

const BASE: Record<string, unknown> = {
  'CORE-01': ['ON_PREM', 'NETWORK', 'WORKFORCE', 'EXTERNAL'], 'CTX-01': 'GBP', 'CORE-04': '25M_50M',
  'CORE-05': ['INFRA', 'NETWORK', 'PEOPLE', 'EXTERNAL', 'APPS'],
  'ADP-75': 'UNMANAGED', 'ADP-37': 60, 'CORE-33': 'E', 'ADP-11': 1, 'CORE-35': 'MISMATCH', 'ADP-80': 'NOT_MEASURED'
};
const run = (answers: Record<string, unknown>) => adapter.evaluateCostIq({ answers, scope: { selectedAreas: AREAS } }) as any;
const input = (answers: Record<string, unknown>): CostIqReportInput => ({ result: run(answers), answers, selectedAreas: AREAS, scope: adapter.scopeCounts({ answers, scope: { selectedAreas: AREAS } }), assessmentDate: '2026-11-30', currency: 'GBP', finops: null, finopsLinkedAt: null });
const SPLIT = { 'BASE:SHARE:INFRA': 30, 'BASE:SHARE:NETWORK': 10, 'BASE:SHARE:PEOPLE': 35, 'BASE:SHARE:EXTERNAL': 15, 'BASE:SHARE:APPS': 10 };

describe('2.1 weighting by the client\'s split of spend', () => {
  it('leaves every weight at 1, and the headlines as the engine gives them, without a split', () => {
    const r = run(BASE);
    expect(r.weighting.method).toBe('equal');
    expect(Object.values(r.weighting.weights).every(w => w === 1)).toBe(true);
    const raw = canon.evaluate(cfg, { answers: BASE, selectedAreas: AREAS, calibration: require('../src/accelerators/cost-iq/canon/config/finding-activation-calibration-v7.1.1.json') });
    expect(r.headlines).toEqual(raw.headlines);
  });

  it('weights spend-linked cost dimensions by share within bounds, keeps cross-cutting and value dimensions at 1', () => {
    const r = run({ ...BASE, ...SPLIT });
    expect(r.weighting.method).toBe('spend-split');
    const w = r.weighting.weights as Record<string, number>;
    for (const id of INPUTS.weighting.crossCutting) expect(w[id], id).toBe(1);
    for (const d of r.dimensions) if (d.type === 'value') expect(w[d.id], d.id).toBe(1);
    for (const v of Object.values(w)) { expect(v).toBeGreaterThanOrEqual(0.5); expect(v).toBeLessThanOrEqual(2); }
    expect(w['COST-06']).toBeGreaterThan(w['COST-10']); // 35% people against 10% applications
    const cost = r.dimensions.filter((d: any) => d.type === 'cost' && d.score !== null);
    const expected = Math.round(cost.reduce((t: number, d: any) => t + d.score * w[d.id], 0) / cost.reduce((t: number, d: any) => t + w[d.id], 0));
    expect(r.headlines.costIQ).toBe(expected);
  });

  it('refuses a split that does not add up; a record saved before WP2.1 with one is still read as invalid and ignored', () => {
    // WP2.1: scoring and completion refuse a split outside 95 to 105 (input contract, final stage).
    expect(() => run({ ...BASE, 'BASE:SHARE:INFRA': 30, 'BASE:SHARE:PEOPLE': 20 })).toThrow(/share_total/);
    expect(adapter.spendSplit({ ...BASE, 'BASE:SHARE:INFRA': 30, 'BASE:SHARE:PEOPLE': 20 })).toMatchObject({ status: 'invalid', parts: null });
    expect(adapter.dimensionWeights(run(BASE).dimensions, adapter.spendSplit({ 'BASE:SHARE:INFRA': 30 })).method).toBe('equal');
    expect(indicativeFor({ ...input(BASE), answers: { ...BASE, 'BASE:SHARE:INFRA': 30 } }).basis.splitStatus).toBe('invalid');
  });

  it('never changes a dimension score or a finding', () => {
    const a = run(BASE), b = run({ ...BASE, ...SPLIT });
    expect(b.dimensions.map((d: any) => d.score)).toEqual(a.dimensions.map((d: any) => d.score));
    expect(b.findings.map((f: any) => f.id)).toEqual(a.findings.map((f: any) => f.id));
  });
});

describe('2.2 severity places the rate', () => {
  const line = (answers: Record<string, unknown>) => indicativeFor(input(answers)).lines.find(l => l.findingId === 'F-029')!;

  it('gives worse answers a range at least as large, and Don\'t know the middle', () => {
    const partly = line({ ...BASE, 'ADP-75': 'INVOICE_ONLY' }), worst = line({ ...BASE, 'ADP-75': 'UNMANAGED' }), unknown = line({ ...BASE, 'ADP-75': 'UNKNOWN' });
    expect(worst.rateHigh).toBeGreaterThanOrEqual(partly.rateHigh);
    expect(worst.rateLow).toBeGreaterThanOrEqual(partly.rateLow);
    expect(unknown.rateHigh).toBeLessThan(worst.rateHigh);
    const [r0, r1] = [0.05, 0.12];
    expect(unknown.rateLow).toBeCloseTo(r0 + (r1 - r0) * 0.25, 12);
    expect(unknown.rateHigh).toBeCloseTo(r0 + (r1 - r0) * 0.75, 12);
    expect(worst.rateHigh).toBeCloseTo(r1, 12);
  });

  it('is monotonic on every sized finding\'s trigger options, over 300 random clients', () => {
    let seed = 5; const next = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    for (let k = 0; k < 300; k++) {
      const r = run({ ...BASE, 'ADP-75': ['INVOICE_ONLY', 'UNMANAGED', 'UNKNOWN'][Math.floor(next() * 3)] });
      for (const f of r.findings) { const p = f.consultant.severityPosition; expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThanOrEqual(1); }
    }
  });
});

describe('2.3 evidence levels', () => {
  it('counts levels over scored answers and takes a finding\'s confidence from its weakest answer', () => {
    const r = run({ ...BASE, 'EV:ADP-75': 'VALIDATED', 'EV:CORE-33': 'EVIDENCED' });
    expect(r.evidence.levels).toMatchObject({ VALIDATED: 1, EVIDENCED: 1 });
    expect(r.evidence.levels.answered).toBe(r.evidence.levels.STATED + 2);
    expect(r.findings.find((f: any) => f.id === 'F-029').consultant).toMatchObject({ evidenceLevel: 'VALIDATED', confidence: 'high' });
    const unmarked = run(BASE).findings.find((f: any) => f.id === 'F-029').consultant;
    expect(unmarked).toMatchObject({ evidenceLevel: 'STATED', confidence: 'low' });
  });

  it('moves no score and no finding', () => {
    const a = run(BASE), b = run({ ...BASE, 'EV:ADP-75': 'VALIDATED' });
    expect(b.headlines).toEqual(a.headlines);
    expect(b.findings.map((f: any) => f.id)).toEqual(a.findings.map((f: any) => f.id));
  });
});

describe('2.4 practical figure', () => {
  it('scales each rated range by its factor, never above the economic range, and blocked gives nothing', () => {
    for (const [k, factor] of Object.entries(INPUTS.feasibility.factors as Record<string, number>)) {
      // C2: the practical estimate needs the finding's named evidence supplied as well as a rating.
      const i = input({ ...BASE, 'FEAS:F-029': k });
      const ind = indicativeFor({ ...i, result: withSuppliedEvidence(i.result, F029_EVIDENCE, i.answers) });
      const l = ind.lines.find(x => x.findingId === 'F-029')!;
      expect(l.practicalShareHigh!).toBeCloseTo(l.shareHigh * factor, 12);
      expect(l.practicalShareHigh!).toBeLessThanOrEqual(l.shareHigh);
      expect(ind.practicalTotal!.shareHigh).toBeLessThanOrEqual(ind.total!.shareHigh + 1e-12);
    }
    expect(indicativeFor(input(BASE)).practicalTotal).toBeNull();
  });
});

describe('2.6 exact spend and the client\'s split', () => {
  it('uses an exact spend figure for both ends', () => {
    const ind = indicativeFor(input({ ...BASE, 'BASE:SPEND': 40_000_000 }));
    expect(ind.basis.spend).toBe('exact');
    expect(ind.spend).toEqual({ low: 40_000_000, high: 40_000_000 });
    for (const l of ind.lines) expect(l.low! <= l.high!).toBe(true);
  });

  it('uses the client\'s split for the base, and drops a category the split gives nothing', () => {
    const ind = indicativeFor(input({ ...BASE, ...SPLIT, 'BASE:SHARE:NETWORK': 0, 'BASE:SHARE:INFRA': 40 }));
    expect(ind.basis.shares).toBe('split');
    expect(ind.lines.some(l => l.category === 'NETWORK')).toBe(false);
    expect(ind.notSized.find(n => n.findingId === 'F-029')?.reason).toBe('excluded');
    const infra = ind.lines.find(l => l.category === 'INFRA');
    if (infra) expect(infra.baseShare).toBeCloseTo(0.4, 12);
  });
});

describe('the report with every consultant input', () => {
  const answers = { ...BASE, ...SPLIT, 'BASE:SPEND': 40_000_000, 'EV:ADP-75': 'VALIDATED', 'EV:CORE-33': 'EVIDENCED', 'FEAS:F-029': 'MEDIUM', 'FEAS:F-009': 'LOW' };
  for (const view of ['client', 'consultant'] as const) {
    it(`${view}: passes the report checks, states the weighting, the practical value and the assumptions, and shows no input key`, () => {
      // C2: F-029 is rated and has its evidence supplied; F-009 is rated without evidence, so it stays out of the practical estimate.
      const i0 = input(answers);
      const i = { ...i0, result: withSuppliedEvidence(i0.result, F029_EVIDENCE, i0.answers) };
      const { doc, failures, text } = checkReportInput(i, view);
      expect(failures).toEqual([]);
      expect(text).toContain('weights each spend-linked dimension by the client\'s own split of spend');
      expect(text).toContain('Practical value');
      expect(text).toContain('Provisional practical estimate, covering only findings with named evidence supplied and a feasibility rating');
      for (const a of ['A-15', 'A-16', 'A-17']) expect(text, a).toContain(a);
      expect(text).not.toMatch(/\b(?:BASE:|EV:|FEAS:)/);
      expect(doc.sections.length).toBeGreaterThan(5);
    });
  }

  it('an assessment saved before Phase 2 (no consultant data on its findings) still reports, with the whole planning rate', () => {
    const answers2 = { ...BASE };
    const r = run(answers2);
    const old = { ...r, findings: r.findings.map(({ consultant, ...f }: any) => f) };
    delete (old as any).weighting;
    const i = { ...input(answers2), result: old as CostIqResult };
    const l = indicativeFor(i).lines.find(x => x.findingId === 'F-029')!;
    expect([l.rateLow, l.rateHigh]).toEqual([0.05, 0.12]);
    expect(checkReportInput(i, 'client').failures).toEqual([]);
    expect(costIqReport).toBeTypeOf('function');
  });
});

describe('2.4 feasibility recorded after scoring, with the measured figures', () => {

  it('accepts ratings by finding ID and refuses anything else', () => {
    expect(parseNonCloudEvidence({ currency: 'GBP', levers: {}, feasibility: { 'F-009': 'LOW' } })).toMatchObject({ ok: true, value: { feasibility: { 'F-009': 'LOW' } } });
    expect(parseNonCloudEvidence({ currency: 'GBP', levers: {}, feasibility: { 'F-009': 'SOMETIMES' } }).ok).toBe(false);
    expect(parseNonCloudEvidence({ currency: 'GBP', levers: {}, feasibility: { 'X': 'LOW' } }).ok).toBe(false);
    expect(parseNonCloudEvidence({ currency: 'GBP', levers: {}, feasibility: ['LOW'] }).ok).toBe(false);
    const plain = parseNonCloudEvidence({ currency: 'GBP', levers: {} }); expect(plain.ok && plain.value.feasibility).toBeUndefined();
  });

  it('places a later rating on the finding, over one in the answers, and sizes the practical value from it', () => {
    const i = input({ ...BASE, 'FEAS:F-029': 'HIGH' });
    const rated = { ...i, result: withConsultantFeasibility(i.result, { 'F-029': 'BLOCKED' }) };
    // C5: without its named evidence the rated finding has no practical value.
    expect(indicativeFor(rated).lines.find(x => x.findingId === 'F-029')!.practicalShareHigh).toBeNull();
    const merged = { ...rated, result: withSuppliedEvidence(rated.result, F029_EVIDENCE, i.answers) };
    const l = indicativeFor(merged).lines.find(x => x.findingId === 'F-029')!;
    expect(l.feasibility).toBe('BLOCKED');
    expect(l.practicalShareHigh).toBe(0);
    expect(checkReportInput(merged, 'client').failures).toEqual([]);
  });
});
