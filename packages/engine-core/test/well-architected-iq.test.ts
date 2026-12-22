/**
 * Well-Architected IQ engine (W2): the reference scenarios (golden outputs), the invariants and the contract.
 * Design: docs/well-architected-iq/W2-DESIGN.md; calibration: docs/well-architected-iq/W2-CALIBRATION.md (K1-K12).
 * WS1-WS9 are the W2 design scenarios; WS10-WS19 were added in the calibration from the practice leads' proposals, and
 * WS20-WS24 in the scenario review (docs/well-architected-iq/W2-SCENARIO-REVIEW.md, V1-V21).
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
    qid === 'REL-01-Q1' ? at(qid, 1) : qid === 'REL-04-Q1' || qid === 'REL-11-Q1' ? at(qid, 4) : at(qid, 3)),
  'WS10 realistic mid-maturity estate, one cloud': build(ESTATE, (qid, i) =>
    i % 17 === 8 ? { value: 'unknown' } : at(qid, [3, 2, 3, 2, 3, 1, 2, 3, 2][i % 9], i % 3 === 0 ? 'document' : 'stated')),
  'WS11 critical gap in the minority cloud (AWS 90, Azure 10)': (() => {
    const i = build({ ...ESTATE, clouds: ['aws', 'azure'], cloudShares: { aws: 0.9, azure: 0.1 } }, qid => at(qid, 4, 'document'));
    i.answers['SEC-02-Q1'] = { ...at('SEC-02-Q1', 4, 'document'), byCloud: { azure: at('SEC-02-Q1', 0) } };
    return i;
  })(),
  'WS12 one critical security gap, everything else strong': build(ESTATE, qid => (qid === 'SEC-02-Q1' ? at(qid, 1) : at(qid, 4, 'document'))),
  'WS13 hidden operations gap: no incident process': build(ESTATE, qid => (qid === 'OPS-04-Q1' ? at(qid, 0) : at(qid, 3))),
  'WS14 regulated executive review, two stacked security gaps': build(
    { mode: 'executive', scope: 'estate', clouds: ['aws'], aiUse: 'pilots', industry: 'bfsi', regions: ['eu', 'uk'] },
    (qid, i) => (qid === 'SEC-02-Q1' ? at(qid, 0) : qid === 'SEC-07-Q1' ? { value: 'unknown' } : at(qid, [3, 2][i % 2], i % 2 ? 'stated' : 'document'))),
  'WS15 untested recovery: restores and DR at level 1, the rest strong with documents': build(ESTATE, qid =>
    (qid === 'REL-03-Q1' || qid === 'REL-04-Q1' ? at(qid, 1) : at(qid, 4, 'document'))),
  'WS16 crawl FinOps estate split 90/10': build(
    { ...ESTATE, clouds: ['aws', 'azure'], cloudShares: { aws: 0.9, azure: 0.1 } },
    qid => qid.startsWith('COST-') || qid.startsWith('SUS-')
      ? (qid === 'COST-03-Q1' ? { ...at(qid, 1), byCloud: { azure: at(qid, 0) } } : at(qid, 1))
      : at(qid, 2)),
  'WS17 executive GCC bank, sustainability region fixed by regulation': build(
    { mode: 'executive', scope: 'estate', clouds: ['aws'], aiUse: 'pilots', industry: 'bfsi', regions: ['sa'] },
    qid => (qid === 'SUS-01-Q1' ? { value: 'na', rationale: 'Region fixed by Saudi data residency rules for the bank.' } : at(qid, 3))),
  'WS18 AI in production without an AI inventory or governance': build(ESTATE, qid => (qid === 'AIR-03-Q1' || qid === 'AIR-07-Q1' ? at(qid, 0) : at(qid, 3))),
  'WS19 the client cannot say whether AI is in use': build({ ...ESTATE, aiUse: 'unknown' }, qid => (qid.startsWith('AIR-') ? { value: 'unknown' } : at(qid, 3))),
  'WS20 secrets in code, everything else strong': build(ESTATE, qid => (qid === 'SEC-04-Q1' ? at(qid, 0, 'document') : at(qid, 4, 'document'))),
  'WS21 cost allocation not measured on the minority cloud (AWS 90, Azure 10)': (() => {
    const i = build({ ...ESTATE, clouds: ['aws', 'azure'], cloudShares: { aws: 0.9, azure: 0.1 } }, qid => at(qid, 4, 'document'));
    i.answers['COST-01-Q1'] = { ...at('COST-01-Q1', 4, 'document'), byCloud: { azure: at('COST-01-Q1', 0) } };
    return i;
  })(),
  'WS22 estate recovery objectives partly agreed, DR and strategy at the top': build(ESTATE, qid =>
    (qid === 'REL-01-Q1' ? at(qid, 2) : at(qid, 4))),
  'WS23 recovery relies on the failed region, the rest strong with documents': build(ESTATE, qid =>
    (qid === 'REL-12-Q1' ? at(qid, 0) : at(qid, 4, 'document'))),
  'WS24 crawl FinOps mix, no cost allocation (AWS 90, Azure 10)': build(
    { ...ESTATE, clouds: ['aws', 'azure'], cloudShares: { aws: 0.9, azure: 0.1 } },
    qid => (({
      'COST-01-Q1': at(qid, 0), 'COST-02-Q1': at(qid, 1), 'COST-03-Q1': { ...at(qid, 2), byCloud: { azure: at(qid, 0) } }, 'COST-04-Q1': at(qid, 1),
      'COST-05-Q1': at(qid, 0), 'COST-06-Q1': at(qid, 1), 'COST-07-Q1': at(qid, 3), 'COST-08-Q1': at(qid, 1), 'COST-09-Q1': at(qid, 1),
      'SUS-01-Q1': at(qid, 0), 'SUS-02-Q1': at(qid, 1), 'SUS-03-Q1': at(qid, 1), 'SUS-04-Q1': at(qid, 0), 'SUS-05-Q1': at(qid, 0), 'AIR-08-Q1': at(qid, 0)
    } as Record<string, Answer>)[qid] ?? at(qid, 2)))
};

/** What the golden file keeps: the numbers and lists a CIO sees, not every field. */
function goldenView(r: WaiqResult) {
  return {
    mode: r.mode, scope: r.scope, clouds: r.clouds, cloudShares: r.cloudShares, aiUse: r.aiUse,
    overall: r.overall,
    aiReadiness: r.aiReadiness,
    pillars: r.pillars.map(p => ({
      id: p.id, assessed: p.assessed, rated: p.rated, score: p.score,
      confidence: p.confidence && `${p.confidence.value} ${p.confidence.band}`,
      cap: p.cap && `${p.cap.value} ${p.cap.binds ? 'held' : 'not binding'} by ${p.cap.by.map(b => b.control).join(',')}${p.cap.clouds ? ` (per cloud: ${p.cap.clouds.map(c => `${c.cloud} ${c.value}${c.binds ? ' held' : ''}`).join(', ')})` : ''}`, weakestCloud: p.weakestCloud,
      belowTarget: p.belowTarget, selfReported: p.selfReported, coverageShare: p.coverageShare,
      byCloud: Object.fromEntries(Object.entries(p.byCloud).map(([c, x]) => [c, x!.score]))
    })),
    findings: r.findings.map(f => `${f.severity} ${f.priority} ${f.control} [${f.clouds.join(',')}] ${f.answer}${f.answer === 'level' ? ' ' + f.level : ''}${f.appliedRules.length ? ' capped' : ''}${f.alsoCovers.length ? ' +' + f.alsoCovers.join(',') : ''}${f.spendShare !== null ? ` (${Math.round(f.spendShare * 100)}% of spend)` : ''}`),
    toComplete: r.toComplete.map(t => `${t.control} [${t.clouds.join(',')}]`),
    worksWell: r.worksWell.map(w => `${w.control} [${w.clouds.join(',')}] ${w.level} ${w.evidence}`),
    reportedNotEvidenced: r.reportedNotEvidenced.map(w => `${w.control} [${w.clouds.join(',')}] ${w.level}${w.note ? ' designed, not yet proven' : ''}`),
    advice: r.advice.map(a => a.control),
    readyForClient: r.readyForClient,
    // The text, not only the id, so a change to wording counsel approved shows in the diff (V8).
    notices: r.notices.map(n => `${n.id}: ${n.text}`),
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

  it('WS1 contains the worked example: reliability 1.5 with Low confidence 0.47 (REL-01 at level 2 now limits DR in an estate review)', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS1 single-cloud AWS estate, workshop, mixed answers']);
    const rel = r.pillars.find(p => p.id === 'REL')!;
    expect(rel.score).toBe(1.5);
    expect(rel.confidence).toEqual({ value: 0.47, band: 'Low', lowBecause: ['REL-04'] });
    // Untested restores (REL-03 at level 1) and an Unknown DR test both hold reliability at 2.0 (K4).
    expect(rel.cap!.by.map(b => b.control)).toEqual(['REL-03', 'REL-04']);
    expect(r.controls.find(c => c.id === 'REL-11')!.byCloud.aws!.appliedRules[0]).toMatchObject({ rule: 'REL-01-objectives', from: 3, to: 2 });
  });

  it('WS2 scores each cloud, combines by the shares and names Azure as the weakest cloud', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS2 AWS and Azure estate, Azure weaker']);
    expect(r.cloudShares).toEqual({ aws: 0.6, azure: 0.4 });
    for (const p of r.pillars.filter(x => x.rated)) {
      expect(p.weakestCloud, p.id).toBe('azure');
      const aws = p.byCloud.aws!.score!, az = p.byCloud.azure!.score!;
      // Combined by the shares, then held at the lowest cap any cloud carries (K1).
      const expected = Math.min(0.6 * aws + 0.4 * az, p.cap?.value ?? 4);
      expect(Math.abs(p.score! - expected), p.id).toBeLessThanOrEqual(0.1);
      if (p.cap) expect(p.score!, p.id).toBeLessThanOrEqual(p.cap.value);
    }
    expect(r.pillars.find(p => p.id === 'REL')!.score).toBe(2);
    expect(r.findings.some(f => f.clouds.length === 1 && f.clouds[0] === 'azure')).toBe(true);
  });

  it('WS3 leaves AI readiness out of the overall score when no AI is in scope', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS3 workload review, no AI in scope']);
    expect(r.overall.ratedPillars).not.toContain('AIR');
    expect(r.aiReadiness).toMatchObject({ profile: 'none', assessed: false, rated: false, score: null });
    expect(r.coverage.pillarsNotAssessed[0].pillar).toBe('AIR');
    expect(r.controls.some(c => c.pillar === 'AIR')).toBe(false);
    expect(r.coverage.asked).toBe(57 - 8);
  });

  it('WS4 asks the 23 executive questions, lists the rest and records the overlay as not applied', () => {
    const input = SCENARIOS['WS4 executive mode, estate, GCC bank'];
    const r = evaluateWellArchitectedIq(input);
    expect(questionPlan({ mode: 'executive', scope: 'estate', aiUse: 'production' }).asked).toHaveLength(23);
    expect(r.notices.map(n => n.id)).toEqual(['not-a-compliance-verdict', 'overlays-not-applied', 'indicative']);
    expect(r.overall.indicative).toBe(true);
    expect(r.overall.coverageShare).toBeLessThan(0.5);
    expect(r.coverage.notInMode.length + r.coverage.asked + r.coverage.adviceOnly.length).toBe(64);
    expect(r.pillars.every(p => p.weakestCloud === null), 'equal clouds name no weakest cloud').toBe(true);
    expect(r.coverage.overlaysNotApplied).toEqual([{ kind: 'industry', value: 'bfsi' }, { kind: 'region', value: 'sa' }, { kind: 'region', value: 'ae' }]);
  });

  it('WS5 all Unknown: every pillar at 0 with Low confidence, and the headline reads insufficient information', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS5 every answer Unknown']);
    expect(r.overall.score).toBe(0);
    expect(r.overall).toMatchObject({ sufficient: false, missingShare: 1 });
    expect(r.notices.map(n => n.id)).toContain('insufficient-information');
    for (const p of r.pillars) { expect(p.score, p.id).toBe(0); expect(p.confidence!.band, p.id).toBe('Low'); }
    expect(r.worksWell).toEqual([]);
    expect(r.findings.every(f => f.answer === 'unknown' && f.gap === f.target)).toBe(true);
    // Critical only where the control caps its pillar (K5).
    expect(r.findings.filter(f => f.severity === 'Critical').every(f => f.capsPillar)).toBe(true);
  });

  it('WS6 all at the top with documents: 4.0 everywhere, High confidence, no findings', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS6 every answer at the top, with documents']);
    expect(r.overall.score).toBe(4);
    for (const p of r.pillars) { expect(p.score).toBe(4); expect(p.confidence).toEqual({ value: 0.8, band: 'High', lowBecause: [] }); }
    expect(r.findings).toEqual([]);
  });

  it('stated answers alone cannot reach High confidence, are labelled self-reported, and capping controls are not listed as working well', () => {
    const r = evaluateWellArchitectedIq(build(ESTATE, qid => at(qid, 4)));
    for (const p of r.pillars) { expect(p.confidence!.band).toBe('Medium'); expect(p.selfReported, p.id).toBe(true); }
    expect(r.worksWell.every(w => !r.controls.find(c => c.id === w.control)!.capsPillar)).toBe(true);
    expect(r.reportedNotEvidenced.map(w => w.control).sort()).toEqual(r.controls.filter(c => c.capsPillar).map(c => c.id).sort());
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

  it('WS9 the REL-01 rule caps REL-04 and REL-11 at level 2, says so, and lists them on the REL-01 finding (V13)', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS9 recovery objectives at level 1, DR and strategy at level 4']);
    for (const id of ['REL-04', 'REL-11']) {
      const c = r.controls.find(x => x.id === id)!.byCloud.aws!;
      expect(c.level).toBe(4);
      expect(c.scoredLevel).toBe(2);
      expect(c.appliedRules[0]).toMatchObject({ rule: 'REL-01-objectives', from: 4, to: 2, trigger: 'REL-01', confirmed: true, nextStep: expect.stringMatching(/REL-01/) });
      expect(r.findings.some(x => x.control === id)).toBe(false);
    }
    expect(r.findings.filter(f => f.pillar === 'REL').map(f => f.control)).toEqual(['REL-01']);
    expect(r.findings.find(f => f.control === 'REL-01')!.alsoCovers).toEqual(['REL-04', 'REL-11']);
  });
});

describe('Well-Architected IQ rules', () => {
  it('every rule constant cites claims that are in the register, unsourced and kept off client text', () => {
    const claims = new Map((register as any).claims.map((c: any) => [c.id, c]));
    const ids = [RULES.targetLevel, RULES.weakestLink, RULES.confidence, RULES.severity, RULES.rollup, ...RULES.dependencies, ...RULES.folds, ...RULES.unknownFolds].flatMap((x: any) => x.claimIds);
    expect(ids.length).toBeGreaterThanOrEqual(8);
    for (const id of ids) {
      const c: any = claims.get(id);
      expect(c, id).toBeTruthy();
      expect(c.accelerators).toContain('well-architected-iq');
      expect(c.clientVisible).toBe(false);
    }
  });

  it('a pillar is not rated when under half its weight or fewer than two controls can be scored', () => {
    const lv = (n: number): CloudControl => ({ answer: 'level', level: n, scoredLevel: n, evidence: 'stated', appliedRules: [], gap: 0 });
    const na: CloudControl = { answer: 'na', level: null, scoredLevel: null, evidence: null, appliedRules: [], gap: null };
    const controls = [{ id: 'A', weight: 2 as const }, { id: 'B', weight: 1 as const }, { id: 'C', weight: 1 as const }];
    expect(pillarCloud(controls, new Map([['A', na], ['B', lv(3)], ['C', na]])).rated).toBe(false);
    expect(pillarCloud(controls, new Map([['A', na], ['B', lv(3)], ['C', lv(1)]])).rated).toBe(true);
    const two = [{ id: 'A', weight: 3 as const }, { id: 'B', weight: 1 as const }];
    expect(pillarCloud(two, new Map([['A', lv(3)], ['B', na]]))).toMatchObject({ rated: false, why: expect.stringMatching(/^only one of its questions applies in this review/) });
  });

  it('AIR-08 is folded into the COST-01 finding while COST-01 is at level 1 or below, without changing its score', () => {
    const base = build(ESTATE, qid => at(qid, 3));
    base.answers['COST-01-Q1'] = at('COST-01-Q1', 1);
    base.answers['AIR-08-Q1'] = at('AIR-08-Q1', 1);
    const r = evaluateWellArchitectedIq(base);
    expect(r.findings.some(f => f.control === 'AIR-08')).toBe(false);
    // COST-02 and COST-07 are held at level 2 by the COST-01 rule, so they fold in as well (V13).
    expect(r.findings.find(f => f.control === 'COST-01')!.alsoCovers).toEqual(['COST-02', 'COST-07', 'AIR-08']);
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
    // The flag raises the finding one band, Medium to High (K5); the score does not change.
    expect(f.severity).toBe('High');
    expect(evaluateWellArchitectedIq({ ...base, answers: { ...base.answers, 'REL-04-Q1': { value: 'o2' } } }).findings.find(x => x.control === 'REL-04')!.severity).toBe('Medium');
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

  it('the client view carries no score anywhere when there is too little to score (V1); the consultant view keeps them', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS5 every answer Unknown']);
    expect(r.overall.score).toBe(0);
    const c = clientView(r);
    expect(c.overall).toMatchObject({ score: null, confidence: null, lowestPillars: null, belowTarget: [], capped: [], byCloud: { aws: null } });
    for (const p of c.pillars) {
      expect(p, p.id).toMatchObject({ score: null, confidence: null, cap: null });
      for (const x of Object.values(p.byCloud)) expect(x!.score, p.id).toBeNull();
    }
    expect(c.aiReadiness.score).toBeNull();
    expect(c.findings.length).toBe(r.findings.length);
    expect(c.notices.map(n => n.id)).toContain('insufficient-information');
    const ws6 = clientView(evaluateWellArchitectedIq(SCENARIOS['WS6 every answer at the top, with documents']));
    expect(ws6.overall.score).toBe(4);
    expect(ws6.pillars.every(p => p.score === 4)).toBe(true);
    expect(ws6.aiReadiness.score).toBe(4);
  });

  it('V2: AI readiness has its own sufficiency test, and the client view withholds only its score when that fails', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS19 the client cannot say whether AI is in use']);
    expect(r.overall).toMatchObject({ sufficient: true, missingShare: 0 });
    expect(r.aiReadiness).toMatchObject({ sufficient: false, missingShare: 1 });
    expect(r.notices.find(n => n.id === 'ai-readiness-insufficient')!.text).toMatch(/cannot say whether AI is in use/);
    const c = clientView(r);
    expect(c.overall.score).toBe(3);
    expect(c.aiReadiness.score).toBeNull();
    expect(c.pillars.find(p => p.id === 'AIR')!.score).toBeNull();
    expect(c.pillars.find(p => p.id === 'SEC')!.score).toBe(3);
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

/* ------------------------- calibration (K1-K12) ------------------------- */

describe('Well-Architected IQ calibration decisions', () => {
  const strong = () => build(ESTATE, qid => at(qid, 4, 'document'));
  const pillar = (r: WaiqResult, id: string) => r.pillars.find(p => p.id === id)!;

  it('K1: a cap in one cloud holds the combined pillar, whatever that cloud\'s share', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS11 critical gap in the minority cloud (AWS 90, Azure 10)']);
    const sec = pillar(r, 'SEC');
    expect(sec.byCloud.aws!.score).toBe(4);
    expect(sec.score).toBe(2);
    expect(sec.cap).toMatchObject({ value: 2, binds: true, by: [{ control: 'SEC-02', clouds: ['azure'] }] });
    expect(r.overall.capped).toEqual([{ pillar: 'SEC', value: 2, by: [{ control: 'SEC-02', clouds: ['azure'], notConfirmed: false }], combined: 'lowest' }]);
  });

  it('K2: blank answers raise no finding, are listed to complete, still score 0 and block the client view', () => {
    const input = strong();
    delete input.answers['SEC-02-Q1'];
    const r = evaluateWellArchitectedIq(input);
    expect(r.findings.some(f => f.control === 'SEC-02')).toBe(false);
    expect(r.toComplete).toEqual([{ control: 'SEC-02', pillar: 'SEC', title: expect.any(String), question: 'SEC-02-Q1', clouds: ['aws'] }]);
    expect(pillar(r, 'SEC').score).toBe(2);
    expect(r.readyForClient).toBe(false);
    expect(r.clientBlockers[0]).toMatch(/1 asked question is not answered/);
    expect(evaluateWellArchitectedIq(strong()).readyForClient).toBe(true);
  });

  it('K3: controls flagged capsPillar cap pillars that have no weight-3 control (OPS, COST, AIR)', () => {
    expect(pillar(evaluateWellArchitectedIq(SCENARIOS['WS13 hidden operations gap: no incident process']), 'OPS')).toMatchObject({ score: 2, cap: { value: 2, binds: true } });
    const ai = evaluateWellArchitectedIq(SCENARIOS['WS18 AI in production without an AI inventory or governance']);
    expect(pillar(ai, 'AIR').score).toBeLessThanOrEqual(1.5);
    const cost = strong(); cost.answers['COST-01-Q1'] = { value: 'unknown' };
    expect(pillar(evaluateWellArchitectedIq(cost), 'COST').score).toBe(2);
    const perf = strong(); perf.answers['PERF-01-Q1'] = at('PERF-01-Q1', 0);
    expect(pillar(evaluateWellArchitectedIq(perf), 'PERF').cap).toBeNull();
  });

  it('K4: level 1 caps at 2.5; untested restores, DR or strategy at 2.0; two gaps at level 0 stack to 1.5', () => {
    expect(pillar(evaluateWellArchitectedIq(SCENARIOS['WS12 one critical security gap, everything else strong']), 'SEC').score).toBe(2.5);
    for (const q of ['REL-03-Q1', 'REL-04-Q1', 'REL-11-Q1']) {
      const i = strong(); i.answers[q] = at(q, 1);
      expect(pillar(evaluateWellArchitectedIq(i), 'REL').score, q).toBe(2);
    }
    const two = strong(); two.answers['SEC-02-Q1'] = at('SEC-02-Q1', 0); two.answers['SEC-07-Q1'] = { value: 'unknown' };
    expect(pillar(evaluateWellArchitectedIq(two), 'SEC')).toMatchObject({ score: 1.5, cap: { value: 1.5, by: [{ control: 'SEC-02' }, { control: 'SEC-07' }] } });
  });

  it('K5: Critical only for capping controls; a weight-2 control at 0 that does not cap is High', () => {
    const i = strong(); i.answers['AUTO-01-Q1'] = at('AUTO-01-Q1', 0);
    const f = evaluateWellArchitectedIq(i).findings.find(x => x.control === 'AUTO-01')!;
    expect(f).toMatchObject({ weight: 2, priority: 6, capsPillar: false, severity: 'High' });
    for (const name of Object.keys(SCENARIOS)) {
      for (const g of evaluateWellArchitectedIq(SCENARIOS[name]).findings.filter(x => x.severity === 'Critical')) expect(g.capsPillar, `${name} ${g.control}`).toBe(true);
    }
  });

  it('K6: Medium confidence from 0.4; executive mode never High; an untested design counts a document as 0.5', () => {
    const exec = evaluateWellArchitectedIq(build({ ...ESTATE, mode: 'executive' }, qid => at(qid, 4, 'document')));
    expect(exec.overall.confidence).toMatchObject({ value: 0.8, band: 'Medium' });
    for (const p of exec.pillars) expect(p.confidence!.band, p.id).toBe('Medium');
    const stated = build(ESTATE, qid => at(qid, 4));
    stated.answers['AUTO-08-Q1'] = { value: 'unknown' };
    expect(pillar(evaluateWellArchitectedIq(stated), 'AUTO').confidence!.band).toBe('Medium');
    const r = evaluateWellArchitectedIq(SCENARIOS['WS15 untested recovery: restores and DR at level 1, the rest strong with documents']);
    expect(r.controls.find(c => c.id === 'REL-11')!.byCloud.aws!.evidenceDiscount).toMatch(/not been tested/);
    expect(r.worksWell.some(w => w.control === 'REL-11' || w.control === 'REL-12')).toBe(false);
  });

  it('K7: the overall score is core posture without AI readiness, which is reported on its own; guards sit beside it', () => {
    const base = build(ESTATE, qid => at(qid, 3));
    const prod = evaluateWellArchitectedIq(base);
    const none = evaluateWellArchitectedIq({ ...base, setup: { ...ESTATE, aiUse: 'none' }, answers: Object.fromEntries(Object.entries(base.answers).filter(([q]) => !q.startsWith('AIR-'))) });
    expect(prod.overall.score).toBe(none.overall.score);
    expect(prod.overall.ratedPillars).toEqual(['OPS', 'SEC', 'REL', 'PERF', 'COST', 'SUS', 'AUTO']);
    expect(prod.aiReadiness).toMatchObject({ profile: 'production', rated: true, score: 3 });
    const r = evaluateWellArchitectedIq(SCENARIOS['WS2 AWS and Azure estate, Azure weaker']);
    expect(r.overall.lowestPillars).toBeTruthy();
    expect(Object.keys(r.overall.byCloud)).toEqual(['aws', 'azure']);
    expect(r.overall.byCloud.azure!).toBeLessThan(r.overall.byCloud.aws!);
  });

  it('K8: a capping control at target works well only with document or cloud evidence', () => {
    const i = strong(); i.answers['SEC-02-Q1'] = at('SEC-02-Q1', 4);
    const r = evaluateWellArchitectedIq(i);
    expect(r.worksWell.some(w => w.control === 'SEC-02')).toBe(false);
    expect(r.reportedNotEvidenced.map(w => w.control)).toEqual(['SEC-02']);
  });

  it('K9: the new rules between controls', () => {
    const rel12 = strong(); rel12.answers['REL-12-Q1'] = at('REL-12-Q1', 0);
    expect(evaluateWellArchitectedIq(rel12).controls.find(c => c.id === 'REL-11')!.byCloud.aws!).toMatchObject({ level: 4, scoredLevel: 2 });
    const cost = strong(); cost.answers['COST-01-Q1'] = at('COST-01-Q1', 1);
    const rc = evaluateWellArchitectedIq(cost);
    for (const id of ['COST-02', 'COST-07']) expect(rc.controls.find(c => c.id === id)!.byCloud.aws!.scoredLevel, id).toBe(2);
    const w = build({ ...ESTATE, scope: 'workload' }, qid => (qid === 'REL-01-Q1' ? at(qid, 2) : at(qid, 4)));
    expect(evaluateWellArchitectedIq(w).controls.find(c => c.id === 'REL-04')!.byCloud.aws!.scoredLevel).toBe(4);
    const ai = evaluateWellArchitectedIq(SCENARIOS['WS19 the client cannot say whether AI is in use']);
    const air = ai.findings.filter(f => f.pillar === 'AIR');
    expect(air).toHaveLength(1);
    expect(air[0].control).toBe('AIR-07');
    expect(air[0].alsoCovers.length).toBe(ai.controls.filter(c => c.pillar === 'AIR').length - 1);
    const known = build({ ...ESTATE, aiUse: 'unknown' }, qid => at(qid, 3));
    expect(evaluateWellArchitectedIq(known).controls.find(c => c.id === 'AIR-07')!.byCloud.aws!.scoredLevel).toBe(1);
  });

  it('K10: AUTO-07 targets level 2, and the AUTO-08 "not used, not checked" option scores level 1', () => {
    const i = build(ESTATE, qid => at(qid, 3));
    i.answers['AUTO-07-Q1'] = at('AUTO-07-Q1', 2);
    i.answers['AUTO-08-Q1'] = { value: 'o5' };
    const r = evaluateWellArchitectedIq(i);
    expect(r.findings.some(f => f.control === 'AUTO-07')).toBe(false);
    expect(r.controls.find(c => c.id === 'AUTO-07')!.target).toBe(2);
    expect(r.controls.find(c => c.id === 'AUTO-08')!.byCloud.aws!.scoredLevel).toBe(1);
  });

  it('K11: findings break ties by weight, confirmed gaps before Unknowns, then catalogue order; the weakest cloud needs a visible difference', () => {
    const i = strong();
    i.answers['SEC-07-Q1'] = { value: 'unknown' };
    i.answers['REL-03-Q1'] = at('REL-03-Q1', 0);
    const f = evaluateWellArchitectedIq(i).findings.slice(0, 2).map(x => x.control);
    expect(f).toEqual(['REL-03', 'SEC-07']);
    const near = build({ ...ESTATE, clouds: ['aws', 'azure'] }, qid => at(qid, 3));
    near.answers['OPS-03-Q1'] = { ...at('OPS-03-Q1', 3), byCloud: { azure: at('OPS-03-Q1', 2) } };
    const ops = pillar(evaluateWellArchitectedIq(near), 'OPS');
    if (ops.byCloud.aws!.score === ops.byCloud.azure!.score) expect(ops.weakestCloud).toBeNull();
    else expect(ops.weakestCloud).toBe('azure');
  });

  it('K11: every result says it is not a compliance verdict, and overlays are flagged as not applied', () => {
    for (const name of Object.keys(SCENARIOS)) {
      const r = evaluateWellArchitectedIq(SCENARIOS[name]);
      expect(r.notices[0], name).toMatchObject({ id: 'not-a-compliance-verdict', text: expect.stringMatching(/not a compliance verdict.*Sovereign IQ/) });
      expect(r.notices.some(n => n.id === 'overlays-not-applied'), name).toBe(r.coverage.overlaysNotApplied.length > 0);
      expect(JSON.stringify(r.notices), name).not.toMatch(/\bcompliant\b/i);
    }
  });

  it('K10: Not applicable on AI readiness is per cloud only', () => {
    const two = { ...ESTATE, clouds: ['aws', 'azure'] as WaiqSetup['clouds'] };
    const ok = (a: any, setup: WaiqSetup = two) => { const p = parseWellArchitectedIqInput({ setup, answers: { 'AIR-01-Q1': a }, assessedOn: DATE }); return p.ok ? [] : p.errors; };
    expect(ok({ value: 'o2', byCloud: { aws: { value: 'na', rationale: 'No AI workloads on AWS.' } } })).toEqual([]);
    expect(ok({ value: 'na', rationale: 'No AI anywhere.' }).join()).toMatch(/given per cloud/);
    expect(ok({ value: 'o2', byCloud: { aws: { value: 'na', rationale: 'None here.' }, azure: { value: 'na', rationale: 'None here.' } } }).join()).toMatch(/cannot cover every cloud/);
    expect(ok({ value: 'o2', byCloud: { aws: { value: 'na', rationale: 'None here.' } } }, ESTATE).join()).toMatch(/cannot cover every cloud/);
  });
});

/* ------------------------ scenario review (V1-V21) ------------------------ */

describe('Well-Architected IQ scenario review decisions', () => {
  const strong = () => build(ESTATE, qid => at(qid, 4, 'document'));
  const pillar = (r: WaiqResult, id: string) => r.pillars.find(p => p.id === id)!;
  const all = () => Object.entries(SCENARIOS).map(([name, input]) => [name, evaluateWellArchitectedIq(input)] as const);

  it('V2: the AI setting cannot change core posture or its sufficiency', () => {
    const base = build(ESTATE, (qid, i) => (i % 2 ? { value: 'unknown' } : at(qid, 3)));
    const core = Object.fromEntries(Object.entries(base.answers).filter(([q]) => !q.startsWith('AIR-')));
    const results = (['none', 'pilots', 'production', 'unknown'] as const).map(aiUse =>
      evaluateWellArchitectedIq({ ...base, setup: { ...ESTATE, aiUse }, answers: aiUse === 'none' ? core : { ...core, ...Object.fromEntries(questionPlan({ ...ESTATE, aiUse }).questions.filter(q => q.id.startsWith('AIR-')).map(q => [q.id, { value: 'unknown' }])) } }).overall);
    for (const o of results) expect({ score: o.score, sufficient: o.sufficient, missingShare: o.missingShare }).toEqual({ score: results[0].score, sufficient: results[0].sufficient, missingShare: results[0].missingShare });
  });

  it('V3: no result text carries an internal review or decision code', () => {
    const code = /\b(CAL|SCN)-[A-Z]{3}-\d+|\b(STL|CML|RES|FIN|SCL)-\d+|\b[KDV]\d{1,2}\b/;
    for (const [name, r] of all()) {
      const { coverage, ...rest } = r;   // coverage.heuristics lists claim ids, which are not review codes
      expect(JSON.stringify(rest), name).not.toMatch(code);
    }
    const ws19 = evaluateWellArchitectedIq(SCENARIOS['WS19 the client cannot say whether AI is in use']);
    expect(ws19.findings[0].nextStep).toMatch(/^Establish which AI services and tools are in use/);
    expect(ws19.findings[0].today).not.toMatch(/scores are not changed/);
  });

  it('V4: a rule set off by an Unknown answer is worded neutrally, and the cap marks it not confirmed', () => {
    const i = strong(); i.answers['REL-12-Q1'] = { value: 'unknown' };
    const r = evaluateWellArchitectedIq(i);
    const rule = r.controls.find(c => c.id === 'REL-11')!.byCloud.aws!.appliedRules[0];
    expect(rule).toMatchObject({ rule: 'REL-12-recovery-independence', trigger: 'REL-12', confirmed: false });
    expect(rule.reason).toMatch(/not confirmed/);
    expect(rule.reason).not.toMatch(/^Recovery relies/);
    const j = strong(); j.answers['REL-04-Q1'] = { value: 'unknown' };
    const rj = evaluateWellArchitectedIq(j);
    expect(rj.findings.find(f => f.control === 'REL-04')!.nextStep).toMatch(/untested until a dated test record/);
    expect(pillar(rj, 'REL').cap!.by).toEqual([{ control: 'REL-04', clouds: ['aws'], notConfirmed: true }]);
  });

  it('V5: secrets in code or open management ports hold Security down and are Critical', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS20 secrets in code, everything else strong']);
    expect(pillar(r, 'SEC')).toMatchObject({ score: 2, cap: { value: 2, binds: true } });
    expect(r.overall.score).toBe(3.7);
    expect(r.findings[0]).toMatchObject({ control: 'SEC-04', severity: 'Critical', capsPillar: true });
    const i = strong(); i.answers['SEC-05-Q1'] = at('SEC-05-Q1', 1, 'document');
    expect(pillar(evaluateWellArchitectedIq(i), 'SEC').score).toBe(2.5);
  });

  it('V6: COST weights capped cloud scores by spend share; the risk pillars keep the lowest cap', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS21 cost allocation not measured on the minority cloud (AWS 90, Azure 10)']);
    const cost = pillar(r, 'COST');
    expect(cost).toMatchObject({ score: 3.8, cap: { value: 2, binds: false, combined: 'share', by: [{ control: 'COST-01', clouds: ['azure'] }] } });
    // R2: each capped cloud is reported with its own cap; the pillar is not held at 2.0.
    expect(cost.cap!.clouds).toEqual([{ cloud: 'azure', value: 2, by: ['COST-01'], notConfirmed: [], binds: true }]);
    expect(r.overall.capped).toEqual([expect.objectContaining({ pillar: 'COST', combined: 'share', clouds: [expect.objectContaining({ cloud: 'azure', value: 2 })] })]);
    expect(cost.byCloud).toMatchObject({ aws: { score: 4 }, azure: { score: 2 } });
    expect(pillar(evaluateWellArchitectedIq(SCENARIOS['WS11 critical gap in the minority cloud (AWS 90, Azure 10)']), 'SEC')).toMatchObject({ score: 2, cap: { combined: 'lowest' } });
  });

  it('V7: findings carry their share of spend when shares are given for more than one cloud', () => {
    const ws16 = evaluateWellArchitectedIq(SCENARIOS['WS16 crawl FinOps estate split 90/10']);
    expect(ws16.findings.find(f => f.control === 'COST-03' && f.clouds[0] === 'azure')!.spendShare).toBe(0.1);
    expect(evaluateWellArchitectedIq(SCENARIOS['WS1 single-cloud AWS estate, workshop, mixed answers']).findings.every(f => f.spendShare === null)).toBe(true);
  });

  it('V8: notice text comes from the rules file, and the overlay notice names industries and regions in full', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS4 executive mode, estate, GCC bank']);
    expect(r.notices[0].text).toBe((RULES as any).notices.verdict);
    expect(r.notices.find(n => n.id === 'overlays-not-applied')!.text).toMatch(/\(Banking, financial services and insurance; Saudi Arabia; United Arab Emirates\)/);
    expect(r.notices.find(n => n.id === 'indicative')!.text).toMatch(/^Executive mode: an indicative view from 20 core-posture questions covering \d+% .*; AI readiness: 3 questions\./);
    for (const [name, x] of all()) expect(JSON.stringify(x.notices), name).not.toMatch(/\{\w+\}|undefined/);
  });

  it('V9: findings sort by severity band first, so no Critical sits below a High', () => {
    const rank = { Critical: 3, High: 2, Medium: 1, Low: 0 };
    for (const [name, r] of all()) {
      for (let i = 1; i < r.findings.length; i++) expect(rank[r.findings[i].severity], `${name} #${i}`).toBeLessThanOrEqual(rank[r.findings[i - 1].severity]);
    }
  });

  it('V10: the lowest pillar is compared on displayed scores and names every tied pillar', () => {
    expect(evaluateWellArchitectedIq(SCENARIOS['WS16 crawl FinOps estate split 90/10']).overall.lowestPillars).toEqual({ pillars: ['COST', 'SUS'], score: 1, allTied: false });
    expect(evaluateWellArchitectedIq(SCENARIOS['WS6 every answer at the top, with documents']).overall.lowestPillars).toMatchObject({ score: 4, allTied: true });
  });

  it('V11: confidence is Low while a capping control is Unknown, whatever its weight', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS1 single-cloud AWS estate, workshop, mixed answers']);
    expect(pillar(r, 'OPS').confidence).toMatchObject({ band: 'Low', lowBecause: ['OPS-07'] });
  });

  it('V12: an unproven recovery design is listed as reported, not yet evidenced; a failed DR test discounts it too, without a cap', () => {
    const ws15 = evaluateWellArchitectedIq(SCENARIOS['WS15 untested recovery: restores and DR at level 1, the rest strong with documents']);
    expect(ws15.reportedNotEvidenced.filter(w => w.note).map(w => w.control)).toEqual(['REL-11', 'REL-12']);
    const i = strong(); i.answers['REL-04-Q1'] = { value: 'o2', evidence: 'document', document: 'DR test report Oct 2026', followUps: { 'REL-04-F1': 'f2' } };
    const r = evaluateWellArchitectedIq(i);
    const rel11 = r.controls.find(c => c.id === 'REL-11')!.byCloud.aws!;
    expect(rel11.evidenceDiscount).toMatch(/missed its recovery time or recovery point objective/);
    expect(rel11.scoredLevel).toBe(4);
    expect(r.worksWell.some(w => w.control === 'REL-11')).toBe(false);
    expect(r.reportedNotEvidenced.find(w => w.control === 'REL-11')!.note).toMatch(/^Designed, not yet proven by a test/);
  });

  it('V13: a control held down only by a rule folds into the trigger\'s finding, and stays a finding of its own when the trigger is blank', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS23 recovery relies on the failed region, the rest strong with documents']);
    expect(r.findings.map(f => `${f.control} +${f.alsoCovers.join(',')}`)).toEqual(['REL-12 +REL-11']);
    const i = strong(); i.answers['REL-12-Q1'] = at('REL-12-Q1', 0); i.answers['REL-11-Q1'] = at('REL-11-Q1', 2);
    expect(evaluateWellArchitectedIq(i).findings.some(f => f.control === 'REL-11')).toBe(true);   // its own gap, not the rule's
    const b = strong(); delete b.answers['COST-01-Q1'];
    const rb = evaluateWellArchitectedIq(b);
    expect(rb.findings.find(f => f.control === 'COST-02')!.appliedRules[0]).toMatchObject({ confirmed: false });
  });

  it('V16: AUTO-08 targets level 2', () => {
    const i = build(ESTATE, qid => at(qid, 3)); i.answers['AUTO-08-Q1'] = at('AUTO-08-Q1', 2);
    const r = evaluateWellArchitectedIq(i);
    expect(r.controls.find(c => c.id === 'AUTO-08')!.target).toBe(2);
    expect(r.findings.some(f => f.control === 'AUTO-08')).toBe(false);
  });
});

/* --------------------------- recheck (R1-R14) --------------------------- */

describe('Well-Architected IQ recheck decisions', () => {
  const strong = () => build(ESTATE, qid => at(qid, 4, 'document'));

  it('R1: client findings carry severity, not priority, gap or weight; the consultant view keeps them', () => {
    const r = evaluateWellArchitectedIq(SCENARIOS['WS5 every answer Unknown']);
    expect(r.findings[0]).toHaveProperty('priority');
    for (const f of clientView(r).findings) {
      expect(f).toHaveProperty('severity');
      for (const k of ['priority', 'gap', 'weight']) expect(f, k).not.toHaveProperty(k);
    }
  });

  it('R2: with two clouds capped differently, cost names each cloud\'s cap', () => {
    const i = build({ ...ESTATE, clouds: ['aws', 'azure'], cloudShares: { aws: 0.9, azure: 0.1 } }, qid => at(qid, 4, 'document'));
    i.answers['COST-01-Q1'] = { ...at('COST-01-Q1', 1, 'document'), byCloud: { azure: at('COST-01-Q1', 0) } };
    const cost = evaluateWellArchitectedIq(i).pillars.find(p => p.id === 'COST')!;
    expect(cost.score).toBe(2.5);
    expect(cost.cap!.clouds!.map(c => `${c.cloud} ${c.value}`)).toEqual(['aws 2.5', 'azure 2']);
  });

  it('R3: the verdict notice speaks of the assessment, since it also shows when every score is withheld', () => {
    for (const [name, input] of Object.entries(SCENARIOS)) {
      expect(evaluateWellArchitectedIq(input).notices[0].text, name).toMatch(/^This assessment describes cloud posture/);
    }
  });

  it('R5: AIR-08 keeps its own finding when COST-01 is not answered', () => {
    const i = build(ESTATE, qid => at(qid, 3));
    delete i.answers['COST-01-Q1'];
    i.answers['AIR-08-Q1'] = at('AIR-08-Q1', 1);
    const r = evaluateWellArchitectedIq(i);
    expect(r.findings.some(f => f.control === 'AIR-08')).toBe(true);
    expect(r.toComplete.map(t => t.control)).toEqual(['COST-01']);
  });

  it('R8: with AI use unknown, an answered AIR-07 takes the Unknowns into one finding, worded for some answered', () => {
    const i = build({ ...ESTATE, aiUse: 'unknown' }, qid => (qid === 'AIR-07-Q1' ? at(qid, 3) : qid.startsWith('AIR-') ? { value: 'unknown' } : at(qid, 3)));
    const air = evaluateWellArchitectedIq(i).findings.filter(f => f.pillar === 'AIR');
    expect(air.map(f => f.control)).toEqual(['AIR-07']);
    expect(air[0].alsoCovers).toHaveLength(8);
    expect(air[0].today).toMatch(/some AI readiness questions could not be answered/);
    const ws19 = evaluateWellArchitectedIq(SCENARIOS['WS19 the client cannot say whether AI is in use']).findings[0];
    expect(ws19.today).toMatch(/so the AI readiness questions could not be answered/);
  });

  it('R9: sufficiency is tested on the unrounded share', () => {
    // Two clouds at 49/51: half the core weight less one point Unknown on both, plus one weight-1 control Unknown on
    // Azure only. The share is just over 0.5 but rounds to 0.50.
    const setup: WaiqSetup = { ...ESTATE, clouds: ['aws', 'azure'], cloudShares: { aws: 0.49, azure: 0.51 } };
    const core = questionPlan(setup).asked.filter(c => c.pillar !== 'AIR');
    const total = core.reduce((t, c) => t + c.weight, 0);
    const target = Math.floor(total / 2);
    const both = new Set<string>(); let w = 0;
    for (const c of core) if (w + c.weight <= target) { both.add(c.id); w += c.weight; }
    expect(w).toBe(target);
    const extra = core.find(c => c.weight === 1 && !both.has(c.id))!.id;
    const i = build(setup, qid => {
      const id = qid.replace(/-Q1$/, '');
      if (both.has(id)) return { value: 'unknown' };
      if (id === extra) return { ...at(qid, 3), byCloud: { azure: { value: 'unknown' } } };
      return at(qid, 3);
    });
    const share = 0.49 * w / total + 0.51 * (w + 1) / total;
    expect(share).toBeGreaterThan(0.5);
    const r = evaluateWellArchitectedIq(i);
    expect(r.overall.missingShare).toBe(0.5);
    expect(r.overall.sufficient).toBe(false);
  });

  it('R10: with too little to score, the client view also withholds each control\'s levels', () => {
    const c = clientView(evaluateWellArchitectedIq(SCENARIOS['WS5 every answer Unknown']));
    for (const x of c.controls) expect(x.byCloud.aws, x.id).toMatchObject({ level: null, scoredLevel: null, gap: null });
    const ok = clientView(evaluateWellArchitectedIq(SCENARIOS['WS6 every answer at the top, with documents']));
    expect(ok.controls[0].byCloud.aws!.scoredLevel).toBe(4);
  });
});
