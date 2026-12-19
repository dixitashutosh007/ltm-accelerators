/**
 * Modular design, step 1 (18 Dec 2026): the question bank is edited as three source files (questions, scoring, framework)
 * and built into the runtime bank, canon/config/master-v6.6.json, by scripts/build-cost-iq-bank.cjs. The runtime bank is
 * what the engine, services, reports, governance and the version lock read; this test keeps it equal to its sources.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const build = require('../../../scripts/build-cost-iq-bank.cjs');
const master = JSON.parse(readFileSync(build.MASTER, 'utf8'));
const src = (f: string) => JSON.parse(readFileSync(join(build.SOURCE, f), 'utf8'));
const sources = () => ({ questions: src('questions.json'), scoring: src('scoring.json'), framework: src('framework.json') });

describe('Cost IQ bank sources', () => {
  it('the runtime bank is exactly its three sources combined: same content, same field order', () => {
    expect(build.same(build.compose(), master)).toBe(true);
  });

  it('splitting the runtime bank gives back the source files as committed', () => {
    expect(build.split(master)).toEqual(sources());
  });

  it('keeps each concern in one file: wording in questions, weightage in scoring, the rest in framework', () => {
    const { questions, scoring, framework } = sources();
    for (const q of questions.questions) expect(q.scoring, q.id).toBe(build.SCORING_MARKER);
    expect(Object.keys(scoring.questions)).toEqual(questions.questions.map((q: any) => q.id));
    expect(scoring.settings.methods[scoring.settings.method].model).toBe('weighted');
    expect(framework.questions).toBeUndefined();
    expect(framework.settings.scoring).toBeUndefined();
    expect(framework.manifest.masterVersion).toBe(master.manifest.masterVersion);
  });

  it('a wording edit changes only the wording, and a weight edit only the weight', () => {
    const s = sources();
    s.questions.questions[0] = { ...s.questions.questions[0], prompt: 'Edited wording' };
    const worded = build.compose(s);
    expect(worded.questions[0].prompt).toBe('Edited wording');
    expect(worded.questions[0].scoring).toEqual(master.questions[0].scoring);

    const t = sources(), id = 'CORE-12';
    t.scoring.questions[id] = { ...t.scoring.questions[id], weightTier: 'important' };
    const weighted = build.compose(t), q = weighted.questions.find((x: any) => x.id === id), m = master.questions.find((x: any) => x.id === id);
    expect(q.scoring.weightTier).toBe('important');
    expect({ ...q, scoring: undefined }).toEqual({ ...m, scoring: undefined });
  });

  it('a new question without the marker gets its scoring placed after its options', () => {
    const s = sources();
    s.questions.questions.push({ id: 'NEW-01', prompt: 'A new question', options: [{ id: 'A', label: 'A' }], active: true });
    s.scoring.questions['NEW-01'] = { method: 'single-select', dimensionIds: ['COST-01'], weightTier: 'supporting', defaultMap: { A: 100 } };
    const q = build.compose(s).questions.at(-1);
    expect(Object.keys(q)).toEqual(['id', 'prompt', 'options', 'scoring', 'active']);
  });

  it('refuses sources that do not fit together, naming each problem', () => {
    const missing = sources(); delete missing.scoring.questions['CORE-12'];
    expect(() => build.compose(missing)).toThrow(/no scoring for CORE-12/);
    const orphan = sources(); orphan.scoring.questions['GONE-01'] = {};
    expect(() => build.compose(orphan)).toThrow(/scoring for GONE-01, which is not in questions.json/);
    const inline = sources(); inline.questions.questions[0].scoring = { method: 'x' };
    expect(() => build.compose(inline)).toThrow(/carries scoring; it belongs in scoring.json/);
    const dup = sources(); dup.questions.questions.push({ ...dup.questions.questions[0] });
    expect(() => build.compose(dup)).toThrow(/duplicate question IDs/);
    const misplaced = sources(); misplaced.framework.settings.scoring = {};
    expect(() => build.compose(misplaced)).toThrow(/belong in questions.json and scoring.json/);
  });
});
