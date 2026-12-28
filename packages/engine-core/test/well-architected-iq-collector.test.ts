/**
 * Well-Architected IQ W3a: the AWS collector, the bundle checks and what cloud data may do to a result.
 * Design: docs/well-architected-iq/W3-DESIGN.md (E1-E9, accepted 22 Dec 2026).
 *
 * W3b adds the Azure collector, tested the same way against a stand-in Azure CLI (fake-az.py, azure-good.json,
 * azure-poor.json) in its own describe block below.
 * The collector runs against a stand-in AWS CLI (fixtures/waiq-collector/fake-aws.py) that answers from recorded
 * responses: a well-run account (good.json), a poorly run one (poor.json) and one where every read is refused.
 * Reference scenarios WS25-WS30 use the bundles it writes; their outputs are in golden/well-architected-iq-cloud-data.json.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, copyFileSync, chmodSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import register from '../src/claims/claims-register.json' with { type: 'json' };
import {
  catalogue, evaluateWellArchitectedIq, parseWellArchitectedIqInput, questionPlan, clientView,
  COLLECTOR_RULES, awsReadPolicy, awsBillingPolicy, azureReadAccess, gcpReadAccess, ociReadPolicy, bundleDigest, checkBundle, rangeOf, RULE, connectorSigningInput,
  type Answer, type WaiqInput, type WaiqSetup, type WaiqResult, type Bundle
} from '../src/accelerators/well-architected-iq';

const ROOT = join(__dirname, '..', '..', '..');
const SCRIPT = join(ROOT, 'Accelerators', 'assets', 'well-architected-iq', 'collectors', 'collect-aws.py');
const FX = join(__dirname, 'fixtures', 'waiq-collector');
const DATE = '2026-12-21';
const NOW = '2026-12-20T09:00:00Z';
const Q = new Map(catalogue.questions.map(q => [q.id, q]));
const ALL_AWS_RULES = COLLECTOR_RULES.rules.filter(r => r.cloud === 'aws').map(r => r.id);

const COLLECTORS_DIR = join(ROOT, 'Accelerators', 'assets', 'well-architected-iq', 'collectors');
const SCRIPT_OF = { aws: SCRIPT, azure: join(COLLECTORS_DIR, 'collect-azure.py'), gcp: join(COLLECTORS_DIR, 'collect-gcp.py'), oci: join(COLLECTORS_DIR, 'collect-oci.py') };
type CollectorCloud = keyof typeof SCRIPT_OF;
const CLI_OF = { aws: ['aws', 'fake-aws.py'], azure: ['az', 'fake-az.py'], gcp: ['gcloud', 'fake-cli.py'], oci: ['oci', 'fake-cli.py'] } as const;
function runCollector(fixture: string, extra: string[] = [], cloud: CollectorCloud = 'aws') {
  const dir = mkdtempSync(join(tmpdir(), 'waiq-'));
  const [cli, fake] = CLI_OF[cloud];
  copyFileSync(join(FX, fake), join(dir, cli));
  chmodSync(join(dir, cli), 0o755);
  const out = join(dir, 'bundle.json');
  const log = join(dir, 'calls.log');
  // Tests run billing unless 'NO_BILLING' is passed (billing is opt-in, D4), with a fixed engagement key so bundles are stable (D5).
  const noBilling = extra.includes('NO_BILLING');
  const args = [...(noBilling ? [] : ['--billing']), ...(extra.includes('--engagement-key') ? [] : ['--engagement-key', 'waiq-test-key']), ...extra.filter(x => x !== 'NO_BILLING')];
  execFileSync('python3', [SCRIPT_OF[cloud], '--out', out, ...args], {
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, WAIQ_FIXTURE: fixture, WAIQ_CALLLOG: log, WAIQ_NOW: NOW },
    stdio: 'pipe'
  });
  const text = readFileSync(out, 'utf8');
  const calls = readFileSync(log, 'utf8').trim().split('\n').map(l => JSON.parse(l));
  rmSync(dir, { recursive: true, force: true });
  return { bundle: JSON.parse(text) as Bundle, text, calls };
}

let good: ReturnType<typeof runCollector>;
let poor: ReturnType<typeof runCollector>;
let denied: ReturnType<typeof runCollector>;
beforeAll(() => {
  good = runCollector(join(FX, 'good.json'));
  poor = runCollector(join(FX, 'poor.json'));
  const fx = JSON.parse(readFileSync(join(FX, 'good.json'), 'utf8'));
  const refuse: Record<string, unknown> = { 'sts get-caller-identity': fx.responses['sts get-caller-identity'], 'ec2 describe-regions': fx.responses['ec2 describe-regions'] };
  for (const r of COLLECTOR_RULES.rules) for (const c of r.calls) refuse[c.cli] = { err: 'AccessDenied' };
  const dir = mkdtempSync(join(tmpdir(), 'waiq-fx-'));
  writeFileSync(join(dir, 'denied.json'), JSON.stringify({ responses: refuse }));
  denied = runCollector(join(dir, 'denied.json'));
  rmSync(dir, { recursive: true, force: true });
}, 60_000);

/* --------------------------------- collector -------------------------------- */

describe('AWS collector (W3a)', () => {
  it('declares exactly the calls in collector-rules.json, and every call reads', () => {
    const declared = JSON.parse(execFileSync('python3', [SCRIPT, '--list-calls'], { encoding: 'utf8' }));
    const fromRules: Record<string, string[]> = { setup: (COLLECTOR_RULES as any).setupCalls.aws.map((c: any) => c.cli) };
    for (const r of COLLECTOR_RULES.rules.filter(x => x.cloud === 'aws')) fromRules[r.id] = r.calls.map(c => c.cli);
    expect(Object.fromEntries(Object.entries(declared).map(([k, v]) => [k, [...(v as string[])].sort()])))
      .toEqual(Object.fromEntries(Object.entries(fromRules).map(([k, v]) => [k, [...v].sort()])));
    const verbs = COLLECTOR_RULES.readVerbs.aws;
    for (const cli of Object.values(fromRules).flat()) expect(verbs.some(v => cli.split(' ')[1].startsWith(v)), cli).toBe(true);
  });

  it('only ever calls read operations, as the fake CLI logged them', () => {
    const allowed = new Set([...(COLLECTOR_RULES as any).setupCalls.aws.map((c: any) => c.cli), ...COLLECTOR_RULES.rules.flatMap(r => r.calls.map(c => c.cli))]);
    for (const run of [good, poor, denied]) for (const c of run.calls) expect(allowed.has(c.cli), c.cli).toBe(true);
  });

  it('the published read-only policy matches the rules (npm run build:well-architected-iq-questions)', () => {
    const file = join(ROOT, 'Accelerators', 'assets', 'well-architected-iq', 'collectors', 'aws-read-policy.json');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(awsReadPolicy());
    for (const a of awsReadPolicy().Statement[0].Action) expect(a, a).toMatch(/^[a-z0-9-]+:(Describe|List|Get|BatchGet|Lookup)[A-Za-z]+$/);
  });

  it('writes bundles the server accepts, with a digest that matches', () => {
    for (const run of [good, poor, denied]) {
      expect(checkBundle(run.bundle, 'b', ['aws'], DATE)).toEqual([]);
      expect(bundleDigest(run.bundle)).toBe(run.bundle.digest);
      expect(run.bundle.signals.map(s => s.rule).sort()).toEqual([...ALL_AWS_RULES].sort());
    }
  });

  it('carries no identifier, name or tag value from the account (E5)', () => {
    const secrets = ['123456789012', '210987654321', 'alice', 'break.glass', 'ci-deployer', 'acme', 'payroll', 'sg-0', 'vol-0', 'snap-0', 'arn:aws',
      'o-abc123', 'r-ab12', 'ssoins', 'helpdesk', 'churn-model', 'AKIA', 'web-team', 'finance-ops', 'us-east-1', 'eu-west-2'];
    for (const run of [good, poor, denied]) for (const s of secrets) expect(run.text.includes(s), s).toBe(false);
  });

  it('reads the recorded accounts as expected, and retries a throttled call', () => {
    const m = (run: typeof good, rule: string) => run.bundle.signals.find(s => s.rule === rule)!;
    expect(m(good, 'AWS-OPS-01').metrics).toEqual({ taggedResources: 4, withOwnerTag: 4, ownerTagShare: 1 });
    expect(m(poor, 'AWS-OPS-01').metrics).toMatchObject({ ownerTagShare: 0.1 });
    expect(m(poor, 'AWS-SEC-02').metrics).toEqual({ rootMfa: false, rootCredentialsPresent: true, consoleUsers: 1, consoleUsersWithoutMfa: 1, usersWithActiveKeys: 1, samlProviders: 0, identityCenter: false });
    expect(m(poor, 'AWS-SEC-09').metrics).toMatchObject({ multiRegionTrailLogging: false, regionsWithoutGuardDuty: 2 });
    expect(m(poor, 'AWS-OPS-07').metrics).toEqual({ inOrganization: false });
    // poor.json throttles the first EBS default-encryption read; the collector retries and still collects.
    expect(m(poor, 'AWS-SEC-07').status).toBe('collected');
    expect(poor.calls.filter(c => c.cli === 'ec2 get-ebs-encryption-by-default').length).toBe(3);
  });

  it('records refused reads as not permitted, never as weak controls (principle 4)', () => {
    expect(denied.bundle.signals.every(s => s.status === 'not-permitted' && !s.metrics)).toBe(true);
    expect(denied.bundle.permissions).toEqual({ base: 'denied', billing: 'denied' });
  });

  it('drops a count when a Region refused the read, so a partial count cannot set a false bound', () => {
    const fx = JSON.parse(readFileSync(join(FX, 'poor.json'), 'utf8'));
    fx.responses['config describe-config-rules@eu-west-2'] = { err: 'AccessDenied' };
    const dir = mkdtempSync(join(tmpdir(), 'waiq-fx-'));
    writeFileSync(join(dir, 'partial.json'), JSON.stringify(fx));
    const run = runCollector(join(dir, 'partial.json'));
    rmSync(dir, { recursive: true, force: true });
    const s = run.bundle.signals.find(x => x.rule === 'AWS-AUTO-03')!;
    expect(s.status).toBe('partial');
    expect(s.metrics).toEqual({ serviceControlPolicies: 0, conformancePacks: 0 });
    expect(s.reason).toContain('config describe-config-rules');
    expect(rangeOf(RULE.get('AWS-AUTO-03')!, s.metrics!)).toEqual({ min: 0, max: 4 });
  });

  it('the recorded bundle the browser test loads is the current collector output for poor.json', () => {
    const file = join(FX, 'bundle-poor.json');
    if (process.env.UPDATE_GOLDEN) writeFileSync(file, poor.text);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(poor.bundle);
  });

  it('makes no call in a dry run', () => {
    // No aws executable on the path: any call would fail.
    const python = execFileSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).trim();
    const out = execFileSync(python, [SCRIPT, '--dry-run'], { encoding: 'utf8', env: { ...process.env, PATH: '/nonexistent' } });
    expect(out).toContain('aws iam list-users');
  });
});

/* ------------------------------- bundle checks ------------------------------ */

describe('connector bundles (W6a)', () => {
  // A stand-in for LTM's KMS key: the same curve and algorithm (ECC_NIST_P256, ECDSA_SHA_256, DER signatures; CLM-WAF-322).
  const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const other = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const KEY_ID = 'arn:aws:kms:ap-south-1:000000000000:key/11111111-2222-3333-4444-555555555555';
  const spki = (k: typeof pair) => k.publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
  const KEYS = [{ keyId: KEY_ID, spki: spki(pair) }];
  const SCAN = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
  function signed(base: Bundle, signer = pair, scanId = SCAN): Bundle {
    const b: any = JSON.parse(JSON.stringify(base));
    delete b.log;
    b.collectedBy = 'connector';
    b.digest = bundleDigest(b);
    const value = sign('sha256', Buffer.from(connectorSigningInput(scanId, b.digest), 'utf8'), signer.privateKey).toString('base64');
    b.signature = { format: 'waiq-connector-signature', version: 1, scanId, keyId: KEY_ID, algorithm: 'ECDSA_SHA_256', value };
    return b;
  }
  it('the collector labels a connector run, and the label is inside the digest', () => {
    const run = runCollector(join(FX, 'good.json'), ['--connector']);
    expect(run.bundle.collectedBy).toBe('connector');
    expect(bundleDigest(run.bundle)).toBe(run.bundle.digest);
    expect(run.bundle.digest).not.toBe(good.bundle.digest);
    // Unsigned, it is refused: the label alone gives a client nothing.
    expect(checkBundle(run.bundle, 'b', ['aws'], DATE, { connectorKeys: KEYS }).join(' ')).toMatch(/must carry its signature/);
  });
  it('accepts a bundle signed by the trusted key, and shows who collected it', () => {
    const b = signed(good.bundle);
    expect(checkBundle(b, 'b', ['aws'], DATE, { connectorKeys: KEYS })).toEqual([]);
    const parsed = parseWellArchitectedIqInput({ setup: { mode: 'executive', scope: 'estate', clouds: ['aws'], aiUse: 'none' }, answers: {}, assessedOn: DATE, bundles: [b] }, { connectorKeys: KEYS });
    expect(parsed.ok).toBe(true);
    const r = evaluateWellArchitectedIq({ setup: { mode: 'executive', scope: 'estate', clouds: ['aws'], aiUse: 'none' }, answers: {}, assessedOn: DATE, bundles: [b] } as WaiqInput);
    expect(r.cloudData!.bundles[0]).toMatchObject({ collectedBy: 'connector', scanId: SCAN });
    const c = evaluateWellArchitectedIq({ setup: { mode: 'executive', scope: 'estate', clouds: ['aws'], aiUse: 'none' }, answers: {}, assessedOn: DATE, bundles: [good.bundle] } as WaiqInput);
    expect(c.cloudData!.bundles[0].collectedBy).toBe('client');
    expect(c.cloudData!.bundles[0].scanId).toBeUndefined();
  });
  it('refuses a connector bundle when no key is configured, or another key signed it', () => {
    expect(checkBundle(signed(good.bundle), 'b', ['aws'], DATE).join(' ')).toMatch(/live scans are not switched on/);
    expect(checkBundle(signed(good.bundle, other), 'b', ['aws'], DATE, { connectorKeys: KEYS }).join(' ')).toMatch(/does not verify/);
    const b: any = signed(good.bundle);
    b.signature.keyId = 'arn:aws:kms:ap-south-1:000000000000:key/someone-else';
    expect(checkBundle(b, 'b', ['aws'], DATE, { connectorKeys: KEYS }).join(' ')).toMatch(/not the key of LTM's connector/);
  });
  it('refuses a signed bundle changed afterwards, even with its digest recomputed', () => {
    const b: any = signed(good.bundle);
    const s = b.signals.find((x: any) => x.metrics && Object.keys(x.metrics).length);
    const k = Object.keys(s.metrics)[0];
    s.metrics[k] = typeof s.metrics[k] === 'boolean' ? !s.metrics[k] : s.metrics[k] + 1;
    expect(checkBundle(b, 'b', ['aws'], DATE, { connectorKeys: KEYS }).join(' ')).toMatch(/digest: does not match/);
    b.digest = bundleDigest(b);
    expect(checkBundle(b, 'b', ['aws'], DATE, { connectorKeys: KEYS }).join(' ')).toMatch(/signature: does not verify/);
  });
  it('refuses a signature moved to another scan id, and a client bundle that carries one', () => {
    const b: any = signed(good.bundle);
    b.signature.scanId = '00000000-0000-0000-0000-000000000000';
    expect(checkBundle(b, 'b', ['aws'], DATE, { connectorKeys: KEYS }).join(' ')).toMatch(/does not verify/);
    const c: any = JSON.parse(JSON.stringify(good.bundle));
    c.signature = signed(good.bundle).signature;
    expect(checkBundle(c, 'b', ['aws'], DATE, { connectorKeys: KEYS }).join(' ')).toMatch(/only a bundle from LTM's connector carries a signature/);
  });
  it('refuses a malformed signature without trying to verify it', () => {
    for (const [field, value] of [['algorithm', 'RSASSA_PSS_SHA_256'], ['version', 2], ['value', 'not base64!'], ['scanId', 'x'], ['extra', 1]] as const) {
      const b: any = signed(good.bundle);
      b.signature[field] = value;
      expect(checkBundle(b, 'b', ['aws'], DATE, { connectorKeys: KEYS }).length, field).toBeGreaterThan(0);
    }
  });
  it('keeps the signature out of the digest, so signing does not change what was collected', () => {
    const b = signed(good.bundle);
    const { signature: _s, ...unsigned } = b;
    expect(bundleDigest(unsigned as Bundle)).toBe(b.digest);
  });
});

describe('bundle checks (W3a)', () => {
  const setup: WaiqSetup = { mode: 'workshop', scope: 'estate', clouds: ['aws'], aiUse: 'production' };
  const req = (bundles: unknown[], answers: Record<string, Answer> = {}) => ({ setup, answers, assessedOn: DATE, bundles });
  const errorsOf = (body: unknown, verifiedRules?: string[]) => { const p = parseWellArchitectedIqInput(body, { verifiedRules }); return p.ok ? [] : p.errors; };

  it('rejects a bundle changed after collection', () => {
    const b = structuredClone(good.bundle);
    (b.signals[0].metrics as any).withOwnerTag = 3;
    expect(errorsOf(req([b])).join(' ')).toContain('does not match the content');
  });
  it('rejects text smuggled into a metric, unknown metrics and unknown rules', () => {
    const b = structuredClone(good.bundle);
    (b.signals[0].metrics as any).withOwnerTag = 'acme-payroll';
    (b.signals[1].metrics as any).accountName = 1;
    b.signals.push({ rule: 'AWS-NOPE', status: 'collected', metrics: {} });
    b.digest = bundleDigest(b);
    const e = errorsOf(req([b])).join(' ');
    expect(e).toContain('expected a number from 0 or a yes/no value');
    expect(e).toContain('not a metric of AWS-OPS-07');
    expect(e).toContain('unknown rule');
  });
  it('rejects a bundle for a cloud not in scope, two bundles for one cloud, and an older collector', () => {
    expect(errorsOf({ ...req([good.bundle]), setup: { ...setup, clouds: ['azure'] } }).join(' ')).toContain('not a cloud in scope');
    expect(errorsOf(req([good.bundle, poor.bundle])).join(' ')).toContain('one bundle per cloud');
    const old = structuredClone(good.bundle); old.collector.rulesVersion = '0.0.9'; old.digest = bundleDigest(old);
    expect(errorsOf(req([old])).join(' ')).toContain('download the current script');
  });
  it('accepts the log in the file but leaves it out of the digest', () => {
    const b = structuredClone(good.bundle); (b as any).log = [];
    expect(errorsOf(req([b]))).toEqual([]);
  });
  it('accepts automated evidence only from a verified signal showing at least the stated level (E8)', () => {
    const sec09 = { 'SEC-09-Q1': { value: 'o1', evidence: 'automated' } } as Record<string, Answer>;
    expect(errorsOf(req([], sec09)).join(' ')).toContain('needs current cloud data');
    expect(errorsOf(req([good.bundle], sec09)).join(' ')).toContain('not yet verified');
    expect(errorsOf(req([good.bundle], sec09), ALL_AWS_RULES)).toEqual([]);
    expect(errorsOf(req([good.bundle], { 'SEC-09-Q1': { value: 'o2', evidence: 'automated' } }), ALL_AWS_RULES).join(' ')).toContain('shows at least level 1');
  });
  it('asks for a reason when an answer departs from a level the cloud data fixes, before the client view (E3)', () => {
    // poor.json: no logging multi-Region trail, so the data fixes SEC-09 at level 0.
    const ans = (a: Answer) => ({ ...build(AWS, 3, { 'SEC-09-Q1': a }), bundles: [poor.bundle] });
    const noReason = evaluateWellArchitectedIq(ans({ value: 'o2' }));
    expect(noReason.readyForClient).toBe(false);
    expect(noReason.clientBlockers.join(' ')).toContain('Give a reason for 1 answer');
    const withReason = evaluateWellArchitectedIq(ans({ value: 'o2', overrideReason: 'Trail in the log archive account, outside this scan.' }));
    expect(withReason.readyForClient).toBe(true);
    expect(withReason.cloudData!.overrides).toEqual([{ control: 'SEC-09', cloud: 'aws', proposed: 0, answer: 2, reason: 'Trail in the log archive account, outside this scan.' }]);
    expect(evaluateWellArchitectedIq(ans({ value: 'o0' })).cloudData!.overrides).toEqual([]);
    expect(errorsOf(req([poor.bundle], { 'SEC-09-Q1': { value: 'o2' } }))).toEqual([]);
  });
});

/* ---------------------------- reference scenarios --------------------------- */

const at = (qid: string, level: number): Answer => {
  const q = Q.get(qid)!;
  if (q.type === 'rating') return { value: level, rationale: `Consultant rating for ${qid}` };
  return { value: ([...q.options].reverse().find(o => o.maturity <= level) ?? q.options[0]).id };
};
function build(setup: WaiqSetup, level: number, extra: Record<string, Answer> = {}): WaiqInput {
  const answers: Record<string, Answer> = {};
  for (const q of questionPlan(setup).questions) answers[q.id] = at(q.id, level);
  return { setup, answers: { ...answers, ...extra }, assessedOn: DATE };
}
const AWS: WaiqSetup = { mode: 'workshop', scope: 'estate', clouds: ['aws'], aiUse: 'production' };
const REASON = 'Organisation trail and GuardDuty run from the security account, outside this scan.';

type Case = { input: () => WaiqInput; verified?: string[] };
const CASES: Record<string, Case> = {
  'WS25 AWS at level 3, poor account, checks not yet verified': { input: () => ({ ...build(AWS, 3, { 'SEC-09-Q1': { ...at('SEC-09-Q1', 3), overrideReason: REASON } }), bundles: [poor.bundle] }) },
  'WS26 the same with every check verified: notes, no score change': { input: () => ({ ...build(AWS, 3, { 'SEC-09-Q1': { ...at('SEC-09-Q1', 3), overrideReason: REASON } }), bundles: [poor.bundle] }), verified: ALL_AWS_RULES },
  'WS27 well-run account, verified, automated evidence where the data shows it': {
    input: () => ({ ...build(AWS, 3, { 'SEC-09-Q1': { value: 'o1', evidence: 'automated' } }), bundles: [good.bundle] }), verified: ALL_AWS_RULES
  },
  'WS28 AI use unknown, cloud data shows AI, verified: flagged, no score change': {
    input: () => ({ ...build({ ...AWS, aiUse: 'unknown' }, 3, { 'SEC-09-Q1': { ...at('SEC-09-Q1', 3), overrideReason: REASON } }), bundles: [poor.bundle] }), verified: ALL_AWS_RULES
  },
  'WS29 stale bundle: shown, not used': { input: () => ({ ...build(AWS, 3), assessedOn: '2027-02-15', bundles: [poor.bundle] }) },
  'WS30 every read refused': { input: () => ({ ...build(AWS, 3), bundles: [denied.bundle] }) }
};

function view(r: WaiqResult) {
  return {
    overall: r.overall.score, pillars: Object.fromEntries(r.pillars.map(p => [p.id, p.score])),
    confidence: Object.fromEntries(r.pillars.map(p => [p.id, p.confidence && `${p.confidence.value} ${p.confidence.band}`])),
    findings: r.findings.map(f => `${f.severity} ${f.control} ${f.answer}${f.answer === 'level' ? ' ' + f.level : ''}${f.appliedRules.length ? ' capped by ' + f.appliedRules.map(a => a.rule).join(',') : ''}${f.cloudData ? ' [cloud data]' : ''}`),
    worksWell: r.worksWell.map(w => `${w.control} ${w.level} ${w.evidence}${w.cloudData ? ' [cloud data]' : ''}`),
    reportedNotEvidenced: r.reportedNotEvidenced.map(w => `${w.control} ${w.level}${w.cloudData ? ' [cloud data]' : ''}`),
    cloudData: r.cloudData && {
      bundles: r.cloudData.bundles.map(b => `${b.cloud} ${b.ageDays} days${b.stale ? ' stale' : ''} ${b.permissions.base}`),
      signals: r.cloudData.signals.map(s => `${s.rule} ${s.status}${s.min !== null ? ` ${s.min}-${s.max}` : ''}${s.verified ? ' verified' : ''}`),
      proposals: r.cloudData.proposals.map(p => `${p.control} ${p.cloud} level ${p.level} (${p.value})`),
      disagreements: r.cloudData.disagreements.map(d => `${d.control} ${d.cloud} stated ${d.stated}, at most ${d.max}`),
      overrides: r.cloudData.overrides.map(o => `${o.control} ${o.cloud} proposed ${o.proposed}, answered ${o.answer}: ${o.reason}`),
      aiUseNotDeclared: r.cloudData.aiUseNotDeclared.map(a => `${a.cloud}${a.verified ? ' verified' : ''}`),
      notes: r.cloudData.notes
    },
    heuristics: r.coverage.heuristics
  };
}

describe('Well-Architected IQ with cloud data: reference scenarios WS25-WS30 (golden outputs)', () => {
  const file = join(__dirname, 'golden', 'well-architected-iq-cloud-data.json');
  let actual: Record<string, unknown>;
  beforeAll(() => {
    actual = Object.fromEntries(Object.entries(CASES).map(([n, c]) => [n, view(evaluateWellArchitectedIq(c.input(), { verifiedRules: c.verified }))]));
    if (process.env.UPDATE_GOLDEN) writeFileSync(file, JSON.stringify(actual, null, 2) + '\n');
  });

  it('every scenario passes the contract', () => {
    for (const [n, c] of Object.entries(CASES)) {
      const p = parseWellArchitectedIqInput(c.input(), { verifiedRules: c.verified });
      expect(p.ok ? [] : p.errors, n).toEqual([]);
    }
  });
  it('match the approved golden file', () => {
    expect(existsSync(file), 'run UPDATE_GOLDEN=1 npx vitest run well-architected-iq-collector').toBe(true);
    expect(actual).toEqual(JSON.parse(readFileSync(file, 'utf8')));
  });
});

/* -------------------------------- invariants -------------------------------- */

describe('what cloud data may and may not do (E3, E4, E8)', () => {
  const strip = (i: WaiqInput): WaiqInput => {
    const { bundles: _b, ...rest } = i;
    return { ...rest, answers: Object.fromEntries(Object.entries(rest.answers).map(([k, a]) => [k, { ...a, overrideReason: undefined, evidence: a.evidence === 'automated' ? undefined : a.evidence }])) };
  };
  const scores = (r: WaiqResult) => [r.overall.score, ...r.pillars.map(p => p.score), r.aiReadiness.score];

  it('never changes a score, verified or not', () => {
    for (const [n, c] of Object.entries(CASES)) {
      const i = c.input();
      expect(scores(evaluateWellArchitectedIq(i, { verifiedRules: c.verified })), n).toEqual(scores(evaluateWellArchitectedIq(strip(i))));
    }
  });
  it('raises confidence, never a level, when automated evidence is accepted (WS27)', () => {
    const c = CASES['WS27 well-run account, verified, automated evidence where the data shows it'];
    const i = c.input();
    const withData = evaluateWellArchitectedIq(i, { verifiedRules: c.verified });
    const without = evaluateWellArchitectedIq(strip(i));
    expect(scores(withData)).toEqual(scores(without));
    const sec = (r: WaiqResult) => r.pillars.find(p => p.id === 'SEC')!.confidence!.value;
    expect(sec(withData)).toBeGreaterThan(sec(without));
  });
  it('flags AI found when the set-up records no AI use, and changes no score (WS28)', () => {
    const c = CASES['WS28 AI use unknown, cloud data shows AI, verified: flagged, no score change'];
    const r = evaluateWellArchitectedIq(c.input(), { verifiedRules: c.verified });
    expect(r.cloudData!.aiUseNotDeclared.map(a => a.cloud)).toEqual(['aws']);
    expect(r.cloudData!.notes.join(' ')).toContain('record it as pilots or production');
    expect(evaluateWellArchitectedIq({ ...c.input(), setup: { ...AWS } }, { verifiedRules: c.verified }).cloudData!.aiUseNotDeclared).toEqual([]);
  });
  it('a level the cloud data allows never raises a disagreement', () => {
    const r = evaluateWellArchitectedIq({ ...build(AWS, 0), bundles: [poor.bundle] });
    expect(r.cloudData!.disagreements).toEqual([]);
  });
  it('without a bundle, a result carries no cloud data', () => {
    expect(evaluateWellArchitectedIq(build(AWS, 2)).cloudData).toBeNull();
  });
  it('the client view carries no cloud data (E3, E8)', () => {
    const c = CASES['WS26 the same with every check verified: notes, no score change'];
    const v = clientView(evaluateWellArchitectedIq(c.input(), { verifiedRules: c.verified }));
    expect('cloudData' in v).toBe(false);
    const text = JSON.stringify(v);
    expect(text).not.toContain('Cloud data');
    expect(text).not.toContain('overrideReason');
  });
});

describe('collector rules data', () => {
  it('every rule names a catalogue control with an automated signal for its cloud, and its metrics are used', () => {
    for (const r of COLLECTOR_RULES.rules) {
      const c = catalogue.controls.find(x => x.id === r.control)!;
      expect(c, r.id).toBeDefined();
      expect((c.evidence as any).automated?.[r.cloud]?.length, r.id).toBeGreaterThan(0);
      for (const k of r.text.match(/\{(\w+)%?\}/g) ?? []) expect(k.replace(/[{}%]/g, '') in r.metrics, `${r.id} ${k}`).toBe(true);
      expect(r.verified, `${r.id}: verified needs a sandbox run (E8)`).toBe(false);
      const home = { aws: 'https://docs.aws.amazon.com/', azure: 'https://learn.microsoft.com/', gcp: 'https://docs.cloud.google.com/', oci: 'https://docs.oracle.com/' }[r.cloud as CollectorCloud];
      // Google's product docs moved to docs.cloud.google.com; the gcloud reference stays on cloud.google.com/sdk.
      expect(r.docs.length && r.docs.every(u => u.startsWith(home) || (r.cloud === 'gcp' && u.startsWith('https://cloud.google.com/sdk/'))), r.id).toBe(true);
    }
  });
  it('ranges: a metric not read sets no bound, and several conditions narrow', () => {
    const r = RULE.get('AWS-SEC-09')!;
    expect(rangeOf(r, {})).toEqual({ min: 0, max: 4 });
    expect(rangeOf(r, { multiRegionTrailLogging: true, regions: 2, regionsWithoutGuardDuty: 0 })).toEqual({ min: 1, max: 4 });
    // Practice review (D1, P10): GuardDuty gaps inform only, since third-party detection is valid; a missing trail still caps at 0.
    expect(rangeOf(r, { multiRegionTrailLogging: true, regions: 2, regionsWithoutGuardDuty: 2 })).toEqual({ min: 0, max: 4 });
    expect(rangeOf(r, { multiRegionTrailLogging: false, regions: 2, regionsWithoutGuardDuty: 0 })).toEqual({ min: 0, max: 0 });
    const s12 = RULE.get('AWS-SEC-12')!;
    expect(rangeOf(s12, { publicBuckets: 1 })).toEqual({ min: 0, max: 3 });
    expect(rangeOf(s12, { publicBuckets: 1, accountBlockPublicAccess: false })).toEqual({ min: 0, max: 2 });
    const s02 = RULE.get('AWS-SEC-02')!;
    expect(rangeOf(s02, { rootMfa: false, rootCredentialsPresent: false })).toEqual({ min: 0, max: 4 });
    expect(rangeOf(s02, { rootMfa: false, rootCredentialsPresent: true })).toEqual({ min: 0, max: 1 });
  });
  it('the heuristics behind the rules are in the claims register', () => {
    for (const id of COLLECTOR_RULES.claimIds) expect((register as any).claims.some((c: any) => c.id === id), id).toBe(true);
  });
});

/* ----------------------------- Azure collector (W3b) ----------------------------- */

describe('Azure collector (W3b)', () => {
  const AZ = COLLECTOR_RULES.rules.filter(r => r.cloud === 'azure').map(r => r.id);
  let azGood: ReturnType<typeof runCollector>;
  let azPoor: ReturnType<typeof runCollector>;
  let azDenied: ReturnType<typeof runCollector>;
  beforeAll(() => {
    azGood = runCollector(join(FX, 'azure-good.json'), [], 'azure');
    azPoor = runCollector(join(FX, 'azure-poor.json'), [], 'azure');
    const fx = JSON.parse(readFileSync(join(FX, 'azure-good.json'), 'utf8'));
    const refuse: Record<string, unknown> = { 'account show': fx.responses['account show'], 'graph query#locations': fx.responses['graph query#locations'] };
    for (const r of COLLECTOR_RULES.rules.filter(x => x.cloud === 'azure')) for (const c of r.calls) refuse[c.cli] = { err: 'AuthorizationFailed' };
    const dir = mkdtempSync(join(tmpdir(), 'waiq-fx-'));
    writeFileSync(join(dir, 'denied.json'), JSON.stringify({ responses: refuse }));
    azDenied = runCollector(join(dir, 'denied.json'), [], 'azure');
    rmSync(dir, { recursive: true, force: true });
  }, 60_000);

  it('declares exactly the calls in collector-rules.json, and every call reads', () => {
    const declared = JSON.parse(execFileSync('python3', [SCRIPT_OF.azure, '--list-calls'], { encoding: 'utf8' }));
    const fromRules: Record<string, string[]> = { setup: (COLLECTOR_RULES as any).setupCalls.azure.map((c: any) => c.cli) };
    for (const r of COLLECTOR_RULES.rules.filter(x => x.cloud === 'azure')) fromRules[r.id] = r.calls.map(c => c.cli);
    const sorted = (o: Record<string, string[]>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [...v].sort()]));
    expect(sorted(declared)).toEqual(sorted(fromRules));
    for (const cli of Object.values(fromRules).flat()) expect(COLLECTOR_RULES.readVerbs.azure, cli).toContain(cli.split('#')[0].split(' ').at(-1));
  });

  it('only ever runs read operations: Resource Graph queries, GET requests and list or show commands', () => {
    for (const run of [azGood, azPoor, azDenied]) for (const c of run.calls) {
      if (c.query !== undefined) {
        // Every query ends in a summary or projects ids into the script's memory; none can change anything (Resource Graph is read-only).
        expect(c.query, c.cli).toMatch(/\| (summarize|project subscriptionId$|project id$)/);
      } else if (c.method !== undefined) {
        expect(c.method).toBe('get');
        expect(c.url).toMatch(/^https:\/\/(graph\.microsoft\.com\/v1\.0\/|management\.azure\.com\/subscriptions\/[^/]+\/(providers\/Microsoft\.(Consumption\/budgets|CostManagement\/scheduledActions)|resourceGroups\/[^/]+\/providers\/Microsoft\.(CognitiveServices\/accounts\/[^/]+\/(deployments|raiPolicies)|ManagedIdentity\/userAssignedIdentities\/[^/]+\/federatedIdentityCredentials))\?)/);
      } else expect(['list', 'show']).toContain(c.cli.split(' ').at(-1));
    }
  });

  it('the published access file matches the rules (npm run build:well-architected-iq-questions)', () => {
    const file = join(ROOT, 'Accelerators', 'assets', 'well-architected-iq', 'collectors', 'azure-read-access.json');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(azureReadAccess());
    // Least privilege (D3): a custom role that reads configuration but not log or telemetry data, and Security Reader in Entra ID.
    const access = azureReadAccess();
    expect(access.azureRoles.map(r => r.role)).toEqual(['LTM Well-Architected IQ Reader (the custom role above)']);
    expect(access.customRole.Actions).toEqual(['*/read']);
    expect(access.customRole.NotActions).toContain('Microsoft.OperationalInsights/workspaces/query/*/read');
    expect(access.customRole.DataActions).toEqual([]);
    expect(access.entraIdRoles.map(r => r.role)).toEqual(['Security Reader']);
  });

  it('writes bundles the server accepts, for a tenant scope', () => {
    for (const run of [azGood, azPoor, azDenied]) {
      expect(checkBundle(run.bundle, 'b', ['azure'], DATE)).toEqual([]);
      expect(run.bundle.scope.kind).toBe('tenant');
      expect(run.bundle.signals.map(s => s.rule).sort()).toEqual([...AZ].sort());
    }
  });

  it('carries no identifier, name or policy name from the tenant (E5)', () => {
    const secrets = ['72f988bf', 'contoso', 'Contoso', 'a1b2c3d4', 'alice', 'breakglass', '62e90394', 'export-to', '/subscriptions/'];
    for (const run of [azGood, azPoor, azDenied]) for (const s of secrets) expect(run.text.includes(s), s).toBe(false);
  });

  it('reads the recorded tenants as expected, and retries a throttled call', () => {
    const m = (run: typeof azGood, rule: string) => run.bundle.signals.find(s => s.rule === rule)!;
    expect(m(azGood, 'AZ-OPS-01').metrics).toEqual({ resources: 200, withOwnerTag: 196, ownerTagShare: 0.98 });
    expect(m(azGood, 'AZ-SEC-02').metrics).toEqual({ enabledPolicies: 1, mfaForAllUsers: true, phishingResistantForAllUsers: true, securityDefaults: false });
    expect(m(azPoor, 'AZ-SEC-02').metrics).toMatchObject({ mfaForAllUsers: false, securityDefaults: false });
    expect(m(azPoor, 'AZ-OPS-07').metrics).toMatchObject({ managementGroups: 0, subscriptionsAtRoot: 2 });
    expect(m(azPoor, 'AZ-SEC-09').metrics).toMatchObject({ subscriptions: 2, subscriptionsWithoutDefender: 2, subscriptionsWithoutLogExport: 1 });
    expect(azPoor.calls.filter(c => c.cli === 'rest get#security-defaults').length).toBe(2);
  });

  it('bounds the poorly run tenant where the data allows, and the well-run one nowhere', () => {
    const ranges = (run: typeof azGood) => Object.fromEntries(run.bundle.signals.filter(s => s.metrics).map(s => [s.rule, rangeOf(RULE.get(s.rule)!, s.metrics!)]))
    const poorR = ranges(azPoor);
    expect(Object.entries(poorR).filter(([, r]) => r.max < 4).map(([k, r]) => `${k} ${r.max}`).sort()).toEqual([
      // Practice review (D1): OPS-01 has one cap at level 2; SEC-02 informs only; SEC-09 caps on the log export, not Defender.
      'AZ-AUTO-03 1', 'AZ-COST-09 1', 'AZ-OPS-01 2', 'AZ-OPS-07 1', 'AZ-SEC-05 1', 'AZ-SEC-07 1', 'AZ-SEC-09 1', 'AZ-SEC-12 2'
    ]);
    expect(Object.values(ranges(azGood)).every(r => r.min === 0 && r.max === 4)).toBe(true);
  });

  it('the recorded Azure bundle the browser test loads is the current collector output', () => {
    const file = join(FX, 'bundle-azure-poor.json');
    if (process.env.UPDATE_GOLDEN) writeFileSync(file, azPoor.text);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(azPoor.bundle);
  });

  it('records refused reads as not permitted, and leaves out subscription counts it could not read', () => {
    expect(azDenied.bundle.signals.every(s => s.status === 'not-permitted' && !s.metrics)).toBe(true);
    expect(azDenied.bundle.permissions.base).toBe('denied');
  });

  it('the engine reads an AWS and an Azure bundle together, each against its own cloud', () => {
    const setup: WaiqSetup = { mode: 'workshop', scope: 'estate', clouds: ['aws', 'azure'], aiUse: 'production' };
    const input = { ...build(setup, 3), bundles: [poor.bundle, azPoor.bundle] };
    const p = parseWellArchitectedIqInput(input);
    expect(p.ok ? [] : p.errors).toEqual([]);
    const r = evaluateWellArchitectedIq(input);
    const d = (cloud: string) => r.cloudData!.disagreements.filter(x => x.cloud === cloud).map(x => `${x.control} ${x.max}`);
    expect(d('azure')).toEqual(['OPS-01 2', 'OPS-07 1', 'SEC-05 1', 'SEC-07 1', 'SEC-09 1', 'SEC-12 2', 'COST-09 1', 'AUTO-03 1']);
    expect(d('aws')).toContain('SEC-09 0');   // no logging multi-Region trail still caps at 0
    // D6: an AWS bundle read in one account says so; a tenant-wide Azure bundle does not.
    const texts = (cloud: string) => r.cloudData!.disagreements.filter(x => x.cloud === cloud).map(x => x.text);
    expect(texts('aws').every(t => t.endsWith('Read from one AWS account, not the whole estate.'))).toBe(true);
    expect(texts('azure').some(t => t.includes('one AWS account'))).toBe(false);
    const strip = { ...input, bundles: undefined, answers: Object.fromEntries(Object.entries(input.answers).map(([k, a]) => [k, { ...a, overrideReason: undefined }])) };
    expect(r.overall.score).toBe(evaluateWellArchitectedIq(strip).overall.score);
  });
});

/* -------------------------- Google Cloud and OCI collectors (W3c) -------------------------- */

const W3C = {
  gcp: {
    extra: [] as string[], scopeKind: 'organization', file: 'gcp-read-access.json', access: gcpReadAccess,
    setupKeys: ['organizations list', 'projects list|--filter=lifecycleState:ACTIVE'],
    refusal: 'ERROR: (gcloud) PERMISSION_DENIED: The caller does not have permission',
    secrets: ['123456789012', 'contoso', 'alice', 'bob', 'gcp-admins', 'gserviceaccount', 'projects/', 'folders/'],
    // Practice review (D1): OPS-01 caps at 2; SEC-05 informs only; a public bucket caps at 3, prevention not enforced at 2.
    poorBounds: ['GCP-AUTO-03 1', 'GCP-COST-09 1', 'GCP-OPS-01 2', 'GCP-OPS-07 1', 'GCP-SEC-12 2'],
    throttled: 'secrets list',
    verbs: (c: any) => c.cli.split(' ').at(-1)
  },
  oci: {
    extra: ['--tenancy', 'ocid1.tenancy.oc1..aaaacontoso'], scopeKind: 'tenancy', file: 'oci-read-policy.json', access: ociReadPolicy,
    setupKeys: ['iam region-subscription list', 'iam compartment list'],
    refusal: 'ServiceError: {"code": "NotAuthorizedOrNotFound", "status": 404}',
    secrets: ['ocid1', 'contoso', 'alice', 'bob', 'uk-london', 'FAULT-DOMAIN', 'fingerprint'],
    // Practice review (D1): OPS-01 caps at 2; SEC-02, SEC-05 and SEC-09 inform only; a public bucket caps at 3.
    poorBounds: ['OCI-COST-09 1', 'OCI-OPS-01 2', 'OCI-OPS-07 2', 'OCI-SEC-12 3'],
    throttled: 'audit config get',
    verbs: (c: any) => c.cli.split(' ').at(-1)
  }
} as const;

describe.each(Object.keys(W3C) as Array<keyof typeof W3C>)('%s collector (W3c)', cloud => {
  const k = W3C[cloud];
  const ids = COLLECTOR_RULES.rules.filter(r => r.cloud === cloud).map(r => r.id);
  let g: ReturnType<typeof runCollector>;
  let p: ReturnType<typeof runCollector>;
  let d: ReturnType<typeof runCollector>;
  beforeAll(() => {
    g = runCollector(join(FX, `${cloud}-good.json`), [...k.extra], cloud);
    p = runCollector(join(FX, `${cloud}-poor.json`), [...k.extra], cloud);
    const fx = JSON.parse(readFileSync(join(FX, `${cloud}-good.json`), 'utf8'));
    const refuse: Record<string, unknown> = Object.fromEntries(k.setupKeys.map(key => [key, fx.responses[key]]));
    for (const r of COLLECTOR_RULES.rules.filter(x => x.cloud === cloud)) for (const c of r.calls) if (!(c.cli in refuse)) refuse[c.cli] = { err: k.refusal };
    const dir = mkdtempSync(join(tmpdir(), 'waiq-fx-'));
    writeFileSync(join(dir, 'denied.json'), JSON.stringify({ responses: refuse }));
    d = runCollector(join(dir, 'denied.json'), [...k.extra], cloud);
    rmSync(dir, { recursive: true, force: true });
  }, 60_000);

  it('declares exactly the calls in collector-rules.json, and every call reads', () => {
    const declared = JSON.parse(execFileSync('python3', [SCRIPT_OF[cloud], '--list-calls'], { encoding: 'utf8' }));
    const fromRules: Record<string, string[]> = { setup: (COLLECTOR_RULES as any).setupCalls[cloud].map((c: any) => c.cli) };
    for (const r of COLLECTOR_RULES.rules.filter(x => x.cloud === cloud)) fromRules[r.id] = r.calls.map(c => c.cli);
    const sorted = (o: Record<string, string[]>) => Object.fromEntries(Object.entries(o).map(([key, v]) => [key, [...v].sort()]));
    expect(sorted(declared)).toEqual(sorted(fromRules));
    for (const cli of Object.values(fromRules).flat()) expect(COLLECTOR_RULES.readVerbs[cloud], cli).toContain(cli.split(' ').at(-1));
  });

  it('only ever runs the read commands the rules declare', () => {
    const allowed = new Set([...(COLLECTOR_RULES as any).setupCalls[cloud].map((c: any) => c.cli), ...COLLECTOR_RULES.rules.filter(r => r.cloud === cloud).flatMap(r => r.calls.map(c => c.cli))]);
    for (const run of [g, p, d]) for (const c of run.calls) {
      expect(allowed.has(c.cli), c.cli).toBe(true);
      expect(COLLECTOR_RULES.readVerbs[cloud]).toContain(k.verbs(c));
    }
  });

  it('a dry run lists the calls and makes none', () => {
    const python = execFileSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).trim();
    const out = execFileSync(python, [SCRIPT_OF[cloud], '--dry-run'], { encoding: 'utf8', env: { ...process.env, PATH: '/nonexistent' } });
    expect(out).toContain('Read-only calls');
  });

  it('the published access file matches the rules and grants reading only', () => {
    expect(JSON.parse(readFileSync(join(COLLECTORS_DIR, k.file), 'utf8'))).toEqual(k.access());
    const text = JSON.stringify(k.access());
    if (cloud === 'oci') expect((k.access() as any).statements.every((s: string) => / to (inspect|read) /.test(s))).toBe(true);
    else expect((k.access() as any).roles.every((r: string) => /(viewer|Viewer|Reviewer|browser)$/.test(r))).toBe(true);
    expect(text).not.toMatch(/\b(manage|use|admin|editor|owner)\b/i);
  });

  it('writes bundles the server accepts, with every check present', () => {
    for (const run of [g, p, d]) {
      expect(checkBundle(run.bundle, 'b', [cloud], DATE)).toEqual([]);
      expect(run.bundle.scope.kind).toBe(k.scopeKind);
      expect(run.bundle.signals.map(s => s.rule).sort()).toEqual([...ids].sort());
    }
  });

  it('carries no identifier, name or tag value from the cloud (E5)', () => {
    for (const run of [g, p, d]) for (const s of k.secrets) expect(run.text.includes(s), s).toBe(false);
  });

  it('retries a throttled call', () => {
    expect(p.calls.filter(c => c.cli === k.throttled).length).toBeGreaterThan(g.calls.filter(c => c.cli === k.throttled).length);
    expect(p.bundle.signals.every(s => s.status === 'collected')).toBe(true);
  });

  it('bounds the poorly run estate where the data allows, and the well-run one nowhere', () => {
    const ranges = (run: typeof g) => Object.fromEntries(run.bundle.signals.filter(s => s.metrics).map(s => [s.rule, rangeOf(RULE.get(s.rule)!, s.metrics!)]));
    expect(Object.entries(ranges(p)).filter(([, r]) => r.max < 4).map(([id, r]) => `${id} ${r.max}`).sort()).toEqual(k.poorBounds);
    expect(Object.values(ranges(g)).every(r => r.min === 0 && r.max === 4)).toBe(true);
  });

  it('records refused reads as not permitted and never as a weak control', () => {
    expect(d.bundle.signals.some(s => s.status === 'collected')).toBe(false);
    for (const s of d.bundle.signals.filter(x => x.metrics)) expect(rangeOf(RULE.get(s.rule)!, s.metrics!).max, s.rule).toBe(4);
    expect(d.bundle.permissions.base).not.toBe('granted');
  });

  it('the recorded bundle the browser test loads is the current collector output', () => {
    const file = join(FX, `bundle-${cloud}-poor.json`);
    if (process.env.UPDATE_GOLDEN) writeFileSync(file, p.text);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(p.bundle);
  });
});

describe('Four clouds together (W3c)', () => {
  it('reads one bundle per cloud, each against its own cloud, without changing the score', () => {
    const setup: WaiqSetup = { mode: 'workshop', scope: 'estate', clouds: ['aws', 'azure', 'gcp', 'oci'], aiUse: 'production' };
    const bundles = ['bundle-poor.json', 'bundle-azure-poor.json', 'bundle-gcp-poor.json', 'bundle-oci-poor.json'].map(f => JSON.parse(readFileSync(join(FX, f), 'utf8')));
    const input = { ...build(setup, 3), bundles };
    const parsed = parseWellArchitectedIqInput(input);
    expect(parsed.ok ? [] : parsed.errors).toEqual([]);
    const r = evaluateWellArchitectedIq(input);
    const d = (cloud: string) => r.cloudData!.disagreements.filter(x => x.cloud === cloud).map(x => `${x.control} ${x.max}`).sort();
    expect(d('gcp')).toEqual(['AUTO-03 1', 'COST-09 1', 'OPS-01 2', 'OPS-07 1', 'SEC-12 2']);
    expect(d('oci')).toEqual(['COST-09 1', 'OPS-01 2', 'OPS-07 2']);   // SEC-12 caps at 3, the stated level
    expect(r.cloudData!.bundles.map(b => b.cloud).sort()).toEqual(['aws', 'azure', 'gcp', 'oci']);
    expect(r.overall.score).toBe(evaluateWellArchitectedIq({ ...input, bundles: undefined }).overall.score);
  });
});

/* ------------------------- Billing grant and remaining checks (W3d) ------------------------- */

describe('Billing grant (W3d, E9)', () => {
  const BILLING = COLLECTOR_RULES.rules.filter(r => (r as any).permission === 'billing');
  const fxOf = { aws: 'good.json', azure: 'azure-good.json', gcp: 'gcp-good.json', oci: 'oci-good.json' } as const;
  const extraOf = (cloud: CollectorCloud) => (cloud === 'oci' ? ['--tenancy', 'ocid1.tenancy.oc1..aaaacontoso'] : []);
  const refusalOf = { aws: 'AccessDenied', azure: 'AuthorizationFailed', gcp: 'ERROR: (gcloud) PERMISSION_DENIED: denied', oci: 'ServiceError: {"code": "NotAuthorizedOrNotFound", "status": 404}' };

  it('every cloud has billing checks, all advisory and none setting a bound', () => {
    expect([...new Set(BILLING.map(r => r.cloud))].sort()).toEqual(['aws', 'azure', 'gcp', 'oci']);
    for (const r of BILLING) expect(r.levels, r.id).toEqual([]);
  });

  it('the base permissions leave billing out, and the AWS billing policy holds only the billing reads', () => {
    const base = awsReadPolicy().Statement[0].Action;
    const billing = awsBillingPolicy().Statement[0].Action;
    expect(billing.filter(a => base.includes(a))).toEqual([]);
    expect(billing.every(a => /^(ce|budgets|bcm-data-exports|aws-portal):(Get|List|View)[A-Za-z]+$/.test(a))).toBe(true);
    expect(billing).toContain('aws-portal:ViewBilling');   // budgets reads need it as well as budgets:ViewBudget (P17)
    expect(JSON.parse(readFileSync(join(COLLECTORS_DIR, 'aws-billing-policy.json'), 'utf8'))).toEqual(awsBillingPolicy());
    for (const a of [azureReadAccess(), gcpReadAccess(), ociReadPolicy()]) expect(a.billing.optional).toBe(true);
  });

  describe.each(['aws', 'azure', 'gcp', 'oci'] as const)('%s', cloud => {
    const ids = BILLING.filter(r => r.cloud === cloud).map(r => r.id).sort();
    it('without --billing it makes no billing call and records billing as not requested', () => {
      const run = runCollector(join(FX, fxOf[cloud]), [...extraOf(cloud), 'NO_BILLING'], cloud);
      expect(run.bundle.permissions).toMatchObject({ base: 'granted', billing: 'not-requested' });
      expect(run.bundle.signals.filter(s => ids.includes(s.rule))).toEqual([]);
      const billingCalls = new Set(BILLING.filter(r => r.cloud === cloud).flatMap(r => r.calls.map(c => c.cli)));
      const baseCalls = new Set([...(COLLECTOR_RULES as any).setupCalls[cloud].map((c: any) => c.cli), ...COLLECTOR_RULES.rules.filter(r => r.cloud === cloud && (r as any).permission === 'base').flatMap(r => r.calls.map(c => c.cli))]);
      expect(run.calls.filter(c => billingCalls.has(c.cli) && !baseCalls.has(c.cli))).toEqual([]);
      expect(checkBundle(run.bundle, 'b', [cloud], DATE)).toEqual([]);
    });
    it('a refused billing grant is recorded as denied and leaves the base checks alone', () => {
      const fx = JSON.parse(readFileSync(join(FX, fxOf[cloud]), 'utf8'));
      const baseCalls = new Set(COLLECTOR_RULES.rules.filter(r => r.cloud === cloud && (r as any).permission === 'base').flatMap(r => r.calls.map(c => c.cli)));
      for (const r of BILLING.filter(x => x.cloud === cloud)) for (const c of r.calls) if (!baseCalls.has(c.cli)) {
        for (const key of Object.keys(fx.responses)) if (key.startsWith(c.cli + '|') || key.startsWith(c.cli + '@')) delete fx.responses[key];
        fx.responses[c.cli] = { err: refusalOf[cloud] };
      }
      const dir = mkdtempSync(join(tmpdir(), 'waiq-fx-'));
      writeFileSync(join(dir, 'f.json'), JSON.stringify(fx));
      const run = runCollector(join(dir, 'f.json'), [...extraOf(cloud)], cloud);
      rmSync(dir, { recursive: true, force: true });
      expect(run.bundle.permissions).toEqual({ base: 'granted', billing: 'denied' });
      expect(run.bundle.signals.filter(s => ids.includes(s.rule)).map(s => s.status)).toEqual(ids.map(() => 'not-permitted'));
    });
  });

  it('writes shares, never amounts, from the AWS cost data', () => {
    const run = runCollector(join(FX, 'good.json'));
    // 1 - untagged / total, from two ungrouped totals (practice review P21): no tag value reaches the script.
    expect(run.bundle.signals.find(s => s.rule === 'AWS-COST-01')!.metrics).toEqual({ ownerTagActive: true, ownerTagsActive: 1, allocatedShare: 0.9, costExports: 1 });
    const ce = run.calls.filter(c => c.cli === 'ce get-cost-and-usage');
    expect(ce.length).toBe(2);
    for (const c of [...ce, ...run.calls.filter(c => /^(budgets|bcm-data-exports) /.test(c.cli))]) expect(c.region, c.cli).toBe('us-east-1');
    expect(ce.every(c => !c.args.includes('--group-by') && c.args.join(' ').includes('"Credit"'))).toBe(true);
    for (const t of ['9000', '10000', '1000', '12000', 'USD', 'Owner$', 'contoso-monthly', 'contoso-carbon', 'contoso-cur']) expect(run.text.includes(t), t).toBe(false);
  });
});

describe('Remaining checks (W3d)', () => {
  const W3D = COLLECTOR_RULES.rules.filter(r => ['OPS-03', 'REL-05', 'AUTO-01', 'REL-09', 'COST-01', 'COST-02', 'SUS-05'].includes(r.control));

  it('covers the controls deferred from W3a to W3c, and every W3d check informs only', () => {
    expect(W3D.map(r => r.id).sort()).toEqual([
      'AWS-AUTO-01', 'AWS-COST-01', 'AWS-COST-02', 'AWS-OPS-03', 'AWS-REL-05', 'AWS-REL-09', 'AWS-SUS-05',
      'AZ-AUTO-01', 'AZ-COST-02', 'AZ-OPS-03', 'AZ-REL-05', 'AZ-REL-09',
      'GCP-COST-02', 'GCP-OPS-03', 'GCP-REL-05',
      'OCI-AUTO-01', 'OCI-COST-02', 'OCI-OPS-03', 'OCI-REL-05'
    ]);
    for (const r of W3D) expect([r.id, r.use, r.levels]).toEqual([r.id, 'corroborate', []]);
  });

  it('reads the recorded estates as expected', () => {
    const run = runCollector(join(FX, 'poor.json'));
    const m = (id: string) => run.bundle.signals.find(s => s.rule === id)!.metrics;
    expect(m('AWS-AUTO-01')).toEqual({ stacks: 0, writeEventsSampled: 10, consoleWriteShare: 0.8 });
    expect(m('AWS-COST-02')).toEqual({ budgets: 0, budgetsWithForecast: 0, anomalyMonitors: 0, anomalySubscriptions: 0 });
    expect(m('AWS-COST-01')).toEqual({ ownerTagActive: false, ownerTagsActive: 0, costExports: 0 });
    expect(run.text.includes('alice')).toBe(false);
  });
});

/* ----------------------- Practice review fixes (W3e, decisions D1-D8) ----------------------- */

describe('Practice review fixes (W3e)', () => {
  const fixtureWith = (base: string, change: (r: Record<string, any>) => void) => {
    const fx = JSON.parse(readFileSync(join(FX, base), 'utf8'));
    change(fx.responses);
    const dir = mkdtempSync(join(tmpdir(), 'waiq-fx-'));
    writeFileSync(join(dir, 'f.json'), JSON.stringify(fx));
    return { file: join(dir, 'f.json'), done: () => rmSync(dir, { recursive: true, force: true }) };
  };
  const sig = (run: ReturnType<typeof runCollector>, id: string) => run.bundle.signals.find(s => s.rule === id)!;

  it('hashes the scope with the engagement key: the same key matches, and without one the hash links to nothing (D5)', () => {
    const a = runCollector(join(FX, 'poor.json'), ['--engagement-key', 'k1']).bundle.scope.hash;
    const b = runCollector(join(FX, 'poor.json'), ['--engagement-key', 'k1']).bundle.scope.hash;
    const c = runCollector(join(FX, 'poor.json'), ['--engagement-key', 'k2']).bundle.scope.hash;
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    // The plain hash of the account id, which anyone could compute, is not what the bundle carries.
    const plain = execFileSync('python3', ['-c', 'import hashlib;print(hashlib.sha256(b"123456789012").hexdigest()[:16])']).toString().trim();
    expect(a).not.toBe(plain);
    // Without a key a random one is used and discarded, so two runs do not match.
    const r1 = runCollector(join(FX, 'poor.json'), ['--engagement-key', '']).bundle.scope.hash;
    const r2 = runCollector(join(FX, 'poor.json'), ['--engagement-key', '']).bundle.scope.hash;
    expect(r1).not.toBe(r2);
  }, 60_000);

  it('reads Azure policy and role assignments from the tenant root management group (P2)', () => {
    const run = runCollector(join(FX, 'azure-poor.json'), [], 'azure');
    for (const c of run.calls.filter(c => c.query !== undefined)) {
      const scoped = ['graph query#policy-assignments', 'graph query#owner-assignments'].includes(c.cli);
      expect(c.options.includes('--management-groups'), c.cli).toBe(scoped);
    }
  });

  it('pages through more than 1,000 Azure subscriptions (P22)', () => {
    const fx = fixtureWith('azure-poor.json', r => {
      r['graph query#subscriptions'] = { out: { data: [{ subscriptionId: 'a1b2c3d4-1111-4111-8111-contososub001' }], skip_token: 'page2' } };
      r['graph query#subscriptions|page2'] = { out: { data: [{ subscriptionId: 'a1b2c3d4-2222-4222-8222-contososub002' }, { subscriptionId: 'a1b2c3d4-3333-4333-8333-contososub003' }] } };
    });
    const run = runCollector(fx.file, [], 'azure');
    fx.done();
    expect(run.calls.filter(c => c.cli === 'graph query#subscriptions').length).toBe(2);
    expect(sig(run, 'AZ-SEC-09').metrics!.subscriptions).toBe(3);
  });

  it('a Google Cloud billing API switched off fails that check only, and never reads as no budgets (P18)', () => {
    const fx = fixtureWith('gcp-good.json', r => {
      r['billing projects describe'] = { err: 'ERROR: (gcloud.billing.projects.describe) Cloud Billing API has not been used in project contoso-prod before or it is disabled. SERVICE_DISABLED' };
    });
    const run = runCollector(fx.file, [], 'gcp');
    fx.done();
    expect(sig(run, 'GCP-COST-02').status).toBe('error');
    expect(sig(run, 'GCP-COST-02').metrics).toBeUndefined();
    expect(run.bundle.signals.filter(s => s.rule !== 'GCP-COST-02').every(s => s.status === 'collected')).toBe(true);
  });

  it('an unexpected reply fails one check, never the run', () => {
    const fx = fixtureWith('gcp-good.json', r => { r['billing projects describe'] = { out: [] }; });
    const run = runCollector(fx.file, [], 'gcp');
    fx.done();
    expect(sig(run, 'GCP-COST-02').status).toBe('error');
    expect(run.bundle.signals.length).toBe(COLLECTOR_RULES.rules.filter(r => r.cloud === 'gcp').length);
  });

  it('a Google Cloud organisation the identity cannot list sets no cap, and the policy checks are not permitted (P5)', () => {
    const fx = fixtureWith('gcp-poor.json', r => {
      r['organizations list'] = { err: 'ERROR: PERMISSION_DENIED: does not have permission' };
      r['projects list|--filter=lifecycleState:ACTIVE'] = { out: [{ projectId: 'contoso-prod', parent: { type: 'folder', id: '42' } }] };
    });
    const run = runCollector(fx.file, [], 'gcp');
    fx.done();
    expect(sig(run, 'GCP-OPS-07').metrics).toEqual({ projects: 1 });
    for (const id of ['GCP-AUTO-03', 'GCP-COST-09']) expect(sig(run, id).status, id).not.toBe('not-enabled');
  });

  it('reads Google Cloud policy constraints on folders and projects, not the organisation alone (P3)', () => {
    const fx = fixtureWith('gcp-poor.json', r => {
      r['resource-manager folders list'] = { out: [{ name: 'folders/42' }] };
      r['resource-manager org-policies list|--folder=42'] = { out: [{ constraint: 'constraints/gcp.resourceLocations' }] };
    });
    const run = runCollector(fx.file, [], 'gcp');
    fx.done();
    expect(sig(run, 'GCP-COST-09').metrics).toEqual({ orgPolicies: 1, resourceLocationsPolicy: true });
    expect(rangeOf(RULE.get('GCP-COST-09')!, sig(run, 'GCP-COST-09').metrics!).max).toBe(4);
  });

  it('pages OCI Search beyond 1,000 results and counts workload types only (P16, P6)', () => {
    const item = (t: string, c = 'ocid1.tenancy.oc1..aaaacontoso') => ({ 'resource-type': t, 'compartment-id': c, 'freeform-tags': {}, 'defined-tags': {}, 'lifecycle-state': 'ACTIVE' });
    const fx = fixtureWith('oci-poor.json', r => {
      r['search resource structured-search'] = { out: { data: { items: [item('Instance'), item('Budget'), item('EventRule')] }, 'opc-next-page': 'p2' } };
      r['search resource structured-search|--region uk-london-1 --query-text query all resources where lifeCycleState != \'TERMINATED\' && lifeCycleState != \'DELETED\' --limit 1000 --page p2'] =
        { out: { data: { items: [item('Instance'), item('Volume', 'ocid1.compartment.oc1..aaaaprodcontoso')] } } };
      r['search resource structured-search|--region eu-frankfurt-1 --query-text query all resources where lifeCycleState != \'TERMINATED\' && lifeCycleState != \'DELETED\' --limit 1000 --page p2'] = { out: { data: { items: [] } } };
    });
    const run = runCollector(fx.file, ['--tenancy', 'ocid1.tenancy.oc1..aaaacontoso'], 'oci');
    fx.done();
    // Two regions, two pages each: an instance in the root per page 1, and a volume in a child compartment on London's page 2.
    expect(sig(run, 'OCI-OPS-01').metrics).toMatchObject({ resources: 4 });
    expect(sig(run, 'OCI-OPS-07').metrics).toMatchObject({ resourcesInRootCompartment: 3 });
  });

  it('reads OCI instance spread per region, with the read verb (P14)', () => {
    expect(RULE.get('OCI-REL-02')!.calls.find(c => c.cli === 'compute instance list')!.action).toBe('read instances');
    expect(ociReadPolicy().statements).toContain('Allow group <reviewer-group> to read instances in tenancy');
    const fx = fixtureWith('oci-poor.json', r => {
      r['compute instance list'] = { out: { data: [
        { 'availability-domain': 'Xyz:UK-LONDON-1-AD-1', 'fault-domain': 'FAULT-DOMAIN-1', 'lifecycle-state': 'RUNNING' },
        { 'availability-domain': 'Xyz:UK-LONDON-1-AD-1', 'fault-domain': 'FAULT-DOMAIN-1', 'lifecycle-state': 'RUNNING' },
        { 'availability-domain': 'Xyz:UK-LONDON-1-AD-1', 'fault-domain': 'FAULT-DOMAIN-2', 'lifecycle-state': 'TERMINATED' }
      ] } };
    });
    const run = runCollector(fx.file, ['--tenancy', 'ocid1.tenancy.oc1..aaaacontoso'], 'oci');
    fx.done();
    expect(sig(run, 'OCI-REL-02').metrics).toMatchObject({ regionsWithInstances: 1, regionsUsingOneAvailabilityDomain: 1, availabilityDomainsWithOneFaultDomain: 1 });
  });

  it('ships least-privilege Google Cloud access: no basic Viewer and no Logs Viewer (D3)', () => {
    const access = gcpReadAccess();
    expect(access.roles).not.toContain('roles/viewer');
    expect(access.roles).not.toContain('roles/logging.viewer');
    expect(access.roles).toContain('roles/storage.bucketViewer');
    expect(access.customRole.includedPermissions).toEqual(['logging.sinks.get', 'logging.sinks.list']);
  });

  it('every check the practice review moved to inform only sets no cap (D1)', () => {
    for (const id of ['AZ-SEC-02', 'OCI-SEC-02', 'GCP-SEC-05', 'OCI-SEC-05', 'OCI-SEC-09']) expect(RULE.get(id)!.levels, id).toEqual([]);
    for (const id of ['AWS-OPS-01', 'AZ-OPS-01', 'GCP-OPS-01', 'OCI-OPS-01']) expect(RULE.get(id)!.levels.map(l => l.max), id).toEqual([2]);
    for (const id of ['AZ-REL-11', 'GCP-REL-11']) expect([RULE.get(id)!.use, RULE.get(id)!.levels]).toEqual(['corroborate', []]);
  });
});
