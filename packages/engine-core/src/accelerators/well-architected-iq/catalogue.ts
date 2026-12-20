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
/** Pillars the provider frameworks do not cover as pillars; their controls may have no provider reference. */
export const BEYOND_PROVIDER_PILLARS: readonly string[] = ['AUTO', 'AIR'];

const header = {
  catalogueVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  status: z.enum(['draft', 'released']),
  statusAsOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string().optional()
};

const Pillar = z.strictObject({
  id: z.enum(PILLAR_IDS),
  name: z.string().min(3),
  cioQuestion: z.string().min(10),
  controls: z.array(z.string()).min(1)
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
  executive: z.boolean(),
  maturity: z.array(z.strictObject({ level: z.number().int().min(0).max(4), anchor: z.string().min(3) })).length(5),
  evidence: z.strictObject({
    automated: z.partialRecord(z.enum(CLOUDS), z.array(z.string().min(5)).min(1)),
    documents: z.array(z.string())
  })
});

const Option = z.strictObject({ id: z.string(), label: z.string().min(2), maturity: z.number().int().min(0).max(4) });
const QuestionBase = {
  id: z.string().regex(/^[A-Z]+-\d{2}-Q\d+$/),
  control: z.string(),
  modes: z.array(z.enum(['executive', 'workshop'])).min(1),
  scope: z.enum(['workload', 'estate', 'both']),
  text: z.string().min(10),
  help: z.string().optional(),
  unknown: z.literal(true),
  prefill: z.boolean()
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
  verified: z.boolean()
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
const MappingsFile = z.strictObject({
  ...header,
  frameworks: z.record(z.enum(CLOUDS), z.strictObject({
    name: z.string(), url: z.string().regex(/^https:\/\//),
    /** The version or page date read, so a later framework revision can be spotted. */
    edition: z.string().min(4),
    readOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  })),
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
  ltmBanks: z.infer<typeof MappingsFile>['ltmBanks'];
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
    frameworks: m.frameworks, ltmBanks: m.ltmBanks,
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

  const questionIds = new Set<string>();
  const asked = new Set<string>();
  for (const q of cat.questions) {
    if (questionIds.has(q.id)) problems.push(`${q.id}: duplicate question id`);
    questionIds.add(q.id);
    const c = cat.controls.find(x => x.id === q.control);
    if (!c) { problems.push(`${q.id}: unknown control ${q.control}`); continue; }
    if (!q.id.startsWith(`${q.control}-`)) problems.push(`${q.id}: id does not match control ${q.control}`);
    asked.add(q.control);
    if (q.scope !== c.scope) problems.push(`${q.id}: scope ${q.scope} differs from its control's ${c.scope}`);
    if (q.modes.includes('executive') !== c.executive) problems.push(`${q.id}: executive mode differs from its control`);
    if (!q.modes.includes('workshop')) problems.push(`${q.id}: every question is asked in workshop mode`);
    if (q.prefill !== Object.keys(c.evidence.automated).length > 0) problems.push(`${q.id}: prefill must match whether the control has automated signals`);
    if (q.type === 'objective') {
      const levels = q.options.map(o => o.maturity);
      if (new Set(q.options.map(o => o.id)).size !== q.options.length) problems.push(`${q.id}: duplicate option ids`);
      if (new Set(q.options.map(o => o.label.toLowerCase())).size !== q.options.length) problems.push(`${q.id}: duplicate option labels`);
      if (levels.some((l, i) => i > 0 && l < levels[i - 1])) problems.push(`${q.id}: options must run from worst to best`);
      if (!levels.includes(0) || !levels.includes(4)) problems.push(`${q.id}: options must reach both level 0 and level 4`);
      if (q.options.some(o => /^unknown$|don.t know/i.test(o.label))) problems.push(`${q.id}: Unknown is added by the engine, not listed as an option`);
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
  }
  for (const id of Object.keys(cat.mappings)) if (!controlIds.has(id)) problems.push(`mapping for unknown control ${id}`);
  return problems;
}

/** Everything that must be settled before status may become 'released'. */
export function releaseBlockers(cat: WaiqCatalogue): string[] {
  const blockers: string[] = [];
  const unverified = Object.entries(cat.mappings).flatMap(([id, m]) => m.baseline.filter(r => !r.verified).map(r => `${id} → ${r.framework} ${r.ref}`));
  if (unverified.length) blockers.push(`${unverified.length} provider framework references are not verified against the published frameworks`);
  blockers.push('practice-lead review of the catalogue is not recorded');
  return blockers;
}

/** Counts used in the W1 report and by the tests. */
export function summarise(cat: WaiqCatalogue) {
  const byPillar = Object.fromEntries(cat.pillars.map(p => [p.id, {
    controls: p.controls.length,
    executive: cat.controls.filter(c => c.pillar === p.id && c.executive).length,
    automated: cat.controls.filter(c => c.pillar === p.id && Object.keys(c.evidence.automated).length > 0).length
  }]));
  const executiveQuestions = cat.questions.filter(q => q.modes.includes('executive')).length;
  return {
    controls: cat.controls.length,
    questions: cat.questions.length,
    executiveQuestions,
    objective: cat.questions.filter(q => q.type === 'objective').length,
    rating: cat.questions.filter(q => q.type === 'rating').length,
    withAutomatedSignals: cat.controls.filter(c => Object.keys(c.evidence.automated).length > 0).length,
    adaptedFromLtm: Object.values(cat.mappings).filter(m => m.wording === 'ltm-adapted').length,
    byPillar
  };
}

export const catalogue: WaiqCatalogue = parseCatalogue();
