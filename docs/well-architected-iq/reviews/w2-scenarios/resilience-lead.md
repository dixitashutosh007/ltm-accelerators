# Well-Architected IQ W2 scenario review: Reliability and OPS-09 (resilience-lead)

**Date:** 21 Dec 2026  **Reviewer:** `resilience-lead` (AI practice-lead agent; advises, does not sign off)  **Engine:** 0.2.0, rules 0.2.0, catalogue 0.5.0  **Branch:** `claude/focused-carson-kg0jm5`

Scope: REL and OPS-09 in WS1–WS19, plus 16 scratch probes. Constants are LTM heuristics (CLM-WAF-007 to 011, UNSOURCED).

## 1. Verdict

**Sign off with changes.** I would sign every REL score in WS1–WS19 in front of a regulator-facing risk committee, and the calibration findings landed as I intended. One wording defect must be fixed first: when a trigger control is Unknown, a capped finding states as fact something the client never said. That fix changes no golden score.

## 2. Implementation check

| Finding | As intended? | Difference and whether it matters |
|---|---|---|
| CAL-RES-01 strict level-1 cap | Yes | REL-03, REL-04 or REL-11 at level 1 caps at 2.0 (WS15, WS10, WS3, WS4). REL-01 at level 1 now also caps, at 2.5, under the general level-1 rule. It does not compound, because the cap is a minimum (REL-01 at 1, the rest at 4, gives 2.5). Acceptable |
| CAL-RES-02 combined cap | Yes | WS2: 2.0, held by Azure REL-04 and REL-11, with AWS 2.9 and Azure 0.9 shown |
| CAL-RES-03 REL-01 by scope | Yes | WS1 1.5. The table row for CLM-WAF-011 in `W2-DESIGN.md` (line 244) still reads "REL-01 at 0 or 1" (SCN-RES-06). WS4 no longer exercises this rule (SCN-RES-07) |
| CAL-RES-04 untested design | Partly | The 0.5 document points and the "works well" exclusion are built. My label "designed, not yet proven by a test" is not built: REL-11 and REL-12 disappear from the report (SCN-RES-04) |
| CAL-RES-05 document types | Partly | Types are listed; any document still earns 0.8. Deferred to W3 (SCL-11) |
| CAL-RES-06 severity bands | Different (K5 option a) | Coherent for REL: every REL capping control has weight 3, so Critical means level 0 or 1, or Unknown, on a capping control, and weight-2 gaps are High 6. I accept it. Across pillars it lists High above Critical (SCN-RES-02) |
| CAL-RES-07 band raise | Yes, with two side effects | It works (Medium to High). But the raised finding sorts below Medium findings of the same priority (SCN-RES-02), and a failed test still leaves REL-11 "works well" (SCN-RES-03) |
| CAL-RES-08 REL-12 → REL-11 | Yes | The reason text is wrong when REL-12 is Unknown (SCN-RES-01) |
| CAL-RES-09, 10 | Not adopted | Deferred at the owner's discretion. Fine |
| CAL-RES-11 blanks | Yes | Blanks go to `toComplete`. My next-step wording for an Unknown REL-04 was not adopted (SCN-RES-08) |
| CAL-RES-12 OPS-09 | Yes | Weight 1. Unknown or level 0 gives Medium 3 (WS5), level 2 gives Low 1 (WS2, WS8, WS16) |

## 3. Scenario table

| # | REL outcome | Sign? | Reason |
|---|---|---|---|
| WS1 | 1.5, 0.47 Low; cap 2.0 (REL-03, REL-04), not binding; REL-04 Unknown C9, REL-03 C6, REL-11 capped M3 | **Yes, with a note** | Matches the worked example; REL-11 counted at 2, out of "works well". The blank OPS-09 blocks the client view |
| WS2 | 2.0, held by Azure REL-04 and REL-11; Azure REL-11 C9, REL-01 C6, REL-04 C6, REL-02 H6 | **Yes** | Cap and label agree; per-cloud scores show the gap is Azure |
| WS3 | 1.8, 0.40 Medium; cap 2.0 (REL-04), not binding; REL-04 C6 | **Yes, with a note** | Medium sits exactly on the 0.4 line with REL-02 Unknown and REL-07 blank. The blank blocks the client view until it is answered |
| WS4 | 2.0, 0.6 Medium, indicative; REL-04 at 1 C6 on both clouds | **Yes, with a note** | Defensible. The 2.0 now comes from REL-04 at 1 (the SEC-12 shift), not the REL-01 rule. The overlay notice is essential for a bank |
| WS5 | 0, Low; four REL Criticals; "insufficient information" | **Yes** | Nothing is flattered |
| WS6, WS11, WS12 | 4.0, 0.8 High | **Yes** | Ceiling tests |
| WS7, WS13, WS17, WS18, WS19 | 3.0 Medium; REL-01/03/04/11 "reported, not yet evidenced" | **Yes** | Stated-only answers on the capping controls are correctly kept out of "works well" |
| WS8 | 2.5; REL-04 at 2 M3 | **Yes** | – |
| WS9 | 2.4; cap 2.5 (REL-01), not binding; REL-01 C6, REL-04 and REL-11 capped M3 | **Yes, with a note** | The score is right, but three findings share one cause (SCN-RES-05) |
| WS10 | 2.0, held by REL-04; REL-04 C6, REL-10 Unknown H6 | **Yes, with a note** | REL-12 (level 3, with a document) is discounted and then not mentioned anywhere (SCN-RES-04) |
| WS14 | 2.7, indicative; REL-03 at 2 M3; REL-01 and REL-04 "work well" with documents | **Yes** | – |
| WS15 | 2.0, held by REL-03 and REL-04; 0.63 Medium; two Criticals; core posture 3.7 with REL named as the lowest and capped pillar | **Yes, with a note** | The case the calibration was for (3.5 before). The documented level-4 REL-11 and REL-12 answers disappear from the report (SCN-RES-04) |
| WS16 | 2.0; nine REL findings, Medium or Low | **Yes** | – |

## 4. Findings

**SCN-RES-01 (must). Capped findings assert facts when the trigger is Unknown.** With REL-12 Unknown, REL-11's finding reads "Counted at level 2: Recovery relies on the failed region, identity provider or pipeline"; with REL-01 Unknown, REL-04 and REL-11 read "Recovery objectives are not agreed". The client said neither. *Change:* in `engine-rules.json`, word both reasons neutrally, for example "Recovery's independence from the failed region, identity provider and pipeline is not established (REL-12)" and "Recovery objectives are not shown to be agreed for every critical workload in scope". Alternatively, add a `reasonWhenUnknown`. *Goldens:* none, because the golden view does not store `today`.

**SCN-RES-02 (should). Findings are not listed in severity order.** Sorting by priority puts High 6 above Critical 6 in WS1 (PERF-01 before OPS-07), WS2 (AIR-02 before AIR-07) and WS5 (three places). In a probe, a raised High 3 REL-04 sorted below two Medium 3 SEC findings. *Change:* sort by severity band first, then by the current keys. *Goldens:* the finding order changes in WS1, WS2 and WS5. No score or severity changes.

**SCN-RES-03 (should). A DR test that missed its objectives leaves the strategy "working well".** Probe: REL-04 at o2 with REL-04-F1 "missed the objectives", the rest at 4 with documents, gives REL 3.7, High confidence, and REL-11 "works well". That contradicts REL-11 level 3 ("consistent with the objectives"). AWS defines the desired outcome of a DR test as recovery "within its RTO and to a state within its RPO" (REL13-BP03). *Change:* extend `confidence.untestedDesign.when` so it also applies when the `recovery-capability-gap` flag is raised. Consider also capping REL-11 at 2 in that state. *Goldens:* none.

**SCN-RES-04 (should). A discounted design disappears from the report.** In WS15, REL-11 and REL-12 (level 4, with documents) appear in no list, and in WS10 REL-12 does the same. *Change:* list them under "Reported, not yet evidenced", or under a new heading, with the reason "designed; DR not yet tested end to end". *Goldens:* WS15 gains REL-11 and REL-12 (4) and WS10 gains REL-12 (3) in that list.

**SCN-RES-05 (consider). Three findings from one cause.** In WS9, and in the probes with REL-01 at 2 or Unknown, REL-04 and REL-11 each become a finding whose next step is "do REL-01". Scores are right and there is no double penalty, but a committee sees three items for one action. *Change:* where a control is capped by a rule and its stated level is at or above target, fold its finding into the trigger's finding as `alsoCovers`, keeping the "stated ... counted at" text. This is the AIR-08 pattern. Scores are unchanged. *Goldens:* WS9 REL findings go from 3 to 1; in WS1, REL-11 folds into REL-01, and W2-DESIGN section 4 must be updated.

**SCN-RES-06 (should). Stale design text.** The CLM-WAF-011 row in `W2-DESIGN.md` (line 244) says "REL-01 at 0 or 1". The claim itself is correct. *Change:* align the row with the claim. *Goldens:* none.

**SCN-RES-07 (consider). Two REL rules have no golden.** No golden covers the REL-01 estate threshold with a strong DR answer (WS4 lost it) or the REL-12 rule. *Change:* add WS20 (REL-01 o2, REL-04 o4, REL-11 o4, the rest at 4, which gives REL 3.1 with both controls capped) and WS21 (REL-12 at 0, the rest at 4 with documents, which gives REL 3.3 with REL-11 capped). *Goldens:* two new scenarios.

**SCN-RES-08 (consider). Next step for an Unknown REL-04.** "Establish the current position" reads as an inquiry, not a risk. *Change:* add a per-control next step: "Treat DR as untested until a dated test record is produced." *Goldens:* none.

## 5. Decisions for the owner

| # | Decision | Recommended default |
|---|---|---|
| SD1 | Fix the dependency wording before scores are shown to clients (SCN-RES-01) | Yes. This is a release-gate item |
| SD2 | Severity-first ordering and the visibility of untested designs (SCN-RES-02, 04) | Yes, both before the client release |
| SD3 | Failed DR test: discount only, or also cap REL-11 at 2 (SCN-RES-03) | Discount and "works well" exclusion only, for now |
| SD4 | Fold rule-capped findings into the trigger (SCN-RES-05) | Yes, and update the worked example |

## Sources

- AWS Well-Architected REL13-BP03 "Test disaster recovery implementation to validate the implementation" (desired outcome quoted; risk level High), checked 21 Dec 2026: https://docs.aws.amazon.com/wellarchitected/latest/framework/rel13-bp03.html
- Engine outputs: `packages/engine-core/test/golden/well-architected-iq.json` and scratch runs of `evaluateWellArchitectedIq` (engine 0.2.0), 21 Dec 2026.
