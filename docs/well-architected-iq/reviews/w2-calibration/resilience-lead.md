# Well-Architected IQ W2 calibration: Reliability pillar and OPS-09 (resilience-lead)

**Date:** 21 Dec 2026  **Reviewer:** `resilience-lead` (AI practice-lead agent; advises, does not sign off)  **Engine:** 0.1.0, rules 0.1.0, catalogue 0.4.0  **Branch:** `claude/focused-carson-kg0jm5`

All constants here are LTM heuristics (CLM-WAF-006 to 011, UNSOURCED); provider guidance is supporting reasoning only. I ran the goldens and 14 extra cases with a scratch script. Nothing in code, catalogue, goldens or claims was changed.

## 1. Verdict

**Calibrated with changes.** The structure is sound and the REL-01 rule works as designed (WS9). But today a reliability pillar can score 3.5, above the target of 3, when backups have never been restore-tested, disaster recovery (DR) has never been tested end to end, or the recovery strategy exists only on paper. Separately, one golden (WS2) displays a score above the cap it states, and two goldens (WS1 and WS4) list as "works well" claims that the client's own answers contradict. I would not put those three outputs in front of a regulator-facing risk committee until the three "must" findings are fixed.

## 2. Constants in scope

| Constant | Current | Keep / change | Proposed | Reason | Effect on goldens |
|---|---|---|---|---|---|
| Target level (CLM-WAF-006) | 3 for all | Keep | 3. Raise REL-03 and REL-04 in the W5 BFSI overlay | Level 3 is the first level with proven recovery | None |
| REL weights (CLM-WAF-002) | 01:3, 02:2, 03:3, 04:3, 05:1, 06:1, 07:2, 08:1, 09:1, 10:2, 11:3, 12:2 | Keep | Same | Weight 3 is the four "can we recover at all" questions; REL-12 handled by a rule (CAL-RES-08) | None |
| OPS-09 weight | 1, estate scope, workshop only | Keep | 1. Consider 2 in the W5 BFSI overlay | Detection and escalation aid, not a recovery capability | None |
| Cap: weight that triggers it | 3 | Keep | 3 | | None |
| Cap: level that triggers it (CLM-WAF-007) | 0, Unknown or blank | **Change** | REL-03, REL-04 and REL-11 trigger at level 1 or below. REL-01 stays at level 0, because its level 1 is already handled by the dependency rule | Level 1 on these three means no proven recovery (CAL-RES-01) | No score changes. The cap list gains REL-03 (WS1) and REL-04 (WS2 Azure, WS3) |
| Cap value | 2.0 | Keep | 2.0 | "Partial" is honest when one recovery basic is missing | None |
| Cap across clouds | Applied per cloud only | **Change** | Also cap the combined pillar when any rated cloud is capped | WS2 shows 2.1 with the note "Cannot exceed 2.0" (CAL-RES-02) | WS2 REL 2.1 → 2.0. Overall moves by about 0.01 (regenerate to confirm) |
| Confidence points (CLM-WAF-008) | 1.0 / 0.8 / 0.5 / 0 | Keep, with one rule | A document behind REL-11 or REL-12 counts as 0.5 while REL-04 is at 1 or below, Unknown or blank | A design document is not proof that recovery works (CAL-RES-04) | WS3 REL confidence 0.43 → 0.40, still Low |
| Confidence bands | High 0.75, Medium 0.5; Low when a weight-3 control is Unknown or blank | Keep | Same | | None |
| Unknown and blank score 0 (D1) | Level 0 | Keep for REL | Same. Change how blank findings are shown (CAL-RES-11) | An unknown DR test is an untested DR test; AWS lists relying on "untested assumptions" as an anti-pattern (REL13-BP03) | None |
| Severity bands (CLM-WAF-009) | Critical 6+, High 4–5, Medium 2–3, Low 1 | **Change** (all leads) | Critical 9, High 4–6, Medium 2–3, Low 1 | Critical is too broad and High almost empty (CAL-RES-06) | All "Critical 6" findings become High in WS1, WS2, WS3 and WS9 |
| REL-01 rule threshold (CLM-WAF-011) | REL-01 at 1 or below | **Change** | Estate scope: 2 or below. Workload scope: 1 or below | Estate REL-04 and REL-11 level 3 need objectives for all critical workloads (CAL-RES-03) | WS1 REL 1.7 → 1.5 (changes the worked example). WS4 REL 2.3 → 2.0. REL-11 (WS1) and REL-04 (WS4) leave "works well" |
| REL-01 rule: controls and cap | REL-04 and REL-11 capped at 2 | Keep | Same. Consider adding REL-02 capped at 3 (CAL-RES-10) | | None |
| New rule: REL-12 → REL-11 | None | Add | REL-12 at 0 caps REL-11 at 2 | CAL-RES-08 | None |
| New rule: REL-03 → REL-04 | None | Consider | REL-03 at 2 or below caps REL-04 at 3 | CAL-RES-09 | None |
| REL-04-F1 capability-gap flag | Flag only | Change | Raise the finding one severity band; the score is unchanged | CAL-RES-07 | None (no golden answers the follow-up) |

## 3. Per-scenario REL judgement

| # | REL today | Would I sign it? |
|---|---|---|
| WS1 | 1.7, 0.47 Low; cap REL-04 (does not bind); REL-11 "works well" | **Score yes, output not as is.** REL-11 "works well" although objectives exist for only some workloads and the DR test is Unknown. After CAL-RES-03/04: REL 1.5, REL-11 a capped Medium finding, REL-03 added to the cap |
| WS2 | 2.1 Medium (AWS 2.9, Azure 0.9); cap REL-11 on Azure | **No.** The page shows "2.1, cannot exceed 2.0", and the blend hides that Azure has no recovery strategy (REL-11 at 0) or zone resilience (REL-02 at 0). With the combined cap, 2.0: sign |
| WS3 | 1.8, 0.43 Low; no cap | **Score yes.** REL-04 at 1 (component tests only) should be listed as capping. "REL-07 Not answered" ranked Critical is a consultant gap, not a client risk (CAL-RES-11) |
| WS4 | 2.3, 0.6 Medium; REL-04 at 3 with a document listed as "works well" | **No, not for a bank's risk committee.** "DR met its objectives" cannot hold estate-wide when only some workloads have objectives. After CAL-RES-03: 2.0, REL-04 a Medium finding. Coverage must say REL-10, REL-11 and REL-12 were not assessed |
| WS5 | 0, Low; cap from all four weight-3 controls | **Yes.** Nothing is flattered |
| WS6 | 4.0, 0.8 High | **Yes, as a ceiling test.** For a client, High confidence on REL-04 needs a dated test record (CAL-RES-05) |
| WS7 | 3.0, 0.5 Medium; no REL findings | **Yes** |
| WS8 | 2.5, 0.5 Medium; REL-04 at 2 is Medium | **Yes.** High if the follow-up shows missed objectives (CAL-RES-07) |
| WS9 | 2.4, 0.5 Medium; REL-04 and REL-11 capped 4 → 2, REL-01 Critical 6 | **Yes.** Threshold, capped controls and cap level 2 are right. REL-01 at 1 becomes High under the proposed bands, which I prefer |

## 4. Findings

**CAL-RES-01 (must). The weakest-link cap misses level 1 on REL-03, REL-04 and REL-11.** Every REL answer at 4 except one control at level 1:

| Control at level 1 | What level 1 means | REL score |
|---|---|---|
| REL-03 | Backups never restore-tested | 3.5 |
| REL-04 | DR tested by components only | 3.5 |
| REL-11 | Recovery strategy on paper only | 3.5 |

All are above target. Executive mode with REL-03 at 1 gives 3.0; all three at 1 with the rest at 3 gives 2.1, uncapped. AWS rates untested DR as high risk (REL13-BP03) and lists "Teams assume a backup exists without verifying it" as an anti-pattern (REL09-BP04). *Change:* in `engine-rules.json`, add a per-control trigger, for example `"weakestLink": { ..., "triggerAtOrBelow": { "default": 0, "REL-03": 1, "REL-04": 1, "REL-11": 1 } }`, and use it in `pillarCloud`. Update CLM-WAF-007 and the page note. Other leads decide for SEC.

**CAL-RES-02 (must). A combined pillar can show a score above its stated cap.** In WS2, the per-cloud cap applies to Azure only, so the combined REL is 2.1 while `cap.value` is 2. `app.js` line 399 then prints "Cannot exceed 2.0". The label does not match what is computed (scorecard area 5). *Change:* when any rated cloud is capped, cap the combined pillar at `weakestLink.cap` too, and set `binds` when that lowers it. The alternative is per-cloud wording ("Azure held at 2.0 by REL-11"); I recommend the cap, because a CIO reads the combined number.

**CAL-RES-03 (must). The REL-01 rule threshold is too low in estate scope.** In estate scope, REL-04 is answered "for the least-tested critical workload" and REL-11 level 3 says "for all critical workloads"; both need objectives for every critical workload, but REL-01 level 2 means only some have them. Hence the unsupported "works well" in WS1 and WS4. In workload scope, level 2 means agreed but not impact-based, so 1 stays the threshold there. *Change:* `"when": { "control": "REL-01", "atOrBelow": { "estate": 2, "workload": 1 } }`. Update CLM-WAF-011 and the worked example (1.7 → 1.5).

**CAL-RES-04 (should). A recovery design that has never been tested is credited as proven.** With REL-04 at 1 or below, Unknown or blank, REL-11 and REL-12 at level 3+ still "work well", and a document behind them earns 0.8: with DR never tested and all else documented, REL confidence is 0.80 High. Capping REL-11's score would count REL-04's gap twice. *Change:* in that state, (a) leave REL-11 and REL-12 out of "works well" and label them "designed, not yet proven by a test"; (b) count their document evidence as 0.5. In my test, confidence then falls to 0.72, Medium.

**CAL-RES-05 (should). REL controls do not say which documents count as evidence.** `evidence.documents` is empty for REL-01, REL-03, REL-04 and REL-11. *Change (catalogue, for the owner):* REL-01: "business impact analysis or signed recovery objectives per workload"; REL-03: "restore test record within 12 months; vault lock configuration export"; REL-04: "DR test report with date, scope and measured recovery time and data loss against objectives"; REL-11: "DR design per critical workload naming the pattern, the recovery location and the failback plan". A document not of the listed type earns stated points.

**CAL-RES-06 (should, all leads). The severity bands make Critical common and High almost empty.** Possible priorities are 1, 2, 3, 4, 6, 9, so High (4–5) catches only a weight-2 control at level 1, while Critical takes every weight-3 control at 0 or 1 and every weight-2 control at 0 (four in WS2 Azure REL alone). *Change:* Critical 9 (a weight-3 control at level 0, Unknown or blank), High 4–6, Medium 2–3, Low 1. With CAL-RES-01, REL-03 at 1 still caps the pillar.

**CAL-RES-07 (should). A recent DR test that missed its objectives stays Medium.** REL-04-F1 "a test in the last 12 months missed the objectives" raises `recovery-capability-gap` but severity stays Medium 3, though a measured failure is stronger evidence of exposure than an old test. *Change:* that flag raises the finding one band (Medium to High) and leaves the score unchanged.

**CAL-RES-08 (should). REL-12 at level 0 contradicts REL-11 level 3.** REL-12 level 0 says "recovery relies on the failed region, identity provider or pipeline". REL-11 level 3 says "data, keys and capacity in the recovery location". Both cannot be true. *Change:* add the dependency `REL-12 atOrBelow 0 → cap REL-11 at 2`, with the next step "Remove recovery's dependence on the failed region and identity provider (REL-12)". Unknown on REL-12 counts as 0, following the REL-01 precedent.

**CAL-RES-09 (consider). REL-04 level 4 requires a passed destructive-cyber scenario.** That cannot hold without a clean restore from an isolated, locked copy (REL-03 level 3 or above). *Change:* add the dependency `REL-03 atOrBelow 2 → cap REL-04 at 3`. I do **not** recommend "backups untested caps DR" generally: a replication-based DR test can pass while restores are untested, and AWS treats them separately (REL 9, REL 13). CAL-RES-01 already stops that flattering the pillar.

**CAL-RES-10 (consider). REL-02 level 4 refers to "the workload's objectives".** *Change:* add REL-02 to the REL-01 rule, with a cap of 3 rather than 2.

**CAL-RES-11 (consider, all leads). Blank answers are ranked as findings.** *Change:* keep the score at 0, block the client view while any executive-set control is blank, and list blank workshop controls under "Not assessed", not by severity. For Unknown on REL-04, change the next step to "Treat DR as untested until a test record is produced; establish the current position".

**CAL-RES-12 (consider). OPS-09** is calibrated (weight 1; Unknown and level 0 are Medium 3). Weight 2 for BFSI belongs in W5, sourced there.

## 5. Additional reference scenarios

All use workshop mode, estate scope, AWS only and `aiUse: production`. Non-REL questions are at level 3 and stated unless noted.

| # | Inputs | Today | Expected after the changes |
|---|---|---|---|
| WS10 Backups never restore-tested | REL-03 `o1` stated; every other question at 4 stated | REL 3.5, no cap, REL-03 Critical 6 | **REL 2.0, held by REL-03**; REL-03 High 6; confidence 0.5 Medium |
| WS11 Designed but never proven | Every question at 3 with a document, except REL-04 `o0` with a document | REL 2.0 held by REL-04; confidence 0.80 High; REL-11 and REL-12 "work well" | **REL 2.0 held by REL-04**; confidence 0.72 Medium; REL-11 and REL-12 shown as "designed, not yet proven"; REL-04 Critical 9 |
| WS12 Objectives for some workloads only | REL-01 `o2`; REL-04 `o4`; REL-11 `o4`; other REL at 4 | REL 3.7; REL-04 and REL-11 "work well" | **REL 3.1**; REL-04 and REL-11 capped 4 → 2, each Medium 3 with the REL-01 next step |

## 6. Decisions for the owner

| # | Decision | Recommended default |
|---|---|---|
| RD1 | Should level 1 on REL-03, REL-04 and REL-11 trigger the weakest-link cap? (CAL-RES-01) | Yes, per control in `engine-rules.json`. Other leads decide for their pillars |
| RD2 | Should the combined multi-cloud pillar respect the cap? (CAL-RES-02) | Yes. The alternative is per-cloud wording only |
| RD3 | Should the REL-01 rule threshold be 2 in estate scope? (CAL-RES-03) | Yes. Accept the worked example changing to 1.5 and update W2-DESIGN |
| RD4 | Severity bands (CAL-RES-06) | Critical 9, High 4–6, Medium 2–3, Low 1, decided across all leads' calibration reports |
| RD5 | How should an untested design be treated? (CAL-RES-04, 05) | Not in "works well", document points 0.5; add document types to the catalogue |
| RD6 | New rules (CAL-RES-07, 08, 09, 10) | Adopt 07 and 08 now; 09 and 10 at the owner's discretion |
| RD7 | Blank answers in client output (CAL-RES-11) | Block the client view while executive-set controls are blank |

If RD1 to RD3 are accepted: regenerate the goldens, explain the diff (WS1, WS2, WS3 cap lists; WS1 and WS4 scores), add WS10 to WS12, and update CLM-WAF-007, 009 and 011.

## Sources

- AWS REL13-BP03 "Test disaster recovery implementation to validate the implementation" (risk level High; anti-pattern quoted), checked 21 Dec 2026: https://docs.aws.amazon.com/wellarchitected/latest/framework/rel13-bp03.html
- AWS REL09-BP04 "Perform periodic recovery of the data to verify backup integrity and processes" (anti-pattern quoted), checked 21 Dec 2026: https://docs.aws.amazon.com/wellarchitected/latest/framework/rel09-bp04.html
- AWS REL 9 and REL 13 question pages, checked 20 Dec 2026 (W1 review): https://docs.aws.amazon.com/wellarchitected/latest/framework/rel09.html, https://docs.aws.amazon.com/wellarchitected/latest/framework/rel13.html
- Engine outputs: `packages/engine-core/test/golden/well-architected-iq.json` and scratch runs of `evaluateWellArchitectedIq`, 21 Dec 2026.
