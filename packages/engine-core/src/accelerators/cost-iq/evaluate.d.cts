export function evaluateCostIq(input?: {
  answers?: Record<string, unknown>;
  scope?: Record<string, unknown> | null;
  capabilityScores?: Record<string, number>;
  evidence?: Record<string, unknown>;
  feasibilityEvidence?: Record<string, unknown>;
  options?: Record<string, unknown>;
}): Record<string, unknown>;
/** Methodology 9.3.0: scores with a registered scoring method (null: the method of record); 9.4.0: optionally with a Meridian. Engine only; the services call evaluateCostIq. */
export function evaluateWithMethod(input: Parameters<typeof evaluateCostIq>[0], methodId: string | null, meridianId?: string | null): Record<string, unknown>;
export function metadata(): Record<string, unknown>;
export function questions(): Record<string, unknown>;
export function scopeCounts(input?: { answers?: Record<string, unknown>; scope?: Record<string, unknown> | null; methodologyVersion?: string | null }): { shown: number; answered: number };
/** The bank an assessment was scored under: the archived 7.0.1 bank for methodology 7.x or earlier, else the current one. */
/** Step 4: every released bank by methodology version, byte for byte as released (canon/config/archive/index.cjs). */
export const ARCHIVED_BANKS: Readonly<Record<string, { file: string; releaseId: string | null; sha256: string; bank: any }>>;
export function bankForMethodology(methodologyVersion?: string | null): { questions: any[]; settings: { selection: { areas: Record<string, string[]> } } } & Record<string, any>;
export interface CostIqInputIssue { path: string; code: string }
export interface CostIqInputCheck { ok: boolean; errors: CostIqInputIssue[] }
export const inputContract: {
  version: string;
  limits: Record<string, number>;
  validateAnswers(answers: unknown, opts?: { stage?: 'draft' | 'final' }): CostIqInputCheck;
  validateAreas(list: unknown, path?: string): CostIqInputCheck;
  validateNotes(notes: unknown): CostIqInputCheck;
  validateEvaluateRequest(body: unknown): CostIqInputCheck;
};
export class CostIqInputError extends Error { errors: CostIqInputIssue[]; }
