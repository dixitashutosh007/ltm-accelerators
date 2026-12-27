# Well-Architected IQ W2 scenario review: strategy lead

**Date:** 21 Dec 2026  **Reviewer:** strategy-lead (agent). This review advises; the product owner decides.
**Inputs:** engine 0.2.0, rules 0.2.0, catalogue 0.5.0, goldens WS1–WS19, `evaluate.ts`, `client-view.ts`, `app.js`. Probes: `/tmp/claude-0/s/997277037040/scratchpad/stl-scen/`. Constants are LTM heuristics (CLM-WAF-006 to 012); no regulatory or market statement is made.

## 1. Verdict

**Sign off with changes.** Thirteen of my fourteen findings are built or deliberately deferred, and 17 of 19 scenarios could go into a board pack with at most a note; three "must" items (0.0 scores undoing "insufficient information" in WS5 and WS19, and internal codes in client text) must be fixed before any score reaches a client.

## 2. Implementation check

| Finding | Built as intended? | Difference and whether it matters |
|---|---|---|
| CAL-STL-01 core / AI split | Yes | The AI card omits "of 9" and the warning that profiles are not comparable. Minor |
| 02 AIR weakest link | Yes, stricter (K3/K4) | WS18 gives 1.5 (stacked), not my 2.0. Acceptable; level 1 stays High |
| 03 executive ceiling and coverage | Yes, for core posture | The AI card has no "indicative" label and no coverage figure (SCN-STL-05) |
| 04 no blanks in client output | Yes (K2, 409 on the client view) | — |
| 05 confirmed gaps before Unknowns | Partly | Only the tie-break is built. Weight-2 Unknowns still reach the top five (WS10), and there is no separate "could not confirm" block (SCN-STL-07) |
| 06 Medium from 0.4 | Yes | — |
| 07 guards beside the headline | Yes | Ties name a pillar at random (SCN-STL-04). Multi-cloud caps do not name the cloud (SCN-STL-08) |
| 08a `aiUse: unknown` cap and fold | Yes | The fold text is not fit for clients (SCN-STL-03) |
| 08b insufficient information | Headline only | Pillar scores, AI readiness and guards still show (SCN-STL-01/02); the share counts AI questions (SCN-STL-06) |
| 09 AUTO-08 option | Yes (`o5`, level 1) | Executive probe: Medium 0.48, High finding, as intended |
| 10 two-control floor | Yes | WS17 sustainability not rated after one N/A. Correct |
| 11 AIR N/A per cloud | Yes (`perCloudOnly`) | — |
| 12 AUTO-07 target 2 | Yes | — |
| 13 REL-01 fold | Not adopted ("consider") | WS9's "Stated … counted at level 2" removes the contradiction; three findings remain. W4 themes |
| 14 strategy deliverable | Deferred to W4. Part (b) built as K8 | — |

## 3. Scenario table: headline and top five in a board pack?

| WS | Verdict | Reason |
|---|---|---|
| 1 | Yes, with a note | 1.7 Low is honest. Two weight-3 Unknowns lead; they need a "could not confirm" label. Blocked until 4 blanks are answered |
| 2 | Yes, with a note | "By cloud: AWS 2.8 · Azure 0.8" fixes my earlier objection. 88 findings need the W4 merge |
| 3 | Yes, with a note | Once blanks are answered; confirmed gaps lead |
| 4 | Yes, with a note | All pillars at 2.0, yet "Lowest pillar: Operational excellence". AI readiness 2.0 Medium rests on 3 questions, unlabelled |
| 5 | **No** | The client view still shows 0.0 for every pillar, AI readiness 0.0, "Lowest pillar … 0.0", "7 of 7 below target", and 56 Unknown findings (13 Critical) |
| 6 | Yes, with a note | "Lowest pillar: Operational excellence 4.0" when all pillars tie |
| 7 | Yes, with a note | Same tie wording |
| 8 | Yes | No Criticals; the AI advice block reads as the before-production stage |
| 9 | Yes, with a note | The stated/counted wording works. One cause still gives three findings |
| 10 | Yes, with a note | Two Unknowns at weight 2 (SEC-01, REL-10) rank third and fourth, ahead of confirmed gaps |
| 11 | Yes, with a note | 3.7 High with the guard "Security held at 2.0 by SEC-02". The guard should say Azure |
| 12 | Yes | 3.8, security held at 2.5 by SEC-02 |
| 13 | Yes | Operations cap shows |
| 14 | Yes, with a note | Low confidence, correctly. AI readiness 2.7 on 3 questions with no indicative label |
| 15 | Yes | Reliability held at 2.0 by REL-03 and REL-04 |
| 16 | Yes, with a note | Top five all cost, apt for a crawl estate; 63 findings need W4 themes |
| 17 | Yes, with a note | Ties; "No control is below its target" after 23 questions overstates |
| 18 | Yes, with a note | AI readiness 1.5, with AIR-03 and AIR-07 as the top two Criticals. The AI card should show the cap |
| 19 | **No** | AI readiness shows "0.0 of 4" (reads as "nothing in place", not "cannot say"). The finding text includes "(CAL-STL-08)" and "scores are not changed", and its next step asks about governance, not the inventory |

## 4. Findings

**SCN-STL-01 (must): "insufficient information" must govern the whole client result.** `clientView` nulls only `overall.score`. Change: when `!overall.sufficient`, also null pillar scores (and per cloud), `lowestPillar`, `belowTarget`, `capped`, `overall.byCloud` and `aiReadiness.score`; the page hides the guards. No golden change (`goldenView` records the consultant result); add a WS5 client-view test.

**SCN-STL-02 (must): AI readiness needs its own sufficiency rule.** Add `aiReadiness.sufficient` and `missingShare`, using the same threshold over AI weight only. The card then reads "Insufficient information to score". With `aiUse: unknown` it adds "the client cannot say whether AI is in use". Golden effect: new fields in every scenario; `false` in WS5 and WS19 (AI missing share 1.00).

**SCN-STL-03 (must): no internal codes in client text.** The `unknownFolds` reason is appended to `today`. Use a client sentence ("The client cannot say whether AI is in use, so the other AI readiness questions could not be answered") and take the next step from the AI-use-unknown dependency ("Establish which AI services and tools are in use…"). `evidenceDiscount` carries "(CAL-RES-04)" in WS1, 2, 3, 10 and 15: not rendered yet, but bound for the PDF. Add a test that no result text matches `CAL-|CLM-|STL-`. No golden change.

**SCN-STL-04 (should): "Lowest pillar" when pillars tie.** Ties name the first pillar in catalogue order, compared on unrounded scores. Change: compare displayed scores (as for the weakest cloud), return `lowest: { pillars, score }`, and show "All rated pillars at 3.0" when all tie. Golden effect: field shape changes everywhere. The text changes in WS4, 5, 6, 7, 17, 18 and 19.

**SCN-STL-05 (should): label AI readiness in executive mode.** Executive estate mode rates it on 3 questions (AIR-02, 03, 07) under every profile; executive workload/production on 2 (AIR-03, 06). The card shows no qualifier. Change: add `indicative` and `coverageShare` to `aiReadiness`; the card shows "Indicative" and "3 of 9 AI readiness controls asked". Golden effect: new fields only.

**SCN-STL-06 (should): measure sufficiency on the headline's own weight.** The share includes AI questions: with 55% of core weight Unknown and AI answered, it reports 48% and shows "1.9 Low". Change: compute it over core pillars only. Golden effect: `missingShare` WS1 0.16→0.15, WS14 0.06→0.07, WS19 0.13→0. No `sufficient` flag changes.

**SCN-STL-07 (should): finish CAL-STL-05 as presentation.** Split findings into "Gaps confirmed" and "What the organisation could not confirm"; capping Unknowns stay in the top five. No golden change.

**SCN-STL-08 (should): show where the cap sits.** `overall.capped[].by` should carry clouds (WS11: "SEC-02 (Azure)"). The AI card should show "Held at 1.5 by AIR-03, AIR-07" (WS18). Golden effect: `overall.capped` shape changes in WS1, 2, 10, 11, 12, 13 and 15.

**SCN-STL-09 (consider): indicative notice arithmetic.** "23 questions covering 45%": the 45% counts core weight only, while the 23 includes the 3 AI questions. Reword to "20 core-posture questions covering 45% …; AI readiness: 3 questions". Text only.

**SCN-STL-10 (consider): readable folds and empty lists.** "Also covers" shows bare IDs; use control names. In executive mode say "No gap among the 23 questions asked". Page only.

## 5. Decisions for the owner

| # | Decision | Options | Recommended default |
|---|---|---|---|
| SD-1 | Client result when information is insufficient | (a) No number anywhere in the client view (SCN-STL-01/02); (b) headline only, as now | **(a)** |
| SD-2 | AI readiness in executive mode | (a) Rate it, labelled indicative with coverage (SCN-STL-05); (b) do not rate it under the production profile in executive mode, list it as "assess in workshop" | **(a)**; revisit after CIO pilots |
| SD-3 | Unknowns in the top five | (a) Presentation split only (SCN-STL-07); (b) change the engine order so non-capping Unknowns rank below confirmed gaps | **(a)**; keeps D1 and the goldens |
| SD-4 | Release gate | (a) Lift the "not for clients" banner after SCN-STL-01 to 03 are built and re-checked on WS5 and WS19; (b) wait for all "should" items too | **(a)** |
