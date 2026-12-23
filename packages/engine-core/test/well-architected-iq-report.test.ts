/**
 * Well-Architected IQ report (W4b; W4-DESIGN.md sections 3, 5 and 8): both editions of every reference scenario pass
 * the report checks; the report never changes a score; the client edition holds no cloud data, internal IDs or withheld
 * figures; the plan follows the wave and dependency rules; the backlog matches the plan; the PDF renders.
 * W4c (decisions J1-J13): the plan rules (a critical finding starts in Now, quick wins start in Now, Unknowns are
 * find-out work, dependencies share a cloud and wait for the milestone), neutral references, the release gate with the
 * internal-pilot override, the backlog notice and checks, and the coverage notices.
 * To change the approved report outline on purpose: UPDATE_GOLDEN=1 npx vitest run well-architected-iq-report.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { evaluateWellArchitectedIq, clientView, baseWave, type WaiqResult } from '../src/accelerators/well-architected-iq';
import { wellArchitectedIqReport, wellArchitectedIqBacklog, wellArchitectedIqSow, resolveWaiqTrace, clientIssueBlockers, executionGaps, PRODUCT, PILOT_MARK, BACKLOG_NOTICE } from '../src/accelerators/well-architected-iq/report';
import { WAIQ_DELIVERY } from '../src/accelerators/well-architected-iq/delivery';
import { planId } from '../src/accelerators/well-architected-iq/plan';
import { checkWellArchitectedIqReport, checkWellArchitectedIqBacklog, checkWellArchitectedIqSow } from '../src/report-checks/accelerators';
import { runReportChecks } from '../src/report-checks';
import { walkSegments, format, text, type ReportDocument } from '../src/report/model';
import { renderPdf } from '../src/report/pdf';
import { toCsv } from '../src/report/csv';
import { SCENARIOS } from './fixtures/well-architected-iq-scenarios';
import type { WaiqInput } from '../src/accelerators/well-architected-iq';

const TODAY = '2026-12-22';
const OPTS = { client: 'Example Client', preparedBy: 'LTM consultant', dataProvidedBy: 'Example Client' };
const RESULTS = Object.fromEntries(Object.entries(SCENARIOS).map(([k, v]) => [k, evaluateWellArchitectedIq(v)])) as Record<string, WaiqResult>;
/** Until counsel approves the notices and the library is released, a client edition is an internal pilot (J9). */
const build = (r: WaiqResult, view: 'client' | 'consultant') => wellArchitectedIqReport(r, { ...OPTS, view, pilot: view === 'client' });
/** A cloud-data scenario (H8): WS10's answers with the recorded poorly run AWS account bundle. */
const BUNDLE = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'waiq-collector', 'bundle-poor.json'), 'utf8'));
RESULTS['WS-CD WS10 answers with AWS cloud data'] = evaluateWellArchitectedIq({ ...(SCENARIOS['WS10 realistic mid-maturity estate, one cloud'] as WaiqInput), bundles: [BUNDLE] } as WaiqInput);
const docText = (d: ReportDocument) => {
  const out: string[] = [d.meta.title, d.meta.subtitle];
  walkSegments(d, s => out.push(typeof s === 'string' ? s : s.text));
  for (const s of d.sections) { out.push(s.title); for (const b of s.blocks) { if (b.kind === 'subheading') out.push(b.text); if (b.kind === 'heatmap') for (const row of b.rows) out.push(row.label, ...row.cells.map(c => `${c.label} ${c.note ?? ''}`)); } }
  return out.join('\n');
};

describe('Well-Architected IQ report: every scenario, both editions', () => {
  for (const [name, r] of Object.entries(RESULTS)) {
    it(`${name}: consultant edition passes the report checks`, () => {
      const res = checkWellArchitectedIqReport(build(r, 'consultant'), r, 'consultant', TODAY);
      expect(res.failures).toEqual([]);
    });
    if (r.readyForClient) it(`${name}: client edition passes the report checks`, () => {
      const res = checkWellArchitectedIqReport(build(r, 'client'), r, 'client', TODAY);
      expect(res.failures).toEqual([]);
    });
    it(`${name}: both backlog files and the SOW pass their checks (D1, D3)`, () => {
      expect(checkWellArchitectedIqBacklog(wellArchitectedIqBacklog(r, 'consultant'), 'consultant', TODAY).failures).toEqual([]);
      if (r.readyForClient) expect(checkWellArchitectedIqBacklog(wellArchitectedIqBacklog(r, 'client'), 'client', TODAY).failures).toEqual([]);
      expect(checkWellArchitectedIqSow(wellArchitectedIqSow(r, OPTS), r, TODAY).failures).toEqual([]);
    });
  }
});

describe('Well-Architected IQ report: rules', () => {
  it('prints maturity as one decimal of 4, never rounded up', () => {
    expect(format(2.4, 'maturity')).toBe('2.4 of 4');
    expect(format(2.49, 'maturity')).toBe('2.4 of 4');
    expect(format(4, 'maturity')).toBe('4.0 of 4');
    expect(format(0, 'maturity')).toBe('0.0 of 4');
  });

  it('never changes a score: building the report leaves the result as it was', () => {
    for (const r of Object.values(RESULTS)) {
      const before = JSON.stringify(r);
      build(r, 'consultant'); build(r, 'client'); wellArchitectedIqBacklog(r, 'client');
      expect(JSON.stringify(r)).toBe(before);
    }
  });

  it('shows every traced number as the shared formatter writes it', () => {
    for (const r of Object.values(RESULTS)) for (const view of ['client', 'consultant'] as const) walkSegments(build(r, view), s => {
      if (typeof s === 'string' || !s.trace) return;
      expect(s.text).toBe(format(s.trace.value, s.trace.unit));
      const want = resolveWaiqTrace(r, view, s.trace.field);
      expect(want, s.trace.field).toBeDefined();
    });
  });

  it('keeps the client edition free of cloud data and the consultant-only appendices', () => {
    const r = RESULTS['WS10 realistic mid-maturity estate, one cloud'];
    const d = build(r, 'client');
    expect(d.sections.map(s => s.id)).not.toContain('sow');
    expect(d.sections.map(s => s.id)).not.toContain('consultant');
    expect(d.sections.map(s => s.id)).not.toContain('cloud-data');
    expect(docText(d)).not.toMatch(/Cloud data: /);
  });

  it('withholds every score and level in the client edition when information is insufficient (R10, V1)', () => {
    const r = RESULTS['WS5 every answer Unknown'];
    expect(r.overall.sufficient).toBe(false);
    const d = build(r, r.readyForClient ? 'client' : 'consultant');
    if (!r.readyForClient) return;
    walkSegments(d, s => { if (typeof s !== 'string' && s.trace) expect(s.trace.unit, s.trace.field).not.toBe('maturity'); });
    expect(docText(d)).toMatch(/Insufficient information to score/);
  });

  it('uses the brief layout for executive mode and the full report for workshops (H2)', () => {
    const ex = build(RESULTS['WS4 executive mode, estate, GCC bank'], 'consultant');
    expect(ex.meta.layout).toBe('brief');
    expect(ex.sections.map(s => s.id)).toEqual(['summary', 'posture', 'priorities', 'roadmap', 'help', 'methodology', 'sow', 'consultant']);
    const ws = build(RESULTS['WS10 realistic mid-maturity estate, one cloud'], 'consultant');
    expect(ws.meta.layout).toBeUndefined();
    expect(ws.sections.map(s => s.id)).toEqual(['summary', 'posture', 'assessment', 'compliance', 'priorities', 'roadmap', 'help', 'methodology',
      'findings', 'alignment', 'execution', 'calculation', 'assumptions', 'sources', 'sow', 'consultant']);
    expect(ws.sections.find(s => s.id === 'compliance')!.title).toBe('Framework alignment and coverage');
    expect(ws.sections.filter(s => !s.appendix).map(s => s.id)).not.toContain('execution');
    expect(ws.meta.product).toBe(PRODUCT);
  });

  it('shows no money anywhere (H3)', () => {
    for (const r of Object.values(RESULTS)) expect(docText(build(r, 'consultant'))).not.toMatch(/(?:USD|EUR|GBP|INR|\$|€|£)\s?\d/);
  });

  it('places each finding by the wave rules; a critical finding and a quick win start in Now; prerequisites share a cloud (H4, J2, J3, A5)', () => {
    for (const r of Object.values(RESULTS)) {
      const items = r.delivery.items;
      expect(items.length).toBe(r.findings.length);
      for (const i of items) {
        const f = r.findings.find(x => planId(x) === i.id)!;
        const base = WAIQ_DELIVERY.waves.find(w => w.id === (i.pulledBy.length ? 'now' : baseWave(f)))!;
        if (!i.quickWin) expect(i.startMonth, i.id).toBeGreaterThanOrEqual(base.months[0]);
        if (!i.after.length && !i.interim) expect(i.wave, i.id).toBe(i.quickWin ? 'now' : base.id);
        if (i.severity === 'Critical' && !i.discovery) expect(i.wave, i.id).toBe('now');
        if (i.quickWin) expect(i.wave, i.id).toBe('now');
        expect(i.startQuarter).toBe(Math.ceil(i.startMonth / 3));
        expect(i.beyondHorizon).toBe(i.startMonth > 18);
        for (const a of i.after) {
          const p = items.find(x => x.id === a)!;
          expect(p.clouds.some(c => i.clouds.includes(c)), `${i.id} after ${a}`).toBe(true);
          expect(i.interim ? i.interim.fullFixMonth : i.startMonth, `${i.id} after ${a}`).toBeGreaterThanOrEqual(p.startMonth + p.durationMonths[0]);
        }
      }
    }
  });

  it('starts critical disaster recovery testing in Now, with a first step, and pulls its prerequisite in (J2)', () => {
    for (const k of ['WS2 AWS and Azure estate, Azure weaker', 'WS10 realistic mid-maturity estate, one cloud']) {
      const items = RESULTS[k].delivery.items;
      for (const i of items.filter(x => x.control === 'REL-04' && x.severity === 'Critical' && !x.discovery)) {
        expect(i.wave, k).toBe('now');
        if (i.after.length) {
          expect(i.interim, k).not.toBeNull();
          for (const a of i.after) expect(items.find(x => x.id === a)!.wave, `${k} ${a}`).toBe('now');
        }
      }
    }
    expect(WAIQ_DELIVERY.records.find(d => d.control === 'REL-04')!.dependsOn).toEqual(['REL-01']);
  });

  it('turns Unknown answers into find-out work with no dependencies and no quick win (A3, J7)', () => {
    const r = RESULTS['WS5 every answer Unknown'];
    for (const i of r.delivery.items) {
      expect(i.discovery).toBe(true);
      expect(i.after).toEqual([]);
      expect(i.quickWin).toBe(false);
      expect(i.offering).toBe('OFF.CLOUD.DISCOVERY');
      expect(i.wave).toBe(i.capsPillar ? 'now' : 'next');
    }
    const d = build(r, 'consultant');
    expect(d.sections.find(s => s.id === 'roadmap')!.title).toBe('Discovery plan');
    expect(docText(d)).toMatch(/A read-only check/);
  });

  it('gives each control one neutral reference, in priority order, and no control ID in the client files (J4)', () => {
    for (const r of Object.values(RESULTS)) {
      const seen = new Map<string, string>();
      for (const i of r.delivery.items) {
        if (seen.has(i.control)) expect(i.ref).toBe(seen.get(i.control));
        else expect(i.ref).toBe(`F-${String(seen.size + 1).padStart(2, '0')}`);
        seen.set(i.control, i.ref);
      }
      if (!r.readyForClient) continue;
      expect(toCsv(wellArchitectedIqBacklog(r, 'client'))).not.toMatch(/\b(?:OPS|SEC|REL|PERF|COST|SUS|AUTO|AIR)-\d{2}\b/);
    }
  });

  it('routes to FinOps IQ, Resilience IQ, Sovereign IQ and Modernization IQ only when their conditions hold (C4, C6, J12)', () => {
    for (const r of Object.values(RESULTS)) {
      const cost = r.pillars.find(p => p.id === 'COST')!;
      const ov = r.coverage.overlaysNotApplied;
      expect(r.delivery.routes.some(x => x.id === 'REF.FINOPS_IQ')).toBe(!!(cost.rated && cost.score !== null && cost.score < 2));
      expect(r.delivery.routes.some(x => x.id === 'REF.RESILIENCE_IQ')).toBe(r.findings.some(f => ['REL-01', 'REL-03', 'REL-04', 'REL-11'].includes(f.control)));
      expect(r.delivery.routes.some(x => x.id === 'REF.SOVEREIGN_IQ')).toBe(ov.some(o => o.kind === 'region' || ['bfsi', 'healthcare', 'public-sector'].includes(o.value)));
      expect(r.delivery.routes.some(x => x.id === 'REF.MODERNIZATION_IQ')).toBe(r.findings.some(f => f.answer !== 'unknown' && ['SUS-04', 'PERF-02', 'SEC-04'].includes(f.control)));
      for (const rt of r.delivery.routes) expect(rt.reason).not.toMatch(/level \d/i);
    }
    const ws4 = RESULTS['WS4 executive mode, estate, GCC bank'];
    expect(ws4.delivery.routes.map(x => x.id)).toContain('REF.SOVEREIGN_IQ');
    expect(docText(build(ws4, 'client'))).toMatch(/Sovereign IQ does not yet cover Saudi Arabia/);
    expect(RESULTS['WS16 crawl FinOps estate split 90/10'].delivery.routes.map(x => x.id)).toContain('REF.FINOPS_IQ');
  });

  it('writes one backlog row per finding per cloud, in plan order, with a verification step', () => {
    for (const r of Object.values(RESULTS)) {
      const b = wellArchitectedIqBacklog(r, 'consultant');
      expect(b.rows.length).toBe(r.delivery.items.reduce((a, i) => a + i.clouds.length, 0));
      const v = b.header.indexOf('Verification');
      for (const row of b.rows) expect(String(row[v]).length, String(row[1])).toBeGreaterThan(0);
      const client = wellArchitectedIqBacklog(r, 'client');
      expect(client.header).not.toContain('Cloud data');
    }
    const csv = toCsv(wellArchitectedIqBacklog(RESULTS['WS2 AWS and Azure estate, Azure weaker'], 'client'));
    expect(csv.startsWith(`\uFEFF${BACKLOG_NOTICE}\r\nPriority,Ref,Wave,Severity,Finding`)).toBe(true);
    // WS5 (every answer Unknown): the client backlog is find-out work only (H8).
    const ws5 = RESULTS['WS5 every answer Unknown'];
    if (ws5.readyForClient) for (const row of wellArchitectedIqBacklog(ws5, 'client').rows) expect(row).toContain('Find out first');
  });

  it('refuses a client edition until it is released: the gates and the pilot marking (J8, J9)', () => {
    const r = RESULTS['WS10 realistic mid-maturity estate, one cloud'];
    const blockers = clientIssueBlockers(r);
    expect(blockers.join(' ')).toMatch(/Counsel has not yet approved/);
    expect(blockers.join(' ')).toMatch(/delivery library \(1\.1\.0\) is a draft/);
    if (executionGaps(r).length) expect(blockers.join(' ')).toMatch(/Technical execution is not yet written/);
    const unmarked = wellArchitectedIqReport(r, { ...OPTS, view: 'client' });
    expect(checkWellArchitectedIqReport(unmarked, r, 'client', TODAY).failures.map(f => f.detail)).toContain(`required notice missing: "${PILOT_MARK}"`);
    const pilot = build(r, 'client');
    expect(pilot.meta.status).toContain(PILOT_MARK);
    expect(pilot.meta.footer).toContain(PILOT_MARK);
  });

  it('keeps cloud data in the consultant edition only, with a cloud-data scenario (H8)', () => {
    const r = RESULTS['WS-CD WS10 answers with AWS cloud data'];
    expect(r.cloudData).toBeTruthy();
    const con = build(r, 'consultant');
    expect(con.sections.map(s => s.id)).toContain('cloud-data');
    expect(docText(con)).toMatch(/re-running it gives an indication/);
    if (r.readyForClient) expect(build(r, 'client').sections.map(s => s.id)).not.toContain('cloud-data');
  });

  it('catches a github.com address hidden by line-break hints, and allows the provider-owned organisation (D2, J13)', () => {
    const doc = build(RESULTS['WS10 realistic mid-maturity estate, one cloud'], 'client');
    const rules = { requiredSections: [], requiredNotices: [], resolve: () => undefined };
    const add = (t: string) => ({ ...doc, sections: [...doc.sections, { id: 'x', title: 'X', blocks: [{ kind: 'paragraph' as const, segs: [t] }] }] });
    expect(runReportChecks(add('https://github\u200B.com/\u200Bsomeone/\u200Brepo'), 'client', rules, TODAY).failures.map(f => f.check)).toContain('R5');
    expect(runReportChecks(add('https://github.com/oci-landing-zones/terraform-oci-core-landingzone'), 'client', rules, TODAY).failures.filter(f => /github/.test(f.detail))).toEqual([]);
  });

  it('forbids verdict words in the client edition (H1)', () => {
    const doc = build(RESULTS['WS10 realistic mid-maturity estate, one cloud'], 'client');
    const r = RESULTS['WS10 realistic mid-maturity estate, one cloud'];
    const bad = { ...doc, sections: [...doc.sections.slice(0, 1), { ...doc.sections[1], blocks: [...doc.sections[1].blocks, { kind: 'paragraph' as const, segs: ['The estate is compliant.'] }] }, ...doc.sections.slice(2)] };
    expect(checkWellArchitectedIqReport(bad, r, 'client', TODAY).failures.map(f => f.detail).join(' ')).toMatch(/compliant/);
  });

  it('renders the PDF for a workshop and an executive report', async () => {
    for (const k of ['WS2 AWS and Azure estate, Azure weaker', 'WS4 executive mode, estate, GCC bank']) {
      const pdf = await renderPdf(build(RESULTS[k], 'client'));
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
      expect(pdf.length).toBeGreaterThan(10_000);
    }
  }, 60_000);
});

/** What the report golden keeps: the outline, the plan and the backlog size, not every word. */
function outline(r: WaiqResult) {
  const d = build(r, 'consultant');
  return {
    sections: d.sections.map(s => s.id),
    waves: Object.fromEntries(r.delivery.waves.map(w => [w.id, w.items])),
    starts: r.delivery.items.map(i => `${i.ref} ${i.id} ${i.discovery ? 'find out' : i.effort} m${i.startMonth}${i.interim ? ` full fix m${i.interim.fullFixMonth}` : ''}${i.after.length ? ` after ${i.after.join(',')}` : ''}${i.quickWin ? ' quick win' : ''}${i.beyondHorizon ? ' beyond 18' : ''}`),
    capacity: r.delivery.capacityWarnings.map(w => `${w.ownerRole} q${w.quarter} ${w.count}`),
    executionGaps: executionGaps(r),
    decisions: r.delivery.topDecisions.map(x => x.decision),
    routes: r.delivery.routes.map(x => x.id),
    backlogRows: wellArchitectedIqBacklog(r, 'consultant').rows.length,
    clientReady: r.readyForClient,
    summary: text((d.sections[0].blocks[0] as any).segs)
  };
}

describe('Well-Architected IQ report golden', () => {
  const actual = Object.fromEntries(Object.entries(RESULTS).map(([k, r]) => [k, outline(r)]));
  const file = join(__dirname, 'golden', 'well-architected-iq-report.json');
  if (process.env.UPDATE_GOLDEN) writeFileSync(file, JSON.stringify(actual, null, 2) + '\n');
  it('matches the approved report outline', () => {
    expect(existsSync(file), 'run UPDATE_GOLDEN=1 npx vitest run well-architected-iq-report').toBe(true);
    expect(actual).toEqual(JSON.parse(readFileSync(file, 'utf8')));
  });
});
