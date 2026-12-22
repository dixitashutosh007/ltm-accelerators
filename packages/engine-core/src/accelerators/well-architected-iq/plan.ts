/**
 * The delivery plan (W4-DESIGN.md section 5, decisions H4 and H5): the findings the engine already ranked, given a wave,
 * a start month, an owner role, an effort and an offering from the delivery library. It sorts and sequences; it never
 * changes a level, a severity or a score. Computed on the server with the result, so the screen, the PDF and the
 * backlog read the same plan.
 */
import type { Cloud, Finding, PillarResult, Severity, AnswerKind } from './evaluate';
import { WAIQ_DELIVERY, deliveryOf, type Effort, type WaveId } from './delivery';

export interface PlanItem {
  /** Unique per finding: a control can have one finding per group of clouds (control@cloud+cloud). */
  id: string;
  control: string;
  title: string;
  pillar: string;
  severity: Severity;
  answer: Exclude<AnswerKind, 'blank' | 'na'>;
  clouds: Cloud[];
  capsPillar: boolean;
  /** What to do: the engine's next step, or the library's find-out action when the answer was Unknown. */
  action: string;
  wave: WaveId;
  /** Month 1 is the first month of the programme. */
  startMonth: number;
  durationMonths: [number, number];
  effort: Effort;
  ownerRole: string;
  /** Plan items (ids) of prerequisite controls; this action starts once they are expected to finish. */
  after: string[];
  milestone: string;
  kpi: string;
  risk: string;
  decision: string;
  offering: string;
  /** Critical or High, with effort S (H5). */
  quickWin: boolean;
}

export interface Route { id: 'REF.FINOPS_IQ' | 'REF.RESILIENCE_IQ' | 'REF.SOVEREIGN_IQ'; controls: string[]; reason: string }

export interface DeliveryPlan {
  /** In priority order: severity band (the engine's order), then smaller effort first (H5). */
  items: PlanItem[];
  waves: Array<{ id: WaveId; name: string; months: [number, number]; items: string[] }>;
  /** The five decisions for the executive summary: the first five items' decisions. */
  topDecisions: Array<{ control: string; decision: string }>;
  routes: Route[];
  claimIds: string[];
}

const SEVERITY_ORDER: Record<Severity, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };
const EFFORT_ORDER: Record<Effort, number> = { S: 0, M: 1, L: 2 };
const RESILIENCE_CONTROLS = ['REL-01', 'REL-03', 'REL-04', 'REL-11'];
const SOVEREIGN_CONTROLS = ['SEC-06', 'AIR-03'];

/** The wave a finding's severity puts it in, before dependencies (H4). */
export function baseWave(f: Pick<Finding, 'severity' | 'capsPillar' | 'answer'>): WaveId {
  if (f.severity === 'Critical') return 'now';
  if (f.capsPillar && (f.severity === 'High' || f.answer === 'unknown')) return 'now';
  if (f.severity === 'High' || f.severity === 'Medium') return 'next';
  return 'later';
}

const waveOfMonth = (m: number): WaveId => WAIQ_DELIVERY.waves.find(w => m >= w.months[0] && m <= w.months[1])?.id ?? 'later';

export const planId = (f: Pick<Finding, 'control' | 'clouds'>) => `${f.control}@${f.clouds.join('+')}`;

export function deliveryPlan(findings: Finding[], pillars: PillarResult[], hasRegionalOverlay: boolean): DeliveryPlan {
  const engineOrder = new Map(findings.map((f, i) => [planId(f), i]));
  const scale = WAIQ_DELIVERY.effortScale;
  const items = new Map<string, PlanItem>();

  // Dependencies first: the library has no cycles (validateDelivery), so a depth-first walk settles every start month.
  const settle = (f: Finding): PlanItem => {
    const done = items.get(planId(f));
    if (done) return done;
    const d = deliveryOf(f.control)!;
    const prereqs = findings.filter(y => d.dependsOn.includes(y.control));
    const after = prereqs.map(planId);
    const base = WAIQ_DELIVERY.waves.find(w => w.id === baseWave(f))!.months[0];
    const ready = Math.max(0, ...prereqs.map(y => { const p = settle(y); return p.startMonth + p.durationMonths[1]; }));
    const startMonth = Math.max(base, ready);
    const item: PlanItem = {
      id: planId(f), control: f.control, title: f.title, pillar: f.pillar, severity: f.severity, answer: f.answer, clouds: f.clouds, capsPillar: f.capsPillar,
      action: f.answer === 'unknown' ? d.unknownAction : f.nextStep,
      wave: waveOfMonth(startMonth), startMonth, durationMonths: [...scale[d.effort].durationMonths] as [number, number], effort: d.effort,
      ownerRole: d.ownerRole, after, milestone: d.milestone, kpi: d.kpi, risk: d.risk, decision: d.decision, offering: d.offering,
      quickWin: (f.severity === 'Critical' || f.severity === 'High') && d.effort === 'S'
    };
    items.set(item.id, item);
    return item;
  };
  for (const f of findings) settle(f);

  const ordered = [...items.values()].sort((a, b) =>
    SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || EFFORT_ORDER[a.effort] - EFFORT_ORDER[b.effort] || engineOrder.get(a.id)! - engineOrder.get(b.id)!);

  const uniq = (xs: string[]) => [...new Set(xs)];
  const routes: Route[] = [];
  const cost = pillars.find(p => p.id === 'COST');
  if (cost?.rated && cost.score !== null && cost.score < 2)
    routes.push({ id: 'REF.FINOPS_IQ', controls: uniq(ordered.filter(i => i.pillar === 'COST').map(i => i.control)), reason: 'The cost pillar is below level 2.' });
  const rel = uniq(ordered.filter(i => RESILIENCE_CONTROLS.includes(i.control)).map(i => i.control));
  if (rel.length) routes.push({ id: 'REF.RESILIENCE_IQ', controls: rel, reason: 'Recovery objectives, backups or disaster recovery testing are below target.' });
  const sov = uniq(ordered.filter(i => SOVEREIGN_CONTROLS.includes(i.control)).map(i => i.control));
  if (sov.length && !hasRegionalOverlay) routes.push({ id: 'REF.SOVEREIGN_IQ', controls: sov, reason: 'Data location or AI data handling needs a view of the laws that apply, and no regional overlay was applied.' });

  return {
    items: ordered,
    waves: WAIQ_DELIVERY.waves.map(w => ({ id: w.id, name: w.name, months: w.months, items: ordered.filter(i => i.wave === w.id).map(i => i.id) })),
    topDecisions: ordered.filter((i, n) => ordered.findIndex(x => x.control === i.control) === n).slice(0, 5).map(i => ({ control: i.control, decision: i.decision })),
    routes,
    claimIds: [...WAIQ_DELIVERY.claimIds]
  };
}
