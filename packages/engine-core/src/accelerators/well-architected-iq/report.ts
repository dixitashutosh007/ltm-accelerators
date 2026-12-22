/**
 * The Well-Architected IQ report and backlog (W4-DESIGN.md section 3; decisions H1 to H12), in the shared report
 * format (src/report). Built on the server from the scored result: the PDF is a rendering of this document and the
 * backlog comes from the same result and plan, so they cannot drift apart. Nothing here changes a score.
 *
 * Editions. The client edition is built from the client view: no cloud data, no scoring internals, and no levels or
 * scores when information is insufficient (R10, V1). The consultant edition adds the cloud data, the statement of work
 * draft and the consultant checks. Executive mode is a short brief (H2); workshop mode is the full report.
 * Every engine number is a traced segment; offerings, playbook options and estimates cite their claims.
 */
import type { Backlog, Block, ReportDocument, ReportSection, Seg, Tone } from '../../report/model';
import { traced, walkSegments, text as plain } from '../../report/model';
import { clientOffering, sowDraft } from '../../offerings/catalogue';
import { selectActions, type PlaybookEntry } from '../../playbook/catalogue';
import registerData from '../../claims/claims-register.json' with { type: 'json' };
import mappingData from './catalogue/mappings.json' with { type: 'json' };
import { CLOUD_LABELS, INDUSTRY_LABELS, REGION_LABELS, RULES, type Cloud, type Finding, type WaiqResult, type PillarResult } from './evaluate';
import { clientView } from './client-view';
import { catalogue } from './catalogue';
import { WAIQ_OFFERINGS, WAIQ_PLAYBOOK, WAIQ_DELIVERY, playbookControl } from './delivery';
import { planId, type PlanItem } from './plan';

/** The working name in one place, so a rename is one change (H12). */
export const PRODUCT = 'Well-Architected IQ';
const PLATFORM = 'LTM Vantage · Responsible Advisory';
const CLAIM = new Map<string, any>((registerData as any).claims.map((c: any) => [c.id, c]));
const MAPPING: Record<string, { baseline: Array<{ framework: Cloud; ref: string; title: string }> }> = (mappingData as any).controls;
const FRAMEWORK: Record<Cloud, string> = { aws: 'AWS Well-Architected', azure: 'Azure Well-Architected', gcp: 'Google Cloud Well-Architected', oci: 'OCI Well-Architected' };
/** GCC countries this module does not cover (W-D15). */
const GCC_NOT_COVERED = ['Oman', 'Bahrain', 'Kuwait'];
const ESTIMATE_CLAIM = 'CLM-WAF-014';
const OFFERING_CLAIM = 'CLM-WAF-015';

export interface WaiqReportOptions {
  client: string;
  preparedBy: string;
  dataProvidedBy: string;
  view: 'client' | 'consultant';
  clientLogo?: string;
}

interface Ctx { r: WaiqResult; full: WaiqResult; client: boolean; brief: boolean; opts: WaiqReportOptions; items: PlanItem[] }

/* --------------------------------- helpers --------------------------------- */

const strong = (t: string): Seg => ({ text: t, strong: true });
const ref = (t: string): Seg => ({ text: t, ref: true });
const cite = (t: string, ids: string[]): Seg => ({ text: t, cite: ids });
const cloudName = (c: Cloud) => CLOUD_LABELS[c];
const cloudList = (cs: Cloud[]) => { const n = cs.map(cloudName); return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n.join(''); };
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
/** Engine text in the client edition loses internal codes: control IDs and design-decision references in brackets. */
const CODES = /\s*\((?:(?:[A-Z]{2,4}-\d{2}|[A-Z]{1,2}\d{1,2}|W-D\d+)(?:,\s*|\s+and\s+)?)+\)/g;
const TITLE = new Map(catalogue.controls.map(x => [x.id, x.title.charAt(0).toLowerCase() + x.title.slice(1)]));
/** Client text: bracketed codes go; a bare control ID that is part of the sentence becomes the control's name. */
const clientText = (t: string) => String(t ?? '').replace(CODES, '').replace(/\b(?:OPS|SEC|REL|PERF|COST|SUS|AUTO|AIR)-\d{2}\b/g, id => TITLE.get(id) ?? 'another control');
const eng = (c: Ctx, t: string) => (c.client ? clientText(t) : String(t ?? ''));
const label = (c: Ctx, f: { control?: string; id?: string; title: string }) => (c.client ? f.title : `${f.title} (${f.control ?? f.id})`);
const maturity = (field: string, v: number, claims: string[] = ['CLM-WAF-001', 'CLM-WAF-010']): Seg => traced(field, v, 'maturity', claims);
const count = (field: string, n: number): Seg => traced(field, n, 'count', []);
const tone = (s: number | null | undefined): Tone => (s == null ? 'unknown' : s >= 3 ? 'good' : s >= 2 ? 'partial' : s >= 1 ? 'weak' : 'bad');
const scoreSeg = (field: string, s: number | null | undefined, none = 'Not scored'): Seg[] => (s == null ? [none] : [maturity(field, s)]);
const pillarName = (r: WaiqResult, id: string) => r.pillars.find(p => p.id === id)?.name ?? id;
const levelSeg = (c: Ctx, control: string, cloud: Cloud): Seg => {
  const l = c.r.controls.find(x => x.id === control)?.byCloud[cloud]?.level;
  return l == null ? (c.r.overall.sufficient ? 'Unknown' : 'Withheld') : traced(`controls[${control}].byCloud[${cloud}].level`, l, 'count', ['CLM-WAF-001']);
};
const months = (c: Ctx, i: PlanItem): Seg[] => [
  'Month ', traced(`delivery.items[${i.id}].startMonth`, i.startMonth, 'count', [ESTIMATE_CLAIM]), ', ',
  traced(`delivery.items[${i.id}].durationMonths[0]`, i.durationMonths[0], 'count', [ESTIMATE_CLAIM]), '–',
  traced(`delivery.items[${i.id}].durationMonths[1]`, i.durationMonths[1], 'count', [ESTIMATE_CLAIM]), ' months'
];
/** Rows of the priority list in the executive brief (H2: about four pages). */
const BRIEF_ROWS = 8;
const EFFORT_WORD: Record<string, string> = { S: 'Small', M: 'Medium', L: 'Large' };

/* --------------------------------- sections -------------------------------- */

function summary(c: Ctx): ReportSection {
  const { r } = c, o = r.overall;
  const blocks: Block[] = [];
  const scope = r.scope === 'estate' ? 'cloud estate' : 'workload';
  blocks.push({ kind: 'paragraph', style: 'lead', segs: [
    `${c.opts.client}'s ${scope} on ${cloudList(r.clouds)} was assessed in ${r.mode === 'executive' ? 'executive' : 'workshop'} mode on `, ref(r.assessedOn), ': ',
    count('coverage.answered', r.coverage.answered), ' of ', count('coverage.asked', r.coverage.asked), ' asked controls answered, ',
    count('findings.length', r.findings.length), ` ${plural(r.findings.length, 'finding', 'findings')}.`
  ] });
  const sev = (s: string) => r.findings.filter(f => f.severity === s).length;
  blocks.push({ kind: 'kpis', items: [
    { label: 'Core posture', value: o.score == null ? [o.sufficient ? 'Not scored' : 'Insufficient information to score'] : [maturity('overall.score', o.score)],
      note: o.confidence ? [`Confidence ${o.confidence.band.toLowerCase()}`] : undefined },
    { label: 'AI readiness', value: !r.aiReadiness.assessed ? ['Not assessed'] : r.aiReadiness.score == null ? ['Not scored'] : [maturity('aiReadiness.score', r.aiReadiness.score)],
      note: ['Reported on its own, not in the core score'] },
    { label: 'Critical and high findings', value: [count('findings.count[Critical]', sev('Critical')), ' critical, ', count('findings.count[High]', sev('High')), ' high'] },
    { label: 'Actions in the first wave', value: [count('delivery.waves[now].count', r.delivery.waves.find(w => w.id === 'now')!.items.length)], note: ['Months 1 to 3'] }
  ] });
  if (!o.sufficient) blocks.push({ kind: 'callout', tone: 'warn', title: 'Insufficient information to score', segs: [eng(c, r.notices.find(n => n.id === 'insufficient-information')?.text ?? '')] });
  if (o.lowestPillars && o.score != null) blocks.push({ kind: 'paragraph', segs: [
    o.lowestPillars.allTied ? 'Every rated pillar scores the same: ' : `${plural(o.lowestPillars.pillars.length, 'The weakest pillar is', 'The weakest pillars are')} `,
    o.lowestPillars.pillars.map(p => pillarName(r, p)).join(', '), ' at ', maturity(`pillars[${o.lowestPillars.pillars[0]}].score`, o.lowestPillars.score), '.'
  ] });
  const risks = r.findings.filter(f => f.severity === 'Critical' || f.severity === 'High').slice(0, 5);
  blocks.push({ kind: 'subheading', text: 'Top risks' });
  blocks.push(risks.length
    ? { kind: 'list', items: risks.map(f => [strong(`${f.severity}: `), label(c, f), ` (${cloudList(f.clouds)}). `, eng(c, f.today)]) }
    : { kind: 'paragraph', segs: ['No critical or high findings.'] });
  blocks.push({ kind: 'subheading', text: 'Decisions for the CIO' });
  blocks.push(r.delivery.topDecisions.length
    ? { kind: 'list', items: r.delivery.topDecisions.map(d => [cite(d.decision, [ESTIMATE_CLAIM])]) }
    : { kind: 'paragraph', segs: ['No decisions are needed: no control is below its target.'] });
  if (r.mode === 'executive') blocks.push({ kind: 'callout', tone: 'info', title: 'Indicative view', segs: [eng(c, r.notices.find(n => n.id === 'indicative')?.text ?? ''), ' A workshop asks every control and raises confidence.'] });
  blocks.push({ kind: 'callout', tone: 'warn', title: 'Not a compliance verdict', segs: [eng(c, r.notices.find(n => n.id === 'not-a-compliance-verdict')?.text ?? '')] });
  return { id: 'summary', title: 'Executive summary', blocks };
}

function posture(c: Ctx): ReportSection {
  const { r } = c;
  const core = r.pillars.filter(p => p.assessed && p.id !== 'AIR');
  const blocks: Block[] = [{ kind: 'paragraph', segs: [
    'Each pillar scores 0 to 4 against written maturity anchors, with level 3 the target for most controls. ',
    r.clouds.length > 1 ? `Each cloud is scored on its own, then combined ${r.cloudSharesAssumedEqual ? 'with equal weight' : 'by its share of cloud spend'}. ` : '',
    'A weak control that can hold its pillar down caps the pillar score.'
  ] }];
  if (r.overall.sufficient) blocks.push({ kind: 'heatmap', rows: core.map(p => ({ label: p.name, cells: r.clouds.map(cl => {
    const x = p.byCloud[cl];
    return { label: cloudName(cl), note: x?.score == null ? 'Not rated' : `${x.score.toFixed(1)} of 4${x.cap?.binds ? ', capped' : ''}`, tone: tone(x?.score) };
  }) })), legend: [{ tone: 'good', label: '3 or more' }, { tone: 'partial', label: '2 to 2.9' }, { tone: 'weak', label: '1 to 1.9' }, { tone: 'bad', label: 'Below 1' }, { tone: 'unknown', label: 'Not rated' }] });
  if (!c.brief || !r.overall.sufficient) blocks.push({ kind: 'table', head: ['Pillar', 'Score', 'Confidence', 'Held by a cap', ...(r.clouds.length > 1 ? ['Weakest cloud'] : [])], widths: ['*', 60, 60, 120, ...(r.clouds.length > 1 ? [70] : [])],
    rows: [...core, ...r.pillars.filter(p => p.assessed && p.id === 'AIR')].map(p => [
      [p.id === 'AIR' ? `${p.name} (separate)` : p.name],
      p.rated ? scoreSeg(`pillars[${p.id}].score`, p.score, 'Withheld') : [p.notRatedReason ? 'Not rated' : 'Not rated'],
      [p.confidence ? p.confidence.band : '—'],
      capCell(c, p),
      ...(r.clouds.length > 1 ? [[p.weakestCloud ? cloudName(p.weakestCloud) : '—']] : [])
    ]) });
  const notAssessed = r.coverage.pillarsNotAssessed;
  if (notAssessed.length) blocks.push({ kind: 'paragraph', style: 'small', segs: [strong('Not assessed: '), notAssessed.map(p => `${pillarName(r, p.pillar)} (${eng(c, p.reason)})`).join('; '), '.'] });
  const notRated = r.pillars.filter(p => p.assessed && !p.rated && p.notRatedReason);
  if (notRated.length) blocks.push({ kind: 'paragraph', style: 'small', segs: [strong('Not rated: '), notRated.map(p => `${p.name}: ${eng(c, p.notRatedReason!)}`).join(' '), ''] });
  const self = core.filter(p => p.rated && p.selfReported);
  if (self.length) blocks.push({ kind: 'paragraph', style: 'small', segs: [strong('On the client\'s word only: '), self.map(p => p.name).join(', '), '. No capping control in these pillars has a document or cloud evidence, so confidence is lower.'] });
  return { id: 'posture', title: 'Posture by pillar', blocks };
}

function capCell(c: Ctx, p: PillarResult): Seg[] {
  if (!p.cap || p.score == null) return ['—'];
  const by = p.cap.by.map(b => { const ctl = c.r.controls.find(x => x.id === b.control); return ctl ? label(c, ctl) : b.control; }).join('; ');
  if (p.cap.combined === 'share') return [`Per cloud: ${by}`];
  return p.cap.binds ? ['At most ', maturity(`pillars[${p.id}].cap.value`, p.cap.value, ['CLM-WAF-007']), `: ${by}`] : [`Not binding: ${by}`];
}

function assessment(c: Ctx): ReportSection {
  const { r } = c;
  const blocks: Block[] = [{ kind: 'paragraph', segs: ['For each pillar: what works well (at or above target), what does not (findings, by severity), and what is reported but not yet evidenced.'] }];
  for (const p of r.pillars.filter(x => x.assessed)) {
    const good = r.worksWell.filter(w => w.pillar === p.id);
    const bad = r.findings.filter(f => f.pillar === p.id);
    const unproven = r.reportedNotEvidenced.filter(w => w.pillar === p.id);
    if (!good.length && !bad.length && !unproven.length) continue;
    blocks.push({ kind: 'subheading', text: p.name });
    if (good.length) blocks.push({ kind: 'list', small: true, items: good.map(w => [strong('Works well: '), label(c, w), ` (${cloudList(w.clouds)}; ${w.evidence === 'automated' ? 'checked in the cloud' : w.evidence === 'document' ? 'documented' : 'stated'})`, ...(c.client || !w.cloudData ? [] : [{ text: ` Cloud data: ${w.cloudData}`, italic: true }])]) });
    if (bad.length) blocks.push({ kind: 'table', small: true, head: ['Finding', 'Severity', 'Today', 'What to improve'], widths: [120, 45, '*', '*'], rows: bad.map(f => [
      [label(c, f), ` (${cloudList(f.clouds)})`], [f.severity], [eng(c, f.today), ...(c.client || !f.cloudData ? [] : [{ text: `\nCloud data: ${f.cloudData}`, italic: true }])], [eng(c, f.nextStep)]
    ]) });
    if (unproven.length) blocks.push({ kind: 'list', small: true, items: unproven.map(w => [strong('Reported, not evidenced: '), label(c, w), w.note ? `. ${eng(c, w.note)}` : '']) });
  }
  if (r.advice.length) blocks.push({ kind: 'subheading', text: 'Advice outside the scored controls' }, { kind: 'list', small: true, items: r.advice.map(a => [label(c, a), ': ', eng(c, a.statement)]) });
  return { id: 'assessment', title: 'What works well, what does not, and what to improve', blocks };
}

function compliance(c: Ctx): ReportSection {
  const { r } = c;
  const blocks: Block[] = [{ kind: 'callout', tone: 'warn', title: 'Not a compliance verdict', segs: [eng(c, r.notices.find(n => n.id === 'not-a-compliance-verdict')?.text ?? '')] }];
  blocks.push({ kind: 'paragraph', segs: ['Each finding below is mapped to the items of the providers\' well-architected frameworks it relates to. The control wording is LTM\'s own; the frameworks are the baseline it goes beyond.'] });
  if (r.findings.length) blocks.push({ kind: 'table', small: true, head: ['Finding', ...r.clouds.map(cl => FRAMEWORK[cl])], widths: [120, ...r.clouds.map(() => '*' as const)], rows: r.findings.map(f => [
    [label(c, f)], ...r.clouds.map(cl => [(MAPPING[f.control]?.baseline ?? []).filter(b => b.framework === cl).map(b => `${b.ref}: ${b.title}`).join('; ') || '—'])
  ]) });
  blocks.push({ kind: 'subheading', text: 'Coverage statement' });
  const items: Seg[][] = [];
  const overlays = r.coverage.overlaysNotApplied;
  items.push([overlays.length
    ? `Overlays recorded but not applied: ${overlays.map(o => o.kind === 'industry' ? INDUSTRY_LABELS[o.value as keyof typeof INDUSTRY_LABELS] ?? o.value : REGION_LABELS[o.value as keyof typeof REGION_LABELS] ?? o.value).join('; ')}. Scores, targets and findings are the same for every industry and region; regulatory requirements are not assessed here.`
    : 'No industry or regional overlay was recorded. Regulatory requirements are not assessed here.']);
  items.push([`Jurisdictions not covered by this module: ${GCC_NOT_COVERED.join(', ')}. Jurisdictions not listed in the set-up were not considered.`]);
  items.push(['Public cloud only: on-premises, private cloud and hybrid estates are out of scope.']);
  blocks.push({ kind: 'list', items });
  return { id: 'compliance', title: 'Compliance view', blocks };
}

function priorities(c: Ctx): ReportSection {
  const blocks: Block[] = [{ kind: 'paragraph', segs: ['Findings ranked by severity, then by effort, so the smaller actions in each band come first. A quick win is a critical or high finding with small effort. Effort and owner roles are ', cite('LTM planning estimates', [ESTIMATE_CLAIM]), '.'] }];
  if (!c.items.length) return { id: 'priorities', title: 'Priority list', blocks: [...blocks, { kind: 'paragraph', segs: ['No findings: every asked control is at or above its target.'] }] };
  const shown = c.brief ? c.items.slice(0, BRIEF_ROWS) : c.items;
  blocks.push({ kind: 'table', small: true, head: ['#', 'Finding', 'Severity', 'Clouds', 'Effort', 'Owner', 'Wave'], widths: [16, '*', 45, 70, 40, 90, 40], rows: shown.map((i, n) => [
    [ref(String(n + 1))], [label(c, i), ...(i.quickWin ? [strong(' Quick win')] : [])], [i.severity], [cloudList(i.clouds)], [EFFORT_WORD[i.effort]], [i.ownerRole], [WAIQ_DELIVERY.waves.find(w => w.id === i.wave)!.name]
  ]) });
  if (shown.length < c.items.length) blocks.push({ kind: 'paragraph', style: 'small', segs: [count('delivery.items.rest', c.items.length - shown.length), ` more ${plural(c.items.length - shown.length, 'finding is', 'findings are')} in the backlog file, in the same order.`] });
  return { id: 'priorities', title: 'Priority list', blocks };
}

function roadmap(c: Ctx): ReportSection {
  const blocks: Block[] = [{ kind: 'paragraph', segs: [
    'Severity sets the wave; the type of work sets effort and duration. An action that depends on another starts once that one is expected to finish. Month 1 is the first month of the programme. Durations and effort are ',
    cite('LTM planning estimates', [ESTIMATE_CLAIM]), ' (small 1–2 months, medium 2–4, large 4–9) that discovery and a statement of work replace. No cost is estimated.'
  ] }];
  if (!c.items.length) return { id: 'roadmap', title: 'Roadmap', blocks: [...blocks, { kind: 'paragraph', segs: ['No actions: no control is below its target.'] }] };
  if (c.brief) {
    blocks.push({ kind: 'table', small: true, head: ['Wave', 'Actions, in start order'], widths: [80, '*'], rows: c.r.delivery.waves.filter(w => w.items.length).map(w => [
      [strong(w.name), `\nMonths ${w.months[0]} to ${w.months[1]}`],
      [c.items.filter(i => i.wave === w.id).sort((a, b) => a.startMonth - b.startMonth).map(i => `${label(c, i)} (${i.ownerRole}, month ${i.startMonth})`).join('; ')]
    ]) });
    return { id: 'roadmap', title: 'Roadmap', blocks };
  }
  for (const w of c.r.delivery.waves) {
    const items = c.items.filter(i => i.wave === w.id).sort((a, b) => a.startMonth - b.startMonth);
    if (!items.length) continue;
    blocks.push({ kind: 'subheading', text: `${w.name}: months ${w.months[0]} to ${w.months[1]}` });
    blocks.push({ kind: 'table', small: true, head: c.brief ? ['Action', 'Owner', 'Start and duration'] : ['Action', 'Owner', 'Start and duration', 'Effort', 'Milestone and KPI'],
      widths: c.brief ? ['*', 110, 110] : ['*', 75, 75, 35, 140], rows: items.map(i => {
        const after = [...new Set(i.after.map(x => label(c, c.items.find(y => y.id === x)!)))];
        const action: Seg[] = [strong(label(c, i)), '\n', eng(c, i.action), ...(after.length ? ['\nAfter: ', after.join('; ')] : [])];
        return c.brief ? [action, [i.ownerRole], months(c, i)] : [action, [i.ownerRole], months(c, i), [EFFORT_WORD[i.effort]], [cite(i.milestone, [ESTIMATE_CLAIM]), '\nKPI: ', cite(i.kpi, [ESTIMATE_CLAIM])]];
      }) });
    if (!c.brief) {
      const risks = [...new Set(items.map(i => i.risk))];
      blocks.push({ kind: 'list', small: true, items: [[strong('Key risks: '), risks.join('; '), '.']] });
    }
  }
  return { id: 'roadmap', title: 'Roadmap', blocks };
}

function execution(c: Ctx, used: Set<string>): ReportSection {
  const blocks: Block[] = [{ kind: 'paragraph', segs: ['What to do on each cloud in scope, the options, and how to tell it is done. Options are indicative and are confirmed for your regions and terms. Where a step names the collector, re-running it shows the fix.'] }];
  const selected = new Map(selectActions(WAIQ_PLAYBOOK, c.items.map(i => playbookControl(i.control)), c.r.clouds).map(s => [s.control, s.entries]));
  const pending: PlanItem[] = [];
  const done = new Set<string>();
  for (const i of c.items) {
    if (done.has(i.control)) continue;
    done.add(i.control);
    const clouds = new Set(c.items.filter(x => x.control === i.control).flatMap(x => x.clouds));
    const entries = selected.get(playbookControl(i.control))?.filter(e => e.platform === 'any' || clouds.has(e.platform as Cloud));
    if (!entries?.length) { pending.push(i); continue; }
    blocks.push({ kind: 'subheading', text: label(c, i) });
    blocks.push({ kind: 'paragraph', style: 'small', segs: [cite(entries[0].approach, ['CLM-WAF-016'])] });
    blocks.push({ kind: 'table', small: true, head: ['Cloud', 'Action', 'Options', 'Verification'], widths: [55, '*', '*', '*'], rows: entries.map((e: PlaybookEntry) => {
      e.claimIds.forEach(id => used.add(id));
      return [[e.platform === 'any' ? 'Every cloud' : cloudName(e.platform as Cloud)], [cite(e.action, e.claimIds)], [e.options.map(o => o.name).join('; ')], [e.verification]];
    }) });
  }
  if (pending.length) blocks.push({ kind: 'subheading', text: 'Technical options to be confirmed in discovery' }, { kind: 'paragraph', style: 'small', segs: [[...new Set(pending.map(i => label(c, i)))].join('; '), '.'] });
  return { id: 'execution', title: 'Technical execution', blocks };
}

function help(c: Ctx): ReportSection {
  const blocks: Block[] = [{ kind: 'paragraph', segs: ['Each item can be delivered by your own teams or by another firm; the findings and the roadmap do not depend on it. Where LTM could help, this is the kind of work and how it would be done.'] }];
  const byOffering = new Map<string, PlanItem[]>();
  for (const i of c.items) byOffering.set(i.offering, [...(byOffering.get(i.offering) ?? []), i]);
  const offerings = WAIQ_OFFERINGS.offerings.filter(o => byOffering.has(o.id));
  if (!offerings.length) blocks.push({ kind: 'paragraph', segs: ['No finding calls for further work.'] });
  if (c.brief && offerings.length) blocks.push({ kind: 'table', small: true, head: ['Kind of work', 'For'], widths: [150, '*'], rows: offerings.map(o => {
    const shown = clientOffering(o, new Set(byOffering.get(o.id)!.map(i => i.control)));
    return [[cite(shown.name, [OFFERING_CLAIM]), `\n${shown.typeLabel}`], [[...new Set(byOffering.get(o.id)!.map(i => label(c, i)))].join('; ')]];
  }) });
  else for (const o of offerings) {
    const its = byOffering.get(o.id)!;
    const shown = clientOffering(o, new Set(its.map(i => i.control)));
    blocks.push({ kind: 'subheading', text: `${shown.name} (${shown.typeLabel})` });
    blocks.push({ kind: 'paragraph', segs: [cite(shown.purpose, [OFFERING_CLAIM]), ' ', { text: `Delivered by: ${shown.practice}.`, cite: [OFFERING_CLAIM], italic: true }] });
    if (shown.outline.length) blocks.push({ kind: 'list', small: true, items: shown.outline.map(t => [cite(t, [OFFERING_CLAIM])]) });
    blocks.push({ kind: 'paragraph', style: 'small', segs: [strong('For: '), [...new Set(its.map(i => label(c, i)))].join('; '), '.'] });
  }
  if (c.r.delivery.routes.length) {
    blocks.push({ kind: 'subheading', text: 'Other LTM assessments' });
    blocks.push({ kind: 'list', items: c.r.delivery.routes.map(rt => {
      const o = WAIQ_OFFERINGS.offerings.find(x => x.id === rt.id)!;
      return [strong(`${o.name}: `), cite(o.purpose, [OFFERING_CLAIM])];
    }) });
  }
  return { id: 'help', title: 'How LTM can help', blocks };
}

function methodology(c: Ctx): ReportSection {
  const { r, full } = c;
  const R: any = RULES;
  const blocks: Block[] = [
    { kind: 'paragraph', style: c.brief ? 'fine' : undefined, segs: [
      `${PRODUCT} rates ${r.mode === 'executive' ? 'the executive set of' : 'every asked'} control on a 0 to 4 maturity scale with a written anchor for each level, from the client's answers, documents and, where collected, read-only cloud data. `,
      `The target is level ${R.targetLevel.value} for most controls. Unknown answers count as risk and never raise a score. `,
      'Confidence weighs the evidence behind each answer: checked in the cloud counts most, then a document, then the client\'s word. ',
      'A weak control that can hold its pillar down caps the pillar. The core posture score is the equal mean of the rated pillars other than AI readiness, which is reported on its own. ',
      'Severity comes from the control\'s weight and its gap to target. These scales, weights and caps are LTM heuristics, listed in the assumption register.'
    ] },
    { kind: 'paragraph', style: c.brief ? 'fine' : 'small', segs: [c.client
      ? (full.cloudData ? 'Read-only cloud data was collected for the consultant to test the answers. It never changes a score, and no check is used as evidence until it has been verified against a test account.' : 'No cloud data was collected for this assessment; the scores rest on answers and documents.')
      : (full.cloudData ? `Cloud data: ${full.cloudData.bundles.length} ${plural(full.cloudData.bundles.length, 'bundle', 'bundles')} read (appendix). It never changes a score.` : 'No cloud data was collected.')] },
    { kind: 'subheading', text: 'Notices' },
    { kind: 'list', small: true, items: r.notices.filter(n => n.id !== 'complete-before-issue' || !c.client).map(n => [eng(c, n.text)]) },
    { kind: 'paragraph', style: 'fine', segs: [`Engine ${r.engineVersion}, scoring rules ${r.rulesVersion}, control catalogue ${r.catalogueVersion} (${r.catalogueStatus}), delivery library ${WAIQ_DELIVERY.catalogueVersion}. Data provided by ${c.opts.dataProvidedBy}.`] }
  ];
  return { id: 'methodology', title: 'Methodology', blocks };
}

/* -------------------------------- appendices ------------------------------- */

const FIELD_WORDS = (field: string, r: WaiqResult): string => {
  let m: RegExpExecArray | null;
  if (field === 'overall.score') return 'Core posture: the equal mean of the rated pillar scores other than AI readiness';
  if (field === 'aiReadiness.score') return 'AI readiness score, on its own';
  if ((m = /^pillars\[(\w+)\]\.score$/.exec(field))) return `${pillarName(r, m[1])}: the cloud scores combined, after any cap`;
  if ((m = /^pillars\[(\w+)\]\.cap\.value$/.exec(field))) return `${pillarName(r, m[1])}: the cap a weak capping control sets`;
  if ((m = /^controls\[([\w-]+)\]\.byCloud\[(\w+)\]\.level$/.exec(field))) return `The level the answer states for ${r.controls.find(x => x.id === m![1])?.title ?? m[1]} on ${cloudName(m[2] as Cloud)}`;
  if ((m = /^delivery\.items\[([\w@+-]+)\]\.startMonth$/.exec(field))) return 'Start month: the first month of the wave, or the expected end of a prerequisite';
  if ((m = /^delivery\.items\[([\w@+-]+)\]\.durationMonths\[\d\]$/.exec(field))) return 'Duration: the effort size\'s range of months (planning estimate)';
  if ((m = /^findings\.count\[(\w+)\]$/.exec(field))) return `Number of ${m[1].toLowerCase()} findings`;
  if (field === 'findings.length') return 'Number of findings';
  if (field === 'delivery.items.rest') return 'Findings not listed in the brief: all findings less those shown';
  if (field === 'coverage.asked') return 'Controls asked in this mode and scope';
  if (field === 'coverage.answered') return 'Asked controls with an answer, including Unknown';
  if ((m = /^delivery\.waves\[(\w+)\]\.count$/.exec(field))) return `Actions starting in the ${m[1]} wave`;
  return field;
};

function calculation(c: Ctx, doc: ReportDocument): ReportSection {
  const seen = new Map<string, Exclude<Seg, string>>();
  walkSegments(doc, s => { if (typeof s !== 'string' && s.trace && !seen.has(s.trace.field)) seen.set(s.trace.field, s); });
  return { id: 'calculation', title: 'How we calculated this', appendix: true, blocks: [
    { kind: 'paragraph', segs: ['Every number in this report, and where it comes from. Scores use the rules in the methodology; the constants are in the assumption register.'] },
    { kind: 'table', small: true, head: ['Shown as', 'Read from'], widths: [80, '*'], rows: [...seen.values()].map(s => [[s.text], [FIELD_WORDS(s.trace!.field, c.r)]]) }
  ] };
}

function assumptions(c: Ctx): ReportSection {
  const R: any = RULES;
  const w = R.weakestLink.levels;
  const rows: Seg[][][] = [
    [['Maturity scale'], ['0 (absent) to 4 (optimised), with a written anchor per level'], ['LTM heuristic'], ['Two consultants could rate differently; the anchors limit that']],
    [['Control weight'], ['1 standard, 2 high, 3 critical'], ['LTM heuristic'], ['Pillar scores and severity would move']],
    [['Target level'], [`${R.targetLevel.value} for most controls`], ['LTM heuristic'], ['More or fewer findings']],
    [['Caps'], [`A capping control at level 0 or Unknown holds its pillar at ${w[0].cap} of 4; at level 1, at ${w[1].cap} of 4`], ['LTM heuristic'], ['A pillar could read higher or lower']],
    [['Evidence points'], [`Cloud ${R.confidence.points.automated}, document ${R.confidence.points.document}, stated ${R.confidence.points.stated}`], ['LTM heuristic'], ['Confidence bands would move; scores would not']],
    [['Cloud weighting'], [c.r.cloudSharesAssumedEqual ? 'Equal (no spend shares given)' : 'Share of cloud spend, as given'], [c.r.cloudSharesAssumedEqual ? 'LTM heuristic' : 'Client input'], ['The combined score would move']],
    [['Effort and duration'], ['Small 1–2 months, medium 2–4, large 4–9'], [cite('LTM planning estimate', [ESTIMATE_CLAIM])], ['Roadmap dates would move; discovery replaces them']],
    [['Waves'], ['Now months 1–3, next 4–9, later 10–18'], [cite('LTM planning estimate', [ESTIMATE_CLAIM])], ['The order of work would not change, only its pace']]
  ];
  return { id: 'assumptions', title: 'Assumption register', appendix: true, blocks: [{ kind: 'table', small: true, head: ['Assumption', 'Value', 'Basis', 'If it is wrong'], widths: [80, '*', 80, '*'], rows }] };
}

function notApplicable(c: Ctx): ReportSection | null {
  const na = c.r.coverage.notApplicable;
  const todo = c.client ? [] : c.r.toComplete;
  if (!na.length && !todo.length) return null;
  const blocks: Block[] = [];
  if (todo.length) blocks.push({ kind: 'subheading', text: 'Questions to complete before issue' }, { kind: 'list', small: true, items: todo.map(t => [label(c, t), ` (${cloudList(t.clouds)}): `, t.question]) });
  if (na.length) blocks.push({ kind: 'subheading', text: 'Not applicable' }, { kind: 'list', small: true, items: na.map(n => {
    const ctl = c.r.controls.find(x => x.id === n.control);
    return [ctl ? label(c, ctl) : n.control, ` (${cloudList(n.clouds)})`, ...(c.client ? [] : [`: ${n.rationale}`])];
  }) });
  return { id: 'scope-notes', title: c.client ? 'Not applicable' : 'Questions to complete and not applicable', appendix: true, blocks };
}

function cloudDataAppendix(c: Ctx): ReportSection | null {
  const cd = c.full.cloudData;
  if (!cd) return null;
  const blocks: Block[] = [{ kind: 'callout', tone: 'info', segs: ['Consultant edition only (decision H9). Cloud data never changes a score; a check is evidence only once verified against a test account.'] }];
  blocks.push({ kind: 'table', small: true, head: ['Cloud', 'Read on', 'Status'], widths: [80, 80, '*'], rows: cd.bundles.map((b: any) => [[cloudName(b.cloud)], [ref(String(b.collectedAt ?? '').slice(0, 10))], [b.stale ? 'Older than the age limit: shown, not used' : 'Used']]) });
  if (cd.disagreements.length) blocks.push({ kind: 'subheading', text: 'Where the cloud data allows less than the answer' }, { kind: 'list', small: true, items: cd.disagreements.map(d => [`${d.control} on ${cloudName(d.cloud)}: `, d.text]) });
  if (cd.overrides.length) blocks.push({ kind: 'subheading', text: 'Answers that depart from the cloud data' }, { kind: 'list', small: true, items: cd.overrides.map(o => [`${o.control} on ${cloudName(o.cloud)}: `, o.reason]) });
  if (cd.notes.length) blocks.push({ kind: 'subheading', text: 'Notes' }, { kind: 'list', small: true, items: cd.notes.map(n => [n]) });
  return { id: 'cloud-data', title: 'Cloud data', appendix: true, blocks };
}

function sow(c: Ctx): ReportSection {
  const { lines, routes } = sowDraft(WAIQ_OFFERINGS, c.items.map(i => ({ id: i.id, offeringIds: [i.offering] })));
  const blocks: Block[] = [{ kind: 'callout', tone: 'warn', segs: ['Consultant edition only. Draft for discussion, subject to contract: not an offer or a quotation. Indicative scope is an LTM heuristic to agree per engagement.'] }];
  blocks.push({ kind: 'table', small: true, head: ['Offering', 'Type', 'Indicative scope', 'Findings'], widths: ['*', 90, 90, 140], rows: lines.map(l => [[l.offering.name], [l.offering.type], [cite(l.offering.indicativeScope ?? '—', [OFFERING_CLAIM])], [ref(l.findingIds.join(', '))]]) });
  const rts = [...routes.map(r => r.offering.name), ...c.r.delivery.routes.map(r => WAIQ_OFFERINGS.offerings.find(o => o.id === r.id)!.name)];
  if (rts.length) blocks.push({ kind: 'paragraph', style: 'small', segs: ['Routed to other accelerators: ', [...new Set(rts)].join('; '), '.'] });
  return { id: 'sow', title: 'Statement of work draft', appendix: true, blocks };
}

function consultant(c: Ctx): ReportSection {
  const { full } = c;
  const items: Seg[][] = [];
  for (const b of full.clientBlockers) items.push([strong('Before the client edition: '), b]);
  for (const p of full.pillars.filter(p => p.confidence?.band === 'Low')) items.push([strong(`Low confidence, ${p.name}: `), p.confidence!.lowBecause.join(' ') || 'little evidence']);
  if (full.coverage.unknown.length) items.push([strong('Unknown answers to confirm: '), full.coverage.unknown.join(', ')]);
  for (const w of full.reportedNotEvidenced) items.push([strong('Ask for evidence: '), `${w.title} (${w.control})`]);
  return { id: 'consultant', title: 'Consultant checks', appendix: true, blocks: [items.length ? { kind: 'list', small: true, items } : { kind: 'paragraph', segs: ['Nothing to check before issue.'] }] };
}

function sources(c: Ctx, ids: string[]): ReportSection {
  const rows = ids.map(id => CLAIM.get(id)).filter(Boolean).filter(cl => !c.client || (cl.clientVisible !== false && cl.verification !== 'UNSOURCED'));
  const blocks: Block[] = [{ kind: 'paragraph', style: 'small', segs: ['The provider facts and planning estimates this report relies on, from the LTM claims register. Each is reviewed by its review date; provider facts every 90 days.'] }];
  if (!rows.length) blocks.push({ kind: 'paragraph', segs: ['No sources are cited.'] });
  else if (!c.client) blocks.push({ kind: 'table', small: true, head: ['ID', 'Source', 'Publisher', 'Checked'], widths: [60, '*', 70, 55], rows: rows.map(cl => [[ref(cl.id)], [cl.source?.title ?? cl.statement.slice(0, 100), '\n', ref(cl.source?.url ?? '')], [cl.source?.publisher ?? 'LTM'], [ref(cl.checkedOn ?? cl.lastReviewed ?? '')]]) });
  else {
    const groups = new Map<string, { title: string; url: string; publisher: string; checked: string }>();
    for (const cl of rows) {
      const internal = cl.source?.publisher === 'LTM';
      const title = internal ? 'LTM method note (available on request)' : cl.source?.title ?? '';
      const url = internal ? '' : cl.source?.url ?? '';
      const g = groups.get(`${title}|${url}`) ?? { title, url, publisher: internal ? 'LTM' : cl.source?.publisher ?? '', checked: '' };
      if ((cl.checkedOn ?? '') > g.checked) g.checked = cl.checkedOn ?? '';
      groups.set(`${title}|${url}`, g);
    }
    blocks.push({ kind: 'table', small: true, head: ['Source', 'Publisher', 'Checked'], widths: ['*', 70, 55], rows: [...groups.values()].map(g => [[g.title, ...(g.url ? ['\n', ref(g.url.replace(/([/.?&=#-])/g, '$1\u200B'))] : [])], [g.publisher], [ref(g.checked)]]) });
  }
  return { id: 'sources', title: 'Sources', appendix: true, blocks };
}

/* ---------------------------------- entry ---------------------------------- */

/** The view the edition is built from: the client edition reads the client view (no cloud data, withheld figures). */
const editionResult = (result: WaiqResult, view: 'client' | 'consultant'): WaiqResult => (view === 'client' ? (clientView(result) as unknown as WaiqResult) : result);

export function wellArchitectedIqReport(result: WaiqResult, opts: WaiqReportOptions): ReportDocument {
  const client = opts.view === 'client';
  const r = editionResult(result, opts.view);
  const brief = r.mode === 'executive';
  const c: Ctx = { r, full: result, client, brief, opts, items: r.delivery.items };
  const used = new Set<string>();
  const body: ReportSection[] = brief
    ? [summary(c), posture(c), priorities(c), roadmap(c), help(c), methodology(c)]
    : [summary(c), posture(c), assessment(c), compliance(c), priorities(c), roadmap(c), execution(c, used), help(c), methodology(c)];
  if (brief) body[1].newPage = true;
  const doc: ReportDocument = {
    meta: {
      platform: PLATFORM, product: PRODUCT,
      title: brief ? 'Cloud posture brief' : 'Cloud posture review',
      subtitle: brief ? 'Executive view: how well the cloud is run, the biggest risks, and the decisions to take first' : 'Workshop review: posture by pillar and cloud, findings, a ranked roadmap and how to carry it out',
      client: opts.client, preparedBy: opts.preparedBy, dataProvidedBy: opts.dataProvidedBy, date: r.assessedOn,
      version: `${PRODUCT} engine ${r.engineVersion} · catalogue ${r.catalogueVersion}`, view: opts.view,
      footer: `${PLATFORM} · ${PRODUCT} · Confidential`,
      status: 'Not a compliance verdict. Planning estimates are replaced by discovery.',
      ...(opts.clientLogo ? { clientLogo: opts.clientLogo } : {}),
      ...(brief ? { layout: 'brief' as const } : {})
    },
    sections: body
  };
  walkSegments(doc, s => { if (typeof s !== 'string') { s.cite?.forEach(id => used.add(id)); } });
  if (!brief) doc.sections.push(calculation(c, doc), assumptions(c));
  const na = notApplicable(c);
  if (na && !brief) doc.sections.push(na);
  doc.sections.push(sources(c, [...used].filter(id => id.startsWith('CLM-')).sort()));
  if (!client) {
    const cd = cloudDataAppendix(c);
    if (cd) doc.sections.push(cd);
    doc.sections.push(sow(c), consultant(c));
  }
  return doc;
}

/** The statement of work draft on its own, for the consultant's "Download SOW draft" (W4-DESIGN section 8). */
export function wellArchitectedIqSow(result: WaiqResult, opts: Omit<WaiqReportOptions, 'view'>): ReportDocument {
  const full = wellArchitectedIqReport(result, { ...opts, view: 'consultant' });
  const sowSection = full.sections.find(s => s.id === 'sow')!;
  const ids = new Set<string>();
  walkSegments({ ...full, sections: [sowSection] }, s => { if (typeof s !== 'string') s.cite?.forEach(id => ids.add(id)); });
  const c: Ctx = { r: result, full: result, client: false, brief: false, opts: { ...opts, view: 'consultant' }, items: result.delivery.items };
  return {
    meta: { ...full.meta, title: 'Statement of work draft', subtitle: 'Draft for discussion: the kinds of work the findings call for, subject to contract', layout: 'brief' },
    sections: [{ ...sowSection, appendix: false }, sources(c, [...ids].sort())]
  };
}

/** The value a traced field names, read from the result the edition was built from (report checks R2). */
export function resolveWaiqField(r: WaiqResult, field: string): number | undefined {
  let m: RegExpExecArray | null;
  const num = (v: unknown) => (typeof v === 'number' ? v : undefined);
  if (field === 'overall.score') return num(r.overall.score);
  if (field === 'aiReadiness.score') return num(r.aiReadiness.score);
  if (field === 'coverage.asked') return r.coverage.asked;
  if (field === 'coverage.answered') return r.coverage.answered;
  if (field === 'findings.length') return r.findings.length;
  if (field === 'delivery.items.rest') return Math.max(0, r.delivery.items.length - BRIEF_ROWS);
  if ((m = /^findings\.count\[(\w+)\]$/.exec(field))) return r.findings.filter(f => f.severity === m![1]).length;
  if ((m = /^pillars\[(\w+)\]\.score$/.exec(field))) return num(r.pillars.find(p => p.id === m![1])?.score);
  if ((m = /^pillars\[(\w+)\]\.cap\.value$/.exec(field))) return num(r.pillars.find(p => p.id === m![1])?.cap?.value);
  if ((m = /^controls\[([\w-]+)\]\.byCloud\[(\w+)\]\.level$/.exec(field))) return num(r.controls.find(x => x.id === m![1])?.byCloud[m[2] as Cloud]?.level);
  if ((m = /^delivery\.items\[([\w@+-]+)\]\.startMonth$/.exec(field))) return r.delivery.items.find(i => i.id === m![1])?.startMonth;
  if ((m = /^delivery\.items\[([\w@+-]+)\]\.durationMonths\[(\d)\]$/.exec(field))) return r.delivery.items.find(i => i.id === m![1])?.durationMonths[Number(m[2])];
  if ((m = /^delivery\.waves\[(\w+)\]\.count$/.exec(field))) return r.delivery.waves.find(w => w.id === m![1])?.items.length;
  return undefined;
}
export const resolveWaiqTrace = (result: WaiqResult, view: 'client' | 'consultant', field: string) => resolveWaiqField(editionResult(result, view), field);

/**
 * The backlog CSV (H1, W4-DESIGN section 5): one row per finding per cloud, in priority order, with the wave, owner,
 * effort, dates, milestone, KPI, offering and the technical action and verification for that cloud. The consultant
 * file adds the cloud-data note.
 */
export function wellArchitectedIqBacklog(result: WaiqResult, view: 'client' | 'consultant' = 'consultant'): Backlog {
  const r = editionResult(result, view);
  const findings = new Map<string, Finding>(r.findings.map(f => [planId(f), f]));
  const entries = new Map(selectActions(WAIQ_PLAYBOOK, r.delivery.items.map(i => playbookControl(i.control)), r.clouds).map(s => [s.control, s.entries]));
  const offering = new Map(WAIQ_OFFERINGS.offerings.map(o => [o.id, o.name]));
  const header = ['Priority', 'Wave', 'Severity', 'Control', 'Finding', 'Cloud', 'Action', 'Technical action', 'Options', 'Verification', 'Owner', 'Effort', 'Start month', 'Duration (months)', 'Depends on', 'Milestone', 'KPI', 'Offering', 'Quick win', ...(view === 'consultant' ? ['Cloud data'] : [])];
  const rows: Array<Array<string | number>> = [];
  r.delivery.items.forEach((i, n) => {
    for (const cl of i.clouds) {
      const es = entries.get(playbookControl(i.control)) ?? [];
      const e = es.find(x => x.platform === cl) ?? es.find(x => x.platform === 'any');
      rows.push([
        n + 1, WAIQ_DELIVERY.waves.find(w => w.id === i.wave)!.name, i.severity, i.control, i.title, CLOUD_LABELS[cl],
        view === 'client' ? clientText(i.action) : i.action, e?.action ?? 'To be confirmed in discovery', e ? e.options.map(o => o.name).join('; ') : '', e?.verification ?? i.kpi,
        i.ownerRole, EFFORT_WORD[i.effort], i.startMonth, `${i.durationMonths[0]}–${i.durationMonths[1]}`, [...new Set(i.after.map(x => x.split('@')[0]))].join('; '), i.milestone, i.kpi,
        offering.get(i.offering) ?? i.offering, i.quickWin ? 'Yes' : '',
        ...(view === 'consultant' ? [findings.get(i.id)?.cloudData ?? ''] : [])
      ]);
    }
  });
  return { header, rows };
}

/** The plain text of a document, for tests and the language checks. */
export const reportText = (doc: ReportDocument) => { const out: string[] = []; walkSegments(doc, s => out.push(typeof s === 'string' ? s : s.text)); return plain(out); };
