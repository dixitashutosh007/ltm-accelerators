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
  appliesWhen: { entityTypes?: string[]; supervisors?: string[]; cardData?: string[] };
  reason: string;
  name?: string;
  citation?: { text: string; url: string };
  claims: string[];
}
export interface OverlayMapping { control: string; regime: string; clause: string; helps: string; fit: Fit; claims: string[] }
export interface OverlayTarget { control: string; level: number; regime: string; clause: string; reason: string; claims: string[] }
export interface OverlayControl { control: WaiqControl; question: WaiqQuestion; delivery: DeliveryRecord }
export interface Overlay {
  overlayVersion: string;
  status: 'draft' | 'released';
  statusAsOf: string;
  signOff?: { version: string; by: string; on: string; note: string };
  note: string;
  industry: string;
  regions: string[];
  setup: {
    entityTypes: Array<{ id: string; label: string }>;
    supervisors: Array<{ id: string; label: string; market: string }>;
    cardData: Array<{ id: string; label: string }>;
  };
  regimes: OverlayRegime[];
  notAssessed: Array<{ market: string; what: string; reason: string }>;
  mappings: OverlayMapping[];
  targets: OverlayTarget[];
  controls: OverlayControl[];
  notices: { applied: string; assumed: string; notAssessed: string; draft: string };
}

/** The overlay's own set-up answers, recorded in setup.<overlay id> and asked only for its industry (W5-DESIGN section 5). */
export interface OverlaySetup { entityTypes?: string[]; supervisors?: string[]; cardData?: string }

export const BFSI: Overlay = bfsiData as unknown as Overlay;
export const OVERLAYS: Overlay[] = [BFSI];
export const UNKNOWN_SUPERVISOR = 'unknown';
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
}

/** Which of the overlay's regimes the set-up brings into scope. Pure; null when the industry has no overlay. */
export function resolveOverlay(setup: { industry?: string; regions?: string[]; bfsi?: OverlaySetup }): ResolvedOverlay | null {
  const o = OVERLAYS.find(x => x.industry === setup.industry);
  if (!o) return null;
  const answers: OverlaySetup = (setup as any)[o.industry] ?? {};
  const regions = setup.regions ?? [];
  const markets = assessedRegions(o).filter(m => regions.includes(m));
  const entity = answers.entityTypes ?? [];
  const sups = answers.supervisors ?? [];
  const regimes: RegimeInScope[] = [];
  if (markets.length) {
    for (const r of o.regimes) {
      if (r.market !== 'all' && !markets.includes(r.market)) continue;
      const assumed: string[] = [];
      const w = r.appliesWhen;
      if (w.entityTypes) {
        if (!entity.length) assumed.push('entity type not given');
        else if (!entity.some(e => w.entityTypes!.includes(e))) continue;
      }
      if (w.supervisors) {
        const forMarket = sups.filter(s => o.setup.supervisors.find(x => x.id === s)?.market === r.market);
        if (sups.includes(UNKNOWN_SUPERVISOR)) assumed.push('supervisor not known');
        else if (!forMarket.length) assumed.push('no supervisor named for this market');
        else if (!forMarket.some(s => w.supervisors!.includes(s))) continue;
      }
      if (w.cardData) {
        if (answers.cardData === undefined || answers.cardData === 'unknown') assumed.push('card data in the cloud not known');
        else if (!w.cardData.includes(answers.cardData)) continue;
      }
      regimes.push({
        regime: r.regime, name: regimeName(o, r.regime), market: r.market, binding: r.binding, reason: r.reason,
        basis: assumed.length ? 'assumed' : 'answered', assumedBecause: assumed, claims: r.claims
      });
    }
  }
  const inScope = new Set(regimes.map(r => r.regime));
  const targets = new Map<string, { level: number; by: OverlayTarget[] }>();
  for (const t of o.targets) {
    if (!inScope.has(t.regime)) continue;
    const cur = targets.get(t.control);
    if (!cur || t.level > cur.level) targets.set(t.control, { level: t.level, by: [...(cur && cur.level === t.level ? cur.by : []), t] });
    else if (t.level === cur.level) cur.by.push(t);
  }
  const mappings = new Map<string, OverlayMapping[]>();
  for (const m of o.mappings) if (inScope.has(m.regime)) mappings.set(m.control, [...(mappings.get(m.control) ?? []), m]);
  const recorded = new Set([...regions, 'all']);
  return {
    overlay: o, applied: regimes.length > 0, markets, regimes, targets, mappings,
    notAssessed: o.notAssessed.filter(n => recorded.has(n.market))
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
  const supIds = new Set(o.setup.supervisors.map(s => s.id));
  if (supIds.has(UNKNOWN_SUPERVISOR)) out.push(`setup.supervisors: '${UNKNOWN_SUPERVISOR}' is added by the engine`);
  for (const s of o.setup.supervisors) if (!o.regions.includes(s.market)) out.push(`setup.supervisors.${s.id}: market ${s.market} is not an overlay region`);
  const entityIds = new Set(o.setup.entityTypes.map(e => e.id));
  const cardIds = new Set(o.setup.cardData.map(e => e.id));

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
    for (const s of r.appliesWhen.supervisors ?? []) {
      const sup = o.setup.supervisors.find(x => x.id === s);
      if (!sup) out.push(`${at}: unknown supervisor ${s}`);
      else if (sup.market !== r.market) out.push(`${at}: supervisor ${s} belongs to ${sup.market}, not ${r.market}`);
    }
    for (const e of r.appliesWhen.entityTypes ?? []) if (!entityIds.has(e)) out.push(`${at}: unknown entity type ${e}`);
    for (const c of r.appliesWhen.cardData ?? []) if (!cardIds.has(c)) out.push(`${at}: unknown card data answer ${c}`);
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
  }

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
