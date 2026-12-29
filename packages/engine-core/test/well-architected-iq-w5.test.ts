/**
 * Well-Architected IQ W5b: the BFSI overlay (docs/well-architected-iq/W5-DESIGN.md, decisions T1-T12 accepted 23 Dec 2026).
 * The overlay file against its checks; scores identical with and without it (T2); targets rise only where a clause is
 * cited; overlay controls only when it applies (T7); "not known" applies every regime, marked assumed (T6); the severity
 * rule (T8); no verdict wording (principle 3); the contract, client view and page data.
 * W5c: the compliance view, the executive short version, the backlog column, the draft gate, route and GCC wording.
 */
import { describe, it, expect } from 'vitest';
import {
  catalogue, evaluateWellArchitectedIq, parseWellArchitectedIqInput, questionPlan, clientView, pageSchema, targetOf,
  REGIONS, WAIQ_OFFERINGS, WAIQ_PLAYBOOK, playbookControl, type WaiqInput, type WaiqSetup, type WaiqResult
} from '../src/accelerators/well-architected-iq';
import { selectActions } from '../src/playbook/catalogue';
import { wellArchitectedIqReport, wellArchitectedIqBacklog, clientIssueBlockers, reportText } from '../src/accelerators/well-architected-iq/report';
import { checkWellArchitectedIqReport, checkWellArchitectedIqBacklog } from '../src/report-checks/accelerators';
import type { Block, ReportDocument, ReportSection } from '../src/report/model';
import { BFSI, validateOverlay, resolveOverlay, overlayControlIds, VERDICT_WORDS } from '../src/accelerators/well-architected-iq/overlay';
import registry from '../src/accelerators/sovereign-iq/registry/regimes.json' with { type: 'json' };
import { SCENARIOS, BFSI_SCENARIOS, build, at, cycle } from './fixtures/well-architected-iq-scenarios';

const DATE = '2026-12-25';
const OVERLAY_IDS = overlayControlIds(BFSI);
const base = (extra: Partial<WaiqSetup>): WaiqSetup => ({ mode: 'workshop', scope: 'estate', clouds: ['aws'], aiUse: 'production', ...extra });
const without = (i: WaiqInput): WaiqInput => {
  const { industry, bfsi, ...rest } = i.setup;
  return { ...i, setup: rest as WaiqSetup, answers: Object.fromEntries(Object.entries(i.answers).filter(([q]) => !OVERLAY_IDS.some(id => q.startsWith(`${id}-`)))) };
};
const scores = (r: WaiqResult) => ({
  overall: r.overall.score, byCloud: r.overall.byCloud, ai: r.aiReadiness.score, sufficient: r.overall.sufficient, missing: r.overall.missingShare,
  coverage: r.overall.coverageShare, pillars: r.pillars.map(p => [p.id, p.score, p.confidence?.value ?? null, p.cap?.value ?? null, p.coverageShare])
});

const S = (prefix: string) => Object.entries(BFSI_SCENARIOS).find(([k]) => k.startsWith(prefix))![1];
const EU_BANK = S('WS25'), UK_INSURER = S('WS26'), US_NYDFS = S('WS27'), SA_BANK = S('WS28'), UAE_BANK = S('WS29');
const NEW: Record<string, WaiqInput> = { EU_BANK, UK_INSURER, US_NYDFS, SA_BANK, UAE_BANK };
const run = (i: WaiqInput) => evaluateWellArchitectedIq({ ...i, assessedOn: DATE });

describe('W5b overlay file', () => {
  it('passes every overlay check against the catalogue, the shared registry, the claims register and the offerings', () => {
    const controls = new Map(catalogue.controls.map(c => [c.id, { pillar: c.pillar }]));
    const offerings = new Map(WAIQ_OFFERINGS.offerings.map(o => [o.id, o.type]));
    expect(validateOverlay(BFSI, { controls, baseTarget: targetOf, pillars: catalogue.pillars.map(p => p.id), offerings, regions: REGIONS })).toEqual([]);
  });

  it('catches a mapping to an unknown control, an unsourced claim, a target without a mapping and verdict wording', () => {
    const controls = new Map(catalogue.controls.map(c => [c.id, { pillar: c.pillar }]));
    const offerings = new Map(WAIQ_OFFERINGS.offerings.map(o => [o.id, o.type]));
    const bad = structuredClone(BFSI);
    bad.mappings.push({ control: 'XXX-99', regime: 'EU_DORA', clause: 'Art. 1', helps: 'Makes the firm compliant with DORA', fit: 'full', claims: ['CLM-SOV-125'] });
    bad.targets.push({ control: 'SEC-12', level: 4, regime: 'EU_DORA', clause: 'Art. 1', reason: 'x', claims: ['CLM-SOV-033'] });
    const out = validateOverlay(bad, { controls, baseTarget: targetOf, pillars: catalogue.pillars.map(p => p.id), offerings, regions: REGIONS }).join('\n');
    expect(out).toMatch(/XXX-99 → EU_DORA: unknown control/);
    expect(out).toMatch(/claim CLM-SOV-125 is unsourced/);
    expect(out).toMatch(/uses verdict wording/);
    expect(out).toMatch(/target SEC-12 \(EU_DORA\): no mapping cites the clause/);
  });

  it('W7a: checks the overlay\'s own set-up questions and the answers regimes, mappings and targets name (U2)', () => {
    const controls = new Map(catalogue.controls.map(c => [c.id, { pillar: c.pillar }]));
    const offerings = new Map(WAIQ_OFFERINGS.offerings.map(o => [o.id, o.type]));
    const bad = structuredClone(BFSI);
    bad.regimes.find(r => r.regime === 'UK_PRA_SS2_21')!.appliesWhen = { supervisors: ['sama'], licence: ['x'] };
    bad.regimes.find(r => r.regime === 'PCI_DSS')!.appliesWhen = { cardData: ['maybe'] };
    bad.mappings.find(m => m.notWhen)!.notWhen = { doraScope: ['tiny'] };
    bad.setup.questions.push({ ...bad.setup.questions[0] }, { id: 'region', label: 'x', kind: 'single', market: 'jp', because: '', report: 'x', options: [{ id: 'a', label: 'A' }] });
    const out = validateOverlay(bad, { controls, baseTarget: targetOf, pillars: catalogue.pillars.map(p => p.id), offerings, regions: REGIONS }).join('\n');
    expect(out).toMatch(/UK_PRA_SS2_21: supervisors sama belongs to sa, not uk/);
    expect(out).toMatch(/UK_PRA_SS2_21: appliesWhen names unknown set-up question licence/);
    expect(out).toMatch(/PCI_DSS: unknown card data in the cloud answer maybe/);
    expect(out).toMatch(/unknown DORA framework answer tiny/);
    expect(out).toMatch(/setup\.entityTypes: listed twice/);
    expect(out).toMatch(/setup\.region: market jp is not an overlay region/);
  });

  it('W7a: a regime asked only for one market keeps its notWhen answers and reads them from setup.<industry>', () => {
    const eu = resolveOverlay({ ...base({ industry: 'bfsi', regions: ['eu'] }), bfsi: { entityTypes: ['bank'], supervisors: ['ecb_nca'], cardData: 'no', doraScope: 'simplified' } } as WaiqSetup)!;
    const full = resolveOverlay({ ...base({ industry: 'bfsi', regions: ['eu'] }), bfsi: { entityTypes: ['bank'], supervisors: ['ecb_nca'], cardData: 'no', doraScope: 'full' } } as WaiqSetup)!;
    const count = (r: typeof eu) => [...r.mappings.values()].flat().length;
    expect(count(eu)).toBeLessThan(count(full));
  });

  it('cites only shared-registry records (T1), and the new ones are held for Well-Architected IQ only', () => {
    const reg = new Map(((registry as any).regimes as any[]).map(r => [r.id, r]));
    for (const r of BFSI.regimes.filter(x => x.source === 'registry')) {
      expect(reg.has(r.regime), r.regime).toBe(true);
      if (['SA', 'EU_EBA', 'US_INTERAGENCY'].some(p => r.regime.startsWith(p))) expect(reg.get(r.regime).assessedBy, r.regime).toEqual(['well-architected-iq']);
    }
    expect(BFSI.regimes.filter(x => x.source === 'overlay').map(x => x.regime)).toEqual(['US_BANK_INCIDENT', 'PCI_DSS', 'US_SEC_REGSP', 'EU_ECB_CLOUD']);
  });

  it('is a draft until the W5d review and counsel (T10), and an applied overlay says so', () => {
    expect(BFSI.status).toBe('draft');
    expect(run(EU_BANK).notices.map(n => n.id)).toContain('overlay-draft');
  });

  it('gives the five overlay controls delivery records and one any playbook entry each', () => {
    expect(OVERLAY_IDS).toEqual(['BFSI-01', 'BFSI-02', 'BFSI-03', 'BFSI-04', 'BFSI-05']);
    for (const id of OVERLAY_IDS) {
      const entries = WAIQ_PLAYBOOK.entries.filter(e => e.control === `WAF.${id}`);
      expect(entries.map(e => e.platform), id).toEqual(['any']);
      const d = BFSI.controls.find(c => c.control.id === id)!.delivery;
      expect([entries[0].ownerRole, entries[0].effort], id).toEqual([d.ownerRole, d.effort]);
    }
    expect(selectActions(WAIQ_PLAYBOOK, OVERLAY_IDS.map(playbookControl), ['aws', 'azure']).every(s => s.missingPlatforms.length === 0)).toBe(true);
  });
});

describe('W5b scores do not change (T2)', () => {
  const cases: Record<string, WaiqInput> = {
    ...NEW,
    WS4: SCENARIOS['WS4 executive mode, estate, GCC bank'],
    WS14: SCENARIOS['WS14 regulated executive review, two stacked security gaps'],
    WS17: SCENARIOS['WS17 executive GCC bank, sustainability region fixed by regulation']
  };
  for (const [name, input] of Object.entries(cases)) {
    it(`${name}: every score, confidence, cap and coverage share is identical with and without the overlay`, () => {
      expect(scores(run(input))).toEqual(scores(run(without(input))));
    });
  }

  it('keeps overlay controls out of pillar scores, AI readiness and the missing-answer share', () => {
    const r = run(EU_BANK);
    expect(r.controls.filter(c => c.overlay).map(c => c.id)).toEqual(OVERLAY_IDS);
    expect(r.aiReadiness.controlsScored.some(id => OVERLAY_IDS.includes(id))).toBe(false);
    const allUnknown = run(build(EU_BANK.setup, qid => (qid.startsWith('BFSI') ? { value: 'unknown' } : at(qid, 3))));
    expect(allUnknown.overall.missingShare).toBe(0);
  });
});

describe('W5b targets, controls and regimes', () => {
  it('raises targets only where a binding clause is cited: REL-04 and REL-10 to level 4 for an EU bank, none for a Saudi bank', () => {
    const eu = run(EU_BANK), sa = run(SA_BANK);
    const raised = (r: WaiqResult) => Object.fromEntries(r.controls.filter(c => c.target > targetOf(c.id)).map(c => [c.id, c.target]));
    expect(raised(eu)).toEqual({ 'REL-04': 4, 'REL-10': 4 });
    expect(eu.controls.find(c => c.id === 'REL-04')!.targetRaisedBy!.map(b => b.regime)).toEqual(['EU_DORA']);
    expect(raised(sa)).toEqual({});
    for (const t of BFSI.targets) expect(BFSI.mappings.some(m => m.control === t.control && m.regime === t.regime), `${t.control} ${t.regime}`).toBe(true);
  });

  it('asks the overlay controls only when the industry is BFSI and a region it assesses is recorded (T7)', () => {
    const ids = (s: WaiqSetup) => questionPlan(s).asked.map(c => c.id).filter(id => OVERLAY_IDS.includes(id));
    expect(ids(base({ industry: 'bfsi', regions: ['eu'] }))).toEqual(OVERLAY_IDS);
    expect(ids(base({ industry: 'bfsi', regions: ['ae', 'qa'] }))).toEqual([]);
    expect(ids(base({ industry: 'bfsi' }))).toEqual([]);
    expect(ids(base({ industry: 'healthcare', regions: ['eu'] }))).toEqual([]);
    expect(ids(base({ mode: 'executive', industry: 'bfsi', regions: ['uk'] }))).toEqual(['BFSI-01', 'BFSI-02', 'BFSI-04']);
    const uae = run(UAE_BANK);
    expect(uae.overlay).toMatchObject({ applied: false, markets: [], controls: [] });
    expect(uae.notices.map(n => n.id)).toEqual(expect.arrayContaining(['overlays-not-applied', 'overlay-not-assessed', 'gcc-not-covered', 'coverage']));
    expect(uae.notices.find(n => n.id === 'overlay-not-assessed')!.text).toMatch(/Central Bank of the UAE/);
  });

  it('narrows regimes by entity type and supervisor, and applies every regime for a market when not known, marked assumed (T6)', () => {
    const names = (s: WaiqSetup) => resolveOverlay(s)!.regimes.map(r => `${r.regime}:${r.basis}`);
    // W5d S21: an FCA-only firm may sit outside SYSC 15A, so UK operational resilience is assumed until it confirms scope.
    expect(names(base({ industry: 'bfsi', regions: ['uk'], bfsi: { supervisors: ['fca'] } }))).toEqual(['UK_OPRES:assumed', 'PCI_DSS:assumed']);
    expect(names(base({ industry: 'bfsi', regions: ['uk'], bfsi: { supervisors: ['pra', 'fca'], cardData: 'no' } }))).toEqual(['UK_OPRES:answered', 'UK_PRA_SS2_21:answered']);
    expect(names(base({ industry: 'bfsi', regions: ['uk'], bfsi: { supervisors: ['unknown'] } }))).toEqual(['UK_OPRES:assumed', 'UK_PRA_SS2_21:assumed', 'PCI_DSS:assumed']);
    expect(names(base({ industry: 'bfsi', regions: ['eu'], bfsi: { entityTypes: ['insurer'], cardData: 'no' } }))).toEqual(['EU_DORA:answered']);
    expect(names(base({ industry: 'bfsi', regions: ['sa'], bfsi: { entityTypes: ['insurer'], supervisors: ['sama'], cardData: 'no' } })))
      .toEqual(['SA_SAMA_CSF:answered', 'SA_SAMA_BCM:answered', 'SA_SAMA_REDTEAM:answered']);
    // W5e: Regulation S-P applies to SEC-registered firms; the ECB cloud guide is guidance for banks under ECB supervision.
    expect(names(base({ industry: 'bfsi', regions: ['us'], bfsi: { entityTypes: ['investment'], supervisors: ['sec'], secRegistrant: 'no', cardData: 'no' } }))).toEqual(['US_SEC_REGSP:answered']);
    expect(names(base({ industry: 'bfsi', regions: ['eu'], bfsi: { entityTypes: ['bank'], supervisors: ['ecb_nca'], cardData: 'no' } }))).toEqual(['EU_DORA:answered', 'EU_EBA_TPRM:answered', 'EU_ECB_CLOUD:answered']);
    // A supervisor named for one market leaves another market's supervisors unanswered, so that market is assumed.
    expect(names(base({ industry: 'bfsi', regions: ['us', 'uk'], bfsi: { entityTypes: ['bank'], supervisors: ['pra'], cardData: 'no' } })).filter(x => x.startsWith('US_NYDFS'))).toEqual(['US_NYDFS_500:assumed']);
    const r = run(cycle(base({ industry: 'bfsi', regions: ['uk'] })));
    expect(r.notices.find(n => n.id === 'overlay-assumed')!.text).toMatch(/UK operational resilience/);
  });

  it('applies PCI DSS only when card data is in the cloud or not known', () => {
    const pci = (cardData?: string) => resolveOverlay(base({ industry: 'bfsi', regions: ['eu'], bfsi: cardData ? { cardData } : {} }))!.regimes.some(r => r.regime === 'PCI_DSS');
    expect([pci('yes'), pci('unknown'), pci(undefined), pci('no')]).toEqual([true, true, true, false]);
  });
});

describe('W5b findings and severity (T8)', () => {
  it('tags findings on mapped controls with the clauses in scope, using "helps meet" wording and no verdict', () => {
    const r = run(US_NYDFS);
    const sec03 = r.findings.find(f => f.control === 'SEC-03');
    expect(sec03?.regulatory?.map(x => x.clause)).toEqual(['23 NYCRR 500.7']);
    for (const [name, i] of Object.entries(NEW)) {
      const t = JSON.stringify({ findings: run(i).findings.map(f => f.regulatory ?? []), overlay: run(i).overlay, notices: run(i).notices });
      expect(t, name).not.toMatch(VERDICT_WORDS);
    }
  });

  it('raises severity one band only for a binding clause and a stated level of 1 or below, never for guidance or an Unknown', () => {
    for (const [name, i] of Object.entries(NEW)) {
      const r = run(i), plain = run(without(i));
      for (const f of r.findings) {
        const p = plain.findings.find(x => x.control === f.control && x.clouds.join() === f.clouds.join());
        if (f.severityRaised) {
          expect(f.answer, `${name} ${f.control}`).toBe('level');
          expect(f.level, `${name} ${f.control}`).toBeLessThanOrEqual(1);
          expect(f.regulatory!.some(x => x.raises && x.binding && x.basis === 'answered' && !x.condition), `${name} ${f.control}`).toBe(true);
          if (p && p.target === f.target) expect(f.severityRaised.from, `${name} ${f.control}`).toBe(p.severity);
        } else if (p && p.target === f.target) expect(f.severity, `${name} ${f.control}`).toBe(p.severity);
      }
    }
    // A guidance-only mapping (US interagency guidance on BFSI-01) never raises severity.
    const g = run(build(base({ industry: 'bfsi', regions: ['us'], bfsi: { entityTypes: ['bank'], supervisors: ['us_banking'], cardData: 'no' } }), qid => at(qid, qid === 'BFSI-01-Q1' ? 0 : 3)));
    const f = g.findings.find(x => x.control === 'BFSI-01')!;
    expect(f.regulatory!.every(x => !x.binding)).toBe(true);
    expect(f.severityRaised).toBeUndefined();
    // W5d X5: a partial fit does not raise. OPS-01 at level 1 maps only to NYDFS 500.13 (partial), so it stays High.
    const ny = (control: string, lvl: number, setup = US_NYDFS.setup) => run(build(setup, qid => at(qid, qid === `${control}-Q1` ? lvl : 3))).findings.find(x => x.control === control)!;
    expect([ny('OPS-01', 1).severity, ny('OPS-01', 1).severityRaised]).toEqual(['High', undefined]);
    // T8 fires on a full, binding, answered clause: BFSI-05 at level 1 under NYDFS 500.17(a).
    const b5 = ny('BFSI-05', 1);
    expect(b5.severityRaised?.regimes).toContain('US_NYDFS_500');
    expect(b5.severity).toBe('Critical');
    expect(ny('BFSI-05', 2).severityRaised).toBeUndefined();
    // An assumed regime never raises: the same answer with the supervisor not known.
    const unknownSup = { ...US_NYDFS.setup, bfsi: { ...US_NYDFS.setup.bfsi, supervisors: ['unknown'] } } as WaiqSetup;
    expect(ny('BFSI-05', 1, unknownSup).severityRaised).toBeUndefined();
    // DORA Art. 26 binds only entities identified for TLPT: an EU bank's BFSI-03 is raised through Art. 24, never Art. 26.
    const tl = ny('BFSI-03', 1, EU_BANK.setup);
    expect(tl.regulatory!.filter(x => x.raises).map(x => x.clause)).toEqual(['DORA Art. 24(4), 24(6), 25(1)']);
    expect(tl.regulatory!.find(x => x.clause === 'DORA Art. 26')!.condition).toMatch(/identified/);
  });

  it('plans overlay findings with their own delivery records, and BFSI-04 waits for the register', () => {
    const r = run(build(base({ industry: 'bfsi', regions: ['eu'] }), qid => at(qid, qid.startsWith('BFSI') ? 1 : 3)));
    const i4 = r.delivery.items.find(i => i.control === 'BFSI-04')!;
    expect(i4.offering).toBe('OFF.OPS.READINESS');
    expect(i4.after).toEqual(['BFSI-01@aws']);
    expect(r.delivery.routes.find(x => x.id === 'REF.SOVEREIGN_IQ')!.reason).toMatch(/in depth/);
  });
});

describe('W5b contract, client view and page data', () => {
  const body = (setup: any) => ({ setup, answers: {}, assessedOn: DATE });
  it('accepts the BFSI set-up answers and rejects them for another industry, with unknown ids, or with Not known beside a supervisor', () => {
    expect(parseWellArchitectedIqInput(body(EU_BANK.setup)).ok).toBe(true);
    const errs = (s: any) => { const p = parseWellArchitectedIqInput(body(s)); return p.ok ? [] : p.errors; };
    expect(errs(base({ industry: 'healthcare', bfsi: {} }))).toEqual(['setup.bfsi: given only when industry is bfsi']);
    expect(errs(base({ industry: 'bfsi', bfsi: { supervisors: ['fed'] } }) as any).join()).toMatch(/setup\.bfsi\.supervisors: expected one or more of/);
    expect(errs(base({ industry: 'bfsi', bfsi: { supervisors: ['unknown', 'pra'] } }))).toEqual(["setup.bfsi.supervisors: 'unknown' stands alone"]);
    expect(errs(base({ industry: 'bfsi', bfsi: { cardData: 'maybe' } } as any)).join()).toMatch(/cardData: expected one of yes, no, unknown/);
    expect(errs(base({ industry: 'bfsi', bfsi: { entityTypes: ['bank'], extra: 1 } } as any))).toEqual(['setup.bfsi.extra: unknown field']);
  });

  it('accepts answers to overlay questions only when the overlay applies', () => {
    const a = { 'BFSI-01-Q1': { value: 'o2' } };
    expect(parseWellArchitectedIqInput({ ...body(base({ industry: 'bfsi', regions: ['eu'] })), answers: a }).ok).toBe(true);
    const p = parseWellArchitectedIqInput({ ...body(base({ industry: 'bfsi', regions: ['ae'] })), answers: a });
    expect(p.ok).toBe(false);
  });

  it('keeps clause claim ids for the consultant and removes them from the client view', () => {
    const r = run(EU_BANK);
    expect(r.findings.find(f => f.regulatory)!.regulatory![0].claims.length).toBeGreaterThan(0);
    const c = clientView(r);
    expect(JSON.stringify(c.findings.map(f => f.regulatory ?? []))).not.toMatch(/"claims"/);
    expect(JSON.stringify(c.overlay!.regimes)).not.toMatch(/"claims"/);
  });

  it('gives the page the overlay set-up and plans that match the server for every mode and scope', () => {
    const o = (pageSchema() as any).overlays.find((x: any) => x.industry === 'bfsi');
    expect(o.assessedRegions).toEqual(['eu', 'uk', 'us', 'sa']);
    // W7 U2: the overlay's own questions, in order; the per-market question ends with 'Not known'.
    expect(o.name).toBe('Banking, financial services and insurance');
    expect(o.setup.questions.map((q: any) => q.id)).toEqual(['entityTypes', 'supervisors', 'cardData', 'secRegistrant', 'doraScope']);
    expect(o.setup.questions.find((q: any) => q.id === 'supervisors').options.at(-1)).toEqual({ id: 'unknown', label: 'Not known', market: 'all' });
    expect(o.setup.questions.filter((q: any) => q.market).map((q: any) => [q.id, q.market])).toEqual([['secRegistrant', 'us'], ['doraScope', 'eu']]);
    for (const mode of ['executive', 'workshop'] as const) for (const scope of ['estate', 'workload'] as const) {
      const server = questionPlan(base({ mode, scope, industry: 'bfsi', regions: ['eu'] })).questions.map(q => q.id).filter(id => id.startsWith('BFSI'));
      expect(o.plans[`${mode}/${scope}`], `${mode}/${scope}`).toEqual(server);
    }
  });
});

/* --------------------------------- W5c report -------------------------------- */

describe('W5c report: compliance view, executive version, backlog column, gates', () => {
  const opts = { client: 'Example Bank', preparedBy: 'A Consultant', reviewedBy: 'A Reviewer', dataProvidedBy: 'Example Bank' };
  const doc = (i: WaiqInput, view: 'client' | 'consultant') => { const r = run(i); return { r, d: wellArchitectedIqReport(r, { ...opts, view }) }; };
  const section = (d: ReportDocument, id: string) => d.sections.find(s => s.id === id);
  const tables = (s: ReportSection | undefined) => (s?.blocks ?? []).filter((b): b is Extract<Block, { kind: 'table' }> => b.kind === 'table');
  const textOf = (s: ReportSection | undefined) => (s ? reportText({ meta: {} as any, sections: [s] }) : '');

  it('the workshop report has one clause table per regime in scope, and every mapped asked control appears', () => {
    const { r, d } = doc(EU_BANK, 'consultant');
    const s = section(d, 'compliance')!;
    expect(s.title).toBe('Regulatory overlay, framework alignment and coverage');
    const heads = s.blocks.filter(b => b.kind === 'subheading').map(b => (b as any).text);
    expect(heads).toEqual(expect.arrayContaining(['Regimes in scope', 'European Union: Digital Operational Resilience Act', 'All markets: PCI DSS v4.0.1', 'Coverage statement']));
    const rows = tables(s).flatMap(t => t.rows);
    const inScope = new Set(r.overlay!.regimes.map(g => g.regime));
    expect(rows).toHaveLength(BFSI.mappings.filter(m => inScope.has(m.regime) && r.controls.some(c => c.id === m.control)).length);
    expect(tables(s)[0].head).toEqual(['Clause: what the control helps meet', 'Control', 'Level against target', 'How much of the clause the control addresses', 'Claims']);
    expect(textOf(s)).toMatch(/does not by itself meet it/);
    expect(textOf(s)).toMatch(/CLM-SOV-038 \(V\)/);
    expect(textOf(s)).toMatch(/2 of 4/); // REL-04 at level 2 against its raised target of 4
    expect(textOf(s)).not.toMatch(VERDICT_WORDS);
  });

  it('the client edition keeps the compliance view but drops control ids and the claims column', () => {
    const { d } = doc(EU_BANK, 'client');
    const s = section(d, 'compliance')!;
    expect(tables(s)[0].head).toEqual(['Clause: what the control helps meet', 'Control', 'Level against target', 'How much of the clause the control addresses']);
    expect(textOf(s)).not.toMatch(/\b(?:BFSI|REL|SEC|OPS)-\d{2}\b|CLM-SOV-\d{3} \(/);
    expect(reportText(d)).not.toMatch(/\bBFSI-\d{2}\b/);
  });

  it('every edition of every BFSI scenario passes the report and backlog checks', () => {
    for (const [name, i] of Object.entries(NEW)) for (const view of ['consultant', 'client'] as const) {
      const r = run(i);
      const res = checkWellArchitectedIqReport(wellArchitectedIqReport(r, { ...opts, view, pilot: view === 'client' }), r, view, DATE);
      expect(res.failures, `${name} ${view}`).toEqual([]);
      expect(checkWellArchitectedIqBacklog(wellArchitectedIqBacklog(r, view, { pilot: view === 'client' }), view, DATE, { pilot: view === 'client' }).failures, `${name} ${view} backlog`).toEqual([]);
    }
  });

  it('the executive brief carries the five regimes most relevant to the findings, ranked by severity, and the coverage statement', () => {
    const { r, d } = doc(SA_BANK, 'client');
    expect(d.meta.layout).toBe('brief');
    const s = section(d, 'overlay')!;
    const list = s.blocks.find(b => b.kind === 'list') as any;
    expect(list.items.length).toBeGreaterThan(0);
    expect(list.items.length).toBeLessThanOrEqual(5);
    const pts: Record<string, number> = { Critical: 4, High: 3, Medium: 2, Low: 1 };
    const score = (regime: string) => r.findings.filter(f => f.regulatory?.some(x => x.regime === regime)).reduce((a, f) => a + pts[f.severity], 0);
    const ranked = list.items.map((it: any[]) => r.overlay!.regimes.find(g => g.name === it[0].text)!.regime).map(score);
    expect(ranked).toEqual([...ranked].sort((a: number, b: number) => b - a));
    expect(textOf(s)).toMatch(/Not assessed in this edition/);
    expect(section(doc(UAE_BANK, 'client').d, 'overlay')).toBeUndefined();
    expect(section(doc(EU_BANK, 'client').d, 'overlay')).toBeUndefined(); // workshop: the full view instead
  });

  it('the backlog gains a Regulatory reference column only when an overlay applies, holding the clauses of each finding', () => {
    const r = run(US_NYDFS);
    for (const view of ['consultant', 'client'] as const) {
      const b = wellArchitectedIqBacklog(r, view);
      const col = b.header.indexOf('Regulatory reference');
      expect(col, view).toBeGreaterThan(0);
      r.delivery.items.forEach(item => {
        const f = r.findings.find(x => `${x.control}@${x.clouds.join('+')}` === item.id);
        const want = [...new Set((f?.regulatory ?? []).map(x => x.clause))].join('; ');
        for (const row of b.rows.filter(x => x[1] === item.ref)) expect(row[col], `${view} ${item.id}`).toBe(want);
      });
    }
    expect(wellArchitectedIqBacklog(run(UAE_BANK)).header).not.toContain('Regulatory reference');
  });

  it('adds a regulatory reference column to the all-findings appendix when an overlay applies', () => {
    const { d } = doc(UK_INSURER, 'client');
    expect(tables(section(d, 'findings'))[0].head.at(-1)).toBe('Regulatory reference');
    expect(tables(section(doc(UAE_BANK, 'client').d, 'findings'))[0].head.at(-1)).toBe('Today');
  });

  it('holds the client edition while the overlay is a draft (T10), and says so to the consultant', () => {
    const b = clientIssueBlockers(run(EU_BANK));
    expect(b.some(x => /overlay \(0\.1\.0\) is a draft; counsel reviews its regulatory text/.test(x))).toBe(true);
    expect(clientIssueBlockers(run(UAE_BANK)).some(x => /overlay/.test(x))).toBe(false);
  });

  it('WS30: an EU bank with BFSI-03 and BFSI-05 at level 1 is raised through DORA Art. 24-25 and Art. 18-19, never Art. 26 (W5d CL16)', () => {
    const r = run(S('WS30'));
    const f = (id: string) => r.findings.find(x => x.control === id)!;
    expect(f('BFSI-03').severityRaised?.regimes).toEqual(['EU_DORA']);
    expect(f('BFSI-03').regulatory!.filter(x => x.raises).map(x => x.clause)).toEqual(['DORA Art. 24(4), 24(6), 25(1)']);
    expect(f('BFSI-05').severityRaised?.regimes).toEqual(['EU_DORA']);
    expect(f('BFSI-05').regulatory!.map(x => x.clause)).toContain('DORA Art. 18-19; Delegated Regulations (EU) 2024/1772 and 2025/301 Art. 5');
  });

  it('never says "recorded but is not assessed here" in any edition once an overlay applies (W5d X1)', () => {
    for (const [name, i] of Object.entries(BFSI_SCENARIOS)) {
      const r = run(i);
      if (!r.overlay?.applied) continue;
      for (const view of ['client', 'consultant'] as const) expect(reportText(wellArchitectedIqReport(r, { ...opts, view })), `${name} ${view}`).not.toMatch(/recorded but is not assessed here/);
    }
  });

  it('leaves out DORA Art. 11-12 mappings and the REL-04 raise for the simplified framework (W5d R9)', () => {
    const s = (doraScope: string) => run(build({ ...base({ industry: 'bfsi', regions: ['eu'] }), bfsi: { entityTypes: ['investment'], supervisors: ['ecb_nca'], cardData: 'no', doraScope } }, qid => at(qid, 2)));
    const full = s('full'), simple = s('simplified');
    expect(full.controls.find(c => c.id === 'REL-04')!.target).toBe(4);
    expect(simple.controls.find(c => c.id === 'REL-04')!.target).toBe(3);
    expect(simple.findings.flatMap(x => x.regulatory ?? []).some(x => /Art\. 1[12]\(|RTS/.test(x.clause))).toBe(false);
  });

  it('applies the FTC Safeguards Rule only for an FTC firm, and the 36-hour bank notice for a bank (W5d X4, S9)', () => {
    const regs = (bfsi: any) => resolveOverlay(base({ industry: 'bfsi', regions: ['us'], bfsi: { cardData: 'no', secRegistrant: 'no', ...bfsi } }))!.regimes.map(g => g.regime);
    expect(regs({ entityTypes: ['bank'], supervisors: ['us_banking'] })).toEqual(['US_INTERAGENCY_TPRM', 'US_BANK_INCIDENT']);
    expect(regs({ entityTypes: ['other'], supervisors: ['ftc'] })).toEqual(['US_GLBA']);
    expect(regs({ entityTypes: ['bank'], supervisors: ['us_banking'], secRegistrant: 'yes' })).toContain('US_SEC_CYBER');
  });

  it('makes REL-11 wait for the supervisor gate (BFSI-04) under SAMA (W5d X8)', () => {
    const r = run(build(SA_BANK.setup, qid => at(qid, qid === 'BFSI-04-Q1' || qid === 'REL-11-Q1' ? 1 : 3)));
    const i = r.delivery.items.find(x => x.control === 'REL-11');
    if (i) expect(i.after).toContain('BFSI-04@aws');
  });

  it('names in the Sovereign IQ route only the regimes Sovereign IQ assesses', () => {
    const reason = (i: WaiqInput) => run(i).delivery.routes.find(x => x.id === 'REF.SOVEREIGN_IQ')!.reason;
    expect(reason(EU_BANK)).toBe('Sovereign IQ assesses data sovereignty and, in depth beyond the clauses mapped here, these regimes: DORA ICT third-party risk.');
    expect(run(EU_BANK).delivery.routes.find(x => x.id === 'REF.RESILIENCE_IQ')!.reason).toMatch(/DORA ICT business continuity and digital operational resilience testing\.$/);
    expect(reason(SA_BANK)).toMatch(/the regimes applied here are not among them/);
    expect(reason(SA_BANK)).not.toMatch(/SAMA/);
  });

  it('names in the GCC notice only the markets neither Sovereign IQ nor the overlay covers', () => {
    const gcc = (regions: WaiqSetup['regions'] & {}) => run(cycle(base({ industry: 'bfsi', regions }))).notices.find(n => n.id === 'gcc-not-covered')?.text;
    expect(gcc(['sa', 'ae', 'qa', 'mea-other'])).toBe('Sovereign IQ does not yet cover the United Arab Emirates, Qatar and other Middle East and Africa jurisdictions. Take local legal advice for these markets.');
    expect(gcc(['sa'])).toBeUndefined();
    expect(run(cycle(base({ industry: 'public-sector', regions: ['sa'] }))).notices.find(n => n.id === 'gcc-not-covered')!.text).toMatch(/^Sovereign IQ does not yet cover Saudi Arabia\./);
  });
});
