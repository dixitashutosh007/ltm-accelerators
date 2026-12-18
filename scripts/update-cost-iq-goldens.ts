/**
 * Writes the Cost IQ golden outputs (CQ11, area 5): reference clients with their answers and what the engine returns today.
 * The test (packages/engine-core/test/cost-iq-goldens.test.ts) fails when the engine's output for any of them changes, so a
 * scoring change is always a visible, reviewed edit to this file. Run only when a change is intended:
 *   npx tsx scripts/update-cost-iq-goldens.ts
 * The file records "status: proposed" until the owner and the practice lead approve it; this script never sets approval.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ADAPTERS } from '../packages/engine-core/audit/adapters';
import { EVAL_SET } from '../packages/engine-core/test/support/cost-iq-eval-set';

const path = fileURLToPath(new URL('../docs/cio-readiness/cost-iq/goldens.json', import.meta.url));
const a = ADAPTERS.find(x => x.id === 'cost-iq')!;
const summarise = (answers: Record<string, unknown>) => {
  const r = a.evaluate({ answers });
  return {
    headlines: r.headlines,
    completeness: r.evidence.assessmentCompleteness,
    dimensions: Object.fromEntries(r.dimensions.map((d: any) => [d.id, { score: d.score, answered: d.answered }])),
    findings: r.findings.map((f: any) => f.id),
    recommendations: r.recommendations.map((x: any) => x.id)
  };
};
let prior: any = {};
try { prior = JSON.parse(readFileSync(path, 'utf8')); } catch { /* first run */ }
// A reference client keeps the answers it was recorded with, so a diff of this file shows engine changes only (a change to the
// question bank's options would otherwise draw different answers from the evaluation set). Best and worst are recomputed: they are
// defined by the bank.
// A question retired from the bank (settings.selection.retired, 8.0.0 onwards) is the one exception: its recorded answer is removed,
// because the engine refuses answers to retired questions. The diff of this file shows the removal.
const BANK = JSON.parse(readFileSync(fileURLToPath(new URL('../packages/engine-core/src/accelerators/cost-iq/canon/config/master-v6.6.json', import.meta.url)), 'utf8'));
const RETIRED = new Set<string>(BANK.settings?.selection?.retired?.questions ?? []);
const recorded = (id: string) => {
  const old = (prior.clients ?? []).find((c: any) => c.id === id)?.answers;
  return old && Object.fromEntries(Object.entries(old).filter(([q]) => !RETIRED.has(q)));
};
const clients = [
  // Questions added to the bank since a client was recorded take the evaluation set's answer; recorded answers never change.
  ...['on-premises-heavy', 'cloud-heavy', 'SaaS-heavy', 'outsourced', 'mixed'].map(p => {
    const id = `profile: ${p}`, fresh = EVAL_SET.find(x => x.id === `${p} #3`)!.answers, old = recorded(id);
    return { id, answers: old ? { ...Object.fromEntries(Object.entries(fresh).filter(([q]) => !(q in old))), ...old } : fresh };
  }),
  { id: 'best possible answers', answers: a.extremes.best().answers },
  { id: 'worst possible answers', answers: a.extremes.worst().answers }
].map(c => ({ ...c, expected: summarise(c.answers) }));
writeFileSync(path, JSON.stringify({
  schema: 'cost-iq-goldens/1', engine: 'costiq-engine-v10, master-v6.6', status: prior.status ?? 'proposed',
  approval: prior.approval ?? { approvedBy: null, approvedOn: null, note: 'Awaiting owner and practice-lead approval' }, clients
}, null, 1) + '\n');
console.log(`wrote ${clients.length} reference clients to ${path}`);
