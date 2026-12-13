/**
 * Cost IQ WP2.1: the canonical input contract (input-contract.cjs), on its own and at the engine boundary.
 * Adversarial shapes (prototype keys, oversized input, non-finite numbers, wrong types), every interaction type the bank
 * uses, the consultant inputs, notes, focus areas and the scoring request body. The browser copy is the same file.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const adapter = require('../src/accelerators/cost-iq/evaluate.cjs');
const factory = require('../src/accelerators/cost-iq/input-contract.cjs');
const bank = require('../src/accelerators/cost-iq/canon/config/master-v6.6.json');
const INPUTS = require('../src/accelerators/cost-iq/consultant-inputs.json');
const c = adapter.inputContract;
const final = (a: unknown) => c.validateAnswers(a, { stage: 'final' });
const draft = (a: unknown) => c.validateAnswers(a, { stage: 'draft' });
const codes = (r: { errors: { path: string; code: string }[] }) => r.errors.map(e => `${e.path} ${e.code}`);

describe('Cost IQ input contract: the browser copy', () => {
  it('is byte-identical to the engine copy, and builds the same checks from the questions API shape', () => {
    const here = resolve(__dirname, '../src/accelerators/cost-iq/input-contract.cjs');
    const served = resolve(__dirname, '../../../Accelerators/assets/cost-iq-input-contract.js');
    expect(readFileSync(served).equals(readFileSync(here))).toBe(true);
    const q = adapter.questions();
    const browser = factory.create({ questions: q.questions, areas: Object.keys(q.selection.areas), inputs: q.consultantInputs });
    for (const a of [{ 'CORE-04': '25M_50M', 'BASE:SPEND': 1e6, 'EV:ADP-75': 'VALIDATED', 'FEAS:F-029': 'MEDIUM' }, { 'CORE-04': 'X' }, { 'FEAS:F-1': 'LOW' }, { 'BASE:SHARE:INFRA': 50 }]) {
      expect(browser.validateAnswers(a, { stage: 'final' })).toEqual(final(a));
    }
  });
});

describe('Cost IQ input contract: answers', () => {
  it('accepts a valid answer for every interaction type, and "Don\'t know" for any question', () => {
    const a = { 'CORE-01': ['ON_PREM', 'VMWARE'], 'CORE-02': 'INSURANCE', 'CORE-03': 'LT100M', 'CORE-06': 4, 'CORE-07': ['LOWER_RUN_COST', 'MODERNIZE_ESTATE'],
      'CORE-09': 'VENDOR_ECONOMICS', 'CORE-16': 'UNSURE', 'CORE-17': 55.5, 'CORE-45': ['REDUCE_SAAS'] };
    expect(final(a)).toEqual({ ok: true, errors: [] });
    expect(final(Object.fromEntries(bank.questions.map((q: any) => [q.id, 'UNKNOWN']))).ok).toBe(true);
  });

  it('treats null as unanswered', () => {
    expect(final({ 'CORE-04': null, 'BASE:SPEND': null }).ok).toBe(true);
  });

  it.each([
    ['CORE-06', 4.5, 'not_integer'], ['CORE-06', 0, 'out_of_range'], ['CORE-06', 6, 'out_of_range'], ['CORE-06', '4', 'not_number'],
    ['CORE-17', -1, 'out_of_range'], ['CORE-17', 101, 'out_of_range'], ['CORE-17', Number.NaN, 'not_number'], ['CORE-17', Infinity, 'not_number'], ['CORE-17', true, 'not_number'],
    ['CORE-02', ['INSURANCE'], 'not_option'], ['CORE-16', true, 'not_option'], ['CORE-03', 'unknown', 'not_option'],
    ['CORE-01', [], null], ['CORE-01', [1], 'not_option_list'], ['CORE-01', { 0: 'ON_PREM' }, 'not_option_list'], ['CORE-07', ['LOWER_RUN_COST', 'LOWER_RUN_COST'], 'duplicate_option']
  ])('%s = %j gives %s', (id, v, code) => {
    expect(final({ [id]: v }).errors.map((e: any) => e.code)).toEqual(code ? [code] : []);
  });

  it('refuses prototype and reserved keys, including ones that arrive through JSON.parse', () => {
    const hostile = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"prototype":{"x":1}},"toString":"x","_evidence":{}}');
    expect(codes(final(hostile))).toEqual(['answers.__proto__ reserved_key', 'answers.constructor unknown_key', 'answers.toString unknown_key', 'answers._evidence reserved_key']);
    expect(({} as any).polluted).toBeUndefined();
  });

  it('refuses oversized input, and caps the error list', () => {
    expect(codes(final({ ['K'.repeat(200)]: 1 }))).toEqual([`answers.${'K'.repeat(128)} unknown_key`]);
    const many = Object.fromEntries(Array.from({ length: 501 }, (_, i) => [`Q${i}`, 1]));
    expect(codes(final(many))).toEqual(['answers too_many_keys']);
    const bad = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`Q${i}`, 1]));
    expect(final(bad).errors).toHaveLength(20);
  });

  it.each([null, [], 'answers', 42, new Date()])('refuses answers that are not a plain object: %j', v => {
    expect(codes(final(v))).toEqual(['answers not_object']);
  });

  it('never changes the input', () => {
    const a = Object.freeze({ 'CORE-04': '25M_50M', 'BASE:SHARE:INFRA': 50, 'BASE:SHARE:APPS': 30 });
    expect(() => final(a)).not.toThrow();
    expect(a).toEqual({ 'CORE-04': '25M_50M', 'BASE:SHARE:INFRA': 50, 'BASE:SHARE:APPS': 30 });
  });
});

describe('Cost IQ input contract: consultant inputs', () => {
  const K = INPUTS.keys;
  it('checks the exact spend: above zero, finite, at most the limit', () => {
    expect(final({ [K.spend]: 0.01 }).ok).toBe(true);
    expect(final({ [K.spend]: 1e15 }).ok).toBe(true);
    for (const v of [0, -5, 1e15 + 1e3, '1e6', Infinity]) expect(final({ [K.spend]: v }).ok, String(v)).toBe(false);
  });

  it('checks the data-platform inputs against their own options and ranges', () => {
    const billing = Object.keys(INPUTS.dataPlatformBilling.options ?? INPUTS.dataPlatformBilling);
    expect(final({ [K.dataPlatformBilling]: billing[0], [K.dataPlatformDirectShare]: 40, [K.dataPlatformSpend]: 0 }).ok).toBe(true);
    expect(codes(final({ [K.dataPlatformBilling]: 'FREE', [K.dataPlatformDirectShare]: 140, [K.dataPlatformSpend]: -1 }))).toEqual([
      `answers.${K.dataPlatformBilling} not_option`, `answers.${K.dataPlatformDirectShare} out_of_range`, `answers.${K.dataPlatformSpend} out_of_range`]);
  });

  it('spend split: each share 0-100 at every stage; the total 95-105 only at the final stage', () => {
    const s = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [K.sharePrefix + k, v]));
    expect(codes(draft(s({ INFRA: 103, APPS: 0 })))).toEqual([`answers.${K.sharePrefix}INFRA out_of_range`]);
    expect(codes(final(s({ INFRA: 103, APPS: 0 })))).toEqual([`answers.${K.sharePrefix}INFRA out_of_range`]);
    expect(draft(s({ INFRA: 40 })).ok).toBe(true);
    expect(codes(final(s({ INFRA: 40 })))).toEqual([`answers.${K.sharePrefix}* share_total`]);
    expect(final(s({ INFRA: 95 })).ok).toBe(true);
    expect(final(s({ INFRA: 100, APPS: 5 })).ok).toBe(true);
    expect(final(s({ INFRA: 100, APPS: 5.01 })).ok).toBe(false);
    expect(final(s({ INFRA: 94.99 })).ok).toBe(false);
    expect(codes(final(s({ UNKNOWN: 100 })))).toEqual([`answers.${K.sharePrefix}UNKNOWN unknown_key`]);
  });
});

describe('Cost IQ input contract: notes, focus areas and the scoring request', () => {
  it('notes: keyed like answers, text only, bounded', () => {
    expect(c.validateNotes({ 'CORE-04': 'x', 'BASE:SPEND': 'y', 'EV:ADP-75': 'z', 'FEAS:F-029': 'w' }).ok).toBe(true);
    expect(codes(c.validateNotes({ A1: 'x', 'CORE-04': 1, 'CORE-02': 'x'.repeat(10_001), _evidence: 'x' }))).toEqual([
      'subjective.A1 unknown_key', 'subjective.CORE-04 not_string', 'subjective.CORE-02 too_long', 'subjective._evidence unknown_key']);
    expect(codes(c.validateNotes([]))).toEqual(['subjective not_object']);
  });

  it('focus areas: the bank\'s names, each once', () => {
    expect(c.validateAreas(['Infrastructure', 'Data'], 'a').ok).toBe(true);
    expect(codes(c.validateAreas(['Infrastructure', 'Infrastructure', 'Cloud', 3], 'a'))).toEqual(['a[1] duplicate_area', 'a[2] unknown_area', 'a[3] unknown_area']);
    expect(codes(c.validateAreas('Infrastructure', 'a'))).toEqual(['a not_array']);
  });

  it('scoring request: only answers and scope.selectedAreas', () => {
    expect(c.validateEvaluateRequest({ answers: {}, scope: null }).ok).toBe(true);
    expect(c.validateEvaluateRequest({ answers: {} }).ok).toBe(true);
    expect(codes(c.validateEvaluateRequest({ answers: {}, evidence: {}, options: {}, feasibilityEvidence: {} }))).toEqual(['evidence unsupported_field', 'options unsupported_field', 'feasibilityEvidence unsupported_field']);
    expect(codes(c.validateEvaluateRequest({ answers: {}, scope: { selectedAreas: [], evidence: {} } }))).toEqual(['scope.evidence unsupported_field']);
  });
});

describe('Cost IQ input contract: the engine boundary', () => {
  const A = { 'CORE-04': '25M_50M', 'CORE-01': ['ON_PREM'] };
  it('refuses evidence carried in the answers, or passed as options or feasibility evidence', () => {
    expect(() => adapter.evaluateCostIq({ answers: { ...A, _evidence: { 'F-009': ['asset inventory'] } } })).toThrow(adapter.CostIqInputError);
    expect(() => adapter.evaluateCostIq({ answers: A, options: { evidence: {} } })).toThrow(/options unsupported_field/);
    expect(() => adapter.evaluateCostIq({ answers: A, feasibilityEvidence: { 'F-009': 'HIGH' } })).toThrow(/feasibilityEvidence unsupported_field/);
    expect(() => adapter.evaluateCostIq({ answers: A, evidence: { 'F-009': 'all of it' } })).toThrow(/evidence invalid_evidence/);
  });

  it('refuses invalid answers and areas, with the issues on the error', () => {
    try { adapter.evaluateCostIq({ answers: { 'CORE-04': 'X' }, scope: { selectedAreas: ['Cloud'] } }); expect.unreachable(); }
    catch (e: any) {
      expect(e).toBeInstanceOf(adapter.CostIqInputError);
      expect(e.errors).toEqual([{ path: 'answers.CORE-04', code: 'not_option' }, { path: 'scope.selectedAreas[0]', code: 'unknown_area' }]);
    }
  });

  it('still scores valid answers with and without recorded evidence', () => {
    expect(adapter.evaluateCostIq({ answers: A }).headlines).toBeTruthy();
    expect(adapter.evaluateCostIq({ answers: A, evidence: { 'F-009': ['asset inventory'] } }).headlines).toBeTruthy();
  });
});
