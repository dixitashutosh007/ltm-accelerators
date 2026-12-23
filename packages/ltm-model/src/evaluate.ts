/** Runs a model over the test set and sums up its scores. */
import type { Example, Message, Task } from './tasks';
import { scoreReply } from './reward';

export type Generate = (messages: Message[]) => Promise<{ text: string; inputTokens: number; outputTokens: number }>;
export interface Row { id: string; task: Task; score: number; metrics: Record<string, number>; reply: string; error?: string }
export interface TaskSummary { n: number; score: number; passRate: number }
export interface Report { rows: Row[]; tasks: Record<Task, TaskSummary>; inputTokens: number; outputTokens: number; errors: number }

/** What must be true of a reply before a report could use it. */
export function passes(task: Task, m: Record<string, number>): boolean {
  return task === 'narrative' ? m.grounded === 1 && m.structure === 1 : task === 'reasoning' ? m.correct === 1 : m.exact === 1;
}

export async function evaluate(examples: Example[], generate: Generate, concurrency = 8): Promise<Report> {
  const rows: Row[] = new Array(examples.length);
  let next = 0, inputTokens = 0, outputTokens = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, examples.length) }, async () => {
    while (next < examples.length) {
      const i = next++, e = examples[i], task = e.reference_answer.task;
      try {
        const r = await generate(e.messages);
        inputTokens += r.inputTokens; outputTokens += r.outputTokens;
        rows[i] = { id: e.id, task, ...scoreReply(r.text, e.messages[1].content, e.reference_answer), reply: r.text };
      } catch (err: any) { rows[i] = { id: e.id, task, score: 0, metrics: {}, reply: '', error: String(err?.message ?? err) }; }
    }
  }));
  const tasks = Object.fromEntries((['narrative', 'reasoning', 'validation'] as const).map(t => {
    const xs = rows.filter(r => r.task === t), mean = (f: (r: Row) => number) => (xs.length ? xs.reduce((n, r) => n + f(r), 0) / xs.length : 0);
    return [t, { n: xs.length, score: mean(r => r.score), passRate: mean(r => (passes(t, r.metrics) ? 1 : 0)) }];
  })) as Record<Task, TaskSummary>;
  return { rows, tasks, inputTokens, outputTokens, errors: rows.filter(r => r.error).length };
}
