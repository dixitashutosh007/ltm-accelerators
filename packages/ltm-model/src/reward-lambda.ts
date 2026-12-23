/**
 * The reward function as the AWS Lambda that Amazon Bedrock calls during reinforcement fine-tuning. Input and output
 * shapes: https://docs.aws.amazon.com/bedrock/latest/userguide/reward-functions-open-weight.html
 */
import { scoreReply } from './reward';
import type { Reference } from './tasks';

interface Item { id: string; messages: Array<{ role: string; content: unknown }>; metadata?: { reference_answer?: Reference | string } }
export interface Graded { id: string; aggregate_reward_score: number; metrics_list: Array<{ name: string; value: number; type: 'Reward' | 'Metric' }> }

const textOf = (content: unknown): string =>
  typeof content === 'string' ? content : Array.isArray(content) ? content.map(p => (typeof p?.text === 'string' ? p.text : '')).join('') : '';

export async function handler(items: Item[]): Promise<Graded[]> {
  if (!Array.isArray(items)) throw new Error('expected a list of samples');
  return items.map(item => {
    // A broken sample is our fault, not the model's: fail the call so a wrong setup cannot train on zero rewards.
    const raw = item.metadata?.reference_answer;
    if (!raw) throw new Error(`sample ${item.id} has no reference_answer`);
    const ref = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Reference;
    const last = item.messages[item.messages.length - 1];
    const reply = last?.role === 'assistant' ? textOf(last.content) : '';
    const user = textOf(item.messages.find(m => m.role === 'user')?.content);
    const { score, metrics } = scoreReply(reply, user, ref);
    return {
      id: item.id, aggregate_reward_score: Number(score.toFixed(4)),
      metrics_list: [{ name: ref.task, value: Number(score.toFixed(4)), type: 'Reward' }, ...Object.entries(metrics).map(([k, v]) => ({ name: `${ref.task}_${k}`, value: v, type: 'Metric' as const }))]
    };
  });
}
