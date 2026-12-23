/**
 * Synthetic assessments for training and testing the LTM model. Every case is a made-up questionnaire scored by the
 * real engine and reduced to the same redacted brief the live narrative uses, so no client data is involved and every
 * fact has a known right answer.
 *
 * Random answers alone give middling scores, so each case also draws a "strength" and takes that share of its answers
 * from the engine's best (or worst) questionnaire. That spreads the cases over the whole scale.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ADAPTERS, rng, type Rng } from '../../engine-core/audit/adapters';
import { costBrief } from '../../engine-core/src/accelerators/cost-iq/narrative';
import { evaluateSovereignIqV4 } from '../../engine-core/src/accelerators/sovereign-iq/v4';
import { sovereignBrief } from '../../engine-core/src/accelerators/sovereign-iq/v4/narrative';
import { EVAL_SET } from '../../engine-core/test/support/cost-iq-eval-set';

export type Accelerator = 'cost-iq' | 'sovereign-iq';
export type CostBrief = ReturnType<typeof costBrief>;
export type SovereignBrief = ReturnType<typeof sovereignBrief>;
export type Case = { id: string; hash: string } & (
  | { accelerator: 'cost-iq'; brief: CostBrief }
  | { accelerator: 'sovereign-iq'; brief: SovereignBrief }
);

const ASSESSMENT_DATE = '2026-10-26';
const adapter = (id: Accelerator) => ADAPTERS.find(a => a.id === id)!;
export const hashOf = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);

function mixedAnswers(id: Accelerator, r: Rng): Record<string, unknown> {
  const a = adapter(id);
  const answers = { ...a.random(r).answers };
  const target = (r() < 0.5 ? a.extremes.best() : a.extremes.worst()).answers;
  const strength = r() * 0.9;
  // Only answers already given are replaced, so blanks stay blank.
  for (const k of Object.keys(answers)) if (k in target && r() < strength) answers[k] = target[k];
  return answers;
}

function makeCase(accelerator: Accelerator, seed: number): Case {
  const r = rng(seed);
  for (let i = 0; i < 5; i++) r(); // neighbouring seeds start close together
  const answers = mixedAnswers(accelerator, r);
  if (accelerator === 'cost-iq') {
    const brief = costBrief(adapter('cost-iq').evaluate({ answers }));
    return { id: `cost-iq-${seed}`, hash: hashOf(brief), accelerator, brief };
  }
  const mode = r() < 0.5 ? 'executive' : 'workshop';
  const brief = sovereignBrief(evaluateSovereignIqV4({ mode, answers, assessmentDate: ASSESSMENT_DATE }));
  return { id: `sovereign-iq-${seed}`, hash: hashOf(brief), accelerator, brief };
}

/** The approved live-eval cases (Cost IQ CQ8, Sovereign IQ S9). They are only ever in the test split. */
export function gateCases(): Case[] {
  const archetypes: any[] = JSON.parse(readFileSync(new URL('../../../docs/cio-readiness/sovereign-iq/design/archetypes.json', import.meta.url), 'utf8')).archetypes;
  return [
    ...EVAL_SET.map((c): Case => { const brief = costBrief(c.result); return { id: `gate ${c.id}`, hash: hashOf(brief), accelerator: 'cost-iq', brief }; }),
    ...archetypes.flatMap(a => (['executive', 'workshop'] as const).map((mode): Case => {
      const brief = sovereignBrief(evaluateSovereignIqV4({ mode, answers: a.answers, assessmentDate: ASSESSMENT_DATE }));
      return { id: `gate ${a.id} ${mode}`, hash: hashOf(brief), accelerator: 'sovereign-iq', brief };
    }))
  ];
}

/** `count` distinct cases from `firstSeed`, alternating accelerators, skipping any brief already in `seen`. */
export function syntheticCases(count: number, firstSeed: number, seen: Set<string>): Case[] {
  const out: Case[] = [];
  for (let i = 0; out.length < count; i++) {
    if (i > count * 5 + 50) throw new Error(`only ${out.length} distinct cases found for ${count}`);
    const c = makeCase(out.length % 2 ? 'sovereign-iq' : 'cost-iq', firstSeed + i * 7919);
    if (seen.has(c.hash)) continue;
    seen.add(c.hash);
    out.push(c);
  }
  return out;
}
