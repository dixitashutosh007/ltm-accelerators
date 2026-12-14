/**
 * Sales Preview condition 3 (owner decision, 14 Dec 2026): Cost IQ client documents (the client edition PDF, the CIO brief
 * and the client backlog CSV) wait for counsel review. The report service refuses them unless COST_IQ_CLIENT_EDITIONS is
 * exactly "enabled"; consultant editions are unchanged, and so are the access checks that run before this one.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { createRequire } from 'node:module';
import { createHandler } from './handler';
import { memoryStore, type CostIqAssessmentStore } from '../manage-cost-assessment/store';
import { withCompletionCalculation } from '../manage-cost-assessment/spec-support';
import { setPermissionSource, setDomainStore } from '../_shared/access';
import { CLIENT_EDITION_REFUSAL } from '../_shared/cost-iq-client-editions';

const require = createRequire(import.meta.url);
const engine = require('../../../packages/engine-core/src/accelerators/cost-iq/evaluate.cjs');
const ME = 'consultant@example.com';
const OTHER = 'other.consultant@example.com';
const NOW = new Date('2026-12-14T10:00:00Z');
setPermissionSource(async () => ({ take: ['cost-iq'] }));
setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) });

const claimsOf = (email: string, groups: string | string[] | null) => ({ email, sub: `s-${email}`, ...(groups === null ? {} : { 'cognito:groups': groups }) });
const CONSULTANT = claimsOf(ME, '[Consultant]');
const event = (query: Record<string, string>, claims: Record<string, unknown> = CONSULTANT, headers: Record<string, string> = {}): any => ({
  rawPath: '/api/cost-iq/report', headers, queryStringParameters: query,
  requestContext: { requestId: 'r1', http: { method: 'GET' }, authorizer: { jwt: { claims } } }
});
let store: CostIqAssessmentStore;
let handler: ReturnType<typeof createHandler>;
const call = async (e: any) => (await handler(e)) as APIGatewayProxyStructuredResultV2;
const body = (r: APIGatewayProxyStructuredResultV2) => JSON.parse(String(r.body));

async function seed(over: Record<string, unknown> = {}) {
  const answers = { 'CORE-01': ['PUBLIC_CLOUD', 'ON_PREM'], 'CORE-16': 'TRUE', 'ADP-61': 'THEMES_ONLY', 'ADP-42': 'UNKNOWN' };
  const selectedAreas = ['Infrastructure', 'Applications'];
  await store.create(withCompletionCalculation({
    assessmentId: 'CIQ-1', acceleratorId: 'cost-iq', releaseId: 'r', methodologyVersion: '7.0.0', status: 'completed', respondentEmail: ME,
    clientName: 'Example Bank', clientCurrency: 'GBP', selectedAreasJson: JSON.stringify(selectedAreas), answersJson: JSON.stringify(answers),
    resultJson: JSON.stringify(await engine.evaluateCostIq({ answers, scope: { selectedAreas } })), startedAt: '2026-12-13T09:00:00Z', updatedAt: '2026-12-13T10:00:00Z', completedAt: '2026-12-13T10:00:00Z', ...over
  } as any));
}

/** The three client documents, as the page asks for them. */
const CLIENT_REQUESTS: Array<[string, Record<string, string>]> = [
  ['client edition PDF', { format: 'pdf', view: 'client' }],
  ['CIO brief', { format: 'brief', view: 'client' }],
  ['CIO brief asked for as the consultant view (the brief is always a client document)', { format: 'brief', view: 'consultant' }],
  ['client backlog CSV', { format: 'csv', view: 'client' }]
];

const expectHeld = (r: APIGatewayProxyStructuredResultV2, what: string) => {
  expect(r.statusCode, what).toBe(403);
  expect(body(r), what).toMatchObject({ ok: false, error: 'client_edition_pending_counsel_review', message: CLIENT_EDITION_REFUSAL.message });
  expect(String(r.headers?.['Content-Type'] ?? ''), what).not.toMatch(/pdf|csv/);
};

beforeEach(() => {
  delete process.env.COST_IQ_CLIENT_EDITIONS;
  process.env.COST_IQ_RELEASE_ENVIRONMENT = 'development';
  store = memoryStore(); handler = createHandler(store, () => NOW);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { delete process.env.COST_IQ_CLIENT_EDITIONS; delete process.env.COST_IQ_RELEASE_ENVIRONMENT; vi.restoreAllMocks(); });

describe('client editions are off by default', () => {
  it.each(CLIENT_REQUESTS)('refuses the %s to its own consultant, by a direct API call', async (what, q) => {
    await seed();
    expectHeld(await call(event({ assessmentId: 'CIQ-1', ...q })), what);
  });

  it('serves the consultant edition PDF and CSV, and the consultant edition by default', async () => {
    await seed();
    const pdf = await call(event({ assessmentId: 'CIQ-1', format: 'pdf', view: 'consultant' }));
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers!['Content-Type']).toBe('application/pdf');
    expect(String(pdf.headers!['X-Report-Checks'])).toMatch(/^pass /);
    expect(String(pdf.headers!['Content-Disposition'])).not.toContain('-client');
    const csv = await call(event({ assessmentId: 'CIQ-1', format: 'csv', view: 'consultant' }));
    expect(csv.statusCode).toBe(200);
    expect(String(csv.body)).toContain('Finding ID');
    // No view: a consultant gets the consultant edition, as before.
    const byDefault = await call(event({ assessmentId: 'CIQ-1' }));
    expect(byDefault.statusCode).toBe(200);
    expect(String(byDefault.headers!['Content-Disposition'])).not.toContain('-client');
  });

  it.each([undefined, '', 'disabled', 'true', '1', 'on', 'yes', 'enable', 'enabled-after-review', 'not enabled'])('stays off when the setting is %j', async value => {
    await seed();
    if (value !== undefined) process.env.COST_IQ_CLIENT_EDITIONS = value;
    for (const [what, q] of CLIENT_REQUESTS) expectHeld(await call(event({ assessmentId: 'CIQ-1', ...q })), what);
  });

  it('cannot be opened from the request: query flags, headers and claimed attributes are ignored', async () => {
    await seed();
    const claims = { ...CONSULTANT, 'custom:clientEditions': 'enabled', COST_IQ_CLIENT_EDITIONS: 'enabled' };
    const headers = { 'x-cost-iq-client-editions': 'enabled', 'X-Counsel-Reviewed': 'true' };
    for (const [what, q] of CLIENT_REQUESTS) {
      expectHeld(await call(event({ assessmentId: 'CIQ-1', ...q, clientEditions: 'enabled', COST_IQ_CLIENT_EDITIONS: 'enabled', counselReviewed: 'true' }, claims, headers)), what);
    }
  });

  it('changes nothing on the assessment and logs the refusal without the caller\'s address', async () => {
    await seed();
    const before = JSON.stringify(await store.get('CIQ-1'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const [, q] of CLIENT_REQUESTS) await call(event({ assessmentId: 'CIQ-1', ...q }));
    expect(JSON.stringify(await store.get('CIQ-1'))).toBe(before);
    expect(warn).toHaveBeenCalledWith('[CostIqReport] client edition refused pending counsel review', expect.objectContaining({ assessmentId: 'CIQ-1' }));
    expect(JSON.stringify(warn.mock.calls)).not.toContain(ME);
  });
});

describe('client editions when the deployment enables them after counsel review', () => {
  it.each(['enabled', ' Enabled '])('issues all three client documents when the setting is %j', async value => {
    await seed();
    process.env.COST_IQ_CLIENT_EDITIONS = value;
    const pdf = await call(event({ assessmentId: 'CIQ-1', format: 'pdf', view: 'client' }));
    expect(pdf.statusCode).toBe(200);
    expect(String(pdf.headers!['Content-Disposition'])).toContain('-client.pdf');
    const brief = await call(event({ assessmentId: 'CIQ-1', format: 'brief' }));
    expect(brief.statusCode).toBe(200);
    expect(String(brief.headers!['Content-Disposition'])).toContain('cost-iq-brief-');
    const csv = await call(event({ assessmentId: 'CIQ-1', format: 'csv', view: 'client' }));
    expect(csv.statusCode).toBe(200);
    expect(String(csv.body)).not.toContain('Finding ID');
  });
});

describe('the access checks still come first (no change to role boundaries)', () => {
  it('a signed-in user in neither group is refused as before', async () => {
    await seed();
    for (const [, q] of CLIENT_REQUESTS) expect(body(await call(event({ assessmentId: 'CIQ-1', ...q }, claimsOf(ME, null))))).toMatchObject({ error: 'cost_iq_staff_required' });
  });

  it('another consultant gets 404 for an assessment that is not theirs, for client and consultant editions alike (L-1)', async () => {
    await seed();
    for (const q of [...CLIENT_REQUESTS.map(([, q]) => q), { format: 'pdf', view: 'consultant' }]) {
      const r = await call(event({ assessmentId: 'CIQ-1', ...q }, claimsOf(OTHER, '[Consultant]')));
      expect(r.statusCode).toBe(404);
      expect(body(r).error).toBe('assessment_not_found');
    }
  });

  it('an Admin-only user is refused another user\'s documents for the existing reason (D-4)', async () => {
    await seed();
    for (const [, q] of CLIENT_REQUESTS) expect(body(await call(event({ assessmentId: 'CIQ-1', ...q }, claimsOf(OTHER, '[Admin]'))))).toMatchObject({ error: 'report_access_denied' });
  });

  it('an Admin-only owner is still refused the consultant edition, and now the client edition too', async () => {
    await seed();
    const admin = claimsOf(ME, ['Admin']);
    expect(body(await call(event({ assessmentId: 'CIQ-1', view: 'consultant' }, admin)))).toMatchObject({ error: 'consultant_role_required' });
    expectHeld(await call(event({ assessmentId: 'CIQ-1' }, admin)), 'default (client) edition for an Admin-only owner');
  });

  it('an Admin + Consultant gets the consultant edition of another user\'s assessment, and no client edition', async () => {
    await seed();
    const both = claimsOf(OTHER, '[Admin Consultant]');
    expect((await call(event({ assessmentId: 'CIQ-1', format: 'pdf', view: 'consultant' }, both))).statusCode).toBe(200);
    for (const [what, q] of CLIENT_REQUESTS) expectHeld(await call(event({ assessmentId: 'CIQ-1', ...q }, both)), what);
  });

  it('a deleted assessment still answers 410, and a missing one 404', async () => {
    await seed({ deletedAt: '2026-12-13T11:00:00Z' });
    for (const [, q] of CLIENT_REQUESTS) expect((await call(event({ assessmentId: 'CIQ-1', ...q }))).statusCode).toBe(410);
    expect((await call(event({ assessmentId: 'CIQ-404', format: 'pdf', view: 'client' }))).statusCode).toBe(404);
  });

  it('an unfinished assessment: client documents are held, the consultant edition still answers 409', async () => {
    await seed({ status: 'in_progress', completedAt: null });
    expectHeld(await call(event({ assessmentId: 'CIQ-1', format: 'pdf', view: 'client' })), 'client PDF');
    expect(body(await call(event({ assessmentId: 'CIQ-1', format: 'pdf', view: 'consultant' })))).toMatchObject({ error: 'assessment_not_completed' });
  });
});
