#!/usr/bin/env node
'use strict';
/**
 * Cost IQ report links (modular design, step 2, 18 Dec 2026). Reports, the page and the report-side modules depend on
 * particular questions; packages/engine-core/src/accelerators/cost-iq/report-links.json lists each dependency by file and
 * section. This check fails when an edit to the question bank would break one, naming the section, so the break is caught
 * when the bank is built and in CI, not when a client downloads a report:
 *
 *   - every linked question exists in the bank and is not retired, and every listed option exists on it;
 *   - each listed file names exactly the questions listed for it (a new dependency must be declared; a removed one, deleted);
 *   - a retired question a file still names is listed under "retired" with the reason, and is reported, never silently passed.
 *
 *   node scripts/check-cost-iq-report-links.cjs   (the bank build runs the same check)
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const LINKS = path.join(ROOT, 'packages/engine-core/src/accelerators/cost-iq/report-links.json');
const MASTER = path.join(ROOT, 'packages/engine-core/src/accelerators/cost-iq/canon/config/master-v6.6.json');
const ID = /\b(?:CORE|ADP|CTX)-\d+\b/g;

/** The question IDs a file names, read from its text. */
const namedIn = text => [...new Set(text.match(ID) || [])].sort();

/**
 * Check a bank against the report links. `readFile` is injectable so tests can check edited files without writing them.
 * Returns { problems, retired }: problems fail the check; retired lists acknowledged retired dependencies, for the log.
 */
function checkLinks(bank, links = JSON.parse(fs.readFileSync(LINKS, 'utf8')), readFile = f => fs.readFileSync(path.join(ROOT, f), 'utf8')) {
  const questions = new Map(bank.questions.map(q => [q.id, q]));
  const retiredInBank = new Set(bank.settings?.selection?.retired?.questions || []);
  const problems = [], retired = [];
  for (const [file, entry] of Object.entries(links.files)) {
    let text;
    try { text = readFile(file); } catch { problems.push(`${file}: listed in report-links.json but not found`); continue; }
    const declared = new Set(), acknowledged = new Set((entry.retired || []).map(r => r.id));
    for (const link of entry.links || []) {
      for (const id of link.questions) {
        declared.add(id);
        const q = questions.get(id);
        if (!q) problems.push(`${file} (${link.section}): needs ${id}, which ${retiredInBank.has(id) ? 'is retired' : 'is not in the bank'}`);
        for (const opt of link.options?.[id] || []) if (q && !(q.options || []).some(o => o.id === opt)) problems.push(`${file} (${link.section}): needs option ${opt} on ${id}, which ${id} no longer has`);
      }
      for (const id of Object.keys(link.options || {})) if (!link.questions.includes(id)) problems.push(`${file} (${link.section}): options listed for ${id}, which the section does not list`);
    }
    for (const r of entry.retired || []) {
      if (questions.has(r.id) && !retiredInBank.has(r.id)) problems.push(`${file}: ${r.id} is listed as retired but is still asked; move it to a section`);
      else if (!r.why) problems.push(`${file}: retired ${r.id} needs a reason`);
      else retired.push({ file, id: r.id, why: r.why });
    }
    const named = namedIn(text);
    for (const id of named) if (!declared.has(id) && !acknowledged.has(id)) problems.push(`${file}: names ${id}, which report-links.json does not list for it`);
    for (const id of [...declared, ...acknowledged]) if (!named.includes(id)) problems.push(`${file}: report-links.json lists ${id}, which the file no longer names`);
  }
  return { problems, retired };
}

function main() {
  const { problems, retired } = checkLinks(JSON.parse(fs.readFileSync(MASTER, 'utf8')));
  for (const r of retired) console.log(`retired dependency, acknowledged: ${r.file} names ${r.id}. ${r.why}`);
  if (problems.length) { console.error(`Cost IQ report links: ${problems.length} problem(s)\n- ${problems.join('\n- ')}`); return 1; }
  console.log('Cost IQ report links: every report dependency on a question holds.');
  return 0;
}

if (require.main === module) process.exit(main());
module.exports = { checkLinks, namedIn, LINKS };
