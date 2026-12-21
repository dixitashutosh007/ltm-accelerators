/**
 * Well-Architected IQ engine (W2): the nine reference scenarios (golden outputs), the invariants and the contract.
 * Design: docs/well-architected-iq/W2-DESIGN.md.
 * To change an approved output on purpose: UPDATE_GOLDEN=1 npx vitest run well-architected-iq, then explain the diff
 * (AGENT.md rule 3) and have the practice leads review it.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import register from '../src/claims/claims-register.json' with { type: 'json' };
import {
  catalogue, evaluateWellArchitectedIq, parseWellArchitectedIqInput, questionPlan, clientView, pillarCloud, RULES,
  CLIENT_REMOVED_FIELDS, type Answer, type WaiqInput, type WaiqSetup, type WaiqResult, type CloudControl
} from '../src/accelerators/well-architected-iq';

const DATE = '2026-12-21';
const Q = new Map(catalogue.questions.map(q => [q.id, q]));

/** An answer at a level (0-4) for any question type, with optional evidence. */
function at(qid: string, level: number, evidence: 'stated' | 'document' = 'stated'): Answer {
  const q = Q.get(qid)!;
  const doc = evidence === 'document' ? { evidence, document: `Evidence pack item for ${qid}` } : {};
  if (q.type === 'rating') return { value: level, rationale: `Consultant rating for ${qid}`, ...doc };
  const opt = [...q.options].reverse().find(o => o.maturity <= level) ?? q.options[0];
  return { value: opt.id, ...doc };
}

function build(setup: WaiqSetup, pick: (qid: string, i: number) => Answer | undefined): WaiqInput {
  const answers: Record<string, Answer> = {};
  questionPlan(setup).questions.forEach((q, i) => { const a = pick(q.id, i); if (a) answers[q.id] = a; });
  return { setup, answers, assessedOn: DATE };
}

const MIXED = [2, 3, 1, 4, 0, 2, 3, 2];
const mixed = (qid: string, i: number): Answer | undefined =>
  i % 11 === 5 ? { value: 'unknown' } : i % 13 === 7 ? undefined : at(qid, MIXED[i % MIXED.length], i % 4 === 0 ? 'document' : 'stated');

/** The worked example in W2-DESIGN section 3 (reliability, estate). */
const WORKED: Record<string, Answer> = {
  'REL-01-Q1': { value: 'o2' }, 'REL-02-Q1': { value: 'o3' },
  'REL-03-Q1': { value: 'o1', evidence: 'document', document: 'Backup policy v4, Nov 2026' },
  'REL-04-Q1': { value: 'unknown' }, 'REL-06-Q1': { value: 'o2' },
  'REL-10-Q1': { value: 1, rationale: 'Single region for every critical workload; no exit plan.' },
  'REL-11-Q1': { value: 'o3' }, 'REL-12-Q1': { value: 2, rationale: 'Break-glass accounts exist; recovery without the primary identity provider is untested.' }
};

const ESTATE: WaiqSetup = { mode: 'workshop', scope: 'estate', clouds: ['aws'], aiUse: 'production' };
const SCENARIOS: Record<string, WaiqInput> = {
  'WS1 single-cloud AWS estate, workshop, mixed answers': (() => {
    const i = build(ESTATE, mixed); Object.assign(i.answers, WORKED); return i;
  })(),
  'WS2 AWS and Azure estate, Azure weaker': build(
    { mode: 'workshop', scope: 'estate', clouds: ['aws', 'azure'], cloudShares: { aws: 0.6, azure: 0.4 }, aiUse: 'production' },
    (qid, i) => {
      const lv = [3, 2, 4, 3, 2][i % 5];
      return { ...at(qid, lv), byCloud: { azure: at(qid, Math.max(0, lv - 2)) } };
    }),
  'WS3 workload review, no AI in scope': build({ mode: 'workshop', scope: 'workload', clouds: ['gcp'], aiUse: 'none' }, mixed),
  'WS4 executive mode, estate, GCC bank': build(
    { mode: 'executive', scope: 'estate', clouds: ['aws', 'azure'], aiUse: 'pilots', industry: 'bfsi', regions: ['sa', 'ae'] },
    (qid, i) => at(qid, [2, 3, 1, 2][i % 4], i % 3 === 0 ? 'document' : 'stated')),
  'WS5 every answer Unknown': build({ ...ESTATE, aiUse: 'unknown' }, () => ({ value: 'unknown' })),
  'WS6 every answer at the top, with documents': build(ESTATE, qid => at(qid, 4, 'document')),
  'WS7 stateless batch workload using Not applicable': build(
    { mode: 'workshop', scope: 'workload', clouds: ['aws'], aiUse: 'none' },
    qid => ({
      'PERF-04-Q1': { value: 'na', rationale: 'Overnight batch reconciliation; no interactive users.' },
      'PERF-05-Q1': { value: 'na', rationale: 'Overnight batch reconciliation; no interactive users.' },
      'SUS-01-Q1': { value: 'na', rationale: 'Region fixed by data residency regulation.' }
    } as Record<string, Answer>)[qid] ?? at(qid, 3)),
  'WS8 AI pilots only': build({ ...ESTATE, aiUse: 'pilots' }, (qid, i) => at(qid, [3, 2][i % 2])),
  'WS9 recovery objectives at level 1, DR and strategy at level 4': build(ESTATE, qid =>
    qid === 'REL-01-Q1' ? at(qid, 1) : qid === 'REL-04-Q1' || qid === 'REL-11-Q1' ? at(qid, 4) : at(qid, 3))
};

/** What the golden file keeps: the numbers and lists a CIO sees, not every field. */
function goldenView(r: WaiqResult) {
  return {
    mode: r.mode, scope: r.scope, clouds: r.clouds, cloudShares: r.cloudShares, aiUse: r.aiUse,
    overall: r.overall,
    pillars: r.pillars.map(p => ({
      id: p.id, assessed: p.assessed, rated: p.rated, score: p.score,
      confidence: p.confidence && `${p.confidence.value} ${p.confidence.band}`,
      cap: p.cap?.by.map(b => b.control) ?? null, weakestCloud: p.weakestCloud,
      byCloud: Object.fromEntries(Object.entries(p.byCloud).map(([c, x]) => [c, x!.score]))
    })),
    findings: r.findings.map(f => `${f.severity} ${f.priority} ${f.control} [${f.clouds.join(',')}] ${f.answer}${f.answer === 'level' ? ' ' + f.level : ''}${f.appliedRules.length ? ' capped' : ''}${f.alsoCovers.length ? ' +' + f.alsoCovers.join(',') : ''}`),
    worksWell: r.worksWell.map(w => `${w.control} [${w.clouds.join(',')}] ${w.level} ${w.evidence}`),
    advice: r.advice.map(a => a.control),
    coverage: { ...r.coverage }
  };
}

describe('Well-Architected IQ reference scenarios (golden outputs)', () => {
  const actual = Object.fromEntries(Object.entries(SCENARIOS).map(([name, input]) => [name, goldenView(evaluateWellArchitectedIq(input))]));
  const file = join(__dirname, 'golden', 'well-architected-iq.json');
  if (process.env.UPDATE_GOLDEN) writeFileSync(file, JSON.stringify(actual, null, 2) + '\n');

  it('every scenario passes the contract', () => {
    for (const [name, input] of Object.entries(SCENARIOS)) {
      const p = parseWellArchitectedIqInput(input);
      expect(p.ok ? [] : p.errors, name).toEqual([]);
    }
  });

  it('match the approved golden file', () => {
    expect(existsSync(file), 'run UPDATE_GOLDEN=1 npx vitest run well-architected-iq').toBe(true);
    expect(actual).toEqual(JSON.parse(readFileSync(file, 'utf8')));
  });

  it('WS1 contains the worked example: reliability 1.7 with Low confidence 0.47', () => {
    const rel = evaluateWellArchitectedIq(SCENARIOS['WS1 single-cloud AWS estate, workshop, mixed answers']).pillars.find(p => p.id === 'REL')!;
    expect(rel.score).toBe(1.7);
    expect(rel.confidence).toEqual({ value: 0.47, band: 'Low', lowBecause: ['REL-04'] });
    expect(rel.cap!.by.map(b => b.control)).toEqual(['REL-04']);
  });

  it('WS2 scores each cloud, combines by the shares and names Azure as the weakest cloud', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS2 AWS and Azure estate, Azure weaker']);
    expect(r.cloudShares).toEqual({ aws: 0.6, azure: 0.4 });
    for (const p of r.pillars.filter(x => x.rated)) {
      expect(p.weakestCloud, p.id).toBe('azure');
      const aws = p.byCloud.aws!.score!, az = p.byCloud.azure!.score!;
      expect(Math.abs(p.score! - (0.6 * aws + 0.4 * az)), p.id).toBeLessThanOrEqual(0.1);
    }
    expect(r.findings.some(f => f.clouds.length === 1 && f.clouds[0] === 'azure')).toBe(true);
  });

  it('WS3 leaves AI readiness out of the overall score when no AI is in scope', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS3 workload review, no AI in scope']);
    expect(r.overall.notAssessed).toEqual(['AIR']);
    expect(r.coverage.pillarsNotAssessed[0].pillar).toBe('AIR');
    expect(r.controls.some(c => c.pillar === 'AIR')).toBe(false);
    expect(r.coverage.asked).toBe(57 - 8);
  });

  it('WS4 asks the 22 executive questions, lists the rest and records the overlay as not applied', () => {
    const input = SCENARIOS['WS4 executive mode, estate, GCC bank'];
    const r = evaluateWellArchitectedIq(input);
    expect(questionPlan({ mode: 'executive', scope: 'estate', aiUse: 'production' }).asked).toHaveLength(22);
    expect(r.coverage.notInMode.length + r.coverage.asked + r.coverage.adviceOnly.length).toBe(64);
    expect(r.pillars.every(p => p.weakestCloud === null), 'equal clouds name no weakest cloud').toBe(true);
    expect(r.coverage.overlaysNotApplied).toEqual([{ kind: 'industry', value: 'bfsi' }, { kind: 'region', value: 'sa' }, { kind: 'region', value: 'ae' }]);
  });

  it('WS5 all Unknown: every pillar at 0 (capped where a weight-3 control exists) with Low confidence', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS5 every answer Unknown']);
    expect(r.overall.score).toBe(0);
    for (const p of r.pillars) { expect(p.score, p.id).toBe(0); expect(p.confidence!.band, p.id).toBe('Low'); }
    expect(r.worksWell).toEqual([]);
    expect(r.findings.every(f => f.answer === 'unknown' && f.gap === 3)).toBe(true);
  });

  it('WS6 all at the top with documents: 4.0 everywhere, High confidence, no findings', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS6 every answer at the top, with documents']);
    expect(r.overall.score).toBe(4);
    for (const p of r.pillars) { expect(p.score).toBe(4); expect(p.confidence).toEqual({ value: 0.8, band: 'High', lowBecause: [] }); }
    expect(r.findings).toEqual([]);
  });

  it('stated answers alone cannot reach High confidence', () => {
    const r = evaluateWellArchitectedIq(build(ESTATE, qid => at(qid, 4)));
    for (const p of r.pillars) expect(p.confidence!.band).toBe('Medium');
  });

  it('WS7 leaves Not applicable controls out with their rationale', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS7 stateless batch workload using Not applicable']);
    expect(r.coverage.notApplicable.map(n => n.control)).toEqual(['PERF-04', 'PERF-05', 'SUS-01']);
    expect(r.coverage.notApplicable[0].rationale).toMatch(/batch/);
    expect(r.pillars.find(p => p.id === 'PERF')!.score).toBe(3);
  });

  it('WS8 AI pilots: four AI readiness controls scored, the rest reported as advice', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS8 AI pilots only']);
    expect(r.controls.filter(c => c.pillar === 'AIR').map(c => c.id)).toEqual(['AIR-01', 'AIR-02', 'AIR-03', 'AIR-07']);
    expect(r.advice.map(a => a.control)).toEqual(['AIR-04', 'AIR-05', 'AIR-06', 'AIR-08', 'AIR-09']);
  });

  it('WS9 the REL-01 rule caps REL-04 and REL-11 at level 2, and says so', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS9 recovery objectives at level 1, DR and strategy at level 4']);
    for (const id of ['REL-04', 'REL-11']) {
      const c = r.controls.find(x => x.id === id)!.byCloud.aws!;
      expect(c.level).toBe(4);
      expect(c.scoredLevel).toBe(2);
      expect(c.appliedRules[0]).toMatchObject({ rule: 'REL-01-objectives', from: 4, to: 2 });
      const f = r.findings.find(x => x.control === id)!;
      expect(f.nextStep).toMatch(/REL-01/);
    }
  });
});

describe('Well-Architected IQ rules', () => {
  it('every rule constant cites claims that are in the register, unsourced and kept off client text', () => {
    const claims = new Map((register as any).claims.map((c: any) => [c.id, c]));
    const ids = [RULES.targetLevel, RULES.weakestLink, RULES.confidence, RULES.severity, RULES.rollup, ...RULES.dependencies].flatMap((x: any) => x.claimIds);
    expect(ids.length).toBeGreaterThanOrEqual(6);
    for (const id of ids) {
      const c: any = claims.get(id);
      expect(c, id).toBeTruthy();
      expect(c.accelerators).toContain('well-architected-iq');
      expect(c.clientVisible).toBe(false);
    }
  });

  it('a pillar is not rated when under half its weight can be scored, and rated at exactly half', () => {
    const lv = (n: number): CloudControl => ({ answer: 'level', level: n, scoredLevel: n, evidence: 'stated', appliedRules: [], gap: 0 });
    const na: CloudControl = { answer: 'na', level: null, scoredLevel: null, evidence: null, appliedRules: [], gap: null };
    const controls = [{ id: 'A', weight: 2 as const }, { id: 'B', weight: 1 as const }, { id: 'C', weight: 1 as const }];
    expect(pillarCloud(controls, new Map([['A', na], ['B', lv(3)], ['C', na]])).rated).toBe(false);
    expect(pillarCloud(controls, new Map([['A', na], ['B', lv(3)], ['C', lv(1)]])).rated).toBe(true);
  });

  it('AIR-08 is folded into the COST-01 finding while COST-01 is at level 1 or below, without changing its score', () => {
    const base = build(ESTATE, qid => at(qid, 3));
    base.answers['COST-01-Q1'] = at('COST-01-Q1', 1);
    base.answers['AIR-08-Q1'] = at('AIR-08-Q1', 1);
    const r = evaluateWellArchitectedIq(base);
    expect(r.findings.some(f => f.control === 'AIR-08')).toBe(false);
    expect(r.findings.find(f => f.control === 'COST-01')!.alsoCovers).toEqual(['AIR-08']);
    expect(r.controls.find(c => c.id === 'AIR-08')!.byCloud.aws!.scoredLevel).toBe(1);
    base.answers['COST-01-Q1'] = at('COST-01-Q1', 2);
    expect(evaluateWellArchitectedIq(base).findings.some(f => f.control === 'AIR-08')).toBe(true);
  });

  it('follow-ups are shown on the finding and REL-04-F1 can raise the recovery capability gap flag', () => {
    const base = build(ESTATE, qid => at(qid, 3));
    base.answers['REL-04-Q1'] = { value: 'o2', followUps: { 'REL-04-F1': 'f2' } };
    const r = evaluateWellArchitectedIq(base);
    const f = r.findings.find(x => x.control === 'REL-04')!;
    expect(f.flags).toEqual(['recovery-capability-gap']);
    expect(f.followUps[0].answer).toMatch(/missed/);
    expect(r.pillars.find(p => p.id === 'REL')!.score).toBe(evaluateWellArchitectedIq({ ...base, answers: { ...base.answers, 'REL-04-Q1': { value: 'o2' } } }).pillars.find(p => p.id === 'REL')!.score);
  });

  it('the client view removes every rationale and document reference', () => {
    const r = clientView(evaluateWellArchitectedIq(SCENARIOS['WS7 stateless batch workload using Not applicable']));
    const text = JSON.stringify(r);
    for (const k of CLIENT_REMOVED_FIELDS) expect(text).not.toContain(`"${k}"`);
    expect(r.view).toBe('client');
    const r2 = JSON.stringify(clientView(evaluateWellArchitectedIq(SCENARIOS['WS6 every answer at the top, with documents'])));
    expect(r2).not.toContain('Evidence pack item');
  });
});

/* ------------------------------- invariants ------------------------------- */

function rng(seed: number) { let x = seed >>> 0 || 1; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const scores = (r: WaiqResult) => [r.overall.score ?? -1, ...r.pillars.map(p => p.score ?? -1)];

describe('Well-Architected IQ invariants', () => {
  const r = rng(2026);
  const setups: WaiqSetup[] = [ESTATE, { mode: 'workshop', scope: 'workload', clouds: ['aws', 'gcp'], aiUse: 'unknown' }, { mode: 'executive', scope: 'estate', clouds: ['oci'], aiUse: 'pilots' }];
  const randomInput = (setup: WaiqSetup) => build(setup, qid => {
    const x = r();
    if (x < 0.1) return { value: 'unknown' };
    if (x < 0.15) return undefined;
    return at(qid, Math.floor(r() * 5), r() < 0.3 ? 'document' : 'stated');
  });

  it('a better answer never lowers any score', () => {
    for (let n = 0; n < 40; n++) {
      const input = randomInput(setups[n % setups.length]);
      const base = scores(evaluateWellArchitectedIq(input));
      for (const qid of Object.keys(input.answers)) {
        const a = input.answers[qid];
        if (a.value === 'unknown') continue;
        const lv = Q.get(qid)!.type === 'rating' ? (a.value as number) : (Q.get(qid) as any).options.find((o: any) => o.id === a.value).maturity;
        if (lv >= 4) continue;
        const better = scores(evaluateWellArchitectedIq({ ...input, answers: { ...input.answers, [qid]: at(qid, lv + 1) } }));
        better.forEach((s, i) => expect(s, `${qid} ${i}`).toBeGreaterThanOrEqual(base[i]));
      }
    }
  });

  it('Unknown or blank never scores higher than any real answer', () => {
    for (let n = 0; n < 20; n++) {
      const input = randomInput(setups[n % setups.length]);
      for (const qid of Object.keys(input.answers).slice(0, 12)) {
        const real = scores(evaluateWellArchitectedIq({ ...input, answers: { ...input.answers, [qid]: at(qid, 0) } }));
        const unknown = scores(evaluateWellArchitectedIq({ ...input, answers: { ...input.answers, [qid]: { value: 'unknown' } } }));
        const blankAnswers = { ...input.answers }; delete blankAnswers[qid];
        const blank = scores(evaluateWellArchitectedIq({ ...input, answers: blankAnswers }));
        real.forEach((s, i) => { expect(unknown[i]).toBeLessThanOrEqual(s); expect(blank[i]).toBeLessThanOrEqual(s); });
      }
    }
  });

  it('Not applicable never raises a pillar above the weighted mean of its other scored controls', () => {
    const naQs = catalogue.questions.filter(q => q.notApplicable);
    for (let n = 0; n < 20; n++) {
      const input = randomInput(ESTATE);
      for (const q of naQs) {
        if (!(q.id in input.answers) && !questionPlan(ESTATE).questions.includes(q)) continue;
        const res = evaluateWellArchitectedIq({ ...input, answers: { ...input.answers, [q.id]: { value: 'na', rationale: 'Does not apply here' } } });
        const pillar = catalogue.controls.find(c => c.id === q.control)!.pillar;
        const others = res.controls.filter(c => c.pillar === pillar && c.id !== q.control);
        const w = others.reduce((t, c) => t + c.weight, 0);
        const mean = others.reduce((t, c) => t + c.weight * (c.byCloud.aws!.scoredLevel ?? 0), 0) / w;
        const p = res.pillars.find(x => x.id === pillar)!;
        if (p.score !== null) expect(p.score).toBeLessThanOrEqual(Math.round(mean * 10) / 10 + 1e-9);
      }
    }
  });

  it('executive questions are valid in a workshop request, and both modes score an answer the same way', () => {
    for (const scope of ['estate', 'workload'] as const) {
      const exec = build({ mode: 'executive', scope, clouds: ['aws'], aiUse: 'production' }, (qid, i) => at(qid, i % 5));
      const work: WaiqInput = { ...exec, setup: { ...exec.setup, mode: 'workshop' } };
      const p = parseWellArchitectedIqInput(work);
      expect(p.ok ? [] : p.errors).toEqual([]);
      const re = evaluateWellArchitectedIq(exec), rw = evaluateWellArchitectedIq(work);
      for (const c of re.controls) expect(rw.controls.find(x => x.id === c.id)!.byCloud.aws!.scoredLevel).toBe(c.byCloud.aws!.scoredLevel);
    }
  });

  it('every control is reachable: some answer moves its pillar score', () => {
    for (const scope of ['estate', 'workload'] as const) {
      const setup: WaiqSetup = { mode: 'workshop', scope, clouds: ['aws'], aiUse: 'production' };
      const base = build(setup, qid => at(qid, 3));
      for (const q of questionPlan(setup).questions) {
        const pillar = catalogue.controls.find(c => c.id === q.control)!.pillar;
        const get = (lv: number) => evaluateWellArchitectedIq({ ...base, answers: { ...base.answers, [q.id]: at(q.id, lv) } }).pillars.find(p => p.id === pillar)!.score!;
        expect(get(4), q.id).toBeGreaterThan(get(1));
      }
    }
    const all = new Set([...questionPlan({ mode: 'workshop', scope: 'estate', aiUse: 'production' }).asked, ...questionPlan({ mode: 'workshop', scope: 'workload', aiUse: 'production' }).asked].map(c => c.id));
    expect(all.size).toBe(catalogue.controls.length);
  });
});

/* -------------------------------- contract -------------------------------- */

describe('Well-Architected IQ contract', () => {
  const ok = SCENARIOS['WS1 single-cloud AWS estate, workshop, mixed answers'];
  const errs = (input: any) => { const p = parseWellArchitectedIqInput(input); return p.ok ? [] : p.errors; };
  const withAnswer = (qid: string, a: any, setup: any = ok.setup) => ({ ...ok, setup, answers: { [qid]: a } });

  it('rejects each kind of bad request, and reports every problem at once', () => {
    const cases: Array<[any, RegExp]> = [
      [withAnswer('XYZ-01-Q1', { value: 'o1' }), /unknown question/],
      [withAnswer('OPS-06-Q1', { value: 'o1' }), /not in estate scope/],
      [withAnswer('REL-12-Q1', { value: 2, rationale: 'xyz' }, { ...ok.setup, mode: 'executive' }), /not asked in executive mode/],
      [withAnswer('AIR-01-Q1', { value: 'o1' }, { ...ok.setup, aiUse: 'none' }), /not assessed when aiUse is none/],
      [withAnswer('AIR-05-Q1', { value: 'o1' }, { ...ok.setup, aiUse: 'pilots' }), /advice only/],
      [withAnswer('REL-01-Q1', { value: 'o9' }), /expected one of o0/],
      [withAnswer('REL-12-Q1', { value: 5, rationale: 'Too high' }), /level from 0 to 4/],
      [withAnswer('REL-12-Q1', { value: 2 }), /a rating needs a rationale/],
      [withAnswer('REL-01-Q1', { value: 'na', rationale: 'Not relevant' }), /Not applicable is not allowed/],
      [withAnswer('COST-03-Q1', { value: 'na' }), /Not applicable needs a rationale/],
      [withAnswer('REL-01-Q1', { value: 'o1', byCloud: { gcp: { value: 'o2' } } }), /cloud not in scope/],
      [withAnswer('REL-01-Q1', { value: 'o1', evidence: 'automated' }), /automated evidence/],
      [withAnswer('REL-01-Q1', { value: 'o1', evidence: 'document' }), /needs a reference/],
      [withAnswer('REL-01-Q1', { value: 'o1', colour: 'blue' }), /unknown field/],
      [withAnswer('REL-04-Q1', { value: 'o3', followUps: { 'REL-04-F1': 'f1' } }), /not offered/],
      [withAnswer('COST-01-Q1', { value: 'o1', followUps: { 'COST-01-F2': 'f1' } }), /not offered/],
      [{ ...ok, setup: { ...ok.setup, clouds: ['aws', 'aws'] } }, /without repeats/],
      [{ ...ok, setup: { ...ok.setup, clouds: ['aws', 'azure'], cloudShares: { aws: 0.5, azure: 0.4 } } }, /sum to 1/],
      [{ ...ok, setup: { ...ok.setup, industry: 'casinos' } }, /setup.industry/],
      [{ ...ok, assessedOn: 'yesterday' }, /assessedOn/],
      [{ ...ok, extra: 1 }, /request.extra: unknown field/]
    ];
    for (const [input, re] of cases) expect(errs(input).join(' | '), String(re)).toMatch(re);
    const many = errs({ ...ok, answers: { 'REL-01-Q1': { value: 'o9' }, 'REL-12-Q1': { value: 2 } } });
    expect(many.length).toBe(2);
  });

  it('rejects oversized payloads before reading them', () => {
    expect(errs({ ...ok, answers: { 'REL-12-Q1': { value: 2, rationale: 'x'.repeat(300_000) } } })[0]).toMatch(/larger than/);
  });

  it('accepts offered follow-ups, Not applicable where allowed and a per-cloud answer', () => {
    const setup = { ...ok.setup, clouds: ['aws', 'azure'] };
    expect(errs({ ...ok, setup, answers: {
      'REL-04-Q1': { value: 'o2', followUps: { 'REL-04-F1': 'f2' } },
      'COST-01-Q1': { value: 'o1', followUps: { 'COST-01-F1': 'f2', 'COST-01-F2': 'f1' } },
      'COST-03-Q1': { value: 'na', rationale: 'All-serverless estate with no steady usage.' },
      'SEC-02-Q1': { value: 'o3', evidence: 'document', document: 'IAM standard v2', byCloud: { azure: { value: 'unknown' } } }
    } })).toEqual([]);
  });
});

/* ------------------------------- page asset ------------------------------- */

describe('Well-Architected IQ page question file', () => {
  const file = join(__dirname, '..', '..', '..', 'Accelerators', 'assets', 'well-architected-iq', 'questions.json');

  it('is up to date with the catalogue (npm run build:well-architected-iq-questions)', async () => {
    const { pageSchema } = await import('../src/accelerators/well-architected-iq/page-schema');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(JSON.parse(JSON.stringify(pageSchema())));
  });

  it('carries no scoring data', () => {
    const text = readFileSync(file, 'utf8');
    for (const k of ['weight', 'maturity', 'applicability', 'scored', 'target', 'claims']) expect(text, k).not.toContain(`"${k}"`);
  });

  it('lists, per mode and scope, exactly the questions the contract accepts', async () => {
    const asset = JSON.parse(readFileSync(file, 'utf8'));
    for (const [key, byAi] of Object.entries<any>(asset.plans)) {
      const [mode, scope] = key.split('/');
      for (const [aiUse, ids] of Object.entries<string[]>(byAi)) {
        const answers = Object.fromEntries(ids.map(id => [id, { value: 'unknown' }]));
        const p = parseWellArchitectedIqInput({ setup: { mode, scope, clouds: ['aws'], aiUse }, answers, assessedOn: DATE });
        expect(p.ok ? [] : p.errors, `${key} ${aiUse}`).toEqual([]);
        expect(ids.length).toBe(questionPlan({ mode: mode as any, scope: scope as any, aiUse: aiUse as any }).questions.length);
      }
    }
  });
});

describe('Well-Architected IQ weakest-link cap', () => {
  it('reports whether the cap lowered the score', () => {
    const lowMean = evaluateWellArchitectedIq(SCENARIOS['WS1 single-cloud AWS estate, workshop, mixed answers']).pillars.find(p => p.id === 'REL')!;
    expect(lowMean.cap!.binds).toBe(false);
    const input = build(ESTATE, qid => at(qid, 4));
    input.answers['SEC-02-Q1'] = { value: 'unknown' };
    const sec = evaluateWellArchitectedIq(input).pillars.find(p => p.id === 'SEC')!;
    expect(sec.score).toBe(2);
    expect(sec.cap).toMatchObject({ value: 2, binds: true, by: [{ control: 'SEC-02', clouds: ['aws'] }] });
  });
});
