/**
 * GET and POST /api/well-architected-iq/scan (Well-Architected IQ W6a): consultants only, the client's authorisation, the
 * checks before a scan starts, progress, the hand-over of the signed bundle, the receipt, and what is never stored.
 * The last test runs the real scan job (connector-aws.py) against the stand-in AWS CLI between the API's writes and reads.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { createHmac, generateKeyPairSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, copyFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handler, setScanDeps, receipt, AUTHORISATION_DAYS, MAX_SCANS_PER_AUTHORISATION, type ScanBuilds } from './handler';
import { memoryScanStore, toAttr, fromAttr } from './store';
import { setPermissionSource, setDomainStore } from '../_shared/access';
import { checkBundle, awsReadPolicy, awsBillingPolicy } from '../../../packages/engine-core/src/accelerators/well-architected-iq';

setPermissionSource(async () => ({ take: ['well-architected-iq'] }));
setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) });

const PRINCIPAL = 'arn:aws:iam::000000000000:role/amplify-ltm-WaiqScanRole-ABC123';
const KEY_ARN = 'arn:aws:kms:ap-south-1:000000000000:key/11111111-2222-3333-4444-555555555555';
const ACCOUNT = '123456789012';
const ENGAGEMENT = '9c8b7a6f5e4d3c2b1a0f9e8d';
const NOW = new Date('2026-12-20T09:00:00Z');
const hash = (s: string, k = ENGAGEMENT) => createHmac('sha256', k).update(s).digest('hex').slice(0, 16);

let store: ReturnType<typeof memoryScanStore>;
let started: string[];
let buildState: string | null;
let startFails: boolean;
let clock: Date;
const builds: ScanBuilds = {
  async start(scanId) { if (startFails) throw Object.assign(new Error('throttled'), { name: 'ThrottlingException' }); started.push(scanId); return `ltm-waiq:${scanId}`; },
  async status() { return buildState; }
};
beforeEach(() => {
  store = memoryScanStore();
  started = []; buildState = 'IN_PROGRESS'; startFails = false; clock = NOW;
  setScanDeps({ store, builds, now: () => clock, principalArn: PRINCIPAL, signingKeyArn: KEY_ARN });
});

function event(method: string, o: { body?: unknown; raw?: string; query?: Record<string, string>; sub?: string; groups?: string } = {}): any {
  return {
    rawPath: '/api/well-architected-iq/scan',
    requestContext: { requestId: 'req-1', http: { method }, authorizer: { jwt: { claims: { email: 'consultant@ltm.com', sub: o.sub ?? 'sub-consultant', 'cognito:groups': o.groups ?? '[Consultant]' } } } },
    headers: {}, body: o.raw ?? (o.body === undefined ? undefined : JSON.stringify(o.body)), isBase64Encoded: false, queryStringParameters: o.query
  };
}
async function call(e: any) {
  const res = (await handler(e)) as APIGatewayProxyStructuredResultV2;
  return { status: res.statusCode, body: JSON.parse(String(res.body || '{}')), headers: res.headers };
}
const authorisation = (over: Record<string, unknown> = {}) => ({
  action: 'authorise', cloud: 'aws', accountId: ACCOUNT, engagementKey: ENGAGEMENT, authoriser: { name: 'Priya Shah', role: 'Head of Cloud Security' },
  authorisedOn: '2026-12-19', billing: true, confirmations: { permissions: true, dataHandling: true },
  signedForm: { reference: 'LTM-WAIQ-AUTH-0042', sha256: 'a'.repeat(64) }, restricted: 'no', ...over
});
async function authorised(over: Record<string, unknown> = {}) {
  const r = await call(event('POST', { body: authorisation(over) }));
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data as { authorisationId: string; externalId: string; roleName: string; validUntil: string; template: { Description: string } };
}
const roleOf = (a: { roleName: string }, account = ACCOUNT) => `arn:aws:iam::${account}:role/${a.roleName}`;
async function started_(a: { authorisationId: string; roleName: string }, over: Record<string, unknown> = {}) {
  return call(event('POST', { body: { action: 'start', authorisationId: a.authorisationId, roleArn: roleOf(a), engagementKey: ENGAGEMENT, homeRegion: 'eu-west-2', ...over } }));
}

describe('well-architected-iq-scan: who may use it', () => {
  it('tells any user of the accelerator whether live scans are on, and only consultants may scan', async () => {
    const c = await call(event('GET'));
    expect(c.status).toBe(200);
    expect(c.body.data).toMatchObject({ enabled: true, canScan: true, cloud: 'aws', principalArn: PRINCIPAL, authorisationDays: 14, bundleHours: 24, sessionMinutes: 60 });
    expect(c.headers?.['Cache-Control']).toBe('no-store');
    const other = await call(event('GET', { groups: '[]' }));
    expect(other.body.data.canScan).toBe(false);
    expect((await call(event('POST', { body: authorisation(), groups: '[]' }))).status).toBe(403);
    expect((await call(event('GET', { query: { scan: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0' }, groups: '[]' }))).status).toBe(403);
  });
  it('refuses unknown actions, bad JSON and large bodies', async () => {
    expect((await call(event('POST', { body: { action: 'delete' } }))).body.error).toBe('unknown_action');
    expect((await call(event('POST', { raw: '{oops' }))).status).toBe(400);
    expect((await call(event('POST', { raw: JSON.stringify({ action: 'authorise', pad: 'x'.repeat(9000) }) }))).status).toBe(413);
  });
});

describe('well-architected-iq-scan: the client authorisation (W6-DESIGN section 5)', () => {
  it('records it with a new external ID and role name, valid 14 days, and keeps only the hashed account id', async () => {
    const a = await authorised();
    expect(a.externalId).toMatch(/^ltm-waiq-[0-9a-f]{32}$/);
    expect(a.roleName).toMatch(/^ltm-waiq-scan-[0-9a-f]{8}$/);
    expect(a.validUntil).toBe('2027-01-01T23:59:59Z');
    const item = store.items.get('auth#' + a.authorisationId)!;
    expect(item).toMatchObject({ scopeHash: hash(ACCOUNT), billing: true, authoriser: { name: 'Priya Shah', role: 'Head of Cloud Security' }, recordedBy: { user: 'sub-consultant', role: 'consultant' } });
    expect(JSON.stringify([...store.items.values()])).not.toContain(ACCOUNT);
    expect(Number(item.expiresAt) - NOW.getTime() / 1000).toBe(730 * 86400);
    const b = await authorised();
    expect(b.externalId).not.toBe(a.externalId);
  });
  it('needs the account, the authoriser, the date, the billing choice and both confirmations', async () => {
    const r = await call(event('POST', { body: authorisation({ accountId: '1234', authoriser: { name: '' }, billing: 'yes', confirmations: { permissions: true } }) }));
    expect(r.status).toBe(400);
    expect(r.body.details.join(' ')).toMatch(/accountId.*authoriser.*billing.*confirmations/s);
    expect((await call(event('POST', { body: authorisation({ authorisedOn: '2026-12-22' }) }))).body.message).toMatch(/in the future/);
    expect((await call(event('POST', { body: authorisation({ authorisedOn: '2026-12-01' }) }))).body.error).toBe('authorisation_expired');
    expect((await call(event('POST', { body: authorisation({ cloud: 'azure' }) }))).body.error).toBe('cloud_not_available');
    expect(AUTHORISATION_DAYS).toBe(14);
  });
  it('needs the signed authorisation form: its reference and the SHA-256 of the signed file (W6c V22)', async () => {
    for (const signedForm of [undefined, { reference: 'LTM-1' }, { reference: 'bad ref; rm -rf', sha256: 'a'.repeat(64) }, { reference: 'LTM-1', sha256: 'xyz' }]) {
      const r = await call(event('POST', { body: authorisation({ signedForm }) }));
      expect(r.status).toBe(400);
      expect(r.body.details.join(' ')).toMatch(/signedForm/);
    }
    const a = await authorised({ signedForm: { reference: 'LTM-WAIQ-AUTH-0042', sha256: 'AB'.repeat(32) } });
    expect(store.items.get('auth#' + a.authorisationId)).toMatchObject({ signedForm: { reference: 'LTM-WAIQ-AUTH-0042', sha256: 'ab'.repeat(32) } });
    // The administrator who deploys the setup file sees what was authorised, where LTM processes, and the deliberate denied attempt.
    expect(a.template.Description).toMatch(/signed form LTM-WAIQ-AUTH-0042.*valid to.*denied.*Mumbai \(ap-south-1\), India.*personal data/s);
    expect(Buffer.byteLength(a.template.Description)).toBeLessThanOrEqual(1024);
  });
  it('refuses a restricted client, or one not known, unless a clearance is recorded (W6c V24)', async () => {
    expect((await call(event('POST', { body: authorisation({ restricted: undefined }) }))).body.details.join(' ')).toMatch(/restricted/);
    const yes = await call(event('POST', { body: authorisation({ restricted: 'yes' }) }));
    expect(yes).toMatchObject({ status: 409, body: { error: 'restricted_client' } });
    expect(yes.body.message).toMatch(/collector script/);
    expect((await call(event('POST', { body: authorisation({ restricted: 'unknown' }) }))).body.error).toBe('restricted_client');
    const cleared = await authorised({ restricted: 'yes', clearanceReference: 'COUNSEL-2027-007' });
    expect(store.items.get('auth#' + cleared.authorisationId)).toMatchObject({ restriction: { answer: 'yes', clearanceReference: 'COUNSEL-2027-007' } });
  });
});

describe('well-architected-iq-scan: starting a scan', () => {
  it('writes the job and the audit record, then starts one build', async () => {
    const a = await authorised();
    const r = await started_(a);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const { scanId } = r.body.data;
    expect(started).toEqual([scanId]);
    expect(store.items.get('job#' + scanId)).toMatchObject({ roleArn: roleOf(a), externalId: a.externalId, engagementKey: ENGAGEMENT, scopeHash: hash(ACCOUNT), billing: true, homeRegion: 'eu-west-2' });
    expect(Number(store.items.get('job#' + scanId)!.expiresAt) - NOW.getTime() / 1000).toBe(2 * 3600);
    const rec = store.items.get('scan#' + scanId)!;
    expect(rec).toMatchObject({ status: 'queued', buildId: `ltm-waiq:${scanId}`, runBy: { user: 'sub-consultant', role: 'consultant' }, scopeHash: hash(ACCOUNT),
      authorisation: { authoriserRole: 'Head of Cloud Security', authorisedOn: '2026-12-19' }, access: { method: 'assume-role', roleRef: hash(roleOf(a)), maxSessionSeconds: 3600 } });
    // The audit record names neither the account, the role, the external ID nor the engagement key.
    for (const secret of [ACCOUNT, a.roleName, a.externalId, ENGAGEMENT]) expect(JSON.stringify(rec)).not.toContain(secret);
  });
  it('refuses a role in another account, a role the template did not make, and a role of another partition', async () => {
    const a = await authorised();
    expect((await started_(a, { roleArn: roleOf(a, '210987654321') })).body.error).toBe('wrong_account');
    expect((await started_(a, { engagementKey: 'ffffffffffffffffffffffff' })).body.error).toBe('wrong_account');
    expect((await started_(a, { roleArn: `arn:aws:iam::${ACCOUNT}:role/ltm-waiq-scan-00000000` })).body.error).toBe('wrong_role');
    for (const roleArn of [`arn:aws:iam::${ACCOUNT}:role/OrganizationAccountAccessRole`, `arn:aws-us-gov:iam::${ACCOUNT}:role/${a.roleName}`, `arn:aws:iam::${ACCOUNT}:role/path/${a.roleName}`])
      expect((await started_(a, { roleArn })).status, roleArn).toBe(400);
    expect((await started_(a, { homeRegion: 'mars-1' })).status).toBe(400);
    expect(started).toEqual([]);
  });
  it("refuses another consultant's authorisation, an expired one, and more than the scans it allows", async () => {
    const a = await authorised();
    const other = await call(event('POST', { sub: 'sub-other', body: { action: 'start', authorisationId: a.authorisationId, roleArn: roleOf(a), engagementKey: ENGAGEMENT } }));
    expect(other.status).toBe(404);
    for (let i = 0; i < MAX_SCANS_PER_AUTHORISATION; i++) expect((await started_(a)).status).toBe(200);
    expect((await started_(a)).status).toBe(429);
    const b = await authorised();
    clock = new Date('2027-01-02T00:00:00Z');
    expect((await started_(b)).body.error).toBe('authorisation_expired');
  });
  it('records a failure and drops the job when the build cannot start', async () => {
    startFails = true;
    const a = await authorised();
    const r = await started_(a);
    expect(r.status).toBe(503);
    const rec = [...store.items.values()].find(i => i.kind === 'scan')!;
    expect(rec).toMatchObject({ status: 'failed', reason: expect.stringMatching(/could not be started/) });
    expect([...store.items.keys()].some(k => k.startsWith('job#'))).toBe(false);
  });
});

describe('well-architected-iq-scan: progress, hand-over and receipt', () => {
  async function scan() {
    const a = await authorised();
    return { a, scanId: (await started_(a)).body.data.scanId as string };
  }
  const status = (scanId: string, sub?: string) => call(event('GET', { query: { scan: scanId }, sub }));

  it('shows a queued scan to the consultant who started it, and to no one else', async () => {
    const { scanId } = await scan();
    const r = await status(scanId);
    expect(r.body.data.scan).toMatchObject({ scanId, status: 'queued' });
    expect(r.body.data.receipt).toBeUndefined();
    expect((await status(scanId, 'sub-other')).status).toBe(404);
    expect((await status('not-a-scan')).status).toBe(404);
  });
  it('fails a scan whose build ended without recording an outcome', async () => {
    const { scanId } = await scan();
    await store.update('scan#' + scanId, { status: 'running' });
    buildState = 'TIMED_OUT';
    const r = await status(scanId);
    expect(r.body.data.scan).toMatchObject({ status: 'failed', reason: expect.stringMatching(/ended without finishing \(TIMED_OUT\)/) });
    expect(store.items.has('job#' + scanId)).toBe(false);
    expect(r.body.data.receipt.scan.status).toBe('failed');
  });
  it('hands over the held bundle with the receipt, then deletes it when collected', async () => {
    const { a, scanId } = await scan();
    await store.update('scan#' + scanId, { status: 'complete', startedAt: '2026-12-20T09:00:05Z', finishedAt: '2026-12-20T09:12:00Z', precheck: 'refused without the external ID',
      accessGrantedAt: '2026-12-20T09:00:06Z', accessExpiresAt: '2026-12-20T10:00:06Z', collector: 'ltm-waiq-collect-aws 0.4.0', permissions: { base: 'granted', billing: 'granted' },
      counts: { collected: 30, partial: 1, 'not-permitted': 0, 'not-enabled': 2, error: 0 }, rulesRun: ['AWS-SEC-02', 'AWS-COST-01'], calls: [{ rule: 'AWS-SEC-02', call: 'iam list-users', outcome: 'ok', count: 1 }],
      digest: 'd'.repeat(64), bundleHeld: true });
    await store.create({ pk: 'bundle#' + scanId, bundle: JSON.stringify({ format: 'waiq-bundle', digest: 'd'.repeat(64) }), expiresAt: NOW.getTime() / 1000 + 24 * 3600 });
    const r = await status(scanId);
    expect(r.body.data.bundle).toEqual({ format: 'waiq-bundle', digest: 'd'.repeat(64) });
    const rc = r.body.data.receipt;
    expect(rc).toMatchObject({ format: 'waiq-scan-receipt', scope: { cloud: 'aws', kind: 'account', hash: hash(ACCOUNT) }, authorisation: { authoriserRole: 'Head of Cloud Security', billing: true },
      access: { method: 'assume-role', checkWithoutExternalId: 'refused without the external ID', expiresAt: '2026-12-20T10:00:06Z', maxSessionSeconds: 3600 }, outcome: { digest: 'd'.repeat(64), signingKey: KEY_ARN } });
    expect(rc.permissionsUsed.find((p: any) => p.rule === 'AWS-SEC-02').actions).toEqual(expect.arrayContaining(['iam:ListUsers']));
    for (const secret of [ACCOUNT, a.roleName, a.externalId, ENGAGEMENT]) expect(JSON.stringify(r.body)).not.toContain(secret);

    expect((await call(event('POST', { body: { action: 'collected', scanId } }))).status).toBe(200);
    expect(store.items.has('bundle#' + scanId)).toBe(false);
    const after = await status(scanId);
    expect(after.body.data.bundle).toBeUndefined();
    expect(after.body.data.scan).toMatchObject({ bundleHeld: false, collectedAt: NOW.toISOString().replace('.000', '') });
  });
  it('reports a bundle past its 24 hours as no longer held', async () => {
    const { scanId } = await scan();
    await store.update('scan#' + scanId, { status: 'complete', bundleHeld: true });
    expect((await status(scanId)).body.data.scan.bundleHeld).toBe(false);
  });
  it('does not serve a bundle whose expiry has passed, though DynamoDB has not yet removed it (W6c V3)', async () => {
    const { scanId } = await scan();
    await store.update('scan#' + scanId, { status: 'complete', bundleHeld: true });
    await store.create({ pk: 'bundle#' + scanId, bundle: JSON.stringify({ format: 'waiq-bundle' }), expiresAt: NOW.getTime() / 1000 - 1 });
    const r = await status(scanId);
    expect(r.body.data.bundle).toBeUndefined();
    expect(r.body.data.scan.bundleHeld).toBe(false);
  });
  it('records the client\'s teardown once, and only when confirmed', async () => {
    const { scanId } = await scan();
    expect((await call(event('POST', { body: { action: 'teardown', scanId } }))).status).toBe(400);
    const first = await call(event('POST', { body: { action: 'teardown', scanId, confirmed: true } }));
    clock = new Date('2026-12-21T09:00:00Z');
    const again = await call(event('POST', { body: { action: 'teardown', scanId, confirmed: true } }));
    expect(again.body.data.teardownReportedByClientAt).toBe(first.body.data.teardownReportedByClientAt);
    const ended = receipt(store.items.get('scan#' + scanId)!).accessEnded;
    expect(ended).toMatchObject({ teardownReportedByClientAt: '2026-12-20T09:00:00Z', teardownNote: expect.stringMatching(/not verified by LTM/) });
    expect((await call(event('POST', { sub: 'sub-other', body: { action: 'teardown', scanId, confirmed: true } }))).status).toBe(404);
  });
});

describe('well-architected-iq-scan: with the real scan job between the API calls', () => {
  it('the job reads what the API wrote, and the API hands over a bundle the engine accepts', async () => {
    const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const a = await authorised();
    const { scanId } = (await started_(a, { homeRegion: 'us-east-1' })).body.data;
    // The scan table, as DynamoDB holds it, for the stand-in CLI the job calls.
    const dir = mkdtempSync(join(tmpdir(), 'waiq-api-job-'));
    const FX = join(__dirname, '..', '..', '..', 'packages', 'engine-core', 'test', 'fixtures', 'waiq-collector');
    copyFileSync(join(FX, 'fake-aws-connector.py'), join(dir, 'aws'));
    chmodSync(join(dir, 'aws'), 0o755);
    copyFileSync(join(FX, 'fake-aws.py'), join(dir, 'fake-aws.py'));
    const typed = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, toAttr(v)]));
    writeFileSync(join(dir, 'ddb.json'), JSON.stringify({ table: 'scans', items: Object.fromEntries([...store.items].map(([k, v]) => [k, typed(v)])) }));
    writeFileSync(join(dir, 'key.pem'), pair.privateKey.export({ format: 'pem', type: 'pkcs8' }));
    const env: Record<string, string> = { PATH: `${dir}:${process.env.PATH}`, WAIQ_SCAN_ID: scanId, WAIQ_TABLE: 'scans', WAIQ_SIGNING_KEY_ARN: KEY_ARN,
      WAIQ_FIXTURE: join(FX, 'good.json'), WAIQ_CALLLOG: join(dir, 'calls.log'), WAIQ_NOW: '2026-12-20T09:00:00Z', WAIQ_DDB: join(dir, 'ddb.json'),
      WAIQ_STS: JSON.stringify({ externalId: a.externalId }), WAIQ_KMS_PEM: join(dir, 'key.pem'), WAIQ_KMS_KEY_ID: KEY_ARN, AWS_CONTAINER_CREDENTIALS_RELATIVE_URI: '/v2/credentials/x' };
    const p = spawnSync('python3', [join(__dirname, '..', '..', '..', 'Accelerators', 'assets', 'well-architected-iq', 'collectors', 'connector-aws.py')], { env, encoding: 'utf8', timeout: 60_000 });
    expect(p.status, p.stderr).toBe(0);
    const after = JSON.parse(readFileSync(join(dir, 'ddb.json'), 'utf8')).items as Record<string, Record<string, any>>;
    rmSync(dir, { recursive: true, force: true });
    store.items.clear();
    for (const [k, v] of Object.entries(after)) store.items.set(k, Object.fromEntries(Object.entries(v).map(([f, x]) => [f, fromAttr(x)])));
    expect(store.items.has('job#' + scanId)).toBe(false);

    const r = await call(event('GET', { query: { scan: scanId } }));
    expect(r.body.data.scan.status).toBe('complete');
    const keys = [{ keyId: KEY_ARN, spki: pair.publicKey.export({ format: 'der', type: 'spki' }).toString('base64') }];
    expect(checkBundle(r.body.data.bundle, 'b', ['aws'], '2026-12-21', { connectorKeys: keys })).toEqual([]);
    expect(r.body.data.bundle.scope.hash).toBe(hash(ACCOUNT));
    expect(r.body.data.receipt.outcome.digest).toBe(r.body.data.bundle.digest);
    expect(r.body.data.receipt.permissionsUsed.length).toBe(r.body.data.bundle.signals.length);
  }, 60_000);
});

describe('well-architected-iq-scan: the client setup file', () => {
  const roleOfTemplate = (t: any) => t.Resources.LtmWaiqScanRole.Properties;
  it('creates one read-only role that trusts only LTM, only with the external ID, for an hour at a time', async () => {
    const a = (await call(event('POST', { body: authorisation() }))).body.data;
    const t = a.template;
    expect(Object.keys(t.Resources)).toEqual(['LtmWaiqScanRole']);
    const role = roleOfTemplate(t);
    expect(role).toMatchObject({ RoleName: a.roleName, MaxSessionDuration: 3600 });
    expect(role.AssumeRolePolicyDocument.Statement).toEqual([{ Sid: 'LtmWellArchitectedIqScanJob', Effect: 'Allow', Principal: { AWS: PRINCIPAL }, Action: 'sts:AssumeRole', Condition: { StringEquals: { 'sts:ExternalId': a.externalId } } }]);
    expect(role.Policies.map((p: any) => p.PolicyName)).toEqual(['ltm-waiq-read', 'ltm-waiq-billing']);
    expect(role.Policies[0].PolicyDocument).toEqual(awsReadPolicy());
    expect(role.Policies[1].PolicyDocument).toEqual(awsBillingPolicy());
    // Every permission reads: no action that writes, deletes or changes access.
    const actions = role.Policies.flatMap((p: any) => p.PolicyDocument.Statement.flatMap((s: any) => s.Action));
    for (const act of actions) expect(act, act).toMatch(/^[a-z0-9-]+:(Get|List|Describe|Lookup|BatchGet|Search|View)/);
    // IAM limits a role's inline policies to 10,240 characters, and CloudFormation descriptions to 1,024.
    expect(role.Policies.map((p: any) => JSON.stringify(p.PolicyDocument)).join('').replace(/\s/g, '').length).toBeLessThan(10_240);
    expect(t.Description.length).toBeLessThanOrEqual(1024);
    expect(t.Outputs.RoleArn.Value).toEqual({ 'Fn::GetAtt': ['LtmWaiqScanRole', 'Arn'] });
    expect(a.teardown.join(' ')).toMatch(/Delete the CloudFormation stack.*revoke the role's active sessions/s);
  });
  it('leaves the billing policy out unless the client authorised the billing checks, and can be fetched again', async () => {
    const a = (await call(event('POST', { body: authorisation({ billing: false }) }))).body.data;
    expect(roleOfTemplate(a.template).Policies.map((p: any) => p.PolicyName)).toEqual(['ltm-waiq-read']);
    const again = await call(event('GET', { query: { authorisation: a.authorisationId } }));
    expect(again.body.data).toMatchObject({ authorisationId: a.authorisationId, roleName: a.roleName, externalId: a.externalId, scansUsed: 0, scansAllowed: 5 });
    expect(again.body.data.template).toEqual(a.template);
    expect((await call(event('GET', { query: { authorisation: a.authorisationId }, sub: 'sub-other' }))).status).toBe(404);
    expect((await call(event('GET', { query: { authorisation: a.authorisationId }, groups: '[]' }))).status).toBe(403);
  });
});
