/**
 * Production plan 0.3 (30 Nov 2026): the first 100 days act on the value the summary states. Every sized move whose
 * finding has a delivery step is addressed there, largest first, up to the three steps shown.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { costIqFirst100, indicativeFor, type CostIqReportInput, type CostIqResult } from '../src/accelerators/cost-iq/report';

const require = createRequire(import.meta.url);
const adapter = require('../src/accelerators/cost-iq/evaluate.cjs');
const cfg = require('../src/accelerators/cost-iq/canon/config/master-v6.6.json');
const engine = require('../src/accelerators/cost-iq/canon/costiq-engine-v10.cjs');
const AREAS: string[] = cfg.settings.selection.defaultAreas;
const FOOTPRINTS = [['ON_PREM', 'VMWARE', 'COLO', 'EXTERNAL', 'NETWORK'], ['PUBLIC_CLOUD', 'SAAS', 'AI', 'DATA'], ['SAAS', 'END_USER', 'SOFTWARE'], ['EXTERNAL', 'SOFTWARE', 'NETWORK'], ['ON_PREM', 'PUBLIC_CLOUD', 'SAAS', 'SOFTWARE', 'EXTERNAL', 'AI']];

function input(footprint: string[], salt: number): CostIqReportInput {
  const answers: Record<string, unknown> = { 'CORE-01': footprint, 'CORE-16': 'TRUE' };
  const shown: Set<string> = engine.shownQuestionIds(cfg, AREAS, answers);
  let seed = salt; const next = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  for (const q of cfg.questions) {
    if (!shown.has(q.id) || q.id === 'CORE-01') continue;
    const opts = (q.options || []).map((o: any) => o.id);
    if (opts.length) answers[q.id] = q.interaction === 'multi-select' ? opts.filter(() => next() < 0.5).slice(0, 4).concat(opts[0]).filter((x: string, k: number, a: string[]) => a.indexOf(x) === k) : opts[Math.floor(next() * opts.length)];
    else if (q.interaction === 'stars') answers[q.id] = 1 + Math.floor(next() * 5); else if (['slider', 'range'].includes(q.interaction)) answers[q.id] = Math.floor(next() * 100);
  }
  const scope = { selectedAreas: AREAS };
  return { result: adapter.evaluateCostIq({ answers, scope }) as CostIqResult, answers, selectedAreas: AREAS, scope: adapter.scopeCounts({ answers, scope }), assessmentDate: '2026-11-30', currency: 'GBP', finops: null, finopsLinkedAt: null };
}

const recs: { id: string; findingIds: string[] }[] = cfg.recommendations;
const delivered = new Set<string>(require('../src/accelerators/cost-iq/delivery-library.json').packages.map((p: any) => p.recommendationId ?? p.id));

describe('Cost IQ first 100 days', () => {
  const runs = FOOTPRINTS.flatMap(fp => Array.from({ length: 40 }, (_, k) => input(fp, 101 + k * 7)));

  it('addresses the largest sized moves first, whenever they have a delivery step', () => {
    let sizedRuns = 0;
    for (const i of runs) {
      const steps = costIqFirst100(i);
      expect(steps.length).toBeLessThanOrEqual(3);
      const sized = indicativeFor(i).lines.filter(l => l.counted).sort((a, b) => b.shareHigh - a.shareHigh).map(l => l.findingId);
      if (sized.length) sizedRuns++;
      const raised = new Set(i.result.recommendations.map((r: any) => r.id));
      const needed: string[] = [];
      for (const f of sized) {
        const r = recs.find(x => x.findingIds.includes(f) && raised.has(x.id) && delivered.has(x.id));
        if (r && !needed.includes(r.id)) needed.push(r.id);
      }
      expect(steps.slice(0, Math.min(3, needed.length))).toEqual(needed.slice(0, 3));
    }
    expect(sizedRuns).toBeGreaterThan(50);
  });
});
