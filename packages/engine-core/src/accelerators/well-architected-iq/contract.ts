/**
 * Request contract for Well-Architected IQ (W2), shared by the evaluate-well-architected-iq function and the tests.
 * Returns every problem at once. Design: docs/well-architected-iq/W2-DESIGN.md section 6.
 *
 * Rejects unknown question ids and questions the set-up does not ask (scope, mode, AI profile); options a question
 * does not have and levels outside 0-4; rating and Not applicable answers without a rationale; Not applicable where
 * the catalogue does not allow it; byCloud entries for clouds not in scope; document evidence without a reference;
 * follow-ups that are not offered; unknown fields; and oversized payloads.
 *
 * W3a (W3-DESIGN.md): collector bundles are checked (shape, aggregates only, digest, age). Automated evidence is
 * accepted only where a verified cloud signal shows at least the stated level, so a typed answer cannot pass as checked
 * in the cloud. An answer that differs from a level the cloud data proposes needs an override reason (E3).
 */
import { CLOUDS } from './catalogue';
import {
  AI_USES, INDUSTRIES, REGIONS, QUESTION, questionPlan, followUpsAsked,
  type WaiqInput, type WaiqSetup, type AnswerCore, type Cloud
} from './evaluate';
import { checkBundle, readCloudData, type Bundle, type ConnectorKey } from './collector';
import { BFSI, UNKNOWN_SUPERVISOR } from './overlay';

export type WaiqParseResult = { ok: true; value: WaiqInput } | { ok: false; errors: string[] };

export const LIMITS = { bodyBytes: 256_000, rationale: 1000, document: 300 } as const;
const MODES = ['executive', 'workshop'];
const SCOPES = ['estate', 'workload'];

const isObject = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (a: readonly string[]) => a.join(', ');
const isDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));

function checkKeys(o: Record<string, any>, allowed: string[], path: string, errors: string[]) {
  for (const k of Object.keys(o)) if (!allowed.includes(k)) errors.push(`${path}.${k}: unknown field`);
}

function checkSetup(s: unknown, errors: string[]): s is WaiqSetup {
  if (!isObject(s)) { errors.push('setup: expected an object with mode, scope, clouds and aiUse'); return false; }
  const before = errors.length;
  checkKeys(s, ['mode', 'scope', 'clouds', 'cloudShares', 'aiUse', 'industry', 'regions', 'bfsi'], 'setup', errors);
  if (!MODES.includes(s.mode)) errors.push(`setup.mode: expected one of ${list(MODES)}`);
  if (!SCOPES.includes(s.scope)) errors.push(`setup.scope: expected one of ${list(SCOPES)}`);
  if (!AI_USES.includes(s.aiUse)) errors.push(`setup.aiUse: expected one of ${list(AI_USES)}`);
  const cloudsOk = Array.isArray(s.clouds) && s.clouds.length > 0 && s.clouds.every((c: any) => (CLOUDS as readonly string[]).includes(c)) && new Set(s.clouds).size === s.clouds.length;
  if (!cloudsOk) errors.push(`setup.clouds: expected one or more of ${list(CLOUDS)}, without repeats`);
  if (s.cloudShares !== undefined) {
    if (!isObject(s.cloudShares)) errors.push('setup.cloudShares: expected a share per cloud');
    else if (cloudsOk) {
      checkKeys(s.cloudShares, s.clouds, 'setup.cloudShares', errors);
      const vals = s.clouds.map((c: string) => s.cloudShares[c]);
      if (vals.some((v: any) => typeof v !== 'number' || !Number.isFinite(v) || v <= 0 || v > 1)) errors.push('setup.cloudShares: expected a share above 0 and at most 1 for every cloud in scope');
      else if (Math.abs(vals.reduce((t: number, v: number) => t + v, 0) - 1) > 0.001) errors.push('setup.cloudShares: shares must sum to 1');
    }
  }
  if (s.industry !== undefined && !INDUSTRIES.includes(s.industry)) errors.push(`setup.industry: expected one of ${list(INDUSTRIES)}`);
  if (s.regions !== undefined && !(Array.isArray(s.regions) && s.regions.every((r: any) => (REGIONS as readonly string[]).includes(r)) && new Set(s.regions).size === s.regions.length)) {
    errors.push(`setup.regions: expected a list without repeats from ${list(REGIONS)}`);
  }
  if (s.bfsi !== undefined) checkOverlaySetup(s, errors);
  return errors.length === before;
}

/** The BFSI overlay's set-up answers (W5-DESIGN section 5): asked only for the industry, never scored. */
function checkOverlaySetup(s: Record<string, any>, errors: string[]) {
  const b = s.bfsi;
  if (s.industry !== BFSI.industry) { errors.push('setup.bfsi: given only when industry is bfsi'); return; }
  if (!isObject(b)) { errors.push('setup.bfsi: expected an object with entityTypes, supervisors, cardData, secRegistrant and doraScope'); return; }
  checkKeys(b, ['entityTypes', 'supervisors', 'cardData', 'secRegistrant', 'doraScope'], 'setup.bfsi', errors);
  const ids = (xs: Array<{ id: string }>) => xs.map(x => x.id);
  const listOf = (v: unknown, allowed: string[], path: string) => {
    if (v === undefined) return;
    if (!(Array.isArray(v) && v.length > 0 && v.every(x => allowed.includes(x)) && new Set(v).size === v.length)) errors.push(`${path}: expected one or more of ${list(allowed)}, without repeats`);
  };
  listOf(b.entityTypes, ids(BFSI.setup.entityTypes), 'setup.bfsi.entityTypes');
  listOf(b.supervisors, [...ids(BFSI.setup.supervisors), UNKNOWN_SUPERVISOR], 'setup.bfsi.supervisors');
  if (Array.isArray(b.supervisors) && b.supervisors.includes(UNKNOWN_SUPERVISOR) && b.supervisors.length > 1) errors.push(`setup.bfsi.supervisors: '${UNKNOWN_SUPERVISOR}' stands alone`);
  for (const k of ['cardData', 'secRegistrant', 'doraScope'] as const)
    if (b[k] !== undefined && !ids(BFSI.setup[k]).includes(b[k])) errors.push(`setup.bfsi.${k}: expected one of ${list(ids(BFSI.setup[k]))}`);
}

function checkCore(q: any, a: unknown, path: string, errors: string[], allowFollowUps: boolean, allowByCloud: boolean) {
  if (!isObject(a)) { errors.push(`${path}: expected an object with value`); return; }
  checkKeys(a, ['value', 'evidence', 'document', 'rationale', 'overrideReason', ...(allowByCloud ? ['byCloud'] : []), ...(allowFollowUps ? ['followUps'] : [])], path, errors);
  const v = a.value;
  const text = (x: unknown, max: number) => typeof x === 'string' && x.trim().length >= 3 && x.length <= max;
  if (a.rationale !== undefined && !text(a.rationale, LIMITS.rationale)) errors.push(`${path}.rationale: expected text of 3 to ${LIMITS.rationale} characters`);
  if (a.document !== undefined && !text(a.document, LIMITS.document)) errors.push(`${path}.document: expected a reference of 3 to ${LIMITS.document} characters`);
  if (a.overrideReason !== undefined && !text(a.overrideReason, LIMITS.rationale)) errors.push(`${path}.overrideReason: expected text of 3 to ${LIMITS.rationale} characters`);
  if (v === 'unknown' || v === 'na') {
    if (a.evidence !== undefined || a.document !== undefined) errors.push(`${path}: ${v === 'na' ? 'Not applicable' : 'Unknown'} takes no evidence`);
    if (v === 'na') {
      if (!q.notApplicable) errors.push(`${path}.value: Not applicable is not allowed for ${q.id}`);
      else if (q.notApplicable.perCloudOnly && allowByCloud) errors.push(`${path}.value: Not applicable is given per cloud for ${q.id} (byCloud), not for the whole answer`);
      else if (a.rationale === undefined) errors.push(`${path}.rationale: Not applicable needs a rationale`);
    }
    return;
  }
  if (q.type === 'objective') {
    if (!q.options.some((o: any) => o.id === v)) errors.push(`${path}.value: expected one of ${list(q.options.map((o: any) => o.id))}, unknown${q.notApplicable ? ' or na' : ''}`);
  } else {
    if (!(Number.isInteger(v) && v >= 0 && v <= 4)) errors.push(`${path}.value: expected a level from 0 to 4, unknown${q.notApplicable ? ' or na' : ''}`);
    if (a.rationale === undefined) errors.push(`${path}.rationale: a rating needs a rationale`);
  }
  // Automated evidence is checked against the cloud data once every answer is read (checkCloudData).
  if (a.evidence !== undefined && !['stated', 'document', 'automated'].includes(a.evidence)) errors.push(`${path}.evidence: expected stated, document or automated`);
  if (a.evidence === 'document' && a.document === undefined) errors.push(`${path}.document: document evidence needs a reference`);
  if (a.document !== undefined && a.evidence !== 'document') errors.push(`${path}.document: a reference goes with evidence 'document'`);
}

/** Per question and cloud: automated evidence needs a verified, current signal showing at least the stated level. */
function checkCloudData(body: any, setup: WaiqSetup, asked: Set<string>, errors: string[], verifiedRules?: string[]) {
  const bundles: Bundle[] = body.bundles ?? [];
  const cd = bundles.length ? readCloudData(bundles, body.assessedOn, verifiedRules ? id => verifiedRules.includes(id) : undefined) : null;
  for (const [qid, a] of Object.entries(body.answers as Record<string, any>)) {
    const q: any = QUESTION.get(qid);
    if (!q || !asked.has(qid) || !isObject(a)) continue;
    const cores: Array<{ core: AnswerCore; path: string; clouds: Cloud[] }> = [];
    const own = setup.clouds.filter(c => !isObject(a.byCloud) || a.byCloud[c] === undefined);
    if (own.length) cores.push({ core: a as AnswerCore, path: `answers.${qid}`, clouds: own });
    if (isObject(a.byCloud)) for (const [c, ca] of Object.entries(a.byCloud)) if (isObject(ca) && setup.clouds.includes(c as Cloud)) cores.push({ core: ca as AnswerCore, path: `answers.${qid}.byCloud.${c}`, clouds: [c as Cloud] });
    for (const { core, path, clouds } of cores) {
      const level = typeof core.value === 'number' ? core.value : q.type === 'objective' ? q.options.find((o: any) => o.id === core.value)?.maturity : undefined;
      if (core.evidence === 'automated') {
        for (const cloud of clouds) {
          const r = cd?.range(q.control, cloud);
          if (!r) errors.push(`${path}.evidence: automated evidence needs current cloud data for ${q.control} on ${cloud}`);
          else if (!r.verified) errors.push(`${path}.evidence: the collector checks for ${q.control} are not yet verified against a test account, so they cannot count as evidence`);
          else if (level === undefined || level > r.min) errors.push(`${path}.evidence: cloud data on ${cloud} shows at least level ${r.min}, not the stated level`);
        }
      }
    }
  }
}

export function parseWellArchitectedIqInput(body: unknown, opts: { bodyBytes?: number; verifiedRules?: string[]; connectorKeys?: readonly ConnectorKey[] } = {}): WaiqParseResult {
  const errors: string[] = [];
  const size = opts.bodyBytes ?? new TextEncoder().encode(JSON.stringify(body ?? null)).length;
  if (size > LIMITS.bodyBytes) return { ok: false, errors: [`request: larger than ${LIMITS.bodyBytes} bytes`] };
  if (!isObject(body)) return { ok: false, errors: ['request: expected an object with setup and answers'] };
  checkKeys(body, ['setup', 'answers', 'assessedOn', 'bundles'], 'request', errors);
  if (!isDate(body.assessedOn)) errors.push('assessedOn: expected a date (YYYY-MM-DD), set by the server');
  const setupOk = checkSetup(body.setup, errors);
  if (!isObject(body.answers)) { errors.push('answers: expected an object keyed by question id'); return { ok: false, errors }; }
  if (!setupOk) return { ok: false, errors };
  let bundlesOk = true;
  if (body.bundles !== undefined) {
    const before = errors.length;
    if (!Array.isArray(body.bundles) || body.bundles.length > CLOUDS.length) errors.push(`bundles: expected a list of at most ${CLOUDS.length} collector bundles`);
    else {
      body.bundles.forEach((b: unknown, i: number) => errors.push(...checkBundle(b, `bundles[${i}]`, (body.setup as WaiqSetup).clouds, body.assessedOn, { connectorKeys: opts.connectorKeys })));
      const cl = body.bundles.map((b: any) => b?.cloud);
      if (new Set(cl).size !== cl.length) errors.push('bundles: one bundle per cloud');
    }
    bundlesOk = errors.length === before;
  }

  const setup = body.setup as WaiqSetup;
  const plan = questionPlan(setup);
  const asked = new Set(plan.questions.map(q => q.id));
  const why = (control: string) =>
    plan.notInScope.includes(control) ? `not in ${setup.scope} scope`
      : plan.notInMode.includes(control) ? `not asked in ${setup.mode} mode`
        : plan.notAssessed.includes(control) ? 'not assessed when aiUse is none'
          : 'reported as advice only when aiUse is pilots';
  for (const [qid, a] of Object.entries(body.answers)) {
    const q: any = QUESTION.get(qid);
    const path = `answers.${qid}`;
    if (!q) { errors.push(`${path}: unknown question`); continue; }
    if (!asked.has(qid)) { errors.push(`${path}: ${why(q.control)}`); continue; }
    checkCore(q, a, path, errors, true, true);
    if (!isObject(a)) continue;
    if (a.byCloud !== undefined) {
      if (!isObject(a.byCloud)) errors.push(`${path}.byCloud: expected an answer per cloud`);
      else for (const [cloud, ca] of Object.entries(a.byCloud)) {
        if (!setup.clouds.includes(cloud as any)) { errors.push(`${path}.byCloud.${cloud}: cloud not in scope`); continue; }
        checkCore(q, ca, `${path}.byCloud.${cloud}`, errors, false, false);
      }
      if (q.notApplicable?.perCloudOnly && setup.clouds.every((c: string) => (a.byCloud as any)[c]?.value === 'na')) {
        errors.push(`${path}.byCloud: Not applicable cannot cover every cloud in scope for ${q.id}`);
      }
    }
    if (a.followUps !== undefined) {
      if (!isObject(a.followUps)) { errors.push(`${path}.followUps: expected follow-up id to option id`); continue; }
      const offered = followUpsAsked(q, setup, a as any);
      for (const [fid, o] of Object.entries(a.followUps)) {
        const f = offered.find(x => x.id === fid);
        if (!f) { errors.push(`${path}.followUps.${fid}: not offered for this answer and set-up`); continue; }
        if (!f.options.some(x => x.id === o)) errors.push(`${path}.followUps.${fid}: expected one of ${list(f.options.map(x => x.id))}`);
      }
    }
  }
  if (bundlesOk && isDate(body.assessedOn)) checkCloudData(body, setup, asked, errors, opts.verifiedRules);
  return errors.length ? { ok: false, errors } : { ok: true, value: body as unknown as WaiqInput };
}
