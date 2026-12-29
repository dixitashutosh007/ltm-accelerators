/**
 * Well-Architected IQ page (W2):
 *   - executive and workshop set-up; every question asked renders and can be answered; scored on the server;
 *   - follow-ups appear when an answer calls for them and reach the finding;
 *   - per-cloud answers and the weakest cloud; client view hides rationales and document references;
 *   - contract errors from the server are shown; save to file and load again;
 *   - calibration: core posture with AI readiness beside it; unanswered questions listed to complete and the client view
 *     closed until they are answered; Not applicable on AI readiness for one cloud only;
 *   - scenario review: with too little information the client view shows no score anywhere (V1);
 *   - WCAG 2.2 AA; usable at 360px;
 *   - W4b: the Reports card downloads the consultant and client reports, the backlog and the SOW draft, built on the
 *     server from the current answers; the client report stays closed while questions are blank.
 * The fake API runs the real Lambda handler.
 */
import { test, expect, makeIdToken, signedIn } from './fixtures';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { handler as scoreHandler } from '../../amplify/functions/evaluate-well-architected-iq/handler';
import { handler as reportHandler } from '../../amplify/functions/well-architected-iq-report/handler';
import { setPermissionSource } from '../../amplify/functions/_shared/access';
import { questionPlan, bundleDigest, connectorSigningInput } from '../../packages/engine-core/src/accelerators/well-architected-iq';
import { handler as scanHandler, setScanDeps } from '../../amplify/functions/well-architected-iq-scan/handler';
import { memoryScanStore } from '../../amplify/functions/well-architected-iq-scan/store';
import { setPublicKeyReader } from '../../amplify/functions/_shared/waiq-connector-keys';
import { generateKeyPairSync, sign, createHash } from 'node:crypto';

const EMAIL = 'consultant@ltm.com';
let scored: Array<{ query: Record<string, string>; body: any; status: number; data: any }>;

async function lambda(fn: (e: any) => Promise<any>, req: { method: string; path: string; body: any; query: Record<string, string>; claims: Record<string, any> }) {
  const out = await fn({
    rawPath: req.path, headers: {}, queryStringParameters: Object.keys(req.query).length ? req.query : undefined,
    requestContext: { requestId: 'e2e', http: { method: req.method }, authorizer: { jwt: { claims: req.claims } } },
    body: JSON.stringify(req.body), isBase64Encoded: false
  });
  return { status: out.statusCode, body: JSON.parse(out.body || '{}') };
}

test.beforeEach(async ({ context, world }) => {
  setPermissionSource(async () => ({ take: ['well-architected-iq'] }));
  scored = [];
  world.on('POST', '/api/evaluate/well-architected-iq', async req => {
    const out = await lambda(scoreHandler, req);
    scored.push({ query: req.query, body: req.body, status: out.status, data: out.body.data });
    return out;
  });
  await signedIn(context, { email: EMAIL, token: makeIdToken(EMAIL), role: 'super_admin', permissions: {} });
});

/** The signed Live scan authorisation form (W6c V22): its reference, and the file, whose digest the page works out itself. */
const SIGNED_FORM = Buffer.from('Live scan authorisation, signed by the client (test file)\n');
const SIGNED_FORM_SHA = createHash('sha256').update(SIGNED_FORM).digest('hex');
async function signedForm(page: Page) {
  await page.getByLabel('Reference of the signed Live scan authorisation form').fill('LTM-WAIQ-AUTH-0042');
  await page.getByLabel(/The signed form \(it stays on this device/).setInputFiles({ name: 'authorisation.pdf', mimeType: 'application/pdf', buffer: SIGNED_FORM });
  await expect(page.getByLabel('SHA-256 of the signed form')).toHaveValue(SIGNED_FORM_SHA);
}
async function setUp(page: Page, o: { mode: 'executive' | 'workshop'; scope?: 'estate' | 'workload'; clouds: string[]; client?: string; aiUse?: string }) {
  await page.goto('/well-architected-iq');
  await expect(page.getByRole('heading', { level: 1, name: 'Well-Architected IQ' })).toBeVisible();
  await page.getByLabel('Client organisation').fill(o.client ?? 'Example Bank');
  await page.getByRole('radio', { name: o.mode === 'executive' ? 'Executive' : 'Workshop' }).check();
  await page.getByRole('radio', { name: o.scope === 'workload' ? 'One workload' : 'Whole cloud estate' }).check();
  for (const c of o.clouds) await page.getByRole('checkbox', { name: c }).check();
  if (o.aiUse) await page.getByRole('radio', { name: o.aiUse }).check();
  await page.getByRole('button', { name: 'Start assessment' }).click();
  await expect(page.locator('#step-h')).toBeFocused();
}

/** Answers every question on every pillar step: option 2 or level 2 with a rationale. */
async function answerAll(page: Page) {
  const steps = page.locator('nav.steps li button');
  const n = await steps.count();
  for (let i = 0; i < n - 1; i++) {
    await steps.nth(i).click();
    const cards = page.locator('section.question');
    const count = await cards.count();
    for (let k = 0; k < count; k++) {
      const card = cards.nth(k);
      await card.locator('label.option').nth(2).click();
      const why = card.locator('textarea[required]');
      if (await why.count()) await why.fill('Consultant judgement from the workshop.');
    }
  }
}

async function score(page: Page) {
  await page.locator('nav.steps li button').last().click();
  await expect(page.locator('#result-h')).toBeFocused({ timeout: 10_000 });
}

async function axe(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map(v => `${v.id} (${v.impact}): ${v.nodes.slice(0, 4).map(n => n.html.slice(0, 120)).join(' | ')}`), where).toEqual([]);
}

test('executive, estate: every question asked renders and can be answered; scored on the server', async ({ page, world }) => {
  test.setTimeout(90_000);
  await setUp(page, { mode: 'executive', clouds: ['AWS'] });
  await axe(page, 'questions');
  await answerAll(page);
  await score(page);
  const sent = scored.at(-1)!;
  expect(sent.status).toBe(200);
  expect(Object.keys(sent.body.answers).sort()).toEqual(questionPlan({ mode: 'executive', scope: 'estate', aiUse: 'production' }).questions.map(q => q.id).sort());
  expect(sent.body).not.toHaveProperty('client');
  await expect(page.getByRole('heading', { name: 'Core posture' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'AI readiness', exact: true })).toBeVisible();
  // Core posture and AI readiness both carry the indicative label in executive mode (scenario review V14).
  await expect(page.getByText('Indicative', { exact: true })).toHaveCount(2);
  await expect(page.getByText(/not a compliance verdict/)).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Gaps confirmed/ })).toBeVisible();
  // Recheck R4 and R6: the order is explained, and the first five findings are listed whether confirmed or not.
  await expect(page.locator('#findings-order')).toContainText('Ordered by severity');
  await expect(page.locator('ol.top-priorities li')).toHaveCount(5);
  await expect(page.getByRole('button', { name: 'Show client view' })).toBeEnabled();
  await expect(page.locator('#pillars-h + .table-wrap tbody tr')).toHaveCount(8);
  await expect(page.getByText('Not asked in executive mode')).toBeVisible();
  await axe(page, 'result');
  expect(world.pageErrors).toEqual([]);
});

test('W5b BFSI overlay: the set-up asks entity type, supervisors and card data; the overlay questions are asked and the overlay applied on the server', async ({ page, world }) => {
  test.setTimeout(90_000);
  await page.goto('/well-architected-iq');
  await page.getByLabel('Client organisation').fill('Example Bank');
  await page.getByRole('radio', { name: 'Executive' }).check();
  await page.getByRole('checkbox', { name: 'AWS' }).check();
  await expect(page.locator('#bfsi-setup')).toBeHidden();
  await page.getByLabel('Industry').selectOption('bfsi');
  await expect(page.locator('#bfsi-setup')).toBeVisible();
  await page.getByRole('checkbox', { name: 'European Union' }).check();
  await page.getByRole('checkbox', { name: 'Bank or credit institution' }).check();
  await page.getByRole('checkbox', { name: 'ECB or a national competent authority' }).check();
  // W5d X16: only the ticked markets' supervisors and questions show.
  await expect(page.getByRole('checkbox', { name: 'New York Department of Financial Services' })).toBeHidden();
  await expect(page.getByText('United States: is the firm an SEC registrant')).toBeHidden();
  await page.getByRole('radio', { name: 'Full DORA framework' }).check();
  await page.locator('#bfsi-setup').getByRole('radio', { name: 'No', exact: true }).check();
  await axe(page, 'set-up with BFSI');
  await page.getByRole('button', { name: 'Start assessment' }).click();
  await expect(page.locator('#step-h')).toBeFocused();
  await answerAll(page);
  await score(page);
  const sent = scored.at(-1)!;
  expect(sent.status).toBe(200);
  expect(sent.body.setup).toMatchObject({ industry: 'bfsi', regions: ['eu'], bfsi: { entityTypes: ['bank'], supervisors: ['ecb_nca'], cardData: 'no', doraScope: 'full' } });
  const plan = questionPlan(sent.body.setup).questions.map(q => q.id);
  expect(plan).toEqual(expect.arrayContaining(['BFSI-01-Q1', 'BFSI-02-Q1', 'BFSI-04-Q1']));
  expect(Object.keys(sent.body.answers).sort()).toEqual([...plan].sort());
  expect(sent.data.overlay).toMatchObject({ id: 'bfsi', applied: true, markets: ['eu'] });
  await expect(page.getByText(/Overlay applied: Digital Operational Resilience Act/)).toBeVisible();
  await expect(page.getByText(/^Closing this helps meet: DORA Art\./).first()).toBeVisible();
  await axe(page, 'result with BFSI');
  expect(world.pageErrors).toEqual([]);
});

test('W7b healthcare overlay: the set-up asks the organisation type and the HIPAA role, shown only for the US; the overlay is applied on the server', async ({ page, world }) => {
  test.setTimeout(60_000);
  await page.goto('/well-architected-iq');
  await page.getByLabel('Client organisation').fill('Example Hospital');
  await page.getByRole('radio', { name: 'Executive' }).check();
  await page.getByRole('checkbox', { name: 'AWS' }).check();
  await expect(page.locator('#healthcare-setup')).toBeHidden();
  await page.getByLabel('Industry').selectOption('healthcare');
  await expect(page.locator('#healthcare-setup')).toBeVisible();
  await expect(page.locator('#bfsi-setup')).toBeHidden();
  await expect(page.getByText('United States: is the organisation a HIPAA covered entity')).toBeHidden();
  await page.getByRole('checkbox', { name: 'United States' }).check();
  await expect(page.getByText('United States: is the organisation a HIPAA covered entity')).toBeVisible();
  await expect(page.getByText('United Kingdom: does the organisation have access to NHS patient data')).toBeHidden();
  await page.getByRole('checkbox', { name: 'Healthcare provider (hospital, clinic, care provider)' }).check();
  await page.getByRole('radio', { name: 'Covered entity' }).check();
  await axe(page, 'set-up with healthcare');
  await page.getByRole('button', { name: 'Start assessment' }).click();
  await expect(page.locator('#step-h')).toBeFocused();
  await answerAll(page);
  await score(page);
  const sent = scored.at(-1)!;
  expect(sent.status).toBe(200);
  expect(sent.body.setup).toMatchObject({ industry: 'healthcare', regions: ['us'], healthcare: { entityTypes: ['provider'], hipaaRole: 'covered' } });
  expect(sent.body.setup.bfsi).toBeUndefined();
  const plan = questionPlan(sent.body.setup).questions.map(q => q.id);
  expect(plan).toEqual(expect.arrayContaining(['HC-01-Q1', 'HC-02-Q1', 'HC-04-Q1']));
  expect(sent.data.overlay).toMatchObject({ id: 'healthcare', applied: true, markets: ['us'] });
  await expect(page.getByText(/Overlay applied: .*HIPAA/)).toBeVisible();
  await axe(page, 'result with healthcare');
  expect(world.pageErrors).toEqual([]);
});

test('W7c manufacturing overlay: the US defence-supplier question shows only for the US; CMMC is applied on the server', async ({ page, world }) => {
  test.setTimeout(60_000);
  await page.goto('/well-architected-iq');
  await page.getByLabel('Client organisation').fill('Example Manufacturer');
  await page.getByRole('radio', { name: 'Executive' }).check();
  await page.getByRole('checkbox', { name: 'AWS' }).check();
  await page.getByLabel('Industry').selectOption('manufacturing');
  await expect(page.locator('#manufacturing-setup')).toBeVisible();
  await expect(page.locator('#healthcare-setup')).toBeHidden();
  const defence = page.locator('#manufacturing-setup [data-market="us"]', { hasText: 'Department of Defense' });
  await expect(defence).toBeHidden();
  await page.getByRole('checkbox', { name: 'United States' }).check();
  await expect(defence).toBeVisible();
  await defence.getByRole('radio', { name: 'Yes', exact: true }).check();
  await page.locator('#manufacturing-setup div, #manufacturing-setup fieldset', { hasText: 'Are plant or operational technology' }).last().getByRole('radio', { name: 'No', exact: true }).check();
  await axe(page, 'set-up with manufacturing');
  await page.getByRole('button', { name: 'Start assessment' }).click();
  await expect(page.locator('#step-h')).toBeFocused();
  await answerAll(page);
  await score(page);
  const sent = scored.at(-1)!;
  expect(sent.status).toBe(200);
  expect(sent.body.setup).toMatchObject({ industry: 'manufacturing', regions: ['us'], manufacturing: { defenceSupplier: 'yes', otCloud: 'no' } });
  expect(sent.data.overlay).toMatchObject({ id: 'manufacturing', applied: true, markets: ['us'] });
  await expect(page.getByText(/Overlay applied: .*CMMC/)).toBeVisible();
  await axe(page, 'result with manufacturing');
  expect(world.pageErrors).toEqual([]);
});

test('workshop: the REL-04 follow-up appears after option o2 and raises the recovery capability gap', async ({ page }) => {
  test.setTimeout(60_000);
  await setUp(page, { mode: 'workshop', clouds: ['AWS'] });
  await page.locator('nav.steps button', { hasText: 'Reliability' }).click();
  const card = page.locator('#card-REL-04-Q1');
  await expect(card.locator('.follow-up')).toHaveCount(0);
  await card.locator('label.option').nth(2).click();
  await expect(card.locator('.follow-up')).toHaveCount(1);
  await card.getByLabel('Which describes the last end-to-end disaster recovery test?').selectOption('f2');
  await score(page);
  expect(scored.at(-1)!.body.answers['REL-04-Q1'].followUps).toEqual({ 'REL-04-F1': 'f2' });
  await expect(page.getByText('Recovery capability gap')).toBeVisible();
  // Everything else is unanswered: listed to complete, and the client view stays closed (calibration K2).
  await expect(page.getByRole('heading', { name: /Complete before issue/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show client view' })).toBeDisabled();
  await expect(page.locator('#client-blocked')).toContainText('not answered');
});

test('two clouds: a per-cloud answer, the weakest cloud named, and the client view without rationale or documents', async ({ page }) => {
  test.setTimeout(60_000);
  await setUp(page, { mode: 'executive', clouds: ['AWS', 'Microsoft Azure'] });
  await answerAll(page);
  // AI readiness: Not applicable only for one cloud (calibration K10).
  await page.locator('nav.steps button', { hasText: 'AI readiness' }).click();
  const air = page.locator('section.question').first();
  await expect(air.locator('label.option', { hasText: 'Not applicable' })).toHaveCount(0);
  await air.locator('summary', { hasText: 'Different answer for one cloud' }).click();
  await expect(air.getByLabel('AWS').locator('option', { hasText: 'Not applicable' })).toHaveCount(1);
  await page.locator('nav.steps button', { hasText: 'Security' }).click();
  const card = page.locator('#card-SEC-02-Q1');
  await card.locator('label.option').nth(4).click();
  await card.getByLabel('Rationale (optional)').fill('Seen in the identity review.');
  await card.getByLabel('Evidence').selectOption('document');
  await card.getByLabel('Document reference (required)').fill('IAM standard v2');
  await card.getByText('Different answer for one cloud').click();
  await card.getByLabel('Microsoft Azure').selectOption('o0');
  await score(page);
  const sent = scored.at(-1)!;
  expect(sent.body.answers['SEC-02-Q1']).toEqual({ value: 'o4', rationale: 'Seen in the identity review.', evidence: 'document', document: 'IAM standard v2', byCloud: { azure: { value: 'o0' } } });
  await expect(page.getByText('Weakest cloud: Microsoft Azure')).toBeVisible();
  await page.getByRole('button', { name: 'Show client view' }).click();
  await expect(page.getByText('Client view: rationales and document references are removed by the server.')).toBeVisible();
  expect(scored.at(-1)!.query).toEqual({ view: 'client' });
  expect(JSON.stringify(scored.at(-1)!.data)).not.toContain('IAM standard v2');
  await expect(page.locator('body')).not.toContainText('IAM standard v2');
});

test('too little information: the client view shows no score anywhere, and Unknowns are listed as could not confirm', async ({ page }) => {
  test.setTimeout(90_000);
  await setUp(page, { mode: 'executive', clouds: ['AWS'] });
  const steps = page.locator('nav.steps li button');
  const n = await steps.count();
  for (let i = 0; i < n - 1; i++) {
    await steps.nth(i).click();
    const cards = page.locator('section.question');
    for (let k = 0; k < await cards.count(); k++) await cards.nth(k).locator('label.option', { hasText: 'Unknown' }).click();
  }
  await score(page);
  await expect(page.locator('#overall-h + .overall .big')).toHaveText('Insufficient information to score');
  await expect(page.getByRole('heading', { name: /^What the organisation could not confirm/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Gaps confirmed/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Show client view' }).click();
  await expect(page.getByText('Client view: rationales and document references are removed by the server.')).toBeVisible();
  const data = scored.at(-1)!.data;
  expect(data.overall.score).toBeNull();
  expect(data.pillars.every((p: any) => p.score === null)).toBe(true);
  await expect(page.locator('#pillars-h + .table-wrap tbody td.score-cell', { hasText: 'Withheld: insufficient information' })).toHaveCount(8);
  await expect(page.locator('body')).not.toContainText(/\d\.\d of 4/);
  // Recheck R1: no priority numbers in the client view; R7: the AI card says asked, not scored.
  expect(data.findings.every((f: any) => !('priority' in f))).toBe(true);
  await expect(page.locator('#findings-h ~ div td .sev + .small')).toHaveCount(0);
  await expect(page.locator('#ai-h ~ div')).toContainText('AI readiness controls asked');
  await axe(page, 'client view, insufficient');
});

test('server contract errors are shown, and a missing rationale can be fixed', async ({ page }) => {
  await setUp(page, { mode: 'workshop', clouds: ['AWS'] });
  await page.locator('nav.steps button', { hasText: 'Reliability' }).click();
  const card = page.locator('#card-REL-12-Q1');
  await card.locator('label.option').nth(2).click();
  await page.locator('nav.steps li button').last().click();
  await expect(page.getByRole('alert')).toContainText('a rating needs a rationale');
  await page.locator('nav.steps button', { hasText: 'Reliability' }).click();
  await page.locator('#card-REL-12-Q1 textarea').fill('Break-glass access exists but recovery without the identity provider is untested.');
  await score(page);
});

test('save to file and load it again', async ({ page }) => {
  await setUp(page, { mode: 'executive', clouds: ['Google Cloud'], client: 'Saved Bank' });
  await page.locator('#card-OPS-01-Q1 label.option').nth(3).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save to file' }).click();
  const file = await (await download).path();
  const saved = JSON.parse(readFileSync(file!, 'utf8'));
  expect(saved).toMatchObject({ format: 'ltm-well-architected-iq-assessment', client: 'Saved Bank', setup: { mode: 'executive', clouds: ['gcp'] } });
  expect(saved.answers['OPS-01-Q1'].value).toBe('o3');
  await page.goto('/well-architected-iq');
  await page.locator('#load-file').setInputFiles(file!);
  await expect(page.locator('#step-h')).toHaveText(/Saved Bank/);
  await expect(page.locator('#ans-OPS-01-Q1-o3')).toBeChecked();
});

test('AI pilots asks only the four scored AI readiness questions; usable at 360px', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 360, height: 780 });
  const noScroll = async (where: string) => {
    const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(sw, where).toBeLessThanOrEqual(cw + 1);
  };
  await setUp(page, { mode: 'workshop', clouds: ['AWS'], aiUse: 'Pilots or experiments only' });
  await noScroll('questions');
  await page.locator('nav.steps button', { hasText: 'AI readiness' }).click();
  await expect(page.locator('section.question')).toHaveCount(4);
  await score(page);
  await expect(page.getByRole('heading', { name: 'Advice for scaling up AI' })).toBeVisible();
  await noScroll('result');
});

test.describe('Well-Architected IQ on the home page', () => {
  test('a consultant with the permission sees the card and can open the page; without it, access is refused', async ({ page }) => {
    await page.goto('/');
    await page.evaluate("AUTH_USER = { email: 'consultant@ltm.com', role: 'advisor_viewer', permissions: { accelerators: { 'well-architected-iq': { take: true } } } }");
    const card = page.locator('article[data-name="Well-Architected IQ"]');
    await expect(card).toBeVisible();
    await expect(card.locator('button[data-tool="well-architected-iq"]')).toHaveText('Take assessment');
    expect(await page.evaluate("canUserTakeAssessment('well-architected-iq')")).toBe(true);
    expect(await page.evaluate("acceleratorName('well-architected-iq')")).toBe('Well-Architected IQ');
    await card.locator('button[data-tool="well-architected-iq"]').click();
    await expect(page).toHaveURL(/\/well-architected-iq$/);
    await page.goto('/');

    await page.evaluate("AUTH_USER = { email: 'consultant@ltm.com', role: 'advisor_viewer', permissions: { take: ['cloud-iq'] } }");
    expect(await page.evaluate("canUserTakeAssessment('well-architected-iq')")).toBe(false);
  });

  test('user administration grants and reads back the permission', async ({ page }) => {
    await page.goto('/');
    // Not granted by default when creating a user: access is a deliberate choice while scoring is calibrated.
    expect(await page.locator('#perm_create_well-architected-iq_take').isChecked()).toBe(false);
    await page.evaluate("toggleAccFull('create', 'well-architected-iq', true)");
    const perms: any = await page.evaluate("collectGranularPermissions('create')");
    expect(perms.accelerators['well-architected-iq']).toEqual({ full: true, take: true, edit: true, archive: true });
    expect(perms.take).toContain('well-architected-iq');

    await page.evaluate("populateGranularForm('editperm', { accelerators: { 'well-architected-iq': { take: true } } })");
    expect(await page.locator('#perm_editperm_well-architected-iq_take').isChecked()).toBe(true);
    expect(await page.locator('#perm_editperm_well-architected-iq_full').isChecked()).toBe(false);
    const back: any = await page.evaluate("collectGranularPermissions('editperm')");
    expect(back.accelerators['well-architected-iq'].take).toBe(true);
  });
});

test('W3a cloud data: load a collector file, see it beside the questions, give a reason to depart from it, and keep it out of the client view', async ({ page, world }) => {
  test.setTimeout(120_000);
  await setUp(page, { mode: 'workshop', clouds: ['AWS'] });
  await expect(page.getByRole('heading', { name: 'Cloud data (optional)' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'collector script' })).toHaveAttribute('href', '/assets/well-architected-iq/collectors/collect-aws.py');
  await page.locator('#load-bundle').setInputFiles('packages/engine-core/test/fixtures/waiq-collector/bundle-poor.json');
  await expect(page.locator('.cloud-card .bundles')).toContainText('AWS: collected 2026-12-20, 25 of 25 checks read');
  await answerAll(page);
  await score(page);
  const sent = scored.at(-1)!;
  expect(sent.status).toBe(200);
  expect(sent.body.bundles).toHaveLength(1);
  expect(sent.body.bundles[0]).not.toHaveProperty('log');
  // Consultant result: what the cloud allows, and the client view closed until the departure is explained.
  await expect(page.getByRole('heading', { name: 'Cloud data (consultant only)' })).toBeVisible();
  // Seven since the practice review (D1): OPS-01 and SEC-12 now cap at 2, so answers at 2 no longer disagree.
  await expect(page.getByRole('heading', { name: /^Answers above what the cloud data allows/ })).toContainText('(7)');
  await expect(page.locator('section', { has: page.locator('#cloud-result-h') })).toContainText('Read from one AWS account, not the whole estate.');
  await expect(page.getByRole('button', { name: 'Show client view' })).toBeDisabled();
  await expect(page.locator('#client-blocked')).toContainText('Give a reason for 1 answer');
  await axe(page, 'result with cloud data');
  // Back on the questions: the check and its proposal sit beside SEC-09.
  await page.getByRole('button', { name: 'Back to questions' }).click();
  await page.locator('nav.steps button', { hasText: 'Security' }).click();
  const card = page.locator('#card-SEC-09-Q1');
  await expect(card.locator('.cloud-data')).toContainText('Multi-Region trail logging: no');
  await expect(card.locator('.cloud-data')).toContainText('Allows level 0.');
  await expect(card.getByRole('button', { name: 'Use this answer' })).toBeVisible();
  await card.getByLabel(/Reason for a different answer/).fill('Organisation trail runs from the security account, outside this scan.');
  await axe(page, 'questions with cloud data');
  await score(page);
  expect(scored.at(-1)!.body.answers['SEC-09-Q1'].overrideReason).toContain('security account');
  await expect(page.getByText(/proposed level 0, answered 2\. Reason: Organisation trail/)).toBeVisible();
  await page.getByRole('button', { name: 'Show client view' }).click();
  await expect(page.getByRole('button', { name: 'Show consultant view' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Cloud data/ })).toHaveCount(0);
  const client = scored.at(-1)!;
  expect(client.query.view).toBe('client');
  expect(JSON.stringify(client.data)).not.toContain('Cloud data');
  expect(world.pageErrors).toEqual([]);
});

test('W6a live scan: authorise, give the client the setup file, run the scan, load the signed result, receipt and teardown', async ({ page, context, world }) => {
  test.setTimeout(120_000);
  // Live scans switched on in the runtime config, and a consultant's token (the scan API is for consultants only).
  await context.route(/\/assets\/runtime-config\.js$/, route => route.fulfill({ contentType: 'application/javascript',
    body: `window.LTM_CONFIG=${JSON.stringify({ apiBase: 'https://test.execute-api.ap-south-1.amazonaws.com', cognito: { region: 'ap-south-1', userPoolId: 'ap-south-1_test', clientId: 'test-client' }, features: { wellArchitectedIqLiveScans: true } })};` }));
  await signedIn(context, { email: EMAIL, token: makeIdToken(EMAIL, 3600, { 'cognito:groups': ['Consultant'] }), role: 'super_admin', permissions: {} });
  const PRINCIPAL = 'arn:aws:iam::000000000000:role/amplify-ltm-WaiqScanRole-ABC123';
  const KEY_ARN = 'arn:aws:kms:ap-south-1:000000000000:key/11111111-2222-3333-4444-555555555555';
  const store = memoryScanStore();
  const startedScans: string[] = [];
  setScanDeps({ store, builds: { async start(id) { startedScans.push(id); return 'build:' + id; }, async status() { return 'IN_PROGRESS'; } }, now: () => new Date(), principalArn: PRINCIPAL, signingKeyArn: KEY_ARN });
  const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  process.env.WAIQ_SIGNING_KEY_ARN = KEY_ARN;
  setPublicKeyReader(async keyId => ({ keyId, spki: new Uint8Array(pair.publicKey.export({ format: 'der', type: 'spki' })), keySpec: 'ECC_NIST_P256', keyUsage: 'SIGN_VERIFY', signingAlgorithms: ['ECDSA_SHA_256'] }));
  for (const method of ['GET', 'POST']) world.on(method, '/api/well-architected-iq/scan', req => lambda(scanHandler, req));
  try {
    await setUp(page, { mode: 'executive', clouds: ['AWS'] });
    await expect(page.getByRole('heading', { name: 'Live scan of AWS by LTM (optional)' })).toBeVisible();
    await page.locator('.live-scan summary', { hasText: 'Data handling statement' }).click();
    await expect(page.locator('.live-scan')).toContainText('AWS Mumbai (ap-south-1), India');
    await axe(page, 'live scan authorisation');
    // Step 1: the authorisation, refused until it is complete.
    await page.getByRole('button', { name: 'Record authorisation' }).click();
    await expect(page.locator('#live-errors')).toContainText('The authorisation was not recorded');
    await page.getByLabel('AWS account id the client authorised (12 digits)').fill('123456789012');
    await page.getByLabel("Client authoriser's name").fill('Priya Shah');
    await page.getByLabel("Client authoriser's role").fill('Head of Cloud Security');
    await page.getByLabel('Include the billing checks').check();
    await page.getByLabel('The client has seen the read-only permissions the setup file grants').check();
    await page.getByLabel('The client has seen the data handling statement').check();
    // W6c V22, V24: the signed form's reference and digest (the file stays in the browser), and the restricted-client question.
    await signedForm(page);
    await page.getByLabel(/Is the client, or any entity/).selectOption('yes');
    await page.getByRole('button', { name: 'Record authorisation' }).click();
    await expect(page.locator('#live-errors')).toContainText('Live scans are not offered for this client');
    await page.getByLabel(/Is the client, or any entity/).selectOption('no');
    await page.getByRole('button', { name: 'Record authorisation' }).click();
    await expect(page.locator('.live-scan')).toContainText('0 of 5 scans used, billing checks included');
    expect([...store.items.values()].find(i => i.kind === 'authorisation')).toMatchObject({ signedForm: { reference: 'LTM-WAIQ-AUTH-0042', sha256: SIGNED_FORM_SHA }, restriction: { answer: 'no' } });
    // Step 2: the setup file trusts LTM's scan role, with this authorisation's external ID.
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download setup file' }).click()]);
    const template = JSON.parse(readFileSync(await file.path(), 'utf8'));
    const role = template.Resources.LtmWaiqScanRole.Properties;
    const auth = [...store.items.values()].find(i => i.kind === 'authorisation')!;
    expect(role.RoleName).toBe(auth.roleName);
    expect(role.AssumeRolePolicyDocument.Statement[0]).toMatchObject({ Principal: { AWS: PRINCIPAL }, Condition: { StringEquals: { 'sts:ExternalId': auth.externalId } } });
    expect(JSON.stringify([...store.items.values()])).not.toContain('123456789012');
    // The authorisation is saved with the assessment.
    expect(await page.evaluate('window.WELL_ARCHITECTED_IQ.state().liveScan.authorisationId')).toBe(auth.authorisationId);
    // Step 3: run the scan; the stand-in job completes it with a signed bundle.
    await page.getByLabel("Role ARN from the stack's outputs").fill(`arn:aws:iam::123456789012:role/${auth.roleName}`);
    await page.getByRole('button', { name: 'Run scan' }).click();
    await expect.poll(() => startedScans.length).toBe(1);
    const scanId = startedScans[0];
    await expect(page.getByRole('button', { name: 'Scan running…' })).toBeDisabled();
    const b: any = JSON.parse(readFileSync('packages/engine-core/test/fixtures/waiq-collector/bundle-poor.json', 'utf8'));
    delete b.log;
    b.collectedBy = 'connector';
    b.digest = bundleDigest(b);
    b.signature = { format: 'waiq-connector-signature', version: 1, scanId, keyId: KEY_ARN, algorithm: 'ECDSA_SHA_256', value: sign('sha256', Buffer.from(connectorSigningInput(scanId, b.digest)), pair.privateKey).toString('base64') };
    await store.update('scan#' + scanId, { status: 'complete', startedAt: '2026-12-20T09:00:05Z', finishedAt: '2026-12-20T09:12:00Z', precheck: 'refused without the external ID',
      accessGrantedAt: '2026-12-20T09:00:06Z', accessExpiresAt: '2026-12-20T10:00:06Z', collector: 'ltm-waiq-collect-aws 0.4.0', permissions: b.permissions,
      counts: { collected: 25, partial: 0, 'not-permitted': 0, 'not-enabled': 0, error: 0 }, rulesRun: b.signals.map((s: any) => s.rule), calls: [], digest: b.digest, bundleHeld: true });
    await store.create({ pk: 'bundle#' + scanId, bundle: JSON.stringify(b), expiresAt: Math.floor(Date.now() / 1000) + 86400 });
    await expect(page.locator('#live-status')).toHaveText('Scan complete.', { timeout: 20_000 });
    await expect(page.locator('.cloud-card .bundles')).toContainText(`AWS: collected 2026-12-20 by LTM's connector (scan ${scanId.slice(0, 8)}; its signature is checked when scored), 25 of 25 checks read`);
    // The page collected the bundle, so the server holds it no longer.
    expect(store.items.has('bundle#' + scanId)).toBe(false);
    expect(store.items.get('scan#' + scanId)).toMatchObject({ bundleHeld: false });
    const [receipt] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download scan receipt' }).click()]);
    expect(JSON.parse(readFileSync(await receipt.path(), 'utf8'))).toMatchObject({ format: 'waiq-scan-receipt', scan: { scanId, status: 'complete' }, access: { checkWithoutExternalId: 'refused without the external ID' } });
    await page.getByRole('button', { name: 'Record that the client deleted the stack' }).click();
    await expect(page.locator('.live-scan')).toContainText('The client reported that the teardown was done');
    expect(store.items.get('scan#' + scanId)!.teardownReportedByClientAt).toBeTruthy();
    await axe(page, 'live scan complete');
    // Scored on the server, which checks the signature.
    await answerAll(page);
    await score(page);
    expect(scored.at(-1)!.status).toBe(200);
    expect(scored.at(-1)!.body.bundles[0].signature.scanId).toBe(scanId);
    await expect(page.locator('section', { has: page.locator('#cloud-result-h') })).toContainText(`AWS: collected 2026-12-20 by LTM's connector, signature verified (scan ${scanId.slice(0, 8)})`);
    expect(world.pageErrors).toEqual([]);
  } finally {
    setScanDeps(null);
    setPublicKeyReader(null);
    delete process.env.WAIQ_SIGNING_KEY_ARN;
  }
});

test('W6b live scan of Azure: choose the cloud, authorise, give the client the setup script, run, load the signed result, teardown', async ({ page, context, world }) => {
  test.setTimeout(120_000);
  await context.route(/\/assets\/runtime-config\.js$/, route => route.fulfill({ contentType: 'application/javascript',
    body: `window.LTM_CONFIG=${JSON.stringify({ apiBase: 'https://test.execute-api.ap-south-1.amazonaws.com', cognito: { region: 'ap-south-1', userPoolId: 'ap-south-1_test', clientId: 'test-client' }, features: { wellArchitectedIqLiveScans: true } })};` }));
  await signedIn(context, { email: EMAIL, token: makeIdToken(EMAIL, 3600, { 'cognito:groups': ['Consultant'] }), role: 'super_admin', permissions: {} });
  const KEY_ARN = 'arn:aws:kms:ap-south-1:000000000000:key/11111111-2222-3333-4444-555555555555';
  const ISSUER = 'https://0a1b2c3d-4e5f-6071-8293-a4b5c6d7e8f9.tokens.sts.global.api.aws';
  const AZURE_ROLE = 'arn:aws:iam::000000000000:role/amplify-ltm-WaiqAzureScanRole-DEF456';
  const TENANT = '72f988bf-86f1-41af-91ab-2d7cd011db47', APP = '3f2e1d0c-9b8a-4776-8554-433221100fed';
  const store = memoryScanStore();
  const started: Record<string, string[]> = { aws: [], azure: [], gcp: [] };
  const builds = (c: string) => ({ async start(id: string) { started[c].push(id); return c + ':' + id; }, async status() { return 'IN_PROGRESS'; } });
  setScanDeps({ store, builds: builds('aws'), now: () => new Date(), principalArn: 'arn:aws:iam::000000000000:role/amplify-ltm-WaiqScanRole-ABC123', signingKeyArn: KEY_ARN,
    federated: { azure: { subject: AZURE_ROLE, builds: builds('azure') }, gcp: { subject: 'arn:aws:iam::000000000000:role/amplify-ltm-WaiqGcpScanRole-GHI789', builds: builds('gcp') } },
    issuer: async () => ISSUER });
  const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  process.env.WAIQ_SIGNING_KEY_ARN = KEY_ARN;
  setPublicKeyReader(async keyId => ({ keyId, spki: new Uint8Array(pair.publicKey.export({ format: 'der', type: 'spki' })), keySpec: 'ECC_NIST_P256', keyUsage: 'SIGN_VERIFY', signingAlgorithms: ['ECDSA_SHA_256'] }));
  for (const method of ['GET', 'POST']) world.on(method, '/api/well-architected-iq/scan', req => lambda(scanHandler, req));
  try {
    await setUp(page, { mode: 'executive', clouds: ['AWS', 'Microsoft Azure', 'Google Cloud'] });
    await expect(page.getByRole('heading', { name: 'Live scan of AWS by LTM (optional)' })).toBeVisible();
    const choice = page.getByLabel('Cloud to scan');
    await expect(choice.locator('option')).toHaveText(['AWS', 'Microsoft Azure', 'Google Cloud']);
    await choice.selectOption('azure');
    await expect(page.getByRole('heading', { name: 'Live scan of Microsoft Azure by LTM (optional)' })).toBeFocused();
    await page.locator('.live-scan summary', { hasText: 'Data handling statement' }).click();
    await expect(page.locator('.live-scan')).toContainText('Azure access tokens it obtains with it can stay valid for up to 90 minutes after issue');
    await expect(page.locator('.live-scan')).toContainText('The Azure activity log records the setup\'s role assignment, not the scan\'s reads');
    await expect(page.locator('.live-scan')).toContainText('AWS Mumbai (ap-south-1), India');
    await axe(page, 'Azure live scan authorisation');
    await page.getByLabel('Microsoft Entra tenant id the client authorised').fill(TENANT);
    await page.getByLabel("Client authoriser's name").fill('Priya Shah');
    await page.getByLabel("Client authoriser's role").fill('Head of Cloud Security');
    await page.getByLabel('The client has seen the read-only permissions the setup script grants').check();
    await page.getByLabel('The client has seen the data handling statement').check();
    await page.getByLabel(/The authoriser can authorise access to every subscription in the tenant/).check();
    await signedForm(page);
    await page.getByLabel(/Is the client, or any entity/).selectOption('no');
    await page.getByRole('button', { name: 'Record authorisation' }).click();
    await expect(page.locator('.live-scan')).toContainText('0 of 5 scans used, billing checks not included');
    await expect(page.getByLabel('Cloud to scan')).toHaveCount(0);
    const auth = [...store.items.values()].find(i => i.kind === 'authorisation')!;
    expect(auth).toMatchObject({ cloud: 'azure', scopeKind: 'tenant' });
    expect(JSON.stringify([...store.items.values()])).not.toContain(TENANT);
    expect(await page.evaluate('window.WELL_ARCHITECTED_IQ.state().liveScan')).toEqual({ cloud: 'azure', authorisationId: auth.authorisationId });
    // Step 2: the setup script trusts LTM's issuer and the Azure scan role.
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download setup script' }).click()]);
    expect(file.suggestedFilename()).toBe(`ltm-waiq-setup-${auth.identityName}.sh`);
    const script = readFileSync(await file.path(), 'utf8');
    expect(script).toContain(`"issuer": "${ISSUER}"`);
    expect(script).toContain(`"subject": "${AZURE_ROLE}"`);
    const [down] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download teardown script' }).click()]);
    expect(readFileSync(await down.path(), 'utf8')).toContain('az ad app delete');
    // Step 3: the ids the script printed; the Azure scan job is started, not the AWS one.
    await page.getByLabel('Tenant id the setup script printed').fill(TENANT);
    await page.getByLabel('App (client) id the setup script printed').fill(APP);
    await page.getByRole('button', { name: 'Run scan' }).click();
    await expect.poll(() => started.azure.length).toBe(1);
    expect(started.aws).toEqual([]);
    const scanId = started.azure[0];
    expect(store.items.get('job#' + scanId)).toMatchObject({ cloud: 'azure', tenantId: TENANT, clientId: APP });
    const b: any = JSON.parse(readFileSync('packages/engine-core/test/fixtures/waiq-collector/bundle-azure-poor.json', 'utf8'));
    delete b.log;
    b.collectedBy = 'connector';
    b.digest = bundleDigest(b);
    b.signature = { format: 'waiq-connector-signature', version: 1, scanId, keyId: KEY_ARN, algorithm: 'ECDSA_SHA_256', value: sign('sha256', Buffer.from(connectorSigningInput(scanId, b.digest)), pair.privateKey).toString('base64') };
    await store.update('scan#' + scanId, { status: 'complete', startedAt: '2026-12-20T09:00:05Z', finishedAt: '2026-12-20T09:10:00Z', precheck: "federated sign-in as the client's app; no secret held",
      accessGrantedAt: '2026-12-20T09:00:40Z', accessExpiresAt: '2026-12-20T09:30:05Z', accessEndedAt: '2026-12-20T09:09:58Z', collector: 'waiq-collect-azure 0.4.0', permissions: b.permissions,
      counts: { collected: b.signals.length, partial: 0, 'not-permitted': 0, 'not-enabled': 0, error: 0 }, rulesRun: b.signals.map((s: any) => s.rule), calls: [], digest: b.digest, bundleHeld: true });
    await store.create({ pk: 'bundle#' + scanId, bundle: JSON.stringify(b), expiresAt: Math.floor(Date.now() / 1000) + 86400 });
    await expect(page.locator('#live-status')).toHaveText('Scan complete.', { timeout: 20_000 });
    await expect(page.locator('.cloud-card .bundles')).toContainText(`Microsoft Azure: collected 2026-12-20 by LTM's connector (scan ${scanId.slice(0, 8)}`);
    expect(store.items.has('bundle#' + scanId)).toBe(false);
    const [receipt] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download scan receipt' }).click()]);
    const rc = JSON.parse(readFileSync(await receipt.path(), 'utf8'));
    expect(rc).toMatchObject({ scope: { cloud: 'azure', kind: 'tenant' }, access: { method: 'federated', signIn: expect.stringContaining('no secret held') }, accessEnded: { signedOutAt: '2026-12-20T09:09:58Z' } });
    expect(JSON.stringify(rc)).not.toContain(TENANT);
    await page.getByRole('button', { name: 'Record that the client ran the teardown' }).click();
    await expect(page.locator('.live-scan')).toContainText('The client reported that the teardown was done');
    await axe(page, 'Azure live scan complete');
    await answerAll(page);
    await score(page);
    expect(scored.at(-1)!.status).toBe(200);
    await expect(page.locator('section', { has: page.locator('#cloud-result-h') })).toContainText(`Microsoft Azure: collected 2026-12-20 by LTM's connector, signature verified (scan ${scanId.slice(0, 8)})`);
    expect(world.pageErrors).toEqual([]);
  } finally {
    setScanDeps(null);
    setPublicKeyReader(null);
    delete process.env.WAIQ_SIGNING_KEY_ARN;
  }
});

test('W6b live scan: Azure and Google Cloud are not offered until outbound identity federation is on', async ({ page, context, world }) => {
  await context.route(/\/assets\/runtime-config\.js$/, route => route.fulfill({ contentType: 'application/javascript',
    body: `window.LTM_CONFIG=${JSON.stringify({ apiBase: 'https://test.execute-api.ap-south-1.amazonaws.com', cognito: { region: 'ap-south-1', userPoolId: 'ap-south-1_test', clientId: 'test-client' }, features: { wellArchitectedIqLiveScans: true } })};` }));
  await signedIn(context, { email: EMAIL, token: makeIdToken(EMAIL, 3600, { 'cognito:groups': ['Consultant'] }), role: 'super_admin', permissions: {} });
  const b = { async start() { return 'x'; }, async status() { return null; } };
  setScanDeps({ store: memoryScanStore(), builds: b, now: () => new Date(), principalArn: 'arn:aws:iam::000000000000:role/amplify-ltm-WaiqScanRole-ABC123', signingKeyArn: 'k',
    federated: { azure: { subject: 'arn:aws:iam::000000000000:role/a', builds: b }, gcp: { subject: 'arn:aws:iam::000000000000:role/g', builds: b } }, issuer: async () => null });
  for (const method of ['GET', 'POST']) world.on(method, '/api/well-architected-iq/scan', req => lambda(scanHandler, req));
  try {
    await setUp(page, { mode: 'executive', clouds: ['Microsoft Azure', 'Google Cloud'] });
    await expect(page.getByRole('heading', { name: 'Cloud data (optional)' })).toBeVisible();
    await expect.poll(() => world.calls.filter(c => c.includes('/api/well-architected-iq/scan')).length).toBeGreaterThan(0);
    await expect(page.locator('.live-scan')).toHaveCount(0);
    await setUp(page, { mode: 'executive', clouds: ['AWS', 'Google Cloud'] });
    await expect(page.getByRole('heading', { name: 'Live scan of AWS by LTM (optional)' })).toBeVisible();
    await expect(page.getByLabel('Cloud to scan')).toHaveCount(0);
  } finally {
    setScanDeps(null);
  }
});

test('W6a live scan: not shown where live scans are off', async ({ page, world }) => {
  await setUp(page, { mode: 'executive', clouds: ['AWS'] });
  await expect(page.getByRole('heading', { name: 'Cloud data (optional)' })).toBeVisible();
  await expect(page.locator('.live-scan')).toHaveCount(0);
  expect(world.calls.filter(c => c.includes('/api/well-architected-iq/scan'))).toEqual([]);
});

test('W3b cloud data: AWS and Azure collector files together, each shown against its own cloud', async ({ page, world }) => {
  test.setTimeout(120_000);
  await setUp(page, { mode: 'executive', clouds: ['AWS', 'Microsoft Azure'] });
  await expect(page.locator('.cloud-card')).toContainText('in Azure Cloud Shell: python3 collect-azure.py');
  await expect(page.locator('.cloud-card a[href$="azure-read-access.json"]')).toHaveCount(1);
  await page.locator('#load-bundle').setInputFiles('packages/engine-core/test/fixtures/waiq-collector/bundle-poor.json');
  await page.locator('#load-bundle').setInputFiles('packages/engine-core/test/fixtures/waiq-collector/bundle-azure-poor.json');
  await expect(page.locator('.cloud-card .bundles li')).toHaveCount(2);
  await answerAll(page);
  await score(page);
  const sent = scored.at(-1)!;
  expect(sent.status).toBe(200);
  expect(sent.body.bundles.map((b: any) => b.cloud).sort()).toEqual(['aws', 'azure']);
  const notes = page.locator('#cloud-result-h ~ ul.small li');
  await expect(page.getByText(/^Microsoft Azure: collected 2026-12-20/)).toBeVisible();
  await expect(page.locator('section', { has: page.locator('#cloud-result-h') })).toContainText('(Microsoft Azure): Cloud data allows at most level 1');   // SEC-09: log export, not Defender (D1)
  expect(await notes.count()).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Back to questions' }).click();
  await page.locator('nav.steps button', { hasText: 'Security' }).click();
  const box = page.locator('#card-SEC-09-Q1 .cloud-data');
  await expect(box).toContainText('AWS: Multi-Region trail logging: no');
  await expect(box).toContainText('Microsoft Azure: 2 of 2 subscriptions have no Defender for Cloud plan on');
  await axe(page, 'questions with two clouds of cloud data');
  expect(world.pageErrors).toEqual([]);
});

test('W3c cloud data: collector files from all four clouds, each shown against its own cloud', async ({ page, world }) => {
  test.setTimeout(120_000);
  await setUp(page, { mode: 'executive', clouds: ['AWS', 'Microsoft Azure', 'Google Cloud', 'Oracle Cloud (OCI)'] });
  await expect(page.locator('.cloud-card')).not.toContainText('collector to follow');
  await expect(page.locator('.cloud-card a[href$="gcp-read-access.json"]')).toHaveCount(1);
  await expect(page.locator('.cloud-card a[href$="oci-read-policy.json"]')).toHaveCount(1);
  for (const f of ['bundle-poor.json', 'bundle-azure-poor.json', 'bundle-gcp-poor.json', 'bundle-oci-poor.json']) {
    await page.locator('#load-bundle').setInputFiles('packages/engine-core/test/fixtures/waiq-collector/' + f);
  }
  await expect(page.locator('.cloud-card .bundles li')).toHaveCount(4);
  await expect(page.locator('.cloud-card a[href$="aws-billing-policy.json"]')).toHaveText('billing permissions');
  await expect(page.locator('.cloud-card')).toContainText(/--engagement-key [0-9a-f]{24}; add --billing to run the billing checks too/);
  await expect(page.locator('.cloud-card .bundles li').first()).toContainText('billing granted');
  await answerAll(page);
  await score(page);
  const sent = scored.at(-1)!;
  expect(sent.status).toBe(200);
  expect(sent.body.bundles.map((b: any) => b.cloud).sort()).toEqual(['aws', 'azure', 'gcp', 'oci']);
  const result = page.locator('section', { has: page.locator('#cloud-result-h') });
  // Practice review (D1): Cloud Guard, MFA and security lists inform only, and public buckets cap at 3, so OCI no longer
  // bounds an answer at 2 among the executive questions.
  await expect(result).not.toContainText('(Oracle Cloud (OCI)): Cloud data allows');
  await expect(result).toContainText('4 of 4 buckets are public.Levels 0 to 3');
  await expect(result).toContainText('(Google Cloud): Cloud data allows at most level 1');
  await page.getByRole('button', { name: 'Back to questions' }).click();
  await page.locator('nav.steps button', { hasText: 'Security' }).click();
  const box = page.locator('#card-SEC-09-Q1 .cloud-data');
  await expect(box).toContainText('Google Cloud: Data Access audit logs are on for all services in 1 of 2 projects');
  await expect(box).toContainText('Oracle Cloud (OCI): Cloud Guard enabled: no; audit logs kept 90 days');
  await axe(page, 'questions with four clouds of cloud data');
  expect(world.pageErrors).toEqual([]);
});

test('W4b reports: consultant and client report, backlog and SOW draft, built on the server from the current answers', async ({ page, world }) => {
  test.setTimeout(150_000);
  const reports: Array<{ query: Record<string, string>; body: any; status: number; checks?: string }> = [];
  world.on('POST', '/api/well-architected-iq/report', async req => {
    const r = await reportHandler({
      rawPath: req.path, headers: {}, queryStringParameters: req.query,
      requestContext: { requestId: 'e2e', http: { method: 'POST' }, authorizer: { jwt: { claims: req.claims } } },
      body: JSON.stringify(req.body), isBase64Encoded: false
    } as any) as any;
    reports.push({ query: req.query, body: req.body, status: r.statusCode, checks: r.headers['X-Report-Checks'] });
    if (r.statusCode !== 200) return { status: r.statusCode, body: JSON.parse(r.body) };
    return { status: 200, body: null, raw: { body: Buffer.from(r.body, r.isBase64Encoded ? 'base64' : 'utf8'), headers: { 'content-type': r.headers['Content-Type'], 'content-disposition': r.headers['Content-Disposition'] } } };
  });
  await setUp(page, { mode: 'executive', clouds: ['AWS', 'Microsoft Azure'], client: 'Example Bank' });
  // One pillar only, so questions stay blank: the client report is closed.
  const cards = page.locator('section.question');
  for (let k = 0; k < await cards.count(); k++) await cards.nth(k).locator('label.option').nth(2).click();
  await score(page);
  await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download report (client)' })).toBeDisabled();
  await expect(page.locator('#report-blocked')).toContainText('every asked question answered');

  const pdf = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download report (consultant)' }).click();
  const file = await pdf;
  expect(file.suggestedFilename()).toMatch(/^well-architected-iq-report-example-bank-\d{4}-\d{2}-\d{2}\.pdf$/);
  expect(readFileSync(await file.path()).subarray(0, 5).toString()).toBe('%PDF-');
  await expect(page.locator('#report-status')).toContainText('Downloaded');
  const sent = reports.at(-1)!;
  expect(sent.status).toBe(200);
  expect(sent.checks).toMatch(/^pass /);
  expect(sent.query).toEqual({ format: 'pdf', view: 'consultant' });
  expect(sent.body.report).toEqual({ client: 'Example Bank' });
  expect(Object.keys(sent.body.answers).length).toBeGreaterThan(0);

  const sow = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download SOW draft' }).click();
  expect((await sow).suggestedFilename()).toMatch(/^well-architected-iq-sow-draft-example-bank-/);

  // Answer everything: the client report opens, and the client view offers only the client files.
  await page.getByRole('button', { name: 'Back to questions' }).click();
  await answerAll(page);
  await score(page);
  await expect(page.getByRole('button', { name: 'Download report (client)' })).toBeEnabled();
  // Not yet released (W4c J9): refused until the consultant ticks the internal pilot.
  await page.getByRole('button', { name: 'Download report (client)' }).click();
  await expect(page.locator('#report-status')).toContainText('not yet released');
  expect(reports.at(-1)!.status).toBe(409);
  await page.getByLabel(/Internal pilot/).check();
  // The client edition names its preparer and reviewer (W4c re-check M3).
  await page.getByRole('button', { name: 'Download report (client)' }).click();
  await expect(page.locator('#report-status')).toContainText('Prepared by');
  expect(reports.at(-1)!.status).toBe(409);
  await page.getByLabel('Prepared by (LTM)').fill('A. Consultant');
  await page.getByLabel('Reviewed by (LTM)').fill('B. Reviewer, Cloud practice');
  await page.getByLabel('Reviewed by (LTM)').blur();
  const client = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download report (client)' }).click();
  expect((await client).suggestedFilename()).toMatch(/-client-internal-pilot\.pdf$/);
  expect(reports.at(-1)!.query).toEqual({ format: 'pdf', view: 'client' });
  expect(reports.at(-1)!.body.report).toMatchObject({ pilot: true, preparedBy: 'A. Consultant', reviewedBy: 'B. Reviewer, Cloud practice' });

  await page.getByRole('button', { name: 'Show client view' }).click();
  await expect(page.getByRole('button', { name: 'Show consultant view' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download report (consultant)' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Download SOW draft' })).toHaveCount(0);
  const csv = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backlog (CSV)' }).click();
  const csvFile = await csv;
  expect(csvFile.suggestedFilename()).toMatch(/^well-architected-iq-backlog-example-bank-.*-client-internal-pilot\.csv$/);
  const text = readFileSync(await csvFile.path(), 'utf8');
  expect(text.split('\r\n')[0]).toContain('Internal pilot – not for issue. LTM planning estimates; not a compliance verdict; confidential.');
  expect(text.split('\r\n')[1]).toContain('Priority,Ref,Wave,Severity');
  expect(text.split('\r\n')[1]).not.toContain('Cloud data');
  expect(text).not.toMatch(/\b(?:OPS|SEC|REL|PERF|COST|SUS|AUTO|AIR)-\d{2}\b/);
  await axe(page, 'result with reports');
  expect(world.pageErrors).toEqual([]);
});

test('W4b reports: a server refusal is shown in the status line', async ({ page, world }) => {
  world.on('POST', '/api/well-architected-iq/report', async () => ({ status: 422, body: { ok: false, error: 'report_checks_failed', message: 'The report did not pass its checks.' } }));
  await setUp(page, { mode: 'executive', clouds: ['AWS'] });
  await score(page);
  await page.getByRole('button', { name: 'Download report (consultant)' }).click();
  await expect(page.locator('#report-status')).toContainText('The report did not pass its checks.');
});
