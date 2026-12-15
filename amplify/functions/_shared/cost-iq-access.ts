/**
 * Cost IQ access control (WP3; owner decisions OWN-1 to OWN-3, OD-1 to OD-6, D-1, D-2 and D-4 of 10 Dec 2026, and the
 * owner's decision of 15 Dec 2026 that Cost IQ follows the in-app Access Control screen).
 *
 * A Cost IQ consultant is a member of the Cognito Consultant group OR a user whom Access Control grants Cost IQ
 * ("Take assessment" or "Full", or cost-iq or '*' in their take list). Read-only ("view") permission does not make a
 * consultant. The grant is read on the server by withCostIqStaff from the saved permissions (access.ts), never from the
 * request. Everything below then treats a granted user exactly as a Consultant group member:
 *   - Staff are consultants or members of the Admin group. Everyone else is refused, including a bootstrap super-admin
 *     address with no group and no grant (OD-1). (15 Dec 2026: this replaces OWN-1's "Cognito groups only".)
 *   - Consultant work (creating, saving and completing assessments; evidence, feasibility and baseline inputs;
 *     recalculation; FinOps IQ link; AI narrative) needs a consultant and the caller's own record (OD-4, OD-5, I-2).
 *     An Admin who is also a consultant may not change another consultant's assessment (D-1).
 *   - Consultant-level data (Tier C, blueprint §5.1) needs a consultant, on the caller's own record or, for an
 *     Admin + consultant, on any record. Admins who are not consultants never receive it (OD-3, K-4).
 *   - Admins read every record at Tiers A and B for oversight (OD-3), soft-delete any record (OWN-3, D-2) and restore one
 *     (OD-6). A consultant may soft-delete their own unfinished assessment only (OD-2).
 *   - Client documents (PDF, CIO brief, CSV) of another user's assessment are for Admin + consultant only (D-4).
 *
 * Fail closed: when the saved permissions cannot be read, nobody gains consultant access from them. An Admin keeps
 * oversight only; a caller with no group is refused (503, access could not be checked).
 * The platform helpers in access.ts are unchanged for the other accelerators (I-4). Nothing in the request body, query or
 * headers is read here: only the claims the API's JWT authorizer verified and the saved permissions for that address.
 */
import type { APIGatewayProxyEventV2, APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from 'aws-lambda';
import { corsHeaders } from './http';
import { checkDomainRules, savedPermissions, type Permissions } from './access';

export interface CostIqIdentity { email: string; admin: boolean; consultant: boolean }

const adminGroup = () => process.env.ADMIN_GROUP || 'Admin';
const consultantGroup = () => process.env.CONSULTANT_GROUP || 'Consultant';

/**
 * The caller's Cognito groups, from any form the claim arrives in: a JSON array, API Gateway's "[Admin Consultant]",
 * a comma-separated "Admin,Consultant", a single "Admin", or a JSON-encoded array string. One parser for every Cost IQ
 * check (S-08). Group names are matched exactly; a name is never inferred from another.
 */
export function cognitoGroups(event: APIGatewayProxyEventV2): string[] {
  const claims = (event as APIGatewayProxyEventV2WithJWTAuthorizer).requestContext?.authorizer?.jwt?.claims;
  const raw = claims?.['cognito:groups'] as unknown;
  if (Array.isArray(raw)) return raw.map(g => String(g).trim()).filter(Boolean);
  const text = String(raw ?? '').trim();
  if (!text) return [];
  if (text.startsWith('[') && text.includes('"')) {
    try { const parsed = JSON.parse(text); if (Array.isArray(parsed)) return parsed.map(g => String(g).trim()).filter(Boolean); } catch { /* fall through */ }
  }
  return text.replace(/^\[|\]$/g, '').split(/[\s,]+/).map(g => g.replace(/^"|"$/g, '')).filter(Boolean);
}

/**
 * Whether saved Access Control permissions make the user a Cost IQ consultant (owner decision, 15 Dec 2026): Cost IQ's
 * "Take assessment" or "Full" flag, or cost-iq or '*' in the take list. Only a literal true counts. The view list, other
 * accelerators' grants (aliases included) and the edit permission do not.
 */
export function grantsCostIqConsultant(p: Permissions | null | undefined): boolean {
  if (!p || typeof p !== 'object') return false;
  const acc = p.accelerators?.['cost-iq'];
  if (acc && (acc.take === true || acc.full === true)) return true;
  return Array.isArray(p.take) && (p.take.includes('cost-iq') || p.take.includes('*'));
}

/** Requests whose caller withCostIqStaff found granted in Access Control. Set only there, after reading the saved permissions. */
const accessGranted = new WeakSet<object>();

/**
 * The verified caller and their Cost IQ roles, or null with no verified address. A consultant is in the Consultant group,
 * or was found granted in Access Control by withCostIqStaff for this request. Called without that guard (as in unit
 * tests of a bare handler), only the group counts.
 */
export function costIqIdentity(event: APIGatewayProxyEventV2): CostIqIdentity | null {
  const claims = (event as APIGatewayProxyEventV2WithJWTAuthorizer).requestContext?.authorizer?.jwt?.claims;
  const email = String(claims?.email || '').trim().toLowerCase();
  if (!email) return null;
  const groups = cognitoGroups(event);
  return { email, admin: groups.includes(adminGroup()), consultant: groups.includes(consultantGroup()) || accessGranted.has(event) };
}

export const isStaff = (who: CostIqIdentity | null): who is CostIqIdentity => !!who && (who.admin || who.consultant);

const owns = (who: CostIqIdentity, record: { respondentEmail?: string | null }) =>
  !!record.respondentEmail && String(record.respondentEmail).trim().toLowerCase() === who.email;

/** Tier A and B (§5.2 rows 6, 7): the owner, or an Admin for oversight. */
export const canRead = (who: CostIqIdentity, record: { respondentEmail?: string | null }) => owns(who, record) || who.admin;

/** Tier C (§5.2 row 8): a Consultant on their own record, or an Admin + Consultant on any. Never an Admin alone. */
export const canReadTierC = (who: CostIqIdentity, record: { respondentEmail?: string | null }) => who.consultant && (owns(who, record) || who.admin);

/** Consulting activities (§5.2 rows 3, 9 to 14): a Consultant on their own record only (OD-4, OD-5, D-1). */
export const canChange = (who: CostIqIdentity, record: { respondentEmail?: string | null }) => who.consultant && owns(who, record);

/** Soft delete (§5.2 rows 15 to 17): an Admin on any record (OWN-3, D-2); a Consultant on their own unfinished one (OD-2). */
export const canSoftDelete = (who: CostIqIdentity, record: { respondentEmail?: string | null; status?: string | null }) =>
  who.admin || (who.consultant && owns(who, record) && record.status !== 'completed');

/** Restore (§5.2 row 18): Admins only, even for the owner's own draft (OD-6, I-3). */
export const canRestore = (who: CostIqIdentity) => who.admin;

/** Consultant edition (§5.2 row 21): Tier C rule. */
export const canConsultantEdition = canReadTierC;

/**
 * The FinOps IQ result linked to a Cost IQ assessment (owner decision on review finding L-2, Option A): the caller's own
 * only, whatever their groups. Admin access to another user's Cost IQ assessment does not extend to importing another
 * user's FinOps IQ engagement, so an Admin + Consultant is held to the same rule as any Consultant.
 */
export const canLinkFinOpsSource = (who: CostIqIdentity, source: { respondentEmail?: string | null }) => owns(who, source);

/** Client PDF, CIO brief and CSV (§5.2 rows 22, 23): the owner, or an Admin + Consultant on another's record (D-4). */
export const canClientDocuments = (who: CostIqIdentity, record: { respondentEmail?: string | null }) => owns(who, record) || (who.admin && who.consultant);

/** Oversight list and audit trail (§5.2 rows 5, 20): Admins. */
export const canOversee = (who: CostIqIdentity) => who.admin;

/** A reason for a governed change: required, 5 to 500 characters once control characters are removed. */
export const REASON_MIN = 5;
export const REASON_MAX = 500;
export function parseReason(raw: unknown): { ok: true; reason: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') return { ok: false, error: 'reason_required' };
  const reason = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (reason.length < REASON_MIN) return { ok: false, error: 'reason_required' };
  if (reason.length > REASON_MAX) return { ok: false, error: 'reason_too_long' };
  return { ok: true, reason };
}

/** Consultant-only answer keys (consultant-inputs.json: BASE:, EV:, FEAS:). */
export const CONSULTANT_KEY = /^(?:BASE|EV|FEAS):/;

const strip = (json: string | null | undefined, fn: (v: any) => void): string | null | undefined => {
  if (!json) return json;
  try { const v = JSON.parse(json); fn(v); return JSON.stringify(v); } catch { return null; }
};

/**
 * The record as a reader without Tier C may see it (K-4): consultant answer keys, measured lever figures, the FinOps IQ
 * link detail, the AI narrative and its switch, and the evidence, feasibility and spend-split parts of the result are
 * removed. Administrative metadata (Tier A) and client-level content (Tier B) are kept.
 *
 * Which FinOps IQ result is linked (finopsAssessmentId) is part of the link detail, so it is Tier C as well.
 *
 * subjectiveJson, classified (WP3 review): it holds the optional "Additional context" note the consultant types beside a
 * question, keyed by the question id. A note on a client question is client context and has the same tier as that
 * question's answer: Tier B. A note on a consultant-only question (BASE:, EV:, FEAS:) is consultant-confidential: Tier C,
 * removed here like the answer it belongs to.
 */
export function withoutTierC<T extends Record<string, any>>(record: T): T {
  const out: Record<string, any> = { ...record };
  const dropConsultantKeys = (a: any) => { for (const k of Object.keys(a ?? {})) if (CONSULTANT_KEY.test(k)) delete a[k]; };
  out.answersJson = strip(out.answersJson, dropConsultantKeys);
  out.subjectiveJson = strip(out.subjectiveJson, dropConsultantKeys);
  out.resultJson = strip(out.resultJson, r => {
    for (const f of r?.findings ?? []) if (f && typeof f === 'object') delete f.consultant;
    for (const o of r?.opportunities ?? []) if (o?.economic && typeof o.economic === 'object') delete o.economic.missingEvidence;
    if (r?.evidence && typeof r.evidence === 'object') { delete r.evidence.levels; delete r.evidence.findingEvidence; }
    if (r?.weighting && typeof r.weighting === 'object') { delete r.weighting.split; delete r.weighting.splitTotal; delete r.weighting.weights; }
  });
  // calculationsJson is replaced by its revision list (Tier A) in publicRecord, which runs after this.
  for (const k of ['leverEvidenceJson', 'spendConfirmationJson', 'finopsAssessmentId', 'finopsSummaryJson', 'narrativeJson', 'aiEnabled']) delete out[k];
  return out as T;
}

/** Tier C field names and markers a non-Consultant response must never contain (used by the tests' key scan). */
export const TIER_C_MARKERS = ['"BASE:', '"EV:', '"FEAS:', 'leverEvidenceJson', 'spendConfirmationJson', 'finopsAssessmentId', 'finopsSummaryJson', 'narrativeJson', '"aiEnabled"', 'findingEvidence', '"consultant":', 'missingEvidence', 'splitTotal'];

/**
 * The Cost IQ route guard, in place of the platform's accelerator check: a verified address (401 otherwise), not blocked
 * by the platform's domain rules (access.ts) (fail closed: 503 when they cannot be read), and staff (403 otherwise).
 * A caller outside the Consultant group is checked against the saved Access Control permissions (owner decision of
 * 15 Dec 2026); when they cannot be read, an Admin continues without consultant access and anyone else gets 503.
 * SUPER_ADMIN_EMAILS is not read (OD-1).
 */
export function withCostIqStaff(inner: (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResultV2>) {
  return async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
    if ((event.requestContext?.http?.method || '') === 'OPTIONS') return inner(event);
    const deny = (statusCode: number, error: string, message: string): APIGatewayProxyResultV2 => ({
      statusCode, headers: corsHeaders(event, 'OPTIONS,GET,POST'), body: JSON.stringify({ ok: false, error, message })
    });
    accessGranted.delete(event);
    const who = costIqIdentity(event);
    if (!who) return deny(401, 'authentication_required', 'Sign in to use this accelerator.');
    let domain: { allowed: boolean; reason?: string };
    try { domain = await checkDomainRules(who.email); }
    catch { domain = { allowed: false, reason: 'rules_unavailable' }; }
    if (!domain.allowed) {
      if (domain.reason === 'rules_unavailable') return deny(503, 'access_check_unavailable', 'Access could not be checked. Please try again.');
      return deny(403, 'account_blocked', 'Access for this account has been withdrawn. Contact your administrator.');
    }
    if (!who.consultant) {
      let granted = false;
      try { granted = grantsCostIqConsultant(await savedPermissions(who.email)); }
      catch (err: any) {
        console.error('[cost-iq-access] saved permissions unavailable:', err?.message);
        if (!who.admin) return deny(503, 'access_check_unavailable', 'Access could not be checked. Please try again.');
      }
      if (granted) accessGranted.add(event);
    }
    if (!isStaff(costIqIdentity(event))) return deny(403, 'cost_iq_staff_required', 'Cost IQ needs Cost IQ access in Access Control, or the Consultant role. Contact your administrator.');
    return inner(event);
  };
}
