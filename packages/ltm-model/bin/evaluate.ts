/**
 * Scores a model on the test set. Run it on the untuned model first, then on the tuned one: training is worth keeping
 * only if it beats that baseline. Costs money (one model call per example).
 *   npx tsx packages/ltm-model/bin/evaluate.ts <model id> [--split test|validation] [--limit n]
 * Writes every reply and score to packages/ltm-model/dist/eval-<model>-<split>.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { call, endpoint } from '../src/chat';
import { evaluate } from '../src/evaluate';
import type { Example } from '../src/tasks';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const { values: o, positionals: [model] } = parseArgs({ allowPositionals: true, options: { split: { type: 'string', default: 'test' }, limit: { type: 'string' } } });
if (!model || !['test', 'validation'].includes(o.split!)) { console.error('Usage: evaluate.ts <model id> [--split test|validation] [--limit n]'); process.exit(1); }
const ep = endpoint();
const examples: Example[] = readFileSync(`${dist}${o.split}.jsonl`, 'utf8').trim().split('\n').map(l => JSON.parse(l)).slice(0, o.limit ? Number(o.limit) : undefined);
const report = await evaluate(examples, async messages => {
  const r = await call(ep, 'POST', '/chat/completions', { model, messages, max_tokens: 8000 });
  return { text: r.choices?.[0]?.message?.content ?? '', inputTokens: r.usage?.prompt_tokens ?? 0, outputTokens: r.usage?.completion_tokens ?? 0 };
});
const file = `${dist}eval-${model.replace(/[^\w.-]+/g, '_')}-${o.split}.json`;
writeFileSync(file, JSON.stringify({ model, split: o.split, date: new Date().toISOString(), ...report }, null, 2));
console.table(Object.fromEntries(Object.entries(report.tasks).map(([t, s]) => [t, { examples: s.n, 'mean score': s.score.toFixed(3), 'usable replies': `${(100 * s.passRate).toFixed(0)}%` }])));
console.log(`Tokens: ${report.inputTokens} in, ${report.outputTokens} out. Failed calls: ${report.errors}. Details: ${file}`);
if (report.errors) { console.error(`First error: ${report.rows.find(r => r.error)!.error}`); process.exit(1); }
