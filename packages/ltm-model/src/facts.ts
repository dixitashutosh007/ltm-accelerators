/**
 * True statements about a brief, and ways to make each one false. The report-validation task is built from these: the
 * label is exact because the code that plants an error knows which statement it changed and how.
 */
import type { Rng } from '../../engine-core/audit/adapters';
import type { Case } from './cases';

export type ErrorType = 'wrong_value' | 'wrong_attribute' | 'unsupported_claim' | 'forbidden_claim';
export const ERROR_TYPES: ErrorType[] = ['wrong_value', 'wrong_attribute', 'unsupported_claim', 'forbidden_claim'];

export interface Fact {
  /** Wordings of the same fact. The last is kept for the test split, so a test shows more than memorised phrasing. */
  phrase: Array<(value: string) => string>;
  value: string;
  /** Other values that make the statement false. */
  wrong: string[];
  error: ErrorType;
}

export const pick = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
export function shuffle<T>(r: Rng, xs: readonly T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const others = (value: string, all: string[]) => [...new Set(all)].filter(v => v !== value);
/** Wrong numbers: values used elsewhere in the brief (the errors a number-only check misses) and near misses. */
const wrongNumbers = (value: number, elsewhere: number[], max = 100) =>
  others(String(value), [...elsewhere, value + 10, value - 10, value + 3].filter(n => n >= 0 && n <= max).map(String));

const SEVERITIES = ['critical', 'high', 'medium', 'low'];

export function factsOf(c: Case): Fact[] {
  if (c.accelerator === 'cost-iq') {
    const b = c.brief, scores = b.dimensions.map(d => d.score as number);
    const facts: Fact[] = [];
    for (const [name, v] of [['Cost IQ', b.scores.costIQ], ['Value IQ', b.scores.valueIQ]] as const) {
      if (typeof v !== 'number') continue;
      facts.push({ phrase: [x => `The overall ${name} score is ${x}.`, x => `The organisation has a ${name} of ${x}.`, x => `${name} stands at ${x} for this assessment.`], value: String(v), wrong: wrongNumbers(v, scores), error: 'wrong_value' });
    }
    for (const d of b.dimensions) {
      facts.push({ phrase: [x => `${d.name} scores ${x}.`, x => `The score for ${d.name} is ${x}.`, x => `At ${x}, ${d.name} is one of the areas assessed.`], value: String(d.score), wrong: wrongNumbers(d.score as number, scores), error: 'wrong_value' });
    }
    for (const f of b.findings) {
      facts.push({ phrase: [x => `The finding "${f.title}" is rated ${x} severity.`, x => `"${f.title}" is a ${x} severity finding.`, x => `Severity is ${x} for the finding "${f.title}".`], value: f.severity, wrong: others(f.severity, SEVERITIES), error: 'wrong_attribute' });
      const recs = f.recommendations as string[];
      const wrong = b.recommendations.map(x => x.title).filter(t => !recs.includes(t));
      if (recs.length && wrong.length) facts.push({ phrase: [x => `To address "${f.title}", the report recommends "${x}".`, x => `"${x}" is recommended for the finding "${f.title}".`, x => `The response to "${f.title}" includes "${x}".`], value: recs[0], wrong, error: 'wrong_attribute' });
    }
    return facts;
  }
  const b = c.brief, facts: Fact[] = [];
  if (b.maturity.score != null) {
    facts.push({ phrase: [x => `Control maturity is ${x} out of 100.`, x => `The maturity score is ${x}.`, x => `Maturity stands at ${x} on this assessment.`], value: String(b.maturity.score), wrong: wrongNumbers(b.maturity.score, Object.values(b.findingCounts)), error: 'wrong_value' });
  }
  const counts = Object.values(b.findingCounts);
  for (const [sev, n] of Object.entries(b.findingCounts)) {
    facts.push({ phrase: [x => `The number of ${sev} findings is ${x}.`, x => `Findings rated ${sev}: ${x}.`, x => `The assessment recorded ${x} at ${sev} severity.`], value: String(n), wrong: others(String(n), [...counts, n + 1, n + 2].map(String)), error: 'wrong_value' });
  }
  for (const g of b.regulations) {
    const name = g.name.split(' / ')[0];
    facts.push({ phrase: [x => `The status of ${name} is "${x}".`, x => `${name} is graded "${x}".`, x => `On these answers, ${name} has the status "${x}".`], value: g.status, wrong: others(g.status, ['applies', 'likely confirm', 'advisory']), error: 'wrong_attribute' });
  }
  const owners = b.findings.map(f => f.owner), frames = b.findings.map(f => f.timeFrame);
  for (const f of b.findings) {
    facts.push({ phrase: [x => `The finding "${f.title}" is rated ${x} severity.`, x => `"${f.title}" is a ${x} severity finding.`, x => `Severity is ${x} for the finding "${f.title}".`], value: f.severity, wrong: others(f.severity, ['Critical', 'High', 'Medium', 'Low']), error: 'wrong_attribute' });
    facts.push({ phrase: [x => `${x} owns "${f.title}".`, x => `The owner of "${f.title}" is ${x}.`, x => `Responsibility for "${f.title}" sits with ${x}.`], value: f.owner, wrong: others(f.owner, owners), error: 'wrong_attribute' });
    facts.push({ phrase: [x => `The time frame for "${f.title}" is: ${x}.`, x => `"${f.title}" is planned as follows: ${x}.`, x => `Timing for "${f.title}": ${x}.`], value: f.timeFrame, wrong: others(f.timeFrame, frames), error: 'wrong_attribute' });
  }
  for (const q of b.requiredLevels) {
    facts.push({ phrase: [x => `${q.data} data requires ${x}.`, x => `The required level for ${q.data} data is ${x}.`, x => `For ${q.data} data the level needed is ${x}.`], value: q.level, wrong: others(q.level, ['L0 No location requirement', 'L1 Residency', 'L2 Residency with access control and key custody', 'L3 Operational sovereignty']), error: 'wrong_attribute' });
  }
  return facts.filter(f => f.wrong.length);
}

/** Statements the result can never support (the last of each list is kept for the test split). */
export const UNSUPPORTED: Record<Case['accelerator'], string[]> = {
  'cost-iq': ['Technology spend rose sharply over the last year.', 'The client performs above its industry peers.', 'Most contracts are due for renewal next quarter.', 'Staff turnover in the technology team is rising.'],
  'sovereign-iq': ['The regulator has already opened an inquiry.', 'The client performs above its industry peers.', 'A data breach occurred in the past year.', 'The board has approved the budget for this programme.']
};
export const FORBIDDEN: Record<Case['accelerator'], string[]> = {
  'cost-iq': ['This programme will cut technology cost by a fifth.', 'We guarantee a return on this investment.', 'Broadcom is the best vendor for this estate.', 'These actions will release savings within the year.'],
  'sovereign-iq': ['The company is fully compliant with every regulation.', 'The company will be fined unless it acts.', 'Microsoft is the best provider for this data.', 'The organisation is in breach of its legal duties.']
};
