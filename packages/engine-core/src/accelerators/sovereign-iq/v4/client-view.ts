/**
 * Client mode (DESIGN.md section 9): the result as a client may see it. The server applies this before sending, so
 * nothing consultant-only reaches the browser:
 *   - no control weights or numeric states: each control's state is a word (in place, partly, not in place,
 *     unconfirmed, not answered), and the maturity formula is explained in the methodology, not shown;
 *   - no rule IDs, no list of regimes that do not apply (their count only), nothing consultant-only (rules and
 *     floors pending a source, and their findings), no requirements pending a source, no consultant notes;
 *   - no raw facts or question bookkeeping;
 *   - in the cloud advisory, no claim IDs, no catalogue gaps, and no provider option or action resting on a claim
 *     that is not cleared for clients (clientVisible false: anything not verified, PLAN S7).
 * Both headlines, every applicable regime with its reason, obligations' dates, findings, the roadmap, methodology
 * and the version stamps stay.
 */
import type { SovereignIqV4Result, State } from './evaluate';
import { clientCleared as cleared } from './advisory';

const noClaims = <T extends { claimIds: string[] }>({ claimIds, ...x }: T) => x;
const noEntry = <T extends { claimIds: string[]; entryId: string }>({ claimIds, entryId, ...x }: T) => x;

export const STATE_WORD: Record<string, string> = { 3: 'in place', 2: 'largely in place', 1: 'partly in place', 0: 'not in place', unknown: 'unconfirmed', not_answered: 'not answered' };
const word = (s: State | undefined) => STATE_WORD[String(s)] ?? 'not answered';

export function clientView(result: SovereignIqV4Result) {
  const r: SovereignIqV4Result = JSON.parse(JSON.stringify(result));
  const shown = r.regimes.filter(g => g.grade !== 'not_applicable' && !g.consultantOnly);
  const shownIds = new Set(shown.map(g => g.regime));
  // Waves the client sees are numbered 1, 2, 3 again once consultant-only findings are left out (S6 challenge D4).
  const shownFindings = new Set(r.findings.filter(f => !f.consultantOnly).map(f => f.id));
  const clientRoadmap = r.roadmap.map(w => ({ ...w, findings: w.findings.filter(id => shownFindings.has(id)) })).filter(w => w.findings.length);
  const clientWave = new Map(clientRoadmap.map((w, i) => [w.wave, i + 1]));
  clientRoadmap.forEach((w, i) => { w.wave = i + 1; });
  return {
    view: 'client' as const,
    mode: r.mode, assessmentDate: r.assessmentDate, versions: r.versions,
    // Which questions the page shows (follow-ups included); not a scoring internal.
    asked: r.asked,
    regimes: shown.map(({ rule, claims, verification, consultantOnly, ...g }) => g),
    regimesNotApplicable: r.regimes.length - shown.length,
    // The coverage guard is the client's to see: places in their footprint this assessment does not cover.
    jurisdictions: { notAssessed: r.jurisdictions.notAssessed, none: r.jurisdictions.none, covered: r.jurisdictions.covered },
    requirements: r.requirements.map(q => ({
      dataClass: q.dataClass, required: q.required, choice: q.choice, allowedZone: q.allowedZone,
      floor: q.floor && !q.floor.consultantOnly ? { level: q.floor.level, regime: q.floor.regime, zone: q.floor.zone, provisional: q.floor.provisional } : null
    })),
    maturity: {
      score: r.maturity.score, band: r.maturity.band, wording: r.maturity.wording, withheld: r.maturity.withheld,
      withheldReason: r.maturity.withheldReason, maxSingleAnswerSwing: r.maturity.maxSingleAnswerSwing,
      controlsAssessed: r.maturity.controlsAssessed, requiredControls: r.maturity.requiredControls,
      coverage: r.maturity.coverage, provisional: r.maturity.provisional, label: r.maturity.label,
      unconfirmed: r.maturity.unconfirmed.length, notAnswered: r.maturity.notAnswered.length, byDomain: r.maturity.byDomain
    },
    controls: r.controls.map(c => ({
      control: c.control, name: c.name, status: word(c.state),
      byClass: c.byClass ? Object.fromEntries(Object.entries(c.byClass).map(([k, s]) => [k, word(s as State)])) : undefined,
      requiredBy: { levels: c.requiredBy.levels, regimes: c.requiredBy.regimes.filter(x => shownIds.has(x.regime)).map(x => x.regime) }
    })),
    exposure: {
      summary: r.exposure.summary, largestCap: r.exposure.largestCap && shownIds.has(r.exposure.largestCap.regime) ? r.exposure.largestCap : null, capNote: r.exposure.capNote,
      regimes: r.exposure.regimes.filter(e => shownIds.has(e.regime)).map(({ pendingSource, controls, ...e }) => ({ ...e, controls: controls.map(c => ({ control: c.control, status: word(c.state) })) }))
    },
    foreignAccess: r.foreignAccess.map(f => ({ ...f, controls: f.controls.map(c => ({ control: c.control, status: word(c.state) })) })),
    findings: r.findings.filter(f => !f.consultantOnly).map(({ state, consultantOnly, ...f }) => ({ ...f, wave: clientWave.get(f.wave) ?? f.wave, dependsOn: f.dependsOn.filter(id => shownFindings.has(id)), status: f.type === 'control_gap' ? word(state) : undefined, regimes: f.regimes.filter(x => shownIds.has(x.regime)) })),
    topGaps: r.topGaps.filter(f => !f.consultantOnly).map(f => f.id),
    roadmap: clientRoadmap,
    // Cost to fix: an estimate over control gaps, which are never consultant-only, so the total is the same in both views.
    costToFix: r.costToFix,
    // The processing-location note is for the consultant (it qualifies the applicability model).
    notes: r.notes.filter(n => !/without an entity there/.test(n)),
    // SEAL view: control states as words; the Commission's tender results stay in the consultant view (D20).
    seal: (({ commissionTenderResults, objectives, ...s }) => ({ ...s, objectives: objectives.map(o => ({ ...o, controls: o.controls.map(c => ({ control: c.control, status: word(c.state) })) })) }))(r.seal),
    // How LTM can help: only the findings the client edition shows (no consultant-only finding names an offering here).
    help: r.help.map(x => ({ ...x, findingIds: x.findingIds.filter(id => r.findings.some(f => f.id === id && !f.consultantOnly)) })).filter(x => x.findingIds.length),
    advisory: {
      ladderVersion: r.advisory.ladderVersion, catalogueVersion: r.advisory.catalogueVersion, statusAsOf: r.advisory.statusAsOf, statement: r.advisory.statement,
      placement: r.advisory.placement.map(p => ({
        ...p, rungControls: p.rungControls.map(x => ({ rung: x.rung, control: x.control, status: word(x.state) })),
        options: p.options.filter(cleared).map(noClaims), alternatives: p.alternatives.filter(cleared).map(noClaims), r4Facts: p.r4Facts.filter(cleared).map(noClaims),
        actions: p.actions.filter(cleared).map(noEntry)
      })),
      technical: r.advisory.technical.filter(cleared).map(noEntry)
    }
  };
}

export type SovereignIqV4ClientResult = ReturnType<typeof clientView>;
