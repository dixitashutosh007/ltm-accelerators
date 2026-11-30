export type EvidenceGateStatus = 'hypothesis' | 'partial' | 'supplied';
export interface EvidenceGate {
  status: EvidenceGateStatus;
  required: string[];
  supplied: string[];
  missing: string[];
  /** Answer evidence markers for the questions that raised the finding; they never satisfy a requirement. */
  answerEvidence: Record<string, string>;
}
export function requirementsFor(findingId: string): string[];
export function evidenceGate(finding: { id: string; activation?: unknown }, supplied: Record<string, string[]> | null | undefined, answers: Record<string, unknown>): EvidenceGate;
export function applyEvidenceGate<T extends { findings?: any[]; opportunities?: any[] }>(result: T, supplied: Record<string, string[]> | null | undefined, answers: Record<string, unknown>): T;
export function parseSuppliedEvidence(raw: unknown): { ok: true; value: Record<string, string[]> | undefined } | { ok: false; error: string };
export function answerEvidence(finding: { activation?: unknown }, answers: Record<string, unknown>): Record<string, string>;
