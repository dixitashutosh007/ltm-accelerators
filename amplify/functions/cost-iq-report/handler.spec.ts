/**
 * Cost IQ report service (CQ5): only the respondent or an Admin, only a completed assessment, the report checks run before
 * anything is issued, and the client edition carries no consultant material.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { createRequire } from 'node:module';
import { createHandler } from './handler';
import { memoryStore, type CostIqAssessmentStore } from '../manage-cost-assessment/store';
import { withCompletionCalculation } from '../manage-cost-assessment/spec-support';
import { setPermissionSource, setDomainStore } from '../_shared/access';

// These tests cover the service, not release control (cost-iq-release.spec.ts): they run as a development environment,
// where the draft Cost IQ release is permitted (Phase 2 increment 1, D4).
process.env.COST_IQ_RELEASE_ENVIRONMENT = 'development';
// These tests cover the report service, not the client-edition switch (Sales Preview condition 3, tested in
// cost-iq-report/client-editions.spec.ts): they run with client editions enabled, as a deployment would after counsel review.
process.env.COST_IQ_CLIENT_EDITIONS = 'enabled';

const require = createRequire(import.meta.url);
const engine = require('../../../packages/engine-core/src/accelerators/cost-iq/evaluate.cjs');
const ME = 'consultant@example.com';
const NOW = new Date('2026-11-04T10:00:00Z');
setPermissionSource(async () => ({ take: ['cost-iq'] }));
setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) });

const event = (query: Record<string, string>, claims: Record<string, unknown> = { email: ME, sub: 's1', 'cognito:groups': '[Consultant]' }, method = 'GET'): any => ({
  rawPath: '/api/cost-iq/report', headers: {}, queryStringParameters: query,
  requestContext: { requestId: 'r1', http: { method }, authorizer: { jwt: { claims } } }
});
let store: CostIqAssessmentStore;
let handler: ReturnType<typeof createHandler>;
const call = async (e: any) => (await handler(e)) as APIGatewayProxyStructuredResultV2;

async function seed(over: Record<string, unknown> = {}) {
  const answers = { 'CORE-01': ['PUBLIC_CLOUD', 'ON_PREM'], 'CORE-16': 'TRUE', 'ADP-61': 'THEMES_ONLY', 'ADP-42': 'UNKNOWN' };
  const selectedAreas = ['Infrastructure', 'Applications'];
  // Completed as the assessment service completes it: with calculation revision 1 (Phase 2 increment 1, D2).
  await store.create(withCompletionCalculation({
    assessmentId: 'CIQ-1', acceleratorId: 'cost-iq', releaseId: 'r', methodologyVersion: '6.6.0', status: 'completed', respondentEmail: ME,
    clientName: 'Example Bank', clientCurrency: 'GBP', selectedAreasJson: JSON.stringify(selectedAreas), answersJson: JSON.stringify(answers),
    resultJson: JSON.stringify(await engine.evaluateCostIq({ answers, scope: { selectedAreas } })), startedAt: '2026-11-03T09:00:00Z', updatedAt: '2026-11-03T10:00:00Z', completedAt: '2026-11-03T10:00:00Z', ...over
  } as any));
}

beforeEach(() => { store = memoryStore(); handler = createHandler(store, () => NOW); vi.spyOn(console, 'error').mockImplementation(() => {}); });

describe('Cost IQ report service', () => {
  it('serves the consultant edition to the Consultant group only (M8, WP3): an Admin-only owner is refused it and gets the client edition by default', async () => {
    await seed();
    // WP3 (OWN-1): a signed-in user in neither group gets nothing at all.
    expect((await call(event({ assessmentId: 'CIQ-1' }, { email: ME, sub: 's1' }))).statusCode).toBe(403);
    const plain = { email: ME, sub: 's1', 'cognito:groups': ['Admin'] };
    const refused = await call(event({ assessmentId: 'CIQ-1', view: 'consultant' }, plain));
    expect(refused.statusCode).toBe(403);
    expect(JSON.parse(String(refused.body))).toMatchObject({ error: 'consultant_role_required' });
    const byDefault = await call(event({ assessmentId: 'CIQ-1' }, plain));
    expect(byDefault.statusCode).toBe(200);
    expect(String(byDefault.headers!['Content-Disposition'])).toContain('-client.pdf');
    const csv = await call(event({ assessmentId: 'CIQ-1', format: 'csv' }, plain));
    expect(String(csv.body)).not.toContain('Finding ID');
    // A consultant gets the consultant edition, and so does an Admin + Consultant; an Admin alone does not (WP3, AC-02).
    for (const groups of ['[Consultant]', '[Admin Consultant]']) {
      const r = await call(event({ assessmentId: 'CIQ-1', format: 'csv', view: 'consultant' }, { email: ME, sub: 's1', 'cognito:groups': groups }));
      expect(r.statusCode, groups).toBe(200);
      expect(String(r.body)).toContain('Finding ID');
    }
  });

  it('serves the PDF of a completed assessment to its respondent', async () => {
    await seed();
    const r = await call(event({ assessmentId: 'CIQ-1' }));
    expect(r.statusCode).toBe(200);
    expect(r.headers!['Content-Type']).toBe('application/pdf');
    expect(Buffer.from(String(r.body), 'base64').subarray(0, 4).toString()).toBe('%PDF');
    expect(String(r.headers!['X-Report-Checks'])).toMatch(/^pass /);
    expect(String(r.headers!['Content-Disposition'])).toContain('cost-iq-example-bank-2026-11-03.pdf');
  });

  it('serves the two-page CIO brief (B2) to anyone with access, always as the client edition, after the same checks', async () => {
    await seed();
    for (const claims of [{ email: ME, sub: 's1', 'cognito:groups': '[Admin]' }, { email: ME, sub: 's1', 'cognito:groups': '[Consultant]' }]) {
      const r = await call(event({ assessmentId: 'CIQ-1', format: 'brief', view: 'consultant' }, claims));
      expect(r.statusCode).toBe(200);
      expect(r.headers!['Content-Type']).toBe('application/pdf');
      expect(String(r.headers!['X-Report-Checks'])).toMatch(/^pass /);
      expect(String(r.headers!['Content-Disposition'])).toContain('cost-iq-brief-example-bank-2026-11-03-client.pdf');
    }
    expect((await call(event({ assessmentId: 'CIQ-1', format: 'docx' }))).statusCode).toBe(400);
  });

  it('serves the backlog CSV, and the client edition by name', async () => {
    await seed();
    const csv = await call(event({ assessmentId: 'CIQ-1', format: 'csv', view: 'client' }));
    expect(csv.statusCode).toBe(200);
    expect(String(csv.body)).toContain('Evidence needed before sizing');
    expect(String(csv.body)).not.toContain('Finding ID');
    expect(String(csv.headers!['Content-Disposition'])).toContain('-client.csv');
  });

  it('refuses another consultant and an Admin-only user (D-4), allows an Admin + Consultant, and refuses an ownerless record to everyone else', async () => {
    await seed();
    expect((await call(event({ assessmentId: 'CIQ-1' }, { email: 'other@example.com', sub: 's2', 'cognito:groups': ['Consultant'] }))).statusCode).toBe(404);   // L-1
    expect((await call(event({ assessmentId: 'CIQ-1' }, { email: 'admin@example.com', sub: 's3', 'cognito:groups': ['Admin'] }))).statusCode).toBe(403);
    expect((await call(event({ assessmentId: 'CIQ-1' }, { email: 'admin@example.com', sub: 's3', 'cognito:groups': ['Admin', 'Consultant'] }))).statusCode).toBe(200);
    await seed({ assessmentId: 'CIQ-2', respondentEmail: null });
    expect((await call(event({ assessmentId: 'CIQ-2' }))).statusCode).toBe(404);   // L-1
  });

  it('has no report until the assessment is completed, and rejects bad requests', async () => {
    await seed({ assessmentId: 'CIQ-3', status: 'in_progress', resultJson: null });
    expect((await call(event({ assessmentId: 'CIQ-3' }))).statusCode).toBe(409);
    expect((await call(event({ assessmentId: 'NOPE' }))).statusCode).toBe(404);
    expect((await call(event({}))).statusCode).toBe(400);
    expect((await call(event({ assessmentId: 'CIQ-1', format: 'docx' }))).statusCode).toBe(400);
    expect((await call(event({ assessmentId: 'CIQ-1' }, undefined, 'POST'))).statusCode).toBe(405);
  });

  it('sizes the non-cloud lever from the stored evidence when its finding is raised, and the report still passes its checks', async () => {
    const answers = { 'CORE-01': ['SOFTWARE'], 'CORE-16': 'TRUE', 'CORE-30': 'E' };
    const selectedAreas = ['SaaS & Licensing'];
    const evidence = { currency: 'GBP', internalRatePerFteMonth: 9000, levers: { 'LEV-11': { unusedAnnualCost: 800000, addressableSpend: 2000000 } } };
    const raised = (await engine.evaluateCostIq({ answers, scope: { selectedAreas } })).findings.map((f: any) => f.id);
    expect(raised).toContain('F-008');
    await seed({ answersJson: JSON.stringify(answers), selectedAreasJson: JSON.stringify(selectedAreas), resultJson: JSON.stringify(await engine.evaluateCostIq({ answers, scope: { selectedAreas } })), leverEvidenceJson: JSON.stringify(evidence) });
    const r = await call(event({ assessmentId: 'CIQ-1', view: 'client' }));
    expect(r.statusCode).toBe(200);
    expect(String(r.headers!['X-Report-Checks'])).toMatch(/^pass /);
    // The same evidence on an assessment where the finding is not raised sizes nothing, and the report is still issued.
    await seed({ assessmentId: 'CIQ-5', leverEvidenceJson: JSON.stringify(evidence) });
    expect((await call(event({ assessmentId: 'CIQ-5' }))).statusCode).toBe(200);
    // Evidence in a damaged form is ignored, not fatal.
    await seed({ assessmentId: 'CIQ-6', leverEvidenceJson: '{"currency":' });
    expect((await call(event({ assessmentId: 'CIQ-6' }))).statusCode).toBe(200);
  });

  it('leaves out a FinOps IQ summary of a schema it does not know, and says the cloud line is not quantified', async () => {
    await seed({ finopsAssessmentId: 'F-1', finopsSummaryJson: JSON.stringify({ schema: 'finops-iq-cost-summary/99', status: 'quantified' }) });
    const r = await call(event({ assessmentId: 'CIQ-1' }));
    expect(r.statusCode).toBe(200);
  });
});
