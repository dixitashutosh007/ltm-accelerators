/**
 * The delivery plan (W4-DESIGN.md section 5, decisions H4 and H5): the findings the engine already ranked, given a wave,
 * a start month, an owner role, an effort and an offering from the delivery library. It sorts and sequences; it never
 * changes a level, a severity or a score. Computed on the server with the result, so the screen, the PDF and the
 * backlog read the same plan. W4c (decisions J1-J13): Unknown answers become find-out work, a Critical finding always starts
 * in Now (with an interim action when its prerequisite is not met), quick wins start in Now, dependencies share a cloud
 * and wait for the prerequisite's milestone (its lower duration), and starts past month 18 are flagged.
 */
import type { Cloud, Finding, PillarResult, Severity, AnswerKind } from './evaluate';
import { WAIQ_DELIVERY, deliveryOf, type Effort, type WaveId } from './delivery';

export interface PlanItem {
  /** Unique per finding: a control can have one finding per group of clouds (control@cloud+cloud). */
  id: string;
  /** Neutral reference, one per control in priority order (F-01, F-02 ...), used in the PDF and the backlog (J4). */
  ref: string;
  control: string;
  title: string;
  /** The finding stated as a gap (W4c B2). */
  gap: string;
  pillar: string;
  severity: Severity;
  answer: Exclude<AnswerKind, 'blank' | 'na'>;
  clouds: Cloud[];
  capsPillar: boolean;
  /** What to do: the library's written action, or its find-out action when the answer was Unknown (W4c B1, A3). */
  action: string;
  /** Unknown answers become find-out work: small, no dependencies, never a quick win (W4c A3, J7). */
  discovery: boolean;
  wave: WaveId;
  /** Month 1 is the first month of the programme. */
  startMonth: number;
  /** Quarter 1 is months 1 to 3; the report shows quarters, not months (J6). */
  startQuarter: number;
  /** Later than the 18-month horizon: shown as beyond it, never silently filed under Later (W4c A2). */
  beyondHorizon: boolean;
  durationMonths: [number, number];
  effort: Effort;
  ownerRole: string;
  /** Plan items (ids) of prerequisites that share a cloud with this one (W4c A5). */
  after: string[];
  /**
   * A Critical finding whose prerequisite is not yet met starts in Now with this interim action; the full fix follows from
   * fullFixMonth (J2).
   */
  interim: { action: string; fullFixMonth: number } | null;
  /** Pulled into Now because a Critical finding depends on it (J2). */
  pulledBy: string[];
  milestone: string;
  kpi: string;
  risk: string;
  decision: string;
  offering: string;
  /** Critical or High, effort S, a confirmed gap, no open dependency; always in Now (H5, J3). */
  quickWin: boolean;
}

export interface Route { id: 'REF.FINOPS_IQ' | 'REF.RESILIENCE_IQ' | 'REF.SOVEREIGN_IQ' | 'REF.MODERNIZATION_IQ'; controls: string[]; reason: string }

export interface DeliveryPlan {
  /** In priority order: severity band (the engine's order), then smaller effort first (H5). */
  items: PlanItem[];
  waves: Array<{ id: WaveId; name: string; months: [number, number]; items: string[] }>;
  /** The five decisions for the executive summary: the first five controls' decisions (find-out steps when Unknown). */
  topDecisions: Array<{ control: string; decision: string }>;
  routes: Route[];
  /** Consultant only: owner roles with more than three actions starting in one quarter (J6). No levelling. */
  capacityWarnings: Array<{ ownerRole: string; quarter: number; count: number }>;
  claimIds: string[];
}

export interface PlanContext {
  /** Industry and regional overlays recorded but not applied (all of them before W5). */
  overlays: Array<{ kind: 'industry' | 'region'; value: string }>;
  /** An industry overlay was applied (W5): the Sovereign IQ route then points to depth, not to something left unassessed. */
  overlayApplied?: boolean;
  /** Regimes applied here that Sovereign IQ also assesses (W5c): named in its route. */
  sovereignRegimes?: string[];
  /** Regimes whose resilience depth Resilience IQ owns (W5d X1): named in its route. */
  resilienceRegimes?: string[];
  /** Extra dependencies while an overlay applies (W5d X8): control → controls it waits for. */
  dependsOn?: Map<string, string[]>;
  /** Effort overrides while an overlay applies (W5d X12). */
  effort?: Map<string, Effort>;
}

const SEVERITY_ORDER: Record<Severity, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };
const EFFORT_ORDER: Record<Effort, number> = { S: 0, M: 1, L: 2 };
/** Routed to Resilience IQ when below target; REL-10 and REL-12 added on the W4d review (decision P10). */
const RESILIENCE_CONTROLS = ['REL-01', 'REL-03', 'REL-04', 'REL-10', 'REL-11', 'REL-12', 'BFSI-02'];
const MODERNIZATION_CONTROLS = ['SUS-04', 'PERF-02', 'SEC-04'];
const REGULATED = ['bfsi', 'healthcare', 'public-sector'];
const HORIZON = 18;
const CAPACITY_LIMIT = 3;

/** The wave a finding's severity puts it in, before dependencies (H4). Unknown answers are find-out work in weeks 1-8 (W4c re-check). */
export function baseWave(f: Pick<Finding, 'severity' | 'capsPillar' | 'answer'>): WaveId {
  if (f.answer === 'unknown') return 'now';
  if (f.severity === 'Critical') return 'now';
  if (f.capsPillar && f.severity === 'High') return 'now';
  if (f.severity === 'High' || f.severity === 'Medium') return 'next';
  return 'later';
}

const waveOfMonth = (m: number): WaveId => WAIQ_DELIVERY.waves.find(w => m >= w.months[0] && m <= w.months[1])?.id ?? 'later';
const waveStart = (w: WaveId) => WAIQ_DELIVERY.waves.find(x => x.id === w)!.months[0];
const waveEnd = (w: WaveId) => WAIQ_DELIVERY.waves.find(x => x.id === w)!.months[1];
/** The month the full fix starts: after the first step when there is one. */
export const fullFixStart = (i: Pick<PlanItem, 'startMonth' | 'interim'>) => i.interim?.fullFixMonth ?? i.startMonth;

export const planId = (f: Pick<Finding, 'control' | 'clouds'>) => `${f.control}@${f.clouds.join('+')}`;

export function deliveryPlan(findings: Finding[], pillars: PillarResult[], ctx: PlanContext): DeliveryPlan {
  const engineOrder = new Map(findings.map((f, i) => [planId(f), i]));
  const scale = WAIQ_DELIVERY.effortScale;
  const shareCloud = (a: Finding, b: Finding) => a.clouds.some(c => b.clouds.includes(c));
  const isDiscovery = (f: Finding) => f.answer === 'unknown';
  // Prerequisites: confirmed gaps on a control this one depends on, sharing a cloud with it (A5). Find-out work waits for nothing (A3).
  const depsOf = (control: string) => [...deliveryOf(control)!.dependsOn, ...(ctx.dependsOn?.get(control) ?? [])];
  const prereqsOf = (f: Finding) => (isDiscovery(f) ? [] : findings.filter(y => !isDiscovery(y) && depsOf(f.control).includes(y.control) && shareCloud(f, y)));
  // J2: a Critical finding's direct prerequisites are pulled into Now.
  const pulledBy = new Map<string, string[]>();
  for (const f of findings) if (f.severity === 'Critical' && !isDiscovery(f))
    for (const p of prereqsOf(f)) pulledBy.set(planId(p), [...(pulledBy.get(planId(p)) ?? []), planId(f)]);

  const items = new Map<string, PlanItem>();
  // The library has no cycles (validateDelivery), so a depth-first walk settles every start month.
  const settle = (f: Finding): PlanItem => {
    const id = planId(f);
    const done = items.get(id);
    if (done) return done;
    const d = deliveryOf(f.control)!;
    const discovery = isDiscovery(f);
    const prereqs = prereqsOf(f);
    const effort: Effort = discovery ? 'S' : ctx.effort?.get(f.control) ?? d.effort;
    const durationMonths = (discovery ? [1, 1] : [...scale[effort].durationMonths]) as [number, number];
    // A prerequisite is ready at its start plus its lower duration: the milestone, not the latest finish (J2).
    // Timed from the prerequisite's full fix, not its first step (W4c re-check S3).
    const ready = Math.max(0, ...prereqs.map(y => { const p = settle(y); return fullFixStart(p) + p.durationMonths[0]; }));
    const pulled = pulledBy.get(id) ?? [];
    const base = waveStart(pulled.length ? 'now' : baseWave(f));
    const quickWin = !discovery && (f.severity === 'Critical' || f.severity === 'High') && effort === 'S' && ready <= waveStart('now');
    // Find-out work is one to two weeks: critical, high and capping unknowns in weeks 1-4, the rest in weeks 5-8 (W4c re-check).
    const urgentUnknown = f.capsPillar || f.severity === 'Critical' || f.severity === 'High';
    let startMonth = discovery ? (urgentUnknown ? 1 : 2) : quickWin ? waveStart('now') : Math.max(base, ready);
    let interim: PlanItem['interim'] = null;
    // A first step only when the full fix would start after the first wave (W4c re-check S2).
    if (!discovery && f.severity === 'Critical' && startMonth > waveEnd('now')) {
      interim = { action: d.interimAction ?? d.unknownAction, fullFixMonth: startMonth };
      startMonth = waveStart('now');
    }
    const item: PlanItem = {
      id, ref: '', control: f.control, title: f.title, gap: d.gap, pillar: f.pillar, severity: f.severity, answer: f.answer, clouds: f.clouds, capsPillar: f.capsPillar,
      action: discovery ? d.unknownAction : d.action, discovery,
      wave: waveOfMonth(startMonth), startMonth, startQuarter: Math.ceil(startMonth / 3), beyondHorizon: startMonth > HORIZON,
      durationMonths, effort, ownerRole: d.ownerRole, after: prereqs.map(planId), interim, pulledBy: pulled,
      milestone: d.milestone, kpi: d.kpi, risk: d.risk, decision: discovery ? d.unknownAction : d.decision, offering: discovery ? 'OFF.CLOUD.DISCOVERY' : d.offering,
      quickWin
    };
    items.set(id, item);
    return item;
  };
  for (const f of findings) settle(f);

  const ordered = [...items.values()].sort((a, b) =>
    SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || EFFORT_ORDER[a.effort] - EFFORT_ORDER[b.effort] || engineOrder.get(a.id)! - engineOrder.get(b.id)!);

  const refs = new Map<string, string>();
  for (const i of ordered) if (!refs.has(i.control)) refs.set(i.control, `F-${String(refs.size + 1).padStart(2, '0')}`);
  for (const i of ordered) i.ref = refs.get(i.control)!;
  const uniq = (xs: string[]) => [...new Set(xs)];
  const confirmed = ordered.filter(i => !i.discovery);
  const routes: Route[] = [];
  const cost = pillars.find(p => p.id === 'COST');
  // Route reasons never name a level, so they stay true when the client edition withholds scores (W4c C6).
  if (cost?.rated && cost.score !== null && cost.score < 2)
    routes.push({ id: 'REF.FINOPS_IQ', controls: uniq(ordered.filter(i => i.pillar === 'COST').map(i => i.control)), reason: 'Cost allocation, budgets or commitments need a fuller view.' });
  const rel = uniq(ordered.filter(i => RESILIENCE_CONTROLS.includes(i.control)).map(i => i.control));
  const relConfirmed = confirmed.some(i => RESILIENCE_CONTROLS.includes(i.control));
  // W5d X1: name the resilience regimes Resilience IQ assesses in depth; never SAMA BCM, which it does not cover.
  const relRegimes = ctx.overlayApplied && ctx.resilienceRegimes?.length ? ` It also assesses, in depth beyond the clauses mapped here: ${ctx.resilienceRegimes.join('; ')}.` : '';
  if (rel.length) routes.push({ id: 'REF.RESILIENCE_IQ', controls: rel, reason: (relConfirmed
    ? 'Recovery objectives, backups or disaster recovery testing are below target or not confirmed.'
    : 'Recovery objectives, backups and disaster recovery testing are not yet known; Resilience IQ assesses business continuity and recovery in depth.') + relRegimes });
  const regulated = ctx.overlays.filter(o => o.kind === 'industry' && REGULATED.includes(o.value));
  const regions = ctx.overlays.filter(o => o.kind === 'region');
  if (regulated.length || regions.length)
    routes.push({ id: 'REF.SOVEREIGN_IQ', controls: [], reason: !ctx.overlayApplied
      ? 'An industry or regional requirement was recorded but is not assessed here.'
      : ctx.sovereignRegimes?.length
        ? `Sovereign IQ assesses data sovereignty and, in depth beyond the clauses mapped here, these regimes: ${ctx.sovereignRegimes.join('; ')}.`
        : 'Data sovereignty and residency are assessed in the jurisdictions Sovereign IQ covers; the regimes applied here are not among them.' });
  const mod = uniq(confirmed.filter(i => MODERNIZATION_CONTROLS.includes(i.control)).map(i => i.control));
  if (mod.length) routes.push({ id: 'REF.MODERNIZATION_IQ', controls: mod, reason: 'Architecture choices, hardware generations or legacy applications hold findings back.' });

  const load = new Map<string, number>();
  for (const i of ordered) { const k = `${i.ownerRole}|${i.startQuarter}`; load.set(k, (load.get(k) ?? 0) + 1); }
  const capacityWarnings = [...load].filter(([, n]) => n > CAPACITY_LIMIT)
    .map(([k, count]) => { const [ownerRole, q] = k.split('|'); return { ownerRole, quarter: Number(q), count }; })
    .sort((a, b) => a.quarter - b.quarter || b.count - a.count);

  return {
    items: ordered,
    waves: WAIQ_DELIVERY.waves.map(w => ({ id: w.id, name: w.name, months: w.months, items: ordered.filter(i => i.wave === w.id).map(i => i.id) })),
    topDecisions: ordered.filter((i, n) => ordered.findIndex(x => x.control === i.control) === n).slice(0, 5).map(i => ({ control: i.control, decision: i.decision })),
    routes,
    capacityWarnings,
    claimIds: [...WAIQ_DELIVERY.claimIds]
  };
}
