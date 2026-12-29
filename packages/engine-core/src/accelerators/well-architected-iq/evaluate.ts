/**
 * Well-Architected IQ engine (W2): scores a consultant-led assessment from the catalogue.
 * Design: docs/well-architected-iq/W2-DESIGN.md (owner decisions D1-D7) and W2-CALIBRATION.md (K1-K12), both accepted 21 Dec 2026;
 * W2-SCENARIO-REVIEW.md (V1-V21), accepted 22 Dec 2026.
 *
 * - The catalogue drives everything: controls, weights, scopes, options and the AI applicability profile are data.
 * - The mode selects which questions are asked; it never changes how an answer scores.
 * - Missing answers never flatter: Unknown and blank score level 0 and earn no confidence.
 * - Every constant is in engine-rules.json with the claim that labels it as an LTM heuristic.
 * - Pure and deterministic: the assessment date comes in with the input (the server sets it).
 */
import rules from './engine-rules.json' with { type: 'json' };
import { catalogue, CLOUDS, type WaiqControl, type WaiqQuestion } from './catalogue';
import { COLLECTOR_RULES, readCloudData, type Bundle, type BundleView, type CloudRange, type SignalView } from './collector';

import { deliveryPlan, type DeliveryPlan } from './plan';
import { OVERLAYS, resolveOverlay, type OverlaySetup, type ResolvedOverlay, type Fit, type RegimeInScope , sovereignAssesses, mappingRaises } from './overlay';
export const ENGINE_VERSION = '0.6.0';
export const RULES = rules;

export type Mode = 'executive' | 'workshop';
export type Scope = 'estate' | 'workload';
export type Cloud = typeof CLOUDS[number];
export type AiUse = 'none' | 'pilots' | 'production' | 'unknown';
export type Evidence = 'stated' | 'document' | 'automated';
/** Industry and regions. An industry with an overlay (W5: bfsi) applies it in the regions the overlay covers; the rest are recorded for the coverage statement. */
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
  /** Why the answer differs from the level the cloud data proposes (W3, E3). Required when it differs. */
  overrideReason?: string;
}
export interface Answer extends AnswerCore {
  /** A different answer for one cloud; clouds without an entry take the main answer. */
  byCloud?: Partial<Record<Cloud, AnswerCore>>;
  /** Follow-up id -> option id. Never scored. */
  followUps?: Record<string, string>;
}
/** Industries whose overlay answers the set-up can carry (W7 U2). */
export type OverlayIndustry = 'bfsi' | 'healthcare' | 'fmcg-rcg' | 'media-entertainment' | 'manufacturing';
export interface WaiqSetup {
  mode: Mode;
  scope: Scope;
  clouds: Cloud[];
  cloudShares?: Partial<Record<Cloud, number>>;
  aiUse: AiUse;
  industry?: Industry;
  regions?: Region[];
  /** An overlay's set-up answers, under its industry id (W5-DESIGN section 5, W7 U2); allowed only for that industry. */
  bfsi?: OverlaySetup;
  healthcare?: OverlaySetup;
  'fmcg-rcg'?: OverlaySetup;
  'media-entertainment'?: OverlaySetup;
  manufacturing?: OverlaySetup;
}
export interface WaiqInput {
  setup: WaiqSetup;
  answers: Record<string, Answer>;
  /** ISO date, set by the server. */
  assessedOn: string;
  /** Collector bundles, at most one per cloud (W3). */
  bundles?: Bundle[];
}


export type AnswerKind = 'level' | 'unknown' | 'blank' | 'na';
export type Band = 'High' | 'Medium' | 'Low';
export type Severity = 'Critical' | 'High' | 'Medium' | 'Low';

/** A rule between controls that lowered a level. trigger: the control that set it off (null for a set-up rule); confirmed: false when that control was Unknown or not answered. */
export interface AppliedRule { rule: string; from: number; to: number; reason: string; nextStep: string; trigger: string | null; confirmed: boolean }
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
  /** Why a document counts for less here (untested design, CLM-WAF-008). */
  evidenceDiscount?: string;
  /** The label for a discounted design ("Designed, not yet proven by a test"). */
  evidenceDiscountLabel?: string;
  gap: number | null;
}
export interface Confidence { value: number; band: Band; lowBecause: string[] }
/** cap.binds: the cap lowered the score (the weighted mean was above it). cap.by: the controls that set this cap value. */
export interface CapBy { control: string; clouds: Cloud[]; notConfirmed: boolean }
/** One cloud's own cap, reported in share mode, where each cloud is capped apart (R2). binds: it lowered that cloud's score. */
export interface CloudCap { cloud: Cloud; value: number; by: string[]; notConfirmed: string[]; binds: boolean }
/**
 * lowest: value is the cap the combined pillar is held at, and binds says it lowered the pillar.
 * share: the pillar is not held at one value; value is the lowest cloud cap, binds is false, and clouds lists every
 * capped cloud with its own cap and whether it lowered that cloud's score (R2).
 */
export interface PillarCap { value: number; by: CapBy[]; binds: boolean; combined: 'lowest' | 'share'; clouds?: CloudCap[] }
export interface PillarCloud { rated: boolean; score: number | null; confidence: Confidence | null; cap: { value: number; by: string[]; binds: boolean } | null }
export interface PillarResult {
  id: string;
  name: string;
  assessed: boolean;
  rated: boolean;
  /** Why an assessed pillar is not rated. */
  notRatedReason: string | null;
  score: number | null;
  confidence: Confidence | null;
  /**
   * The combined cap. combined 'lowest': the pillar is held at the lowest cap any rated cloud carries (K1).
   * combined 'share': each cloud is capped on its own and the capped cloud scores are weighted by spend share (V6).
   * by[].notConfirmed: the control is Unknown or not answered on at least one of those clouds (V4).
   */
  cap: PillarCap | null;
  weakestCloud: Cloud | null;
  notRatedClouds: Cloud[];
  belowTarget: boolean;
  /** No capping control (or, without one, no control) in the pillar has document or automated evidence (K6). */
  selfReported: boolean;
  /** Share of the pillar's control weight that this mode asks, against a workshop in the same scope (K6). */
  coverageShare: number;
  byCloud: Partial<Record<Cloud, PillarCloud>>;
}
export interface ControlResult {
  id: string;
  pillar: string;
  title: string;
  weight: number;
  capsPillar: boolean;
  target: number;
  question: string;
  byCloud: Partial<Record<Cloud, CloudControl>>;
  followUps: FollowUpAnswer[];
  /** An overlay control (W5): planned and reported, never part of a pillar score (T2). */
  overlay?: string;
  /** The overlay targets that raised this control's target above the catalogue's (W5, T2). */
  targetRaisedBy?: Array<{ regime: string; clause: string; reason: string }>;
}
/** A clause the control helps meet, in a regime the overlay brings into scope. Never a verdict (principle 3). */
export interface RegulatoryRef { regime: string; name: string; market: string; clause: string; helps: string; fit: Fit; binding: boolean; claims: string[]; condition?: string; raises: boolean; basis: 'answered' | 'assumed' }
export interface FollowUpAnswer { id: string; text: string; answer: string; flag?: string }
export interface Finding {
  control: string;
  pillar: string;
  title: string;
  clouds: Cloud[];
  answer: Exclude<AnswerKind, 'blank' | 'na'>;
  level: number;
  target: number;
  gap: number;
  weight: number;
  capsPillar: boolean;
  priority: number;
  severity: Severity;
  today: string;
  nextStep: string;
  appliedRules: AppliedRule[];
  followUps: FollowUpAnswer[];
  flags: string[];
  alsoCovers: string[];
  /** The share of cloud spend on the finding's clouds, when shares were given and more than one cloud is in scope (V7). */
  spendShare: number | null;
  /** Consultant view: the cloud data allows a lower level than the one stated (W3, E4). */
  cloudData?: string;
  /** W5: the clauses in scope that the control helps meet. */
  regulatory?: RegulatoryRef[];
  /** W5 (T8): severity rose one band because a binding clause applies and the control is at level 1 or below. */
  severityRaised?: { from: Severity; regimes: string[] };
  /** An overlay control's finding (W5). */
  overlay?: string;
}
export interface WorksWell { control: string; pillar: string; title: string; clouds: Cloud[]; level: number; evidence: Evidence; note?: string; cloudData?: string }
/** A level the cloud data fixes, offered to the consultant (E3). value: the option id or rating to use. */
export interface Proposal { control: string; question: string; cloud: Cloud; level: number; value: string | number; verified: boolean }
/** A bundle from one AWS account bounds the whole AWS answer, so the note says so (practice review D6). */
function scopeNote(bundles: Array<{ cloud: Cloud; scopeKind: string; stale: boolean }>, cloud: Cloud) {
  return bundles.some(b => b.cloud === cloud && !b.stale && b.scopeKind === 'account') ? ' Read from one AWS account, not the whole estate.' : '';
}

export interface Disagreement { control: string; cloud: Cloud; stated: number; max: number; rules: string[]; text: string; verified: boolean }
export interface Override { control: string; cloud: Cloud; proposed: number; answer: number | 'unknown' | 'na' | 'blank'; reason: string }
/** What the cloud data added. Consultant view only; the client view removes it (W4 reports it in the methodology). */
export interface CloudDataResult {
  bundles: BundleView[];
  signals: SignalView[];
  proposals: Proposal[];
  disagreements: Disagreement[];
  overrides: Override[];
  /** Clouds where the cloud data shows AI resources that the set-up does not record. */
  aiUseNotDeclared: Array<{ cloud: Cloud; text: string; verified: boolean }>;
  notes: string[];
}
export interface ToComplete { control: string; pillar: string; title: string; question: string; clouds: Cloud[] }
export interface Notice { id: 'not-a-compliance-verdict' | 'overlays-not-applied' | 'overlay-applied' | 'overlay-assumed' | 'overlay-not-assessed' | 'overlay-draft' | 'indicative' | 'insufficient-information' | 'ai-readiness-insufficient' | 'complete-before-issue' | 'coverage' | 'gcc-not-covered'; text: string }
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
  /** True when no shares were given and clouds count equally. */
  cloudSharesAssumedEqual: boolean;
  aiUse: AiUse;
  /** Core posture: the mean of the rated pillars other than AI readiness (K7). */
  overall: {
    score: number | null;
    confidence: Confidence | null;
    ratedPillars: string[];
    notAssessed: string[];
    /** False when Unknown and blank answers exceed half the asked core-posture weight: the headline reads "Insufficient information to score". */
    sufficient: boolean;
    /** Over the core-posture pillars only: AI readiness answers never move it (V2). */
    missingShare: number;
    indicative: boolean;
    coverageShare: number;
    /** The lowest core pillars on displayed scores; every tied pillar is listed, and allTied says every rated pillar is level (V10). */
    lowestPillars: { pillars: string[]; score: number; allTied: boolean } | null;
    belowTarget: string[];
    /** Pillars held by a cap: in lowest mode the pillar itself; in share mode, when a cloud's own cap lowered it (clouds lists them). */
    capped: Array<{ pillar: string; value: number; by: CapBy[]; combined: 'lowest' | 'share'; clouds?: CloudCap[] }>;
    byCloud: Partial<Record<Cloud, number | null>>;
  };
  /** Reported on its own, never averaged into the overall score (K7). */
  aiReadiness: {
    profile: AiUse; assessed: boolean; rated: boolean; score: number | null; confidence: Confidence | null; controlsScored: string[];
    /** Its own sufficiency test, over AI readiness weight only (V2). */
    sufficient: boolean; missingShare: number;
    /** Executive mode: an indicative rating from the AI questions asked (V14). */
    indicative: boolean; coverageShare: number;
    cap: PillarResult['cap'];
  };
  pillars: PillarResult[];
  controls: ControlResult[];
  findings: Finding[];
  /** Asked but not answered: no severity; to complete before a report is issued (K2). Scored as level 0. */
  toComplete: ToComplete[];
  worksWell: WorksWell[];
  /** Capping controls at or above target on the client's word only (K8), and designs a failed or missing DR test leaves unproven (V12). */
  reportedNotEvidenced: WorksWell[];
  advice: Array<{ control: string; title: string; statement: string }>;
  readyForClient: boolean;
  clientBlockers: string[];
  notices: Notice[];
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
  cloudData: CloudDataResult | null;
  /** The delivery plan (W4): wave, start month, owner role, effort and offering per finding. Never changes a score. */
  delivery: DeliveryPlan;
  /** The industry overlay (W5): what it applied and on what basis. Null when the industry has no overlay. */
  overlay: OverlayResult | null;
}
export interface OverlayResult {
  id: string;
  version: string;
  status: string;
  applied: boolean;
  /** Regions where the overlay applied regimes. */
  markets: string[];
  regimes: RegimeInScope[];
  /** Raised targets, by control. */
  targets: Array<{ control: string; from: number; to: number; by: Array<{ regime: string; clause: string; reason: string }> }>;
  /** Overlay controls asked in this review. */
  controls: string[];
  setup: OverlaySetup;
  notAssessed: Array<{ market: string; what: string; reason: string }>;
}

/* ----------------------------- catalogue views ----------------------------- */

/** Overlay controls (W5) sit beside the catalogue's: same shape, kept out of pillar scores. */
const OVERLAY_CONTROLS = OVERLAYS.flatMap(o => o.controls.map(c => ({ ...c, overlay: o.industry })));
export const OVERLAY_OF = new Map(OVERLAY_CONTROLS.map(c => [c.control.id, c.overlay]));
const CONTROL = new Map([...catalogue.controls, ...OVERLAY_CONTROLS.map(c => c.control)].map(c => [c.id, c]));
const QUESTION_OF = new Map([...catalogue.questions, ...OVERLAY_CONTROLS.map(c => c.question)].map(q => [q.control, q]));
export const QUESTION = new Map([...catalogue.questions, ...OVERLAY_CONTROLS.map(c => c.question)].map(q => [q.id, q]));
const isOverlay = (id: string) => OVERLAY_OF.has(id);
const R: any = rules;
const PILLAR_ORDER = new Map<string, number>(catalogue.pillars.map((p, i) => [p.id, i]));
const CONTROL_ORDER = new Map([...catalogue.pillars.flatMap(p => p.controls), ...OVERLAY_CONTROLS.map(c => c.control.id)].map((id, i) => [id, i]));
/** The target level of a control: 3, except where the rules name another (CLM-WAF-006). */
export const targetOf = (id: string): number => R.targetLevel.byControl?.[id] ?? R.targetLevel.value;
const TARGET: number = R.targetLevel.value;
const HEADLINE_EXCLUDES: string[] = R.rollup.headlineExcludes;

export const round1 = (n: number) => Math.round(n * 10 + 1e-9) / 10;
const round2 = (n: number) => Math.round(n * 100 + 1e-9) / 100;

/** The answer a cloud range proposes: only when the data fixes one level (min = max). */
export function proposalOf(q: WaiqQuestion, range: CloudRange | null): { level: number; value: string | number } | null {
  if (!range || range.min !== range.max) return null;
  if (q.type === 'rating') return { level: range.min, value: range.min };
  const o = q.options.find(x => x.maturity === range.min);
  return o ? { level: range.min, value: o.id } : null;
}

/** Which controls the set-up asks, and why the others are not asked. Shared by the engine, contract and page asset. */
export function questionPlan(setup: Pick<WaiqSetup, 'mode' | 'scope' | 'aiUse'> & Partial<Pick<WaiqSetup, 'industry' | 'regions' | 'bfsi'>>) {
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
  // Overlay controls (W5, T7): asked only when the overlay applies, under the same scope and mode rules.
  const ov = resolveOverlay(setup);
  if (ov?.applied) for (const oc of ov.overlay.controls) {
    const c = oc.control;
    if (c.scope !== 'both' && c.scope !== setup.scope) { notInScope.push(c.id); continue; }
    if (setup.mode === 'executive' && !c.executive.includes(setup.scope)) { notInMode.push(c.id); continue; }
    asked.push(c);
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

const points = (cc: CloudControl): number => {
  if (cc.answer !== 'level') return R.confidence.points.none;
  if (cc.evidenceDiscount && cc.evidence === 'document') return R.confidence.untestedDesign.documentPoints;
  return R.confidence.points[cc.evidence!];
};
const bandOf = (value: number, lowBecause: string[]): Band =>
  lowBecause.length ? 'Low' : value >= R.confidence.bands.High ? 'High' : value >= R.confidence.bands.Medium ? 'Medium' : 'Low';
/** Executive mode never reports High confidence (K6). */
const ceiling = (c: Confidence | null, mode: Mode): Confidence | null =>
  c && mode === 'executive' && c.band === 'High' ? { ...c, band: R.confidence.executiveCeiling } : c;
const BANDS: Severity[] = ['Low', 'Medium', 'High', 'Critical'];
function severityOf(priority: number, capsPillar: boolean, flags: string[]): Severity {
  const b = R.severity.bands;
  let i = priority >= b.Critical ? 3 : priority >= b.High ? 2 : priority >= b.Medium ? 1 : 0;
  const top = R.severity.criticalOnlyForCapping && !capsPillar ? 2 : 3;
  i = Math.min(i, top);
  if (flags.some(f => R.severity.raiseOneBandWithFlag.includes(f))) i = Math.min(i + 1, top);
  return BANDS[i];
}
/** One band up (T8: Medium to High, High to Critical), for any control: a binding gap barely started is urgent. */
function raiseOne(s: Severity): Severity { return BANDS[Math.min(BANDS.indexOf(s) + 1, BANDS.length - 1)]; }
const missing = (cc: CloudControl) => cc.answer === 'unknown' || cc.answer === 'blank';
const isCapping = (c: Pick<WaiqControl, 'capsPillar'>) => c.capsPillar === true;

/** The weakest-link cap for one cloud's pillar (CLM-WAF-007), or null. */
function capFor(controls: Array<Pick<WaiqControl, 'id' | 'capsPillar'>>, res: Map<string, CloudControl>) {
  const W = R.weakestLink;
  const caps: Array<{ id: string; cap: number }> = [];
  const atZero: string[] = [];
  for (const c of controls) {
    if (!isCapping(c)) continue;
    const cc = res.get(c.id)!;
    if (cc.answer === 'na') continue;
    const lvl = missing(cc) ? 0 : cc.scoredLevel!;
    const own = [
      ...W.levels.filter((x: any) => lvl <= x.atOrBelow).map((x: any) => x.cap as number),
      ...(W.strict.controls.includes(c.id) && lvl <= W.strict.atOrBelow ? [W.strict.cap as number] : [])
    ];
    if (own.length) caps.push({ id: c.id, cap: Math.min(...own) });
    if (lvl <= W.stacked.atOrBelow) atZero.push(c.id);
  }
  if (atZero.length >= W.stacked.count) caps.push(...atZero.map(id => ({ id, cap: W.stacked.cap as number })));
  if (!caps.length) return null;
  const value = Math.min(...caps.map(x => x.cap));
  return { value, by: [...new Set(caps.filter(x => x.cap === value).map(x => x.id))] };
}

/** One pillar for one cloud. Exported for the tests: no current catalogue combination leaves a pillar unrated by weight. */
export function pillarCloud(controls: Array<Pick<WaiqControl, 'id' | 'weight' | 'capsPillar'>>, res: Map<string, CloudControl>) {
  let total = 0, scored = 0, sum = 0, pts = 0, count = 0;
  const lowBecause: string[] = [];
  for (const c of controls) {
    const cc = res.get(c.id)!;
    total += c.weight;
    if (cc.answer === 'na') continue;
    scored += c.weight;
    count += 1;
    sum += c.weight * cc.scoredLevel!;
    pts += c.weight * points(cc);
    // Low when a control that caps the pillar is Unknown or not answered (V11).
    if (R.confidence.lowWhenCappingUnknown && isCapping(c) && missing(cc)) lowBecause.push(c.id);
  }
  const rated = scored > 0 && scored >= R.rollup.minScoredWeightShare * total && count >= R.rollup.minScoredControls;
  if (!rated) {
    // Plain wording: this reason reaches the report (V14).
    const why = count < R.rollup.minScoredControls
      ? `only ${count === 1 ? 'one of its questions applies' : 'none of its questions apply'} in this review (the others are Not applicable or not asked), so it is not rated; a workshop review with more of its questions rates it`
      : 'less than half of its control weight can be scored in this review, so it is not rated';
    return { rated, raw: null, confidence: null, cap: null, why };
  }
  const mean = sum / scored;
  const c = capFor(controls, res);
  const raw = c ? Math.min(mean, c.value) : mean;
  const value = round2(pts / scored);
  return {
    rated, raw, why: null,
    confidence: { value, band: bandOf(value, lowBecause), lowBecause },
    cap: c ? { value: c.value, by: c.by, binds: mean > c.value + 1e-9 } : null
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

/** Overlay names as the client reads them (V8). */
export const INDUSTRY_LABELS: Record<Industry, string> = {
  bfsi: 'Banking, financial services and insurance', healthcare: 'Healthcare', 'fmcg-rcg': 'FMCG, retail and consumer goods',
  'media-entertainment': 'Media and entertainment', manufacturing: 'Manufacturing', 'public-sector': 'Public sector', other: 'Other industry'
};
export const REGION_LABELS: Record<Region, string> = {
  us: 'United States', eu: 'European Union', uk: 'United Kingdom', sa: 'Saudi Arabia', ae: 'United Arab Emirates', qa: 'Qatar', 'mea-other': 'Other Middle East and Africa'
};

/** Notice text lives in engine-rules.json, where it is language-checked and pinned by the golden file (V8). */
const andList = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const fill = (t: string, v: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k) => String(v[k]));
const pct = (x: number) => Math.round(x * 100);
const N = R.notices;
const NOTICE = {
  verdict: N.verdict as string,
  coverage: N.coverage as string,
  coverageOverlay: N.coverageOverlay as string,
  gccNotCovered: N.gccNotCovered as string,
  overlays: (names: string[]) => fill(N.overlays, { overlays: names.join('; ') }),
  overlaysPartial: (names: string[]) => fill(N.overlaysPartial, { overlays: names.join('; ') }),
  indicative: (coreQuestions: number, share: number, aiQuestions: number) => fill(N.indicative, {
    coreQuestions, coverage: pct(share), aiQuestions: aiQuestions ? fill(N.indicativeAi, { n: aiQuestions, s: aiQuestions === 1 ? '' : 's' }) : ''
  }),
  insufficient: (share: number) => fill(N.insufficient, { share: pct(share) }),
  aiInsufficient: (share: number, unknownUse: boolean) => fill(N.aiInsufficient, { share: pct(share) }) + (unknownUse ? N.aiInsufficientUnknownUse : ''),
  complete: (n: number) => (n === 1 ? N.complete.one : fill(N.complete.many, { n }))
};

export function evaluateWellArchitectedIq(input: WaiqInput, opts: { verifiedRules?: string[] } = {}): WaiqResult {
  const { setup, answers } = input;
  const cd = input.bundles?.length
    ? readCloudData(input.bundles, input.assessedOn, opts.verifiedRules ? id => opts.verifiedRules!.includes(id) : undefined)
    : null;
  const aiDeclared = setup.aiUse === 'pilots' || setup.aiUse === 'production';
  const clouds = CLOUDS.filter(c => setup.clouds.includes(c));
  const plan = questionPlan(setup);
  const full = setup.mode === 'executive' ? questionPlan({ ...setup, mode: 'workshop' }) : plan;
  // W5: the overlay raises targets where a cited clause requires more; it never changes a weight or a score (T2).
  const ov: ResolvedOverlay | null = resolveOverlay(setup);
  const tgt = (id: string): number => Math.max(targetOf(id), ov?.applied ? ov.targets.get(id)?.level ?? 0 : 0);
  /** Controls that count towards pillar scores: overlay controls never do (T2). */
  const scored = (c: WaiqControl) => !isOverlay(c.id);
  const shares = sharesFor(clouds, setup.cloudShares);
  /** The flags a control's follow-up answers raise (workshop mode only). */
  const flagsOf = (id: string): string[] => {
    const q = QUESTION_OF.get(id);
    if (!q || !plan.asked.some(c => c.id === id)) return [];
    const given = answers[q.id]?.followUps ?? {};
    return followUpsAsked(q, setup, answers[q.id]).flatMap(f => { const o = f.options.find(x => x.id === given[f.id]); return o?.flag ? [o.flag] : []; });
  };
  const u = R.confidence.untestedDesign;
  const failedTest = flagsOf(u.when.control).includes(u.when.orFlag);

  // Resolve every asked control for every cloud.
  const res = new Map<Cloud, Map<string, CloudControl>>();
  for (const cloud of clouds) {
    const m = new Map<string, CloudControl>();
    for (const c of plan.asked) {
      const q = QUESTION_OF.get(c.id)!;
      const a = answers[q.id];
      m.set(c.id, resolve(q, a ? (a.byCloud?.[cloud] ?? a) : undefined));
    }
    // Rules between controls (W2-DESIGN section 3, W2-CALIBRATION K9).
    for (const d of R.dependencies) {
      let confirmed = true;
      if (d.whenSetup) {
        if (!Object.entries(d.whenSetup).every(([k, v]) => (setup as any)[k] === v)) continue;
      } else {
        const dep = m.get(d.when.control);
        const limit = d.when.atOrBelowByScope ? d.when.atOrBelowByScope[setup.scope] : d.when.atOrBelow;
        if (!dep || dep.answer === 'na' || dep.scoredLevel! > limit) continue;
        // Worded neutrally when the trigger is Unknown or not answered: the client did not say it (V4).
        confirmed = !missing(dep);
      }
      for (const id of d.cap.controls) {
        const cc = m.get(id);
        if (cc && cc.answer === 'level' && cc.scoredLevel! > d.cap.level) {
          cc.appliedRules.push({
            rule: d.id, from: cc.scoredLevel!, to: d.cap.level,
            reason: confirmed ? d.reason : d.reasonUnknown, nextStep: confirmed ? d.nextStep : d.nextStepUnknown,
            trigger: d.when?.control ?? null, confirmed
          });
          cc.scoredLevel = d.cap.level;
        }
      }
    }
    // An untested design counts for less (K8), and so does one whose last DR test missed its objectives (V12).
    const test = m.get(u.when.control);
    const untested = test && test.answer !== 'na' && test.scoredLevel! <= u.when.atOrBelow;
    if (untested || (test && test.answer === 'level' && failedTest)) {
      for (const id of u.controls) {
        const cc = m.get(id);
        if (cc && cc.answer === 'level') { cc.evidenceDiscount = untested ? u.reason : u.reasonFlag; cc.evidenceDiscountLabel = u.label; }
      }
    }
    for (const c of plan.asked) {
      const cc = m.get(c.id)!;
      cc.gap = cc.answer === 'na' ? null : Math.max(0, tgt(c.id) - cc.scoredLevel!);
    }
    res.set(cloud, m);
  }

  // Pillars.
  type Internal = PillarResult & { _raw?: number; _rawByCloud?: Map<Cloud, number> };
  const pillars: Internal[] = catalogue.pillars.map(p => {
    const controls = plan.asked.filter(c => c.pillar === p.id && scored(c));
    const weightOf = (cs: WaiqControl[]) => cs.reduce((t, c) => t + c.weight, 0);
    const fullWeight = weightOf(full.asked.filter(c => c.pillar === p.id && scored(c)));
    const coverageShare = fullWeight ? round2(weightOf(controls) / fullWeight) : 0;
    const empty = { weakestCloud: null, belowTarget: false, selfReported: false, coverageShare, cap: null, score: null, confidence: null };
    if (!controls.length) {
      return { id: p.id, name: p.name, assessed: false, rated: false, notRatedReason: null, ...empty, notRatedClouds: [], byCloud: {} };
    }
    const per = new Map(clouds.map(cl => [cl, pillarCloud(controls, res.get(cl)!)]));
    const rated = clouds.filter(cl => per.get(cl)!.rated);
    const byCloud = Object.fromEntries(clouds.map(cl => {
      const x = per.get(cl)!;
      return [cl, { rated: x.rated, score: x.raw === null ? null : round1(x.raw), confidence: ceiling(x.confidence, setup.mode), cap: x.cap }];
    }));
    if (!rated.length) {
      return { id: p.id, name: p.name, assessed: true, rated: false, notRatedReason: per.get(clouds[0])!.why, ...empty, notRatedClouds: clouds, byCloud };
    }
    const s = sharesFor(rated, setup.cloudShares && Object.fromEntries(rated.map(cl => [cl, shares.get(cl)!])));
    const mean = rated.reduce((t, cl) => t + s.get(cl)! * per.get(cl)!.raw!, 0);
    // K1: a risk pillar is held at the lowest cap any rated cloud carries. V6: COST weights the capped cloud scores by share.
    // Share weighting only has meaning across two or more rated clouds; one cloud is held at its own cap.
    const combined: 'lowest' | 'share' = rated.length > 1 ? (R.weakestLink.acrossClouds.byPillar?.[p.id] ?? R.weakestLink.acrossClouds.default) : 'lowest';
    const capped = rated.filter(cl => per.get(cl)!.cap);
    const capValue = capped.length ? Math.min(...capped.map(cl => per.get(cl)!.cap!.value)) : null;
    const raw = capValue === null || combined === 'share' ? mean : Math.min(mean, capValue);
    const setting = capped.filter(cl => per.get(cl)!.cap!.value === capValue);
    const capControls = [...new Set(setting.flatMap(cl => per.get(cl)!.cap!.by))];
    const capBy = (id: string): CapBy => {
      const cs = setting.filter(cl => per.get(cl)!.cap!.by.includes(id));
      return { control: id, clouds: cs, notConfirmed: cs.some(cl => missing(res.get(cl)!.get(id)!)) };
    };
    // Named only when the displayed scores differ, so a tie names none (CAL-CML-07).
    const lowest = rated.reduce((w, cl) => (per.get(cl)!.raw! < per.get(w)!.raw! ? cl : w));
    const weakest = rated.some(cl => round1(per.get(cl)!.raw!) > round1(per.get(lowest)!.raw!)) ? lowest : null;
    // Self-reported: no capping control (or, without one, no control) carries document or automated evidence.
    const judged = controls.some(isCapping) ? controls.filter(isCapping) : controls;
    const evidenced = judged.some(c => rated.some(cl => { const cc = res.get(cl)!.get(c.id)!; return cc.answer === 'level' && cc.evidence !== 'stated'; }));
    return {
      id: p.id, name: p.name, assessed: true, rated: true, notRatedReason: null,
      score: round1(raw),
      confidence: ceiling(combineConfidence(rated.map(cl => ({ share: s.get(cl)!, c: per.get(cl)!.confidence! }))), setup.mode),
      cap: capValue === null ? null : combined === 'lowest' ? {
        value: capValue,
        by: capControls.map(capBy),
        // Held: the cap lowered a cloud's score, or the combined mean is above it.
        binds: setting.some(cl => per.get(cl)!.cap!.binds) || mean > capValue + 1e-9,
        combined
      } : {
        value: capValue,
        by: capControls.map(capBy),
        binds: false,
        combined,
        clouds: capped.map(cl => {
          const c = per.get(cl)!.cap!;
          return { cloud: cl, value: c.value, by: c.by, notConfirmed: c.by.filter(id => missing(res.get(cl)!.get(id)!)), binds: c.binds };
        })
      },
      weakestCloud: weakest,
      notRatedClouds: clouds.filter(cl => !per.get(cl)!.rated),
      belowTarget: round1(raw) < TARGET,
      selfReported: !evidenced,
      coverageShare,
      byCloud,
      _raw: raw,
      _rawByCloud: new Map(rated.map(cl => [cl, per.get(cl)!.raw!]))
    };
  });

  const core = pillars.filter(p => p.rated && !HEADLINE_EXCLUDES.includes(p.id));
  const air = pillars.find(p => HEADLINE_EXCLUDES.includes(p.id))!;

  // How much of the asked weight is Unknown or not answered, by cloud share: for core posture and AI readiness apart (V2).
  const missingShareOf = (inScope: (c: WaiqControl) => boolean) => {
    let total = 0;
    for (const cl of clouds) {
      let w = 0, miss = 0;
      for (const c of plan.asked) {
        if (!inScope(c) || !scored(c)) continue;
        const cc = res.get(cl)!.get(c.id)!;
        if (cc.answer === 'na') continue;
        w += c.weight; if (missing(cc)) miss += c.weight;
      }
      total += shares.get(cl)! * (w ? miss / w : 0);
    }
    return total;
  };
  // Tested unrounded, shown rounded: 0.503 is more than half (R9).
  const coreMissing = missingShareOf(c => !HEADLINE_EXCLUDES.includes(c.pillar));
  const aiMissing = missingShareOf(c => c.pillar === air.id);
  const missingShare = round2(coreMissing);
  const aiMissingShare = round2(aiMissing);
  const insufficient = (share: number) => share > R.rollup.insufficientWhenMissingShareAbove + 1e-12;
  const coreWeight = (pl: ReturnType<typeof questionPlan>) => pl.asked.filter(c => scored(c) && !HEADLINE_EXCLUDES.includes(c.pillar)).reduce((t, c) => t + c.weight, 0);
  const overallCoverage = coreWeight(full) ? round2(coreWeight(plan) / coreWeight(full)) : 0;
  // Compared on displayed scores, so a tie names every tied pillar (V10).
  const lowestScore = core.length ? Math.min(...core.map(p => p.score!)) : null;
  const lowestCore = core.filter(p => p.score === lowestScore).map(p => p.id);
  const overall: WaiqResult['overall'] = {
    score: core.length ? round1(core.reduce((t, p) => t + p._raw!, 0) / core.length) : null,
    confidence: core.length ? ceiling(combineConfidence(core.map(p => ({ share: 1 / core.length, c: p.confidence! }))), setup.mode) : null,
    ratedPillars: core.map(p => p.id),
    notAssessed: pillars.filter(p => !p.rated && !HEADLINE_EXCLUDES.includes(p.id)).map(p => p.id),
    sufficient: !insufficient(coreMissing),
    missingShare,
    indicative: setup.mode === 'executive',
    coverageShare: overallCoverage,
    lowestPillars: lowestScore === null ? null : { pillars: lowestCore, score: lowestScore, allTied: lowestCore.length === core.length },
    belowTarget: core.filter(p => p.belowTarget).map(p => p.id),
    capped: core.filter(p => p.cap && (p.cap.binds || p.cap.clouds?.some(c => c.binds))).map(p => ({
      pillar: p.id, value: p.cap!.value, by: p.cap!.by, combined: p.cap!.combined,
      ...(p.cap!.clouds ? { clouds: p.cap!.clouds.filter(c => c.binds) } : {})
    })),
    byCloud: Object.fromEntries(clouds.map(cl => {
      const xs = core.filter(p => p._rawByCloud!.has(cl)).map(p => p._rawByCloud!.get(cl)!);
      return [cl, xs.length ? round1(xs.reduce((t, x) => t + x, 0) / xs.length) : null];
    }))
  };
  const aiReadiness: WaiqResult['aiReadiness'] = {
    profile: setup.aiUse, assessed: air.assessed, rated: air.rated, score: air.score, confidence: air.confidence,
    controlsScored: plan.asked.filter(c => c.pillar === air.id && scored(c)).map(c => c.id),
    sufficient: !air.assessed || !insufficient(aiMissing),
    missingShare: air.assessed ? aiMissingShare : 0,
    indicative: air.assessed && setup.mode === 'executive',
    coverageShare: air.coverageShare,
    cap: air.cap
  };
  for (const p of pillars) { delete p._raw; delete p._rawByCloud; }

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
      id: c.id, pillar: c.pillar, title: c.title, weight: c.weight, capsPillar: isCapping(c), target: tgt(c.id), question: q.id,
      byCloud: Object.fromEntries(clouds.map(cl => [cl, res.get(cl)!.get(c.id)!])), followUps,
      ...(isOverlay(c.id) ? { overlay: OVERLAY_OF.get(c.id)! } : {}),
      ...(tgt(c.id) > targetOf(c.id) ? { targetRaisedBy: ov!.targets.get(c.id)!.by.map(b => ({ regime: b.regime, clause: b.clause, reason: b.reason })) } : {})
    };
  });
  const controlResult = new Map(controls.map(c => [c.id, c]));

  // Folds: one cause, one finding. AIR-08 folds into COST-01 while COST-01 is low; a control held down only by a rule
  // between controls folds into the finding of the control that triggered the rule, when that control has one (V13).
  const foldedAway = new Set<string>();                  // `${control}|${cloud}`
  const foldsInto = new Map<string, Set<string>>();      // `${into}|${cloud}` -> controls
  const fold = (from: string, into: string, cl: Cloud) => {
    foldedAway.add(`${from}|${cl}`);
    foldsInto.set(`${into}|${cl}`, new Set([...(foldsInto.get(`${into}|${cl}`) ?? []), from]));
  };
  const raisesFinding = (cc: CloudControl | undefined) => !!cc && cc.answer !== 'na' && cc.answer !== 'blank' && !!cc.gap;
  for (const cl of clouds) {
    const m = res.get(cl)!;
    for (const f of R.folds) {
      const into = m.get(f.when.control);
      const from = m.get(f.control);
      // Only into a finding that exists: a blank COST-01 raises none, so AIR-08 keeps its own (R5).
      if (!into || !from || into.answer === 'na' || into.scoredLevel! > f.when.atOrBelow || !from.gap || !raisesFinding(into)) continue;
      fold(f.control, f.into, cl);
    }
    for (const c of plan.asked) {
      const cc = m.get(c.id)!;
      const rule = cc.appliedRules.find(r => r.trigger);
      // Only when the stated level meets the target: the rule is the whole gap.
      if (!rule || !cc.gap || cc.level! < tgt(c.id) || !raisesFinding(m.get(rule.trigger!))) continue;
      fold(c.id, rule.trigger!, cl);
    }
  }
  const byCatalogue = (a: string, b: string) => CONTROL_ORDER.get(a)! - CONTROL_ORDER.get(b)!;
  const multiCloudShares = !!setup.cloudShares && clouds.length > 1;

  // Findings: one per control and group of clouds that share the same position. Blanks are listed to complete instead (K2).
  let findings: Finding[] = [];
  for (const c of plan.asked) {
    const q = QUESTION_OF.get(c.id)!;
    const cr = controlResult.get(c.id)!;
    findings.push(...groupClouds(clouds, cl => {
      const cc = res.get(cl)!.get(c.id)!;
      if (!cc.gap || cc.answer === 'blank' || foldedAway.has(`${c.id}|${cl}`)) return null;
      return `${cc.answer}|${cc.level}|${cc.scoredLevel}`;
    }, cs => {
      const cc = res.get(cs[0])!.get(c.id)!;
      const priority = c.weight * cc.gap!;
      const flags = [...new Set(cr.followUps.flatMap(f => (f.flag ? [f.flag] : [])))];
      const alsoCovers = [...new Set(cs.flatMap(cl => [...(foldsInto.get(`${c.id}|${cl}`) ?? [])]))].sort(byCatalogue);
      const rule = cc.appliedRules[0];
      // W5: the clauses in scope this control helps meet; T8 raises severity one band for a binding clause and a stated
      // level of 1 or below (Unknown is find-out work, not a barely started control).
      const regulatory: RegulatoryRef[] = (ov?.applied ? ov.mappings.get(c.id) ?? [] : []).map(m => {
        const r = ov!.regimes.find(x => x.regime === m.regime)!;
        return { regime: m.regime, name: r.name, market: r.market, clause: m.clause, helps: m.helps, fit: m.fit, binding: (m.binding ?? r.binding) && !r.pending, claims: m.claims,
          ...(m.condition ? { condition: m.condition } : {}), raises: mappingRaises(m, r), basis: r.basis };
      });
      const base = severityOf(priority, isCapping(c), flags);
      // T8 as narrowed by W5d X5: only clauses that raise (answered regime, binding, unconditional, full fit or marked core).
      const binding = [...new Set(regulatory.filter(x => x.raises).map(x => x.regime))];
      const raised = binding.length && cc.answer === 'level' && cc.scoredLevel! <= R.overlay.severityRaiseAtOrBelow ? raiseOne(base) : base;
      return {
        control: c.id, pillar: c.pillar, title: c.title, clouds: cs, answer: cc.answer as Finding['answer'], level: cc.scoredLevel!, target: tgt(c.id),
        gap: cc.gap!, weight: c.weight, capsPillar: isCapping(c), priority, severity: raised,
        ...(regulatory.length ? { regulatory } : {}),
        ...(raised !== base ? { severityRaised: { from: base, regimes: binding } } : {}),
        ...(isOverlay(c.id) ? { overlay: OVERLAY_OF.get(c.id)! } : {}),
        today: cc.answer === 'unknown' ? 'Unknown: the client could not say'
          : rule ? `Stated: ${anchor(c, cc.level!).replace(/\.$/, "")}. Counted at level ${cc.scoredLevel}: ${rule.reason}` : anchor(c, cc.level!),
        nextStep: rule ? rule.nextStep
          : missing(cc) ? (R.unknownNextStep[c.id] ?? `Establish the current position: ${q.text}`) : anchor(c, cc.scoredLevel! + 1),
        appliedRules: cc.appliedRules, followUps: cr.followUps, flags, alsoCovers,
        spendShare: multiCloudShares ? round2(cs.reduce((t, cl) => t + shares.get(cl)!, 0)) : null
      };
    }));
  }
  // One cause, one finding: the AI readiness Unknowns when the client cannot say whether AI is in use (K9).
  for (const uf of R.unknownFolds) {
    if (!Object.entries(uf.whenSetup).every(([k, v]) => (setup as any)[k] === v)) continue;
    // The Unknowns, and the AIR-07 finding whatever its answer: one cause, one finding (R8).
    const byClouds = new Map<string, Finding[]>();
    for (const f of findings) {
      if (f.pillar !== uf.pillar || (f.answer !== 'unknown' && f.control !== uf.into)) continue;
      byClouds.set(f.clouds.join(), [...(byClouds.get(f.clouds.join()) ?? []), f]);
    }
    for (const group of byClouds.values()) {
      if (group.length < 2) continue;
      const keep = group.find(f => f.control === uf.into) ?? group.reduce((a, b) => (b.priority > a.priority ? b : a));
      keep.alsoCovers = [...new Set([...keep.alsoCovers, ...group.filter(f => f !== keep).map(f => f.control)])].sort(byCatalogue);
      const someAnswered = plan.asked.some(c => c.pillar === uf.pillar && keep.clouds.some(cl => res.get(cl)!.get(c.id)!.answer === 'level'));
      keep.today = `${keep.today.replace(/\.$/, '')}. ${someAnswered ? uf.reasonSome : uf.reason}`;
      keep.nextStep = uf.nextStep;
      findings = findings.filter(f => f === keep || !group.includes(f));
    }
  }
  // Severity band first, so a Critical never sits below a High (V9); then priority, weight, confirmed gaps, catalogue order.
  const order = (f: Finding) => [BANDS.length - BANDS.indexOf(f.severity), -f.priority, -f.weight, f.answer === 'level' ? 0 : 1, PILLAR_ORDER.get(f.pillar)!, CONTROL_ORDER.get(f.control)!, CLOUDS.indexOf(f.clouds[0])];
  findings.sort((a, b) => {
    const [x, y] = [order(a), order(b)];
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i];
    return 0;
  });

  const toComplete: ToComplete[] = plan.asked.flatMap(c => groupClouds(clouds, cl => (res.get(cl)!.get(c.id)!.answer === 'blank' ? 'blank' : null),
    cs => ({ control: c.id, pillar: c.pillar, title: c.title, question: QUESTION_OF.get(c.id)!.id, clouds: cs })));

  // Works well: at or above target; capping controls need document or automated evidence (K8); a design that no
  // passing DR test proves is listed as reported, not yet evidenced, with its label (V12).
  const strong = plan.asked.flatMap(c => groupClouds(clouds, cl => {
    const cc = res.get(cl)!.get(c.id)!;
    return cc.answer === 'level' && cc.scoredLevel! >= tgt(c.id) ? `${cc.scoredLevel}|${cc.evidence}|${cc.evidenceDiscount ?? ''}` : null;
  }, cs => {
    const cc = res.get(cs[0])!.get(c.id)!;
    return {
      control: c.id, pillar: c.pillar, title: c.title, clouds: cs, level: cc.scoredLevel!, evidence: cc.evidence!,
      ...(cc.evidenceDiscount ? { note: `${cc.evidenceDiscountLabel}: ${cc.evidenceDiscount}` } : {})
    };
  }));
  const notYetShown = (w: WorksWell) => !!w.note || (isCapping(CONTROL.get(w.control)!) && w.evidence === 'stated');
  const worksWell = strong.filter(w => !notYetShown(w));
  const reportedNotEvidenced = strong.filter(notYetShown);

  const cloudData = cd ? cloudDataResult(cd, plan.asked, clouds, res, answers, aiDeclared, setup.aiUse) : null;
  if (cloudData) {
    // Consultant notes where the cloud data allows less than the stated level (E4). Scores keep the stated level.
    const noteFor = (control: string, cs: Cloud[]) => {
      const ds = cloudData.disagreements.filter(d => d.control === control && cs.includes(d.cloud));
      if (!ds.length) return undefined;
      return ds.map(d => `${cs.length > 1 || clouds.length > 1 ? CLOUD_LABELS[d.cloud] + ': ' : ''}${d.text}`).join(' ');
    };
    for (const list of [findings, worksWell, reportedNotEvidenced] as Array<Array<Finding | WorksWell>>) {
      for (const f of list) { const n = noteFor(f.control, f.clouds); if (n) f.cloudData = n; }
    }
  }

  // An answer that departs from a level the cloud data fixes needs a reason before the client view (E3).
  const unexplained = cloudData ? new Set(cloudData.overrides.filter(o => !o.reason).map(o => o.control)).size : 0;

  const notApplicable = plan.asked.flatMap(c => groupClouds(clouds, cl => {
    const cc = res.get(cl)!.get(c.id)!;
    return cc.answer === 'na' ? cc.rationale ?? '' : null;
  }, cs => ({ control: c.id, clouds: cs, rationale: res.get(cs[0])!.get(c.id)!.rationale ?? '' })));
  const anyCloud = (pred: (cc: CloudControl) => boolean) => plan.asked.filter(c => clouds.some(cl => pred(res.get(cl)!.get(c.id)!))).map(c => c.id);

  const overlays = [
    ...(setup.industry ? [{ kind: 'industry' as const, value: setup.industry }] : []),
    ...(setup.regions ?? []).map(r => ({ kind: 'region' as const, value: r }))
  ];
  // W5: an applied overlay covers its industry and the regions where it applied regimes; the rest stay recorded, not applied.
  const applied = ov?.applied ? ov : null;
  const notApplied = overlays.filter(o => !applied || (o.kind === 'industry' ? false : !applied.markets.includes(o.value)));
  const notices: Notice[] = [{ id: 'not-a-compliance-verdict', text: NOTICE.verdict }];
  if (applied) {
    const o = applied.overlay;
    notices.push({ id: 'overlay-applied', text: fill(o.notices.applied, {
      markets: andList(applied.markets.map(m => (['eu', 'uk', 'us', 'ae'].includes(m) ? 'the ' : '') + REGION_LABELS[m as Region])),
      controls: plan.asked.filter(c => isOverlay(c.id)).length
    }) });
    const assumed = applied.regimes.filter(r => r.basis === 'assumed');
    if (assumed.length) notices.push({ id: 'overlay-assumed', text: fill(o.notices.assumed, { regimes: assumed.map(r => r.name).join('; ') }) });
    if (o.status !== 'released') notices.push({ id: 'overlay-draft', text: o.notices.draft });
  }
  if (notApplied.length) notices.push({ id: 'overlays-not-applied', text: (applied ? NOTICE.overlaysPartial : NOTICE.overlays)(notApplied.map(o => (o.kind === 'industry' ? INDUSTRY_LABELS[o.value as Industry] : REGION_LABELS[o.value as Region]))) });
  if (ov && ov.notAssessed.length) notices.push({ id: 'overlay-not-assessed', text: fill(ov.overlay.notices.notAssessed, { items: ov.notAssessed.map(n => n.what).join('; ') }) });
  notices.push({ id: 'coverage', text: applied ? NOTICE.coverageOverlay : NOTICE.coverage });
  // Sovereign IQ has no regime for these markets (W4c C1); with the overlay applied, Saudi Arabia is covered here (W5).
  const gccOpen = overlays.filter(o => o.kind === 'region' && ['sa', 'ae', 'qa', 'mea-other'].includes(o.value) && !applied?.markets.includes(o.value));
  if (gccOpen.length) notices.push({ id: 'gcc-not-covered', text: fill(NOTICE.gccNotCovered, { markets: andList(gccOpen.map(o => GCC_PHRASE[o.value])), these: gccOpen.length > 1 ? 'these markets' : 'this market' }) });
  if (setup.mode === 'executive') {
    const aiAsked = plan.asked.filter(c => c.pillar === air.id).length;
    notices.push({ id: 'indicative', text: NOTICE.indicative(plan.asked.filter(scored).length - aiAsked, overallCoverage, aiAsked) });
  }
  if (!overall.sufficient) notices.push({ id: 'insufficient-information', text: NOTICE.insufficient(missingShare) });
  if (!aiReadiness.sufficient) notices.push({ id: 'ai-readiness-insufficient', text: NOTICE.aiInsufficient(aiMissingShare, setup.aiUse === 'unknown') });
  if (toComplete.length) notices.push({ id: 'complete-before-issue', text: NOTICE.complete(new Set(toComplete.map(t => t.control)).size) });

  const aiPillar = catalogue.pillars.find(p => p.applicability)!;
  const heuristics = [...new Set([
    'CLM-WAF-002', 'CLM-WAF-003',
    ...R.targetLevel.claimIds, ...R.weakestLink.claimIds, ...R.confidence.claimIds, ...R.severity.claimIds, ...R.rollup.claimIds,
    ...R.dependencies.flatMap((d: any) => d.claimIds), ...R.folds.flatMap((f: any) => f.claimIds), ...R.unknownFolds.flatMap((f: any) => f.claimIds),
    ...(cd ? COLLECTOR_RULES.claimIds : [])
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
    cloudSharesAssumedEqual: !setup.cloudShares,
    aiUse: setup.aiUse,
    overall,
    aiReadiness,
    pillars,
    controls,
    findings,
    toComplete,
    worksWell,
    reportedNotEvidenced,
    advice: plan.adviceOnly.map(id => { const c = CONTROL.get(id)!; return { control: id, title: c.title, statement: c.statement }; }),
    // The plan routes regulated industries and markets to Sovereign IQ; it learns which overlay was applied (W5).
    delivery: deliveryPlan(findings, pillars, { overlays, overlayApplied: !!applied, sovereignRegimes: applied ? applied.regimes.filter(g => sovereignAssesses(g.regime) && g.regime !== 'UK_OPRES').map(g => SOVEREIGN_PART[g.regime] ?? g.name) : [], resilienceRegimes: applied ? applied.regimes.filter(g => RESILIENCE_PART[g.regime]).map(g => RESILIENCE_PART[g.regime]) : [], dependsOn: applied?.dependsOn, effort: applied?.effort }),
    readyForClient: toComplete.length === 0 && !unexplained,
    clientBlockers: [
      ...(toComplete.length ? [NOTICE.complete(new Set(toComplete.map(t => t.control)).size)] : []),
      ...(unexplained ? [`Give a reason for ${unexplained} ${unexplained === 1 ? 'answer that departs' : 'answers that depart'} from a level the cloud data fixes (E3).`] : [])
    ],
    notices,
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
      overlaysNotApplied: notApplied,
      heuristics
    },
    cloudData,
    overlay: ov ? {
      id: ov.overlay.industry, version: ov.overlay.overlayVersion, status: ov.overlay.status, applied: ov.applied, markets: ov.markets,
      regimes: ov.regimes,
      targets: [...ov.targets].filter(([id]) => plan.asked.some(c => c.id === id)).map(([control, t]) => ({ control, from: targetOf(control), to: t.level, by: t.by.map(b => ({ regime: b.regime, clause: b.clause, reason: b.reason })) })),
      controls: plan.asked.filter(c => isOverlay(c.id)).map(c => c.id),
      setup: (setup[ov.overlay.industry as OverlayIndustry] as OverlaySetup | undefined) ?? {},
      notAssessed: ov.notAssessed
    } : null
  };
}

/**
 * W5d X1: each route names the part of a regime its accelerator assesses in depth. Resilience IQ: DORA's ICT business
 * continuity and resilience testing, and UK operational resilience. Sovereign IQ: DORA's ICT third-party risk and the
 * data-sovereignty regimes. Neither covers SAMA's BCM Framework.
 */
const RESILIENCE_PART: Record<string, string> = { EU_DORA: 'DORA ICT business continuity and digital operational resilience testing', UK_OPRES: 'UK operational resilience rules (PRA and FCA)' };
const SOVEREIGN_PART: Record<string, string> = { EU_DORA: 'DORA ICT third-party risk' };

/** Markets in the GCC notice, as they read in a sentence. */
const GCC_PHRASE: Record<string, string> = { sa: 'Saudi Arabia', ae: 'the United Arab Emirates', qa: 'Qatar', 'mea-other': 'other Middle East and Africa jurisdictions' };

export const CLOUD_LABELS: Record<Cloud, string> = { aws: 'AWS', azure: 'Microsoft Azure', gcp: 'Google Cloud', oci: 'Oracle Cloud' };

/** Proposals, disagreements and overrides for the consultant (W3a). */
function cloudDataResult(
  cd: ReturnType<typeof readCloudData>, asked: WaiqControl[], clouds: Cloud[], res: Map<Cloud, Map<string, CloudControl>>,
  answers: Record<string, Answer>, aiDeclared: boolean, aiUse: AiUse
): CloudDataResult {
  const proposals: Proposal[] = [];
  const disagreements: Disagreement[] = [];
  const overrides: Override[] = [];
  for (const c of asked) {
    const q = QUESTION_OF.get(c.id)!;
    for (const cloud of clouds) {
      const range = cd.range(c.id, cloud);
      if (!range) continue;
      const cc = res.get(cloud)!.get(c.id)!;
      const p = proposalOf(q, range);
      if (p) {
        proposals.push({ control: c.id, question: q.id, cloud, level: p.level, value: p.value, verified: range.verified });
        const a = answers[q.id];
        const core = a ? (a.byCloud?.[cloud] ?? a) : undefined;
        if (core && cc.level !== p.level) {
          overrides.push({ control: c.id, cloud, proposed: p.level, answer: cc.answer === 'level' ? cc.level! : cc.answer, reason: core.overrideReason ?? '' });
        }
      }
      if (cc.answer === 'level' && cc.level! > range.max) {
        disagreements.push({
          control: c.id, cloud, stated: cc.level!, max: range.max, rules: range.rules, verified: range.verified,
          text: `Cloud data allows at most level ${range.max} (stated ${cc.level}): ${range.texts.join(' ')}${scopeNote(cd.bundles, cloud)}`
        });
      }
    }
  }
  const aiUseNotDeclared = aiDeclared ? [] : clouds.filter(cl => cd.aiInUse.has(cl)).map(cl => ({ cloud: cl, ...cd.aiInUse.get(cl)! }));
  const notes: string[] = [];
  const stale = cd.bundles.filter(b => b.stale);
  if (stale.length) notes.push(`Cloud data older than ${COLLECTOR_RULES.maxAgeDays} days is shown but not used: ${stale.map(b => `${CLOUD_LABELS[b.cloud]} (${b.ageDays} days)`).join(', ')}. Run the collector again.`);
  if (cd.signals.some(s => !s.verified)) notes.push('The collector checks have not yet been verified against a test account, so the cloud data informs the consultant and does not count as evidence or change a score.');
  for (const a of aiUseNotDeclared) notes.push(`${CLOUD_LABELS[a.cloud]}: cloud data shows AI resources in use, but AI use is recorded as ${aiUse}. Revisit the set-up: ${aiUse === 'none' ? 'the AI readiness questions are not asked while it stands.' : 'record it as pilots or production.'}`);
  return { bundles: cd.bundles, signals: cd.signals, proposals, disagreements, overrides, aiUseNotDeclared, notes };
}
