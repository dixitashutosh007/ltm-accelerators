#!/usr/bin/env node
'use strict';
/**
 * Cost IQ question bank: build the runtime bank from its three source files (modular design, step 1, 18 Dec 2026).
 *
 *   canon/config/source/questions.json   the questions: wording, options, help, areas, when each is shown, links to findings
 *   canon/config/source/scoring.json     the weightage: each question's scoring (tier, answer values, curve, dimensions)
 *                                        and the registry of named scoring methods (settings.scoring.methods; from 9.1.0)
 *   canon/config/source/framework.json   everything else: manifest, dimensions, rules, findings, recommendations, settings, audit
 *
 * The engine, the services and the reports read one file, canon/config/master-v6.6.json, and governance and the version
 * lock name that file, so it stays the runtime bank. A released (approved) bank is also archived by version, byte for byte, in
 * canon/config/archive (step 4; scripts/cost-iq-bank-archive.cjs), and a released version cannot change.
 * Edit the source files, then run this script to rebuild it:
 *
 *   node scripts/build-cost-iq-bank.cjs           rebuild master-v6.6.json when its content differs from the sources
 *   node scripts/build-cost-iq-bank.cjs --check   fail if they differ (CI runs the same comparison as a unit test)
 *
 * Either way it first checks the report links (scripts/check-cost-iq-report-links.cjs) and refuses an edit that would break
 * a report section, the page or a report-side module.
 *
 * A rebuild changes a governed file, so it needs a methodology version bump (the version lock refuses otherwise) and the
 * owner's governance comments, as any methodology change does. When the content is unchanged the file is left byte for
 * byte as it is: some numbers in it are written as 100.0, which a rewrite would turn into 100.
 */
const fs = require('fs');
const path = require('path');

const CONFIG = path.join(__dirname, '../packages/engine-core/src/accelerators/cost-iq/canon/config');
const SOURCE = path.join(CONFIG, 'source');
const MASTER = path.join(CONFIG, 'master-v6.6.json');
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));

/** questions.json keeps this marker where each question's scoring goes, so field order is kept and an editor sees where it lives. */
const SCORING_MARKER = 'see scoring.json';
/** A new question without the marker gets its scoring after the first of these fields it has, else last. */
const SCORING_AFTER = ['options', 'control', 'findingImplication'];

function withKeyAfter(obj, key, value, afterKeys) {
  const keys = Object.keys(obj), at = afterKeys.map(k => keys.indexOf(k)).find(i => i >= 0);
  const out = {};
  keys.forEach((k, i) => { out[k] = obj[k]; if (i === at) out[key] = value; });
  if (at === undefined) out[key] = value;
  return out;
}

/** Combine the three sources into the runtime bank. Throws when they do not fit together. */
function compose(src = {}) {
  const questions = src.questions ?? read(path.join(SOURCE, 'questions.json'));
  const scoring = src.scoring ?? read(path.join(SOURCE, 'scoring.json'));
  const framework = src.framework ?? read(path.join(SOURCE, 'framework.json'));
  const problems = [];
  const ids = questions.questions.map(q => q.id);
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dup.length) problems.push(`questions.json: duplicate question IDs ${[...new Set(dup)].join(', ')}`);
  for (const q of questions.questions) if ('scoring' in q && q.scoring !== SCORING_MARKER) problems.push(`questions.json: ${q.id} carries scoring; it belongs in scoring.json (leave "scoring": "${SCORING_MARKER}")`);
  const scored = scoring.questions || {};
  for (const id of ids) if (!(id in scored)) problems.push(`scoring.json: no scoring for ${id}`);
  for (const id of Object.keys(scored)) if (!ids.includes(id)) problems.push(`scoring.json: scoring for ${id}, which is not in questions.json`);
  if (framework.questions || framework.settings?.scoring) problems.push('framework.json: questions and settings.scoring belong in questions.json and scoring.json');
  if (problems.length) throw new Error(`Cost IQ bank sources do not fit together:\n- ${problems.join('\n- ')}`);
  const out = {};
  for (const k of framework.order) {
    if (k === 'questions') out.questions = questions.questions.map(q => 'scoring' in q ? { ...q, scoring: scored[q.id] } : withKeyAfter(q, 'scoring', scored[q.id], SCORING_AFTER));
    else if (k === 'settings') out.settings = { ...framework.settings, scoring: scoring.settings };
    else out[k] = framework[k];
  }
  return out;
}

/** Split a runtime bank into the three sources (used once to create them; kept so the split can be re-run and tested). */
function split(bank) {
  const { scoring: scoringSettings, ...settings } = bank.settings;
  const framework = { order: Object.keys(bank) };
  for (const k of Object.keys(bank)) if (k !== 'questions') framework[k] = k === 'settings' ? settings : bank[k];
  return {
    questions: { questions: bank.questions.map(q => ({ ...q, scoring: SCORING_MARKER })) },
    scoring: { settings: scoringSettings, questions: Object.fromEntries(bank.questions.map(q => [q.id, q.scoring])) },
    framework
  };
}

/** Same content and the same key order; number formatting (100.0 against 100) is not content. */
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function main(argv) {
  const bank = compose(), current = read(MASTER);
  // Step 2: an edit that breaks a report, the page or a report-side module is refused here, naming the section.
  const { problems } = require('./check-cost-iq-report-links.cjs').checkLinks(bank);
  if (problems.length) {
    console.error(`Cost IQ bank: the edit breaks ${problems.length} report link(s); master-v6.6.json was not changed.\n- ${problems.join('\n- ')}`);
    return 1;
  }
  const unchanged = same(bank, current), check = argv.includes('--check');
  if (!unchanged && check) {
    console.error('Cost IQ bank: master-v6.6.json does not match its sources. Run: node scripts/build-cost-iq-bank.cjs');
    return 1;
  }
  // Step 4: the bytes about to be the runtime bank. A released version is archived as it is; a change to one is refused.
  const bytes = unchanged ? fs.readFileSync(MASTER) : Buffer.from(JSON.stringify(bank, null, 2) + '\n');
  const archive = require('./cost-iq-bank-archive.cjs').plan(bytes);
  if (archive.problems.length) {
    console.error(`Cost IQ bank: ${archive.problems.join(' ')} master-v6.6.json was not changed.`);
    return 1;
  }
  if (check && archive.writes.length) {
    console.error(`Cost IQ bank: the archive is out of date (${archive.writes.map(w => path.basename(w.file)).join(', ')}). Run: node scripts/build-cost-iq-bank.cjs`);
    return 1;
  }
  if (!unchanged) fs.writeFileSync(MASTER, bytes);
  for (const w of archive.writes) fs.writeFileSync(w.file, w.bytes);
  if (unchanged && !archive.writes.length) { console.log('Cost IQ bank: master-v6.6.json matches its sources, and the archive is up to date.'); return 0; }
  if (!unchanged) console.log('Cost IQ bank: master-v6.6.json rebuilt from its sources. Bump manifest.masterVersion in framework.json if this is a methodology change.');
  for (const w of archive.writes) console.log(`Cost IQ bank: archive ${path.basename(w.file)} written.`);
  console.log('Then run scripts/update-cost-iq-version-lock.cjs.');
  return 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { compose, split, same, SOURCE, MASTER, SCORING_MARKER };
