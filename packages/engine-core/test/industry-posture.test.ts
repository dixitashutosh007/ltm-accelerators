/**
 * Industry Posture V1 (docs/cio-readiness/vertical-posture/design/DESIGN.md sections 5 and 6.2): the shared sector
 * taxonomy, the crosswalk from the four accelerator vocabularies, and the derived regulation index.
 *
 * Drift: the index is rebuilt from the current registries, engine and profiles and compared with the committed golden
 * (test/golden/industry-posture-index.json). A registry change that moves a sector's regimes fails here; to accept
 * it on purpose run UPDATE_GOLDEN=1 npx vitest run industry-posture, and explain the diff in the PR for the practice
 * lead (AGENT.md rule 3).
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import {
  TAXONOMY, CROSSWALK, PROFILES, resolveSector, buildRegulationIndex, regulatoryUse, sectorRules, serialiseIndex,
  profileAnswers, regimesFor, type VocabularyId, type RegulationIndex, type Jurisdiction
} from '../src/industry-posture';
import { QUESTIONS, evaluateSovereignIqV4, parseSovereignIqV4Input, REGIMES } from '../src/accelerators/sovereign-iq/v4';
import { SECTORS, OFFERED_SECTORS, RETIRED_SECTORS } from '../src/accelerators/finops-iq/v3/contract';
import { publicQuestionSchema as finopsPublicSchema } from '../src/accelerators/finops-iq/v3/public-schema';
import costIqQuestions from '../src/accelerators/cost-iq/canon/config/source/questions.json' with { type: 'json' };
import cloudIqKb from '../src/accelerators/cloud-iq/knowledge-base.json' with { type: 'json' };
import resilience from '../src/accelerators/resilience-iq/registry/obligations.json' with { type: 'json' };

const require = createRequire(import.meta.url);
const PKG = join(__dirname, '../src/industry-posture');
const GOLDEN = join(__dirname, 'golden/industry-posture-index.json');
const read = (f: string) => JSON.parse(readFileSync(f, 'utf8'));

/* ------------------------- The four source vocabularies ------------------------- */

function findById(o: any, id: string): any {
  if (Array.isArray(o)) { for (const x of o) { const r = findById(x, id); if (r) return r; } return null; }
  if (o && typeof o === 'object') {
    if (o.id === id) return o;
    for (const v of Object.values(o)) { const r = findById(v, id); if (r) return r; }
  }
  return null;
}

/** Every value each source accepts today, read from the accelerator's own file. */
const SOURCE: Record<VocabularyId, string[]> = {
  sovereign_iq_a3: QUESTIONS.find(q => q.id === 'A3').options.map((o: any) => o.value),
  finops_iq_sc07: [...SECTORS],
  cost_iq_core02: findById(costIqQuestions, 'CORE-02').options.map((o: any) => o.id),
  cloud_iq_sector: Object.keys((cloudIqKb as any).benchmarks)
};
const rowsOf = (v: VocabularyId) => CROSSWALK.rows.filter(r => r.vocabulary === v);

/* --------------------------------- Taxonomy --------------------------------- */

describe('Industry Posture taxonomy (DESIGN 5.2)', () => {
  it('has the 25 sectors in 9 verticals, four of them in scope', () => {
    expect(TAXONOMY.sectors).toHaveLength(25);
    expect(TAXONOMY.verticals).toHaveLength(9);
    expect(TAXONOMY.verticals.filter(v => v.coverage === 'in_scope').map(v => v.id)).toEqual(['bfsi', 'hls', 'public_sector', 'tem']);
    const by = (v: string) => TAXONOMY.sectors.filter(s => s.vertical === v).map(s => s.id);
    expect(by('bfsi')).toEqual(['banking', 'capital_markets', 'insurance', 'payments_fintech']);
    expect(by('hls')).toEqual(['healthcare_provider', 'life_sciences']);
    expect(by('public_sector')).toEqual(['public_administration', 'education_research']);
    expect(by('tem')).toEqual(['telecom', 'energy', 'water_waste', 'manufacturing', 'chemicals', 'food_agri', 'natural_resources', 'space']);
    expect(by('other')).toEqual([]);
  });

  it('IDs are unique and every sector names a vertical in the file', () => {
    const verticals = new Set(TAXONOMY.verticals.map(v => v.id));
    expect(verticals.size).toBe(TAXONOMY.verticals.length);
    expect(new Set(TAXONOMY.sectors.map(s => s.id)).size).toBe(TAXONOMY.sectors.length);
    for (const s of TAXONOMY.sectors) expect(verticals.has(s.vertical), s.id).toBe(true);
  });
});

/* --------------------------------- Crosswalk --------------------------------- */

describe('Industry Posture crosswalk (DESIGN 5.3, 6.2 crosswalk sync)', () => {
  it('targets the taxonomy version in sector-taxonomy.json', () => expect(CROSSWALK.taxonomyVersion).toBe(TAXONOMY.taxonomyVersion));

  for (const v of Object.keys(SOURCE) as VocabularyId[]) {
    it(`${v}: every option the source accepts maps exactly once, and no row names an option the source lacks`, () => {
      const ids = rowsOf(v).map(r => r.sourceOptionId);
      expect(new Set(ids).size, 'duplicate rows').toBe(ids.length);
      expect([...ids].sort()).toEqual([...SOURCE[v]].sort());
      expect(CROSSWALK.vocabularies.find(x => x.id === v)!.optionCount).toBe(SOURCE[v].length);
      expect(rowsOf(v).filter(r => r.status === 'proposed')).toEqual([]);
    });
  }

  it('the source labels are the accelerators\' own labels', () => {
    const a3 = new Map<string, string>(QUESTIONS.find(q => q.id === 'A3').options.map((o: any) => [o.value, o.label]));
    for (const r of rowsOf('sovereign_iq_a3')) expect(r.sourceLabel, r.sourceOptionId).toBe(a3.get(r.sourceOptionId));
    const core = new Map<string, string>(findById(costIqQuestions, 'CORE-02').options.map((o: any) => [o.id, o.label]));
    for (const r of rowsOf('cost_iq_core02')) expect(r.sourceLabel, r.sourceOptionId).toBe(core.get(r.sourceOptionId));
    for (const r of rowsOf('cloud_iq_sector')) expect(r.sourceLabel).toBe(r.sourceOptionId);
    const fin = finopsPublicSchema().enums as any;
    const finLabels = new Map<string, string>([...fin.sectors, ...fin.retiredSectors].map((o: any) => [o.value, o.label]));
    for (const r of rowsOf('finops_iq_sc07')) expect(r.sourceLabel, r.sourceOptionId).toBe(finLabels.get(r.sourceOptionId));
  });

  it('every row names a vertical and sectors in the taxonomy, and its precision fits its target', () => {
    const verticals = new Set(TAXONOMY.verticals.map(v => v.id));
    const sectors = new Map(TAXONOMY.sectors.map(s => [s.id, s]));
    for (const r of CROSSWALK.rows) {
      const at = `${r.vocabulary}/${r.sourceOptionId}`;
      expect(verticals.has(r.target.vertical), at).toBe(true);
      if (r.target.sector) expect(sectors.get(r.target.sector)?.vertical, at).toBe(r.target.vertical);
      for (const c of r.candidates ?? []) expect(sectors.has(c), `${at} candidate ${c}`).toBe(true);
      if (r.precision === 'exact' || r.precision === 'source_narrower') expect(r.target.sector, at).not.toBeNull();
      if (r.precision === 'source_broader') expect([r.target.sector, (r.candidates ?? []).length > 1], at).toEqual([null, true]);
      if (r.precision === 'none') expect([r.target.vertical, r.target.sector], at).toEqual(['other', null]);
    }
  });

  it('every sector of an in-scope vertical is reached by at least one row', () => {
    const reached = new Set(CROSSWALK.rows.flatMap(r => [r.target.sector, ...(r.candidates ?? [])]));
    const inScope = new Set(TAXONOMY.verticals.filter(v => v.coverage === 'in_scope').map(v => v.id));
    for (const s of TAXONOMY.sectors.filter(s => inScope.has(s.vertical))) expect(reached.has(s.id), s.id).toBe(true);
  });

  it('regulatoryUse equals the rules, predicates and triggers that read each A3 value today', () => {
    const use = regulatoryUse();
    for (const r of rowsOf('sovereign_iq_a3')) expect(r.regulatoryUse ?? [], r.sourceOptionId).toEqual(use[r.sourceOptionId] ?? []);
    for (const v of ['finops_iq_sc07', 'cost_iq_core02', 'cloud_iq_sector'] as VocabularyId[]) for (const r of rowsOf(v)) expect(r.regulatoryUse ?? []).toEqual([]);
    // Every value a rule reads is an A3 option.
    for (const v of Object.keys(use)) expect(SOURCE.sovereign_iq_a3, v).toContain(v);
  });

  it('resolveSector maps each vocabulary\'s answer to the shared vertical and sector', () => {
    expect(resolveSector('sovereign_iq_a3', 'telecom')).toMatchObject({ vertical: { id: 'tem' }, sector: { id: 'telecom' }, precision: 'exact', prefills: true });
    expect(resolveSector('sovereign_iq_a3', 'digital_infrastructure')).toMatchObject({ vertical: { id: 'technology_media' }, sector: { id: 'digital_infrastructure_cloud' } });
    expect(resolveSector('sovereign_iq_a3', 'health')).toMatchObject({ vertical: { id: 'hls' }, sector: null, precision: 'source_broader', prefills: false });
    expect(resolveSector('sovereign_iq_a3', 'health')!.candidates.map(s => s.id)).toEqual(['healthcare_provider', 'life_sciences']);
    expect(resolveSector('finops_iq_sc07', 'telecom')).toMatchObject({ vertical: { id: 'tem' }, sector: { id: 'telecom' }, status: 'current' });
    expect(resolveSector('finops_iq_sc07', 'media_entertainment')).toMatchObject({ vertical: { id: 'technology_media' }, sector: { id: 'media_entertainment' } });
    expect(resolveSector('finops_iq_sc07', 'telecom_media')).toMatchObject({ status: 'retired', precision: 'partial', sector: { id: 'telecom' } });
    expect(resolveSector('cost_iq_core02', 'TELECOM')).toMatchObject({ sector: { id: 'telecom' } });
    expect(resolveSector('cloud_iq_sector', 'BFSI (Banking & Financial Services)')).toMatchObject({ vertical: { id: 'bfsi' }, sector: null });
    expect(resolveSector('sovereign_iq_a3', 'unknown')).toMatchObject({ vertical: { id: 'other' }, sector: null, precision: 'none' });
    expect(resolveSector('sovereign_iq_a3', 'mining')).toBeNull();
    // Every row resolves.
    for (const r of CROSSWALK.rows) expect(resolveSector(r.vocabulary, r.sourceOptionId), r.sourceOptionId).not.toBeNull();
  });
});

/* ---------------------------- FinOps IQ VQ-2 (SC-07) ---------------------------- */

describe('FinOps IQ SC-07 telecom split (VQ-2)', () => {
  it('offers telecom and media_entertainment, not telecom_media, and still accepts telecom_media', () => {
    expect(OFFERED_SECTORS).toEqual(expect.arrayContaining(['telecom', 'media_entertainment']));
    expect(OFFERED_SECTORS).not.toContain('telecom_media');
    expect(RETIRED_SECTORS).toEqual(['telecom_media']);
    expect(SECTORS).toContain('telecom_media');
    const enums = finopsPublicSchema().enums as any;
    expect(enums.sectors.map((o: any) => o.value)).toEqual(OFFERED_SECTORS);
    expect(enums.retiredSectors).toEqual([{ value: 'telecom_media', label: 'Telecoms and media' }]);
  });
});

/* ------------------------------ Schemas (DESIGN 6.2) ------------------------------ */

describe('Industry Posture data files against their schemas', () => {
  const Ajv2020 = require('ajv/dist/2020').default;
  const ajv = new Ajv2020({ allErrors: true, strict: false, logger: false });
  for (const f of ['sector-taxonomy', 'crosswalk', 'regulation-index', 'profiles']) ajv.addSchema(read(join(PKG, `schemas/${f}.schema.json`)));
  const check = (id: string, data: unknown) => {
    const v = ajv.getSchema(`urn:ltm:industry-posture:${id}`)!;
    expect(v(data), JSON.stringify(v.errors?.slice(0, 3))).toBe(true);
  };
  it('sector-taxonomy.json', () => check('sector-taxonomy', read(join(PKG, 'sector-taxonomy.json'))));
  it('crosswalk.json', () => check('crosswalk', read(join(PKG, 'crosswalk.json'))));
  it('profiles.json', () => check('profiles', read(join(PKG, 'profiles.json'))));
  it('the generated index and the committed golden', () => {
    check('regulation-index', JSON.parse(serialiseIndex(buildRegulationIndex())));
    if (existsSync(GOLDEN)) check('regulation-index', read(GOLDEN));
  });
  it('the schemas reject a broken file (the checker is live)', () => {
    const v = ajv.getSchema('urn:ltm:industry-posture:crosswalk')!;
    expect(v({ ...CROSSWALK, rows: [{ ...CROSSWALK.rows[0], precision: 'roughly' }] })).toBe(false);
  });
});

/* ------------------------------- Regulation index ------------------------------- */

const INDEX: RegulationIndex = buildRegulationIndex();
const grade = (profile: string, j: Jurisdiction, regime: string, tier: 'typical' | 'sectorOnly' = 'typical', registry = 'sovereign_iq') =>
  INDEX.entries.find(e => e.profile === profile && e.jurisdiction === j && e.regime === regime && e.registry === registry)?.[tier].grade ?? 'not_applicable';

describe('Industry Posture regulation index: drift (DESIGN 6.2)', () => {
  it('matches the committed golden (UPDATE_GOLDEN=1 to accept a reviewed change)', () => {
    const text = serialiseIndex(INDEX);
    if (process.env.UPDATE_GOLDEN) writeFileSync(GOLDEN, text);
    expect(text).toBe(readFileSync(GOLDEN, 'utf8'));
  });

  it('is computed from the engine, not typed: every entry\'s grades are what Sovereign IQ gives for its profile', () => {
    const p = PROFILES.profiles.find(x => x.id === 'bfsi.bank')!;
    for (const [tier, key] of [['typical', 'typical'], ['sector', 'sectorOnly']] as const) {
      const parsed = parseSovereignIqV4Input({ mode: 'workshop', assessmentDate: PROFILES.assessmentDate, answers: profileAnswers(p, 'uk', tier) });
      expect(parsed.ok).toBe(true);
      const r = evaluateSovereignIqV4((parsed as any).input);
      for (const e of INDEX.entries.filter(e => e.profile === 'bfsi.bank' && e.jurisdiction === 'uk' && e.registry === 'sovereign_iq')) {
        expect(e[key].grade, e.regime).toBe(r.regimes.find(x => x.regime === e.regime)!.grade);
      }
    }
  });

  it('records the versions it was built from', () => {
    expect(INDEX.generatedFrom).toMatchObject({ sovereignRegistry: '1.2.0', sovereignQuestionSet: '4.4.0', profiles: PROFILES.profilesVersion, taxonomy: TAXONOMY.taxonomyVersion, crosswalk: CROSSWALK.crosswalkVersion });
  });

  it('sector-driven means a tier grades above the neutral baseline', () => {
    const rank = { not_applicable: 0, advisory: 1, likely_confirm: 2, applies: 3 };
    for (const e of INDEX.entries) expect(e.sectorDriven).toBe(Math.max(rank[e.typical.grade], rank[e.sectorOnly.grade]) > rank[e.baseline]);
    // GDPR is horizontal: every EU profile gets it, and so does the baseline.
    for (const e of INDEX.entries.filter(e => e.regime === 'EU_GDPR')) expect(e.sectorDriven).toBe(false);
  });
});

describe('Industry Posture regulation index: coverage and dead sector rules (DESIGN 6.2)', () => {
  it('every A3 sector value (other than other and unknown) and every in-scope shared sector has a profile', () => {
    const a3 = new Set(PROFILES.profiles.map(p => p.sovereignSector));
    for (const v of SOURCE.sovereign_iq_a3.filter(v => v !== 'other' && v !== 'unknown')) expect(a3.has(v), v).toBe(true);
    const sectors = new Set(PROFILES.profiles.map(p => p.sector));
    const inScope = new Set(TAXONOMY.verticals.filter(v => v.coverage === 'in_scope').map(v => v.id));
    for (const s of TAXONOMY.sectors.filter(s => inScope.has(s.vertical))) expect(sectors.has(s.id), s.id).toBe(true);
  });

  it('every profile is consistent with the taxonomy and the crosswalk', () => {
    const sector = new Map(TAXONOMY.sectors.map(s => [s.id, s]));
    expect(new Set(PROFILES.profiles.map(p => p.id)).size).toBe(PROFILES.profiles.length);
    for (const p of PROFILES.profiles) {
      expect(sector.has(p.sector), p.id).toBe(true);
      // An operator profile sits in its sector's vertical; a supplier profile informs another vertical.
      if ((p.role ?? 'operator') === 'operator') expect(sector.get(p.sector)!.vertical, p.id).toBe(p.vertical);
      else expect(sector.get(p.sector)!.vertical, p.id).not.toBe(p.vertical);
      // The A3 answer is one the crosswalk maps to the profile's sector (or, with no A3 option, other).
      const row = resolveSector('sovereign_iq_a3', p.sovereignSector)!;
      expect([row.sector?.id, ...row.candidates.map(c => c.id)].includes(p.sector) || p.sovereignSector === 'other', p.id).toBe(true);
      for (const [j, t] of Object.entries(p.typicalEntity)) expect(t!.reason, `${p.id} ${j}`).toBeTruthy();
    }
  });

  // Rules that read a sector but also need a footprint no profile has (every profile is large and has an entity in the
  // jurisdiction): they are reached by profile sectors, just not fired.
  const FOOTPRINT_ONLY: Record<string, string> = {
    'EU_NIS2.1': 'needs no EU establishment (a provider serving the EU from outside)',
    'EU_NIS2.9': 'needs an uncertain EU size class',
    'EU_NIS2.10': 'needs a small or micro enterprise (grade not applicable)',
    'EU_NIS2.12': 'needs a small or micro telecoms operator with B2 unanswered',
    'EU_NIS2.13': 'needs a small or micro digital infrastructure provider with B2 unanswered',
    'EU_NIS2.14': 'needs a telecoms provider with no EU establishment serving EU customers'
  };

  it('every rule and predicate that reads org.sector is reached by a profile, and every graded one fires for some profile', () => {
    const a3 = new Set(PROFILES.profiles.map(p => p.sovereignSector));
    const fired = new Set(INDEX.entries.flatMap(e => [e.typical.rule, e.sectorOnly.rule]));
    const rules = sectorRules();
    expect(rules.length).toBeGreaterThan(20);
    for (const r of rules) {
      expect(r.values.some(v => a3.has(v)), `${r.id} reads ${r.values.join(', ')}`).toBe(true);
      const id = r.id.split(':')[1];
      if (r.id.startsWith('predicate:') || id in FOOTPRINT_ONLY) continue;
      expect(fired.has(id), r.id).toBe(true);
    }
    for (const id of Object.keys(FOOTPRINT_ONLY)) expect(rules.some(r => r.id === `sovereign:${id}`), id).toBe(true);
  });

  const operator = (id: string) => (PROFILES.profiles.find(p => p.id === id)!.role ?? 'operator') === 'operator';

  it('lists exactly the 16 in-scope vertical and jurisdiction pairs where no operator profile has a sector-driven regime (review proposal 1)', () => {
    for (const { vertical, jurisdiction } of INDEX.notCovered) {
      expect(regimesFor(INDEX, vertical, jurisdiction, { sectorDrivenOnly: true }).filter(e => operator(e.profile)), `${vertical} ${jurisdiction}`).toEqual([]);
    }
    const key = (x: { vertical: string; jurisdiction: string }) => `${x.vertical}:${x.jurisdiction}`;
    expect(INDEX.notCovered.map(key).sort()).toEqual([
      'bfsi:jp',
      'hls:hk', 'hls:in', 'hls:jp', 'hls:sg',
      'public_sector:au', 'public_sector:hk', 'public_sector:in', 'public_sector:jp', 'public_sector:sg', 'public_sector:uk', 'public_sector:us',
      'tem:hk', 'tem:in', 'tem:jp', 'tem:us'
    ]);
  });

  it('supplier rows never create coverage (review proposal 10)', () => {
    const suppliers = PROFILES.profiles.filter(p => p.role === 'supplier').map(p => p.id);
    expect(suppliers).toEqual(['ps.supplier']);
    // The supplier's own sector-driven pairs are all in notCovered unless an operator covers them too.
    for (const e of INDEX.entries.filter(e => suppliers.includes(e.profile) && e.sectorDriven)) {
      const byOperator = INDEX.entries.some(x => operator(x.profile) && x.vertical === e.vertical && x.jurisdiction === e.jurisdiction && x.sectorDriven);
      expect(INDEX.notCovered.some(n => n.vertical === e.vertical && n.jurisdiction === e.jurisdiction), `${e.vertical} ${e.jurisdiction}`).toBe(!byOperator);
    }
    // Designation-only regimes (UK CTP, DORA CTPP) are never applies for an in-scope operator profile's typical tier.
    for (const e of INDEX.entries.filter(e => operator(e.profile) && ['UK_CTP'].includes(e.regime))) expect(e.typical.grade, e.profile).not.toBe('applies');
    for (const p of PROFILES.profiles) for (const t of Object.values(p.typicalEntity)) expect(t!.flags ?? [], p.id).not.toContain('dora_ctpp_designated');
  });

  it('every entry\'s claims are the claims of the rules it shows', () => {
    const resRule = new Map<string, any>((resilience as any).regimes.flatMap((g: any) => (g.applicability.rules ?? []).map((r: any) => [r.id, r])));
    const sovRule = new Map<string, any>(REGIMES.flatMap((g: any) => g.applicability.rules.map((r: any) => [r.id, r])));
    for (const e of INDEX.entries) for (const t of [e.typical, e.sectorOnly]) {
      if (t.grade === 'not_applicable' || !t.rule) continue;
      const rule = sovRule.get(t.rule) ?? resRule.get(t.rule);
      expect(rule, t.rule).toBeTruthy();
      for (const c of rule.claims ?? []) expect(e.claims, `${e.profile} ${e.regime}`).toContain(c);
    }
  });
});

/* --------------------------- Expected membership per vertical --------------------------- */

describe('Industry Posture regulation index: expected membership', () => {
  it('BFSI: a UK bank gets UK operational resilience and PRA SS2/21, from its licence and from sector alone (R5)', () => {
    for (const tier of ['typical', 'sectorOnly'] as const) {
      expect(grade('bfsi.bank', 'uk', 'UK_OPRES', tier)).not.toBe('not_applicable');
      expect(grade('bfsi.bank', 'uk', 'UK_PRA_SS2_21', tier)).not.toBe('not_applicable');
      expect(grade('bfsi.insurer', 'uk', 'UK_PRA_SS2_21', tier)).not.toBe('not_applicable');
    }
    expect(grade('bfsi.bank', 'uk', 'UK_PRA_SS2_21', 'sectorOnly')).toBe('likely_confirm');
    expect(grade('bfsi.bank', 'uk', 'UK_OPRES', 'typical', 'resilience_iq')).toBe('applies');
  });

  it('BFSI: an EU bank gets DORA, and NIS2 only as advisory when it is a licensed credit institution (R8)', () => {
    expect(grade('bfsi.bank', 'eu', 'EU_DORA')).toBe('applies');
    expect(grade('bfsi.bank', 'eu', 'EU_NIS2')).toBe('advisory');
    expect(grade('bfsi.bank', 'eu', 'EU_NIS2', 'sectorOnly')).toBe('applies');
  });

  it('BFSI: a Hong Kong bank gets HKMA from sector alone (R4); a US federally supervised bank gets FFIEC BCM (R14)', () => {
    expect(grade('bfsi.bank', 'hk', 'HK_HKMA', 'sectorOnly')).toBe('likely_confirm');
    // V1 review H1: a stated HKMA authorisation applies; it used to be advisory, below the sector-only grade.
    expect(grade('bfsi.bank', 'hk', 'HK_HKMA')).toBe('applies');
    expect(grade('bfsi.bank', 'us', 'US_FFIEC_BCM', 'typical', 'resilience_iq')).toBe('applies');
    expect(grade('bfsi.bank', 'us', 'US_FFIEC_BCM', 'sectorOnly', 'resilience_iq')).toBe('likely_confirm');
    expect(QUESTIONS.find(q => q.id === 'B1').options.map((o: any) => o.value)).toContain('us_federal_banking_supervised');
  });

  it('BFSI: an insurer is not an NIS2 entity (R9)', () => expect(grade('bfsi.insurer', 'eu', 'EU_NIS2')).toBe('not_applicable'));

  it('Healthcare: a US provider gets HIPAA; an EU provider gets NIS2', () => {
    expect(grade('hls.provider', 'us', 'US_HIPAA')).toBe('applies');
    expect(grade('hls.provider', 'eu', 'EU_NIS2')).toBe('applies');
  });

  it('Public sector: an EU public body gets SEAL, SecNumCloud and C5 advisory, from sector alone too (R3)', () => {
    for (const regime of ['EU_CSF_SEAL', 'FR_SECNUMCLOUD', 'DE_C5']) for (const tier of ['typical', 'sectorOnly'] as const) {
      expect(grade('ps.body', 'eu', regime, tier), `${regime} ${tier}`).toBe('advisory');
    }
    expect(grade('ps.body', 'eu', 'EU_NIS2')).toBe('likely_confirm');
  });

  it('Telecom: an EU telecoms operator gets NIS2; a UK one does not get UK NIS (R1); an Australian one gets SOCI', () => {
    expect(grade('tem.telecom', 'eu', 'EU_NIS2')).toBe('applies');
    expect(grade('tem.telecom', 'eu', 'EU_NIS2', 'sectorOnly')).toBe('applies');
    for (const tier of ['typical', 'sectorOnly'] as const) expect(grade('tem.telecom', 'uk', 'UK_NIS', tier)).toBe('not_applicable');
    expect(grade('tem.telecom', 'au', 'AU_SOCI')).toBe('applies');
    expect(grade('tem.telecom', 'au', 'AU_SOCI', 'sectorOnly')).toBe('likely_confirm');
    // The cloud and DNS providers that keep A3 digital_infrastructure still see UK NIS.
    expect(grade('tech.digital_infra', 'uk', 'UK_NIS', 'sectorOnly')).toBe('likely_confirm');
  });

  it('Telecom: B3 is asked of an Australian, UK or Singapore telecoms operator (R1 trigger)', () => {
    const p = PROFILES.profiles.find(x => x.id === 'tem.telecom')!;
    for (const j of ['uk', 'au', 'sg'] as const) {
      const r = evaluateSovereignIqV4({ mode: 'workshop', assessmentDate: PROFILES.assessmentDate, answers: profileAnswers(p, j, 'sector') } as any);
      expect(r.asked, j).toContain('B3');
    }
  });

  it('Energy and water: UK NIS applies to designated operators; manufacturing: CRA is likely, confirm (R7)', () => {
    expect(grade('tem.energy', 'uk', 'UK_NIS')).toBe('applies');
    expect(grade('tem.water', 'uk', 'UK_NIS')).toBe('applies');
    expect(grade('tem.manufacturing', 'eu', 'EU_CRA')).toBe('likely_confirm');
    // Medical devices and IVDs are outside the CRA (Art. 2(2)): the life-sciences profile holds no CRA flag (industry H1).
    expect(grade('hls.lifesci', 'eu', 'EU_CRA')).toBe('not_applicable');
  });

  it('a supplier to government in the US sees FedRAMP (Japan\'s empty pairs are asserted in the exact notCovered list)', () => {
    expect(grade('ps.supplier', 'us', 'US_FEDRAMP')).toBe('advisory');
  });

  const entry = (profile: string, j: Jurisdiction, regime: string, registry = 'sovereign_iq') =>
    INDEX.entries.find(e => e.profile === profile && e.jurisdiction === j && e.regime === regime && e.registry === registry);
  const sectorDrivenSet = (profile: string, j: Jurisdiction) =>
    INDEX.entries.filter(e => e.profile === profile && e.jurisdiction === j && e.sectorDriven).map(e => (e.registry === 'resilience_iq' ? 'res:' : '') + e.regime).sort();

  it('exact sector-driven set for the bank, per jurisdiction (review proposal 2)', () => {
    const want: Partial<Record<Jurisdiction, string[]>> = {
      eu: ['EU_DORA', 'EU_NIS2', 'res:EU_DORA'],
      uk: ['UK_CTP', 'UK_OPRES', 'UK_PRA_SS2_21', 'res:UK_OPRES'],
      us: ['US_GLBA', 'US_NYDFS_500', 'US_SEC_CYBER', 'res:US_FFIEC_BCM', 'res:US_NYDFS_500'],
      sg: ['SG_MAS_TRM', 'res:SG_MAS_BCM', 'res:SG_MAS_TRM'],
      au: ['AU_APRA_CPS230', 'AU_APRA_CPS234', 'AU_SOCI', 'res:AU_APRA_CPS230'],
      in: ['IN_RBI_PAYMENT'],
      hk: ['HK_HKMA'],
      jp: []
    };
    for (const [j, set] of Object.entries(want)) expect(sectorDrivenSet('bfsi.bank', j as Jurisdiction), j).toEqual([...set!].sort());
  });

  it('DORA applies across EU BFSI; NIS2 is advisory for the bank and market infrastructure, not applicable for insurers and payments (review proposal 3)', () => {
    for (const p of ['bfsi.bank', 'bfsi.insurer', 'bfsi.market_infra', 'bfsi.payments']) {
      expect(grade(p, 'eu', 'EU_DORA'), p).toBe('applies');
      expect(grade(p, 'eu', 'EU_DORA', 'typical', 'resilience_iq'), p).toBe('applies');
    }
    for (const p of ['bfsi.bank', 'bfsi.market_infra']) expect(entry(p, 'eu', 'EU_NIS2')!.typical, p).toEqual({ grade: 'advisory', rule: 'EU_NIS2.7' });
    for (const p of ['bfsi.insurer', 'bfsi.payments']) expect(grade(p, 'eu', 'EU_NIS2'), p).toBe('not_applicable');
  });

  it('telecom NIS2 path by rule ID; a UK telecoms operator never gets UK NIS, the UK Bill or EU_NIS2.1 (review proposal 4)', () => {
    expect(entry('tem.telecom', 'eu', 'EU_NIS2')!.typical.rule).toBe('EU_NIS2.5');
    expect(entry('tem.telecom', 'eu', 'EU_NIS2')!.sectorOnly.rule).toBe('EU_NIS2.8');
    for (const r of ['UK_NIS', 'UK_CSR_BILL']) expect(entry('tem.telecom', 'uk', r), r).toBeUndefined();
    expect(INDEX.entries.filter(e => e.profile === 'tem.telecom').flatMap(e => [e.typical.rule, e.sectorOnly.rule])).not.toContain('EU_NIS2.1');
  });

  it('life sciences: no CRA, and HIPAA only as "confirm" (US_HIPAA.2); a provider gets HIPAA from its flag (review proposal 5)', () => {
    for (const tier of ['typical', 'sectorOnly'] as const) expect(grade('hls.lifesci', 'eu', 'EU_CRA', tier)).toBe('not_applicable');
    expect(entry('hls.lifesci', 'us', 'US_HIPAA')!.typical).toEqual({ grade: 'likely_confirm', rule: 'US_HIPAA.2' });
    expect(entry('hls.provider', 'us', 'US_HIPAA')!.typical.rule).toBe('US_HIPAA.1');
  });

  it('a university is not an NIS2 research organisation (Art. 6(41)); a commercial research organisation is (review proposal 6)', () => {
    expect(grade('ps.university', 'eu', 'EU_NIS2')).toBe('not_applicable');
    expect(grade('ps.university', 'eu', 'EU_NIS2', 'sectorOnly')).toBe('not_applicable');
    expect(entry('ps.research', 'eu', 'EU_NIS2')!.typical).toEqual({ grade: 'applies', rule: 'EU_NIS2.8' });
  });

  it('no jurisdiction leak: every graded regime belongs to the profile\'s jurisdiction, its member states or states, or is provider-driven (review proposal 7)', () => {
    const own = new Map<string, string>(REGIMES.map((g: any) => [g.id, g.jurisdiction]));
    const PROVIDER_DRIVEN = new Set(['US_CLOUD_ACT', 'US_FISA_702']);
    const allowed: Record<string, string[]> = { eu: ['eu', 'de', 'fr'], us: ['us', 'us_ca', 'us_ny'] };
    for (const e of INDEX.entries) {
      if (e.typical.grade === 'not_applicable' && e.sectorOnly.grade === 'not_applicable') continue;
      if (e.registry === 'sovereign_iq' && PROVIDER_DRIVEN.has(e.regime)) continue;
      const j = e.registry === 'sovereign_iq' ? own.get(e.regime)! : e.regime.split('_')[0].toLowerCase();
      expect(allowed[e.jurisdiction] ?? [e.jurisdiction], `${e.profile} ${e.jurisdiction} ${e.regime}`).toContain(j);
    }
  });

  it('horizontal regimes are never sector-driven (review proposal 8)', () => {
    const HORIZONTAL = ['EU_GDPR', 'UK_GDPR', 'EU_AI_ACT', 'US_CCPA', 'SG_PDPA', 'AU_PRIVACY', 'IN_DPDP', 'IN_CERT_IN', 'HK_PDPO', 'JP_APPI', 'US_CLOUD_ACT', 'US_FISA_702'];
    for (const e of INDEX.entries.filter(e => e.registry === 'sovereign_iq' && HORIZONTAL.includes(e.regime))) expect(e.sectorDriven, `${e.profile} ${e.jurisdiction} ${e.regime}`).toBe(false);
    // Not yet true: US_CCPA and SG_PDPA still grade a public body (industry review H5; a V2 registry item: no claim in the
    // register yet states the CCPA government exclusion or PDPA s.4(1)(c)).
    expect(grade('ps.body', 'us', 'US_CCPA')).not.toBe('not_applicable');
  });

  it('Singapore CII: the Cybersecurity Act applies to designated energy, telecoms and water operators, and to no profile outside SG (review proposal 9)', () => {
    for (const p of ['tem.energy', 'tem.telecom', 'tem.water']) expect(grade(p, 'sg', 'SG_CYBERSECURITY_ACT'), p).toBe('applies');
    expect(INDEX.entries.filter(e => e.regime === 'SG_CYBERSECURITY_ACT' && e.jurisdiction !== 'sg')).toEqual([]);
    // After industry review M6 (V2), sector-only would read likely_confirm for hls.provider and ps.body in SG.
    expect(grade('hls.provider', 'sg', 'SG_CYBERSECURITY_ACT', 'sectorOnly')).toBe('not_applicable');
  });

  it('an Indian bank shows RBI payment-data storage as a payment-system participant (industry H6); a licensed IRDAI insurer is likely, confirm (H7)', () => {
    expect(entry('bfsi.bank', 'in', 'IN_RBI_PAYMENT')!.typical.grade).toBe('applies');
    expect(grade('bfsi.insurer', 'in', 'IN_SEBI_IRDAI')).toBe('likely_confirm');
  });
});
