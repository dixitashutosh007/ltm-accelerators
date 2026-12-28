/**
 * Methodology 9.0.0: weighted scoring, from the weighting proposal the product owner approved on 18 Dec 2026.
 * Each scored question carries its tier's weight (critical 3, important 2, supporting 1), adjusted within 0.75 to 1.5 by bounded
 * modifiers (regulated client, estate size, sourcing share). Critical questions use a control curve and score "Don't know" at 0;
 * elsewhere "Don't know" and blanks are left out of the score and lower coverage. A critical question at 0 holds its dimension at 50
 * or below, and a dimension needs answered weight of 3 to be scored. The weights are LTM judgement, not a published framework.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { costIqReport, type CostIqReportInput, type CostIqResult } from '../src/accelerators/cost-iq/report';
import { checkCostIqReport } from '../src/report-checks/accelerators';
import { walkSegments } from '../src/report/model';

const require = createRequire(import.meta.url);
const adapter = require('../src/accelerators/cost-iq/evaluate.cjs');
const engine = require('../src/accelerators/cost-iq/canon/costiq-engine-v10.cjs');
const cfg = require('../src/accelerators/cost-iq/canon/config/master-v6.6.json');
const goldens = JSON.parse(readFileSync(join(__dirname, '../../../docs/cio-readiness/cost-iq/goldens.json'), 'utf8'));
const BEST: Record<string, unknown> = goldens.clients.find((c: any) => c.id === 'best possible answers').answers;
const MIXED: Record<string, unknown> = goldens.clients.find((c: any) => c.id === 'profile: mixed').answers;
const Q = new Map<string, any>(cfg.questions.map((q: any) => [q.id, q]));
// From 9.1.0 the weighting is the registered method Gravitas, the method of record; its parameters are 9.0.0's unchanged.
const S = cfg.settings.scoring.methods.gravitas;

const run = (answers: Record<string, unknown>) => adapter.evaluateCostIq({ answers });
const cost = (a: Record<string, unknown>) => run(a).headlines.costIQ;
const dim = (r: any, id: string) => r.dimensions.find((d: any) => d.id === id);
/** The weakest real answer on a question (never "Don't know"). */
function worst(id: string): unknown {
  const q = Q.get(id), sc = q.scoring;
  if (q.interaction === 'stars') return 1;
  if (sc.normalize === 'invert-0-100') return 100;
  if (sc.normalize === 'direct-0-100' || sc.normalize === 'band-0-100') return 0;
  return Object.entries<number>(sc.defaultMap).filter(([k]) => k !== 'UNKNOWN').sort((a, b) => a[1] - b[1])[0][0];
}
const withWorst = (base: Record<string, unknown>, ids: string[]) => ({ ...base, ...Object.fromEntries(ids.map(id => [id, worst(id)])) });

describe('Cost IQ 9.0.0: the weighted model as configured', () => {
  it('keeps the 8.0.0 bank as released, byte for byte, with the same questions and options as 9.0.0', () => {
    const file = join(__dirname, '../src/accelerators/cost-iq/canon/config/archive/master-8.0.0.json');
    expect(createHash('sha256').update(readFileSync(file)).digest('hex')).toBe('f1b936280cd8f3e4241c956ec50af9445cb260ec518554edbc8da6d686bc33e4');
    const old = require(file);
    expect(old.manifest.masterVersion).toBe('8.0.0');
    // 9.0.0 changed scoring only; the one new option is "We do not know" on CORE-19, now a scored question. 9.6.0 reworded prompts
    // (British spelling and clearer wording, so prompts are not compared), added "We do not know" to ADP-07, ADP-13 and ADP-14 and a
    // visibility-gap answer (NO_VISIBILITY) to eleven questions, and moved "not applicable" last; every other option ID is as in 8.0.0.
    const added = (id: string, o: string) => (id === 'CORE-19' && o === 'UNKNOWN') || o === 'NO_VISIBILITY' || (['ADP-07', 'ADP-13', 'ADP-14'].includes(id) && o === 'UNKNOWN');
    // 9.7.0 retired ADP-23, CORE-44, ADP-38 and ADP-29 and added ADP-108, ADP-109 and ADP-110; the questions both banks hold are compared.
    const both = new Set(old.questions.map((q: any) => q.id).filter((id: string) => Q.has(id)));
    expect([...both].length).toBe(old.questions.length - 4);
    const opts = (b: any) => b.questions.filter((q: any) => both.has(q.id)).map((q: any) => [q.id, (q.options || []).map((o: any) => o.id).filter((o: string) => !added(q.id, o)).sort()]);
    expect(opts(cfg)).toEqual(opts(old));
  });

  it('is the approved model: tiers 3/2/1, cap 50, minimum weight 3, factors within 0.75 to 1.5', () => {
    expect(cfg.settings.scoring.method).toBe('gravitas');
    expect(S).toMatchObject({ name: 'Gravitas', model: 'weighted', since: '9.0.0', tierWeights: { critical: 3, important: 2, supporting: 1 }, unknown: { critical: 'lowest', other: 'excluded' }, criticalGapCap: 50, minimumWeight: 3, factorBounds: [0.75, 1.5] });
    expect(S.modifiers.map((m: any) => m.id)).toEqual(['M2', 'M3', 'M3S', 'M4']);
    for (const m of S.modifiers) {
      expect(m.factor, m.id).toBeGreaterThanOrEqual(0.75);
      expect(m.factor, m.id).toBeLessThanOrEqual(1.5);
      for (const id of m.questions) expect(Q.get(id)?.scoring?.weightTier, `${m.id} ${id}`).toBeTruthy();
    }
    expect(cfg.manifest).toMatchObject({ masterVersion: '9.8.0', releaseId: 'COSTIQ-2.10.0-PREVIEW' });
  });

  // 104 from 9.7.0: four scored questions retired, ADP-06 and ADP-11 raise findings without scoring, three questions added.
  it('gives every scored question a tier, 104 in all, and nothing outside the three tiers', () => {
    const tiered = cfg.questions.filter((q: any) => q.scoring?.weightTier);
    expect(tiered).toHaveLength(104);
    for (const q of tiered) expect(['critical', 'important', 'supporting'], q.id).toContain(q.scoring.weightTier);
    for (const q of cfg.questions) if ((q.scoring?.dimensionIds || []).length && !q.scoring.signalOnly) expect(q.scoring.weightTier, q.id).toBeTruthy();
  });

  it('puts every critical choice question on a control curve that ends at 0, with "Don\'t know" at 0', () => {
    for (const q of cfg.questions.filter((x: any) => x.scoring?.weightTier === 'critical' && x.scoring.defaultMap)) {
      const vals = Object.entries<number>(q.scoring.defaultMap).filter(([k]) => k !== 'UNKNOWN').map(([, v]) => v);
      expect(Math.max(...vals), q.id).toBe(100);
      expect(Math.min(...vals), q.id).toBe(0);
      expect(q.scoring.defaultMap.UNKNOWN, q.id).toBe(0);
      expect(engine.scoreQuestion(q, 'UNKNOWN', {}), q.id).toBe(0);
    }
  });
});

describe('Cost IQ 9.0.0: important gaps count for more than minor ones (the proposal\'s ordering tests)', () => {
  it('one critical contract gap scores lower than three supporting procurement gaps', () => {
    expect(cost(withWorst(BEST, ['ADP-97']))).toBeLessThan(cost(withWorst(BEST, ['ADP-71', 'ADP-48', 'ADP-47'])));
  });
  it('no cloud commitment cover (critical) scores lower than weak FinOps maturity (important)', () => {
    expect(cost(withWorst(BEST, ['ADP-85']))).toBeLessThan(cost(withWorst(BEST, ['ADP-42'])));
  });
  it('not being able to explain where the money goes scores lower than three corroborating visibility gaps', () => {
    expect(cost(withWorst(BEST, ['CORE-12']))).toBeLessThan(cost(withWorst(BEST, ['CORE-06', 'ADP-08', 'ADP-51'])));
  });
  it('the same recovery gaps cost a regulated bank more than an unregulated retailer', () => {
    // 9.7.0 retired ADP-38, which repeated ADP-105.
    const drop = (base: Record<string, unknown>) => cost(base) - cost(withWorst(base, ['ADP-105']));
    expect(drop({ ...BEST, 'CORE-02': 'BANKING_FINANCIAL_SERVICES' })).toBeGreaterThan(drop({ ...BEST, 'CORE-02': 'RETAIL_CONSUMER' }));
  });
  it('"Don\'t know" on a critical question scores lower than on a supporting one', () => {
    expect(cost({ ...BEST, 'ADP-74': 'UNKNOWN' })).toBeLessThan(cost({ ...BEST, 'ADP-84': 'UNKNOWN' }));
  });
});

describe('Cost IQ 9.0.0: the rules', () => {
  it('a critical question at 0 holds its dimension at 50 or below and is named as a critical gap', () => {
    const r = run(withWorst(BEST, ['CORE-12']));
    const d = dim(r, Q.get('CORE-12').scoring.dimensionIds[0]);
    expect(d.score).toBeLessThanOrEqual(50);
    expect(d.capped).toBe(true);
    expect(r.scoring.criticalGaps).toContainEqual({ questionId: 'CORE-12', dimensionIds: Q.get('CORE-12').scoring.dimensionIds });
    expect(run(BEST).scoring.criticalGaps).toEqual([]);
  });

  it('a dimension needs answered weight of 3: one supporting answer is not enough, one critical answer is', () => {
    expect(dim(run({ 'CORE-01': ['COLO'], 'ADP-13': 'CONTINUOUS' }), 'COST-05').score).toBeNull();
    expect(dim(run({ 'CORE-01': ['VMWARE'], 'ADP-09': 'INTEGRATED' }), 'COST-05').score).toBe(100);
  });

  it('"Don\'t know" on a non-critical question is left out of the score and lowers coverage instead', () => {
    const id = 'ADP-84';
    expect(Q.get(id).scoring.weightTier).toBe('supporting');
    const known = run(BEST), unknown = run({ ...BEST, [id]: 'UNKNOWN' });
    const d = Q.get(id).scoring.dimensionIds[0];
    expect(dim(unknown, d).score).toBe(dim(known, d).score);
    expect(known.scoring.coverage.cost).toBe(100);
    expect(unknown.scoring.coverage.cost).toBeLessThan(100);
  });

  it('records the modifiers that applied, and none when the client context does not trigger them', () => {
    expect(run({ ...BEST, 'CORE-02': 'BANKING_FINANCIAL_SERVICES', 'CORE-04': 'GT1B', 'CORE-36': 'GT75' }).scoring.modifiers).toEqual(['M2', 'M3', 'M4']);
    expect(run({ ...BEST, 'CORE-02': 'RETAIL_CONSUMER', 'CORE-04': '25M_50M', 'CORE-36': '10_25' }).scoring.modifiers).toEqual([]);
    expect(run({ ...BEST, 'CORE-04': 'LT5M' }).scoring.modifiers).toContain('M3S');
  });

  it('scores CORE-19 by the combination of evidence required, never by how many options are chosen', () => {
    const q = Q.get('CORE-19'), s = (v: unknown) => engine.scoreQuestion(q, v, {});
    expect(s(['STRATEGIC_RATIONALE', 'RISK', 'ARCHITECTURE', 'RESOURCE_IMPACT', 'COMMERCIAL_ANALYSIS'])).toBe(10);
    expect(s(['TCO'])).toBe(35);
    expect(s(['BUSINESS_CASE', 'EXPECTED_BENEFITS'])).toBe(65);
    expect(s(['TCO', 'EXPECTED_BENEFITS', 'MEASUREMENT_PLAN'])).toBe(100);
    expect(s(['NONE_CONSISTENT'])).toBe(0);
    expect(s(['UNKNOWN'])).toBe(engine.lowestScore(q));
  });

  it('scores CORE-17 on its band: 20 or less is 0, 90 or more is 100', () => {
    const q = Q.get('CORE-17'), s = (v: number) => engine.scoreQuestion(q, v, {});
    expect([s(10), s(20), s(55), s(90), s(100)]).toEqual([0, 0, 50, 100, 100]);
  });

  it('ranks the controls that matter first among the improvements for the mixed reference client', () => {
    const base = cost(MIXED);
    const gains = [...Q.keys()].filter(id => Q.get(id).scoring?.weightTier && MIXED[id] !== undefined && BEST[id] !== undefined && JSON.stringify(MIXED[id]) !== JSON.stringify(BEST[id]))
      .map(id => [id, cost({ ...MIXED, [id]: BEST[id] }) - base] as const).sort((a, b) => b[1] - a[1]).slice(0, 4);
    for (const [id] of gains) expect(['critical', 'important'], id).toContain(Q.get(id).scoring.weightTier);
  });
});

describe('Cost IQ 9.0.0: the report says which model scored the result', () => {
  const answers = withWorst(BEST, ['CORE-12']);
  const AREAS: string[] = cfg.settings.selection.defaultAreas, scope = { selectedAreas: AREAS };
  const i: CostIqReportInput = { result: adapter.evaluateCostIq({ answers, scope }) as CostIqResult, answers, selectedAreas: AREAS, scope: adapter.scopeCounts({ answers, scope }), assessmentDate: '2026-12-18', currency: 'GBP', finops: null, finopsLinkedAt: null };
  const words = (x: CostIqReportInput) => { const out: string[] = []; walkSegments(costIqReport(x, { client: 'Example Client', preparedBy: 'LTM consultant', dataProvidedBy: 'Example Client', view: 'consultant' }), s => out.push(typeof s === 'string' ? s : s.text)); return out.join(''); };

  it('a weighted result: weighted wording, coverage and the critical gaps, and the report checks pass in both editions', () => {
    const t = words(i);
    expect(t).toContain('weighted average');
    expect(t).toContain('Critical gaps.');
    expect(t).toContain(Q.get('CORE-12').prompt);
    for (const view of ['consultant', 'client'] as const) {
      const doc = costIqReport(i, { client: 'Example Client', preparedBy: 'LTM consultant', dataProvidedBy: 'Example Client', view });
      expect(checkCostIqReport(doc, i, view, '2026-12-18').failures, view).toEqual([]);
    }
  });

  it('a result saved before 9.0.0 keeps the equal-weight wording', () => {
    const { scoring: _, ...older } = i.result as any;
    const t = words({ ...i, result: older });
    expect(t).not.toContain('weighted average');
    expect(t).not.toContain('Critical gaps.');
    expect(t).toContain('is the mean of the scored answers');
  });
});
