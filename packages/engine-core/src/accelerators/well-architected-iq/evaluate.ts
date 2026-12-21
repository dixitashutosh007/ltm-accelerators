/**
 * Well-Architected IQ engine (W2): scores a consultant-led assessment from the catalogue.
 * Design: docs/well-architected-iq/W2-DESIGN.md (owner decisions D1-D7 accepted 21 Dec 2026).
 *
 * - The catalogue drives everything: controls, weights, scopes, options and the AI applicability profile are data.
 * - The mode selects which questions are asked; it never changes how an answer scores.
 * - Missing answers never flatter: Unknown and blank score level 0 and earn no confidence.
 * - Every constant is in engine-rules.json with the claim that labels it as an LTM heuristic.
 * - Pure and deterministic: the assessment date comes in with the input (the server sets it).
 */
import rules from './engine-rules.json' with { type: 'json' };
import { catalogue, CLOUDS, type WaiqControl, type WaiqQuestion } from './catalogue';

export const ENGINE_VERSION = '0.1.0';
export const RULES = rules;

export type Mode = 'executive' | 'workshop';
export type Scope = 'estate' | 'workload';
export type Cloud = typeof CLOUDS[number];
export type AiUse = 'none' | 'pilots' | 'production' | 'unknown';
export type Evidence = 'stated' | 'document' | 'automated';
/** Recorded for the coverage statement; the overlays that use them arrive in W5. */
export const INDUSTRIES = ['bfsi', 'healthcare', 'fmcg-rcg', 'media-entertainment', 'manufacturing', 'public-sector', 'other'] as const;
export const REGIONS = ['us', 'eu', 'uk', 'sa', 'ae', 'qa', 'mea-other'] as const;
export const AI_USES: readonly AiUse[] = ['none', 'pilots', 'production', 'unknown'];
export type Industry = typeof INDUSTRIES[number];
export type Region = typeof REGIONS[number];

export interface AnswerCore {
  /** An option id (objective), a level 0-4 (rating), 'unknown', or 'na' where the catalogue allows it. */
  value: string | number;
  evidence?: Evidence;
  document?: string;
  rationale?: string;
}
export interface Answer extends AnswerCore {
  /** A different answer for one cloud; clouds without an entry take the main answer. */
  byCloud?: Partial<Record<Cloud, AnswerCore>>;
  /** Follow-up id -> option id. Never scored. */
  followUps?: Record<string, string>;
}
export interface WaiqSetup {
  mode: Mode;
  scope: Scope;
  clouds: Cloud[];
  cloudShares?: Partial<Record<Cloud, number>>;
  aiUse: AiUse;
  industry?: Industry;
  regions?: Region[];
}
export interface WaiqInput {
  setup: WaiqSetup;
  answers: Record<string, Answer>;
  /** ISO date, set by the server. */
  assessedOn: string;
}

export type AnswerKind = 'level' | 'unknown' | 'blank' | 'na';
export type Band = 'High' | 'Medium' | 'Low';
export type Severity = 'Critical' | 'High' | 'Medium' | 'Low';

export interface AppliedRule { rule: string; from: number; to: number; reason: string }
export interface CloudControl {
  answer: AnswerKind;
  /** The level the answer states, before rules between controls. Null for unknown, blank and na. */
  level: number | null;
  /** The level used in scores: after rules; 0 for unknown and blank; null for na. */
  scoredLevel: number | null;
  evidence: Evidence | null;
  rationale?: string;
  document?: string;
  appliedRules: AppliedRule[];
  gap: number | null;
}
export interface Confidence { value: number; band: Band; lowBecause: string[] }
/** cap.binds: the cap lowered the score (the weighted mean was above it). */
export interface PillarCloud { rated: boolean; score: number | null; confidence: Confidence | null; cap: { value: number; by: string[]; binds: boolean } | null }
export interface PillarResult {
  id: string;
  name: string;
  assessed: boolean;
  rated: boolean;
  score: number | null;
  confidence: Confidence | null;
  cap: { value: number; by: Array<{ control: string; clouds: Cloud[] }>; binds: boolean } | null;
  weakestCloud: Cloud | null;
  notRatedClouds: Cloud[];
  byCloud: Partial<Record<Cloud, PillarCloud>>;
}
export interface ControlResult {
  id: string;
  pillar: string;
  title: string;
  weight: number;
  target: number;
  question: string;
  byCloud: Partial<Record<Cloud, CloudControl>>;
  followUps: FollowUpAnswer[];
}
export interface FollowUpAnswer { id: string; text: string; answer: string; flag?: string }
export interface Finding {
  control: string;
  pillar: string;
  title: string;
  clouds: Cloud[];
  answer: AnswerKind;
  level: number;
  target: number;
  gap: number;
  weight: number;
  priority: number;
  severity: Severity;
  today: string;
  nextStep: string;
  appliedRules: AppliedRule[];
  followUps: FollowUpAnswer[];
  flags: string[];
  alsoCovers: string[];
}
export interface WorksWell { control: string; pillar: string; title: string; clouds: Cloud[]; level: number; evidence: Evidence }
export interface WaiqResult {
  engineVersion: string;
  rulesVersion: string;
  catalogueVersion: string;
  catalogueStatus: string;
  assessedOn: string;
  mode: Mode;
  scope: Scope;
  clouds: Cloud[];
  cloudShares: Partial<Record<Cloud, number>>;
  aiUse: AiUse;
  overall: { score: number | null; confidence: Confidence | null; ratedPillars: string[]; notAssessed: string[] };
  pillars: PillarResult[];
  controls: ControlResult[];
  findings: Finding[];
  worksWell: WorksWell[];
  advice: Array<{ control: string; title: string; statement: string }>;
  coverage: {
    asked: number;
    answered: number;
    notInScope: string[];
    notInMode: string[];
    notApplicable: Array<{ control: string; clouds: Cloud[]; rationale: string }>;
    unknown: string[];
    notAnswered: string[];
    pillarsNotAssessed: Array<{ pillar: string; reason: string }>;
    pillarsNotRated: Array<{ pillar: string; clouds: Cloud[] }>;
    adviceOnly: string[];
    overlaysNotApplied: Array<{ kind: 'industry' | 'region'; value: string }>;
    heuristics: string[];
  };
}

/* ----------------------------- catalogue views ----------------------------- */

const CONTROL = new Map(catalogue.controls.map(c => [c.id, c]));
const QUESTION_OF = new Map(catalogue.questions.map(q => [q.control, q]));
export const QUESTION = new Map(catalogue.questions.map(q => [q.id, q]));
const R: any = rules;
const TARGET: number = R.targetLevel.value;

export const round1 = (n: number) => Math.round(n * 10 + 1e-9) / 10;
const round2 = (n: number) => Math.round(n * 100 + 1e-9) / 100;

/** Which controls the set-up asks, and why the others are not asked. Shared by the engine, contract and page asset. */
export function questionPlan(setup: Pick<WaiqSetup, 'mode' | 'scope' | 'aiUse'>) {
  const asked: WaiqControl[] = [];
  const notInScope: string[] = [];
  const notInMode: string[] = [];
  const adviceOnly: string[] = [];
  const notAssessed: string[] = [];
  for (const p of catalogue.pillars) {
    const profile = p.applicability
      ? (p.applicability.options.find(o => o.id === setup.aiUse)?.scored ?? 'all')   // 'unknown' scores all (unknownEffect)
      : 'all';
    for (const id of p.controls) {
      const c = CONTROL.get(id)!;
      if (c.scope !== 'both' && c.scope !== setup.scope) { notInScope.push(id); continue; }
      if (setup.mode === 'executive' && !c.executive.includes(setup.scope)) { notInMode.push(id); continue; }
      if (profile === 'none') { notAssessed.push(id); continue; }
      if (Array.isArray(profile) && !profile.includes(id)) { adviceOnly.push(id); continue; }
      asked.push(c);
    }
  }
  return { asked, questions: asked.map(c => QUESTION_OF.get(c.id)!), notInScope, notInMode, adviceOnly, notAssessed };
}

/** The follow-ups a question offers under this set-up and answer (workshop mode only). */
export function followUpsAsked(q: WaiqQuestion, setup: Pick<WaiqSetup, 'mode' | 'clouds'>, answer: Answer | undefined) {
  if (setup.mode !== 'workshop') return [];
  const values = answer ? [answer.value, ...Object.values(answer.byCloud ?? {}).map(a => a!.value)] : [];
  return (q.followUps ?? []).filter(f => {
    const w = f.askWhen;
    if ('answerIn' in w) return values.some(v => typeof v === 'string' && w.answerIn.includes(v));
    if ('cloudsAtLeast' in w) return setup.clouds.length >= w.cloudsAtLeast;
    return true;
  });
}

/* --------------------------------- scoring --------------------------------- */

function resolve(q: WaiqQuestion, a: AnswerCore | undefined): CloudControl {
  const base = { appliedRules: [] as AppliedRule[], gap: null };
  if (!a) return { ...base, answer: 'blank', level: null, scoredLevel: 0, evidence: null };
  if (a.value === 'unknown') return { ...base, answer: 'unknown', level: null, scoredLevel: 0, evidence: null };
  if (a.value === 'na') return { ...base, answer: 'na', level: null, scoredLevel: null, evidence: null, ...(a.rationale ? { rationale: a.rationale } : {}) };
  const level = q.type === 'objective' ? q.options.find(o => o.id === a.value)!.maturity : (a.value as number);
  return {
    ...base, answer: 'level', level, scoredLevel: level, evidence: a.evidence ?? 'stated',
    ...(a.rationale ? { rationale: a.rationale } : {}), ...(a.document ? { document: a.document } : {})
  };
}

const points = (cc: CloudControl): number => (cc.answer === 'level' ? R.confidence.points[cc.evidence!] : R.confidence.points.none);
const bandOf = (value: number, lowBecause: string[]): Band =>
  lowBecause.length ? 'Low' : value >= R.confidence.bands.High ? 'High' : value >= R.confidence.bands.Medium ? 'Medium' : 'Low';
const severityOf = (p: number): Severity =>
  p >= R.severity.bands.Critical ? 'Critical' : p >= R.severity.bands.High ? 'High' : p >= R.severity.bands.Medium ? 'Medium' : 'Low';
const missing = (cc: CloudControl) => cc.answer === 'unknown' || cc.answer === 'blank';

/** One pillar for one cloud. Exported for the tests: no current catalogue combination leaves a pillar unrated. */
export function pillarCloud(controls: Array<Pick<WaiqControl, 'id' | 'weight'>>, res: Map<string, CloudControl>) {
  let total = 0, scored = 0, sum = 0, pts = 0;
  const capBy: string[] = [];
  const lowBecause: string[] = [];
  for (const c of controls) {
    const cc = res.get(c.id)!;
    total += c.weight;
    if (cc.answer === 'na') continue;
    scored += c.weight;
    sum += c.weight * cc.scoredLevel!;
    pts += c.weight * points(cc);
    if (c.weight >= R.weakestLink.weight && (missing(cc) || cc.scoredLevel === 0)) capBy.push(c.id);
    if (c.weight >= R.confidence.lowWhenWeightUnknown && missing(cc)) lowBecause.push(c.id);
  }
  const rated = scored > 0 && scored >= R.rollup.minScoredWeightShare * total;
  if (!rated) return { rated, raw: null, confidence: null, cap: null };
  const mean = sum / scored;
  const raw = capBy.length ? Math.min(mean, R.weakestLink.cap) : mean;
  const value = round2(pts / scored);
  return {
    rated, raw,
    confidence: { value, band: bandOf(value, lowBecause), lowBecause },
    cap: capBy.length ? { value: R.weakestLink.cap as number, by: capBy, binds: mean > R.weakestLink.cap } : null
  };
}

function combineConfidence(parts: Array<{ share: number; c: Confidence }>): Confidence {
  const value = round2(parts.reduce((t, p) => t + p.share * p.c.value, 0));
  const lowBecause = [...new Set(parts.flatMap(p => p.c.lowBecause))].sort();
  return { value, band: bandOf(value, lowBecause), lowBecause };
}

function sharesFor(clouds: Cloud[], given: Partial<Record<Cloud, number>> | undefined): Map<Cloud, number> {
  const raw = clouds.map(c => [c, given ? (given[c] ?? 0) : 1] as const);
  const t = raw.reduce((s, [, v]) => s + v, 0);
  return new Map(raw.map(([c, v]) => [c, t > 0 ? v / t : 1 / clouds.length]));
}

function anchor(c: WaiqControl, level: number) { return c.maturity[level].anchor; }

function groupClouds<T>(clouds: Cloud[], keyOf: (c: Cloud) => string | null, make: (cs: Cloud[]) => T): T[] {
  const groups = new Map<string, Cloud[]>();
  for (const c of clouds) { const k = keyOf(c); if (k === null) continue; groups.set(k, [...(groups.get(k) ?? []), c]); }
  return [...groups.values()].map(make);
}

export function evaluateWellArchitectedIq(input: WaiqInput): WaiqResult {
  const { setup, answers } = input;
  const clouds = CLOUDS.filter(c => setup.clouds.includes(c));
  const plan = questionPlan(setup);
  const shares = sharesFor(clouds, setup.cloudShares);

  // Resolve every asked control for every cloud.
  const res = new Map<Cloud, Map<string, CloudControl>>();
  for (const cloud of clouds) {
    const m = new Map<string, CloudControl>();
    for (const c of plan.asked) {
      const q = QUESTION_OF.get(c.id)!;
      const a = answers[q.id];
      m.set(c.id, resolve(q, a ? (a.byCloud?.[cloud] ?? a) : undefined));
    }
    // Rules between controls (W2-DESIGN section 3).
    for (const d of R.dependencies) {
      const dep = m.get(d.when.control);
      if (!dep || dep.answer === 'na' || dep.scoredLevel! > d.when.atOrBelow) continue;
      for (const id of d.cap.controls) {
        const cc = m.get(id);
        if (cc && cc.answer === 'level' && cc.scoredLevel! > d.cap.level) {
          cc.appliedRules.push({ rule: d.id, from: cc.scoredLevel!, to: d.cap.level, reason: d.reason });
          cc.scoredLevel = d.cap.level;
        }
      }
    }
    for (const c of plan.asked) {
      const cc = m.get(c.id)!;
      cc.gap = cc.answer === 'na' ? null : Math.max(0, TARGET - cc.scoredLevel!);
    }
    res.set(cloud, m);
  }

  // Pillars.
  const pillars: PillarResult[] = catalogue.pillars.map(p => {
    const controls = plan.asked.filter(c => c.pillar === p.id);
    if (!controls.length) {
      return { id: p.id, name: p.name, assessed: false, rated: false, score: null, confidence: null, cap: null, weakestCloud: null, notRatedClouds: [], byCloud: {} };
    }
    const per = new Map(clouds.map(cl => [cl, pillarCloud(controls, res.get(cl)!)]));
    const rated = clouds.filter(cl => per.get(cl)!.rated);
    const byCloud = Object.fromEntries(clouds.map(cl => {
      const x = per.get(cl)!;
      return [cl, { rated: x.rated, score: x.raw === null ? null : round1(x.raw), confidence: x.confidence, cap: x.cap }];
    }));
    if (!rated.length) {
      return { id: p.id, name: p.name, assessed: true, rated: false, score: null, confidence: null, cap: null, weakestCloud: null, notRatedClouds: clouds, byCloud };
    }
    const s = sharesFor(rated, setup.cloudShares && Object.fromEntries(rated.map(cl => [cl, shares.get(cl)!])));
    const raw = rated.reduce((t, cl) => t + s.get(cl)! * per.get(cl)!.raw!, 0);
    const capControls = [...new Set(rated.flatMap(cl => per.get(cl)!.cap?.by ?? []))];
    // Named only when one cloud is lower than another, so a tie names none.
    const lowest = rated.reduce((w, cl) => (per.get(cl)!.raw! < per.get(w)!.raw! ? cl : w));
    const weakest = rated.some(cl => per.get(cl)!.raw! > per.get(lowest)!.raw! + 1e-9) ? lowest : null;
    return {
      id: p.id, name: p.name, assessed: true, rated: true,
      score: round1(raw),
      confidence: combineConfidence(rated.map(cl => ({ share: s.get(cl)!, c: per.get(cl)!.confidence! }))),
      cap: capControls.length ? {
        value: R.weakestLink.cap, by: capControls.map(id => ({ control: id, clouds: rated.filter(cl => per.get(cl)!.cap?.by.includes(id)) })),
        binds: rated.some(cl => per.get(cl)!.cap?.binds)
      } : null,
      weakestCloud: weakest,
      notRatedClouds: clouds.filter(cl => !per.get(cl)!.rated),
      byCloud,
      _raw: raw
    } as PillarResult & { _raw: number };
  });

  const ratedPillars = pillars.filter(p => p.rated) as Array<PillarResult & { _raw: number }>;
  const overall = {
    score: ratedPillars.length ? round1(ratedPillars.reduce((t, p) => t + p._raw, 0) / ratedPillars.length) : null,
    confidence: ratedPillars.length ? combineConfidence(ratedPillars.map(p => ({ share: 1 / ratedPillars.length, c: p.confidence! }))) : null,
    ratedPillars: ratedPillars.map(p => p.id),
    notAssessed: pillars.filter(p => !p.rated).map(p => p.id)
  };
  for (const p of ratedPillars) delete (p as any)._raw;

  // Controls, with follow-up answers.
  const controls: ControlResult[] = plan.asked.map(c => {
    const q = QUESTION_OF.get(c.id)!;
    const offered = followUpsAsked(q, setup, answers[q.id]);
    const given = answers[q.id]?.followUps ?? {};
    const followUps = offered.filter(f => given[f.id]).map(f => {
      const o = f.options.find(x => x.id === given[f.id])!;
      return { id: f.id, text: f.text, answer: o.label, ...(o.flag ? { flag: o.flag } : {}) };
    });
    return {
      id: c.id, pillar: c.pillar, title: c.title, weight: c.weight, target: TARGET, question: q.id,
      byCloud: Object.fromEntries(clouds.map(cl => [cl, res.get(cl)!.get(c.id)!])), followUps
    };
  });
  const controlResult = new Map(controls.map(c => [c.id, c]));

  // Folds: one gap, one finding (AIR-08 into COST-01 while COST-01 is low).
  const folded = new Map<string, Set<Cloud>>();
  for (const f of R.folds) {
    for (const cl of clouds) {
      const into = res.get(cl)!.get(f.when.control);
      const from = res.get(cl)!.get(f.control);
      if (!into || !from || into.answer === 'na' || into.scoredLevel! > f.when.atOrBelow || !from.gap) continue;
      folded.set(`${f.control}|${cl}`, new Set([cl]));
      folded.set(`into|${f.into}|${cl}`, new Set([cl]));
    }
  }

  // Findings: one per control and group of clouds that share the same position.
  const findings: Finding[] = [];
  for (const c of plan.asked) {
    const q = QUESTION_OF.get(c.id)!;
    const cr = controlResult.get(c.id)!;
    findings.push(...groupClouds(clouds, cl => {
      const cc = res.get(cl)!.get(c.id)!;
      if (!cc.gap || folded.has(`${c.id}|${cl}`)) return null;
      return `${cc.answer}|${cc.level}|${cc.scoredLevel}`;
    }, cs => {
      const cc = res.get(cs[0])!.get(c.id)!;
      const priority = c.weight * cc.gap!;
      const flags = [...new Set(cr.followUps.flatMap(f => (f.flag ? [f.flag] : [])))];
      const alsoCovers = R.folds.filter((f: any) => f.into === c.id && cs.some(cl => folded.has(`into|${c.id}|${cl}`))).map((f: any) => f.control);
      return {
        control: c.id, pillar: c.pillar, title: c.title, clouds: cs, answer: cc.answer, level: cc.scoredLevel!, target: TARGET,
        gap: cc.gap!, weight: c.weight, priority, severity: severityOf(priority),
        today: cc.answer === 'unknown' ? 'Unknown: the client could not say' : cc.answer === 'blank' ? 'Not answered' : anchor(c, cc.level!),
        nextStep: cc.appliedRules.length ? R.dependencies.find((d: any) => d.id === cc.appliedRules[0].rule).nextStep
          : missing(cc) ? `Establish the current position: ${q.text}` : anchor(c, cc.scoredLevel! + 1),
        appliedRules: cc.appliedRules, followUps: cr.followUps, flags, alsoCovers
      };
    }));
  }
  findings.sort((a, b) => b.priority - a.priority || b.weight - a.weight || a.control.localeCompare(b.control) || a.clouds.join().localeCompare(b.clouds.join()));

  const worksWell: WorksWell[] = plan.asked.flatMap(c => groupClouds(clouds, cl => {
    const cc = res.get(cl)!.get(c.id)!;
    return cc.answer === 'level' && cc.scoredLevel! >= TARGET ? `${cc.scoredLevel}|${cc.evidence}` : null;
  }, cs => {
    const cc = res.get(cs[0])!.get(c.id)!;
    return { control: c.id, pillar: c.pillar, title: c.title, clouds: cs, level: cc.scoredLevel!, evidence: cc.evidence! };
  }));

  const notApplicable = plan.asked.flatMap(c => groupClouds(clouds, cl => {
    const cc = res.get(cl)!.get(c.id)!;
    return cc.answer === 'na' ? cc.rationale ?? '' : null;
  }, cs => ({ control: c.id, clouds: cs, rationale: res.get(cs[0])!.get(c.id)!.rationale ?? '' })));
  const anyCloud = (pred: (cc: CloudControl) => boolean) => plan.asked.filter(c => clouds.some(cl => pred(res.get(cl)!.get(c.id)!))).map(c => c.id);

  const aiPillar = catalogue.pillars.find(p => p.applicability)!;
  const heuristics = [...new Set([
    'CLM-WAF-002', 'CLM-WAF-003',
    ...R.targetLevel.claimIds, ...R.weakestLink.claimIds, ...R.confidence.claimIds, ...R.severity.claimIds, ...R.rollup.claimIds,
    ...R.dependencies.flatMap((d: any) => d.claimIds)
  ])] as string[];

  return {
    engineVersion: ENGINE_VERSION,
    rulesVersion: R.rulesVersion,
    catalogueVersion: catalogue.version,
    catalogueStatus: catalogue.status,
    assessedOn: input.assessedOn,
    mode: setup.mode,
    scope: setup.scope,
    clouds,
    cloudShares: Object.fromEntries(clouds.map(cl => [cl, round2(shares.get(cl)!)])),
    aiUse: setup.aiUse,
    overall,
    pillars,
    controls,
    findings,
    worksWell,
    advice: plan.adviceOnly.map(id => { const c = CONTROL.get(id)!; return { control: id, title: c.title, statement: c.statement }; }),
    coverage: {
      asked: plan.asked.length,
      answered: plan.asked.filter(c => answers[QUESTION_OF.get(c.id)!.id] !== undefined).length,
      notInScope: plan.notInScope,
      notInMode: plan.notInMode,
      notApplicable,
      unknown: anyCloud(cc => cc.answer === 'unknown'),
      notAnswered: anyCloud(cc => cc.answer === 'blank'),
      pillarsNotAssessed: pillars.filter(p => !p.assessed).map(p => ({
        pillar: p.id,
        reason: p.id === aiPillar.id && setup.aiUse === 'none'
          ? aiPillar.applicability!.options.find(o => o.id === 'none')!.effect
          : 'No controls of this pillar are asked in this scope and mode'
      })),
      pillarsNotRated: pillars.filter(p => p.assessed && p.notRatedClouds.length).map(p => ({ pillar: p.id, clouds: p.notRatedClouds })),
      adviceOnly: plan.adviceOnly,
      overlaysNotApplied: [
        ...(setup.industry ? [{ kind: 'industry' as const, value: setup.industry }] : []),
        ...(setup.regions ?? []).map(r => ({ kind: 'region' as const, value: r }))
      ],
      heuristics
    }
  };
}
