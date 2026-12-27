/**
 * Phase 3 scoring audit: one adapter per engine.
 * Each adapter knows how to generate a valid random questionnaire, how to vary one question across all of its
 * possible answers, and which headline numbers and bands a CIO actually sees.
 */
import { evaluateStrategyIq } from '../src/accelerators/strategy-iq/evaluate';
import strategyKb from '../src/accelerators/strategy-iq/knowledge-base.json' with { type: 'json' };
import { evaluateCloudIq } from '../src/accelerators/cloud-iq/evaluate';
import cloudKb from '../src/accelerators/cloud-iq/knowledge-base.json' with { type: 'json' };
import { evaluateFinOpsIqV3, QUESTIONS as FIQ3_QUESTIONS, type Facts as Fiq3Facts, type Mode as Fiq3Mode } from '../src/accelerators/finops-iq/v3';
import { evaluateResilienceIq } from '../src/accelerators/resilience-iq/evaluate';
import { resilienceKnowledge } from '../src/accelerators/resilience-iq/knowledge';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { QUESTIONS as SOV_QUESTIONS, evaluateSovereignIqV4 } from '../src/accelerators/sovereign-iq/v4/evaluate';
import { evaluateWellArchitectedIq, questionPlan as waiqPlan, QUESTION as WAIQ_QUESTION } from '../src/accelerators/well-architected-iq';

export type Rng = () => number;
export function rng(seed: number): Rng {
  let x = seed >>> 0 || 1;
  return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
const pick = <T>(r: Rng, a: T[]) => a[Math.floor(r() * a.length)];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

export interface Headline {
  /** Shown to the client; the audit checks it against `scale`. */
  name: string;
  scale: [number, number];
  /** Higher = better posture/maturity (used for the missing-data bias check). Null for money or exposure. */
  higherIsBetter: boolean | null;
  get: (result: any, input: any) => number | null;
}

export interface Adapter {
  id: string;
  name: string;
  questions: Array<{ id: string; label: string }>;
  random: (r: Rng) => any;
  /** Every distinct answer this question can take (a manageable set for multi-selects). */
  variants: (qid: string) => unknown[];
  withAnswer: (input: any, qid: string, value: unknown) => any;
  withoutAnswer: (input: any, qid: string) => any;
  evaluate: (input: any) => any;
  headlines: Headline[];
  /** Band label shown with the main score, and every band the engine can produce. */
  band?: { get: (result: any) => string; all: string[] };
  /** The best and worst answers a client could give, to test band reachability. */
  extremes: { best: () => any; worst: () => any };
  /**
   * Extra questionnaires to vary one answer from, besides the random ones. An engine that rates by the weakest answer
   * needs uniform baselines: from a random base one answer rarely moves the minimum, so it would read as dead.
   */
  sensitivityBases?: () => any[];
}

const setAnswer = (input: any, qid: string, value: unknown) => ({ ...input, answers: { ...input.answers, [qid]: value } });
const dropAnswer = (input: any, qid: string) => { const a = { ...input.answers }; delete a[qid]; return { ...input, answers: a }; };
const subsets = (n: number) => [[], ...range(n).map(i => [i]), range(n)];

/* ------------------------------- Strategy IQ ------------------------------- */
const STR: any = strategyKb;
function strVariants(q: any): unknown[] {
  switch (q.type) {
    case 'single_select': return range(q.opts.length);
    case 'multi_select': return subsets(q.opts.length);
    case 'slider': { const { min, max } = q.sliderConfig; return [min, (min + max) / 2, max]; }
    case 'rating_matrix': return [1, 3, 5].map(v => Object.fromEntries(q.subItems.map((s: any) => [s.id, v])));
    case 'drag_rank': return [q.rankItems.map((x: any) => x.id), q.rankItems.map((x: any) => x.id).reverse()];
    default: return [];
  }
}
const strExtreme = (best: boolean) => ({
  answers: Object.fromEntries(STR.questions.map((q: any) => {
    switch (q.type) {
      case 'single_select': return [q.id, best ? q.opts.length - 1 : 0];
      case 'multi_select': return [q.id, best ? range(q.opts.length) : []];
      case 'slider': return [q.id, best ? q.sliderConfig.max : q.sliderConfig.min];
      case 'rating_matrix': return [q.id, Object.fromEntries(q.subItems.map((s: any) => [s.id, best ? 5 : 1]))];
      default: return [q.id, q.rankItems.map((x: any) => x.id)];
    }
  })),
  intake: { itSpend: 100_000_000 }
});

/* -------------------------------- Cloud IQ --------------------------------- */
const CLD: any = cloudKb;
function cldVariants(q: any): unknown[] {
  const n = (q.opts || []).length;
  switch (q.type) {
    case 'single': return range(n);
    case 'multi': return subsets(n).map(s => (q.max ? s.slice(0, q.max) : s));
    case 'cards': return q.multi ? [[], [0], [n - 1], range(Math.min(n, q.max ?? n))] : range(n);
    case 'slider': return range(q.scale.length);
    case 'rank': return [q.opts.slice(), q.opts.slice().reverse()];
    case 'tf': return [true, false];
    default: return [];
  }
}
const cldExtreme = (best: boolean) => ({
  answers: Object.fromEntries(CLD.questions.filter((q: any) => q.maturity || q.maturityCount || q.maturityTF).map((q: any) => {
    const n = (q.opts || q.scale || []).length;
    if (q.maturityTF) return [q.id, best];
    if (q.maturityCount) return [q.id, best ? range(n).slice(0, q.max ?? n) : []];
    return [q.id, best ? n - 1 : 0];
  })),
  session: { mode: 'workshop' }
});

/* ------------------------------ FinOps IQ v3 ------------------------------- */
// Facts are fixed per mode so the audit varies answers only. The workshop estate selects every scope, and leaves
// commitment coverage unknown, so every maturity question (including scope-conditional and follow-up ones) can be asked.
// Executive mode also uses a Tier 3 estate with AI in scope and fast growth (F3 review M9), so every verdict band,
// including "Act now", is reachable; random questionnaires draw from both executive estates.
// Value bases (F4) are exact and fixed too, so the value headlines vary with the answers only (OP-06 in executive mode).
const FIQ3_BASE = { computeShare: { exact: 0.6 }, steadyStateShare: { exact: 0.65 }, eligibleCoverage: { exact: 0.3 }, nonProdShare: { exact: 0.3 } };
const FIQ3_COST = { internalRate: { exact: 12_000 } };
const FIQ3_EXEC_TIER3: Fiq3Facts = {
  org: { currency: 'USD', consumingUnits: '20+' },
  footprint: { publicCloudProviders: ['aws', 'azure'], scopes: ['public_cloud', 'ai_api', 'saas'] },
  spend: { byScope: { aws: { exact: 60_000_000 }, azure: { exact: 20_000_000 } }, growth12m: 30 },
  base: FIQ3_BASE, cost: FIQ3_COST
};
const FIQ3_FACTS: Record<Fiq3Mode, Fiq3Facts> = {
  executive: {
    org: { currency: 'USD', consumingUnits: '5-19' },
    footprint: { publicCloudProviders: ['aws'], scopes: ['public_cloud'] },
    spend: { byScope: { aws: { exact: 20_000_000 } }, growth12m: 10 },
    base: FIQ3_BASE, cost: FIQ3_COST
  },
  workshop: {
    org: { currency: 'USD', consumingUnits: '20+' },
    footprint: { publicCloudProviders: ['aws', 'azure'], scopes: ['public_cloud', 'data_centre', 'kubernetes', 'ai_api', 'saas', 'licensing'] },
    spend: { byScope: { aws: { exact: 40_000_000 }, azure: { exact: 20_000_000 } }, growth12m: 10 },
    base: { ...FIQ3_BASE, nonProdScheduledShare: { exact: 0.2 }, interruptionTolerantShare: { exact: 0.2 }, spotShare: { exact: 0.05 }, kubernetesSpend: { exact: 8_000_000 }, kubernetesRequestUtilisation: { exact: 0.4 } },
    evidence: {
      providerRecommendations: [
        { type: 'rightsizing', provider: 'aws', tool: 'AWS Cost Optimization Hub', deduplicated: true, annualEstimate: 1_200_000, exportDate: '2026-09-30' },
        { type: 'idle', provider: 'aws', tool: 'AWS Cost Optimization Hub', deduplicated: true, annualEstimate: 500_000, exportDate: '2026-09-30' }
      ],
      saasLicence: { unusedAnnualCost: 900_000, source: 'SaaS management report', measuredOn: '2026-09-30' }
    },
    cost: { ...FIQ3_COST, tooling: { exact: 200_000 } }
  }
};
/** Provider-tool exports are checked for age against the assessment date (THR-FIN-11). */
const FIQ3_DATE = '2026-10-14';
const FIQ3_REPORTS = ['cost_by_owner', 'forecast', 'anomaly_alerts', 'unit_cost_trend', 'commitment_coverage'];
const fiq3Questions = (mode: Fiq3Mode) => FIQ3_QUESTIONS.filter((q: any) => q.modes.includes(mode) && (q.kind === 'maturity' || q.kind === 'hypothesis'));
function fiq3Variants(q: any): unknown[] {
  if (q.id === 'UN-08') return [[], FIQ3_REPORTS.slice(0, 1), FIQ3_REPORTS.slice(0, 3), FIQ3_REPORTS, 'unknown'];
  const values = (q.options || []).map((o: any) => o.value);
  switch (q.answerType) {
    case 'single_select': return values;
    case 'multi_select': return [[], values.slice(0, 1), values];
    case 'rank': return [values, values.slice().reverse()];
    case 'allocation_100': return [{ engineering: 100 }, { nobody: 100 }];
    case 'open_text': return ['Notes'];
    default: return [];
  }
}
const fiq3Uniform = (mode: Fiq3Mode, level: string, facts: Fiq3Facts = FIQ3_FACTS[mode]) => ({
  mode, assessmentDate: FIQ3_DATE, facts,
  answers: Object.fromEntries(fiq3Questions(mode).filter((q: any) => q.kind === 'maturity')
    .map((q: any) => [q.id, q.id === 'UN-08' ? ({ run: FIQ3_REPORTS, walk: FIQ3_REPORTS.slice(0, 3), crawl: FIQ3_REPORTS.slice(0, 1) } as any)[level] : level]))
});
/**
 * The workshop estate without measured evidence or measured shares. It widens the workshop value range; no maturity
 * answer moves workshop value (value comes from measured inputs there), which the fact pseudo-questions below show.
 */
const FIQ3_WORKSHOP_UNMEASURED: Fiq3Facts = { ...FIQ3_FACTS.workshop, base: FIQ3_BASE, evidence: undefined, cost: FIQ3_COST };
const fiq3Extreme = (mode: Fiq3Mode, level: 'run' | 'not_yet') => ({
  mode, assessmentDate: FIQ3_DATE, facts: mode === 'executive' && level === 'not_yet' ? FIQ3_EXEC_TIER3 : FIQ3_FACTS[mode],
  answers: Object.fromEntries(fiq3Questions(mode).filter((q: any) => q.kind === 'maturity')
    .map((q: any) => [q.id, q.id === 'UN-08' ? (level === 'run' ? FIQ3_REPORTS : []) : level]))
});
/**
 * Fact pseudo-questions (F5 review M4): the audit varies scope and value-base facts as well as answers, so fact-driven
 * behaviour (unknown spend, units or growth; unknown value shares) shows in sensitivity and missing data. "Unanswered"
 * for a fact means unknown.
 */
const SHARE_VARIANTS = [{ band: [0, 0.25] }, { band: [0.25, 0.49] }, { band: [0.5, 0.74] }, { band: [0.75, 1] }, { unknown: true }];
const FIQ3_FACT_QUESTIONS: Record<string, { label: string; path: string; variants: unknown[]; unknown: unknown }> = {
  'fact:SC-04 aws': { label: 'SC-04 AWS annual spend', path: 'spend.byScope.aws', variants: [{ exact: 5e6 }, { exact: 3e7 }, { exact: 1e8 }], unknown: { unknown: true } },
  'fact:SC-05': { label: 'SC-05 spend growth', path: 'spend.growth12m', variants: [-10, 10, 30], unknown: 'unknown' },
  'fact:SC-07 units': { label: 'SC-07 consuming units', path: 'org.consumingUnits', variants: ['1', '2-4', '5-19', '20+'], unknown: 'unknown' },
  'fact:VB-01 compute': { label: 'VB-01 compute share', path: 'base.computeShare', variants: SHARE_VARIANTS.slice(0, 4), unknown: { unknown: true } },
  'fact:VB-01 non-production': { label: 'VB-01 non-production share', path: 'base.nonProdShare', variants: SHARE_VARIANTS.slice(0, 4), unknown: { unknown: true } },
  'fact:VB-02 coverage': { label: 'VB-02 eligible coverage', path: 'base.eligibleCoverage', variants: SHARE_VARIANTS.slice(0, 4), unknown: { unknown: true } }
};
function setFact(input: any, qid: string, value: unknown) {
  const q = FIQ3_FACT_QUESTIONS[qid];
  const facts = JSON.parse(JSON.stringify(input.facts));
  const keys = q.path.split('.');
  const parent = keys.slice(0, -1).reduce((o: any, k) => (o[k] ??= {}), facts);
  parent[keys[keys.length - 1]] = value;
  return { ...input, facts };
}
const fiq3WithAnswer = (input: any, qid: string, value: unknown) => (qid in FIQ3_FACT_QUESTIONS ? setFact(input, qid, value) : setAnswer(input, qid, value));
const fiq3WithoutAnswer = (input: any, qid: string) => (qid in FIQ3_FACT_QUESTIONS ? setFact(input, qid, FIQ3_FACT_QUESTIONS[qid].unknown) : dropAnswer(input, qid));

function fiq3Adapter(mode: Fiq3Mode): Adapter {
  const qs = fiq3Questions(mode);
  const byId = new Map(qs.map((q: any) => [q.id, q]));
  const capabilities = mode === 'executive' ? 8 : 22;
  const gapFindings = (r: any, severities: string[]) => r.findings.filter((f: any) => severities.includes(f.severity)).length;
  const headlines: Headline[] = [
    { name: `Capabilities at or above target (0-${capabilities})`, scale: [0, capabilities], higherIsBetter: true, get: r => r.headline.atOrAboveTarget },
    { name: 'Total capability gap (levels)', scale: [0, 3 * capabilities], higherIsBetter: false, get: r => r.capabilities.reduce((t: number, c: any) => t + Math.max(0, c.gap ?? 0), 0) },
    // Findings: one per capability gap, DECISION-01 and -02, and (F4) lever and scope-confirmation findings.
    { name: 'Critical + high findings', scale: [0, capabilities + 12], higherIsBetter: false, get: r => gapFindings(r, ['Critical', 'High']) },
    { name: 'Findings', scale: [0, capabilities + 12], higherIsBetter: false, get: r => r.findings.length },
    // Value (F4), on a scale of the 29% global cap on the largest estate's spend. Marked higher-is-better only so the
    // missing-data check flags any blank that raises the value (a blank must never flatter the value, DESIGN.md 10.9).
    { name: 'Value expected (gross run-rate)', scale: [0, 0.29 * 80_000_000], higherIsBetter: true, get: r => (r.value.moneyShown ? r.value.totals.expected.grossRunRate.value : null) },
    { name: 'Value upper (gross run-rate)', scale: [0, 0.29 * 80_000_000], higherIsBetter: true, get: r => (r.value.moneyShown ? r.value.totals.upper.grossRunRate.value : null) }
  ];
  if (mode === 'executive') headlines.unshift({ name: 'Need index (0-100)', scale: [0, 100], higherIsBetter: false, get: r => r.needVerdict.needIndex });
  return {
    id: `finops-iq-v3-${mode}`, name: `FinOps IQ v3 (${mode} mode)`,
    questions: [...qs.map((q: any) => ({ id: q.id, label: q.text })), ...Object.entries(FIQ3_FACT_QUESTIONS).map(([id, q]) => ({ id, label: q.label }))],
    random: r => ({ mode, assessmentDate: FIQ3_DATE, facts: r() < 0.5 ? (mode === 'executive' ? FIQ3_EXEC_TIER3 : FIQ3_WORKSHOP_UNMEASURED) : FIQ3_FACTS[mode], answers: Object.fromEntries(qs.filter(() => r() < 0.85).map((q: any) => [q.id, pick(r, fiq3Variants(q))])) }),
    variants: id => (id in FIQ3_FACT_QUESTIONS ? FIQ3_FACT_QUESTIONS[id].variants : fiq3Variants(byId.get(id))),
    withAnswer: fiq3WithAnswer, withoutAnswer: fiq3WithoutAnswer,
    evaluate: i => evaluateFinOpsIqV3(i),
    headlines,
    ...(mode === 'executive' ? { band: { get: (r: any) => r.needVerdict.bandLabel, all: ['Lightweight practices sufficient at current scale', 'Targeted improvements needed now', 'Material exposure: act this year', 'Act now'] } } : {}),
    extremes: { best: () => fiq3Extreme(mode, 'run'), worst: () => fiq3Extreme(mode, 'not_yet') },
    // Uniform baselines (follow-ups are asked only after a weak answer, hence Walk and Crawl too), on each estate.
    sensitivityBases: () => (['run', 'walk', 'crawl'] as const).flatMap(level =>
      [FIQ3_FACTS[mode], mode === 'executive' ? FIQ3_EXEC_TIER3 : FIQ3_WORKSHOP_UNMEASURED].map(f => fiq3Uniform(mode, level, f)))
  };
}

/* ------------------------------ Resilience IQ ------------------------------ */
// A completed assessment: every executive question answered (as the page requires) and, because the engine
// withholds a result until triggered follow-ups are answered, each advisory question answered with probability 0.8.
const RIQ_BANK: any = resilienceKnowledge.questionBank;
const RIQ_SCORES: any = (resilienceKnowledge.scoringModel as any).question_scoring;
const RIQ_QUESTIONS: any[] = [...RIQ_BANK.executive_questions, ...RIQ_BANK.advisory_questions];
function riqVariants(q: any): unknown[] {
  const type = q.ui?.interaction || q.type;
  if (type === 'matrix') return q.ui.columns.map((c: string) => Object.fromEntries(q.ui.rows.map((row: string) => [row, c])));
  if (type === 'multi_select') return [...q.options.map((o: string) => [o]), q.options.slice()];
  return q.options.slice();
}
function riqRandom(r: Rng) {
  const answers: Record<string, unknown> = {};
  for (const q of RIQ_BANK.executive_questions) answers[q.id] = pick(r, riqVariants(q));
  for (const q of RIQ_BANK.advisory_questions) if (r() < 0.8) answers[q.id] = pick(r, riqVariants(q));
  return { answers };
}
function riqExtreme(best: boolean) {
  const answers: Record<string, unknown> = {};
  for (const q of RIQ_BANK.executive_questions) {
    const table = RIQ_SCORES[q.id]?.scores;
    const opts: string[] = q.options.filter((o: string) => o !== 'Unknown' || !/EX-0[234]/.test(q.id));
    if ((q.ui?.interaction || q.type) === 'matrix') answers[q.id] = Object.fromEntries(q.ui.rows.map((row: string) => [row, best ? 'Validated' : 'No mapping']));
    else if (q.type === 'multi_select') answers[q.id] = [q.options[0]];
    else if (table) answers[q.id] = opts.reduce((m, o) => ((best ? (table[o] ?? 0) > (table[m] ?? 0) : (table[o] ?? 100) < (table[m] ?? 100)) ? o : m));
    else answers[q.id] = opts[0];
  }
  return { answers };
}

/* -------------------------------- Cost IQ ---------------------------------- */
// The questions shown for the default focus areas and a mixed estate, so every scored question can be asked. A random
// questionnaire answers most of them; extremes pick, per question, the answer the engine scores highest or lowest.
const requireCjs = createRequire(import.meta.url);
const COST_ENGINE = requireCjs('../src/accelerators/cost-iq/evaluate.cjs');
const COST_CANON = requireCjs('../src/accelerators/cost-iq/canon/costiq-engine-v10.cjs');
const COST_CFG = requireCjs('../src/accelerators/cost-iq/canon/config/master-v6.6.json');
const COST_AREAS: string[] = COST_CFG.settings.selection.defaultAreas;
const COST_TRIGGERS: any[] = Object.values<any[]>(requireCjs('../src/accelerators/cost-iq/canon/config/finding-activation-calibration-v7.1.1.json').findingActivation).flat();
const COST_FOOTPRINT = ['ON_PREM', 'PUBLIC_CLOUD', 'SAAS', 'SOFTWARE', 'EXTERNAL', 'AI', 'VMWARE', 'COLO', 'END_USER', 'NETWORK', 'DATA'];
const COST_BASE = { 'CORE-01': COST_FOOTPRINT, 'CORE-16': 'TRUE' };
const COST_SHOWN: Set<string> = COST_CANON.shownQuestionIds(COST_CFG, COST_AREAS, COST_BASE);
const COST_QS: any[] = COST_CFG.questions.filter((q: any) => COST_SHOWN.has(q.id) && q.id !== 'CORE-01' && q.id !== 'CORE-16');
function costVariants(q: any): unknown[] {
  // A multi-select scored by its combination (9.0.0, CORE-19) also gets every option except its "none" and "Don't know" options.
  const all = (q.options || []).map((o: any) => o.id), some = all.filter((id: string) => id !== q.scoring?.noneOption && id !== 'UNKNOWN');
  if (all.length) return q.interaction === 'multi-select' ? [[], [all[0]], all, ...(some.length < all.length ? [some] : [])] : all;
  if (q.interaction === 'stars') return [1, 3, 5];
  if (['slider', 'range'].includes(q.interaction)) return [0, 50, 100];
  return [];
}
const costExtreme = (best: boolean) => ({
  answers: {
    ...COST_BASE,
    ...Object.fromEntries(COST_QS.map(q => {
      const vs = costVariants(q).map(v => [v, COST_ENGINE && COST_CANON.scoreQuestion(q, v, {})] as const).filter(([, sc]) => typeof sc === 'number');
      // A question that raises findings without scoring (9.7.0: ADP-06, ADP-11) takes the answer that raises the fewest calibrated
      // findings for the best client and the most for the worst; any other unscored question keeps its first answer.
      if (!vs.length) {
        const all = costVariants(q), hits = (v: unknown) => COST_TRIGGERS.filter((t: any) => t.questionId === q.id && (t.type === 'option' ? (Array.isArray(v) ? v : [v]).some(x => (t.triggerOptions || []).includes(String(x))) : t.operator === 'lt' ? Number(v) < Number(t.value) : t.operator === 'gt' ? Number(v) > Number(t.value) : (t.triggerAnswers || []).includes(Number(v)))).length;
        if (!all.some(v => hits(v))) return [q.id, all[0]];
        return [q.id, all.filter(v => v !== 'UNKNOWN').reduce((x, y) => ((best ? hits(y) < hits(x) : hits(y) > hits(x)) ? y : x))];
      }
      const pickOne = vs.reduce((a, b) => ((best ? (b[1] as number) > (a[1] as number) : (b[1] as number) < (a[1] as number)) ? b : a));
      return [q.id, pickOne[0]];
    }).filter(([, v]) => v !== undefined))
  }
});
const costEval = (i: any) => COST_ENGINE.evaluateCostIq({ answers: i.answers, scope: { selectedAreas: COST_AREAS } });

/* ------------------------------- Sovereign IQ ------------------------------ */
// The v4 engine scores control maturity (0-100) from answers about the controls, and grades regimes from facts. The audit
// varies the maturity and scope answers; the random questionnaire is the one the unit tests use (every question answered,
// 12% left blank). Matrix questions (A2, D3, L2) have no variants here: they are structural and are set by the random draw.
const SOV_DATE = '2026-11-06';
const SOV_ZONES = ['eea', 'uk', 'ch', 'us', 'ca', 'in', 'sg', 'au', 'nz', 'jp', 'hk', 'kr', 'cn', 'other'];
const sovOptions = (x: any): string[] => (x.options ? x.options.map((o: any) => o.value) : x.optionsFrom ? sovOptions(SOV_QUESTIONS.find(q => q.id === x.optionsFrom)) : []);
const sovCompoundDefault = (q: any) => Object.fromEntries(q.fields.map((f: any) => [f.key, f.type === 'number_with_currency' ? { amount: 1_000_000_000, currency: 'EUR' } : f.type === 'single' ? sovOptions(f)[0] : null]));
function sovRandom(r: Rng) {
  const some = <T,>(xs: T[], n = 3) => [...new Set(Array.from({ length: 1 + Math.floor(r() * n) }, () => pick(r, xs)))];
  const a: Record<string, unknown> = {};
  for (const q of SOV_QUESTIONS) {
    // W4 (the client's rate) feeds only the cost-to-fix estimate, not a headline; skipped so the samples stay as approved.
    if (q.id === 'W4') continue;
    if (r() < 0.12) continue;
    if (q.type === 'single') a[q.id] = pick(r, sovOptions(q));
    else if (q.type === 'multi') a[q.id] = some(sovOptions(q).filter(v => v !== 'unknown' && v !== 'none'));
    else if (q.type === 'compound') a[q.id] = Object.fromEntries(q.fields.map((f: any) => [f.key, f.type === 'number_with_currency' ? { amount: Math.round(1e6 + r() * 5e9), currency: pick(r, ['EUR', 'USD', 'GBP']) } : f.type === 'single' ? pick(r, sovOptions(f)) : null]));
  }
  a.A2 = { entity: some(SOV_ZONES), people: some(SOV_ZONES) };
  const classes = (a.D1 as string[] | undefined) ?? ['personal'];
  a.D1 = classes;
  a.D3 = Object.fromEntries(classes.map(c => [c, { primary: some([...SOV_ZONES, 'unknown'], 2), backup: some([...SOV_ZONES, 'unknown'], 2) }]));
  if (r() < 0.6) a.L2 = Object.fromEntries(classes.map(c => [c, { level: pick(r, ['L0', 'L1', 'L2', 'L3', 'L4', 'unknown']), zones: some(SOV_ZONES, 2), platforms: some(sovOptions(SOV_QUESTIONS.find(q => q.id === 'P1')), 2) }]));
  return { answers: a };
}
function sovVariants(q: any): unknown[] {
  if (q.type === 'single') return sovOptions(q);
  if (q.type === 'multi') { const v = sovOptions(q).filter(x => x !== 'unknown' && x !== 'none'); return [[], v.slice(0, 1), v.slice(0, 3)]; }
  if (q.type === 'compound') { const f = q.fields.find((x: any) => x.type === 'single'); return f ? sovOptions(f).map(v => ({ ...sovCompoundDefault(q), [f.key]: v })) : []; }
  return [];
}
const SOV_MATURITY = SOV_QUESTIONS.filter(q => q.kind === 'maturity' && q.type === 'single' && q.options.some((o: any) => typeof o.state === 'number'));
const sovBase = () => JSON.parse(readFileSync(new URL('../../../docs/cio-readiness/sovereign-iq/design/archetypes.json', import.meta.url), 'utf8')).archetypes[0].answers as Record<string, unknown>;
const sovExtreme = (best: boolean) => {
  const answers = { ...sovBase() };
  for (const q of SOV_MATURITY) {
    const states = q.options.filter((o: any) => typeof o.state === 'number' && o.value !== 'risks_open').sort((x: any, y: any) => x.state - y.state);
    answers[q.id] = (best ? states[states.length - 1] : states[0]).value;
  }
  return { answers };
};

/* --------------------------- Well-Architected IQ ---------------------------- */
// Workshop mode, estate scope, one cloud, AI in production: all 64 estate questions are asked. Answers are the
// contract's answer objects; a rating carries its rationale.
const WAIQ_SETUP = { mode: 'workshop' as const, scope: 'estate' as const, clouds: ['aws' as const], aiUse: 'production' as const };
const WAIQ_QS = waiqPlan(WAIQ_SETUP).questions;
function waiqVariants(qid: string): unknown[] {
  const q: any = WAIQ_QUESTION.get(qid);
  const real = q.type === 'objective' ? q.options.map((o: any) => ({ value: o.id })) : range(5).map(v => ({ value: v, rationale: 'Audit rating' }));
  // One cloud: a question whose Not applicable is per cloud only cannot take it.
  return [...real, { value: 'unknown' }, ...(q.notApplicable && !q.notApplicable.perCloudOnly ? [{ value: 'na', rationale: 'Audit: does not apply' }] : [])];
}
const waiqAt = (qid: string, best: boolean) => { const v = waiqVariants(qid).filter((x: any) => x.value !== 'unknown' && x.value !== 'na'); return best ? v[v.length - 1] : v[0]; };
const waiqExtreme = (best: boolean) => ({ setup: WAIQ_SETUP, assessedOn: '2026-12-21', answers: Object.fromEntries(WAIQ_QS.map(q => [q.id, waiqAt(q.id, best)])) });
const waiqPillar = (id: string) => (r: any) => r.pillars.find((p: any) => p.id === id).score;
const WAIQ_ADAPTER: Adapter = {
  id: 'well-architected-iq', name: 'Well-Architected IQ (workshop, estate)',
  questions: WAIQ_QS.map(q => ({ id: q.id, label: q.text })),
  random: r => ({ setup: WAIQ_SETUP, assessedOn: '2026-12-21', answers: Object.fromEntries(WAIQ_QS.filter(() => r() < 0.85).map(q => [q.id, pick(r, waiqVariants(q.id))])) }),
  variants: waiqVariants,
  withAnswer: setAnswer, withoutAnswer: dropAnswer,
  evaluate: i => evaluateWellArchitectedIq(i),
  headlines: [
    // Core posture: AI readiness is reported on its own and has its own headline below (calibration K7).
    { name: 'Overall posture (0-4)', scale: [0, 4], higherIsBetter: true, get: r => r.overall.score },
    // Every pillar: a weight-1 control can move its pillar without moving the overall score at one decimal place.
    ...(['OPS', 'SEC', 'REL', 'PERF', 'COST', 'SUS', 'AUTO', 'AIR'].map(id => ({ name: `${id} pillar (0-4)`, scale: [0, 4] as [number, number], higherIsBetter: true, get: waiqPillar(id) }))),
    { name: 'Overall confidence (0-1)', scale: [0, 1], higherIsBetter: true, get: r => r.overall.confidence?.value ?? null },
    { name: 'Critical + high findings', scale: [0, 64], higherIsBetter: false, get: r => r.findings.filter((f: any) => f.severity === 'Critical' || f.severity === 'High').length }
  ],
  extremes: { best: () => waiqExtreme(true), worst: () => waiqExtreme(false) },
  // Uniform baselines: with the weakest-link cap, one answer from a random base often moves nothing.
  sensitivityBases: () => [1, 2, 3].map(lv => ({ setup: WAIQ_SETUP, assessedOn: '2026-12-21', answers: Object.fromEntries(WAIQ_QS.map(q => [q.id, (waiqVariants(q.id) as any[]).filter(x => x.value !== 'unknown' && x.value !== 'na')[lv]])) }))
};

export const ADAPTERS: Adapter[] = [
  {
    id: 'strategy-iq', name: 'Strategy IQ',
    questions: STR.questions.map((q: any) => ({ id: q.id, label: q.q })),
    random: r => ({ answers: Object.fromEntries(STR.questions.filter(() => r() < 0.85).map((q: any) => [q.id, pick(r, strVariants(q))])), intake: { itSpend: 100_000_000 } }),
    variants: id => strVariants(STR.questions.find((q: any) => q.id === id)),
    withAnswer: setAnswer, withoutAnswer: dropAnswer,
    evaluate: i => evaluateStrategyIq(i),
    headlines: [
      { name: 'Overall maturity (1-5)', scale: [1, 5], higherIsBetter: true, get: r => r.overall },
      { name: 'Alignment index (%)', scale: [0, 100], higherIsBetter: true, get: r => r.alignmentIndex },
      { name: 'Tech-debt drag (% of IT spend)', scale: [0, 100], higherIsBetter: false, get: r => r.debtDragPct },
      { name: 'Operating model maturity (1-5)', scale: [1, 5], higherIsBetter: true, get: r => r.deliveryMaturity },
      { name: 'Resilience (%)', scale: [0, 100], higherIsBetter: true, get: r => r.resilienceScore }
    ],
    band: { get: r => r.band, all: ['Nascent (At Severe Risk)', 'Emerging (Friction & Drift)', 'Established (Operational)', 'Advanced (Product-Led)', 'Leading'] },
    extremes: { best: () => strExtreme(true), worst: () => strExtreme(false) }
  },
  {
    id: 'cloud-iq', name: 'Cloud IQ',
    questions: CLD.questions.map((q: any) => ({ id: q.id, label: q.q })),
    random: r => ({ answers: Object.fromEntries(CLD.questions.filter(() => r() < 0.85).map((q: any) => [q.id, pick(r, cldVariants(q))])), session: { mode: 'workshop' } }),
    variants: id => cldVariants(CLD.questions.find((q: any) => q.id === id)),
    withAnswer: setAnswer, withoutAnswer: dropAnswer,
    evaluate: i => evaluateCloudIq(i),
    headlines: [
      { name: 'Overall maturity (1-5)', scale: [1, 5], higherIsBetter: true, get: r => r.overall },
      { name: 'Annual cost leakage ($)', scale: [0, Infinity], higherIsBetter: null, get: r => r.totalLeakage },
      { name: 'Peer delta', scale: [-4, 4], higherIsBetter: true, get: r => r.peerDelta }
    ],
    band: { get: r => r.band, all: ['Nascent', 'Emerging', 'Established', 'Advanced', 'Leading'] },
    extremes: { best: () => cldExtreme(true), worst: () => cldExtreme(false) }
  },
  fiq3Adapter('executive'),
  fiq3Adapter('workshop'),
  {
    id: 'resilience-iq', name: 'Resilience IQ',
    questions: RIQ_QUESTIONS.map((q: any) => ({ id: q.id, label: q.text })),
    random: riqRandom,
    variants: id => riqVariants(RIQ_QUESTIONS.find((q: any) => q.id === id)),
    withAnswer: setAnswer, withoutAnswer: dropAnswer,
    evaluate: i => evaluateResilienceIq(i.answers),
    headlines: [
      { name: 'Resilience posture (0-100)', scale: [0, 100], higherIsBetter: true, get: r => r.postureScore },
      { name: 'Risk-adjusted score (0-100)', scale: [0, 100], higherIsBetter: true, get: r => r.score }
    ],
    band: { get: r => r.rating ?? 'Withheld (incomplete)', all: ['Withheld (incomplete)', 'Critical Exposure', 'Fragile', 'Managed', 'Resilient', 'Adaptive'] },
    extremes: { best: () => riqExtreme(true), worst: () => riqExtreme(false) }
  },
  {
    id: 'cost-iq', name: 'Cost IQ',
    questions: COST_QS.map(q => ({ id: q.id, label: q.prompt })),
    random: r => ({ answers: { ...COST_BASE, ...Object.fromEntries(COST_QS.filter(() => r() < 0.85).map(q => [q.id, pick(r, costVariants(q))]).filter(([, v]) => v !== undefined)) } }),
    variants: id => costVariants(COST_QS.find(q => q.id === id)),
    withAnswer: setAnswer, withoutAnswer: dropAnswer,
    evaluate: costEval,
    headlines: [
      { name: 'Cost IQ (0-100)', scale: [0, 100], higherIsBetter: true, get: r => r.headlines.costIQ },
      { name: 'Value IQ (0-100)', scale: [0, 100], higherIsBetter: true, get: r => r.headlines.valueIQ }
    ],
    extremes: { best: () => costExtreme(true), worst: () => costExtreme(false) }
  },
  {
    id: 'sovereign-iq', name: 'Sovereign IQ',
    questions: SOV_QUESTIONS.filter(q => sovVariants(q).length).map(q => ({ id: q.id, label: q.text })),
    random: sovRandom,
    variants: id => sovVariants(SOV_QUESTIONS.find(q => q.id === id)),
    withAnswer: setAnswer, withoutAnswer: dropAnswer,
    evaluate: i => evaluateSovereignIqV4({ mode: 'workshop', answers: i.answers, assessmentDate: SOV_DATE }),
    headlines: [
      { name: 'Control maturity (0-100)', scale: [0, 100], higherIsBetter: true, get: r => r.maturity.score },
      // Scope facts (turnover, countries, sector) do not move maturity; they move which regimes apply and how large the statutory caps are.
      { name: 'Regimes graded "applies" (count)', scale: [0, 60], higherIsBetter: null, get: r => r.regimes.filter((g: any) => g.grade === 'applies').length },
      { name: 'Largest statutory cap (EUR)', scale: [0, Infinity], higherIsBetter: null, get: r => Math.max(0, ...r.exposure.regimes.map((e: any) => (e.cap ? e.cap.eur : 0))) }
    ],
    band: { get: r => r.maturity.band ?? 'Withheld (too few controls answered)', all: ['Exposed', 'Developing', 'Managed', 'Sovereign-ready', 'Withheld (too few controls answered)'] },
    extremes: { best: () => sovExtreme(true), worst: () => sovExtreme(false) }
  },
  WAIQ_ADAPTER
];
