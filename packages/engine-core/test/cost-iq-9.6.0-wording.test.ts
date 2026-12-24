import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const adapter = require('../src/accelerators/cost-iq/evaluate.cjs');
const canon = require('../src/accelerators/cost-iq/canon/costiq-engine-v10.cjs');
const calibration = require('../src/accelerators/cost-iq/canon/config/finding-activation-calibration-v7.1.1.json');
const opportunityGates = require('../src/accelerators/cost-iq/canon/config/opportunity-recommendation-gates-v7.1.0.json');
// The approved 9.6.0 bank, as archived: 9.7.0 (coverage) changes the live bank on purpose; this file keeps proving what 9.6.0 was.
const cfg = adapter.ARCHIVED_BANKS['9.6.0'].bank;
const goldens = require('../../../docs/cio-readiness/cost-iq/goldens.json');
const prev = adapter.ARCHIVED_BANKS['9.5.0'].bank;
const byId = (b: any) => new Map(b.questions.map((q: any) => [q.id, q]));
const NOW = byId(cfg), OLD = byId(prev);

/**
 * Methodology 9.6.0 (23 Dec 2026) is a wording release from the coverage review (COVERAGE-REVIEW-9.5.md, decisions W1 to W3):
 * British spelling, "We do not know" on every scored question, a visibility gap as its own answer, "not applicable" last and clearer
 * prompts. It changes no weight, tier, dimension or curve, so every answer saved under 9.5.0 scores the same.
 */
describe('Cost IQ 9.6.0: a wording release that scores every 9.5.0 answer the same', () => {
  const GAP = ['CORE-26', 'ADP-09', 'ADP-25', 'ADP-27', 'ADP-31', 'ADP-32', 'ADP-39', 'ADP-41', 'ADP-48', 'ADP-51', 'ADP-60'];

  it('has the same questions, and every 9.5.0 option keeps its ID, its score and its dimension, tier and weight', () => {
    expect([...NOW.keys()]).toEqual([...OLD.keys()]);
    for (const [id, o] of OLD as Map<string, any>) {
      const n: any = NOW.get(id);
      expect({ ...n.scoring, defaultMap: undefined }, id).toEqual({ ...o.scoring, defaultMap: undefined });
      for (const [k, v] of Object.entries(o.scoring?.defaultMap ?? {})) expect(n.scoring.defaultMap[k], `${id} ${k}`).toBe(v);
      const ids = (o.options || []).map((x: any) => x.id);
      expect((n.options || []).map((x: any) => x.id).filter((x: string) => ids.includes(x)).sort(), id).toEqual([...ids].sort());
      expect(n.applicableWhen ?? null, id).toEqual(o.applicableWhen ?? null);
    }
  });

  it('scores each golden client the same as the 9.5.0 bank, under Gravitas and Amplitude, by default and with every area', () => {
    const run = (bank: any, answers: any, m: string, selectedAreas: string[] | null) => canon.evaluate(bank, { calibration, opportunityGates, answers, selectedAreas, options: { evidence: {}, feasibilityEvidence: {}, scoringMethod: m } });
    const all = Object.keys(cfg.settings.selection.areas);
    let n = 0;
    // An answer that could be saved under 9.5.0: the reference clients are re-recorded on the live bank (9.7.0 onwards), so an answer
    // to a question or option 9.5.0 did not have is dropped first.
    const saved = (answers: any) => Object.fromEntries(Object.entries(answers).filter(([id, v]) => {
      const q: any = OLD.get(id) ?? (/^(CORE|ADP|CTX)-/.test(id) ? null : {});
      if (!q) return false;
      const ids = (q.options || []).map((o: any) => o.id);
      return !ids.length || (Array.isArray(v) ? v : [v]).every(x => ids.includes(x));
    }));
    for (const c of goldens.clients) for (const m of ['gravitas', 'amplitude']) for (const areas of [null, all]) {
      const a = saved(c.answers), now = run(cfg, a, m, areas), was = run(prev, a, m, areas), tag = `${c.id} ${m} ${areas ? 'all' : 'default'}`;
      expect(now.headlines, tag).toEqual(was.headlines);
      expect(now.dimensions.map((d: any) => [d.id, d.score, d.answered]), tag).toEqual(was.dimensions.map((d: any) => [d.id, d.score, d.answered]));
      expect(now.findings.map((f: any) => f.id).sort(), tag).toEqual(was.findings.map((f: any) => f.id).sort());
      n++;
    }
    expect(n).toBe(goldens.clients.length * 4);
  });

  it('offers "We do not know" on every scored single choice, and a visibility gap is its own answer, scored as Unknown was', () => {
    for (const q of cfg.questions) {
      // ADP-38 is left as it is: the review proposes retiring it in 9.7.0 (COVERAGE-REVIEW-9.5.md, 3.4).
      if (!(q.scoring?.dimensionIds || []).length || q.interaction !== 'single-select' || q.id === 'ADP-38') continue;
      const u = (q.options || []).find((o: any) => o.id === 'UNKNOWN');
      expect(u?.label, q.id).toMatch(/^We (do not know|cannot say)/);
    }
    for (const id of GAP) {
      const q: any = NOW.get(id), o: any = OLD.get(id);
      const gap = q.options.find((x: any) => x.id === 'NO_VISIBILITY');
      expect(gap, id).toBeTruthy();
      expect(q.options.map((x: any) => x.id).indexOf('NO_VISIBILITY'), id).toBe(q.options.map((x: any) => x.id).indexOf('UNKNOWN') - 1);
      expect(q.scoring.defaultMap.NO_VISIBILITY, id).toBe(o.scoring.defaultMap.UNKNOWN);
    }
  });

  it('scores a visibility gap as a weak answer, where "We do not know" is left out on a question that is not critical', () => {
    const base = goldens.clients.find((x: any) => x.id === 'profile: mixed').answers;
    const dim = (answers: any) => canon.evaluate(cfg, { calibration, opportunityGates, answers, selectedAreas: null, options: { evidence: {}, feasibilityEvidence: {} } }).dimensions.find((d: any) => d.id === 'COST-08');
    const unknown = dim({ ...base, 'ADP-39': 'UNKNOWN' }), gap = dim({ ...base, 'ADP-39': 'NO_VISIBILITY' }), value = dim({ ...base, 'ADP-39': 'VALUE' });
    // "We do not know" on ADP-39 is left out, which leaves Operations below the minimum weight to score; the gap counts as a weak answer.
    expect(unknown.score).toBeNull();
    expect(gap.score).toBeLessThan(value.score);
    expect(gap.weightAnswered).toBeGreaterThan(unknown.weightAnswered);
  });

  it('keeps the findings that fired on the old Unknown firing on the visibility gap', () => {
    const cal = require('../src/accelerators/cost-iq/canon/config/finding-activation-calibration-v7.1.1.json');
    const triggers = (q: string) => Object.values(cal.findingActivation).flat().filter((t: any) => t.questionId === q);
    for (const q of ['CORE-26', 'ADP-31', 'ADP-32']) for (const t of triggers(q) as any[]) if (t.triggerOptions.includes('UNKNOWN')) expect(t.triggerOptions, q).toContain('NO_VISIBILITY');
    expect(cal.version).toMatch(/^7\.([5-9]|\d\d)\./);
  });

  it('uses British spelling in prompts, answers and guidance, and puts "not applicable" after "We do not know"', () => {
    const text = cfg.questions.flatMap((q: any) => [q.prompt, q.answerDesign, q.answerGuidance, ...(q.options || []).map((o: any) => o.label)]).join(' ');
    for (const w of ['organization', 'utilization', 'optimization', 'rationalization', 'prioritization', 'standardization', 'virtualization', 'modernization', 'licenses', ' license ', 'programs']) expect(text, w).not.toContain(w);
    for (const q of cfg.questions) {
      const ids = (q.options || []).map((o: any) => o.id), u = ids.indexOf('UNKNOWN');
      for (const na of ['NOT_APPLICABLE', 'NO_CONTRACTORS', 'NO_COMMERCIAL_DB', 'NO_VDI']) if (ids.includes(na) && u >= 0) expect(ids.indexOf(na), `${q.id} ${na}`).toBeGreaterThan(u);
    }
    expect(NOW.get('ADP-30')).toMatchObject({ prompt: 'How are transformation programmes re-baselined when costs, timelines or benefits change materially?' });
    expect(JSON.stringify(NOW.get('CORE-31'))).not.toContain('Savings Plan');
  });
});
