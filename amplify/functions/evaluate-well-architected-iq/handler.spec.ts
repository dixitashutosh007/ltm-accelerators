/** POST /api/evaluate/well-architected-iq (W2): access, contract errors, server date, client view and size limit. */
import { describe, it, expect, afterEach } from 'vitest';
import { generateKeyPairSync, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setPublicKeyReader } from '../_shared/waiq-connector-keys';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { handler } from './handler';
import { setPermissionSource, setDomainStore } from '../_shared/access';
import { questionPlan, bundleDigest, connectorSigningInput } from '../../../packages/engine-core/src/accelerators/well-architected-iq';

let granted = ['well-architected-iq'];
setPermissionSource(async () => ({ take: granted }));
setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) });

function event(body: unknown, query?: Record<string, string>, raw?: string): any {
  return {
    rawPath: '/api/evaluate/well-architected-iq',
    requestContext: { requestId: 'req-1', http: { method: 'POST' }, authorizer: { jwt: { claims: { email: 'consultant@example.com', sub: 'sub-1' } } } },
    headers: {}, body: raw ?? JSON.stringify(body), isBase64Encoded: false, queryStringParameters: query
  };
}
async function call(e: any) {
  const res = (await handler(e)) as APIGatewayProxyStructuredResultV2;
  return { status: res.statusCode, body: JSON.parse(String(res.body)) };
}
const request = {
  setup: { mode: 'executive', scope: 'workload', clouds: ['aws'], aiUse: 'none' },
  answers: { 'REL-01-Q1': { value: 'o2' }, 'REL-04-Q1': { value: 'o3', evidence: 'document', document: 'DR test report, Oct 2026' } }
};

describe('evaluate-well-architected-iq', () => {
  it('scores a valid assessment, dated today on the server', async () => {
    const r = await call(event({ ...request, assessedOn: '1999-01-01' }));
    expect(r.status).toBe(200);
    expect(r.body.data.assessedOn).toBe(new Date().toISOString().slice(0, 10));
    expect(r.body.data.pillars.find((p: any) => p.id === 'REL').assessed).toBe(true);
    expect(JSON.stringify(r.body.data)).toContain('DR test report');
  });

  it('returns the client view without document references once every asked question is answered', async () => {
    const all = Object.fromEntries(questionPlan(request.setup as any).questions.map(q => [q.id, { value: 'unknown' }]));
    const r = await call(event({ ...request, answers: { ...all, ...request.answers } }, { view: 'client' }));
    expect(r.status).toBe(200);
    expect(r.body.data.view).toBe('client');
    expect(JSON.stringify(r.body.data)).not.toContain('DR test report');
  });

  it('refuses the client view while asked questions are blank (calibration K2)', async () => {
    const r = await call(event(request, { view: 'client' }));
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('complete_before_issue');
    expect(r.body.details[0]).toMatch(/not answered/);
  });

  it('rejects invalid JSON and contract errors with details', async () => {
    expect((await call(event(null, undefined, '{oops'))).status).toBe(400);
    const r = await call(event({ ...request, answers: { 'REL-01-Q1': { value: 'o1', evidence: 'automated' } } }));
    expect(r.status).toBe(400);
    expect(r.body.details.join(' ')).toMatch(/automated evidence/);
  });

  it('rejects an oversized payload with 413', async () => {
    const r = await call(event({ ...request, padding: 'x'.repeat(300_000) }));
    expect(r.status).toBe(413);
  });

  // W6a: a bundle from LTM's live connector is scored only with a signature that verifies against the connector's key.
  describe('connector bundles', () => {
    const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const ARN = 'arn:aws:kms:ap-south-1:000000000000:key/k1';
    const signed = () => {
      const b: any = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'packages', 'engine-core', 'test', 'fixtures', 'waiq-collector', 'bundle-poor.json'), 'utf8'));
      delete b.log;
      b.collectedBy = 'connector';
      b.digest = bundleDigest(b);
      const scanId = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
      b.signature = { format: 'waiq-connector-signature', version: 1, scanId, keyId: ARN, algorithm: 'ECDSA_SHA_256',
        value: sign('sha256', Buffer.from(connectorSigningInput(scanId, b.digest)), pair.privateKey).toString('base64') };
      return b;
    };
    const scan = { ...request, setup: { ...request.setup, clouds: ['aws'] } };
    afterEach(() => { delete process.env.WAIQ_SIGNING_KEY_ARN; setPublicKeyReader(null); });
    it('scores it when the signature verifies, and shows who collected it', async () => {
      process.env.WAIQ_SIGNING_KEY_ARN = ARN;
      setPublicKeyReader(async keyId => ({ keyId, spki: new Uint8Array(pair.publicKey.export({ format: 'der', type: 'spki' })), keySpec: 'ECC_NIST_P256', keyUsage: 'SIGN_VERIFY', signingAlgorithms: ['ECDSA_SHA_256'] }));
      const r = await call(event({ ...scan, bundles: [signed()] }));
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body.data.cloudData.bundles[0]).toMatchObject({ collectedBy: 'connector', scanId: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0' });
    });
    it('refuses it with live scans off, and answers 503 when the key cannot be read', async () => {
      const off = await call(event({ ...scan, bundles: [signed()] }));
      expect(off.status).toBe(400);
      expect(off.body.details.join(' ')).toMatch(/live scans are not switched on/);
      process.env.WAIQ_SIGNING_KEY_ARN = ARN;
      setPublicKeyReader(async () => { throw new Error('throttled'); });
      const down = await call(event({ ...scan, bundles: [signed()] }));
      expect(down.status).toBe(503);
      expect(down.body.error).toBe('signature_check_unavailable');
    });
  });

  it('refuses callers without access to the accelerator', async () => {
    granted = ['sovereign-iq'];
    try { expect((await call(event(request))).status).toBe(403); } finally { granted = ['well-architected-iq']; }
  });
});
