/**
 * Starts and follows a reinforcement fine-tuning job on Amazon Bedrock (us-west-2, the only Region that offers it for
 * these models). Costs money: `start` only prints the plan unless --confirm is given.
 *   npx tsx packages/ltm-model/bin/train.ts start --model openai.gpt-oss-20b --reward <lambda ARN> [--epochs 1] [--confirm]
 *   npx tsx packages/ltm-model/bin/train.ts status|events|checkpoints|cancel <job id>
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { call, endpoint } from '../src/chat';

const TUNABLE = ['openai.gpt-oss-20b', 'qwen.qwen3-32b'];
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const { values: o, positionals: [command, job] } = parseArgs({ allowPositionals: true, options: { model: { type: 'string', default: TUNABLE[0] }, reward: { type: 'string' }, epochs: { type: 'string', default: '1' }, confirm: { type: 'boolean', default: false } } });
const show = (v: unknown) => console.log(JSON.stringify(v, null, 2));

if (command === 'start') {
  if (!TUNABLE.includes(o.model!)) throw new Error(`--model must be one of ${TUNABLE.join(', ')}`);
  if (!/^arn:aws:lambda:us-west-2:\d{12}:function:[\w-]+$/.test(o.reward ?? '')) throw new Error('--reward must be the ARN of the reward Lambda in us-west-2');
  const epochs = Number(o.epochs);
  if (!Number.isInteger(epochs) || epochs < 1) throw new Error('--epochs must be a whole number from 1');
  if (!existsSync(`${dist}manifest.json`)) throw new Error('Run packages/ltm-model/bin/build.ts first');
  const manifest = JSON.parse(readFileSync(`${dist}manifest.json`, 'utf8'));
  const method = { type: 'reinforcement', reinforcement: { grader: { type: 'lambda', lambda: { function: o.reward } }, hyperparameters: { n_epochs: epochs, batch_size: 4, learning_rate_multiplier: 1.0 } } };
  show({ model: o.model, dataset: manifest.size, trainingExamples: manifest.train.examples, method });
  if (!o.confirm) { console.log('\nNothing sent. Add --confirm to upload the training file and start the paid job.'); process.exit(0); }
  const ep = endpoint();
  if (!ep.baseUrl.startsWith('https://bedrock-mantle.us-west-2.')) throw new Error('Training needs OPENAI_BASE_URL=https://bedrock-mantle.us-west-2.api.aws/v1');
  const form = new FormData();
  form.set('purpose', 'fine-tune');
  form.set('file', new Blob([readFileSync(`${dist}train.jsonl`)]), 'train.jsonl');
  // No retries on these two: a repeat could start and bill a second job.
  const file = await call(ep, 'POST', '/files', form, 0);
  const started = await call(ep, 'POST', '/fine_tuning/jobs', { model: o.model, training_file: file.id, method }, 0);
  writeFileSync(`${dist}job-${started.id}.json`, JSON.stringify({ job: started, manifest }, null, 2));
  show(started);
} else if (job && command === 'status') show(await call(endpoint(), 'GET', `/fine_tuning/jobs/${job}`));
else if (job && command === 'events') show((await call(endpoint(), 'GET', `/fine_tuning/jobs/${job}/events?limit=50`)).data);
else if (job && command === 'checkpoints') show((await call(endpoint(), 'GET', `/fine_tuning/jobs/${job}/checkpoints?limit=20`)).data);
else if (job && command === 'cancel') show(await call(endpoint(), 'POST', `/fine_tuning/jobs/${job}/cancel`));
else { console.error('Usage: train.ts start --reward <arn> [--model id] [--epochs n] [--confirm] | status|events|checkpoints|cancel <job id>'); process.exit(1); }
