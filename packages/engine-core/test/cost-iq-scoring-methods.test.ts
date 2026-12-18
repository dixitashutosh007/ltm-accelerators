/**
 * Methodology 9.1.0 (modular design, step 3): scoring methods are a named registry in the bank (settings.scoring.methods), and
 * `method` names the method of record. Gravitas, the 9.0.0 weighting unchanged, is the only registered method. A further method
 * (Amplitude, Fulcrum, a Meridian profile) is a new entry in the registry, not an engine change, and needs the product owner's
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
  it('registers Gravitas, and only Gravitas, as the method of record, approved by the product owner', () => {
    const sc = cfg.settings.scoring;
    expect(sc).toMatchObject({ registry: 'costiq-scoring-methods/1', method: 'gravitas', since: '9.1.0' });
    expect(Object.keys(sc.methods)).toEqual(['gravitas']);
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
    expect(() => engine.evaluate(cfg, { answers: a, options: { scoringMethod: 'amplitude' } })).toThrow('scoring method amplitude is not registered in this bank');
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
