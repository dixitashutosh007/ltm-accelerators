'use strict';
/**
 * Cost IQ evidence gate (value-model fix VM1, 30 Nov 2026). One definition, used by the engine adapter when it scores and by
 * the report service when it adds evidence recorded after scoring.
 *
 * Two different things are recorded, and only one of them opens the gate:
 * - Answer evidence: the consultant's marker on a question (`EV:<questionId>`: stated, document seen, checked against data).
 *   It is mapped to the findings that question raises and sets the finding's confidence. It never satisfies an evidence
 *   requirement: a marker says the consultant saw something behind an answer, not that the finding's named evidence was supplied.
 * - Requirement evidence: for each finding, which of the evidence items named in the opportunity gates
 *   (`findingGates[id].evidenceRequired`) the client has supplied, recorded by the consultant item by item. Only exact
 *   requirement texts count. This is the only route to "evidence supplied"; LTM has not audited it.
 *
 * Gate status per raised finding:
 *   hypothesis  - no requirement item supplied (or the finding names none): an indicative range may be shown, labelled unvalidated.
 *   partial     - some, not all, items supplied: still a hypothesis for any total.
 *   supplied    - every item supplied: may enter the evidence-supported total.
 */
const gates = require('./canon/config/opportunity-recommendation-gates-v7.1.0.json');
const INPUTS = require('./consultant-inputs.json');

const LEVELS = INPUTS.evidence.levels;
const requirementsFor = findingId => (gates.findingGates?.[findingId]?.evidenceRequired || []).slice();

/** The requirement items recorded for one finding, kept only where they match its gate exactly. */
function suppliedFor(findingId, supplied) {
  const list = Array.isArray(supplied?.[findingId]) ? supplied[findingId].map(String) : [];
  return requirementsFor(findingId).filter(r => list.includes(r));
}

/** Answer evidence for the questions that raised a finding (question marker -> finding). */
function answerEvidence(finding, answers) {
  const out = {};
  for (const s of finding.activation?.evidenceSignals || []) {
    const v = answers?.[INPUTS.keys.evidencePrefix + s.questionId];
    out[s.questionId] = LEVELS.includes(v) ? v : 'STATED';
  }
  return out;
}

function evidenceGate(finding, supplied, answers) {
  const required = requirementsFor(finding.id);
  const got = suppliedFor(finding.id, supplied);
  const missing = required.filter(r => !got.includes(r));
  const status = !required.length || !got.length ? 'hypothesis' : missing.length ? 'partial' : 'supplied';
  return { status, required, supplied: got, missing, answerEvidence: answerEvidence(finding, answers) };
}

/**
 * Places the gate on each finding (`consultant.evidenceGate`) and brings each opportunity's economic status into line with it.
 * `supplied` is `{ [findingId]: string[] }`. Returns a new result; the input is not changed.
 */
function applyEvidenceGate(result, supplied, answers) {
  const findings = (result.findings || []).map(f => ({ ...f, consultant: { ...(f.consultant || {}), evidenceGate: evidenceGate(f, supplied, answers) } }));
  const byId = new Map(findings.map(f => [f.id, f.consultant.evidenceGate]));
  const opportunities = (result.opportunities || []).map(o => {
    const g = byId.get(o.findingId);
    if (!g || o.economic?.status === 'not-configured') return o;
    const economic = g.status === 'supplied'
      ? { status: 'evidence-supplied', quantificationAllowed: true, label: 'Evidence supplied as recorded by the consultant; not audited by LTM' }
      : { status: 'evidence-required', quantificationAllowed: false, missingEvidence: g.missing };
    return { ...o, economic };
  });
  return { ...result, findings, opportunities };
}

/** Checks a stored `{ [findingId]: string[] }` record: finding IDs and exact requirement texts only. */
function parseSuppliedEvidence(raw) {
  if (raw === undefined) return { ok: true, value: undefined };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'evidence must be an object' };
  const value = {};
  for (const [id, list] of Object.entries(raw)) {
    if (!/^F-\d{3}$/.test(id)) return { ok: false, error: `evidence.${id}: expected a finding ID` };
    if (!Array.isArray(list) || list.some(x => typeof x !== 'string')) return { ok: false, error: `evidence.${id}: expected a list of evidence items` };
    const req = requirementsFor(id);
    const unknown = list.filter(x => !req.includes(x));
    if (unknown.length) return { ok: false, error: `evidence.${id}: not an evidence item of this finding: ${unknown[0].slice(0, 80)}` };
    value[id] = [...new Set(list)];
  }
  return { ok: true, value };
}

module.exports = { requirementsFor, evidenceGate, applyEvidenceGate, parseSuppliedEvidence, answerEvidence };
