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
    'EU_NIS2.10': 'needs a small or micro enterprise (grade not applicable)'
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

  it('lists the in-scope vertical and jurisdiction pairs with no sector-driven regime as not covered', () => {
    for (const { vertical, jurisdiction } of INDEX.notCovered) expect(regimesFor(INDEX, vertical, jurisdiction, { sectorDrivenOnly: true })).toEqual([]);
    expect(INDEX.notCovered).toContainEqual({ vertical: 'bfsi', jurisdiction: 'jp' });
    expect(INDEX.notCovered).not.toContainEqual({ vertical: 'bfsi', jurisdiction: 'hk' });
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
    expect(grade('bfsi.bank', 'hk', 'HK_HKMA')).toBe('advisory');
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
    expect(grade('hls.lifesci', 'eu', 'EU_CRA')).toBe('likely_confirm');
  });

  it('a supplier to government in the US sees FedRAMP; Japan has no sector-driven regime in any vertical', () => {
    expect(grade('ps.supplier', 'us', 'US_FEDRAMP')).toBe('advisory');
    expect(INDEX.entries.filter(e => e.jurisdiction === 'jp' && e.sectorDriven)).toEqual([]);
  });
});
