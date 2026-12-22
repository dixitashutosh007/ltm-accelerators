# Well-Architected IQ W2: scenario review after calibration (Cloud and Modernization)

**Date:** 21 Dec 2026  **Reviewer:** `cloud-modernization-lead` (AI practice-lead agent; advises, does not sign off)  **Reviewed:** engine 0.2.0, rules 0.2.0, catalogue 0.5.0, goldens WS1–WS19, branch `claude/focused-carson-kg0jm5`
**Scope:** cross-cutting rules (caps, cross-cloud cap, severity, confidence, core posture and its guards, notices) and the OPS, PERF and AUTO pillars.

**Method.** I read W2-CALIBRATION.md, W2-DESIGN sections 3–4, `engine-rules.json`, `evaluate.ts`, `client-view.ts`, the catalogue and the golden file. `vitest run well-architected-iq` passes (82 tests), so the goldens match the engine. I ran the scenarios and 14 probes of my own. For each change proposed below, I ran a patched scratch copy of the engine against WS1–WS19, so every golden effect is computed. Scripts are in `/tmp/claude-0/s/997277037040/scratchpad/cml-scen/`. Every constant is an LTM heuristic. This report makes no regulatory statements.

## 1. Verdict

**Sign off with changes.** Every headline score in WS1–WS19 is right, and the cross-cloud cap, the OPS cap and the core posture now behave as intended (WS11: SEC 2.0, overall 3.7; WS13: OPS 2.0; WS18: AI readiness 1.5 with core posture still 3.0). Three small "must" fixes are needed before clients see scores. All three concern what reaches the client, not the arithmetic: the "insufficient information" client view still shows numbers, the AI setting can still switch the headline to "insufficient", and internal review IDs appear in client text.

## 2. Implementation check

| My finding | Built as | As intended? | Does the difference matter? |
|---|---|---|---|
| CAL-CML-01 cross-cloud cap | K1 | Yes. WS11 matches my expected figures exactly | – |
| CAL-CML-02 blanks | K2, stronger (client view refused with 409) | Yes, and better | – |
| CAL-CML-03 Critical only at weight 3 | K5: Critical only for **capping** controls | Differently: OPS-04, OPS-07, COST-01, AIR-03 and AIR-07 (weight 2) can be Critical. WS13 shows OPS-04 as Critical, where I expected High | No. It is consistent with "this control can hold its pillar down", and AWS rates the incident process high risk (OPS10-BP01) |
| CAL-CML-04 OPS can cap | K3 plus K4 (a level-1 cap at 2.5) | Yes, and broader | Little. A level-1 cap on a 2% cloud now holds OPS at 2.5 (probe P7). That is the intended K1 outcome |
| CAL-CML-05 Medium from 0.4 | K6 | Partly. "Low when a capping control is Unknown" was not extended: the rule still triggers on weight 3 only | Slightly. WS1 OPS reads Medium while OPS-07, the control capping it, is Unknown (SCN-CML-07) |
| CAL-CML-06 lowest pillar beside the headline | K7 | Yes, plus pillars below target, capped pillars and a score per cloud | A new tie problem (SCN-CML-05) |
| CAL-CML-07 weakest cloud on displayed scores | K11 | Yes (the 0.5 option was not taken) | – |
| CAL-CML-08 tie-break | K11 | Yes | But findings sort by priority before severity (SCN-CML-04) |
| CAL-CML-09 one finding per Unknown pillar | Only for AI readiness when AI use is unknown | Differently | Yes, for WS5 (SCN-CML-09) |
| CAL-CML-10 new scenarios | WS10–WS19 | Yes. WS10 is still a cycled pattern, not my hand-set estate | No |
| CAL-CML-11 contradiction warnings | Deferred | Agreed | – |
| CAL-CML-12 AUTO-07 and AUTO-08 targets | AUTO-07 target 2. AUTO-08 got a new option, "not used, not checked", at level 1 | Differently for AUTO-08 | Moderately (SCN-CML-08) |
| CAL-CML-13 executive mode marked indicative | An "indicative" notice with coverage share; `coverageShare` per pillar | Yes | Minor wording point (SCN-CML-11) |
| CAL-CML-14 never show 4.0 unless every control is at 4 | Not built | – | Low (SCN-CML-10) |

## 3. Scenarios

| WS | Headline | Sign it? | Reason |
|---|---|---|---|
| WS1 | 1.7 Low; SEC held 2.0 | Yes with a note | The scores fit. Four blanks keep it from clients. A Critical (OPS-07 Unknown) sits below two High findings (SCN-CML-04) |
| WS2 | 1.9 Medium; AWS 2.8, Azure 0.8; SEC stacked at 1.5 | Yes with a note | The top five are Azure weight-3 gaps, which is correct. Its 88 findings need the per-control merge planned for W4 |
| WS3 | 1.7 Low; AUTO 1.0 lowest | Yes with a note | The top five match what I expected in calibration. SEC is held by a blank, so the client view is blocked until it is answered |
| WS4 | 2.0 Medium, indicative 45% | Yes with a note | Every pillar is exactly 2.0, yet the result names OPS as the lowest (SCN-CML-05) |
| WS5 | Insufficient information | **No** | The client view still shows pillar scores of 0.0, the lowest pillar and 56 findings (13 Critical), while the notice says the scores are for the consultant only (SCN-CML-01, 09) |
| WS6 | 4.0 High | Yes with a note | "Lowest pillar: OPS 4.0" is meaningless (SCN-CML-05) |
| WS7 | 3.0 Medium, no findings | Yes with a note | As WS6: a tie |
| WS8 | 2.5 Medium, nothing above Medium | Yes | – |
| WS9 | 2.9; REL 2.4 | Yes | REL-01 Critical; the two capped controls state the rule |
| WS10 | 2.2 Medium; REL held 2.0 by REL-04 | Yes | The top five (SEC-07, REL-04, SEC-01, REL-10, OPS-07) are believable |
| WS11 | 3.7 High; SEC held 2.0 by SEC-02 on Azure | Yes | The case I asked for |
| WS12 | 3.8 High; SEC held 2.5 | Yes with a note | 3.8 may only be shown with "Security 2.5, held by SEC-02" beside it |
| WS13 | 2.9; OPS held 2.0 by OPS-04 | Yes | – |
| WS14 | 2.3 "0.62 Low"; SEC 1.4 | Yes with a note | Show the reason ("Low: SEC-07 Unknown"), not 0.62 beside the word Low (SCN-CML-11) |
| WS15 | 3.7 High; REL held 2.0 | Yes | – |
| WS16 | 1.7 Medium; COST 1.0 | Yes with a note | COST and SUS tie at 1.0 and only COST is named. The top finding is on the 10% Azure share (FIN-07 deferred) |
| WS17 | 3.0 Medium, indicative; SUS not rated | Yes with a note | "Not rated" needs the coverage text in the report. Lowest pillar is a tie |
| WS18 | 3.0; AI readiness 1.5 held | Yes | K7 works: AI does not move the core posture |
| WS19 | 3.0; AI readiness 0 with one folded finding | **No, as worded** | The top finding reads "…(CAL-STL-08). One finding covers them; scores are not changed." (SCN-CML-03) |

## 4. Findings

| ID | Tag | Problem | Change | Effect on goldens |
|---|---|---|---|---|
| SCN-CML-01 | must | When there is too little to score, `clientView` nulls only `overall.score`. Pillar scores, `overall.byCloud`, `lowestPillar.score` and `aiReadiness.score` still reach the client, contradicting the notice and K7 | When `sufficient` is false, null every score in the client view (pillars, per-cloud scores, lowest pillar, AI readiness). Add a test | None (goldens record the consultant view) |
| SCN-CML-02 | must | `missingShare` counts AI readiness questions, so the AI setting can switch the core posture to "insufficient". Probe: the same core answers give **1.3** under `none` (missing 0.49) and **"Insufficient"** under `pilots`, `production` or `unknown` (0.53–0.56). That undoes K7 | Compute `missingShare` over the headline pillars only. Give AI readiness its own sufficiency check | `missingShare`: WS1 0.16→0.15, WS14 0.06→0.07, WS19 0.13→0. No sufficiency flips |
| SCN-CML-03 | must | Client text carries internal review IDs: `unknownFolds` reason in `today` (WS5, WS19) and `untestedDesign.reason` "(CAL-RES-04)" in `evidenceDiscount` (WS1, 2, 3, 10, 15) | Separate client wording from where a rule came from; keep the IDs in `claimIds`. Drop "scores are not changed". Add a test that no client view contains "CAL-" | None |
| SCN-CML-04 | should | Findings sort by priority before severity, so a Critical can sit below a High (WS1: OPS-07 Unknown is 7th, behind SEC-05 and PERF-01) | Sort by severity, then priority, then the existing tie-breaks | WS1 top five: OPS-07 (Critical) replaces SEC-05 (High). Nothing else changes |
| SCN-CML-05 | should | `lowestPillar` names the first pillar on a tie: WS4–WS7 and WS17–WS19 (all pillars level), WS16 (COST and SUS) | Apply the weakest-cloud rule: list every tied pillar, and show none when all are level | `overall.lowestPillar` in WS4–7 and WS16–19 |
| SCN-CML-06 | should | The folded AI Unknown finding's next step is the AIR-07 question, not "Establish which AI services and tools are in use…" | Give `unknownFolds` a `nextStep` (reuse the AI-use-unknown dependency's text) | None |
| SCN-CML-07 | should | A pillar held by an Unknown capping control can read Medium (WS1 OPS 0.45 Medium, held by OPS-07 Unknown) | The Low rule also triggers on Unknown or blank capping controls | WS1 OPS Medium→Low. Nothing else changes |
| SCN-CML-08 | consider | AUTO-08 "Not used in operations as far as known" raises a **High** finding even with `aiUse: none`. Enforced read-only use (level 2) is still a finding | AUTO-08 target 2 via `targetLevel.byControl` (the strategy lead co-owns AUTO-08) | One Medium AUTO-08 finding removed in WS1, 2, 4, 8, 10, 14, 16. No score change |
| SCN-CML-09 | consider | WS5 still lists 56 findings | Extend `unknownFolds` to any pillar where Unknown is a third or more of the weight: one finding per pillar | WS5 56→8. No other scenario reaches the threshold (computed) |
| SCN-CML-10 | consider | 4.0 can show when controls sit below 4. Probe: PERF-07 and AUTO-04 at 3 give PERF 3.8, AUTO 3.9, overall **4.0** | Display at most 3.9 unless every scored control is at 4 | None |
| SCN-CML-11 | consider | Wording: the indicative notice says "23 questions covering 45%", but the 23 includes 2 AI questions and the 45% does not. Confidence shows as "0.62 Low". A cap on a small cloud does not show its share | "21 questions on the core pillars cover 45%". Show the confidence band with its reason. Word the cap as "Held at 2.5 by OPS-07 on Azure (2% of spend)" | None |

## 5. Decisions for the owner

| # | Decision | Options | Recommended default |
|---|---|---|---|
| SD-1 | Client view when there is too little to score (SCN-CML-01) | (a) Show no numbers, only findings and the notice; (b) refuse the client view, as for blanks | **(a)**: matches the K7 wording |
| SD-2 | AUTO-08 target (SCN-CML-08) | (a) Target 2; (b) keep 3 | **(a)**, subject to the strategy lead's view |

## Sources

- AWS Well-Architected Framework, *Definitions* (risk levels; pillar trade-offs). https://docs.aws.amazon.com/wellarchitected/latest/framework/definitions.html (checked 21 Dec 2026, in my calibration report)
- AWS Well-Architected, *OPS10-BP01*: risk level High. https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_event_response_event_incident_problem_process.html (checked 21 Dec 2026, in my calibration report)
- Repository: `engine-rules.json`, `evaluate.ts` (sort, `missingShare`, `unknownFolds`), `client-view.ts`, `catalogue/controls.json` and `questions.json` (AUTO-08 `o5`), `test/golden/well-architected-iq.json`, `test/well-architected-iq.test.ts`.
