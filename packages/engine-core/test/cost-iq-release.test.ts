/**
 * Phase 2, increment 1 (D1, D5): the release and component versions come from the configuration this build loads and must
 * agree with the manifest; and no versioned component can change without its version changing (the version lock).
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const release = require('../src/accelerators/cost-iq/release.cjs');
const lock = require('../src/accelerators/cost-iq/component-versions.cjs');
const MANIFEST = require('../src/accelerators/cost-iq/canon/RELEASE_MANIFEST.json');
const ROOT = join(__dirname, '../../..');

describe('D1 the release this build carries', () => {
  it('is valid, and every version is read from what the engine loads', () => {
    const check = release.validateRelease();
    expect(check.ok).toBe(true);
    expect(check.release).toEqual({ releaseId: MANIFEST.releaseId, status: MANIFEST.status, approved: false, failClosedBeforeApprovedBundle: true });
    expect(check.versions).toMatchObject({
      releaseId: MANIFEST.releaseId, methodologyVersion: MANIFEST.methodology.masterVersion, findingCalibrationVersion: MANIFEST.methodology.findingCalibrationVersion,
      opportunityGateVersion: MANIFEST.methodology.opportunityGateVersion, engineVersion: release.ENGINE_VERSION
    });
  });

  // Methodology 9.2.0 (20 Dec 2026, Amplitude added as a comparison method) is a draft until the product owner records the release decision: no approval identity or date is
  // filled in here. When the owner approves, the manifest, the bank status and this test change together in the same governed PR.
  it('is the draft release COSTIQ-2.4.0-PREVIEW: methodology 9.2.0, 143 questions, pending the product owner', () => {
    const master = require('../src/accelerators/cost-iq/canon/config/master-v6.6.json');
    expect(MANIFEST).toMatchObject({ releaseId: 'COSTIQ-2.4.0-PREVIEW', status: 'DRAFT_PENDING_PRACTICE_LEAD', methodology: { masterVersion: '9.2.0' }, baseline: { questions: 143 } });
    expect(MANIFEST.approval).toMatchObject({ decision: 'PENDING' });
    expect(MANIFEST.approval.approvedBy).toBeUndefined();
    expect(master.manifest).toMatchObject({ releaseId: MANIFEST.releaseId, masterVersion: MANIFEST.methodology.masterVersion, releaseStatus: 'draft' });
    expect(master.questions).toHaveLength(143);
  });

  it('has no Sales Preview status: only the existing statuses are accepted', () => {
    expect(release.validateRelease({ ...MANIFEST, status: 'SALES_PREVIEW' })).toEqual({ ok: false, error: 'release status not recognised: SALES_PREVIEW' });
    expect(release.validateRelease({ ...MANIFEST, status: 'DRAFT_PENDING_PRACTICE_LEAD' }, { bankStatus: 'draft' })).toMatchObject({ ok: true, release: { approved: false } });
  });

  it('names the same versions as the version lock', () => {
    const v = release.componentVersions(), c = lock.current();
    expect([v.methodologyVersion, v.findingCalibrationVersion, v.opportunityGateVersion, v.indicativeLibraryVersion, v.consultantInputsVersion, v.nonCloudLibraryVersion, v.cioContextVersion, v.engineVersion])
      .toEqual([c.methodology.version, c.findingCalibration.version, c.opportunityGates.version, c.indicativeLibrary.version, c.consultantInputs.version, c.nonCloudLibrary.version, c.cioContext.version, c.engine.version]);
  });
});

describe('D5 version discipline', () => {
  it('the content is versioned: the sizing library is 1.3.0 (WP2 B-1) and the consultant inputs 1.2.0 (8.0.0 dimensions)', () => {
    expect(release.componentVersions()).toMatchObject({ indicativeLibraryVersion: '1.3.0', consultantInputsVersion: '1.2.0' });
  });

  it('every versioned component matches the lock (run scripts/update-cost-iq-version-lock.cjs after bumping a version)', () => {
    const r = lock.compare();
    expect(r.missing, 'components missing from the lock').toEqual([]);
    expect(r.extra, 'components in the lock that no longer exist').toEqual([]);
    expect(r.unversioned, 'content changed without a version bump').toEqual([]);
    expect(r.stale, 'lock out of date').toEqual([]);
  });

  it('detects a content change with no version change, and accepts one with a bump', () => {
    const now = lock.current();
    const changed = { ...now, indicativeLibrary: { ...now.indicativeLibrary, sha256: '0'.repeat(64) } };
    expect(lock.compare(lock.readLock(), changed)).toMatchObject({ stale: ['indicativeLibrary'], unversioned: ['indicativeLibrary'] });
    const bumped = { ...changed, indicativeLibrary: { ...changed.indicativeLibrary, version: '1.4.0' } };
    expect(lock.compare(lock.readLock(), bumped)).toMatchObject({ stale: ['indicativeLibrary'], unversioned: [] });
  });

  it('covers the calculation code: changing it without ENGINE_VERSION is detected', () => {
    expect(lock.COMPONENTS.engine.files).toEqual(expect.arrayContaining(['evaluate.cjs', 'evidence-gate.cjs', 'indicative.ts', 'non-cloud-levers.ts', 'calculation.ts', 'canon/costiq-engine-v10.cjs']));
    const now = lock.current();
    expect(lock.compare(lock.readLock(), { ...now, engine: { ...now.engine, sha256: 'f'.repeat(64) } }).unversioned).toEqual(['engine']);
  });

  it('the lock script refuses to record a content change under the same version', () => {
    // Run the script against a copy of the lock in which the sizing library's hash is old: it must refuse and leave it alone.
    const dir = mkdtempSync(join(tmpdir(), 'costiq-lock-'));
    const fake = join(dir, 'lock.json');
    const l = lock.readLock();
    l.components.indicativeLibrary.sha256 = '0'.repeat(64);
    writeFileSync(fake, JSON.stringify(l));
    const script = join(dir, 'run.cjs');
    writeFileSync(script, `const m = require(${JSON.stringify(join(ROOT, 'packages/engine-core/src/accelerators/cost-iq/component-versions.cjs'))}); m.LOCK = ${JSON.stringify(fake)};
      m.readLock = () => JSON.parse(require('fs').readFileSync(${JSON.stringify(fake)}, 'utf8'));
      require(${JSON.stringify(join(ROOT, 'scripts/update-cost-iq-version-lock.cjs'))});`);
    let failed = false;
    try { execFileSync(process.execPath, [script], { stdio: 'pipe' }); } catch (e: any) { failed = true; expect(String(e.stderr)).toContain('without a version bump: indicativeLibrary'); }
    expect(failed).toBe(true);
    expect(JSON.parse(readFileSync(fake, 'utf8')).components.indicativeLibrary.sha256).toBe('0'.repeat(64));
  });
});

/**
 * Increment 1 follow-up: the lock covers the report code and the report data. A file is changed as the lock reads it (the
 * file on disk is untouched), and the lock must call it unversioned until its version moves.
 */
describe('Follow-up: version-lock coverage of the report code and data', () => {
  const fs = require('fs');
  const path = require('path');
  const DIR = path.join(ROOT, 'packages/engine-core/src/accelerators/cost-iq');
  /** The lock's view of the tree with some files' text changed. */
  function withFiles(change: Record<string, (text: string) => string>) {
    const real = fs.readFileSync;
    fs.readFileSync = (f: any, ...rest: any[]) => {
      const text = real.call(fs, f, ...rest);
      const rel = path.relative(DIR, String(f)).split(path.sep).join('/');
      return change[rel] && typeof text === 'string' ? change[rel](text) : text;
    };
    try { return lock.compare(lock.readLock(), lock.current()); } finally { fs.readFileSync = real; }
  }

  it('covers report.ts, plausibility.ts and the shared figure formatting under the engine, and the delivery and reference data as components', () => {
    expect(lock.COMPONENTS.engine.files).toEqual(expect.arrayContaining(['report.ts', 'plausibility.ts', '../../report/model.ts', 'calculation.ts']));
    expect(lock.COMPONENTS.deliveryLibrary.files).toEqual(['delivery-library.json']);
    expect(lock.COMPONENTS.publishedReferences.files).toEqual(['published-references.json']);
    expect(lock.readLock().components).toMatchObject({ deliveryLibrary: { version: release.componentVersions().deliveryLibraryVersion }, publishedReferences: { version: release.componentVersions().publishedReferencesVersion } });
  });

  it('4. a change to the report logic without an engine version bump is detected; with a bump it is not', () => {
    expect(withFiles({ 'report.ts': t => t + '\n// changed' }).unversioned).toEqual(['engine']);
    expect(withFiles({ 'plausibility.ts': t => t.replace('export function', 'export  function') }).unversioned).toEqual(['engine']);
    expect(withFiles({ '../../report/model.ts': t => t + '\n' }).unversioned).toEqual(['engine']);
    const bumped = withFiles({ 'report.ts': t => t + '\n// changed', 'release.cjs': t => t.replace(/const ENGINE_VERSION = '[^']+'/, "const ENGINE_VERSION = '99.0.0'") });
    expect(bumped.unversioned).toEqual([]);
    expect(bumped.stale).toEqual(['engine']);
  });

  it('5. a change to delivery or reference data without a version bump is detected; with a bump it is not', () => {
    const longer = (t: string) => t.replace(/"durationWeeks": \[\s*(\d+)/, (_m, n) => `"durationWeeks": [${Number(n) + 1}`);
    expect(longer(fs.readFileSync(path.join(DIR, 'delivery-library.json'), 'utf8'))).not.toEqual(fs.readFileSync(path.join(DIR, 'delivery-library.json'), 'utf8'));
    expect(withFiles({ 'delivery-library.json': longer }).unversioned).toEqual(['deliveryLibrary']);
    expect(withFiles({ 'delivery-library.json': t => longer(t).replace(/"version": "[^"]+"/, '"version": "0.4-draft"') }).unversioned).toEqual([]);
    const average = (t: string) => t.replace(/"averagePercent": [\d.]+/, '"averagePercent": 9.9');
    expect(withFiles({ 'published-references.json': average }).unversioned).toEqual(['publishedReferences']);
    expect(withFiles({ 'published-references.json': t => average(t).replace(/"version": "[^"]+"/, '"version": "1.1.0"') }).unversioned).toEqual([]);
  });
});

