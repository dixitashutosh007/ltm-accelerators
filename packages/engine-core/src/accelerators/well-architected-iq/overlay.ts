/**
 * Industry and regional overlays (W5, docs/well-architected-iq/W5-DESIGN.md, decisions T1-T12 accepted 23 Dec 2026).
 *
 * An overlay is data (principle 1): its regimes, clause mappings, raised targets and extra controls sit in
 * overlays/<id>.json. This module types the file, checks it against the catalogue, the shared regulation registry and
 * the claims register, and works out which regimes a set-up brings into scope. The engine applies the result.
 *
 * - Regimes are records in the shared Sovereign IQ registry (T1); PCI DSS, an industry standard, is held in the overlay.
 * - An overlay never changes a weight or a score (T2): it raises targets where a cited clause requires more, tags findings
 *   with the clauses they relate to, raises severity one band for a binding clause and a control at level 1 or below (T8),
 *   and adds controls that are planned like any other but kept out of pillar scores.
 * - "Supervisor not known", and no supervisor named for a market, apply every regime for that market, marked as assumed (T6).
 */
import bfsiData from './overlays/bfsi.json' with { type: 'json' };
import healthcareData from './overlays/healthcare.json' with { type: 'json' };
import manufacturingData from './overlays/manufacturing.json' with { type: 'json' };
import sharedData from './overlays/shared/regional.json' with { type: 'json' };
import registry from '../sovereign-iq/registry/regimes.json' with { type: 'json' };
import claimsRegister from '../../claims/claims-register.json' with { type: 'json' };
import type { WaiqControl, WaiqQuestion } from './catalogue';
import type { DeliveryRecord } from './delivery';

export type Fit = 'full' | 'partial';
export interface OverlayRegime {
  regime: string;
  /** A region id, or 'all' for a regime that follows the business rather than the market (PCI DSS). */
  market: string;
  /** registry: a record in the shared Sovereign IQ registry (T1). overlay: held here, with its own name and citation. */
  source: 'registry' | 'overlay';
  /** A binding requirement; guidance and industry standards never raise severity (T8). */
  binding: boolean;
  /** Set-up question id → the answers that select the regime (W7 U2). A question not answered applies it, marked assumed. */
  appliesWhen: Record<string, string[]>;
  /** Applied but marked assumed when every answer given to a question is among these (W5d S21: SYSC 15A for an FCA-only firm). */
  assumeIfOnly?: { answers: Record<string, string[]>; because: string };
  /** Shown but not yet applicable (W5d S7): never raises severity, and the reason is always printed. */
  pending?: boolean;
  reason: string;
  name?: string;
  citation?: { text: string; url: string };
  claims: string[];
}
/** Set-up answers that leave a mapping or target out (W5d R9: DORA's simplified framework and microenterprises). */
export type NotWhen = Record<string, string[]>;
export interface OverlayMapping {
  control: string; regime: string; clause: string; helps: string; fit: Fit; claims: string[];
  /** The clause's own grade where it differs from its regime's, such as a binding rule behind guidance (W5d S8, S15). */
  binding?: boolean;
  /** The clause binds only on a fact the set-up does not ask (W5d S6: DORA Art. 26); it never raises severity. */
  condition?: string;
  /** Raises severity under T8. Default: a binding, unconditional clause with a full fit (W5d decision X5). */
  raises?: boolean;
  notWhen?: NotWhen;
}
export interface OverlayTarget { control: string; level: number; regime: string; clause: string; reason: string; claims: string[]; notWhen?: NotWhen }
/** Extra plan dependencies while the overlay applies (W5d X8): the supervisor gate before moving or recovering workloads. */
export interface OverlayDependency { control: string; after: string; regimes: string[]; reason: string }
export interface OverlayControl { control: WaiqControl; question: WaiqQuestion; delivery: DeliveryRecord }
/** One of an overlay's own set-up questions (W7 U2). Asked only for its industry; never scored. */
export interface SetupQuestion {
  id: string;
  label: string;
  kind: 'single' | 'multiple';
  /** Regulator-type: each option names its market and is resolved per market (T6, B5); the engine adds 'unknown'. */
  perMarket?: boolean;
  /** Asked, shown in the report and resolved only when this market is in scope. */
  market?: string;
  hint?: string;
  /** Why a regime was assumed when the question is not answered (or, perMarket, answered 'not known'). */
  because: string;
  /** perMarket: why, when no option was named for the regime's market. */
  becauseNone?: string;
  /** How the report's set-up line names the question, and shows an answer and no answer. */
  report: string;
  reportStyle?: 'labels' | 'yes-no' | 'lower';
  notGiven?: string;
  options: Array<{ id: string; label: string; market?: string }>;
}
export interface Overlay {
  overlayVersion: string;
  status: 'draft' | 'released';
  statusAsOf: string;
  signOff?: { version: string; by: string; on: string; note: string };
  note: string;
  industry: string;
  /** The overlay's name as a heading ("Banking, financial services and insurance"); lower-cased inside sentences. */
  name: string;
  regions: string[];
  setup: { intro: string; questions: SetupQuestion[] };
  dependencies: OverlayDependency[];
  /** Delivery effort when more than one market applies (W5d X12: BFSI-05). */
  effortMultiMarket: Record<string, 'S' | 'M' | 'L'>;
  regimes: OverlayRegime[];
  notAssessed: Array<{ market: string; what: string; reason: string }>;
  /** Shared regional sections (W7 U3) whose mappings the overlay applies; merged into `mappings` at load. */
  includes?: string[];
  mappings: OverlayMapping[];
  targets: OverlayTarget[];
  controls: OverlayControl[];
  notices: { applied: string; assumed: string; notAssessed: string; draft: string };
}

/** The overlay's own set-up answers, recorded in setup.<industry id> and asked only for its industry (W5-DESIGN section 5, W7 U2). */
export type OverlaySetup = Record<string, string | string[] | undefined>;

/** A shared regional section (W7 U3): the clause mappings of one cross-sector regime, held once for every overlay that includes it.
 *  The overlay still declares the regime itself (market, appliesWhen, reason), because who is in scope differs by industry. */
export interface SharedSection { id: string; regime: string; title: string; mappings: OverlayMapping[] }
export const SHARED_SECTIONS: SharedSection[] = (sharedData as unknown as { sections: SharedSection[] }).sections;
const mappingKey = (m: OverlayMapping) => `${m.control}|${m.regime}|${m.clause}`;
/** Merges the included shared sections into the overlay's mappings; a mapping already present (same control, regime and clause) is kept once. */
export function withShared(data: unknown): Overlay {
  const o = data as Overlay;
  const seen = new Set(o.mappings.map(mappingKey));
  const shared = (o.includes ?? []).flatMap(id => SHARED_SECTIONS.find(x => x.id === id)?.mappings ?? []).filter(m => !seen.has(mappingKey(m)) && (seen.add(mappingKey(m)), true));
  return { ...o, mappings: [...o.mappings, ...shared] };
}
export const BFSI: Overlay = withShared(bfsiData);
export const HEALTHCARE: Overlay = withShared(healthcareData);
export const MANUFACTURING: Overlay = withShared(manufacturingData);
export const OVERLAYS: Overlay[] = [BFSI, HEALTHCARE, MANUFACTURING];
export const UNKNOWN_SUPERVISOR = 'unknown';
/** A set-up answer is in a list: a single answer, or any of a multiple answer. */
const answerIn = (a: string | string[] | undefined, values: string[]) => (Array.isArray(a) ? a.some(v => values.includes(v)) : a !== undefined && values.includes(a));
/** The set-up answers leave a mapping or target out (W5d R9). */
export const notWhenExcludes = (n: NotWhen | undefined, answers: OverlaySetup): boolean =>
  !!n && Object.entries(n).some(([q, values]) => answerIn(answers[q], values));
/** The overlay for an industry, if there is one. */
export const overlayFor = (industry: string | undefined): Overlay | undefined => OVERLAYS.find(o => o.industry === industry);

const REGISTRY = new Map<string, any>(((registry as any).regimes as any[]).map(r => [r.id, r]));
const CLAIMS = new Map<string, any>(((claimsRegister as any).claims as any[]).map(c => [c.id, c]));
/** Sovereign IQ assesses this regime (T1): a shared-registry record not held for Well-Architected IQ only. */
export function sovereignAssesses(regime: string): boolean {
  const r = REGISTRY.get(regime);
  return !!r && (!r.assessedBy || r.assessedBy.includes('sovereign-iq'));
}
/** Registry markets for the overlay's regions. */
const REGISTRY_MARKET: Record<string, string> = { eu: 'eu_uk', uk: 'eu_uk', us: 'us', sa: 'gcc', ae: 'gcc', qa: 'gcc' };
/** Words that turn a posture view into a verdict (principle 3). */
export const VERDICT_WORDS = /\bcomplian(t|ce with)\b|\bnon-?complian(t|ce)\b|\bmeets? (the |this |each )?(requirement|clause|regulation|regime)s?\b|\bin breach\b/i;

export const regimeName = (o: Overlay, id: string): string => o.regimes.find(r => r.regime === id)?.name ?? REGISTRY.get(id)?.name ?? id;
export const regimeCitation = (o: Overlay, id: string): { text: string; url: string } | undefined =>
  o.regimes.find(r => r.regime === id)?.citation ?? REGISTRY.get(id)?.citation;
/** Regions where the overlay applies at least one regime; the others are recorded and listed as not assessed. */
export const assessedRegions = (o: Overlay) => o.regions.filter(m => o.regimes.some(r => r.market === m));
export const overlayControlIds = (o: Overlay) => o.controls.map(c => c.control.id);

export interface RegimeInScope {
  regime: string;
  name: string;
  market: string;
  binding: boolean;
  reason: string;
  /** answered: the set-up answers select it. assumed: applied because an answer was not given (T6). */
  basis: 'answered' | 'assumed';
  assumedBecause: string[];
  /** Applies to every firm in the sector in this market: no set-up answer narrows it. */
  sectorWide: boolean;
  pending: boolean;
  claims: string[];
}
export interface ResolvedOverlay {
  overlay: Overlay;
  /** At least one regime is in scope: targets, tags and controls apply. */
  applied: boolean;
  markets: string[];
  regimes: RegimeInScope[];
  targets: Map<string, { level: number; by: OverlayTarget[] }>;
  mappings: Map<string, OverlayMapping[]>;
  notAssessed: Overlay['notAssessed'];
  /** Extra plan dependencies in force: control → controls it waits for. */
  dependsOn: Map<string, string[]>;
  /** Effort overrides in force (more than one market). */
  effort: Map<string, 'S' | 'M' | 'L'>;
}
/** A mapping raises severity under T8 (W5d X5): answered regime, binding unconditional clause, full fit unless marked core. */
export function mappingRaises(m: OverlayMapping, r: Pick<RegimeInScope, 'binding' | 'basis' | 'pending'>): boolean {
  if (r.basis !== 'answered' || r.pending || m.condition) return false;
  const binding = m.binding ?? r.binding;
  return binding && (m.raises ?? m.fit === 'full');
}

/** Which of the overlay's regimes the set-up brings into scope. Pure; null when the industry has no overlay. */
export function resolveOverlay(setup: { industry?: string; regions?: string[] }): ResolvedOverlay | null {
  const o = OVERLAYS.find(x => x.industry === setup.industry);
  if (!o) return null;
  const answers: OverlaySetup = (setup as any)[o.industry] ?? {};
  const regions = setup.regions ?? [];
  const markets = assessedRegions(o).filter(m => regions.includes(m));
  const list = (q: string) => { const a = answers[q]; return Array.isArray(a) ? a : []; };
  const multiples = o.setup.questions.filter(q => q.kind === 'multiple');
  const singles = o.setup.questions.filter(q => q.kind === 'single');
  const regimes: RegimeInScope[] = [];
  if (markets.length) {
    regimeLoop: for (const r of o.regimes) {
      if (r.market !== 'all' && !markets.includes(r.market)) continue;
      const assumed: string[] = [];
      const w = r.appliesWhen;
      const only = r.assumeIfOnly;
      // Multiple answers first, in the overlay's order; a regulator-type answer is resolved for the regime's market (T6, B5).
      for (const q of multiples) {
        const want = w[q.id];
        if (!want) continue;
        const given = list(q.id);
        if (q.perMarket) {
          const forMarket = given.filter(s => q.options.find(x => x.id === s)?.market === r.market);
          if (given.includes(UNKNOWN_SUPERVISOR)) assumed.push(q.because);
          else if (!forMarket.length) assumed.push(q.becauseNone ?? q.because);
          else if (!forMarket.some(s => want.includes(s))) continue regimeLoop;
          else if (only?.answers[q.id] && forMarket.every(s => only.answers[q.id].includes(s))) assumed.push(only.because);
        } else if (!given.length) assumed.push(q.because);
        else if (!given.some(e => want.includes(e))) continue regimeLoop;
      }
      for (const q of multiples) {
        const given = list(q.id);
        if (!q.perMarket && only?.answers[q.id] && given.length && given.every(e => only.answers[q.id].includes(e))) assumed.push(only.because);
      }
      for (const q of singles) {
        const want = w[q.id];
        if (!want) continue;
        const a = answers[q.id];
        if (a === undefined || a === 'unknown') assumed.push(q.because);
        else if (!want.includes(a as string)) continue regimeLoop;
      }
      regimes.push({
        regime: r.regime, name: regimeName(o, r.regime), market: r.market, binding: r.binding, reason: r.reason,
        basis: assumed.length ? 'assumed' : 'answered', assumedBecause: assumed, sectorWide: !Object.keys(w).length, pending: !!r.pending, claims: r.claims
      });
    }
  }
  const inScope = new Set(regimes.map(r => r.regime));
  const excluded = (n?: NotWhen) => notWhenExcludes(n, answers);
  const targets = new Map<string, { level: number; by: OverlayTarget[] }>();
  for (const t of o.targets) {
    if (!inScope.has(t.regime) || excluded(t.notWhen)) continue;
    const cur = targets.get(t.control);
    if (!cur || t.level > cur.level) targets.set(t.control, { level: t.level, by: [...(cur && cur.level === t.level ? cur.by : []), t] });
    else if (t.level === cur.level) cur.by.push(t);
  }
  const mappings = new Map<string, OverlayMapping[]>();
  for (const m of o.mappings) if (inScope.has(m.regime) && !excluded(m.notWhen)) mappings.set(m.control, [...(mappings.get(m.control) ?? []), m]);
  const recorded = new Set([...regions, 'all']);
  const dependsOn = new Map<string, string[]>();
  for (const d of o.dependencies ?? []) if (d.regimes.some(g => inScope.has(g))) dependsOn.set(d.control, [...new Set([...(dependsOn.get(d.control) ?? []), d.after])]);
  const effort = new Map<string, 'S' | 'M' | 'L'>(markets.length > 1 ? Object.entries(o.effortMultiMarket ?? {}) : []);
  return {
    overlay: o, applied: regimes.length > 0, markets, regimes, targets, mappings,
    notAssessed: o.notAssessed.filter(n => recorded.has(n.market)), dependsOn, effort
  };
}

/**
 * Checks an overlay against the catalogue, the shared registry, the claims register and the offerings. Returns failures.
 * catalogueTargets: the base target of each catalogue control, so a raised target is above it.
 */
export function validateOverlay(o: Overlay, ctx: {
  controls: Map<string, { pillar: string }>; baseTarget: (id: string) => number; pillars: string[];
  offerings: Map<string, string>; regions: readonly string[];
}): string[] {
  const out: string[] = [];
  const claimOk = (id: string, at: string) => {
    const c = CLAIMS.get(id);
    if (!c) out.push(`${at}: unknown claim ${id}`);
    else if (c.verification === 'UNSOURCED') out.push(`${at}: claim ${id} is unsourced`);
  };
  if (!/^\d+\.\d+\.\d+$/.test(o.overlayVersion)) out.push('overlayVersion: expected x.y.z');
  if (!['draft', 'released'].includes(o.status)) out.push('status: expected draft or released');
  if (o.status === 'released' && o.signOff?.version !== o.overlayVersion) out.push('status released needs a sign-off for this version (T10)');
  for (const r of o.regions) if (!ctx.regions.includes(r)) out.push(`regions: unknown region ${r}`);
  if (!o.name?.trim()) out.push('name: required');
  const included = new Set<string>();
  for (const id of o.includes ?? []) {
    const sec = SHARED_SECTIONS.find(x => x.id === id);
    if (included.has(id)) out.push(`includes: ${id} listed twice`);
    included.add(id);
    if (!sec) out.push(`includes: unknown shared section ${id}`);
    else if (!o.regimes.some(r => r.regime === sec.regime)) out.push(`includes: ${id} maps ${sec.regime}, which the overlay does not declare`);
  }
  const Q = new Map<string, SetupQuestion>();
  for (const q of o.setup.questions) {
    const at = `setup.${q.id}`;
    if (Q.has(q.id)) out.push(`${at}: listed twice`);
    Q.set(q.id, q);
    if (!['single', 'multiple'].includes(q.kind)) out.push(`${at}: kind must be single or multiple`);
    if (q.perMarket && q.kind !== 'multiple') out.push(`${at}: a per-market question takes multiple answers`);
    if (q.market && !o.regions.includes(q.market)) out.push(`${at}: market ${q.market} is not an overlay region`);
    if (!q.label.trim() || !q.report.trim() || q.because === undefined) out.push(`${at}: label, report and because are required`);
    if (!q.options.length || new Set(q.options.map(x => x.id)).size !== q.options.length) out.push(`${at}: options must be given, without repeats`);
    for (const x of q.options) {
      if (q.perMarket && x.id === UNKNOWN_SUPERVISOR) out.push(`${at}: '${UNKNOWN_SUPERVISOR}' is added by the engine`);
      if (q.perMarket && !o.regions.includes(x.market ?? '')) out.push(`${at}.${x.id}: market ${x.market} is not an overlay region`);
    }
  }
  const answersOk = (m: Record<string, string[]> | undefined, at: string, what: string) => {
    for (const [k, vs] of Object.entries(m ?? {})) {
      const q = Q.get(k);
      if (!q) { out.push(`${at}: ${what} names unknown set-up question ${k}`); continue; }
      for (const v of vs) if (!q.options.some(x => x.id === v)) out.push(`${at}: unknown ${q.report} answer ${v}`);
    }
  };
  const notWhenOk = (n: NotWhen | undefined, at: string) => answersOk(n, at, 'notWhen');

  const regimeIds = new Set<string>();
  for (const r of o.regimes) {
    const at = `regime ${r.regime}`;
    if (regimeIds.has(r.regime)) out.push(`${at}: listed twice`);
    regimeIds.add(r.regime);
    if (r.market !== 'all' && !o.regions.includes(r.market)) out.push(`${at}: market ${r.market} is not an overlay region`);
    if (r.source === 'registry') {
      const g = REGISTRY.get(r.regime);
      if (!g) out.push(`${at}: not in the shared registry (T1)`);
      else {
        if (g.market !== REGISTRY_MARKET[r.market]) out.push(`${at}: registry market ${g.market} does not match ${r.market}`);
        if (g.verification?.status === 'UNSOURCED') out.push(`${at}: registry record is unsourced`);
      }
      if (r.name || r.citation) out.push(`${at}: a registry regime takes its name and citation from the registry`);
    } else if (!r.name || !r.citation?.url) out.push(`${at}: an overlay-held regime needs a name and a citation`);
    answersOk(r.appliesWhen, at, 'appliesWhen');
    answersOk(r.assumeIfOnly?.answers, at, 'assumeIfOnly');
    for (const [k, vs] of Object.entries(r.appliesWhen)) {
      const q = Q.get(k);
      if (q?.perMarket) for (const v of vs) { const m = q.options.find(x => x.id === v)?.market; if (m && m !== r.market) out.push(`${at}: ${q.report} ${v} belongs to ${m}, not ${r.market}`); }
      if (q?.market && r.market !== q.market) out.push(`${at}: ${q.report} is asked only for ${q.market}, not ${r.market}`);
    }
    for (const [k, vs] of Object.entries(r.assumeIfOnly?.answers ?? {})) if (Q.get(k)?.perMarket) for (const v of vs) if (!(r.appliesWhen[k] ?? []).includes(v)) out.push(`${at}: assumeIfOnly names ${v}, which does not select the regime`);
    if (r.pending && r.binding) out.push(`${at}: a regime not yet applicable cannot be binding`);
    if (!r.claims.length) out.push(`${at}: needs at least one claim`);
    for (const c of r.claims) claimOk(c, at);
    if (VERDICT_WORDS.test(r.reason)) out.push(`${at}: reason uses verdict wording`);
  }

  const own = new Map(o.controls.map(c => [c.control.id, c]));
  const known = (id: string) => ctx.controls.has(id) || own.has(id);
  const seenMap = new Set<string>();
  for (const m of o.mappings) {
    const at = `mapping ${m.control} → ${m.regime}`;
    if (!known(m.control)) out.push(`${at}: unknown control`);
    if (!regimeIds.has(m.regime)) out.push(`${at}: regime not listed in the overlay`);
    if (!['full', 'partial'].includes(m.fit)) out.push(`${at}: fit must be full or partial`);
    const key = `${m.control}|${m.regime}|${m.clause}`;
    if (seenMap.has(key)) out.push(`${at}: duplicate mapping for ${m.clause}`);
    seenMap.add(key);
    if (!m.clause.trim() || !m.helps.trim()) out.push(`${at}: clause and helps are required`);
    if (VERDICT_WORDS.test(m.helps)) out.push(`${at}: uses verdict wording`);
    if (!m.claims.length) out.push(`${at}: needs at least one claim`);
    for (const c of m.claims) claimOk(c, at);
    if (m.condition !== undefined && (!m.condition.trim() || m.raises)) out.push(`${at}: a conditional clause states its condition and never raises severity`);
    if (m.raises && !(m.binding ?? o.regimes.find(r => r.regime === m.regime)?.binding)) out.push(`${at}: only a binding clause raises severity`);
    notWhenOk(m.notWhen, at);
    // The cited article must be in a claim's source or statement (W5d CL1: a wrong article number slipped through).
    const arts = [...m.clause.matchAll(/\bArt\.\s*(\d+)/g)].map(x => x[1]);
    for (const a of arts) if (!m.claims.some(id => { const c = CLAIMS.get(id); return c && new RegExp(`\\bArt(icle)?s?\\.?\\s*(\\d+[^;]*?)?\\b${a}\\b`).test(`${c.source?.article ?? ''} ${c.statement}`); }))
      out.push(`${at}: Art. ${a} is not cited by any of its claims`);
  }
  for (const t of o.targets) {
    const at = `target ${t.control} (${t.regime})`;
    if (!ctx.controls.has(t.control)) out.push(`${at}: targets are raised on catalogue controls only`);
    else if (t.level <= ctx.baseTarget(t.control)) out.push(`${at}: level ${t.level} does not raise the base target ${ctx.baseTarget(t.control)}`);
    if (t.level > 4) out.push(`${at}: level above 4`);
    if (!regimeIds.has(t.regime)) out.push(`${at}: regime not listed in the overlay`);
    else if (!o.regimes.find(r => r.regime === t.regime)!.binding) out.push(`${at}: only a binding clause raises a target`);
    if (!o.mappings.some(m => m.control === t.control && m.regime === t.regime)) out.push(`${at}: no mapping cites the clause that raises it`);
    if (!t.claims.length) out.push(`${at}: needs a claim citing the clause (section 7)`);
    for (const c of t.claims) claimOk(c, at);
    notWhenOk(t.notWhen, at);
  }
  for (const d of o.dependencies ?? []) {
    const at = `dependency ${d.control} after ${d.after}`;
    if (!known(d.control) || !known(d.after) || d.control === d.after) out.push(`${at}: unknown control`);
    for (const g of d.regimes) if (!regimeIds.has(g)) out.push(`${at}: regime ${g} not listed`);
    if (!d.reason.trim()) out.push(`${at}: reason required`);
  }
  for (const [id, e] of Object.entries(o.effortMultiMarket ?? {})) if (!own.has(id) || !['S', 'M', 'L'].includes(e)) out.push(`effortMultiMarket ${id}: an overlay control with effort S, M or L`);

  for (const oc of o.controls) {
    const c = oc.control, q = oc.question, d = oc.delivery;
    const at = c.id;
    if (!/^[A-Z]+-\d{2}$/.test(c.id) || ctx.controls.has(c.id)) out.push(`${at}: overlay control ids are new and unique`);
    if (!ctx.pillars.includes(c.pillar)) out.push(`${at}: unknown pillar ${c.pillar}`);
    if (c.maturity.length !== 5 || c.maturity.some((m, i) => m.level !== i || !m.anchor.trim())) out.push(`${at}: maturity levels 0 to 4 with anchors`);
    if (![1, 2, 3].includes(c.weight)) out.push(`${at}: weight 1 to 3`);
    if (c.capsPillar) out.push(`${at}: overlay controls are not scored, so they cannot cap a pillar`);
    for (const s of c.executive) if (c.scope !== 'both' && c.scope !== s) out.push(`${at}: executive in ${s} scope but the control is ${c.scope}-only`);
    if (q.control !== c.id || q.id !== `${c.id}-Q1`) out.push(`${at}: question id and control must match`);
    if (q.scope !== c.scope) out.push(`${at}: question scope differs from the control`);
    if (q.modes.includes('executive') !== c.executive.length > 0) out.push(`${at}: executive mode differs from its control`);
    if (!q.modes.includes('workshop')) out.push(`${at}: every question is asked in workshop mode`);
    if (q.type !== 'objective' || q.options.length !== 5 || q.options.some((x, i) => x.maturity !== i || x.label !== c.maturity[i].anchor)) out.push(`${at}: options must be the five maturity anchors in order`);
    if (!q.unknown || q.prefill) out.push(`${at}: Unknown allowed, never prefilled`);
    for (const cl of c.claims ?? []) claimOk(cl, at);
    if (d.control !== c.id) out.push(`${at}: delivery record names ${d.control}`);
    for (const k of ['gap', 'action', 'ownerRole', 'milestone', 'kpi', 'risk', 'decision', 'unknownAction'] as const) if (!d[k]?.trim()) out.push(`${at}: delivery ${k} is required`);
    if (!['S', 'M', 'L'].includes(d.effort)) out.push(`${at}: delivery effort must be S, M or L`);
    for (const x of d.dependsOn) if (!known(x) || x === c.id) out.push(`${at}: depends on unknown control ${x}`);
    if (d.dependsOn.length && !d.interimAction?.trim()) out.push(`${at}: interimAction is required with dependencies (J2)`);
    const type = ctx.offerings.get(d.offering);
    if (!type) out.push(`${at}: unknown offering ${d.offering}`);
    else if (type === 'Route') out.push(`${at}: maps to a route`);
    if (!o.mappings.some(m => m.control === c.id)) out.push(`${at}: an overlay control needs at least one mapping`);
    for (const txt of [c.title, c.statement, c.whyItMatters, d.action, d.gap]) if (VERDICT_WORDS.test(txt)) out.push(`${at}: uses verdict wording`);
  }
  for (const [k, v] of Object.entries(o.notices)) if (VERDICT_WORDS.test(v)) out.push(`notices.${k}: uses verdict wording`);
  for (const n of o.notAssessed) if (n.market !== 'all' && n.market !== 'mea-other' && !o.regions.includes(n.market)) out.push(`notAssessed: unknown market ${n.market}`);
  // Every overlay region without a regime must say why it is not assessed.
  for (const m of o.regions) if (!o.regimes.some(r => r.market === m) && !o.notAssessed.some(n => n.market === m)) out.push(`region ${m}: no regime and no not-assessed entry`);
  return out;
}
