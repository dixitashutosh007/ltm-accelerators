# Well-Architected IQ W2 scenario review: FinOps and cost practice lead

**Reviewer:** `finops-cost-lead` (AI practice-lead agent). I advise; the product owner decides.
**Date:** 21 Dec 2026. **Reviewed:** engine 0.2.0, rules 0.2.0, catalogue 0.5.0, goldens WS1–WS19, CLM-WAF-002, 007, 009–012 (branch `claude/focused-carson-kg0jm5`).
**Method:** goldens and rules read; 11 own probes (P1–P11) run on the engine. Nothing in the repository was edited. Numbers are engine output; constants are LTM heuristics.

## 1. Verdict

**Sign off with changes.** COST and SUS scores are believable in all 19 scenarios, and the allocation rules (COST-01 cap, COST-01 dependency, AIR-08 fold) work as I intended. Two must items before clients see COST results: the combined cap (K1) marks a whole estate down for a gap on 10% of spend, and WS16's roadmap opens with a commitment gap on 10% of spend.

## 2. Implementation check

| Finding | Status | Difference and whether it matters |
|---|---|---|
| CAL-FIN-01 COST-02 weight 2 | As intended (K10, CLM-WAF-002 note) | WS1 COST 1.5, WS8 2.5 as predicted. Not capping, so High at most (K5); no budgets is High 6, #1 (P10). Fine |
| CAL-FIN-02 cap label | Different (K1 combined cap) | The label now matches the score (WS2 REL 2.0). For COST it over-penalises a minority cloud: **SCN-FIN-01** |
| CAL-FIN-03 AIR-08 claim | As intended | CLM-WAF-012 in `coverage.heuristics`. Page shows a bare "Also covers AIR-08"; claim omits Unknown. Minor (SCN-FIN-07) |
| CAL-FIN-04 allocation dependency | As intended (CLM-WAF-011) | Unknown and blank count as 0 (WS10, P1–P4) |
| CAL-FIN-05 COST-01 caps the pillar | As intended, extended by K4 | COST-01 Unknown, rest strong: 2.0 (P3, P4); level 1 caps at 2.5. Sound |
| CAL-FIN-06 shares basis | Partly | Result discloses equal weighting (`app.js` line 397); input label unchanged (line 164): **SCN-FIN-06** |
| CAL-FIN-07 spend step-down | Deferred to W4 | It matters in WS16 and P5: **SCN-FIN-02** |
| CAL-FIN-08 tie-break | As intended, but incomplete | A High can rank above a Critical of equal priority: **SCN-FIN-04** |
| CAL-FIN-09 severity is not the roadmap | Partly | Criticals WS5 37 → 13. Claim still says "High 4–5". Sequencing in W4 |
| CAL-FIN-10 SUS target | As intended (kept at 3; overlay in W5) | – |
| CAL-FIN-11 single-question pillar | Stricter than I proposed | "Not rated" (K11) instead of "indicative". Better; reason text: **SCN-FIN-05** |

## 3. Scenarios

| # | COST / SUS | Priority list (COST/SUS items) | Sign? |
|---|---|---|---|
| WS1 | 1.5 / 2.0, Medium | COST-03 High #12. COST-02 blank, listed under "complete before issue" | Yes |
| WS2 | 2.1 (AWS 2.9, Azure 0.9) / 2.0 | Azure COST-03 High #12. COST-02 Azure #25 now ranks above SUS | Yes |
| WS3 | 1.4 Low / 2.5 | COST-01 blank, so the report is blocked for clients. COST-02 High #8 | Yes |
| WS4 | 2.0 / 2.0, indicative | COST-03 High #4. COST-01 listed as "reported, not evidenced" | Yes |
| WS5 | 0 / 0, insufficient | COST-01 Critical at #26, behind 16 High 6 items | Yes with a note (SCN-FIN-04) |
| WS6, WS7, WS9 | 4.0 / 4.0; 3.0 / 3.0 (SUS-01 N/A); 3.0 / 3.0 | None | Yes |
| WS8 | 2.5 / 2.4 | COST-02 Medium #14. Proportionate | Yes |
| WS10 | 2.2 / 1.8 | COST-01 High #6 +AIR-08; COST-07 a separate Low, capped by COST-01 | Yes with a note (SCN-FIN-03) |
| WS11–WS13, WS15, WS18 | 4.0 or 3.0 / 4.0 or 3.0 | None | Yes. WS11 does not test the COST path of K1 (SCN-FIN-01) |
| WS14 | 2.5 / 2.5, indicative | COST-01 Medium #8 | Yes |
| WS16 | 1.0 (AWS 1.0, Azure 0.8) / 1.0 | #1 is Azure COST-03 (10% of spend), ahead of allocation (#2) and budgets (#3) | **No** until SCN-FIN-02 |
| WS17 | 3.0 / not rated | Reason shown: "fewer than 2 controls scored" | Yes with a note (SCN-FIN-05) |
| WS19 | 3.0 / 3.0 | AI Unknowns fold into AIR-07; AIR-08 not folded twice | Yes |

**Double penalty (COST-01 cap plus the COST-01 dependency).** None on the score: the pillar takes the lower of cap and mean. COST-01 at 1 gives 2.5 whether the rest is at 3 or at 4 with documents (P1, P2). The findings duplicate (SCN-FIN-03).

## 4. Findings

**SCN-FIN-01 (must). K1 marks the whole estate down for a minority-cloud allocation gap.** P5: AWS 90 / Azure 10, every answer at level 4 with documents, COST-01 "not measured" on Azure only. Result: COST **2.0** (AWS 4.0, Azure 2.0), and COST-01 [azure] is Critical #1. Weighted by share, COST would be 3.8. COST-01 measures allocation as a share of cost, so at least 90% of this estate's spend is allocated: level 3 or 4 on COST-01's own options. The score contradicts the question. *Change:* set `weakestLink.acrossClouds` per pillar. Keep the lowest cap (K1) for SEC, REL, OPS and AIR. For COST, weight each cloud's capped score by its share and word the cap per cloud ("Azure: cannot exceed 2.0 while COST-01 is at level 0"). Update CLM-WAF-007. *Goldens:* WS1–WS19 do not change, because no golden has a COST cap held by a minority cloud. Add P5 as WS20 (COST 3.8, cap named for Azure only).

**SCN-FIN-02 (must; owner decision OD-B). Crawl roadmap leads with commitments on 10% of spend.** In the FinOps Framework, allocation sits in "Understand Usage & Cost" and rate optimisation in "Optimize Usage & Cost". A CFO will ask why commitments come before knowing who owns the spend. *Change:* bring CAL-FIN-07 forward. Show "affects N% of cloud spend" on COST and SUS findings. Below a 0.25 share, step severity down one band and keep the priority for ordering within that band. The 0.25 threshold is a new LTM heuristic and needs a claim. *Goldens:* only WS16 changes. Azure COST-03 goes from High 6 at #1 to Medium at #5. The four COST Highs move up one place. WS2 (40%) is unchanged.

**SCN-FIN-03 (should). One cause, one finding for dependency caps.** A COST control answered above target but capped by the COST-01 rule raises its own finding: in P2, documented level-4 budgets show as "Medium: budgets", which reads as a contradiction. *Change:* fold these findings into COST-01's finding (`alsoCovers`), leaving scores unchanged, and extend CLM-WAF-012. *Goldens:* WS10 findings go from 36 to 35, and COST-01 shows "+AIR-08, COST-07". WS1 and WS9 show the REL equivalent, for `resilience-lead`.

**SCN-FIN-04 (should). Severity is missing from the sort.** *Change:* sort by priority, then by severity band, then by the existing keys. *Goldens:* the order changes only. In WS1, OPS-07 moves from #7 to #5. In WS5, OPS-04, OPS-07, COST-01 and AIR-07 take #10–#13 (COST-01 moves from #26 to #12).

**SCN-FIN-05 (should). The "not rated" reason is engine language.** WS17 shows "fewer than 2 controls scored". *Change:* say "Not rated: only one sustainability question applies in this review, because region choice is marked Not applicable (rationale). The workshop review rates this pillar." *Goldens:* add `notRatedReason` to the view; no score change.

**SCN-FIN-06 (should). The share input still lacks its basis.** *Change:* relabel the input "Share of cloud spend over the last 12 months (from invoices)". *Goldens:* none.

**SCN-FIN-07 (consider). Claim and fold wording.** Add "Unknown or not answered" to CLM-WAF-012. Change CLM-WAF-009 to "High at 4". Replace "Also covers AIR-08" with "Includes AI spend: tag AI resources by use case once allocation is in place (AIR-08)". *Goldens:* none.

**SCN-FIN-08 (consider). WS16 does not test what I proposed.** As built, all COST and SUS answers are level 1, so COST-01 at 0 with a capped COST-07 is untested on two clouds. My original mix (P8) gives COST 1.0 (AWS 1.0, Azure 0.7), SUS 0.4 and core posture 1.6. COST-01 is Critical #1 +AIR-08, and COST-07 is Low and capped. *Change:* add P8 as WS21. *Goldens:* one new scenario.

## 5. Decisions for the owner

| # | Decision | Options | Recommended default |
|---|---|---|---|
| OD-A | Cross-cloud cap for COST | (a) weight capped per-cloud scores by spend share, word the cap per cloud; (b) keep K1 for COST | **(a)**. Risk pillars keep K1 |
| OD-B | Timing of CAL-FIN-07 | (a) spend share and step-down now; (b) show the share now, step down in W4; (c) keep deferred and accept WS16 as it is | **(a)**. (b) is the minimum before client release |
| OD-C | Fold dependency-only findings | (a) COST only; (b) every dependency rule, after the resilience lead agrees; (c) none | **(a)** |

## Sources (checked 21 Dec 2026)

- AWS COST01-BP01, risk level High: https://docs.aws.amazon.com/wellarchitected/latest/framework/cost01-bp01.html
- FinOps Framework domains: https://www.finops.org/framework/domains/
- LTM: `engine-rules.json`, `evaluate.ts` lines 568–575, `app.js` lines 164, 397, 435, 457, `questions.json` COST-01-Q1, golden file, claims register.

**UNSOURCED:** the 0.25 spend-share threshold in SCN-FIN-02 (an LTM heuristic, to be calibrated on the first client assessments).
