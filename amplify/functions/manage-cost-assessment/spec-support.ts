/**
 * Test support for the Cost IQ services: the calculation the assessment service stores at completion (Phase 2 increment 1,
 * D2), for specs that seed completed records directly instead of completing them through the service.
 */
import { appendCalculation, buildCalculation } from '../../../packages/engine-core/src/accelerators/cost-iq/calculation';
import { validateRelease } from '../../../packages/engine-core/src/accelerators/cost-iq/release.cjs';
import type { CostIqAssessmentRecord } from './store';

/** The record with calculation revision 1, as completion stores it. Records that are not completed are returned as they are. */
export function withCompletionCalculation<T extends Partial<CostIqAssessmentRecord>>(record: T): T {
  if (record.status !== 'completed' || !record.resultJson) return record;
  const check = validateRelease();
  if (!check.ok) throw new Error(check.error);
  const calc = buildCalculation(record as any, {
    revision: 1, previousRevision: null, basis: 'completion', reason: 'completed', createdAt: String(record.completedAt ?? '2026-11-03T10:00:00Z'),
    createdBy: record.respondentEmail ?? null, release: check.release, versions: check.versions
  });
  const appended = appendCalculation({ calculationsJson: null }, calc);
  if (!appended.ok) throw new Error(appended.error);
  return { ...record, calculationsJson: appended.calculationsJson };
}
