/**
 * GET and POST /api/well-architected-iq/scan for Azure and Google Cloud (Well-Architected IQ W6b; W6-DESIGN.md section 13):
 * offered only once outbound identity federation is on, the client's setup script, the checks before a scan starts, and
 * what is never stored. The last test runs the real Azure scan job (connector-azure.py) against the stand-in CLIs between
 * the API's writes and reads.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { createHmac, generateKeyPairSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, copyFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handler, setScanDeps, federationIssuer, type ScanBuilds } from './handler';
import { memoryScanStore, toAttr, fromAttr } from './store';
import { setPermissionSource, setDomainStore } from '../_shared/access';
import { checkBundle, azureReadAccess, gcpReadAccess } from '../../../packages/engine-core/src/accelerators/well-architected-iq';
import { GetOutboundWebIdentityFederationInfoCommand } from '@aws-sdk/client-iam';

setPermissionSource(async () => ({ take: ['well-architected-iq'] }));
setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) });

const ROOT = join(__dirname, '..', '..', '..');
const FX = join(ROOT, 'packages', 'engine-core', 'test', 'fixtures', 'waiq-collector');
const PRINCIPAL = 'arn:aws:iam::000000000000:role/amplify-ltm-WaiqScanRole-ABC123';
const AZURE_ROLE = 'arn:aws:iam::000000000000:role/amplify-ltm-WaiqAzureScanRole-DEF456';
const GCP_ROLE = 'arn:aws:iam::000000000000:role/amplify-ltm-WaiqGcpScanRole-GHI789';
const ISSUER = 'https://0a1b2c3d-4e5f-6071-8293-a4b5c6d7e8f9.tokens.sts.global.api.aws';
const KEY_ARN = 'arn:aws:kms:ap-south-1:000000000000:key/11111111-2222-3333-4444-555555555555';
const ENGAGEMENT = '9c8b7a6f5e4d3c2b1a0f9e8d';
const TENANT = '72f988bf-86f1-41af-91ab-2d7cd011db47';
const APP = '3f2e1d0c-9b8a-4776-8554-433221100fed';
const ORG = '123456789012';
const PROJECT_NUMBER = '987654321098';
const NOW = new Date('2026-12-20T09:00:00Z');
const hash = (s: string, k = ENGAGEMENT) => createHmac('sha256', k).update(s).digest('hex').slice(0, 16);

let store: ReturnType<typeof memoryScanStore>;
let started: Record<string, string[]>;
let issuer: string | null;
const builds = (cloud: string): ScanBuilds => ({ async start(id) { started[cloud].push(id); return `${cloud}:${id}`; }, async status() { return 'IN_PROGRESS'; } });
beforeEach(() => {
  store = memoryScanStore();
  started = { aws: [], azure: [], gcp: [] };
  issuer = ISSUER;
  setScanDeps({ store, builds: builds('aws'), now: () => NOW, principalArn: PRINCIPAL, signingKeyArn: KEY_ARN,
    federated: { azure: { subject: AZURE_ROLE, builds: builds('azure') }, gcp: { subject: GCP_ROLE, builds: builds('gcp') } }, issuer: async () => issuer });
});

function event(method: string, o: { body?: unknown; query?: Record<string, string>; sub?: string; groups?: string } = {}): any {
  return {
    rawPath: '/api/well-architected-iq/scan',
    requestContext: { requestId: 'req-1', http: { method }, authorizer: { jwt: { claims: { email: 'consultant@ltm.com', sub: o.sub ?? 'sub-consultant', 'cognito:groups': o.groups ?? '[Consultant]' } } } },
    headers: {}, body: o.body === undefined ? undefined : JSON.stringify(o.body), isBase64Encoded: false, queryStringParameters: o.query
  };
}
async function call(e: any) {
  const res = (await handler(e)) as APIGatewayProxyStructuredResultV2;
  return { status: res.statusCode, body: JSON.parse(String(res.body || '{}')) };
}
const authorisation = (cloud: 'azure' | 'gcp', over: Record<string, unknown> = {}) => ({
  action: 'authorise', cloud, ...(cloud === 'azure' ? { tenantId: TENANT } : { organizationId: ORG }), engagementKey: ENGAGEMENT,
  authoriser: { name: 'Priya Shah', role: 'Head of Cloud Security' }, authorisedOn: '2026-12-19', billing: true, confirmations: { permissions: true, dataHandling: true, scope: true },
  signedForm: { reference: 'LTM-WAIQ-AUTH-0042', sha256: 'a'.repeat(64) }, restricted: 'no', ...over
});
async function authorised(cloud: 'azure' | 'gcp', over: Record<string, unknown> = {}) {
  const r = await call(event('POST', { body: authorisation(cloud, over) }));
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data;
}
const saOf = (a: { identityName: string }, project = 'contoso-security') => `${a.identityName}@${project}.iam.gserviceaccount.com`;
const startAzure = (a: any, over: Record<string, unknown> = {}) =>
  call(event('POST', { body: { action: 'start', cloud: 'azure', authorisationId: a.authorisationId, tenantId: TENANT, clientId: APP, engagementKey: ENGAGEMENT, ...over } }));
const startGcp = (a: any, over: Record<string, unknown> = {}) =>
  call(event('POST', { body: { action: 'start', cloud: 'gcp', authorisationId: a.authorisationId, organizationId: ORG, projectNumber: PROJECT_NUMBER, serviceAccount: saOf(a), engagementKey: ENGAGEMENT, ...over } }));
const NEVER = [TENANT, APP, ORG, PROJECT_NUMBER, 'contoso-security', ENGAGEMENT];
const leaks = (o: unknown) => NEVER.filter(s => JSON.stringify(o).includes(s));


/** Runs a setup or teardown script against the stand-in az or gcloud (fake-setup-cli.py), keeping its state between runs. */
function runSetup(tool: 'az' | 'gcloud', script: string, state: string, fail: Record<string, number> = {}) {
  const bin = mkdtempSync(join(tmpdir(), 'waiq-setup-'));
  copyFileSync(join(FX, 'fake-setup-cli.py'), join(bin, tool));
  writeFileSync(join(bin, 'sleep'), '#!/bin/sh\nexit 0\n');   // the scripts' retry waits
  for (const f of [tool, 'sleep']) chmodSync(join(bin, f), 0o755);
  const log = join(bin, 'calls.log');
  const p = spawnSync('bash', ['-s'], { input: script, encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH}`, WAIQ_SETUP_STATE: state, WAIQ_SETUP_LOG: log,
    WAIQ_SETUP_FAIL: JSON.stringify(fail), ORGANIZATION_ID: ORG, PROJECT_ID: 'contoso-security', HOME: bin } });
  const calls = (() => { try { return readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch { return []; } })();
  rmSync(bin, { recursive: true, force: true });
  return { status: p.status, stdout: p.stdout, stderr: p.stderr, calls };
}

describe('well-architected-iq-scan: Azure and Google Cloud are offered once federation is on', () => {
  it('reports each cloud as available only with LTM\'s issuer and the cloud\'s scan job', async () => {
    expect((await call(event('GET'))).body.data.clouds).toEqual({ aws: { available: true, sessionMinutes: 60 }, azure: { available: true, sessionMinutes: 30 }, gcp: { available: true, sessionMinutes: 30 } });
    issuer = null;
    const off = (await call(event('GET'))).body.data.clouds;
    expect([off.aws.available, off.azure.available, off.gcp.available]).toEqual([true, false, false]);
    const r = await call(event('POST', { body: authorisation('azure') }));
    expect(r.status).toBe(409);
    expect(r.body.message).toMatch(/outbound identity federation/);
    expect(store.items.size).toBe(0);
  });
  it('reads the issuer with iam:GetOutboundWebIdentityFederationInfo, and treats federation that is off as unavailable', async () => {
    const sent: unknown[] = [];
    const on = federationIssuer({ async send(c) { sent.push(c); return { IssuerIdentifier: ISSUER, JwtVendingEnabled: true }; } });
    expect(await on()).toBe(ISSUER);
    expect(await on()).toBe(ISSUER);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toBeInstanceOf(GetOutboundWebIdentityFederationInfoCommand);
    const off = federationIssuer({ async send() { throw Object.assign(new Error('off'), { name: 'FeatureDisabledException' }); } });
    expect(await off()).toBeNull();
    const odd = federationIssuer({ async send() { return { IssuerIdentifier: 'https://evil.example.com' }; } });
    expect(await odd()).toBeNull();
  });
});

describe('well-architected-iq-scan: an Azure authorisation and its setup script', () => {
  it('records the tenant as a keyed hash only, and writes a setup script that trusts LTM\'s issuer and Azure scan role', async () => {
    const a = await authorised('azure');
    expect(a).toMatchObject({ cloud: 'azure', issuer: ISSUER, subject: AZURE_ROLE, scansAllowed: 5 });
    expect(a.identityName).toMatch(/^ltm-waiq-scan-[0-9a-f]{8}$/);
    const rec = store.items.get('auth#' + a.authorisationId)!;
    expect(rec).toMatchObject({ cloud: 'azure', scopeKind: 'tenant', scopeHash: hash(TENANT) });
    expect(leaks(rec)).toEqual([]);
    const s: string = a.setupScript;
    expect(s).toMatch(/^#!\/usr\/bin\/env bash\n/);
    expect(s).toContain(`--display-name '${a.identityName}'`);
    expect(s).toContain(`"issuer": "${ISSUER}"`);
    expect(s).toContain(`"subject": "${AZURE_ROLE}"`);
    expect(s).toContain('"audiences": [\n    "api://AzureADTokenExchange"\n  ]');
    expect(s).toContain('--api-permissions 246dd0d5-5bd0-4def-940b-0421030a5b68=Role');
    expect(s).toContain(JSON.stringify(azureReadAccess().customRole, null, 2));
    expect(s).toContain('--scope "$SCOPE"');
    const commands = s.split('\n').filter(l => !l.startsWith('#')).join('\n');
    expect(commands).not.toMatch(/password|secret|create-for-rbac|credential reset|--cert/i);
    expect(spawnSync('bash', ['-n'], { input: s }).status).toBe(0);
    expect(spawnSync('bash', ['-n'], { input: a.teardownScript }).status).toBe(0);
    expect(a.teardownScript).toContain(`az ad app list --display-name '${a.identityName}'`);
    expect(a.teardownScript).toMatch(/az role assignment delete[\s\S]*az ad app delete/);
    const again = await call(event('GET', { query: { authorisation: a.authorisationId } }));
    expect(again.body.data.setupScript).toBe(s);
    // W6c V23: the administrator who runs it sees the authorisation, where LTM processes and that names can be personal data.
    expect(s).toMatch(/signed form LTM-WAIQ-AUTH-0042[\s\S]*AWS Mumbai \(ap-south-1\), India[\s\S]*personal data/);
    // W6c V10: the setup ends with the command that removes the administrator's elevated access, as Microsoft advises.
    expect(s).toContain(`echo '  az role assignment delete --assignee "$(az ad signed-in-user show --query id --output tsv)" --role "User Access Administrator" --scope "/"'`);
    expect(a.teardownScript).toContain('Now remove your elevated access');
  });
  it('requires the authoriser to confirm they can authorise every subscription in the tenant (W6c V21)', async () => {
    const r = await call(event('POST', { body: authorisation('azure', { confirmations: { permissions: true, dataHandling: true } }) }));
    expect(r.status).toBe(400);
    expect(r.body.details.join(' ')).toMatch(/confirmations\.scope.*every subscription in the tenant/);
    const a = await authorised('azure');
    expect(store.items.get('auth#' + a.authorisationId)).toMatchObject({ confirmations: { scopeAuthority: true } });
  });
  it('writes an Azure setup script that can be run again, and retries a role assignment not yet visible (W6c V10)', async () => {
    const a = await authorised('azure');
    const state = join(mkdtempSync(join(tmpdir(), 'waiq-state-')), 'state.json');
    const first = runSetup('az', a.setupScript, state, { assign: 2 });
    expect(first.status, first.stderr).toBe(0);
    expect(first.calls.filter(c => c.kind === 'create').map(c => c.what)).toEqual(['app', 'sp', 'federated-credential', 'role-definition']);
    expect(first.calls.filter(c => c.kind === 'refused')).toHaveLength(2);
    expect(first.calls.filter(c => c.kind === 'grant')).toEqual([expect.objectContaining({ role: 'LTM Well-Architected IQ Reader', scope: '/providers/Microsoft.Management/managementGroups/72f988bf-86f1-41af-91ab-2d7cd011db47' })]);
    expect(first.stdout).toMatch(/App \(client\) id: 3f2e1d0c/);
    // The elevation removal is printed for the administrator to run, not run by the script.
    expect(first.stdout).toContain('--assignee "$(az ad signed-in-user show --query id --output tsv)"');
    expect(first.calls.filter(c => c.argv?.[1] === 'signed-in-user')).toEqual([]);
    const second = runSetup('az', a.setupScript, state);
    expect(second.status, second.stderr).toBe(0);
    expect(second.calls.filter(c => c.kind === 'create')).toEqual([]);
    const down = runSetup('az', a.teardownScript, state);
    expect(down.status, down.stderr).toBe(0);
    expect(down.calls.map(c => c.kind)).toEqual(expect.arrayContaining(['revoke', 'delete']));
  });
  it('checks the tenant and the app id before it starts the Azure scan job', async () => {
    const a = await authorised('azure');
    expect((await startAzure(a, { tenantId: '00000000-1111-4222-8333-444444444444' })).body.error).toBe('wrong_tenant');
    expect((await startAzure(a, { clientId: 'not-an-app' })).status).toBe(400);
    expect((await startAzure(a, { engagementKey: 'ffffffffffffffffffff' })).body.error).toBe('wrong_tenant');
    expect((await call(event('POST', { body: { action: 'start', authorisationId: a.authorisationId, roleArn: 'arn:aws:iam::123456789012:role/ltm-waiq-scan-00000000', engagementKey: ENGAGEMENT } }))).status).toBe(404);
    const r = await startAzure(a, { clientId: APP.toUpperCase() });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const id = r.body.data.scanId;
    expect(started).toEqual({ aws: [], azure: [id], gcp: [] });
    expect(store.items.get('job#' + id)).toMatchObject({ cloud: 'azure', tenantId: TENANT, clientId: APP, engagementKey: ENGAGEMENT, scopeHash: hash(TENANT), billing: true });
    const scan = store.items.get('scan#' + id)!;
    expect(scan).toMatchObject({ cloud: 'azure', scopeKind: 'tenant', access: { method: 'federated', roleRef: hash(APP), maxSessionSeconds: 1800 } });
    expect(leaks(scan)).toEqual([]);
  });
});

describe('well-architected-iq-scan: a Google Cloud authorisation and its setup script', () => {
  it('writes a setup script with a provider that accepts only LTM\'s Google Cloud scan role, and a key-less service account', async () => {
    const a = await authorised('gcp', { billing: false });
    expect(a).toMatchObject({ cloud: 'gcp', subject: GCP_ROLE, providerId: 'ltm-waiq-aws', poolId: 'ltm-waiq-' + a.identityName.slice(-8) });
    expect(store.items.get('auth#' + a.authorisationId)).toMatchObject({ scopeKind: 'organization', scopeHash: hash('organizations/' + ORG) });
    const s: string = a.setupScript;
    expect(s).toContain(`--issuer-uri '${ISSUER}'`);
    expect(s).toContain(`SUBJECT='${GCP_ROLE}'`);
    expect(s).toContain(`--attribute-condition "assertion.sub == '\${SUBJECT}'"`);
    expect(s).toContain('--attribute-mapping "google.subject=assertion.sub"');
    expect(s).toContain('--role roles/iam.workloadIdentityUser');
    expect(s).toContain('principal://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL}/subject/${SUBJECT}');
    for (const role of gcpReadAccess().roles) expect(s).toContain(role);
    expect(s).toContain('--permissions logging.sinks.get,logging.sinks.list');
    expect(s.split('\n').filter(l => !l.startsWith('#')).join('\n')).not.toMatch(/keys create|--key-file|billing\.viewer/);
    expect(spawnSync('bash', ['-n'], { input: s }).status).toBe(0);
    expect(spawnSync('bash', ['-n'], { input: a.teardownScript }).status).toBe(0);
    expect(a.teardownScript).toMatch(/remove-iam-policy-binding[\s\S]*service-accounts delete[\s\S]*workload-identity-pools delete/);
    expect((await authorised('gcp', { billing: true })).setupScript).toContain('roles/billing.viewer');
  });
  it('writes a Google Cloud setup script whose grants end with the authorisation, that retries and can be run again (W6c V9, V17)', async () => {
    const a = await authorised('gcp', { billing: true });
    expect(a.setupScript).toMatch(/Workload Identity Pool Admin[\s\S]*Service\s*#?\s*Account Admin[\s\S]*Service Usage Admin/);
    expect(a.setupScript).toContain('cloudbilling.googleapis.com billingbudgets.googleapis.com');
    const state = join(mkdtempSync(join(tmpdir(), 'waiq-state-')), 'state.json');
    const first = runSetup('gcloud', a.setupScript, state, { 'sa-binding': 2 });
    expect(first.status, first.stderr).toBe(0);
    expect(first.calls.filter(c => c.kind === 'create').map(c => c.what)).toEqual(['pool', 'provider', 'service-account', 'custom-role']);
    expect(first.calls.filter(c => c.kind === 'refused')).toHaveLength(2);
    const grants = first.calls.filter(c => c.kind === 'grant');
    expect(grants.length).toBe(gcpReadAccess().roles.length + 2);
    for (const g of grants) expect(g.condition).toBe(`expression=request.time < timestamp("${a.validUntil}"),title=${a.poolId},description=Ends with LTM authorisation`);
    const second = runSetup('gcloud', a.setupScript, state);
    expect(second.status, second.stderr).toBe(0);
    expect(second.calls.filter(c => c.kind === 'create')).toEqual([]);
    const down = runSetup('gcloud', a.teardownScript, state);
    expect(down.status, down.stderr).toBe(0);
    expect(down.calls.filter(c => c.kind === 'revoke').every(c => c.all === true)).toBe(true);
    expect(down.stdout).toMatch(/remove-iam-policy-binding BILLING_ACCOUNT_ID .*roles\/billing.viewer/);
    // A pool the teardown deleted is restored, not created again, if the client sets up again within 30 days.
    const again = runSetup('gcloud', a.setupScript, state);
    expect(again.status, again.stderr).toBe(0);
    expect(again.calls.filter(c => c.kind === 'undelete').map(c => c.what)).toEqual(['pool']);
  });
  it('checks the organisation and the service account before it starts the Google Cloud scan job', async () => {
    const a = await authorised('gcp');
    expect((await startGcp(a, { organizationId: '555' })).body.error).toBe('wrong_organization');
    expect((await startGcp(a, { serviceAccount: 'ltm-waiq-scan-00000000@contoso-security.iam.gserviceaccount.com' })).body.error).toBe('wrong_identity');
    expect((await startGcp(a, { serviceAccount: 'someone@example.com' })).status).toBe(400);
    expect((await startGcp(a, { projectNumber: 'my-project' })).status).toBe(400);
    expect((await startAzure(a)).status).toBe(404);
    const r = await startGcp(a);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const id = r.body.data.scanId;
    expect(started.gcp).toEqual([id]);
    expect(store.items.get('job#' + id)).toMatchObject({ cloud: 'gcp', organizationId: ORG, projectNumber: PROJECT_NUMBER, serviceAccount: saOf(a), poolId: 'ltm-waiq-' + a.identityName.slice(-8), providerId: 'ltm-waiq-aws' });
    expect(leaks(store.items.get('scan#' + id))).toEqual([]);
  });
});

describe('well-architected-iq-scan: with the real Azure scan job between the API calls', () => {
  it('the job reads what the API wrote, signs in as the app, and the API hands over a bundle the engine accepts', async () => {
    const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const a = await authorised('azure');
    const { scanId } = (await startAzure(a)).body.data;
    // azure-good.json answers as a placeholder tenant id that is not a GUID, so the API could not be given it: point the
    // job's expected hash at the fixture's tenant, as the API would have for the real one.
    store.items.get('job#' + scanId)!.scopeHash = hash('72f988bf-0000-4000-8000-contoso00001');
    const dir = mkdtempSync(join(tmpdir(), 'waiq-api-azure-'));
    copyFileSync(join(FX, 'fake-aws-connector.py'), join(dir, 'aws'));
    copyFileSync(join(FX, 'fake-federated-cli.py'), join(dir, 'az'));
    for (const f of ['aws', 'az']) chmodSync(join(dir, f), 0o755);
    for (const f of ['fake-aws.py', 'fake-az.py']) copyFileSync(join(FX, f), join(dir, f));
    const typed = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, toAttr(v)]));
    writeFileSync(join(dir, 'ddb.json'), JSON.stringify({ table: 'scans', items: Object.fromEntries([...store.items].map(([k, v]) => [k, typed(v)])) }));
    writeFileSync(join(dir, 'key.pem'), pair.privateKey.export({ format: 'pem', type: 'pkcs8' }));
    const env: Record<string, string> = { PATH: `${dir}:${process.env.PATH}`, WAIQ_SCAN_ID: scanId, WAIQ_TABLE: 'scans', WAIQ_SIGNING_KEY_ARN: KEY_ARN,
      WAIQ_FIXTURE: join(FX, 'azure-good.json'), WAIQ_CALLLOG: join(dir, 'calls.log'), WAIQ_NOW: '2026-12-20T09:00:00Z', WAIQ_DDB: join(dir, 'ddb.json'),
      WAIQ_KMS_PEM: join(dir, 'key.pem'), WAIQ_KMS_KEY_ID: KEY_ARN, WAIQ_ISSUER: a.issuer, WAIQ_SCAN_ROLE: a.subject,
      WAIQ_FED: JSON.stringify({ app: APP, tenant: TENANT, audience: 'api://AzureADTokenExchange' }), AWS_REGION: 'ap-south-1',
      AWS_CONTAINER_CREDENTIALS_RELATIVE_URI: '/v2/credentials/x' };
    const p = spawnSync('python3', [join(ROOT, 'Accelerators', 'assets', 'well-architected-iq', 'collectors', 'connector-azure.py')], { env, encoding: 'utf8', timeout: 60_000 });
    expect(p.status, p.stderr).toBe(0);
    const after = JSON.parse(readFileSync(join(dir, 'ddb.json'), 'utf8')).items as Record<string, Record<string, any>>;
    rmSync(dir, { recursive: true, force: true });
    store.items.clear();
    for (const [k, v] of Object.entries(after)) store.items.set(k, Object.fromEntries(Object.entries(v).map(([f, x]) => [f, fromAttr(x)])));
    expect(store.items.has('job#' + scanId)).toBe(false);

    const r = await call(event('GET', { query: { scan: scanId } }));
    // W6c V6: LTM's token ends at 09:30, but Azure access tokens issued during the scan can last 90 minutes after it.
    expect(r.body.data.scan).toMatchObject({ cloud: 'azure', status: 'complete', ltmTokenExpiresAt: '2026-12-20T09:30:00Z', accessExpiresAt: '2026-12-20T10:30:00Z', accessEndedAt: '2026-12-20T09:00:00Z' });
    const keys = [{ keyId: KEY_ARN, spki: pair.publicKey.export({ format: 'der', type: 'spki' }).toString('base64') }];
    expect(checkBundle(r.body.data.bundle, 'b', ['azure'], '2026-12-21', { connectorKeys: keys })).toEqual([]);
    const rc = r.body.data.receipt;
    expect(rc.scope).toMatchObject({ cloud: 'azure', kind: 'tenant' });
    expect(rc.access).toMatchObject({ method: 'federated', signIn: expect.stringMatching(/no secret held/), maxSessionSeconds: 1800 });
    expect(rc.access).not.toHaveProperty('checkWithoutExternalId');
    expect(rc.access).toMatchObject({ ltmTokenExpiresAt: '2026-12-20T09:30:00Z', expiresAt: '2026-12-20T10:30:00Z', expiryBasis: expect.stringMatching(/90 minutes/) });
    // What the client can find in its Entra sign-in logs: LTM's issuer and subject, which its own trust names (W6c V26).
    expect(rc.correlation).toEqual({ issuer: expect.stringMatching(/tokens\.sts\.global\.api\.aws$/), subject: expect.stringMatching(/^arn:aws:iam::/) });
    expect(rc.authorisation.signedForm).toEqual({ reference: 'LTM-WAIQ-AUTH-0042', sha256: 'a'.repeat(64) });
    expect(rc.accessEnded.signedOutAt).toBe('2026-12-20T09:00:00Z');
    expect(leaks(rc)).toEqual([]);
  }, 60_000);
});
