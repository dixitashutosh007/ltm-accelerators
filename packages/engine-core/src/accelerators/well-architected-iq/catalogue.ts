/**
 * Well-Architected IQ control catalogue (phase W1, docs/well-architected-iq/PROPOSAL.md).
 *
 * The catalogue is data in ./catalogue: pillars, controls, questions and mappings are separate files, edited
 * directly. This module types them, checks that they agree with each other, and reports what still blocks
 * a release. There is no scoring here: the engine arrives in W2.
 */
import { z } from 'zod';
import pillarsFile from './catalogue/pillars.json' with { type: 'json' };
import controlsFile from './catalogue/controls.json' with { type: 'json' };
import questionsFile from './catalogue/questions.json' with { type: 'json' };
import mappingsFile from './catalogue/mappings.json' with { type: 'json' };

export const PILLAR_IDS = ['OPS', 'SEC', 'REL', 'PERF', 'COST', 'SUS', 'AUTO', 'AIR'] as const;
export const CLOUDS = ['aws', 'azure', 'gcp', 'oci'] as const;
export const SCOPES = ['estate', 'workload'] as const;
/** Shown by the engine with every objective question (practice-lead review CML-04, FCL-30): options are cumulative. */
export const OPTION_RULE = 'Choose the highest option where every part is true for the scope being assessed. If no option is fully true, choose the first option.';
/** Option labels that are Unknown in disguise; the engine adds Unknown itself (FCL-10, STL-21). */
export const DISGUISED_UNKNOWN = /\bunknown\b|don.t know|not known|not sure/i;
const CLAIM_ID = /^CLM-[A-Z]{2,5}-\d{3,}$/;
/** Pillars the provider frameworks do not cover as pillars; their controls may have no provider reference. */
export const BEYOND_PROVIDER_PILLARS: readonly string[] = ['AUTO', 'AIR'];

const header = {
  catalogueVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  status: z.enum(['draft', 'released']),
  statusAsOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string().optional()
};

/** Asked at set-up; decides which of the pillar's controls are scored (owner decision on STL-01, 21 Dec 2026). */
const Applicability = z.strictObject({
  question: z.string().min(10),
  options: z.array(z.strictObject({
    id: z.string(), label: z.string().min(2), effect: z.string().min(10),
    scored: z.union([z.literal('all'), z.literal('none'), z.array(z.string()).min(1)])
  })).min(2),
  unknownEffect: z.string().min(10)
});

const Pillar = z.strictObject({
  id: z.enum(PILLAR_IDS),
  name: z.string().min(3),
  cioQuestion: z.string().min(10),
  controls: z.array(z.string()).min(1),
  applicability: Applicability.optional()
});

const Control = z.strictObject({
  id: z.string().regex(/^(OPS|SEC|REL|PERF|COST|SUS|AUTO|AIR)-\d{2}$/),
  pillar: z.enum(PILLAR_IDS),
  area: z.string().min(2),
  title: z.string().min(10),
  statement: z.string().min(30),
  whyItMatters: z.string().min(20),
  scope: z.enum(['workload', 'estate', 'both']),
  weight: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  /** The control can hold its pillar's score down when it is weak (weakest-link cap, CLM-WAF-007). Separate from weight (W2 calibration K3). */
  capsPillar: z.literal(true).optional(),
  /** Scopes in which the control is in the executive set; empty means workshop only (CML-01). */
  executive: z.array(z.enum(SCOPES)),
  maturity: z.array(z.strictObject({ level: z.number().int().min(0).max(4), anchor: z.string().min(3) })).length(5),
  evidence: z.strictObject({
    automated: z.partialRecord(z.enum(CLOUDS), z.array(z.string().min(5)).min(1)),
    /** prefill: the signals propose an answer. corroborate: they are shown beside the answer and a disagreement is a finding (CML-22, FCL-04). */
    use: z.enum(['prefill', 'corroborate']).optional(),
    documents: z.array(z.string())
  }),
  /** Claims register entries the control's wording or bands rely on. */
  claims: z.array(z.string().regex(CLAIM_ID)).optional()
});

const Option = z.strictObject({ id: z.string(), label: z.string().min(2), maturity: z.number().int().min(0).max(4) });
const QuestionBase = {
  id: z.string().regex(/^[A-Z]+-\d{2}-Q\d+$/),
  control: z.string(),
  modes: z.array(z.enum(['executive', 'workshop'])).min(1),
  scope: z.enum(['workload', 'estate', 'both']),
  text: z.string().min(10),
  help: z.string().optional(),
  /** Allowed only where a control can genuinely not apply (CML-24, FCL-08); the rationale is required and shown in the coverage statement. */
  notApplicable: z.strictObject({
    allowed: z.literal(true), rationaleRequired: z.literal(true),
    /** Not applicable only for one cloud of several, never for the whole answer (W2 calibration K10, CAL-STL-11). */
    perCloudOnly: z.literal(true).optional(),
    when: z.string().min(10)
  }).optional(),
  unknown: z.literal(true),
  prefill: z.boolean(),
  /**
   * Workshop follow-ups (W2): extra detail for the control's finding, never scored. askWhen: answerIn (after the listed
   * options), cloudsAtLeast (when that many clouds are in scope) or consultant (when the consultant judges it relevant).
   */
  followUps: z.array(z.strictObject({
    id: z.string().regex(/^[A-Z]+-\d{2}-F\d+$/),
    askWhen: z.union([
      z.strictObject({ answerIn: z.array(z.string()).min(1) }),
      z.strictObject({ cloudsAtLeast: z.number().int().min(2) }),
      z.strictObject({ consultant: z.string().min(10) })
    ]),
    text: z.string().min(10),
    options: z.array(z.strictObject({
      id: z.string().regex(/^f\d$/), label: z.string().min(2),
      /** Raised on the control's finding when this option is chosen. */
      flag: z.enum(['recovery-capability-gap']).optional()
    })).min(2),
    source: z.string().optional()
  })).optional()
};
const Question = z.discriminatedUnion('type', [
  z.strictObject({ ...QuestionBase, type: z.literal('objective'), options: z.array(Option).min(2) }),
  z.strictObject({ ...QuestionBase, type: z.literal('rating'), rationaleRequired: z.literal(true) })
]);

const BaselineRef = z.strictObject({
  framework: z.enum(CLOUDS),
  ref: z.string().min(2),
  title: z.string().min(3),
  url: z.string().regex(/^https:\/\/(docs\.aws\.amazon\.com|learn\.microsoft\.com|docs\.cloud\.google\.com|docs\.oracle\.com)\//),
  verified: z.boolean(),
  /** The link covers only part of the control. */
  fit: z.literal('partial').optional(),
  /** The single best practice that carries the fit, where one does (for example FND06-BP02). */
  bestPractice: z.string().regex(/^[A-Z]+\d{2}-BP\d{2}$/).optional(),
  /** A provider lens rather than the core framework; names an entry in the mappings file's lenses. */
  lens: z.string().optional()
});
const Mapping = z.strictObject({
  wording: z.enum(['ltm-new', 'ltm-adapted']),
  baseline: z.array(BaselineRef),
  ltmSources: z.array(z.strictObject({
    accelerator: z.string(), bankVersion: z.string(), question: z.string(), use: z.literal('adapted')
  }))
});

const PillarsFile = z.strictObject({ ...header, pillars: z.array(Pillar) });
const ControlsFile = z.strictObject({ ...header, controls: z.array(Control) });
const QuestionsFile = z.strictObject({ ...header, questions: z.array(Question) });
const Edition = {
  name: z.string(), url: z.string().regex(/^https:\/\//),
  /** The version or page date read, so a later framework revision can be spotted. */
  edition: z.string().min(4),
  readOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
};
const MappingsFile = z.strictObject({
  ...header,
  /** The product owner's sign-off. It names the version signed off, so any later version needs a new sign-off before release. */
  signOff: z.strictObject({ version: z.string().regex(/^\d+\.\d+\.\d+$/), by: z.string().min(3), on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), note: z.string().optional() }).optional(),
  frameworks: z.record(z.enum(CLOUDS), z.strictObject(Edition)),
  lenses: z.record(z.string(), z.strictObject({ framework: z.enum(CLOUDS), ...Edition })),
  ltmBanks: z.record(z.string(), z.strictObject({ name: z.string(), bankVersion: z.string(), path: z.string() })),
  controls: z.record(z.string(), Mapping)
});

export type WaiqPillar = z.infer<typeof Pillar>;
export type WaiqControl = z.infer<typeof Control>;
export type WaiqQuestion = z.infer<typeof Question>;
export type WaiqMapping = z.infer<typeof Mapping>;

export interface WaiqCatalogue {
  version: string;
  status: 'draft' | 'released';
  statusAsOf: string;
  pillars: WaiqPillar[];
  controls: WaiqControl[];
  questions: WaiqQuestion[];
  mappings: Record<string, WaiqMapping>;
  frameworks: z.infer<typeof MappingsFile>['frameworks'];
  lenses: z.infer<typeof MappingsFile>['lenses'];
  ltmBanks: z.infer<typeof MappingsFile>['ltmBanks'];
  signOff?: z.infer<typeof MappingsFile>['signOff'];
  /** Version, status and date as each of the four files states them; checkCatalogue requires them to agree. */
  fileHeaders: { file: string; version: string; status: string; statusAsOf: string }[];
}

export interface RawCatalogue { pillars: unknown; controls: unknown; questions: unknown; mappings: unknown }

const RAW: RawCatalogue = { pillars: pillarsFile, controls: controlsFile, questions: questionsFile, mappings: mappingsFile };

/** Parses the four files. Throws with every schema problem if any file is malformed. */
export function parseCatalogue(raw: RawCatalogue = RAW): WaiqCatalogue {
  const p = PillarsFile.parse(raw.pillars);
  const c = ControlsFile.parse(raw.controls);
  const q = QuestionsFile.parse(raw.questions);
  const m = MappingsFile.parse(raw.mappings);
  return {
    version: c.catalogueVersion, status: c.status, statusAsOf: c.statusAsOf,
    pillars: p.pillars, controls: c.controls, questions: q.questions, mappings: m.controls,
    frameworks: m.frameworks, lenses: m.lenses, ltmBanks: m.ltmBanks, signOff: m.signOff,
    fileHeaders: ([['pillars', p], ['controls', c], ['questions', q], ['mappings', m]] as const)
      .map(([file, h]) => ({ file, version: h.catalogueVersion, status: h.status, statusAsOf: h.statusAsOf }))
  };
}

/** Cross-file consistency checks. Returns problems; an empty list means the catalogue is coherent. */
export function checkCatalogue(cat: WaiqCatalogue): string[] {
  const problems: string[] = [];
  if (new Set(cat.fileHeaders.map(h => `${h.version}|${h.status}|${h.statusAsOf}`)).size > 1) problems.push('the four files disagree on catalogueVersion, status or statusAsOf');

  const controlIds = new Set<string>();
  for (const c of cat.controls) {
    if (controlIds.has(c.id)) problems.push(`${c.id}: duplicate control id`);
    controlIds.add(c.id);
    if (!c.id.startsWith(`${c.pillar}-`)) problems.push(`${c.id}: id does not match pillar ${c.pillar}`);
    c.maturity.forEach((m, i) => { if (m.level !== i) problems.push(`${c.id}: maturity levels must run 0 to 4 in order`); });
    for (const s of c.executive) if (c.scope !== 'both' && c.scope !== s) problems.push(`${c.id}: executive in ${s} scope but the control is ${c.scope}-only`);
    if (new Set(c.executive).size !== c.executive.length) problems.push(`${c.id}: executive scope listed twice`);
    const hasSignals = Object.keys(c.evidence.automated).length > 0;
    if (hasSignals !== (c.evidence.use !== undefined)) problems.push(`${c.id}: evidence.use is required with automated signals, and only then`);
    if (c.weight === 3 && !c.capsPillar) problems.push(`${c.id}: every weight-3 control caps its pillar`);
  }

  const listed = new Set<string>();
  const pillarIds = new Set(cat.pillars.map(p => p.id));
  for (const id of PILLAR_IDS) if (!pillarIds.has(id)) problems.push(`pillar ${id} is missing`);
  for (const p of cat.pillars) for (const id of p.controls) {
    if (!controlIds.has(id)) problems.push(`pillar ${p.id} lists unknown control ${id}`);
    if (listed.has(id)) problems.push(`${id} is listed by more than one pillar`);
    listed.add(id);
    const c = cat.controls.find(x => x.id === id);
    if (c && c.pillar !== p.id) problems.push(`${id} is listed under ${p.id} but belongs to ${c.pillar}`);
  }
  for (const id of controlIds) if (!listed.has(id)) problems.push(`${id} is not listed by any pillar`);
  for (const p of cat.pillars) for (const o of p.applicability?.options ?? []) {
    if (Array.isArray(o.scored)) for (const id of o.scored) if (!p.controls.includes(id)) problems.push(`pillar ${p.id} applicability '${o.id}' scores ${id}, which is not one of its controls`);
  }

  const questionIds = new Set<string>();
  const followUpIds = new Set<string>();
  const asked = new Set<string>();
  for (const q of cat.questions) {
    if (questionIds.has(q.id)) problems.push(`${q.id}: duplicate question id`);
    questionIds.add(q.id);
    const c = cat.controls.find(x => x.id === q.control);
    if (!c) { problems.push(`${q.id}: unknown control ${q.control}`); continue; }
    if (!q.id.startsWith(`${q.control}-`)) problems.push(`${q.id}: id does not match control ${q.control}`);
    asked.add(q.control);
    if (q.scope !== c.scope) problems.push(`${q.id}: scope ${q.scope} differs from its control's ${c.scope}`);
    if (q.modes.includes('executive') !== c.executive.length > 0) problems.push(`${q.id}: executive mode differs from its control`);
    if (!q.modes.includes('workshop')) problems.push(`${q.id}: every question is asked in workshop mode`);
    if (q.prefill !== (c.evidence.use === 'prefill')) problems.push(`${q.id}: prefill must match the control's evidence.use`);
    if (q.prefill && q.type !== 'objective') problems.push(`${q.id}: only objective questions can be prefilled from signals`);
    if (q.type === 'objective') {
      const levels = q.options.map(o => o.maturity);
      if (new Set(q.options.map(o => o.id)).size !== q.options.length) problems.push(`${q.id}: duplicate option ids`);
      if (new Set(q.options.map(o => o.label.toLowerCase())).size !== q.options.length) problems.push(`${q.id}: duplicate option labels`);
      if (levels.some((l, i) => i > 0 && l < levels[i - 1])) problems.push(`${q.id}: options must run from worst to best`);
      if (!levels.includes(0) || !levels.includes(4)) problems.push(`${q.id}: options must reach both level 0 and level 4`);
      if (q.options.some(o => DISGUISED_UNKNOWN.test(o.label))) problems.push(`${q.id}: Unknown is added by the engine, not listed as an option`);
    }
    for (const f of q.followUps ?? []) {
      if (followUpIds.has(f.id)) problems.push(`${f.id}: duplicate follow-up id`);
      followUpIds.add(f.id);
      if (!f.id.startsWith(`${q.control}-F`)) problems.push(`${f.id}: id does not match control ${q.control}`);
      if (new Set(f.options.map(o => o.id)).size !== f.options.length) problems.push(`${f.id}: duplicate option ids`);
      if ('answerIn' in f.askWhen) {
        const ids = q.type === 'objective' ? q.options.map(o => o.id) : [];
        for (const o of f.askWhen.answerIn) if (!ids.includes(o)) problems.push(`${f.id}: asked after option ${o}, which ${q.id} does not have`);
      }
    }
  }
  for (const id of controlIds) if (!asked.has(id)) problems.push(`${id} has no question`);

  for (const id of controlIds) {
    const m = cat.mappings[id];
    if (!m) { problems.push(`${id} has no mapping`); continue; }
    const c = cat.controls.find(x => x.id === id)!;
    if (m.baseline.length === 0 && !BEYOND_PROVIDER_PILLARS.includes(c.pillar)) problems.push(`${id}: needs at least one provider framework reference`);
    if ((m.wording === 'ltm-adapted') !== (m.ltmSources.length > 0)) problems.push(`${id}: wording 'ltm-adapted' needs LTM sources, and only then`);
    for (const s of m.ltmSources) if (!cat.ltmBanks[s.accelerator]) problems.push(`${id}: unknown LTM bank ${s.accelerator}`);
    for (const s of m.ltmSources) if (cat.ltmBanks[s.accelerator] && cat.ltmBanks[s.accelerator].bankVersion !== s.bankVersion) problems.push(`${id}: ${s.accelerator} bank version differs from ltmBanks`);
    for (const r of m.baseline) if (!cat.frameworks[r.framework]) problems.push(`${id}: unknown framework ${r.framework}`);
    for (const r of m.baseline) if (r.lens && cat.lenses[r.lens]?.framework !== r.framework) problems.push(`${id}: unknown ${r.framework} lens ${r.lens}`);
  }
  for (const id of Object.keys(cat.mappings)) if (!controlIds.has(id)) problems.push(`mapping for unknown control ${id}`);
  return problems;
}

/** Everything that must be settled before status may become 'released'. */
export function releaseBlockers(cat: WaiqCatalogue): string[] {
  const blockers: string[] = [];
  const unverified = Object.entries(cat.mappings).flatMap(([id, m]) => m.baseline.filter(r => !r.verified).map(r => `${id} → ${r.framework} ${r.ref}`));
  if (unverified.length) blockers.push(`${unverified.length} provider framework references are not verified against the published frameworks`);
  if (cat.signOff?.version !== cat.version) blockers.push(`product owner sign-off is not recorded for catalogue ${cat.version}`);
  return blockers;
}

/** Counts used in the W1 report and by the tests. */
export function summarise(cat: WaiqCatalogue) {
  const exec = (pillar: string | null, s: typeof SCOPES[number]) => cat.controls.filter(c => (pillar === null || c.pillar === pillar) && c.executive.includes(s)).length;
  const byPillar = Object.fromEntries(cat.pillars.map(p => [p.id, {
    controls: p.controls.length,
    executive: { estate: exec(p.id, 'estate'), workload: exec(p.id, 'workload') },
    automated: cat.controls.filter(c => c.pillar === p.id && Object.keys(c.evidence.automated).length > 0).length
  }]));
  const executiveQuestions = { estate: exec(null, 'estate'), workload: exec(null, 'workload') };
  return {
    controls: cat.controls.length,
    questions: cat.questions.length,
    executiveQuestions,
    objective: cat.questions.filter(q => q.type === 'objective').length,
    rating: cat.questions.filter(q => q.type === 'rating').length,
    capsPillar: cat.controls.filter(c => c.capsPillar).map(c => c.id),
    withAutomatedSignals: cat.controls.filter(c => Object.keys(c.evidence.automated).length > 0).length,
    prefilled: cat.questions.filter(q => q.prefill).length,
    notApplicableAllowed: cat.questions.filter(q => q.notApplicable).length,
    adaptedFromLtm: Object.values(cat.mappings).filter(m => m.wording === 'ltm-adapted').length,
    byPillar
  };
}

export const catalogue: WaiqCatalogue = parseCatalogue();
