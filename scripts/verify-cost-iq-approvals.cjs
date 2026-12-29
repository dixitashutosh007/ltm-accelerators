#!/usr/bin/env node
'use strict';
/**
 * Cost IQ methodology governance checks (Revision 8: owner-approved, AI-advised; not independently reviewed).
 * Rules and formats: docs/cio-readiness/cost-iq/METHODOLOGY-GOVERNANCE.md.
 *
 *   node scripts/verify-cost-iq-approvals.cjs pr       pull request check (D1 to D6, V1) for the pull request in the event
 *   node scripts/verify-cost-iq-approvals.cjs audit    push-to-main audit, or re-verification of a main merge commit
 *   node scripts/verify-cost-iq-approvals.cjs accept   decide whether an evidence record (RECORD_PATH) is accepted as evidence
 *
 * Read-only: it only reads from the GitHub REST API. Anything missing, unexpected or unreadable fails the check (exit 1).
 * The checks show what GitHub recorded under a GitHub account. They do not authenticate a person: Claude acts on GitHub
 * with the owner's credentials, so nothing here can tell the owner's actions from Claude's.
 */
const fs = require('fs');
const crypto = require('crypto');

const ASSURANCE = 'owner-approved, AI-advised; not independently reviewed';
const ROSTER_PATH = 'governance/cost-iq/methodology-people.json';
const ROSTER_SCHEMA = 'cost-iq-methodology-people/2';
const WORKFLOW_PATH = '.github/workflows/costiq-methodology-approval.yml';
const SCRIPT_PATH = 'scripts/verify-cost-iq-approvals.cjs';
const CODEOWNERS_PATH = '.github/CODEOWNERS';
/**
 * Changes to these need an owner decision and an advisory review (D6). Stage 1: the roster, CODEOWNERS, this workflow and
 * this script. Stage 3 (METHODOLOGY-GOVERNANCE.md section 3) adds the methodology files: every file of a version-lock
 * component, the files that define the lock (component-versions.cjs and its lock), the methodology checker, the claims
 * register and the report checks. The release manifest is governed separately (RELEASE_AUTHORITY_FILES): it is not a
 * version-lock component, but it carries the release's approval authority (status, approver, date, decision).
 *
 * The version-lock files are listed here rather than read from component-versions.cjs, so that this script's own blob SHA
 * (recorded in each evidence record) covers the whole classification. A test fails when this list and the lock's
 * COMPONENTS differ (packages/engine-core/test/cost-iq-governance-paths.test.ts), and a change to component-versions.cjs
 * is itself governed.
 */
const COST_IQ_DIR = 'packages/engine-core/src/accelerators/cost-iq/';
const VERSION_LOCK_FILES = [
  // methodology, findingCalibration, opportunityGates
  'canon/config/master-v6.6.json', 'canon/config/finding-activation-calibration-v7.1.1.json', 'canon/config/opportunity-recommendation-gates-v7.1.0.json',
  // indicativeLibrary, consultantInputs, nonCloudLibrary, cioContext, deliveryLibrary, publishedReferences
  'indicative-ranges.json', 'consultant-inputs.json', 'non-cloud-levers.json', 'cio-context.json', 'delivery-library.json', 'published-references.json',
  // engine
  'canon/costiq-engine-v10.cjs', 'evaluate.cjs', 'input-contract.cjs', 'evidence-gate.cjs', 'indicative.ts', 'non-cloud-levers.ts', 'cio-context.cjs',
  'calculation.ts', 'release.cjs', 'report.ts', 'plausibility.ts', 'reconciliation.ts', 'spend-check.ts', 'business-case.ts', '../../report/model.ts'
];
/** A path relative to the Cost IQ folder, as a repository path ('../../report/model.ts' → packages/engine-core/src/report/model.ts). */
function costIqPath(rel) {
  const parts = [];
  for (const seg of (COST_IQ_DIR + rel).split('/')) {
    if (seg === '..') { if (!parts.length) throw new Error(`path leaves the repository: ${rel}`); parts.pop(); }
    else if (seg && seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}
const METHODOLOGY_FILES = [...VERSION_LOCK_FILES, 'component-versions.cjs', 'component-versions.lock.json'].map(costIqPath);
const METHODOLOGY_CHECKER_PATH = 'scripts/check-cost-iq-methodology.cjs';
/** The release's approval authority: kept apart from VERSION_LOCK_FILES, which must match the lock's COMPONENTS exactly. */
const RELEASE_AUTHORITY_FILES = ['canon/RELEASE_MANIFEST.json'].map(costIqPath);
// The released-bank archive (modular design step 4, 19 Dec 2026, owner decision "Govern the archive"): every released bank and
// the generated index the services load. Classified by folder, so a bank archived at a later release is governed without a
// change here.
const ARCHIVE_PREFIX = costIqPath('canon/config/archive') + '/';
const GOVERNED_PREFIXES = ['governance/', 'packages/engine-core/src/claims/', 'packages/engine-core/src/report-checks/', ARCHIVE_PREFIX];
const GOVERNED_FILES = [CODEOWNERS_PATH, WORKFLOW_PATH, SCRIPT_PATH, METHODOLOGY_CHECKER_PATH, ...METHODOLOGY_FILES, ...RELEASE_AUTHORITY_FILES];
const ADVISOR = 'ChatGPT (advisory, not an approver)';
const ADVISORY_SOURCE = 'text supplied by the methodology owner';
const TRANSCRIBERS = ['owner', 'Claude, verbatim'];
const DECISION_MARKER = 'COSTIQ-OWNER-DECISION';
const ADVISORY_MARKER = 'COSTIQ-ADVISORY-REVIEW';
const SHA40 = /^[0-9a-f]{40}$/;
const PER_PAGE = 100;
const MAX_PAGES = 30;

class CheckError extends Error {}
const sha256 = s => crypto.createHash('sha256').update(String(s), 'utf8').digest('hex');
const time = s => { const t = Date.parse(s); if (!Number.isFinite(t)) throw new CheckError(`unreadable timestamp: ${s}`); return t; };

/* ------------------------------------------------------------------ GitHub API ------------------------------------------------------------------ */

/** The permission a 403 on this path most likely lacks, so a failure names it (WN9). */
function permissionFor(path) {
  if (/\/actions\//.test(path)) return 'actions: read';
  if (/\/issues\//.test(path)) return 'issues: read';
  if (/\/pulls(\/|\?|$)/.test(path)) return 'pull-requests: read';
  if (/^\/repos\/[^/]+\/[^/]+$/.test(path)) return 'metadata (always granted)';
  return 'contents: read';
}

/** A minimal REST client. Non-2xx fails the check, except 404 where the caller allows it (returns null). */
function createApi({ token, repo, baseUrl = 'https://api.github.com', fetchImpl = globalThis.fetch }) {
  if (!token) throw new CheckError('GITHUB_TOKEN is not set');
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(repo))) throw new CheckError(`GITHUB_REPOSITORY is not owner/name: ${repo}`);
  const r = `/repos/${repo}`;
  async function get(path, { allow404 = false } = {}) {
    const res = await fetchImpl(baseUrl + path, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'costiq-methodology-approval' } });
    if (res.status === 404 && allow404) return null;
    if (res.status === 403) throw new CheckError(`GitHub API 403 on ${path}: the job may lack ${permissionFor(path)}`);
    if (res.status < 200 || res.status > 299) throw new CheckError(`GitHub API ${res.status} on ${path}`);
    let body;
    try { body = await res.json(); } catch { throw new CheckError(`GitHub API returned unreadable JSON on ${path}`); }
    if (body === null || typeof body !== 'object') throw new CheckError(`GitHub API returned an unexpected body on ${path}`);
    return body;
  }
  /** Every page of a list endpoint; more than MAX_PAGES pages fails rather than truncating. */
  async function list(path) {
    const out = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const sep = path.includes('?') ? '&' : '?';
      const body = await get(`${path}${sep}per_page=${PER_PAGE}&page=${page}`);
      if (!Array.isArray(body)) throw new CheckError(`GitHub API returned a non-list on ${path}`);
      out.push(...body);
      if (body.length < PER_PAGE) return out;
    }
    throw new CheckError(`more than ${MAX_PAGES * PER_PAGE} items on ${path}: refusing to truncate`);
  }
  const enc = p => p.split('/').map(encodeURIComponent).join('/');
  return {
    repository: () => get(r),
    pull: n => get(`${r}/pulls/${n}`),
    pullFiles: n => list(`${r}/pulls/${n}/files`),
    issueComments: n => list(`${r}/issues/${n}/comments`),
    commit: sha => get(`${r}/commits/${sha}`),
    commitPulls: sha => list(`${r}/commits/${sha}/pulls`),
    compare: (a, b) => get(`${r}/compare/${a}...${b}`),
    /** The file at a commit: { sha, text } or null when it does not exist there. */
    async file(path, ref) {
      const body = await get(`${r}/contents/${enc(path)}?ref=${ref}`, { allow404: true });
      if (body === null) return null;
      if (body.type !== 'file' || body.encoding !== 'base64' || typeof body.content !== 'string' || !SHA40.test(String(body.sha))) throw new CheckError(`unexpected contents response for ${path}@${ref}`);
      return { sha: body.sha, text: Buffer.from(body.content, 'base64').toString('utf8') };
    },
    /** Whether any commit up to `ref` touched `path` (one page is enough to answer). */
    async pathHistoryEmpty(path, ref) {
      const body = await get(`${r}/commits?sha=${ref}&path=${encodeURIComponent(path)}&per_page=1`);
      if (!Array.isArray(body)) throw new CheckError(`GitHub API returned a non-list on the history of ${path}`);
      return body.length === 0;
    },
    codeownersErrors: ref => get(`${r}/codeowners/errors?ref=${ref}`),
    run: id => get(`${r}/actions/runs/${id}`)
  };
}

/* ------------------------------------------------------------------ Parsing ------------------------------------------------------------------ */

/**
 * A marked block in a comment: the first non-empty line (outside a ``` fence line) is the marker; then `key: value`
 * lines; after `findings:`, `- ...` lines. Returns null when the comment carries no marker; throws when it carries the
 * marker but is malformed, so a broken decision never passes silently.
 */
function parseBlock(body, marker) {
  const lines = String(body ?? '').split(/\r?\n/).map(l => l.trim()).filter(l => l !== '' && !l.startsWith('```'));
  if (lines[0] !== marker) return null;
  const fields = {}, findings = [];
  let inFindings = false;
  for (const line of lines.slice(1)) {
    if (inFindings) {
      if (!line.startsWith('- ')) throw new CheckError(`${marker}: unexpected line after findings: ${line.slice(0, 80)}`);
      findings.push(line.slice(2).trim());
      continue;
    }
    const m = /^([a-z-]+):\s*(.*)$/.exec(line);
    if (!m) throw new CheckError(`${marker}: unreadable line: ${line.slice(0, 80)}`);
    if (m[1] === 'findings') { if (m[2] !== '') throw new CheckError(`${marker}: findings must be a list`); inFindings = true; continue; }
    if (Object.prototype.hasOwnProperty.call(fields, m[1])) throw new CheckError(`${marker}: duplicate field ${m[1]}`);
    fields[m[1]] = m[2];
  }
  return { fields, findings, hasFindings: inFindings };
}

function parseDecision(comment) {
  const b = parseBlock(comment.body, DECISION_MARKER);
  if (!b) return null;
  const f = b.fields;
  for (const k of Object.keys(f)) if (!['decision', 'pr', 'head', 'advisory', 'post-advisory-changes', 'assurance'].includes(k)) throw new CheckError(`decision ${comment.id}: unknown field ${k}`);
  if (b.hasFindings) throw new CheckError(`decision ${comment.id}: a decision has no findings list`);
  if (!['APPROVE', 'WITHDRAW'].includes(f.decision)) throw new CheckError(`decision ${comment.id}: decision must be APPROVE or WITHDRAW`);
  if (!/^#\d+$/.test(f.pr ?? '')) throw new CheckError(`decision ${comment.id}: pr must be #<number>`);
  if (!SHA40.test(f.head ?? '')) throw new CheckError(`decision ${comment.id}: head must be a 40-character commit SHA`);
  if (f.decision === 'APPROVE' && !/^\d+$/.test(f.advisory ?? '')) throw new CheckError(`decision ${comment.id}: advisory must be the advisory comment id`);
  if (f.assurance !== ASSURANCE) throw new CheckError(`decision ${comment.id}: assurance line must read "${ASSURANCE}"`);
  return { id: comment.id, login: comment.user?.login, userType: comment.user?.type, createdAt: comment.created_at, updatedAt: comment.updated_at, bodySha256: sha256(comment.body), decision: f.decision, pr: Number(f.pr.slice(1)), head: f.head, advisory: f.advisory ? Number(f.advisory) : null, postAdvisoryChanges: f['post-advisory-changes'] ?? null };
}

const DISPOSITION = /\|\s*disposition:\s*(fixed in [0-9a-f]{7,40}|accepted|rejected:\s*\S.*)$/;
function parseAdvisory(comment) {
  const b = parseBlock(comment.body, ADVISORY_MARKER);
  if (!b) return null;
  const f = b.fields;
  for (const k of Object.keys(f)) if (!['advisor', 'head', 'source', 'transcribed-by', 'assurance'].includes(k)) throw new CheckError(`advisory ${comment.id}: unknown field ${k}`);
  if (f.advisor !== ADVISOR) throw new CheckError(`advisory ${comment.id}: advisor must read "${ADVISOR}"`);
  if (!SHA40.test(f.head ?? '')) throw new CheckError(`advisory ${comment.id}: head must be a 40-character commit SHA`);
  if (f.source !== ADVISORY_SOURCE) throw new CheckError(`advisory ${comment.id}: source must read "${ADVISORY_SOURCE}"`);
  if (!TRANSCRIBERS.includes(f['transcribed-by'])) throw new CheckError(`advisory ${comment.id}: transcribed-by must be one of ${TRANSCRIBERS.join(', ')}`);
  if (f.assurance !== ASSURANCE) throw new CheckError(`advisory ${comment.id}: assurance line must read "${ASSURANCE}"`);
  if (!b.hasFindings || !b.findings.length) throw new CheckError(`advisory ${comment.id}: findings list missing (use "- none" when there are none)`);
  const none = b.findings.length === 1 && b.findings[0] === 'none';
  if (!none) for (const x of b.findings) if (!DISPOSITION.test(x)) throw new CheckError(`advisory ${comment.id}: finding without a disposition: ${x.slice(0, 80)}`);
  return { id: comment.id, login: comment.user?.login, createdAt: comment.created_at, updatedAt: comment.updated_at, bodySha256: sha256(comment.body), head: f.head, transcribedBy: f['transcribed-by'], findings: none ? [] : b.findings };
}

/** The roster file, checked for shape. */
function parseRoster(text, where) {
  let r;
  try { r = JSON.parse(text); } catch { throw new CheckError(`roster at ${where} is not valid JSON`); }
  if (r?.schema !== ROSTER_SCHEMA) throw new CheckError(`roster at ${where}: schema must be ${ROSTER_SCHEMA}`);
  if (r.assurance !== ASSURANCE) throw new CheckError(`roster at ${where}: assurance must read "${ASSURANCE}"`);
  if (!Array.isArray(r.owners) || !Array.isArray(r.advisors)) throw new CheckError(`roster at ${where}: owners and advisors must be lists`);
  const logins = new Set();
  for (const o of r.owners) {
    if (typeof o?.githubLogin !== 'string' || !Array.isArray(o.roles) || typeof o.active !== 'boolean') throw new CheckError(`roster at ${where}: malformed owner entry`);
    if (logins.has(o.githubLogin.toLowerCase())) throw new CheckError(`roster at ${where}: ${o.githubLogin} listed twice`);
    logins.add(o.githubLogin.toLowerCase());
  }
  for (const a of r.advisors) if (a?.approves !== false) throw new CheckError(`roster at ${where}: an advisor can never approve`);
  return r;
}
const activeOwners = r => r.owners.filter(o => o.active === true && o.roles.includes('methodology-owner'));
const sameLogin = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();

/**
 * The whole model assumes main is the default branch: pull_request_target and issue_comment run the default branch's
 * copy of this workflow, and the audit and evidence rules are about main. Anything else fails closed.
 */
async function requireMainDefault(api) {
  const repo = await api.repository();
  if (typeof repo?.default_branch !== 'string') throw new CheckError('default branch not reported by the repository API');
  if (repo.default_branch !== 'main') throw new CheckError(`the default branch is ${repo.default_branch}, not main: these checks do not apply`);
}

/** Exact, case-sensitive repository paths, as GitHub reports them. Anything that is not a plain path string fails closed. */
const isGoverned = filename => {
  if (typeof filename !== 'string' || !filename) throw new CheckError(`unreadable file name in the pull request: ${String(filename)}`);
  return GOVERNED_FILES.includes(filename) || GOVERNED_PREFIXES.some(p => filename.startsWith(p));
};

/* ------------------------------------------------------------------ D1 ------------------------------------------------------------------ */

/**
 * D1: the decider must be an active methodology owner in the roster at the pre-merge main commit. When no roster has
 * ever existed on main up to that commit, the trust anchor applies instead: the decider must be the repository's owner
 * (a personal account, as GitHub reports it), and the pull request must introduce a roster naming exactly that owner.
 * The pull request's own roster is never the authority: it only has to agree with the anchor.
 */
async function checkD1(api, { baseSha, introSha, decider, deciderType }) {
  if (deciderType !== 'User') throw new CheckError(`D1: the decision was not posted by a user account (${deciderType})`);
  const base = await api.file(ROSTER_PATH, baseSha);
  if (base) {
    const roster = parseRoster(base.text, baseSha);
    if (!activeOwners(roster).some(o => sameLogin(o.githubLogin, decider))) throw new CheckError(`D1: ${decider} is not an active methodology owner in the roster at ${baseSha}`);
    return { path: 'roster', rosterSha: base.sha };
  }
  // Trust anchor: only while no roster has ever existed on main up to the pre-merge commit.
  if (!(await api.pathHistoryEmpty(ROSTER_PATH, baseSha))) throw new CheckError(`D1: no roster at ${baseSha}, but one existed earlier on main: the trust anchor is not available`);
  const intro = await api.file(ROSTER_PATH, introSha);
  if (!intro) throw new CheckError('D1: no roster at the base and this pull request does not introduce one');
  const roster = parseRoster(intro.text, introSha);
  const owners = activeOwners(roster);
  if (roster.owners.length !== 1 || owners.length !== 1 || !sameLogin(owners[0].githubLogin, decider)) throw new CheckError(`D1: the introduced roster must list exactly ${decider} as its single active methodology owner`);
  const repo = await api.repository();
  if (typeof repo?.owner?.login !== 'string' || typeof repo.owner.type !== 'string') throw new CheckError('D1: repository owner not reported');
  if (repo.owner.type !== 'User') throw new CheckError(`D1: repository owner is a ${repo.owner.type}, not a personal account: the trust anchor is not available`);
  if (!sameLogin(repo.owner.login, decider)) throw new CheckError(`D1: ${decider} is not the repository owner (${repo.owner.login})`);
  return { path: 'anchor', rosterSha: intro.sha, repositoryOwner: repo.owner.login };
}

/* ------------------------------------------------------------------ D1 to D6 ------------------------------------------------------------------ */

/**
 * The owner decision and advisory review for one pull request, against its final head and its pre-merge main commit.
 * Returns { ok, results: [{rule, ok, detail}], evidence }.
 */
async function evaluateDecision(api, { prNumber, baseSha, headSha, introSha, postMerge = false, mergedAt = null }) {
  const results = [];
  const pass = (rule, detail) => results.push({ rule, ok: true, detail });
  const comments = await api.issueComments(prNumber);
  const decisions = [], advisories = new Map();
  for (const c of comments) {
    const d = parseDecision(c); if (d) decisions.push(d);
    const a = parseAdvisory(c); if (a) advisories.set(a.id, a);
  }
  if (!decisions.length) throw new CheckError('D2: no COSTIQ-OWNER-DECISION comment on this pull request');
  // D4: the latest decision governs; any edited decision fails.
  for (const d of decisions) if (d.updatedAt !== d.createdAt) throw new CheckError(`D4: decision comment ${d.id} was edited after posting`);
  const latest = decisions.slice().sort((a, b) => time(a.createdAt) - time(b.createdAt) || a.id - b.id).at(-1);
  if (latest.decision !== 'APPROVE') throw new CheckError(`D4: the latest owner decision (${latest.id}) is ${latest.decision}`);
  pass('D4', `latest decision ${latest.id} is APPROVE and no decision comment was edited`);
  if (latest.pr !== prNumber) throw new CheckError(`D2: decision ${latest.id} names pull request #${latest.pr}, not #${prNumber}`);
  // D1
  const d1 = await checkD1(api, { baseSha, introSha, decider: latest.login, deciderType: latest.userType });
  pass('D1', d1.path === 'anchor' ? `${latest.login} accepted through the trust anchor (repository owner; no roster on main before ${baseSha})` : `${latest.login} is an active methodology owner in the roster at ${baseSha}`);
  pass('D3', `the decider (${latest.login}) acts on the same account Claude uses; no independent review (assurance: ${ASSURANCE})`);
  // D2: the decision is for the current head and was posted after it.
  if (latest.head !== headSha) throw new CheckError(`D2: decision ${latest.id} is for ${latest.head}, but the head is ${headSha}`);
  const head = await api.commit(headSha);
  const headTime = time(head?.commit?.committer?.date);
  if (time(latest.createdAt) < headTime) throw new CheckError(`D2: decision ${latest.id} was posted before the head commit`);
  // D6: the advisory review the decision names.
  const adv = advisories.get(latest.advisory);
  if (!adv) throw new CheckError(`D6: decision ${latest.id} names advisory comment ${latest.advisory}, which is not a valid COSTIQ-ADVISORY-REVIEW on this pull request`);
  if (!sameLogin(adv.login, latest.login)) throw new CheckError(`D6: advisory ${adv.id} was not posted from the methodology owner's account`);
  if (time(adv.updatedAt) > time(latest.createdAt)) throw new CheckError(`D6: advisory ${adv.id} was changed after the decision`);
  if (adv.head !== headSha) {
    const cmp = await api.compare(adv.head, headSha);
    if (cmp?.status !== 'ahead') throw new CheckError(`D2: advisory head ${adv.head} is not an ancestor of the head (${cmp?.status})`);
    if (!latest.postAdvisoryChanges || /^none$/i.test(latest.postAdvisoryChanges)) throw new CheckError('D2: the head moved after the advisory review; the decision must describe post-advisory-changes');
  }
  pass('D2', `decision is for head ${headSha}, posted after it; advisory head ${adv.head}`);
  pass('D6', `advisory ${adv.id} (${adv.findings.length} findings, all with a disposition; transcribed by ${adv.transcribedBy})`);
  // D5: after the merge, the decision must predate the merge. Before the merge (pr mode) there is no merged_at to compare.
  if (postMerge) {
    const decidedAt = Date.parse(latest.createdAt), mergedTime = Date.parse(mergedAt);
    if (typeof latest.createdAt !== 'string' || !Number.isFinite(decidedAt)) throw new CheckError(`D5: decision ${latest.id} has no readable created_at`);
    if (typeof mergedAt !== 'string' || !Number.isFinite(mergedTime)) throw new CheckError(`D5: pull request #${prNumber} has no readable merged_at`);
    if (!(decidedAt < mergedTime)) throw new CheckError(`D5: decision ${latest.id} (${latest.createdAt}) was not posted before the merge (${mergedAt})`);
    pass('D5', `decision posted ${latest.createdAt}, before the merge at ${mergedAt}`);
  } else pass('D5', `decision posted ${latest.createdAt}; not merged yet`);
  return {
    ok: true, results,
    evidence: {
      d1Path: d1.path, rosterSha: d1.rosterSha,
      decision: { commentId: latest.id, by: latest.login, createdAt: latest.createdAt, bodySha256: latest.bodySha256 },
      advisory: { commentId: adv.id, head: adv.head, transcribedBy: adv.transcribedBy, bodySha256: adv.bodySha256, findings: adv.findings.length }
    }
  };
}

/** V1: GitHub must report no CODEOWNERS errors at the head when the pull request changes CODEOWNERS. */
async function checkCodeowners(api, headSha) {
  const body = await api.codeownersErrors(headSha);
  if (!Array.isArray(body?.errors)) throw new CheckError('V1: unexpected CODEOWNERS errors response');
  if (body.errors.length) throw new CheckError(`V1: GitHub reports ${body.errors.length} CODEOWNERS error(s) at ${headSha}`);
}

/* ------------------------------------------------------------------ Modes ------------------------------------------------------------------ */

async function prMode(api, env, event) {
  const name = env.GITHUB_EVENT_NAME;
  let number;
  if (name === 'pull_request_target') number = event?.pull_request?.number;
  else if (name === 'issue_comment') { if (!event?.issue?.pull_request) return { ok: true, notApplicable: 'comment is not on a pull request' }; number = event.issue.number; }
  else throw new CheckError(`pr mode does not handle the ${name} event`);
  if (!Number.isInteger(number)) throw new CheckError('pull request number missing from the event');
  await requireMainDefault(api);
  const pr = await api.pull(number);
  if (pr?.base?.ref !== 'main') return { ok: true, notApplicable: `pull request #${number} does not target main` };
  if (pr.state !== 'open') return { ok: true, notApplicable: `pull request #${number} is ${pr.state}` };
  if (!SHA40.test(String(pr.base?.sha)) || !SHA40.test(String(pr.head?.sha))) throw new CheckError('pull request base or head SHA missing');
  const files = (await api.pullFiles(number)).flatMap(f => [f.filename, f.previous_filename].filter(Boolean));
  const governed = files.filter(isGoverned);
  const record = { assurance: ASSURANCE, mode: 'pr-check', pullRequest: number, baseSha: pr.base.sha, headSha: pr.head.sha, governedFiles: governed };
  if (!governed.length) return { ok: true, notApplicable: 'no governed files changed', record };
  const out = await evaluateDecision(api, { prNumber: number, baseSha: pr.base.sha, headSha: pr.head.sha, introSha: pr.head.sha });
  if (files.includes(CODEOWNERS_PATH)) { await checkCodeowners(api, pr.head.sha); out.results.push({ rule: 'V1', ok: true, detail: 'GitHub reports no CODEOWNERS errors at the head' }); }
  return { ok: true, results: out.results, record: { ...record, ...out.evidence } };
}

/** Pinned actions as written in the workflow file. */
const actionPins = text => [...String(text).matchAll(/uses:\s*([^\s@]+)@([0-9a-f]{40})(?:\s*#\s*(\S+))?/g)].map(m => ({ action: m[1], sha: m[2], version: m[3] ?? null }));

async function auditMode(api, env, event) {
  // E1: main only. A convenience, not the security boundary (evidence acceptance is).
  if (env.GITHUB_REF !== 'refs/heads/main') throw new CheckError(`E1: the audit runs on main only (ref ${env.GITHUB_REF})`);
  await requireMainDefault(api);
  const executionSha = env.GITHUB_SHA;
  if (!SHA40.test(String(executionSha))) throw new CheckError('GITHUB_SHA missing');
  const eventName = env.GITHUB_EVENT_NAME;
  let auditedSha, mode;
  if (eventName === 'push') {
    if (event?.after !== executionSha) throw new CheckError('E2: the push event does not match the executing commit');
    auditedSha = executionSha; mode = 'original';
  } else if (eventName === 'workflow_dispatch') {
    auditedSha = (env.INPUT_SHA || '').trim() || executionSha; mode = 'reverification';
    if (!SHA40.test(auditedSha)) throw new CheckError('E3: the commit to re-verify must be 40 lowercase hex characters');
    if (auditedSha !== executionSha) {
      const cmp = await api.compare(auditedSha, executionSha);
      if (!['ahead', 'identical'].includes(cmp?.status)) throw new CheckError(`E3: ${auditedSha} is not on main at or before ${executionSha} (${cmp?.status})`);
    }
  } else throw new CheckError(`audit mode does not handle the ${eventName} event`);
  // E4: exactly one pull request merged into main whose merge commit is the audited commit; direct pushes fail.
  const commit = await api.commit(auditedSha);
  const firstParent = commit?.parents?.[0]?.sha;
  if (!SHA40.test(String(firstParent))) throw new CheckError(`E4: ${auditedSha} has no parent`);
  if (eventName === 'push' && event?.before !== firstParent) throw new CheckError('E4: the push did not move main from the merge commit\'s first parent');
  const candidates = (await api.commitPulls(auditedSha)).filter(p => p?.merged_at && p?.base?.ref === 'main' && p?.merge_commit_sha === auditedSha);
  if (candidates.length !== 1) throw new CheckError(`E4: ${auditedSha} is the merge commit of ${candidates.length} pull requests merged into main (expected exactly 1; 0 means a direct push)`);
  const pr = await api.pull(candidates[0].number);
  if (pr?.merged !== true || !pr.merged_at || pr.merge_commit_sha !== auditedSha || pr.base?.ref !== 'main' || !SHA40.test(String(pr.head?.sha))) throw new CheckError(`E4: pull request #${candidates[0].number} metadata is inconsistent`);
  const files = (await api.pullFiles(pr.number)).flatMap(f => [f.filename, f.previous_filename].filter(Boolean));
  const governed = files.filter(isGoverned);
  // Verifier identity: the script and workflow this run executed.
  const script = await api.file(SCRIPT_PATH, executionSha), workflow = await api.file(WORKFLOW_PATH, executionSha);
  if (!script || !workflow) throw new CheckError('verifier files not found at the executing commit');
  const record = {
    schema: 'cost-iq-evidence-record/1', assurance: ASSURANCE,
    note: 'These fields show what GitHub recorded under the owner\'s account. They do not show that a human, rather than an automated agent using the same credentials, took each step.',
    mode, executionSha, auditedSha,
    run: { id: Number(env.GITHUB_RUN_ID), attempt: Number(env.GITHUB_RUN_ATTEMPT), event: eventName, url: `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}` },
    verifier: { scriptPath: SCRIPT_PATH, scriptBlobSha: script.sha, workflowPath: WORKFLOW_PATH, workflowBlobSha: workflow.sha, actions: actionPins(workflow.text) },
    pullRequest: { number: pr.number, title: pr.title, author: pr.user?.login ?? null, baseSha: firstParent, headSha: pr.head.sha, mergeSha: auditedSha, mergedAt: pr.merged_at, mergedBy: pr.merged_by?.login ?? null },
    governedFiles: governed
  };
  if (!governed.length) return { ok: true, notApplicable: 'no governed files changed', record: { ...record, results: [] } };
  const out = await evaluateDecision(api, { prNumber: pr.number, baseSha: firstParent, headSha: pr.head.sha, introSha: auditedSha, postMerge: true, mergedAt: pr.merged_at });
  if (files.includes(CODEOWNERS_PATH)) { await checkCodeowners(api, pr.head.sha); out.results.push({ rule: 'V1', ok: true, detail: 'no CODEOWNERS errors at the final head' }); }
  return { ok: true, results: out.results, record: { ...record, ...out.evidence, results: out.results } };
}

/**
 * Evidence acceptance: a record counts only when GitHub's own run metadata shows this workflow ran on main, on the record's
 * execution commit, by push or dispatch, and succeeded; the verifier files it names are the ones at that commit; and the
 * audited commit fits the mode. A run's report about itself is never trusted on its own.
 */
async function acceptEvidence(api, record, run) {
  const fail = m => { throw new CheckError(`evidence not accepted: ${m}`); };
  await requireMainDefault(api);
  if (record?.schema !== 'cost-iq-evidence-record/1' || record.assurance !== ASSURANCE) fail('unknown record format');
  if (!SHA40.test(String(record.executionSha)) || !SHA40.test(String(record.auditedSha))) fail('SHAs missing');
  if (run?.id !== record.run?.id) fail('run id does not match');
  // Each mode has exactly one event: original audits come from a push, re-verifications from a dispatch.
  const EVENT_FOR_MODE = { original: 'push', reverification: 'workflow_dispatch' };
  if (!Object.prototype.hasOwnProperty.call(EVENT_FOR_MODE, record.mode)) fail(`unknown record mode ${record.mode}`);
  if (record.run?.event !== EVENT_FOR_MODE[record.mode]) fail(`a ${record.mode} record must name the ${EVENT_FOR_MODE[record.mode]} event`);
  if (run.event !== EVENT_FOR_MODE[record.mode]) fail(`run event was ${run.event}; a ${record.mode} record needs ${EVENT_FOR_MODE[record.mode]}`);
  // The attempt recorded must be the attempt GitHub reports for this run.
  if (!Number.isInteger(record.run?.attempt) || record.run.attempt < 1) fail('record run attempt missing');
  if (run.run_attempt !== record.run.attempt) fail(`run attempt ${run.run_attempt} does not match the record's attempt ${record.run.attempt}`);
  if (run.head_branch !== 'main') fail(`run was on ${run.head_branch}, not main`);
  if (run.path !== WORKFLOW_PATH) fail(`run used ${run.path}`);
  if (run.conclusion !== 'success') fail(`run conclusion was ${run.conclusion}`);
  if (run.head_sha !== record.executionSha) fail('run head SHA is not the record\'s execution SHA');
  if (record.mode === 'original' && record.auditedSha !== record.executionSha) fail('an original audit must audit its own commit');
  if (record.mode === 'reverification' && record.auditedSha !== record.executionSha) {
    const cmp = await api.compare(record.auditedSha, record.executionSha);
    if (!['ahead', 'identical'].includes(cmp?.status)) fail('the audited commit is not at or before the execution commit');
  }
  const script = await api.file(SCRIPT_PATH, record.executionSha), workflow = await api.file(WORKFLOW_PATH, record.executionSha);
  if (script?.sha !== record.verifier?.scriptBlobSha || workflow?.sha !== record.verifier?.workflowBlobSha) fail('verifier files do not match the execution commit');
  return { ok: true };
}

/* ------------------------------------------------------------------ Entry ------------------------------------------------------------------ */

function summarise(mode, out, error) {
  const lines = [`## Cost IQ methodology governance: ${mode}`, '', `**Assurance level: ${ASSURANCE}.**`, ''];
  if (error) lines.push(`**FAILED:** ${error}`);
  else if (out.notApplicable) lines.push(`Not applicable: ${out.notApplicable}.`);
  else lines.push('| Rule | Result | Detail |', '|---|---|---|', ...out.results.map(r => `| ${r.rule} | ${r.ok ? 'pass' : 'FAIL'} | ${String(r.detail).replace(/\|/g, '\\|')} |`));
  return lines.join('\n') + '\n';
}

async function main(argv = process.argv.slice(2), env = process.env, deps = {}) {
  const mode = argv[0];
  const api = deps.api ?? createApi({ token: env.GITHUB_TOKEN, repo: env.GITHUB_REPOSITORY, baseUrl: env.GITHUB_API_URL || 'https://api.github.com' });
  const readJson = deps.readJson ?? (p => JSON.parse(fs.readFileSync(p, 'utf8')));
  const writeFile = deps.writeFile ?? ((p, s, append) => (append ? fs.appendFileSync(p, s) : fs.writeFileSync(p, s)));
  let out, error = null;
  try {
    if (mode === 'pr') out = await prMode(api, env, readJson(env.GITHUB_EVENT_PATH));
    else if (mode === 'audit') {
      out = await auditMode(api, env, env.GITHUB_EVENT_NAME === 'push' ? readJson(env.GITHUB_EVENT_PATH) : {});
      writeFile('evidence-record.json', JSON.stringify(out.record, null, 2) + '\n');
    } else if (mode === 'accept') {
      const record = readJson(env.RECORD_PATH);
      out = await acceptEvidence(api, record, await api.run(record?.run?.id));
      out.results = [{ rule: 'acceptance', ok: true, detail: `run ${record.run.id} accepted as evidence` }];
    } else throw new CheckError('usage: verify-cost-iq-approvals.cjs pr | audit | accept');
  } catch (e) {
    error = e instanceof CheckError ? e.message : `unexpected error: ${e?.message ?? e}`;
  }
  const text = summarise(mode, out, error);
  if (env.GITHUB_STEP_SUMMARY) writeFile(env.GITHUB_STEP_SUMMARY, text, true);
  (error ? console.error : console.log)(text);
  return error ? 1 : 0;
}

module.exports = { main, createApi, requireMainDefault, parseBlock, parseDecision, parseAdvisory, parseRoster, isGoverned, GOVERNED_FILES, GOVERNED_PREFIXES, VERSION_LOCK_FILES, RELEASE_AUTHORITY_FILES, checkD1, evaluateDecision, prMode, auditMode, acceptEvidence, actionPins, CheckError, ASSURANCE, ROSTER_PATH, WORKFLOW_PATH, SCRIPT_PATH };
if (require.main === module) main().then(code => { process.exitCode = code; });
