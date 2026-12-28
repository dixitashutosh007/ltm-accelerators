/**
 * Modular design, step 4 (19 Dec 2026): every released question bank is archived by methodology version, byte for byte as
 * released, by the bank build itself (scripts/cost-iq-bank-archive.cjs). A stored calculation names the methodology version it
 * was completed under, so its report reads that version's wording from the archive with no hand-built copy. A released
 * version cannot change: the build refuses an edit that would alter an archived bank.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync, mkdtempSync, copyFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { bankFor } from '../src/accelerators/cost-iq/report';

const require = createRequire(import.meta.url);
const archive = require('../../../scripts/cost-iq-bank-archive.cjs');
const adapter = require('../src/accelerators/cost-iq/evaluate.cjs');
const MASTER = join(__dirname, '../src/accelerators/cost-iq/canon/config/master-v6.6.json');
const master = JSON.parse(readFileSync(MASTER, 'utf8'));
const INDEX = adapter.ARCHIVED_BANKS;

// Second line of defence beside the index: the released banks as they were released. A change here is a change to history.
const RELEASED: Record<string, string> = {
  '7.0.1': 'f3b8ff647a6cb1585d322ad46e812c8978c8bc0436791c72a076df56f2690a5f',
  '8.0.0': 'f1b936280cd8f3e4241c956ec50af9445cb260ec518554edbc8da6d686bc33e4',
  '9.0.0': '1b0359655eabc00df081d7114720d9c433fd75796c8f8a1ee3c405a38b0252f6',
  '9.1.0': '2b9c78b3282f88318c75cd186eb13e5d3ed0ec095cb225f4d601c51ab6f54c90',
  '9.2.0': 'eda3fcf26a629b71f439357d95523730a30f65a460690473b89ab831c9a285fe',
  '9.3.0': '0bc26decad8e659865a36af44f6a7a2786bc39997458c7d79712b86c6af76db9',
  '9.4.0': '08c36d91b207335d80459c14abbef0b1c60b8fab3b1d795803a12c39eb07917a',
  '9.5.0': '654558c4cab0cc283495d9c3356c604309d8bb5257e0dd3af63b13cf0c8325c3',
  '9.6.0': 'd305582221012cbc896097c4cf81de39ded9e4ac213dd537b062a199d4fd5cea',
  '9.7.0': 'f2ac3d390b355955fab7ae1bf88a556fe710f5f41afb58953e1545519dc6a3d6',
  '9.8.0': 'e2371d0ab2cc30b5078d5f2ff99b80fd56010d8c6de372754923534ab2a09463'
};

/** A scratch copy of the archive folder, so the planner can be exercised without touching the repository. */
function scratch(): string {
  const dir = mkdtempSync(join(tmpdir(), 'costiq-archive-'));
  for (const f of readdirSync(archive.ARCHIVE)) copyFileSync(join(archive.ARCHIVE, f), join(dir, f));
  return dir;
}
const bytesOf = (bank: any) => Buffer.from(JSON.stringify(bank, null, 2) + '\n');

describe('Cost IQ bank archive: what is kept', () => {
  it('keeps every released bank, byte for byte as released, and the generated index matches the files', () => {
    // Later releases are added by the build; the ones released so far stay, in order.
    expect(Object.keys(INDEX).slice(0, 4)).toEqual(['7.0.1', '8.0.0', '9.0.0', '9.1.0']);
    for (const e of Object.values<any>(INDEX)) expect(archive.sha256(readFileSync(join(archive.ARCHIVE, e.file))), e.file).toBe(e.sha256);
    for (const [v, sha] of Object.entries(RELEASED)) {
      expect(archive.sha256(readFileSync(join(archive.ARCHIVE, `master-${v}.json`))), v).toBe(sha);
      expect(INDEX[v].sha256, v).toBe(sha);
      expect(INDEX[v].bank.manifest, v).toMatchObject({ masterVersion: v, releaseStatus: 'approved' });
    }
    expect(readFileSync(archive.INDEX, 'utf8')).toBe(archive.renderIndex(archive.archived()));
  });

  it('this build\'s bank, once released, is archived exactly as it is', () => {
    const v = master.manifest.masterVersion;
    if (master.manifest.releaseStatus !== 'approved') return;
    expect(INDEX[v]?.sha256).toBe(archive.sha256(readFileSync(MASTER)));
    expect(archive.plan(readFileSync(MASTER))).toEqual({ problems: [], writes: [] });
  });
});

describe('Cost IQ bank archive: the build archives a release and refuses to change one', () => {
  it('archives a newly released version and lists it in the index, with no manual step', () => {
    const dir = scratch(), next = { ...master, manifest: { ...master.manifest, masterVersion: '9.9.0', releaseId: 'COSTIQ-TEST', releaseStatus: 'approved' } };
    const { problems, writes } = archive.plan(bytesOf(next), dir);
    expect(problems).toEqual([]);
    expect(writes.map((w: any) => w.file.split(/[\\/]/).pop())).toEqual(['master-9.9.0.json', 'index.cjs']);
    for (const w of writes) writeFileSync(w.file, w.bytes);
    expect(archive.archived(dir).map((e: any) => e.version).slice(-1)).toEqual(['9.9.0']);
    expect(readFileSync(join(dir, 'index.cjs'), 'utf8')).toContain("'9.9.0': Object.freeze({ file: 'master-9.9.0.json', releaseId: \"COSTIQ-TEST\"");
    expect(archive.plan(bytesOf(next), dir)).toEqual({ problems: [], writes: [] });
  });

  it('never archives a draft', () => {
    const dir = scratch(), draft = { ...master, manifest: { ...master.manifest, masterVersion: '9.9.0', releaseStatus: 'draft' } };
    expect(archive.plan(bytesOf(draft), dir)).toEqual({ problems: [], writes: [] });
    expect(existsSync(join(dir, 'master-9.9.0.json'))).toBe(false);
  });

  it('refuses a change to a released version, naming the way forward', () => {
    // A released bank (9.1.0, from the archive), edited: the current bank may be a draft, which can still change.
    const edited = JSON.parse(readFileSync(join(archive.ARCHIVE, 'master-9.1.0.json'), 'utf8'));
    edited.questions[0].prompt = 'Edited wording';
    const { problems, writes } = archive.plan(bytesOf(edited), scratch());
    expect(writes).toEqual([]);
    expect(problems).toEqual([`methodology 9.1.0 was released and is archived, and this bank differs from it. A released bank cannot change: bump manifest.masterVersion in framework.json and set releaseStatus to "draft".`]);
  });

  it('a hand edit of the index is put back by the build', () => {
    const dir = scratch();
    writeFileSync(join(dir, 'index.cjs'), '// edited\n');
    const { writes } = archive.plan(readFileSync(MASTER), dir);
    expect(writes.map((w: any) => w.file.split(/[\\/]/).pop())).toEqual(['index.cjs']);
    expect(writes[0].bytes.toString()).toBe(archive.renderIndex(archive.archived()));
  });
});

describe('Cost IQ bank archive: each assessment reads its own version', () => {
  const calc = (v: string | null) => ({ calculation: { completion: { methodologyVersion: v }, versions: { methodologyVersion: master.manifest.masterVersion } } as any });

  it('a report reads the bank of the exact released version it was completed under', () => {
    for (const v of ['8.0.0', '9.0.0']) expect(bankFor(calc(v)), v).toBe(v);
    expect(bankFor(calc(master.manifest.masterVersion))).toBe(master.manifest.masterVersion);
    expect(bankFor(calc('7.0.0'))).toBe('7.0.1');
    expect(bankFor(calc('8.5.0'))).toBe(master.manifest.masterVersion);
  });

  it('the services count an assessment over its own version\'s bank', () => {
    for (const v of Object.keys(INDEX)) if (v !== master.manifest.masterVersion) expect(adapter.bankForMethodology(v), v).toBe(INDEX[v].bank);
    // 8.0.0 had no "We do not know" option on CORE-19; 9.0.0 added it. Each version's report shows its own options.
    const opts = (b: any) => b.questions.find((q: any) => q.id === 'CORE-19').options.map((o: any) => o.id);
    expect(opts(adapter.bankForMethodology('8.0.0'))).not.toContain('UNKNOWN');
    expect(opts(adapter.bankForMethodology('9.0.0'))).toContain('UNKNOWN');
  });
});
