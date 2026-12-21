/**
 * Client view (W2-DESIGN section 5): the result as it may leave the consultant's hands. Rationales and document
 * references are removed wherever they appear; the server applies this before sending (?view=client).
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

export function clientView(result: WaiqResult): WaiqClientResult {
  return { ...strip(result), view: 'client' };
}
