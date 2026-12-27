# Cost IQ methodology 9.7.0: advisory review

**Date:** 27 Dec 2026. **By:** `finops-cost-lead` (AI practice-lead agent). I advise; I do not sign off. **This is not validation.** **Read:** the 9.7.0 change record, COVERAGE-PROPOSAL-9.7.0, COVERAGE-REVIEW-9.5, the bank sources (`questions`, `scoring`, `framework`), the 7.6.0 calibration, the weighted scoring in `costiq-engine-v10.cjs`, `BOUNDARY.md` and FinOps IQ's `thresholds.json` (branch `claude/costiq-9.7.0-coverage`, b22bf48). No tests were run.

## 1. The six new critical questions

Under Gravitas, a critical question answered at its worst level, answered "We do not know" or **left blank when shown** scores 0 and caps its dimension at 50 (`costiq-engine-v10.cjs` lines 66 to 74).

| Question | A sound control? | Full curve (worst and "We do not know" at 0) |
|---|---|---|
| ADP-62, loaded staff cost (COST-06) | Yes. Without it, sourcing decisions have no cost basis | Defensible. Note that BUDGET_ONLY ("headcount budgets and invoice totals known") scores the same as not knowing |
| ADP-59, demand against funding (COST-08) | Partly. It is portfolio governance, close to CORE-18 and CORE-22, more than operations cost | Defensible: the worst answer is "no mechanism" |
| ADP-45, challenge of architecture standards (COST-09) | Partly. It is a process proxy. The review proposed ADP-46; the switch is not recorded | Defensible. Placing LOCKED (30) above NONE (0) is a judgement |
| ADP-102, support cost per ticket and user (COST-12) | Yes | Defensible. COST_UNKNOWN and UNKNOWN are two options both at 0 |
| ADP-67, cost per unit of business output (VALUE-04) | It is the defining measure, but it is an advanced practice rather than a basic control | **Hardest to defend.** NOT_TRACKED ("could be worked out on request") scores 0 and caps the dimension. Productivity falls 11 to 14 points (proposal). How common this state is: UNSOURCED (a State of FinOps or TBM survey with a stated sample would settle it) |
| ADP-82, business satisfaction measured (VALUE-06) | Yes, as the only direct measure. It measures whether satisfaction is **gathered**, not how satisfied leaders are | Defensible only if the report says so. Otherwise "Business Satisfaction capped at 50" reads as dissatisfaction |

ADP-67 and ADP-82 are in the baseline and are not required. Every default run is therefore exposed to the cap if either is left blank.

## 2. ADP-109 and ADP-110 against the FinOps Framework

**ADP-109 (allocation).** The topic matches the Allocation capability: "assign and share cost and usage using accounts, tags, labels, and other metadata". The capability page gives no percentage at any stage. Its Walk stage says "a majority of total costs can often be allocated directly". The Maturity Model page lists community **sample goals**: at least 70% allocated (Crawl), at least 85% (Walk) and more than 90% (Run). It calls them "general guidelines".
- **Published basis:** the 90% top threshold matches the Run sample goal, and 70% matches the Crawl one.
- **LTM's own:** the 40% threshold. The 70–90% band also merges Crawl and Walk.
- **Conflict inside LTM:** FinOps IQ's THR-FIN-01 uses 70/85/90 and records that it *superseded* "40 / 70 / 90 (F1 design)". ADP-109 brings that ladder back, so one client could be rated differently in the two tools.
- **Wording:**
  - The prompt counts only spend assigned through tags, accounts or projects. The framework also covers shared costs split by rule, which the prompt leaves out.
  - The GT90 and 70_90 options each combine a share with a remediation practice. A client with 95% assigned but no monthly fixing has no correct answer.

**ADP-110 (anomalies).** The topic matches Anomaly Management: "detect, identify, alert and manage unexpected or unforecasted technology cost and usage irregularities".
- **Published basis:** the only time threshold on the capability page is at Crawl, "reacting to anomaly activity more than a week after it occurs". The INVOICE and LATE answers sit below that line, and the ladder's order is consistent with the page (alerts routed to the responsible team at Walk, the result of each alert captured at Run).
- **LTM's own:** the "within a day or two" threshold in AUTOMATED. REVIEWED ("weekly or monthly") straddles the Crawl line. FinOps IQ's THR-FIN-06, also an LTM heuristic, says "within one business day" and "at least weekly".

**Scoring detail.** The change record says "We do not know" scores 20 on both questions. Under Gravitas, an Unknown on a non-critical question is left out of the score and lowers only the coverage figure, so the 20 applies only under the equal model. Neither question raises any finding.

## 3. Retirements and trigger changes

- **F-009.** Not under-triggered. ADP-105 (UNIFORM, UNDEFINED) covers the same footprint ADP-38 did, and nine other triggers remain. One route is lost: a tiered estate that is still over-provisioned.
- **F-018.** Narrower than before. It now fires only on ADP-108 and ADP-30, both in the Transformation area. CORE-44, which sat in Technology Value, used to give a second route. ADP-108 below 50 is the exact inverse of the old ADP-29 above 50. Removing CORE-44 rather than moving it to CORE-20 is right: it keeps F-004 and F-018 on separate triggers.
- **F-013.** Correctly calibrated, but with a content gap. The cloud-heavy client answered ADP-23 LIMITED ("value and cost not consistently compared") and CORE-41 PERIODIC ("reviews... usually lead to action"). Those two answers sit uneasily together.
  - **I advise against adding CORE-41 PERIODIC as a trigger.** It is the second-best answer (85 points). Raising a high-severity finding on it would break the calibration rule (the two weakest options only) and would be hard to explain to a CIO.
  - **The real loss is content.** ADP-23 asked whether cost and value are compared, and CORE-41's PERIODIC option does not mention cost at all.
  - **Fix the wording instead of the trigger:** reword PERIODIC to "...periodically, using cost and value, and usually lead to action". A client whose reviews ignore cost would then pick a lower level and could raise F-013.
- **ADP-06 and ADP-11 (now signal-only).** They still raise F-007 and F-009 through explicit calibration. This is consistent with the rule.

## 4. Points to accept or reject before external use (ranked)

1. **Boundary with FinOps IQ.** `BOUNDARY.md` (3 Nov 2026, owner decision CD4) moved cloud allocation (ADP-04) and anomaly speed (ADP-43) to FinOps IQ, and deleted CORE-24 ("anomaly handling is FinOps IQ's depth"). ADP-109 and ADP-110 bring both back.
   - *Default:* keep them as short signals, and record the boundary change as an owner decision.
2. **Align ADP-109 with THR-FIN-01.**
   - *Default ladder:* more than 90% / 85–90% / 70–85% / under 70% / not measured.
   - Count shared costs split by an agreed rule as assigned.
   - Move "fixed each month" into a separate clause or into the evidence.
3. **Align ADP-110 with THR-FIN-06.**
   - *Default:* split weekly from monthly review, and place monthly review below weekly.
4. **ADP-67 curve.**
   - *Default:* use the gentle curve for ADP-67 only (the worst answer and "We do not know" at 0, the others unchanged), or move NOT_TRACKED above 0.
   - Re-run the reference clients after the change.
5. **Blank critical questions in the baseline.**
   - *Default:* warn the consultant before completion when ADP-67 or ADP-82 is blank.
   - Make the report's cap text for VALUE-06 say "satisfaction is not measured".
6. **Make ADP-109 and ADP-110 lead somewhere.** Without a finding, they have no "How LTM can help" item.
   - *Default:* add their two weakest options to F-005, which routes to FinOps IQ. The follow-on work is FinOps assessment (advisory) and tagging and allocation implementation. Scope would come from the S5 catalogue; none is invented here.
   - Also correct the change record. The questions show only when the Cloud Economics or SaaS & Licensing area is chosen (`shownWith: area`), so the cloud-heavy client's default run does not ask them.
7. **F-013 and F-018.**
   - *Default:* reword CORE-41 PERIODIC as in section 3, and do not add a PERIODIC trigger.
   - Accept the narrower F-018, or add a Technology Value route on a question other than CORE-20.
8. **Record hygiene.**
   - The `basis` text for ADP-62, ADP-59, ADP-45, ADP-102 and ADP-82 still describes the old curves, missing Unknown options or "How often" prompts.
   - The "We do not know at 20" claim (section 2) needs correcting.
   - Record why ADP-45 replaced ADP-46.
   - Mark the proposal's "no finding is raised or lost" as superseded by the F-013 loss.

## Sources (checked 27 Dec 2026)

- FinOps Foundation, Allocation capability: https://www.finops.org/framework/capabilities/allocation/ (no version or date shown)
- FinOps Foundation, Anomaly Management capability: https://www.finops.org/framework/capabilities/anomaly-management/ (no version or date shown)
- FinOps Foundation, FinOps Maturity Model, "Sample goals/KPI": https://www.finops.org/framework/maturity-model/ (no version or date shown)
