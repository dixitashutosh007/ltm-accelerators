/**
 * Scores one model reply from 0 to 1. Used three ways: as the reward while training, to score the test set, and to
 * compare models. It is plain code (no model judges the reply), so the same reply always gets the same score.
 */
import { allowFrom, checkOutput, type Lexicon } from '../../engine-core/src/ai/grounding';
import { COST_LEXICON } from '../../engine-core/src/accelerators/cost-iq/narrative';
import { SOVEREIGN_LEXICON } from '../../engine-core/src/accelerators/sovereign-iq/v4/narrative';
import type { Accelerator } from './cases';
import type { Answer, Reference } from './tasks';

export interface Score { score: number; metrics: Record<string, number> }
const LEXICON: Record<Accelerator, Lexicon> = { 'cost-iq': COST_LEXICON, 'sovereign-iq': SOVEREIGN_LEXICON };
const ZERO: Score = { score: 0, metrics: { format: 0 } };
const isText = (x: unknown): x is string => typeof x === 'string' && x.trim() !== '';
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const words = (s: string) => s.toLowerCase().match(/[a-z0-9]+/g) ?? [];

/** The reply as a JSON object. Anything around the object is a format failure: the instructions forbid it. */
export function parseReply(text: string): Record<string, unknown> | null {
  try { const v = JSON.parse(text.trim()); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
}
const onlyKeys = (o: object, keys: string[]) => Object.keys(o).length === keys.length && keys.every(k => k in o);

/** The engine result the model was given. */
export function resultIn(user: string): unknown {
  const m = user.match(/^<result>\n([^\n]*)\n<\/result>/);
  if (!m) throw new Error('the user message has no <result>');
  return JSON.parse(m[1]);
}

/* ---- Narrative ---- */
const STOP = new Set('a an and are as at be by for from in is it not of on or that the their this to with your every each'.split(' '));
const keyWords = (s: string) => new Set(words(s).filter(w => w.length > 3 && !STOP.has(w)));
function mentionsFinding(text: string, title: string): boolean {
  const want = keyWords(title), have = new Set(words(text));
  return want.size > 0 && [...want].filter(w => have.has(w)).length / want.size >= 0.5;
}
const sentences = (s: string) => s.split(/(?<=[.!?])\s+/).filter(x => x.trim());

/** Sentences that name one Cost IQ dimension with a number that is not its own: the grounding check cannot see these. */
export function misattributed(text: string, brief: any): number {
  const dims: Array<{ name: string; score: number; questionsAnswered: number }> = brief.dimensions ?? [];
  return sentences(text).filter(s => {
    const named = dims.filter(d => s.includes(d.name));
    if (named.length !== 1 || /Cost IQ|Value IQ/.test(s)) return false;
    return (s.match(/\d+(?:\.\d+)?/g) ?? []).map(Number).some(n => n !== 100 && n !== named[0].score && n !== named[0].questionsAnswered);
  }).length;
}

function scoreNarrative(text: string, user: string, ref: Extract<Reference, { task: 'narrative' }>): Score {
  const o = parseReply(text);
  if (!o || !onlyKeys(o, ['summary', 'priorities', 'nextSteps']) || !isText(o.summary) || ![o.priorities, o.nextSteps].every(x => Array.isArray(x) && x.length > 0 && x.every(isText))) return ZERO;
  const summary = o.summary, priorities = o.priorities as string[], nextSteps = o.nextSteps as string[];
  const brief: any = resultIn(user);
  const all = [...sentences(summary), ...priorities, ...nextSteps];
  const violations = checkOutput({ summary, priorities, nextSteps }, allowFrom(brief, LEXICON[ref.accelerator]), LEXICON[ref.accelerator]).length
    + all.reduce((n, s) => n + misattributed(s, brief), 0);

  const n = words(summary).length, paragraphs = summary.split(/\n\s*\n/).filter(p => p.trim()).length;
  const listOk = (xs: string[]) => xs.length >= 3 && xs.length <= 5 && xs.every(x => sentences(x).length === 1 && words(x).length >= 5 && words(x).length <= 45);
  const structure = [paragraphs >= 2 && paragraphs <= 3, n >= 60 && n <= 260, listOk(priorities), listOk(nextSteps)].filter(Boolean).length / 4;
  const coverage = ref.topFindings.length ? ref.topFindings.filter(t => mentionsFinding(priorities.join(' '), t)).length / ref.topFindings.length : 1;
  const distinct = new Set(all.map(s => words(s).join(' '))).size / all.length;
  const source = JSON.stringify(brief).toLowerCase();
  const own = all.filter(s => !source.includes(s.toLowerCase().replace(/[.!?]$/, ''))).length / all.length;
  const quality = 0.4 * coverage + 0.3 * structure + 0.15 * distinct + 0.15 * own;
  const metrics = { format: 1, grounded: violations ? 0 : 1, violations, coverage, structure, distinct, own };
  // An ungrounded narrative is never shown to a client, so it always scores below any grounded one.
  return { score: violations ? 0.05 + 0.15 * clamp(1 - violations / 5) : 0.4 + 0.6 * quality, metrics };
}

/* ---- Reasoning ---- */
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
function answerScore(got: unknown, want: Answer): number {
  if (want === null) return got === null ? 1 : 0;
  if (typeof want === 'number') return typeof got === 'number' && Math.abs(got - want) < 1e-9 ? 1 : 0;
  if (typeof want === 'string') return typeof got === 'string' && norm(got) === norm(want) ? 1 : 0;
  if (!Array.isArray(got) || !got.every(x => typeof x === 'string')) return 0;
  const a = new Set(got.map(x => norm(x as string))), b = new Set(want.map(norm)), union = new Set([...a, ...b]).size;
  return union ? [...a].filter(x => b.has(x)).length / union : 1;
}
function scoreReasoning(text: string, ref: Extract<Reference, { task: 'reasoning' }>): Score {
  const o = parseReply(text);
  if (!o || !onlyKeys(o, ['answer'])) return ZERO;
  const correct = answerScore(o.answer, ref.answer);
  return { score: 0.05 + 0.95 * correct, metrics: { format: 1, correct: correct === 1 ? 1 : 0 } };
}

/* ---- Validation ---- */
function scoreValidation(text: string, ref: Extract<Reference, { task: 'validation' }>): Score {
  const o = parseReply(text);
  if (!o || !onlyKeys(o, ['verdict', 'errors']) || !Array.isArray(o.errors) || !['pass', 'fail'].includes(o.verdict as string)) return ZERO;
  const errors = o.errors as any[];
  if (!errors.every(e => e && Number.isInteger(e.statement) && typeof e.type === 'string')) return ZERO;
  const consistent = (o.verdict === 'pass') === (errors.length === 0);
  const want = new Map(ref.errors.map(e => [e.statement, e.type])), got = new Map(errors.map(e => [e.statement as number, e.type as string]));
  const hits = [...got.keys()].filter(k => want.has(k)), typed = hits.filter(k => want.get(k) === got.get(k)).length;
  // Repeating a statement counts as a false alarm, so listing more never helps.
  const precision = errors.length ? hits.length / errors.length : want.size ? 0 : 1, recall = want.size ? hits.length / want.size : errors.length ? 0 : 1;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  const types = want.size ? typed / want.size : f1;
  const verdict = (o.verdict === 'pass') === (want.size === 0) ? 1 : 0;
  const metrics = { format: 1, verdict, precision, recall, exact: f1 === 1 && types === 1 && consistent ? 1 : 0 };
  return { score: consistent ? 0.05 + 0.75 * f1 + 0.2 * types : 0.02, metrics };
}

export function scoreReply(text: string, user: string, ref: Reference): Score {
  switch (ref.task) {
    case 'narrative': return scoreNarrative(text, user, ref);
    case 'reasoning': return scoreReasoning(text, ref);
    case 'validation': return scoreValidation(text, ref);
    default: throw new Error(`unknown task ${(ref as any)?.task}`);
  }
}
