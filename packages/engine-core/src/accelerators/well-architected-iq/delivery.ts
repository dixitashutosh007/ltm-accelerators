/**
 * Well-Architected IQ W4a content (W4-DESIGN.md sections 4, 6 and 7): the delivery library, the offering catalogue and
 * the platform playbook, with the checks each must pass. W4b reads them to build the priority list, the roadmap, the
 * technical execution and How LTM can help. Nothing here changes a score.
 */
import deliveryData from './catalogue/delivery.json' with { type: 'json' };
import offeringData from '../../offerings/well-architected-iq.json' with { type: 'json' };
import playbookData from '../../playbook/well-architected-iq.json' with { type: 'json' };
import type { OfferingCatalogue } from '../../offerings/catalogue';
import type { PlaybookCatalogue } from '../../playbook/catalogue';
import { OVERLAYS } from './overlay';

export type Effort = 'S' | 'M' | 'L';
export type WaveId = 'now' | 'next' | 'later';

export interface DeliveryRecord {
  control: string;
  /** The finding stated as a gap, for titles the client reads (W4c B2). */
  gap: string;
  /** What to do, written as an action (W4c B1). */
  action: string;
  ownerRole: string;
  effort: Effort;
  /** Controls whose action must reach its milestone before this one starts (only when both are findings). */
  dependsOn: string[];
  milestone: string;
  kpi: string;
  risk: string;
  /** The decision the finding asks of the CIO (executive summary, top five decisions). */
  decision: string;
  /** The OFF.* offering the finding maps to in How LTM can help. */
  offering: string;
  /** The first action when the answer was Unknown: find out. */
  unknownAction: string;
  /** The first step that can start in Now when the full fix waits on a prerequisite (J2); required when dependsOn is not empty. */
  interimAction?: string;
}

export interface DeliveryLibrary {
  catalogueVersion: string;
  status: string;
  statusAsOf: string;
  /** The owner's release (J9): a client edition needs status released and a sign-off for this version. */
  signOff?: { version: string; by: string; on: string; note: string };
  note: string;
  claimIds: string[];
  effortScale: Record<Effort, { durationMonths: [number, number] }>;
  waves: Array<{ id: WaveId; name: string; months: [number, number]; takes: string }>;
  records: DeliveryRecord[];
}

export const WAIQ_DELIVERY = deliveryData as unknown as DeliveryLibrary;
export const WAIQ_OFFERINGS = offeringData as unknown as OfferingCatalogue;
export const WAIQ_PLAYBOOK = playbookData as unknown as PlaybookCatalogue;

/** Playbook controls carry the accelerator prefix (PB.WAF.<control>...). */
export const playbookControl = (control: string) => `WAF.${control}`;

/** Overlay controls carry their own delivery records, released with the overlay (W5, T10), so the library keeps its release. */
const DELIVERY = new Map([...WAIQ_DELIVERY.records, ...OVERLAYS.flatMap(o => o.controls.map(c => c.delivery))].map(r => [r.control, r]));
export const deliveryOf = (control: string): DeliveryRecord | undefined => DELIVERY.get(control);

/**
 * Checks the delivery library against the control catalogue and the offerings: one record per control, known efforts,
 * dependencies that name controls and never form a cycle, offerings that exist and are not routes, every text field
 * filled, and a wave table that covers months 1 to 18 without gaps. Returns failure strings.
 */
export function validateDelivery(lib: DeliveryLibrary, controlIds: string[], offerings: OfferingCatalogue, claimIds: Set<string>): string[] {
  const out: string[] = [];
  const known = new Set(controlIds);
  const offeringIds = new Map(offerings.offerings.map(o => [o.id, o.type]));
  const seen = new Set<string>();
  for (const id of lib.claimIds) if (!claimIds.has(id)) out.push(`delivery: unknown claim ${id}`);
  for (const r of lib.records) {
    const at = r.control || '(no control)';
    if (!known.has(r.control)) out.push(`${at}: not a catalogue control`);
    if (seen.has(r.control)) out.push(`${at}: duplicate record`);
    seen.add(r.control);
    if (!lib.effortScale[r.effort]) out.push(`${at}: effort must be S, M or L`);
    for (const k of ['gap', 'action', 'ownerRole', 'milestone', 'kpi', 'risk', 'decision', 'unknownAction'] as const) if (typeof r[k] !== 'string' || !r[k].trim()) out.push(`${at}: ${k} is required`);
    for (const d of r.dependsOn) if (!known.has(d) || d === r.control) out.push(`${at}: depends on unknown control ${d}`);
    if (r.dependsOn.length && !r.interimAction?.trim()) out.push(`${at}: interimAction is required when the record has dependencies (J2)`);
    const type = offeringIds.get(r.offering);
    if (!type) out.push(`${at}: unknown offering ${r.offering}`);
    else if (type === 'Route') out.push(`${at}: maps to a route (${r.offering}); routes are condition-based`);
  }
  for (const id of controlIds) if (!seen.has(id)) out.push(`${id}: no delivery record`);
  // No dependency cycles (depth-first search over the graph).
  const deps = new Map(lib.records.map(r => [r.control, r.dependsOn]));
  const state = new Map<string, 1 | 2>();
  const visit = (id: string, path: string[]) => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) { out.push(`dependency cycle: ${[...path, id].join(' → ')}`); return; }
    state.set(id, 1);
    for (const d of deps.get(id) ?? []) visit(d, [...path, id]);
    state.set(id, 2);
  };
  for (const id of deps.keys()) visit(id, []);
  // Effort scale ordered and waves contiguous from month 1.
  const s = lib.effortScale;
  for (const e of ['S', 'M', 'L'] as const) if (!s[e] || s[e].durationMonths[0] > s[e].durationMonths[1]) out.push(`effortScale: ${e} needs a low and a high duration`);
  if (s.S && s.M && s.L && !(s.S.durationMonths[1] <= s.M.durationMonths[1] && s.M.durationMonths[1] <= s.L.durationMonths[1])) out.push('effortScale: durations must rise from S to L');
  let next = 1;
  for (const w of lib.waves) {
    if (w.months[0] !== next || w.months[1] < w.months[0]) out.push(`wave ${w.id}: months must continue from ${next}`);
    next = w.months[1] + 1;
  }
  if (lib.waves.map(w => w.id).join() !== 'now,next,later') out.push('waves: expected now, next, later');
  return out;
}
