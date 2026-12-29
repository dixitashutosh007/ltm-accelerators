/**
 * GET and POST /api/well-architected-iq/scan: the API of the live connectors (Well-Architected IQ W6a for AWS, W6b for
 * Azure and Google Cloud; W6-DESIGN.md sections 5, 6, 11 and 13). It exists only when live scans are switched on
 * (LTM_WAIQ_LIVE_SCANS=enabled, amplify/config.ts).
 *
 *   GET                         whether live scans are on, for which clouds, and the LTM roles the client's setup must trust
 *   GET  ?scan=<id>             a scan's progress; once complete, the signed bundle while it is held, and the receipt
 *   GET  ?authorisation=<id>    an authorisation recorded earlier, with the client's setup file again
 *   POST {action: 'authorise'}  records the client's authorisation; returns its external ID, role name and setup file
 *   POST {action: 'start'}      checks the authorisation, the account and the role, then starts the scan job
 *   POST {action: 'collected'}  deletes the held bundle once the page has it
 *   POST {action: 'teardown'}   records that the client reported the setup removed (not verified by LTM)
 *
 * Only LTM consultants may authorise, start or follow a scan, and only their own. No credential reaches this service: the
 * scan job assumes the client's role, or signs in with LTM's federated token, in its own build. The client's account,
 * tenant or organisation id is never kept in the scan or authorisation record, only its keyed hash, the same hash the
 * collector writes into the bundle (practice review D5), so the job can check the bundle's scope. The ids a scan job needs
 * to sign in are kept on its job item only, which is deleted when the job ends (two hours at most); the table's
 * point-in-time backups keep deleted items for 7 days (W6c V4).
 *
 * An authorisation needs the reference and SHA-256 digest of the client's signed Live scan authorisation form, and an
 * answer to the restricted-client question: "yes" or "not known" refuses live scans unless a clearance is recorded
 * (W6c V22, V24).
 *
 * Azure and Google Cloud are offered only once outbound identity federation is on in LTM's AWS account (W6-DESIGN M1):
 * the service reads LTM's issuer with iam:GetOutboundWebIdentityFederationInfo.
 */
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2, APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { CodeBuildClient, StartBuildCommand, BatchGetBuildsCommand } from '@aws-sdk/client-codebuild';
import { IAMClient, GetOutboundWebIdentityFederationInfoCommand } from '@aws-sdk/client-iam';
import { corsHeaders } from '../_shared/http';
import { withAcceleratorAccess, isConsultant, caller } from '../_shared/access';
import { COLLECTOR_RULES } from '../../../packages/engine-core/src/accelerators/well-architected-iq';
import { dynamoScanStore, type ScanStore, type Item } from './store';
import { setupTemplate, TEARDOWN } from './template';
import { azureSetupScript, azureTeardownScript, gcpSetupScript, gcpTeardownScript, gcpPoolId, AZURE_TEARDOWN, GCP_TEARDOWN, GCP_PROVIDER_ID } from './scripts';

/** The client's authorisation is valid for 14 days from the date the client gave it (W6-DESIGN section 5). */
export const AUTHORISATION_DAYS = 14;
export const MAX_SCANS_PER_AUTHORISATION = 5;
/**
 * Authorisations and scan records are kept for the platform's audit retention, 24 months after the last change (Cost IQ
 * PLAN CD2; docs/platform/ACCESS-AND-SESSIONS-PLAN.md, owner decision of 5 Nov 2026), as evidence of what the client
 * authorised and what LTM did. The purpose and period are on counsel's list (W6C-REVIEW section 4).
 */
export const RETENTION_DAYS = 730;
export const BUNDLE_HOURS = 24;
const JOB_HOURS = 2;
const BODY_LIMIT = 8_000;
const ENDED = new Set(['SUCCEEDED', 'FAILED', 'FAULT', 'TIMED_OUT', 'STOPPED']);

export interface ScanBuilds {
  /** Starts one build for the scan; returns its build id. */
  start(scanId: string): Promise<string>;
  /** The build's status as CodeBuild reports it, or null when it cannot be read. */
  status(buildId: string): Promise<string | null>;
}
export function codeBuildScans(project: string, client: { send(c: unknown): Promise<any> } = new CodeBuildClient({})): ScanBuilds {
  return {
    async start(scanId) {
      const out = await client.send(new StartBuildCommand({ projectName: project, environmentVariablesOverride: [{ name: 'WAIQ_SCAN_ID', value: scanId, type: 'PLAINTEXT' }] }));
      return String(out.build?.id ?? '');
    },
    async status(buildId) {
      const out = await client.send(new BatchGetBuildsCommand({ ids: [buildId] }));
      return out.builds?.[0]?.buildStatus ?? null;
    }
  };
}

export type FederatedCloud = 'azure' | 'gcp';
/** A federated cloud's scan job: its CodeBuild project, and its own role, which is the subject of LTM's token. */
export interface FederatedJob { subject: string; builds: ScanBuilds }
export interface ScanDeps {
  store: ScanStore; builds: ScanBuilds; now: () => Date; principalArn: string; signingKeyArn: string;
  /** The Azure and Google Cloud scan jobs (W6b); absent where they are not deployed. */
  federated?: Partial<Record<FederatedCloud, FederatedJob>>;
  /** LTM's outbound identity federation issuer, or null while federation is off. */
  issuer?: () => Promise<string | null>;
}

const ISSUER = /^https:\/\/[a-z0-9-]+\.tokens\.sts\.global\.api\.aws$/;
/** LTM's issuer, read once an hour (once every five minutes while federation is off, so switching it on shows soon). */
export function federationIssuer(client: { send(c: unknown): Promise<any> } = new IAMClient({})) {
  let cached: { value: string | null; until: number } | null = null;
  return async (): Promise<string | null> => {
    if (cached && cached.until > Date.now()) return cached.value;
    let value: string | null = null;
    try {
      const out = await client.send(new GetOutboundWebIdentityFederationInfoCommand({}));
      value = out?.JwtVendingEnabled !== false && typeof out?.IssuerIdentifier === 'string' && ISSUER.test(out.IssuerIdentifier) ? out.IssuerIdentifier : null;
    } catch (err: any) {
      if (err?.name !== 'FeatureDisabledException') console.error('[WaiqScan] the federation issuer could not be read', { error: err?.name });
    }
    cached = { value, until: Date.now() + (value ? 3_600_000 : 300_000) };
    return value;
  };
}
let deps: ScanDeps | null = null;
/** Tests and the local server replace the table, the builds and the clock. */
export function setScanDeps(d: ScanDeps | null) { deps = d; }
function current(): ScanDeps {
  if (deps) return deps;
  const table = process.env.WAIQ_SCAN_TABLE, project = process.env.WAIQ_SCAN_PROJECT;
  if (!table || !project || !process.env.WAIQ_SCAN_PRINCIPAL) throw new Error('live scan settings missing');
  const federated: Partial<Record<FederatedCloud, FederatedJob>> = {};
  for (const [cloud, key] of [['azure', 'AZURE'], ['gcp', 'GCP']] as const) {
    const p = process.env[`WAIQ_${key}_SCAN_PROJECT`], s = process.env[`WAIQ_${key}_SCAN_PRINCIPAL`];
    if (p && s) federated[cloud] = { subject: s, builds: codeBuildScans(p) };
  }
  return deps = {
    store: dynamoScanStore(table), builds: codeBuildScans(project), now: () => new Date(),
    principalArn: process.env.WAIQ_SCAN_PRINCIPAL, signingKeyArn: process.env.WAIQ_SIGNING_KEY_ARN ?? '',
    federated, issuer: federationIssuer()
  };
}

/* ------------------------------------------------------------------ checks */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ACCOUNT = /^\d{12}$/;
const ENGAGEMENT_KEY = /^[0-9a-f]{16,64}$/;
/** Only a role the setup template made: ltm-waiq-scan- and eight hex digits, in the commercial AWS partition, as LTM's scan role is. */
const ROLE_ARN = /^arn:aws:iam::(\d{12}):role\/(ltm-waiq-scan-[0-9a-f]{8})$/;
const REGION = /^(af|ap|ca|eu|il|me|mx|sa|us)-[a-z]+-\d$/;
const CONTROL = /[\u0000-\u001f\u007f]/g;
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const REFERENCE = /^[A-Za-z0-9][A-Za-z0-9._\/-]{0,63}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const RESTRICTED = ['no', 'yes', 'unknown'];
const ORGANIZATION = /^\d{1,20}$/;
const PROJECT_NUMBER = /^\d{6,20}$/;
/** The service account the Google Cloud setup script creates: ltm-waiq-scan- and eight hex digits, in the client's project. */
const SERVICE_ACCOUNT = /^(ltm-waiq-scan-[0-9a-f]{8})@[a-z][a-z0-9-]{4,28}[a-z0-9]\.iam\.gserviceaccount\.com$/;
const CLOUD_NAMES: Record<string, string> = { aws: 'AWS', azure: 'Microsoft Azure', gcp: 'Google Cloud' };

/** The collector's keyed hash of a scope id (collect-aws.py scope_hash): the first 16 hex digits of HMAC-SHA256. */
export const scopeHash = (scopeId: string, engagementKey: string) => createHmac('sha256', engagementKey).update(scopeId).digest('hex').slice(0, 16);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(CONTROL, ' ').trim() : '').slice(0, max + 1);
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
const addDays = (t: Date, days: number) => new Date(t.getTime() + days * 86_400_000);
const iso = (t: Date) => t.toISOString().replace(/\.\d{3}Z$/, 'Z');
const epoch = (t: Date) => Math.floor(t.getTime() / 1000);

function who(event: APIGatewayProxyEventV2) {
  const claims = (event as APIGatewayProxyEventV2WithJWTAuthorizer).requestContext?.authorizer?.jwt?.claims;
  const user = String(claims?.sub || '');
  return user ? { user, role: caller(event)?.admin ? 'admin' : 'consultant' } : null;
}

/* ------------------------------------------------------------------ what the page and the client see */

/** The rule ids a scan ran, with the provider actions they call (from collector-rules.json), for the receipt. */
function permissionsUsed(rules: string[]) {
  const byId = new Map(COLLECTOR_RULES.rules.map(r => [r.id, r]));
  return rules.map(id => ({ rule: id, actions: [...new Set((byId.get(id)?.calls ?? []).flatMap(c => String(c.action).split(/[,\s]+/).filter(Boolean)))].sort() }));
}

const SCAN_FIELDS = ['scanId', 'cloud', 'status', 'requestedAt', 'startedAt', 'finishedAt', 'reason', 'precheck', 'accessGrantedAt', 'ltmTokenExpiresAt', 'accessExpiresAt',
  'accessEndedAt', 'collector', 'permissions', 'counts', 'digest', 'bundleHeld', 'collectedAt', 'teardownReportedByClientAt'] as const;
export function scanView(rec: Item) {
  return Object.fromEntries(SCAN_FIELDS.filter(k => rec[k] !== undefined).map(k => [k, rec[k]]));
}

/** How long access can last after the scan, per cloud (W6c V6; CLM-WAF-319, 342, 348, 349). */
const EXPIRY_BASIS: Record<string, string> = {
  aws: "the role session's end; revoking the role's sessions denies it sooner",
  azure: 'the end of the scan plus 90 minutes: Azure access tokens already issued stay valid until they expire, up to 90 minutes after issue',
  gcp: 'the end of the scan plus 30 minutes: Google access tokens already issued cannot be revoked and last 30 minutes'
};

/** The client's scan receipt: the audit record's fields (W6-DESIGN section 6), nothing more. */
export function receipt(rec: Item) {
  const a = (rec.authorisation ?? {}) as Item, access = (rec.access ?? {}) as Item;
  return {
    format: 'waiq-scan-receipt', version: 1,
    scan: { scanId: rec.scanId, authorisationId: rec.authorisationId, requestedAt: rec.requestedAt, startedAt: rec.startedAt ?? null, finishedAt: rec.finishedAt ?? null, status: rec.status, reason: rec.reason ?? null },
    runBy: rec.runBy,
    authorisation: { authoriserRole: a.authoriserRole, authorisedOn: a.authorisedOn, validUntil: a.validUntil, billing: rec.billingAuthorised === true,
      signedForm: a.signedForm ?? null },
    scope: { cloud: rec.cloud, kind: rec.scopeKind, hash: rec.scopeHash },
    access: {
      method: access.method, roleReference: access.roleRef, ...(access.method === 'assume-role' ? { checkWithoutExternalId: rec.precheck ?? null } : { signIn: rec.precheck ?? null }),
      grantedAt: rec.accessGrantedAt ?? null, ltmTokenExpiresAt: rec.ltmTokenExpiresAt ?? rec.accessExpiresAt ?? null, expiresAt: rec.accessExpiresAt ?? null,
      expiryBasis: EXPIRY_BASIS[String(rec.cloud ?? 'aws')] ?? null, maxSessionSeconds: access.maxSessionSeconds
    },
    // What the client can match in its own logs (W6c V26).
    correlation: access.correlation ?? null,
    permissionsUsed: permissionsUsed(Array.isArray(rec.rulesRun) ? rec.rulesRun as string[] : []),
    calls: Array.isArray(rec.calls) ? rec.calls : [],
    outcome: { collector: rec.collector ?? null, permissions: rec.permissions ?? null, counts: rec.counts ?? null, digest: rec.digest ?? null, signingKey: rec.signingKey || null },
    accessEnded: { sessionExpiresAt: rec.accessExpiresAt ?? null, ...(rec.accessEndedAt ? { signedOutAt: rec.accessEndedAt } : {}),
      teardownReportedByClientAt: rec.teardownReportedByClientAt ?? null, teardownNote: 'reported by the client to the LTM consultant; not verified by LTM' },
    bundle: { heldUntilCollected: rec.status === 'complete', collectedAt: rec.collectedAt ?? null, heldAtMostHours: BUNDLE_HOURS }
  };
}

/* ------------------------------------------------------------------ the service */

let CORS: Record<string, string> = corsHeaders();
const reply = (statusCode: number, body: unknown): APIGatewayProxyResultV2 => ({ statusCode, headers: { ...CORS, 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
const fail = (statusCode: number, error: string, message: string) => reply(statusCode, { ok: false, error, message });

async function ownScan(d: ScanDeps, scanId: unknown, user: string) {
  if (typeof scanId !== 'string' || !UUID.test(scanId)) return null;
  const rec = await d.store.get('scan#' + scanId);
  return rec && (rec.runBy as Item | undefined)?.user === user ? rec : null;
}

/** Which clouds can be scanned now: AWS always; Azure and Google Cloud once their job is deployed and federation is on. */
async function available(d: ScanDeps) {
  const issuer = d.federated && Object.keys(d.federated).length && d.issuer ? await d.issuer() : null;
  return { issuer, azure: !!(issuer && d.federated?.azure), gcp: !!(issuer && d.federated?.gcp) };
}

/** The scope the client authorised, as the collector names it before hashing it. */
function scopeOf(cloud: string, b: any): { kind: string; id: string } | string {
  if (cloud === 'aws') return typeof b.accountId === 'string' && ACCOUNT.test(b.accountId) ? { kind: 'account', id: b.accountId } : 'accountId: the 12-digit AWS account id the client authorised';
  if (cloud === 'azure') return typeof b.tenantId === 'string' && GUID.test(b.tenantId.trim().toLowerCase()) ? { kind: 'tenant', id: b.tenantId.trim().toLowerCase() } : 'tenantId: the Microsoft Entra tenant id the client authorised';
  return typeof b.organizationId === 'string' && ORGANIZATION.test(b.organizationId.trim()) ? { kind: 'organization', id: 'organizations/' + b.organizationId.trim() } : 'organizationId: the numeric Google Cloud organisation id the client authorised';
}

async function authorise(d: ScanDeps, b: any, me: { user: string; role: string }) {
  const cloud = b.cloud;
  if (cloud !== 'aws' && cloud !== 'azure' && cloud !== 'gcp') return fail(400, 'cloud_not_available', 'Live scans are available for AWS, Microsoft Azure and Google Cloud. Use the collector script for other clouds.');
  const live = await available(d);
  if (cloud !== 'aws' && !live[cloud as FederatedCloud])
    return fail(409, 'cloud_not_available', `Live scans of ${CLOUD_NAMES[cloud]} are not available yet: they start once LTM switches on outbound identity federation. Use the collector script meanwhile.`);
  const errors: string[] = [];
  const scope = scopeOf(cloud, b);
  if (typeof scope === 'string') errors.push(scope);
  if (typeof b.engagementKey !== 'string' || !ENGAGEMENT_KEY.test(b.engagementKey)) errors.push('engagementKey: the page\'s engagement key');
  const name = text(b.authoriser?.name, 100), role = text(b.authoriser?.role, 100);
  if (!name || name.length > 100 || !role || role.length > 100) errors.push('authoriser: the name and role of the client\'s authoriser, up to 100 characters each');
  if (!isDate(b.authorisedOn)) errors.push('authorisedOn: the date the client authorised the scan (YYYY-MM-DD)');
  if (typeof b.billing !== 'boolean') errors.push('billing: whether the client authorised the billing checks');
  if (b.confirmations?.permissions !== true || b.confirmations?.dataHandling !== true) errors.push('confirmations: confirm that the client has seen the permission file and the data handling statement');
  if (cloud !== 'aws' && b.confirmations?.scope !== true)
    errors.push(`confirmations.scope: confirm that the authoriser can authorise access to every ${cloud === 'azure' ? 'subscription in the tenant' : 'folder and project in the organisation'}, and that none belongs to an entity live scans are not offered for`);
  const form = b.signedForm ?? {};
  if (typeof form.reference !== 'string' || !REFERENCE.test(form.reference.trim()) || typeof form.sha256 !== 'string' || !SHA256.test(form.sha256.trim().toLowerCase()))
    errors.push('signedForm: the reference of the Live scan authorisation form the client signed, and the SHA-256 digest of the signed file');
  if (!RESTRICTED.includes(b.restricted)) errors.push('restricted: whether the client, or any entity in scope, is one live scans are not offered for (no, yes or unknown)');
  if (errors.length) return reply(400, { ok: false, error: 'invalid_authorisation', message: 'The authorisation is incomplete.', details: errors });
  const clearance = typeof b.clearanceReference === 'string' && REFERENCE.test(b.clearanceReference.trim()) ? b.clearanceReference.trim() : null;
  if (b.restricted !== 'no' && !clearance)
    return fail(409, 'restricted_client', b.restricted === 'yes'
      ? 'Live scans are not offered for this client: use the collector script, which the client runs and reviews. A clearance from counsel or the regulator, recorded with its reference, lifts this.'
      : 'Find out whether the client, or any entity in scope, is one live scans are not offered for. Until then, use the collector script.');
  const now = d.now(), today = iso(now).slice(0, 10);
  const given = new Date(b.authorisedOn + 'T00:00:00Z');
  // A day ahead is allowed: the consultant may be ahead of UTC.
  if (given.getTime() > addDays(new Date(today + 'T00:00:00Z'), 1).getTime()) return fail(400, 'invalid_authorisation', 'The authorisation date is in the future.');
  // Fourteen calendar days, the day the client gave it included: authorised on 1 December, valid to the end of 14 December (UTC).
  const validUntil = iso(new Date(addDays(given, AUTHORISATION_DAYS).getTime() - 1000));
  if (validUntil < iso(now)) return fail(409, 'authorisation_expired', `An authorisation is valid for ${AUTHORISATION_DAYS} days from the date the client gave it. Record a new one.`);
  const authorisationId = randomUUID();
  const sc = scope as { kind: string; id: string };
  const base = {
    pk: 'auth#' + authorisationId, kind: 'authorisation', authorisationId, cloud, scopeKind: sc.kind, scopeHash: scopeHash(sc.id, b.engagementKey),
    authoriser: { name, role }, authorisedOn: b.authorisedOn, validUntil, billing: b.billing,
    signedForm: { reference: form.reference.trim(), sha256: form.sha256.trim().toLowerCase() },
    restriction: { answer: b.restricted, ...(clearance ? { clearanceReference: clearance } : {}) },
    confirmations: { permissionsShown: true, dataHandlingShown: true, ...(cloud !== 'aws' ? { scopeAuthority: true } : {}) }, recordedAt: iso(now), recordedBy: me,
    scans: 0, expiresAt: epoch(addDays(now, RETENTION_DAYS))
  };
  const name8 = 'ltm-waiq-scan-' + randomBytes(4).toString('hex');
  const rec: Item & { pk: string } = cloud === 'aws'
    // The external ID is unique per authorisation, generated by LTM (CLM-WAF-316).
    ? { ...base, externalId: 'ltm-waiq-' + randomBytes(16).toString('hex'), roleName: name8 }
    // LTM's issuer and the cloud's scan role are written into the client's trust; kept so the script stays the same.
    : { ...base, identityName: name8, issuer: live.issuer, subject: d.federated![cloud as FederatedCloud]!.subject };
  await d.store.create(rec);
  return reply(200, { ok: true, data: authorisationView(d, rec) });
}

/** An authorisation as the page sees it: what the setup file needs, the file itself and the teardown steps. */
function authorisationView(d: ScanDeps, a: Item) {
  if (a.cloud === 'azure' || a.cloud === 'gcp') {
    const input = { authorisationId: String(a.authorisationId), identityName: String(a.identityName), issuer: String(a.issuer), subject: String(a.subject), billing: a.billing === true, validUntil: String(a.validUntil),
      authorisedOn: String(a.authorisedOn ?? ''), reference: String((a.signedForm as Item | undefined)?.reference ?? '') };
    const azure = a.cloud === 'azure';
    return {
      cloud: a.cloud, ...input, scansUsed: Number(a.scans ?? 0), scansAllowed: MAX_SCANS_PER_AUTHORISATION,
      ...(azure ? {} : { poolId: gcpPoolId(input.identityName), providerId: GCP_PROVIDER_ID }),
      setupScript: azure ? azureSetupScript(input) : gcpSetupScript(input),
      teardownScript: azure ? azureTeardownScript(input) : gcpTeardownScript(input),
      teardown: azure ? AZURE_TEARDOWN : GCP_TEARDOWN
    };
  }
  const input = { authorisationId: String(a.authorisationId), roleName: String(a.roleName), externalId: String(a.externalId), principalArn: d.principalArn, billing: a.billing === true, validUntil: String(a.validUntil),
    authorisedOn: String(a.authorisedOn ?? ''), reference: String((a.signedForm as Item | undefined)?.reference ?? '') };
  return { cloud: 'aws', ...input, scansUsed: Number(a.scans ?? 0), scansAllowed: MAX_SCANS_PER_AUTHORISATION, template: setupTemplate(input), teardown: TEARDOWN };
}

async function authorisationFor(d: ScanDeps, id: unknown, me: { user: string }) {
  if (typeof id !== 'string' || !UUID.test(id)) return fail(404, 'authorisation_not_found', 'No authorisation you recorded has that id.');
  const a = await d.store.get('auth#' + id);
  if (!a || (a.recordedBy as Item | undefined)?.user !== me.user) return fail(404, 'authorisation_not_found', 'No authorisation you recorded has that id.');
  return reply(200, { ok: true, data: authorisationView(d, a) });
}

async function start(d: ScanDeps, b: any, me: { user: string; role: string }) {
  if (typeof b.authorisationId !== 'string' || !UUID.test(b.authorisationId)) return fail(400, 'invalid_scan', 'authorisationId: the authorisation recorded for this client.');
  if (b.cloud === 'azure' || b.cloud === 'gcp') return startFederated(d, b, me);
  const arn = typeof b.roleArn === 'string' ? ROLE_ARN.exec(b.roleArn.trim()) : null;
  if (!arn) return fail(400, 'invalid_scan', 'roleArn: the role ARN the setup stack shows in its outputs (arn:aws:iam::<account>:role/ltm-waiq-scan-…).');
  if (typeof b.engagementKey !== 'string' || !ENGAGEMENT_KEY.test(b.engagementKey)) return fail(400, 'invalid_scan', 'engagementKey: the page\'s engagement key.');
  const homeRegion = b.homeRegion === undefined || b.homeRegion === '' ? 'us-east-1' : String(b.homeRegion);
  if (!REGION.test(homeRegion)) return fail(400, 'invalid_scan', 'homeRegion: an AWS Region code such as eu-west-2.');
  const auth = await d.store.get('auth#' + b.authorisationId);
  if (!auth || (auth.recordedBy as Item | undefined)?.user !== me.user || (auth.cloud ?? 'aws') !== 'aws') return fail(404, 'authorisation_not_found', 'No authorisation you recorded has that id.');
  const now = d.now();
  if (String(auth.validUntil) < iso(now)) return fail(409, 'authorisation_expired', `The client's authorisation ended on ${String(auth.validUntil).slice(0, 10)}. Record a new one before scanning.`);
  if (scopeHash(arn[1], b.engagementKey) !== auth.scopeHash)
    return fail(409, 'wrong_account', 'The role is not in the account the client authorised (or this is not the engagement the authorisation was recorded in).');
  if (arn[2] !== auth.roleName) return fail(409, 'wrong_role', `Use the role the setup template for this authorisation creates: ${auth.roleName}.`);
  if (!(await d.store.increment('auth#' + b.authorisationId, 'scans', MAX_SCANS_PER_AUTHORISATION)))
    return fail(429, 'too_many_scans', `An authorisation allows ${MAX_SCANS_PER_AUTHORISATION} scans. Record a new authorisation with the client to scan again.`);
  const roleArn = arn[0];
  return queue(d, auth, me, now, d.builds,
    { roleArn, externalId: auth.externalId, engagementKey: b.engagementKey, homeRegion },
    { method: 'assume-role', roleRef: scopeHash(roleArn, b.engagementKey), maxSessionSeconds: 3600 },
    (scanId: string) => ({ principalArn: d.principalArn, roleSessionName: 'ltm-waiq-' + scanId.slice(0, 8) }));
}

/** An Azure or Google Cloud scan: the ids the client's setup script printed, checked against the authorisation. */
async function startFederated(d: ScanDeps, b: any, me: { user: string; role: string }) {
  const cloud = b.cloud as FederatedCloud;
  if (typeof b.engagementKey !== 'string' || !ENGAGEMENT_KEY.test(b.engagementKey)) return fail(400, 'invalid_scan', 'engagementKey: the page\'s engagement key.');
  const scope = scopeOf(cloud, b);
  if (typeof scope === 'string') return fail(400, 'invalid_scan', scope);
  let ids: Item;
  if (cloud === 'azure') {
    const clientId = typeof b.clientId === 'string' ? b.clientId.trim().toLowerCase() : '';
    if (!GUID.test(clientId)) return fail(400, 'invalid_scan', 'clientId: the app (client) id the setup script printed.');
    ids = { tenantId: scope.id, clientId };
  } else {
    const sa = typeof b.serviceAccount === 'string' ? SERVICE_ACCOUNT.exec(b.serviceAccount.trim()) : null;
    const projectNumber = typeof b.projectNumber === 'string' ? b.projectNumber.trim() : '';
    if (!PROJECT_NUMBER.test(projectNumber)) return fail(400, 'invalid_scan', 'projectNumber: the project number the setup script printed.');
    if (!sa) return fail(400, 'invalid_scan', 'serviceAccount: the service account the setup script printed (ltm-waiq-scan-…@<project>.iam.gserviceaccount.com).');
    ids = { organizationId: scope.id.slice('organizations/'.length), projectNumber, serviceAccount: sa[0], identity: sa[1] };
  }
  const job = d.federated?.[cloud];
  const auth = await d.store.get('auth#' + b.authorisationId);
  if (!auth || (auth.recordedBy as Item | undefined)?.user !== me.user || auth.cloud !== cloud) return fail(404, 'authorisation_not_found', 'No authorisation you recorded has that id.');
  if (!job || !(await available(d))[cloud]) return fail(409, 'cloud_not_available', `Live scans of ${CLOUD_NAMES[cloud]} are not available at the moment. Use the collector script.`);
  const now = d.now();
  if (String(auth.validUntil) < iso(now)) return fail(409, 'authorisation_expired', `The client's authorisation ended on ${String(auth.validUntil).slice(0, 10)}. Record a new one before scanning.`);
  if (scopeHash(scope.id, b.engagementKey) !== auth.scopeHash)
    return fail(409, cloud === 'azure' ? 'wrong_tenant' : 'wrong_organization', `That is not the ${cloud === 'azure' ? 'tenant' : 'organisation'} the client authorised (or this is not the engagement the authorisation was recorded in).`);
  if (cloud === 'gcp' && ids.identity !== auth.identityName) return fail(409, 'wrong_identity', `Use the service account the setup script for this authorisation creates: ${auth.identityName}.`);
  if (!(await d.store.increment('auth#' + b.authorisationId, 'scans', MAX_SCANS_PER_AUTHORISATION)))
    return fail(429, 'too_many_scans', `An authorisation allows ${MAX_SCANS_PER_AUTHORISATION} scans. Record a new authorisation with the client to scan again.`);
  const { identity: _unused, ...jobIds } = ids;
  const fields = cloud === 'azure' ? jobIds : { ...jobIds, poolId: gcpPoolId(String(auth.identityName)), providerId: GCP_PROVIDER_ID };
  const ref = String(cloud === 'azure' ? ids.clientId : ids.serviceAccount);
  return queue(d, auth, me, now, job.builds, { cloud, ...fields, engagementKey: b.engagementKey },
    { method: 'federated', roleRef: scopeHash(ref, b.engagementKey), maxSessionSeconds: 1800 },
    () => ({ issuer: auth.issuer, subject: auth.subject }));
}

/** Records the job and the scan, then starts the build. The job item alone holds what the build needs to sign in. */
async function queue(d: ScanDeps, auth: Item, me: { user: string; role: string }, now: Date, builds: ScanBuilds, job: Item, access0: Item,
  correlation: (scanId: string) => Item) {
  const scanId = randomUUID();
  const access = { ...access0, correlation: correlation(scanId) };
  await d.store.create({
    pk: 'job#' + scanId, ...job, scopeHash: auth.scopeHash, billing: auth.billing === true,
    expiresAt: epoch(new Date(now.getTime() + JOB_HOURS * 3_600_000))
  });
  await d.store.create({
    pk: 'scan#' + scanId, kind: 'scan', scanId, authorisationId: auth.authorisationId, cloud: auth.cloud ?? 'aws', scopeKind: auth.scopeKind, scopeHash: auth.scopeHash,
    status: 'queued', requestedAt: iso(now), runBy: me,
    authorisation: { authoriserRole: (auth.authoriser as Item).role, authorisedOn: auth.authorisedOn, validUntil: auth.validUntil, ...(auth.signedForm ? { signedForm: auth.signedForm } : {}) },
    billingAuthorised: auth.billing === true, access,
    signingKey: d.signingKeyArn, bundleHeld: false, expiresAt: epoch(addDays(now, RETENTION_DAYS))
  });
  try {
    const buildId = await builds.start(scanId);
    await d.store.update('scan#' + scanId, { buildId });
  } catch (err: any) {
    console.error('[WaiqScan] the scan job could not be started', { scanId, error: err?.name });
    await d.store.update('scan#' + scanId, { status: 'failed', finishedAt: iso(d.now()), reason: 'The scan job could not be started. Try again in a few minutes.' }, { field: 'status', is: 'queued' });
    await d.store.remove('job#' + scanId);
    return fail(503, 'scan_not_started', 'The scan job could not be started. Try again in a few minutes.');
  }
  return reply(200, { ok: true, data: { scanId, status: 'queued' } });
}

async function status(d: ScanDeps, scanId: unknown, me: { user: string }) {
  let rec = await ownScan(d, scanId, me.user);
  if (!rec) return fail(404, 'scan_not_found', 'No scan you started has that id.');
  // A build that ended without recording its outcome (it was stopped, or timed out) would leave the scan running for ever.
  if ((rec.status === 'queued' || rec.status === 'running') && typeof rec.buildId === 'string' && rec.buildId) {
    const builds = rec.cloud === 'azure' || rec.cloud === 'gcp' ? d.federated?.[rec.cloud as FederatedCloud]?.builds : d.builds;
    const state = builds ? await builds.status(rec.buildId).catch(() => null) : null;
    if (state && ENDED.has(state)) {
      const again = await d.store.get('scan#' + scanId);
      if (again && (again.status === 'queued' || again.status === 'running')) {
        await d.store.update('scan#' + scanId, { status: 'failed', finishedAt: iso(d.now()), reason: `The scan job ended without finishing (${state}). Run the scan again.` }, { field: 'status', is: again.status });
        await d.store.remove('job#' + scanId);
      }
      rec = (await d.store.get('scan#' + scanId)) ?? rec;
    }
  }
  const data: Item = { scan: scanView(rec) };
  if (rec.status === 'complete' && rec.bundleHeld === true) {
    const held = await d.store.get('bundle#' + scanId);
    // DynamoDB removes expired items only within a few days (CLM-WAF-354): a bundle past its 24 hours is not served.
    const fresh = held && (typeof held.expiresAt !== 'number' || held.expiresAt >= epoch(d.now()));
    if (held && fresh && typeof held.bundle === 'string') data.bundle = JSON.parse(held.bundle);
    else (data.scan as Item).bundleHeld = false;   // past its 24 hours
  }
  if (rec.status === 'complete' || rec.status === 'failed') data.receipt = receipt(rec);
  return reply(200, { ok: true, data });
}

async function collected(d: ScanDeps, b: any, me: { user: string }) {
  const rec = await ownScan(d, b.scanId, me.user);
  if (!rec) return fail(404, 'scan_not_found', 'No scan you started has that id.');
  await d.store.remove('bundle#' + b.scanId);
  if (rec.bundleHeld === true) await d.store.update('scan#' + b.scanId, { bundleHeld: false, collectedAt: iso(d.now()) });
  return reply(200, { ok: true, data: { scanId: b.scanId, bundleHeld: false } });
}

async function teardown(d: ScanDeps, b: any, me: { user: string }) {
  const rec = await ownScan(d, b.scanId, me.user);
  if (!rec) return fail(404, 'scan_not_found', 'No scan you started has that id.');
  if (b.confirmed !== true) return fail(400, 'invalid_teardown', 'confirmed: true once the client reports that it ran the teardown.');
  const at = typeof rec.teardownReportedByClientAt === 'string' ? rec.teardownReportedByClientAt : iso(d.now());
  if (!rec.teardownReportedByClientAt) await d.store.update('scan#' + b.scanId, { teardownReportedByClientAt: at });
  return reply(200, { ok: true, data: { scanId: b.scanId, teardownReportedByClientAt: at } });
}

const serve = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  CORS = corsHeaders(event, 'OPTIONS,GET,POST');
  const method = event.requestContext?.http?.method || '';
  if (method === 'OPTIONS') return { statusCode: 200, headers: CORS, body: '' };
  try {
    const d = current();
    const me = who(event);
    if (!me) return fail(401, 'authentication_required', 'Sign in to use live scans.');
    const consultant = isConsultant(event);
    if (method === 'GET') {
      const scan = event.queryStringParameters?.scan, auth = event.queryStringParameters?.authorisation;
      if (scan === undefined && auth !== undefined) {
        if (!consultant) return fail(403, 'consultants_only', 'Live scans are run by LTM consultants.');
        return await authorisationFor(d, auth, me);
      }
      if (scan === undefined) {
        const live = await available(d);
        return reply(200, { ok: true, data: {
          enabled: true, canScan: consultant, cloud: 'aws', principalArn: d.principalArn, authorisationDays: AUTHORISATION_DAYS,
          maxScansPerAuthorisation: MAX_SCANS_PER_AUTHORISATION, bundleHours: BUNDLE_HOURS, sessionMinutes: 60,
          clouds: {
            aws: { available: true, sessionMinutes: 60 },
            azure: { available: live.azure, sessionMinutes: 30 },
            gcp: { available: live.gcp, sessionMinutes: 30 }
          }
        } });
      }
      if (!consultant) return fail(403, 'consultants_only', 'Live scans are run by LTM consultants.');
      return await status(d, scan, me);
    }
    if (method !== 'POST') return fail(405, 'method_not_allowed', 'Use GET or POST.');
    if (!consultant) return fail(403, 'consultants_only', 'Live scans are run by LTM consultants.');
    const raw = event.body ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf-8') : event.body) : '';
    if (Buffer.byteLength(raw, 'utf-8') > BODY_LIMIT) return fail(413, 'too_large', 'The request is too large.');
    let body: any;
    try { body = raw ? JSON.parse(raw) : {}; } catch { return fail(400, 'invalid_json', 'Request body is not valid JSON.'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'invalid_request', 'Request body must be an object.');
    switch (body.action) {
      case 'authorise': return await authorise(d, body, me);
      case 'start': return await start(d, body, me);
      case 'collected': return await collected(d, body, me);
      case 'teardown': return await teardown(d, body, me);
      default: return fail(400, 'unknown_action', 'action: authorise, start, collected or teardown.');
    }
  } catch (error: any) {
    console.error('[WaiqScan] error', { error: error?.name, message: error?.message });
    return fail(500, 'scan_service_error', 'The live scan service could not complete the request. Please try again.');
  }
};

// Only callers with access to the accelerator reach the service (amplify/functions/_shared/access.ts).
export const handler = withAcceleratorAccess('well-architected-iq', serve);
