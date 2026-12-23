/**
 * Writes the training files and the reward Lambda to packages/ltm-model/dist (not committed; the same code always
 * gives the same files).   npx tsx packages/ltm-model/bin/build.ts [pilot|full]
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { buildDataset, SIZES, type Size } from '../src/dataset';

const size = (process.argv[2] ?? 'pilot') as Size;
if (!(size in SIZES)) throw new Error(`size must be one of ${Object.keys(SIZES).join(', ')}`);
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
mkdirSync(`${dist}reward`, { recursive: true });

const manifest: Record<string, unknown> = { size };
for (const [split, examples] of Object.entries(buildDataset(size))) {
  const text = examples.map(e => JSON.stringify(e)).join('\n') + '\n';
  writeFileSync(`${dist}${split}.jsonl`, text);
  manifest[split] = { examples: examples.length, sha256: createHash('sha256').update(text).digest('hex') };
}
writeFileSync(`${dist}manifest.json`, JSON.stringify(manifest, null, 2) + '\n');
await build({ entryPoints: [fileURLToPath(new URL('../src/reward-lambda.ts', import.meta.url))], outfile: `${dist}reward/index.cjs`, bundle: true, platform: 'node', target: 'node22', format: 'cjs', minify: true, logLevel: 'warning' });
console.log(JSON.stringify(manifest, null, 2));
