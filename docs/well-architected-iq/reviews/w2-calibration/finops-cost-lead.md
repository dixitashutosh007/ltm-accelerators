# Well-Architected IQ W2 calibration: FinOps and cost practice lead

**Reviewer:** `finops-cost-lead` (AI practice-lead agent). I advise; the product owner decides.
**Date:** 21 Dec 2026. **Reviewed:** engine 0.1.0, rules 0.1.0, catalogue 0.4.0, goldens WS1–WS9, CLM-WAF-006 to 011 (branch `claude/focused-carson-kg0jm5`).
**Method:** ran the engine on 15 of my own inputs, and on the goldens with weights and rules changed in memory only. Nothing in the repository was edited. Constants are LTM heuristics unless a source is given.

## 1. Verdict

**Calibrated with changes.** Pillar scores for COST and SUS are believable for typical estates: a "crawl" estate scores 0.8 for COST and 0.4 for SUS, a "walk" estate scores 3.0. Three items must be fixed before I would put the COST and SUS findings in front of a CFO. COST-02 (budgets and anomaly alerts) is under-weighted against the catalogue's own weight rule. The multi-cloud cap label contradicts the score in golden WS2. The AIR-08 fold has no claim.

## 2. Constants in scope

| Constant | Current | Keep / change | Proposed | Reason | Effect on goldens |
|---|---|---|---|---|---|
| Target level (COST) | 3 | Keep | 3 | Level 3 anchors read as a defined, checked practice. COST-01 level 3 is 85–90% allocated, which matches the FinOps IQ bands (CLM-FIN-124) | None |
| Target level (SUS) | 3 | Keep for now | 3 (see CAL-FIN-10) | SUS findings are Medium at most | None |
| COST-01, COST-03, COST-04 weight | 2 | Keep | 2 | COST-04 targets waste. "Workload optimization and waste reduction" is the top current priority in State of FinOps 2026 (1,192 respondents) | None |
| **COST-02 weight** | 1 | **Change** | **2** | CLM-WAF-002 rule: the base weight is the highest AWS risk level among linked best practices. COST-02 links AWS COST 1, whose COST01-BP01 "Establish cloud budgets and forecasts" is rated **High** risk. No deviation is recorded | WS1 COST 1.7 → 1.5, COST-02 Medium 3 → Critical 6 (#18 → #7). WS8 COST 2.6 → 2.5. WS2, WS3, WS5 COST-02 rises in the list. Overall score unchanged in all nine |
| COST-07 weight | 1 | Keep | 1 | Linked COST02-BP02 and FND06-BP05 are both **Medium**. I withdraw my W1 suggestion FCL-27 (weight 2) | None |
| COST-05, 06, 08, 09 weight | 1 | Keep, verify | 1 | Risk levels of the linked AWS best practices (COST 3, 4, 5, 8; FND 6) not checked here: UNSOURCED. `cloud-modernization-lead` to confirm | None |
| SUS weights | all 1 | Keep | 1 | SUS01-BP02 is Medium. SUS stays a light pillar (PROPOSAL P6) | None |
| Weakest-link trigger | weight 3 only, so COST and SUS never cap | Change | Also name COST-01 as a gateway control (CAL-FIN-05) | Allocation not measured or unknown leaves COST at 2.5 when the rest is at 3 | Cap reported, not binding, in WS3 and WS5 |
| Priority | weight × gap | Keep | Same, plus spend-share step-down for COST and SUS (CAL-FIN-07) | Simple and traceable. Ignores how much spend a finding touches | None in WS1–WS9 |
| Severity bands | Critical 6+, High 4–5, Medium 2–3, Low 1 | Keep values, restate | Critical 6+, High 4, Medium 2–3, Low 1 | Reachable priorities are 1, 2, 3, 4, 6 and 9 only. 5 never occurs | None |
| Cloud roll-up | shares, else equal | Keep for COST and SUS, label basis | "Share of cloud spend, last 12 months". Disclose when equal weighting is assumed (CAL-FIN-06) | Spend share is the right weight for money and a fair proxy for consumption. It is the wrong weight for security or recovery risk | None |
| Half-weight rule | 0.5 | Keep | 0.5 (see CAL-FIN-11) | SUS can rest on one answer | None |
| Fold threshold | COST-01 ≤ 1 | Keep | Same, with claim CLM-WAF-012 (CAL-FIN-03) | Below 70% allocated, AI allocation cannot be fixed separately | None |
| New dependency | none | Add | COST-01 ≤ 1 caps COST-02 and COST-07 at 2 (CAL-FIN-04) | Budgets for all owners and unit costs for all products cannot exist without allocation | None in WS1–WS9 (tested by WS10) |

## 3. Per-scenario judgement

WS1, WS3 and WS8 use a repeating answer pattern, so they test mechanics rather than a coherent client (WS1 automates idle clean-up yet runs non-production around the clock). I judge how the engine reads them.

| # | COST | SUS | Priority list | Would I sign it? |
|---|---|---|---|---|
| WS1 | 1.7, Medium confidence (0.52). A fair summary of the inputs | 2.0, Medium | First COST item is COST-03 at #10 (High). COST-02 not answered sits at #18 with COST-05 and COST-07. A FinOps lead would put "we don't know how budgets work" above commitments | **With CAL-FIN-01**: COST-02 moves to #7 Critical, the order I would choose |
| WS2 | 2.1 (AWS 2.9, Azure 0.9, 60/40). Believable | 2.0 | Azure COST-03 Critical at #12 is right at 40% of spend. SUS-01 Azure (#47) sits above COST-02 Azure (#66); CAL-FIN-01 fixes that (#20 High). **REL 2.1 is shown with "Cannot exceed 2.0"**: see CAL-FIN-02 | **Not until CAL-FIN-02** |
| WS3 | 1.4, Low confidence. COST-01 not answered is Critical at #5: correct, since allocation is the first question on any workload | 2.5 | COST-03 and COST-09 are estate-only and correctly listed as not in scope | Yes |
| WS4 | 2.5 from two questions (COST-01 level 2, COST-03 level 3) | 1.5 from SUS-01 level 1 and SUS-05 level 2 | COST-01 Medium at #11, SUS-01 at #14. For a GCC bank, SUS-01 is usually Not applicable (residency). The golden doesn't exercise that path (WS11) | Yes |
| WS5 | 0, Low. COST-01 Unknown carries AIR-08 | 0, Low | 37 Critical findings is the right message ("establish the facts") but not a roadmap (CAL-FIN-09) | Yes, as a floor test |
| WS6 | 4.0, High (documents only) | 4.0, High | None | Yes |
| WS7 | 3.0 | 3.0 with SUS-01 Not applicable | None | Yes |
| WS8 | 2.6 → 2.5 with CAL-FIN-01 | 2.4 | COST-04 Medium at #8; the rest Low. Proportionate | Yes |
| WS9 | 3.0 | 3.0 | No COST or SUS findings | Yes |

**My own inputs** (engine as built): a crawl estate ranks COST-02 at #43, below three SUS findings. Allocation not measured, with everything else at 3, still scores COST 2.5. No budgets and no anomaly detection scores 2.8 with one Medium finding. In a 95/5 split, a commitment gap on the 5% cloud is Critical at #2. The fold works correctly per cloud.

## 4. Findings

**CAL-FIN-01 (must). COST-02 weight 1 → 2.** CLM-WAF-002 sets the base weight from the highest linked AWS risk level. COST-02 links AWS COST 1, and COST01-BP01 is rated High. No deviation is written down. *Change:* `controls.json` COST-02 `weight: 2`. Regenerate the goldens; the effects are in section 2. COST-02 can then reach Critical (6) when budgets and alerts are absent, level with COST-01, COST-03 and COST-04.

**CAL-FIN-02 (must). Cap label contradicts the score in multi-cloud results.** The cap applies per cloud, then clouds are share-weighted. The pillar still lists the cap, and the page prints "Cannot exceed 2.0 while … is at level 0 or Unknown" (`app.js` line 399). Golden WS2 shows **REL 2.1** with that text (Azure REL-11 at 0). My 95/5 run shows SEC 2.9 with it. This fails scorecard area 5, "labels match what is computed". *Change:* when the cap comes from a subset of clouds, word it per cloud, for example "Azure: cannot exceed 2.0 while REL-11 is at level 0 or Unknown (Azure REL 0.9)". `cap.by[].clouds` already holds the clouds. Whether a risk pillar should apply the cap after combining clouds is decision OD-2.

**CAL-FIN-03 (must). The AIR-08 fold has no claim and is not disclosed.** `engine-rules.json` `folds[0]` has no `claimIds`, and `coverage.heuristics` omits it. That breaks rule 5 in W2-DESIGN section 1 and scorecard area 8. *Change:* add CLM-WAF-012, "AIR-08's finding is reported under COST-01 while COST-01 is at level 1 or below, Unknown or not answered; AIR-08's score is unchanged" (LTM heuristic, STL-13, UNSOURCED). Reference it from the fold and add it to `heuristics`. Also give the fold a `coverText` such as "Includes AI spend: tag AI resources by use case once allocation is in place (AIR-08)", so W4 can say what the folded finding covers. The bare ID in `alsoCovers` is not enough.

**CAL-FIN-04 (should). Allocation dependency rule.** Add to `dependencies`: when COST-01 ≤ 1, cap COST-02 and COST-07 at 2, with the next step "Allocate at least 85% of cloud cost to owners (COST-01); until then budgets per owner and unit costs per product cannot be complete." This follows the REL-01 precedent (CLM-WAF-011): COST-02 level 3 needs "all owners", and COST-07 level 3 needs "all key products", and both need allocated cost. Extend CLM-WAF-011 or add CLM-WAF-013. It changes none of WS1–WS9 and is tested by WS10.

**CAL-FIN-05 (should). COST-01 as a gateway control for the weakest-link cap.** In the FinOps Framework, Allocation sits under "Understand Usage & Cost", alongside Data Ingestion, Reporting & Analytics and Anomaly Management. Without it, the other COST controls have no owner to act. Raising COST-01 to weight 3 would break the CLM-WAF-002 rule (weight 3 is for data exposure or loss of recovery). *Change:* `weakestLink.controls: ["COST-01"]` alongside the weight test, in a claim update to CLM-WAF-007. Effect: allocation not measured or Unknown caps COST at 2.0 (my run: 2.5 → 2.0). In WS3 and WS5 the cap is reported but does not bind.

**CAL-FIN-06 (should). Say what the cloud shares mean.** The page asks for an unexplained "share of each cloud in the overall score". *Change:* label it "Share of cloud spend over the last 12 months (from invoices)". Add `sharesBasis: "spend" | "equal"` to the result, and when shares are absent add to `coverage`: "Clouds weighted equally: no spend shares given." Spend is the right weight for COST and SUS. Without shares, a 95/5 estate scores COST 1.5 instead of 2.9. For security and recovery, spend understates a small cloud running a critical workload (OD-3).

**CAL-FIN-07 (should). Account for spend in COST and SUS findings.** `priority = weight × gap` ignores how much spend a finding touches. *Change:* (a) show "affects N% of cloud spend" on every COST and SUS finding, computed from the shares; (b) when the affected share is below 0.25, lower the severity by one band and rank the finding last within the lower band. This is a new LTM heuristic, so it needs a claim. Single-cloud results and equal two-cloud splits are unchanged, so WS1–WS9 are unaffected. In WS10, Azure COST-03 (10% of spend) moves from Critical #2 to High after COST-02 and COST-04.

**CAL-FIN-08 (consider). Cross-pillar tie-break.** Ties are sorted alphabetically by control ID, so AIR and AUTO come before SEC (WS1: AIR-06 and AUTO-01 before SEC-05). *Change:* break ties by catalogue pillar order, then control order.

**CAL-FIN-09 (consider). Severity is not the roadmap.** Medium holds 25 of 46 findings in WS1. *Change:* restate CLM-WAF-009 as "High 4". In W4, sequence by dependency (COST-01 before COST-02 and COST-07), and group Unknown and not-answered findings into one discovery item (WS5).

**CAL-FIN-10 (consider). SUS target.** Keep 3. In W5, an overlay could lower it to 2 where the client has no emissions-reporting obligation or commitment. `sovereignty-compliance-lead` sources the obligations.

**CAL-FIN-11 (consider). Single-question pillars.** A GCC bank answering SUS-01 Not applicable gets a SUS score from SUS-05 alone. *Change:* label such a pillar "indicative: one question".

## 5. Additional reference scenarios

**WS10 FinOps crawl, AWS and Azure 90/10.** Workshop, estate, `clouds: [aws, azure]`, `cloudShares: {aws: 0.9, azure: 0.1}`, `aiUse: production`. Every question not listed is `at(qid, 2)`, stated. COST-01 o0; COST-02 o1; COST-03 o2 with `byCloud.azure` o0; COST-04 o1; COST-05 o0; COST-06 o1; COST-07 o3; COST-08 o1; COST-09 o1; SUS-01 o0; SUS-02 o1; SUS-03 rating 1 ("Retention set for logs only"); SUS-04 o0; SUS-05 o0; AIR-08 o0.
- *Today:* COST 1.1 (AWS 1.1, Azure 0.8), SUS 0.4, overall 1.7. Order: #1 COST-01 Critical +AIR-08, #2 COST-03 [azure] Critical, #3 COST-04 High, COST-02 at #43. COST-07 level 3 raises no finding.
- *Expected after CAL-FIN-01, 04, 05, 07:* COST **1.0** (AWS 1.0, Azure 0.7), COST-01 cap reported but not binding, SUS 0.4, overall 1.7. COST order: COST-01 Critical +AIR-08; COST-02 High; COST-04 High; COST-03 [azure] High ("affects 10% of cloud spend"); COST-07 Low, capped. Scores simulated; step-down and cap report worked by hand.

**WS11 Executive GCC bank, residency-fixed regions.** As WS4, but `SUS-01-Q1: {value: "na", rationale: "Region fixed by data residency regulation"}` and SUS-05 o0. *Expected:* SUS 0 from SUS-05 alone, flagged "indicative: one question" (CAL-FIN-11). Coverage lists SUS-01 Not applicable with its rationale. SUS-05 is the only SUS finding (Medium 3).

## 6. Decisions for the owner

| # | Decision | Options | Recommended default |
|---|---|---|---|
| OD-1 | COST-02 weight | (a) 2, per the CLM-WAF-002 rule; (b) keep 1 and record the deviation | **(a)** |
| OD-2 | Cap in multi-cloud risk pillars | (a) word the cap per cloud and keep share-weighting; (b) cap the combined pillar at 2.0 whenever any cloud is capped | **(a) now**, with (b) put to `resilience-lead` and the security review. For COST and SUS, (a) only |
| OD-3 | Basis of cloud weights | (a) one spend-share field, labelled and disclosed; (b) spend for COST and SUS, workload criticality for SEC and REL | **(a) in W2**, (b) considered in W4 with the resilience lead |
| OD-4 | Spend-share step-down | (a) show the share and step down below 0.25; (b) show the share only | **(a)** |
| OD-5 | Allocation as a foundation | (a) dependency rule and gateway cap; (b) dependency rule only; (c) neither | **(a)** |
| OD-6 | Goldens | Approve the COST and SUS outcomes of WS1–WS9 after CAL-FIN-01 to 03, and add WS10 and WS11 | **Approve on those conditions** |
| OD-7 | COST and SUS scores for clients | Release after the must items, or wait for all leads | **After the must items**, always with confidence, never as a savings figure |

## Sources (all checked 21 Dec 2026)

- AWS COST01-BP01, risk High: https://docs.aws.amazon.com/wellarchitected/latest/framework/cost01-bp01.html (COST01 page: .../cost01.html)
- AWS COST02-BP02 and COST02-BP03, risk Medium: https://docs.aws.amazon.com/wellarchitected/latest/framework/cost02-bp02.html , .../cost02-bp03.html
- AWS FND06-BP05, risk Medium: https://docs.aws.amazon.com/wellarchitected/latest/framework/fnd06-bp05.html
- AWS SUS01-BP02, risk Medium: https://docs.aws.amazon.com/wellarchitected/latest/framework/sus01-bp02.html
- FinOps Framework domains: https://www.finops.org/framework/domains/
- State of FinOps 2026 (1,192 respondents): https://data.finops.org/
- LTM: W2-DESIGN.md, engine-rules.json, evaluate.ts, `app.js` (shares lines 153–163, cap label line 399), golden file, CLM-WAF-002 and 006 to 011, CLM-FIN-124.

**UNSOURCED:** AWS risk levels for the best practices linked to COST-05, COST-06, COST-08 and COST-09; the 0.25 step-down threshold (LTM heuristic, to be calibrated on the first client assessments).
