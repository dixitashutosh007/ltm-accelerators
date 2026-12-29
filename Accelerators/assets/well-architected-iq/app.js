/**
 * Well-Architected IQ page (W2): set-up, both questionnaires (executive and workshop), answers per cloud, rationale
 * and document references, workshop follow-ups, and the result as the server returns it.
 *
 * The page holds no scoring logic. Which questions a set-up asks comes from the generated question file
 * (/assets/well-architected-iq/questions.json, built from the catalogue); the answers go to the server
 * (POST /api/evaluate/well-architected-iq), which scores them. Client view asks the server for ?view=client, so
 * rationales and document references never reach the browser in that view. Assessments are saved to and loaded from
 * a JSON file on the consultant's machine (W2 decision D7); nothing is kept in the browser.
 * Calibration (W2-CALIBRATION.md): the headline is core posture with AI readiness beside it; unanswered questions are
 * listed to complete, and the server refuses the client view until they are answered.
 * W4: the Reports card downloads the report (consultant or client edition), the backlog CSV and the statement of work
 * draft from POST /api/well-architected-iq/report, which scores the answers again and checks the report first.
 * W6a: where live scans are switched on, a consultant can have LTM's connector read an AWS account instead of the client
 * running the script (GET and POST /api/well-architected-iq/scan); the signed bundle it returns is loaded like a file.
 */
(function () {
  'use strict';

  var API = window.LTM_API;
  var EVALUATE = '/api/evaluate/well-architected-iq';
  var REPORT = '/api/well-architected-iq/report';
  var SCAN = '/api/well-architected-iq/scan';
  // Live scans (W6a) show only when the backend deploys them (runtime config, from the Amplify outputs).
  var LIVE_ON = !!(((window.LTM_CONFIG || {}).features || {}).wellArchitectedIqLiveScans);
  var LOGO_BYTES = 100000;
  var FILE_FORMAT = 'ltm-well-architected-iq-assessment';
  var CLOUDS = { aws: 'AWS', azure: 'Microsoft Azure', gcp: 'Google Cloud', oci: 'Oracle Cloud (OCI)' };
  var MODES = {
    executive: { label: 'Executive', text: 'The executive question set for the chosen scope, for the CIO or head of cloud.' },
    workshop: { label: 'Workshop', text: 'Every question in scope, consultant-led with the cloud, security and finance leads.' }
  };
  var SCOPES = { estate: 'Whole cloud estate', workload: 'One workload' };
  var INDUSTRY = { bfsi: 'Banking, financial services and insurance', healthcare: 'Healthcare', 'fmcg-rcg': 'FMCG, retail and consumer goods', 'media-entertainment': 'Media and entertainment', manufacturing: 'Manufacturing', 'public-sector': 'Public sector', other: 'Other' };
  var REGION = { us: 'United States', eu: 'European Union', uk: 'United Kingdom', sa: 'Saudi Arabia', ae: 'United Arab Emirates', qa: 'Qatar', 'mea-other': 'Other Middle East and Africa' };
  var EVIDENCE = { stated: 'Stated by the client', document: 'Backed by a document', automated: 'Checked in the cloud' };

  var schema = null;
  var Q = {};
  var C = {};
  var state = null;
  var busy = 0;
  var app = document.getElementById('app');
  var actions = document.getElementById('topbar-actions');

  /* ------------------------------- DOM helpers ------------------------------ */

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c === undefined || c === null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(el, x); }); return; }
    el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function announce(text) {
    var live = document.getElementById('live');
    if (!live) return;
    live.textContent = '';
    setTimeout(function () { live.textContent = text; }, 50);
  }
  function render(focusId) {
    var y = window.scrollY;
    clear(app);
    renderTopbar();
    if (!state) renderSetup();
    else if (state.step === 'result') renderResult();
    else renderQuestions();
    var el = focusId && document.getElementById(focusId);
    if (el) el.focus({ preventScroll: true });
    window.scrollTo(0, focusId === 'step-h' ? 0 : y);
  }

  /* ------------------------------ question plan ----------------------------- */

  /** The industry overlay that applies (W5): its industry, and at least one region it assesses. */
  function overlayOf(setup) {
    return (schema.overlays || []).filter(function (o) {
      return o.industry === setup.industry && (setup.regions || []).some(function (r) { return o.assessedRegions.indexOf(r) >= 0; });
    })[0] || null;
  }
  function asked() {
    var key = state.setup.mode + '/' + state.setup.scope;
    var o = overlayOf(state.setup);
    return schema.plans[key][state.setup.aiUse].concat(o ? o.plans[key] : []);
  }
  function pillarsAsked() {
    var ids = asked();
    return schema.pillars.filter(function (p) { return ids.some(function (q) { return C[Q[q].control].pillar === p.id; }); });
  }
  function questionsOf(pillar) { return asked().filter(function (q) { return C[Q[q].control].pillar === pillar; }); }
  function answered(qid) { var a = state.answers[qid]; return !!(a && a.value !== undefined && a.value !== ''); }

  /** Follow-ups offered under this set-up and answer (the same rule as the server's contract). */
  function followUpsFor(q) {
    if (state.setup.mode !== 'workshop' || !q.followUps) return [];
    var a = state.answers[q.id] || {};
    var values = [a.value].concat(Object.keys(a.byCloud || {}).map(function (c) { return a.byCloud[c].value; }));
    return q.followUps.filter(function (f) {
      if (f.askWhen.answerIn) return values.some(function (v) { return f.askWhen.answerIn.indexOf(v) >= 0; });
      if (f.askWhen.cloudsAtLeast) return state.setup.clouds.length >= f.askWhen.cloudsAtLeast;
      return true;
    });
  }

  /** The request the server scores: only asked questions, only offered follow-ups, empty fields left out. */
  function request() {
    var out = {};
    asked().forEach(function (qid) {
      var a = state.answers[qid];
      if (!answered(qid)) return;
      var q = Q[qid];
      var x = core(q, a);
      var byCloud = {};
      Object.keys(a.byCloud || {}).forEach(function (c) {
        if (state.setup.clouds.indexOf(c) >= 0 && a.byCloud[c].value !== '' && a.byCloud[c].value !== undefined) byCloud[c] = core(q, a.byCloud[c]);
      });
      if (Object.keys(byCloud).length) x.byCloud = byCloud;
      // One reason per question, sent with every answer it covers; the server uses it only where the cloud data fixes a level.
      var reason = typeof a.overrideReason === 'string' && a.overrideReason.trim() ? a.overrideReason.trim() : null;
      if (reason && proposalsFor(qid).length) {
        x.overrideReason = reason;
        Object.keys(byCloud).forEach(function (c) { byCloud[c].overrideReason = reason; });
      }
      var offered = followUpsFor(q).map(function (f) { return f.id; });
      var fu = {};
      Object.keys(a.followUps || {}).forEach(function (id) { if (offered.indexOf(id) >= 0 && a.followUps[id]) fu[id] = a.followUps[id]; });
      if (Object.keys(fu).length) x.followUps = fu;
      out[qid] = x;
    });
    var setup = { mode: state.setup.mode, scope: state.setup.scope, clouds: state.setup.clouds.slice(), aiUse: state.setup.aiUse };
    if (state.setup.cloudShares) setup.cloudShares = state.setup.cloudShares;
    if (state.setup.industry) setup.industry = state.setup.industry;
    if (state.setup.regions && state.setup.regions.length) setup.regions = state.setup.regions.slice();
    // W7 U2: an overlay's set-up answers travel under its industry id.
    var ind = state.setup.industry;
    if (ind && state.setup[ind] && (schema.overlays || []).some(function (o) { return o.industry === ind; })) setup[ind] = state.setup[ind];
    var body = { setup: setup, answers: out };
    var bundles = Object.keys(state.bundles || {}).filter(function (c) { return state.setup.clouds.indexOf(c) >= 0; }).map(function (c) { return state.bundles[c]; });
    if (bundles.length) body.bundles = bundles;
    return body;
  }

  /* ------------------------- cloud data (W3a collectors) ------------------------- */

  var COLLECTORS = {
    aws: { script: '/assets/well-architected-iq/collectors/collect-aws.py', policy: '/assets/well-architected-iq/collectors/aws-read-policy.json', shell: 'AWS CloudShell', billing: '/assets/well-architected-iq/collectors/aws-billing-policy.json' },
    azure: { script: '/assets/well-architected-iq/collectors/collect-azure.py', policy: '/assets/well-architected-iq/collectors/azure-read-access.json', shell: 'Azure Cloud Shell' },
    gcp: { script: '/assets/well-architected-iq/collectors/collect-gcp.py', policy: '/assets/well-architected-iq/collectors/gcp-read-access.json', shell: 'Cloud Shell' },
    oci: { script: '/assets/well-architected-iq/collectors/collect-oci.py', policy: '/assets/well-architected-iq/collectors/oci-read-policy.json', shell: 'OCI Cloud Shell' }
  };
  /** The last consultant result's cloud data: proposals, signals and disagreements to show beside the questions. */
  function cloudInfo() { return state.cloud || null; }
  function proposalsFor(qid) { var cd = cloudInfo(); return cd ? cd.proposals.filter(function (p) { return p.question === qid; }) : []; }
  function signalsFor(control) { var cd = cloudInfo(); return cd ? cd.signals.filter(function (x) { return x.control === control && x.text; }) : []; }
  function optionLabel(q, v) {
    if (q.type === 'rating') return 'Level ' + v + ': ' + q.levels[v];
    var o = q.options.filter(function (x) { return x.id === v; })[0];
    return o ? o.label : String(v);
  }
  function differsFromProposal(qid) {
    var a = state.answers[qid];
    return proposalsFor(qid).some(function (p) {
      var v = a && a.byCloud && a.byCloud[p.cloud] && a.byCloud[p.cloud].value ? a.byCloud[p.cloud].value : a && a.value;
      return v !== undefined && v !== '' && String(v) !== String(p.value);
    });
  }
  function cloudBox(qid, a, refresh) {
    var q = Q[qid];
    var sig = signalsFor(q.control);
    if (!sig.length) return null;
    var props = proposalsFor(qid);
    var multi = state.setup.clouds.length > 1;
    return h('div', { class: 'cloud-data', role: 'group', 'aria-label': 'Cloud data for ' + q.control },
      h('p', { class: 'small' }, h('strong', null, 'Cloud data'), sig.some(function (x) { return !x.verified; }) ? ' (checks not yet verified: for your judgement, not evidence)' : ''),
      h('ul', { class: 'small plain' }, sig.map(function (x) {
        return h('li', null, (multi ? CLOUDS[x.cloud] + ': ' : '') + x.text + (x.stale ? ' Too old to use.' : x.max < 4 || x.min > 0 ? ' Allows level ' + (x.min === x.max ? x.min : x.min + ' to ' + x.max) + '.' : ''));
      })),
      props.map(function (p) {
        return h('p', { class: 'small' }, 'Proposed' + (multi ? ' for ' + CLOUDS[p.cloud] : '') + ': ' + optionLabel(q, p.value) + ' ',
          String(a.value) !== String(p.value) ? h('button', { type: 'button', class: 'btn small', onclick: function () { a.value = q.type === 'rating' ? String(p.value) : p.value; refresh('ans-' + qid + '-' + a.value); } }, 'Use this answer') : null);
      }),
      differsFromProposal(qid) ? h('div', null, h('label', { for: 'over-' + qid }, 'Reason for a different answer (required before the client view)'),
        h('textarea', { id: 'over-' + qid, maxlength: '1000', oninput: function (e) { a.overrideReason = e.target.value; } }, a.overrideReason || '')) : null);
  }
  // A random key per assessment (practice review D5): the collector hashes the scope id with it, so files from one
  // engagement match each other and the id cannot be recovered. It is saved with the assessment, never in a bundle.
  function engagementKey() {
    if (!state.engagementKey) {
      var bytes = new Uint8Array(12);
      window.crypto.getRandomValues(bytes);
      state.engagementKey = Array.prototype.map.call(bytes, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    }
    return state.engagementKey;
  }
  function cloudDataCard() {
    var clouds = state.setup.clouds;
    var loaded = Object.keys(state.bundles || {}).filter(function (c) { return clouds.indexOf(c) >= 0; });
    var input = h('input', { type: 'file', id: 'load-bundle', accept: 'application/json,.json', class: 'visually-hidden', onchange: loadBundle });
    return h('section', { class: 'card cloud-card', 'aria-labelledby': 'cloud-h' },
      h('h2', { id: 'cloud-h' }, 'Cloud data (optional)'),
      h('p', { class: 'small' }, 'The client runs a read-only script in their cloud shell and sends you the file it writes. It holds counts and yes/no facts only, with no names or identifiers. Cloud data never changes a score: it shows what the cloud allows beside each answer, and where it fixes a level, a different answer needs a reason.'),
      h('ul', { class: 'small plain' }, clouds.map(function (c) {
        if (!COLLECTORS[c]) return h('li', null, CLOUDS[c] + ': collector to follow in a later step.');
        return h('li', null, CLOUDS[c] + ': ', h('a', { href: COLLECTORS[c].script, download: '' }, 'collector script'), ' and ', h('a', { href: COLLECTORS[c].policy, download: '' }, 'read-only permissions'),
          COLLECTORS[c].billing ? [', with the optional ', h('a', { href: COLLECTORS[c].billing, download: '' }, 'billing permissions')] : null,
          ' (in ' + COLLECTORS[c].shell + ': python3 collect-' + c + '.py --out waiq-' + c + '.json --engagement-key ' + engagementKey() + '; add --billing to run the billing checks too)');
      })),
      loaded.length ? h('ul', { class: 'plain bundles' }, loaded.map(function (c) {
        var b = state.bundles[c];
        var n = b.signals.length, got = b.signals.filter(function (x) { return x.status === 'collected' || x.status === 'partial'; }).length;
        var by = b.collectedBy === 'connector' && b.signature ? ' by LTM\'s connector (scan ' + String(b.signature.scanId).slice(0, 8) + '; its signature is checked when scored)' : '';
        return h('li', null, CLOUDS[c] + ': collected ' + b.collectedAt.slice(0, 10) + by + ', ' + got + ' of ' + n + ' checks read, permissions ' + b.permissions.base + ', billing ' + b.permissions.billing.replace('-', ' ') + '. ',
          h('button', { type: 'button', class: 'btn small', onclick: function () { delete state.bundles[c]; state.cloud = null; render('cloud-h'); } }, 'Remove'));
      })) : null,
      h('label', { class: 'btn small', for: 'load-bundle' }, 'Load collector file'), input,
      h('div', { id: 'bundle-errors' }),
      liveSection());
  }
  function loadBundle(e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var box = document.getElementById('bundle-errors');
      try {
        if (String(reader.result).length > 2000000) throw new Error('too large');
        var b = JSON.parse(String(reader.result));
        if (!b || b.format !== 'waiq-bundle' || !Array.isArray(b.signals)) throw new Error('not a bundle');
        if (state.setup.clouds.indexOf(b.cloud) < 0) throw new Error('cloud not in scope');
        delete b.log;   // what was called: for the client's review, not needed to score
        state.bundles = state.bundles || {};
        state.bundles[b.cloud] = b;
        state.cloud = null;
        render('cloud-h');
        announce('Cloud data for ' + CLOUDS[b.cloud] + ' loaded. Score the assessment to see it beside the questions.');
      } catch (err) {
        if (box) { clear(box); box.appendChild(errorList('That file could not be loaded', [err.message === 'cloud not in scope' ? 'The file is for a cloud not in this assessment.' : 'Choose the file the Well-Architected IQ collector wrote.'])); box.querySelector('.errors').focus(); }
      }
    };
    reader.readAsText(file);
  }
  /* ------------------------------ live scans (W6a, W6b) ----------------------------- */
  /**
   * LTM's live connectors (W6-DESIGN.md sections 11 and 13), for consultants where the backend deploys them: AWS, and
   * Azure and Google Cloud once LTM's outbound identity federation is on. The consultant records the client's
   * authorisation for one cloud, gives the client the setup file (AWS: a CloudFormation template for one read-only role;
   * Azure and Google Cloud: a setup script that creates a read-only identity trusting only LTM's scan job), runs the scan
   * with the ids the client sends back, and the signed bundle is loaded as a collector file would be. No credential passes
   * through the page: the scan job assumes the role or signs in itself, and the server checks the signature.
   */
  var live = { config: null, cloud: null, auth: null, loadingAuth: false, scan: null, receipt: null, polls: 0, ids: {} };
  /** What differs between the clouds a live scan can read. */
  /** What LTM reads, the same for each cloud but the scope and the access (W6c V1). */
  function liveReads(scope, through) {
    return 'LTM\'s scan job, in AWS Mumbai (ap-south-1), India, reads the ' + scope + '\'s configuration through ' + through + '. That includes resource names, tags and identity details such as user names and policy members, which can be personal data. The job reduces them in memory to counts and yes/no facts and keeps none of them. The result holds no resource names, identifiers, tag values, data contents or billing line items, and the ' + scope + ' id is replaced by a keyed hash.';
  }
  var LIVE = {
    aws: {
      scope: 'account',
      intro: 'Instead of running the script, the client can let LTM\'s connector read the account. The client creates one read-only role from a setup file; LTM\'s scan job assumes it with this engagement\'s external ID, for one hour at most, runs the same collector and signs what it collected. No credential passes through this page.',
      reads: liveReads('account', 'the read-only role'),
      control: 'the role trusts only LTM\'s scan role in LTM\'s AWS account, and only with this engagement\'s external ID. Each session lasts one hour at most. Before each scan LTM\'s job tries once to assume the role without the external ID, to prove the trust requires it: CloudTrail shows that attempt as denied. Delete the stack to remove the role, or revoke its sessions to end access at once. CloudTrail in your account records the role\'s API calls as management events: event history shows the last 90 days in each Region, and a trail keeps them longer.',
      teardownDone: 'deleted the setup stack', expired: 'The authorisation has ended. Remind the client to delete the setup stack if they have not.'
    },
    azure: {
      scope: 'tenant',
      intro: 'Instead of running the script, the client can let LTM\'s connector read the tenant. The client runs a setup script that creates an app registration with no secret: it trusts only tokens that LTM\'s AWS account issues for LTM\'s Azure scan role. The scan job signs in as the app, runs the same collector and signs what it collected. No credential passes through this page.',
      reads: liveReads('tenant', 'the read-only custom role, and Microsoft Graph Policy.Read.All (which reads all of the tenant\'s Entra policies; the scan uses it for the conditional access and security defaults checks)'),
      control: 'the app\'s federated credential trusts only tokens that LTM\'s AWS account issues for LTM\'s Azure scan role. The scan job\'s own token lasts 30 minutes; Azure access tokens it obtains with it can stay valid for up to 90 minutes after issue, and the job discards them when the scan ends. Run the teardown script, or delete the app registration, to stop new sign-ins at once; removing the role assignment stops Azure Resource Manager reads within about 10 minutes. Entra sign-in logs (service principal sign-ins) record each sign-in: 7 days on Entra ID Free, 30 days on P1 or P2, longer if exported. The Azure activity log records the setup\'s role assignment, not the scan\'s reads.',
      teardownDone: 'run the teardown script', expired: 'The authorisation has ended, but Azure grants do not end on their own. Remind the client to run the teardown script if they have not.'
    },
    gcp: {
      scope: 'organisation',
      intro: 'Instead of running the script, the client can let LTM\'s connector read the organisation. The client runs a setup script that creates a workload identity provider and a service account with no key: only tokens that LTM\'s AWS account issues for LTM\'s Google Cloud scan role may use them, to run the same collector, and the job signs what it collected. No credential passes through this page.',
      reads: liveReads('organisation', 'viewer roles'),
      control: 'the provider accepts only tokens that LTM\'s AWS account issues for LTM\'s Google Cloud scan role, and only that identity may impersonate the service account. Every grant ends on its own when the authorisation ends. Google access tokens the job obtains last up to 30 minutes; the job discards its copy when the scan ends, but Google does not let it revoke them. Delete the service account to stop any further use. Admin Activity audit logs always record the setup; the scan\'s reads and its impersonation of the service account are logged only if Data Access audit logs are on for those services (they are off by default).',
      teardownDone: 'run the teardown script', expired: 'The authorisation has ended and its grants have ended with it. Ask the client to run the teardown script to remove the identity, if they have not.'
    }
  };
  /** The client's markets and industry suggest it may be one live scans are not offered for (W6c V24). */
  function maybeRestricted() {
    var gcc = (state.setup.regions || []).some(function (r) { return r === 'sa' || r === 'ae' || r === 'qa'; });
    return gcc && (state.setup.industry === 'bfsi' || state.setup.industry === 'public-sector');
  }
  async function sha256Hex(file) {
    var buf = await file.arrayBuffer();
    var d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
    return Array.prototype.map.call(d, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  /** The in-scope clouds a live scan can read now. */
  function liveClouds() {
    if (!LIVE_ON || !live.config || !live.config.canScan) return [];
    var avail = live.config.clouds || { aws: { available: true } };
    return state.setup.clouds.filter(function (c) { return LIVE[c] && avail[c] && avail[c].available; });
  }
  var POLL_MS = 5000, MAX_POLLS = 720;
  async function liveCall(method, path, body) {
    busy++;
    try {
      var res = await API.fetch(path, method === 'GET' ? { method: 'GET' } : { method: 'POST', body: JSON.stringify(body) });
      var json = await res.json().catch(function () { return {}; });
      return { status: res.status, body: json };
    } catch (e) { return { status: 0, body: {} }; }
    finally { busy--; }
  }
  async function liveConfig() {
    if (!LIVE_ON) return;
    var r = await liveCall('GET', SCAN);
    live.config = r.status === 200 && r.body.ok ? r.body.data : null;
  }
  function saveJson(name, data) { saveText(name, JSON.stringify(data, null, 2) + '\n', 'application/json'); }
  function saveText(name, text, type) {
    var url = URL.createObjectURL(new Blob([text], { type: type }));
    var a = h('a', { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }
  /** Redraws the cloud data card in place, so the rest of the page (answers being typed, focus) is left alone. */
  function refreshCloudCard(moveFocus) {
    var old = document.querySelector('.cloud-card');
    if (!old || !state) return;
    var hadFocus = old.contains(document.activeElement);
    old.replaceWith(cloudDataCard());
    var el = (moveFocus || hadFocus) && document.getElementById('live-h');
    if (el) el.focus({ preventScroll: true });
  }
  function liveStatus(text) {
    var el = document.getElementById('live-status');
    if (el) el.textContent = text;
  }
  function liveErrors(title, items) {
    var box = document.getElementById('live-errors');
    if (!box) return;
    clear(box);
    if (items && items.length) { box.appendChild(errorList(title, items)); box.querySelector('.errors').focus(); }
  }
  var STATUS_TEXT = { queued: 'Waiting for the scan job to start…', running: 'Reading the cloud. A scan takes up to 20 minutes; keep this page open.', complete: 'Scan complete.', failed: 'The scan failed.' };
  function liveSection() {
    var clouds = liveClouds();
    var savedCloud = (state.liveScan && state.liveScan.cloud) || (state.liveScan ? 'aws' : null);
    if (savedCloud && clouds.indexOf(savedCloud) < 0) savedCloud = null;
    live.cloud = savedCloud || (clouds.indexOf(live.cloud) >= 0 ? live.cloud : clouds[0]);
    if (!live.cloud) return null;
    var cloud = live.cloud, L = LIVE[cloud];
    var saved = savedCloud && state.liveScan.authorisationId;
    if (live.auth && live.auth.authorisationId !== saved) { live.auth = null; live.scan = null; live.receipt = null; }
    if (saved && !live.auth && !live.loadingAuth) {
      live.loadingAuth = true;
      liveCall('GET', SCAN + '?authorisation=' + encodeURIComponent(saved)).then(function (r) {
        live.loadingAuth = false;
        if (r.status === 200 && r.body.ok) { live.auth = r.body.data; refreshCloudCard(false); }
        else if (r.status === 404) { state.liveScan = null; refreshCloudCard(false); }
      });
    }
    var choose = clouds.length > 1 && !live.auth ? h('div', { class: 'field' }, h('label', { for: 'live-cloud' }, 'Cloud to scan'),
      h('select', { id: 'live-cloud', onchange: function (e) { live.cloud = e.target.value; refreshCloudCard(true); } },
        clouds.map(function (c) { return h('option', { value: c, selected: c === cloud }, CLOUDS[c]); }))) : null;
    return h('section', { class: 'live-scan', 'aria-labelledby': 'live-h' },
      h('h3', { id: 'live-h', tabindex: '-1' }, 'Live scan of ' + CLOUDS[cloud] + ' by LTM (optional)'),
      choose,
      h('p', { class: 'small' }, L.intro),
      h('details', null, h('summary', null, 'Data handling statement for the client'),
        h('ul', { class: 'small' },
          h('li', null, 'What LTM reads: ' + L.reads),
          h('li', null, 'Where: LTM\'s scan job runs in AWS Mumbai (ap-south-1), India, and reads the configuration there, in memory, for the duration of the scan.'),
          h('li', null, 'What LTM keeps, in AWS Mumbai: the authorisation (your authoriser\'s name and role, the date, the signed form\'s reference and digest, the hashed scope) and a record of each scan (who ran it and when, the checks run, how each call ended, the outcome counts, when access ended) for 24 months; the scan job\'s logs, which hold no identifiers, for one year; and the signed result until the consultant collects it, for at most 24 hours. Deleted items remain in encrypted database backups for up to 7 days. No credential is stored.'),
          h('li', null, 'Your control: ' + L.control),
          h('li', null, 'Not offered for: government entities and critical national infrastructure in Saudi Arabia, the UAE or Qatar; financial institutions regulated there; or any client whose contracts or regulator restrict processing outside its country, including any entity in the scanned scope. These clients use the collector script and review its file before sending it.'))),
      live.auth ? liveAuthorised() : liveAuthoriseForm(),
      h('div', { id: 'live-errors' }),
      h('p', { id: 'live-status', class: 'small', role: 'status' }, live.scan ? (STATUS_TEXT[live.scan.status] || '') + (live.scan.reason ? ' ' + live.scan.reason : '') : ''),
      live.receipt ? liveDone() : null);
  }
  function liveAuthoriseForm() {
    var today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    var field = function (id, label, input) { return h('div', { class: 'field' }, h('label', { for: id }, label), input); };
    var form = h('form', { id: 'live-authorise', novalidate: true },
      h('p', { class: 'small' }, 'Step 1. Record the client\'s authorisation. It is valid for ' + live.config.authorisationDays + ' days from the date the client gave it, for this ' + LIVE[live.cloud].scope + ' only, and allows ' + live.config.maxScansPerAuthorisation + ' scans.'),
      live.cloud === 'aws' ? field('live-account', 'AWS account id the client authorised (12 digits)', h('input', { type: 'text', id: 'live-account', inputmode: 'numeric', autocomplete: 'off', maxlength: '12', pattern: '[0-9]{12}' }))
      : live.cloud === 'azure' ? field('live-tenant', 'Microsoft Entra tenant id the client authorised', h('input', { type: 'text', id: 'live-tenant', autocomplete: 'off', maxlength: '36', placeholder: '00000000-0000-0000-0000-000000000000' }))
      : field('live-organization', 'Google Cloud organisation id the client authorised (digits)', h('input', { type: 'text', id: 'live-organization', inputmode: 'numeric', autocomplete: 'off', maxlength: '20' })),
      field('live-auth-name', 'Client authoriser\'s name', h('input', { type: 'text', id: 'live-auth-name', autocomplete: 'off', maxlength: '100' })),
      field('live-auth-role', 'Client authoriser\'s role', h('input', { type: 'text', id: 'live-auth-role', autocomplete: 'off', maxlength: '100' })),
      field('live-auth-date', 'Date the client authorised the scan', h('input', { type: 'date', id: 'live-auth-date', value: today })),
      h('label', { class: 'small' }, h('input', { type: 'checkbox', id: 'live-billing' }), ' Include the billing checks (the client grants the optional billing permissions too)'),
      h('label', { class: 'small' }, h('input', { type: 'checkbox', id: 'live-confirm-permissions' }), ' The client has seen the read-only permissions the setup ' + (live.cloud === 'aws' ? 'file' : 'script') + ' grants'),
      h('label', { class: 'small' }, h('input', { type: 'checkbox', id: 'live-confirm-data' }), ' The client has seen the data handling statement'),
      live.cloud !== 'aws' ? h('label', { class: 'small' }, h('input', { type: 'checkbox', id: 'live-confirm-scope' }), ' The authoriser can authorise access to every ' + (live.cloud === 'azure' ? 'subscription in the tenant' : 'folder and project in the organisation') + ', and none belongs to an entity live scans are not offered for') : null,
      field('live-form-ref', 'Reference of the signed Live scan authorisation form', h('input', { type: 'text', id: 'live-form-ref', autocomplete: 'off', maxlength: '64', placeholder: 'LTM-WAIQ-AUTH-0001' })),
      field('live-form-file', 'The signed form (it stays on this device: only its SHA-256 digest is sent)', h('input', { type: 'file', id: 'live-form-file', onchange: async function (e) {
        var f = e.target.files && e.target.files[0];
        if (f) document.getElementById('live-form-sha').value = await sha256Hex(f);
      } })),
      field('live-form-sha', 'SHA-256 of the signed form', h('input', { type: 'text', id: 'live-form-sha', autocomplete: 'off', maxlength: '64', spellcheck: 'false' })),
      field('live-restricted', 'Is the client, or any entity whose accounts are in this scope, a government entity or critical national infrastructure operator in Saudi Arabia, the UAE or Qatar, a financial institution regulated there, or under a contract or regulator that restricts processing of its configuration data outside its country?',
        h('select', { id: 'live-restricted' },
          h('option', { value: '' }, 'Choose'),
          h('option', { value: 'no' }, 'No'),
          h('option', { value: 'yes', selected: maybeRestricted() }, 'Yes' + (maybeRestricted() ? ' (suggested by the markets and industry recorded)' : '')),
          h('option', { value: 'unknown' }, 'Not known'))),
      field('live-clearance', 'Only if yes or not known: reference of the clearance from counsel or the regulator', h('input', { type: 'text', id: 'live-clearance', autocomplete: 'off', maxlength: '64' })),
      h('button', { type: 'submit', class: 'btn small' }, 'Record authorisation'));
    form.onsubmit = async function (e) {
      e.preventDefault();
      var v = function (id) { return document.getElementById(id); };
      var cloud = live.cloud;
      var scope = cloud === 'aws' ? { accountId: v('live-account').value.replace(/\s/g, '') }
        : cloud === 'azure' ? { tenantId: v('live-tenant').value.trim() } : { organizationId: v('live-organization').value.replace(/\s/g, '') };
      var r = await liveCall('POST', SCAN, Object.assign({
        action: 'authorise', cloud: cloud, engagementKey: engagementKey(),
        authoriser: { name: v('live-auth-name').value, role: v('live-auth-role').value }, authorisedOn: v('live-auth-date').value,
        billing: v('live-billing').checked,
        confirmations: { permissions: v('live-confirm-permissions').checked, dataHandling: v('live-confirm-data').checked, scope: cloud === 'aws' ? undefined : v('live-confirm-scope').checked },
        signedForm: { reference: v('live-form-ref').value.trim(), sha256: v('live-form-sha').value.trim() },
        restricted: v('live-restricted').value || undefined, clearanceReference: v('live-clearance').value.trim() || undefined
      }, scope));
      if (r.status !== 200 || !r.body.ok) return liveErrors(r.body.error === 'restricted_client' ? 'Live scans are not offered for this client' : 'The authorisation was not recorded', r.body.details || [r.body.message || 'Check your connection and try again.']);
      live.auth = r.body.data;
      state.liveScan = { cloud: cloud, authorisationId: r.body.data.authorisationId };
      refreshCloudCard(true);
      announce('Authorisation recorded. Download the setup ' + (cloud === 'aws' ? 'file' : 'script') + ' for the client. Save the assessment to keep the authorisation with it.');
    };
    return form;
  }
  function liveAuthorised() {
    if (live.cloud !== 'aws') return liveAuthorisedFederated();
    var a = live.auth;
    var role = h('input', { type: 'text', id: 'live-role-arn', autocomplete: 'off', placeholder: 'arn:aws:iam::123456789012:role/' + a.roleName, value: live.roleArn || '' });
    var region = h('input', { type: 'text', id: 'live-region', autocomplete: 'off', placeholder: 'us-east-1', value: live.region || '' });
    var running = live.scan && (live.scan.status === 'queued' || live.scan.status === 'running');
    return h('div', null,
      h('p', { class: 'small' }, 'Authorisation recorded: valid to ' + a.validUntil.slice(0, 10) + ', ' + a.scansUsed + ' of ' + a.scansAllowed + ' scans used, billing checks ' + (a.billing ? 'included' : 'not included') + '. ',
        h('button', { type: 'button', class: 'btn small', onclick: function () { state.liveScan = null; live.auth = null; live.scan = null; live.receipt = null; refreshCloudCard(true); } }, 'Record another authorisation')),
      a.validUntil < new Date().toISOString() ? h('p', { class: 'small', role: 'note' }, LIVE[live.cloud].expired) : null,
      h('p', { class: 'small' }, 'Step 2. The client creates the read-only role. ',
        h('button', { type: 'button', class: 'btn small', onclick: function () { saveJson('ltm-waiq-setup-' + a.roleName + '.json', a.template); } }, 'Download setup file')),
      h('ol', { class: 'small' },
        h('li', null, 'In the authorised account, the client creates a CloudFormation stack from the setup file. It creates one IAM role, ' + a.roleName + ', so CloudFormation asks them to acknowledge that it creates IAM resources with custom names.'),
        h('li', null, 'When the stack is complete, the client sends you its RoleArn output.')),
      h('details', null, h('summary', null, 'Teardown, for the client'), h('ol', { class: 'small' }, a.teardown.map(function (s) { return h('li', null, s); }))),
      h('p', { class: 'small' }, 'Step 3. Run the scan.'),
      h('div', { class: 'field' }, h('label', { for: 'live-role-arn' }, 'Role ARN from the stack\'s outputs'), role),
      h('div', { class: 'field' }, h('label', { for: 'live-region' }, 'Home Region of the account (optional; default us-east-1)'), region),
      h('button', { type: 'button', class: 'btn small', id: 'live-run', disabled: running || a.scansUsed >= a.scansAllowed, onclick: function () { live.roleArn = role.value.trim(); live.region = region.value.trim(); runScan({ roleArn: live.roleArn, homeRegion: live.region }); } }, running ? 'Scan running…' : 'Run scan'));
  }
  /** Azure and Google Cloud: the setup script, then the ids it printed. */
  function liveAuthorisedFederated() {
    var a = live.auth, cloud = live.cloud, azure = cloud === 'azure';
    var input = function (id, label, placeholder, max) {
      var el = h('input', { type: 'text', id: id, autocomplete: 'off', maxlength: String(max), placeholder: placeholder, value: live.ids[id] || '' });
      return { el: el, field: h('div', { class: 'field' }, h('label', { for: id }, label), el) };
    };
    var fields = azure
      ? [input('live-tenant-id', 'Tenant id the setup script printed', '00000000-0000-0000-0000-000000000000', 36), input('live-client-id', 'App (client) id the setup script printed', '00000000-0000-0000-0000-000000000000', 36)]
      : [input('live-org-id', 'Organisation id', '123456789012', 20), input('live-project-number', 'Project number the setup script printed', '123456789012', 20),
         input('live-service-account', 'Service account the setup script printed', a.identityName + '@<project-id>.iam.gserviceaccount.com', 100)];
    var running = live.scan && (live.scan.status === 'queued' || live.scan.status === 'running');
    var shell = azure ? 'Azure Cloud Shell (Bash)' : 'Cloud Shell';
    return h('div', null,
      h('p', { class: 'small' }, 'Authorisation recorded: valid to ' + a.validUntil.slice(0, 10) + ', ' + a.scansUsed + ' of ' + a.scansAllowed + ' scans used, billing checks ' + (a.billing ? 'included' : 'not included') + '. ',
        h('button', { type: 'button', class: 'btn small', onclick: function () { state.liveScan = null; live.auth = null; live.scan = null; live.receipt = null; refreshCloudCard(true); } }, 'Record another authorisation')),
      a.validUntil < new Date().toISOString() ? h('p', { class: 'small', role: 'note' }, LIVE[live.cloud].expired) : null,
      h('p', { class: 'small' }, 'Step 2. The client creates the read-only identity. ',
        h('button', { type: 'button', class: 'btn small', onclick: function () { saveText('ltm-waiq-setup-' + a.identityName + '.sh', a.setupScript, 'text/x-shellscript'); } }, 'Download setup script'), ' ',
        h('button', { type: 'button', class: 'btn small', onclick: function () { saveText('ltm-waiq-teardown-' + a.identityName + '.sh', a.teardownScript, 'text/x-shellscript'); } }, 'Download teardown script')),
      h('ol', { class: 'small' },
        azure
          ? h('li', null, 'The client reads the script, then runs it in ' + shell + ' as a Global Administrator with elevated access: bash ltm-waiq-setup-' + a.identityName + '.sh. It creates the app registration ' + a.identityName + ' with no secret, assigns it the read-only role at the tenant root management group, asks for admin consent for Microsoft Graph Policy.Read.All, and ends by printing the command that removes the elevated access.')
          : h('li', null, 'The client reads the script, then runs it in ' + shell + ' with ORGANIZATION_ID and PROJECT_ID set: ORGANIZATION_ID=… PROJECT_ID=… bash ltm-waiq-setup-' + a.identityName + '.sh. It creates the workload identity pool ' + a.poolId + ' and the service account ' + a.identityName + ' with no key, and grants it viewer roles on the organisation until the authorisation ends.'),
        h('li', null, 'The script prints the ids to send you.' + (azure ? ' Run the scan 10 minutes after the script finishes: Azure can take that long to apply a role assignment. The scan also waits up to 10 more minutes for it.' : ''))),
      h('details', null, h('summary', null, 'Teardown, for the client'), h('ol', { class: 'small' }, a.teardown.map(function (s) { return h('li', null, s); }))),
      h('p', { class: 'small' }, 'Step 3. Run the scan.'),
      fields.map(function (f) { return f.field; }),
      h('button', { type: 'button', class: 'btn small', id: 'live-run', disabled: running || a.scansUsed >= a.scansAllowed, onclick: function () {
        fields.forEach(function (f) { live.ids[f.el.id] = f.el.value.trim(); });
        var ids = live.ids;
        runScan(azure ? { tenantId: ids['live-tenant-id'], clientId: ids['live-client-id'] }
          : { organizationId: ids['live-org-id'], projectNumber: ids['live-project-number'], serviceAccount: ids['live-service-account'] });
      } }, running ? 'Scan running…' : 'Run scan'));
  }
  async function runScan(ids) {
    liveErrors('', []);
    var r = await liveCall('POST', SCAN, Object.assign({ action: 'start', cloud: live.cloud, authorisationId: live.auth.authorisationId, engagementKey: engagementKey() }, ids));
    if (r.status !== 200 || !r.body.ok) return liveErrors('The scan was not started', [r.body.message || 'Check your connection and try again.']);
    live.scan = { scanId: r.body.data.scanId, status: 'queued' };
    live.receipt = null;
    live.auth.scansUsed++;
    live.polls = 0;
    refreshCloudCard(true);
    announce('Scan started. ' + STATUS_TEXT.queued);
    setTimeout(pollScan, POLL_MS);
  }
  async function pollScan() {
    if (!live.scan) return;
    var id = live.scan.scanId;
    var r = await liveCall('GET', SCAN + '?scan=' + encodeURIComponent(id));
    if (!live.scan || live.scan.scanId !== id) return;
    if (r.status === 200 && r.body.ok) {
      var was = live.scan.status;
      live.scan = r.body.data.scan;
      if (live.scan.status === 'complete' || live.scan.status === 'failed') return finishScan(r.body.data);
      if (live.scan.status !== was) liveStatus(STATUS_TEXT[live.scan.status] || '');
    }
    if (++live.polls >= MAX_POLLS) return liveStatus('The scan has not finished after an hour. Check again later from this page.');
    setTimeout(pollScan, POLL_MS);
  }
  async function finishScan(data) {
    live.receipt = data.receipt || null;
    if (live.scan.status === 'complete' && data.bundle) {
      state.bundles = state.bundles || {};
      state.bundles[data.bundle.cloud] = data.bundle;
      state.cloud = null;
      // The page has the bundle: the server deletes its copy.
      await liveCall('POST', SCAN, { action: 'collected', scanId: live.scan.scanId });
      live.scan.bundleHeld = false;
    }
    // A scan ends while the consultant may be answering questions: redraw only the cloud data card, and move focus only
    // if it was in the card.
    refreshCloudCard(false);
    announce(live.scan.status === 'complete' ? (data.bundle ? 'Scan complete. The signed cloud data for ' + CLOUDS[data.bundle.cloud] + ' is loaded; score the assessment to see it beside the questions.' : 'Scan complete, but its result is no longer held. Run the scan again.') : 'The scan failed. ' + (live.scan.reason || ''));
  }
  function liveDone() {
    var r = live.receipt;
    var ended = r.accessEnded && r.accessEnded.teardownReportedByClientAt;
    return h('div', null,
      h('p', { class: 'small' }, 'Scan ' + r.scan.scanId.slice(0, 8) + (r.scan.status === 'complete' ? ': ' + (r.outcome.counts ? r.outcome.counts.collected + ' checks collected, ' + r.outcome.counts['not-permitted'] + ' not permitted' : '') + '; access ' + (r.access.expiresAt ? 'can last until ' + r.access.expiresAt.replace('T', ' ').replace('Z', ' UTC') + (r.access.expiryBasis ? ' (' + r.access.expiryBasis + ')' : '') : 'was not granted') + '.' : '. ' + (r.scan.reason || '')),
        ' ', h('button', { type: 'button', class: 'btn small', onclick: function () { saveJson('ltm-waiq-scan-receipt-' + r.scan.scanId.slice(0, 8) + '.json', r); } }, 'Download scan receipt')),
      ended ? h('p', { class: 'small' }, 'The client reported that the teardown was done (' + ended.slice(0, 10) + '); LTM has not verified it.')
        : h('p', { class: 'small' }, 'Once the client has ' + LIVE[live.cloud].teardownDone + ': ', h('button', { type: 'button', class: 'btn small', onclick: async function () {
          var res = await liveCall('POST', SCAN, { action: 'teardown', scanId: r.scan.scanId, confirmed: true });
          if (res.status === 200 && res.body.ok) { r.accessEnded.teardownReportedByClientAt = res.body.data.teardownReportedByClientAt; refreshCloudCard(true); announce('Teardown recorded as reported by the client.'); }
          else liveErrors('Teardown was not recorded', [res.body.message || 'Check your connection and try again.']);
        } }, live.cloud === 'aws' ? 'Record that the client deleted the stack' : 'Record that the client ran the teardown')));
  }

  function cloudDataResult(r) {
    var cd = r.cloudData;
    if (!cd) return null;
    var multi = r.clouds.length > 1;
    return h('section', { class: 'card', 'aria-labelledby': 'cloud-result-h' },
      h('h2', { id: 'cloud-result-h' }, 'Cloud data (consultant only)'),
      h('ul', { class: 'small plain' }, cd.bundles.map(function (b) {
        var by = b.collectedBy === 'connector' ? ' by LTM\'s connector, signature verified (scan ' + String(b.scanId || '').slice(0, 8) + ')' : ' by the client, with LTM\'s script';
        return h('li', null, CLOUDS[b.cloud] + ': collected ' + b.collectedAt.slice(0, 10) + by + ' (' + b.ageDays + ' days before the assessment)' + (b.stale ? ', too old to use' : '') + '; permissions ' + b.permissions.base + '.');
      })),
      cd.notes.length ? h('ul', { class: 'notices plain' }, cd.notes.map(function (n) { return h('li', { class: 'notice' }, n); })) : null,
      h('h3', null, 'Answers above what the cloud data allows (' + cd.disagreements.length + ')'),
      cd.disagreements.length ? h('ul', { class: 'small' }, cd.disagreements.map(function (d) { return h('li', null, controlName(d.control) + (multi ? ' (' + CLOUDS[d.cloud] + ')' : '') + ': ' + d.text); }))
        : h('p', { class: 'small' }, 'None. Scores keep the stated answers either way; resolve any listed here before issuing the report.'),
      cd.overrides.length ? [h('h3', null, 'Answers different from a level the cloud data fixes (' + cd.overrides.length + ')'),
        h('ul', { class: 'small' }, cd.overrides.map(function (o) { return h('li', null, controlName(o.control) + (multi ? ' (' + CLOUDS[o.cloud] + ')' : '') + ': proposed level ' + o.proposed + ', answered ' + o.answer + '. ' + (o.reason ? 'Reason: ' + o.reason : 'No reason given yet.')); }))] : null,
      h('details', null, h('summary', null, 'Every check (' + cd.signals.length + ')'),
        h('table', { class: 'data' }, h('thead', null, h('tr', null, ['Control', 'Check', 'Result', 'Allows'].map(function (t) { return h('th', { scope: 'col' }, t); }))),
          h('tbody', null, cd.signals.map(function (x) {
            var st = { collected: 'Read', partial: 'Read in part', 'not-permitted': 'Not permitted', 'not-enabled': 'Not enabled', error: 'Could not read' }[x.status];
            return h('tr', null, h('td', null, controlName(x.control) + (multi ? ' (' + CLOUDS[x.cloud] + ')' : '')), h('td', null, x.rule + (x.verified ? '' : ' (not yet verified)')),
              h('td', null, st + (x.text ? ': ' + x.text : '') + (x.reason ? ' ' + x.reason : '')), h('td', null, x.min === null ? '—' : x.min === x.max ? 'Level ' + x.min : 'Levels ' + x.min + ' to ' + x.max));
          })))));
  }
  function core(q, a) {
    var v = a.value;
    var x = { value: q.type === 'rating' && /^[0-4]$/.test(String(v)) ? Number(v) : v };
    var text = function (s) { return typeof s === 'string' && s.trim() ? s.trim() : null; };
    if (text(a.rationale)) x.rationale = text(a.rationale);
    if (v !== 'unknown' && v !== 'na') {
      if (a.evidence === 'document') { x.evidence = 'document'; if (text(a.document)) x.document = text(a.document); }
      else if (a.evidence === 'automated') x.evidence = 'automated';
    }
    return x;
  }

  /* --------------------------------- top bar -------------------------------- */

  function renderTopbar() {
    clear(actions);
    if (!state) return;
    actions.appendChild(h('button', { type: 'button', class: 'btn small', onclick: saveFile }, 'Save to file'));
    actions.appendChild(h('button', { type: 'button', class: 'btn small', onclick: function () { if (confirm('Start a new assessment? Unsaved answers will be lost.')) { state = null; render('setup-h'); } } }, 'New assessment'));
  }

  /* ---------------------------------- set-up -------------------------------- */

  function renderSetup() {
    var form = h('form', { class: 'setup-grid', novalidate: true, onsubmit: function (e) { e.preventDefault(); start(form); } });
    var radios = function (name, map, checked) {
      return h('div', { class: 'choice-row' }, Object.keys(map).map(function (k) {
        return h('label', null, h('input', { type: 'radio', name: name, value: k, checked: k === checked }), typeof map[k] === 'string' ? map[k] : map[k].label);
      }));
    };
    /** An overlay's own set-up answers (W5, W7 U2): asked only for its industry, never scored. */
    var overlaySetup = function (o) {
      var name = function (q) { return 'ov-' + o.industry + '-' + q.id; };
      return h('fieldset', { id: o.industry + '-setup', 'data-overlay': o.industry, hidden: true }, h('legend', null, o.name),
        h('p', { class: 'hint small' }, o.setup.intro),
        o.setup.questions.map(function (q) {
          if (q.kind === 'multiple') {
            // W5d X16: a per-market option carries its market, so the list follows the markets ticked.
            return h('div', null, h('p', { class: 'small' }, q.label), q.hint ? h('p', { class: 'hint small' }, q.hint) : null,
              h('div', { class: 'choice-row', id: q.perMarket ? o.industry + '-' + q.id : null }, q.options.map(function (x) {
                return h('label', { 'data-market': q.perMarket ? (x.market || '') : '' }, h('input', { type: 'checkbox', name: name(q), value: x.id }), x.label);
              })));
          }
          return h('div', { 'data-market': q.market || '' }, h('p', { class: 'small' }, q.label), q.hint ? h('p', { class: 'hint small' }, q.hint) : null,
            h('div', { class: 'choice-row' }, [{ id: '', label: 'Not answered' }].concat(q.options).map(function (x) {
              return h('label', null, h('input', { type: 'radio', name: name(q), value: x.id, checked: x.id === '' }), x.label);
            })));
        }));
    };
    var checks = function (name, map) {
      return h('div', { class: 'choice-row' }, Object.keys(map).map(function (k) { return h('label', null, h('input', { type: 'checkbox', name: name, value: k }), map[k]); }));
    };
    var shares = h('div', { class: 'shares' }, Object.keys(CLOUDS).map(function (c) {
      return h('div', null, h('label', { for: 'share-' + c, class: 'small' }, CLOUDS[c] + ': share of cloud spend over the last 12 months, from invoices (%)'), h('input', { type: 'number', id: 'share-' + c, name: 'share-' + c, min: '0', max: '100', step: '1', inputmode: 'numeric' }));
    }));
    append(form, [
      h('div', { class: 'field' }, h('label', { for: 'client' }, 'Client organisation'), h('p', { class: 'hint' }, 'Kept in the saved file, and sent only to name the report; never used for scoring.'), h('input', { type: 'text', id: 'client', name: 'client', autocomplete: 'off', maxlength: '120' })),
      h('div', { class: 'field' }, h('label', { for: 'preparedBy' }, 'Prepared by (LTM)'), h('p', { class: 'hint' }, 'The consultant\'s name, for the report cover. Kept in the saved file. The client edition needs a preparer and a reviewer.'), h('input', { type: 'text', id: 'preparedBy', name: 'preparedBy', autocomplete: 'name', maxlength: '120' })),
      h('div', { class: 'field' }, h('label', { for: 'reviewedBy' }, 'Reviewed by (LTM)'), h('p', { class: 'hint' }, 'The LTM reviewer\'s name and practice.'), h('input', { type: 'text', id: 'reviewedBy', name: 'reviewedBy', autocomplete: 'off', maxlength: '120' })),
      h('div', { class: 'field' }, h('label', { for: 'logo' }, 'Client logo (optional)'), h('p', { class: 'hint' }, 'PNG or JPEG up to 100 KB, for the report cover.'), h('input', { type: 'file', id: 'logo', name: 'logo', accept: 'image/png,image/jpeg' })),
      h('fieldset', null, h('legend', null, 'Mode'), radios('mode', MODES, 'workshop'),
        h('p', { class: 'hint small' }, MODES.executive.label + ': ' + MODES.executive.text + ' ' + MODES.workshop.label + ': ' + MODES.workshop.text)),
      h('fieldset', null, h('legend', null, 'Scope'), radios('scope', SCOPES, 'estate')),
      h('fieldset', null, h('legend', null, 'Clouds in scope'), checks('clouds', CLOUDS),
        h('details', null, h('summary', null, 'Optional: share of cloud spend for each cloud'),
          h('p', { class: 'hint small' }, 'Leave blank to weight clouds equally. Shares for the clouds in scope must add up to 100.'), shares)),
      h('fieldset', null, h('legend', null, schema.aiProfile.question),
        h('div', { class: 'choice-row' }, schema.aiProfile.options.concat([{ id: 'unknown', label: 'Not known', effect: schema.aiProfile.unknownEffect }]).map(function (o) {
          return h('label', { title: o.effect }, h('input', { type: 'radio', name: 'aiUse', value: o.id, checked: o.id === 'production' }), o.label);
        }))),
      h('div', { class: 'field' }, h('label', { for: 'industry' }, 'Industry'),
        h('p', { class: 'hint' }, overlayHint()),
        h('select', { id: 'industry', name: 'industry', onchange: function (e) {
          Array.prototype.forEach.call(form.querySelectorAll('fieldset[data-overlay]'), function (f) { f.hidden = f.getAttribute('data-overlay') !== e.target.value; });
        } },
          h('option', { value: '' }, 'Not recorded'), Object.keys(INDUSTRY).map(function (k) { return h('option', { value: k }, INDUSTRY[k]); }))),
      h('fieldset', { onchange: function () { syncOverlayMarkets(form); } }, h('legend', null, 'Markets'), checks('regions', REGION)),
      (schema.overlays || []).map(overlaySetup),
      h('div', { id: 'setup-errors' }),
      h('div', { class: 'actions' },
        h('button', { type: 'submit', class: 'btn primary' }, 'Start assessment'),
        h('label', { class: 'btn', for: 'load-file' }, 'Load from file'),
        h('input', { type: 'file', id: 'load-file', accept: 'application/json,.json', class: 'visually-hidden', onchange: loadFile }))
    ]);
    syncOverlayMarkets(form);
    append(app, [
      h('h1', { id: 'setup-h', tabindex: '-1' }, 'Well-Architected IQ'),
      h('p', { class: 'muted' }, 'Cloud posture review across AWS, Microsoft Azure, Google Cloud and Oracle Cloud: eight pillars, scored 0 to 4 with a separate confidence rating. Catalogue ' + schema.catalogueVersion + ' (' + schema.catalogueStatus + ').'),
      form
    ]);
  }

  function start(form) {
    var fd = new FormData(form);
    var errors = [];
    var clouds = fd.getAll('clouds');
    if (!clouds.length) errors.push('Choose at least one cloud.');
    var shares = null;
    var given = clouds.map(function (c) { return fd.get('share-' + c); }).filter(function (v) { return v !== '' && v !== null; });
    if (given.length) {
      if (given.length !== clouds.length) errors.push('Give a share for every cloud in scope, or leave them all blank.');
      else {
        shares = {};
        var total = 0;
        clouds.forEach(function (c) { var n = Number(fd.get('share-' + c)); shares[c] = n / 100; total += n; });
        if (clouds.some(function (c) { return !(shares[c] > 0); })) errors.push('Each share must be above 0.');
        if (Math.abs(total - 100) > 0.1) errors.push('Shares must add up to 100 (they add up to ' + total + ').');
      }
    }
    var logoFile = fd.get('logo');
    if (logoFile && logoFile.size && (logoFile.size > LOGO_BYTES || !/^image\/(png|jpeg)$/.test(logoFile.type))) errors.push('The logo must be a PNG or JPEG image up to 100 KB.');
    var box = document.getElementById('setup-errors');
    clear(box);
    if (errors.length) { box.appendChild(errorList('Check the set-up', errors)); box.querySelector('.errors').focus(); return; }
    if (logoFile && logoFile.size) { var lr = new FileReader(); lr.onload = function () { if (state) state.logo = String(lr.result); }; lr.readAsDataURL(logoFile); }
    state = {
      client: String(fd.get('client') || '').trim(),
      preparedBy: String(fd.get('preparedBy') || '').trim(),
      reviewedBy: String(fd.get('reviewedBy') || '').trim(),
      logo: null,
      setup: overlayAnswers(fd, { mode: fd.get('mode'), scope: fd.get('scope'), clouds: clouds, aiUse: fd.get('aiUse'), cloudShares: shares, industry: fd.get('industry') || null, regions: fd.getAll('regions') }),
      answers: {}, step: null, result: null, view: 'consultant', errors: null
    };
    state.step = pillarsAsked()[0].id;
    render('step-h');
    announce('Assessment started: ' + asked().length + ' questions.');
  }

  /** Which overlays apply where, for the industry hint (W7 U2). */
  function overlayHint() {
    var SHORT = { eu: 'the EU', uk: 'the UK', us: 'the US', sa: 'Saudi Arabia', ae: 'the UAE', qa: 'Qatar' };
    var parts = (schema.overlays || []).map(function (o) {
      var r = o.assessedRegions.map(function (m) { return SHORT[m] || m; });
      var where = r.length > 1 ? r.slice(0, -1).join(', ') + ' and ' + r[r.length - 1] : r.join('');
      return o.name + ' applies an overlay in ' + where + ' (' + o.status + ').';
    });
    return parts.concat(['Other industries are recorded only.']).join(' ');
  }

  /** The chosen industry's overlay answers from the form, under its id; empty answers are left out (the server applies every regime and says so). */
  function overlayAnswers(fd, setup) {
    var o = (schema.overlays || []).filter(function (x) { return x.industry === setup.industry; })[0];
    if (!o) return setup;
    var b = {};
    o.setup.questions.forEach(function (q) {
      var n = 'ov-' + o.industry + '-' + q.id;
      if (q.kind === 'multiple') {
        var v = fd.getAll(n);
        if (q.perMarket && v.indexOf('unknown') >= 0) v = ['unknown'];
        if (v.length) b[q.id] = v;
      } else if (fd.get(n)) b[q.id] = fd.get(n);
    });
    setup[o.industry] = b;
    return setup;
  }

  /** Shows an overlay's per-market options and questions for the ticked markets only; a hidden answer is cleared (W5d X16). */
  function syncOverlayMarkets(form) {
    var ticked = Array.prototype.map.call(form.querySelectorAll('input[name="regions"]:checked'), function (x) { return x.value; });
    Array.prototype.forEach.call(form.querySelectorAll('fieldset[data-overlay] [data-market]'), function (el) {
      var m = el.getAttribute('data-market');
      var show = !m || m === 'all' || ticked.indexOf(m) >= 0;
      el.hidden = !show;
      el.style.display = show ? '' : 'none';
      if (!show) Array.prototype.forEach.call(el.querySelectorAll('input'), function (i) { if (i.type === 'checkbox') i.checked = false; else i.checked = i.value === ''; });
    });
  }

  function errorList(title, items) {
    return h('div', { class: 'errors', role: 'alert', tabindex: '-1' }, h('strong', null, title), h('ul', null, items.map(function (e) { return h('li', null, e); })));
  }

  /* -------------------------------- questions ------------------------------- */

  function renderQuestions() {
    var pillars = pillarsAsked();
    var nav = h('nav', { class: 'steps', 'aria-label': 'Pillars' }, h('ol', { class: 'plain' }, pillars.map(function (p) {
      var qs = questionsOf(p.id);
      var done = qs.filter(answered).length;
      return h('li', null, h('button', { type: 'button', 'aria-current': p.id === state.step ? 'step' : null, onclick: function () { state.step = p.id; render('step-h'); } },
        h('span', null, p.name), h('span', { class: 'count' }, done + '/' + qs.length)));
    }).concat([h('li', null, h('button', { type: 'button', onclick: score }, h('span', null, 'Score assessment'), h('span', { class: 'count' }, asked().filter(answered).length + '/' + asked().length)))])));
    var p = schema.pillars.filter(function (x) { return x.id === state.step; })[0];
    var idx = pillars.indexOf(p);
    var body = h('div', null,
      h('div', { class: 'step-head' },
        h('h1', { id: 'step-h', tabindex: '-1' }, (state.client ? state.client + ': ' : '') + p.name),
        h('p', { class: 'muted' }, p.cioQuestion),
        h('p', { class: 'small muted' }, MODES[state.setup.mode].label + ' mode · ' + SCOPES[state.setup.scope] + ' · ' + state.setup.clouds.map(function (c) { return CLOUDS[c]; }).join(', '))),
      h('p', { class: 'option-rule' }, schema.optionRule + ' A question left unanswered scores level 0 and is listed to complete; the client view stays closed until every question is answered.'),
      state.errors ? errorList('The server could not score these answers', state.errors) : null,
      idx === 0 ? cloudDataCard() : null,
      questionsOf(p.id).map(questionCard),
      h('div', { class: 'nav-row' },
        idx > 0 ? h('button', { type: 'button', class: 'btn', onclick: function () { state.step = pillars[idx - 1].id; render('step-h'); } }, 'Previous pillar') : h('span'),
        idx < pillars.length - 1
          ? h('button', { type: 'button', class: 'btn primary', onclick: function () { state.step = pillars[idx + 1].id; render('step-h'); } }, 'Next pillar')
          : h('button', { type: 'button', class: 'btn primary', onclick: score }, 'Score assessment')));
    append(app, h('div', { class: 'layout' }, nav, body));
  }

  /** forCloud: the choices for one cloud of several. Some questions allow Not applicable there only (naPerCloudOnly). */
  function choices(q, forCloud) {
    var list = q.type === 'objective'
      ? q.options.map(function (o, i) { return { value: o.id, mark: String(i), label: o.label }; })
      : q.levels.map(function (l, i) { return { value: String(i), mark: String(i), label: 'Level ' + i + ': ' + l }; });
    list.push({ value: 'unknown', mark: '?', label: 'Unknown', cls: 'unknown' });
    if (q.naHint && (forCloud || !q.naPerCloudOnly)) list.push({ value: 'na', mark: '–', label: 'Not applicable', note: 'Only when: ' + q.naHint, cls: 'unknown' });
    return list;
  }

  function questionCard(qid) {
    var q = Q[qid];
    var c = C[q.control];
    var a = state.answers[qid] || (state.answers[qid] = {});
    var card = h('section', { class: 'question' + (answered(qid) ? ' q-answered' : ''), id: 'card-' + qid, 'aria-labelledby': 'title-' + qid });
    var refresh = function (focus) { var fresh = questionCard(qid); card.replaceWith(fresh); var el = focus && document.getElementById(focus); if (el) el.focus(); updateNav(); };
    var value = a.value === undefined ? '' : String(a.value);
    var needsRationale = q.type === 'rating' || value === 'na';
    append(card, [
      h('div', { class: 'q-meta' }, h('span', { class: 'q-id' }, q.control), h('span', { class: 'q-cap' }, c.area)),
      h('h3', { id: 'title-' + qid }, c.title),
      h('p', { class: 'q-question' }, q.text),
      q.help ? h('p', { class: 'hint' }, q.help) : null,
      q.naPerCloudOnly && state.setup.clouds.length > 1 ? h('p', { class: 'hint small' }, 'Not applicable can be given for one cloud under "Different answer for one cloud": ' + q.naHint + '.') : null,
      h('fieldset', null, h('legend', { class: 'visually-hidden' }, 'Answer for ' + q.control),
        h('div', { class: 'options' }, choices(q).map(function (o) {
          var id = 'ans-' + qid + '-' + o.value;
          return h('label', { class: 'option' + (o.cls ? ' ' + o.cls : ''), for: id },
            h('input', { type: 'radio', id: id, name: 'ans-' + qid, value: o.value, checked: value === o.value, onchange: function () { a.value = o.value; refresh(id); } }),
            h('span', { class: 'opt-mark', 'aria-hidden': 'true' }, o.mark),
            h('span', { class: 'opt-text' }, o.label, o.note ? h('span', { class: 'opt-note' }, o.note) : null));
        }))),
      answered(qid) ? h('div', { class: 'answer-extra' },
        h('div', null, h('label', { for: 'why-' + qid }, needsRationale ? 'Rationale (required)' : 'Rationale (optional)'),
          h('textarea', { id: 'why-' + qid, maxlength: '1000', required: needsRationale, oninput: function (e) { a.rationale = e.target.value; } }, a.rationale || '')),
        value !== 'unknown' && value !== 'na' ? h('div', null, h('label', { for: 'ev-' + qid }, 'Evidence'),
          h('select', { id: 'ev-' + qid, onchange: function (e) { a.evidence = e.target.value; refresh('ev-' + qid); } }, Object.keys(EVIDENCE).filter(function (k) {
            // Checked in the cloud only where a verified, current check covers this control; the server checks the level (E8).
            return k !== 'automated' || a.evidence === 'automated' || signalsFor(q.control).some(function (x) { return x.verified && !x.stale; });
          }).map(function (k) {
            return h('option', { value: k, selected: (a.evidence || 'stated') === k }, EVIDENCE[k]);
          }))) : null,
        a.evidence === 'document' && value !== 'unknown' && value !== 'na' ? h('div', null, h('label', { for: 'doc-' + qid }, 'Document reference (required)'),
          h('input', { type: 'text', id: 'doc-' + qid, maxlength: '300', value: a.document || '', oninput: function (e) { a.document = e.target.value; } })) : null
      ) : null,
      cloudBox(qid, a, refresh),
      state.setup.clouds.length > 1 && answered(qid) ? perCloud(q, a, refresh) : null,
      followUpsFor(q).map(function (f) { return followUp(f, a); })
    ]);
    return card;
  }

  function perCloud(q, a, refresh) {
    a.byCloud = a.byCloud || {};
    var opts = choices(q, true);
    var open = Object.keys(a.byCloud).some(function (c) { return a.byCloud[c].value; });
    return h('details', { open: open }, h('summary', null, 'Different answer for one cloud'),
      h('div', { class: 'per-cloud' }, state.setup.clouds.map(function (cl) {
        var ca = a.byCloud[cl] || (a.byCloud[cl] = {});
        var id = 'cloud-' + q.id + '-' + cl;
        var v = ca.value === undefined ? '' : String(ca.value);
        return h('div', null,
          h('div', { class: 'per-cloud-row' }, h('label', { for: id }, CLOUDS[cl]),
            h('select', { id: id, onchange: function (e) { ca.value = e.target.value; refresh(id); } },
              h('option', { value: '' }, 'Same as the main answer'),
              opts.map(function (o) { return h('option', { value: o.value, selected: v === o.value }, o.label); }))),
          v && (q.type === 'rating' || v === 'na') ? h('div', { class: 'per-cloud-row' }, h('label', { for: id + '-why' }, 'Rationale'),
            h('input', { type: 'text', id: id + '-why', maxlength: '1000', value: ca.rationale || '', oninput: function (e) { ca.rationale = e.target.value; } })) : null);
      })));
  }

  function followUp(f, a) {
    a.followUps = a.followUps || {};
    var id = 'fu-' + f.id;
    return h('div', { class: 'follow-up' },
      h('p', null, h('span', { class: 'q-follow' }, 'Follow-up'), ' ', f.askWhen.consultant ? h('span', { class: 'small muted' }, 'Ask if: ' + f.askWhen.consultant) : null),
      h('label', { for: id }, f.text),
      h('select', { id: id, onchange: function (e) { a.followUps[f.id] = e.target.value; } },
        h('option', { value: '' }, 'Not asked'),
        f.options.map(function (o) { return h('option', { value: o.id, selected: a.followUps[f.id] === o.id }, o.label); })),
      h('p', { class: 'small muted' }, 'Adds detail to the finding; does not change the score.'));
  }

  function updateNav() {
    var counts = app.querySelectorAll('.steps .count');
    pillarsAsked().forEach(function (p, i) {
      var qs = questionsOf(p.id);
      if (counts[i]) counts[i].textContent = qs.filter(answered).length + '/' + qs.length;
    });
    var last = counts[counts.length - 1];
    if (last) last.textContent = asked().filter(answered).length + '/' + asked().length;
  }

  /* --------------------------------- scoring -------------------------------- */

  async function call(path, body) {
    busy++;
    try {
      var res = await API.fetch(path, { method: 'POST', body: JSON.stringify(body) });
      var json = await res.json().catch(function () { return {}; });
      return { status: res.status, body: json };
    } finally { busy--; }
  }

  async function score() {
    state.errors = null;
    announce('Scoring the assessment…');
    var res;
    try { res = await call(EVALUATE + (state.view === 'client' ? '?view=client' : ''), request()); }
    catch (e) { res = { status: 0, body: {} }; }
    if (res.status === 200 && res.body.ok) {
      state.result = res.body.data;
      if (state.view !== 'client') state.cloud = res.body.data.cloudData || null;
      state.step = 'result';
      state.blocked = null;
      render('result-h');
      announce('Assessment scored.');
      return;
    }
    // The server refuses the client view while asked questions are blank (calibration K2).
    if (res.status === 409 && state.result) {
      state.view = 'consultant';
      state.blocked = res.body.details || [res.body.message];
      render('result-h');
      announce('Client view not available: ' + state.blocked.join(' '));
      return;
    }
    state.errors = res.body.details || [res.body.message || res.body.error || 'The assessment could not be scored. Check your connection and try again.'];
    if (state.step === 'result') state.step = pillarsAsked()[0].id;
    render('step-h');
    var box = app.querySelector('.errors');
    if (box) box.focus();
  }

  /* --------------------------------- reports -------------------------------- */
  /**
   * Report PDF, backlog CSV and statement of work draft (W4). Assessments are not stored, so the page sends the current
   * answers with the client name and logo; the server scores them again, builds the file and runs the report checks.
   */
  async function download(kind, view, btn) {
    var status = document.getElementById('report-status');
    if (!state.client) { status.textContent = 'Add the client organisation on the set-up page first (start a new assessment or load the file).'; return; }
    var q = new URLSearchParams({ format: kind, view: view });
    btn.disabled = true;
    busy++;
    status.textContent = kind === 'csv' ? 'Preparing the backlog…' : kind === 'sow' ? 'Preparing the statement of work draft…' : 'Preparing the ' + view + ' report…';
    try {
      var body = request();
      body.report = { client: state.client };
      if (state.preparedBy) body.report.preparedBy = state.preparedBy;
      if (state.reviewedBy) body.report.reviewedBy = state.reviewedBy;
      if (state.logo) body.report.clientLogo = state.logo;
      if (view === 'client' && state.pilot) body.report.pilot = true;
      var res = await API.fetch(REPORT + '?' + q.toString(), { method: 'POST', body: JSON.stringify(body) });
      if (res.status !== 200) {
        var err = await res.json().catch(function () { return {}; });
        status.textContent = (err.message || 'The file could not be produced. Please try again.') + (err.details && err.details.length ? ' ' + err.details.join(' ') : '');
        return;
      }
      var name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '');
      var url = URL.createObjectURL(await res.blob());
      var a = h('a', { href: url, download: name ? name[1] : 'well-architected-iq.' + (kind === 'csv' ? 'csv' : 'pdf') });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
      status.textContent = 'Downloaded ' + (name ? name[1] : 'the file') + '.';
    } catch (e) {
      status.textContent = 'The file could not be produced. Please try again.';
    } finally {
      busy--;
      btn.disabled = false;
    }
  }

  /** Kept for this session only (not saved in the file); the client view's downloads use it too. */
  function pilotBox() {
    var box = h('input', { type: 'checkbox', id: 'pilot' });
    box.checked = !!state.pilot;
    box.onchange = function () { state.pilot = box.checked; };
    return h('label', { class: 'small', for: 'pilot' }, box, ' Internal pilot: mark the client edition and backlog "Internal pilot – not for issue". Needed until the client edition is released.');
  }

  /** Preparer and reviewer, editable here for files saved before the set-up asked for them (W4c re-check M3). */
  function namesFields() {
    var field = function (key, label) {
      var input = h('input', { type: 'text', id: 'report-' + key, maxlength: '120', value: state[key] || '' });
      input.onchange = function () { state[key] = input.value.trim(); };
      return h('div', { class: 'field' }, h('label', { for: 'report-' + key, class: 'small' }, label), input);
    };
    return h('div', { class: 'names' }, field('preparedBy', 'Prepared by (LTM)'), field('reviewedBy', 'Reviewed by (LTM)'),
      h('p', { class: 'hint small' }, 'Shown on the report. The client edition is refused until both are given.'));
  }

  function reportsCard(r) {
    var client = r.view === 'client';
    var blocked = !r.readyForClient;
    var btn = function (label, kind, view, id, off) {
      var b = h('button', { type: 'button', class: 'btn', id: id, disabled: off, 'aria-describedby': off ? 'report-blocked' : null }, label);
      b.onclick = function () { download(kind, view, b); };
      return b;
    };
    return h('section', { class: 'card', 'aria-labelledby': 'reports-h' },
      h('h2', { id: 'reports-h' }, 'Reports'),
      h('p', { class: 'small muted' }, (r.mode === 'executive' ? 'Executive mode gives a short brief.' : 'Workshop mode gives the full report.') + ' The server scores the current answers again and checks the report before it is issued.'),
      h('div', { class: 'actions' },
        client ? null : btn('Download report (consultant)', 'pdf', 'consultant', 'dl-consultant', false),
        btn('Download report (client)', 'pdf', 'client', 'dl-client', blocked),
        btn('Download backlog (CSV)', 'csv', client ? 'client' : 'consultant', 'dl-csv', false),
        client ? null : btn('Download SOW draft', 'sow', 'consultant', 'dl-sow', false)),
      blocked ? h('p', { class: 'small', id: 'report-blocked' }, 'The client report needs every asked question answered and a reason for every override.') : null,
      // Until counsel approves the notices and the delivery library is released, a client edition is an internal pilot only (W4c J9).
      client ? null : namesFields(),
      client ? null : pilotBox(),
      h('p', { class: 'small', id: 'report-status', role: 'status', 'aria-live': 'polite' }));
  }

  /* --------------------------------- result --------------------------------- */

  function scoreText(s) { return s === null || s === undefined ? 'Not rated' : s.toFixed(1) + ' of 4'; }
  /** In the client view an insufficient result carries no score at all (scenario review V1). */
  var WITHHELD = 'Withheld: insufficient information';
  function controlNames(ids) { return ids.map(controlName).join('; '); }
  function capWho(by, r) {
    var multi = r.clouds.length > 1;
    return by.map(function (b) {
      var where = multi ? ' on ' + cloudList(b.clouds) + (r.cloudSharesAssumedEqual ? '' : ', ' + Math.round(b.clouds.reduce(function (t, c) { return t + (r.cloudShares[c] || 0); }, 0) * 100) + '% of spend') : '';
      return b.control + (b.notConfirmed ? ' (Unknown or not answered)' : '') + where;
    }).join(', ');
  }
  function shareText(x) { var p = x * 100; return p > 0 && p < 1 ? 'under 1%' : Math.round(p) + '%'; }
  function levelOf(r, id, cloud) {
    var c = r.controls.filter(function (x) { return x.id === id; })[0];
    var cc = c && c.byCloud[cloud];
    if (!cc || cc.answer === 'unknown') return 'is Unknown';
    if (cc.answer === 'blank') return 'is not answered';
    return cc.scoredLevel === null ? 'is weak' : 'is at level ' + cc.scoredLevel;
  }
  /** Share mode (cost across clouds): one line per capped cloud, with its own cap (recheck R2). */
  function cloudCaps(clouds, r) {
    return clouds.map(function (c) {
      return CLOUDS[c.cloud] + (r.cloudSharesAssumedEqual ? '' : ' (' + shareText(r.cloudShares[c.cloud] || 0) + ' of spend)') + ': cannot exceed ' + c.value.toFixed(1) + ' there while ' +
        c.by.map(function (id) { return id + ' ' + levelOf(r, id, c.cloud); }).join(' and ');
    });
  }
  function lowText(c) {
    return c && c.lowBecause.length ? 'Low because ' + c.lowBecause.join(', ') + ' ' + (c.lowBecause.length === 1 ? 'is' : 'are') + ' Unknown or not answered, and ' + (c.lowBecause.length === 1 ? 'it caps' : 'they cap') + ' the pillar.' : null;
  }
  function bandChip(c) { return c ? h('span', { class: 'band ' + c.band }, c.band + ' confidence') : h('span', { class: 'muted' }, '—'); }
  function controlName(id) { return C[id] ? id + ' ' + C[id].title : id; }
  function cloudList(cs) { return cs.map(function (c) { return CLOUDS[c] || c; }).join(', '); }
  function bar(s) { return h('div', { class: 'bar', 'aria-hidden': 'true' }, h('span', { style: 'width:' + Math.round(((s || 0) / 4) * 100) + '%' })); }

  var PROFILE = { none: 'AI not in scope', pilots: 'AI pilots only', production: 'AI in production', unknown: 'AI use not known' };
  function pillarName(id) { var p = schema.pillars.filter(function (x) { return x.id === id; })[0]; return p ? p.name : id; }

  var SPEND_PILLARS = ['COST', 'SUS'];
  function findingTable(title, id, list, r) {
    if (!list.length) return null;
    var multi = r.clouds.length > 1;
    return h('div', null, h('h3', { id: id }, title + ' (' + list.length + ')'),
      h('div', { class: 'table-wrap' }, h('table', { 'aria-labelledby': id },
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Priority'), h('th', { scope: 'col' }, 'Control'), h('th', { scope: 'col' }, 'Today'), h('th', { scope: 'col' }, 'Next step'))),
        h('tbody', null, list.map(function (f) {
          return h('tr', null,
            h('td', null, h('span', { class: 'sev ' + f.severity }, f.severity), f.priority !== undefined ? [' ', h('span', { class: 'small muted', title: 'Priority: control weight × gap to target (consultant view only)' }, String(f.priority))] : null),
            h('td', null, controlName(f.control), multi ? h('div', { class: 'small muted' }, cloudList(f.clouds)) : null,
              f.spendShare !== null && SPEND_PILLARS.indexOf(f.pillar) >= 0 ? h('div', { class: 'small' }, 'Affects ' + shareText(f.spendShare) + ' of cloud spend') : null,
              f.alsoCovers.length ? h('div', { class: 'small' }, 'Also covers ' + controlNames(f.alsoCovers)) : null,
              f.flags.length ? h('div', { class: 'small text-error' }, f.flags.map(function (x) { return x === 'recovery-capability-gap' ? 'Recovery capability gap' : x; }).join(', ')) : null,
              f.overlay ? h('div', { class: 'small muted' }, 'Regulatory overlay control, not in the pillar score') : null,
              f.regulatory && f.regulatory.length ? h('div', { class: 'small' }, 'Closing this helps meet: ' + f.regulatory.map(function (x) { return x.clause; }).filter(function (c, i, a) { return a.indexOf(c) === i; }).join('; ') + (f.severityRaised ? ' (severity raised: binding clause)' : '')) : null,
              f.cloudData ? h('div', { class: 'small cloud-note' }, f.cloudData) : null),
            h('td', { class: 'small' }, f.today,
              f.followUps.map(function (x) { return h('div', { class: 'muted' }, x.text + ' ' + x.answer); })),
            h('td', { class: 'small' }, f.nextStep));
        })))));
  }

  function renderResult() {
    var r = state.result;
    var multi = r.clouds.length > 1;
    var client = r.view === 'client';
    var o = r.overall;
    var guards = [];
    var lp = o.lowestPillars;
    if (lp) guards.push(lp.allTied ? 'All rated pillars at ' + scoreText(lp.score) + '.' : 'Lowest pillar' + (lp.pillars.length > 1 ? 's' : '') + ': ' + lp.pillars.map(pillarName).join(', ') + ' ' + scoreText(lp.score) + '.');
    if (o.belowTarget.length) guards.push(o.belowTarget.length + ' of ' + o.ratedPillars.length + ' pillars below the target of 3: ' + o.belowTarget.map(pillarName).join(', ') + '.');
    o.capped.forEach(function (c) {
      guards.push(c.combined === 'share'
        ? pillarName(c.pillar) + ' is lowered by a cap on ' + (c.clouds.length === 1 ? 'one cloud' : c.clouds.length + ' clouds') + ', weighted by share of spend. ' + cloudCaps(c.clouds, r).join('. ') + '.'
        : pillarName(c.pillar) + ' held at ' + c.value.toFixed(1) + ' by ' + capWho(c.by, r) + '.');
    });
    if (multi && o.score !== null) guards.push('By cloud: ' + Object.keys(o.byCloud).map(function (c) { return CLOUDS[c] + ' ' + scoreText(o.byCloud[c]); }).join(' · ') + (r.cloudSharesAssumedEqual ? ' (clouds weighted equally; no spend shares given)' : ' (weighted by share of cloud spend)') + '.');
    var ai = r.aiReadiness;
    append(app, [
      h('div', { class: 'header-row' },
        h('div', null,
          h('h1', { id: 'result-h', tabindex: '-1' }, (state.client ? state.client + ': c' : 'C') + 'loud posture'),
          h('p', { class: 'muted small' }, MODES[r.mode].label + ' mode · ' + SCOPES[r.scope] + ' · ' + cloudList(r.clouds) + ' · assessed ' + r.assessedOn + ' · catalogue ' + r.catalogueVersion + ' (' + r.catalogueStatus + ') · engine ' + r.engineVersion)),
        h('div', { class: 'actions' },
          h('button', { type: 'button', class: 'btn', onclick: function () { state.step = pillarsAsked()[0].id; render('step-h'); } }, 'Back to questions'),
          h('button', { type: 'button', class: 'btn', 'aria-pressed': client ? 'true' : 'false', disabled: !client && !r.readyForClient, 'aria-describedby': !client && !r.readyForClient ? 'client-blocked' : null, onclick: function () { state.view = client ? 'consultant' : 'client'; score(); } }, client ? 'Show consultant view' : 'Show client view'))),
      !client && !r.readyForClient ? h('p', { class: 'notice', id: 'client-blocked' }, 'Client view is not available yet: ' + r.clientBlockers.join(' ')) : null,
      state.blocked ? errorList('The server refused the client view', state.blocked) : null,
      client ? h('p', { class: 'notice' }, 'Client view: rationales and document references are removed by the server.') : null,
      h('ul', { class: 'notices plain' }, r.notices.filter(function (n) { return n.id !== 'complete-before-issue'; }).map(function (n) { return h('li', { class: 'notice' + (n.id === 'insufficient-information' ? ' error' : '') }, n.text); })),
      reportsCard(r),
      h('section', { class: 'card', 'aria-labelledby': 'overall-h' },
        h('h2', { id: 'overall-h' }, 'Core posture'),
        h('div', { class: 'overall' },
          h('span', { class: 'big' }, o.sufficient ? scoreText(o.score) : 'Insufficient information to score'),
          bandChip(o.confidence),
          o.indicative ? h('span', { class: 'band indicative' }, 'Indicative') : null,
          h('span', { class: 'small muted' }, 'Mean of ' + o.ratedPillars.length + ' rated pillars, each weighted equally; AI readiness is reported separately.' + (o.notAssessed.length ? ' Not included: ' + o.notAssessed.map(pillarName).join(', ') + '.' : '') + (o.indicative ? ' Executive questions cover ' + Math.round(o.coverageShare * 100) + '% of the control weight a workshop assesses.' : ''))),
        !o.sufficient && o.score !== null ? h('p', { class: 'small' }, 'Consultant view only: the arithmetic gives ' + scoreText(o.score) + ' with ' + Math.round(o.missingShare * 100) + '% of the asked core-posture weight Unknown or not answered.') : null,
        guards.length ? h('ul', { class: 'small guards' }, guards.map(function (g) { return h('li', null, g); })) : null,
        o.confidence && o.confidence.lowBecause.length ? h('p', { class: 'small' }, 'Confidence is Low while these controls, each of which caps its pillar, are Unknown or not answered: ' + o.confidence.lowBecause.join(', ') + '.') : null),
      h('section', { class: 'card', 'aria-labelledby': 'ai-h' },
        h('h2', { id: 'ai-h' }, 'AI readiness'),
        ai.assessed
          ? h('div', null,
              h('div', { class: 'overall' }, h('span', { class: 'big' }, ai.sufficient && ai.score !== null ? scoreText(ai.score) : 'Insufficient information to score'),
                ai.sufficient ? bandChip(ai.confidence) : null,
                ai.indicative ? h('span', { class: 'band indicative' }, 'Indicative') : null,
                h('span', { class: 'small muted' }, PROFILE[ai.profile] + ': ' + ai.controlsScored.length + (ai.sufficient && ai.score !== null ? ' controls scored (' : ' AI readiness controls asked (') + ai.controlsScored.join(', ') + '). Not averaged into core posture.' + (ai.indicative ? ' Executive questions cover ' + Math.round(ai.coverageShare * 100) + '% of the AI readiness control weight a workshop assesses.' : ''))),
              ai.sufficient && ai.cap && ai.cap.binds ? h('p', { class: 'small' }, 'Held at ' + ai.cap.value.toFixed(1) + ' by ' + capWho(ai.cap.by, r) + '.') : null,
              !ai.sufficient && ai.score !== null && !client ? h('p', { class: 'small' }, 'Consultant view only: the arithmetic gives ' + scoreText(ai.score) + ' with ' + Math.round(ai.missingShare * 100) + '% of the asked AI readiness weight Unknown or not answered.') : null)
          : h('p', null, PROFILE[ai.profile] + ': AI readiness is not assessed.')),
      h('section', { class: 'card', 'aria-labelledby': 'pillars-h' },
        h('h2', { id: 'pillars-h' }, 'Pillars'),
        h('div', { class: 'table-wrap' }, h('table', null,
          h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Pillar'), h('th', { scope: 'col' }, 'Score'), h('th', { scope: 'col' }, ''), h('th', { scope: 'col' }, 'Confidence'),
            multi ? h('th', { scope: 'col' }, 'By cloud') : null, h('th', { scope: 'col' }, 'Notes'))),
          h('tbody', null, r.pillars.map(function (p) {
            var notes = [];
            if (!p.assessed) notes.push('Not assessed');
            if (p.assessed && !p.rated && p.notRatedReason) notes.push('Not rated: ' + p.notRatedReason);
            if (p.cap && p.cap.combined === 'share') { cloudCaps(p.cap.clouds, r).forEach(function (t) { notes.push(t); }); notes.push('Clouds weighted by share of spend'); }
            else if (p.cap) notes.push((p.cap.binds ? 'Held at ' : 'Cannot exceed ') + p.cap.value.toFixed(1) + ' because of ' + capWho(p.cap.by, r));
            if (lowText(p.confidence)) notes.push(lowText(p.confidence));
            if (p.weakestCloud) notes.push('Weakest cloud: ' + CLOUDS[p.weakestCloud]);
            if (p.notRatedClouds.length && p.rated) notes.push('Not rated for ' + cloudList(p.notRatedClouds));
            if (p.rated && p.selfReported) notes.push('Self-reported: no critical control backed by evidence');
            if (r.mode === 'executive' && p.assessed) notes.push('Executive questions cover ' + Math.round(p.coverageShare * 100) + '% of this pillar');
            var hidden = client && p.assessed && ((p.id === 'AIR' && !ai.sufficient) || (p.id !== 'AIR' && !o.sufficient));
            return h('tr', null, h('th', { scope: 'row' }, p.name), h('td', { class: 'score-cell' }, !p.assessed ? '—' : hidden ? WITHHELD : scoreText(p.score)), h('td', null, bar(p.score)), h('td', null, bandChip(p.confidence)),
              multi ? h('td', { class: 'small' }, hidden ? WITHHELD : Object.keys(p.byCloud).map(function (c) { return CLOUDS[c] + ' ' + scoreText(p.byCloud[c].score); }).join(' · ')) : null,
              h('td', { class: 'small' }, notes.join('; ')));
          }))))),
      r.toComplete.length ? h('section', { class: 'card', 'aria-labelledby': 'complete-h' },
        h('h2', { id: 'complete-h' }, 'Complete before issue (' + r.toComplete.length + ')'),
        h('p', { class: 'small' }, 'These asked questions are not answered. Each scores level 0 until it is; they raise no finding and keep the client view closed.'),
        h('ul', null, r.toComplete.map(function (t) { return h('li', null, controlName(t.control) + (multi ? ' (' + cloudList(t.clouds) + ')' : '')); }))) : null,
      h('section', { class: 'card', 'aria-labelledby': 'findings-h' },
        h('h2', { id: 'findings-h' }, 'What to improve (' + r.findings.length + ')'),
        r.findings.length ? [
          h('p', { class: 'small', id: 'findings-order' }, 'Ordered by severity, then by priority (control weight \u00d7 gap to target). Share of spend does not yet change the order.'),
          h('div', null, h('h3', { id: 'top-h' }, 'Top priorities'),
            h('ol', { 'aria-labelledby': 'top-h', class: 'top-priorities' }, r.findings.slice(0, 5).map(function (f) {
              return h('li', null, h('span', { class: 'sev ' + f.severity }, f.severity), ' ', controlName(f.control) + (multi ? ' (' + cloudList(f.clouds) + ')' : '') + (f.answer === 'level' ? '' : ': could not be confirmed'));
            }))),
          findingTable('Gaps confirmed', 'gaps-h', r.findings.filter(function (f) { return f.answer === 'level'; }), r),
          findingTable('What the organisation could not confirm', 'unconfirmed-h', r.findings.filter(function (f) { return f.answer !== 'level'; }), r)
        ] : h('p', null, r.mode === 'executive' ? 'No gap among the ' + r.coverage.asked + ' questions asked.' : 'No control is below its target.')),
      h('section', { class: 'card', 'aria-labelledby': 'well-h' },
        h('h2', { id: 'well-h' }, 'What works well (' + r.worksWell.length + ')'),
        r.worksWell.length ? h('ul', null, r.worksWell.map(function (w) {
          return h('li', null, controlName(w.control) + ': level ' + w.level + ', ' + EVIDENCE[w.evidence].toLowerCase() + (multi ? ' (' + cloudList(w.clouds) + ')' : ''),
            w.cloudData ? h('div', { class: 'small cloud-note' }, w.cloudData) : null);
        })) : h('p', null, 'No control is at or above its target yet.'),
        r.reportedNotEvidenced.length ? h('div', null, h('h3', null, 'Reported, not yet evidenced (' + r.reportedNotEvidenced.length + ')'),
          h('p', { class: 'small' }, 'Critical controls at target on the client\u2019s word only, and recovery designs no passing disaster recovery test has proven. Ask for a document or a dated test record before counting them as working well.'),
          h('ul', null, r.reportedNotEvidenced.map(function (w) { return h('li', null, controlName(w.control) + ': level ' + w.level + (multi ? ' (' + cloudList(w.clouds) + ')' : '') + (w.note ? '. ' + w.note : ''), w.cloudData ? h('div', { class: 'small cloud-note' }, w.cloudData) : null); }))) : null),
      cloudDataResult(r),
      r.advice.length ? h('section', { class: 'card', 'aria-labelledby': 'advice-h' },
        h('h2', { id: 'advice-h' }, 'Advice for scaling up AI'),
        h('ul', null, r.advice.map(function (a) { return h('li', null, h('strong', null, a.control + ' ' + a.title + '. '), a.statement); }))) : null,
      h('section', { class: 'card methodology', 'aria-labelledby': 'coverage-h' },
        h('h2', { id: 'coverage-h' }, 'Coverage and method'),
        h('ul', null,
          h('li', null, r.coverage.asked + ' questions asked, ' + r.coverage.answered + ' answered.'),
          r.coverage.notAnswered.length ? h('li', null, 'Not answered (scored as level 0; complete before issue): ' + r.coverage.notAnswered.join(', ') + '.') : null,
          r.coverage.unknown.length ? h('li', null, 'Unknown: ' + r.coverage.unknown.join(', ') + '.') : null,
          r.coverage.notInMode.length ? h('li', null, 'Not asked in ' + MODES[r.mode].label.toLowerCase() + ' mode: ' + r.coverage.notInMode.join(', ') + '.') : null,
          r.coverage.notInScope.length ? h('li', null, 'Not in ' + r.scope + ' scope: ' + r.coverage.notInScope.join(', ') + '.') : null,
          r.coverage.notApplicable.map(function (n) { return h('li', null, 'Not applicable: ' + controlName(n.control) + (n.rationale ? ' (' + n.rationale + ')' : '') + '.'); }),
          r.coverage.pillarsNotAssessed.map(function (p) { return h('li', null, p.pillar + ' not assessed: ' + p.reason + '.'); }),
          r.overlay && r.overlay.applied ? h('li', null, 'Overlay applied: ' + r.overlay.regimes.map(function (g) { return g.name + (g.basis === 'assumed' ? ' (assumed)' : ''); }).join('; ') + '. Scores are not changed.') : null,
          r.coverage.overlaysNotApplied.length ? h('li', null, 'Recorded but not applied: ' + r.coverage.overlaysNotApplied.map(function (o) { return o.kind === 'industry' ? INDUSTRY[o.value] : REGION[o.value]; }).join(', ') + '.') : null,
          h('li', null, 'Scores are on a 0 to 4 maturity scale; Unknown and unanswered controls count as 0. A weak critical control holds its pillar down. Confidence reflects how the answers are known. Scoring constants are LTM heuristics (' + r.coverage.heuristics.join(', ') + ').')))
    ]);
  }

  /* ------------------------------ save and load ----------------------------- */

  function saveFile() {
    var data = { format: FILE_FORMAT, catalogueVersion: schema.catalogueVersion, savedAt: new Date().toISOString(), client: state.client, preparedBy: state.preparedBy || '', reviewedBy: state.reviewedBy || '', logo: state.logo || null, setup: state.setup, answers: state.answers, bundles: state.bundles || {}, engagementKey: state.engagementKey || null, liveScan: state.liveScan || null };
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'well-architected-iq-' + (state.client || 'assessment').replace(/[^A-Za-z0-9-]+/g, '-').toLowerCase() + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    announce('Assessment saved to a file.');
  }

  function loadFile(e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var box = document.getElementById('setup-errors');
      try {
        var data = JSON.parse(String(reader.result));
        if (!data || data.format !== FILE_FORMAT || !data.setup || !data.answers) throw new Error('not an assessment file');
        state = { client: data.client || '', preparedBy: typeof data.preparedBy === 'string' ? data.preparedBy.slice(0, 120) : '', reviewedBy: typeof data.reviewedBy === 'string' ? data.reviewedBy.slice(0, 120) : '', logo: typeof data.logo === 'string' && /^data:image\/(png|jpeg);base64,/.test(data.logo) ? data.logo : null, setup: data.setup, answers: data.answers, bundles: data.bundles || {}, engagementKey: typeof data.engagementKey === 'string' && /^[0-9a-f]{24}$/.test(data.engagementKey) ? data.engagementKey : null,
          liveScan: data.liveScan && /^[0-9a-f-]{36}$/.test(String(data.liveScan.authorisationId)) ? { authorisationId: data.liveScan.authorisationId } : null, cloud: null, step: null, result: null, view: 'consultant', errors: null };
        state.step = pillarsAsked()[0].id;
        render('step-h');
        announce('Assessment loaded' + (data.catalogueVersion !== schema.catalogueVersion ? '; it was saved with catalogue ' + data.catalogueVersion + ', so check the answers' : '') + '.');
      } catch (err) {
        state = null;
        if (box) { clear(box); box.appendChild(errorList('That file could not be loaded', ['Choose a file saved from Well-Architected IQ.'])); box.querySelector('.errors').focus(); }
      }
    };
    reader.readAsText(file);
  }

  /* ---------------------------------- start --------------------------------- */

  async function init() {
    try {
      var res = await fetch('/assets/well-architected-iq/questions.json', { cache: 'no-cache' });
      schema = await res.json();
      schema.questions.forEach(function (q) { Q[q.id] = q; });
      schema.controls.forEach(function (c) { C[c.id] = c; });
      (schema.overlays || []).forEach(function (o) { o.questions.forEach(function (q) { Q[q.id] = q; }); o.controls.forEach(function (c) { C[c.id] = c; }); });
    } catch (e) {
      clear(app); app.appendChild(h('p', { class: 'notice error' }, 'Well-Architected IQ could not load its questions. Reload the page to try again.'));
      return;
    }
    render();
    // Not awaited: the page does not wait for the scan service. The section appears on the cloud data card once it answers.
    liveConfig().then(function () { if (live.config && live.config.canScan) refreshCloudCard(false); });
  }
  // For browser tests: the page state, and whether scoring is in flight.
  window.WELL_ARCHITECTED_IQ = { state: function () { return state; }, busy: function () { return busy > 0; } };
  init();
})();
