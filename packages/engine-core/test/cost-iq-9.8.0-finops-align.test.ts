import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const adapter = require('../src/accelerators/cost-iq/evaluate.cjs');
const engine = require('../src/accelerators/cost-iq/canon/costiq-engine-v10.cjs');
const cfg = require('../src/accelerators/cost-iq/canon/config/master-v6.6.json');
const thresholds = require('../src/accelerators/finops-iq/registry/thresholds.json');
const Q = new Map<string, any>(cfg.questions.map((q: any) => [q.id, q]));
const prev = new Map<string, any>(adapter.ARCHIVED_BANKS['9.7.0'].bank.questions.map((q: any) => [q.id, q]));
const THR = new Map<string, any>(thresholds.thresholds.map((t: any) => [t.id, t]));
const ids = (id: string) => Q.get(id).options.map((o: any) => o.id);

/**
 * Methodology 9.8.0 (28 Dec 2026): the product owner chose to align ADP-109 and ADP-110 with FinOps IQ, after the 9.7.0
 * advisory review found they repeated FinOps IQ topics on a different ladder (BOUNDARY.md, CD4). Cost IQ keeps the two
 * light questions; FinOps IQ keeps the depth. Both tools now rate allocation and anomaly handling on the same levels.
 */
describe('Cost IQ 9.8.0: ADP-109 and ADP-110 use the FinOps IQ levels', () => {
  it('ADP-109 follows THR-FIN-01: more than 90, 85 to 90, then 70 to 85 and under 70 (FinOps IQ treats both as below 85)', () => {
    expect(THR.get('THR-FIN-01').rule).toMatchObject({ run: expect.stringContaining('90%'), walk: '85-90%', crawl: expect.stringContaining('85%') });
    expect(Q.get('ADP-109').scoring.defaultMap).toEqual({ GT90: 100, '85_90': 80, '70_85': 60, LT70: 40, NOT_MEASURED: 20, UNKNOWN: 20 });
    // The levels are the share alone; the 9.7.0 levels mixed a share with a remediation practice.
    for (const o of Q.get('ADP-109').options.slice(0, 4)) expect(o.label, o.id).not.toMatch(/fixed|reported/);
    expect(Q.get('ADP-109').prompt).toContain('splitting shared costs');
  });

  it('ADP-110 follows THR-FIN-06: all accounts within one business day, major accounts weekly, fixed alerts, the invoice', () => {
    expect(THR.get('THR-FIN-06').rule.run).toContain('one business day');
    expect(Q.get('ADP-110').scoring.defaultMap).toEqual({ AUTOMATED_ALL: 100, AUTOMATED_MAJOR: 80, STATIC_ALERTS: 60, INVOICE: 40, NONE: 20, UNKNOWN: 20 });
    expect(Q.get('ADP-110').options[0].label).toContain('one business day');
    expect(Q.get('ADP-110').options[1].label).toContain('at least weekly');
  });

  it('an answer ID whose meaning changed is new, so a 9.7.0 answer is refused by name, never read on the new scale', () => {
    for (const [id, old] of [['ADP-109', ['70_90', '40_70', 'LT40']], ['ADP-110', ['AUTOMATED', 'REVIEWED', 'LATE']]] as const) {
      for (const a of old) {
        expect(prev.get(id).options.map((o: any) => o.id), `${id} ${a} in 9.7.0`).toContain(a);
        expect(ids(id), `${id} ${a}`).not.toContain(a);
        expect(() => adapter.evaluateCostIq({ answers: { 'CORE-01': ['PUBLIC_CLOUD'], [id]: a } }), `${id} ${a}`).toThrow(/not_option/);
      }
    }
  });

  it('the scoring of the corrected change record: unknown is left out under Gravitas and both questions raise no finding', () => {
    const answers = { 'CORE-01': ['PUBLIC_CLOUD'], 'ADP-01': 'UNKNOWN' };
    const cost03 = (extra: object) => engine.dimensions(cfg, { ...answers, ...extra }, {}, engine.shownQuestionIds(cfg, ['Cloud Economics'], answers))
      .find((d: any) => d.id === 'COST-03').score;
    expect(cost03({ 'ADP-109': 'UNKNOWN', 'ADP-110': 'UNKNOWN' })).toBe(cost03({}));
    // A real answer does count, so the equality above is the unknown being left out, not the question being ignored.
    expect(cost03({ 'ADP-109': 'GT90' })).toBeGreaterThan(cost03({}));
    for (const id of ['ADP-109', 'ADP-110']) expect(Q.get(id).findingIds, id).toEqual([]);
  });

  it('the page removes, and names, a resumed draft answer that is no longer one of the options', () => {
    const page = readFileSync(new URL('../../../Accelerators/cost-iq-v10.html', import.meta.url), 'utf8');
    expect(page).toContain("q.interaction==='single-select'&&Array.isArray(q.options)&&q.options.length>0&&typeof a==='string'&&a!=='UNKNOWN'&&!q.options.some(o=>o.id===a)");
    expect(page).toContain('Removed because the answer choices changed, so please answer again: ');
  });
});
