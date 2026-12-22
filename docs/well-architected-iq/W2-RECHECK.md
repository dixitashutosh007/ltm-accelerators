# Well-Architected IQ W2: recheck of the unsigned scenarios

**Date:** 22 Dec 2026. **Reviewed:** engine 0.3.0, rules 0.3.0, catalogue 0.5.1 (commit 5e1a15b), after the scenario review ([W2-SCENARIO-REVIEW.md](W2-SCENARIO-REVIEW.md), V1–V21).
**Reviewers:** the three AI practice-lead agents who did not sign a scenario in the review: strategy (WS5, WS19), cloud and modernization (WS5, WS19), and FinOps and cost (WS16). They advise; the product owner decides. Their reports are in `reviews/w2-recheck/`.

**Status:** all defaults accepted by the owner on 22 Dec 2026 and built (sections 4 and 5). What remains of the release gate is counsel's approval of the notice text (R14).

## 1. Verdict

**All three leads sign. No must items remain.**

| Scenario | Strategy | Cloud | FinOps |
|---|---|---|---|
| WS5 every answer Unknown | Sign | Sign | – |
| WS16 crawl FinOps estate 90/10 | – | – | Sign |
| WS19 client cannot say whether AI is in use | Sign | Sign | – |

- **WS5:** the client view shows no score anywhere and reads "Withheld: insufficient information". The consultant view keeps the arithmetic, labelled as consultant-only.
- **WS19:** core posture 3.0 with nothing missing. The AI readiness score is withheld. The single AI finding is in plain wording, with the next step "Establish which AI services and tools are in use…".
- **WS16:** the Azure commitment gap still ranks first, but it now reads "Affects 10% of cloud spend", above allocation and budgets at 100%. The FinOps lead accepts this as the option they called the minimum before release. The severity step-down stays in W4.
- **Earlier items:** each lead confirmed that their scenario-review items were built as intended. That includes the reversed sort order, which the FinOps lead now agrees with.

**What is left of the release gate (V21):** only counsel's approval of the notice text. All three leads recommend first building the small items marked "should" below. They are page and wording changes, plus one engine bug that affects only the consultant view.

## 2. Findings, consolidated

Where two leads found the same problem, it is one decision here.

| # | Found by | Problem |
|---|---|---|
| R1 | Strategy N3, cloud RCK-CML-02 | The client view shows each finding's priority number ("Critical 9"), a scoring internal. In WS5 it is the only figure left on a page that promises no scores |
| R2 | Cloud RCK-CML-01, FinOps N1 | Cost cap note in a multi-cloud review. WS21 reads "COST-01 on Azure, 10% of spend cannot exceed 2.0" beside cost 3.8, and the data marks a 2.0 cap as binding while the pillar scores 3.8. When both clouds are capped differently, only the lowest cap is named, not the one that drives the score |
| R3 | Strategy N6, cloud RCK-CML-05 | The verdict notice opens "These scores describe…" even when every score is withheld |
| R4 | FinOps N2 | The page does not say how findings are ordered; share of spend does not yet change the order |
| R5 | FinOps N3 | **Bug.** When COST-01 is not answered, the AIR-08 finding is folded into a COST-01 finding that does not exist, so it disappears. The fold lacks the check V13 added for the other folds. Consultant view only, because blanks keep the client view closed |
| R6 | Strategy N2 | The split into "Gaps confirmed" and "Could not confirm" puts every Critical Unknown after all confirmed gaps, Low ones included |
| R7 | Strategy N4 | The AI card says "9 controls scored" when the score is withheld |
| R8 | Strategy N1 | With AI use unknown but some AI questions answered, the folded finding still says the questions "could not be answered", and AIR-07, answered and capped at 1, raises a second finding for the same cause |
| R9 | Strategy N5 | The sufficiency test uses the rounded missing share: 0.503 rounds to 0.50 and passes |
| R10 | Strategy N7 | When information is insufficient, the client data still carries each control's scored level and confidence points. The page hides them; the W4 PDF must too |
| R11 | FinOps N5 | A share under 0.5% reads "Affects 0% of cloud spend" |
| R12 | FinOps FIN-07 | CLM-WAF-009 says "High at 4 or 5", but a priority of 5 cannot occur (weight 1–3 × gap 0–3) |
| R13 | Cloud RCK-CML-03, RCK-CML-04; FinOps N4 | For W4: WS21 shows a 4.0 headline beside a Critical finding (the V19 rule); next steps read as states, not actions; WS16, WS21 and WS24 should test the spend step-down |

The FinOps lead also asked again for "Unknown or not answered" in CLM-WAF-012. Unanswered questions raise no finding (K2), so there is nothing to fold for them, and the claim stays as it is (R12).

## 3. Decisions for the owner

Recommended defaults are in bold.

| # | Recommended change | Tag | Golden effect |
|---|---|---|---|
| R1 | **The client view drops priority, gap and weight from findings and keeps severity; the page shows the priority number in the consultant view only** | should | None (goldens record the consultant view) |
| R2 | **In "share" mode the pillar cap is reported per cloud, and `binds` is true only when it lowered that cloud's score. The note lists each capped cloud: "Azure (10% of spend): cannot exceed 2.0 there while COST-01 is at level 0"** | should | The WS21 cap string in the golden file |
| R3 | **Reword the verdict notice to "This assessment describes cloud posture against LTM's control catalogue. It is not a compliance verdict…" before it goes to counsel** | should | Notice text in all 24 scenarios |
| R4 | **One line above the findings: "Ordered by severity, then by priority (control weight × gap to target). Share of spend does not yet change the order."** | should | None |
| R5 | **Fold AIR-08 only when COST-01 raises a finding (the V13 check), with a test** | should (bug) | None in WS1–WS24 |
| R6 | **Above the two lists, show "Top priorities": the first five findings in engine order, whether confirmed or not. This keeps capping Unknowns in view, as the strategy lead asked in the calibration** | should | None |
| R7 | **"9 AI readiness controls asked" when the score is withheld** | should | None |
| R8 | **Fold into AIR-07's finding whatever its answer, and word the fold for the case: "could not be answered" when all are Unknown, "some could not be answered" otherwise** | should | None in WS1–WS24 |
| R9 | **Test sufficiency on the unrounded share; show it rounded** | consider | None |
| R10 | **When information is insufficient, the client view also withholds per-control scored levels and confidence; record the same rule for the W4 PDF** | consider | None |
| R11 | **Show "under 1% of cloud spend"** | consider | None |
| R12 | **CLM-WAF-009: "High at 4". CLM-WAF-012 unchanged, for the reason in section 2** | consider | None |
| R13 | **Record for W4: WS21 as the test of the 4.0 rule (V19); rewrite next steps as actions; WS16, WS21 and WS24 as tests of the spend step-down** | – | None now |

### Release gate

| # | Decision | Recommendation |
|---|---|---|
| R14 | When to lift the "not for clients" banner | **Build R1–R12, then send the pinned notice text (with R3) to counsel. Lift the banner when counsel approves.** No further lead review is needed unless counsel changes the meaning of a notice |

## 4. How the decisions were built

| # | Where |
|---|---|
| R1 | `client-view.ts`: `CLIENT_REMOVED_FINDING_FIELDS` (priority, gap, weight) and a `ClientFinding` type. The page shows the priority number only when the result carries it |
| R2 | `PillarCap.clouds` in share mode: each capped cloud with its own value, controls and whether it lowered that cloud; the pillar's `binds` is false. Share mode applies only with two or more rated clouds, so a single-cloud cost cap still reads "Held at". `overall.capped` lists a share-mode pillar when a cloud's cap lowered it. The page writes one line per cloud |
| R3 | `notices.verdict` in `engine-rules.json` now opens "This assessment describes…" |
| R4, R6 | Page: an ordering line and a "Top priorities" list of the first five findings above the two lists |
| R5 | The AIR-08 fold now requires a COST-01 finding |
| R7 | AI card: "N AI readiness controls asked" when its score is withheld |
| R8 | `unknownFolds` takes in the AIR-07 finding whatever its answer, with `reasonSome` when some AI questions were answered |
| R9 | Sufficiency compares the unrounded share; the result shows it rounded. Test: two clouds at 49/51 giving a share just over 0.5 |
| R10 | `client-view.ts`: with insufficient information, each control's level, scored level, gap and rule levels are withheld |
| R11 | Page: "under 1% of cloud spend" |
| R12 | CLM-WAF-009 corrected; CLM-WAF-007 notes the per-cloud cost caps |
| R13 | Recorded in W2-DESIGN section 11 for W4 |

## 5. Golden diff (AGENT.md rule 3)

No score, finding or list changed. The diff is:

- the verdict notice text in all 24 scenarios (R3);
- the cost cap string in WS16, WS21 and WS24, which now lists each cloud's cap; WS21's pillar cap reads "not binding" at pillar level, with Azure's 2.0 marked held for that cloud (R2);
- `overall.capped` in WS21 gains the cloud it was lowered on (R2).
