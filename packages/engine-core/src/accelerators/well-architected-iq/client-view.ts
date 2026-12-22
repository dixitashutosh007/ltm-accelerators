/**
 * Client view (W2-DESIGN section 5): the result as it may leave the consultant's hands. Rationales and document
 * references are removed wherever they appear; the server applies this before sending (?view=client).
 * Calibration: no client view while asked questions are blank (K2, the server refuses it).
 * Scenario review: when Unknown answers leave too little to score, the client view carries no score anywhere: no
 * headline, pillar, per-cloud, lowest-pillar or cap figures (V1). AI readiness has its own test, and when it fails its
 * score is withheld the same way (V2). Findings and notices stay.
 */
import type { WaiqResult } from './evaluate';

export const CLIENT_REMOVED_FIELDS = ['rationale', 'document'] as const;
export type WaiqClientResult = WaiqResult & { view: 'client' };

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
  if (!result.overall.sufficient) {
    out.overall = {
      ...out.overall, score: null, confidence: null, lowestPillars: null, belowTarget: [], capped: [],
      byCloud: Object.fromEntries(Object.keys(out.overall.byCloud).map(c => [c, null]))
    };
    out.pillars = out.pillars.map((p: any) => (p.id === aiId ? p : withheld(p)));
  }
  if (!result.overall.sufficient || !result.aiReadiness.sufficient) {
    out.aiReadiness = { ...out.aiReadiness, score: null, confidence: null, cap: null };
    out.pillars = out.pillars.map((p: any) => (p.id === aiId ? withheld(p) : p));
  }
  return { ...out, view: 'client' };
}
