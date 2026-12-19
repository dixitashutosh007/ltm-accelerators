/**
 * Cost IQ methodology governance, stage 3 scope (METHODOLOGY-GOVERNANCE.md section 3): which pull request files need an
 * owner decision and an advisory review. The classification lives in scripts/verify-cost-iq-approvals.cjs; these tests
 * pin it to the governance document and to the version lock, and show that unrelated files are not swept in.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { join, posix } from 'node:path';

const require = createRequire(import.meta.url);
const verifier = require('../../../scripts/verify-cost-iq-approvals.cjs');
const lock = require('../src/accelerators/cost-iq/component-versions.cjs');
const ROOT = join(__dirname, '../../..');
const COST_IQ = 'packages/engine-core/src/accelerators/cost-iq';
const repoPath = (rel: string) => posix.normalize(`${COST_IQ}/${rel}`);
const lockFiles: string[] = Object.values(lock.COMPONENTS as Record<string, { files: string[] }>).flatMap(c => c.files);

describe('stage 1 files stay governed', () => {
  it.each(['governance/cost-iq/methodology-people.json', 'governance/anything-new.json', '.github/CODEOWNERS',
    '.github/workflows/costiq-methodology-approval.yml', 'scripts/verify-cost-iq-approvals.cjs'])('%s', f => {
    expect(verifier.isGoverned(f)).toBe(true);
  });
});

describe('stage 3: every file of a version-lock component is governed', () => {
  it('the verifier lists exactly the files of the lock components (no drift either way)', () => {
    expect([...verifier.VERSION_LOCK_FILES].sort()).toEqual([...lockFiles].sort());
  });

  it.each(lockFiles.map(f => [f, repoPath(f)]))('%s (%s)', (_rel, path) => {
    expect(existsSync(join(ROOT, path)), `${path} exists`).toBe(true);
    expect(verifier.isGoverned(path)).toBe(true);
  });

  it('includes the release manifest bank, the engine and the shared report model by their repository paths', () => {
    for (const p of [`${COST_IQ}/canon/config/master-v6.6.json`, `${COST_IQ}/release.cjs`, `${COST_IQ}/report.ts`, 'packages/engine-core/src/report/model.ts'])
      expect(verifier.isGoverned(p), p).toBe(true);
  });

  it('governs the files that define the lock, so a component cannot be dropped from it without a decision', () => {
    expect(verifier.isGoverned(`${COST_IQ}/component-versions.cjs`)).toBe(true);
    expect(verifier.isGoverned(`${COST_IQ}/component-versions.lock.json`)).toBe(true);
  });
});

describe('the released-bank archive is governed, by folder (step 4, owner decision of 19 Dec 2026)', () => {
  const ARCHIVE = `${COST_IQ}/canon/config/archive`;
  it.each([`${ARCHIVE}/index.cjs`, `${ARCHIVE}/master-7.0.1.json`, `${ARCHIVE}/master-8.0.0.json`, `${ARCHIVE}/master-9.0.0.json`, `${ARCHIVE}/master-9.1.0.json`])('%s', f => {
    expect(existsSync(join(ROOT, f)), `${f} exists`).toBe(true);
    expect(verifier.isGoverned(f)).toBe(true);
  });
  it('a bank archived at a later release is governed with no change to the verifier', () => {
    expect(verifier.isGoverned(`${ARCHIVE}/master-12.0.0.json`)).toBe(true);
  });
  it.each([`${COST_IQ}/canon/config/archived/master-9.1.0.json`, `${COST_IQ}/canon/config/archive-notes.md`, `${COST_IQ}/canon/archive/master-9.1.0.json`])('a look-alike, %s, is not governed', f => {
    expect(verifier.isGoverned(f)).toBe(false);
  });
});

describe('the release manifest is governed, apart from the version lock', () => {
  const MANIFEST = `${COST_IQ}/canon/RELEASE_MANIFEST.json`;

  it('is governed: it carries the release approval authority', () => {
    expect(existsSync(join(ROOT, MANIFEST)), `${MANIFEST} exists`).toBe(true);
    expect(verifier.isGoverned(MANIFEST)).toBe(true);
  });

  it('is listed as release authority only, not as a version-lock file', () => {
    expect(verifier.RELEASE_AUTHORITY_FILES).toEqual([MANIFEST]);
    expect(verifier.VERSION_LOCK_FILES).not.toContain('canon/RELEASE_MANIFEST.json');
    expect(lockFiles).not.toContain('canon/RELEASE_MANIFEST.json');
  });

  it.each([`${COST_IQ}/canon/RELEASE_MANIFEST.json.bak`, `${COST_IQ}/canon/release_manifest.json`, `${COST_IQ}/RELEASE_MANIFEST.json`,
    `${COST_IQ}/canon/config/RELEASE_MANIFEST.json`, 'RELEASE_MANIFEST.json', `${COST_IQ}/canon/RELEASE_MANIFEST.json.orig`])('a look-alike, %s, is not governed', f => {
    expect(verifier.isGoverned(f)).toBe(false);
  });
});

describe('stage 3: the methodology checker, claims and report checks are governed', () => {
  it.each(['scripts/check-cost-iq-methodology.cjs', 'packages/engine-core/src/claims/claims-register.json', 'packages/engine-core/src/claims/claim.schema.json',
    'packages/engine-core/src/claims/new-file.json', 'packages/engine-core/src/report-checks/index.ts', 'packages/engine-core/src/report-checks/accelerators.ts',
    'packages/engine-core/src/report-checks/banned-phrases.json'])('%s', f => {
    expect(verifier.isGoverned(f)).toBe(true);
  });
});

describe('unrelated files are not governed', () => {
  it.each([
    // Cost IQ files outside the version lock and the release manifest (services, gates, page, tests, docs)
    `${COST_IQ}/notices.ts`, `${COST_IQ}/narrative.ts`, `${COST_IQ}/baseline.test.cjs`,
    'amplify/functions/cost-iq-report/handler.ts', 'amplify/functions/manage-cost-assessment/handler.ts', 'Accelerators/cost-iq-v10.html',
    // the release gate and the client-edition gate are not governed by this classification
    'amplify/functions/_shared/cost-iq-release.ts', 'amplify/functions/_shared/cost-iq-client-editions.ts', 'amplify/functions/_shared/cost-iq-access.ts',
    'docs/cio-readiness/cost-iq/RELEASE-DECISION.md', 'docs/cio-readiness/cost-iq/METHODOLOGY-GOVERNANCE.md',
    'packages/engine-core/test/cost-iq-release.test.ts', 'scripts/update-cost-iq-version-lock.cjs', 'scripts/validate-cost-iq.cjs',
    // other accelerators and shared code
    'packages/engine-core/src/accelerators/finops-iq/v3/retention.ts', 'packages/engine-core/src/report/render.ts', 'scripts/dev-server.ts',
    '.github/workflows/ci.yml', 'Accelerators/index.html',
    // look-alikes: a prefix without its slash, another case, a file next to a governed one
    'governance-notes.md', 'packages/engine-core/src/claims-old/x.json', 'packages/engine-core/src/report-checks.md', 'Governance/cost-iq/x.json',
    `${COST_IQ}/canon/config/master-v6.6.json.bak`, `${COST_IQ}/canon/config/MASTER-v6.6.json`, `${COST_IQ}/report.test.ts`, 'scripts/check-cost-iq-methodology.cjs.orig'
  ])('%s', f => {
    expect(verifier.isGoverned(f)).toBe(false);
  });

  it('fails closed on a file name that is not a path string', () => {
    for (const bad of [undefined, null, '', 42]) expect(() => verifier.isGoverned(bad)).toThrow(verifier.CheckError);
  });
});

describe('the pull request check applies the classification', () => {
  const REACHED = 'reached the owner decision rules';
  const sha = (c: string) => c.repeat(40);
  const api = (files: Array<{ filename: string; previous_filename?: string }>) => ({
    repository: async () => ({ default_branch: 'main' }),
    pull: async () => ({ base: { ref: 'main', sha: sha('a') }, head: { sha: sha('b') }, state: 'open' }),
    pullFiles: async () => files,
    issueComments: async () => { throw new verifier.CheckError(REACHED); }
  });
  const run = (files: Array<{ filename: string; previous_filename?: string }>) =>
    verifier.prMode(api(files), { GITHUB_EVENT_NAME: 'pull_request_target' }, { pull_request: { number: 7 } });

  it('a pull request with no governed file is not applicable', async () => {
    const out = await run([{ filename: 'amplify/functions/cost-iq-report/handler.ts' }, { filename: 'Accelerators/index.html' }]);
    expect(out.notApplicable).toBe('no governed files changed');
    expect(out.record.governedFiles).toEqual([]);
  });

  it.each([`${COST_IQ}/canon/config/master-v6.6.json`, 'packages/engine-core/src/report/model.ts', 'packages/engine-core/src/report-checks/index.ts', `${COST_IQ}/component-versions.lock.json`])(
    'a pull request changing %s goes to the owner decision rules', async f => {
      await expect(run([{ filename: 'docs/x.md' }, { filename: f }])).rejects.toThrow(REACHED);
    });

  it('a pull request changing only the release manifest goes to the owner decision rules', async () => {
    await expect(run([{ filename: `${COST_IQ}/canon/RELEASE_MANIFEST.json` }])).rejects.toThrow(REACHED);
  });

  it('the release manifest renamed away is still governed (its previous name counts)', async () => {
    await expect(run([{ filename: `${COST_IQ}/canon/RELEASE.json`, previous_filename: `${COST_IQ}/canon/RELEASE_MANIFEST.json` }])).rejects.toThrow(REACHED);
  });

  it('a pull request changing only the release and client-edition gate code is not applicable', async () => {
    const out = await run([{ filename: 'amplify/functions/_shared/cost-iq-release.ts' }, { filename: 'amplify/functions/_shared/cost-iq-client-editions.ts' }]);
    expect(out.notApplicable).toBe('no governed files changed');
  });

  it('a governed file renamed away is still governed (its previous name counts)', async () => {
    await expect(run([{ filename: `${COST_IQ}/old-engine.ts`, previous_filename: `${COST_IQ}/calculation.ts` }])).rejects.toThrow(REACHED);
  });
});
