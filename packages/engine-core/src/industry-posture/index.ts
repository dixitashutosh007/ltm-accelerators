/**
 * Industry Posture V1 (docs/cio-readiness/vertical-posture/design/DESIGN.md sections 5 and 6): the shared sector
 * taxonomy, the crosswalk from each accelerator's own sector question, and the regulation index.
 *
 * Read-only aggregation (V-D1): nothing here scores, and no accelerator reads this module. The regulation index is
 * derived, never hand-tagged (V-D4): it runs Sovereign IQ's own engine and the shared condition evaluator over the
 * profile set, so it holds no copy of any applicability rule. test/industry-posture.test.ts rebuilds it and compares
 * it with the committed golden (test/golden/industry-posture-index.json).
 */
import taxonomyJson from './sector-taxonomy.json' with { type: 'json' };
import crosswalkJson from './crosswalk.json' with { type: 'json' };
import profilesJson from './profiles.json' with { type: 'json' };
import sovereignRegistry from '../accelerators/sovereign-iq/registry/regimes.json' with { type: 'json' };
import resilienceRegistry from '../accelerators/resilience-iq/registry/obligations.json' with { type: 'json' };
import sovereignBank from '../accelerators/sovereign-iq/v4/question-bank.json' with { type: 'json' };
import {
  evaluateSovereignIqV4, evaluateCondition, parseSovereignIqV4Input, QUESTIONS, ENGINE_VERSION as SOVEREIGN_ENGINE_VERSION,
  type Condition, type Grade
} from '../accelerators/sovereign-iq/v4';

export const INDEX_VERSION = '1.0.0';

export type VocabularyId = 'sovereign_iq_a3' | 'finops_iq_sc07' | 'cost_iq_core02' | 'cloud_iq_sector';
export type Precision = 'exact' | 'source_narrower' | 'source_broader' | 'partial' | 'none';
export type Jurisdiction = 'eu' | 'uk' | 'us' | 'sg' | 'au' | 'in' | 'hk' | 'jp';

export interface Vertical { id: string; label: string; coverage: 'in_scope' | 'not_covered'; note?: string }
export interface Sector { id: string; label: string; vertical: string; definition: string; basis?: string; status?: string }
export interface CrosswalkRow {
  vocabulary: VocabularyId; sourceOptionId: string; sourceLabel: string; status: 'current' | 'retired' | 'proposed';
  target: { vertical: string; sector: string | null }; precision: Precision; candidates?: string[];
  regulatoryUse?: string[]; note?: string;
}
export interface TypicalEntity { flags?: string[]; nis2SpecialType?: string; ciRegimes?: string[]; reason?: string }
export interface Profile {
  id: string; vertical: string; sector: string; role?: 'operator' | 'supplier'; label: string; sovereignSector: string;
  dataClasses?: string[]; reason: string; typicalEntity: Partial<Record<Jurisdiction, TypicalEntity>>;
}

export const TAXONOMY = taxonomyJson as { taxonomyVersion: string; statusAsOf: string; verticals: Vertical[]; sectors: Sector[] };
export const CROSSWALK = crosswalkJson as unknown as {
  crosswalkVersion: string; statusAsOf: string; rule: string; taxonomyVersion: string;
  vocabularies: Array<{ id: VocabularyId; accelerator: string; question: string; source: string; optionCount: number; note?: string }>;
  rows: CrosswalkRow[];
};
export const PROFILES = profilesJson as unknown as {
  profilesVersion: string; statusAsOf: string; assessmentDate: string; signOff: string;
  jurisdictions: Array<{ id: Jurisdiction; zone: string; memberStates?: string[]; states?: string[] }>;
  footprint: { staffBand: string; turnoverBandEur: string; balanceSheetBandEur: string; platforms: string[]; aiUse: string[]; reason: string };
  baseline: { sovereignSector: string; dataClasses: string[]; reason: string };
  profiles: Profile[];
};

const VERTICAL = new Map(TAXONOMY.verticals.map(v => [v.id, v]));
const SECTOR = new Map(TAXONOMY.sectors.map(s => [s.id, s]));

/* ------------------------------ Sector resolution ------------------------------ */

export interface ResolvedSector {
  vocabulary: VocabularyId; optionId: string; label: string; status: CrosswalkRow['status'];
  vertical: Vertical; sector: Sector | null; precision: Precision; candidates: Sector[];
  /** True when the row settles the shared sector (exact or source_narrower): the page may pre-fill it (DESIGN 5.4). */
  prefills: boolean;
}

/**
 * Maps an accelerator's stored sector answer to the shared vertical and sector (DESIGN 5.4). Returns null for an
 * option the crosswalk does not know. The consultant still confirms the sector on the Engagement; a broader or
 * partial row only offers its candidates.
 */
export function resolveSector(source: VocabularyId, optionId: string): ResolvedSector | null {
  const row = CROSSWALK.rows.find(r => r.vocabulary === source && r.sourceOptionId === optionId);
  if (!row) return null;
  const vertical = VERTICAL.get(row.target.vertical);
  if (!vertical) throw new Error(`crosswalk: ${source}/${optionId} names unknown vertical ${row.target.vertical}`);
  const sector = row.target.sector ? SECTOR.get(row.target.sector) ?? null : null;
  if (row.target.sector && !sector) throw new Error(`crosswalk: ${source}/${optionId} names unknown sector ${row.target.sector}`);
  return {
    vocabulary: source, optionId, label: row.sourceLabel, status: row.status, vertical, sector, precision: row.precision,
    candidates: (row.candidates ?? []).map(id => SECTOR.get(id)!).filter(Boolean),
    prefills: row.precision === 'exact' || row.precision === 'source_narrower'
  };
}

/* --------------------------- Rules that read org.sector --------------------------- */

const SOV_PREDICATES = (sovereignRegistry as any).predicates as Record<string, Condition>;

/** The org.sector values a condition reads directly (not through predicates). */
function sectorValues(c: any): Set<string> {
  const out = new Set<string>();
  const walk = (x: any) => {
    if (!x || typeof x !== 'object') return;
    if (x.fact === 'org.sector' && x.value !== undefined) for (const v of [x.value].flat()) out.add(String(v));
    for (const k of ['all', 'any']) if (Array.isArray(x[k])) x[k].forEach(walk);
    if (x.not) walk(x.not);
  };
  walk(c);
  return out;
}
/** The predicates a condition uses, transitively. */
function predicatesIn(c: any): Set<string> {
  const out = new Set<string>();
  const walk = (x: any) => {
    if (!x || typeof x !== 'object') return;
    if (typeof x.derived === 'string' && !out.has(x.derived)) { out.add(x.derived); walk(SOV_PREDICATES[x.derived]); }
    for (const k of ['all', 'any']) if (Array.isArray(x[k])) x[k].forEach(walk);
    if (x.not) walk(x.not);
  };
  walk(c);
  return out;
}

/**
 * For each Sovereign IQ A3 value: the predicates, Sovereign IQ and Resilience IQ applicability rules, and question
 * triggers that read it, directly or through a predicate. The crosswalk's `regulatoryUse` must equal this (DESIGN 6.2,
 * crosswalk sync).
 */
export function regulatoryUse(): Record<string, string[]> {
  const use = new Map<string, Set<string>>();
  const add = (v: string, label: string) => { if (!use.has(v)) use.set(v, new Set()); use.get(v)!.add(label); };
  // Values each predicate reads, transitively.
  const predValues = new Map<string, Set<string>>();
  for (const name of Object.keys(SOV_PREDICATES)) {
    const vals = sectorValues(SOV_PREDICATES[name]);
    for (const p of predicatesIn(SOV_PREDICATES[name])) for (const v of sectorValues(SOV_PREDICATES[p])) vals.add(v);
    predValues.set(name, vals);
    for (const v of vals) add(v, `predicate:${name}`);
  }
  const reader = (label: string, when: unknown) => {
    for (const v of sectorValues(when)) add(v, label);
    for (const p of predicatesIn(when)) for (const v of predValues.get(p) ?? []) add(v, label);
  };
  for (const g of (sovereignRegistry as any).regimes) for (const r of g.applicability.rules) reader(`sovereign:${r.id}`, r.when);
  for (const g of (resilienceRegistry as any).regimes) for (const r of g.applicability.rules ?? []) reader(`resilience:${r.id}`, r.when);
  for (const q of QUESTIONS) if (q.trigger) reader(`trigger:${q.id}`, q.trigger);
  return Object.fromEntries([...use].map(([v, s]) => [v, [...s].sort()]));
}

/** Every Sovereign IQ and Resilience IQ rule (and predicate) that reads org.sector, with the values it reads. */
export function sectorRules(): Array<{ id: string; values: string[] }> {
  const byLabel = new Map<string, Set<string>>();
  for (const [v, labels] of Object.entries(regulatoryUse())) for (const l of labels) {
    if (!byLabel.has(l)) byLabel.set(l, new Set());
    byLabel.get(l)!.add(v);
  }
  return [...byLabel].filter(([l]) => !l.startsWith('trigger:')).map(([id, s]) => ({ id, values: [...s].sort() })).sort((a, b) => a.id.localeCompare(b.id));
}

/* -------------------------------- Regulation index -------------------------------- */

const RANK: Record<Grade, number> = { not_applicable: 0, advisory: 1, likely_confirm: 2, applies: 3 };
const VERIFICATION_ORDER = ['UNSOURCED', 'P', 'S', 'V'];
const CLAIM_RE = /CLM-[A-Z]{2,5}-[0-9]{3,}/g;

type Tier = 'sector' | 'typical' | 'baseline';
interface TierResult { grade: Grade; rule: string | null; verification: string | null; claims: string[] }

export interface IndexEntry {
  profile: string; vertical: string; jurisdiction: Jurisdiction; registry: 'sovereign_iq' | 'resilience_iq'; regime: string;
  typical: { grade: Grade; rule: string | null }; sectorOnly: { grade: Grade; rule: string | null };
  baseline: Grade; sectorDriven: boolean; verification?: string; claims?: string[];
}
export interface RegulationIndex {
  indexVersion: string; generatedAt: string;
  generatedFrom: {
    sovereignEngine: string; sovereignRegistry: string; sovereignRegistryStatusAsOf: string; sovereignQuestionSet: string;
    resilienceRegistry: string; profiles: string; taxonomy: string; crosswalk: string; assessmentDate: string;
  };
  profiles: Profile[]; entries: IndexEntry[];
  notCovered: Array<{ vertical: string; jurisdiction: Jurisdiction }>;
}

/** Sovereign IQ answers for a profile (or the baseline) in a jurisdiction and tier (DESIGN 6.1 step 1). */
export function profileAnswers(p: Pick<Profile, 'sovereignSector' | 'dataClasses' | 'typicalEntity'>, j: Jurisdiction, tier: Tier): Record<string, unknown> {
  const jur = PROFILES.jurisdictions.find(x => x.id === j);
  if (!jur) throw new Error(`profiles: unknown jurisdiction ${j}`);
  const f = PROFILES.footprint;
  const t = p.typicalEntity[j] ?? {};
  const a: Record<string, unknown> = {
    A1: jur.zone, A2: { entity: [jur.zone], people: [jur.zone] }, A3: p.sovereignSector,
    A4: { staff_band: f.staffBand, turnover_band_eur: f.turnoverBandEur }, A5: { balance_sheet_band_eur: f.balanceSheetBandEur },
    D1: p.dataClasses ?? ['personal'], P1: f.platforms, B4: f.aiUse,
    B1: tier === 'sector' ? ['unknown'] : tier === 'baseline' ? ['none'] : (t.flags ?? ['none']),
    B3: tier === 'typical' ? (t.ciRegimes ?? ['unknown']) : ['unknown']
  };
  if (jur.memberStates) a.A6 = jur.memberStates;
  if (jur.states) a.A7 = jur.states;
  if (j === 'eu') a.B2 = { self_class: 'not_assessed', special_type: tier === 'typical' && t.nis2SpecialType ? t.nis2SpecialType : 'unknown' };
  return a;
}

/** Runs Sovereign IQ (workshop mode) and every Resilience IQ record for one answer set (DESIGN 6.1 step 2). */
function runTier(answers: Record<string, unknown>): Map<string, TierResult> {
  const parsed = parseSovereignIqV4Input({ mode: 'workshop', assessmentDate: PROFILES.assessmentDate, answers });
  if (!parsed.ok) throw new Error(`profiles: answers rejected by the Sovereign IQ contract: ${parsed.errors.join('; ')}`);
  const r = evaluateSovereignIqV4(parsed.input);
  const out = new Map<string, TierResult>();
  for (const x of r.regimes) {
    out.set(`sovereign_iq:${x.regime}`, { grade: x.grade, rule: x.rule, verification: x.rule ? x.verification : null, claims: x.rule ? x.claims : [] });
  }
  for (const rr of (resilienceRegistry as any).regimes) {
    const key = `resilience_iq:${rr.regime}`;
    if (rr.applicability.source === 'sovereign_registry') {
      const s = out.get(`sovereign_iq:${rr.applicability.regime}`);
      if (!s) throw new Error(`resilience record ${rr.regime} reads unknown Sovereign IQ regime ${rr.applicability.regime}`);
      out.set(key, { ...s });
    } else {
      // First matching rule wins, as in Resilience IQ itself (test/resilience-iq-content.test.ts).
      const rule = (rr.applicability.rules as any[]).find(x => evaluateCondition(x.when, { facts: r.facts as Record<string, unknown>, predicates: SOV_PREDICATES }));
      out.set(key, rule
        ? { grade: rule.grade, rule: rule.id, verification: rule.verification?.status ?? null, claims: [...new Set<string>([...(rule.claims ?? []), ...(String(rule.basis ?? '').match(CLAIM_RE) ?? [])])] }
        : { grade: rr.applicability.default, rule: null, verification: null, claims: [] });
    }
  }
  return out;
}

/**
 * Builds the regulation index (DESIGN 6.1): for each profile × jurisdiction, the sector-only and typical-entity
 * grades of every Sovereign IQ regime and Resilience IQ record, the neutral baseline's grade, and whether the regime
 * is sector-driven. Rows where both tiers are not applicable are left out.
 */
export function buildRegulationIndex(): RegulationIndex {
  const entries: IndexEntry[] = [];
  const baseline = new Map<Jurisdiction, Map<string, TierResult>>();
  const base = { sovereignSector: PROFILES.baseline.sovereignSector, dataClasses: PROFILES.baseline.dataClasses, typicalEntity: {} };
  for (const { id: j } of PROFILES.jurisdictions) baseline.set(j, runTier(profileAnswers(base, j, 'baseline')));
  for (const p of PROFILES.profiles) for (const { id: j } of PROFILES.jurisdictions) {
    const s = runTier(profileAnswers(p, j, 'sector')), t = runTier(profileAnswers(p, j, 'typical')), b = baseline.get(j)!;
    for (const [key, tr] of t) {
      const sr = s.get(key)!;
      if (tr.grade === 'not_applicable' && sr.grade === 'not_applicable') continue;
      const [registry, regime] = key.split(':') as ['sovereign_iq' | 'resilience_iq', string];
      const shown = [tr, sr].filter(x => x.grade !== 'not_applicable' && x.rule);
      const statuses = shown.map(x => x.verification).filter((x): x is string => !!x);
      const claims = [...new Set(shown.flatMap(x => x.claims))].sort();
      entries.push({
        profile: p.id, vertical: p.vertical, jurisdiction: j, registry, regime,
        typical: { grade: tr.grade, rule: tr.rule }, sectorOnly: { grade: sr.grade, rule: sr.rule },
        baseline: b.get(key)!.grade,
        sectorDriven: Math.max(RANK[tr.grade], RANK[sr.grade]) > RANK[b.get(key)!.grade],
        ...(statuses.length ? { verification: statuses.sort((x, y) => VERIFICATION_ORDER.indexOf(x) - VERIFICATION_ORDER.indexOf(y))[0] } : {}),
        ...(claims.length ? { claims } : {})
      });
    }
  }
  // Coverage counts operator profiles only: what a vertical's suppliers face never makes the vertical covered (V1 review H4).
  const operators = new Set(PROFILES.profiles.filter(p => (p.role ?? 'operator') === 'operator').map(p => p.id));
  const notCovered: RegulationIndex['notCovered'] = [];
  for (const v of TAXONOMY.verticals.filter(v => v.coverage === 'in_scope')) for (const { id: j } of PROFILES.jurisdictions) {
    if (!entries.some(e => operators.has(e.profile) && e.vertical === v.id && e.jurisdiction === j && e.sectorDriven)) notCovered.push({ vertical: v.id, jurisdiction: j });
  }
  return {
    indexVersion: INDEX_VERSION,
    generatedAt: PROFILES.assessmentDate,
    generatedFrom: {
      sovereignEngine: SOVEREIGN_ENGINE_VERSION,
      sovereignRegistry: (sovereignRegistry as any).registryVersion,
      sovereignRegistryStatusAsOf: (sovereignRegistry as any).statusAsOf,
      sovereignQuestionSet: (sovereignBank as any).questionSetVersion,
      resilienceRegistry: (resilienceRegistry as any).version,
      profiles: PROFILES.profilesVersion,
      taxonomy: TAXONOMY.taxonomyVersion,
      crosswalk: CROSSWALK.crosswalkVersion,
      assessmentDate: PROFILES.assessmentDate
    },
    profiles: PROFILES.profiles,
    entries,
    notCovered
  };
}

/** The regimes that apply to a vertical in a jurisdiction, by profile: the per-vertical view a brief starts from. */
export function regimesFor(index: RegulationIndex, vertical: string, jurisdiction: Jurisdiction, opts: { sectorDrivenOnly?: boolean } = {}) {
  return index.entries.filter(e => e.vertical === vertical && e.jurisdiction === jurisdiction && (!opts.sectorDrivenOnly || e.sectorDriven));
}

/**
 * The index as committed: one entry per line, so a registry change shows in the golden diff as the rows it moved
 * (DESIGN 6.2, drift).
 */
export function serialiseIndex(index: RegulationIndex): string {
  const { entries, ...head } = index;
  const top = JSON.stringify({ ...head, entries: [] }, null, 2);
  const lines = entries.map(e => '    ' + JSON.stringify(e)).join(',\n');
  return top.replace('"entries": []', entries.length ? `"entries": [\n${lines}\n  ]` : '"entries": []') + '\n';
}
