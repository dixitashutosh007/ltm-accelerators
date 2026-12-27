/** POST /api/evaluate/well-architected-iq (W2): access, contract errors, server date, client view and size limit. */
import { describe, it, expect } from 'vitest';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { handler } from './handler';
import { setPermissionSource, setDomainStore } from '../_shared/access';
import { questionPlan } from '../../../packages/engine-core/src/accelerators/well-architected-iq';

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

  it('refuses callers without access to the accelerator', async () => {
    granted = ['sovereign-iq'];
    try { expect((await call(event(request))).status).toBe(403); } finally { granted = ['well-architected-iq']; }
  });
});
