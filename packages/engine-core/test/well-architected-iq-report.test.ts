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
import { evaluateWellArchitectedIq, clientView, baseWave, fullFixStart, RULES, type WaiqResult } from '../src/accelerators/well-architected-iq';
import { wellArchitectedIqReport, wellArchitectedIqBacklog, wellArchitectedIqSow, resolveWaiqTrace, clientIssueBlockers, executionGaps, PRODUCT, PILOT_MARK, BACKLOG_NOTICE, formatMaturity, formatWaiq } from '../src/accelerators/well-architected-iq/report';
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
const OPTS = { client: 'Example Client', preparedBy: 'A. Consultant', reviewedBy: 'B. Reviewer, Cloud practice', dataProvidedBy: 'Example Client' };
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
    expect(formatMaturity(2.4)).toBe('2.4 of 4');
    expect(formatMaturity(2.49)).toBe('2.4 of 4');
    expect(formatMaturity(4)).toBe('4.0 of 4');
    expect(formatMaturity(0)).toBe('0.0 of 4');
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
      expect(s.text).toBe(formatWaiq(s.trace.value, s.trace.unit));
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
    walkSegments(d, s => { if (typeof s !== 'string' && s.trace) expect(s.trace.unit, s.trace.field).not.toBe('index'); });
    expect(docText(d)).toMatch(/Insufficient information to score/);
  });

  it('uses the brief layout for executive mode and the full report for workshops (H2)', () => {
    const ex = build(RESULTS['WS4 executive mode, estate, GCC bank'], 'consultant');
    expect(ex.meta.layout).toBe('brief');
    // WS4 records a BFSI client in Saudi Arabia, so the brief carries the regulatory overlay's short version (W5c).
    expect(ex.sections.map(s => s.id)).toEqual(['summary', 'posture', 'priorities', 'overlay', 'roadmap', 'help', 'methodology', 'sow', 'consultant']);
    const ws = build(RESULTS['WS10 realistic mid-maturity estate, one cloud'], 'consultant');
    expect(ws.meta.layout).toBeUndefined();
    // The priority list is merged into the roadmap in workshop mode (M2).
    expect(ws.sections.map(s => s.id)).toEqual(['summary', 'posture', 'assessment', 'compliance', 'roadmap', 'help', 'methodology',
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
          // Timed from the prerequisite's full fix, not its first step (W4c re-check S3).
          expect(fullFixStart(i), `${i.id} after ${a}`).toBeGreaterThanOrEqual(fullFixStart(p) + p.durationMonths[0]);
        }
        // A first step only when the full fix would start after the first wave (S2).
        if (i.interim) expect(i.interim.fullFixMonth, i.id).toBeGreaterThan(3);
        if (i.discovery) {
          expect(i.startMonth, i.id).toBe(i.capsPillar || i.severity === 'Critical' || i.severity === 'High' ? 1 : 2);
        }
      }
    }
  });

  it('starts critical disaster recovery testing in Now, with a first step, and pulls its prerequisite in (J2)', () => {
    for (const k of ['WS2 AWS and Azure estate, Azure weaker', 'WS10 realistic mid-maturity estate, one cloud']) {
      const items = RESULTS[k].delivery.items;
      for (const i of items.filter(x => x.control === 'REL-04' && x.severity === 'Critical' && !x.discovery)) {
        expect(i.wave, k).toBe('now');
        // The full fix starts in the first wave once its prerequisite allows, or a first step starts there (J2, S2).
        expect(i.interim ? i.startMonth : fullFixStart(i), k).toBeLessThanOrEqual(3);
        for (const a of i.after) expect(items.find(x => x.id === a)!.wave, `${k} ${a}`).toBe('now');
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
      // Find-out work runs in weeks 1-4 (critical, high, capping) or 5-8 (W4c re-check).
      expect(i.wave).toBe('now');
      expect(i.startMonth).toBe(i.capsPillar || i.severity === 'Critical' || i.severity === 'High' ? 1 : 2);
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
      // Recorded overlays, applied (W5) or not; the markets an overlay is applied in are recorded regions too (W7c: manufacturing is not a regulated industry, so its markets alone route).
      const ov = [...r.coverage.overlaysNotApplied, ...(r.overlay?.applied ? [{ kind: 'industry' as const, value: r.overlay.id }, ...r.overlay.markets.map(m => ({ kind: 'region' as const, value: m }))] : [])];
      expect(r.delivery.routes.some(x => x.id === 'REF.FINOPS_IQ')).toBe(!!(cost.rated && cost.score !== null && cost.score < 2));
      expect(r.delivery.routes.some(x => x.id === 'REF.RESILIENCE_IQ')).toBe(r.findings.some(f => ['REL-01', 'REL-03', 'REL-04', 'REL-10', 'REL-11', 'REL-12'].includes(f.control)));
      expect(r.delivery.routes.some(x => x.id === 'REF.SOVEREIGN_IQ')).toBe(ov.some(o => o.kind === 'region' || ['bfsi', 'healthcare', 'public-sector'].includes(o.value)));
      expect(r.delivery.routes.some(x => x.id === 'REF.MODERNIZATION_IQ')).toBe(r.findings.some(f => f.answer !== 'unknown' && ['SUS-04', 'PERF-02', 'SEC-04'].includes(f.control)));
      for (const rt of r.delivery.routes) expect(rt.reason).not.toMatch(/level \d/i);
    }
    const ws4 = RESULTS['WS4 executive mode, estate, GCC bank'];
    expect(ws4.delivery.routes.map(x => x.id)).toContain('REF.SOVEREIGN_IQ');
    // Saudi Arabia is covered by the overlay (W5b); the UAE is not, so the notice names only the UAE (W5c).
    expect(docText(build(ws4, 'client'))).toMatch(/Sovereign IQ does not yet cover the United Arab Emirates\. Take local legal advice for this market/);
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
    // Library 1.2.0 released by the owner on 23 Dec 2026; counsel's approval is the gate left (J9).
    expect(blockers.join(' ')).not.toMatch(/delivery library/);
    const draft = structuredClone(WAIQ_DELIVERY);
    Object.assign(WAIQ_DELIVERY, { status: 'draft' });
    try { expect(clientIssueBlockers(r).join(' ')).toMatch(/delivery library \(1\.2\.0\) is a draft/); } finally { Object.assign(WAIQ_DELIVERY, { status: draft.status }); }
    Object.assign(WAIQ_DELIVERY, { signOff: { ...draft.signOff!, version: '1.1.0' } });
    try { expect(clientIssueBlockers(r).join(' ')).toMatch(/is a draft/); } finally { Object.assign(WAIQ_DELIVERY, { signOff: draft.signOff }); }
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

const pdfText = async (doc: ReportDocument, opts = {}) => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await renderPdf(doc, opts)), verbosity: 0 }).promise;
  const pages: string[] = [];
  for (let n = 1; n <= pdf.numPages; n++) pages.push(await pdf.getPage(n).then(p => p.getTextContent()).then(t => (t.items as any[]).map(x => x.str).join(' ').replace(/\s+/g, ' ')));
  return pages;
};

describe('Well-Architected IQ report: W4c re-check fixes (M1-M5)', () => {
  it('recomputes every pillar score from the rules the report prints (R2, E1)', () => {
    const W: any = (RULES as any).weakestLink;
    for (const [name, r] of Object.entries(RESULTS)) {
      for (const p of r.pillars.filter(x => x.rated && x.score != null && x.id !== 'AIR')) {
        const ctls = r.controls.filter(c => c.pillar === p.id && !c.overlay);   // overlay controls are not scored (W5, T2)
        const per = new Map<string, { raw: number; cap: number | null }>();
        for (const cl of r.clouds) {
          const pc = p.byCloud[cl];
          if (!pc?.rated) continue;
          let sum = 0, wsum = 0;
          const caps: number[] = [];
          let atZero = 0;
          for (const c of ctls) {
            const cc = c.byCloud[cl];
            if (!cc || cc.answer === 'na') continue;
            const lvl = cc.scoredLevel ?? 0;
            sum += c.weight * lvl; wsum += c.weight;
            if (!c.capsPillar) continue;
            // The printed rules: level 0 or Unknown caps at levels[0], level 1 at levels[1]; strict recovery; stacked.
            for (const x of W.levels) if (lvl <= x.atOrBelow) caps.push(x.cap);
            if (W.strict.controls.includes(c.id) && lvl <= W.strict.atOrBelow) caps.push(W.strict.cap);
            if (lvl <= W.stacked.atOrBelow) atZero++;
          }
          if (atZero >= W.stacked.count) caps.push(W.stacked.cap);
          const cap = caps.length ? Math.min(...caps) : null;
          const raw = cap == null ? sum / wsum : Math.min(sum / wsum, cap);
          per.set(cl, { raw, cap });
          expect(Math.abs(raw - pc.score!), `${name} ${p.id} on ${cl}`).toBeLessThan(0.051);
        }
        const shares = r.clouds.filter(cl => per.has(cl)).map(cl => [cl, (r.cloudShares as any)[cl] ?? 0] as const);
        const total = shares.reduce((t, [, v]) => t + v, 0);
        const weight = (cl: string) => (total ? ((r.cloudShares as any)[cl] ?? 0) / total : 1 / shares.length);
        const mean = shares.reduce((t, [cl]) => t + weight(cl) * per.get(cl)!.raw, 0);
        // Combined: the lowest cap any rated cloud carries holds the pillar, except Cost (capped per cloud, then by share).
        const lowest = Math.min(...[...per.values()].map(x => x.cap ?? Infinity));
        const combined = p.id === 'COST' ? mean : Math.min(mean, lowest);
        expect(Math.abs(combined - p.score!), `${name} ${p.id} combined`).toBeLessThan(0.051);
      }
    }
    // The stacked rule is printed where the score is explained.
    const doc = build(RESULTS['WS2 AWS and Azure estate, Azure weaker'], 'client');
    const t = docText(doc);
    expect(t).toContain(`two or more capping controls at level 0 or Unknown on one cloud hold the pillar there at ${W.stacked.cap} of 4`);
    expect(t).toMatch(/capping controls at level 0 or Unknown on Microsoft Azure/);
  });

  it('never states an Unknown answer as a gap, and says "not yet known" for recovery when nothing is confirmed (R3, C6)', () => {
    const r = RESULTS['WS5 every answer Unknown'];
    for (const view of ['client', 'consultant'] as const) {
      const d = build(r, view);
      const t = docText(d);
      expect(t).toMatch(/Not known: whether /);
      const kpis = d.sections[0].blocks.find(b => b.kind === 'kpis') as any;
      expect(kpis.items.map((k: any) => k.label)).toContain('Critical and high unknowns');
      expect(t).toContain('not yet known; Resilience IQ assesses');
      expect(t).not.toMatch(/Withheld\)/);
      for (const i of r.delivery.items) expect(t).not.toContain(`${i.ref} ${i.gap}`);
    }
    const csv = wellArchitectedIqBacklog(r, 'client');
    expect(csv.rows.every(row => String(row[4]).startsWith('Not known: whether '))).toBe(true);
    expect(csv.rows.every(row => /^Weeks [15]–[48]$/.test(String(row[csv.header.indexOf('Start quarter')])) && row[csv.header.indexOf('Duration (months)')] === '1–2 weeks')).toBe(true);
  });

  it('gives the severity on each cloud where the clouds differ, and names the cloud on every roadmap row (R4, M2)', () => {
    const r = RESULTS['WS2 AWS and Azure estate, Azure weaker'];
    const doc = build(r, 'client');
    const road = doc.sections.find(s => s.id === 'roadmap')!;
    expect(doc.sections.map(s => s.id)).not.toContain('priorities');
    const controls = [...new Set(r.delivery.items.map(i => i.control))];
    const mixed = controls.find(ctl => new Set(r.delivery.items.filter(i => i.control === ctl).map(i => i.severity)).size > 1);
    expect(mixed, 'WS2 has a control with different severities by cloud').toBeTruthy();
    const t = docText(doc);
    expect(t).toMatch(/Critical on Microsoft Azure; Medium on AWS|Critical on Microsoft Azure; Low on AWS|High on Microsoft Azure; (?:Medium|Low) on AWS/);
    for (const b of road.blocks) if (b.kind === 'table') for (const row of b.rows) expect(text(row[2]), text(row[0])).toMatch(/AWS|Microsoft Azure/);
    expect(t).toContain('Every critical and high finding is on Microsoft Azure');
  });

  it('prints a first step only when the full fix starts after the first quarter, with its reason (S2)', () => {
    for (const r of Object.values(RESULTS)) for (const i of r.delivery.items.filter(x => x.interim)) {
      expect(i.interim!.fullFixMonth).toBeGreaterThan(3);
      const t = docText(build(r, 'consultant'));
      expect(t).toMatch(new RegExp(`The full fix starts in quarter ${Math.ceil(i.interim!.fullFixMonth / 3)}`));
    }
  });

  it('names the preparer and the reviewer, and the check refuses a client edition without them (M3)', () => {
    const r = RESULTS['WS10 realistic mid-maturity estate, one cloud'];
    const doc = build(r, 'client');
    expect(doc.meta.preparedBy).toBe('A. Consultant; reviewed by B. Reviewer, Cloud practice');
    expect(docText(doc)).toContain('Prepared by A. Consultant; reviewed by B. Reviewer, Cloud practice.');
    const bare = wellArchitectedIqReport(r, { client: 'Example Client', preparedBy: 'LTM', dataProvidedBy: 'Example Client', view: 'client', pilot: true });
    expect(checkWellArchitectedIqReport(bare, r, 'client', TODAY).failures.map(f => f.detail)).toContain('the client edition must name its preparer and reviewer');
  });

  it('marks a pilot backlog on its first line, and the check requires it (R5)', () => {
    const r = RESULTS['WS10 realistic mid-maturity estate, one cloud'];
    expect(clientIssueBlockers(r).length).toBeGreaterThan(0);
    const pilot = wellArchitectedIqBacklog(r, 'client', { pilot: true });
    expect(pilot.preface).toBe(`${PILOT_MARK}. ${BACKLOG_NOTICE}`);
    expect(toCsv(pilot).replace(/^\uFEFF/, '').split(/\r?\n/)[0]).toContain(PILOT_MARK);
    expect(checkWellArchitectedIqBacklog(pilot, 'client', TODAY, { pilot: true }).failures).toEqual([]);
    expect(checkWellArchitectedIqBacklog(wellArchitectedIqBacklog(r, 'client'), 'client', TODAY, { pilot: true }).failures.map(f => f.detail).join(' ')).toContain(PILOT_MARK);
    const doc = build(r, 'client');
    expect(doc.meta.footer).toBe(`${PRODUCT} · ${PILOT_MARK} · Confidential`);
  });

  it('keeps every SOW offering in the PDF, even with 56 find-out tasks in one row, and marks pilot pages (R1, R5)', async () => {
    const r = RESULTS['WS5 every answer Unknown'];
    const sowDoc = wellArchitectedIqSow(r, OPTS);
    const pages = await pdfText(sowDoc);
    const all = pages.join(' ');
    const tbl = sowDoc.sections[0].blocks.find(b => b.kind === 'table') as Extract<ReportDocument['sections'][0]['blocks'][0], { kind: 'table' }>;
    for (const row of tbl.rows) expect(all, text(row[0])).toContain(text(row[0]).slice(0, 30));
    expect(all).toMatch(/\d+ findings: F-01 to F-\d+/);
    for (const p of pages) expect(p.trim().split(' ').length, 'no blank page').toBeGreaterThan(25);
    const doc = build(RESULTS['WS10 realistic mid-maturity estate, one cloud'], 'client');
    const marked = await pdfText(doc, { mark: PILOT_MARK });
    for (const p of marked.slice(1)) expect(p).toContain(`${PILOT_MARK} · Example Client`);
  }, 120_000);

  it('carries the Gulf caveat on the SOW route to Sovereign IQ, and the scope line in the brief (N4, N8, J10)', () => {
    const r = RESULTS['WS4 executive mode, estate, GCC bank'];
    const sowT = docText(wellArchitectedIqSow(r, OPTS));
    if (/Sovereign IQ/.test(sowT)) expect(sowT).toContain('take local legal advice');
    const t = docText(build(r, 'client'));
    expect(t).toContain('Cloud IQ assesses those estates; Sovereign IQ assesses where data and workloads may run, in the jurisdictions it covers.');
    expect(t).not.toContain('Cloud IQ and Sovereign IQ cover those estates');
    expect(t).toContain('data protection rights');
  });

  it('checks the consultant edition for verdict words too (H1)', () => {
    const r = RESULTS['WS10 realistic mid-maturity estate, one cloud'];
    const doc = build(r, 'consultant');
    (doc.sections[0].blocks as any[]).push({ kind: 'paragraph', segs: ['The estate is compliant.'] });
    expect(checkWellArchitectedIqReport(doc, r, 'consultant', TODAY).failures.map(f => f.detail).join(' ')).toMatch(/verdict word/);
  });
});

describe('Well-Architected IQ report: W4d technical execution for every finding', () => {
  it('leaves no finding in any reference scenario without technical execution on each of its clouds', () => {
    for (const [name, r] of Object.entries(RESULTS)) {
      expect(executionGaps(r), name).toEqual([]);
      for (const view of ['client', 'consultant'] as const) expect(docText(build(r, view)), `${name} ${view}`).not.toMatch(/to be confirmed in discovery/i);
      expect(toCsv(wellArchitectedIqBacklog(r, 'consultant')), name).not.toMatch(/To be confirmed in discovery/);
    }
  });

  it('no longer refuses a workshop client edition for missing technical execution (J8 lifted)', () => {
    for (const r of Object.values(RESULTS)) expect(clientIssueBlockers(r).join(' ')).not.toMatch(/Technical execution is not yet written/);
  });
});

describe('Well-Architected IQ report golden', () => {
  const actual = Object.fromEntries(Object.entries(RESULTS).map(([k, r]) => [k, outline(r)]));
  const file = join(__dirname, 'golden', 'well-architected-iq-report.json');
  if (process.env.UPDATE_GOLDEN) writeFileSync(file, JSON.stringify(actual, null, 2) + '\n');
  it('matches the approved report outline', () => {
    expect(existsSync(file), 'run UPDATE_GOLDEN=1 npx vitest run well-architected-iq-report').toBe(true);
    expect(actual).toEqual(JSON.parse(readFileSync(file, 'utf8')));
  });
});
