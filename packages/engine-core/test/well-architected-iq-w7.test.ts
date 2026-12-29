/**
 * Well-Architected IQ W7: the remaining industry overlays (docs/well-architected-iq/W7-DESIGN.md, decisions U1-U14 taken
 * under W-D20, 29 Dec 2026). W7b: the healthcare overlay against its checks; scores identical with and without it (U4);
 * which regimes each set-up brings into scope; pending regimes never raise; the contract and the client view.
 */
import { describe, it, expect } from 'vitest';
import {
  catalogue, evaluateWellArchitectedIq, parseWellArchitectedIqInput, questionPlan, clientView, pageSchema, targetOf,
  REGIONS, WAIQ_OFFERINGS, WAIQ_PLAYBOOK, type WaiqInput, type WaiqSetup, type WaiqResult
} from '../src/accelerators/well-architected-iq';
import { HEALTHCARE, MANUFACTURING, OVERLAYS, SHARED_SECTIONS, withShared, validateOverlay, resolveOverlay, overlayControlIds, VERDICT_WORDS } from '../src/accelerators/well-architected-iq/overlay';
import { SCENARIOS, build } from './fixtures/well-architected-iq-scenarios';

const DATE = '2026-12-29';
const base = (extra: Partial<WaiqSetup> & Record<string, unknown>): WaiqSetup => ({ mode: 'workshop', scope: 'estate', clouds: ['aws'], aiUse: 'production', ...extra } as WaiqSetup);
const run = (i: WaiqInput) => evaluateWellArchitectedIq({ ...i, assessedOn: DATE });
const ctx = () => ({
  controls: new Map(catalogue.controls.map(c => [c.id, { pillar: c.pillar }])), baseTarget: targetOf,
  pillars: catalogue.pillars.map(p => p.id), offerings: new Map(WAIQ_OFFERINGS.offerings.map(o => [o.id, o.type])), regions: REGIONS
});
const regimes = (s: WaiqSetup) => resolveOverlay(s)!.regimes.map(g => `${g.regime}:${g.basis}`);

describe('W7b healthcare overlay', () => {
  it('passes every overlay check against the catalogue, the shared registry, the claims register and the offerings', () => {
    expect(validateOverlay(HEALTHCARE, ctx())).toEqual([]);
    expect(OVERLAYS.map(o => o.industry)).toEqual(['bfsi', 'healthcare', 'manufacturing']);
  });

  it('brings regimes into scope from its own set-up answers (U6)', () => {
    expect(regimes(base({ industry: 'healthcare', regions: ['us'], healthcare: { entityTypes: ['provider'], hipaaRole: 'covered' } })))
      .toEqual(['US_HIPAA:answered', 'US_HIPAA_SR_PROPOSED:answered']);
    expect(regimes(base({ industry: 'healthcare', regions: ['us'], healthcare: { hipaaRole: 'neither' } }))).toEqual([]);
    expect(regimes(base({ industry: 'healthcare', regions: ['us'] }))).toEqual(['US_HIPAA:assumed', 'US_HIPAA_SR_PROPOSED:assumed']);
    expect(regimes(base({ industry: 'healthcare', regions: ['eu'], healthcare: { entityTypes: ['provider'], nis2Size: 'mediumLarge' } })))
      .toEqual(['EU_GDPR:answered', 'EU_NIS2:answered', 'EU_EHDS:answered']);
    expect(regimes(base({ industry: 'healthcare', regions: ['eu'], healthcare: { entityTypes: ['payer'], nis2Size: 'mediumLarge' } }))).toEqual(['EU_GDPR:answered', 'EU_EHDS:answered']);
    expect(regimes(base({ industry: 'healthcare', regions: ['eu'], healthcare: { entityTypes: ['provider'], nis2Size: 'small' } }))).toEqual(['EU_GDPR:answered', 'EU_EHDS:answered']);
    expect(regimes(base({ industry: 'healthcare', regions: ['uk'], healthcare: { nhsData: 'yes' } }))).toEqual(['UK_GDPR:answered', 'UK_DSPT:answered']);
    expect(regimes(base({ industry: 'healthcare', regions: ['uk'], healthcare: { nhsData: 'no' } }))).toEqual(['UK_GDPR:answered']);
    expect(regimes(base({ industry: 'healthcare', regions: ['sa'], healthcare: { ncaScope: 'yes' } }))).toEqual(['SA_NCA_ECC:answered', 'SA_NCA_CCC:answered']);
    // The UAE and Qatar are recorded and listed as not assessed (U11).
    const ae = resolveOverlay(base({ industry: 'healthcare', regions: ['ae', 'qa'] }))!;
    expect(ae.applied).toBe(false);
    expect(ae.notAssessed.map(n => n.market)).toEqual(['ae', 'qa']);
  });

  it('never raises severity from a pending regime or the DSPT, and maps Addressable HIPAA specifications as partial (U5)', () => {
    for (const m of HEALTHCARE.mappings) {
      const r = HEALTHCARE.regimes.find(x => x.regime === m.regime)!;
      if (r.pending || !r.binding) expect(m.raises ?? false, `${m.control} ${m.regime}`).toBe(false);
      if (/Addressable/.test(m.helps)) expect(m.fit, `${m.control} ${m.clause}`).toBe('partial');
      expect(VERDICT_WORDS.test(m.helps)).toBe(false);
    }
    expect(HEALTHCARE.targets).toEqual([]);
  });

  it('keeps every score identical with and without the overlay (U4)', () => {
    const answers = SCENARIOS[Object.keys(SCENARIOS)[0]].answers;
    for (const regions of [['us'], ['eu'], ['uk'], ['us', 'eu', 'uk', 'sa']] as const) {
      const setup = base({ industry: 'healthcare', regions: [...regions], healthcare: { entityTypes: ['provider'], hipaaRole: 'covered', nis2Size: 'mediumLarge', nhsData: 'yes', ncaScope: 'yes' } });
      const plan = questionPlan(setup).questions.map(q => q.id);
      const hc = Object.fromEntries(plan.filter(q => q.startsWith('HC-')).map(q => [q, { value: 'o1' }]));
      const withOv = run({ setup, answers: { ...answers, ...hc } } as WaiqInput);
      const plain = run({ setup: base({ regions: [...regions] }), answers } as WaiqInput);
      const s = (r: WaiqResult) => ({ overall: r.overall.score, pillars: r.pillars.map(p => [p.id, p.score, p.confidence?.value ?? null]) });
      expect(s(withOv), regions.join()).toEqual(s(plain));
      expect(withOv.overlay).toMatchObject({ id: 'healthcare', applied: true });
      expect(withOv.findings.some(f => f.control.startsWith('HC-'))).toBe(true);
    }
  });

  it('asks the healthcare controls only for the industry, and the contract checks its answers', () => {
    const plan = (s: WaiqSetup) => questionPlan(s).questions.map(q => q.id).filter(id => id.startsWith('HC-'));
    expect(plan(base({ industry: 'healthcare', regions: ['us'] }))).toEqual(['HC-01-Q1', 'HC-02-Q1', 'HC-03-Q1', 'HC-04-Q1']);
    expect(plan(base({ mode: 'executive', industry: 'healthcare', regions: ['us'] }))).toEqual(['HC-01-Q1', 'HC-02-Q1', 'HC-04-Q1']);
    expect(plan(base({ industry: 'healthcare', regions: ['ae'] }))).toEqual([]);
    expect(plan(base({ industry: 'bfsi', regions: ['us'] }))).toEqual([]);
    const errs = (s: unknown) => { const r = parseWellArchitectedIqInput({ setup: s, answers: {}, assessedOn: DATE }); return r.ok ? [] : r.errors; };
    expect(errs(base({ industry: 'bfsi', healthcare: {} }))).toEqual(['setup.healthcare: given only when industry is healthcare']);
    expect(errs(base({ industry: 'healthcare', healthcare: { hipaaRole: 'maybe' } })).join()).toMatch(/setup\.healthcare\.hipaaRole: expected one of/);
    expect(errs(base({ industry: 'healthcare', healthcare: { entityTypes: ['bank'] } })).join()).toMatch(/setup\.healthcare\.entityTypes: expected one or more of/);
    expect(errs(base({ industry: 'healthcare', regions: ['us'], healthcare: { entityTypes: ['provider'], hipaaRole: 'covered' } }))).toEqual([]);
  });

  it('gives the page its questions and a playbook entry for every healthcare control', () => {
    const o = (pageSchema() as any).overlays.find((x: any) => x.industry === 'healthcare');
    expect(o.name).toBe('Healthcare');
    expect(o.assessedRegions).toEqual(['us', 'eu', 'uk', 'sa']);
    expect(o.setup.questions.map((q: any) => [q.id, q.market ?? null])).toEqual([['entityTypes', null], ['hipaaRole', 'us'], ['nis2Size', 'eu'], ['nhsData', 'uk'], ['ncaScope', 'sa']]);
    for (const id of overlayControlIds(HEALTHCARE)) expect(WAIQ_PLAYBOOK.entries.filter(e => e.control === `WAF.${id}`).length, id).toBeGreaterThan(0);
  });

  it('keeps claim ids out of the client view', () => {
    const setup = base({ industry: 'healthcare', regions: ['us'], healthcare: { entityTypes: ['provider'], hipaaRole: 'covered' } });
    const answers = SCENARIOS[Object.keys(SCENARIOS)[0]].answers;
    const c = clientView(run({ setup, answers } as WaiqInput));
    expect(JSON.stringify(c.overlay)).not.toMatch(/"claims"/);
    expect(JSON.stringify(c.findings.map(f => f.regulatory ?? []))).not.toMatch(/"claims"/);
  });
});

describe('W7 shared regional layer (U3)', () => {
  it('holds each section\'s mappings for its own regime only, and applies a section once', () => {
    for (const sec of SHARED_SECTIONS) for (const m of sec.mappings) expect(m.regime, `${sec.id} ${m.control}`).toBe(sec.regime);
    const nis2 = SHARED_SECTIONS.find(x => x.id === 'eu-nis2-measures')!;
    for (const o of [HEALTHCARE, MANUFACTURING]) for (const m of nis2.mappings)
      expect(o.mappings.filter(x => x.control === m.control && x.regime === m.regime && x.clause === m.clause).length, `${o.industry} ${m.control}`).toBe(1);
    // A section listed twice, or repeated by an own mapping, is still applied once; the validator reports the repeat.
    const twice = withShared({ ...HEALTHCARE, mappings: HEALTHCARE.mappings.filter(m => m.regime !== 'EU_NIS2' || m.control === 'HC-03'), includes: ['eu-nis2-measures', 'eu-nis2-measures'] });
    expect(twice.mappings.filter(m => m.regime === 'EU_NIS2').length).toBe(nis2.mappings.length + 1);
    expect(validateOverlay(twice, ctx())).toContain('includes: eu-nis2-measures listed twice');
    expect(validateOverlay({ ...HEALTHCARE, includes: ['nowhere'] }, ctx())).toContain('includes: unknown shared section nowhere');
    expect(validateOverlay({ ...HEALTHCARE, regimes: HEALTHCARE.regimes.filter(r => r.regime !== 'SA_NCA_CCC') }, ctx()))
      .toContain('includes: sa-nca-ccc maps SA_NCA_CCC, which the overlay does not declare');
  });
});

describe('W7c manufacturing overlay', () => {
  it('passes every overlay check', () => {
    expect(validateOverlay(MANUFACTURING, ctx())).toEqual([]);
  });

  it('brings regimes into scope from its own set-up answers (U7)', () => {
    const m = (h: Record<string, string>, regions: WaiqSetup['regions']) => regimes(base({ industry: 'manufacturing', regions, manufacturing: h }));
    expect(m({ digitalProducts: 'yes', nis2Sector: 'yes', nis2Size: 'mediumLarge', otCloud: 'yes' }, ['eu'])).toEqual(['EU_NIS2:answered', 'EU_CRA:answered', 'NIST_SP_800_82:answered']);
    expect(m({ digitalProducts: 'no', nis2Sector: 'no' }, ['eu'])).toEqual(['NIST_SP_800_82:answered']);
    expect(m({}, ['eu'])).toEqual(['EU_NIS2:assumed', 'EU_CRA:assumed', 'NIST_SP_800_82:answered']);
    expect(m({ defenceSupplier: 'yes' }, ['us'])).toEqual(['US_CMMC:answered', 'NIST_SP_800_82:answered']);
    expect(m({ defenceSupplier: 'no' }, ['us'])).toEqual(['NIST_SP_800_82:answered']);
    expect(m({}, ['uk'])).toEqual(['UK_CSR_BILL:answered', 'NIST_SP_800_82:answered']);
    expect(m({ ncaScope: 'yes' }, ['sa'])).toEqual(['NIST_SP_800_82:answered', 'SA_NCA_ECC:answered', 'SA_NCA_CCC:answered', 'SA_NCA_OTCC:answered']);
  });

  it('drops the OT-to-cloud boundary mapping when OT is not connected to the cloud', () => {
    const on = resolveOverlay(base({ industry: 'manufacturing', regions: ['us'], manufacturing: { otCloud: 'yes' } }))!;
    const off = resolveOverlay(base({ industry: 'manufacturing', regions: ['us'], manufacturing: { otCloud: 'no' } }))!;
    expect((on.mappings.get('MFG-01') ?? []).map(m => m.regime)).toEqual(['NIST_SP_800_82']);
    expect(off.mappings.get('MFG-01') ?? []).toEqual([]);
  });

  it('never raises severity from guidance, pending regimes or CRA clauses not yet in force (U5)', () => {
    for (const mp of MANUFACTURING.mappings) {
      const r = MANUFACTURING.regimes.find(x => x.regime === mp.regime)!;
      if (r.pending || !r.binding || mp.binding === false) expect(mp.raises ?? false, `${mp.control} ${mp.regime}`).toBe(false);
      if (/11 December 2027/.test(mp.helps)) expect(mp.binding, `${mp.control} ${mp.clause}`).toBe(false);
      expect(VERDICT_WORDS.test(mp.helps)).toBe(false);
    }
  });

  it('keeps every score identical with and without the overlay (U4), and asks its controls', () => {
    const answers = SCENARIOS[Object.keys(SCENARIOS)[0]].answers;
    const setup = base({ industry: 'manufacturing', regions: ['us', 'eu', 'uk', 'sa'], manufacturing: { otCloud: 'yes', digitalProducts: 'yes', nis2Sector: 'yes', nis2Size: 'mediumLarge', defenceSupplier: 'yes', ncaScope: 'yes' } });
    const plan = questionPlan(setup).questions.map(q => q.id);
    expect(plan.filter(q => q.startsWith('MFG-'))).toEqual(['MFG-01-Q1', 'MFG-02-Q1', 'MFG-03-Q1', 'MFG-04-Q1']);
    const mfg = Object.fromEntries(plan.filter(q => q.startsWith('MFG-')).map(q => [q, { value: 'o1' }]));
    const withOv = run({ setup, answers: { ...answers, ...mfg } } as WaiqInput);
    const plain = run({ setup: base({ regions: ['us', 'eu', 'uk', 'sa'] }), answers } as WaiqInput);
    const s = (r: WaiqResult) => ({ overall: r.overall.score, pillars: r.pillars.map(p => [p.id, p.score, p.confidence?.value ?? null]) });
    expect(s(withOv)).toEqual(s(plain));
    expect(withOv.overlay).toMatchObject({ id: 'manufacturing', applied: true });
    for (const id of overlayControlIds(MANUFACTURING)) expect(WAIQ_PLAYBOOK.entries.filter(e => e.control === `WAF.${id}`).length, id).toBeGreaterThan(0);
  });
});
