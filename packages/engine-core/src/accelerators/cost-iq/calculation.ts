/**
 * Cost IQ calculation snapshots (Phase 2, increment 1: D2 and D3).
 *
 * At completion the server records everything a report needs to reproduce the assessment's money: the component versions
 * and the sizing parameters in force, the evidence gate and feasibility placed on each finding, the gated opportunities, the
 * indicative result (with its ownership decisions and practical coverage), the non-cloud result and the FinOps IQ summary it
 * used, plus digests of the inputs it was computed from. A report of a completed assessment is built from that snapshot,
 * never from the rules in force on the day the report is asked for, so a later change to a rate, a factor, an evidence rule
 * or the engine leaves an issued report's figures as they were.
 *
 * A change after completion through a supported action (evidence, feasibility or measured figures; linking or unlinking
 * FinOps IQ) appends a new revision under the release in force at that time; earlier revisions are kept and stay readable.
 * An assessment completed before snapshots existed has none: its report is refused until a consultant records one
 * explicitly, and that revision is marked `retrospective` because it was not calculated at completion.
 *
 * Revisions live on the assessment record (`calculationsJson`), compressed, so they share its retention and deletion.
 */
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import library from './indicative-ranges.json' with { type: 'json' };
import inputs from './consultant-inputs.json' with { type: 'json' };
import { indicativeFor, withConsultantFeasibility, withSuppliedEvidence, type CostIqCalculationContext, type CostIqReportInput, type CostIqResult } from './report';
import { evaluateNonCloud, parseNonCloudEvidence, type NonCloudResult } from './non-cloud-levers';
import { COST_IQ_SUMMARY_SCHEMA, type CostIqSummary } from '../finops-iq/v3/cost-iq-summary';
import type { IndicativeResult } from './indicative';
import type { CostIqComponentVersions, CostIqRelease } from './release.cjs';

export const CALCULATION_SCHEMA = 'cost-iq-calculation/1';
export const CALCULATIONS_SCHEMA = 'cost-iq-calculations/1';
/** Revisions are kept on the assessment record; past this compressed size another revision is refused, not truncated. */
export const MAX_CALCULATIONS_BYTES = 150_000;

export type CalculationBasis = 'completion' | 'revision' | 'retrospective';
export type CalculationReason = 'completed' | 'lever_evidence' | 'finops_link' | 'finops_unlink' | 'recorded';

/** The parameters the sizing used, copied whole so a later change to the libraries cannot reach this calculation. */
export interface CalculationParameters { indicativeLibrary: typeof library; consultantInputs: typeof inputs }

export interface CostIqCalculation {
  schema: typeof CALCULATION_SCHEMA;
  assessmentId: string;
  revision: number;
  previousRevision: number | null;
  basis: CalculationBasis;
  reason: CalculationReason;
  createdAt: string;
  /** The caller's address from the token; null for a system action. */
  createdBy: string | null;
  release: Pick<CostIqRelease, 'releaseId' | 'status' | 'approved'>;
  versions: CostIqComponentVersions;
  /** What the record says it was completed under (stamped by the server at completion). */
  completion: { completedAt: string | null; releaseId: string | null; methodologyVersion: string | null };
  /** SHA-256 of each input as stored, so a report can prove it reads the inputs this calculation was made from. */
  inputs: { answers: string; selectedAreas: string; result: string; leverEvidence: string | null; finopsSummary: string | null; finopsAssessmentId: string | null; currency: string | null };
  parameters: CalculationParameters;
  calculation: {
    /** Per finding: the consultant inputs the sizing used (severity, confidence, feasibility, evidence gate). */
    findings: Array<{ id: string; consultant: Record<string, unknown> }>;
    /** The opportunities after the evidence gate. */
    opportunities: unknown[];
    indicative: IndicativeResult;
    nonCloud: NonCloudResult | null;
    finops: CostIqSummary | null;
  };
  /** SHA-256 of everything above, in a stable key order. */
  digest: string;
}

/** The record fields a calculation reads. */
export interface CalculationRecord {
  assessmentId: string;
  answersJson: string;
  selectedAreasJson: string;
  resultJson?: string | null;
  leverEvidenceJson?: string | null;
  finopsSummaryJson?: string | null;
  finopsAssessmentId?: string | null;
  clientCurrency?: string | null;
  completedAt?: string | null;
  releaseId?: string | null;
  methodologyVersion?: string | null;
  calculationsJson?: string | null;
}

/** JSON with object keys sorted at every level, so a digest does not depend on key order. */
export function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v as object).sort().filter(k => (v as any)[k] !== undefined).map(k => `${JSON.stringify(k)}:${stableJson((v as any)[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}
const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const digestOf = (raw: string | null | undefined) => (raw == null ? null : sha(raw));
const parse = <T>(raw: string | null | undefined, fallback: T): T => { try { return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; } };
const contentDigest = (c: Omit<CostIqCalculation, 'digest'>) => sha(stableJson(c));

/** The reporting currency: the record's, else the one answered in the assessment. */
const currencyOf = (r: CalculationRecord, answers: Record<string, unknown>) => (r.clientCurrency || (typeof answers['CTX-01'] === 'string' ? (answers['CTX-01'] as string) : '') || null);

/**
 * Computes a calculation from the record as stored, with the rules this build loads. Only the manage-cost-assessment service
 * calls it, at completion and on a supported change after completion.
 */
export function buildCalculation(record: CalculationRecord, ctx: {
  revision: number; previousRevision: number | null; basis: CalculationBasis; reason: CalculationReason; createdAt: string; createdBy: string | null;
  release: CostIqRelease; versions: CostIqComponentVersions;
}): CostIqCalculation {
  if (!record.resultJson) throw new Error('calculation needs a stored result');
  const answers = parse<Record<string, unknown>>(record.answersJson, {});
  const raw = parse<any>(record.resultJson, {});
  let result: CostIqResult = { ...raw, findings: Array.isArray(raw.findings) ? raw.findings : [], opportunities: Array.isArray(raw.opportunities) ? raw.opportunities : [] };
  const stored = parse<any>(record.finopsSummaryJson, null);
  const finops: CostIqSummary | null = stored && stored.schema === COST_IQ_SUMMARY_SCHEMA ? stored : null;
  const lever = parse<unknown>(record.leverEvidenceJson, null);
  const evidence = lever ? parseNonCloudEvidence(lever) : null;
  const nonCloud = evidence?.ok ? evaluateNonCloud(evidence.value, result.findings.map(f => f.id), finops) : null;
  if (evidence?.ok) result = withConsultantFeasibility(result, evidence.value.feasibility);
  // VM1: as the report did before snapshots: evidence recorded after scoring reopens each gate; without any, the gate the
  // engine placed at completion stands.
  if (evidence?.ok) result = withSuppliedEvidence(result, evidence.value.evidence, answers);
  const currency = currencyOf(record, answers);
  const indicative = indicativeFor({ result, answers, selectedAreas: [], scope: { shown: 0, answered: 0 }, assessmentDate: '', currency: currency ?? undefined, finops, nonCloud });
  const body: Omit<CostIqCalculation, 'digest'> = {
    schema: CALCULATION_SCHEMA, assessmentId: record.assessmentId, revision: ctx.revision, previousRevision: ctx.previousRevision,
    basis: ctx.basis, reason: ctx.reason, createdAt: ctx.createdAt, createdBy: ctx.createdBy,
    release: { releaseId: ctx.release.releaseId, status: ctx.release.status, approved: ctx.release.approved },
    versions: { ...ctx.versions },
    completion: { completedAt: record.completedAt ?? null, releaseId: record.releaseId ?? null, methodologyVersion: record.methodologyVersion ?? null },
    inputs: {
      answers: sha(record.answersJson), selectedAreas: sha(record.selectedAreasJson), result: sha(record.resultJson),
      leverEvidence: digestOf(record.leverEvidenceJson), finopsSummary: digestOf(record.finopsSummaryJson), finopsAssessmentId: record.finopsAssessmentId ?? null, currency
    },
    parameters: JSON.parse(JSON.stringify({ indicativeLibrary: library, consultantInputs: inputs })),
    calculation: JSON.parse(JSON.stringify({
      findings: result.findings.map(f => ({ id: f.id, consultant: f.consultant ?? {} })),
      opportunities: result.opportunities, indicative, nonCloud, finops
    }))
  };
  return { ...body, digest: contentDigest(body) };
}

/** The revisions stored on a record, oldest first; none for a record without any. */
export function readCalculations(record: Pick<CalculationRecord, 'calculationsJson'>): { ok: true; current: number | null; revisions: CostIqCalculation[] } | { ok: false; error: string } {
  if (record.calculationsJson == null || record.calculationsJson === '') return { ok: true, current: null, revisions: [] };
  try {
    const env = JSON.parse(record.calculationsJson);
    if (env?.schema !== CALCULATIONS_SCHEMA || env.encoding !== 'gzip-base64' || typeof env.revisions !== 'string') return { ok: false, error: 'calculation store: unknown format' };
    const revisions = JSON.parse(gunzipSync(Buffer.from(env.revisions, 'base64')).toString('utf8'));
    if (!Array.isArray(revisions) || revisions.length === 0) return { ok: false, error: 'calculation store: no revisions' };
    if (env.current !== revisions[revisions.length - 1]?.revision) return { ok: false, error: 'calculation store: current revision does not match the last one stored' };
    return { ok: true, current: env.current, revisions };
  } catch {
    return { ok: false, error: 'calculation store: unreadable' };
  }
}

/** The record's calculations with one more revision, or why it cannot be stored. Never rewrites an earlier revision. */
export function appendCalculation(record: Pick<CalculationRecord, 'calculationsJson'>, calc: CostIqCalculation, maxBytes = MAX_CALCULATIONS_BYTES): { ok: true; calculationsJson: string } | { ok: false; error: string } {
  const read = readCalculations(record);
  if (!read.ok) return read;
  const last = read.revisions[read.revisions.length - 1];
  if (calc.revision !== (last ? last.revision + 1 : 1)) return { ok: false, error: 'calculation revision out of order' };
  const revisions = gzipSync(Buffer.from(JSON.stringify([...read.revisions, calc]), 'utf8')).toString('base64');
  const calculationsJson = JSON.stringify({ schema: CALCULATIONS_SCHEMA, encoding: 'gzip-base64', current: calc.revision, count: read.revisions.length + 1, revisions });
  if (calculationsJson.length > maxBytes) return { ok: false, error: 'calculation_history_full' };
  return { ok: true, calculationsJson };
}

/** The next revision's number and the one it follows. */
export function nextRevision(record: Pick<CalculationRecord, 'calculationsJson'>): { ok: true; revision: number; previous: number | null } | { ok: false; error: string } {
  const read = readCalculations(record);
  if (!read.ok) return read;
  return { ok: true, revision: (read.current ?? 0) + 1, previous: read.current };
}

/** A short list of the revisions for the page: no figures, no parameters. */
export function calculationSummary(record: Pick<CalculationRecord, 'calculationsJson'>) {
  const read = readCalculations(record);
  if (!read.ok) return { status: 'invalid' as const, error: read.error };
  if (!read.revisions.length) return { status: 'none' as const };
  return {
    status: 'recorded' as const, current: read.current,
    revisions: read.revisions.map(r => ({ revision: r.revision, basis: r.basis, reason: r.reason, createdAt: r.createdAt, releaseId: r.versions.releaseId, methodologyVersion: r.versions.methodologyVersion }))
  };
}

/**
 * Checks a stored calculation before a report uses it: its shape, its own digest, that it belongs to this record, and that
 * the record's immutable inputs (answers, focus areas, result) are the ones it was made from. The current revision must also
 * match the record's evidence and FinOps IQ summary: a record changed without a new revision is not reported.
 */
export function verifyCalculation(calc: CostIqCalculation, record: CalculationRecord, current: number | null): { ok: true } | { ok: false; error: string } {
  const fail = (error: string) => ({ ok: false as const, error });
  if (!calc || calc.schema !== CALCULATION_SCHEMA) return fail('calculation schema not recognised');
  if (calc.assessmentId !== record.assessmentId) return fail('calculation belongs to another assessment');
  if (!Number.isInteger(calc.revision) || calc.revision < 1) return fail('calculation revision invalid');
  if (!calc.versions || !calc.parameters || !calc.calculation?.indicative || !Array.isArray(calc.calculation.findings) || !Array.isArray(calc.calculation.opportunities)) return fail('calculation incomplete');
  const { digest, ...body } = calc;
  if (contentDigest(body) !== digest) return fail('calculation digest does not match its content');
  if (calc.inputs.answers !== sha(record.answersJson) || calc.inputs.selectedAreas !== sha(record.selectedAreasJson) || !record.resultJson || calc.inputs.result !== sha(record.resultJson)) return fail('calculation was made from other answers or another result');
  if (calc.revision === current && (calc.inputs.leverEvidence !== digestOf(record.leverEvidenceJson) || calc.inputs.finopsSummary !== digestOf(record.finopsSummaryJson))) return fail('the assessment changed after its current calculation');
  return { ok: true };
}

/** The calculation a report uses: the one asked for, or the current one; verified, or the reason it cannot be used. */
export function calculationFor(record: CalculationRecord, revision?: number | null): { ok: true; calc: CostIqCalculation } | { ok: false; error: 'calculation_missing' | 'calculation_invalid' | 'calculation_revision_not_found'; detail: string } {
  const read = readCalculations(record);
  if (!read.ok) return { ok: false, error: 'calculation_invalid', detail: read.error };
  if (!read.revisions.length) return { ok: false, error: 'calculation_missing', detail: 'no calculation is recorded for this assessment' };
  const want = revision ?? read.current;
  const calc = read.revisions.find(r => r.revision === want);
  if (!calc) return { ok: false, error: 'calculation_revision_not_found', detail: `no calculation revision ${want}` };
  const v = verifyCalculation(calc, record, read.current);
  return v.ok ? { ok: true, calc } : { ok: false, error: 'calculation_invalid', detail: v.error };
}

/**
 * The report input for a verified calculation: the stored result with the calculation's per-finding inputs and gated
 * opportunities placed on it, the calculation's own non-cloud result and FinOps IQ summary, and the calculation context
 * (indicative result, parameters, versions) the report reads instead of the live libraries.
 */
export function reportInputFromCalculation(record: CalculationRecord, calc: CostIqCalculation, extra: Pick<CostIqReportInput, 'scope' | 'assessmentDate'>): CostIqReportInput {
  const answers = parse<Record<string, unknown>>(record.answersJson, {});
  const selectedAreas = parse<string[]>(record.selectedAreasJson, []);
  const raw = JSON.parse(record.resultJson!) as CostIqResult;
  const overlay = new Map(calc.calculation.findings.map(f => [f.id, f.consultant]));
  const findings = (raw.findings ?? []).map(f => {
    if (!overlay.has(f.id)) throw new Error(`calculation has no inputs for finding ${f.id}`);
    return { ...f, consultant: overlay.get(f.id) as any };
  });
  const context: CostIqCalculationContext = {
    revision: calc.revision, basis: calc.basis, createdAt: calc.createdAt, versions: calc.versions, completion: calc.completion,
    indicative: calc.calculation.indicative, parameters: calc.parameters
  };
  return {
    result: { ...raw, findings, opportunities: calc.calculation.opportunities as CostIqResult['opportunities'] },
    answers, selectedAreas, scope: extra.scope, assessmentDate: extra.assessmentDate,
    currency: calc.inputs.currency ?? undefined, finops: calc.calculation.finops, nonCloud: calc.calculation.nonCloud,
    calculation: context
  };
}
