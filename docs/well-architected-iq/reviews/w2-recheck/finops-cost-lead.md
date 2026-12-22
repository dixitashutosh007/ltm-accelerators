# Well-Architected IQ W2 recheck: FinOps and cost practice lead

**Reviewer:** `finops-cost-lead` (AI agent). I advise; the owner decides.
**Date:** 22 Dec 2026, commit 5e1a15b. 57 engine tests pass; eight probes (R1–R8). Only this report was changed. Every constant is an LTM heuristic.

## 1. Verdict

**I sign WS16.** Option (b), which I called the minimum before client release, is built. The Azure commitment gap is still #1 (High 6). It now reads "Affects 10% of cloud spend", above allocation and budgets at 100%, so a CFO sees the context. What remains open: the page does not say how the list is ordered. The column is headed "Priority", but the order is identical whether Azure carries 10% or 90% of spend (R2). See N2.

**Banner:** none of my items is a must. From my side the banner can lift once the rest of V21 is met. I would prefer N1 and N2 first; both are text only.

## 2. Implementation check

| Item | Status | Evidence |
|---|---|---|
| SCN-FIN-01 COST cap weighted by spend share | As proposed | WS21: COST 3.8 (AWS 4.0, Azure 2.0). Risk pillars keep the lowest cap (WS11 SEC 2.0). Wording: N1 |
| SCN-FIN-02 spend share and step-down | Option (b) built | Spend share shows on COST and SUS findings only. The step-down moves to W4 |
| SCN-FIN-03 fold capped findings | As proposed, applied to every rule | WS10: COST-07 folds into COST-01. WS21: COST-02 and COST-07 fold. The older AIR-08 fold lacks the same guard: N3 |
| SCN-FIN-04 sort | Reversed (severity first). **I agree** | If priority came first, a Critical raised by a flag at priority 4 would sit below a non-capping High 6. No effect on WS16 |
| SCN-FIN-05 not-rated reason | As proposed | Plain reason text (`evaluate.ts` line 344) |
| SCN-FIN-06 share input label | As proposed | "…over the last 12 months, from invoices (%)" (`app.js` line 156) |
| SCN-FIN-07 claim wording | Mostly done | CLM-WAF-012 still does not say "Unknown or not answered". CLM-WAF-009 says "High at 4 or 5", but a priority of 5 cannot occur. Acceptable |
| SCN-FIN-08 scenarios | As proposed | WS24 reproduces my P8 mix: COST 1.0 (AWS 1.0, Azure 0.7), SUS 0.4, core 1.6, COST-01 Critical #1. COST-07 now folds (better). WS21 reproduces P5 |

## 3. New problems

**N1 (should). The cap note names only the lowest cap.** In R4, AWS carries 90% of spend with COST-01 at level 1, and Azure 10% at level 0. COST is 2.5. The note mentions only "COST-01 on Azure, 10% of spend: cannot exceed 2.0". The AWS cap of 2.5, which drives the score, is missing. *Fix (page):* list each cloud's cap from `byCloud`: "Azure (10% of spend): cost score cannot exceed 2.0 while COST-01 is at level 0". *Golden:* none.

**N2 (should). The page does not say how findings are ordered.** *Fix:* add one line: "Ordered by severity, then by gap times control weight. Share of spend does not yet change the order; the roadmap sets the sequence." *Golden:* none if the line is on the page; notice text in every scenario if it is added to `notices`.

**N3 (should). AIR-08 disappears when COST-01 is blank.** In R5, AIR-08 at level 0 is folded into a COST-01 finding that does not exist. The fold loop at `evaluate.ts` lines 610–615 lacks the check that V13 added for the other folds. Consultant view only (blanks close the client view). *Golden:* none (WS3 has no AI in scope).

**N4 (should, W4).** WS21 shows a Critical on a cloud with 10% of spend while COST is 3.8, above target. WS24 ranks Azure COST-03 (10% of spend) above budgets. Use WS16, WS21 and WS24 to test the W4 step-down. *Golden:* none now.

**N5 (consider).** Shares below 0.5% display as "Affects 0%" (R7). Show "under 1%" instead. *Golden:* none.

## 4. Sources

- FinOps Framework domains. Allocation sits in "Understand Usage & Cost", Budgeting in "Quantify Business Value" and Rate Optimization in "Optimize Usage & Cost". https://www.finops.org/framework/domains/ (checked 22 Dec 2026)

**UNSOURCED:** the step-down threshold. It stays an LTM heuristic, deferred to W4, and needs a claim and calibration on the first client assessments.
