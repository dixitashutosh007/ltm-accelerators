/**
 * Sovereign IQ v4 engine (PLAN S3): data files against their schemas, the request contract, every applicability rule
 * (fires when its condition holds, not when it does not), the five reference archetypes against the outcomes written
 * before the engine (DESIGN.md section 10), golden outputs, and invariants over random questionnaires.
 *
 * To change an approved output on purpose: UPDATE_GOLDEN=1 npx vitest run sovereign-iq-v4, then have the
 * sovereignty-compliance lead review the golden diff. Differences from the archetypes' hand-written expectations are
 * listed in EXPECTED_DIFFERENCES with their reason, and recorded in PLAN.md S3 for the owner's approval.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import {
  evaluateSovereignIqV4, parseSovereignIqV4Input, evaluateCondition, QUESTIONS, CONTROLS, REGIMES, ENGINE_VERSION, MAX_SINGLE_ANSWER_SWING, MIN_SCORED_CONTROLS,
  type Condition, type SovereignIqV4Result
} from '../src/accelerators/sovereign-iq/v4';
import bank from '../src/accelerators/sovereign-iq/v4/question-bank.json' with { type: 'json' };
import { checkSovereignIqReport } from '../src/report-checks/accelerators';
import registry from '../src/accelerators/sovereign-iq/registry/regimes.json' with { type: 'json' };

const require = createRequire(import.meta.url);
const DESIGN = join(__dirname, '../../../docs/cio-readiness/sovereign-iq/design');
const ARCHETYPES: any[] = JSON.parse(readFileSync(join(DESIGN, 'archetypes.json'), 'utf8')).archetypes;
const PREDICATES = (registry as any).predicates as Record<string, Condition>;
const DATE = '2026-10-23';
const run = (answers: any, mode: 'executive' | 'workshop' = 'workshop') => evaluateSovereignIqV4({ mode, answers, assessmentDate: DATE });

/**
 * Where the engine differs from an archetype's hand-written expectation, and why. Each is a consequence of an
 * owner-approved decision or of the design's own rule, not an engine fault.
 */
const EXPECTED_DIFFERENCES: Record<string, Record<string, string>> = {
  ARC3_US_HEALTHTECH_EU_CUSTOMERS: {
    'exposure.US_CCPA': 'amber, not not_rated: S2 sourced the CCPA required controls, so they score (S2 design change 5, approved 23 Oct 2026)'
    // Since engine 4.6.0 the headline cap comes from a regime that applies (S6 challenge D3d), so EU_GDPR leads again.
  },
  ARC5_IN_SERVICES_EU_CLIENTS: {
    'exposure.US_CCPA': 'amber, not not_rated: S2 sourced the CCPA required controls, so they score (S2 design change 5, approved 23 Oct 2026)',
    // S4 owner decision (25 Oct 2026): contractual clauses with only a partial transfer assessment are a partial basis.
    'maturity.executive': 'score 52 Developing, not 67 Managed: SOV.XFER.BASIS is capped at partial by the partial transfer assessment (SCCs only)',
    'maturity.workshop': 'score 40, not 45: the same transfer-basis cap',
    topGaps: 'SOV.XFER.BASIS (High) joins the top gaps: the same transfer-basis cap'
  }
};

/* --------------------------------- Schemas --------------------------------- */

describe('Sovereign IQ v4 data files', () => {
  const Ajv2020 = require('ajv/dist/2020').default;
  const ajv = new Ajv2020({ allErrors: true, strict: false, logger: false });
  for (const f of ['facts.schema.json', 'regime.schema.json']) ajv.addSchema(JSON.parse(readFileSync(join(DESIGN, f), 'utf8')));

  it('the question bank matches question.schema.json: 50 questions, 17 executive, 16 workshop, 17 follow-ups', () => {
    const v = ajv.compile(JSON.parse(readFileSync(join(DESIGN, 'question.schema.json'), 'utf8')));
    expect(v(bank), JSON.stringify(v.errors?.slice(0, 3))).toBe(true);
    const by = (m: string) => QUESTIONS.filter(q => q.mode === m).length;
    expect([QUESTIONS.length, by('executive'), by('workshop'), by('follow_up')]).toEqual([50, 17, 16, 17]);
  });

  it('every maturity question feeds a catalogued control, and every scored control is measured', () => {
    const ids = new Set(CONTROLS.map(c => c.id));
    for (const q of QUESTIONS.filter(q => q.kind === 'maturity')) expect(ids.has(q.feeds.controls[0]), q.id).toBe(true);
    for (const c of CONTROLS.filter(c => c.scored !== false && !c.derived)) {
      expect(QUESTIONS.some(q => q.feeds.controls?.includes(c.id)), c.id).toBe(true);
    }
    expect(CONTROLS).toHaveLength(28);
    // Every scored control sits in exactly one maturity area.
    const domains = (require('../src/accelerators/sovereign-iq/v4/controls.json') as any).domains as Array<{ controls: string[] }>;
    for (const c of CONTROLS.filter(c => c.scored !== false)) expect(domains.filter(d => d.controls.includes(c.id)), c.id).toHaveLength(1);
    expect(CONTROLS.filter(c => c.exec).map(c => c.id)).toHaveLength(10);
  });

  it('every control a regime requires and every predicate a condition names exists', () => {
    const ids = new Set(CONTROLS.map(c => c.id));
    const names = new Set<string>();
    const walk = (c: any) => { if (!c) return; if (c.derived) names.add(c.derived); (c.all ?? c.any ?? []).forEach(walk); if (c.not) walk(c.not); };
    for (const r of REGIMES) {
      for (const rc of r.requiredControls ?? []) expect(ids.has(rc.control), `${r.id} ${rc.control}`).toBe(true);
      for (const rule of r.applicability.rules) walk(rule.when);
    }
    for (const q of QUESTIONS) walk(q.trigger);
    for (const n of names) expect(PREDICATES[n], n).toBeDefined();
  });
});

/* -------------------------------- Contract --------------------------------- */

describe('Sovereign IQ v4 contract', () => {
  it('accepts every archetype in both modes', () => {
    for (const a of ARCHETYPES) for (const mode of ['executive', 'workshop']) expect(parseSovereignIqV4Input({ mode, assessmentDate: DATE, answers: a.answers }).ok, a.id).toBe(true);
  });

  it('rejects unknown questions, unknown options, malformed matrices and bad turnover', () => {
    const bad = parseSovereignIqV4Input({
      mode: 'workshop', assessmentDate: DATE,
      answers: { Z9: 'x', A1: 'mars', B1: ['eu_credit_institution', 'eu_credit_institution'], D3: { personal: { primary: ['moon'] } }, A5: { turnover_amount: { amount: -1, currency: 'EUR' } }, L2: { secret: {} } }
    });
    expect(bad.ok).toBe(false);
    const errors = (bad as any).errors.join(' | ');
    for (const m of ['Z9: unknown question', 'A1: must be one of', 'B1: must be a list of distinct', 'D3.personal.primary', 'A5.turnover_amount', 'L2.secret: unknown data class']) expect(errors).toContain(m);
    expect(parseSovereignIqV4Input({ mode: 'board', assessmentDate: '23/10/2026', answers: {} }).ok).toBe(false);
  });

  it('answers to questions the mode does not ask are accepted and ignored, never scored', () => {
    const a = ARCHETYPES[0].answers;
    const r = run({ ...a, K3: 'no' }, 'executive');
    expect(r.ignoredAnswers).toContain('K3');
    expect(r.controls.some(c => c.control === 'SOV.ENC.BASELINE')).toBe(false);
  });
});

/* ------------------------ Applicability, rule by rule ----------------------- */

/** Builds facts that make a condition true (or false), for the rule-by-rule tests. */
function satisfy(c: any, facts: Record<string, any>, want = true): void {
  if (c.all) { if (want) c.all.forEach((x: any) => satisfy(x, facts, true)); else satisfy(c.all[0], facts, false); return; }
  if (c.any) { if (want) satisfy(c.any[0], facts, true); else c.any.forEach((x: any) => satisfy(x, facts, false)); return; }
  if (c.not) { satisfy(c.not, facts, !want); return; }
  if (c.derived) { satisfy(PREDICATES[c.derived], facts, want); return; }
  const add = (vals: any[]) => { facts[c.fact] = [...new Set([...(Array.isArray(facts[c.fact]) ? facts[c.fact] : []), ...vals])]; };
  if (want) {
    switch (c.op) {
      case 'eq': case 'gte': case 'lte': facts[c.fact] = c.value; break;
      case 'in': facts[c.fact] = c.value[0]; break;
      case 'includes': add([c.value]); break;
      case 'includes_any': add([c.value[0]]); break;
      case 'includes_all': add(c.value); break;
      case 'is_unknown': delete facts[c.fact]; break;
      case 'is_answered': facts[c.fact] = facts[c.fact] ?? 'answered'; break;
    }
  } else {
    switch (c.op) {
      case 'includes': case 'includes_any': case 'includes_all':
        if (Array.isArray(facts[c.fact])) facts[c.fact] = facts[c.fact].filter((x: any) => !(Array.isArray(c.value) ? c.value : [c.value]).includes(x));
        break;
      case 'eq': case 'in': if ((Array.isArray(c.value) ? c.value : [c.value]).includes(facts[c.fact])) delete facts[c.fact]; break;
      case 'is_unknown': facts[c.fact] = facts[c.fact] ?? 'answered'; break;
      case 'is_answered': delete facts[c.fact]; break;
      default: delete facts[c.fact];
    }
  }
}

describe('Sovereign IQ v4 applicability: every rule fires when its condition holds and not otherwise', () => {
  const rules = REGIMES.flatMap(r => r.applicability.rules.map((rule: any) => ({ regime: r.id, rule })));
  it('covers all 99 rules of the registry', () => expect(rules).toHaveLength(99));
  it.each(rules.map(x => [x.rule.id, x]))('%s', (_, x: any) => {
    const ctx = (facts: any) => ({ facts, predicates: PREDICATES });
    const yes: Record<string, any> = {};
    satisfy(x.rule.when, yes, true);
    expect(evaluateCondition(x.rule.when, ctx(yes)), `positive facts ${JSON.stringify(yes)}`).toBe(true);
    const no: Record<string, any> = { ...yes };
    satisfy(x.rule.when, no, false);
    expect(evaluateCondition(x.rule.when, ctx(no)), `negative facts ${JSON.stringify(no)}`).toBe(false);
  });

  it('first matching rule wins, in the registry order', () => {
    // An EU bank: DORA rule 2 (financial entity in the EU) fires, not rule 4 (financial sector without a licence).
    const r = run({ A1: 'eea', A2: { entity: ['eea'], people: ['eea'] }, A3: 'banking', B1: ['eu_credit_institution'] });
    expect(r.regimes.find(g => g.regime === 'EU_DORA')!.rule).toBe('EU_DORA.2');
  });

  it('PIPL never fires for Hong Kong or Japan (validation row 71)', () => {
    const r = run({ A1: 'hk', A2: { entity: ['hk', 'jp'], people: ['hk', 'jp'] }, A3: 'retail_consumer', D1: ['personal'] });
    expect(r.regimes.find(g => g.regime === 'CN_PIPL')!.grade).toBe('not_applicable');
  });

  it('an UNSOURCED rule is consultant-only (S2 design change 2)', () => {
    const unsourced = REGIMES.flatMap(r => r.applicability.rules.filter((x: any) => x.verification?.status === 'UNSOURCED').map((x: any) => x.id));
    expect(unsourced).toEqual(expect.arrayContaining(['FR_SECNUMCLOUD.3', 'DE_C5.2', 'KR_PIPA.2']));
    const r = run({ A1: 'kr', A2: { entity: ['eea'], people: ['kr'] }, A3: 'retail_consumer', D1: ['personal'] });
    const kr = r.regimes.find(g => g.regime === 'KR_PIPA')!;
    if (kr.rule === 'KR_PIPA.2') expect(kr.consultantOnly).toBe(true);
  });
});

/* ------------------------------- Archetypes -------------------------------- */

describe('Sovereign IQ v4 reference archetypes (DESIGN.md section 10)', () => {
  for (const a of ARCHETYPES) {
    const e = a.expected;
    const diff = EXPECTED_DIFFERENCES[a.id] ?? {};
    describe(a.id, () => {
      for (const mode of ['executive', 'workshop'] as const) {
        const r = run(a.answers, mode);
        it(`${mode}: required levels and maturity as expected`, () => {
          expect(Object.fromEntries(r.requirements.map(x => [x.dataClass, x.required]))).toEqual(e.requiredLevels[mode]);
          const got = { score: r.maturity.score, band: r.maturity.band, controlsAssessed: r.maturity.controlsAssessed };
          if (diff[`maturity.${mode}`]) expect(got, diff[`maturity.${mode}`]).not.toEqual(e.maturity[mode]);
          else expect(got).toEqual(e.maturity[mode]);
        });
      }
      const r = run(a.answers);
      it('regimes in scope, grade and rule as expected (no rule fires that is not expected)', () => {
        const got = r.regimes.filter(x => x.grade !== 'not_applicable').map(x => `${x.regime} ${x.grade} ${x.rule}`).sort();
        expect(got).toEqual(e.regimes.map((x: any) => `${x.regime} ${x.grade} ${x.rule}`).sort());
      });
      it('exposure RAG as expected', () => {
        for (const x of e.exposure) {
          const got = r.exposure.regimes.find(y => y.regime === x.regime)!.rag;
          if (diff[`exposure.${x.regime}`]) expect(got, diff[`exposure.${x.regime}`]).not.toBe(x.rag);
          else expect(got, x.regime).toBe(x.rag);
        }
      });
      it('largest single statutory cap as expected, labelled a cap, never summed', () => {
        const c = r.exposure.largestCap!;
        expect(c.label).toBe('cap, not expected fine');
        if (diff.largestCap) expect(c.regime, diff.largestCap).not.toBe(e.largestCap.regime);
        else expect({ regime: c.regime, amount: Math.round(c.amount!), currency: c.currency }).toEqual({ regime: e.largestCap.regime, amount: e.largestCap.amount, currency: e.largestCap.currency });
      });
      it('top five gaps, in order, with severity as expected', () => {
        const got = r.topGaps.map(f => `${f.control} ${f.severity}`);
        if (diff.topGaps) expect(got, diff.topGaps).not.toEqual(e.topGaps.map((x: any) => `${x.control} ${x.severity}`));
        else expect(got).toEqual(e.topGaps.map((x: any) => `${x.control} ${x.severity}`));
      });
      it('scope confirmations and decisions as expected', () => {
        expect(r.findings.filter(f => f.type === 'scope_confirmation').map(f => `${f.regimes[0].regime} ${f.severity}`)).toEqual((e.scopeConfirmations ?? []).map((x: any) => `${x.regime} ${x.severity}`));
        expect(r.findings.filter(f => f.type === 'decision').length).toBe((e.decisions ?? []).length);
      });
    });
  }
});

/* ------------------------------ Golden outputs ------------------------------ */

/** The parts of a result a reviewer approves: grades, levels, headlines, exposure, findings and roadmap. */
function approved(r: SovereignIqV4Result) {
  return {
    versions: r.versions, asked: r.asked,
    regimes: r.regimes.filter(x => x.grade !== 'not_applicable').map(x => ({ regime: x.regime, grade: x.grade, rule: x.rule, nis2Class: x.nis2Class })),
    requirements: r.requirements.map(x => ({ dataClass: x.dataClass, required: x.required, floor: x.floor?.regime ?? null, allowedZone: x.allowedZone })),
    maturity: r.maturity,
    controls: r.controls.map(c => ({ control: c.control, state: c.state, byClass: c.byClass, score: Math.round(c.score * 1000) / 1000 })),
    exposure: { summary: r.exposure.summary, largestCap: r.exposure.largestCap, regimes: r.exposure.regimes.map(x => ({ regime: x.regime, rag: x.rag, assessed: x.assessed, required: x.required, cap: x.cap && { amount: x.cap.amount, range: x.cap.range, currency: x.cap.currency } })) },
    findings: r.findings.map(f => ({ id: f.id, severity: f.severity, wave: f.wave, timeFrame: f.timeFrame, dataClasses: f.dataClasses })),
    roadmap: r.roadmap, pendingSource: r.pendingSource, notes: r.notes,
    placement: r.advisory.placement.map(p => ({ dataClass: p.dataClass, platform: p.platform, minimumRung: p.minimumRung, status: p.status, noOfferingZones: p.noOfferingZones, findingIds: p.findingIds })),
    help: r.help.map(h => ({ offering: h.offering.id, findingIds: h.findingIds })),
    notAssessed: r.jurisdictions.notAssessed.map(x => x.zone)
  };
}

describe('Sovereign IQ v4 golden outputs (approved)', () => {
  const file = join(__dirname, 'golden', 'sovereign-iq-v4.json');
  const actual: Record<string, unknown> = {};
  for (const a of ARCHETYPES) for (const mode of ['executive', 'workshop'] as const) actual[`${a.id} ${mode}`] = approved(run(a.answers, mode));
  if (process.env.UPDATE_GOLDEN) writeFileSync(file, JSON.stringify(actual, null, 2) + '\n');
  const golden = JSON.parse(readFileSync(file, 'utf8'));
  for (const k of Object.keys(actual)) it(`${k} matches its approved output`, () => expect(actual[k]).toEqual(golden[k]));
});

/* -------------------------------- Invariants -------------------------------- */

function rng(seed: number) {
  let x = seed >>> 0 || 1;
  return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

const ZONES = ['eea', 'uk', 'ch', 'us', 'ca', 'in', 'sg', 'au', 'nz', 'jp', 'hk', 'kr', 'cn', 'other'];
const optionValues = (x: any): string[] => (x.options ? x.options.map((o: any) => o.value) : x.optionsFrom ? optionValues(QUESTIONS.find(q => q.id === x.optionsFrom)) : []);
/**
 * Options added after the S4 calibration (questions 4.4.0, Industry Posture V1: A3 telecom, B1
 * us_federal_banking_supervised). Only the frozen S4 calibration corpus leaves them out (see S4_CALIBRATION_CORPUS).
 */
const ADDED_AFTER_S4 = new Set(['telecom', 'us_federal_banking_supervised']);
const bankOptionValues = optionValues;

/** A random but well-formed questionnaire: every question answered, sometimes left blank. */
function randomAnswers(seed: number, { frozenS4 = false } = {}): Record<string, unknown> {
  const r = rng(seed);
  const optionValues = (x: any): string[] => bankOptionValues(x).filter(v => !frozenS4 || !ADDED_AFTER_S4.has(v));
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const some = <T,>(xs: T[], n = 3) => [...new Set(Array.from({ length: 1 + Math.floor(r() * n) }, () => pick(xs)))];
  const a: Record<string, unknown> = {};
  for (const q of QUESTIONS) {
    if (r() < 0.12) continue;
    if (q.type === 'single') a[q.id] = pick(optionValues(q));
    else if (q.type === 'multi') a[q.id] = some(optionValues(q).filter(v => v !== 'unknown' && v !== 'none'));
    else if (q.type === 'compound') a[q.id] = Object.fromEntries(q.fields.map((f: any) => [f.key, f.type === 'number_with_currency' ? { amount: Math.round(1e6 + r() * 5e9), currency: pick(['EUR', 'USD', 'GBP']) } : f.type === 'multi' ? some(optionValues(f)) : pick(optionValues(f))]));
  }
  a.A2 = { entity: some(ZONES), people: some(ZONES) };
  const classes = (a.D1 as string[] | undefined) ?? ['personal'];
  a.D1 = classes;
  a.D3 = Object.fromEntries(classes.map(c => [c, { primary: some([...ZONES, 'unknown'], 2), backup: some([...ZONES, 'unknown'], 2) }]));
  if (r() < 0.6) a.L2 = Object.fromEntries(classes.map(c => [c, { level: pick(['L0', 'L1', 'L2', 'L3', 'L4', 'unknown']), zones: some(ZONES, 2), platforms: some(optionValues(QUESTIONS.find(q => q.id === 'P1')), 2) }]));
  return a;
}

/** The invariant corpus: every option of the current question bank, so new options are exercised. */
const SAMPLES = Array.from({ length: 300 }, (_, i) => randomAnswers(i + 1));
/**
 * The S4 calibration corpus, frozen at questions 4.3.0 (options added later are left out, so the 300 questionnaires
 * do not reshuffle): a regression corpus for the 20-point single-answer swing tests. Since engine 4.9.1 the bound is
 * the engine's own per-assessment guard (maturity.maxSingleAnswerSwing, V1 review H3 option A, owner-approved 25 Dec
 * 2026), so the swing tests also run on SWING_CORPUS_CURRENT.
 */
const S4_CALIBRATION_CORPUS = Array.from({ length: 300 }, (_, i) => randomAnswers(i + 1, { frozenS4: true }));
/**
 * A second, un-frozen corpus with every current option (A3 telecom, B1 us_federal_banking_supervised included). The
 * seeds are spread by a multiplicative hash: consecutive seeds of this generator start almost alike (seeds 1000-1099
 * reach only 7 of the 24 sectors).
 */
const SWING_CORPUS_CURRENT = Array.from({ length: 100 }, (_, i) => randomAnswers(Math.imul(1000 + i, 2654435761) >>> 0));
const maturityQuestions = QUESTIONS.filter(q => q.kind === 'maturity' && q.type === 'single' && q.options.some((o: any) => typeof o.state === 'number'));

describe('Sovereign IQ v4 invariants (300 random questionnaires)', () => {
  it('never returns NaN or Infinity; maturity is 0-100 or null; caps are finite and labelled', () => {
    for (const a of SAMPLES) for (const mode of ['executive', 'workshop'] as const) {
      const r = run(a, mode);
      if (r.maturity.score !== null) expect(r.maturity.score).toBeGreaterThanOrEqual(0), expect(r.maturity.score).toBeLessThanOrEqual(100);
      for (const c of r.controls) expect(Number.isFinite(c.score)).toBe(true);
      for (const e of r.exposure.regimes) if (e.cap) { expect(Number.isFinite(e.cap.eur)).toBe(true); expect(e.cap.label).toBe('cap, not expected fine'); }
    }
  });

  it('monotonic: a better answer to one maturity question never lowers maturity', () => {
    for (const a of SAMPLES.slice(0, 120)) {
      for (const q of maturityQuestions) {
        // T2 'risks_open' records the assessment (state 3) but voids the transfer basis, so it is ordered on its own.
        const states = q.options.filter((o: any) => typeof o.state === 'number' && o.value !== 'risks_open').sort((x: any, y: any) => x.state - y.state);
        for (let i = 1; i < states.length; i++) {
          const lo = run({ ...a, [q.id]: states[i - 1].value }).maturity.score ?? 0;
          const hi = run({ ...a, [q.id]: states[i].value }).maturity.score ?? 0;
          expect(hi, `${q.id} ${states[i - 1].value} -> ${states[i].value}`).toBeGreaterThanOrEqual(lo);
        }
      }
    }
  }, 30_000);

  it('unknown counts as risk and a blank never flatters: neither scores above the lowest real answer', () => {
    for (const a of SAMPLES.slice(0, 120)) for (const q of maturityQuestions) {
      const lowest = q.options.filter((o: any) => typeof o.state === 'number').sort((x: any, y: any) => x.state - y.state)[0].value;
      const floor = run({ ...a, [q.id]: lowest }).maturity.score ?? 0;
      const { [q.id]: _, ...blank } = a;
      expect(run({ ...a, [q.id]: 'unknown' }).maturity.score ?? 0, q.id).toBeLessThanOrEqual(floor);
      expect(run(blank).maturity.score ?? 0, q.id).toBeLessThanOrEqual(floor);
    }
  }, 30_000);

  it('provider nationality alone never changes maturity below L4 (D3)', () => {
    for (const a of SAMPLES) {
      const r = run(a);
      if (r.requirements.some(x => x.required === 'L4')) continue;
      const swapped = run({ ...a, P1: ['eu_sovereign_provider'], P2: ['eea'], L2: undefined });
      const base = run({ ...a, P1: ['aws'], P2: ['us'], L2: undefined });
      if (base.requirements.some(x => x.required === 'L4')) continue;
      const onprem = (x: any) => x.controls.some((c: any) => c.control === 'SOV.OPS.OOB_MGMT');
      if (!onprem(base) && !onprem(swapped)) expect(swapped.maturity.score).toBe(base.maturity.score);
    }
  });

  it('scope answers are never scored: no control result comes from a scope question', () => {
    const scope = new Set(QUESTIONS.filter(q => q.kind !== 'maturity').map(q => q.id));
    for (const c of CONTROLS) for (const q of c.questions) expect(scope.has(q), `${c.id} ${q}`).toBe(false);
  });

  it('workshop: every required control measured by a question has that question asked (triggers cover the requirement)', () => {
    const missing = new Set<string>();
    for (const a of SAMPLES) {
      const r = run(a);
      for (const c of r.controls) {
        const qs = CONTROLS.find(x => x.id === c.control).questions;
        if (qs.length && !qs.some((q: string) => r.asked.includes(q))) missing.add(`${c.control} (${qs.join('/')})`);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it('executive results never contain workshop-only controls or findings', () => {
    const exec = new Set(CONTROLS.filter(c => c.exec).map(c => c.id));
    for (const a of SAMPLES) {
      const r = run(a, 'executive');
      for (const c of r.controls) expect(exec.has(c.control), c.control).toBe(true);
      for (const f of r.findings.filter(f => f.type === 'control_gap')) expect(exec.has(f.control!), f.id).toBe(true);
    }
  });

  it('every result carries the engine, question set, catalogue, registry and claims-register versions', () => {
    const r = run(SAMPLES[0]);
    expect(r.versions.engine).toBe(ENGINE_VERSION);
    for (const k of ['questionSet', 'controls', 'registry', 'registryStatusAsOf', 'claimsRegister'] as const) expect(r.versions[k]).toBeTruthy();
  });

  it('findings come from gaps only: no finding for a control in place, none for provider nationality', () => {
    for (const a of SAMPLES.slice(0, 100)) {
      const r = run(a);
      for (const f of r.findings.filter(f => f.type === 'control_gap' && !f.upcoming)) {
        const c = r.controls.find(x => x.control === f.control)!;
        expect(c.state === 3 && !c.unconfirmed && !c.notAnswered, f.id).toBe(false);
      }
    }
  });

  it('the roadmap never schedules a prerequisite after the control that needs it', () => {
    const pre: Record<string, string[]> = { 'SOV.XFER.BASIS': ['SOV.DATA.MAP', 'SOV.TP.VISIBILITY'], 'SOV.RES.LOCATION': ['SOV.DATA.MAP', 'SOV.TP.VISIBILITY', 'SOV.RES.REGION_LOCK'], 'SOV.KEY.REVOCATION': ['SOV.KEY.CUSTODY'] };
    for (const a of SAMPLES) {
      const r = run(a);
      for (const f of r.findings) for (const p of pre[f.control ?? ''] ?? []) {
        const pf = r.findings.find(x => x.control === p && x.type === 'control_gap');
        if (pf) expect(pf.wave, `${p} before ${f.control}`).toBeLessThanOrEqual(f.wave);
      }
    }
  });
});

/* --------------------------- S4 reference scenarios -------------------------- */

const S4: any[] = JSON.parse(readFileSync(join(DESIGN, 'reference-scenarios-s4.json'), 'utf8')).scenarios;
/** Where the engine now differs from the written expectation because of an S4 owner decision (25 Oct 2026). */
const S4_DECIDED: Record<string, { why: string; gaps?: string[]; exposure?: Record<string, string> }> = {
  S4REF03_NETDOKTOR_AT_GOOGLE_ANALYTICS_2021: {
    why: 'SCCs with a partial transfer assessment are a partial basis: SOV.XFER.BASIS (High) joins the TIA gap, towards the regulators\' finding',
    gaps: ['SOV.XFER.BASIS High', 'SOV.XFER.TIA Medium']
  },
  S4REF05_IN_ICT_PROVIDER_DORA_CTPP: {
    why: 'DORA\'s financial-entity duties no longer bind a designated critical ICT provider: the false DORA gaps and red rating are gone',
    gaps: [], exposure: { EU_DORA: 'not_rated' }
  }
};

describe('Sovereign IQ v4 S4 reference scenarios (public material, expectations written before the engine ran)', () => {
  it('there are ten, each with its public sources', () => {
    expect(S4).toHaveLength(10);
    for (const s of S4) expect(s.sources.length, s.id).toBeGreaterThan(0);
  });
  for (const s of S4) {
    describe(s.id, () => {
      const parsed = parseSovereignIqV4Input({ mode: 'workshop', assessmentDate: DATE, answers: s.answers });
      it('the answers pass the contract', () => expect(parsed.ok, JSON.stringify((parsed as any).errors)).toBe(true));
      const r = run(s.answers);
      it('regimes in scope, with grade and rule, as expected', () => {
        for (const x of s.expected.regimes.filter((x: any) => x.grade !== 'not_applicable')) {
          const g = r.regimes.find(y => y.regime === x.regime)!;
          expect(`${g.grade} ${g.rule}`, x.regime).toBe(`${x.grade} ${x.rule}`);
        }
      });
      it('required levels as expected', () => {
        for (const [c, l] of Object.entries(s.expected.requiredLevels ?? {})) expect(r.requirements.find(x => x.dataClass === c)?.required, c).toBe(l);
      });
      it('gaps and their severity as expected, and no other gap', () => {
        const got = r.findings.filter(f => f.type === 'control_gap').map(f => `${f.control} ${f.severity}`).sort();
        const decided = S4_DECIDED[s.id];
        expect(got, decided?.gaps ? decided.why : undefined).toEqual(decided?.gaps ? [...decided.gaps].sort() : (s.expected.gaps ?? []).map((g: any) => `${g.control} ${g.severity}`).sort());
      });
      it('exposure RAG as expected', () => {
        for (const x of s.expected.exposure ?? []) {
          const want = S4_DECIDED[s.id]?.exposure?.[x.regime] ?? x.rag;
          expect(r.exposure.regimes.find(y => y.regime === x.regime)?.rag.replace('_', ' '), x.regime).toBe(want.replace('_', ' '));
        }
      });
    });
  }
});

describe('Sovereign IQ v4 S4 decisions (25 Oct 2026)', () => {
  const meta = S4.find(s => s.id === 'S4REF01_META_IE_SCCS_2023')!;

  it('contractual clauses whose destination risks are not closed give no transfer basis (Meta 2023, Google Analytics)', () => {
    const r = run({ ...meta.answers, T2: 'risks_open' });
    const basis = r.controls.find(c => c.control === 'SOV.XFER.BASIS')!;
    expect(basis.state).toBe(0);
    expect(r.findings.find(f => f.control === 'SOV.XFER.BASIS')!.severity).toBe('Critical');
    expect(r.exposure.regimes.find(x => x.regime === 'EU_GDPR')!.rag).toBe('red');
    expect(r.controls.find(c => c.control === 'SOV.XFER.TIA')!.state).toBe(3);
  });

  it('a partial or missing assessment caps clauses at partial; an adequacy or DPF route is not capped', () => {
    for (const t2 of ['partial', 'none']) expect(run({ ...meta.answers, T2: t2 }).controls.find(c => c.control === 'SOV.XFER.BASIS')!.state, t2).toBe(1);
    expect(run({ ...meta.answers, T1: ['sccs', 'eu_us_dpf'], T2: 'partial' }).controls.find(c => c.control === 'SOV.XFER.BASIS')!.state).toBe(3);
  });

  it('a designated critical ICT provider is not held to a financial entity\'s DORA duties (S4REF05)', () => {
    const tcs = run(S4.find(s => s.id === 'S4REF05_IN_ICT_PROVIDER_DORA_CTPP')!.answers);
    expect(tcs.regimes.find(x => x.regime === 'EU_DORA')!.grade).toBe('applies');
    expect(tcs.controls.some(c => c.requiredBy.regimes.some(x => x.regime === 'EU_DORA'))).toBe(false);
  });

  it('a legal localisation floor beats the workshop regions, with a conflict finding (S4REF10)', () => {
    const rbi = S4.find(s => s.id === 'S4REF10_IN_CARD_NETWORK_RBI_LOCALISATION_2021')!;
    const r = run({ ...rbi.answers, L2: { ...rbi.answers.L2, financial: { ...rbi.answers.L2.financial, zones: ['in', 'us'] } } });
    expect(r.requirements.find(x => x.dataClass === 'financial')!.allowedZone).toEqual(['in']);
    expect(r.findings.some(f => f.type === 'conflict' && f.control === 'SOV.RES.LOCATION')).toBe(true);
  });

  it('neither mode shows a maturity number over fewer than 5 required controls; the controls are still listed', () => {
    for (const mode of ['executive', 'workshop'] as const) {
      let seen = false;
      for (const a of SAMPLES) {
        const r = run(a, mode);
        if (r.maturity.controlsAssessed > 0 && r.maturity.controlsAssessed < 5) {
          seen = true;
          expect(r.maturity.score, mode).toBeNull();
          expect(r.maturity.withheld).toBe(true);
          expect(r.maturity.withheldReason).toBe('too_few_controls');
          expect(r.maturity.wording).toMatch(mode === 'executive' ? /workshop gives the score/ : /each control's state is shown/);
          expect(r.controls.length).toBe(r.maturity.controlsAssessed);
        } else if (r.maturity.maxSingleAnswerSwing > MAX_SINGLE_ANSWER_SWING) expect(r.maturity.withheldReason).toBe('single_answer_swing');
        else expect(r.maturity.withheld).toBe(false);
        // The reason code and the flag always agree; nothing required is not a withheld number.
        expect(r.maturity.withheld).toBe(r.maturity.withheldReason !== null);
        if (!r.controls.length) expect([r.maturity.withheldReason, r.maturity.maxSingleAnswerSwing]).toEqual([null, 0]);
      }
      expect(seen, mode).toBe(true);
    }
  });

  // The S4 swing property, as the engine now guards it (4.9.1): whenever a number is shown, no single maturity answer
  // except T2 moves it by more than 20 points, and none moves it by more than the engine's own maxSingleAnswerSwing
  // (rounding of the shown score aside). T2 is the one answer with two effects by design (owner decision 26 Oct 2026):
  // it records the transfer assessment and caps contractual clauses as a transfer basis, so it can move a small set by
  // up to about 28 points.
  const swingOf = (a: Record<string, unknown>, mode: 'executive' | 'workshop', q: any) => {
    const vals = q.options.filter((o: any) => typeof o.state === 'number' && (mode === 'workshop' || o.value !== 'risks_open')).map((o: any) => o.value);
    const scores = vals.map((v: string) => run({ ...a, [q.id]: v }, mode).maturity.score);
    expect(scores.every((x: number | null) => x != null), `${q.id}: the guard does not depend on maturity answers`).toBe(true);
    return Math.max(...scores) - Math.min(...scores);
  };
  const swingProperty = (corpus: Array<Record<string, unknown>>, mode: 'executive' | 'workshop') => {
    let shown = 0;
    for (const a of corpus) {
      const base = run(a, mode);
      if (base.maturity.score == null) continue;
      shown++;
      expect(base.maturity.maxSingleAnswerSwing).toBeLessThanOrEqual(MAX_SINGLE_ANSWER_SWING);
      for (const q of maturityQuestions.filter(q => base.asked.includes(q.id))) {
        const d = swingOf(a, mode, q);
        if (q.id === 'T2') { expect(d, q.id).toBeLessThanOrEqual(30); continue; }
        expect(d, q.id).toBeLessThanOrEqual(MAX_SINGLE_ANSWER_SWING);
        expect(d, q.id).toBeLessThanOrEqual(Math.ceil(base.maturity.maxSingleAnswerSwing + 0.05));
      }
    }
    return shown;
  };

  it('executive, S4 corpus (all 300): whenever a number is shown, no single answer except T2 moves it by more than 20 points', () => {
    expect(swingProperty(S4_CALIBRATION_CORPUS, 'executive')).toBeGreaterThan(150);
  }, 60_000);

  it('workshop, S4 corpus (all 300): whenever a number is shown, no single answer except T2 moves it by more than 20 points; T2 stays under 30', () => {
    expect(swingProperty(S4_CALIBRATION_CORPUS, 'workshop')).toBeGreaterThan(250);
  }, 60_000);

  it('the un-frozen corpus exercises every current option, including A3 telecom and B1 us_federal_banking_supervised', () => {
    const sectors = new Set(SWING_CORPUS_CURRENT.map(a => a.A3));
    const flags = new Set(SWING_CORPUS_CURRENT.flatMap(a => (a.B1 as string[] | undefined) ?? []));
    for (const v of bankOptionValues(QUESTIONS.find(q => q.id === 'A3'))) expect(sectors.has(v), `A3 ${v}`).toBe(true);
    for (const v of bankOptionValues(QUESTIONS.find(q => q.id === 'B1')).filter(v => v !== 'unknown' && v !== 'none')) expect(flags.has(v), `B1 ${v}`).toBe(true);
    for (const v of ADDED_AFTER_S4) expect(sectors.has(v) || flags.has(v), v).toBe(true);
  });

  for (const mode of ['executive', 'workshop'] as const) {
    it(`${mode}, un-frozen corpus (100, every current option): the 20-point swing property holds whenever a number is shown`, () => {
      expect(swingProperty(SWING_CORPUS_CURRENT, mode)).toBeGreaterThan(50);
    }, 60_000);
  }

  it('the critical-infrastructure question is asked wherever Australia\'s SOCI Act can be graded likely (S4REF06)', () => {
    const r = run(S4.find(s => s.id === 'S4REF06_AU_INSURER_CPS230_OFFSHORE')!.answers);
    if (r.regimes.find(x => x.regime === 'AU_SOCI')!.rule === 'AU_SOCI.2') expect(r.asked).toContain('B3');
  });
});

describe('Sovereign IQ v4 single-answer swing guard (S4 patch, engine 4.9.1)', () => {
  const weights = (r: SovereignIqV4Result) => r.controls.map(c => c.weight);

  it('five controls weighted 2/1/2/1/2: one answer could move maturity 25 points, so the number is withheld', () => {
    // Sample 140 of the current corpus, workshop (V1 review H3): UK PRA SS2/21 and incident reporting only.
    const a = SAMPLES[139];
    const r = run(a);
    expect(weights(r)).toEqual([2, 1, 2, 1, 2]);
    expect(r.maturity.controlsAssessed).toBe(MIN_SCORED_CONTROLS);
    expect(r.maturity).toMatchObject({ score: null, band: null, withheld: true, withheldReason: 'single_answer_swing', maxSingleAnswerSwing: 25, byDomain: [] });
    expect(r.maturity.wording).toMatch(/one answer could move it by up to 25 points, more than the 20 allowed; each control's state is shown instead/);
    expect(r.controls).toHaveLength(5);
    // The figure is what the answer really does: B5 (third-party register, weight 2 of 8) moves the unguarded mean 25 points.
    const b5 = r.controls.find(c => c.control === 'SOV.TP.REGISTER')!;
    expect(b5.weight / r.controls.reduce((x, c) => x + c.weight, 0)).toBe(0.25);
  });

  it('the same guard in executive mode points to the workshop', () => {
    const a = SAMPLES.find(x => run(x, 'executive').maturity.withheldReason === 'single_answer_swing');
    expect(a).toBeDefined();
    const m = run(a!, 'executive').maturity;
    expect(m.score).toBeNull();
    expect(m.maxSingleAnswerSwing).toBeGreaterThan(MAX_SINGLE_ANSWER_SWING);
    expect(m.wording).toMatch(/controls measured in executive mode: one answer could move it by up to \d+ points, more than the 20 allowed; the workshop gives the score/);
  });

  it('a well-spread set is shown, with the largest swing it allows', () => {
    // ARC3 executive: six controls weighted 3/2/2/3/2/2 (C 3 is a location control no single maturity answer sets); R1 moves 2/14.
    const r = run(ARCHETYPES.find(x => x.id === 'ARC3_US_HEALTHTECH_EU_CUSTOMERS').answers, 'executive');
    expect(r.maturity.controlsAssessed).toBe(6);
    expect(r.maturity).toMatchObject({ withheld: false, withheldReason: null, maxSingleAnswerSwing: 14.3 });
    expect(r.maturity.score).not.toBeNull();
    for (const x of ARCHETYPES) for (const mode of ['executive', 'workshop'] as const) {
      const m = run(x.answers, mode).maturity;
      expect(m.withheldReason, `${x.id} ${mode}`).toBeNull();
      expect(m.maxSingleAnswerSwing, `${x.id} ${mode}`).toBeLessThanOrEqual(15);
    }
  });

  it('exactly 20 points is allowed; the guard withholds only above it', () => {
    // Any shown result whose largest share is exactly 20 (for example 2 of 10) keeps its number.
    const exact = [...SAMPLES, ...S4_CALIBRATION_CORPUS].flatMap(a => (['executive', 'workshop'] as const).map(mode => run(a, mode)))
      .filter(r => r.maturity.maxSingleAnswerSwing === 20 && r.maturity.controlsAssessed >= MIN_SCORED_CONTROLS);
    expect(exact.length).toBeGreaterThan(0);
    for (const r of exact) expect([r.maturity.withheldReason, r.maturity.score == null]).toEqual([null, false]);
  });

  it('the client view and both report editions carry the reason', async () => {
    const { clientView, sovereignIqReport } = await import('../src/accelerators/sovereign-iq/v4');
    const r = run(SAMPLES[139]);
    expect(clientView(r).maturity).toMatchObject({ score: null, withheld: true, withheldReason: 'single_answer_swing', maxSingleAnswerSwing: 25 });
    for (const edition of ['consultant', 'client'] as const) {
      const doc = sovereignIqReport(r, { client: 'Swing guard test', preparedBy: 'LTM', dataProvidedBy: 'Client', view: edition });
      const check = checkSovereignIqReport(doc, r, edition, DATE);
      expect(check.failures, edition).toEqual([]);
      const text = JSON.stringify(doc);
      expect(text, edition).toContain('One answer could move it too far for a reliable number');
      expect(text, edition).toContain('one answer could move it by up to 25 points');
      expect(text, edition).not.toContain('Too few controls required for a reliable number');
    }
  });
});

/* ------------------------------ Page data (S5) ------------------------------ */

describe('Sovereign IQ v4 page data', () => {
  it('the page\'s question file is up to date (npm run build:sovereign-iq-questions) and carries no scoring data', async () => {
    const { publicQuestionSchema } = await import('../src/accelerators/sovereign-iq/v4');
    const file = readFileSync(join(__dirname, '../../../Accelerators/assets/sovereign-iq/questions.json'), 'utf8');
    expect(JSON.parse(file)).toEqual(publicQuestionSchema());
    expect(file).not.toMatch(/"state"|"weight"|"applicability"|"when"/);
  });
  it('every question sits in exactly one step', async () => {
    const { STEPS } = await import('../src/accelerators/sovereign-iq/v4');
    const themes = STEPS.flatMap(s => s.themes as readonly string[]);
    for (const q of QUESTIONS) expect(themes.filter(t => t === q.theme), q.id).toHaveLength(1);
  });
});

/* ------------------- Industry Posture V1 rule changes (registry 1.2.0, questions 4.4.0) ------------------- */

describe('Sovereign IQ v4: Industry Posture V1 rule changes', () => {
  const ORDER = ['not_applicable', 'advisory', 'likely_confirm', 'applies'];
  const zone = (z: string, extra: Record<string, unknown> = {}) => ({
    A1: z, A2: { entity: [z], people: [z] }, A4: { staff_band: '250plus', turnover_band_eur: '1bn_10bn' },
    A5: { balance_sheet_band_eur: 'gt43m' }, D1: ['personal'], P1: ['aws'], ...extra
  });
  const small = { A4: { staff_band: 'lt50', turnover_band_eur: 'lt10m' }, A5: { balance_sheet_band_eur: 'le10m' } };
  const regime = (answers: any, id: string, mode: 'executive' | 'workshop' = 'workshop') => {
    const x = run(answers, mode).regimes.find(r => r.regime === id)!;
    return `${x.grade} ${x.rule}`;
  };

  it('a small EU telecoms operator is not graded out of NIS2 when B2 is not answered (EU_NIS2.12); B2 "none" still is; a large one applies', () => {
    const t = zone('eea', { A3: 'telecom', ...small });
    expect(regime(t, 'EU_NIS2', 'executive')).toBe('likely_confirm EU_NIS2.12');
    expect(regime(t, 'EU_NIS2')).toBe('likely_confirm EU_NIS2.12');
    expect(regime({ ...t, B2: { self_class: 'not_assessed', special_type: 'none' } }, 'EU_NIS2')).toBe('not_applicable EU_NIS2.10');
    expect(regime({ ...t, B2: { self_class: 'not_assessed', special_type: 'public_ecomms' } }, 'EU_NIS2')).toBe('applies EU_NIS2.5');
    expect(regime(zone('eea', { A3: 'telecom' }), 'EU_NIS2')).toBe('applies EU_NIS2.8');
    expect(regime(zone('eea', { A3: 'digital_infrastructure', ...small }), 'EU_NIS2', 'executive')).toBe('likely_confirm EU_NIS2.13');
  });

  it('a telecoms provider outside the EU serving EU customers is asked to confirm (EU_NIS2.14, consultant-only)', () => {
    const r = run(zone('us', { A3: 'telecom', A2: { entity: ['us'], people: ['us', 'eea'] } }));
    const x = r.regimes.find(y => y.regime === 'EU_NIS2')!;
    expect(`${x.grade} ${x.rule}`).toBe('likely_confirm EU_NIS2.14');
    expect(x.consultantOnly).toBe(true);
  });

  it('a UK telecoms operator gets neither UK NIS nor the UK Bill; an Australian one with B3 blank gets SOCI likely (AU_SOCI.2)', () => {
    expect(regime(zone('uk', { A3: 'telecom' }), 'UK_NIS')).toBe('not_applicable null');
    expect(regime(zone('uk', { A3: 'telecom' }), 'UK_CSR_BILL')).toBe('not_applicable null');
    expect(regime(zone('au', { A3: 'telecom' }), 'AU_SOCI')).toBe('likely_confirm AU_SOCI.2');
    expect(run(zone('au', { A3: 'telecom' })).asked).toContain('B3');
  });

  it('HKMA: a stated authorisation applies, and grades no lower than sector alone (H1)', () => {
    expect(regime(zone('hk', { A3: 'banking' }), 'HK_HKMA')).toBe('likely_confirm HK_HKMA.2');
    expect(regime(zone('hk', { A3: 'banking', B1: ['hk_hkma_authorised'] }), 'HK_HKMA')).toBe('applies HK_HKMA.1');
  });

  it('PRA SS2/21 from sector alone, but not for a firm that says it is FCA solo-regulated (M2)', () => {
    expect(regime(zone('uk', { A3: 'insurance' }), 'UK_PRA_SS2_21')).toBe('likely_confirm UK_PRA_SS2_21.2');
    expect(regime(zone('uk', { A3: 'insurance', B1: ['uk_fca_solo_regulated'] }), 'UK_PRA_SS2_21')).toBe('not_applicable null');
  });

  it('B1 us_federal_banking_supervised is accepted by the contract', () => {
    expect(parseSovereignIqV4Input({ mode: 'workshop', assessmentDate: DATE, answers: zone('us', { A3: 'banking', B1: ['us_federal_banking_supervised'] }) }).ok).toBe(true);
  });

  /**
   * Where a stated flag lowers a grade on purpose: each is an exclusion the law or the question design sets.
   * - EU_NIS2 by an EU financial-entity flag: DORA is the sector-specific act (NIS2 Art. 4; EU_NIS2.7, CLM-SOV-027).
   * - UK_PRA_SS2_21 by uk_fca_solo_regulated: an FCA solo-regulated firm is not PRA-authorised (CLM-SOV-276).
   * - UK_NIS and AU_SOCI by any B3 answer: their sector-only rules ask the respondent to confirm while B3 is
   *   unanswered; a B3 answer states the regimes the firm is under, so the rule that applies is the stated one.
   */
  const INTENDED_EXCLUSION = (regime: string, q: string, flag: string) =>
    (regime === 'EU_NIS2' && q === 'B1' && /^eu_(credit_institution|investment_firm|insurer|payment_emi|casp|other_financial)$/.test(flag)) ||
    (regime === 'UK_PRA_SS2_21' && q === 'B1' && flag === 'uk_fca_solo_regulated') ||
    ((regime === 'UK_NIS' || regime === 'AU_SOCI') && q === 'B3');

  it('adding a B1 or B3 flag never lowers any regime\'s grade, except the listed exclusions (stating a licence never makes a regime look less relevant)', () => {
    const b1 = optionValues(QUESTIONS.find(q => q.id === 'B1')).filter(v => v !== 'none' && v !== 'unknown');
    const b3 = optionValues(QUESTIONS.find(q => q.id === 'B3')).filter(v => v !== 'none' && v !== 'unknown');
    const sectors = optionValues(QUESTIONS.find(q => q.id === 'A3')).filter(v => v !== 'unknown');
    const bad: string[] = [];
    for (const z of ['eea', 'uk', 'us', 'sg', 'au', 'in', 'hk', 'jp', 'cn']) for (const A3 of sectors) {
      const base = zone(z, { A3, ...(z === 'us' ? { A7: ['CA', 'NY'] } : {}), ...(z === 'eea' ? { A6: ['DE', 'FR'] } : {}) });
      const before = new Map(run(base).regimes.map(r => [r.regime, ORDER.indexOf(r.grade)]));
      for (const [q, flags] of [['B1', b1], ['B3', b3]] as const) for (const f of flags) {
        for (const r of run({ ...base, [q]: [f] }).regimes) {
          if (ORDER.indexOf(r.grade) < before.get(r.regime)! && !INTENDED_EXCLUSION(r.regime, q, f)) bad.push(`${z} ${A3} ${q}=${f}: ${r.regime} ${r.grade} (${r.rule})`);
        }
      }
    }
    expect(bad).toEqual([]);
  }, 120_000);
});
