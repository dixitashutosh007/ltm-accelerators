# Well-Architected IQ W2 calibration: strategy lead

**Date:** 21 Dec 2026  **Reviewer:** strategy-lead (agent). This review advises. The product owner decides.
**Inputs:** engine 0.1.0, rules 0.1.0, catalogue 0.4.0, goldens WS1–WS9, claims CLM-WAF-006 to 011. Case letters below refer to scratch runs in `/tmp/claude-0/s/997277037040/scratchpad/exp.ts`. Nothing else was changed.
**Sources:** every constant below is an LTM heuristic (UNSOURCED, per CLM-WAF-006 to 011). No regulatory or market statement is made. The NIST AI RMF sites were unreachable from this session, so CAL-STL-02 rests on the catalogue's own anchors.

## 1. Verdict

**Calibrated with changes.** Control-level scoring, the weakest-link cap, the AIR-08 fold and the pilots profile behave as designed. But a client running AI in production with no AI inventory and no record of where its data goes still scores 2.1 for AI readiness and 2.9 overall. Executive mode can show High confidence after only 22 of 64 controls. Unasked and Unknown questions also lead the top-five findings. Fix the four "must" findings below before any score reaches a client.

## 2. Constants in scope

| Constant | Current | Keep / change | Proposed | Reason | Effect on goldens |
|---|---|---|---|---|---|
| What the overall score averages | Equal mean of rated pillars, AIR included when assessed | **Change** | Headline 1: **core posture**, the equal mean of the 7 non-AI pillars. Headline 2: **AI readiness**, shown separately with its profile. Never average the two | With AIR averaged in, the overall depends on the AI profile rather than the estate. With identical answers, a client moved from 3.0 to 2.8 when only `aiUse` changed (`exp.ts`, case A). | Core / AI: WS1 1.7 / 1.7; WS2 2.0 / 2.1; WS4 about 1.9 / 2.3 (was 2.0); WS5 0 / 0; WS6 4 / 4; WS8 2.5 / 2.5; WS9 2.9 / 3.0. WS3 and WS7 unchanged |
| Weakest link in AIR | Only weight-3 controls cap, and AIR has none, so AIR can never be capped | **Change** | When AIR is scored (pilots, production or unknown), AIR-03 or AIR-07 at level 0, Unknown or blank caps AIR at 2.0 | AIR-03 level 0 means "no record of which AI services are used or what data they receive". Today that answer plus no AI governance gives AIR 2.1, and 2.9 when all other AIR controls are at 4 (`exp.ts`, case C) | None among WS1–WS9 (WS5 AIR is already 0). New RS-A |
| Pilots profile | AIR-01, 02, 03, 07 scored; the rest are advice | Keep | Label the score "AI readiness (pilot profile, 4 of 9 controls)" | A fair test of readiness to start, not to run. The same answers give pilot 3.0 and production 2.1 (case B), so scores must not be compared across profiles | Label only |
| `aiUse: unknown` | All nine scored; Unknown counts as risk | Keep scoring; change findings | Cap AIR-07 at level 1. Fold the Unknown findings for the other AIR controls into one AIR-07 finding (`alsoCovers`) | An organisation that cannot say whether it uses AI has no complete inventory. Today that produces 9 AI findings, 5 of them Critical, from one cause (case H). The scores do not change | WS5: 9 AIR findings become 1 |
| AIR-08 fold into COST-01 | Fold while COST-01 is at level 1 or below | Keep | — | Works: one High COST-01 finding with `+AIR-08` (case I) | None |
| AUTO-07 target | 3 ("correlation and noise reduction across tools") | Change (consider) | Target 2 ("anomaly detection on key metrics") | Level 0 today raises a Medium finding whose next step is to trial ML tooling (WS1). That reads as tool-selling; ML correlation is an option, not a baseline | WS1 AUTO-07 finding stays Medium (priority 2, was 3). Goldens with AUTO-07 at 2 lose a finding |
| AUTO-07 weight | 1 | Keep | — | It moves AUTO by at most 0.2 (case "AUTO-07=0": 3.0 to 2.8) | None |
| AUTO-08 weight | 2 | Keep | Add an option "Not used; not blocked or checked" at level 1 | The help text sends the most common real answer to Unknown, which is Critical (priority 6). In executive mode that one answer drops the overall confidence to Low (case G: 0.48). Level 1 still gives a High finding (priority 4) | WS1–WS9 unchanged (no golden uses this answer) |
| Confidence band, Medium | 0.5, which is exactly the stated-only value | Change (should) | 0.4 | Stated-only sits exactly on the boundary, so one weight-2 Unknown turns the headline Low (case G); real assessments would almost always read Low. The weight-3 rule keeps serious gaps Low | Overall bands unchanged in all nine. Pillar bands: WS1 OPS, AUTO, AIR Low to Medium; WS3 REL, AUTO Low to Medium |
| Executive-mode confidence | Same scale; all documents give High 0.8 | **Change** | Executive mode cannot exceed Medium. Label the result "Indicative: 22 of 64 controls, 47 of 110 control weight asked" | 22 documented answers reach High while 42 controls were never asked (`exp.ts`, case D) | None (WS4 is already Medium). New RS-C |
| Minimum to rate a pillar | 50% of in-scope weight | Keep, and add a floor | At least 2 scored controls | In executive mode with workload scope under pilots, AIR is rated on AIR-03 alone (case E). That breaks CLM-WAF-003's "at least two per pillar" | None in goldens |
| Severity bands | Critical 6+, High 4–5, Medium 2–3, Low 1 | Keep | Presentation change only (CAL-STL-05) | They rank sensibly. The problem is which items reach the top five | — |

## 3. Per-scenario judgement: would I put the headline and top five in a board pack?

- **WS1 (AWS estate, workshop, mixed): no, not as built.** The headline "1.7, Low" is honest. But three of the top five are Unknown (REL-04, SEC-09, AIR-06), and a *Not answered* AUTO-01 is ranked Critical at number six. The top five confirmed gaps would be REL-03, SEC-03, PERF-01, SEC-05 and COST-03. That set is credible.
- **WS2 (AWS 60%, Azure 40%): headline no, top five yes.** "2.0, Medium" hides an Azure estate averaging 0.8 across its pillars against AWS at 2.8. The top five (Azure REL-11, SEC-02, SEC-07, SEC-09, SEC-12) are exactly right.
- **WS3 (workload, no AI): no.** Three of the top five are blanks, and the first is SEC-03 "Not answered".
- **WS4 (executive, GCC bank, pilots): yes, with a label.** The top five (SEC-09, AUTO-08, OPS-07, PERF-01, REL-01) are decision-useful for a CIO. AUTO-08 at number two is fair for a "rules written, not enforced" answer. But the 2.0 is lifted by an AI readiness score built from three questions, and "Medium" needs the "indicative" label and the coverage share.
- **WS5 (all Unknown): no.** "0.0" with 37 Critical findings misreads. The message is "this could not be assessed". Show "Insufficient information to score" when Unknown and blank answers exceed half the asked weight, and keep 0 in the consultant view (CAL-STL-08b).
- **WS6 (all top, documents): yes.** 4.0 and High with document evidence and no findings.
- **WS7 (batch workload, N/A): yes.** 3.0 and Medium, with no findings and every N/A explained.
- **WS8 (AI pilots): yes, with the profile label.** No Critical findings. AIR-01 and AIR-03 in the top five are proportionate. The five advice items (AIR-04, 05, 06, 08, 09) are the best strategy output in the set: a ready "before you go to production" stage for the roadmap.
- **WS9 (REL-01 at 1, DR at 4): headline yes, top five no.** Three findings share one cause, the REL-01 rule. The REL-04 finding's "today" text quotes the level-4 anchor next to a Medium severity, which a board would find contradictory.

The goldens are arithmetic answer patterns: they prove the mechanics, not the credibility of a headline. Section 5 adds four targeted scenarios.

## 4. Findings

**CAL-STL-01 (must): split the headline into core posture and AI readiness.** Compute `overall` over the 7 non-AI pillars, and add `aiReadiness { score, confidence, profile, controlsScored }`, which is never averaged in. The coverage statement keeps "AI readiness not assessed" for `none`. CLM-WAF-010 is amended to match.

**CAL-STL-02 (must): give AIR a weakest link.** Add `weakestLink.alsoControls: ["AIR-03", "AIR-07"]` in `engine-rules.json`, applied whenever AIR is scored, at the same 2.0 cap and with the report naming the control. Weights stay as they are, so pillar means and priorities do not move. Raising both to weight 3 would also make level 1 Critical, which is too harsh for pilots. This needs a new claim, or a CLM-WAF-007 amendment.

**CAL-STL-03 (must): make executive confidence honest.** Cap executive-mode confidence at Medium. Put the coverage share next to every executive headline (asked controls and weight, from `coverage`). CLM-WAF-008 is amended.

**CAL-STL-04 (must): no blanks in client output.** `clientView` should refuse, or watermark the result as a draft, while any asked question is blank. The consultant answers it or records Unknown.

**CAL-STL-05 (should): rank confirmed gaps before unknowns.** Scores are unchanged (D1 stands). At equal priority, sort `answer: level` before Unknown. In the report, show Unknowns as a separate block, "What the organisation could not confirm". The "top five" is drawn from confirmed gaps, plus any weight-3 Unknown.

**CAL-STL-06 (should): Medium confidence from 0.4.** See section 2. The Low-when-weight-3-Unknown rule stays.

**CAL-STL-07 (should): flag the headline, don't just average it.** Next to the core score, the engine returns the number of pillars below target, the pillars held by a cap with the control that holds each one, and, for multi-cloud, a per-cloud core score. Example: four weight-3 controls at 0 with everything else at 4 gives 3.5 overall (`exp.ts`, case F). That must read "3.5; security held at 2.0 by SEC-02 and SEC-07; reliability held at 2.0 by REL-03 and REL-04". No cap on the overall itself: that would penalise one gap twice.

**CAL-STL-08 (should): `aiUse: unknown` and all-Unknown results.** (a) Apply the AIR-07 cap at level 1 and fold the AIR Unknown findings into AIR-07, as in section 2. (b) When Unknown plus blank exceed 50% of the asked weight, the client headline reads "Insufficient information to score". The numeric 0 stays in the consultant view.

**CAL-STL-09 (should): AUTO-08 "not used, not blocked" option.** Add an option at level 1: "Not used in operations as far as known; not blocked or checked". Change the help text so that Unknown means "cannot say". The W1 decision (STL-05) stands: N/A is still only for an enforced decision. This is a catalogue change for the owner and cloud-modernization-lead.

**CAL-STL-10 (should): at least two controls to rate a pillar.** Add `rollup.minScoredControls: 2`. In executive mode with workload scope under pilots, AIR then shows "Not rated (1 control)" with the AIR-03 finding still listed. Alternatively, swap AIR-02 for the excluded AIR-06 in that set, which keeps 18 questions.

**CAL-STL-11 (should): AI on some clouds only.** A two-cloud estate with AI only on Azure must still answer AIR for AWS. Allow `na` on AIR questions per cloud (`byCloud`) with the rationale "No AI workloads in this cloud".

**CAL-STL-12 (consider): AUTO-07 target 2.** Use a per-control target override in `engine-rules.json` with its own claim. This anticipates the W5 overlays (D5) for one control.

**CAL-STL-13 (consider): one cause, one finding for the REL-01 rule.** Fold capped REL-04 and REL-11 findings into REL-01, as AIR-08 folds into COST-01. Show the stated level separately, for example: "Stated: tested yearly…; counted at level 2 until objectives are agreed". This is for resilience-lead to confirm.

**CAL-STL-14 (should, W4): from findings to a strategy deliverable.** (a) Merge multi-cloud findings per control (89 become 64 in WS2) and group them into roadmap themes mapped to S5 offerings. (b) Label "works well" items backed only by what the client stated: all 18 in WS1 are stated-only. (c) Make the pilots advice list the "before production" roadmap stage. Route AIR-01 and AIR-07 gaps to AI Readiness IQ and the Data and AI advisory offering, AIR-03, AIR-06 and AUTO-08 to AI platform implementation, and AIR-04 and AIR-09 to an MLOps or GenAIOps platform. STL-22 is still open.

## 5. Additional reference scenarios

Each: one cloud, workshop unless stated, assessed 21 Dec 2026, every answer stated unless stated.

- **RS-A "AI in production without governance".** Azure, estate, `aiUse: production`. AIR-03-Q1 = o0, AIR-07-Q1 = o0, every other question at level 3. *Today:* overall 2.9 Medium, AIR 2.1, two Critical findings. *Expected after CAL-STL-01 and 02:* core 3.0 Medium; AI readiness 2.0, held by AIR-03 and AIR-07 (production profile); top two findings AIR-03 and AIR-07, both Critical.
- **RS-B "Pilot and production pair".** AWS, estate, identical answers in two runs, `aiUse` pilots and then production. AIR-01, 02, 03 and 07 at level 3, AIR-04, 05, 06, 08 and 09 at level 1, everything else at 3. *Expected:* core 3.0 in both runs. AI readiness 3.0 (pilot profile, 4 of 9) and 2.1 (production profile, 9 of 9). Five advice items in the pilot run, five findings in the production run.
- **RS-C "Executive with documents".** AWS, executive, estate, `aiUse: production`. All 22 questions at level 3 with documents. *Today:* 3.0 High 0.8. *Expected:* 3.0 Medium, "Indicative: 22 of 64 controls, 47 of 110 weight".
- **RS-D "Agents not checked".** AWS, executive, estate, `aiUse: pilots`. AUTO-08-Q1 = unknown, all others at level 3. *Today:* overall 2.9, confidence Low 0.48, one Critical finding (AUTO-08). *Expected with CAL-STL-06:* confidence Medium. With the CAL-STL-09 answer used instead: AUTO-08 at level 1 and a High finding.

## 6. Decisions for the owner

| # | Decision | Options | Recommended default |
|---|---|---|---|
| CD-1 | What does the headline average? | (a) Core posture (7 pillars) plus a separate AI readiness score; (b) keep AIR averaged in, with a profile note | **(a)** |
| CD-2 | How does AIR get a weakest link? | (a) Cap-only list AIR-03 and AIR-07 in the rules; (b) raise both to weight 3; (c) none | **(a)** |
| CD-3 | Executive-mode confidence | (a) At most Medium, labelled "indicative", with coverage share; (b) as now | **(a)** |
| CD-4 | Blanks in client output | (a) Client view blocked or watermarked while blanks remain; (b) listed separately | **(a)** |
| CD-5 | Unknowns in the top five | (a) Confirmed gaps first; Unknowns in their own block; (b) as now | **(a)** |
| CD-6 | Medium confidence threshold | (a) 0.4; (b) keep 0.5 | **(a)** |
| CD-7 | `aiUse: unknown` | (a) Cap AIR-07 at 1 and fold the AIR Unknown findings; (b) as now | **(a)** |
| CD-8 | AUTO-08 answer for "not used, not checked" | (a) New option at level 1; (b) keep it as Unknown | **(a)** |
| CD-9 | Pillar rating floor | (a) At least 2 scored controls; (b) swap AIR-02 into the workload executive pilots set; (c) as now | **(a)** |
| CD-10 | AIR per cloud | (a) Allow N/A per cloud on AIR questions with a rationale; (b) `aiUse` per cloud | **(a)** |
| CD-11 | AUTO-07 target | (a) 2 now; (b) 3 until W5 | **(a)**, a low-stakes choice |

Adopted changes need regenerated goldens with diffs explained (AGENT.md rule 3) and claim updates for CAL-STL-01, 02, 03, 06 and 12.
