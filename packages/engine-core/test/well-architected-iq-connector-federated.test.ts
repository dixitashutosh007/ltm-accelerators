/**
 * Well-Architected IQ W6b: the Azure and Google Cloud scan jobs (collectors/connector-azure.py, connector-gcp.py), run
 * against stand-ins: the AWS CLI (fake-aws-connector.py) for the scan table, KMS and the outbound federation token, and
 * the Azure CLI or gcloud (fake-federated-cli.py) that checks the sign-in against the client's trust and answers the
 * collector from the recorded tenant or organisation. Design: docs/well-architected-iq/W6-DESIGN.md, section 13.
 *
 * What these tests hold the jobs to:
 *   - the sign-in token is from AWS outbound identity federation: RS256, 30 minutes, the cloud's audience, LTM's scan
 *     role as subject; no secret is used anywhere;
 *   - every collector call is made signed in as the client's app or service account, with no AWS credential in reach;
 *   - the CLI's sign-in is removed when the job ends, whether the scan worked or not;
 *   - the bundle is the collector's own, for the authorised tenant or organisation, signed so the engine accepts it;
 *   - the scan record keeps no tenant, organisation, app, project, service account, token or engagement key.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync, createHmac } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync, copyFileSync, chmodSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkBundle, type Bundle } from '../src/accelerators/well-architected-iq';

const ROOT = join(__dirname, '..', '..', '..');
const COLLECTORS = join(ROOT, 'Accelerators', 'assets', 'well-architected-iq', 'collectors');
const FX = join(__dirname, 'fixtures', 'waiq-collector');
const NOW = '2026-12-20T09:00:00Z';
const DATE = '2026-12-21';
const SCAN = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
const TABLE = 'ltm-waiq-scans';
const KEY_ID = 'arn:aws:kms:ap-south-1:000000000000:key/11111111-2222-3333-4444-555555555555';
const ISSUER = 'https://0a1b2c3d-4e5f-6071-8293-a4b5c6d7e8f9.tokens.sts.global.api.aws';
const SCAN_ROLE = 'arn:aws:iam::000000000000:role/amplify-ltm-WaiqScanRole-ABC123';
const ENGAGEMENT = '9c8b7a6f5e4d3c2b1a0f9e8d';
const TENANT = '72f988bf-0000-4000-8000-contoso00001';       // the tenant in azure-good.json
const JOB_TENANT = '72f988bf-86f1-41af-91ab-2d7cd011db47';
const APP = '3f2e1d0c-9b8a-4776-8554-433221100fed';
const ORG = '123456789012';                                  // the organisation in gcp-good.json
const PROJECT_NUMBER = '987654321098';
const SA = 'ltm-waiq-scan-1a2b3c4d@contoso-security.iam.gserviceaccount.com';
const GCP_AUDIENCE = `https://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/ltm-waiq-1a2b3c4d/providers/ltm-waiq-aws`;
const scopeHash = (scope: string, key = ENGAGEMENT) => createHmac('sha256', key).update(scope).digest('hex').slice(0, 16);
const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const KEYS = [{ keyId: KEY_ID, spki: pair.publicKey.export({ format: 'der', type: 'spki' }).toString('base64') }];

const typed = (v: unknown): any =>
  typeof v === 'boolean' ? { BOOL: v } : typeof v === 'number' ? { N: String(v) } : typeof v === 'string' ? { S: v }
  : Array.isArray(v) ? { L: v.map(typed) } : v && typeof v === 'object' ? { M: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typed(x)])) } : { NULL: true };
const plain = (a: any): any => {
  const [[t, v]] = Object.entries(a) as [string, any][];
  return t === 'S' || t === 'BOOL' ? v : t === 'N' ? Number(v) : t === 'L' ? v.map(plain) : t === 'M' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : null;
};
const item = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typed(v)]));

type Cloud = 'azure' | 'gcp';
const JOBS: Record<Cloud, Record<string, unknown>> = {
  azure: { cloud: 'azure', tenantId: JOB_TENANT, clientId: APP, engagementKey: ENGAGEMENT, scopeHash: scopeHash(TENANT), billing: true },
  gcp: { cloud: 'gcp', organizationId: ORG, projectNumber: PROJECT_NUMBER, poolId: 'ltm-waiq-1a2b3c4d', providerId: 'ltm-waiq-aws', serviceAccount: SA,
         engagementKey: ENGAGEMENT, scopeHash: scopeHash('organizations/' + ORG), billing: true }
};
const TRUST: Record<Cloud, Record<string, unknown>> = {
  azure: { app: APP, tenant: JOB_TENANT, audience: 'api://AzureADTokenExchange' },
  gcp: { audience: GCP_AUDIENCE, serviceAccount: SA }
};

interface Run { status: number | null; stderr: string; items: Record<string, any>; calls: any[]; folders: string[] }
function runScan(cloud: Cloud, o: { job?: Record<string, unknown>; trust?: Record<string, unknown>; wit?: Record<string, unknown>; env?: Record<string, string> } = {}): Run {
  const dir = mkdtempSync(join(tmpdir(), 'waiq-fed-'));
  copyFileSync(join(FX, 'fake-aws-connector.py'), join(dir, 'aws'));
  const cli = cloud === 'azure' ? 'az' : 'gcloud';
  copyFileSync(join(FX, 'fake-federated-cli.py'), join(dir, cli));
  for (const f of ['aws', cli]) chmodSync(join(dir, f), 0o755);
  for (const f of ['fake-aws.py', 'fake-az.py', 'fake-cli.py']) copyFileSync(join(FX, f), join(dir, f));
  const job = { ...JOBS[cloud], ...o.job };
  const items = { [`scan#${SCAN}`]: item({ pk: `scan#${SCAN}`, status: 'queued', cloud }), [`job#${SCAN}`]: item({ pk: `job#${SCAN}`, ...job }) };
  writeFileSync(join(dir, 'ddb.json'), JSON.stringify({ table: TABLE, items }));
  writeFileSync(join(dir, 'key.pem'), pair.privateKey.export({ format: 'pem', type: 'pkcs8' }));
  const tmp = mkdtempSync(join(tmpdir(), 'waiq-fed-tmp-'));
  const env: Record<string, string> = Object.fromEntries(Object.entries(process.env).filter(([k, v]) => !k.startsWith('AWS_') && v !== undefined)) as any;
  Object.assign(env, {
    PATH: `${dir}:${process.env.PATH}`, TMPDIR: tmp, WAIQ_SCAN_ID: SCAN, WAIQ_TABLE: TABLE, WAIQ_SIGNING_KEY_ARN: KEY_ID,
    WAIQ_FIXTURE: join(FX, cloud === 'azure' ? 'azure-good.json' : 'gcp-good.json'), WAIQ_CALLLOG: join(dir, 'calls.log'), WAIQ_NOW: NOW,
    WAIQ_DDB: join(dir, 'ddb.json'), WAIQ_KMS_PEM: join(dir, 'key.pem'), WAIQ_KMS_KEY_ID: KEY_ID, WAIQ_ISSUER: ISSUER, WAIQ_SCAN_ROLE: SCAN_ROLE,
    WAIQ_FED: JSON.stringify({ ...TRUST[cloud], ...o.trust }), WAIQ_WIT: JSON.stringify(o.wit ?? {}), WAIQ_PROPAGATION_WAIT: '0',
    AWS_CONTAINER_CREDENTIALS_RELATIVE_URI: '/v2/credentials/ltm-build', AWS_REGION: 'ap-south-1', AWS_DEFAULT_REGION: 'ap-south-1',
    ...o.env
  });
  const p = spawnSync('python3', [join(COLLECTORS, `connector-${cloud}.py`)], { env, encoding: 'utf8', timeout: 120_000 });
  const db = JSON.parse(readFileSync(join(dir, 'ddb.json'), 'utf8'));
  const log = join(dir, 'calls.log');
  const calls = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
  const folders = readdirSync(tmp);
  rmSync(dir, { recursive: true, force: true });
  rmSync(tmp, { recursive: true, force: true });
  return { status: p.status, stderr: p.stderr, calls, folders,
    items: Object.fromEntries(Object.entries(db.items).map(([k, v]) => [k, Object.fromEntries(Object.entries(v as any).map(([f, x]) => [f, plain(x)]))])) };
}
const record = (r: Run) => r.items[`scan#${SCAN}`];
const bundleOf = (r: Run) => JSON.parse(r.items[`bundle#${SCAN}`].bundle) as Bundle;
const lastIndex = (xs: any[], f: (c: any) => boolean) => { for (let i = xs.length - 1; i >= 0; i--) if (f(xs[i])) return i; return -1; };
const SECRETS = [JOB_TENANT, TENANT, APP, ORG, PROJECT_NUMBER, SA, 'ltm-waiq-1a2b3c4d', ENGAGEMENT, ISSUER, SCAN_ROLE, 'eyJ'];

for (const cloud of ['azure', 'gcp'] as const) {
  describe(`${cloud === 'azure' ? 'Azure' : 'Google Cloud'} live connector: the scan job (W6b)`, { timeout: 60_000 }, () => {
    let ok: Run;
    beforeAll(() => { ok = runScan(cloud); }, 60_000);
    const cliName = cloud === 'azure' ? 'az' : 'gcloud';
    const collectorCalls = (r: Run) => r.calls.filter(c => c.tool === cliName && !['login', 'logout', 'auth login', 'auth revoke'].includes(c.cli));

    it('completes a scan and leaves a signed bundle the engine accepts', () => {
      expect(ok.status, ok.stderr).toBe(0);
      const b = bundleOf(ok);
      expect(b).toMatchObject({ cloud, collectedBy: 'connector' });
      expect(b.signature).toMatchObject({ scanId: SCAN, keyId: KEY_ID, algorithm: 'ECDSA_SHA_256' });
      expect(checkBundle(b, 'b', [cloud], DATE, { connectorKeys: KEYS })).toEqual([]);
      expect(b.scope.hash).toBe(JOBS[cloud].scopeHash);
    });

    it('signs in with an RS256 token from AWS outbound identity federation, for 30 minutes, made for this cloud', () => {
      const wit = ok.calls.filter(c => c.cli === 'sts get-web-identity-token');
      expect(wit).toHaveLength(1);
      expect(wit[0]).toMatchObject({ audience: cloud === 'azure' ? 'api://AzureADTokenExchange' : GCP_AUDIENCE, signingAlgorithm: 'RS256', durationSeconds: '1800',
        region: 'ap-south-1', endpoint: 'https://sts.ap-south-1.amazonaws.com', identity: 'ltm' });
      const login = ok.calls.filter(c => c.cli === (cloud === 'azure' ? 'login' : 'auth login'));
      expect(login).toHaveLength(1);
      expect(login[0].claims).toMatchObject({ iss: ISSUER, sub: SCAN_ROLE });
      expect(login[0].awsInReach).toBe(false);
      if (cloud === 'azure') expect(login[0]).toMatchObject({ username: APP, tenant: JOB_TENANT, servicePrincipal: true });
      else expect(login[0].config).toMatchObject({ type: 'external_account', audience: GCP_AUDIENCE.replace('https:', ''), token_url: 'https://sts.googleapis.com/v1/token',
        subject_token_type: 'urn:ietf:params:oauth:token-type:jwt', service_account_impersonation_url: `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${SA}:generateAccessToken`,
        service_account_impersonation: { token_lifetime_seconds: 1800 } });
      // W6c V6: LTM's token lasts 30 minutes, but the cloud's access tokens can outlast it: 90 minutes (Azure), 30 (Google Cloud).
      expect(record(ok)).toMatchObject({ status: 'complete', accessGrantedAt: NOW, ltmTokenExpiresAt: '2026-12-20T09:30:00Z',
        accessExpiresAt: cloud === 'azure' ? '2026-12-20T10:30:00Z' : '2026-12-20T09:30:00Z' });
    });

    it("makes every collector call signed in as the client's identity, with no AWS credential in reach", () => {
      expect(collectorCalls(ok).length).toBeGreaterThan(10);
      for (const c of collectorCalls(ok)) expect(c, c.cli).toMatchObject({ signedInAs: cloud === 'azure' ? APP : SA, awsInReach: false, folder: true });
    });

    it("removes the CLI's sign-in and its folder when the job ends", () => {
      const out = cloud === 'azure' ? 'logout' : 'auth revoke';
      const last = lastIndex(ok.calls, c => c.tool === cliName);
      expect(ok.calls[last].cli).toBe(out);
      expect(ok.calls.filter(c => c.cli === out)).toHaveLength(1);
      expect(ok.folders.filter(f => existsSync(join(tmpdir(), f, cloud === 'azure' ? 'azure' : 'gcloud')))).toEqual([]);
    });

    it('holds the bundle for the page, drops the job, and records nothing that identifies the client', () => {
      expect(ok.items[`job#${SCAN}`]).toBeUndefined();
      const rec = JSON.stringify(record(ok));
      expect(SECRETS.filter(s => rec.includes(s))).toEqual([]);
      expect(record(ok).bundleHeld).toBe(true);
      expect(record(ok).precheck).toMatch(/no (secret|key) held/);
    });

    it('discards a bundle for another tenant or organisation', () => {
      const r = runScan(cloud, { job: { scopeHash: scopeHash('someone-else') } });
      expect(r.status).toBe(1);
      expect(record(r)).toMatchObject({ status: 'failed' });
      expect(record(r).reason).toMatch(/different (tenant|organisation)/);
      expect(r.items[`bundle#${SCAN}`]).toBeUndefined();
      expect(r.calls[lastIndex(r.calls, c => c.tool === cliName)].cli).toBe(cloud === 'azure' ? 'logout' : 'auth revoke');
    });

    it("stops, reading nothing, when the client's trust does not accept LTM's token", () => {
      const r = runScan(cloud, { trust: { refuse: true } });
      expect(r.status).toBe(1);
      expect(record(r).reason).toMatch(/could not sign/);
      expect(collectorCalls(r)).toEqual([]);
      expect(JSON.stringify(record(r))).not.toMatch(/AADSTS700213 No matching|invalid_grant|presented assertion/);
    });

    it('stops with a clear reason when LTM cannot get its token', () => {
      const r = runScan(cloud, { wit: { refuse: true } });
      expect(record(r)).toMatchObject({ status: 'failed' });
      expect(record(r).reason).toMatch(/could not get its sign-in token \(OutboundWebIdentityFederationDisabledException\)/);
      expect(r.calls.filter(c => c.tool === cliName)).toEqual([]);
    });

    it('refuses a job past its expiry, which DynamoDB may not have removed yet (W6c V3)', () => {
      const r = runScan(cloud, { job: { expiresAt: Date.parse(NOW) / 1000 - 1 } });
      expect(record(r)).toMatchObject({ status: 'failed' });
      expect(record(r).reason).toMatch(/job has expired/);
      expect(r.calls.filter(c => c.cli === 'sts get-web-identity-token')).toEqual([]);
    });

    it('refuses a job that does not name the identity to sign in as', () => {
      const r = runScan(cloud, { job: cloud === 'azure' ? { clientId: 'not-a-guid' } : { serviceAccount: 'someone@example.com' } });
      expect(record(r).reason).toMatch(/does not name/);
      expect(r.calls.filter(c => c.cli === 'sts get-web-identity-token')).toEqual([]);
    });
  });
}

describe('Azure live connector: a new app, credential or role assignment still propagating', { timeout: 60_000 }, () => {
  it('retries the sign-in while Entra answers AADSTS70021, then scans', () => {
    const r = runScan('azure', { trust: { propagating: 2 } });
    expect(r.status, r.stderr).toBe(0);
    expect(r.calls.filter(c => c.cli === 'login')).toHaveLength(3);
    expect(record(r).status).toBe('complete');
  });

  it('also retries AADSTS700016, an app the directory does not show yet (W6c V11)', () => {
    const r = runScan('azure', { trust: { propagating: 1, propagatingCode: 'AADSTS700016' } });
    expect(r.status, r.stderr).toBe(0);
    expect(r.calls.filter(c => c.cli === 'login')).toHaveLength(2);
  });

  it('signs in again, with a fresh token, until the app sees a subscription, then scans (W6c V11)', () => {
    const r = runScan('azure', { trust: { unassigned: 2 } });
    expect(r.status, r.stderr).toBe(0);
    expect(r.calls.filter(c => c.cli === 'login')).toHaveLength(3);
    expect(r.calls.filter(c => c.cli === 'sts get-web-identity-token')).toHaveLength(3);
    const firstCollectorCall = r.calls.findIndex(c => c.tool === 'az' && !['login', 'logout', 'account list'].includes(c.cli));
    expect(lastIndex(r.calls, c => c.cli === 'account list')).toBeLessThan(firstCollectorCall);
    expect(record(r).status).toBe('complete');
  });

  it('stops, reading nothing, if the app still sees no subscription when the wait ends', () => {
    const r = runScan('azure', { trust: { unassigned: 99 }, env: { WAIQ_ASSIGNMENT_SECONDS: '0' } });
    expect(record(r)).toMatchObject({ status: 'failed' });
    expect(record(r).reason).toMatch(/can see no subscription/);
    expect(r.calls.filter(c => c.tool === 'az' && !['login', 'logout', 'account list'].includes(c.cli))).toEqual([]);
    expect(r.calls[lastIndex(r.calls, c => c.tool === 'az')].cli).toBe('logout');
  });
});

describe('the scan jobs ship with what they import', () => {
  it('every local module a scan job imports is in the CodeBuild asset backend.ts builds', () => {
    const backend = readFileSync(join(ROOT, 'amplify', 'backend.ts'), 'utf8');
    const shipped = new Set([...backend.matchAll(/'!([\w.-]+\.py)'/g)].map(m => m[1]));
    const local = new Set(readdirSync(COLLECTORS).filter(f => f.endsWith('.py')).map(f => f.replace(/\.py$/, '')));
    for (const job of [...shipped].filter(f => f.startsWith('connector-'))) {
      const src = readFileSync(join(COLLECTORS, job), 'utf8');
      const imports = [...src.matchAll(/^(?:from|import) ([\w]+)/gm)].map(m => m[1]).filter(m => local.has(m));
      for (const m of imports) expect(shipped, `${job} imports ${m}`).toContain(`${m}.py`);
      const collector = job.replace('connector-', 'collect-');
      expect(shipped, `${job} runs ${collector}`).toContain(collector);
    }
    expect(shipped).toContain('connector-aws.py');
  });
});
