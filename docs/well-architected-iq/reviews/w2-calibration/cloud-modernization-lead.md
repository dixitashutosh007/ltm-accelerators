# Well-Architected IQ W2: calibration review (Cloud and Modernization)

**Date:** 21 Dec 2026  **Reviewer:** `cloud-modernization-lead` (AI practice-lead agent; advises, does not sign off)  **Reviewed:** engine 0.1.0, rules 0.1.0, catalogue 0.4.0, goldens WS1–WS9 on branch `claude/focused-carson-kg0jm5`
**Scope:** the cross-cutting constants, plus OPS, PERF and AUTO in depth. SEC and REL weights and the REL-01 rule belong to the security and resilience leads, and COST, SUS and AIR to the FinOps and strategy leads.

**Method.** I read W2-DESIGN sections 3–5, 7 and 8, `engine-rules.json`, `evaluate.ts`, the golden file, claims CLM-WAF-002 and 006–011, and the catalogue. I reran WS1–WS9 and eight scenarios of my own through the engine, then through a scratch copy of the engine with the changes below applied, so that every "effect on goldens" figure is computed, not estimated. Scratch scripts: `/tmp/claude-0/s/997277037040/scratchpad/cml-lead/`. No repository file other than this report was changed. Every constant reviewed is an LTM heuristic (UNSOURCED by nature). I argue from consulting judgement, and cite provider guidance only where it applies.

## 1. Verdict

**Calibrated with changes.** The headline pillar and overall scores in all nine goldens are believable, and only one moves under my changes (WS2 reliability, 2.1 to 2.0). The engine is not yet fit for a client for four reasons: severity marks too many findings Critical; unanswered questions appear as Critical client risks; the weakest-link cap is lost when clouds are combined; and OPS, PERF and AUTO can never be capped, so a missing incident process can still read as 2.8 of 4.

## 2. Constants in scope

| Constant | Current | Keep / change | Proposed | Reason | Effect on goldens |
|---|---|---|---|---|---|
| Target level (CLM-WAF-006) | 3 for every control | Keep | 3. Note AUTO-07 and AUTO-08 for the W5 overlays (CAL-CML-12) | Level 3 is the first anchor that is defined, applied across the scope and checked. For OPS, PERF and AUTO the level-3 anchors are a fair "good enough for production" bar | None |
| What triggers the cap (CLM-WAF-007) | Any weight-3 control | **Change** | A catalogue flag `capsPillar`. Weight-3 controls start flagged, and OPS-04 (both scopes) and OPS-07 (estate) are added | Weight follows AWS risk level, with weight 3 kept for data exposure and stopped recovery (CLM-WAF-002). That rule is sound for weights, but it means OPS, PERF, AUTO, COST, SUS and AIR can never cap. See CAL-CML-04 | No headline moves. WS1 and WS5 OPS now show a cap that does not lower the score (OPS-07 Unknown); WS1 OPS confidence stays Low |
| Cap value | 2.0 | Keep | 2.0 | It sits below target 3, so a capped pillar can never read as "at target". It is strong enough to matter (my test: SEC with only SEC-02 at 0 falls from 3.6 to 2.0) | None |
| Cap trigger level | 0, Unknown or blank | Keep | Same. Whether level 1 should also cap (for example at 2.5) is a question for the security and resilience leads | A level-1 anchor describes partial practice, not absence | None |
| Cap across clouds | Applied per cloud only; the overall pillar is the share-weighted mean | **Change (must)** | If any rated cloud's pillar is capped, the overall pillar is capped too | My test: AWS 90% and Azure 10%, all level 4, Azure SEC-02 at level 0. Security shows **3.8** and the overall posture **4.0**, alongside a Critical finding. I would not sign that. An attacker targets the weakest cloud | WS2 REL 2.1 → 2.0. Nothing else moves |
| Confidence points (CLM-WAF-008) | 1.0 / 0.8 / 0.5 / 0 | Keep | Same | The order matches how independently each kind of evidence can be checked | None |
| High band | ≥ 0.75 | Keep | Same | An all-document pillar scores 0.80 and reaches High, while an all-stated pillar cannot | None |
| Medium band | ≥ 0.5 | **Change** | ≥ 0.4 | An all-stated pillar scores exactly 0.50, so one Unknown on a weight-1 control drops it to Low (my test: OPS 0.46, PERF 0.40). Almost every real workshop has some Unknowns, so Low would stop telling the client anything. At 0.4, an all-stated pillar can have up to a fifth of its weight Unknown and stay Medium | WS1 AUTO and AIR, Low → Medium. WS3 REL, Low → Medium. Every overall confidence band is unchanged, because the weight-3 Unknown rule still applies |
| Low when a weight-3 control is Unknown | On | Keep and extend | Also applies to `capsPillar` controls | Consistent with the cap | None beyond the line above |
| Priority (CLM-WAF-009) | weight × gap | Keep | Same | Simple and traceable | None |
| Critical band | priority ≥ 6 | **Change** | Critical only when priority ≥ 6 **and** weight 3. Weight 2 at gap 3 (priority 6) becomes High | Today any weight-2 control at Unknown or 0 is Critical: landing zone, IaC, performance targets, AI guardrails. WS5 has 37 Criticals out of 63 findings and WS1 has 9. A CIO discounts a page of red. Critical should mean data exposure or loss of recovery | Critical counts: WS1 9→4, WS2 15→8, WS3 9→1, WS5 37→9. WS4, WS8 and WS9 unchanged |
| High / Medium / Low | 4 / 2 / 1 | Keep | Same | Spread is reasonable in my realistic estate (2 Critical, 8 High, 39 Medium, 7 Low after the change) | As above |
| Unknown gap | Scored as level 0 (gap 3) | Keep for Unknown | Blank is handled separately (CAL-CML-02) | Unknown counts as risk under the framework | See CAL-CML-02 |
| Minimum scored share | 0.5 | Keep | Same | It cannot trigger with catalogue 0.4.0. It is a safe guard for future changes | None |
| Pillar weighting (D3) | Equal | Keep, add a presentation guard | Equal, but the overall posture is always shown with the lowest pillar and its cap (CAL-CML-06) | AWS: "Security and operational excellence are generally not traded-off against the other pillars", while the others are traded by business context. An equal mean treats every pillar as tradeable. I am not proposing a new cap; naming the lowest pillar is enough | None |
| Cloud weighting (D4) | Shares, else equal | Keep, define the basis | Record what the share means (default: share of in-scope critical workloads; spend as the alternative) and show it | Without a basis, a CIO cannot challenge the 60/40 | None |
| Weakest cloud | Named when the raw score is strictly lower | **Change** | Named only when the displayed one-decimal scores differ. Consider a 0.5 threshold | A difference of 0.08 named GCP as weakest while both clouds rounded close to 3.0 | None in the goldens |
| Finding tie-break | Weight, then alphabetical control ID | **Change** | Weight, then known level before Unknown, then catalogue pillar order | Alphabetical order puts AIR ahead of AUTO, OPS and PERF in every tie. WS1's fifth finding is "AI guardrails: Unknown" for that reason alone | Order in WS1 and WS3 only |

## 3. Per-scenario judgement

| WS | Headline | Would I sign it? |
|---|---|---|
| WS1 AWS estate, mixed | 1.7 Low; pillars 1.4–2.0 | **Numbers yes; findings no.** The scores fit a mid-maturity estate. Of 46 findings, 9 are Critical, including **AUTO-01 "Not answered"** (we did not ask, yet it shows as Critical) and OPS-07, PERF-01 and AIR-06 at weight 2. The top four (REL-04 Unknown, SEC-09 Unknown, REL-03 at 1, SEC-03 at 1) are right. The answers are a synthetic cycle, so the top five are partly arbitrary (CAL-CML-10) |
| WS2 AWS + Azure | 2.0 Medium; AWS 2.9, Azure 0.9 | **Yes for the mechanics.** Azure is named weakest everywhere and the top five are Azure weight-3 gaps at 0, all correct. It is artificial (Azure two levels lower on every control) and the cap never matters at the overall level. REL moves to 2.0 under CAL-CML-01 |
| WS3 GCP workload | 1.7 Low | **No as it stands.** The top finding is **SEC-03 "Not answered", Critical 9**, and four of the nine Criticals are blanks. After the changes the top five are REL-04 at 1, then AUTO-01, OPS-06, REL-02 and SEC-08 at High, which is believable for a workload review. AUTO 1.0 is plausible for a hand-built workload |
| WS4 executive, GCC bank | 2.0 Medium 0.61 | **Yes, marked indicative.** PERF 1.3 and SUS 1.5 rest on two questions each, so a one-decimal score overstates the precision (CAL-CML-13). PERF-01 at 1 (High 4) ranks above REL-03 and SEC-02 at 2 (Medium 3). That is defensible arithmetic, but a bank CIO may challenge it, so the report should say why |
| WS5 all Unknown | 0.0 Low | **Score yes; findings no.** Sixty-three "Establish the current position" findings, 37 of them Critical, is not a report. Collapse them to one evidence-gap finding per pillar (CAL-CML-09) |
| WS6 all top, documented | 4.0 High 0.80 | **Yes.** |
| WS7 batch with Not applicable | 3.0 Medium; 0 findings | **Yes.** It shows Not applicable working. Only three Not applicable answers, so "Not rated" is not exercised (expected with 0.4.0) |
| WS8 AI pilots | 2.5 Medium; 29 findings, none above Medium | **Yes.** It reads as a "developing" estate with no top priority, which is honest. The four AIR controls are scored and the rest listed as advice |
| WS9 REL-01 rule | 2.9; REL 2.4 | **Yes.** REL-01 Critical, REL-04 and REL-11 capped and Medium, with the dependency's next step. The resilience lead owns the cap level |

## 4. Findings

| ID | Tag | Finding | Proposed change |
|---|---|---|---|
| CAL-CML-01 | must | The weakest-link cap is lost when clouds are combined. Security reads 3.8 and the overall 4.0 while one cloud has no strong authentication | In `evaluate.ts` pillar roll-up: when any rated cloud's pillar has a cap, `raw = min(shareWeightedMean, cap)`. Report "Held at 2.0 by SEC-02 on Azure". Amend CLM-WAF-007 |
| CAL-CML-02 | must | Blank ("Not answered") produces client findings with Critical and High severity. WS1 has 4 and WS3 has 4, including WS3's top finding. That reports our gap as the client's risk | Keep blank as level 0 in the score (never flatter). In findings, give blank no severity, list it under "Not answered: complete before issue", and leave it out of the top-N and the client view. The page warns before producing a report while blanks remain in workshop mode |
| CAL-CML-03 | should | Critical is overused (WS5: 37 of 63) | Critical needs weight 3 (in engine-rules: `severity.criticalMinWeight: 3`). Amend CLM-WAF-009 |
| CAL-CML-04 | should | OPS, PERF and AUTO can never cap. My tests: OPS-04 (no incident process) at 0 with all else at 3 gives OPS 2.5. Add OPS-07 (no landing zone) at 0 with all else at 4, and OPS reads 2.8. AWS rates OPS10-BP01 (incident process) as high risk, a "foundational, must-do practice within a pillar" | Add `capsPillar: true` to the catalogue schema. Set it on the nine weight-3 controls, OPS-04 and OPS-07 (catalogue 0.5.0, owner sign-off). Weights unchanged. With it, those two tests give OPS 2.0. I propose no cap for PERF (a pillar AWS treats as tradeable) or AUTO (its answers move together in practice). The security lead should consider AUTO-08 at level 0 (agents acting with broad permissions and no rules) |
| CAL-CML-05 | should | The Medium confidence band sits exactly on the stated-evidence value | Medium ≥ 0.4. Amend CLM-WAF-008 |
| CAL-CML-06 | should | The overall posture can hide a capped Security or Reliability pillar (WS9: 2.9 overall with REL 2.4; my test: 3.7 overall with SEC 2.0) | In the result and report, `overall` carries `lowestPillar {id, score, cap}`, and the headline always shows both. No new cap |
| CAL-CML-07 | should | The weakest cloud is named on differences too small to see | Compare rounded scores. Option: name a weakest cloud only when the gap is 0.5 or more |
| CAL-CML-08 | should | The tie-break is alphabetical | Weight, then known level before Unknown, then catalogue pillar order |
| CAL-CML-09 | should | When everything is Unknown, the report floods with findings | When Unknown makes up a third or more of a pillar's in-scope weight, raise one pillar finding: "Position not established: N of M controls Unknown". The severity is the highest of its members, and the per-control list goes to the backlog |
| CAL-CML-10 | should | The goldens are synthetic (cycled answers) and never test cross-cloud capping or a hidden OPS gap | Add WS10–WS12 (section 5). Keep WS1 for the worked example |
| CAL-CML-11 | consider | Some answers can contradict each other with no flag: PERF-06 at 3 ("pass or fail against targets") with PERF-01 at 0 or 1 (no targets); AUTO-04 at 3 ("corrected through code") or OPS-07 at 4 ("landing zone as code") with AUTO-01 at 0 or 1 (under half the infrastructure in code) | Add consultant-facing consistency warnings, not caps. The PERF-01 → PERF-06 pairing could become a dependency like REL-01's later |
| CAL-CML-12 | consider | A target of 3 is demanding for AUTO-07 (AIOps correlation across tools). For AUTO-08, a client that enforces read-only AI use (level 2) is told to give agents scoped identities to change production | For W5: AUTO-07 target 2 by default. For AUTO-08, level 2 meets target when read-only use is enforced by policy, or reword the level-3 anchor. Record now as W5 inputs |
| CAL-CML-13 | consider | In executive mode a pillar score can rest on two questions (estate PERF: PERF-01 and PERF-03; SUS) | Mark executive pillar scores "indicative (n questions)" in the result and report |
| CAL-CML-14 | consider | Rounding can show 4.0 when not every control is at level 4 | Show 4.0 only when every scored control is at 4; otherwise show at most 3.9 |

## 5. Additional reference scenarios

All use workshop mode, assessed on 21 Dec 2026, with stated evidence unless noted. "Current" is today's engine and "Expected" is after CAL-CML-01 to 05.

- **WS10: realistic mid-maturity AWS estate.** Estate scope, `aiUse: pilots`. Levels:
  - OPS-01 to 05, 07 and 09 at 2; OPS-08 at 1.
  - SEC-02 and SEC-07 at 3; SEC-01, 03, 04, 05, 08 and 09 at 2; SEC-06, 10 and 11 at 1; SEC-12 Unknown.
  - REL-02 at 3; REL-01, 03 and 11 at 2; REL-04, 06 and 10 at 1; REL-12 Unknown.
  - PERF-01 and PERF-07 at 1; PERF-03 and PERF-08 at 2.
  - COST-01, 02 and 03 at 2; COST-04, 05, 06 and 08 at 1; COST-07 at 0; COST-09 Unknown.
  - SUS-01, 02 and 03 at 1; SUS-04 at 2; SUS-05 at 0.
  - AUTO-01, 02, 03 and 09 at 2; AUTO-04, 05, 06 and 08 at 1; AUTO-07 Unknown.
  - AIR at 2.

  **Current:** overall 1.6 Low; OPS 1.9, SEC 1.8 (cap from SEC-12 Unknown), REL 1.6, PERF 1.4, COST 1.3, SUS 1.0, AUTO 1.5, AIR 2.0; 3 Critical, 7 High. **Expected:** same scores; REL, COST and AUTO confidence Medium; 2 Critical (SEC-12 Unknown, REL-04 at 1), 8 High.
- **WS11: AWS 90% and Azure 10%.** Estate scope, `aiUse: none`. Every answer at level 4, except SEC-02 on Azure at o0. **Current:** SEC 3.8, overall 4.0. **Expected:** SEC 2.0, held by SEC-02 on Azure; overall 3.7; one Critical finding.
- **WS12: hidden operations gap.** Estate scope, single cloud, `aiUse: pilots`. Every answer at level 3, except OPS-04 at level 0. **Current:** OPS 2.5, overall 2.9, one Critical finding. **Expected:** OPS 2.0, held by OPS-04; overall 2.9; one High finding.

## 6. Decisions for the owner

| # | Decision | Options | Recommended default |
|---|---|---|---|
| CD-1 | Does the weakest-link cap carry to the combined pillar score in a multi-cloud estate? | (a) Yes; (b) no, and only name the weakest cloud | **(a)** |
| CD-2 | Is Critical kept for weight-3 controls? | (a) Yes; (b) keep priority ≥ 6 | **(a)** |
| CD-3 | Should the cap trigger be decoupled from weight, adding OPS-04 and OPS-07? | (a) `capsPillar` flag with those two added (catalogue 0.5.0); (b) keep weight 3 as the trigger | **(a)** |
| CD-4 | Medium confidence band | (a) 0.4; (b) keep 0.5 | **(a)** |
| CD-5 | How are blank answers handled in the report? | (a) No severity, shown as "complete before issue", report warns; (b) treated as Unknown | **(a)** |

The other changes (CAL-CML-06 to 14) are presentation, tests or W5 inputs, and need no decision unless the owner wants one. The goldens should be regenerated after CD-1 to CD-5, with the diff explained (AGENT.md rule 3).

## Sources

- AWS Well-Architected Framework, *Definitions*: the risk levels ("A high risk best practice is considered a foundational, must-do practice within a pillar") and the pillar trade-off statement quoted above. https://docs.aws.amazon.com/wellarchitected/latest/framework/definitions.html (checked 21 Dec 2026)
- AWS Well-Architected, *OPS10-BP01 Use a process for event, incident, and problem management*: "Level of risk exposed if this best practice is not established: High". The page is marked for historical reference; current guidance is in the framework whitepaper. https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_event_response_event_incident_problem_process.html (checked 21 Dec 2026)
- Repository: `packages/engine-core/src/accelerators/well-architected-iq/{engine-rules.json,evaluate.ts,catalogue/*.json}`, `packages/engine-core/test/golden/well-architected-iq.json`, `packages/engine-core/src/claims/claims-register.json` (CLM-WAF-002, 006–011), `docs/well-architected-iq/W2-DESIGN.md`, `Accelerators/well-architected-iq.html` (calibration banner, line 26).
