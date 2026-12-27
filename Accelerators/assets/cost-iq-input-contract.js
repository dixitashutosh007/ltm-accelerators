/**
 * Cost IQ input contract (WP2.1). One definition of what Cost IQ accepts as assessment input, enforced in four places:
 * the browser (early feedback only, never a security boundary), the evaluate API, the saved-assessment API on save and
 * again on completion, and the engine adapter (evaluate.cjs), so a direct engine call fails closed too.
 *
 * The source of truth is the question bank and the consultant inputs the engine loads. This module invents no question
 * semantics: it only refuses what the bank does not define, and it never converts or clamps a value. An invalid value is
 * reported, not replaced.
 *
 * This file is plain JavaScript with no imports so the same bytes run in Node (require) and in the browser
 * (window.CostIqInputContract). Accelerators/assets/cost-iq-input-contract.js must be an identical copy
 * (scripts/validate-cost-iq.cjs checks it).
 *
 * Rules (stage 'draft' for saves in progress; 'final' for scoring and completion):
 *   answers           a plain object of at most 500 keys. Each key is either a question ID from the bank or a consultant
 *                     input key. Keys starting with "_" are reserved and refused (in particular `_evidence`: requirement
 *                     evidence is recorded only through the audited set_lever_evidence action). Any other key is refused.
 *   null              means "not answered" for any key, the same as leaving the key out.
 *   "UNKNOWN"         is "Don't know" for any question: the engine scores it as the question's lowest score whether or not
 *                     the question lists it as an option (canon scoreQuestion), so it is accepted for every question.
 *   single-select, range, true-false
 *                     one option ID of that question.
 *   multi-select, ranking, multi-select-ranking, allocation-ranking
 *                     an array of distinct option IDs of that question (empty = nothing selected), or one option ID on
 *                     its own, which the engine already reads as a one-item list (the approved goldens use that form).
 *   stars             an integer from the question's control.min to control.max, or "UNKNOWN".
 *   slider            a finite number from control.min to control.max, or "UNKNOWN". Numeric strings are refused.
 *   BASE:SPEND        exact annual spend in the reporting currency: a finite number above 0 and at most 1e15.
 *   BASE:SHARE:<CAT>  CAT is a spend category of CORE-05 (not UNKNOWN); the value is a finite number from 0 to 100.
 *                     Final stage only: when any share is given, the shares must total 95 to 105 (consultant-inputs.json).
 *   BASE:DATA_PLATFORM_BILLING      one of the configured billing options.
 *   BASE:DATA_PLATFORM_DIRECT_SHARE a finite number from 0 to 100.
 *   BASE:DATA_PLATFORM_SPEND        a finite number from 0 to 1e15.
 *   EV:<questionId>   one of the configured evidence levels, for a question in the bank.
 *   FEAS:<findingId>  one of the configured feasibility ratings, for a finding in the bank.
 *   BASE:SCORING_METHOD  a scoring method registered in the bank (methodology 9.5.0). Final stage only: a method that needs a
 *                     spend split (Fulcrum) is refused with needs_spend_split when no share is given.
 *   BASE:MERIDIAN     an enterprise profile registered in the bank, allowed with the chosen method (or the method of record
 *                     when none is chosen); otherwise not_allowed_with_method.
 *   selected areas    an array of distinct area names from the bank's selection settings.
 *   notes             (subjectiveJson) a plain object of question ID -> string of at most 10,000 characters.
 *
 * Errors are { path, code } with stable codes: not_object, too_many_keys, reserved_key, unknown_key, not_option,
 * not_option_list, duplicate_option, not_number, not_integer, out_of_range, not_string, too_long, share_total,
 * unknown_area, duplicate_area, not_array, unsupported_field, retired_question, retired_area, needs_spend_split,
 * not_allowed_with_method. At most MAX_ERRORS are returned.
 *
 * Retired (methodology 8.0.0): bank.retired lists question IDs and focus areas the methodology has retired. An answer to a
 * retired question is refused with retired_question and a retired area with retired_area, never dropped silently: the
 * page removes them from a reopened draft and says which it removed.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CostIqInputContract = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CONTRACT_VERSION = 'cost-iq-input/1';
  var LIMITS = { answers: 500, keyLength: 128, spendMax: 1e15, noteLength: 10000, notes: 500, areas: 40 };
  var MAX_ERRORS = 20;
  var SELECT = ['single-select', 'range', 'true-false'];
  var LIST = ['multi-select', 'ranking', 'multi-select-ranking', 'allocation-ranking'];

  var own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var isPlainObject = function (v) { return v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype; };
  var isFiniteNumber = function (v) { return typeof v === 'number' && isFinite(v); };

  /**
   * Builds the contract from the bank and consultant inputs: { questions, findingIds?, areas, inputs }.
   * questions: the bank's questions (id, interaction, options, control). findingIds: the bank's finding IDs; without them
   * (the browser does not load findings) a FEAS key is checked for format only. areas: the selection area names.
   * inputs: consultant-inputs.json (or the consultantInputs block the questions API serves). scoring (or inputs.scoring):
   * { method, methods: [{ id, needsSpendSplit }], meridians: [{ id, methods }] }, the bank's scoring registry.
   */
  function create(bank) {
    var byId = {};
    (bank.questions || []).forEach(function (q) { byId[q.id] = q; });
    var findingIds = Array.isArray(bank.findingIds) ? bank.findingIds.slice() : null;
    var areas = (bank.areas || []).slice();
    var retired = bank.retired || {};
    var retiredQuestions = (retired.questions || []).slice(), retiredAreas = (retired.areas || []).slice();
    var inputs = bank.inputs || {};
    var K = inputs.keys || {};
    var levels = (inputs.evidence && inputs.evidence.levels) || inputs.evidenceLevels || [];
    var feasibility = Object.keys((inputs.feasibility && (inputs.feasibility.factors || inputs.feasibility)) || {});
    var billing = Object.keys((inputs.dataPlatformBilling && (inputs.dataPlatformBilling.options || inputs.dataPlatformBilling)) || {});
    var split = inputs.spendSplit || { minTotal: 95, maxTotal: 105 };
    var shareCategories = ((byId['CORE-05'] && byId['CORE-05'].options) || []).map(function (o) { return o.id; }).filter(function (id) { return id !== 'UNKNOWN'; });
    var scoring = bank.scoring || inputs.scoring || { method: null, methods: [], meridians: [] };
    var methodsById = {}, meridiansById = {};
    (scoring.methods || []).forEach(function (m) { methodsById[m.id] = m; });
    (scoring.meridians || []).forEach(function (m) { meridiansById[m.id] = m; });
    var optionIds = function (q) { return (q.options || []).map(function (o) { return o.id; }); };

    function questionError(q, v) {
      var t = String(q.interaction || '');
      if (v === 'UNKNOWN') return null;
      if (SELECT.indexOf(t) >= 0) return typeof v === 'string' && optionIds(q).indexOf(v) >= 0 ? null : 'not_option';
      if (LIST.indexOf(t) >= 0) {
        if (typeof v === 'string') return optionIds(q).indexOf(v) >= 0 ? null : 'not_option_list';
        if (!Array.isArray(v)) return 'not_option_list';
        var ids = optionIds(q), seen = {};
        for (var i = 0; i < v.length; i++) {
          if (typeof v[i] !== 'string' || ids.indexOf(v[i]) < 0) return 'not_option_list';
          if (own(seen, v[i])) return 'duplicate_option';
          seen[v[i]] = true;
        }
        return null;
      }
      if (t === 'stars' || t === 'slider') {
        if (!isFiniteNumber(v)) return 'not_number';
        var c = q.control || {}, min = Number(c.min != null ? c.min : t === 'stars' ? 1 : 0), max = Number(c.max != null ? c.max : t === 'stars' ? 5 : 100);
        if (t === 'stars' && Math.floor(v) !== v) return 'not_integer';
        return v < min || v > max ? 'out_of_range' : null;
      }
      return 'unknown_key';
    }

    function numberIn(v, min, max, exclusiveMin) {
      if (!isFiniteNumber(v)) return 'not_number';
      if (exclusiveMin ? v <= min : v < min) return 'out_of_range';
      return v > max ? 'out_of_range' : null;
    }

    function consultantError(key, v) {
      if (key === K.spend) return numberIn(v, 0, LIMITS.spendMax, true);
      if (K.sharePrefix && key.indexOf(K.sharePrefix) === 0) {
        if (shareCategories.indexOf(key.slice(K.sharePrefix.length)) < 0) return 'unknown_key';
        return numberIn(v, 0, 100);
      }
      if (key === K.dataPlatformBilling) return typeof v === 'string' && billing.indexOf(v) >= 0 ? null : 'not_option';
      if (K.scoringMethod && key === K.scoringMethod) return typeof v === 'string' && own(methodsById, v) ? null : 'not_option';
      if (K.meridian && key === K.meridian) return typeof v === 'string' && own(meridiansById, v) ? null : 'not_option';
      if (key === K.dataPlatformDirectShare) return numberIn(v, 0, 100);
      if (key === K.dataPlatformSpend) return numberIn(v, 0, LIMITS.spendMax);
      if (K.evidencePrefix && key.indexOf(K.evidencePrefix) === 0) {
        if (!own(byId, key.slice(K.evidencePrefix.length))) return 'unknown_key';
        return typeof v === 'string' && levels.indexOf(v) >= 0 ? null : 'not_option';
      }
      if (K.feasibilityPrefix && key.indexOf(K.feasibilityPrefix) === 0) {
        var fid = key.slice(K.feasibilityPrefix.length);
        if (findingIds ? findingIds.indexOf(fid) < 0 : !/^F-\d{3}$/.test(fid)) return 'unknown_key';
        return typeof v === 'string' && feasibility.indexOf(v) >= 0 ? null : 'not_option';
      }
      return undefined;
    }

    function result(errors) {
      return errors.length ? { ok: false, errors: errors.slice(0, MAX_ERRORS) } : { ok: true, errors: [] };
    }

    /** Answers, at 'draft' (a save in progress) or 'final' (scoring, completion). Never changes the input. */
    function validateAnswers(answers, opts) {
      var stage = (opts && opts.stage) || 'final', errors = [];
      if (!isPlainObject(answers)) return result([{ path: 'answers', code: 'not_object' }]);
      var keys = Object.keys(answers);
      if (keys.length > LIMITS.answers) return result([{ path: 'answers', code: 'too_many_keys' }]);
      var shareTotal = 0, shares = 0;
      for (var i = 0; i < keys.length && errors.length < MAX_ERRORS; i++) {
        var key = keys[i], v = answers[key], path = 'answers.' + key.slice(0, LIMITS.keyLength);
        if (key.length > LIMITS.keyLength) { errors.push({ path: path, code: 'unknown_key' }); continue; }
        if (key.charAt(0) === '_') { errors.push({ path: path, code: 'reserved_key' }); continue; }
        var isQuestion = own(byId, key);
        var c = isQuestion ? undefined : consultantError(key, v === null ? 0 : v);
        if (!isQuestion && retiredQuestions.indexOf(key) >= 0) { errors.push({ path: path, code: 'retired_question' }); continue; }
        if (!isQuestion && c === undefined) { errors.push({ path: path, code: 'unknown_key' }); continue; }
        if (v === null) { if (c === 'unknown_key') errors.push({ path: path, code: c }); continue; }
        var code = isQuestion ? questionError(byId[key], v) : c;
        if (code) { errors.push({ path: path, code: code }); continue; }
        if (!isQuestion && K.sharePrefix && key.indexOf(K.sharePrefix) === 0) { shareTotal += v; shares++; }
      }
      if (!errors.length && stage === 'final' && shares && (shareTotal < split.minTotal || shareTotal > split.maxTotal)) {
        errors.push({ path: 'answers.' + K.sharePrefix + '*', code: 'share_total' });
      }
      // Methodology 9.5.0: the chosen method and profile must go together, and a method that needs a spend split has one.
      var chosen = K.scoringMethod && answers[K.scoringMethod] != null ? answers[K.scoringMethod] : scoring.method;
      var profile = K.meridian && answers[K.meridian] != null ? meridiansById[answers[K.meridian]] : null;
      if (!errors.length && profile && Array.isArray(profile.methods) && profile.methods.indexOf(chosen) < 0) errors.push({ path: 'answers.' + K.meridian, code: 'not_allowed_with_method' });
      if (!errors.length && stage === 'final' && own(methodsById, chosen) && methodsById[chosen].needsSpendSplit && !shares) errors.push({ path: 'answers.' + K.scoringMethod, code: 'needs_spend_split' });
      return result(errors);
    }

    /** Selected focus areas: distinct names from the bank's selection settings. */
    function validateAreas(list, path) {
      path = path || 'selectedAreas';
      if (!Array.isArray(list)) return result([{ path: path, code: 'not_array' }]);
      if (list.length > LIMITS.areas) return result([{ path: path, code: 'too_many_keys' }]);
      var errors = [], seen = {};
      for (var i = 0; i < list.length && errors.length < MAX_ERRORS; i++) {
        var a = list[i];
        if (typeof a === 'string' && retiredAreas.indexOf(a) >= 0) errors.push({ path: path + '[' + i + ']', code: 'retired_area' });
        else if (typeof a !== 'string' || areas.indexOf(a) < 0) errors.push({ path: path + '[' + i + ']', code: 'unknown_area' });
        else if (own(seen, a)) errors.push({ path: path + '[' + i + ']', code: 'duplicate_area' });
        else seen[a] = true;
      }
      return result(errors);
    }

    /** A key that an answer may use: a bank question, or a consultant input the contract knows. */
    function knownKey(k) {
      if (k.length > LIMITS.keyLength || k.charAt(0) === '_') return false;
      if (own(byId, k)) return true;
      var c = consultantError(k, null);
      return c !== undefined && c !== 'unknown_key';
    }

    /** The consultant's free-text notes (subjectiveJson), keyed like the answers: a question or a consultant input. */
    function validateNotes(notes) {
      if (!isPlainObject(notes)) return result([{ path: 'subjective', code: 'not_object' }]);
      var keys = Object.keys(notes), errors = [];
      if (keys.length > LIMITS.notes) return result([{ path: 'subjective', code: 'too_many_keys' }]);
      for (var i = 0; i < keys.length && errors.length < MAX_ERRORS; i++) {
        var k = keys[i], v = notes[k], path = 'subjective.' + k.slice(0, LIMITS.keyLength);
        if (!knownKey(k)) errors.push({ path: path, code: 'unknown_key' });
        else if (typeof v !== 'string') errors.push({ path: path, code: 'not_string' });
        else if (v.length > LIMITS.noteLength) errors.push({ path: path, code: 'too_long' });
      }
      return result(errors);
    }

    /**
     * The evaluate API body: { answers, scope?: { selectedAreas } | null }. Nothing else is accepted: requirement evidence,
     * feasibility evidence and engine options are not client input (evidence is recorded through set_lever_evidence).
     */
    function validateEvaluateRequest(body) {
      if (!isPlainObject(body)) return result([{ path: '', code: 'not_object' }]);
      var errors = [];
      Object.keys(body).forEach(function (k) { if (k !== 'answers' && k !== 'scope') errors.push({ path: k.slice(0, LIMITS.keyLength), code: 'unsupported_field' }); });
      if (errors.length) return result(errors);
      var a = validateAnswers(body.answers, { stage: 'final' });
      if (!a.ok) return a;
      if (body.scope === undefined || body.scope === null) return result([]);
      if (!isPlainObject(body.scope)) return result([{ path: 'scope', code: 'not_object' }]);
      var extra = Object.keys(body.scope).filter(function (k) { return k !== 'selectedAreas'; });
      if (extra.length) return result([{ path: 'scope.' + extra[0].slice(0, LIMITS.keyLength), code: 'unsupported_field' }]);
      return body.scope.selectedAreas === undefined ? result([]) : validateAreas(body.scope.selectedAreas, 'scope.selectedAreas');
    }

    return { version: CONTRACT_VERSION, limits: LIMITS, validateAnswers: validateAnswers, validateAreas: validateAreas, validateNotes: validateNotes, validateEvaluateRequest: validateEvaluateRequest };
  }

  return { version: CONTRACT_VERSION, limits: LIMITS, create: create };
});
