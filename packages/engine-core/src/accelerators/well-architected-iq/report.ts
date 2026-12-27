/**
 * The Well-Architected IQ report and backlog (W4-DESIGN.md section 3; decisions H1 to H12; W4c review, decisions J1 to
 * J13), in the shared report format (src/report). Built on the server from the scored result: the PDF is a rendering of
 * this document and the backlog comes from the same result and plan, so they cannot drift apart. Nothing here changes a
 * score.
 *
 * Editions. The client edition is built from the client view: no cloud data, no scoring internals, and no levels or
 * scores when information is insufficient (R10, V1). The consultant edition adds the cloud data, the statement of work
 * draft and the consultant checks. Executive mode is a short brief (H2); workshop mode is the full report, with a body
 * of about 15 to 20 pages and the detail in appendices (J1).
 * Findings carry neutral references (F-01 ...), never control IDs, in the client edition and the backlog (J4).
 * A client edition is issued only once the gates of J8 and J9 are open; the internal-pilot override marks it as not
 * for issue.
 * Every engine number is a traced segment; offerings, playbook options and estimates cite their claims.
 */
import type { Backlog, Block, ReportDocument, ReportSection, Seg, Tone } from '../../report/model';
import { traced, walkSegments, text as plain, format, type Unit } from '../../report/model';
import { clientOffering, sowDraft } from '../../offerings/catalogue';
import { selectActions, type PlaybookEntry } from '../../playbook/catalogue';
import registerData from '../../claims/claims-register.json' with { type: 'json' };
import mappingData from './catalogue/mappings.json' with { type: 'json' };
import { CLOUD_LABELS, INDUSTRY_LABELS, REGION_LABELS, RULES, type Cloud, type Finding, type WaiqResult, type PillarResult } from './evaluate';
import { clientView } from './client-view';
import { catalogue } from './catalogue';
import { WAIQ_OFFERINGS, WAIQ_PLAYBOOK, WAIQ_DELIVERY, playbookControl } from './delivery';
import { planId, fullFixStart, type PlanItem } from './plan';
import { overlayFor, type OverlayMapping } from './overlay';

/** The working name in one place, so a rename is one change (H12). */
export const PRODUCT = 'Well-Architected IQ';
const PLATFORM = 'LTM Vantage · Responsible Advisory';
const CLAIM = new Map<string, any>((registerData as any).claims.map((c: any) => [c.id, c]));
const MAPPING: Record<string, { baseline: Array<{ framework: Cloud; ref: string; title: string }> }> = (mappingData as any).controls;
const FRAMEWORKS: Record<Cloud, { name: string; url: string; readOn: string }> = (mappingData as any).frameworks;
const FRAMEWORK: Record<Cloud, string> = { aws: 'AWS Well-Architected', azure: 'Azure Well-Architected', gcp: 'Google Cloud Well-Architected', oci: 'OCI Well-Architected' };
const ESTIMATE_CLAIM = 'CLM-WAF-014';
const OFFERING_CLAIM = 'CLM-WAF-015';
/** The internal-pilot marking (J9): on the cover and in the body of a client edition issued before the gates open. */
export const PILOT_MARK = 'Internal pilot – not for issue';
const N: any = (RULES as any).notices;
/** Overlay controls (W5), named like catalogue controls in the report. */
const OVERLAY_CATALOGUE = ['bfsi'].flatMap(i => overlayFor(i)?.controls.map(c => c.control) ?? []);

export interface WaiqReportOptions {
  client: string;
  preparedBy: string;
  /** The LTM reviewer (W4c re-check M3); the endpoint requires it, with the preparer, for the client edition. */
  reviewedBy?: string;
  dataProvidedBy: string;
  view: 'client' | 'consultant';
  clientLogo?: string;
  /** The consultant's internal-pilot override (J9): a client edition before release, marked as not for issue. */
  pilot?: boolean;
}

interface Ctx { r: WaiqResult; full: WaiqResult; client: boolean; brief: boolean; opts: WaiqReportOptions; items: PlanItem[] }

/* --------------------------------- helpers --------------------------------- */

const strong = (t: string): Seg => ({ text: t, strong: true });
const ref = (t: string): Seg => ({ text: t, ref: true });
const cite = (t: string, ids: string[]): Seg => ({ text: t, cite: ids });
const cloudName = (c: Cloud) => CLOUD_LABELS[c];
const cloudList = (cs: Cloud[]) => { const n = cs.map(cloudName); return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n.join(''); };
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const uniq = <T>(xs: T[]) => [...new Set(xs)];
/** Engine text in the client edition loses internal codes: control IDs and design-decision references in brackets. */
const CODES = /\s*\((?:(?:[A-Z]{2,4}-\d{2}|[A-Z]{1,2}\d{1,2}|W-D\d+)(?:,\s*|\s+and\s+)?)+\)/g;
const CONTROL = new Map([...catalogue.controls, ...OVERLAY_CATALOGUE].map(x => [x.id, x]));
/** A title as part of a sentence: the first letter lower case, unless the word is an acronym ("AI systems"). */
const inSentence = (t: string) => (/^[A-Z][a-z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
const TITLE = new Map([...catalogue.controls, ...OVERLAY_CATALOGUE].map(x => [x.id, inSentence(x.title)]));
/** Client text: bracketed codes go; a bare control ID that is part of the sentence becomes the control's name. */
const clientText = (t: string) => String(t ?? '').replace(CODES, '').replace(/\b(?:OPS|SEC|REL|PERF|COST|SUS|AUTO|AIR|BFSI)-\d{2}\b/g, id => TITLE.get(id) ?? 'another control');
const eng = (c: Ctx, t: string) => (c.client ? clientText(t) : String(t ?? ''));
/** A control's name for works-well lines and appendices: the catalogue title. */
const label = (c: Ctx, f: { control?: string; id?: string; title: string }) => (c.client ? f.title : `${f.title} (${f.control ?? f.id})`);
/**
 * A finding's title: its gap (B2), or for an Unknown answer a question, so an unconfirmed gap is never stated as fact
 * (W4c re-check R3).
 */
export const findingTitle = (i: Pick<PlanItem, 'gap' | 'control' | 'discovery'>) => (i.discovery ? `Not known: whether ${TITLE.get(i.control) ?? i.control}` : i.gap);
/** A finding's name: its reference and its title (J4); the consultant edition adds the control ID. */
const fname = (c: Ctx, i: Pick<PlanItem, 'ref' | 'gap' | 'control' | 'discovery'>) => (c.client ? `${i.ref} ${findingTitle(i)}` : `${i.ref} ${findingTitle(i)} (${i.control})`);
const gapName = (c: Ctx, i: Pick<PlanItem, 'gap' | 'control' | 'discovery'>) => (c.client ? findingTitle(i) : `${findingTitle(i)} (${i.control})`);
/** The severity of a group of findings, by cloud when the clouds differ (W4c re-check R4): "Critical on Microsoft Azure; Medium on AWS". */
function severityText(items: PlanItem[]): string {
  const sevs = uniq(items.map(i => i.severity));
  if (sevs.length === 1) return sevs[0];
  return sevs.map(sv => `${sv} on ${cloudList(uniq(items.filter(i => i.severity === sv).flatMap(i => i.clouds)))}`).join('; ');
}
/** The severity and clouds of a roadmap row: "Critical: Microsoft Azure and AWS", or "Critical on Microsoft Azure; Medium on AWS". */
const cloudsAndSeverity = (items: PlanItem[]) => {
  const sevs = uniq(items.map(i => i.severity));
  return sevs.length === 1 ? `${sevs[0]}: ${cloudList(uniq(items.flatMap(i => i.clouds)))}` : severityText(items);
};
/**
 * A maturity score on the 0 to 4 scale: one decimal, never rounded up ("2.4 of 4"). Formatted here rather than in the shared
 * report model, which Cost IQ governs. In this report the trace unit 'index' always means a maturity score; no other figure
 * uses it, so formatWaiq can recompute every traced text.
 */
export const formatMaturity = (v: number) => `${(Math.floor(v * 10 + 1e-9) / 10).toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} of 4`;
export const formatWaiq = (value: number, unit: Unit) => (unit === 'index' ? formatMaturity(value) : format(value, unit));
const maturity = (field: string, v: number, claims: string[] = ['CLM-WAF-001', 'CLM-WAF-010']): Seg =>
  ({ text: formatMaturity(v), trace: { field, value: v, unit: 'index', claimIds: [...claims], assumptionIds: [] } });
const count = (field: string, n: number): Seg => traced(field, n, 'count', []);
/** Three tones a reader can tell apart, plus not rated (H6). */
const tone = (s: number | null | undefined): Tone => (s == null ? 'unknown' : s >= 3 ? 'good' : s >= 2 ? 'partial' : 'bad');
const scoreSeg = (field: string, s: number | null | undefined, none = 'Not scored'): Seg[] => (s == null ? [none] : [maturity(field, s)]);
const pillarName = (r: WaiqResult, id: string) => r.pillars.find(p => p.id === id)?.name ?? id;
const levelSeg = (c: Ctx, control: string, cloud: Cloud): Seg => {
  const l = c.r.controls.find(x => x.id === control)?.byCloud[cloud]?.level;
  return l == null ? (c.r.overall.sufficient ? 'Unknown' : 'Withheld') : traced(`controls[${control}].byCloud[${cloud}].level`, l, 'count', ['CLM-WAF-001']);
};
/** Find-out work runs in weeks 1-4 or 5-8 (W4c re-check). */
const findOutWeeks = (i: PlanItem) => (i.startMonth <= 1 ? 'Weeks 1–4' : 'Weeks 5–8');
const quarter = (i: PlanItem): Seg[] => (i.discovery ? [findOutWeeks(i)] : ['Quarter ', traced(`delivery.items[${i.id}].startQuarter`, i.startQuarter, 'count', [ESTIMATE_CLAIM])]);
/** The quarters an action spans, from its start to the end of its upper duration: "Q1–Q2" (M2). */
const span = (i: PlanItem): string => {
  const from = i.discovery ? 1 : i.startQuarter;
  const to = i.discovery ? 1 : Math.ceil((fullFixStart(i) + i.durationMonths[1] - 1) / 3);
  return to > from ? `Q${from}–Q${to}` : `Q${from}`;
};
const duration = (i: PlanItem): Seg[] => i.discovery ? ['1–2 weeks'] : [
  traced(`delivery.items[${i.id}].durationMonths[0]`, i.durationMonths[0], 'count', [ESTIMATE_CLAIM]), '–',
  traced(`delivery.items[${i.id}].durationMonths[1]`, i.durationMonths[1], 'count', [ESTIMATE_CLAIM]), ' months'
];
/** Rows of the priority list in the executive brief (H2: about four pages). */
const BRIEF_ROWS = 8;
const RISKS_PER_WAVE = 3;
const EFFORT_WORD: Record<string, string> = { S: 'Small', M: 'Medium', L: 'Large' };
const WAVE_NAME = (id: string) => WAIQ_DELIVERY.waves.find(w => w.id === id)!.name;
const LEVELS = 'Levels: 0 absent; 1 initial, informal or for some workloads; 2 defined, not yet consistent; 3 managed, in place for most production workloads (the target for most controls); 4 optimised, enforced, measured and reviewed.';
/** The stacked-cap rule in words, from the rules file (W4c re-check E1). */
const STACKED_RULE = (w: any) => `two or more capping controls at level ${w.stacked.atOrBelow} or Unknown on one cloud hold the pillar there at ${w.stacked.cap} of 4`;
const PARALLEL = 'Start dates assume parallel teams; discovery sets capacity and may phase the Next wave over two quarters.';
/** Why a large high action can start in the first wave (W4c re-check). */
/** The scope line (J10, W4c re-check N8). */
const PUBLIC_CLOUD = 'Public cloud only: on-premises, private cloud and hybrid estates are out of scope. Cloud IQ assesses those estates; Sovereign IQ assesses where data and workloads may run, in the jurisdictions it covers.';
const CAPPING_HIGH = 'A high finding that can hold its pillar down also starts in the first wave, even when it is large.';
/** Works-well lines that need a scope note (H2). */
const WORKS_WELL_NOTE: Record<string, string> = { 'SEC-10': ' (notification deadlines are not assessed here)' };

/** The state today, with a "Plus …" anchor joined to the levels below it, so no cell starts with "Plus" (B1). */
function todayText(f: Finding): string {
  const ctl = CONTROL.get(f.control);
  const t = String(f.today ?? '');
  if (!ctl || f.answer === 'unknown') return t;
  for (const m of ctl.maturity) {
    const a0 = m.anchor.replace(/\.$/, '');
    if (!a0.startsWith('Plus') || !t.includes(a0)) continue;
    const chain: string[] = [];
    for (let l = m.level; l >= 0; l--) {
      const a = ctl.maturity[l].anchor.replace(/\.$/, '');
      chain.unshift(a.replace(/^Plus /, ''));
      if (!a.startsWith('Plus')) break;
    }
    return t.replace(a0, chain.join('; plus '));
  }
  return t;
}

/** Findings per control, in plan order: one row per control in the body (J1). */
function byControl(c: Ctx): Array<{ item: PlanItem; items: PlanItem[]; findings: Finding[] }> {
  const fs = new Map<string, Finding>(c.r.findings.map(f => [planId(f), f]));
  const out = new Map<string, { item: PlanItem; items: PlanItem[]; findings: Finding[] }>();
  for (const i of c.items) {
    const g = out.get(i.control) ?? { item: i, items: [], findings: [] };
    g.items.push(i);
    const f = fs.get(i.id);
    if (f) g.findings.push(f);
    out.set(i.control, g);
  }
  return [...out.values()];
}

const overlayNames = (r: WaiqResult) => r.coverage.overlaysNotApplied.map(o => (o.kind === 'industry' ? INDUSTRY_LABELS[o.value as keyof typeof INDUSTRY_LABELS] ?? o.value : REGION_LABELS[o.value as keyof typeof REGION_LABELS] ?? o.value));
const notice = (r: WaiqResult, id: string) => r.notices.find(n => n.id === id)?.text ?? '';
/** W5: an overlay was applied, so regulatory coverage is stated by the overlay notices, not as "not assessed". */
const overlayApplied = (r: WaiqResult) => !!r.overlay?.applied;
/** What was recorded but not applied, as one sentence. With an overlay applied, scores still never change (T2). */
const notAppliedText = (r: WaiqResult) => overlayApplied(r)
  ? `Recorded but not applied: ${overlayNames(r).join('; ')}. No overlay requirement is applied for these.`
  : `Recorded but not applied: ${overlayNames(r).join('; ')}. No overlay requirement is applied for these, so scores, targets and findings here do not depend on them.`;
/** The overlay notices in reading order: applied, assumed, not assessed (W5-DESIGN section 8). */
const overlayNotices = (r: WaiqResult) => ['overlay-applied', 'overlay-assumed', 'overlay-not-assessed'].map(id => notice(r, id)).filter(Boolean);
const COVERAGE_NOTICES = ['coverage', 'gcc-not-covered', 'overlays-not-applied', 'overlay-applied', 'overlay-assumed', 'overlay-not-assessed'];

/* ------------------------------ compliance view ----------------------------- */

const OVERLAY_NAME = (id: string) => (id === 'bfsi' ? 'banking, financial services and insurance' : id);
const SEVERITY_POINTS: Record<string, number> = { Critical: 4, High: 3, Medium: 2, Low: 1 };
const marketName = (m: string) => (m === 'all' ? 'all markets' : REGION_LABELS[m as keyof typeof REGION_LABELS] ?? m);
const MarketName = (m: string) => inSentenceCap(marketName(m));
/** A market as it reads inside a sentence: "the European Union" (W5d X16). */
const marketInSentence = (m: string) => (['eu', 'uk', 'us', 'ae'].includes(m) ? `the ${marketName(m)}` : marketName(m));
const OVERLAY_IDS = new Set(OVERLAY_CATALOGUE.map(x => x.id));
/** W5d X11: overlay controls are planned like any other but kept out of pillar scores (B1). */
const OVERLAY_TAG = 'Regulatory overlay control, not in the pillar score';
/** W5d X10: the fit as the reader sees it. */
const FIT_HEAD = 'How much of the clause the control addresses';
const FIT_WORD = (f: string) => (f === 'full' ? 'Most of it' : 'Part of it');
/** The clause mappings in scope (W5-DESIGN section 8): regimes the set-up applied, controls asked in this review. */
function overlayRows(r: WaiqResult): OverlayMapping[] {
  const o = r.overlay?.applied ? overlayFor(r.overlay.id) : undefined;
  if (!o) return [];
  const regimes = new Set(r.overlay!.regimes.map(g => g.regime));
  const asked = new Set(r.controls.map(x => x.id));
  const dora = r.overlay!.setup.doraScope;
  return o.mappings.filter(m => regimes.has(m.regime) && asked.has(m.control) && !(dora && m.notWhen?.doraScope?.includes(dora)));
}
/** The clauses a finding relates to, as one cell or CSV field. */
const regulatoryText = (f: Finding | undefined) => uniq((f?.regulatory ?? []).map(x => x.clause)).join('; ');
/** Regimes ranked by the findings that relate to them, severity first (the executive short version). */
function regimesByFindings(r: WaiqResult): Array<{ name: string; market: string; basis: string; binds: boolean; points: number; findings: number; clauses: string[]; worst: Finding }> {
  if (!r.overlay?.applied) return [];
  return r.overlay.regimes.map((g, n) => {
    const fs = r.findings.filter(f => f.regulatory?.some(x => x.regime === g.regime));
    const worst = [...fs].sort((a, b) => SEVERITY_POINTS[b.severity] - SEVERITY_POINTS[a.severity])[0];
    return { n, name: g.name, market: g.market, basis: g.basis, binds: g.binding && !g.pending && g.basis === 'answered', findings: fs.length, points: fs.reduce((s, f) => s + SEVERITY_POINTS[f.severity], 0),
      clauses: uniq(fs.flatMap(f => f.regulatory!.filter(x => x.regime === g.regime).map(x => x.clause))), worst };
  // W5d X16: binding regimes the set-up selected come first, then guidance, standards and assumed regimes; points within each.
  }).filter(x => x.findings > 0).sort((a, b) => Number(b.binds) - Number(a.binds) || b.points - a.points || a.n - b.n);
}
/** The lowest level across the clouds, against the target, for one control. */
function levelAgainstTarget(c: Ctx, control: string): Seg[] {
  const x = c.r.controls.find(y => y.id === control);
  if (!x) return ['—'];
  const clouds = c.r.clouds.filter(cl => x.byCloud[cl]);
  const known = clouds.filter(cl => x.byCloud[cl]!.level != null);
  const low = known.sort((a, b) => x.byCloud[a]!.level! - x.byCloud[b]!.level!)[0] ?? clouds[0];
  // W5d X10: no suffix for a control answered once for the estate; "(all clouds)" when the clouds are level.
  const estate = CONTROL.get(control)?.scope === 'estate';
  const tied = known.length === clouds.length && known.every(cl => x.byCloud[cl]!.level === x.byCloud[low]!.level);
  const suffix = estate || clouds.length < 2 || !known.length ? [] : [tied ? ' (all clouds)' : ` (lowest: ${cloudName(low)})`];
  return low ? [levelSeg(c, control, low), ` of ${x.target}`, ...suffix] : ['—'];
}

function overlayBlocks(c: Ctx): Block[] {
  const { r } = c, ov = r.overlay;
  if (!ov?.applied) return [];
  const o = overlayFor(ov.id)!;
  const blocks: Block[] = [{ kind: 'paragraph', segs: [
    `The ${OVERLAY_NAME(ov.id)} overlay maps the controls asked in this review to the clauses they help meet. A control that helps meet a clause does not by itself meet it, and a level at or above target is not a finding of compliance. Scores are not changed by the overlay; targets rise only where a cited binding clause asks for more. The overlay's own controls are planned like any other but kept out of the pillar scores, so scores stay comparable across industries.`
  ] }];
  blocks.push({ kind: 'subheading', text: 'Regimes in scope' });
  blocks.push({ kind: 'list', small: true, items: ov.regimes.map(g => [strong(g.name), ` (${marketName(g.market)}${g.pending ? '; not yet applicable' : g.binding ? '' : '; guidance or industry standard'}): `,
    g.pending ? g.reason
      : g.basis === 'assumed' ? `applied and marked assumed because ${g.assumedBecause.join(' and ')}.`
      : !g.sectorWide ? `selected by the set-up answers. ${g.reason}` : `applies to the sector in this market. ${g.reason}`] ) });
  const yesNo: Record<string, string> = { yes: 'yes', no: 'no', unknown: 'not known' };
  const setupMarkets = new Set(ov.markets);
  const setupText = [
    ov.setup.entityTypes?.length ? `entity type ${ov.setup.entityTypes.map(e => o.setup.entityTypes.find(x => x.id === e)?.label ?? e).join(', ')}` : 'entity type not given',
    ov.setup.supervisors?.length ? `supervisors ${ov.setup.supervisors.map(s => (s === 'unknown' ? 'not known' : o.setup.supervisors.find(x => x.id === s)?.label ?? s)).join(', ')}` : 'supervisors not given',
    `card data in the cloud ${yesNo[ov.setup.cardData ?? ''] ?? 'not given'}`,
    ...(setupMarkets.has('us') ? [`SEC registrant ${yesNo[ov.setup.secRegistrant ?? ''] ?? 'not given'}`] : []),
    ...(setupMarkets.has('eu') ? [`DORA framework ${ov.setup.doraScope && ov.setup.doraScope !== 'unknown' ? (o.setup.doraScope.find(x => x.id === ov.setup.doraScope)?.label ?? ov.setup.doraScope).toLowerCase() : 'not given, so the full framework is assumed'}`] : [])
  ];
  blocks.push({ kind: 'paragraph', style: 'small', segs: [`Set-up answers: ${setupText.join('; ')}.`] });
  if (ov.targets.length) blocks.push({ kind: 'paragraph', style: 'small', segs: ['Raised targets: ', ov.targets.map(t => `${c.client ? TITLE.get(t.control) : `${TITLE.get(t.control)} (${t.control})`} from ${t.from} to ${t.to} (${uniq(t.by.map(b => b.clause)).join('; ')})`).join('; '), '.'] });
  const rows = overlayRows(r);
  const name = new Map(ov.regimes.map(g => [g.regime, g.name]));
  const markets = uniq(ov.regimes.map(g => g.market)).filter(m => rows.some(x => ov.regimes.find(g => g.regime === x.regime)!.market === m));
  for (const m of markets) for (const g of ov.regimes.filter(y => y.market === m)) {
    const inRegime = rows.filter(x => x.regime === g.regime);
    if (!inRegime.length) continue;
    blocks.push({ kind: 'subheading', text: `${MarketName(m)}: ${name.get(g.regime) ?? g.regime}` });
    blocks.push({ kind: 'table', small: true,
      head: ['Clause: what the control helps meet', 'Control', 'Level against target', FIT_HEAD, ...(c.client ? [] : ['Claims'])],
      widths: c.client ? ['*', 120, 60, 55] : ['*', 100, 55, 50, 70],
      rows: inRegime.map(x => [
        [cite(`${x.clause}: ${x.helps}`, x.claims), ...(x.condition ? [{ text: `\nCondition: ${x.condition}.`, italic: true }] : [])],
        [c.client ? inSentenceCap(TITLE.get(x.control) ?? x.control) : `${inSentenceCap(TITLE.get(x.control) ?? x.control)} (${x.control})`, ...(OVERLAY_IDS.has(x.control) ? [{ text: `\n${OVERLAY_TAG}`, italic: true }] : [])],
        levelAgainstTarget(c, x.control), [FIT_WORD(x.fit)],
        ...(c.client ? [] : [[x.claims.map(id => `${id} (${CLAIM.get(id)?.verification ?? 'missing'})`).join(', ')]])
      ]) });
  }
  if (rows.length) blocks.push({ kind: 'paragraph', style: 'small', segs: [
    `${FIT_HEAD}: "Most of it" means the control's level-3 anchor addresses every element of the clause, within the cloud estate assessed; "Part of it" means other measures are needed too. Level against target is the lowest known level across the clouds, "(all clouds)" when they are level; a control answered once for the estate has no suffix.`,
    ...(c.client ? [] : [' Claims: V verified against the official text; P primary source given, article not re-read; S secondary source only; COUNSEL reviewed by counsel.'])] });
  return blocks;
}
const inSentenceCap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

const worstName = (c: Ctx, f: Finding) => { const i = c.items.find(y => y.control === f.control); return i ? gapName(c, i) : inSentenceCap(TITLE.get(f.control) ?? f.control); };

/** The executive short version (W5-DESIGN section 8): the five regimes most relevant to the findings, and coverage. */
function overlayBrief(c: Ctx): ReportSection | null {
  const { r } = c;
  if (!r.overlay?.applied) return null;
  const top = regimesByFindings(r).slice(0, 5);
  const ms = uniq(r.overlay.markets.map(marketInSentence));
  const blocks: Block[] = [{ kind: 'paragraph', segs: [`The ${OVERLAY_NAME(r.overlay.id)} overlay was applied for ${ms.length < 2 ? ms.join('') : `${ms.slice(0, -1).join(', ')} and ${ms[ms.length - 1]}`}. The regimes below relate most to the findings: binding regimes selected by the set-up answers first, then guidance, standards and assumed regimes, each ranked by the severity of the findings that relate to them. A control that helps meet a clause does not by itself meet it.`] }];
  blocks.push(top.length
    ? { kind: 'list', items: top.map(x => [strong(x.name), ` (${marketName(x.market)}${x.basis === 'assumed' ? '; assumed' : x.binds ? '' : '; guidance or standard'}): `, `${x.findings} ${plural(x.findings, 'finding relates', 'findings relate')} to it, through ${x.clauses.join('; ')}. Most severe: ${worstName(c, x.worst)} (${x.worst.severity.toLowerCase()}).`]) }
    : { kind: 'paragraph', segs: ['No finding relates to a clause in the regimes applied.'] });
  const na = notice(r, 'overlay-not-assessed');
  blocks.push({ kind: 'paragraph', style: 'small', segs: [`${r.overlay.regimes.length} ${plural(r.overlay.regimes.length, 'regime is', 'regimes are')} in scope in all. `, ...(na ? [na] : []), ' The workshop report maps each clause to its control.'] });
  return { id: 'overlay', title: 'Regulatory overlay', blocks };
}

/* ----------------------------------- gates ---------------------------------- */

/** Critical and high findings with a confirmed gap and no technical execution for one of their clouds (J8). */
export function executionGaps(result: WaiqResult): string[] {
  const items = result.delivery.items.filter(i => !i.discovery && (i.severity === 'Critical' || i.severity === 'High'));
  const selected = new Map(selectActions(WAIQ_PLAYBOOK, items.map(i => playbookControl(i.control)), result.clouds).map(s => [s.control, s.entries]));
  return uniq(items.filter(i => {
    const es = selected.get(playbookControl(i.control)) ?? [];
    return i.clouds.some(cl => !es.some(e => e.platform === 'any' || e.platform === cl));
  }).map(i => i.control));
}

/**
 * Why a client edition cannot be issued yet (J8, J9): counsel has not approved the notices, the owner has not released
 * the delivery library, or (workshop) a critical or high finding has no technical execution. Empty when it can be issued.
 */
export function clientIssueBlockers(result: WaiqResult): string[] {
  const out: string[] = [];
  if (N.counselReview !== 'approved') out.push('Counsel has not yet approved the notice text.');
  if (WAIQ_DELIVERY.status !== 'released' || WAIQ_DELIVERY.signOff?.version !== WAIQ_DELIVERY.catalogueVersion) out.push(`The delivery library (${WAIQ_DELIVERY.catalogueVersion}) is a draft; the owner releases it before a client edition is issued.`);
  const ov = result.overlay;
  if (ov?.applied && ov.status !== 'released') out.push(`The ${OVERLAY_NAME(ov.id)} overlay (${ov.version}) is a draft; counsel reviews its regulatory text and the owner releases it before a client edition is issued.`);
  if (result.mode === 'workshop') {
    const gaps = executionGaps(result);
    if (gaps.length) out.push(`Technical execution is not yet written for ${gaps.length} critical or high ${plural(gaps.length, 'finding', 'findings')}: ${gaps.join(', ')}.`);
  }
  return out;
}

/* --------------------------------- sections -------------------------------- */

function summary(c: Ctx): ReportSection {
  const { r } = c, o = r.overall;
  const blocks: Block[] = [];
  const scope = r.scope === 'estate' ? 'cloud estate' : 'workload';
  const unknown = r.coverage.unknown.length;
  blocks.push({ kind: 'paragraph', style: 'lead', segs: [
    `${c.opts.client}'s ${scope} on ${cloudList(r.clouds)} was assessed in ${r.mode === 'executive' ? 'executive' : 'workshop'} mode on `, ref(r.assessedOn), ': ',
    count('coverage.withLevel', r.coverage.answered - unknown), ' of ', count('coverage.asked', r.coverage.asked), ' asked controls answered with a level',
    ...(unknown ? [', ', count('coverage.unknownCount', unknown), ' Unknown'] : []), '; ',
    count('findings.length', r.findings.length), ` ${plural(r.findings.length, 'finding', 'findings')}.`
  ] });
  const sev = (s: string) => r.findings.filter(f => f.severity === s).length;
  const allUnknown = c.items.length > 0 && c.items.every(i => i.discovery);
  blocks.push({ kind: 'kpis', items: [
    { label: 'Core posture', value: o.score == null ? [o.sufficient ? 'Not scored' : 'Insufficient information to score'] : [maturity('overall.score', o.score)],
      note: o.confidence ? [`Confidence ${o.confidence.band.toLowerCase()}`] : undefined },
    { label: 'AI readiness', value: !r.aiReadiness.assessed ? ['Not assessed'] : r.aiReadiness.score == null ? ['Not scored'] : [maturity('aiReadiness.score', r.aiReadiness.score)],
      note: ['Reported on its own, not in the core score'] },
    { label: allUnknown ? 'Critical and high unknowns' : 'Critical and high findings', value: [count('findings.count[Critical]', sev('Critical')), ' critical, ', count('findings.count[High]', sev('High')), ' high'] },
    { label: 'Actions starting in the first wave', value: [count('delivery.waves[now].count', r.delivery.waves.find(w => w.id === 'now')!.items.length)], note: ['Months 1 to 3'] }
  ] });
  blocks.push({ kind: 'paragraph', style: 'fine', segs: [LEVELS] });
  // The brief says on page 1 that it is indicative (W4c re-check, CIO Q5).
  if (c.brief && notice(r, 'indicative')) blocks.push({ kind: 'paragraph', style: 'fine', segs: [strong('Indicative view. '), eng(c, notice(r, 'indicative')), ' A workshop asks every control and raises confidence.'] });
  if (!o.sufficient) blocks.push({ kind: 'callout', tone: 'warn', title: 'Insufficient information to score', segs: [eng(c, notice(r, 'insufficient-information'))] });
  if (r.clouds.length > 1 && o.score != null) blocks.push({ kind: 'paragraph', segs: [
    'By cloud: ', ...r.clouds.flatMap((cl, n): Seg[] => [n ? '; ' : '', `${cloudName(cl)} `, ...(o.byCloud[cl] == null ? ['not scored'] : [maturity(`overall.byCloud[${cl}]`, o.byCloud[cl]!)])]),
    `, combined ${r.cloudSharesAssumedEqual ? 'with equal weight' : 'by share of cloud spend'}.`
  ] });
  // Where the serious findings sit, by cloud (W4c re-check, CIO "so what").
  if (r.clouds.length > 1) {
    const major = c.items.filter(i => !i.discovery && (i.severity === 'Critical' || i.severity === 'High'));
    const on = uniq(major.flatMap(i => i.clouds));
    const n = (sv: string) => major.filter(i => i.severity === sv).length;
    if (major.length && on.length === 1) blocks.push({ kind: 'paragraph', segs: [
      strong(`Every critical and high finding is on ${cloudName(on[0])}`), ' (', count('delivery.major.critical', n('Critical')), ' critical, ', count('delivery.major.high', n('High')), ' high); ',
      `on ${cloudList(r.clouds.filter(cl => cl !== on[0]))} the findings are medium or low. The main task is to bring ${cloudName(on[0])} up to the others, starting with its critical findings in the first quarter.`
    ] });
  }
  if (o.lowestPillars && o.score != null) blocks.push({ kind: 'paragraph', segs: o.lowestPillars.allTied
    ? tieText(c, o.lowestPillars.pillars[0], o.lowestPillars.score)
    : [`${plural(o.lowestPillars.pillars.length, 'The weakest pillar is', 'The weakest pillars are')} `, o.lowestPillars.pillars.map(p => pillarName(r, p)).join(', '), ' at ', maturity(`pillars[${o.lowestPillars.pillars[0]}].score`, o.lowestPillars.score), '.'] });
  const groups = byControl(c).filter(g => g.item.severity === 'Critical' || g.item.severity === 'High').slice(0, c.brief ? 3 : 5);
  blocks.push({ kind: 'subheading', text: allUnknown ? 'Top unknowns' : 'Top risks' });
  blocks.push(groups.length
    ? { kind: 'list', items: groups.map(g => { const major = g.items.filter(i => i.severity === g.item.severity); return [
      strong(`${g.item.severity}: `), fname(c, g.item), ` (${cloudList(uniq(major.flatMap(i => i.clouds)))}${major.length < g.items.length ? `; ${severityText(g.items.filter(i => !major.includes(i))).toLowerCase()}` : ''}). `,
      eng(c, g.findings[0] ? todayText(g.findings[0]).replace(/([^.])$/, '$1.') : '')]; }) }
    : { kind: 'paragraph', segs: ['No critical or high findings.'] });
  blocks.push({ kind: 'subheading', text: o.sufficient ? 'Decisions for the CIO' : 'First steps for the CIO' });
  blocks.push(r.delivery.topDecisions.length
    ? { kind: 'list', items: r.delivery.topDecisions.slice(0, c.brief ? 3 : 5).map(d => { const i = c.items.find(x => x.control === d.control);
      return [cite(eng(c, d.decision).replace(/\.?$/, '.'), [ESTIMATE_CLAIM]), ...(i ? [` ${i.ownerRole}; `, ...quarter(i).map(q => (typeof q === 'string' ? q.toLowerCase() : q)), '.'] : [])]; }) }
    : { kind: 'paragraph', segs: ['No decisions are needed: no control is below its target.'] });
  // One box on page 1 for coverage and the verdict (C3, B8).
  if (r.coverage.overlaysNotApplied.length || overlayApplied(r)) blocks.push({ kind: 'callout', tone: 'warn', title: 'Coverage: not a compliance verdict', segs: [
    ...overlayNotices(r).flatMap(t => [t, ' ']),
    ...(r.coverage.overlaysNotApplied.length ? [`${notAppliedText(r)} `] : []), notice(r, 'coverage'), ...(notice(r, 'gcc-not-covered') ? [' ', notice(r, 'gcc-not-covered')] : []),
    ' ', eng(c, notice(r, 'not-a-compliance-verdict')), ...(c.brief ? [' ', PUBLIC_CLOUD] : [])
  ] });
  else blocks.push({ kind: 'callout', tone: 'warn', title: 'Not a compliance verdict', segs: [eng(c, notice(r, 'not-a-compliance-verdict')), ...(c.brief ? [' ', PUBLIC_CLOUD] : [])] });
  return { id: 'summary', title: 'Executive summary', blocks };
}

/** A tie, stated as the facts are (W4c re-check E4): which findings sit lower, and why the score does not move. */
function tieText(c: Ctx, pillar: string, score: number): Seg[] {
  // Overlay controls are not scored (T2), so they never explain why a score sits where it does.
  const lower = byControl(c).filter(g => !g.item.discovery && !c.r.controls.find(x => x.id === g.item.control)?.overlay && g.findings.some(f => f.clouds.some(cl => { const l = c.r.controls.find(x => x.id === f.control)?.byCloud[cl]?.level; return l != null && l < score; })));
  const head: Seg[] = ['Every rated pillar scores ', maturity(`pillars[${pillar}].score`, score), '. '];
  if (!lower.length) return [...head, 'The answers sit at one level throughout; confirm the levels in a workshop.'];
  const refs = lower.map(g => g.item.ref);
  const named = refs.length > 3 ? `${refs.slice(0, 3).join(', ')} and ${refs.length - 3} more` : refs.join(refs.length === 2 ? ' and ' : ', ');
  return [...head, `Most answers are at that level; ${named} ${plural(lower.length, 'is', 'are')} lower, but no cap holds a pillar below it. Confirm the levels in a workshop.`];
}

/** Clouds tied for weakest show "Tied" (B6). */
function weakestCell(c: Ctx, p: PillarResult): Seg[] {
  const scores = c.r.clouds.map(cl => p.byCloud[cl]?.score).filter((s): s is number => s != null);
  if (scores.length < 2) return ['—'];
  const min = Math.min(...scores);
  if (scores.filter(s => s === min).length > 1) return ['Tied'];
  return [p.weakestCloud ? cloudName(p.weakestCloud) : '—'];
}

const sharesText = (r: WaiqResult) => r.clouds.map(cl => `${cloudName(cl)} ${Math.round(((r.cloudShares as any)[cl] ?? 0) * 100)}%`).join(', ');

function posture(c: Ctx): ReportSection {
  const { r } = c;
  const core = r.pillars.filter(p => p.assessed && p.id !== 'AIR');
  const shares = r.clouds.length > 1 ? (r.cloudSharesAssumedEqual ? ' No spend shares were given, so each cloud counts equally.' : ` Spend shares as given: ${sharesText(r)}.`) : '';
  const blocks: Block[] = [];
  blocks.push({ kind: 'paragraph', segs: [
    'Each pillar scores 0 to 4 against written maturity anchors, with level 3 the target for most controls. ',
    r.clouds.length > 1 ? `Each cloud is scored on its own, then combined ${r.cloudSharesAssumedEqual ? 'with equal weight' : 'by its share of cloud spend'}.${shares} ` : '',
    'A weak control that can hold its pillar down caps the pillar score.'
  ] });
  if (r.overall.sufficient) {
    const cells = core.map(p => r.clouds.map(cl => p.byCloud[cl]?.score ?? null));
    const identical = cells.length > 0 && cells.every(row => row.every(x => x === cells[0][0]));
    if (c.brief && identical) blocks.push({ kind: 'table', small: true, head: ['Every pillar, every cloud'], widths: ['*'], rows: [[[cells[0][0] == null ? 'Not rated' : `${cells[0][0].toFixed(1)} of 4`]]] });
    else blocks.push({ kind: 'heatmap', rows: core.map(p => ({ label: p.name, cells: [
      ...r.clouds.map(cl => { const x = p.byCloud[cl]; return { label: cloudName(cl), note: x?.score == null ? 'Not rated' : `${x.score.toFixed(1)} of 4${x.cap?.binds ? ', capped' : ''}`, tone: tone(x?.score) }; }),
      ...(r.clouds.length > 1 ? [{ label: 'Combined', note: p.score == null ? 'Not rated' : `${p.score.toFixed(1)} of 4`, tone: tone(p.score) }] : [])
    ] })), legend: [{ tone: 'good', label: '3 or more' }, { tone: 'partial', label: '2 to 2.9' }, { tone: 'bad', label: 'Below 2' }, { tone: 'unknown', label: 'Not rated' }] });
  }
  if (!c.brief || !r.overall.sufficient) blocks.push({ kind: 'table', head: ['Pillar', 'Score', 'Confidence', 'Held by a cap', ...(r.clouds.length > 1 ? ['Weakest cloud'] : [])], widths: ['*', 60, 60, 120, ...(r.clouds.length > 1 ? [70] : [])],
    rows: [...core, ...r.pillars.filter(p => p.assessed && p.id === 'AIR')].map(p => [
      [p.id === 'AIR' ? `${p.name} (separate)` : p.name],
      p.rated ? scoreSeg(`pillars[${p.id}].score`, p.score, 'Withheld') : ['Not rated'],
      [p.confidence ? p.confidence.band : '—'],
      capCell(c, p),
      ...(r.clouds.length > 1 ? [weakestCell(c, p)] : [])
    ]) });
  const notAssessed = r.coverage.pillarsNotAssessed;
  if (notAssessed.length) blocks.push({ kind: 'paragraph', style: 'small', segs: [strong('Not assessed: '), notAssessed.map(p => `${pillarName(r, p.pillar)} (${eng(c, p.reason)})`).join('; '), '.'] });
  const notRated = r.pillars.filter(p => p.assessed && !p.rated && p.notRatedReason);
  if (notRated.length) blocks.push({ kind: 'paragraph', style: 'small', segs: [strong('Not rated: '), notRated.map(p => `${p.name}: ${eng(c, p.notRatedReason!)}`).join(' '), ''] });
  const self = core.filter(p => p.rated && p.selfReported);
  if (self.length && r.coverage.answered > r.coverage.unknown.length) blocks.push({ kind: 'paragraph', style: 'small', segs: [strong('On the client\'s word only: '), self.map(p => p.name).join(', '), '. No capping control in these pillars has a document or cloud evidence, so confidence is lower.'] });
  return { id: 'posture', title: 'Posture by pillar', blocks };
}

function capCell(c: Ctx, p: PillarResult): Seg[] {
  if (p.score == null) return ['—'];
  if (!p.cap) return ['No capping control below target'];
  const by = p.cap.by.map(b => { const ctl = c.r.controls.find(x => x.id === b.control); return ctl ? label(c, ctl) : b.control; }).join('; ');
  if (p.cap.combined === 'share') return [`Per cloud: ${by}`];
  if (!p.cap.binds) return [`Cap not reached: ${by}`];
  return ['At most ', maturity(`pillars[${p.id}].cap.value`, p.cap.value, ['CLM-WAF-007']), stackedWhy(c, p) ?? '', `: ${by}`];
}

/** Why a pillar is held at the stacked cap (W4c re-check E1): several capping controls at level 0 or Unknown on one cloud. */
function stackedWhy(c: Ctx, p: PillarResult): string | null {
  const W: any = (RULES as any).weakestLink;
  if (!p.cap || p.cap.value !== W.stacked.cap) return null;
  const on = c.r.clouds.filter(cl => p.byCloud[cl]?.cap?.value === W.stacked.cap);
  if (!on.length) return null;
  const n = Math.max(...on.map(cl => p.byCloud[cl]!.cap!.by.length));
  return ` (${n} capping controls at level 0 or Unknown on ${cloudList(on)})`;
}

function assessment(c: Ctx): ReportSection {
  const { r } = c;
  const groups = byControl(c);
  const blocks: Block[] = [{ kind: 'paragraph', segs: ['For each pillar: what works well (at or above target), the findings by severity with the level on each cloud, and what is reported but not yet evidenced. Every finding on every cloud is listed in the appendix.'] }];
  for (const p of r.pillars.filter(x => x.assessed)) {
    const good = r.worksWell.filter(w => w.pillar === p.id);
    const bad = groups.filter(g => g.item.pillar === p.id);
    const unproven = r.reportedNotEvidenced.filter(w => w.pillar === p.id);
    if (!good.length && !bad.length && !unproven.length) continue;
    blocks.push({ kind: 'subheading', text: p.name });
    if (good.length) blocks.push({ kind: 'list', small: true, items: good.map(w => [strong('Works well: '), label(c, w), WORKS_WELL_NOTE[w.control] ?? '', ...(OVERLAY_IDS.has(w.control) ? [{ text: ` (${OVERLAY_TAG.charAt(0).toLowerCase()}${OVERLAY_TAG.slice(1)})`, italic: true }] : []), ` (${cloudList(w.clouds)}; ${w.evidence === 'automated' ? 'checked in the cloud' : w.evidence === 'document' ? 'documented' : 'stated'})`, ...(c.client || !w.cloudData ? [] : [{ text: ` Cloud data: ${w.cloudData}`, italic: true }])]) });
    if (bad.length) blocks.push({ kind: 'table', small: true, head: ['Finding', 'Severity', 'Today, by cloud', 'What to do'], widths: [120, 45, '*', '*'], rows: bad.map(g => [
      [fname(c, g.item), ...(OVERLAY_IDS.has(g.item.control) ? [{ text: `\n${OVERLAY_TAG}`, italic: true }] : [])], [severityText(g.items)],
      g.findings.flatMap((f, n): Seg[] => [n ? '\n' : '', strong(cloudList(f.clouds)),
        ...(f.answer === 'unknown' ? [': Unknown. '] : [' (level ', ...f.clouds.flatMap((cl, k): Seg[] => [k ? ', ' : '', levelSeg(c, f.control, cl)]), '): ']), f.answer === 'unknown' ? '' : eng(c, todayText(f)),
        ...(c.client || !f.cloudData ? [] : [{ text: `\nCloud data: ${f.cloudData}`, italic: true }])]),
      [eng(c, g.item.action)]
    ]) });
    if (unproven.length) blocks.push({ kind: 'list', small: true, items: unproven.map(w => [strong('Reported, not evidenced: '), label(c, w), w.note ? `. ${eng(c, w.note)}` : '']) });
  }
  // W5d X11: one non-score line for the overlay's own controls.
  const own = r.controls.filter(x => OVERLAY_IDS.has(x.id));
  if (own.length) {
    const at = own.filter(x => r.worksWell.some(w => w.control === x.id)).length;
    blocks.push({ kind: 'paragraph', style: 'small', segs: [strong('Regulatory overlay controls: '), `${at} of ${own.length} at or above target. They are not in the pillar scores.`] });
  }
  if (r.advice.length) blocks.push({ kind: 'subheading', text: 'Advice outside the scored controls' }, { kind: 'list', small: true, items: r.advice.map(a => [label(c, a), ': ', eng(c, a.statement)]) });
  return { id: 'assessment', title: 'What works well, what does not, and what to do', blocks };
}

function coverage(c: Ctx): ReportSection {
  const { r } = c;
  const blocks: Block[] = [{ kind: 'paragraph', segs: ['Each finding is shown next to the provider framework items it relates to, for reference, in the appendix "Framework alignment". A finding is not a failed framework item, and an item not listed has not been assessed. The providers do not set a pass mark: AWS describes a Well-Architected review as "a constructive conversation … not an audit mechanism".'] }];
  blocks.unshift(...overlayBlocks(c));
  blocks.push({ kind: 'subheading', text: 'Coverage statement' });
  const items: Seg[][] = [];
  for (const t of overlayNotices(r)) items.push([t]);
  if (r.coverage.overlaysNotApplied.length) items.push([notAppliedText(r)]);
  else if (!overlayApplied(r)) items.push(['No industry or regional overlay was recorded.']);
  items.push([notice(r, 'coverage')]);
  if (notice(r, 'gcc-not-covered')) items.push([notice(r, 'gcc-not-covered')]);
  items.push([PUBLIC_CLOUD]);
  blocks.push({ kind: 'list', items });
  return { id: 'compliance', title: overlayApplied(r) ? 'Regulatory overlay, framework alignment and coverage' : 'Framework alignment and coverage', blocks };
}

function priorities(c: Ctx): ReportSection {
  const blocks: Block[] = [{ kind: 'paragraph', segs: ['Findings ranked by severity, then by effort, so the smaller actions in each band come first; findings tied on both keep the order of the control catalogue. A quick win is a critical or high gap with small effort and nothing to wait for; it starts in the first quarter. Effort and owner roles are ', cite('LTM planning estimates', [ESTIMATE_CLAIM]), '.'] }];
  const groups = byControl(c);
  if (!groups.length) return { id: 'priorities', title: 'Priority list', blocks: [...blocks, { kind: 'paragraph', segs: ['No findings: every asked control is at or above its target.'] }] };
  const refOf = (id: string) => c.items.find(y => y.id === id)?.ref ?? '';
  // W5d R15: in the brief, the service-level decision (BFSI-02) carries the workload recovery findings it covers, so one gap is one decision.
  const covers = (g: typeof groups[number]) => (c.brief && g.item.control === 'BFSI-02' ? groups.filter(y => ['REL-01', 'REL-04'].includes(y.item.control)) : []);
  const coveredIds = new Set(groups.flatMap(covers).map(y => y.item.control));
  const shown = c.brief ? groups.filter(g => !coveredIds.has(g.item.control)).slice(0, BRIEF_ROWS) : groups;
  blocks.push({ kind: 'table', small: true, head: ['Ref', 'Finding', 'Severity', 'Clouds', 'Effort', 'Owner', 'Starts', 'Quick win'], widths: [30, '*', 45, 65, 40, 80, 50, 35], rows: shown.map(g => {
    const first = g.items.reduce((a, b) => (b.startMonth < a.startMonth ? b : a));
    const after = uniq(g.items.flatMap(i => i.after.map(refOf)));
    return [
      [ref(g.item.ref)], [gapName(c, g.item), ...(after.length ? [`\nAfter: ${after.join(', ')}`] : []),
        ...(covers(g).length ? [`\nAlso covers: ${covers(g).map(y => y.item.ref).join(', ')}`] : []),
        ...(OVERLAY_IDS.has(g.item.control) ? [{ text: `\n${OVERLAY_TAG}`, italic: true }] : [])], [severityText(g.items)],
      [cloudList(uniq(g.items.flatMap(i => i.clouds)))], [g.item.discovery ? 'Find out' : EFFORT_WORD[g.item.effort]], [g.item.ownerRole], quarter(first), [g.items.some(i => i.quickWin) ? 'Yes' : '']
    ];
  }) });
  const rest = groups.length - shown.length - coveredIds.size;
  if (rest > 0) blocks.push({ kind: 'paragraph', style: 'small', segs: [count('delivery.controls.rest', rest), ` more ${plural(rest, 'finding is', 'findings are')} in the backlog file, in the same order.`] });
  return { id: 'priorities', title: 'Priority list', blocks };
}

function discoveryPlan(c: Ctx): ReportSection {
  const find = c.items.filter(i => i.discovery);
  const confirmed = byControl(c).filter(g => !g.item.discovery);
  const blocks: Block[] = [{ kind: 'paragraph', segs: [
    'There is not yet enough information to plan a full programme, so the first step is to find out. Each task below takes one to two weeks; critical, high and capping questions run in weeks 1 to 4 and the rest in weeks 5 to 8, about six to eight weeks in all with the owners working in parallel. These are ',
    cite('LTM planning estimates', [ESTIMATE_CLAIM]), '. When the answers are in, the assessment is scored again and the roadmap is planned from it. No cost is estimated.'
  ] }];
  const controls = uniq(find.map(i => i.control));
  if (find.length) blocks.push({ kind: 'table', small: true, head: ['Ref', 'Find out', 'Owner', 'Starts'], widths: [30, '*', 90, 55], rows: controls.map(ctl => {
    const its = find.filter(i => i.control === ctl), i = its[0];
    return [[ref(i.ref)], [strong(gapName(c, i)), ` (${cloudList(uniq(its.flatMap(x => x.clouds)))})`, '\n', eng(c, i.action)], [i.ownerRole], quarter(i)];
  }) });
  blocks.push({ kind: 'subheading', text: 'Open questions' });
  blocks.push({ kind: 'paragraph', style: 'small', segs: [find.length
    ? `The client could not answer ${controls.length} of the asked controls. The owners named above hold the answers; documents or a read-only check settle them faster than another interview.`
    : 'None.'] });
  blocks.push({ kind: 'subheading', text: 'A read-only check' });
  blocks.push({ kind: 'paragraph', segs: ['LTM\'s read-only collector can answer many of these questions directly. It runs with temporary read-only access that you grant and revoke, and returns aggregate counts only, with no resource names or identifiers. It counts as evidence once each check is verified.'] });
  if (confirmed.length) blocks.push({ kind: 'subheading', text: 'Confirmed gaps, to plan after discovery' }, { kind: 'list', small: true, items: confirmed.map(g => [fname(c, g.item), ` (${g.item.severity.toLowerCase()})`]) });
  return { id: 'roadmap', title: 'Discovery plan', blocks };
}

/** The busiest start quarter and the owner role with most starts in it (W4c re-check, CIO Q10). */
function busiest(c: Pick<Ctx, 'items'>): { quarter: number; count: number; owner: string; ownerCount: number } | null {
  const actions = c.items.filter(i => !i.discovery);
  if (!actions.length) return null;
  const byQ = new Map<number, PlanItem[]>();
  for (const i of actions) byQ.set(i.startQuarter, [...(byQ.get(i.startQuarter) ?? []), i]);
  const [quarter, its] = [...byQ].sort((a, b) => b[1].length - a[1].length || a[0] - b[0])[0];
  const byOwner = new Map<string, number>();
  for (const i of its) byOwner.set(i.ownerRole, (byOwner.get(i.ownerRole) ?? 0) + 1);
  const [owner, ownerCount] = [...byOwner].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return { quarter, count: its.length, owner, ownerCount };
}

function roadmap(c: Ctx): ReportSection {
  if (!c.r.overall.sufficient) return discoveryPlan(c);
  const blocks: Block[] = [{ kind: 'paragraph', segs: [
    'Severity sets the earliest wave; a prerequisite can delay the full fix. A critical finding starts in the first wave, with a first step where its full fix waits on another. ',
    CAPPING_HIGH, ' A quick win is a critical or high gap with small effort and nothing to wait for; it starts in the first wave. An action that depends on another starts once that one is expected to reach its milestone. ',
    ...(c.brief ? [] : ['Within a wave, actions are in start order, then by severity and effort; findings split by cloud share a row, which names each cloud and its severity. ']),
    PARALLEL, ' Durations and effort are ', cite('LTM planning estimates', [ESTIMATE_CLAIM]), ' (small 1–2 months, medium 2–4, large 4–9; a find-out task 1–2 weeks) that discovery and a statement of work replace. The backlog file has every action with its KPI. No cost is estimated.'
  ] }];
  const load = busiest(c);
  if (load && !c.brief) blocks.push({ kind: 'paragraph', style: 'small', segs: [
    count('delivery.busiest.count', load.count), ` actions start in quarter ${load.quarter}, the busiest; the largest load is the ${inSentence(load.owner)}'s team with `, count('delivery.busiest.ownerCount', load.ownerCount), '. Discovery confirms what can run in parallel.'
  ] });
  if (!c.items.length) return { id: 'roadmap', title: 'Roadmap', blocks: [...blocks, { kind: 'paragraph', segs: ['No actions: no control is below its target.'] }] };
  const refOf = (id: string) => c.items.find(y => y.id === id)?.ref ?? '';
  const beyond = c.items.filter(i => i.beyondHorizon);
  const inWave = (id: string) => c.items.filter(i => i.wave === id && !i.beyondHorizon).sort((a, b) => a.startMonth - b.startMonth);
  if (c.brief) {
    const rows: Seg[][][] = c.r.delivery.waves.filter(w => inWave(w.id).length).map(w => {
      const its = inWave(w.id);
      return [
        [strong(w.name), `\nMonths ${w.months[0]} to ${w.months[1]}`],
        uniq(its.map(i => i.control)).flatMap((ctl, n): Seg[] => { const i = its.find(x => x.control === ctl)!; return [n ? '; ' : '', `${gapName(c, i)} (${i.ownerRole}, `, ...quarter(i), ')']; })
      ];
    });
    if (beyond.length) rows.push([[strong('Beyond month 18')], [uniq(beyond.map(i => gapName(c, i))).join('; ')]]);
    blocks.push({ kind: 'table', small: true, head: ['Wave', 'Actions, in start order'], widths: [80, '*'], rows });
    return { id: 'roadmap', title: 'Roadmap', blocks };
  }
  // One roadmap (J1, M2): the ranked list and the schedule in one table per wave, one row per control in the wave, naming
  // its clouds and the severity on each (R4). Critical and high rows carry the action; medium and low rows are a compact
  // table in start order. KPIs are in the backlog.
  const order = new Map(c.items.map((i, n) => [i.id, n]));
  const rowsOf = (items: PlanItem[], full: boolean): Seg[][][] => uniq(items.map(i => i.control)).map(ctl => {
    const its = items.filter(i => i.control === ctl), i = its[0];
    const after = uniq(its.flatMap(x => x.after.map(refOf)));
    const cell: Seg[] = [strong(gapName(c, i))];
    if (full) {
      cell.push('\n', eng(c, i.action).replace(/\.?$/, '.'));
      if (i.interim) cell.push('\nFirst step now: ', eng(c, i.interim.action).replace(/\.?$/, '.'), ' The full fix starts in quarter ',
        traced(`delivery.items[${i.id}].fullFixQuarter`, Math.ceil(i.interim.fullFixMonth / 3), 'count', [ESTIMATE_CLAIM]), after.length ? `, once ${after.join(' and ')} ${plural(after.length, 'reaches its', 'reach their')} milestone.` : '.');
      cell.push('\n', { text: 'Done when: ', italic: true }, cite(i.milestone.replace(/\.?$/, '.'), [ESTIMATE_CLAIM]));
    }
    if (after.length && !(full && i.interim)) cell.push(`\nAfter: ${after.join(', ')}`);
    return [[ref(i.ref)], cell, [cloudsAndSeverity(its)], [i.ownerRole],
      [...quarter(i), ', ', ...duration(i), ...(full ? [`\n${i.discovery ? 'Find out' : EFFORT_WORD[i.effort]}${its.some(x => x.quickWin) ? '; quick win' : ''}`] : [])], [span(i)]];
  });
  const head = ['Ref', 'Finding and action', 'Clouds and severity', 'Owner', 'Start', 'Quarters'];
  const widths: Array<number | '*'> = [28, '*', 80, 72, 62, 38];
  const byStart = (xs: PlanItem[]) => [...xs].sort((a, b) => (a.discovery ? a.startMonth : a.startQuarter * 3) - (b.discovery ? b.startMonth : b.startQuarter * 3) || order.get(a.id)! - order.get(b.id)!);
  const major = (i: PlanItem) => i.severity === 'Critical' || i.severity === 'High';
  for (const w of c.r.delivery.waves) {
    const items = inWave(w.id);
    if (!items.length) continue;
    blocks.push({ kind: 'subheading', text: `${w.name}: months ${w.months[0]} to ${w.months[1]}` });
    const big = items.filter(major), small = items.filter(i => !major(i));
    if (big.length) blocks.push({ kind: 'table', small: true, head, widths, rows: rowsOf(byStart(big), true) });
    if (small.length) blocks.push({ kind: 'table', small: true, head: [big.length ? 'Ref' : 'Ref', big.length ? 'Also in this wave: medium and low' : 'Medium and low', 'Clouds and severity', 'Owner', 'Start', 'Quarters'], widths, rows: rowsOf(byStart(small), false) });
    blocks.push({ kind: 'list', small: true, items: uniq(items.map(i => i.risk)).slice(0, RISKS_PER_WAVE).map(t => [strong('Key risk: '), t]) });
  }
  if (beyond.length) {
    blocks.push({ kind: 'subheading', text: 'Beyond month 18' });
    blocks.push({ kind: 'paragraph', style: 'small', segs: ['These actions wait on work that is not expected to reach its milestone within the 18-month horizon. Discovery may bring them forward.'] });
    blocks.push({ kind: 'table', small: true, head, widths, rows: rowsOf(byStart(beyond), true) });
  }
  return { id: 'roadmap', title: 'Roadmap', blocks };
}

/** Verification read as a read-only check where no cloud data was collected (B7). */
const verification = (full: WaiqResult, t: string) => (full.cloudData ? t : t.replace(/\bThe collector's /g, 'A read-only check shows the ').replace(/\bThe collector reads /g, 'A read-only check finds ').replace(/\bthe collector reads /g, 'a read-only check finds '));

function execution(c: Ctx, used: Set<string>): ReportSection {
  const cd = !!c.full.cloudData;
  const blocks: Block[] = [{ kind: 'paragraph', segs: [
    'What to do on each cloud in scope, the options, and how to tell it is done. Options are indicative and are confirmed for your regions and terms. ',
    cd ? 'Where a step names the LTM read-only collector, re-running it gives an indication; it counts as evidence once that check is verified.' : 'Where a step names the LTM read-only collector, a read-only check confirms the change; it counts as evidence once that check is verified.'
  ] }];
  const confirmed = c.items.filter(i => !i.discovery);
  const selected = new Map(selectActions(WAIQ_PLAYBOOK, confirmed.map(i => playbookControl(i.control)), c.r.clouds).map(s => [s.control, s.entries]));
  const pending: PlanItem[] = [];
  const done = new Set<string>();
  for (const i of confirmed) {
    if (done.has(i.control)) continue;
    done.add(i.control);
    const clouds = new Set(confirmed.filter(x => x.control === i.control).flatMap(x => x.clouds));
    const entries = selected.get(playbookControl(i.control))?.filter(e => e.platform === 'any' || clouds.has(e.platform as Cloud));
    if (!entries?.length) { pending.push(i); continue; }
    blocks.push({ kind: 'subheading', text: gapName(c, i) });
    blocks.push({ kind: 'paragraph', style: 'small', segs: [ref(i.ref), ' ', cite(entries[0].approach, ['CLM-WAF-016'])] });
    blocks.push({ kind: 'table', small: true, head: ['Cloud', 'Action', 'Options', 'Verification'], widths: [55, '*', '*', '*'], rows: entries.map((e: PlaybookEntry) => {
      e.claimIds.forEach(id => used.add(id));
      return [[e.platform === 'any' ? 'Every cloud' : cloudName(e.platform as Cloud)], [cite(e.action, e.claimIds)], [e.options.map(o => o.name).join('; ')], [verification(c.full, e.verification)]];
    }) });
  }
  if (pending.length) blocks.push({ kind: 'subheading', text: 'Technical options to be confirmed in discovery' }, { kind: 'paragraph', style: 'small', segs: [uniq(pending.map(i => fname(c, i))).join('; '), '.'] });
  // Find-out work is listed once, in the roadmap or discovery plan (W4c re-check).
  const unknown = uniq(c.items.filter(i => i.discovery).map(i => i.ref));
  if (unknown.length) blocks.push({ kind: 'subheading', text: 'To find out first' }, { kind: 'paragraph', style: 'small', segs: [`${unknown.length} ${plural(unknown.length, 'answer is', 'answers are')} not yet known (${unknown.join(', ')}); the technical steps follow once ${plural(unknown.length, 'it is', 'they are')} confirmed. The find-out tasks are in the ${c.r.overall.sufficient ? 'roadmap' : 'discovery plan'}.`] });
  return { id: 'execution', title: 'Technical execution', appendix: true, blocks };
}

function help(c: Ctx): ReportSection {
  const blocks: Block[] = [{ kind: 'paragraph', segs: ['Each item can be delivered by your own teams or by another firm; the findings and the roadmap do not depend on it. Where LTM could help, this is the kind of work and how it would be done.'] }];
  const byOffering = new Map<string, PlanItem[]>();
  for (const i of c.items) byOffering.set(i.offering, [...(byOffering.get(i.offering) ?? []), i]);
  const lead = 'OFF.CLOUD.DISCOVERY';
  const offerings = WAIQ_OFFERINGS.offerings.filter(o => byOffering.has(o.id)).sort((a, b) => Number(b.id === lead) - Number(a.id === lead));
  if (!offerings.length) blocks.push({ kind: 'paragraph', segs: ['No finding calls for further work.'] });
  if (c.brief && offerings.length) blocks.push({ kind: 'table', small: true, head: ['Kind of work', 'For'], widths: [150, '*'], rows: offerings.map(o => {
    const shown = clientOffering(o, new Set(byOffering.get(o.id)!.map(i => i.control)));
    return [[cite(shown.name, [OFFERING_CLAIM]), `\n${shown.typeLabel}`], [uniq(byOffering.get(o.id)!.map(i => gapName(c, i))).join('; ')]];
  }) });
  else for (const o of offerings) {
    const its = byOffering.get(o.id)!;
    const shown = clientOffering(o, new Set(its.map(i => i.control)));
    blocks.push({ kind: 'subheading', text: `${shown.name} (${shown.typeLabel})` });
    blocks.push({ kind: 'paragraph', segs: [cite(shown.purpose, [OFFERING_CLAIM]), ' ', { text: `Delivered by: ${shown.practice}.`, cite: [OFFERING_CLAIM], italic: true }] });
    if (shown.outline.length) blocks.push({ kind: 'list', small: true, items: shown.outline.map(t => [cite(t, [OFFERING_CLAIM])]) });
    blocks.push({ kind: 'paragraph', style: 'small', segs: [strong('For: '), uniq(its.map(i => i.ref)).join(', '), '.'] });
  }
  if (c.r.delivery.routes.length) {
    blocks.push({ kind: 'subheading', text: 'Other LTM assessments' });
    blocks.push({ kind: 'list', items: c.r.delivery.routes.map(rt => {
      const o = WAIQ_OFFERINGS.offerings.find(x => x.id === rt.id)!;
      const gcc = rt.id === 'REF.SOVEREIGN_IQ' && notice(c.r, 'gcc-not-covered');
      const finops = rt.id === 'REF.FINOPS_IQ' && !c.r.overall.sufficient;
      // Where nothing on the route is confirmed, the reason says so instead of the purpose's "below target" (C6).
      const unknown = /not yet known/.test(rt.reason);
      // With scores withheld, no route says "below target" (C6, as printed).
      const resilienceWithheld = rt.id === 'REF.RESILIENCE_IQ' && !c.r.overall.sufficient && !unknown;
      // W5d X1: the route's own reason, which names the regimes the other accelerator assesses, not the offering's purpose.
      const reason = finops ? 'A full FinOps assessment would establish the cost position.'
        : resilienceWithheld ? rt.reason.replace(/^[^.]*below target[^.]*\./, 'Recovery objectives, backups and disaster recovery testing need confirming; Resilience IQ assesses business continuity and recovery in depth.')
        : rt.reason;
      return [strong(`${o.name}: `), gcc ? `${reason} ${notice(c.r, 'gcc-not-covered')}` : reason];
    }) });
  }
  return { id: 'help', title: 'How LTM can help', blocks };
}

interface SourceRow { id: string; title: string; url: string; publisher: string; checked: string }

/** Sources grouped for a reader: LTM method claims as one line, provider pages by title, the provider frameworks (C7, D3). */
function sourceRows(c: Ctx, ids: string[], frameworks: boolean): SourceRow[] {
  const rows = ids.map(id => CLAIM.get(id)).filter(Boolean).filter(cl => !c.client || (cl.clientVisible !== false && cl.verification !== 'UNSOURCED'));
  const groups = new Map<string, SourceRow>();
  for (const cl of rows) {
    const internal = cl.source?.publisher === 'LTM';
    const title = internal ? 'LTM method note (available on request)' : cl.source?.title ?? cl.statement.slice(0, 100);
    const url = internal ? '' : cl.source?.url ?? '';
    const k = `${title}|${url}`;
    const g = groups.get(k) ?? { id: '', title, url, publisher: internal ? 'LTM' : cl.source?.publisher ?? '', checked: '' };
    g.id = g.id ? `${g.id}, ${cl.id}` : cl.id;
    const when = cl.checkedOn ?? cl.lastReviewed ?? '';
    if (when > g.checked) g.checked = when;
    groups.set(k, g);
  }
  if (frameworks) for (const cl of c.r.clouds) {
    const f = FRAMEWORKS[cl];
    if (f) groups.set(`fw|${cl}`, { id: '', title: f.name, url: f.url, publisher: cloudName(cl), checked: f.readOn });
  }
  return [...groups.values()];
}

/** Line-break hints so long URLs wrap in a table cell; the report checks remove them before matching (D2). */
const wrapUrl = (u: string) => u.replace(/([/.?&=#-])/g, '$1\u200B');

function methodology(c: Ctx, used: Set<string>): ReportSection {
  const { r, full } = c;
  const R: any = RULES;
  const blocks: Block[] = [
    { kind: 'paragraph', style: c.brief ? 'fine' : undefined, segs: [
      `${PRODUCT} rates ${r.mode === 'executive' ? 'the executive set of controls' : 'every asked control'} on a 0 to 4 maturity scale with a written anchor for each level, from the client's answers, documents and, where collected, read-only cloud data. `,
      `The target is level ${R.targetLevel.value} for most controls. Unknown answers count as risk and never raise a score. `,
      'Confidence weighs the evidence behind each answer: checked in the cloud counts most, then a document, then the client\'s word. ',
      'A weak control that can hold its pillar down caps the pillar. The core posture score is the equal mean of the rated pillars other than AI readiness, which is reported on its own. ',
      `Severity comes from the control's weight and its gap to target. These scales, weights and caps are LTM heuristics, listed in the assumption register${c.brief ? ' of the full report (available on request)' : ''}.`,
      ...(overlayApplied(r) ? [' A regulatory overlay raises targets and, for a binding clause the set-up answers select, severity; its own controls are planned like any other but kept out of the pillar scores, so scores stay comparable across industries.'] : [])
    ] },
    { kind: 'paragraph', style: c.brief ? 'fine' : 'small', segs: [c.client
      ? (full.cloudData ? 'Read-only cloud data was collected for the consultant to test the answers. It never changes a score, and no check is used as evidence until it has been verified against a test account.' : 'No cloud data was collected for this assessment; the scores rest on answers and documents.')
      : (full.cloudData ? `Cloud data: ${full.cloudData.bundles.length} ${plural(full.cloudData.bundles.length, 'bundle', 'bundles')} read (appendix). It never changes a score.` : 'No cloud data was collected.')] },
    { kind: 'subheading', text: 'Notices' },
    { kind: 'list', small: true, items: [
      ...r.notices.filter(n => n.id !== 'not-a-compliance-verdict' && (n.id !== 'complete-before-issue' || !c.client)
        && !((r.coverage.overlaysNotApplied.length || overlayApplied(r)) && COVERAGE_NOTICES.includes(n.id))
        && !(c.brief && ['indicative', 'insufficient-information'].includes(n.id))
        && !(!c.brief && n.id === 'coverage')).map(n => [eng(c, n.text)]),
      [N.dataHandling]
    ] },
    { kind: 'paragraph', style: 'fine', segs: [`Engine ${r.engineVersion}, scoring rules ${r.rulesVersion}, control catalogue ${r.catalogueVersion} (${r.catalogueStatus}), delivery library ${WAIQ_DELIVERY.catalogueVersion} (${(WAIQ_DELIVERY as any).status}). Prepared by ${c.opts.preparedBy}${c.opts.reviewedBy ? `; reviewed by ${c.opts.reviewedBy}` : ''}. Data provided by ${c.opts.dataProvidedBy}.`] }
  ];
  if (c.brief) {
    const rows = sourceRows(c, [...used].filter(id => id.startsWith('CLM-')).sort(), false);
    if (rows.length) blocks.push({ kind: 'paragraph', style: 'fine', segs: ['Sources, from the LTM claims register: ', ...rows.flatMap((g, n): Seg[] => [n ? '; ' : '', `${g.title} (${g.publisher}${g.checked ? `, checked ${g.checked}` : ''})`, ...(g.url ? [' ', ref(wrapUrl(g.url))] : [])]), '.'] });
  }
  return { id: 'methodology', title: 'Methodology', blocks };
}

/* -------------------------------- appendices ------------------------------- */

function allFindings(c: Ctx): ReportSection {
  const fs = new Map<string, Finding>(c.r.findings.map(f => [planId(f), f]));
  return { id: 'findings', title: 'All findings', appendix: true, blocks: [
    { kind: 'paragraph', style: 'small', segs: ['Every finding, one row for each group of clouds that share the same answer, in priority order. The backlog file has one row per cloud.'] },
    overlayApplied(c.r)
      ? { kind: 'table', small: true, head: ['Ref', 'Finding', 'Clouds', 'Severity', 'Today', 'Regulatory reference'], widths: [28, 115, 55, 40, '*', 85], rows: c.items.map(i => {
        const f = fs.get(i.id);
        return [[ref(i.ref)], [gapName(c, i)], [cloudList(i.clouds)], [i.severity], [f ? eng(c, todayText(f)) : ''], [regulatoryText(f) || '—']];
      }) }
      : { kind: 'table', small: true, head: ['Ref', 'Finding', 'Clouds', 'Severity', 'Today'], widths: [30, 130, 65, 45, '*'], rows: c.items.map(i => {
        const f = fs.get(i.id);
        return [[ref(i.ref)], [gapName(c, i)], [cloudList(i.clouds)], [i.severity], [f ? eng(c, todayText(f)) : '']];
      }) }
  ] };
}

function alignment(c: Ctx): ReportSection {
  const { r } = c;
  const blocks: Block[] = [{ kind: 'paragraph', style: 'small', segs: ['Each finding is shown next to the provider framework items it relates to, for reference. A finding is not a failed framework item, and an item not listed has not been assessed. The control wording is LTM\'s own. The frameworks and the dates they were read are listed in Sources.'] }];
  const groups = byControl(c);
  if (groups.length) blocks.push({ kind: 'table', small: true, head: ['Finding (LTM control)', ...r.clouds.map(cl => `Related items in ${FRAMEWORK[cl]}`)], widths: [120, ...r.clouds.map(() => '*' as const)], rows: groups.map(g => [
    [fname(c, g.item)], ...r.clouds.map(cl => [uniq((MAPPING[g.item.control]?.baseline ?? []).filter(b => b.framework === cl).map(b => b.title)).join('; ') || '—'])
  ]) });
  return { id: 'alignment', title: 'Framework alignment', appendix: true, blocks };
}

const FIELD_WORDS = (field: string, r: WaiqResult): string => {
  let m: RegExpExecArray | null;
  if (field === 'overall.score') return 'Core posture: the equal mean of the rated pillar scores other than AI readiness';
  if ((m = /^overall\.byCloud\[(\w+)\]$/.exec(field))) return `Core posture on ${cloudName(m[1] as Cloud)} alone`;
  if (field === 'aiReadiness.score') return 'AI readiness score, on its own';
  if ((m = /^pillars\[(\w+)\]\.score$/.exec(field))) return `${pillarName(r, m[1])}: the cloud scores combined, after any cap`;
  if ((m = /^pillars\[(\w+)\]\.byCloud\[(\w+)\]\.score$/.exec(field))) return `${pillarName(r, m[1])} on ${cloudName(m[2] as Cloud)}, after any cap`;
  if ((m = /^pillars\[(\w+)\]\.cap\.value$/.exec(field))) return `${pillarName(r, m[1])}: the cap a weak capping control sets`;
  if ((m = /^controls\[([\w-]+)\]\.byCloud\[(\w+)\]\.level$/.exec(field))) return `The level the answer states on ${cloudName(m[2] as Cloud)}`;
  if (/^delivery\.items\[[\w@+-]+\]\.startQuarter$/.test(field)) return 'Start quarter: the first quarter of the wave, or when a prerequisite is expected to reach its milestone';
  if (/^delivery\.items\[[\w@+-]+\]\.fullFixQuarter$/.test(field)) return 'Quarter the full fix can start, once its prerequisite reaches its milestone';
  if (/^delivery\.items\[[\w@+-]+\]\.durationMonths\[\d\]$/.test(field)) return 'Duration: the effort size\'s range of months (planning estimate)';
  if ((m = /^findings\.count\[(\w+)\]$/.exec(field))) return `Number of ${m[1].toLowerCase()} findings`;
  if (field === 'findings.length') return 'Number of findings';
  if (field === 'delivery.controls.rest') return 'Findings not listed in the brief: all findings less those shown';
  if (field === 'coverage.asked') return 'Controls asked in this mode and scope';
  if (field === 'coverage.withLevel') return 'Asked controls answered with a level';
  if (field === 'coverage.unknownCount') return 'Asked controls answered Unknown';
  if ((m = /^delivery\.waves\[(\w+)\]\.count$/.exec(field))) return `Actions starting in the ${m[1]} wave`;
  if (field === 'delivery.busiest.count') return 'Actions starting in the busiest quarter';
  if (field === 'delivery.busiest.ownerCount') return 'Of those, the most any one owner role starts';
  if ((m = /^delivery\.major\.(critical|high)$/.exec(field))) return `Number of confirmed ${m[1]} findings, one per cloud group`;
  return field;
};

/** The group a traced value belongs to in Appendix A: its finding, its pillar or the summary (E3). */
function fieldGroup(c: Ctx, field: string): string {
  let m: RegExpExecArray | null;
  const { r } = c;
  if ((m = /^delivery\.items\[([\w@+-]+)\]/.exec(field))) { const i = r.delivery.items.find(x => x.id === m![1]); return i ? `${i.ref} ${gapName(c, i)}` : 'Plan'; }
  if ((m = /^controls\[([\w-]+)\]/.exec(field))) { const i = r.delivery.items.find(x => x.control === m![1]); return i ? `${i.ref} ${gapName(c, i)}` : 'Controls'; }
  if ((m = /^pillars\[(\w+)\]/.exec(field))) return pillarName(r, m[1]);
  return 'Summary';
}

function calculation(c: Ctx, doc: ReportDocument): ReportSection {
  const { r } = c;
  const R: any = RULES;
  const w = R.weakestLink;
  const multi = r.clouds.length > 1;
  const blocks: Block[] = [
    { kind: 'paragraph', segs: [
      `The rules, once. Each cloud is scored on its own: a pillar is the weighted mean of its controls' levels. A capping control at level 0 or Unknown holds the pillar on that cloud at ${w.levels[0].cap} of 4, and at level 1 at ${w.levels[1].cap} of 4; untested restores, recovery or disaster recovery hold the reliability pillar at ${w.strict.cap} of 4; ${STACKED_RULE(w)}; where several caps apply, the lowest holds. `,
      multi ? `The clouds are then combined ${r.cloudSharesAssumedEqual ? 'with equal weight' : `by share of spend (${sharesText(r)})`}, and the pillar is held at the lowest cap any rated cloud carries, except Cost, where each cloud is capped on its own before the shares are combined. ` : '',
      'The core posture is the equal mean of the rated pillars other than AI readiness.'
    ] }
  ];
  const rated = r.pillars.filter(p => p.rated && p.score != null);
  const examples: Seg[][] = rated.map(p => {
    const binds = !!(p.cap?.binds && p.cap.combined === 'lowest');
    return [
      strong(`${p.name}: `),
      ...(multi ? r.clouds.flatMap((cl, n): Seg[] => [n ? ', ' : '', `${cloudName(cl)} `, ...(p.byCloud[cl]?.score == null ? ['not rated'] : [maturity(`pillars[${p.id}].byCloud[${cl}].score`, p.byCloud[cl]!.score!)])]) : []),
      multi ? `; combined ${r.cloudSharesAssumedEqual ? 'equally' : 'by spend share'}` : '',
      ...(binds ? [multi ? '; ' : '', 'held at ', maturity(`pillars[${p.id}].cap.value`, p.cap!.value, ['CLM-WAF-007']), stackedWhy(c, p) ?? '', ' by ', p.cap!.by.map(b => { const i = r.delivery.items.find(x => x.control === b.control); return i ? `${i.ref} ${gapName(c, i)}` : CONTROL.get(b.control)?.title ?? b.control; }).join('; ')] : []),
      multi || binds ? '; ' : '', 'score ', maturity(`pillars[${p.id}].score`, p.score!), '.'
    ];
  });
  if (examples.length) blocks.push({ kind: 'subheading', text: 'Worked example for each pillar' }, { kind: 'list', small: true, items: examples });
  const seen = new Map<string, Exclude<Seg, string>>();
  const note = (s: Seg) => { if (typeof s !== 'string' && s.trace && !seen.has(s.trace.field)) seen.set(s.trace.field, s); };
  walkSegments(doc, note);
  examples.forEach(it => it.forEach(note));
  const byGroup = new Map<string, Array<Exclude<Seg, string>>>();
  for (const s of seen.values()) { const g = fieldGroup(c, s.trace!.field); byGroup.set(g, [...(byGroup.get(g) ?? []), s]); }
  const order = (g: string) => (g === 'Summary' ? '0' : /^F-\d{2}/.test(g) ? `2${g}` : `1${g}`);
  blocks.push({ kind: 'subheading', text: 'Every value, by finding' });
  blocks.push({ kind: 'table', small: true, head: ['About', 'Shown as', 'Read from'], widths: [120, 60, '*'], rows: [...byGroup.keys()].sort((a, b) => order(a).localeCompare(order(b))).flatMap(g =>
    byGroup.get(g)!.map((s, n): Seg[][] => [[n ? '' : g], [s.text], [FIELD_WORDS(s.trace!.field, r)]])) });
  return { id: 'calculation', title: 'How we calculated this', appendix: true, blocks };
}

function assumptions(c: Ctx): ReportSection {
  const R: any = RULES;
  const w = R.weakestLink;
  const shares = c.r.clouds.length > 1 && !c.r.cloudSharesAssumedEqual ? `: ${sharesText(c.r)}` : '';
  const rows: Seg[][][] = [
    [['Maturity scale'], ['0 (absent) to 4 (optimised), with a written anchor per level'], ['LTM heuristic'], ['Two consultants could rate differently; the anchors limit that']],
    [['Control weight'], ['1 standard, 2 high, 3 critical'], ['LTM heuristic'], ['Pillar scores and severity would move']],
    [['Target level'], [`${R.targetLevel.value} for most controls`], ['LTM heuristic'], ['More or fewer findings']],
    [['Caps'], [`A capping control at level 0 or Unknown holds its pillar at ${w.levels[0].cap} of 4; at level 1, at ${w.levels[1].cap} of 4`], ['LTM heuristic'], ['A pillar could read higher or lower']],
    [['Strict recovery cap'], [`Untested restores, recovery or disaster recovery at level 1 or below hold the reliability pillar at ${w.strict.cap} of 4`], ['LTM heuristic'], ['The reliability pillar could read higher']],
    [['Stacked caps'], [`${STACKED_RULE(w).replace(/^t/, 'T')}. Where several caps apply to a pillar, the lowest holds`], ['LTM heuristic'], ['A pillar could read higher']],
    [['Weakest cloud'], ['A pillar combined across clouds is held at the lowest cap any rated cloud carries; Cost is capped per cloud, then combined by spend share'], ['LTM heuristic'], ['A multi-cloud pillar could read higher']],
    [['Evidence points'], [`Cloud ${R.confidence.points.automated}, document ${R.confidence.points.document}, stated ${R.confidence.points.stated}`], ['LTM heuristic'], ['Confidence bands would move; scores would not']],
    [['Cloud weighting'], [c.r.cloudSharesAssumedEqual ? 'Equal (no spend shares given)' : `Share of cloud spend, as given${shares}`], [c.r.cloudSharesAssumedEqual ? 'LTM heuristic' : 'Client input'], ['The combined score would move']],
    [['Effort and duration'], ['Small 1–2 months, medium 2–4, large 4–9; a find-out task 1–2 weeks'], [cite('LTM planning estimate', [ESTIMATE_CLAIM])], ['Roadmap dates would move; discovery replaces them']],
    [['Waves'], [`Now months 1–3, next 4–9, later 10–18; parallel teams. Critical findings, capping high findings and find-out work start in Now`], [cite('LTM planning estimate', [ESTIMATE_CLAIM])], ['The order of work would not change, only its pace']]
  ];
  return { id: 'assumptions', title: 'Assumption register', appendix: true, blocks: [
    { kind: 'table', small: true, head: ['Assumption', 'Value', 'Basis', 'If it is wrong'], widths: [80, '*', 80, '*'], rows },
    { kind: 'paragraph', style: 'small', segs: ['The caps work together: each cloud is capped on its own, the strict recovery cap and the stacked cap apply on top of the general one, and the lowest cap holds.'] }
  ] };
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
  // Who collected it (W6a): the client with LTM's script, or LTM's live connector, whose signature the server verified.
  const by = (b: any) => b.collectedBy === 'connector' ? `LTM's connector, signature verified (scan ${String(b.scanId ?? '').slice(0, 8)})` : "The client, with LTM's script";
  blocks.push({ kind: 'table', small: true, head: ['Cloud', 'Read on', 'Collected by', 'Status'], widths: [70, 60, '*', 120], rows: cd.bundles.map((b: any) => [[cloudName(b.cloud)], [ref(String(b.collectedAt ?? '').slice(0, 10))], [by(b)], [b.stale ? 'Older than the age limit: shown, not used' : 'Used']]) });
  if (cd.disagreements.length) blocks.push({ kind: 'subheading', text: 'Where the cloud data allows less than the answer' }, { kind: 'list', small: true, items: cd.disagreements.map(d => [`${d.control} on ${cloudName(d.cloud)}: `, d.text]) });
  if (cd.overrides.length) blocks.push({ kind: 'subheading', text: 'Answers that depart from the cloud data' }, { kind: 'list', small: true, items: cd.overrides.map(o => [`${o.control} on ${cloudName(o.cloud)}: `, o.reason]) });
  if (cd.notes.length) blocks.push({ kind: 'subheading', text: 'Notes' }, { kind: 'list', small: true, items: cd.notes.map(n => [n]) });
  return { id: 'cloud-data', title: 'Cloud data', appendix: true, blocks };
}

/** Findings named in a SOW row before it lists references instead (W4c re-check R1). */
const SOW_NAMES = 12;
/** References as ranges: "F-01 to F-05, F-07, F-09 to F-12". */
function refRanges(refs: string[]): string {
  const n = refs.map(r => Number(r.slice(2))).sort((a, b) => a - b);
  const fmt = (x: number) => `F-${String(x).padStart(2, '0')}`;
  const out: string[] = [];
  for (let k = 0; k < n.length;) {
    let j = k;
    while (j + 1 < n.length && n[j + 1] === n[j] + 1) j++;
    out.push(j > k + 1 ? `${fmt(n[k])} to ${fmt(n[j])}` : j === k + 1 ? `${fmt(n[k])}, ${fmt(n[j])}` : fmt(n[k]));
    k = j + 1;
  }
  return out.join(', ');
}

function sow(c: Ctx): ReportSection {
  const { lines, routes } = sowDraft(WAIQ_OFFERINGS, c.items.map(i => ({ id: i.id, offeringIds: [i.offering] })));
  const lead = 'OFF.CLOUD.DISCOVERY';
  const sorted = [...lines].sort((a, b) => Number(b.offering.id === lead) - Number(a.offering.id === lead));
  const name = (id: string) => { const i = c.items.find(x => x.id === id); return i ? `${i.ref} ${findingTitle(i)}` : id; };
  // A long list of findings is given as references, so a row fits on a page (W4c re-check R1).
  const findingsCell = (ids: string[]) => {
    const its = uniq(ids).map(id => c.items.find(x => x.id === id)).filter((i): i is PlanItem => !!i);
    if (its.length <= SOW_NAMES) return uniq(ids.map(name)).join('; ');
    const refs = uniq(its.map(i => i.ref)).sort();
    return `${refs.length} findings: ${refRanges(refs)}. The backlog file names each.`;
  };
  const blocks: Block[] = [{ kind: 'callout', tone: 'warn', segs: ['Consultant edition only. Draft for discussion, subject to contract: not an offer or a quotation. Indicative scope is an LTM heuristic to agree per engagement; longer work is phased.'] }];
  blocks.push({ kind: 'table', small: true, head: ['Offering', 'Type', 'Indicative scope', 'Findings'], widths: ['*', 80, 110, 150], rows: sorted.map(l => [[l.offering.name], [l.offering.type], [cite(l.offering.indicativeScope ?? '—', [OFFERING_CLAIM])], [findingsCell(l.findingIds)]]) });
  const gcc = !!notice(c.r, 'gcc-not-covered');
  const rts = [...routes.map(r => r.offering.name), ...c.r.delivery.routes.map(r => {
    const n = WAIQ_OFFERINGS.offerings.find(o => o.id === r.id)!.name;
    // The markets come from the GCC notice, so the line names only those recorded (W5d X1).
    const notCovered = gcc ? /does not yet cover (.*?)\. /.exec(notice(c.r, 'gcc-not-covered') ?? '')?.[1] : undefined;
    return r.id === 'REF.SOVEREIGN_IQ' && notCovered ? `${n} (it does not yet cover ${notCovered}; take local legal advice)` : n;
  })];
  if (rts.length) blocks.push({ kind: 'paragraph', style: 'small', segs: ['Routed to other accelerators: ', uniq(rts).join('; '), '.'] });
  return { id: 'sow', title: 'Statement of work draft', appendix: true, blocks };
}

function consultant(c: Ctx): ReportSection {
  const { full } = c;
  const items: Seg[][] = [];
  for (const b of full.clientBlockers) items.push([strong('Before the client edition: '), b]);
  for (const b of clientIssueBlockers(full)) items.push([strong('Before issue: '), b]);
  for (const p of full.pillars.filter(p => p.confidence?.band === 'Low')) items.push([strong(`Low confidence, ${p.name}: `), p.confidence!.lowBecause.join(' ') || 'little evidence']);
  if (full.coverage.unknown.length) items.push([strong('Unknown answers to confirm: '), full.coverage.unknown.join(', ')]);
  for (const w of full.reportedNotEvidenced) items.push([strong('Ask for evidence: '), `${w.title} (${w.control})`]);
  for (const w of full.delivery.capacityWarnings) items.push([strong('Capacity: '), `${w.ownerRole} has ${w.count} actions starting in quarter ${w.quarter}. Confirm the team can run them in parallel, or phase them.`]);
  return { id: 'consultant', title: 'Consultant checks', appendix: true, blocks: [items.length ? { kind: 'list', small: true, items } : { kind: 'paragraph', segs: ['Nothing to check before issue.'] }] };
}

function sources(c: Ctx, ids: string[], frameworks = true): ReportSection {
  const rows = sourceRows(c, ids, frameworks);
  const blocks: Block[] = [{ kind: 'paragraph', style: 'small', segs: [`The provider facts and planning estimates this document relies on, from the LTM claims register${frameworks ? ', and the provider frameworks the findings are aligned with' : ''}. Each claim is reviewed by its review date; provider facts every 90 days.`] }];
  if (!rows.length) blocks.push({ kind: 'paragraph', segs: ['No sources are cited.'] });
  else blocks.push({ kind: 'table', small: true, head: [...(c.client ? [] : ['ID']), 'Source', 'Publisher', 'Checked'], widths: [...(c.client ? [] : [60] as Array<number | '*'>), '*', 70, 55],
    rows: rows.map(g => [...(c.client ? [] : [[ref(g.id || '—')]]), [g.title, ...(g.url ? ['\n', ref(wrapUrl(g.url))] : [])], [g.publisher], [ref(g.checked)]]) });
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
  const pilot = client && !!opts.pilot && clientIssueBlockers(result).length > 0;
  const body: ReportSection[] = brief
    ? [summary(c), posture(c), priorities(c), ...[overlayBrief(c)].filter((s): s is ReportSection => !!s), roadmap(c), help(c)]
    : [summary(c), posture(c), assessment(c), coverage(c), roadmap(c), help(c)];
  if (brief) body[1].newPage = true;
  const doc: ReportDocument = {
    meta: {
      platform: PLATFORM, product: PRODUCT,
      title: brief ? 'Cloud posture brief' : 'Cloud posture review',
      subtitle: brief ? 'Executive view: how well the cloud is run, the biggest risks, and the decisions to take first' : 'Workshop review: posture by pillar and cloud, findings, a ranked roadmap and how to carry it out',
      client: opts.client, preparedBy: opts.reviewedBy ? `${opts.preparedBy}; reviewed by ${opts.reviewedBy}` : opts.preparedBy, dataProvidedBy: opts.dataProvidedBy, date: r.assessedOn,
      version: pilot ? PILOT_MARK : client ? 'Client edition' : 'Consultant edition', view: opts.view,
      // One line: the running header already names the platform (W4c re-check N7).
      footer: pilot ? `${PRODUCT} · ${PILOT_MARK} · Confidential` : `${PLATFORM} · ${PRODUCT} · Confidential`,
      status: `${pilot ? `${PILOT_MARK}. ` : ''}Not a compliance verdict. Planning estimates are replaced by discovery.`,
      ...(opts.clientLogo ? { clientLogo: opts.clientLogo } : {}),
      ...(brief ? { layout: 'brief' as const } : {})
    },
    sections: body
  };
  const appendices: ReportSection[] = brief ? [] : [allFindings(c), alignment(c), execution(c, used)];
  walkSegments({ ...doc, sections: [...body, ...appendices] }, s => { if (typeof s !== 'string') s.cite?.forEach(id => used.add(id)); });
  doc.sections.push(methodology(c, used), ...appendices);
  if (!brief) doc.sections.push(calculation(c, doc), assumptions(c));
  const na = notApplicable(c);
  if (na && !brief) doc.sections.push(na);
  if (!brief) doc.sections.push(sources(c, [...used].filter(id => id.startsWith('CLM-')).sort()));
  if (!client) {
    const cd = cloudDataAppendix(c);
    if (cd) doc.sections.push(cd);
    doc.sections.push(sow(c), consultant(c));
  }
  return doc;
}

/** The statement of work draft on its own, for the consultant's "Download SOW draft" (W4-DESIGN section 8). */
export function wellArchitectedIqSow(result: WaiqResult, opts: Omit<WaiqReportOptions, 'view'>): ReportDocument {
  const c: Ctx = { r: result, full: result, client: false, brief: false, opts: { ...opts, view: 'consultant' }, items: result.delivery.items };
  const sowSection = sow(c);
  const ids = new Set<string>();
  for (const b of sowSection.blocks) if (b.kind === 'table') for (const row of b.rows) for (const cell of row) for (const s of cell) if (typeof s !== 'string') s.cite?.forEach(id => ids.add(id));
  const full = wellArchitectedIqReport(result, { ...opts, view: 'consultant' });
  return {
    meta: { ...full.meta, title: 'Statement of work draft', subtitle: 'Draft for discussion: the kinds of work the findings call for, subject to contract', layout: 'brief' },
    sections: [{ ...sowSection, appendix: false }, sources(c, [...ids].sort(), false)]
  };
}

/** The value a traced field names, read from the result the edition was built from (report checks R2). */
export function resolveWaiqField(r: WaiqResult, field: string): number | undefined {
  let m: RegExpExecArray | null;
  const num = (v: unknown) => (typeof v === 'number' ? v : undefined);
  const item = (id: string) => r.delivery.items.find(i => i.id === id);
  if (field === 'overall.score') return num(r.overall.score);
  if ((m = /^overall\.byCloud\[(\w+)\]$/.exec(field))) return num(r.overall.byCloud[m[1] as Cloud]);
  if (field === 'aiReadiness.score') return num(r.aiReadiness.score);
  if (field === 'coverage.asked') return r.coverage.asked;
  if (field === 'coverage.withLevel') return r.coverage.answered - r.coverage.unknown.length;
  if (field === 'coverage.unknownCount') return r.coverage.unknown.length;
  if (field === 'findings.length') return r.findings.length;
  if (field === 'delivery.controls.rest') {
    const controls = new Set(r.delivery.items.map(i => i.control));
    const covered = controls.has('BFSI-02') ? ['REL-01', 'REL-04'].filter(x => controls.has(x)).length : 0;
    return Math.max(0, controls.size - covered - BRIEF_ROWS);
  }
  if ((m = /^findings\.count\[(\w+)\]$/.exec(field))) return r.findings.filter(f => f.severity === m![1]).length;
  if ((m = /^pillars\[(\w+)\]\.score$/.exec(field))) return num(r.pillars.find(p => p.id === m![1])?.score);
  if ((m = /^pillars\[(\w+)\]\.byCloud\[(\w+)\]\.score$/.exec(field))) return num(r.pillars.find(p => p.id === m![1])?.byCloud[m[2] as Cloud]?.score);
  if ((m = /^pillars\[(\w+)\]\.cap\.value$/.exec(field))) return num(r.pillars.find(p => p.id === m![1])?.cap?.value);
  if ((m = /^controls\[([\w-]+)\]\.byCloud\[(\w+)\]\.level$/.exec(field))) return num(r.controls.find(x => x.id === m![1])?.byCloud[m[2] as Cloud]?.level);
  if ((m = /^delivery\.items\[([\w@+-]+)\]\.startMonth$/.exec(field))) return item(m[1])?.startMonth;
  if ((m = /^delivery\.items\[([\w@+-]+)\]\.startQuarter$/.exec(field))) return item(m[1])?.startQuarter;
  if ((m = /^delivery\.items\[([\w@+-]+)\]\.fullFixQuarter$/.exec(field))) { const f = item(m[1])?.interim?.fullFixMonth; return f == null ? undefined : Math.ceil(f / 3); }
  if ((m = /^delivery\.items\[([\w@+-]+)\]\.durationMonths\[(\d)\]$/.exec(field))) return item(m[1])?.durationMonths[Number(m[2])];
  if ((m = /^delivery\.waves\[(\w+)\]\.count$/.exec(field))) return r.delivery.waves.find(w => w.id === m![1])?.items.length;
  if (field === 'delivery.busiest.count') return busiest({ items: r.delivery.items })?.count;
  if (field === 'delivery.busiest.ownerCount') return busiest({ items: r.delivery.items })?.ownerCount;
  if ((m = /^delivery\.major\.(critical|high)$/.exec(field))) return r.delivery.items.filter(i => !i.discovery && i.severity.toLowerCase() === m![1]).length;
  return undefined;
}
export const resolveWaiqTrace = (result: WaiqResult, view: 'client' | 'consultant', field: string) => resolveWaiqField(editionResult(result, view), field);

/** The first line of every backlog file (D1). */
export const BACKLOG_NOTICE = 'LTM planning estimates; not a compliance verdict; confidential.';

/**
 * The backlog CSV (H1, W4-DESIGN section 5): one row per finding per cloud, in priority order, with the reference, wave,
 * owner, effort, start quarter, milestone, KPI, offering and the technical action and verification for that cloud. No
 * control IDs in the client file (J4); the consultant file adds the control and the cloud-data note.
 */
export function wellArchitectedIqBacklog(result: WaiqResult, view: 'client' | 'consultant' = 'consultant', opts: { pilot?: boolean } = {}): Backlog & { preface: string } {
  const r = editionResult(result, view);
  const findings = new Map<string, Finding>(r.findings.map(f => [planId(f), f]));
  const entries = new Map(selectActions(WAIQ_PLAYBOOK, r.delivery.items.map(i => playbookControl(i.control)), r.clouds).map(s => [s.control, s.entries]));
  const offering = new Map(WAIQ_OFFERINGS.offerings.map(o => [o.id, o.name]));
  const consultantCols = view === 'consultant';
  // W5c: findings carry the clauses they relate to when an overlay applied (W5-DESIGN section 8).
  const regCol = overlayApplied(r);
  const refOf = (id: string) => r.delivery.items.find(y => y.id === id)?.ref ?? '';
  const header = ['Priority', 'Ref', 'Wave', 'Severity', ...(consultantCols ? ['Control'] : []), 'Finding', 'Cloud', 'Action', 'First step now', 'Technical action', 'Options', 'Verification', 'Owner', 'Effort', 'Start quarter', 'Duration (months)', 'Depends on', 'Milestone', 'KPI', 'Offering', 'Quick win', ...(regCol ? ['Regulatory reference'] : []), ...(consultantCols ? ['Cloud data'] : [])];
  const rows: Array<Array<string | number>> = [];
  const text = (t: string) => (view === 'client' ? clientText(t) : t);
  r.delivery.items.forEach((i, n) => {
    for (const cl of i.clouds) {
      const es = i.discovery ? [] : entries.get(playbookControl(i.control)) ?? [];
      const e = es.find(x => x.platform === cl) ?? es.find(x => x.platform === 'any');
      rows.push([
        n + 1, i.ref, i.beyondHorizon ? 'Beyond month 18' : WAVE_NAME(i.wave), i.severity, ...(consultantCols ? [i.control] : []), findingTitle(i), CLOUD_LABELS[cl],
        text(i.action), i.interim ? text(i.interim.action) : '', i.discovery ? 'Find out first' : e?.action ?? 'To be confirmed in discovery', e ? e.options.map(o => o.name).join('; ') : '', e ? verification(result, e.verification) : i.kpi,
        i.ownerRole, i.discovery ? 'Find out' : EFFORT_WORD[i.effort], i.discovery ? findOutWeeks(i) : i.startQuarter, i.discovery ? '1–2 weeks' : `${i.durationMonths[0]}–${i.durationMonths[1]}`, uniq(i.after.map(refOf)).join('; '), i.milestone, i.kpi,
        offering.get(i.offering) ?? i.offering, i.quickWin ? 'Yes' : '',
        ...(regCol ? [regulatoryText(findings.get(i.id))] : []),
        ...(consultantCols ? [findings.get(i.id)?.cloudData ?? ''] : [])
      ]);
    }
  });
  // A client backlog issued before the gates open says so on its first line (W4c re-check R5).
  const pilot = view === 'client' && !!opts.pilot && clientIssueBlockers(result).length > 0;
  return { preface: pilot ? `${PILOT_MARK}. ${BACKLOG_NOTICE}` : BACKLOG_NOTICE, header, rows };
}

/** The backlog as a document, so the report checks can read it (D1). */
export function backlogDocument(b: Backlog & { preface?: string }, view: 'client' | 'consultant'): ReportDocument {
  return {
    meta: { platform: PLATFORM, product: PRODUCT, title: 'Backlog', subtitle: '', client: '', preparedBy: '', dataProvidedBy: '', date: '', version: '', view, footer: '' } as ReportDocument['meta'],
    sections: [{ id: 'backlog', title: 'Backlog', blocks: [{ kind: 'paragraph', segs: [b.preface ?? ''] }, { kind: 'table', head: b.header, widths: b.header.map(() => '*' as const), rows: b.rows.map(row => row.map(v => [String(v)])) }] }]
  };
}

/** The plain text of a document, for tests and the language checks. */
export const reportText = (doc: ReportDocument) => { const out: string[] = []; walkSegments(doc, s => out.push(typeof s === 'string' ? s : s.text)); return plain(out); };
