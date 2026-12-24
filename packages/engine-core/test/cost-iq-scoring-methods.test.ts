/**
 * Methodology 9.1.0 (modular design, step 3): scoring methods are a named registry in the bank (settings.scoring.methods), and
 * `method` names the method of record. Gravitas, the 9.0.0 weighting unchanged, is the method of record; Amplitude (9.2.0) and Fulcrum (9.3.0) are below. A further method
 * (a Meridian profile) is a new entry in the registry, not an engine change, and needs the product owner's
 * approval like any methodology change. A method that is not registered is refused, never replaced by the default.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { costIqReport, type CostIqReportInput, type CostIqResult } from '../src/accelerators/cost-iq/report';
import { checkCostIqReport } from '../src/report-checks/accelerators';
import { walkSegments } from '../src/report/model';

const require = createRequire(import.meta.url);
const adapter = require('../src/accelerators/cost-iq/evaluate.cjs');
const engine = require('../src/accelerators/cost-iq/canon/costiq-engine-v10.cjs');
const cfg = require('../src/accelerators/cost-iq/canon/config/master-v6.6.json');
const bank800 = require('../src/accelerators/cost-iq/canon/config/archive/master-8.0.0.json');
const goldens = JSON.parse(readFileSync(join(__dirname, '../../../docs/cio-readiness/cost-iq/goldens.json'), 'utf8'));
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const AREAS: string[] = cfg.settings.selection.defaultAreas;
const scores = (config: any, answers: Record<string, unknown>, method: string | null = null) =>
  engine.dimensions(config, answers, {}, engine.shownQuestionIds(config, AREAS, answers), method).map((d: any) => [d.id, d.score]);

/** The bank as 9.0.0 carried it: one unnamed weighted method directly under settings.scoring. */
function as900(): any {
  const c = clone(cfg), { name: _n, role: _r, summary: _s, approvedBy: _a, approvedOn: _o, ...params } = c.settings.scoring.methods.gravitas;
  c.settings.scoring = params;
  return c;
}

describe('Cost IQ 9.1.0: the scoring-method registry', () => {
  it('registers Gravitas as the method of record and Amplitude (9.2.0) as a comparison method, both approved by the product owner', () => {
    const sc = cfg.settings.scoring;
    expect(sc).toMatchObject({ registry: 'costiq-scoring-methods/1', method: 'gravitas', since: '9.1.0' });
    expect(Object.keys(sc.methods)).toEqual(['gravitas', 'amplitude', 'fulcrum']);
    expect(sc.methods.amplitude).toMatchObject({ name: 'Amplitude', role: 'Comparison', model: 'weighted', since: '9.2.0', approvedBy: 'Product owner', approvedOn: '2026-12-20' });
    expect(sc.methods.gravitas).toMatchObject({ name: 'Gravitas', role: 'Method of record', model: 'weighted', since: '9.0.0', approvedBy: 'Product owner', approvedOn: '2026-12-18' });
    for (const k of ['model', 'tierWeights', 'criticalGapCap', 'minimumWeight', 'modifiers']) expect(sc[k], k).toBeUndefined();
  });

  it('Gravitas scores every reference client exactly as 9.0.0 did, dimension by dimension', () => {
    const old = as900();
    for (const c of goldens.clients) {
      expect(scores(cfg, c.answers), c.id).toEqual(scores(old, c.answers));
      expect(engine.evaluate(cfg, { answers: c.answers, selectedAreas: AREAS }).headlines, c.id).toEqual(engine.evaluate(old, { answers: c.answers, selectedAreas: AREAS }).headlines);
    }
  });

  it('the result names the method that scored it; naming Gravitas explicitly gives the same result as the default', () => {
    const a = goldens.clients[0].answers;
    const r = adapter.evaluateCostIq({ answers: a });
    expect(r.scoring).toMatchObject({ model: 'weighted', method: { id: 'gravitas', name: 'Gravitas' } });
    expect(engine.evaluate(cfg, { answers: a, options: { scoringMethod: 'gravitas' } })).toEqual(engine.evaluate(cfg, { answers: a }));
  });

  it('refuses a method that is not registered, or one with an unknown model, rather than falling back to the default', () => {
    const a = goldens.clients[0].answers;
    expect(() => engine.evaluate(cfg, { answers: a, options: { scoringMethod: 'meridian' } })).toThrow('scoring method meridian is not registered in this bank');
    expect(() => engine.evaluate(cfg, { answers: a, options: { scoringMethod: 'toString' } })).toThrow('not registered');
    const bad = clone(cfg); bad.settings.scoring.methods.gravitas.model = 'spend';
    expect(() => engine.evaluate(bad, { answers: a })).toThrow('scoring method gravitas has an unknown model: spend');
  });

  it('a new method is a registry entry, not an engine change: it scores differently and the result names it', () => {
    const c = clone(cfg);
    c.settings.scoring.methods.flat = { ...clone(cfg.settings.scoring.methods.gravitas), name: 'Flat (test only)', tierWeights: { critical: 1, important: 1, supporting: 1 }, criticalGapCap: 100, modifiers: [] };
    c.settings.scoring.methods.equal = { name: 'Equal (test only)', model: 'equal' };
    const a = goldens.clients.find((x: any) => x.id === 'profile: mixed').answers;
    expect(scores(c, a, 'flat')).not.toEqual(scores(c, a));
    expect(scores(c, a)).toEqual(scores(cfg, a));
    expect(engine.evaluate(c, { answers: a, options: { scoringMethod: 'flat' } }).scoring).toMatchObject({ model: 'weighted', method: { id: 'flat', name: 'Flat (test only)' }, criticalGapCap: 100, modifiers: [] });
    expect(engine.evaluate(c, { answers: a, options: { scoringMethod: 'equal' } }).scoring).toEqual({ model: 'equal', method: { id: 'equal', name: 'Equal (test only)' } });
  });

  it('banks before 9.1.0 keep their own model and name no method; asking them for one is refused', () => {
    const a = goldens.clients[0].answers;
    expect(engine.evaluate(bank800, { answers: a }).scoring).toEqual({ model: 'equal' });
    expect(engine.evaluate(as900(), { answers: a }).scoring.method).toBeUndefined();
    expect(() => engine.evaluate(bank800, { answers: a, options: { scoringMethod: 'gravitas' } })).toThrow('not registered');
  });
});

describe('Cost IQ 9.1.0: the report names the scoring method', () => {
  const answers = goldens.clients.find((x: any) => x.id === 'profile: mixed').answers, scope = { selectedAreas: AREAS };
  const i: CostIqReportInput = { result: adapter.evaluateCostIq({ answers, scope }) as CostIqResult, answers, selectedAreas: AREAS, scope: adapter.scopeCounts({ answers, scope }), assessmentDate: '2026-12-18', currency: 'GBP', finops: null, finopsLinkedAt: null };
  const text = (x: CostIqReportInput) => { const out: string[] = []; walkSegments(costIqReport(x, { client: 'Example Client', preparedBy: 'LTM consultant', dataProvidedBy: 'Example Client', view: 'consultant' }), s => out.push(typeof s === 'string' ? s : s.text)); return out.join(''); };

  it('in the scores section and the calculation appendix, and the report checks pass in both editions', () => {
    expect(text(i).split('Scoring method: Gravitas (method of record). ').length - 1).toBe(2);
    for (const view of ['consultant', 'client'] as const) {
      const doc = costIqReport(i, { client: 'Example Client', preparedBy: 'LTM consultant', dataProvidedBy: 'Example Client', view });
      expect(checkCostIqReport(doc, i, view, '2026-12-18').failures, view).toEqual([]);
    }
  });

  it('a result saved under 9.0.0 names no method and keeps its weighted wording', () => {
    const { method: _, ...scoring } = i.result.scoring as any;
    const t = text({ ...i, result: { ...i.result, scoring } });
    expect(t).not.toContain('Scoring method:');
    expect(t).toContain('weighted average');
  });
});

/**
 * Methodology 9.2.0 (owner decision of 20 Dec 2026, "Option 1"): Amplitude is Gravitas with the weighting removed. Every question counts the same, no modifier
 * applies, a critical gap does not cap its dimension, and a dimension is scored once one of its questions is answered. The other rules (a critical question not
 * known scores its lowest; coverage) are Gravitas's, so a difference between the two comes from the weighting alone. It is a comparison method: never the
 * method of record, and not offered on the page or the API (the services refuse engine options).
 */
describe('Cost IQ 9.2.0: Amplitude, the comparison method', () => {
  const amp = cfg.settings.scoring.methods.amplitude, grav = cfg.settings.scoring.methods.gravitas;
  const client = (id: string) => goldens.clients.find((x: any) => x.id === id).answers;
  const head = (id: string, m: string | null) => engine.evaluate(cfg, { answers: client(id), selectedAreas: AREAS, options: m ? { scoringMethod: m } : {} }).headlines;

  it('differs from Gravitas only in the weighting: equal tier weights, no modifiers, no cap, one question answered', () => {
    expect(amp).toMatchObject({ tierWeights: { critical: 1, important: 1, supporting: 1 }, modifiers: [], factorBounds: [1, 1], criticalGapCap: 100, minimumWeight: 1 });
    expect(amp.unknown).toEqual(grav.unknown);
    const { name: _n, role: _r, summary: _s, approvedOn: _o, since: _v, tierWeights: _t, modifiers: _m, factorBounds: _f, criticalGapCap: _c, minimumWeight: _w, ...rest } = amp;
    const { name: _gn, role: _gr, summary: _gs, approvedOn: _go, since: _gv, tierWeights: _gt, modifiers: _gm, factorBounds: _gf, criticalGapCap: _gc, minimumWeight: _gw, ...grest } = grav;
    expect(rest).toEqual(grest);
  });

  it('scores the reference clients as measured in the design (20 Dec 2026), and Gravitas stays the default', () => {
    // Re-measured for methodology 9.7.0 (23 Dec 2026, coverage): the bank changed (a new default area, six critical questions, two cloud
    // questions, four retirements) and the reference clients were re-recorded; the method and profile rules are unchanged.
    const expected: Record<string, [number, number]> = { 'profile: on-premises-heavy': [54, 65], 'profile: cloud-heavy': [60, 53], 'profile: SaaS-heavy': [54, 50], 'profile: outsourced': [47, 52], 'profile: mixed': [56, 58], 'best possible answers': [100, 100], 'worst possible answers': [10, 9] };
    for (const [id, [c, v]] of Object.entries(expected)) {
      expect(head(id, 'amplitude'), id).toEqual({ costIQ: c, valueIQ: v });
      expect(head(id, null), id).toEqual(head(id, 'gravitas'));
    }
  });

  it('names itself on the result and applies no modifier where Gravitas applies some', () => {
    const r = engine.evaluate(cfg, { answers: client('profile: outsourced'), selectedAreas: AREAS, options: { scoringMethod: 'amplitude' } });
    expect(r.scoring).toMatchObject({ model: 'weighted', method: { id: 'amplitude', name: 'Amplitude' }, criticalGapCap: 100, minimumWeight: 1, modifiers: [] });
    expect(engine.evaluate(cfg, { answers: client('profile: outsourced'), selectedAreas: AREAS }).scoring.modifiers.length).toBeGreaterThan(0);
  });

  it('is not reachable through the services: they refuse engine options, so every stored result is scored with Gravitas', () => {
    expect(() => adapter.evaluateCostIq({ answers: client('profile: mixed'), options: { scoringMethod: 'amplitude' } })).toThrow();
    expect(adapter.evaluateCostIq({ answers: client('profile: mixed') }).scoring.method).toEqual({ id: 'gravitas', name: 'Gravitas' });
  });
});

/**
 * Methodology 9.3.0 (owner decision of 20 Dec 2026, "Fulcrum Option 1"): Fulcrum is Gravitas with the spend weighting of the cost headline unbounded. Gravitas
 * weights each spend-tied cost dimension by its share of spend relative to the average, held between half and twice an equal weight (decision 1, 30 Nov
 * 2026); Fulcrum drops those bounds. Spend transparency, cost governance and operations keep weight 1; dimension scores and the value headline are
 * Gravitas's. It needs a valid spend split and refuses to score without one. A comparison method, not reachable from the services.
 */
describe('Cost IQ 9.3.0: Fulcrum, the spend-weighted comparison method', () => {
  const ful = cfg.settings.scoring.methods.fulcrum, grav = cfg.settings.scoring.methods.gravitas;
  // Illustrative split used in the design of 20 Dec 2026 (percentages only, not client data).
  const SPLIT = { CLOUD: 40, SAAS: 15, APPS: 15, PEOPLE: 15, INFRA: 10, NETWORK: 5 };
  const withSplit = (id: string) => ({ ...goldens.clients.find((x: any) => x.id === id).answers, ...Object.fromEntries(Object.entries(SPLIT).map(([k, v]) => [`BASE:SHARE:${k}`, v])) });

  it('is Gravitas plus an unbounded spend weighting that requires a valid split', () => {
    expect(ful).toMatchObject({ name: 'Fulcrum', role: 'Comparison', model: 'weighted', since: '9.3.0', approvedBy: 'Product owner', approvedOn: '2026-12-20', headlineWeighting: { basis: 'spend-split', bounds: null, requiresValidSplit: true } });
    for (const k of ['tierWeights', 'unknown', 'criticalGapCap', 'minimumWeight', 'factorBounds', 'modifiers']) expect(ful[k], k).toEqual(grav[k]);
    expect(grav.headlineWeighting).toBeUndefined();
  });

  it('scores the illustrative split as measured in the design, with Gravitas\'s dimensions and value headline', () => {
    // Re-measured for methodology 9.7.0 (23 Dec 2026, coverage): the bank changed (a new default area, six critical questions, two cloud
    // questions, four retirements) and the reference clients were re-recorded; the method and profile rules are unchanged.
    const expected: Record<string, [number, number]> = { 'profile: mixed': [55, 55], 'profile: outsourced': [40, 36], 'profile: cloud-heavy': [57, 58] };
    for (const [id, [gCost, fCost]] of Object.entries(expected)) {
      const g = adapter.evaluateCostIq({ answers: withSplit(id) }), f = adapter.evaluateWithMethod({ answers: withSplit(id) }, 'fulcrum');
      expect([g.headlines.costIQ, f.headlines.costIQ], id).toEqual([gCost, fCost]);
      expect(f.headlines.valueIQ, id).toBe(g.headlines.valueIQ);
      expect(f.dimensions.map((d: any) => d.score), id).toEqual(g.dimensions.map((d: any) => d.score));
      expect(f.scoring.method, id).toEqual({ id: 'fulcrum', name: 'Fulcrum' });
      for (const d of ['COST-01', 'COST-02', 'COST-08']) expect(f.weighting.weights[d], `${id} ${d}`).toBe(1);
    }
    // Unbounded: a dimension with 40% of spend counts more than twice an equal weight under Fulcrum, and exactly twice under Gravitas.
    expect(adapter.evaluateWithMethod({ answers: withSplit('profile: cloud-heavy') }, 'fulcrum').weighting.weights['COST-03']).toBeGreaterThan(2);
    expect(adapter.evaluateCostIq({ answers: withSplit('profile: cloud-heavy') }).weighting.weights['COST-03']).toBe(2);
  });

  it('refuses to score without a valid spend split rather than falling back', () => {
    const a = goldens.clients.find((x: any) => x.id === 'profile: mixed').answers;
    expect(() => adapter.evaluateWithMethod({ answers: a }, 'fulcrum')).toThrow('scoring method fulcrum needs a valid spend split');
    // A split that does not sum to 95-105 is already refused by the input contract, whatever the method.
    expect(() => adapter.evaluateWithMethod({ answers: { ...a, 'BASE:SHARE:CLOUD': 40 } }, 'fulcrum')).toThrow('share_total');
  });

  it('leaves the method of record unchanged and is not reachable through the services', () => {
    for (const id of ['profile: mixed', 'profile: outsourced']) expect(adapter.evaluateWithMethod({ answers: withSplit(id) }, null)).toEqual(adapter.evaluateCostIq({ answers: withSplit(id) }));
    expect(() => adapter.evaluateCostIq({ answers: withSplit('profile: mixed'), options: { scoringMethod: 'fulcrum' } })).toThrow();
    expect(() => adapter.evaluateWithMethod({ answers: withSplit('profile: mixed') }, 'meridian')).toThrow('not registered');
  });
});

/**
 * Methodology 9.4.0 (owner approval of the Meridians proposal, 22 Dec 2026): four enterprise profiles a consultant chooses. Each multiplies
 * dimensions' headline weights (1 where it names none); with a spend split the combined weight stays within 0.5 to 2. Dimension scores do
 * not change. Allowed with Gravitas and Amplitude, refused with Fulcrum; engine only until the method-choice change.
 */
describe('Cost IQ 9.4.0: Meridians, enterprise profiles', () => {
  const reg = cfg.settings.scoring.meridians;
  const client = (id: string) => goldens.clients.find((x: any) => x.id === id).answers;
  const SPLIT = { CLOUD: 40, SAAS: 15, APPS: 15, PEOPLE: 15, INFRA: 10, NETWORK: 5 };
  const withSplit = (id: string) => ({ ...client(id), ...Object.fromEntries(Object.entries(SPLIT).map(([k, v]) => [`BASE:SHARE:${k}`, v])) });

  it('registers the four approved profiles with the approved weights, within the approved steps', () => {
    expect(Object.keys(reg)).toEqual(['regulated', 'public-sector', 'outsourced', 'cloud-native']);
    expect(reg['public-sector'].weights).toEqual({ 'COST-01': 1.5, 'COST-02': 1.5, 'COST-06': 1.25, 'COST-07': 1.5, 'VALUE-02': 1.25, 'VALUE-03': 1.5 });
    const dims = new Set(cfg.dimensions.map((d: any) => d.id));
    for (const [id, m] of Object.entries<any>(reg)) {
      expect(m, id).toMatchObject({ approvedBy: 'Product owner', approvedOn: '2026-12-22', since: '9.4.0', methods: ['gravitas', 'amplitude'], combinedBounds: [0.5, 2] });
      for (const [d, w] of Object.entries<number>(m.weights)) { expect(dims.has(d), `${id} ${d}`).toBe(true); expect([0.75, 1.25, 1.5], `${id} ${d}`).toContain(w); }
    }
  });

  it('scores the reference clients as in the approved proposal, with Gravitas\'s dimension scores', () => {
    // Re-measured for methodology 9.7.0 (23 Dec 2026, coverage): the bank changed (a new default area, six critical questions, two cloud
    // questions, four retirements) and the reference clients were re-recorded; the method and profile rules are unchanged.
    const expected: Record<string, Record<string, [number, number]>> = {
      'profile: on-premises-heavy': { 'regulated': [54, 64], 'public-sector': [54, 65], 'outsourced': [53, 66], 'cloud-native': [54, 64] },
      'profile: cloud-heavy': { 'regulated': [54, 48], 'public-sector': [54, 49], 'outsourced': [55, 46], 'cloud-native': [55, 47] },
      'profile: SaaS-heavy': { 'regulated': [60, 50], 'public-sector': [60, 46], 'outsourced': [61, 52], 'cloud-native': [59, 50] },
      'profile: outsourced': { 'regulated': [47, 51], 'public-sector': [48, 55], 'outsourced': [49, 50], 'cloud-native': [44, 52] },
      'profile: mixed': { 'regulated': [55, 56], 'public-sector': [56, 56], 'outsourced': [55, 55], 'cloud-native': [55, 57] }
    };
    for (const [cid, byM] of Object.entries(expected)) {
      const g = adapter.evaluateCostIq({ answers: client(cid) });
      for (const [mid, [c, v]] of Object.entries(byM)) {
        const r = adapter.evaluateWithMethod({ answers: client(cid) }, null, mid);
        expect([r.headlines.costIQ, r.headlines.valueIQ], `${cid} ${mid}`).toEqual([c, v]);
        expect(r.dimensions.map((d: any) => d.score), `${cid} ${mid}`).toEqual(g.dimensions.map((d: any) => d.score));
        expect(r.scoring, `${cid} ${mid}`).toMatchObject({ method: { id: 'gravitas' }, meridian: { id: mid, name: reg[mid].name } });
      }
    }
  });

  it('with a spend split, multiplies the spend weight and holds the combined weight within 0.5 to 2', () => {
    const plain = adapter.evaluateCostIq({ answers: withSplit('profile: cloud-heavy') }).weighting.weights;
    const r = adapter.evaluateWithMethod({ answers: withSplit('profile: cloud-heavy') }, null, 'cloud-native');
    expect(plain['COST-03']).toBe(2);
    expect(r.weighting.weights['COST-03']).toBe(2);
    expect(r.weighting.weights['COST-04']).toBe(Math.round(Math.min(2, plain['COST-04'] * 1.25) * 100) / 100);
    expect(r.weighting).toMatchObject({ method: 'spend-split', meridian: 'cloud-native', split: 'valid' });
    for (const w of Object.values<number>(r.weighting.weights)) { expect(w).toBeGreaterThanOrEqual(0.5); expect(w).toBeLessThanOrEqual(2); }
  });

  it('works with Amplitude, is refused with Fulcrum or when unregistered, and leaves results without one unchanged', () => {
    expect(adapter.evaluateWithMethod({ answers: client('profile: mixed') }, 'amplitude', 'regulated').scoring).toMatchObject({ method: { id: 'amplitude' }, meridian: { id: 'regulated' } });
    expect(() => adapter.evaluateWithMethod({ answers: withSplit('profile: mixed') }, 'fulcrum', 'regulated')).toThrow('cannot be used with scoring method fulcrum');
    expect(() => adapter.evaluateWithMethod({ answers: client('profile: mixed') }, null, 'toString')).toThrow('Meridian toString is not registered');
    const g = adapter.evaluateCostIq({ answers: client('profile: mixed') });
    expect(g.scoring.meridian).toBeUndefined();
    expect(g.weighting.meridian).toBeUndefined();
    expect(adapter.evaluateWithMethod({ answers: client('profile: mixed') }, null, null)).toEqual(g);
  });
});

/**
 * Methodology 9.5.0 (23 Dec 2026): a consultant chooses the scoring method and an enterprise profile for an assessment, as consultant
 * inputs beside the answers (BASE:SCORING_METHOD, BASE:MERIDIAN). The input contract validates them, the services score with them, and
 * the result, the report and the page name them. Owner decisions of 23 Dec 2026: the choice is fixed at completion (answers are), and
 * a profile is named neutrally ("Enterprise profile: Regulated") until the owner confirms the name check on "Meridian".
 */
describe('Cost IQ 9.5.0: choosing the method and the enterprise profile', () => {
  const K = adapter.CONSULTANT_INPUTS.keys;
  const mixed = goldens.clients.find((x: any) => x.id === 'profile: mixed').answers;
  const SPLIT = { 'BASE:SHARE:CLOUD': 40, 'BASE:SHARE:SAAS': 15, 'BASE:SHARE:APPS': 15, 'BASE:SHARE:PEOPLE': 15, 'BASE:SHARE:INFRA': 10, 'BASE:SHARE:NETWORK': 5 };
  const codes = (answers: any, stage: 'draft' | 'final' = 'final') => adapter.inputContract.validateAnswers(answers, { stage }).errors.map((e: any) => `${e.path} ${e.code}`);

  it('the consultant inputs name the two keys, and the questions API serves the registry the page offers', () => {
    expect(K).toMatchObject({ scoringMethod: 'BASE:SCORING_METHOD', meridian: 'BASE:MERIDIAN' });
    expect(adapter.CONSULTANT_INPUTS.version).toBe('1.3.0');
    const s = adapter.questions().consultantInputs.scoring;
    expect(s.method).toBe('gravitas');
    expect(s.methods.map((m: any) => [m.id, m.needsSpendSplit])).toEqual([['gravitas', false], ['amplitude', false], ['fulcrum', true]]);
    expect(s.meridians.map((m: any) => m.label)).toEqual(['Regulated', 'Public Sector', 'Outsourced', 'Cloud-native']);
  });

  it('the contract refuses an unregistered choice, a profile the method does not allow, and Fulcrum without a split at completion', () => {
    expect(codes({ ...mixed, [K.scoringMethod]: 'amplitude', [K.meridian]: 'regulated' })).toEqual([]);
    expect(codes({ ...mixed, [K.scoringMethod]: 'toString' })).toEqual(['answers.BASE:SCORING_METHOD not_option']);
    expect(codes({ ...mixed, [K.meridian]: 'meridian regulated' })).toEqual(['answers.BASE:MERIDIAN not_option']);
    expect(codes({ ...mixed, [K.scoringMethod]: 'fulcrum', [K.meridian]: 'regulated', ...SPLIT })).toEqual(['answers.BASE:MERIDIAN not_allowed_with_method']);
    expect(codes({ ...mixed, [K.scoringMethod]: 'fulcrum' })).toEqual(['answers.BASE:SCORING_METHOD needs_spend_split']);
    expect(codes({ ...mixed, [K.scoringMethod]: 'fulcrum' }, 'draft')).toEqual([]);
    expect(codes({ ...mixed, [K.scoringMethod]: 'fulcrum', ...SPLIT })).toEqual([]);
    // The browser copy is the same contract (validate-cost-iq checks the bytes).
    expect(readFileSync(join(__dirname, '../../../Accelerators/assets/cost-iq-input-contract.js'), 'utf8')).toBe(readFileSync(join(__dirname, '../src/accelerators/cost-iq/input-contract.cjs'), 'utf8'));
  });

  it('the services score with the choice, as the engine does, and with Gravitas and no profile when nothing is chosen', () => {
    const r = adapter.evaluateCostIq({ answers: { ...mixed, [K.scoringMethod]: 'amplitude', [K.meridian]: 'regulated' } });
    const e = adapter.evaluateWithMethod({ answers: { ...mixed, [K.scoringMethod]: 'amplitude', [K.meridian]: 'regulated' } }, 'amplitude', 'regulated');
    expect(r).toEqual(e);
    expect(r.scoring).toMatchObject({ method: { id: 'amplitude', name: 'Amplitude' }, meridian: { id: 'regulated', label: 'Regulated' } });
    const f = adapter.evaluateCostIq({ answers: { ...mixed, [K.scoringMethod]: 'fulcrum', ...SPLIT } });
    expect(f.scoring.method.id).toBe('fulcrum');
    const g = adapter.evaluateCostIq({ answers: mixed });
    expect(g.scoring.method.id).toBe('gravitas');
    expect(g.scoring.meridian).toBeUndefined();
    expect(adapter.evaluateCostIq({ answers: { ...mixed, [K.scoringMethod]: 'gravitas' } }).headlines).toEqual(g.headlines);
  });

  const reportOf = (answers: Record<string, unknown>) => {
    const scope = { selectedAreas: AREAS };
    const i: CostIqReportInput = { result: adapter.evaluateCostIq({ answers, scope }) as CostIqResult, answers, selectedAreas: AREAS, scope: adapter.scopeCounts({ answers, scope }), assessmentDate: '2026-12-23', currency: 'GBP', finops: null, finopsLinkedAt: null };
    const doc = (view: 'consultant' | 'client') => costIqReport(i, { client: 'Example Client', preparedBy: 'LTM consultant', dataProvidedBy: 'Example Client', view });
    const text = (view: 'consultant' | 'client' = 'consultant') => { const out: string[] = []; walkSegments(doc(view), s => out.push(typeof s === 'string' ? s : s.text)); return out.join(''); };
    return { i, doc, text };
  };

  it('the report describes Amplitude and the profile as they scored, names the profile neutrally, and passes its checks', () => {
    const r = reportOf({ ...mixed, [K.scoringMethod]: 'amplitude', [K.meridian]: 'regulated' }), t = r.text();
    expect(t.split('Scoring method: Amplitude (comparison). Enterprise profile: Regulated (A-20). ').length - 1).toBe(2);
    expect(t).toContain('Every question counts the same. No cap applies when a critical question is answered at its weakest level.');
    expect(t).toContain('Every question carries the same weight, with no adjustment for the client\'s situation.');
    expect(t).toContain('The headline scores apply the enterprise profile Regulated (A-20); it counts more for ');
    expect(t).toContain('Regulated, chosen by the consultant: each dimension\'s headline weight is multiplied by ');
    expect(t).not.toContain('A question counts three times');
    expect(t).not.toMatch(/Meridian/);
    expect(r.text('client')).not.toMatch(/Meridian/);
    for (const view of ['consultant', 'client'] as const) expect(checkCostIqReport(r.doc(view), r.i, view, '2026-12-23').failures, view).toEqual([]);
  });

  it('the report describes Fulcrum\'s unbounded spend weighting, and a Gravitas report reads as before', () => {
    const f = reportOf({ ...mixed, [K.scoringMethod]: 'fulcrum', ...SPLIT }).text();
    expect(f).toContain('Scoring method: Fulcrum (comparison). ');
    expect(f).toContain('relative to the average, with no bounds');
    expect(f).toContain('the cost headline is weighted fully by the split of spend, with no bounds.');
    const g = reportOf(mixed).text();
    expect(g).toContain('Scoring method: Gravitas (method of record). Each dimension is the weighted average of the scored answers that feed it, on a scale where a higher score is stronger practice. A question counts three times if LTM rates it critical, twice if important and once if supporting. A critical question answered at its weakest level, or with "We do not know", holds its dimension at 50 or below. The scores describe');
    expect(g).not.toContain('Enterprise profile');
    expect(g).not.toContain('A-20');
  });
});
