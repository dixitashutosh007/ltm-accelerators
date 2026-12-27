import { S3Client, PutObjectCommand, ListObjectsV2Command, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  CognitoIdentityProviderClient,
  AdminSetUserPasswordCommand,
  AdminCreateUserCommand,
  ListUsersCommand
} from '@aws-sdk/client-cognito-identity-provider';
import { createPublicKey, verify as cryptoVerify } from 'node:crypto';
import { configFromEnv, DomainRuleError } from '../../amplify/functions/_shared/domain-access.mjs';
import { createDomainRulesStore } from '../../amplify/functions/_shared/domain-rules-store.mjs';
import { createActivityStore, toCsv, USER_COLUMNS, ASSESSMENT_COLUMNS } from '../../amplify/functions/_shared/activity-store.mjs';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';

/* ------------------------------------------------------------------
 * Configuration (override via Lambda environment variables)
 * ------------------------------------------------------------------ */
const BUCKET_NAME = process.env.REPORTS_BUCKET || 'ltm-advisory-reports-223833501993';
const REGION = process.env.AWS_REGION || 'ap-south-1';
const COGNITO_REGION = process.env.COGNITO_REGION || REGION;
// Set by the backend from its own user pool (amplify/backend.ts). No default: a missing value rejects every token.
const USER_POOL_ID = process.env.USER_POOL_ID || '';
const COGNITO_CLIENT_ID = process.env.COGNITO_CLIENT_ID || '';
const COGNITO_ISSUER = `https://cognito-idp.${COGNITO_REGION}.amazonaws.com/${USER_POOL_ID}`;

// Bootstrap admins: comma-separated emails, set by amplify/config.ts ("none" or unset = Cognito admin group only).
// Members of the Cognito ADMIN_GROUP are always admins.
const SUPER_ADMIN_EMAILS = (process.env.SUPER_ADMIN_EMAILS || '')
  .split(',').map(e => e.trim().toLowerCase()).filter(e => e && e !== 'none');
const ADMIN_GROUP = process.env.ADMIN_GROUP || 'Admin';

// Browser origins allowed to call this API (comma-separated). 'https://*.domain' allows sub-domains (branch previews).
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://main.d199dq940iqyj2.amplifyapp.com,https://*.d199dq940iqyj2.amplifyapp.com')
  .split(',').map(o => o.trim()).filter(Boolean);

const APP_BASE_URL = process.env.APP_BASE_URL || 'https://main.d199dq940iqyj2.amplifyapp.com';
const DOWNLOAD_URL_TTL_SECONDS = 900; // 15 minutes
const MAX_PDF_BYTES = 5 * 1024 * 1024;
const REPORT_KEY_PATTERN = /^reports\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+\.pdf$/;

// Who may sign in (platform workstream P1): the baseline allow lists from amplify/config.ts and the rules an administrator keeps here.
const DOMAIN_CONFIG = configFromEnv(process.env);
let domainStore = null;
const domains = () => (domainStore ??= createDomainRulesStore({ bucket: BUCKET_NAME, cfg: DOMAIN_CONFIG, s3: s3Client }));
// User activity (platform workstream P2): read only here; the sign-in trigger and the assessment services write it.
let activityStore = null;
const activity = () => (activityStore ??= createActivityStore({ table: process.env.ACTIVITY_TABLE || '', ddb: new DynamoDBClient({ region: REGION }) }));
/** Tests supply their own store. */
export function setActivityStore(store) { activityStore = store; }

/** Every account in the user pool, with the facts the Activity screen shows. */
async function listDirectory() {
  const out = [];
  let token;
  do {
    const page = await cognitoClient.send(new ListUsersCommand({ UserPoolId: USER_POOL_ID, Limit: 60, PaginationToken: token }));
    for (const u of page.Users || []) {
      const attr = n => (u.Attributes || []).find(a => a.Name === n)?.Value;
      const email = String(attr('email') || '').toLowerCase();
      if (email) out.push({ email, name: attr('name') || '', enabled: u.Enabled !== false, accountStatus: u.UserStatus || '', createdAt: u.UserCreateDate ? new Date(u.UserCreateDate).toISOString() : null });
    }
    token = page.PaginationToken;
  } while (token && out.length < 2000);
  return out;
}

/**
 * The user pool's password policy (Amplify's default: at least 8 characters with a lower-case letter, an upper-case
 * letter, a number and a symbol). Returns what is missing, or '' when the password meets it.
 */
export function passwordPolicyGap(password) {
  const p = String(password || '');
  const missing = [];
  if (p.length < 8) missing.push('at least 8 characters');
  if (!/[a-z]/.test(p)) missing.push('a lower-case letter');
  if (!/[A-Z]/.test(p)) missing.push('an upper-case letter');
  if (!/[0-9]/.test(p)) missing.push('a number');
  if (!/[^A-Za-z0-9]/.test(p)) missing.push('a symbol');
  return missing.length ? `needs ${missing.join(', ')}` : '';
}

/**
 * Cognito refusals when an administrator creates a user. They are the administrator's to fix, so they are returned as a
 * 4xx with the reason; anything else stays the generic 500.
 */
export function cognitoCreateRefusal(err) {
  const message = String(err?.message || '');
  switch (err?.name) {
    case 'UsernameExistsException':
      return { status: 409, error: 'An account with this email already exists. Find it in the user list and use "Set password" or edit its permissions instead.' };
    case 'InvalidPasswordException':
      return { status: 400, error: `The password does not meet the user pool's policy. ${message.replace(/^Password did not conform with policy:\s*/i, '')}`.trim() };
    case 'UserLambdaValidationException':
      // Raised by the pre-sign-up trigger, whose message is written for people (domain-access.mjs refusalMessage).
      return { status: 403, error: `${message.replace(/^PreSignUp failed with error\s*/i, '').trim()} To admit this address, allow its domain or the address itself in Access Control first.` };
    case 'InvalidParameterException':
      return { status: 400, error: `Cognito refused the request: ${message}` };
    default:
      return null;
  }
}

let rulesSeeded = false;
const DOMAIN_ERROR_STATUS = { conflict: 409, rules_unavailable: 503, not_found: 404 };

const ALL_ACCELERATORS = ['strategy-iq', 'modernization-iq', 'finops-iq', 'sovereign-iq', 'posture-iq', 'cloud-iq', 'cost-iq', 'resilience-iq'];

const s3Client = new S3Client({ region: REGION });
const cognitoClient = new CognitoIdentityProviderClient({ region: COGNITO_REGION });

/* ------------------------------------------------------------------
 * CORS
 * ------------------------------------------------------------------ */
function originAllowed(origin) {
  if (!origin) return false;
  return ALLOWED_ORIGINS.some(allowed => {
    if (allowed === origin) return true;
    if (allowed.startsWith('https://*.')) {
      const suffix = allowed.slice('https://*'.length); // ".domain"
      return origin.startsWith('https://') && origin.endsWith(suffix);
    }
    return false;
  });
}

function corsHeaders(event) {
  const origin = event.headers?.origin || event.headers?.Origin || '';
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Vary': 'Origin'
  };
  if (originAllowed(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

/* ------------------------------------------------------------------
 * Cognito ID token verification (RS256 against the user pool JWKS)
 * ------------------------------------------------------------------ */
let jwksCache = null;
let jwksFetchedAt = 0;

async function getSigningKey(kid) {
  const stale = !jwksCache || (Date.now() - jwksFetchedAt) > 6 * 60 * 60 * 1000;
  if (stale || !jwksCache.find(k => k.kid === kid)) {
    const resp = await fetch(`${COGNITO_ISSUER}/.well-known/jwks.json`);
    if (!resp.ok) throw new Error(`JWKS fetch failed (${resp.status})`);
    jwksCache = (await resp.json()).keys || [];
    jwksFetchedAt = Date.now();
  }
  const jwk = jwksCache.find(k => k.kid === kid);
  if (!jwk) throw new Error('Unknown signing key');
  return createPublicKey({ key: jwk, format: 'jwk' });
}

function decodeSegment(segment) {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf-8'));
}

export async function verifyIdToken(token) {
  const parts = (token || '').split('.');
  if (parts.length !== 3) throw new Error('Malformed token');
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeSegment(headerB64);
  if (header.alg !== 'RS256') throw new Error('Unsupported token algorithm');

  const key = await getSigningKey(header.kid);
  const valid = cryptoVerify('RSA-SHA256', Buffer.from(`${headerB64}.${payloadB64}`), key, Buffer.from(signatureB64, 'base64url'));
  if (!valid) throw new Error('Invalid token signature');

  const claims = decodeSegment(payloadB64);
  const now = Math.floor(Date.now() / 1000);
  if (claims.iss !== COGNITO_ISSUER) throw new Error('Invalid token issuer');
  if (claims.token_use !== 'id') throw new Error('ID token required');
  if (claims.aud !== COGNITO_CLIENT_ID) throw new Error('Invalid token audience');
  if (typeof claims.exp !== 'number' || claims.exp <= now) throw new Error('Token expired');
  if (!claims.email) throw new Error('Token has no email claim');
  return claims;
}

async function authenticate(event) {
  const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  try {
    const claims = await verifyIdToken(match[1].trim());
    const email = String(claims.email).toLowerCase();
    const groups = Array.isArray(claims['cognito:groups']) ? claims['cognito:groups'] : [];
    return {
      email,
      sub: claims.sub,
      isAdmin: SUPER_ADMIN_EMAILS.includes(email) || groups.includes(ADMIN_GROUP)
    };
  } catch (err) {
    console.warn('[ReportsService] Token rejected:', err.message);
    return null;
  }
}

/* ------------------------------------------------------------------
 * Permissions
 * ------------------------------------------------------------------ */
function fullAccessPermissions() {
  const accelerators = {};
  ALL_ACCELERATORS.forEach(id => { accelerators[id] = { full: true, take: true, edit: true, archive: true }; });
  return {
    view: [...ALL_ACCELERATORS, 'reports'],
    edit: [...ALL_ACCELERATORS, 'reports'],
    take: [...ALL_ACCELERATORS],
    archive: [...ALL_ACCELERATORS, 'reports'],
    accelerators
  };
}

function emptyPermissions() {
  return { view: [], edit: [], take: [], archive: [], accelerators: {} };
}

async function getPermissionsConfig() {
  try {
    const resp = await s3Client.send(new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: 'config/rbac-permissions.json'
    }));
    return JSON.parse(await resp.Body.transformToString());
  } catch (err) {
    return { users: {} };
  }
}

async function savePermissionsConfig(config) {
  await s3Client.send(new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: 'config/rbac-permissions.json',
    Body: Buffer.from(JSON.stringify(config, null, 2)),
    ContentType: 'application/json'
  }));
}

function resolveAccess(caller, permConfig) {
  if (caller.isAdmin) return { role: 'super_admin', permissions: fullAccessPermissions() };
  const custom = permConfig.users?.[caller.email] || {};
  return { role: custom.role || 'advisor_viewer', permissions: custom.permissions || emptyPermissions() };
}

function includesAny(list, ...values) {
  return Array.isArray(list) && values.some(v => list.includes(v));
}

// A retired accelerator's permission carries over to its replacement (FinOps Value Case → FinOps IQ, 22 Oct 2026;
// Posture IQ → the merged Sovereign IQ, PLAN S5).
const PERMISSION_ALIASES = { 'finops-iq': ['finops-value-case'], 'sovereign-iq': ['posture-iq'] };

function canAccessAccelerator(perms, acceleratorId) {
  return [acceleratorId, ...(PERMISSION_ALIASES[acceleratorId] || [])].some(id => canAccessOne(perms, id));
}

function canAccessOne(perms, acceleratorId) {
  const acc = perms.accelerators?.[acceleratorId];
  return !!(acc && (acc.full || acc.take || acc.edit)) ||
    includesAny(perms.take, acceleratorId, '*') ||
    includesAny(perms.view, acceleratorId, '*') ||
    includesAny(perms.edit, acceleratorId, '*');
}

function canViewReports(perms) {
  return includesAny(perms.view, 'reports', '*') || includesAny(perms.edit, 'reports', '*');
}

function canEditReports(perms) {
  return includesAny(perms.edit, 'reports', '*');
}

/* ------------------------------------------------------------------
 * Handler
 * ------------------------------------------------------------------ */
export const handler = async (event) => {
  const method = event.requestContext?.http?.method || event.httpMethod;
  const path = (event.rawPath || event.path || '').replace(/\/+$/, '');
  const CORS_HEADERS = corsHeaders(event);
  const reply = (statusCode, payload) => ({ statusCode, headers: CORS_HEADERS, body: JSON.stringify(payload) });

  if (method === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }

  let body = {};
  if (event.body) {
    try {
      body = event.isBase64Encoded
        ? JSON.parse(Buffer.from(event.body, 'base64').toString('utf-8'))
        : JSON.parse(event.body);
    } catch (e) {
      return reply(400, { ok: false, error: 'Request body must be valid JSON.' });
    }
  }

  // The unauthenticated admin password reset has been removed. Users reset their own
  // password through the Cognito "Forgot password" flow (emailed verification code).
  if (path.endsWith('/api/auth/reset-password')) {
    return reply(410, { ok: false, error: 'This endpoint has been removed. Use "Forgot password" on the sign-in screen.' });
  }

  // Every remaining route requires a valid Cognito ID token.
  const caller = await authenticate(event);
  if (!caller) {
    return reply(401, { ok: false, error: 'Authentication required. Please sign in again.' });
  }

  try {
    // A blocked or removed address is refused on every request: Cognito's sign-in check does not run on a token refresh.
    // Protected addresses (ltm.com, the super administrators) always pass, so they can always repair the rules.
    const standing = await domains().check(caller.email);
    if (!standing.allowed) {
      return standing.reason === 'rules_unavailable'
        ? reply(503, { ok: false, error: 'access_check_unavailable', message: 'Access could not be checked. Please try again.' })
        : reply(403, { ok: false, error: 'account_blocked', message: 'Access for this account has been withdrawn. Contact your administrator.' });
    }

    // The rules file must exist before the services that can only read it are asked about it (they get AccessDenied for a
    // missing object and would refuse everyone but the protected addresses). Done once per container, never overwriting.
    if (!rulesSeeded) {
      try { await domains().seedIfMissing(); rulesSeeded = true; } catch (err) { console.warn('[ReportsService] Domain rules file not seeded:', err?.name || err?.message); }
    }

    const permConfig = await getPermissionsConfig();
    const access = resolveAccess(caller, permConfig);

    // -------------------------------------------------------------
    // Users and activity (admin only): who signed in and when, and the client, status and times of their assessments.
    //   GET /api/activity/users          everyone in the directory with sign-ins and assessment counts
    //   GET /api/activity/user?email=    one person's sign-ins and assessments
    //   GET /api/activity/assessments    every assessment by everyone, newest save first (the "All assessments" view)
    //   GET /api/activity/export?kind=   users | assessments, as CSV text
    // No answers or results are stored (amplify/functions/_shared/activity-store.mjs).
    // -------------------------------------------------------------
    if (method === 'GET' && path.includes('/api/activity/')) {
      if (!caller.isAdmin) return reply(403, { ok: false, error: 'Only administrators can see user activity.' });
      const roleOf = email => (SUPER_ADMIN_EMAILS.includes(email) ? 'super_admin' : (permConfig.users?.[email]?.role || 'advisor_viewer'));
      if (path.endsWith('/api/activity/users') || path.endsWith('/api/activity/export')) {
        const [directory, activityUsers] = await Promise.all([listDirectory(), activity().listUsers()]);
        const byEmail = new Map(activityUsers.map(u => [u.email, u]));
        const none = { firstLoginAt: null, lastLoginAt: null, loginCount: 0, assessments: { total: 0, completed: 0, inProgress: 0, archived: 0 }, lastAssessmentAt: null };
        const rows = directory.map(d => ({ ...d, role: roleOf(d.email), inDirectory: true, ...(byEmail.get(d.email) || none) }));
        // Activity from an account that no longer exists is kept for its 12 months and marked.
        for (const u of activityUsers) if (!directory.some(d => d.email === u.email)) rows.push({ email: u.email, name: '', enabled: false, accountStatus: 'REMOVED', createdAt: null, role: roleOf(u.email), inDirectory: false, ...u });
        rows.sort((a, b) => a.email.localeCompare(b.email));
        if (path.endsWith('/api/activity/users')) return reply(200, { ok: true, users: rows, retentionDays: 365 });
        const kind = (event.queryStringParameters || {}).kind;
        if (kind === 'assessments') return reply(200, { ok: true, filename: 'assessment-activity.csv', csv: toCsv(ASSESSMENT_COLUMNS, await activity().listAssessments()) });
        return reply(200, { ok: true, filename: 'user-activity.csv', csv: toCsv(USER_COLUMNS, rows.map(r => ({ email: r.email, status: r.enabled ? 'active' : 'disabled', role: r.role, createdAt: r.createdAt, firstLoginAt: r.firstLoginAt, lastLoginAt: r.lastLoginAt, loginCount: r.loginCount, assessments: r.assessments.total, completed: r.assessments.completed, inProgress: r.assessments.inProgress, lastAssessmentAt: r.lastAssessmentAt }))) });
      }
      if (path.endsWith('/api/activity/assessments')) {
        const [directory, assessments] = await Promise.all([listDirectory(), activity().listAssessments()]);
        const nameOf = new Map(directory.map(d => [d.email, d.name || '']));
        return reply(200, { ok: true, assessments: assessments.map(a => ({ ...a, name: nameOf.get(a.email) ?? '', inDirectory: nameOf.has(a.email) })), retentionDays: 365 });
      }
      if (path.endsWith('/api/activity/user')) {
        const email = String((event.queryStringParameters || {}).email || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(400, { ok: false, error: 'Give the email address of the person.' });
        return reply(200, { ok: true, detail: await activity().userDetail(email), role: roleOf(email) });
      }
      return reply(404, { ok: false, error: 'Unknown activity report.' });
    }

    // -------------------------------------------------------------
    // Domain access (admin only): which domains and addresses may use the platform
    //   GET  /api/domain-rules        rules, baseline and protected entries
    //   POST /api/domain-rules        { op: 'set', kind, value, action, note } | { op: 'remove', id }
    //   GET  /api/domain-rules/audit  the most recent changes
    //   POST /api/domain-rules/check  { email } what the rules say about an address
    // -------------------------------------------------------------
    if (path.endsWith('/api/domain-rules') || path.includes('/api/domain-rules/')) {
      if (!caller.isAdmin) return reply(403, { ok: false, error: 'Only administrators can manage domain access.' });
      try {
        if (method === 'GET' && path.endsWith('/api/domain-rules/audit')) return reply(200, { ok: true, entries: await domains().audit(100) });
        if (method === 'GET' && path.endsWith('/api/domain-rules')) {
          const { doc, source } = await domains().read({ force: true });
          return reply(200, { ok: true, rules: doc.rules, source, baseline: { domains: DOMAIN_CONFIG.baselineDomains, emails: DOMAIN_CONFIG.baselineEmails }, protected: { domains: DOMAIN_CONFIG.protectedDomains, emails: DOMAIN_CONFIG.protectedEmails } });
        }
        if (method === 'POST' && path.endsWith('/api/domain-rules/check')) return reply(200, { ok: true, decision: await domains().check(body.email) });
        if (method === 'POST' && path.endsWith('/api/domain-rules')) {
          const { doc, record } = await domains().change(body, caller.email);
          console.info('[ReportsService] Domain rule changed', { by: caller.email, op: record.op, kind: record.rule.kind, value: record.rule.value, action: record.rule.action });
          return reply(200, { ok: true, rules: doc.rules, record });
        }
        return reply(405, { ok: false, error: 'Method not allowed.' });
      } catch (err) {
        if (err instanceof DomainRuleError) return reply(DOMAIN_ERROR_STATUS[err.code] || 400, { ok: false, error: err.code, message: err.message });
        throw err;
      }
    }

    // -------------------------------------------------------------
    // GET /api/me — the caller's own role and permissions
    // -------------------------------------------------------------
    if (method === 'GET' && path.endsWith('/api/me')) {
      return reply(200, { ok: true, email: caller.email, role: access.role, permissions: access.permissions });
    }

    // -------------------------------------------------------------
    // GET /api/users — list all users with roles (admin only)
    // -------------------------------------------------------------
    if (method === 'GET' && path.endsWith('/api/users')) {
      if (!caller.isAdmin) return reply(403, { ok: false, error: 'Only administrators can list users.' });

      const cognitoUsersResp = await cognitoClient.send(new ListUsersCommand({ UserPoolId: USER_POOL_ID, Limit: 60 }));
      const users = (cognitoUsersResp.Users || []).map(u => {
        const emailAttr = (u.Attributes || []).find(a => a.Name === 'email');
        const nameAttr = (u.Attributes || []).find(a => a.Name === 'name');
        const email = (emailAttr ? emailAttr.Value : u.Username).toLowerCase();
        const isSuper = SUPER_ADMIN_EMAILS.includes(email);
        const custom = permConfig.users?.[email] || {};
        return {
          username: u.Username,
          email,
          name: custom.name || (nameAttr ? nameAttr.Value : email.split('@')[0]),
          status: u.UserStatus,
          enabled: u.Enabled,
          created: u.UserCreateDate,
          role: isSuper ? 'super_admin' : (custom.role || 'advisor_viewer'),
          permissions: isSuper ? fullAccessPermissions() : (custom.permissions || emptyPermissions())
        };
      });

      return reply(200, { ok: true, users, superAdminEmail: SUPER_ADMIN_EMAILS[0] });
    }

    // -------------------------------------------------------------
    // POST /api/users/create — create a Cognito user + RBAC entry (admin only)
    // -------------------------------------------------------------
    if (method === 'POST' && path.endsWith('/api/users/create')) {
      if (!caller.isAdmin) return reply(403, { ok: false, error: 'Only administrators can provision new users.' });

      const { email, password, name, role, permissions } = body;
      if (!email || !password) return reply(400, { ok: false, error: 'Email and password are required.' });

      const cleanEmail = String(email).trim().toLowerCase();

      // Check the password first: if Cognito created the account and then refused the password, the account would be
      // left half-made (no password, no permissions) and a retry would fail with "already exists".
      const weak = passwordPolicyGap(password);
      if (weak) return reply(400, { ok: false, error: `Password ${weak}.` });

      try {
        await cognitoClient.send(new AdminCreateUserCommand({
          UserPoolId: USER_POOL_ID,
          Username: cleanEmail,
          UserAttributes: [
            { Name: 'email', Value: cleanEmail },
            { Name: 'email_verified', Value: 'true' },
            { Name: 'name', Value: name || cleanEmail }
          ],
          MessageAction: 'SUPPRESS'
        }));

        await cognitoClient.send(new AdminSetUserPasswordCommand({
          UserPoolId: USER_POOL_ID,
          Username: cleanEmail,
          Password: password,
          Permanent: true
        }));
      } catch (err) {
        const refusal = cognitoCreateRefusal(err);
        if (!refusal) throw err;
        console.warn(`[ReportsService] User creation refused for ${cleanEmail}: ${err.name}`);
        return reply(refusal.status, { ok: false, error: refusal.error });
      }

      if (!permConfig.users) permConfig.users = {};
      permConfig.users[cleanEmail] = {
        role: role || 'advisor_viewer',
        name: name || cleanEmail,
        permissions: permissions || {
          view: ['finops-iq', 'sovereign-iq', 'posture-iq'],
          edit: role === 'practice_finops'
            ? ['finops-iq']
            : role === 'practice_sovereignty'
            ? ['sovereign-iq', 'posture-iq']
            : []
        },
        createdAt: new Date().toISOString(),
        createdBy: caller.email
      };
      await savePermissionsConfig(permConfig);

      return reply(200, {
        ok: true,
        message: `User ${cleanEmail} created successfully with role ${role || 'advisor_viewer'}.`,
        user: { email: cleanEmail, role: role || 'advisor_viewer', permissions: permConfig.users[cleanEmail].permissions }
      });
    }

    // -------------------------------------------------------------
    // POST /api/users/set-password — admin sets another user's password
    // -------------------------------------------------------------
    if (method === 'POST' && path.endsWith('/api/users/set-password')) {
      if (!caller.isAdmin) {
        return reply(403, { ok: false, error: 'Only administrators can set passwords. Use "Forgot password" on the sign-in screen to reset your own.' });
      }

      const { email, newPassword } = body;
      if (!email || !newPassword) return reply(400, { ok: false, error: 'Email and newPassword are required.' });
      if (String(newPassword).length < 8) return reply(400, { ok: false, error: 'Password must be at least 8 characters long.' });

      const cleanEmail = String(email).trim().toLowerCase();
      await cognitoClient.send(new AdminSetUserPasswordCommand({
        UserPoolId: USER_POOL_ID,
        Username: cleanEmail,
        Password: newPassword,
        Permanent: true
      }));

      return reply(200, {
        ok: true,
        message: `Password updated successfully for ${cleanEmail}`,
        resetLink: `${APP_BASE_URL}/?portal_user=${encodeURIComponent(cleanEmail)}`,
        email: cleanEmail
      });
    }

    // -------------------------------------------------------------
    // POST /api/users/permissions — update a user's role and access (admin only)
    // -------------------------------------------------------------
    if (method === 'POST' && path.endsWith('/api/users/permissions')) {
      if (!caller.isAdmin) return reply(403, { ok: false, error: 'Only administrators can update user permissions.' });

      const { email, role, permissions } = body;
      if (!email || !permissions) return reply(400, { ok: false, error: 'Email and permissions are required.' });

      const cleanEmail = String(email).trim().toLowerCase();
      if (!permConfig.users) permConfig.users = {};
      permConfig.users[cleanEmail] = {
        ...(permConfig.users[cleanEmail] || {}),
        role: role || permConfig.users[cleanEmail]?.role || 'custom',
        permissions,
        updatedAt: new Date().toISOString(),
        updatedBy: caller.email
      };
      await savePermissionsConfig(permConfig);

      return reply(200, {
        ok: true,
        message: `Permissions updated for ${cleanEmail}`,
        permissions: permConfig.users[cleanEmail].permissions,
        role: permConfig.users[cleanEmail].role
      });
    }

    // -------------------------------------------------------------
    // POST /api/reports/save — archive a PDF report
    // -------------------------------------------------------------
    if (method === 'POST' && path.endsWith('/api/reports/save')) {
      const { acceleratorId, clientName, pdfBase64, metadata } = body;
      if (!acceleratorId || !pdfBase64) {
        return reply(400, { ok: false, error: 'Missing required fields: "acceleratorId" and "pdfBase64" are mandatory.' });
      }

      const safeAccId = String(acceleratorId).replace(/[^a-zA-Z0-9_-]/g, '');
      if (!caller.isAdmin && !canAccessAccelerator(access.permissions, safeAccId)) {
        return reply(403, { ok: false, error: 'You do not have access to archive reports for this accelerator.' });
      }

      let cleanBase64 = String(pdfBase64).trim();
      if (cleanBase64.includes(';base64,')) cleanBase64 = cleanBase64.split(';base64,')[1];
      else if (cleanBase64.startsWith('data:')) cleanBase64 = cleanBase64.replace(/^data:[^;]+;base64,/, '');
      const pdfBuffer = Buffer.from(cleanBase64, 'base64');

      if (pdfBuffer.length < 50 || pdfBuffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
        return reply(400, { ok: false, error: 'Generated PDF binary is invalid or empty.' });
      }
      if (pdfBuffer.length > MAX_PDF_BYTES) {
        return reply(413, { ok: false, error: 'PDF exceeds the 5 MB archive limit.' });
      }

      const cleanClient = (clientName || 'Enterprise_Client')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .replace(/__+/g, '_')
        .substring(0, 50);
      const now = new Date();
      const timestamp = now.toISOString().replace(/[:.]/g, '-');
      const randomTag = Math.random().toString(36).substring(2, 7);
      const pdfKey = `reports/${safeAccId}/${cleanClient}_${timestamp}_${randomTag}.pdf`;
      const metaKey = pdfKey.replace(/\.pdf$/, '.meta.json');

      await s3Client.send(new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: pdfKey,
        Body: pdfBuffer,
        ContentType: 'application/pdf',
        Metadata: {
          'accelerator-id': safeAccId,
          'client-name': encodeURIComponent(clientName || 'Enterprise Client'),
          'created-at': now.toISOString(),
          'saved-by': encodeURIComponent(caller.email)
        }
      }));

      const reportMeta = {
        acceleratorId: safeAccId,
        clientName: clientName || 'Enterprise Client',
        pdfKey,
        sizeBytes: pdfBuffer.length,
        createdAt: now.toISOString(),
        savedBy: caller.email,
        metadata: metadata || {}
      };
      await s3Client.send(new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: metaKey,
        Body: Buffer.from(JSON.stringify(reportMeta, null, 2)),
        ContentType: 'application/json'
      }));

      const downloadUrl = await getSignedUrl(s3Client, new GetObjectCommand({
        Bucket: BUCKET_NAME,
        Key: pdfKey,
        ResponseContentType: 'application/pdf',
        ResponseContentDisposition: `inline; filename="${cleanClient}_${safeAccId}_Report.pdf"`
      }), { expiresIn: DOWNLOAD_URL_TTL_SECONDS });

      return reply(200, {
        ok: true,
        message: 'Report PDF successfully archived',
        key: pdfKey,
        downloadUrl,
        clientName: clientName || 'Enterprise Client',
        acceleratorId: safeAccId,
        sizeBytes: pdfBuffer.length,
        savedAt: now.toISOString()
      });
    }

    // -------------------------------------------------------------
    // GET /api/reports/list — list archived reports (reports access required)
    // -------------------------------------------------------------
    if (method === 'GET' && path.endsWith('/api/reports/list')) {
      if (!caller.isAdmin && !canViewReports(access.permissions)) {
        return reply(403, { ok: false, error: 'You do not have access to the reports archive.' });
      }

      const qParams = event.queryStringParameters || {};
      const filterAcc = qParams.acceleratorId ? qParams.acceleratorId.replace(/[^a-zA-Z0-9_-]/g, '') : '';
      const prefix = filterAcc ? `reports/${filterAcc}/` : 'reports/';

      const listResp = await s3Client.send(new ListObjectsV2Command({ Bucket: BUCKET_NAME, Prefix: prefix, MaxKeys: 150 }));
      const pdfItems = (listResp.Contents || []).filter(item => item.Key && item.Key.endsWith('.pdf'));

      const reports = await Promise.all(pdfItems.map(async (item) => {
        const parts = item.Key.split('/');
        const accId = parts[1] || 'general';
        const filename = parts[parts.length - 1] || item.Key;

        let clientName = '';
        try {
          const metaResp = await s3Client.send(new GetObjectCommand({ Bucket: BUCKET_NAME, Key: item.Key.replace(/\.pdf$/, '.meta.json') }));
          clientName = JSON.parse(await metaResp.Body.transformToString()).clientName || '';
        } catch (e) {}

        let downloadUrl = '';
        try {
          downloadUrl = await getSignedUrl(s3Client, new GetObjectCommand({
            Bucket: BUCKET_NAME,
            Key: item.Key,
            ResponseContentType: 'application/pdf',
            ResponseContentDisposition: `inline; filename="${filename}"`
          }), { expiresIn: DOWNLOAD_URL_TTL_SECONDS });
        } catch (e) {}

        return {
          key: item.Key,
          filename,
          clientName,
          acceleratorId: accId,
          size: item.Size,
          lastModified: item.LastModified,
          downloadUrl
        };
      }));

      reports.sort((a, b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime());
      return reply(200, { ok: true, count: reports.length, reports });
    }

    // -------------------------------------------------------------
    // POST /api/reports/delete — delete an archived report (reports edit required)
    // -------------------------------------------------------------
    if (method === 'POST' && path.endsWith('/api/reports/delete')) {
      if (!caller.isAdmin && !canEditReports(access.permissions)) {
        return reply(403, { ok: false, error: 'Report deletion requires administrator or reports edit rights.' });
      }

      const { key } = body;
      if (!key || !REPORT_KEY_PATTERN.test(key)) return reply(400, { ok: false, error: 'A valid report key is required.' });

      await s3Client.send(new DeleteObjectCommand({ Bucket: BUCKET_NAME, Key: key }));
      try {
        await s3Client.send(new DeleteObjectCommand({ Bucket: BUCKET_NAME, Key: key.replace(/\.pdf$/, '.meta.json') }));
      } catch (e) {}

      console.info(`[ReportsService] Report deleted by ${caller.email}: ${key}`);
      return reply(200, { ok: true, message: 'Report deleted successfully', key });
    }

    // -------------------------------------------------------------
    // POST /api/reports/rename — rename a report's client label (reports edit required)
    // -------------------------------------------------------------
    if (method === 'POST' && path.endsWith('/api/reports/rename')) {
      if (!caller.isAdmin && !canEditReports(access.permissions)) {
        return reply(403, { ok: false, error: 'Renaming reports requires administrator or reports edit rights.' });
      }

      const { key, newClientName } = body;
      if (!key || !REPORT_KEY_PATTERN.test(key) || !newClientName) {
        return reply(400, { ok: false, error: 'A valid report key and newClientName are required.' });
      }

      const metaKey = key.replace(/\.pdf$/, '.meta.json');
      let currentMeta = {};
      try {
        const metaResp = await s3Client.send(new GetObjectCommand({ Bucket: BUCKET_NAME, Key: metaKey }));
        currentMeta = JSON.parse(await metaResp.Body.transformToString());
      } catch (e) {}

      currentMeta.clientName = String(newClientName).trim();
      currentMeta.updatedAt = new Date().toISOString();
      currentMeta.updatedBy = caller.email;

      await s3Client.send(new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: metaKey,
        Body: Buffer.from(JSON.stringify(currentMeta, null, 2)),
        ContentType: 'application/json'
      }));

      return reply(200, { ok: true, message: 'Report renamed successfully', key, clientName: currentMeta.clientName });
    }

    return reply(404, { ok: false, error: 'Endpoint not found.' });
  } catch (err) {
    console.error('[ReportsService] Error handling request:', err);
    return reply(500, { ok: false, error: 'Reports service internal error.' });
  }
};
