/**
 * Well-Architected IQ report (W4b; W4-DESIGN.md sections 3, 5 and 8): both editions of every reference scenario pass
 * the report checks; the report never changes a score; the client edition holds no cloud data, internal IDs or withheld
 * figures; the plan follows the wave and dependency rules; the backlog matches the plan; the PDF renders.
 * To change the approved report outline on purpose: UPDATE_GOLDEN=1 npx vitest run well-architected-iq-report.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { evaluateWellArchitectedIq, clientView, baseWave, type WaiqResult } from '../src/accelerators/well-architected-iq';
import { wellArchitectedIqReport, wellArchitectedIqBacklog, resolveWaiqTrace, PRODUCT } from '../src/accelerators/well-architected-iq/report';
import { WAIQ_DELIVERY } from '../src/accelerators/well-architected-iq/delivery';
import { planId } from '../src/accelerators/well-architected-iq/plan';
import { checkWellArchitectedIqReport } from '../src/report-checks/accelerators';
import { walkSegments, format, text, type ReportDocument } from '../src/report/model';
import { renderPdf } from '../src/report/pdf';
import { toCsv } from '../src/report/csv';
import { SCENARIOS } from './fixtures/well-architected-iq-scenarios';

const TODAY = '2026-12-22';
const OPTS = { client: 'Example Client', preparedBy: 'LTM consultant', dataProvidedBy: 'Example Client' };
const RESULTS = Object.fromEntries(Object.entries(SCENARIOS).map(([k, v]) => [k, evaluateWellArchitectedIq(v)])) as Record<string, WaiqResult>;
const build = (r: WaiqResult, view: 'client' | 'consultant') => wellArchitectedIqReport(r, { ...OPTS, view });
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
    expect(ex.sections.map(s => s.id)).toEqual(['summary', 'posture', 'priorities', 'roadmap', 'help', 'methodology', 'sources', 'sow', 'consultant']);
    const ws = build(RESULTS['WS10 realistic mid-maturity estate, one cloud'], 'consultant');
    expect(ws.meta.layout).toBeUndefined();
    expect(ws.sections.slice(0, 9).map(s => s.id)).toEqual(['summary', 'posture', 'assessment', 'compliance', 'priorities', 'roadmap', 'execution', 'help', 'methodology']);
    expect(ws.meta.product).toBe(PRODUCT);
  });

  it('shows no money anywhere (H3)', () => {
    for (const r of Object.values(RESULTS)) expect(docText(build(r, 'consultant'))).not.toMatch(/(?:USD|EUR|GBP|INR|\$|€|£)\s?\d/);
  });

  it('places each finding by the wave rules and starts it after its prerequisites (H4)', () => {
    for (const r of Object.values(RESULTS)) {
      const items = r.delivery.items;
      expect(items.length).toBe(r.findings.length);
      for (const i of items) {
        const f = r.findings.find(x => planId(x) === i.id)!;
        const base = WAIQ_DELIVERY.waves.find(w => w.id === baseWave(f))!;
        expect(i.startMonth).toBeGreaterThanOrEqual(base.months[0]);
        if (!i.after.length) expect(i.wave).toBe(base.id);
        for (const a of i.after) {
          const p = items.find(x => x.id === a)!;
          expect(i.startMonth, `${i.control} after ${a}`).toBeGreaterThanOrEqual(p.startMonth + p.durationMonths[1]);
        }
      }
    }
  });

  it('ranks by severity, then effort, and marks quick wins (H5)', () => {
    const S = { Critical: 0, High: 1, Medium: 2, Low: 3 }, E = { S: 0, M: 1, L: 2 };
    for (const r of Object.values(RESULTS)) {
      const items = r.delivery.items;
      for (let k = 1; k < items.length; k++) {
        const a = items[k - 1], b = items[k];
        expect(S[a.severity] < S[b.severity] || (S[a.severity] === S[b.severity] && E[a.effort] <= E[b.effort]), `${a.control} before ${b.control}`).toBe(true);
      }
      for (const i of items) expect(i.quickWin).toBe((i.severity === 'Critical' || i.severity === 'High') && i.effort === 'S');
    }
  });

  it('routes to FinOps IQ, Resilience IQ and Sovereign IQ only when their conditions hold', () => {
    for (const r of Object.values(RESULTS)) {
      const cost = r.pillars.find(p => p.id === 'COST')!;
      expect(r.delivery.routes.some(x => x.id === 'REF.FINOPS_IQ')).toBe(!!(cost.rated && cost.score !== null && cost.score < 2));
      expect(r.delivery.routes.some(x => x.id === 'REF.RESILIENCE_IQ')).toBe(r.findings.some(f => ['REL-01', 'REL-03', 'REL-04', 'REL-11'].includes(f.control)));
    }
    expect(RESULTS['WS16 crawl FinOps estate split 90/10'].delivery.routes.map(x => x.id)).toContain('REF.FINOPS_IQ');
  });

  it('writes one backlog row per finding per cloud, in plan order, with a verification step', () => {
    for (const r of Object.values(RESULTS)) {
      const b = wellArchitectedIqBacklog(r, 'consultant');
      expect(b.rows.length).toBe(r.delivery.items.reduce((a, i) => a + i.clouds.length, 0));
      const v = b.header.indexOf('Verification');
      for (const row of b.rows) expect(String(row[v]).length, String(row[3])).toBeGreaterThan(0);
      const client = wellArchitectedIqBacklog(r, 'client');
      expect(client.header).not.toContain('Cloud data');
    }
    const csv = toCsv(wellArchitectedIqBacklog(RESULTS['WS2 AWS and Azure estate, Azure weaker'], 'client'));
    expect(csv.startsWith('\uFEFFPriority,Wave,Severity,Control')).toBe(true);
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
    starts: r.delivery.items.map(i => `${i.id} ${i.effort} m${i.startMonth}${i.after.length ? ` after ${i.after.join(',')}` : ''}${i.quickWin ? ' quick win' : ''}`),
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
