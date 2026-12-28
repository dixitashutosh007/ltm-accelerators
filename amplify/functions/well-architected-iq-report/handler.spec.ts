/** POST /api/well-architected-iq/report (W4b): PDF and CSV, both editions, the client-edition gate, input checks and access. */
import { describe, it, expect } from 'vitest';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { handler } from './handler';
import { setPublicKeyReader } from '../_shared/waiq-connector-keys';
import { setPermissionSource, setDomainStore } from '../_shared/access';
import { questionPlan } from '../../../packages/engine-core/src/accelerators/well-architected-iq';

let granted = ['well-architected-iq'];
setPermissionSource(async () => ({ take: granted }));
setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) });

function event(body: unknown, query?: Record<string, string>, raw?: string, method = 'POST'): any {
  return {
    rawPath: '/api/well-architected-iq/report',
    requestContext: { requestId: 'req-1', http: { method }, authorizer: { jwt: { claims: { email: 'consultant@example.com', sub: 'sub-1' } } } },
    headers: {}, body: raw ?? JSON.stringify(body), isBase64Encoded: false, queryStringParameters: query
  };
}
const call = async (e: any) => (await handler(e)) as APIGatewayProxyStructuredResultV2;
const json = (r: APIGatewayProxyStructuredResultV2) => JSON.parse(String(r.body));

const setup = { mode: 'executive', scope: 'workload', clouds: ['aws', 'azure'], aiUse: 'none' };
const partial = { setup, answers: { 'REL-01-Q1': { value: 'o2' }, 'REL-04-Q1': { value: 'o3', evidence: 'document', document: 'DR test report, Oct 2026' } }, report: { client: 'Example Client' } };
const all = Object.fromEntries(questionPlan(setup as any).questions.map(q => [q.id, { value: 'o1' }]));
const complete = { ...partial, answers: { ...all, ...partial.answers } };
/** A client-edition request before release: the internal pilot, with the named preparer and reviewer (W4c re-check M3). */
const pilotReport = { client: 'Example Client', pilot: true, preparedBy: 'A. Consultant', reviewedBy: 'B. Reviewer, Cloud practice' };

describe('well-architected-iq-report', () => {
  it('returns the consultant PDF, with the report checks passed', async () => {
    const r = await call(event(partial));
    expect(r.statusCode).toBe(200);
    expect(r.headers!['Content-Type']).toBe('application/pdf');
    expect(String(r.headers!['Content-Disposition'])).toMatch(/well-architected-iq-report-example-client-\d{4}-\d{2}-\d{2}\.pdf/);
    expect(String(r.headers!['X-Report-Checks'])).toMatch(/^pass /);
    expect(Buffer.from(String(r.body), 'base64').subarray(0, 5).toString()).toBe('%PDF-');
  }, 60_000);

  it('refuses the client edition until it is released, and gives a marked internal pilot when asked (J9)', async () => {
    const r = await call(event(complete, { view: 'client' }));
    expect(r.statusCode).toBe(409);
    expect(json(r).error).toBe('not_released');
    expect(json(r).details.join(' ')).toMatch(/Counsel has not yet approved/);
    // The client edition names its preparer and reviewer, even as a pilot (M3).
    const unnamed = await call(event({ ...complete, report: { client: 'Example Client', pilot: true } }, { view: 'client' }));
    expect(unnamed.statusCode).toBe(409);
    expect(json(unnamed).error).toBe('names_required');
    const p = await call(event({ ...complete, report: pilotReport }, { view: 'client' }));
    expect(p.statusCode).toBe(200);
    expect(String(p.headers!['Content-Disposition'])).toMatch(/-client-internal-pilot\.pdf/);
    expect(String(p.headers!['X-Report-Checks'])).toMatch(/^pass /);
  }, 60_000);

  it('refuses the client edition while asked questions are blank', async () => {
    const r = await call(event(partial, { view: 'client' }));
    expect(r.statusCode).toBe(409);
    expect(json(r).error).toBe('complete_before_issue');
    const csv = await call(event(partial, { view: 'client', format: 'csv' }));
    expect(csv.statusCode).toBe(409);
  });

  it('returns the backlog CSV; the client file has no cloud-data column', async () => {
    const r = await call(event(complete, { format: 'csv' }));
    expect(r.statusCode).toBe(200);
    expect(r.headers!['Content-Type']).toMatch(/text\/csv/);
    expect(String(r.body).split('\r\n')[0]).toContain('LTM planning estimates; not a compliance verdict; confidential.');
    expect(String(r.body).split('\r\n')[1]).toContain('Cloud data');
    expect(String(r.headers!['X-Report-Checks'])).toMatch(/^pass /);
    expect((await call(event(complete, { format: 'csv', view: 'client' }))).statusCode).toBe(409);
    const c = await call(event({ ...complete, report: pilotReport }, { format: 'csv', view: 'client' }));
    expect(c.statusCode).toBe(200);
    expect(String(c.headers!['Content-Disposition'])).toMatch(/-client-internal-pilot\.csv/);
    expect(String(c.body).split('\r\n')[0]).toContain('Internal pilot – not for issue. LTM planning estimates; not a compliance verdict; confidential.');
    expect(String(c.body).split('\r\n')[1]).not.toContain('Cloud data');
    expect(String(c.body)).not.toContain('DR test report');
    expect(String(c.body)).not.toMatch(/\b(?:OPS|SEC|REL|PERF|COST|SUS|AUTO|AIR)-\d{2}\b/);
  });

  it('returns the statement of work draft to the consultant only', async () => {
    const r = await call(event(complete, { format: 'sow' }));
    expect(r.statusCode).toBe(200);
    expect(String(r.headers!['Content-Disposition'])).toMatch(/well-architected-iq-sow-draft-example-client/);
    expect((await call(event(complete, { format: 'sow', view: 'client' }))).statusCode).toBe(400);
  }, 60_000);

  it('requires a client name and checks the logo', async () => {
    expect((await call(event({ ...partial, report: {} }))).statusCode).toBe(400);
    expect((await call(event({ ...partial, report: { client: 'x'.repeat(201) } }))).statusCode).toBe(400);
    expect((await call(event({ ...partial, report: { client: 'A', reviewedBy: 'x'.repeat(121) } }))).statusCode).toBe(400);
    expect((await call(event({ ...partial, report: { client: 'A', clientLogo: 'data:image/svg+xml;base64,PHN2Zz4=' } }))).statusCode).toBe(400);
  });

  it('rejects bad input', async () => {
    expect((await call(event(null, undefined, '{oops'))).statusCode).toBe(400);
    expect((await call(event(partial, { format: 'docx' }))).statusCode).toBe(400);
    expect((await call(event({ ...partial, answers: { 'REL-01-Q1': { value: 'o1', evidence: 'automated' } } }))).statusCode).toBe(400);
    expect((await call(event({ ...partial, padding: 'x'.repeat(500_000) }))).statusCode).toBe(413);
    expect((await call(event(partial, undefined, undefined, 'GET'))).statusCode).toBe(405);
  });

  it('refuses callers without access to the accelerator', async () => {
    granted = ['sovereign-iq'];
    try { expect((await call(event(partial))).statusCode).toBe(403); } finally { granted = ['well-architected-iq']; }
  });
});

describe('well-architected-iq-report: connector bundles (W6a)', () => {
  it('answers 503 when the connector key cannot be read, rather than refuse the bundle', async () => {
    process.env.WAIQ_SIGNING_KEY_ARN = 'arn:aws:kms:ap-south-1:000000000000:key/k1';
    setPublicKeyReader(async () => { throw new Error('throttled'); });
    try {
      const r = await call(event({ ...partial, setup: { ...setup, clouds: ['aws'] }, bundles: [{ collectedBy: 'connector' }] }));
      expect(r.statusCode).toBe(503);
      expect(json(r).error).toBe('signature_check_unavailable');
    } finally { delete process.env.WAIQ_SIGNING_KEY_ARN; setPublicKeyReader(null); }
  });
});
