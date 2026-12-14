/**
 * WP2 B-3 Part 1 (engine 10.9.0): consultant confirmation of an exact spend outside its band, or in a currency the band
 * cannot be compared with, enforced by the assessment service on every path that completes an assessment or makes a new
 * calculation revision. Every request here goes straight to the service, as a client that skips the page would send it.
 *
 * The fixture is a GBP assessment in band 25M_50M, shown to the client as "GBP 19M to 37M": an exact spend of GBP 40M is
 * outside it, GBP 30M inside.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHandler as manage, REDACTED_REASON } from './manage-cost-assessment/handler';
import { createHandler as narrative } from './cost-iq-narrative/handler';
import { memoryStore, type CostIqAssessmentRecord, type CostIqAssessmentStore } from './manage-cost-assessment/store';
import { memoryStore as finopsMemoryStore } from './manage-finops-assessment/store';
import { memoryAuditStore, type CostIqAuditEvent } from './manage-cost-assessment/audit';
import { withCompletionCalculation } from './manage-cost-assessment/spec-support';
import { setPermissionSource, setDomainStore } from './_shared/access';
import { setActivityStore } from './_shared/activity-recorder.mjs';
import { TIER_C_MARKERS } from './_shared/cost-iq-access';
import { readCalculations } from '../../packages/engine-core/src/accelerators/cost-iq/calculation';
import { evaluateFinOpsIqV3 } from '../../packages/engine-core/src/accelerators/finops-iq/v3/evaluate';

process.env.COST_IQ_RELEASE_ENVIRONMENT = 'development';
const require = createRequire(import.meta.url);
const engine = require('../../packages/engine-core/src/accelerators/cost-iq/evaluate.cjs');
setPermissionSource(async () => ({ take: ['cost-iq', 'finops-iq'], accelerators: { 'cost-iq': { take: true, full: true } } }));
setDomainStore({ check: async () => ({ allowed: true, reason: 'baseline_domain' }) });

const C = { email: 'c@example.com', sub: 'sub-c', 'cognito:groups': ['Consultant'] };
const C2 = { email: 'c2@example.com', sub: 'sub-c2', 'cognito:groups': ['Consultant'] };
const A = { email: 'a@example.com', sub: 'sub-a', 'cognito:groups': ['Admin'] };
const AC = { email: 'ac@example.com', sub: 'sub-ac', 'cognito:groups': ['Admin', 'Consultant'] };
const NOBODY = { email: 'n@example.com', sub: 'sub-n', 'cognito:groups': [] };
const NOW = new Date('2026-12-14T10:00:00Z');
const REASON = 'Client finance confirmed the figure from the FY26 ledger; the band was chosen from last year.';
const OUT = 40_000_000, IN = 30_000_000;
const BASE = {
  'CORE-01': ['ON_PREM', 'NETWORK', 'WORKFORCE', 'EXTERNAL'], 'CTX-01': 'GBP', 'CORE-04': '25M_50M', 'CORE-05': ['INFRA', 'NETWORK', 'PEOPLE', 'EXTERNAL', 'APPS'],
  'ADP-75': 'UNMANAGED', 'ADP-37': 60, 'CORE-33': 'E', 'ADP-11': 1, 'CORE-35': 'MISMATCH', 'ADP-80': 'NOT_MEASURED',
  'BASE:SHARE:INFRA': 30, 'BASE:SHARE:NETWORK': 10, 'BASE:SHARE:PEOPLE': 35, 'BASE:SHARE:EXTERNAL': 15, 'BASE:SHARE:APPS': 10, 'EV:ADP-75': 'VALIDATED'
};
const withSpend = (spend: number | undefined, extra: Record<string, unknown> = {}) => ({ ...BASE, ...(spend === undefined ? {} : { 'BASE:SPEND': spend }), ...extra });
const AREAS = ['Infrastructure', 'Applications', 'Network', 'Workforce'];
const LEVERS = { currency: 'GBP', internalRatePerFteMonth: 9000, levers: { 'LEV-11': { unusedAnnualCost: 800000, addressableSpend: 2000000 } } };
const ID = 'CIQ-b3-spend-0001';

function finopsResult() {
  const SCENARIOS: any[] = JSON.parse(readFileSync(join(__dirname, '../../docs/cio-readiness/finops-iq/design/reference-scenarios.json'), 'utf8')).scenarios;
  const CODE: Record<string, string> = { R: 'run', W: 'walk', C: 'crawl', N: 'not_yet', U: 'unknown' };
  const REPORTS = ['cost_by_owner', 'forecast', 'anomaly_alerts', 'unit_cost_trend', 'commitment_coverage'];
  const UN08: Record<string, any> = { run: REPORTS, walk: REPORTS.slice(0, 3), crawl: REPORTS.slice(0, 1), not_yet: [], unknown: 'unknown' };
  for (const sc of SCENARIOS) {
    const answers = Object.fromEntries(Object.entries<string>(sc.inputs.answers).map(([q, c]) => [q, q === 'UN-08' ? UN08[CODE[c]] : CODE[c]]));
    const r = evaluateFinOpsIqV3({ mode: sc.mode, facts: sc.inputs.facts, answers: answers as any, assessmentDate: '2026-10-14' });
    if (r.value.moneyShown && r.value.status === 'quantified') return r;
  }
  throw new Error('no reference scenario shows money');
}

let inner: CostIqAssessmentStore;
let store: CostIqAssessmentStore & { beforeUpdate?: () => Promise<void> };
let table: ReturnType<typeof memoryAuditStore>;
let M: (e: any) => Promise<any>, NA: (e: any) => Promise<any>;

beforeEach(async () => {
  inner = memoryStore();
  store = {
    get: id => inner.get(id), listByRespondent: e => inner.listByRespondent(e), listAll: () => inner.listAll(), create: r => inner.create(r),
    async update(r, o) { const hook = store.beforeUpdate; store.beforeUpdate = undefined; if (hook) await hook(); return inner.update(r, o); }
  };
  table = memoryAuditStore();
  setActivityStore({ recordAssessment: vi.fn(async () => {}), removeAssessment: vi.fn(async () => {}) } as any);
  for (const k of ['error', 'info', 'warn'] as const) vi.spyOn(console, k).mockImplementation(() => {});
  const finops = finopsMemoryStore() as any;
  await finops.create({ assessmentId: 'FIQ-0001-done', clientName: 'Example Bank', respondentEmail: C.email, status: 'completed', mode: 'workshop', engineVersion: 'x', requestJson: '{}', startedAt: '2026-10-14T00:00:00Z', completedAt: '2026-10-14T01:00:00Z', resultJson: JSON.stringify(finopsResult()) });
  M = manage(store, () => NOW, undefined, finops, table);
  NA = narrative(store, { enabled: () => true, start: async () => {}, now: () => NOW, audit: table });
});

const ev = (method: string, claims: any, opts: { body?: unknown; query?: Record<string, string> } = {}): any => ({
  rawPath: '/api/cost-iq/assessment', headers: {}, queryStringParameters: opts.query, body: opts.body === undefined ? undefined : JSON.stringify(opts.body), isBase64Encoded: false,
  requestContext: { requestId: 'b3', http: { method, path: '/api/cost-iq/assessment' }, authorizer: { jwt: { claims } } }
});
const call = async (h: (e: any) => Promise<any>, e: any) => {
  const r = (await h(e)) as APIGatewayProxyStructuredResultV2;
  return { status: r.statusCode ?? 0, body: JSON.parse(String(r.body)), raw: String(r.body) };
};
const post = (who: any, body: unknown) => call(M, ev('POST', who, { body }));
const get = (who: any, query: Record<string, string>) => call(M, ev('GET', who, { query }));
const snapshot = (answers: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  ({ assessmentId: ID, selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify(answers), clientName: 'Example Bank', clientCurrency: 'GBP', ...extra });
const save = (answers: Record<string, unknown>, extra: Record<string, unknown> = {}, who: any = C, more: Record<string, unknown> = {}) => post(who, { action: 'save', snapshot: snapshot(answers, extra), ...more });
const complete = (answers: Record<string, unknown>, extra: Record<string, unknown> = {}, more: Record<string, unknown> = {}) => post(C, { action: 'complete', snapshot: snapshot(answers, extra), ...more });
const confirm = (who: any = C, over: Record<string, unknown> = {}) => post(who, { action: 'confirm_spend', assessmentId: ID, amount: OUT, currency: 'GBP', reason: REASON, ...over });
const stored = () => inner.get(ID);
const events = (action?: string) => table.all().filter(e => e.assessmentId === ID && (!action || e.action === action));

async function seedDraft(spend = OUT, over: Partial<CostIqAssessmentRecord> = {}) {
  await inner.create({ assessmentId: ID, acceleratorId: 'cost-iq', releaseId: 'r', methodologyVersion: 'm', status: 'in_progress', respondentEmail: C.email, clientName: 'Example Bank', clientCurrency: 'GBP',
    selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify(withSpend(spend)), startedAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:30:00Z', ...over } as any);
}
/** A completed record as an assessment completed before 10.9.0 stored it: an exact spend outside its band, never confirmed. */
async function seedCompleted(over: Partial<CostIqAssessmentRecord> = {}, withCalculation = true) {
  const answers = withSpend(OUT);
  const resultJson = JSON.stringify(await engine.evaluateCostIq({ answers, scope: { selectedAreas: AREAS } }));
  const rec = { assessmentId: ID, acceleratorId: 'cost-iq', releaseId: 'r', methodologyVersion: 'm', status: 'completed', respondentEmail: C.email, clientName: 'Example Bank', clientCurrency: 'GBP',
    selectedAreasJson: JSON.stringify(AREAS), answersJson: JSON.stringify(answers), resultJson, startedAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T10:00:00Z', completedAt: '2026-12-01T10:00:00Z', ...over } as any;
  await inner.create(withCalculation ? withCompletionCalculation(rec) : rec);
}

describe('B-3: a draft is saved with a visible warning while a confirmation is outstanding', () => {
  it('an exact spend outside its band saves, with the warning and the outstanding check', async () => {
    const r = await save(withSpend(OUT));
    expect(r.status).toBe(200);
    expect(r.body.warnings).toEqual([expect.objectContaining({ code: 'spend_confirmation_required' })]);
    expect(r.body.data.spendCheck).toEqual({ status: 'out_of_band', needsConfirmation: true, confirmed: false, outstanding: true });
    expect((await stored())?.status).toBe('in_progress');
  });
  it('a spend in a currency the band cannot be compared with saves with the warning too (no conversion)', async () => {
    const r = await save(withSpend(IN, { 'CTX-01': 'AED' }), { clientCurrency: 'AED' });
    expect([r.status, r.body.data.spendCheck.status, r.body.warnings.length]).toEqual([200, 'currency_not_comparable', 1]);
  });
  it('a spend inside its band, on either edge, or with no exact spend has no warning', async () => {
    for (const spend of [IN, 19_000_000, 37_000_000, undefined]) {
      const r = await save(withSpend(spend));
      expect([r.status, r.body.warnings, r.body.data.spendCheck.outstanding], String(spend)).toEqual([200, [], false]);
    }
  });
  it('the warning is shown again when the record is read back', async () => {
    await save(withSpend(OUT));
    expect((await get(C, { assessmentId: ID })).body.data.spendCheck.outstanding).toBe(true);
  });
});

describe('B-3: completion is blocked until the spend is confirmed', () => {
  it('completing a new assessment with an unconfirmed out-of-band spend writes nothing', async () => {
    const r = await complete(withSpend(OUT));
    expect([r.status, r.body.error, r.body.spendCheck?.outstanding]).toEqual([409, 'spend_confirmation_required', true]);
    expect(await stored()).toBeNull();
    expect(events()).toEqual([]);
  });
  it('completing a saved draft without a confirmation leaves it as it was, with no audit event', async () => {
    await seedDraft();
    const before = JSON.stringify(await stored());
    const r = await complete(withSpend(OUT));
    expect([r.status, r.body.error]).toEqual([409, 'spend_confirmation_required']);
    expect(JSON.stringify(await stored())).toBe(before);
    expect(events()).toEqual([]);
  });
  it('a valid confirmation lets the assessment complete, with calculation revision 1', async () => {
    await seedDraft();
    expect((await confirm()).status).toBe(200);
    const r = await complete(withSpend(OUT));
    expect([r.status, r.body.data.status, r.body.data.calculation?.current, r.body.data.spendCheck]).toEqual([200, 'completed', 1, { status: 'out_of_band', needsConfirmation: true, confirmed: true, outstanding: false }]);
    expect(events('completed')).toHaveLength(1);
  });
  it('B-1 regression: a band with no exact spend (shares only) and an in-band spend complete without a confirmation', async () => {
    expect((await complete(withSpend(undefined))).status).toBe(200);
    inner = memoryStore(); M = manage(inner, () => NOW, undefined, finopsMemoryStore() as any, table);
    expect((await complete(withSpend(IN))).status).toBe(200);
  });
  it('a completion that changes the amount from the one confirmed is blocked', async () => {
    await seedDraft();
    await confirm();
    expect((await complete(withSpend(OUT + 1))).body.error).toBe('spend_confirmation_required');
    expect((await stored())?.status).toBe('in_progress');
  });
});

describe('B-3: confirm_spend checks the reason', () => {
  beforeEach(() => seedDraft());
  it('a missing, empty, whitespace-only, non-text or over-2,000-character reason is refused, and nothing is stored', async () => {
    const cases: [unknown, string][] = [[undefined, 'confirmation_reason_required'], ['', 'confirmation_reason_required'], ['   \n\t', 'confirmation_reason_required'], [42, 'confirmation_reason_required'], ['x'.repeat(2001), 'confirmation_reason_too_long']];
    for (const [reason, error] of cases) {
      const r = await confirm(C, { reason });
      expect([r.status, r.body.error], JSON.stringify(reason)?.slice(0, 20)).toEqual([400, error]);
    }
    expect((await stored())?.spendConfirmationJson ?? null).toBeNull();
    expect(events()).toEqual([]);
  });
  it('a reason of exactly 2,000 characters is accepted and stored whole', async () => {
    const r = await confirm(C, { reason: 'y'.repeat(2000) });
    expect(r.status).toBe(200);
    expect(JSON.parse((await stored())!.spendConfirmationJson!).reason).toBe('y'.repeat(2000));
  });
});

describe('B-3: only the owning consultant confirms (existing Consultant role, no new role)', () => {
  it('an Admin, another consultant, an Admin + Consultant on another\'s record and a caller with no group are refused', async () => {
    await seedDraft();
    expect([(await confirm(A)).status, (await confirm(A)).body.error]).toEqual([403, 'consultant_role_required']);
    // Another consultant cannot read the record, so it answers as one that does not exist (WP3, L-1).
    expect([(await confirm(C2)).status, (await confirm(C2)).body.error]).toEqual([404, 'assessment_not_found']);
    expect([(await confirm(AC)).status, (await confirm(AC)).body.error]).toEqual([403, 'assessment_access_denied']);
    expect((await confirm(NOBODY)).status).toBe(403);
    expect((await stored())?.spendConfirmationJson ?? null).toBeNull();
    expect(events()).toEqual([]);
  });
  it('an unknown record is 404, a deleted one 410, a legacy one without an owner 409', async () => {
    expect((await confirm(C, { assessmentId: 'CIQ-missing-0001' })).status).toBe(404);
    await seedDraft(OUT, { deletedAt: '2026-12-02T00:00:00Z', deletedBy: C.email, deletionReason: 'mistake' });
    expect((await confirm()).status).toBe(410);
    inner = memoryStore(); M = manage(inner, () => NOW, undefined, finopsMemoryStore() as any, table);
    await seedDraft(OUT, { respondentEmail: null } as any);
    expect([(await confirm(A)).status, (await confirm(C)).status]).toEqual([403, 404]);
  });
  it('there is nothing to confirm for a spend inside its band', async () => {
    await seedDraft(IN);
    const r = await confirm(C, { amount: IN });
    expect([r.status, r.body.error]).toEqual([409, 'spend_confirmation_not_required']);
  });
});

describe('B-3: the confirmation is the server\'s, never the client\'s', () => {
  it('the stored identity and time are the token\'s and the server\'s; body fields claiming otherwise are ignored', async () => {
    await seedDraft();
    const r = await confirm(C, { confirmedBy: 'boss@example.com', confirmedAt: '2020-01-01T00:00:00Z', confirmed: true, status: 'in_band', band: { id: 'GT1B' }, schema: 'x' });
    expect(r.status).toBe(200);
    expect(JSON.parse((await stored())!.spendConfirmationJson!)).toEqual({
      schema: 'cost-iq-spend-confirmation/1', amount: OUT, currency: 'GBP', band: { id: '25M_50M', currency: 'GBP', low: 19_000_000, high: 37_000_000 }, status: 'out_of_band',
      reason: REASON, confirmedBy: C.email, confirmedAt: NOW.toISOString()
    });
  });
  it('a confirmation forged in the snapshot, or a confirmed flag in the request, does not unblock completion', async () => {
    await seedDraft();
    const forged = JSON.stringify({ schema: 'cost-iq-spend-confirmation/1', amount: OUT, currency: 'GBP', band: { id: '25M_50M', currency: 'GBP', low: 19_000_000, high: 37_000_000 }, status: 'out_of_band', reason: 'forged', confirmedBy: C.email, confirmedAt: NOW.toISOString() });
    expect((await save(withSpend(OUT), { spendConfirmationJson: forged })).body.data.spendCheck.outstanding).toBe(true);
    expect((await stored())?.spendConfirmationJson ?? null).toBeNull();
    const r = await complete(withSpend(OUT), { spendConfirmationJson: forged, spendCheck: { confirmed: true } }, { confirmed: true, spendConfirmed: true, confirmedBy: C.email, confirmedAt: NOW.toISOString(), spendConfirmationJson: forged });
    expect([r.status, r.body.error]).toEqual([409, 'spend_confirmation_required']);
  });
  it('the amount and currency in the request are only a precondition: a stale or replayed figure is refused', async () => {
    await seedDraft();
    expect([(await confirm(C, { amount: IN })).status, (await confirm(C, { amount: IN })).body.error]).toEqual([409, 'spend_changed']);
    expect((await confirm(C, { currency: 'USD' })).body.error).toBe('spend_changed');
    expect((await confirm(C, { currency: null })).body.error).toBe('spend_changed');
    expect((await confirm(C, { amount: undefined })).status).toBe(400);
    expect((await confirm(C, { amount: '40000000' })).status).toBe(400);
    expect((await confirm(C, { currency: 7 })).status).toBe(400);
    // A confirmation made for the old figure, replayed after the spend changed, does not confirm the new one.
    await save(withSpend(OUT + 5_000_000));
    expect((await confirm()).body.error).toBe('spend_changed');
    expect((await stored())?.spendConfirmationJson ?? null).toBeNull();
  });
  it('a change made between reading the record and writing the confirmation is refused (409), not overwritten', async () => {
    await seedDraft();
    store.beforeUpdate = async () => { const r = (await inner.get(ID))!; await inner.update({ assessmentId: ID, clientName: 'Changed', updatedAt: '2026-12-14T09:59:00Z' }, { expectedUpdatedAt: r.updatedAt }); };
    const r = await confirm();
    expect([r.status, r.body.error]).toEqual([409, 'assessment_changed']);
    expect((await stored())?.spendConfirmationJson ?? null).toBeNull();
  });
});

describe('B-3: a change to what was confirmed invalidates the confirmation', () => {
  const cases: [string, Record<string, unknown>, Record<string, unknown>][] = [
    ['amount', withSpend(OUT + 1), {}],
    ['currency', withSpend(OUT, { 'CTX-01': 'AED' }), { clientCurrency: 'AED' }],
    ['band', withSpend(OUT, { 'CORE-04': '5M_25M' }), {}]
  ];
  for (const [what, answers, extra] of cases) {
    it(`a save that changes the ${what} clears it, audits that, and completion is blocked again`, async () => {
      await seedDraft();
      await confirm();
      const r = await save(answers, extra);
      expect([r.status, r.body.data.spendCheck.outstanding, r.body.warnings.length]).toEqual([200, true, 1]);
      expect((await stored())?.spendConfirmationJson).toBeNull();
      const cleared = events('spend_confirmation_cleared');
      expect(cleared).toHaveLength(1);
      expect(cleared[0]).toMatchObject({ actorEmail: C.email, at: NOW.toISOString() });
      expect(JSON.parse(cleared[0].beforeJson!)).toMatchObject({ amount: OUT, currency: 'GBP', confirmedBy: C.email });
      expect((await complete(answers, extra)).body.error).toBe('spend_confirmation_required');
    });
  }
  it('a save that changes the spend into its band clears the old confirmation, and completion needs none', async () => {
    await seedDraft();
    await confirm();
    const r = await save(withSpend(IN));
    expect([r.body.warnings, (await stored())?.spendConfirmationJson]).toEqual([[], null]);
    expect((await complete(withSpend(IN))).status).toBe(200);
  });
  it('a currency change that moves the spend into a band of that currency clears the confirmation and needs none', async () => {
    await seedDraft();
    await confirm();
    // GBP 40M is outside "GBP 19M to 37M"; EUR 40M is inside the EUR labels of the same band. Nothing is converted.
    const r = await save(withSpend(OUT, { 'CTX-01': 'EUR' }), { clientCurrency: 'EUR' });
    expect([r.body.data.spendCheck.status, r.body.warnings, (await stored())?.spendConfirmationJson]).toEqual(['in_band', [], null]);
    expect(events('spend_confirmation_cleared')).toHaveLength(1);
  });
  it('a save that changes something else keeps the confirmation', async () => {
    await seedDraft();
    await confirm();
    const r = await save(withSpend(OUT, { 'ADP-37': 70 }), { clientName: 'Example Bank plc' });
    expect([r.body.warnings, r.body.data.spendCheck.confirmed]).toEqual([[], true]);
    expect(events('spend_confirmation_cleared')).toEqual([]);
    expect((await complete(withSpend(OUT, { 'ADP-37': 70 }))).status).toBe(200);
  });
  it('confirming again replaces the confirmation and is audited each time', async () => {
    await seedDraft();
    await confirm();
    await save(withSpend(OUT + 1));
    expect((await confirm(C, { amount: OUT + 1, reason: 'Second figure confirmed' })).status).toBe(200);
    expect(events('spend_confirmed')).toHaveLength(2);
    expect(JSON.parse((await stored())!.spendConfirmationJson!)).toMatchObject({ amount: OUT + 1, reason: 'Second figure confirmed' });
  });
});

describe('B-3: no new revision of a completed assessment until its spend is confirmed', () => {
  const PATHS: [string, () => Promise<{ status: number; body: any }>][] = [
    ['set_lever_evidence', () => post(C, { action: 'set_lever_evidence', assessmentId: ID, evidence: LEVERS, reason: 'Client contract register' })],
    ['link_finops', () => post(C, { action: 'link_finops', assessmentId: ID, finopsAssessmentId: 'FIQ-0001-done', reason: 'Link the cloud line' })],
    ['unlink_finops', () => post(C, { action: 'unlink_finops', assessmentId: ID, reason: 'Wrong FinOps result' })]
  ];
  for (const [name, act] of PATHS) {
    it(`${name}: refused before confirmation with revision 1 untouched, allowed after it with revision 2`, async () => {
      await seedCompleted(name === 'unlink_finops' ? { finopsAssessmentId: 'FIQ-0001-done' } : {});
      const before = JSON.stringify(await stored());
      const blocked = await act();
      expect([blocked.status, blocked.body.error]).toEqual([409, 'spend_confirmation_required']);
      expect(JSON.stringify(await stored())).toBe(before);
      expect(events()).toEqual([]);
      expect((await confirm()).status).toBe(200);
      const revision1 = readCalculations((await stored())!);
      const ok = await act();
      expect([ok.status, ok.body.data.calculation?.current]).toEqual([200, 2]);
      // The revision issued before is kept exactly as it was.
      const after = readCalculations((await stored())!);
      if (!revision1.ok || !after.ok) throw new Error('calculations unreadable');
      expect(after.revisions[0]).toEqual(revision1.revisions[0]);
    });
  }
  it('record_calculation (a retrospective revision): refused before confirmation, allowed after it', async () => {
    await seedCompleted({}, false);
    const r = await post(C, { action: 'record_calculation', assessmentId: ID, reason: 'Record the calculation' });
    expect([r.status, r.body.error]).toEqual([409, 'spend_confirmation_required']);
    expect((await stored())?.calculationsJson ?? null).toBeNull();
    await confirm();
    expect((await post(C, { action: 'record_calculation', assessmentId: ID, reason: 'Record the calculation' })).status).toBe(200);
  });
  it('a completed record stays immutable to save and complete, confirmed or not', async () => {
    await seedCompleted();
    await confirm();
    expect([(await save(withSpend(OUT))).status, (await complete(withSpend(OUT))).status]).toEqual([409, 409]);
  });
  it('reading, the report history and the AI narrative switch need no confirmation and make no revision', async () => {
    await seedCompleted();
    const before = (await stored())!.calculationsJson;
    expect((await get(C, { assessmentId: ID })).status).toBe(200);
    expect((await call(NA, ev('POST', C, { body: { action: 'enable', assessmentId: ID } }))).status).toBe(200);
    expect((await stored())!.calculationsJson).toBe(before);
  });
});

describe('B-3: audit and visibility', () => {
  it('spend_confirmed records the consultant, roles, server time, reason and the bound values', async () => {
    await seedDraft();
    await confirm();
    const [e] = events('spend_confirmed') as CostIqAuditEvent[];
    expect(e).toMatchObject({ actorEmail: C.email, at: NOW.toISOString(), reason: REASON });
    expect(JSON.parse(e.afterJson!)).toEqual({ schema: 'cost-iq-spend-confirmation/1', amount: OUT, currency: 'GBP', band: { id: '25M_50M', currency: 'GBP', low: 19_000_000, high: 37_000_000 }, status: 'out_of_band', confirmedBy: C.email, confirmedAt: NOW.toISOString() });
    expect(JSON.parse(e.beforeJson ?? 'null')).toBeNull();
  });
  it('an Admin alone reads the confirmation events as digests; an Admin + Consultant reads the values', async () => {
    await seedDraft(OUT, { respondentEmail: AC.email });
    expect((await confirm(AC)).status).toBe(200);
    const admin = (await get(A, { auditFor: ID })).body.data.find((e: any) => e.action === 'spend_confirmed');
    expect(admin.afterJson).toContain('consultant_level');
    expect(admin.afterJson).not.toContain(String(OUT));
    const both = (await get(AC, { auditFor: ID })).body.data.find((e: any) => e.action === 'spend_confirmed');
    expect(JSON.parse(both.afterJson).amount).toBe(OUT);
  });
  it('an Admin alone gets the confirmation reasons redacted; an Admin + Consultant reads them; the stored events keep them', async () => {
    await seedDraft(OUT, { respondentEmail: AC.email });
    expect((await confirm(AC)).status).toBe(200);
    expect((await post(AC, { action: 'save', snapshot: snapshot(withSpend(OUT + 1)), reason: 'Updated from the FY26 ledger' })).status).toBe(200);
    const admin = (await get(A, { auditFor: ID })).body.data as CostIqAuditEvent[];
    const both = (await get(AC, { auditFor: ID })).body.data as CostIqAuditEvent[];
    for (const action of ['spend_confirmed', 'spend_confirmation_cleared']) {
      const a = admin.find(e => e.action === action)!, c = both.find(e => e.action === action)!;
      expect(a.reason, action).toBe(REDACTED_REASON);
      expect(JSON.stringify(a), action).not.toContain(action === 'spend_confirmed' ? REASON : 'Updated from the FY26 ledger');
      expect(c.reason, action).toBe(action === 'spend_confirmed' ? REASON : 'Updated from the FY26 ledger');
    }
    // Storage is unchanged: the audit table holds the full reasons.
    expect(events('spend_confirmed')[0].reason).toBe(REASON);
    expect(events('spend_confirmation_cleared')[0].reason).toBe('Updated from the FY26 ledger');
  });
  it('the reason is redacted only for the two spend-confirmation actions: other actions keep their existing visibility', async () => {
    await seedDraft(OUT, { respondentEmail: AC.email });
    await post(AC, { action: 'save', snapshot: snapshot(withSpend(OUT, { 'EV:CORE-04': 'EVIDENCED' })), reason: 'Saw the contract register' });
    expect((await post(AC, { action: 'delete', assessmentId: ID, reason: 'Started for the wrong client' })).status).toBe(200);
    const admin = (await get(A, { auditFor: ID })).body.data as CostIqAuditEvent[];
    const inputs = admin.find(e => e.action === 'consultant_inputs_changed')!;
    // Tier C values are digests, as before; the reason stays readable, as before.
    expect([inputs.reason, inputs.afterJson?.includes('consultant_level')]).toEqual(['Saw the contract register', true]);
    // A non-Tier C action is returned exactly as stored.
    const deleted = admin.find(e => e.action === 'soft_deleted')!;
    expect(deleted).toEqual(table.all().find(e => e.assessmentId === ID && e.action === 'soft_deleted'));
    expect(deleted.reason).toBe('Started for the wrong client');
  });
  it('an Admin alone never sees the confirmation or the spend check (Tier C) on the record or in the list', async () => {
    await seedDraft();
    await confirm();
    for (const r of [await get(A, { assessmentId: ID }), await get(A, { scope: 'all' })]) {
      expect(r.status).toBe(200);
      for (const m of [...TIER_C_MARKERS, 'spendCheck', 'spendConfirmationJson']) expect(r.raw, m).not.toContain(m);
    }
    // The owner sees both.
    expect((await get(C, { assessmentId: ID })).raw).toContain('spendConfirmationJson');
  });
});
