/**
 * Well-Architected IQ reference scenarios WS1-WS36 (WS25-WS30: the BFSI overlay, W5c; WS31-WS33: the healthcare overlay, W7b; WS34-WS36: manufacturing, W7c) (W2 design, calibration and scenario review), shared by the engine
 * tests (golden outputs) and the W4 report tests.
 */
import { QUESTION, questionPlan, type Answer, type WaiqInput, type WaiqSetup } from '../../src/accelerators/well-architected-iq';

export const DATE = '2026-12-21';
/** Catalogue and overlay questions (W5). */
export const Q = QUESTION;

/** An answer at a level (0-4) for any question type, with optional evidence. */
export function at(qid: string, level: number, evidence: 'stated' | 'document' = 'stated'): Answer {
  const q = Q.get(qid)!;
  const doc = evidence === 'document' ? { evidence, document: `Evidence pack item for ${qid}` } : {};
  if (q.type === 'rating') return { value: level, rationale: `Consultant rating for ${qid}`, ...doc };
  const opt = [...q.options].reverse().find(o => o.maturity <= level) ?? q.options[0];
  return { value: opt.id, ...doc };
}

export function build(setup: WaiqSetup, pick: (qid: string, i: number) => Answer | undefined): WaiqInput {
  const answers: Record<string, Answer> = {};
  questionPlan(setup).questions.forEach((q, i) => { const a = pick(q.id, i); if (a) answers[q.id] = a; });
  return { setup, answers, assessedOn: DATE };
}

/** Every asked question at a level, cycling through 0-4 so findings, raised targets and severity raises all occur (W5). */
export const cycle = (setup: WaiqSetup, levels = [1, 2, 3, 4, 0, 2]) => build(setup, (qid, i) => at(qid, levels[i % levels.length]));
const BANK: WaiqSetup = { mode: 'workshop', scope: 'estate', clouds: ['aws'], aiUse: 'production' };
/** W5c reference scenarios for the BFSI overlay (W5-DESIGN section 9): one per market, including one it does not assess. */
export const BFSI_SCENARIOS: Record<string, WaiqInput> = {
  'WS25 EU bank, card data in the cloud': cycle({ ...BANK, industry: 'bfsi', regions: ['eu'], bfsi: { entityTypes: ['bank'], supervisors: ['ecb_nca'], cardData: 'yes' } }),
  'WS26 UK insurer, PRA supervised, card data not answered': cycle({ ...BANK, industry: 'bfsi', regions: ['uk'], bfsi: { entityTypes: ['insurer'], supervisors: ['pra'] } }),
  'WS27 US bank, NYDFS supervised, AWS and Azure': cycle({ ...BANK, clouds: ['aws', 'azure'], industry: 'bfsi', regions: ['us'], bfsi: { entityTypes: ['bank'], supervisors: ['nydfs'], cardData: 'no' } }),
  'WS28 Saudi bank, SAMA supervised, executive brief': cycle({ ...BANK, mode: 'executive', industry: 'bfsi', regions: ['sa'], bfsi: { entityTypes: ['bank'], supervisors: ['sama'] } }),
  'WS29 UAE bank, a market the overlay does not assess': cycle({ ...BANK, industry: 'bfsi', regions: ['ae'], bfsi: { entityTypes: ['bank'], supervisors: ['cbuae'] } }),
  // W5d CL16: BFSI-03 and BFSI-05 below target for an EU bank, so the Art. 24 raise (never Art. 26) and the incident deadlines are pinned.
  'WS30 EU bank, penetration testing and incident reporting at level 1': build(
    { ...BANK, industry: 'bfsi', regions: ['eu'], bfsi: { entityTypes: ['bank'], supervisors: ['ecb_nca'], cardData: 'no', doraScope: 'full' } },
    qid => at(qid, qid === 'BFSI-03-Q1' || qid === 'BFSI-05-Q1' ? 1 : 3))
};

/** W7b reference scenarios for the healthcare overlay (W7-DESIGN U6): a US hospital, an EU pharmaceutical firm and a UK provider with NHS data. */
export const HEALTHCARE_SCENARIOS: Record<string, WaiqInput> = {
  'WS31 US hospital, HIPAA covered entity': cycle({ ...BANK, industry: 'healthcare', regions: ['us'], healthcare: { entityTypes: ['provider'], hipaaRole: 'covered' } }),
  'WS32 EU pharmaceutical manufacturer, NIS2 size not answered': cycle({ ...BANK, clouds: ['aws', 'azure'], industry: 'healthcare', regions: ['eu'], healthcare: { entityTypes: ['lifeSciences'] } }),
  'WS33 UK provider with NHS patient data, executive brief': cycle({ ...BANK, mode: 'executive', industry: 'healthcare', regions: ['uk'], healthcare: { entityTypes: ['provider'], nhsData: 'yes' } })
};

/** W7c reference scenarios for the manufacturing overlay (W7-DESIGN U7): an EU machinery maker, a Saudi plant in the NCA's scope and a US defence supplier. */
export const MANUFACTURING_SCENARIOS: Record<string, WaiqInput> = {
  'WS34 EU machinery maker with connected products, OT linked to the cloud': cycle({ ...BANK, clouds: ['aws', 'azure'], industry: 'manufacturing', regions: ['eu'], manufacturing: { otCloud: 'yes', digitalProducts: 'yes', nis2Sector: 'yes', nis2Size: 'mediumLarge' } }),
  'WS35 Saudi petrochemical plant in the NCA scope, executive brief': cycle({ ...BANK, mode: 'executive', industry: 'manufacturing', regions: ['sa'], manufacturing: { otCloud: 'yes', ncaScope: 'yes' } }),
  'WS36 US defence supplier, OT not connected to the cloud': cycle({ ...BANK, industry: 'manufacturing', regions: ['us'], manufacturing: { otCloud: 'no', defenceSupplier: 'yes' } })
};

export const MIXED = [2, 3, 1, 4, 0, 2, 3, 2];
export const mixed = (qid: string, i: number): Answer | undefined =>
  i % 11 === 5 ? { value: 'unknown' } : i % 13 === 7 ? undefined : at(qid, MIXED[i % MIXED.length], i % 4 === 0 ? 'document' : 'stated');

/** The worked example in W2-DESIGN section 3 (reliability, estate). */
export const WORKED: Record<string, Answer> = {
  'REL-01-Q1': { value: 'o2' }, 'REL-02-Q1': { value: 'o3' },
  'REL-03-Q1': { value: 'o1', evidence: 'document', document: 'Backup policy v4, Nov 2026' },
  'REL-04-Q1': { value: 'unknown' }, 'REL-06-Q1': { value: 'o2' },
  'REL-10-Q1': { value: 1, rationale: 'Single region for every critical workload; no exit plan.' },
  'REL-11-Q1': { value: 'o3' }, 'REL-12-Q1': { value: 2, rationale: 'Break-glass accounts exist; recovery without the primary identity provider is untested.' }
};

export const ESTATE: WaiqSetup = { mode: 'workshop', scope: 'estate', clouds: ['aws'], aiUse: 'production' };
export const SCENARIOS: Record<string, WaiqInput> = {
  'WS1 single-cloud AWS estate, workshop, mixed answers': (() => {
    const i = build(ESTATE, mixed); Object.assign(i.answers, WORKED); return i;
  })(),
  'WS2 AWS and Azure estate, Azure weaker': build(
    { mode: 'workshop', scope: 'estate', clouds: ['aws', 'azure'], cloudShares: { aws: 0.6, azure: 0.4 }, aiUse: 'production' },
    (qid, i) => {
      const lv = [3, 2, 4, 3, 2][i % 5];
      return { ...at(qid, lv), byCloud: { azure: at(qid, Math.max(0, lv - 2)) } };
    }),
  'WS3 workload review, no AI in scope': build({ mode: 'workshop', scope: 'workload', clouds: ['gcp'], aiUse: 'none' }, mixed),
  'WS4 executive mode, estate, GCC bank': build(
    { mode: 'executive', scope: 'estate', clouds: ['aws', 'azure'], aiUse: 'pilots', industry: 'bfsi', regions: ['sa', 'ae'] },
    (qid, i) => at(qid, [2, 3, 1, 2][i % 4], i % 3 === 0 ? 'document' : 'stated')),
  'WS5 every answer Unknown': build({ ...ESTATE, aiUse: 'unknown' }, () => ({ value: 'unknown' })),
  'WS6 every answer at the top, with documents': build(ESTATE, qid => at(qid, 4, 'document')),
  'WS7 stateless batch workload using Not applicable': build(
    { mode: 'workshop', scope: 'workload', clouds: ['aws'], aiUse: 'none' },
    qid => ({
      'PERF-04-Q1': { value: 'na', rationale: 'Overnight batch reconciliation; no interactive users.' },
      'PERF-05-Q1': { value: 'na', rationale: 'Overnight batch reconciliation; no interactive users.' },
      'SUS-01-Q1': { value: 'na', rationale: 'Region fixed by data residency regulation.' }
    } as Record<string, Answer>)[qid] ?? at(qid, 3)),
  'WS8 AI pilots only': build({ ...ESTATE, aiUse: 'pilots' }, (qid, i) => at(qid, [3, 2][i % 2])),
  'WS9 recovery objectives at level 1, DR and strategy at level 4': build(ESTATE, qid =>
    qid === 'REL-01-Q1' ? at(qid, 1) : qid === 'REL-04-Q1' || qid === 'REL-11-Q1' ? at(qid, 4) : at(qid, 3)),
  'WS10 realistic mid-maturity estate, one cloud': build(ESTATE, (qid, i) =>
    i % 17 === 8 ? { value: 'unknown' } : at(qid, [3, 2, 3, 2, 3, 1, 2, 3, 2][i % 9], i % 3 === 0 ? 'document' : 'stated')),
  'WS11 critical gap in the minority cloud (AWS 90, Azure 10)': (() => {
    const i = build({ ...ESTATE, clouds: ['aws', 'azure'], cloudShares: { aws: 0.9, azure: 0.1 } }, qid => at(qid, 4, 'document'));
    i.answers['SEC-02-Q1'] = { ...at('SEC-02-Q1', 4, 'document'), byCloud: { azure: at('SEC-02-Q1', 0) } };
    return i;
  })(),
  'WS12 one critical security gap, everything else strong': build(ESTATE, qid => (qid === 'SEC-02-Q1' ? at(qid, 1) : at(qid, 4, 'document'))),
  'WS13 hidden operations gap: no incident process': build(ESTATE, qid => (qid === 'OPS-04-Q1' ? at(qid, 0) : at(qid, 3))),
  'WS14 regulated executive review, two stacked security gaps': build(
    { mode: 'executive', scope: 'estate', clouds: ['aws'], aiUse: 'pilots', industry: 'bfsi', regions: ['eu', 'uk'] },
    (qid, i) => (qid === 'SEC-02-Q1' ? at(qid, 0) : qid === 'SEC-07-Q1' ? { value: 'unknown' } : at(qid, [3, 2][i % 2], i % 2 ? 'stated' : 'document'))),
  'WS15 untested recovery: restores and DR at level 1, the rest strong with documents': build(ESTATE, qid =>
    (qid === 'REL-03-Q1' || qid === 'REL-04-Q1' ? at(qid, 1) : at(qid, 4, 'document'))),
  'WS16 crawl FinOps estate split 90/10': build(
    { ...ESTATE, clouds: ['aws', 'azure'], cloudShares: { aws: 0.9, azure: 0.1 } },
    qid => qid.startsWith('COST-') || qid.startsWith('SUS-')
      ? (qid === 'COST-03-Q1' ? { ...at(qid, 1), byCloud: { azure: at(qid, 0) } } : at(qid, 1))
      : at(qid, 2)),
  'WS17 executive GCC bank, sustainability region fixed by regulation': build(
    { mode: 'executive', scope: 'estate', clouds: ['aws'], aiUse: 'pilots', industry: 'bfsi', regions: ['sa'] },
    qid => (qid === 'SUS-01-Q1' ? { value: 'na', rationale: 'Region fixed by Saudi data residency rules for the bank.' } : at(qid, 3))),
  'WS18 AI in production without an AI inventory or governance': build(ESTATE, qid => (qid === 'AIR-03-Q1' || qid === 'AIR-07-Q1' ? at(qid, 0) : at(qid, 3))),
  'WS19 the client cannot say whether AI is in use': build({ ...ESTATE, aiUse: 'unknown' }, qid => (qid.startsWith('AIR-') ? { value: 'unknown' } : at(qid, 3))),
  'WS20 secrets in code, everything else strong': build(ESTATE, qid => (qid === 'SEC-04-Q1' ? at(qid, 0, 'document') : at(qid, 4, 'document'))),
  'WS21 cost allocation not measured on the minority cloud (AWS 90, Azure 10)': (() => {
    const i = build({ ...ESTATE, clouds: ['aws', 'azure'], cloudShares: { aws: 0.9, azure: 0.1 } }, qid => at(qid, 4, 'document'));
    i.answers['COST-01-Q1'] = { ...at('COST-01-Q1', 4, 'document'), byCloud: { azure: at('COST-01-Q1', 0) } };
    return i;
  })(),
  'WS22 estate recovery objectives partly agreed, DR and strategy at the top': build(ESTATE, qid =>
    (qid === 'REL-01-Q1' ? at(qid, 2) : at(qid, 4))),
  'WS23 recovery relies on the failed region, the rest strong with documents': build(ESTATE, qid =>
    (qid === 'REL-12-Q1' ? at(qid, 0) : at(qid, 4, 'document'))),
  'WS24 crawl FinOps mix, no cost allocation (AWS 90, Azure 10)': build(
    { ...ESTATE, clouds: ['aws', 'azure'], cloudShares: { aws: 0.9, azure: 0.1 } },
    qid => (({
      'COST-01-Q1': at(qid, 0), 'COST-02-Q1': at(qid, 1), 'COST-03-Q1': { ...at(qid, 2), byCloud: { azure: at(qid, 0) } }, 'COST-04-Q1': at(qid, 1),
      'COST-05-Q1': at(qid, 0), 'COST-06-Q1': at(qid, 1), 'COST-07-Q1': at(qid, 3), 'COST-08-Q1': at(qid, 1), 'COST-09-Q1': at(qid, 1),
      'SUS-01-Q1': at(qid, 0), 'SUS-02-Q1': at(qid, 1), 'SUS-03-Q1': at(qid, 1), 'SUS-04-Q1': at(qid, 0), 'SUS-05-Q1': at(qid, 0), 'AIR-08-Q1': at(qid, 0)
    } as Record<string, Answer>)[qid] ?? at(qid, 2))),
  ...BFSI_SCENARIOS,
  ...HEALTHCARE_SCENARIOS,
  ...MANUFACTURING_SCENARIOS
};

