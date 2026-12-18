'use strict';

const canon = require('./canon/costiq-engine-v10.cjs');
const config = require('./canon/config/master-v6.6.json');
// The 7.0.1 bank as released (14 Dec 2026), kept so an assessment completed under methodology 7.x is counted and worded as it was scored.
const BANK_701 = require('./canon/config/archive/master-7.0.1.json');
const calibration = require('./canon/config/finding-activation-calibration-v7.1.1.json');
const opportunityGates = require('./canon/config/opportunity-recommendation-gates-v7.1.0.json');
const RELEASE_MANIFEST = require('./canon/RELEASE_MANIFEST.json');
const { cioContext } = require('./cio-context.cjs');
const { applyEvidenceGate, parseSuppliedEvidence } = require('./evidence-gate.cjs');
const INPUTS = require('./consultant-inputs.json');
const inputContract = require('./input-contract.cjs');

/** The input contract (WP2.1) built from the bank, findings, focus areas and consultant inputs this engine loads. */
const contract = inputContract.create({
  questions: config.questions,
  findingIds: config.findings.map(f => f.id),
  areas: Object.keys(config.settings?.selection?.areas || {}),
  retired: config.settings?.selection?.retired || {},
  inputs: INPUTS
});

/** Input the contract refuses. `errors` are { path, code }; the message names the first. */
class CostIqInputError extends Error {
  constructor(errors) {
    super(`Cost IQ input refused: ${errors[0] ? `${errors[0].path} ${errors[0].code}` : 'invalid'}`);
    this.name = 'CostIqInputError';
    this.errors = errors;
  }
}
const isEmptyObject = v => v === undefined || v === null || (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0);

/**
 * WP2.1: the engine boundary. Answers and focus areas must satisfy the contract at the final stage; requirement evidence
 * must name findings and their exact requirement items; feasibility evidence and engine options are not accepted (no
 * caller supplies them, and they would otherwise reach the canonical engine unchecked). Throws CostIqInputError.
 */
function checkEngineInput({ answers, scope, evidence, feasibilityEvidence, options }) {
  const errors = [...contract.validateAnswers(answers, { stage: 'final' }).errors];
  if (scope != null) {
    if (typeof scope !== 'object' || Array.isArray(scope)) errors.push({ path: 'scope', code: 'not_object' });
    else if (scope.selectedAreas != null) errors.push(...contract.validateAreas(scope.selectedAreas, 'scope.selectedAreas').errors);
  }
  const ev = parseSuppliedEvidence(evidence ?? undefined);
  if (!ev.ok) errors.push({ path: 'evidence', code: 'invalid_evidence' });
  if (!isEmptyObject(feasibilityEvidence)) errors.push({ path: 'feasibilityEvidence', code: 'unsupported_field' });
  if (!isEmptyObject(options)) errors.push({ path: 'options', code: 'unsupported_field' });
  if (errors.length) throw new CostIqInputError(errors.slice(0, 20));
  return ev.value || {};
}

const K = INPUTS.keys;
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

/** The client's split of in-scope spend by category, in percent, when it is valid (production plan 2.1 and 2.6); otherwise null. */
function spendSplit(answers) {
  const parts = {};
  for (const [k, v] of Object.entries(answers || {})) if (k.startsWith(K.sharePrefix)) { const n = num(v); if (n != null && n >= 0) parts[k.slice(K.sharePrefix.length)] = n; }
  const total = Object.values(parts).reduce((t, n) => t + n, 0);
  if (!Object.keys(parts).length) return { status: 'none', parts: null, total: 0 };
  if (total < INPUTS.spendSplit.minTotal || total > INPUTS.spendSplit.maxTotal) return { status: 'invalid', parts: null, total };
  return { status: 'valid', parts, total };
}

/** Dimension weights (decision 1, 30 Nov 2026): by share of spend where a valid split is given, otherwise all 1. */
function dimensionWeights(dimensions, split) {
  const w = Object.fromEntries(dimensions.map(d => [d.id, 1]));
  if (split.status !== 'valid') return { method: 'equal', weights: w };
  const map = INPUTS.weighting.dimensionCategories, [lo, hi] = INPUTS.weighting.bounds;
  const share = id => (map[id] || []).reduce((t, c) => t + (split.parts[c] || 0), 0);
  const tied = dimensions.filter(d => map[d.id] && d.score !== null);
  const avg = tied.length ? tied.reduce((t, d) => t + share(d.id), 0) / tied.length : 0;
  if (avg <= 0) return { method: 'equal', weights: w };
  for (const d of tied) w[d.id] = Math.round(Math.min(hi, Math.max(lo, share(d.id) / avg)) * 100) / 100;
  return { method: 'spend-split', weights: w };
}

function weightedHeadline(dimensions, weights, type) {
  const x = dimensions.filter(d => d.type === type && d.score !== null);
  const total = x.reduce((n, d) => n + weights[d.id], 0);
  return total ? Math.round(x.reduce((n, d) => n + d.score * weights[d.id], 0) / total) : null;
}

const LEVELS = INPUTS.evidence.levels;
const levelOf = (answers, qid) => (LEVELS.includes(answers[K.evidencePrefix + qid]) ? answers[K.evidencePrefix + qid] : 'STATED');

/** Per finding: where its rate sits (severity, 2.2), the weakest evidence behind it (2.3), and the consultant's feasibility (2.4). */
function findingInputs(finding, answers) {
  const qs = [...new Set((finding.activation?.evidenceSignals || []).map(s => s.questionId))];
  const sv = INPUTS.severity, positions = [];
  for (const qid of qs) {
    const q = config.questions.find(x => x.id === qid);
    if (!q) continue;
    if (answers[qid] === 'UNKNOWN' || (Array.isArray(answers[qid]) && answers[qid].includes('UNKNOWN'))) { positions.push(sv.unknownPosition); continue; }
    const s = canon.scoreQuestion(q, answers[qid], {});
    if (s === null) continue;
    positions.push(Math.min(1, Math.max(0, (sv.bestScore - s) / (sv.bestScore - sv.worstScore))));
  }
  const severityPosition = positions.length ? Math.round(positions.reduce((t, p) => t + p, 0) / positions.length * 100) / 100 : sv.unknownPosition;
  const evidenceLevel = qs.length ? qs.map(q => levelOf(answers, q)).reduce((m, l) => (LEVELS.indexOf(l) < LEVELS.indexOf(m) ? l : m), 'VALIDATED') : 'STATED';
  const f = answers[K.feasibilityPrefix + finding.id];
  return { severityPosition, evidenceLevel, confidence: INPUTS.evidence.confidence[evidenceLevel], feasibility: Object.prototype.hasOwnProperty.call(INPUTS.feasibility.factors, f) ? f : null };
}

/** How many scored answers carry each evidence level (2.3). */
function evidenceLevels(answers) {
  const out = { answered: 0, STATED: 0, EVIDENCED: 0, VALIDATED: 0 };
  for (const q of config.questions) {
    if (!q.scoring?.dimensionIds?.length || answers[q.id] == null || answers[q.id] === '') continue;
    out.answered++; out[levelOf(answers, q.id)]++;
  }
  return out;
}

function evaluateCostIq({ answers = {}, scope = null, evidence = {}, feasibilityEvidence = {}, options = {} } = {}) {
  const supplied = checkEngineInput({ answers, scope, evidence, feasibilityEvidence, options });
  const result = canon.evaluate(config, {
    calibration,
    opportunityGates,
    answers,
    selectedAreas: Array.isArray(scope?.selectedAreas) ? scope.selectedAreas : null,
    // WP2.1: requirement evidence comes only from `evidence` (never from the answers), so `answers._evidence`, which the
    // contract refuses anyway, cannot reach the canonical engine's own fallback either.
    options: { evidence: supplied, feasibilityEvidence: {} }
  });
  // Production plan Phase 2: spend-split weighting, and the consultant's evidence and feasibility per finding.
  const split = spendSplit(answers);
  const weighting = dimensionWeights(result.dimensions, split);
  const headlines = weighting.method === 'equal' ? result.headlines : { costIQ: weightedHeadline(result.dimensions, weighting.weights, 'cost'), valueIQ: weightedHeadline(result.dimensions, weighting.weights, 'value') };
  // VM1: the evidence gate per finding. Only requirement items recorded per finding (`evidence`) open it; answer markers
  // (`EV:` keys) set confidence and are shown, but never count as a requirement supplied.
  const gated = applyEvidenceGate({ findings: result.findings.map(f => ({ ...f, consultant: findingInputs(f, answers) })), opportunities: result.opportunities }, supplied, answers);
  const findings = gated.findings;
  // What the client said about their context, priorities and hotspots, set against the findings (CQ12 slice 2). Moves no score.
  return {
    ...result, headlines, findings, opportunities: gated.opportunities,
    weighting: { ...weighting, split: split.status, splitTotal: split.total },
    evidence: { ...result.evidence, levels: evidenceLevels(answers) },
    cio: cioContext(answers, findings)
  };
}

function metadata() {
  return {
    product: 'Cost IQ',
    release: RELEASE_MANIFEST,
    baseline: {
      questions: config.questions.length,
      dimensions: config.dimensions.length,
      findings: config.findings.length,
      recommendations: config.recommendations.length,
      rules: config.rules?.length || 0
    }
  };
}

function questions() {
  return {
    manifest: config.manifest,
    questions: config.questions,
    dimensions: config.dimensions,
    selection: config.settings.selection,
    // Production plan Phase 2: the consultant inputs the page records, with their labels, from one definition.
    consultantInputs: { keys: INPUTS.keys, evidenceLevels: INPUTS.evidence.levels, feasibility: INPUTS.feasibility.labels, spendSplit: INPUTS.spendSplit, dataPlatformBilling: INPUTS.dataPlatformBilling.options }
  };
}

// The questions a run is asked and the ones answered, by the same selection the engine counts completeness over.
/** The bank an assessment was scored under: the archived 7.0.1 bank for methodology 7.x or earlier, else the current one. */
function bankForMethodology(methodologyVersion) {
  const m = /^(\d+)\./.exec(String(methodologyVersion ?? ''));
  return m && Number(m[1]) < 8 ? BANK_701 : config;
}

function scopeCounts({ answers = {}, scope = null, methodologyVersion = null } = {}) {
  const shown = canon.shownQuestionIds(bankForMethodology(methodologyVersion), Array.isArray(scope?.selectedAreas) ? scope.selectedAreas : null, answers);
  const has = id => answers[id] != null && answers[id] !== '' && !(Array.isArray(answers[id]) && answers[id].length === 0);
  return { shown: shown.size, answered: [...shown].filter(has).length };
}

module.exports = { evaluateCostIq, metadata, questions, scopeCounts, bankForMethodology, spendSplit, dimensionWeights, RELEASE_MANIFEST, CONSULTANT_INPUTS: INPUTS, inputContract: contract, CostIqInputError };
