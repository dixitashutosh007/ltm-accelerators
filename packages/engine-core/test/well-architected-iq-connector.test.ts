/**
 * Well-Architected IQ W6a: the AWS live connector's scan job (collectors/connector-aws.py), run against a stand-in AWS CLI
 * (fixtures/waiq-collector/fake-aws-connector.py) that plays the scan table, STS, KMS and, for the collector, the recorded
 * account in good.json. Design: docs/well-architected-iq/W6-DESIGN.md, section 11.
 *
 * What these tests hold the job to:
 *   - it reads nothing unless the role refuses a request without the external ID (CLM-WAF-317);
 *   - the collector runs with the client's session only, never LTM's credentials, and the session lasts at most an hour;
 *   - the bundle is the collector's own output, for the authorised account, signed so the engine accepts it;
 *   - the scan record keeps no credential, account id, role, external ID, engagement key or metric.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { spawnSync, execFileSync } from 'node:child_process';
import { generateKeyPairSync, createHmac } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync, copyFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { COLLECTOR_RULES, checkBundle, bundleDigest, type Bundle } from '../src/accelerators/well-architected-iq';

const ROOT = join(__dirname, '..', '..', '..');
const COLLECTORS = join(ROOT, 'Accelerators', 'assets', 'well-architected-iq', 'collectors');
const JOB_SCRIPT = join(COLLECTORS, 'connector-aws.py');
const FX = join(__dirname, 'fixtures', 'waiq-collector');
const NOW = '2026-12-20T09:00:00Z';
const DATE = '2026-12-21';
const SCAN = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
const TABLE = 'ltm-waiq-scans';
const KEY_ID = 'arn:aws:kms:ap-south-1:000000000000:key/11111111-2222-3333-4444-555555555555';
const ACCOUNT = '123456789012';                       // the account in good.json
const ROLE = `arn:aws:iam::${ACCOUNT}:role/ltm-waiq-scan-7f3a9c`;
const EXTERNAL_ID = 'ltm-waiq-0123456789abcdef0123456789abcdef';
const ENGAGEMENT = '9c8b7a6f5e4d3c2b1a0f9e8d';
const scopeHash = (account: string, key = ENGAGEMENT) => createHmac('sha256', key).update(account).digest('hex').slice(0, 16);
const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const KEYS = [{ keyId: KEY_ID, spki: pair.publicKey.export({ format: 'der', type: 'spki' }).toString('base64') }];
const BILLING = new Set(COLLECTOR_RULES.rules.filter(r => r.cloud === 'aws' && r.permission === 'billing').map(r => r.id));

const typed = (v: unknown): any =>
  typeof v === 'boolean' ? { BOOL: v } : typeof v === 'number' ? { N: String(v) } : typeof v === 'string' ? { S: v }
  : Array.isArray(v) ? { L: v.map(typed) } : v && typeof v === 'object' ? { M: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typed(x)])) } : { NULL: true };
const plain = (a: any): any => {
  const [[t, v]] = Object.entries(a) as [string, any][];
  return t === 'S' || t === 'BOOL' ? v : t === 'N' ? Number(v) : t === 'L' ? v.map(plain) : t === 'M' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : null;
};
const item = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typed(v)]));

interface Run { status: number | null; stderr: string; items: Record<string, any>; calls: any[] }
function runScan(o: { job?: Record<string, unknown> | null; scanStatus?: string; sts?: Record<string, unknown>; ddbFail?: string } = {}): Run {
  const dir = mkdtempSync(join(tmpdir(), 'waiq-scan-'));
  copyFileSync(join(FX, 'fake-aws-connector.py'), join(dir, 'aws'));
  chmodSync(join(dir, 'aws'), 0o755);
  copyFileSync(join(FX, 'fake-aws.py'), join(dir, 'fake-aws.py'));
  const job = o.job === null ? null : { roleArn: ROLE, externalId: EXTERNAL_ID, engagementKey: ENGAGEMENT, scopeHash: scopeHash(ACCOUNT), billing: true, homeRegion: 'us-east-1', ...o.job };
  const items: Record<string, any> = { [`scan#${SCAN}`]: item({ pk: `scan#${SCAN}`, status: o.scanStatus ?? 'queued', cloud: 'aws' }) };
  if (job) items[`job#${SCAN}`] = item({ pk: `job#${SCAN}`, ...job });
  writeFileSync(join(dir, 'ddb.json'), JSON.stringify({ table: TABLE, items }));
  writeFileSync(join(dir, 'key.pem'), pair.privateKey.export({ format: 'pem', type: 'pkcs8' }));
  const env: Record<string, string> = Object.fromEntries(Object.entries(process.env).filter(([k, v]) => !k.startsWith('AWS_') && v !== undefined)) as any;
  Object.assign(env, {
    PATH: `${dir}:${process.env.PATH}`, WAIQ_SCAN_ID: SCAN, WAIQ_TABLE: TABLE, WAIQ_SIGNING_KEY_ARN: KEY_ID,
    WAIQ_FIXTURE: join(FX, 'good.json'), WAIQ_CALLLOG: join(dir, 'calls.log'), WAIQ_NOW: NOW, WAIQ_DDB: join(dir, 'ddb.json'),
    WAIQ_STS: JSON.stringify({ externalId: EXTERNAL_ID, ...o.sts }), WAIQ_KMS_PEM: join(dir, 'key.pem'), WAIQ_KMS_KEY_ID: KEY_ID,
    // As in CodeBuild: the build's own credentials come from the container, and its Region is Mumbai.
    AWS_CONTAINER_CREDENTIALS_RELATIVE_URI: '/v2/credentials/ltm-build', AWS_REGION: 'ap-south-1', AWS_DEFAULT_REGION: 'ap-south-1'
  });
  if (o.ddbFail) env.WAIQ_DDB_FAIL = o.ddbFail;
  const p = spawnSync('python3', [JOB_SCRIPT], { env, encoding: 'utf8', timeout: 120_000 });
  const db = JSON.parse(readFileSync(join(dir, 'ddb.json'), 'utf8'));
  const log = join(dir, 'calls.log');
  const calls = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
  rmSync(dir, { recursive: true, force: true });
  return { status: p.status, stderr: p.stderr, items: Object.fromEntries(Object.entries(db.items).map(([k, v]) => [k, Object.fromEntries(Object.entries(v as any).map(([f, x]) => [f, plain(x)]))])), calls };
}
const scanRecord = (r: Run) => r.items[`scan#${SCAN}`];
const bundleOf = (r: Run) => JSON.parse(r.items[`bundle#${SCAN}`].bundle) as Bundle;
const collectorCalls = (r: Run) => r.calls.filter(c => !['dynamodb', 'kms'].includes(c.cli.split(' ')[0]) && c.cli !== 'sts assume-role');
const SECRETS = [ACCOUNT, ROLE, 'ltm-waiq-scan-7f3a9c', EXTERNAL_ID, ENGAGEMENT, 'ASIACLIENT', 'client-secret', 'client-token'];
const leaks = (text: string) => SECRETS.filter(s => text.includes(s));

describe('AWS live connector: the scan job (W6a)', { timeout: 60_000 }, () => {
  let ok: Run;
  beforeAll(() => { ok = runScan(); }, 60_000);

  it('completes a scan and leaves a signed bundle the engine accepts', () => {
    expect(ok.status, ok.stderr).toBe(0);
    const b = bundleOf(ok);
    expect(b.collectedBy).toBe('connector');
    expect(b.signature).toMatchObject({ format: 'waiq-connector-signature', version: 1, scanId: SCAN, keyId: KEY_ID, algorithm: 'ECDSA_SHA_256' });
    expect(b).not.toHaveProperty('log');
    expect(checkBundle(b, 'b', ['aws'], DATE, { connectorKeys: KEYS })).toEqual([]);
    expect(checkBundle(b, 'b', ['aws'], DATE).join(' ')).toMatch(/live scans are not switched on/);
  });

  it('the bundle is exactly what the collector writes for that account, with nothing added inside the digest', () => {
    const dir = mkdtempSync(join(tmpdir(), 'waiq-direct-'));
    copyFileSync(join(FX, 'fake-aws.py'), join(dir, 'aws'));
    chmodSync(join(dir, 'aws'), 0o755);
    execFileSync('python3', [join(COLLECTORS, 'collect-aws.py'), '--out', join(dir, 'b.json'), '--engagement-key', ENGAGEMENT, '--connector', '--billing'], {
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, WAIQ_FIXTURE: join(FX, 'good.json'), WAIQ_CALLLOG: join(dir, 'c.log'), WAIQ_NOW: NOW }, stdio: 'pipe'
    });
    const direct = JSON.parse(readFileSync(join(dir, 'b.json'), 'utf8'));
    rmSync(dir, { recursive: true, force: true });
    const b = bundleOf(ok);
    expect(b.digest).toBe(direct.digest);
    expect(bundleDigest(b)).toBe(b.digest);
    expect(b.scope.hash).toBe(scopeHash(ACCOUNT));
  });

  it('checks the role refuses a request without the external ID, then assumes it with the ID for at most an hour', () => {
    const sts = ok.calls.filter(c => c.cli === 'sts assume-role');
    expect(sts).toHaveLength(2);
    expect(sts[0]).toMatchObject({ externalId: null, durationSeconds: '900', identity: 'ltm' });
    expect(sts[1]).toMatchObject({ externalId: EXTERNAL_ID, durationSeconds: '3600', identity: 'ltm', sessionName: 'ltm-waiq-0f1e2d3c' });
    expect(scanRecord(ok)).toMatchObject({ status: 'complete', precheck: 'refused without the external ID', accessGrantedAt: NOW, accessExpiresAt: '2026-12-20T10:00:00Z' });
  });

  it("runs every collector call with the client's session only, and LTM's own calls with LTM's credentials", () => {
    const own = ok.calls.filter(c => ['dynamodb', 'kms'].includes(c.cli.split(' ')[0]));
    expect(collectorCalls(ok).length).toBeGreaterThan(30);
    for (const c of collectorCalls(ok)) expect(c, c.cli).toMatchObject({ identity: 'client', containerCredentials: false });
    expect(own.map(c => c.cli)).toEqual(expect.arrayContaining(['dynamodb get-item', 'dynamodb update-item', 'dynamodb put-item', 'kms sign', 'dynamodb delete-item']));
    for (const c of own) expect(c, c.cli).toMatchObject({ identity: 'ltm' });
    // The collector reads only: no call it made writes, and none reached the scan table or the signing key.
    const verbs = COLLECTOR_RULES.readVerbs.aws as string[];
    for (const c of collectorCalls(ok)) expect(verbs.some(v => c.cli.split(' ')[1].startsWith(v)), c.cli).toBe(true);
  });

  it('holds the bundle for 24 hours at most, and drops the job (role, external ID, engagement key) when done', () => {
    const held = ok.items[`bundle#${SCAN}`];
    expect(held.expiresAt - Date.parse(NOW) / 1000).toBe(24 * 3600);
    expect(ok.items[`job#${SCAN}`]).toBeUndefined();
    expect(scanRecord(ok).bundleHeld).toBe(true);
  });

  it('records what was done, never what was read or who the client is', () => {
    const rec = scanRecord(ok);
    const b = bundleOf(ok);
    expect(rec.digest).toBe(b.digest);
    expect(rec.rulesRun).toEqual(b.signals.map(s => s.rule));
    expect(rec.permissions).toEqual(b.permissions);
    expect(Object.values(rec.counts as Record<string, number>).reduce((a, n) => a + n, 0)).toBe(b.signals.length);
    for (const c of rec.calls) expect(Object.keys(c).sort()).toEqual(['call', 'count', 'outcome', 'rule']);
    expect(JSON.stringify(rec)).not.toMatch(/"metrics"/);
    expect(leaks(JSON.stringify(rec))).toEqual([]);
    expect(leaks(ok.stderr)).toEqual([]);
    expect(leaks(JSON.stringify(b))).toEqual([]);
  });

  it('runs the billing checks only when the client authorised them', () => {
    expect(bundleOf(ok).signals.some(s => BILLING.has(s.rule))).toBe(true);
    const plainRun = runScan({ job: { billing: false } });
    expect(plainRun.status).toBe(0);
    expect(bundleOf(plainRun).signals.some(s => BILLING.has(s.rule))).toBe(false);
    expect(bundleOf(plainRun).permissions.billing).toBe('not-requested');
  });

  it('stops before reading anything when the role can be assumed without the external ID', () => {
    const r = runScan({ sts: { withoutExternalId: true } });
    expect(r.status).toBe(1);
    expect(scanRecord(r)).toMatchObject({ status: 'failed' });
    expect(scanRecord(r).reason).toMatch(/can be assumed without the external ID, so nothing was read/);
    expect(r.calls.filter(c => c.cli === 'sts assume-role')).toHaveLength(1);
    expect(collectorCalls(r)).toEqual([]);
    expect(r.items[`bundle#${SCAN}`]).toBeUndefined();
    expect(r.items[`job#${SCAN}`]).toBeUndefined();
  });

  it('fails with a safe reason when the role cannot be assumed, and keeps the provider message out', () => {
    const r = runScan({ sts: { refuse: true } });
    expect(r.status).toBe(1);
    expect(scanRecord(r).reason).toMatch(/could not assume the role \(AccessDenied\)/);
    expect(collectorCalls(r)).toEqual([]);
    expect(leaks(JSON.stringify(scanRecord(r)) + r.stderr)).toEqual([]);
  });

  it('discards the bundle when the role is in another account than the one authorised', () => {
    const r = runScan({ job: { scopeHash: scopeHash('210987654321') } });
    expect(r.status).toBe(1);
    expect(scanRecord(r).reason).toMatch(/different account from the one the client authorised/);
    expect(r.items[`bundle#${SCAN}`]).toBeUndefined();
  });

  it('a scan already taken by another build is left alone', () => {
    const r = runScan({ scanStatus: 'running' });
    expect(r.status).toBe(0);
    expect(scanRecord(r)).toEqual({ pk: `scan#${SCAN}`, status: 'running', cloud: 'aws' });
    expect(r.items[`job#${SCAN}`]).toBeDefined();
    expect(r.calls.filter(c => c.cli === 'sts assume-role')).toEqual([]);
  });

  it('fails cleanly when the job is missing or the scan table refuses a write', () => {
    const none = runScan({ job: null });
    expect(none.status).toBe(1);
    expect(scanRecord(none).reason).toMatch(/job was not found/);
    const r = runScan({ ddbFail: 'put-item' });
    expect(r.status).toBe(1);
    expect(scanRecord(r)).toMatchObject({ status: 'failed', reason: 'The scan failed (InternalServerError).' });
    expect(r.items[`job#${SCAN}`]).toBeUndefined();
  });

  it('refuses to start without its settings', () => {
    const p = spawnSync('python3', [JOB_SCRIPT], { env: { PATH: process.env.PATH ?? '' }, encoding: 'utf8' });
    expect(p.status).toBe(2);
    expect(p.stderr).toMatch(/WAIQ_SCAN_ID, WAIQ_TABLE and WAIQ_SIGNING_KEY_ARN are needed/);
  });
});
