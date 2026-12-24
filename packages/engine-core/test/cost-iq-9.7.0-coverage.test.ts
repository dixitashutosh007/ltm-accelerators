import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const adapter = require('../src/accelerators/cost-iq/evaluate.cjs');
const engine = require('../src/accelerators/cost-iq/canon/costiq-engine-v10.cjs');
const cfg = require('../src/accelerators/cost-iq/canon/config/master-v6.6.json');
const calibration = require('../src/accelerators/cost-iq/canon/config/finding-activation-calibration-v7.1.1.json');
const Q = new Map<string, any>(cfg.questions.map((q: any) => [q.id, q]));
const findings = (answers: object) => adapter.evaluateCostIq({ answers }).findings.map((f: any) => f.id);

/**
 * Methodology 9.7.0 (23 Dec 2026) is the coverage release the product owner chose from COVERAGE-PROPOSAL-9.7.0.md:
 * C1a Platform & Data is a default area; C2 every dimension has a critical question, on the full critical curve; C3 two cloud
 * questions for the FinOps Allocation and Anomaly Management gaps; C4 the overlapping questions are retired or no longer scored.
 */
describe('Cost IQ 9.7.0: coverage', () => {
  it('C1a: a default run includes Platform & Data, so Platform, Storage & Data Economics is scored', () => {
    expect(cfg.settings.selection.defaultAreas).toEqual(['Infrastructure', 'Applications', 'Platform & Data']);
    const shown: Set<string> = engine.shownQuestionIds(cfg, cfg.settings.selection.defaultAreas, { 'CORE-01': ['ON_PREM', 'DATA'] });
    expect(cfg.questions.filter((q: any) => shown.has(q.id) && q.scoring?.weightTier && q.scoring.dimensionIds.includes('COST-11')).length).toBeGreaterThanOrEqual(2);
  });

  it('C2: every cost and value dimension has a critical question, and the six new ones use the full critical curve', () => {
    for (const d of cfg.dimensions) expect(cfg.questions.some((q: any) => q.scoring?.weightTier === 'critical' && q.scoring.dimensionIds.includes(d.id)), d.id).toBe(true);
    const curves: Record<string, Record<string, number>> = {
      'ADP-62': { LOADED_USED: 100, LOADED_REPORTED: 70, ONE_GROUP: 35, BUDGET_ONLY: 0, UNKNOWN: 0 },
      'ADP-59': { DISCIPLINED: 100, GOVERNED: 85, MIXED: 60, LIMITED: 30, NONE: 0, UNKNOWN: 0 },
      'ADP-45': { GOVERNED: 100, REVIEW: 85, RARE: 60, LOCKED: 30, NONE: 0, UNKNOWN: 0 },
      'ADP-102': { MANAGED: 100, KNOWN: 85, TOTAL: 60, VOLUME: 30, COST_UNKNOWN: 0, UNKNOWN: 0 },
      'ADP-67': { UNIT_USED: 100, UNIT_TRACKED: 70, TOP_LEVEL: 35, NOT_TRACKED: 0, UNKNOWN: 0 },
      'ADP-82': { SURVEYED_USED: 100, SURVEYED: 70, INFORMAL: 35, NOT_GATHERED: 0, UNKNOWN: 0 }
    };
    for (const [id, map] of Object.entries(curves)) expect(Q.get(id).scoring, id).toMatchObject({ weightTier: 'critical', defaultMap: map });
  });

  it('C3: asks about cloud cost allocation and unexpected cost rises, for public cloud only, in Cloud Economics', () => {
    for (const [id, tier] of [['ADP-109', 'important'], ['ADP-110', 'supporting']]) {
      const q = Q.get(id);
      expect(q.scoring, id).toMatchObject({ dimensionIds: ['COST-03'], weightTier: tier });
      expect(q.applicableWhen, id).toEqual({ questionId: 'CORE-01', anyOf: ['PUBLIC_CLOUD'] });
      expect(q.options.at(-1), id).toEqual({ id: 'UNKNOWN', label: 'We do not know.' });
      expect(Object.values(q.scoring.defaultMap), id).toEqual([100, 80, 60, 40, 20, 20]);
    }
    const shown = (fp: string[]) => engine.shownQuestionIds(cfg, ['Cloud Economics'], { 'CORE-01': fp });
    expect(shown(['PUBLIC_CLOUD']).has('ADP-109')).toBe(true);
    expect(shown(['ON_PREM']).has('ADP-109')).toBe(false);
  });

  it('C4: refuses answers to the four retired questions by name, and ADP-108 asks the ADP-29 share the right way round', () => {
    for (const id of ['ADP-23', 'CORE-44', 'ADP-38', 'ADP-29']) {
      expect(Q.has(id), id).toBe(false);
      expect(cfg.settings.selection.retired.questions, id).toContain(id);
      expect(() => adapter.evaluateCostIq({ answers: { [id]: id === 'ADP-29' ? 40 : 'UNKNOWN' } }), id).toThrow(/retired_question/);
    }
    const q = Q.get('ADP-108');
    expect(q.scoring).toMatchObject({ dimensionIds: ['VALUE-03'], normalize: 'direct-0-100', weightTier: 'important' });
    expect(engine.scoreQuestion(q, 90, {})).toBeGreaterThan(engine.scoreQuestion(q, 10, {}));
    expect(findings({ 'ADP-108': 30 })).toContain('F-018');
    expect(findings({ 'ADP-108': 80 })).not.toContain('F-018');
  });

  it('C4: ADP-06 and ADP-11 no longer score but still raise their findings', () => {
    for (const id of ['ADP-06', 'ADP-11']) expect(Q.get(id).scoring.method, id).toBe('signal-only');
    const dims = (answers: object) => adapter.evaluateCostIq({ answers }).dimensions.map((d: any) => [d.id, d.score]);
    expect(dims({ 'CORE-01': ['SAAS'], 'ADP-06': 'GT10' })).toEqual(dims({ 'CORE-01': ['SAAS'], 'ADP-06': 'NONE' }));
    expect(findings({ 'CORE-01': ['SAAS'], 'ADP-06': 'GT10' })).toContain('F-007');
    expect(findings({ 'CORE-01': ['ON_PREM'], 'ADP-11': 1 })).toContain('F-009');
  });

  it('calibration 7.6.0 triggers only on questions the bank asks', () => {
    expect(calibration.version).toBe('7.6.0');
    for (const [f, tests] of Object.entries<any[]>(calibration.findingActivation)) for (const t of tests) expect(Q.has(t.questionId), `${f} ${t.questionId}`).toBe(true);
  });
});
