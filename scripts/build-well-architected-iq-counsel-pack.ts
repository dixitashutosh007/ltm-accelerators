/**
 * Writes the counsel pack for the Well-Architected IQ BFSI overlay (W5, decision T10):
 * docs/well-architected-iq/counsel/W5-COUNSEL-PACK.md.
 *
 * The pack is generated from the overlay file, the engine rules, the claims register and rendered reports, so the text
 * counsel reviews is the text the product prints. Rebuild it after any change to those files:
 *   npm run build:well-architected-iq-counsel-pack
 * Each item has an id (A1, R-EU_DORA, M12 ...) so counsel can answer item by item.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { catalogue, evaluateWellArchitectedIq, type WaiqInput } from '../packages/engine-core/src/accelerators/well-architected-iq';
import { BFSI, regimeName, regimeCitation, mappingRaises } from '../packages/engine-core/src/accelerators/well-architected-iq/overlay';
import { wellArchitectedIqReport } from '../packages/engine-core/src/accelerators/well-architected-iq/report';
import rules from '../packages/engine-core/src/accelerators/well-architected-iq/engine-rules.json' with { type: 'json' };
import type { Block, Seg } from '../packages/engine-core/src/report/model';
import register from '../packages/engine-core/src/claims/claims-register.json' with { type: 'json' };
import { BFSI_SCENARIOS } from '../packages/engine-core/test/fixtures/well-architected-iq-scenarios';

const out = fileURLToPath(new URL('../docs/well-architected-iq/counsel/W5-COUNSEL-PACK.md', import.meta.url));
const DATE = '2026-12-26';
const CLAIM = new Map<string, any>((register as any).claims.map((c: any) => [c.id, c]));
const TITLE = new Map<string, string>([...catalogue.controls, ...BFSI.controls.map(c => c.control)].map(c => [c.id, c.title]));
const commit = (() => { try { return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim(); } catch { return 'unknown'; } })();

const cell = (t: unknown) => String(t ?? '').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
const table = (head: string[], rows: unknown[][]) =>
  [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map(r => `| ${r.map(cell).join(' | ')} |`)].join('\n');
const status = (id: string) => CLAIM.get(id)?.verification ?? 'missing';
const claimRefs = (ids: string[]) => ids.map(id => `${id} (${status(id)})`).join(', ');
const MARKET: Record<string, string> = { eu: 'European Union', uk: 'United Kingdom', us: 'United States', sa: 'Saudi Arabia', ae: 'United Arab Emirates', qa: 'Qatar', all: 'All markets', 'mea-other': 'Other Middle East and Africa' };
const when = (w: Record<string, string[] | undefined>) => Object.entries(w).map(([k, v]) => `${k}: ${(v ?? []).join(', ')}`).join('; ') || 'every firm in the sector in this market';

const N: Record<string, string> = (rules as any).notices;
const L: string[] = [];
const p = (...xs: string[]) => xs.forEach(x => L.push(x, ''));

p('# Counsel pack: Well-Architected IQ BFSI overlay',
  `Generated ${DATE} from commit ${commit} by \`npm run build:well-architected-iq-counsel-pack\`. Overlay ${BFSI.overlayVersion}, status **${BFSI.status}**. Engine notice review: **${N.counselReview}**.`,
  '**Confidential: LTM internal and counsel only. Draft for legal review, not for clients.**');

p('## How to use this pack',
  '**What it is.** Well-Architected IQ reviews a client\'s cloud estate across AWS, Azure, Google Cloud and OCI. For banks, insurers and other financial firms, a regulatory overlay maps the controls we assess to the regulatory clauses they help meet, in the EU, the UK, the US and Saudi Arabia. The UAE and Qatar are recorded but not assessed. The overlay never says a client complies: it says a control *helps meet* a clause, and every edition carries a "not a compliance verdict, not legal advice" notice.',
  '**Decision rules counsel is reviewing (owner decisions T1–T12 and X1–X16):**',
  '- *Raised target.* Where a binding clause asks for more than our default target of level 3, the target rises (to 4).',
  '- *Raised severity (T8, narrowed by X5).* A finding moves up one band (High can become Critical) only when the control is at level 1 or below and the mapped clause (a) belongs to a regime the client\'s set-up answers select, (b) binds without a condition we do not ask about, and (c) has a full fit or is marked as the control\'s core clause.',
  '- *Assumed regime (T6).* When a set-up answer is missing, every regime that might apply is shown and marked "assumed". An assumed regime never raises severity.',
  '- *Fit.* "Most of it" (full): the control\'s level-3 anchor addresses every element of the clause, within the cloud estate assessed. "Part of it" (partial): other measures are needed too.',
  '- *Scores.* The overlay never changes a pillar score; its own five controls (BFSI-01 to 05) are kept out of pillar scores.',
  '**What we ask.** For each item, reply with its id and one of: *Approve*, *Change* (with wording), or *Remove*. Section 1 holds the judgement calls; sections 2 to 7 hold the client-visible text; section 8 shows rendered client text; the annex lists every claim with its source.',
  '**Claim status codes.** V: verified against the official text. P: primary source given, article not re-read. S: secondary source only. COUNSEL: reviewed by counsel.',
  '**Release.** When counsel approves, the owner releases overlay 1.0.0 and sets the notice review to approved. Until then client editions are held as internal pilots.');

p('## 1. Questions for counsel (judgement calls)');
const Q: Array<[string, string]> = [
  ['Severity rule', 'Is the X5 rule (section "How to use") a fair basis for calling a gap Critical? In particular: High can rise to Critical for a binding clause at level 1 or below (B4); partial fits raise only where marked core (see "Raises" in section 4).'],
  ['SAMA binding grade', 'SAMA\'s Cyber Security, BCM and Outsourcing frameworks are written in "should" language but are graded binding here; the Ethical Red Teaming Framework, in the same register, is graded guidance. How does SAMA enforce these frameworks, and are the grades right (S15)?'],
  ['Rule behind guidance', 'PRA Rulebook Notifications 2.3(1)(e) is mapped as binding although it sits under the PRA SS2/21 regime, which is graded guidance (M-row marked binding). Is that presentation acceptable?'],
  ['PCI DSS', 'PCI DSS is graded non-binding (an industry standard that binds through card-scheme contracts) and never raises severity. Agree?'],
  ['Scope assumptions', 'UK operational resilience is marked assumed for an FCA-only firm until it confirms SYSC 15A scope; DORA is marked assumed for entity type "other" (Art. 2(3) exclusions). Agree with both, and with the DORA reason text asking the client to confirm Art. 2 scope?'],
  ['DORA Art. 26', 'TLPT is shown with the condition "only if the competent authority has identified the entity" and never raises severity. Should the set-up ask the identification question instead?'],
  ['DORA proportionality', 'For the simplified framework (Art. 16) the overlay drops the Art. 11–12 and RTS 2024/1774 mappings and the REL-04 target; for microenterprises it drops the Art. 12(4) mapping and REL-04 target. Is this the right reading of Art. 16 and the RTS\'s Title III?'],
  ['NIS2 and the CTP regime', 'NIS2 is not applied because DORA is lex specialis (Art. 1(2), recital 16). The UK critical third parties regime is not applied because it binds designated providers. Agree?'],
  ['US scope', 'The FTC Safeguards Rule is applied only to firms naming the FTC as supervisor; banks get the 36-hour notice rule (12 CFR 53.3 and equivalents) and the bank information security guidelines are listed as not assessed. SEC cyber disclosure applies only when the client says it is an SEC registrant. Agree?'],
  ['EBA guidelines', 'The 2026 EBA third-party risk guidelines are shown as "not yet applicable" for planning, with the 2019 outsourcing guidelines listed as not assessed. Is showing them helpful or misleading?'],
  ['UAE and Qatar', 'For the UAE and Qatar the product gives no regulatory content beyond "not assessed … take local advice", and PCI DSS is not applied for a client recorded only there. Is that the intended position?'],
  ['Language', 'SAMA and NCA rows are paraphrased from the English texts. Under T9 the Arabic text may be authoritative. Is an English-text caveat needed in client editions?'],
  ['SAMA CSF 3.3.15', 'Incident notice is shown as "immediately" for medium and high incidents. Is there any later SAMA instruction setting a timed deadline?'],
  ['Disclaimer', 'Is the verdict notice (A1) sufficient for all six markets, and does the "Regulatory reference" column in the findings appendix and backlog CSV need its own qualifier?'],
  ['Wording style', 'Are "helps meet", "Most of it / Part of it" and "Closing this helps meet:" acceptable formulations?']
];
p(table(['Id', 'Topic', 'Question'], Q.map(([t, q], i) => [`Q${i + 1}`, t, q])));

p('## 2. Notices and framing text',
  'Shown in both editions unless stated. Text in braces is filled in at report time.');
const notices: Array<[string, string, string]> = [
  ['verdict', 'Every edition, coverage callout', N.verdict],
  ['coverage', 'Coverage statement, when no overlay applies', N.coverage],
  ['coverageOverlay', 'Coverage statement, when an overlay applies', N.coverageOverlay],
  ['overlays', 'Industry or market recorded, nothing applied', N.overlays],
  ['overlaysPartial', 'Some recorded items not applied', N.overlaysPartial],
  ['gccNotCovered', 'GCC markets Sovereign IQ does not cover', N.gccNotCovered],
  ...Object.entries(BFSI.notices).map(([k, v]) => [`overlay.${k}`, 'BFSI overlay', v] as [string, string, string]),
  ['report.complianceIntro', 'Compliance view intro (report)', 'The banking, financial services and insurance overlay maps the controls asked in this review to the clauses they help meet. A control that helps meet a clause does not by itself meet it, and a level at or above target is not a finding of compliance. Scores are not changed by the overlay; targets rise only where a cited binding clause asks for more. The overlay\'s own controls are planned like any other but kept out of the pillar scores, so scores stay comparable across industries.'],
  ['report.fitLegend', 'Under every clause table', 'How much of the clause the control addresses: "Most of it" means the control\'s level-3 anchor addresses every element of the clause, within the cloud estate assessed; "Part of it" means other measures are needed too. Level against target is the lowest known level across the clouds, "(all clouds)" when they are level; a control answered once for the estate has no suffix.'],
  ['report.unscored', 'Pillar tables, priority list, page', 'Regulatory overlay control, not in the pillar score'],
  ['report.findingLabel', 'Page, under a finding', 'Closing this helps meet: {clauses} (severity raised: binding clause)'],
  ['report.methodology', 'Methodology', 'A regulatory overlay raises targets and, for a binding clause the set-up answers select, severity; its own controls are planned like any other but kept out of the pillar scores, so scores stay comparable across industries.']
];
p(table(['Id', 'Key', 'Where shown', 'Text'], notices.map(([k, w, t], i) => [`A${i + 1}`, k, w, t])));

p('## 3. Regimes', 'One row per regime the overlay can apply. "Applies when" uses the set-up answers; a missing answer applies the regime as assumed.');
p(table(['Id', 'Regime', 'Market', 'Grade', 'Applies when', 'Reason shown', 'Citation', 'Claims'], BFSI.regimes.map(r => [
  `R-${r.regime}`, regimeName(BFSI, r.regime), MARKET[r.market] ?? r.market,
  r.pending ? 'not yet applicable' : r.binding ? 'binding' : 'guidance or standard',
  when(r.appliesWhen as any) + (r.assumeIfOnly ? `; assumed when ${r.assumeIfOnly.because}` : ''),
  r.reason, regimeCitation(BFSI, r.regime)?.text ?? '', claimRefs(r.claims)])));

p('## 4. Clause mappings', 'Each row says the control *helps meet* the clause. "Raises" shows whether the row can raise severity under the X5 rule when its regime is answered. "Left out when" names set-up answers that remove the row.');
BFSI.mappings.forEach((m, i) => ((m as any).__id = `M${i + 1}`));
for (const r of BFSI.regimes) {
  const rows = BFSI.mappings.filter(m => m.regime === r.regime);
  if (!rows.length) continue;
  p(`### ${MARKET[r.market] ?? r.market}: ${regimeName(BFSI, r.regime)}`);
  p(table(['Id', 'Control', 'Clause', 'What the control helps meet', 'Fit', 'Raises', 'Condition / left out when', 'Claims'], rows.map(m => [
    (m as any).__id, `${m.control} ${TITLE.get(m.control) ?? ''}`, m.clause, m.helps, m.fit === 'full' ? 'Most of it' : 'Part of it',
    mappingRaises(m, { binding: r.binding, basis: 'answered', pending: !!r.pending }) ? 'yes' : 'no',
    [m.condition, m.notWhen?.doraScope ? `left out for DORA ${m.notWhen.doraScope.join(', ')}` : '', m.binding !== undefined && m.binding !== r.binding ? `graded ${m.binding ? 'binding' : 'guidance'} (regime differs)` : ''].filter(Boolean).join('; '),
    claimRefs(m.claims)])));
}

p('## 5. Raised targets and plan dependencies');
p(table(['Id', 'Control', 'Target', 'Regime', 'Clause', 'Reason shown', 'Left out when', 'Claims'], BFSI.targets.map((t, i) => [
  `T${i + 1}`, `${t.control} ${TITLE.get(t.control)}`, t.level, regimeName(BFSI, t.regime), t.clause, t.reason, t.notWhen?.doraScope?.join(', ') ?? '', claimRefs(t.claims)])));
p(table(['Id', 'Control waits for', 'Before', 'When these regimes apply', 'Reason (consultant plan)'], (BFSI.dependencies ?? []).map((d, i) => [
  `D${i + 1}`, `${d.after} ${TITLE.get(d.after)}`, `${d.control} ${TITLE.get(d.control)}`, d.regimes.map(g => regimeName(BFSI, g)).join('; '), d.reason])));

p('## 6. Not assessed', 'Listed in the coverage statement of every edition for the markets recorded.');
p(table(['Id', 'Market', 'What', 'Reason shown'], BFSI.notAssessed.map((n, i) => [`N${i + 1}`, MARKET[n.market] ?? n.market, n.what, n.reason])));

p('## 7. Overlay controls (BFSI-01 to 05)', 'Client-visible: title, statement, why it matters, the five maturity anchors (also the question options), and the gap and action in the roadmap.');
for (const { control: c, question: q, delivery: d } of BFSI.controls) {
  p(`### ${c.id} ${c.title}`);
  p(table(['Field', 'Text'], [
    ['Statement', c.statement], ['Why it matters', c.whyItMatters], ['Question', q.text],
    ...c.maturity.map(m => [`Level ${m.level}`, m.anchor]),
    ['Gap', d.gap], ['Action', d.action], ['Decision', d.decision], ['Risk', d.risk], ['Owner role', d.ownerRole], ['Claims', claimRefs(c.claims ?? [])]
  ]));
}

p('## 8. Rendered client text', 'The text the client edition prints for reference scenarios, block by block; line breaks inside a cell are shown as " — ". Answers cycle through levels 0 to 4, so these are not real clients.');
const opts = { client: 'Example Bank', preparedBy: 'A Consultant', reviewedBy: 'A Reviewer', dataProvidedBy: 'Example Bank', view: 'client' as const };
const sectionText = (name: string, id: string) => {
  const i = Object.entries(BFSI_SCENARIOS).find(([k]) => k.startsWith(name))![1] as WaiqInput;
  const doc = wellArchitectedIqReport(evaluateWellArchitectedIq({ ...i, assessedOn: DATE }), opts);
  const s = doc.sections.find(x => x.id === id);
  if (!s) return '(section not present)';
  // One block at a time, so paragraphs, list items and table rows stay apart (markdown, as counsel reads it).
  const segs = (xs: Seg[]) => xs.map(x => (typeof x === 'string' ? x : x.text)).join('').replace(/\s*\n\s*/g, ' — ').trim();
  return s.blocks.map((b: Block) => b.kind === 'paragraph' || b.kind === 'callout' ? segs(b.segs)
    : b.kind === 'subheading' ? `**${b.text}**`
    : b.kind === 'list' ? b.items.map(i => `- ${segs(i)}`).join('\n')
    : b.kind === 'table' ? table(b.head, b.rows.map(r => r.map(segs)))
    : `(${b.kind} block)`).join('\n\n');
};
for (const [name, id, label] of [
  ['WS25', 'compliance', 'WS25 EU bank: compliance view'], ['WS27', 'compliance', 'WS27 US bank (NYDFS): compliance view'],
  ['WS28', 'overlay', 'WS28 Saudi bank: executive brief, regulatory overlay section'], ['WS29', 'compliance', 'WS29 UAE bank (not assessed): coverage']
] as const) p(`### ${label}`, sectionText(name, id));

p('## Annex: claims cited by the overlay', 'Every claim the overlay cites, with the source counsel can check. Rows below V are listed first.');
const cited = [...new Set(JSON.stringify(BFSI).match(/CLM-[A-Z]+-\d+/g) ?? [])];
const order = (id: string) => (status(id) === 'V' || status(id) === 'COUNSEL' ? 1 : 0);
cited.sort((a, b) => order(a) - order(b) || a.localeCompare(b));
p(table(['Claim', 'Status', 'Statement', 'Source', 'Article', 'Checked'], cited.map(id => {
  const c = CLAIM.get(id) ?? {};
  return [id, status(id), c.statement, c.source?.url ?? '', c.source?.article ?? '', c.checkedOn ?? ''];
})));
p('**Not read at the primary source in this edition**: the banking agencies\' Interagency Guidelines Establishing Information Security Standards (12 CFR 30 Appendix B and equivalents), and the Solvency II firms\' Operational Resilience Part of the PRA Rulebook. The FCA Handbook (SYSC 15A) could not be read automatically; the SYSC claims were read on 28 Oct 2026. sec.gov refuses automated readers that do not give contact details, so Regulation S-P was read in the Federal Register text at govinfo.');

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, L.join('\n').replace(/\n{3,}/g, '\n\n'));
console.log(`Wrote ${out}`);
