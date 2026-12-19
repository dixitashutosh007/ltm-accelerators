/**
 * Methodology 8.0.0 (18 Dec 2026, release COSTIQ-2.1.0-PREVIEW): the mechanisms that keep earlier assessments as they were
 * scored while the bank changes. See docs/cio-readiness/cost-iq/methodology-8.0.0-change-record.md.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bankFor } from '../src/accelerators/cost-iq/report';

const require = createRequire(import.meta.url);
const adapter = require('../src/accelerators/cost-iq/evaluate.cjs');
const engine = require('../src/accelerators/cost-iq/canon/costiq-engine-v10.cjs');
const contract = require('../src/accelerators/cost-iq/input-contract.cjs');
const BANK = require('../src/accelerators/cost-iq/canon/config/master-v6.6.json');
const ARCHIVE = join(__dirname, '../src/accelerators/cost-iq/canon/config/archive/master-7.0.1.json');
const BANK_701 = require(ARCHIVE);
const RETIRED = BANK.settings.selection.retired;

describe('the archived 7.0.1 bank', () => {
  it('is byte for byte the bank released as COSTIQ-2.0.0-PREVIEW (main at 6b575b2), so it cannot drift', () => {
    expect(createHash('sha256').update(readFileSync(ARCHIVE)).digest('hex')).toBe('f3b8ff647a6cb1585d322ad46e812c8978c8bc0436791c72a076df56f2690a5f');
    expect(BANK_701.manifest.masterVersion).toBe('7.0.1');
    for (const id of RETIRED.questions) expect(BANK_701.questions.some((q: any) => q.id === id), id).toBe(true);
  });

  it('is the bank an assessment completed under methodology 7.x is counted and worded by; 8.0.0 and drafts use the current one', () => {
    expect(adapter.bankForMethodology('7.0.0')).toBe(BANK_701);
    expect(adapter.bankForMethodology('7.0.1')).toBe(BANK_701);
    expect(adapter.bankForMethodology('6.6.0')).toBe(BANK_701);
    // Step 4: a released version reads its own archived bank; this build's version and unreadable versions read this build's.
    expect(adapter.bankForMethodology('8.0.0')).toBe(adapter.ARCHIVED_BANKS['8.0.0'].bank);
    expect(adapter.bankForMethodology(BANK.manifest.masterVersion)).toBe(BANK);
    expect(adapter.bankForMethodology(null)).toBe(BANK);
    expect(adapter.bankForMethodology(undefined)).toBe(BANK);
    const calc = (completed: string | null, now: string) => ({ calculation: { completion: { methodologyVersion: completed }, versions: { methodologyVersion: now } } as any });
    expect(bankFor({ calculation: undefined })).toBe(BANK.manifest.masterVersion);
    // A revision calculated under 8.0.0 of an assessment scored under 7.0.0 keeps the 7.0.1 wording: the stored result is 7.x.
    expect(bankFor(calc('7.0.0', '8.0.0'))).toBe('7.0.1');
    expect(bankFor(calc('8.0.0', '8.0.0'))).toBe('8.0.0');
    expect(bankFor(calc(null, '7.0.1'))).toBe('7.0.1');
  });

  it('counts the questions an earlier assessment was asked as it was asked them, including a retired question it answered', () => {
    const answers = { 'CORE-01': ['EXTERNAL'], 'ADP-35': 'FIXED' }, scope = { selectedAreas: ['Vendors & Commercials'] };
    const then = adapter.scopeCounts({ answers, scope, methodologyVersion: '7.0.0' }), now = adapter.scopeCounts({ answers, scope });
    expect(then.answered).toBe(now.answered + 1);
  });
});

describe('retired questions and areas', () => {
  const c = contract.create({ questions: BANK.questions, areas: Object.keys(BANK.settings.selection.areas), inputs: adapter.CONSULTANT_INPUTS, retired: RETIRED });
  it('are refused by name, never dropped silently or reported as unknown', () => {
    for (const id of RETIRED.questions) expect(c.validateAnswers({ [id]: 'X' }, { stage: 'draft' }).errors, id).toEqual([{ path: `answers.${id}`, code: 'retired_question' }]);
    expect(c.validateAreas(['M&A']).errors[0].code).toBe('retired_area');
    expect(c.validateAnswers({ 'ADP-999': 'X' }, { stage: 'draft' }).errors[0].code).toBe('unknown_key');
    expect(() => adapter.evaluateCostIq({ answers: { 'ADP-16': 'X' } })).toThrow();
  });

  it('keep the browser copy of the input contract byte-identical to the server one', () => {
    const a = readFileSync(join(__dirname, '../src/accelerators/cost-iq/input-contract.cjs'), 'utf8');
    const b = readFileSync(join(__dirname, '../../../Accelerators/assets/cost-iq-input-contract.js'), 'utf8');
    expect(b).toBe(a);
  });
});

describe('8.0.0 area questions', () => {
  const added = BANK.questions.filter((q: any) => q.questionDesignVersion === '8.0');
  it('adds 25 questions; the footprint-gated ones outside the baseline appear only when their focus area is chosen', () => {
    expect(added).toHaveLength(25);
    const base = new Set(BANK.settings.selection.baselineSections);
    const areaOnly = added.filter((q: any) => q.shownWith === 'area');
    expect(areaOnly.length).toBe(15);
    for (const q of areaOnly) expect(base.has(q.section), q.id).toBe(false);
    const answers = { 'CORE-01': ['ON_PREM', 'PUBLIC_CLOUD', 'DATA', 'END_USER', 'AI', 'NETWORK'] };
    const none = engine.shownQuestionIds(BANK, [], answers), all = engine.shownQuestionIds(BANK, Object.keys(BANK.settings.selection.areas), answers);
    for (const q of areaOnly) { expect(none.has(q.id), `${q.id} without its area`).toBe(false); expect(all.has(q.id), `${q.id} with all areas`).toBe(true); }
  });

  it('every new question scores, or is excluded when not applicable, and none raises a finding on an empty assessment', () => {
    for (const q of added) {
      const ids = (q.options || []).map((o: any) => o.id).filter((id: string) => id !== 'UNKNOWN' && q.scoring?.defaultMap?.[id] !== undefined);
      if (ids.length >= 2) expect(engine.scoreQuestion(q, ids[0], {}), q.id).toBeGreaterThan(engine.scoreQuestion(q, ids[ids.length - 1], {}));
    }
    expect(adapter.evaluateCostIq({ answers: {} }).findings).toEqual([]);
  });
});
