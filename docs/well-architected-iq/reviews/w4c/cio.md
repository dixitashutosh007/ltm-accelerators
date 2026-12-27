# W4c CIO challenge test: Well-Architected IQ client edition

Reviewer: strategy-lead (practice-lead agent). This review advises the product owner; it does not sign off. Evidence: the review pack (page numbers are PDF pages) and `engine-rules.json`. No outside facts are relied on.

## Five-minute read (WS4 brief, page 1)

| Can the CIO say... | Verdict | Evidence |
|---|---|---|
| How good the estate is | Partly | "2.0 of 4, Confidence medium" is shown, but nothing says what level 2 means. The brief never defines the 0–4 levels. |
| Top three risks | No | Five risks are shown, and each title states the *target*: "Critical: Audit logging and threat detection cover the whole estate". Read quickly, that sounds like praise. No business consequence is given. |
| Decisions needed | Yes | "Centralise and protect audit logs, and staff a monitored detection team" is a real CIO decision. Nothing asks for funding or a named programme owner. |
| Next 90 days and owners | No | Page 1 shows only "3 actions in the first wave". The actions and owner roles are on page 3, and nothing says what is *done* by month 3. The landing zone starts in month 1 and runs 4–9 months. |

## Must fix before a client sees it

1. **Finding titles read as achievements.** Top risks and the priority list print the control statement under a Critical label (WS4 p1, WS2 p3). *Fix:* state each one as a gap ("Threat detection does not cover the whole estate"), followed by the current state and one line of business consequence.
2. **Level-anchor text is printed as the "action".** WS2 p6, p19: "What to improve: Public resources found that owners know of but have not approved". WS2 p7: "End-to-end test over 12 months ago, or a recent test that missed the objectives". Some cells start with a bare "Plus..." ("Today: Plus audit logs collected centrally", p6). The same text fills the backlog's Action column. *Fix:* add a written action to the delivery library, never print anchor text as an action, and remove the "Plus" fragments.
3. **The roadmap contradicts itself.**
   - "Models are built..." starts in **Month 22** inside "Later: months 10 to 18" (WS2 p29).
   - Items marked quick win sit in Next or Later ("Budgets, forecasts and anomaly alerts", Later, month 10; "Commitment discounts", Next, month 4, in both reports).
   - A Critical disaster recovery (DR) test starts in **month 13** (WS2 p28) and in month 6 in the brief, against the stated rule that Criticals go first.

   *Fix:* a check that fails any start month outside its wave. A quick win goes in Now, or loses the label. When a Critical has a prerequisite, pull that prerequisite into Now, or add an interim action ("run a baseline DR test now").
4. **Security 1.5 cannot be explained from the report.** Appendix B gives caps of "2 of 4" (level 0) and "2.5 of 4" (level 1), yet Security is "At most 1.5 of 4" (WS2 p4). The score comes from the *stacked* cap (two or more capping controls at level 0 → 1.5), the *strict* DR cap and the *lowest-cloud* rule in `engine-rules.json`. None of the three is in the register. The 60/40 AWS/Azure spend split behind "combined by its share of cloud spend" is never printed either. *Fix:* add all three rules and the spend shares to Appendix B, plus one sentence under the cap table.
5. **WS5 contradicts itself and is too prescriptive.** It reports "64 of 64 asked controls answered", next to "100% ... Unknown". It says "On the client's word only: [every pillar]" when nothing was stated. Its "Decisions for the CIO" mandate fixes ("Require customer-managed keys") for things nobody knows yet. *Fix:* write "64 asked, 0 answered with a level". Drop the client's-word line. Take decisions from the delivery library's Unknown action (`unknownAction`), and frame them as "find out" steps.
6. **The compliance view repeats itself and is full of codes.** Sixteen controls appear twice with identical rows, because the cloud name is dropped (WS2 pp11–15). Cells carry URL slugs and codes ("sustainability/sustainability-get-started", "GENSEC01-BP03"). *Fix:* show one row per control, use page titles, and cite the AWS and Azure Well-Architected frameworks in Sources (they are missing today).
7. **The brief's Sources page cites only LTM.** Page 5 is one line, "LTM method note (available on request)". *Fix:* fold it into the methodology fine print. That also brings the brief to its 4-page budget (H2).
8. **Appendix A is eight pages of unlabelled numbers.** Rows read "1 / Start month..." and "2 / Duration..." with no item named (WS2 pp40–47). *Fix:* state each rule once, and put the derived month in the roadmap row it belongs to.
9. **Release gate.** The design note says delivery library 1.0.0 stays "draft until W4c", yet the reports print it as released and are marked `readyForClient: true`. *Fix:* hold client release until the 73 delivery records have had their practice-lead review.

## CIO challenge questions

| # | Question | Answered? | Where, or the missing element |
|---|---|---|---|
| 1 | "Why is Security 1.5 when we passed our audit, and 60% of us is at 2.7?" | Partly | "Not a compliance verdict" (p3) and the cap table (p4) are there. Missing: "Five estate-wide controls are at level 0 on Azure; a risk pillar is held at its weakest cloud." |
| 2 | "Why does every pillar score exactly 2.0?" (WS4) | No | The brief only states it. Add a line saying why (for example, every answer at one level) and flag it for workshop confirmation. |
| 3 | "What does 2.0 of 4 mean?" | No | Only "0 (absent) to 4 (optimised)" in WS2 Appendix B, and nothing in the brief. Add a one-line, five-level legend under the headline. |
| 4 | "What does this cost?" | Partly | "No cost is estimated" (roadmap). Add: "Sizes show the order of work, not a budget; a costed plan follows a scoped discovery." |
| 5 | "Why trust a score from 23 questions?" | Yes | The "Indicative view" box (WS4 p1): 45% of control weight, confidence capped at Medium. |
| 6 | "Who wrote these estimates?" | Partly | They are labelled "LTM planning estimates". The cover says "Prepared by: LTM consultant", a placeholder. Name the consultant and the reviewing practice, and give the review date. |
| 7 | "Why is a Critical DR test last?" | No | Only a generic dependency sentence. Show the "After:" reason in the priority list, and add an interim action. |
| 8 | "Does this reflect our banking and KSA/UAE requirements?" (WS4) | Yes, but buried | Page 4 says overlays are "recorded but not yet applied". Move that to page 1. |
| 9 | "How did you combine AWS and Azure?" | Partly | "By share of cloud spend", but the shares are not shown. Print them (60/40). |
| 10 | "Can 39 workstreams really start in month 4?" (WS2 backlog: 39 starts in month 4, 49 in Next) | No | Add: "Start months assume parallel teams; discovery sets capacity and may phase Next over two quarters." |

## Should fix

- **Each finding appears four or five times** in WS2 (sections 3, 4, 5, 6 and 7). Merge the priority list into the roadmap, and group multi-cloud rows by control: "Teams use self-service paths..." appears twice (p29), against design §5.
- **Wording and IDs.** "The collector reads..." appears on p30 and in 13 client backlog rows, although no cloud data was collected. Say "a read-only check confirms..." instead. The client CSV keeps control IDs that the PDF removes, so the two cannot be cross-referenced (D3).
- **Missing technical execution.** 35 findings say "to be confirmed in discovery", three of them Critical (WS2 p36).
- **"How LTM can help".** The preamble lands well ("your own teams or another firm"). But:
  - the "Delivered by" names (Cloud Architecture, Cybersecurity, Platform Engineering, Cloud Operations) are not the framework's generic set, and DR does not go to Resilience Engineering;
  - "a responsibility matrix across your teams, LTM and the providers" assumes LTM runs the service, and reads as an upsell;
  - the brief runs type labels into names and maps carbon findings to the resilience review.
- **Clutter.** Key risks run as a 25-item paragraph (p29); show three per wave. "Not a compliance verdict" is printed three times; keep one. Engine versions sit on the cover. Show start months as quarters, not exact months.

## Length and order

- **50 pages is too long.** Aim for a 12–15 page body:
  - summary (1–2 pp);
  - posture (1 p);
  - Critical and High findings (4–5 pp);
  - roadmap, merged with the priority list (3–4 pp);
  - How LTM can help (2 pp);
  - methodology (1 p).

  Everything else goes to the appendices: all findings, framework alignment, technical execution, the trace, assumptions and sources.
- **The brief is the right shape at 4 pages.** Page 1 needs the headline with its meaning, three risks stated as gaps, the decisions, a 90-day box (action, owner, done by month 3) and the scope notice. Replace the heat map of 14 identical cells with a compact table.
- **WS5 should be a discovery plan:** find-out tasks sized in weeks, the open questions, and an offer to run the read-only check. Today it uses remediation sizes ("2–4 months" to find out where credentials live).

## Owner decisions (recommended default first)

| # | Decision | Options |
|---|---|---|
| D1 | Workshop report structure | **(a) 15-page body plus appendices**; (b) keep 50 pages; (c) a report plus a separate technical annex |
| D2 | Workshop reports before W4d | **(a) hold until every Critical and High control has a playbook entry**; (b) release with "to be confirmed" |
| D3 | IDs in client outputs | **(a) a short reference in both the PDF and the CSV, so they cross-reference**; (b) remove them from both |
| D4 | A Critical waiting on a later prerequisite | **(a) pull the prerequisite into Now and add an interim action**; (b) keep strict order and explain it |
| D5 | Name of section 4 | **(a) "Framework alignment" until W5 adds regulatory clauses**; (b) keep "Compliance view" |
| D6 | Capacity | **(a) show quarters, with a parallel-teams caveat**; (b) build capacity levelling into the plan |
| D7 | WS5 edition | **(a) a discovery-plan layout**; (b) the current full layout |

## What already works

- **No money, and it says so.** "No cost is estimated" and the planning-estimate labels are applied consistently.
- **The Indicative view box** is the best credibility device in the pack.
- **WS5 withholds scores instead of printing zeros**, and its find-out actions are specific.
- **Every roadmap action has the delivery basics:** owner role, milestone, KPI and dependency.
- **Verification steps are measurable** for each cloud.
- **Plain methodology.** LTM heuristics are labelled, and the coverage statement is honest.
- **The CIO decisions are real decisions**, and the layout is clean.
