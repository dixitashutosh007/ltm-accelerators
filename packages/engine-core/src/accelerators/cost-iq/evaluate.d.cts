export function evaluateCostIq(input?: {
  answers?: Record<string, unknown>;
  scope?: Record<string, unknown> | null;
  capabilityScores?: Record<string, number>;
  evidence?: Record<string, unknown>;
  feasibilityEvidence?: Record<string, unknown>;
  options?: Record<string, unknown>;
}): Record<string, unknown>;
export function metadata(): Record<string, unknown>;
export function questions(): Record<string, unknown>;
export function scopeCounts(input?: { answers?: Record<string, unknown>; scope?: Record<string, unknown> | null }): { shown: number; answered: number };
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
