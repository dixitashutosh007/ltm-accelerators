/**
 * Modular design, step 2 (18 Dec 2026): reports keep up with question edits. report-links.json lists every place outside
 * the bank that depends on a particular question; scripts/check-cost-iq-report-links.cjs fails an edit that would break
 * one, naming the section, and the bank build runs it. The seven reference clients' reports are rendered and checked here
 * on every change, so a question edit that makes a report fail its checks is caught before merge.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { costIqReport, type CostIqReportInput, type CostIqResult } from '../src/accelerators/cost-iq/report';
import { checkCostIqReport } from '../src/report-checks/accelerators';

const require = createRequire(import.meta.url);
const links = require('../../../scripts/check-cost-iq-report-links.cjs');
const build = require('../../../scripts/build-cost-iq-bank.cjs');
const adapter = require('../src/accelerators/cost-iq/evaluate.cjs');
const master = JSON.parse(readFileSync(build.MASTER, 'utf8'));
const LINKS = JSON.parse(readFileSync(links.LINKS, 'utf8'));
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const REPORT = 'packages/engine-core/src/accelerators/cost-iq/report.ts';

describe('Cost IQ report links', () => {
  it('every report dependency on a question holds for the current bank', () => {
    expect(links.checkLinks(master).problems).toEqual([]);
  });

  it('names each retired question a file still depends on, with its reason, never passing it silently', () => {
    const { retired } = links.checkLinks(master);
    expect(retired.map((r: any) => r.id).sort()).toEqual(['ADP-29', 'ADP-35', 'ADP-44', 'ADP-50']);
    for (const r of retired) expect(r.why.length, r.id).toBeGreaterThan(20);
  });

  it('retiring a question a report section needs fails, naming the file and the section', () => {
    const bank = clone(master);
    bank.questions = bank.questions.filter((q: any) => q.id !== 'CORE-05');
    bank.settings.selection.retired.questions.push('CORE-05');
    const { problems } = links.checkLinks(bank);
    expect(problems).toContain(`${REPORT} (What the spend figure includes): needs CORE-05, which is retired`);
    expect(problems.some((p: string) => p.startsWith('Accelerators/cost-iq-v10.html'))).toBe(true);
  });

  it('removing an option a section relies on fails, naming the option', () => {
    const bank = clone(master);
    const q = bank.questions.find((x: any) => x.id === 'CORE-05');
    q.options = q.options.filter((o: any) => o.id !== 'OTHER');
    expect(links.checkLinks(bank).problems).toEqual([`${REPORT} (What the spend figure includes): needs option OTHER on CORE-05, which CORE-05 no longer has`]);
  });

  it('code that starts naming a question without declaring it fails, and so does a declaration the code no longer needs', () => {
    const read = (f: string) => readFileSync(join(__dirname, '../../..', f), 'utf8');
    const added = links.checkLinks(master, LINKS, (f: string) => f === REPORT ? read(f) + "\nconst x = answers['ADP-99'];" : read(f));
    expect(added.problems).toEqual([`${REPORT}: names ADP-99, which report-links.json does not list for it`]);
    const stale = links.checkLinks(master, LINKS, (f: string) => f === REPORT ? read(f).replaceAll('CTX-05', 'CTX-0X') : read(f));
    expect(stale.problems).toEqual([`${REPORT}: report-links.json lists CTX-05, which the file no longer names`]);
  });

  it('a retired question listed as retired but still asked fails', () => {
    const l = clone(LINKS);
    l.files['packages/engine-core/src/accelerators/cost-iq/plausibility.ts'].retired.push({ id: 'CORE-12', why: 'wrongly listed' });
    expect(links.checkLinks(master, l).problems.some((p: string) => p.includes('CORE-12 is listed as retired but is still asked'))).toBe(true);
  });

  it('the bank build refuses a source edit that breaks a report link', () => {
    const src = (f: string) => JSON.parse(readFileSync(join(build.SOURCE, f), 'utf8'));
    const s = { questions: src('questions.json'), scoring: src('scoring.json'), framework: src('framework.json') };
    s.questions.questions = s.questions.questions.filter((q: any) => q.id !== 'CORE-04');
    delete s.scoring.questions['CORE-04'];
    const { problems } = links.checkLinks(build.compose(s));
    expect(problems.some((p: string) => p.includes('(Client situation): needs CORE-04, which is not in the bank'))).toBe(true);
  });
});

describe('Cost IQ reference reports render and pass their checks', () => {
  const goldens = JSON.parse(readFileSync(join(__dirname, '../../../docs/cio-readiness/cost-iq/goldens.json'), 'utf8'));
  const AREAS: string[] = master.settings.selection.defaultAreas, scope = { selectedAreas: AREAS };
  for (const c of goldens.clients) it(`${c.id}: both editions`, () => {
    const answers = c.answers;
    const i: CostIqReportInput = { result: adapter.evaluateCostIq({ answers, scope }) as CostIqResult, answers, selectedAreas: AREAS, scope: adapter.scopeCounts({ answers, scope }), assessmentDate: '2026-12-18', currency: 'GBP', finops: null, finopsLinkedAt: null };
    for (const view of ['consultant', 'client'] as const) {
      const doc = costIqReport(i, { client: 'Example Client', preparedBy: 'LTM consultant', dataProvidedBy: 'Example Client', view });
      expect(checkCostIqReport(doc, i, view, '2026-12-18').failures, view).toEqual([]);
    }
  });
});
