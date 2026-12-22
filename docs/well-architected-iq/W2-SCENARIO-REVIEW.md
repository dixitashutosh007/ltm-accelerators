# Well-Architected IQ W2: scenario review after calibration

**Date:** 22 Dec 2026. **Reviewed:** engine 0.2.0, rules 0.2.0, catalogue 0.5.0, goldens WS1–WS19 (branch `claude/focused-carson-kg0jm5`, commit c6b5b68).
**Reviewers:** five AI practice-lead agents: cloud and modernization, resilience, FinOps and cost, strategy, and sovereignty and compliance. They advise; the product owner decides. Their reports are in `reviews/w2-scenarios/`.
**Purpose:** the gate before scores may be shown to clients. Each lead re-ran WS1–WS19, checked how their calibration findings were built, and said whether they would sign each result in front of a client.

**Status:** awaiting the owner's decisions in section 4. Nothing has been changed yet.

## 1. Verdict

**All five leads: sign off with changes.** No lead disputes a headline score. The calibration rules (K1–K12) behave as intended in WS1–WS19. What blocks client release is mostly **what reaches the client**, not the arithmetic:

- When there is too little information, the client view still shows pillar scores of 0.0, the lowest pillar and AI readiness. Only the headline is withheld (all of strategy, cloud and sovereignty).
- Answers to AI readiness questions count toward the core posture's "insufficient information" test, so the AI setting alone can flip the headline. AI readiness itself has no sufficiency test (WS19 shows 0.0).
- Internal review codes, such as "(CAL-RES-04)" and "(CAL-STL-08)", appear in result text. This was my error in building K1–K12.
- When the control that triggers a dependency cap is Unknown, the finding states as fact something the client never said ("Recovery relies on the failed region…").

The leads raised two scoring defects that change goldens:

- Secrets in code (SEC-04) and open management ports (SEC-05) at level 0 cannot cap Security. A strong estate with either gap scores SEC 3.7 and core posture 4.0 (sovereignty lead).
- The cross-cloud cap (K1) marks a whole estate's COST down to 2.0 for an allocation gap on 10% of spend, while COST-01 itself measures allocation as a share of spend (FinOps lead).

## 2. Scenarios the leads would not sign

| Scenario | Lead | Why | Fixed by |
|---|---|---|---|
| WS5 | Strategy, cloud | The client view shows 0.0 scores, the lowest pillar and 56 findings under an "insufficient information" notice | V1 |
| WS19 | Strategy, cloud | AI readiness shows 0.0, and the top finding reads "…(CAL-STL-08). One finding covers them; scores are not changed." | V2, V3 |
| WS16 | FinOps | The roadmap opens with a commitment gap on Azure, which is 10% of spend, ahead of allocation and budgets | V7 |

Every other scenario is signed by every lead, some with a note. The notes are covered by the decisions below.

## 3. How the findings were consolidated

There are 45 findings from five leads. Where several leads raised the same problem, it is one decision here:

| Decision | Findings |
|---|---|
| V1 | SCN-STL-01, SCN-CML-01, SCN-SCL-04 |
| V2 | SCN-STL-02, SCN-STL-06, SCN-CML-02 |
| V3 | SCN-STL-03, SCN-CML-03, SCN-CML-06 |
| V4 | SCN-RES-01, SCN-SCL-06, SCN-RES-08 |
| V9 | SCN-RES-02, SCN-CML-04, SCN-FIN-04 |
| V10 | SCN-STL-04, SCN-CML-05 |

Where leads disagree, the table says so and gives my recommendation.

## 4. Decisions for the owner

Recommended defaults are in bold. Golden effects were measured by the leads on patched scratch copies of the engine, unless the table says "expected".

### Must: release gate

| # | Problem | Recommended change | Alternative | Golden effect |
|---|---|---|---|---|
| V1 | With insufficient information, only the headline is withheld | **No numbers anywhere in the client view: no pillar or per-cloud scores, lowest pillar, below-target list, caps or AI readiness score. Findings and notices stay. Add a WS5 client-view test** | Refuse the client view with 409, as for blanks | None (goldens record the consultant view) |
| V2 | The AI questions count in the core posture's missing share; AI readiness has no sufficiency rule | **Compute `missingShare` over core pillars only. Give `aiReadiness` its own `sufficient` and `missingShare` (same 0.5 threshold, over AI weight). Insufficient AI readiness reads "Insufficient information to score"** | – | `missingShare`: WS1 0.16→0.15, WS14 0.06→0.07, WS19 0.13→0. New AI fields everywhere; `false` in WS5 and WS19. No change to the core `sufficient` flag |
| V3 | Review codes in client text; the AI-use fold's next step is the AIR-07 question | **Plain wording in `engine-rules.json` reasons (the rule's source stays in `claimIds`). Drop "scores are not changed". Give `unknownFolds` its own next step: "Establish which AI services and tools are in use…". Add a test that no result contains `CAL-`, `SCN-` or `K` decision codes** | – | Text only |
| V4 | Dependency reasons state as fact what an Unknown trigger never said; the cap line does not mark Unknowns | **Two wordings per dependency rule: one for a stated low level, one for Unknown or blank ("Recovery independence was not confirmed, so…"). On the page, mark "(Unknown)" after a control ID in cap notes. New next step for an Unknown REL-04** | – | Text only |
| V5 | SEC-04 and SEC-05 at level 0 cannot cap Security | **Set `capsPillar` on SEC-04 and SEC-05 (catalogue 0.5.1, weights unchanged, 16 capping controls). Update CLM-WAF-002 and 007. Add WS20 (strong estate, SEC-04 at 0: SEC 2.0, core 3.7)** | Rules-only cap at level 0, leaving "works well" unchanged; or no change | WS1 SEC 2.0→1.5 (stacked), core 1.7→1.6, Criticals 5→6. WS2 Criticals 9→10. WS5 Criticals 13→15. Stated SEC-04/05 move from "works well" to "reported, not yet evidenced" in 10 scenarios |
| V6 | K1 marks COST down for a gap on a minority cloud | **For COST only, weight each cloud's capped score by its spend share, and word the cap per cloud ("Azure: cannot exceed 2.0 while COST-01 is at level 0"). SEC, REL, OPS and AIR keep the lowest cap (K1). Update CLM-WAF-007. Add WS21 (AWS 90 / Azure 10: COST 3.8)** | Keep K1 for COST | None in WS1–WS19 (no golden has a minority-cloud COST cap) |
| V7 | WS16's roadmap opens with a gap on 10% of spend | **Show "affects N% of cloud spend" on COST and SUS findings now. Step severity down by share in W4, with the threshold calibrated on the first client assessments** | FinOps lead's default: step down one band below a 0.25 share now (a new unsourced LTM heuristic, which would need a claim) | None now. With the alternative, only WS16 changes: Azure COST-03 goes from High #1 to Medium #5 |

The FinOps lead accepts the recommended V7 as "the minimum before client release". I prefer it to adding a new threshold that no client data supports yet.

### Should: before client release, unless you defer them

| # | Problem | Recommended change | Golden effect |
|---|---|---|---|
| V8 | Notice wording lives in code: it is not pinned by a test and not checked for banned phrases. The overlay notice shows codes such as "(bfsi, sa, ae)" | **Move the notice text into `engine-rules.json` (language-checked), add the banned patterns `non-compliant` and `meets the requirements of`, record notice text in the golden view, and write overlay names in full. Do this before counsel's review, so that the text counsel approves is the text that ships** | Notice text added to every scenario. No score change |
| V9 | A Critical can sort below a High | **Sort by severity band first, then priority, then the existing tie-breaks.** Resilience and cloud leads proposed this. The FinOps lead proposed priority first; that would still let a raised High 3 sit below a Medium 4 | Order only: WS1 (OPS-07 into the top five), WS2, WS5 |
| V10 | "Lowest pillar" names the first pillar on a tie | **Compare displayed scores, return every tied pillar, and say "All rated pillars at 3.0" when all tie** | `lowestPillar` shape everywhere; text in WS4–7 and WS16–19 |
| V11 | A pillar held down by an Unknown capping control can read Medium confidence | **The Low rule also triggers when a capping control is Unknown or blank** | WS1 OPS Medium→Low |
| V12 | Untested recovery designs vanish from the report; a failed DR test leaves REL High | **List discounted REL-11 and REL-12 under "Reported, not yet evidenced" with "designed, not yet proven". Apply the same discount and "works well" exclusion when REL-04 carries the failed-test flag, without a new cap** | WS10 gains REL-12, WS15 gains REL-11 and REL-12 in that list. No score change |
| V13 | One cause gives several findings: a control capped by a dependency rule raises its own finding | **Fold these into the triggering control's finding (the AIR-08 pattern), for every dependency rule. The resilience lead proposes this for REL; the FinOps lead agrees once the resilience lead does. Update CLM-WAF-012 and the worked example** | WS9 REL findings 3→1. WS1 REL-11 folds into REL-01. WS10 findings 36→35. No score change |
| V14 | Page wording | **Show the AI card as "Indicative" with coverage in executive mode. Split findings into "Gaps confirmed" and "Could not confirm". Name the cloud and its share in cap notes ("Held at 2.5 by OPS-07 on Azure, 2% of spend"), including on the AI card. Show the confidence reason rather than "0.62". Count core questions apart from AI questions in the indicative notice. Use plain "not rated" reasons. Label the share input "Share of cloud spend over the last 12 months (from invoices)". Use control names in "Also covers"** | `overall.capped[].by` carries clouds (WS1, 2, 10–13, 15). Otherwise page only |
| V15 | Documentation and claims | **Fix the stale CLM-WAF-011 row in W2-DESIGN. Add "within one cloud" to CLM-WAF-007. Fix CLM-WAF-009 ("High at 4") and CLM-WAF-012 ("Unknown or not answered"). Record the contextual Sovereign IQ pointer as deferred to W5** | None |

### Consider

| # | Change | Recommendation |
|---|---|---|
| V16 | AUTO-08 target 2: read-only, enforced AI use in operations should not be a finding (cloud lead; the strategy lead co-owns AUTO-08 and did not comment) | **Yes.** One Medium AUTO-08 finding goes from WS1, 2, 4, 8, 10, 14 and 16. No score change |
| V17 | More reference scenarios: WS22 locks the REL-01 estate threshold (REL 3.1); WS23 locks the REL-12 rule (REL 3.3); WS24 is the FinOps lead's two-cloud COST mix (COST 1.0, SUS 0.4). Also set WS14's regions to EU and UK, because all three regulated scenarios are currently in the GCC | **Yes** (WS20 and WS21 come with V5 and V6) |
| V18 | Fold Unknowns per pillar when they are a third of its weight (WS5: 56 findings→8) | **Defer.** After V1, WS5 cannot reach a client with numbers, and W4 brings the per-control merge |
| V19 | Never display 4.0 unless every scored control is at 4 | **Defer to W4**, with the roadmap work |
| V20 | Counsel wording proposals from the sovereignty lead: "assessed separately in LTM's Sovereign IQ"; overlays "recorded only" | **Pass to counsel** with V8. They are not legal advice |

### Release gate

| # | Decision | Recommendation |
|---|---|---|
| V21 | When to lift the "not for clients" banner | **After V1–V7 are built and WS5, WS16 and WS19 are re-checked by the leads who did not sign them, and after counsel approves the pinned notice text (V8).** The strategy lead would lift it after V1–V3; the sovereignty lead wants V5, V8 and counsel first. I recommend the stricter of the two |

## 5. Engine and catalogue versions if accepted

Engine 0.3.0, rules 0.3.0 and catalogue 0.5.1 (V5). Goldens are regenerated with each change explained, as AGENT.md requires. The new scenarios bring the set to WS1–WS24.
