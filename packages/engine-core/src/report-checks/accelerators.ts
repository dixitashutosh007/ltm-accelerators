/**
 * Each accelerator's report rules for the shared checks (REPORT-VALIDATION.md, RV1). Input-consistency rules (R6)
 * arrive with each accelerator's review pack (RV2).
 */
import type { ReportDocument } from '../report/model';
import type { FinOpsIqV3Result } from '../accelerators/finops-iq/v3/evaluate';
import { clientView as finopsClientView } from '../accelerators/finops-iq/v3/client-view';
import { resolveTraceField } from '../accelerators/finops-iq/v3/report';
import type { SovereignIqV4Result } from '../accelerators/sovereign-iq/v4';
import { cloudless, indicativeFor, resolveCostIqField, type CostIqReportInput } from '../accelerators/cost-iq/report';
import { FINOPS_IQ_LEVER_IDS } from '../accelerators/finops-iq/v3/cost-iq-summary';
import type { WaiqResult } from '../accelerators/well-architected-iq/evaluate';
import { resolveWaiqTrace } from '../accelerators/well-architected-iq/report';
import { runReportChecks, type CheckResult, type View } from './index';

const CASES = ['conservative', 'expected', 'upper'] as const;

/** FinOps IQ: sections from the report builder; every number traced; levers and findings reconcile to the headline. */
export function checkFinOpsIqReport(doc: ReportDocument, result: FinOpsIqV3Result, view: View, today: string): CheckResult {
  const shown = view === 'client' ? (finopsClientView(result) as unknown as FinOpsIqV3Result) : result;
  const money = !!result.value?.moneyShown;
  return runReportChecks(doc, view, {
    requiredSections: ['summary', 'profile', 'findings', 'roadmap', 'help', 'methodology', 'sources',
      ...(money ? ['value', 'calculation'] : []), ...(view === 'consultant' ? ['sow', 'consultant'] : [])],
    requiredNotices: ['not a savings commitment', 'FinOps Framework', 'creativecommons.org/licenses/by/4.0', 'does not assess legal, tax or regulatory obligations'],
    currency: result.value?.currency,
    resolve: field => resolveTraceField(shown, field),
    strictNumbers: true,
    numbersAllowedIn: ['consultant'],
    clientForbidden: [/FRAMEWORK\.md/, /DESIGN\.md/],
    // As the D8 report test: question, finding and design IDs stay out of the client edition's body.
    ids: { pattern: /\b(?:[A-Z]{2}-\d{2}|F-FIN-[A-Z0-9_-]+|LEV-\d{2})\b|\((?:Q|D)\d+\)|WS-S\d/, clientBannedIn: ['summary', 'profile', 'findings', 'value', 'roadmap', 'market', 'methodology'] },
    reconcile: () => {
      if (!money || !result.value.totals) return [];
      const out: string[] = [];
      const levers = result.value.levers.filter(l => l.cases);
      for (const c of CASES) {
        const t = result.value.totals[c];
        const sum = levers.reduce((a, l) => a + l.cases![c].runRate.value, 0);
        if (sum !== t.grossRunRate.value) out.push(`${c}: lever values ${sum} do not sum to the headline ${t.grossRunRate.value}`);
        const findings = result.findings.reduce((a, f) => a + (f.value ? f.value[c].value : 0), 0);
        if (findings !== t.grossRunRate.value) out.push(`${c}: finding values ${findings} do not sum to the headline ${t.grossRunRate.value}`);
        if (t.netYear1.value + t.netYear2.value + t.netYear3.value !== t.net3Year.value) out.push(`${c}: net years 1 to 3 do not sum to the 3-year figure`);
        if (t.grossYear1.value + t.grossYear2.value + t.grossYear3.value !== t.gross3Year.value) out.push(`${c}: gross years 1 to 3 do not sum to the 3-year figure`);
      }
      return out;
    }
  }, today);
}

/** The value a Sovereign IQ traced field names (as the report tests resolve it). */
function resolveSovereign(r: SovereignIqV4Result, field: string): number | undefined {
  const m = /^maturity\.byDomain\[(\w+)\]\.score$/.exec(field);
  if (m) return r.maturity.byDomain.find(d => d.domain === m[1])?.score;
  if (field === 'maturity.score') return r.maturity.score ?? undefined;
  if (field === 'maturity.controlsAssessed') return r.maturity.controlsAssessed;
  if (field === 'maturity.unconfirmed') return r.maturity.unconfirmed.length;
  const cap = /^(exposure\.largestCap|exposure\.regimes\[(\w+)\]\.cap)\.(amount|range\[(\d)\])$/.exec(field);
  if (cap) {
    const c = cap[2] ? r.exposure.regimes.find(e => e.regime === cap[2])?.cap : r.exposure.largestCap;
    return cap[3] === 'amount' ? c?.amount ?? undefined : c?.range?.[Number(cap[4])] ?? undefined;
  }
  const obj = /^seal\.objectives\[(SOV-\d)\]\.inPlace$/.exec(field);
  if (obj) return r.seal.objectives.find(o => o.id === obj[1])?.inPlace;
  const place = /^advisory\.placement\[(\w+)\]$/.exec(field);
  if (place) return r.advisory.placement.filter(p => p.status === place[1]).length;
  const cost = /^costToFix\.(total|fteMonths)\[(\d)\]$/.exec(field);
  if (cost) return r.costToFix[cost[1] as 'total' | 'fteMonths'][Number(cost[2])];
  if (field === 'costToFix.actions') return r.costToFix.actions;
  const fc = /^findings\[([^\]]+)\]\.cost\[(\d)\]$/.exec(field);
  if (fc) return r.findings.find(f => f.id === fc[1])?.cost?.amount[Number(fc[2])];
  return undefined;
}

/** Sovereign IQ: sections from the report builder; traced numbers match the engine; the legal notices are present. */
export function checkSovereignIqReport(doc: ReportDocument, result: SovereignIqV4Result, view: View, today: string): CheckResult {
  return runReportChecks(doc, view, {
    requiredSections: ['summary', 'requirement', 'seal', 'maturity', 'exposure', 'findings', 'roadmap', 'help', 'methodology', 'sources',
      ...(view === 'consultant' ? ['sow', 'consultant'] : [])],
    requiredNotices: ['not legal advice', 'qualified lawyer', 'Statutory maximums', 'local legal advice is needed'],
    resolve: field => resolveSovereign(result, field)
  }, today);
}

/** Cost IQ: sections from the report builder; every number traced and re-read from the engine result; the notices are present. */
export function checkCostIqReport(doc: ReportDocument, input: CostIqReportInput, view: View, today: string, edition: 'report' | 'brief' = 'report'): CheckResult {
  const quantified = input.finops?.status === 'quantified';
  const brief = edition === 'brief';
  const cloudNotice = quantified ? 'does not estimate it again' : cloudless(input) ? 'Not applicable' : 'Not quantified';
  return runReportChecks(doc, view, {
    // The CIO brief (B2) has its own three sections and no FinOps Framework content, so no attribution; every other check is the same.
    requiredSections: brief ? ['brief-answer', 'brief-plan', 'brief-basis'] : ['summary', 'profile', 'scores', 'findings', 'cloud', 'roadmap', 'help', 'calculation', 'assumptions', 'methodology', 'sources', ...(view === 'consultant' ? ['execution', 'sow', 'consultant'] : [])],
    requiredNotices: brief ? ['not a savings commitment', 'does not assess legal, tax or regulatory obligations', 'Mumbai region', 'qualified professional', cloudNotice]
      : ['not a savings commitment', 'FinOps Framework', 'creativecommons.org/licenses/by/4.0', 'does not assess legal, tax or regulatory obligations', 'Mumbai region', 'qualified professional', cloudNotice],
    // One currency per edition: skipped when the cloud line and the non-cloud levers are in different currencies (never converted).
    // The indicative ranges (A1) add their own currency when they show money.
    currency: (() => {
      const ind = indicativeFor(input);
      const curs = new Set([
        ...(input.nonCloud?.status === 'quantified' ? [input.nonCloud.currency] : []),
        ...(quantified ? [input.finops!.currency] : []),
        ...(ind.total && (ind.total.low != null || ind.total.high != null) ? [ind.currency] : [])
      ]);
      return curs.size === 1 ? [...curs][0] : undefined;
    })(),
    resolve: field => resolveCostIqField(input, field),
    // The total is the non-cloud levers plus the cloud line, case by case (CQ4 reconciliation).
    reconcile: () => {
      const n = input.nonCloud;
      if (!n?.total) return [];
      const out: string[] = [];
      const cloud = n.total.cloudIncluded ? input.finops : null;
      for (const k of ['conservative', 'expected', 'upper'] as const) for (const m of ['netRunRate', 'netYear1', 'netYear2', 'netYear3', 'net3Year'] as const) {
        const want = n.lines.reduce((t, l) => t + l.cases[k][m].value, 0) + (cloud?.cases ? cloud.cases[k][m].value : 0);
        if (Math.abs(want - n.total.cases[k][m].value) > 1) out.push(`total ${k} ${m} is ${n.total.cases[k][m].value} but the levers${cloud ? ' and the cloud line' : ''} sum to ${want}`);
      }
      for (const l of n.lines) if (FINOPS_IQ_LEVER_IDS.includes(l.id)) out.push(`${l.id} is a FinOps IQ lever and may not be computed by Cost IQ`);
      return out;
    },
    strictNumbers: true,
    // The AI narrative may quote the scores it was given: its numbers are grounded when it is written (ai/grounding.ts), not traced.
    numbersAllowedIn: ['consultant', 'narrative'],
    clientForbidden: [/CORE-\d+/, /ADP-\d+/],
    ids: { pattern: /\b(?:CORE|ADP|CTX)-\d{2}\b|\b[FR]-\d{3}\b|\b(?:COST|VALUE)-\d{2}\b/, clientBannedIn: ['summary', 'profile', 'scores', 'findings', 'cloud', 'roadmap', 'help', 'execution', 'brief-answer', 'brief-plan', 'brief-basis'] }
  }, today);
}

/**
 * Well-Architected IQ (W4b): sections per mode and edition; traced numbers match the edition's result; the notices that
 * keep it advice (not a compliance verdict, planning estimates); no control or collector-rule IDs in the client body;
 * the plan reconciles with the findings (each finding once, in one wave, after its prerequisites).
 */
export function checkWellArchitectedIqReport(doc: ReportDocument, result: WaiqResult, view: View, today: string): CheckResult {
  const brief = result.mode === 'executive';
  const body = brief ? ['summary', 'posture', 'priorities', 'roadmap', 'help', 'methodology'] : ['summary', 'posture', 'assessment', 'compliance', 'priorities', 'roadmap', 'execution', 'help', 'methodology'];
  return runReportChecks(doc, view, {
    requiredSections: [...body, ...(brief ? [] : ['calculation', 'assumptions']), 'sources', ...(view === 'consultant' ? ['sow', 'consultant'] : [])],
    requiredNotices: ['not a compliance verdict', 'LTM planning estimates', ...(brief ? ['Indicative view'] : ['Jurisdictions not covered by this module: Oman, Bahrain, Kuwait'])],
    resolve: field => resolveWaiqTrace(result, view, field),
    clientForbidden: [/\b(?:AWS|AZ|GCP|OCI)-[A-Z]+-\d{2}\b/, /\bdisagreement/i, /indicative scope/i],
    ids: { pattern: /\b(?:OPS|SEC|REL|PERF|COST|SUS|AUTO|AIR)-\d{2}\b|\((?:[KVRDEH]\d{1,2}|W-D\d+)\)/, clientBannedIn: ['summary', 'posture', 'assessment', 'compliance', 'priorities', 'roadmap', 'execution', 'help', 'methodology'] },
    reconcile: () => {
      const out: string[] = [];
      const items = result.delivery.items;
      const ids = items.map(i => i.id);
      if (new Set(ids).size !== ids.length) out.push('a finding appears more than once in the plan');
      const fs = new Set(result.findings.map(f => `${f.control}@${f.clouds.join('+')}`));
      if (ids.length !== fs.size || ids.some(id => !fs.has(id))) out.push('the plan and the findings do not list the same controls');
      const inWaves = result.delivery.waves.flatMap(w => w.items);
      if (inWaves.length !== ids.length || ids.some(id => !inWaves.includes(id))) out.push('each finding must sit in exactly one wave');
      for (const i of items) for (const a of i.after) {
        const p = items.find(x => x.id === a);
        if (!p) out.push(`${i.id}: prerequisite ${a} is not in the plan`);
        else if (i.startMonth < p.startMonth + p.durationMonths[1]) out.push(`${i.id}: starts before ${a} is expected to finish`);
      }
      return out;
    }
  }, today);
}

/** The statement of work draft on its own (consultant only): its notice, its sources and the language checks. */
export function checkWellArchitectedIqSow(doc: ReportDocument, result: WaiqResult, today: string): CheckResult {
  return runReportChecks(doc, 'consultant', {
    requiredSections: ['sow', 'sources'],
    requiredNotices: ['subject to contract'],
    resolve: field => resolveWaiqTrace(result, 'consultant', field)
  }, today);
}
