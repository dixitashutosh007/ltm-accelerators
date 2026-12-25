/**
 * Client view (W2-DESIGN section 5): the result as it may leave the consultant's hands. Rationales and document
 * references are removed wherever they appear; the server applies this before sending (?view=client).
 * Calibration: no client view while asked questions are blank (K2, the server refuses it).
 * Scenario review: when Unknown answers leave too little to score, the client view carries no score anywhere: no
 * headline, pillar, per-cloud, lowest-pillar or cap figures (V1). AI readiness has its own test, and when it fails its
 * score is withheld the same way (V2). Findings and notices stay.
 * Recheck: findings carry severity, not the scoring internals behind it (priority, gap, weight; R1). When information is
 * insufficient, each control's levels and gap are withheld too (R10); the W4 PDF follows the same rule.
 * W3a: cloud data is for the consultant (E3, E4, E8), so the client view carries none of it: no cloudData section and
 * no cloud-data notes on findings.
 * W5: the claim ids behind overlay clauses and regimes are removed (consultant edition only).
 */
import type { WaiqResult, Finding } from './evaluate';

export const CLIENT_REMOVED_FIELDS = ['rationale', 'document', 'cloudData', 'overrideReason'] as const;
/** Scoring internals removed from every client finding (R1). */
export const CLIENT_REMOVED_FINDING_FIELDS = ['priority', 'gap', 'weight'] as const;
export type ClientFinding = Omit<Finding, typeof CLIENT_REMOVED_FINDING_FIELDS[number]>;
export type WaiqClientResult = Omit<WaiqResult, 'findings' | 'cloudData'> & { findings: ClientFinding[]; view: 'client' };

function strip(v: any): any {
  if (Array.isArray(v)) return v.map(strip);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).filter(([k]) => !(CLIENT_REMOVED_FIELDS as readonly string[]).includes(k)).map(([k, x]) => [k, strip(x)]));
  }
  return v;
}

/** A pillar with every figure withheld. */
const withheld = (p: any) => ({
  ...p, score: null, confidence: null, cap: null, weakestCloud: null, belowTarget: false,
  byCloud: Object.fromEntries(Object.entries(p.byCloud).map(([c, x]: [string, any]) => [c, { ...x, score: null, confidence: null, cap: null }]))
});

export function clientView(result: WaiqResult): WaiqClientResult {
  const out = strip(result);
  const aiId = 'AIR';
  out.findings = out.findings.map((f: any) => Object.fromEntries(Object.entries(f).filter(([k]) => !(CLIENT_REMOVED_FINDING_FIELDS as readonly string[]).includes(k))));
  // W5 (W5-DESIGN section 8): claim ids behind each clause are for the consultant edition.
  out.findings = out.findings.map((f: any) => (f.regulatory ? { ...f, regulatory: f.regulatory.map(({ claims, ...r }: any) => r) } : f));
  if (out.overlay) out.overlay = { ...out.overlay, regimes: out.overlay.regimes.map(({ claims, ...r }: any) => r) };
  if (!result.overall.sufficient) {
    out.overall = {
      ...out.overall, score: null, confidence: null, lowestPillars: null, belowTarget: [], capped: [],
      byCloud: Object.fromEntries(Object.keys(out.overall.byCloud).map(c => [c, null]))
    };
    out.pillars = out.pillars.map((p: any) => (p.id === aiId ? p : withheld(p)));
    out.controls = out.controls.map((c: any) => ({
      ...c,
      byCloud: Object.fromEntries(Object.entries(c.byCloud).map(([cl, x]: [string, any]) => [cl, {
        ...x, level: null, scoredLevel: null, gap: null,
        appliedRules: x.appliedRules.map((r: any) => ({ ...r, from: null, to: null }))
      }]))
    }));
  }
  if (!result.overall.sufficient || !result.aiReadiness.sufficient) {
    out.aiReadiness = { ...out.aiReadiness, score: null, confidence: null, cap: null };
    out.pillars = out.pillars.map((p: any) => (p.id === aiId ? withheld(p) : p));
  }
  return { ...out, view: 'client' };
}
