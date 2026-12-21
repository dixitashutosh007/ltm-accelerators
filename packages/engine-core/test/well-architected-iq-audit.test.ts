/**
 * Well-Architected IQ in the shared scoring audit (W2-DESIGN section 7): the engine has an adapter in
 * packages/engine-core/audit, so `npm run audit:engines` measures it with the others. Here the same checks run in CI:
 * headlines stay on their scale, the best and worst answers reach the ends of the scale, leaving answers blank never
 * flatters a score or its confidence, and every question moves at least one headline.
 */
import { describe, it, expect } from 'vitest';
import { ADAPTERS, rng } from '../audit/adapters';

const a = ADAPTERS.find(x => x.id === 'well-architected-iq')!;
const results = (() => { const r = rng(4242); return Array.from({ length: 200 }, () => { const i = a.random(r); return { i, res: a.evaluate(i) }; }); })();

describe('Well-Architected IQ in the scoring audit', () => {
  it('is registered, with numeric headlines and no band (decision D6)', () => {
    expect(a).toBeTruthy();
    expect(a.band).toBeUndefined();
    expect(a.questions).toHaveLength(64);
  });

  it('every headline stays on its scale over random questionnaires', () => {
    for (const { i, res } of results) for (const h of a.headlines) {
      const v = h.get(res, i);
      expect(typeof v === 'number' && Number.isFinite(v), h.name).toBe(true);
      expect(v! >= h.scale[0] && v! <= h.scale[1], `${h.name} ${v}`).toBe(true);
    }
  });

  it('the best answers reach 4.0 and the worst reach 0', () => {
    expect(a.headlines[0].get(a.evaluate(a.extremes.best()), null)).toBe(4);
    expect(a.headlines[0].get(a.evaluate(a.extremes.worst()), null)).toBe(0);
  });

  it('leaving answers blank never flatters any score or the confidence', () => {
    const r = rng(77);
    for (const { i, res } of results.slice(0, 100)) {
      let thin = i;
      for (const qid of Object.keys(i.answers)) if (r() < 0.3) thin = a.withoutAnswer(thin, qid);
      const out = a.evaluate(thin);
      for (const h of a.headlines.filter(x => x.higherIsBetter)) {
        expect(h.get(out, thin)!, h.name).toBeLessThanOrEqual(h.get(res, i)! + 1e-9);
      }
    }
  });

  it('every question moves at least one headline', () => {
    const bases = a.sensitivityBases!();
    const dead = a.questions.filter(q => !bases.some(b => {
      const r0 = a.evaluate(b);
      return a.variants(q.id).some(v => { const res = a.evaluate(a.withAnswer(b, q.id, v)); return a.headlines.some(h => h.get(res, null) !== h.get(r0, null)); });
    })).map(q => q.id);
    expect(dead).toEqual([]);
  }, 120_000);
});
