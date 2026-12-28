/**
 * Cloud data from the offline collectors (W3a). Design: docs/well-architected-iq/W3-DESIGN.md, decisions E1-E9
 * accepted 22 Dec 2026.
 *
 * A bundle holds aggregates only: counts, shares and yes/no facts per rule, plus a hashed scope. This module checks a
 * bundle's shape and digest, and turns each collected signal into the range of levels the cloud data allows, using
 * collector-rules.json. Signals never change a score here; evaluate.ts decides what they may do.
 */
import { createHash, createPublicKey, verify as verifySignature, type KeyObject } from 'node:crypto';
import collectorRules from './collector-rules.json' with { type: 'json' };
import { CLOUDS } from './catalogue';

export const COLLECTOR_RULES: CollectorRules = collectorRules as any;
type Cloud = typeof CLOUDS[number];

export type Condition =
  | { all: Condition[] } | { any: Condition[] }
  | { m: string; lt?: number; gt?: number; eq?: number | boolean; eqMetric?: string };
export interface CollectorRule {
  id: string; cloud: Cloud; control: string; use: 'prefill' | 'corroborate'; aiUse: boolean; permission: 'base' | 'billing';
  verified: boolean;
  calls: Array<{ cli: string; action: string; regional: boolean }>;
  metrics: Record<string, string>;
  text: string;
  levels: Array<{ when: Condition; min?: number; max?: number }>;
  caveat: string;
  docs: string[];
}
export interface CollectorRules {
  rulesVersion: string; formatVersion: number; maxAgeDays: number; maxBundleBytes: number; maxFutureDays: number;
  readVerbs: Record<string, string[]>;
  claimIds: string[];
  rules: CollectorRule[];
}
export const RULE = new Map(COLLECTOR_RULES.rules.map(r => [r.id, r]));

export type SignalStatus = 'collected' | 'partial' | 'not-permitted' | 'not-enabled' | 'error';
export const SIGNAL_STATUSES: readonly SignalStatus[] = ['collected', 'partial', 'not-permitted', 'not-enabled', 'error'];
export const SCOPE_KINDS = ['account', 'organization', 'tenant', 'subscription', 'management-group', 'project', 'folder', 'tenancy', 'compartment'] as const;
export const PERMISSION_STATES = ['granted', 'partial', 'denied', 'not-requested'] as const;

export interface BundleSignal { rule: string; status: SignalStatus; metrics?: Record<string, number | boolean>; reason?: string }
/**
 * LTM's live connector signs what it collected (W6a, W6-DESIGN L6 and section 11): the scan job signs the scan id and the
 * bundle digest with an asymmetric KMS key (ECC_NIST_P256, ECDSA_SHA_256; CLM-WAF-322). The signature sits outside the
 * digest, as the log does.
 */
export interface ConnectorSignature {
  format: 'waiq-connector-signature'; version: 1; scanId: string; keyId: string; algorithm: 'ECDSA_SHA_256';
  /** The DER-encoded ECDSA signature, base64. */
  value: string;
}
/** A key the server trusts for connector bundles: the KMS key ARN and its public key, base64 DER SubjectPublicKeyInfo (CLM-WAF-323). */
export interface ConnectorKey { keyId: string; spki: string }
export const SIGNATURE_FORMAT = 'waiq-connector-signature';
/** The exact text the scan job signs (connector-aws.py writes the same). */
export const connectorSigningInput = (scanId: string, digest: string) => `${SIGNATURE_FORMAT}:v1\n${scanId}\n${digest}`;
export interface Bundle {
  format: 'waiq-bundle';
  formatVersion: number;
  collector: { name: string; version: string; rulesVersion: string };
  collectedAt: string;
  /** client: the client ran the script; connector: LTM's live connector ran it, and the bundle carries LTM's signature. */
  collectedBy: 'client' | 'connector';
  cloud: Cloud;
  scope: { kind: typeof SCOPE_KINDS[number]; hash: string; regions: number };
  permissions: { base: typeof PERMISSION_STATES[number]; billing: typeof PERMISSION_STATES[number] };
  signals: BundleSignal[];
  digest: string;
  /** What was called and how it ended; not covered by the digest, and dropped by the page before sending. */
  log?: unknown;
  /** Only on a connector bundle; not covered by the digest (it signs it). */
  signature?: ConnectorSignature;
}

/** Canonical JSON: keys sorted, no spaces. The Python collectors write the same form (json.dumps sort_keys, compact). */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical((v as any)[k])).join(',') + '}';
  }
  return JSON.stringify(v);
}
/** The digest covers everything the engine reads; the log and the connector's signature are left out. */
export function bundleDigest(b: Omit<Bundle, 'digest' | 'log' | 'signature'> | Bundle): string {
  const { digest: _d, log: _l, signature: _s, ...rest } = b as Bundle;
  return createHash('sha256').update(canonical(rest), 'utf8').digest('hex');
}

const isObject = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const keysOnly = (o: Record<string, any>, allowed: string[], path: string, errors: string[]) => {
  for (const k of Object.keys(o)) if (!allowed.includes(k)) errors.push(`${path}.${k}: unknown field`);
};
const daysBetween = (from: string, to: string) => Math.floor((Date.parse(to) - Date.parse(from.slice(0, 10))) / 86_400_000);

const keyObjects = new Map<string, KeyObject>();
const publicKeyOf = (k: ConnectorKey) => {
  let key = keyObjects.get(k.spki);
  if (!key) keyObjects.set(k.spki, key = createPublicKey({ key: Buffer.from(k.spki, 'base64'), format: 'der', type: 'spki' }));
  return key;
};
/** A connector bundle must carry a signature, by a key the server trusts, over its scan id and digest. */
function checkSignature(b: Record<string, any>, path: string, keys: readonly ConnectorKey[]): string[] {
  const s = b.signature;
  if (!isObject(s)) return [`${path}.signature: a bundle from LTM's connector must carry its signature`];
  const errors: string[] = [];
  keysOnly(s, ['format', 'version', 'scanId', 'keyId', 'algorithm', 'value'], `${path}.signature`, errors);
  if (s.format !== SIGNATURE_FORMAT || s.version !== 1 || s.algorithm !== 'ECDSA_SHA_256') errors.push(`${path}.signature: expected a version 1 ECDSA_SHA_256 connector signature`);
  if (typeof s.scanId !== 'string' || !/^[0-9a-f-]{36}$/.test(s.scanId)) errors.push(`${path}.signature.scanId: expected a scan id`);
  if (typeof s.keyId !== 'string' || !s.keyId || s.keyId.length > 256) errors.push(`${path}.signature.keyId: expected the signing key's id`);
  if (typeof s.value !== 'string' || !/^[A-Za-z0-9+/]{40,200}={0,2}$/.test(s.value)) errors.push(`${path}.signature.value: expected a base64 signature`);
  if (errors.length) return errors;
  const key = keys.find(k => k.keyId === s.keyId);
  if (!key) return [keys.length ? `${path}.signature.keyId: not the key of LTM's connector` : `${path}.signature: connector bundles cannot be checked here, because live scans are not switched on`];
  let ok = false;
  try { ok = verifySignature('sha256', Buffer.from(connectorSigningInput(s.scanId, b.digest), 'utf8'), publicKeyOf(key), Buffer.from(s.value, 'base64')); }
  catch { ok = false; }
  return ok ? [] : [`${path}.signature: does not verify; the bundle was changed after LTM's connector collected it`];
}

/**
 * Checks one bundle. Returns the problems found; none means it may be used. A connector bundle is accepted only with a
 * signature that verifies against one of connectorKeys (W6a); a client bundle carries none.
 */
export function checkBundle(b: unknown, path: string, clouds: readonly string[], assessedOn: string, opts: { connectorKeys?: readonly ConnectorKey[] } = {}): string[] {
  const errors: string[] = [];
  if (!isObject(b)) return [`${path}: expected a collector bundle`];
  if (new TextEncoder().encode(JSON.stringify({ ...b, log: undefined })).length > COLLECTOR_RULES.maxBundleBytes) return [`${path}: larger than ${COLLECTOR_RULES.maxBundleBytes} bytes`];
  keysOnly(b, ['format', 'formatVersion', 'collector', 'collectedAt', 'collectedBy', 'cloud', 'scope', 'permissions', 'signals', 'digest', 'log', 'signature'], path, errors);
  if (b.format !== 'waiq-bundle' || b.formatVersion !== COLLECTOR_RULES.formatVersion) errors.push(`${path}: not a Well-Architected IQ bundle of format version ${COLLECTOR_RULES.formatVersion}`);
  if (!isObject(b.collector) || typeof b.collector.name !== 'string' || typeof b.collector.version !== 'string' || b.collector.rulesVersion !== COLLECTOR_RULES.rulesVersion) {
    errors.push(`${path}.collector: expected a collector built for rules ${COLLECTOR_RULES.rulesVersion}; download the current script and run it again`);
  }
  if (typeof b.collectedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(b.collectedAt) || isNaN(Date.parse(b.collectedAt))) errors.push(`${path}.collectedAt: expected a UTC time (YYYY-MM-DDThh:mm:ssZ)`);
  else if (-daysBetween(b.collectedAt, assessedOn) > COLLECTOR_RULES.maxFutureDays) errors.push(`${path}.collectedAt: later than the assessment date`);
  if (b.collectedBy !== 'client' && b.collectedBy !== 'connector') errors.push(`${path}.collectedBy: expected client or connector`);
  else if (b.collectedBy === 'client' && b.signature !== undefined) errors.push(`${path}.signature: only a bundle from LTM's connector carries a signature`);
  if (!clouds.includes(b.cloud)) errors.push(`${path}.cloud: not a cloud in scope`);
  if (!isObject(b.scope) || !(SCOPE_KINDS as readonly string[]).includes(b.scope.kind) || typeof b.scope.hash !== 'string' || !/^[0-9a-f]{16}$/.test(b.scope.hash) || !(Number.isInteger(b.scope.regions) && b.scope.regions >= 0 && b.scope.regions <= 100)) {
    errors.push(`${path}.scope: expected kind, a 16-character hash and a count of regions`);
  } else keysOnly(b.scope, ['kind', 'hash', 'regions'], `${path}.scope`, errors);
  if (!isObject(b.permissions) || !(PERMISSION_STATES as readonly string[]).includes(b.permissions.base) || !(PERMISSION_STATES as readonly string[]).includes(b.permissions.billing)) {
    errors.push(`${path}.permissions: expected base and billing, each one of ${PERMISSION_STATES.join(', ')}`);
  } else keysOnly(b.permissions, ['base', 'billing'], `${path}.permissions`, errors);
  if (!Array.isArray(b.signals) || b.signals.length > 200) { errors.push(`${path}.signals: expected a list of at most 200 signals`); return errors; }
  const seen = new Set<string>();
  b.signals.forEach((s: any, i: number) => {
    const sp = `${path}.signals[${i}]`;
    if (!isObject(s)) { errors.push(`${sp}: expected a signal`); return; }
    keysOnly(s, ['rule', 'status', 'metrics', 'reason'], sp, errors);
    const rule = RULE.get(s.rule);
    if (!rule) { errors.push(`${sp}.rule: unknown rule`); return; }
    if (rule.cloud !== b.cloud) errors.push(`${sp}.rule: ${s.rule} is not a rule for ${b.cloud}`);
    if (seen.has(s.rule)) errors.push(`${sp}.rule: ${s.rule} appears twice`);
    seen.add(s.rule);
    if (!SIGNAL_STATUSES.includes(s.status)) errors.push(`${sp}.status: expected one of ${SIGNAL_STATUSES.join(', ')}`);
    if (s.reason !== undefined && !(typeof s.reason === 'string' && s.reason.length <= 300)) errors.push(`${sp}.reason: expected text of at most 300 characters`);
    if (s.metrics !== undefined) {
      // Aggregates only: names the rule declares, and finite numbers or booleans. No text can travel in a metric.
      if (!isObject(s.metrics)) errors.push(`${sp}.metrics: expected named numbers and yes/no values`);
      else for (const [k, v] of Object.entries(s.metrics)) {
        if (!(k in rule.metrics)) errors.push(`${sp}.metrics.${k}: not a metric of ${s.rule}`);
        else if (!(typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e9))) errors.push(`${sp}.metrics.${k}: expected a number from 0 or a yes/no value`);
      }
    }
    if ((s.status === 'collected' || s.status === 'partial') && s.metrics === undefined) errors.push(`${sp}.metrics: a collected signal carries metrics`);
  });
  if (typeof b.digest !== 'string' || !/^[0-9a-f]{64}$/.test(b.digest)) errors.push(`${path}.digest: expected a SHA-256 digest`);
  else if (!errors.length && bundleDigest(b as Bundle) !== b.digest) errors.push(`${path}.digest: does not match the content; the bundle was changed after it was collected`);
  if (!errors.length && b.collectedBy === 'connector') errors.push(...checkSignature(b, path, opts.connectorKeys ?? []));
  return errors;
}

function holds(c: Condition, m: Record<string, number | boolean>): boolean {
  if ('all' in c) return c.all.every(x => holds(x, m));
  if ('any' in c) return c.any.some(x => holds(x, m));
  const v = m[c.m];
  if (v === undefined) return false;   // a metric not read sets no bound
  if (c.eq !== undefined) return v === c.eq;
  if (c.eqMetric !== undefined) return m[c.eqMetric] !== undefined && v === m[c.eqMetric];
  if (typeof v !== 'number') return false;
  if (c.lt !== undefined) return v < c.lt;
  if (c.gt !== undefined) return v > c.gt;
  return false;
}
/** The range of levels one signal allows: 0-4 unless a rule condition narrows it. */
export function rangeOf(rule: CollectorRule, metrics: Record<string, number | boolean>): { min: number; max: number } {
  let min = 0, max = 4;
  for (const l of rule.levels) if (holds(l.when, metrics)) {
    if (l.min !== undefined) min = Math.max(min, l.min);
    if (l.max !== undefined) max = Math.min(max, l.max);
  }
  return { min: Math.min(min, max), max };
}
/** The rule's sentence with the metrics filled in. */
export function signalText(rule: CollectorRule, metrics: Record<string, number | boolean>): string {
  return rule.text.replace(/\{(\w+)(%?)\}/g, (_, k: string, pct: string) => {
    const v = metrics[k];
    if (v === undefined) return 'not read';
    if (typeof v === 'boolean') return v ? 'yes' : 'no';
    return pct ? `${Math.round(v * 100)}%` : String(v);
  });
}
export const ageInDays = (collectedAt: string, assessedOn: string) => Math.max(0, daysBetween(collectedAt, assessedOn));

/* ------------------------- reading bundles for scoring ------------------------- */

export interface SignalView {
  rule: string; control: string; cloud: Cloud; status: SignalStatus; reason?: string;
  /** The sentence with the metrics filled in; null when nothing was read. */
  text: string | null;
  min: number | null; max: number | null;
  verified: boolean; stale: boolean; caveat: string;
}
export interface BundleView {
  cloud: Cloud; collector: string; collectedAt: string; ageDays: number; stale: boolean; scopeKind: string; regions: number; permissions: Bundle['permissions'];
  /** Who ran the collector; a connector bundle's signature was verified when the request was checked. */
  collectedBy: Bundle['collectedBy'];
  /** The live scan that produced a connector bundle. */
  scanId?: string;
}
export interface CloudRange { min: number; max: number; rules: string[]; texts: string[]; verified: boolean }
export interface CloudData {
  bundles: BundleView[];
  signals: SignalView[];
  /** Per control and cloud, from signals that are collected and not stale: the narrowed range. */
  range: (control: string, cloud: Cloud) => CloudRange | null;
  /** Clouds where a usable signal shows AI resources (a note for the consultant; never a score change). */
  aiInUse: Map<Cloud, { verified: boolean; text: string }>;
}
export const keyOf = (control: string, cloud: string) => `${control}|${cloud}`;

/**
 * Reads checked bundles. A signal is usable when it was collected (fully or in part) and its bundle is not older than
 * maxAgeDays (E7). verified: the rules that have run against a real account (E8); none yet, tests may pass some.
 */
export function readCloudData(bundles: Bundle[], assessedOn: string, verified: (rule: string) => boolean = id => RULE.get(id)!.verified): CloudData {
  const views: BundleView[] = [];
  const signals: SignalView[] = [];
  const ranges = new Map<string, CloudRange>();
  const aiInUse = new Map<Cloud, { verified: boolean; text: string }>();
  for (const b of bundles) {
    const ageDays = ageInDays(b.collectedAt, assessedOn);
    const stale = ageDays > COLLECTOR_RULES.maxAgeDays;
    views.push({ cloud: b.cloud, collector: `${b.collector.name} ${b.collector.version}`, collectedAt: b.collectedAt, ageDays, stale, scopeKind: b.scope.kind, regions: b.scope.regions, permissions: b.permissions,
      collectedBy: b.collectedBy, ...(b.collectedBy === 'connector' && b.signature ? { scanId: b.signature.scanId } : {}) });
    for (const s of b.signals) {
      const rule = RULE.get(s.rule)!;
      const read = (s.status === 'collected' || s.status === 'partial') && !!s.metrics;
      const r = read ? rangeOf(rule, s.metrics!) : null;
      const text = read ? signalText(rule, s.metrics!) : null;
      const ok = verified(rule.id);
      signals.push({ rule: rule.id, control: rule.control, cloud: b.cloud, status: s.status, ...(s.reason ? { reason: s.reason } : {}), text, min: r?.min ?? null, max: r?.max ?? null, verified: ok, stale, caveat: rule.caveat });
      if (!r || stale) continue;
      const k = keyOf(rule.control, b.cloud);
      const prev = ranges.get(k);
      if (!prev) ranges.set(k, { min: r.min, max: r.max, rules: [rule.id], texts: [text!], verified: ok });
      else {
        const max = Math.min(prev.max, r.max);
        ranges.set(k, { min: Math.min(Math.max(prev.min, r.min), max), max, rules: [...prev.rules, rule.id], texts: [...prev.texts, text!], verified: prev.verified && ok });
      }
      if (rule.aiUse && typeof s.metrics!.aiResources === 'number' && s.metrics!.aiResources > 0) aiInUse.set(b.cloud, { verified: ok, text: text! });
    }
  }
  return { bundles: views, signals, range: (control, cloud) => ranges.get(keyOf(control, cloud)) ?? null, aiInUse };
}

/** The read-only IAM policy the AWS collector needs, generated from the rules so the two cannot drift (E1). */
export function awsReadPolicy() {
  const setup = (collectorRules as any).setupCalls.aws as Array<{ action: string }>;
  const actions = [...new Set([...setup, ...rulesOf('aws', 'base').flatMap(r => r.calls)].flatMap(c => splitActions(c.action)))].sort();
  return {
    Version: '2012-10-17',
    Statement: [{ Sid: 'LtmWellArchitectedIqReadOnly', Effect: 'Allow', Action: actions, Resource: '*' }]
  };
}

/** The optional second grant for the AWS billing checks (E9), kept apart so the client can leave it out. */
export function awsBillingPolicy() {
  const actions = [...new Set(rulesOf('aws', 'billing').flatMap(r => r.calls).flatMap(c => splitActions(c.action)))].sort();
  return {
    Version: '2012-10-17',
    Statement: [{ Sid: 'LtmWellArchitectedIqBillingReadOnly', Effect: 'Allow', Action: actions, Resource: '*' }]
  };
}

/** A call may need more than one IAM action (budgets reads need aws-portal:ViewBilling too); they are listed comma-separated. */
function splitActions(action: string) {
  return action.split(/,\s*/).filter(Boolean);
}

function rulesOf(cloud: string, permission: 'base' | 'billing') {
  return COLLECTOR_RULES.rules.filter(r => r.cloud === cloud && (r as any).permission === permission);
}

function billingSection(cloud: string, grant: string) {
  const calls = rulesOf(cloud, 'billing').flatMap(r => r.calls);
  return {
    optional: true,
    grant,
    for: `The billing checks (${rulesOf(cloud, 'billing').map(r => r.control).join(', ')}). They run only when the collector is given --billing, so a client who has not reviewed this grant runs no billing call.`,
    operations: [...new Map(calls.map(c => [c.cli, { call: c.cli, needs: c.action }])).values()]
  };
}

/**
 * The access the Azure collector needs (W3b; least privilege after the practice review, D3). Resource Graph shows only
 * what the identity can read, so the role reads every resource type, but leaves out the actions that read log data:
 * Reader's wildcard read action lets an identity query every Log Analytics workspace and Application Insights resource.
 */
export function azureReadAccess() {
  const rules = rulesOf('azure', 'base');
  const setup = (collectorRules as any).setupCalls.azure as Array<{ cli: string; action: string }>;
  return {
    note: 'Read-only access for the LTM Well-Architected IQ Azure collector. Nothing here allows a change, and the custom role cannot read log or telemetry data.',
    customRole: {
      Name: 'LTM Well-Architected IQ Reader',
      IsCustom: true,
      Description: 'Reads resource configuration for the LTM Well-Architected IQ collector. Cannot read log, telemetry or stored data.',
      Actions: ['*/read'],
      NotActions: [...AZURE_DATA_READS],
      DataActions: [],
      NotDataActions: [],
      AssignableScopes: ['/providers/Microsoft.Management/managementGroups/<tenant-id>']
    },
    azureRoles: [{ role: 'LTM Well-Architected IQ Reader (the custom role above)', scope: 'The tenant root management group, so that policy and role assignments inherited from management groups are read' }],
    entraIdRoles: [{ role: 'Security Reader', for: 'Reading conditional access and security defaults through Microsoft Graph (check AZ-SEC-02). Without it that check is recorded as not permitted. Global Reader is not needed.' }],
    operations: [...new Map([...setup, ...rules.flatMap(r => r.calls)].map(c => [c.cli, { call: `az ${c.cli.replace('#', ' (').replace(/ \(([\w-]+)$/, ' ($1)')}`, needs: c.action || 'No permission' }])).values()],
    billing: billingSection('azure', 'The custom role above already allows the budget and alert reads; nothing more is needed. They run only with --billing.')
  };
}

/** Read actions that return log or telemetry data rather than configuration; left out of the custom Azure role. */
const AZURE_DATA_READS = [
  'Microsoft.OperationalInsights/workspaces/query/*/read',
  'Microsoft.OperationalInsights/workspaces/search/read',
  'Microsoft.Insights/components/query/read',
  'Microsoft.Insights/logs/*/read'
];

function callsOf(cloud: string) {
  const setup = (collectorRules as any).setupCalls[cloud] as Array<{ cli: string; action: string }>;
  return [...setup, ...rulesOf(cloud, 'base').flatMap(r => r.calls)];
}

/** The predefined roles the Google Cloud collector needs (W3c), granted at the organisation, or on each project without one. */
export function gcpReadAccess() {
  const calls = callsOf('gcp');
  const custom = (a: string) => a.startsWith('custom role: ');
  return {
    note: 'Read-only access for the LTM Well-Architected IQ Google Cloud collector. Every role is a viewer or reviewer role, and none reads stored objects or log entries; nothing here allows a change.',
    roles: [...new Set(calls.map(c => c.action).filter(a => !custom(a)))].sort(),
    customRole: {
      title: 'LTM Well-Architected IQ log sinks reader',
      stage: 'GA',
      includedPermissions: [...new Set(calls.map(c => c.action).filter(custom).flatMap(a => splitActions(a.slice('custom role: '.length))))].sort()
    },
    scope: 'The organisation (or each project in scope, when the projects are not in an organisation)',
    operations: [...new Map(calls.map(c => [c.cli, { call: `gcloud ${c.cli}`, needs: c.action }])).values()],
    billing: billingSection('gcp', 'roles/billing.viewer on each billing account the projects are billed to')
  };
}

/** The OCI IAM policy statements the OCI collector needs (W3c): inspect and read verbs only, generated from the rules. */
export function ociReadPolicy() {
  const calls = callsOf('oci');
  return {
    note: 'Read-only policy for the LTM Well-Architected IQ OCI collector: inspect and read verbs only. Replace <reviewer-group> with the group the reviewer signs in with.',
    statements: [...new Set(calls.map(c => c.action))].sort().map(a => `Allow group <reviewer-group> to ${a} in tenancy`),
    operations: [...new Map(calls.map(c => [c.cli, { call: `oci ${c.cli}`, needs: c.action }])).values()],
    billing: billingSection('oci', 'Allow group <reviewer-group> to read usage-budgets in tenancy (a broad inspect grant may already allow these reads; they run only with --billing)')
  };
}
