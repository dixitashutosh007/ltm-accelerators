'use strict';
/**
 * The Cost IQ version lock (Phase 2, increment 1: D5). Each versioned component is a set of files and the version that
 * names their content. component-versions.lock.json records, per component, the version and a SHA-256 of the files. A test
 * fails when the files no longer match the lock, and the script that rewrites the lock (scripts/update-cost-iq-version-lock.cjs)
 * refuses to record changed content under an unchanged version. So no calculation input or calculation code can change
 * without a new version, and a stored calculation's versions name what produced it.
 *
 * Node only (tests and scripts); the services read versions from release.cjs.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const LOCK = path.join(ROOT, 'component-versions.lock.json');
const read = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));

/** Component name → its files (relative to this folder) and how its declared version is read. */
const COMPONENTS = {
  methodology: { files: ['canon/config/master-v6.6.json'], version: () => read('canon/config/master-v6.6.json').manifest.masterVersion },
  findingCalibration: { files: ['canon/config/finding-activation-calibration-v7.1.1.json'], version: () => read('canon/config/finding-activation-calibration-v7.1.1.json').version },
  opportunityGates: { files: ['canon/config/opportunity-recommendation-gates-v7.1.0.json'], version: () => read('canon/config/opportunity-recommendation-gates-v7.1.0.json').version },
  indicativeLibrary: { files: ['indicative-ranges.json'], version: () => read('indicative-ranges.json').libraryVersion },
  consultantInputs: { files: ['consultant-inputs.json'], version: () => read('consultant-inputs.json').version },
  nonCloudLibrary: { files: ['non-cloud-levers.json'], version: () => read('non-cloud-levers.json').libraryVersion },
  cioContext: { files: ['cio-context.json'], version: () => read('cio-context.json').version },
  // Report data a reader acts on: delivery durations, effort and dependencies (A-11); the published spend reference.
  deliveryLibrary: { files: ['delivery-library.json'], version: () => read('delivery-library.json').version },
  publishedReferences: { files: ['published-references.json'], version: () => read('published-references.json').version },
  // The calculation and report code: everything that computes, selects or formats a figure a report shows. A comment-only
  // change still needs a bump: the lock cannot tell it from a change in behaviour.
  engine: {
    files: ['canon/costiq-engine-v10.cjs', 'evaluate.cjs', 'input-contract.cjs', 'evidence-gate.cjs', 'indicative.ts', 'non-cloud-levers.ts', 'cio-context.cjs', 'calculation.ts', 'release.cjs',
      'report.ts', 'plausibility.ts', 'reconciliation.ts', 'spend-check.ts', 'business-case.ts', '../../report/model.ts'],
    version: () => { const m = /const ENGINE_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'release.cjs'), 'utf8')); return m ? m[1] : null; }
  }
};

/** SHA-256 over a component's files, with line endings normalised so a checkout on Windows gives the same hash. */
function hashFiles(files) {
  const h = crypto.createHash('sha256');
  for (const f of files) h.update(`${f}\n`).update(fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n')).update('\n');
  return h.digest('hex');
}

/** Each component as it is in the working tree. */
function current() {
  return Object.fromEntries(Object.entries(COMPONENTS).map(([name, c]) => [name, { version: c.version(), sha256: hashFiles(c.files), files: c.files }]));
}

const readLock = () => JSON.parse(fs.readFileSync(LOCK, 'utf8'));

/**
 * Compares the working tree with the lock. `stale`: content or version differs from the lock (the lock must be updated).
 * `unversioned`: content differs while the version is the one locked (the version must be bumped first).
 */
function compare(lock = readLock(), now = current()) {
  const stale = [], unversioned = [], missing = [];
  for (const [name, c] of Object.entries(now)) {
    const l = lock.components && lock.components[name];
    if (!l) { missing.push(name); continue; }
    if (l.sha256 !== c.sha256 || l.version !== c.version) stale.push(name);
    if (l.sha256 !== c.sha256 && l.version === c.version) unversioned.push(name);
  }
  return { stale, unversioned, missing, extra: Object.keys(lock.components || {}).filter(n => !now[n]) };
}

module.exports = { COMPONENTS, LOCK, hashFiles, current, readLock, compare };
