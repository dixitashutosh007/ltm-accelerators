/* Cost IQ browser persistence through the Advisory API (CQ1). The API checks the signed-in caller and keeps every
   assessment to its owner; the browser no longer calls the Data API. Records keep the shape the page already used. */
(function () {
  'use strict';

  const ENDPOINT = '/api/cost-iq/assessment';
  // Saving, the report and the narrative are Advisory API routes (window.LTM_CONFIG.apiBase, assets/runtime-config.js);
  // COST_IQ_API is the Accelerators API, which serves only the scoring engine.
  const base = () => (window.LTM_API && window.LTM_API.apiBase ? window.LTM_API.apiBase() : '');

  function toSignIn() {
    location.href = '/?require_login=1&redirect=' + encodeURIComponent(location.pathname + location.search);
  }

  async function request(path, options) {
    const lib = window.LTM_API;
    const token = lib ? await lib.getIdToken() : '';
    if (!token) { toSignIn(); throw new Error('Your session has expired. Sign in again to save or resume assessments.'); }
    const send = t => fetch(base() + path, Object.assign({}, options, {
      headers: Object.assign({ 'Content-Type': 'application/json' }, options && options.headers, { Authorization: 'Bearer ' + t })
    }));
    let response = await send(token);
    if (response.status === 401) {
      const renewed = await lib.refreshIdToken();
      if (renewed) response = await send(renewed);
      if (response.status === 401) { toSignIn(); throw new Error('Your session has expired. Sign in again to save or resume assessments.'); }
    }
    let payload;
    try { payload = await response.json(); } catch (_) { throw new Error('Cost IQ returned an invalid response.'); }
    if (!response.ok || !payload.ok) {
      const error = new Error(payload.message || payload.error || ('Cost IQ request failed (' + response.status + ').'));
      error.code = payload.error;
      throw error;
    }
    return payload.data;
  }

  const post = body => request(ENDPOINT, { method: 'POST', body: JSON.stringify(body) });
  const progress = () => (typeof window.costIqProgress === 'function' ? window.costIqProgress() : undefined);

  window.CostIqPersistence = Object.freeze({
    configured: () => Boolean(base()),
    base: base,
    create: record => post({ action: 'save', snapshot: record, progress: progress() }),
    // A completed record asks the server to complete it: the result is computed there from the saved answers.
    update: record => post({ action: record.status === 'completed' ? 'complete' : 'save', snapshot: record, progress: progress() }),
    get: assessmentId => request(ENDPOINT + '?assessmentId=' + encodeURIComponent(assessmentId)),
    list: () => request(ENDPOINT),
    // WP3: a soft delete with a reason (restorable by an administrator).
    remove: (assessmentId, reason) => post({ action: 'delete', assessmentId, reason }),
    // The cloud line comes from FinOps IQ (one cloud figure per estate): list the caller's completed FinOps IQ assessments, link one, unlink it.
    finopsSessions: () => request(ENDPOINT + '?finopsSessions=1'),
    // WP3 (OWN-2): every consulting change carries the consultant's reason, kept in the audit trail.
    linkFinops: (assessmentId, finopsAssessmentId, reason) => post({ action: 'link_finops', assessmentId, finopsAssessmentId, reason }),
    unlinkFinops: (assessmentId, reason) => post({ action: 'unlink_finops', assessmentId, reason }),
    // The client's measured figures for the non-cloud levers; null clears them.
    setLeverEvidence: (assessmentId, evidence, reason) => post({ action: 'set_lever_evidence', assessmentId, evidence, reason }),
    // An assessment completed before calculations were stored: record one now, marked as recorded after completion.
    recordCalculation: (assessmentId, reason) => post({ action: 'record_calculation', assessmentId, reason }),
    // WP2 B-3 Part 1: the consultant confirms an exact spend outside its band. The amount and currency are the ones on screen,
    // checked by the server against the saved record; the server records who confirmed and when.
    confirmSpend: (assessmentId, amount, currency, reason) => post({ action: 'confirm_spend', assessmentId, amount, currency, reason }),
    // The AI narrative (CQ8): action is enable, disable or generate; the service refuses unless AI is on for the service and the engagement.
    narrative: (assessmentId, action, focus) => request('/api/cost-iq/narrative', { method: 'POST', body: JSON.stringify({ action, assessmentId, focus }) }),
    // Whether the AI service switch is on ({ serviceEnabled }), so the page offers the narrative only when it can be written.
    narrativeStatus: () => request('/api/cost-iq/narrative', { method: 'POST', body: JSON.stringify({ action: 'status' }) })
  });
})();
