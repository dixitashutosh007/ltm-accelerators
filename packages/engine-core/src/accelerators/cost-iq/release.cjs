'use strict';
/**
 * Cost IQ release and component versions (Phase 2, increment 1: D1 and D4).
 *
 * The server, never the browser, decides which release and which component versions an assessment is scored and sized
 * under. Every version here is read from the configuration this build actually loads, and the release manifest must agree
 * with it: a manifest naming one methodology while the engine loads another is an invalid release, and every Cost IQ
 * service refuses to run on it (fail closed).
 *
 * ENGINE_VERSION covers the calculation and report code (the canonical engine, the adapter, the evidence gate, the indicative
 * and non-cloud sizing, the CIO context, the calculation snapshot, the report builder, the plausibility checks, the spend check and the
 * shared figure formatting); the report renderer's version is this one too. 10.3.0: the Increment 1 follow-up records the report
 * context with each calculation. 10.4.0: final corrections (every revision verified on read, the resolved R-003 package
 * stored, renderer version shown). 10.5.0: WP2.1, the input contract (input-contract.cjs) enforced at the engine boundary,
 * and requirement evidence only from the `evidence` argument (the `answers._evidence` fallback is removed). The version lock (component-versions.lock.json) fails a
 * test when that code or any versioned library changes without its version changing.
 */
const manifest = require('./canon/RELEASE_MANIFEST.json');
const master = require('./canon/config/master-v6.6.json');
const calibration = require('./canon/config/finding-activation-calibration-v7.1.1.json');
const gates = require('./canon/config/opportunity-recommendation-gates-v7.1.0.json');
const indicative = require('./indicative-ranges.json');
const inputs = require('./consultant-inputs.json');
const nonCloud = require('./non-cloud-levers.json');
const cioContext = require('./cio-context.json');
const delivery = require('./delivery-library.json');
const references = require('./published-references.json');

/** The calculation code's version. Bump it with any change to the files the lock lists under `engine`. */
// 10.7.0: WP2.2 (B-2) financial reconciliation (reconciliation.ts), after WP2.1 input validation (10.5.0).
// 10.8.0: WP2 B-1, indicative amounts only from the exact annual technology spend in scope; a spend band alone gives shares.
// 10.9.0: WP2 B-3 Part 1, an exact spend outside its band, or in a currency the band cannot be compared with, needs a
// consultant's confirmation before completion or a new revision (spend-check.ts). Calculations themselves are unchanged.
// 10.10.0: methodology 8.0.0, the input contract refuses answers to retired questions and retired focus areas with their own
// codes (retired_question, retired_area), and a report regenerated from a calculation made before 8.0.0 reads the archived
// 7.0.1 bank (canon/config/archive/master-7.0.1.json), so it keeps the wording it was issued with. Calculations are unchanged.
// 11.0.0: methodology 9.0.0, weighted scoring. Each scored question carries its tier's weight (critical 3, important 2,
// supporting 1) with bounded modifiers; critical questions use a control curve and score "Don't know" at 0, other questions
// leave it out; a critical gap caps its dimension; the result records coverage and critical gaps. Results saved under earlier
// methodologies keep the scores they were completed with; their reports keep the equal-weight wording.
// 11.1.0: methodology 9.1.0, scoring methods are a named registry in the bank (settings.scoring.methods). Gravitas, the
// 9.0.0 weighting unchanged, is the method of record; the result and the report name the method. Scores are unchanged.
// 11.2.0: modular design step 4. A report regenerated from a stored calculation reads the bank of the exact methodology
// version it was completed under, from the archive the bank build keeps (canon/config/archive). Calculations are unchanged.
// 11.5.1: the shared report model gains the 'maturity' unit for Well-Architected IQ (W4b). Cost IQ does not use it;
// calculations and reports are unchanged.
const ENGINE_VERSION = '11.5.1'; // 11.5.0 (23 Dec 2026): the services score with the method and profile the consultant chose. 11.4.0: Meridians. 11.3.0: Fulcrum's spend-weighting bounds

/** Release statuses this build knows. Only APPROVED serves every authorised user in production. */
const APPROVED = 'APPROVED';
const KNOWN_STATUSES = new Set([APPROVED, 'DRAFT_PENDING_PRACTICE_LEAD']);

const str = v => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** The component versions this build scores and sizes with, from the loaded configuration itself. */
function componentVersions() {
  return {
    releaseId: str(master.manifest && master.manifest.releaseId),
    methodologyVersion: str(master.manifest && master.manifest.masterVersion),
    engineVersion: ENGINE_VERSION,
    // The finding catalogue (findings, their text and recommendations) is part of the methodology bank; its activation rules
    // are versioned separately.
    findingCatalogueVersion: str(master.manifest && master.manifest.masterVersion),
    findingCalibrationVersion: str(calibration.version),
    opportunityGateVersion: str(gates.version),
    indicativeLibraryVersion: str(indicative.libraryVersion),
    consultantInputsVersion: str(inputs.version),
    nonCloudLibraryVersion: str(nonCloud.libraryVersion),
    cioContextVersion: str(cioContext.version),
    // Increment 1 follow-up: the report data a reader acts on (delivery durations and effort; the published reference).
    deliveryLibraryVersion: str(delivery.version),
    publishedReferencesVersion: str(references.version)
  };
}

/**
 * Checks a release manifest against the configuration this build loads. Returns the release and its versions, or the first
 * reason it is not a valid release. Pure: `m` defaults to the bundled manifest; tests pass a changed one, and may state the
 * bank's status (`opts.bankStatus`) to exercise an approved release, since this build's bank is a draft.
 */
function validateRelease(m = manifest, opts = {}) {
  const fail = error => ({ ok: false, error });
  if (!m || typeof m !== 'object' || Array.isArray(m)) return fail('release manifest missing');
  const releaseId = str(m.releaseId);
  if (!releaseId) return fail('release manifest has no releaseId');
  const status = str(m.status);
  if (!status || !KNOWN_STATUSES.has(status)) return fail(`release status not recognised: ${String(m.status)}`);
  if (!m.controls || typeof m.controls.failClosedBeforeApprovedBundle !== 'boolean') return fail('release controls.failClosedBeforeApprovedBundle must be true or false');
  const v = componentVersions();
  for (const [k, val] of Object.entries(v)) if (!val) return fail(`component version missing: ${k}`);
  if (releaseId !== v.releaseId) return fail(`release manifest ${releaseId} does not match the methodology bank's release ${v.releaseId}`);
  const meth = m.methodology || {};
  if (meth.masterVersion !== v.methodologyVersion) return fail(`release manifest methodology ${meth.masterVersion} does not match the loaded bank ${v.methodologyVersion}`);
  if (meth.findingCalibrationVersion !== v.findingCalibrationVersion) return fail(`release manifest calibration ${meth.findingCalibrationVersion} does not match the loaded calibration ${v.findingCalibrationVersion}`);
  if (meth.opportunityGateVersion !== v.opportunityGateVersion) return fail(`release manifest gates ${meth.opportunityGateVersion} does not match the loaded gates ${v.opportunityGateVersion}`);
  const approval = m.approval || {};
  const approved = status === APPROVED;
  if (approved && (!str(approval.approvedBy) || !str(approval.approvedOn) || str(approval.decision) !== APPROVED)) return fail('an approved release must name who approved it, when, and the decision');
  // The bank's own status must agree with the manifest's: a bank still marked draft cannot ship as an approved release.
  const bankStatus = str(opts.bankStatus !== undefined ? opts.bankStatus : master.manifest && master.manifest.releaseStatus);
  if (approved !== (bankStatus === 'approved')) return fail(`release status ${status} does not match the methodology bank's status ${bankStatus}`);
  return { ok: true, release: { releaseId, status, approved, failClosedBeforeApprovedBundle: m.controls.failClosedBeforeApprovedBundle }, versions: v };
}

module.exports = { ENGINE_VERSION, APPROVED, componentVersions, validateRelease, RELEASE_MANIFEST: manifest };
