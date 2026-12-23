# Well-Architected IQ: W4c re-check

**Date:** 23 Dec 2026. **What was checked:** the W4c fixes in commit 26e1850 ([W4C-REVIEW.md](W4C-REVIEW.md) section 5). The review pack was rendered with the internal-pilot marking for four scenarios: WS2, WS4, WS5 and WS10.
**Who checked:** three practice-lead agents, each against their own W4c findings. Their raw reports are in [reviews/w4c-recheck/](reviews/w4c-recheck/): [cloud](reviews/w4c-recheck/cloud.md), [compliance](reviews/w4c-recheck/compliance.md) and [CIO test](reviews/w4c-recheck/cio.md). The leads advise; the owner decides.
**Status:** awaiting the owner's decisions (section 3). Nothing has been changed since 26e1850.

## 1. Verdict

- **Internal pilot.** All three leads would show the consultant edition and the marked pilot edition *inside LTM*. The cloud lead adds two warnings for the pilot consultant: the SOW can vanish from the PDF on a mostly-Unknown assessment (R1), and merged-cloud severity lines can mislead (R4).
- **Outside LTM.** No pilot copy should leave LTM yet. The pilot CSV is unmarked, and the PDF mark is easy to miss (R5).
- **Client use.** Still closed. Before it opens:
  - the must-fix list in section 2;
  - counsel's review of the 13 notice texts (quoted in the compliance report, section 4);
  - the cloud lead's changes to the delivery-library texts, then the owner's release;
  - W4d.

**What the leads confirmed as fixed**
- **Plan:** critical findings and quick wins start in quarter 1; Unknowns are find-out work; dependencies share a cloud; nothing starts past month 18.
- **Length:** WS2's body is 20 pages and the brief is 4.
- **References:** F-references link the PDF and the CSV, and the client files carry no control IDs.
- **Clean outputs:** the compliance lead scanned every client PDF, CSV and SOW. None carries a plan ID, a verdict word, an internal path or a banned github.com address.
- **Notices:** they match the compliance lead's wording word for word.
- **Coverage:** the coverage box is on page 1 of the brief.
- **Playbook:** F1–F5 and claims CLM-WAF-091 to 097 are correct against the provider pages.

**Totals:**
- CIO test: 4 of the 10 questions fixed, 5 partly fixed and 1 not fixed.
- Cloud lead: 7 of their 10 must-fix findings fixed, 2 partly fixed and 1 regressed (G1, the SOW in the PDF).
- Compliance lead: 12 findings fixed; C6, H1, H4, J9 and J10 partly fixed; H5 not fixed.

## 2. Must fix (consolidated; I checked R1 and R2 against the code and the PDF)

| # | Issue | Raised by | Fix |
|---|---|---|---|
| R1 | **Tables can vanish from the PDF.** WS5's SOW page 2 is blank (19 words), and so is consultant Appendix G. One row lists 56 findings, and the shared renderer (`report/pdf.ts`, `dontBreakRows: true`) drops a row taller than a page. The tests check the document model, not the PDF | Cloud | Let long rows break, or print reference ranges ("F-01 to F-56"). Add a test that reads the PDF text back and finds every SOW offering. The renderer is shared, so the change touches every accelerator; Cost IQ's version lock needs a bump |
| R2 | **The printed cap rules contradict the score.** Security reads 1.5 of 4 in WS2, but the printed rule ("the lowest cap holds") gives 2.0. The engine also applies `weakestLink.stacked`: two or more capping controls at level 0 on one cloud hold the pillar at 1.5. The report never prints that rule | CIO | Print the stacked-cap rule in the register, the worked example and under the cap table, with the CIO lead's wording. Add a test that recomputes every printed pillar score from the printed rules |
| R3 | **Unknown answers are stated as gaps.** In WS5, "Critical: F-05 Storage or snapshots can be exposed …" sits beside "Unknown: the client could not say". The Resilience IQ route says recovery is "below target" when nothing is known (C6 not fully fixed) | All three | For find-out items, use the title "Not confirmed: …", show "AWS: Unknown" rather than "level Withheld", and name the headline tile "Critical and high unknowns". The route text for insufficient information reads "not yet known". Extend the C6 check to the printed route text |
| R4 | **Merged rows give one severity for several clouds.** "Critical: F-01 … (Microsoft Azure and AWS)", where AWS is Medium. Roadmap rows and the medium-and-low lists omit the cloud (A6 has regressed in the lists) | Cloud, CIO | Show severity per cloud ("Critical on Azure; Medium on AWS"). Name the cloud on every roadmap row and list item |
| R5 | **The pilot copy can pass as issued.** The backlog CSV has no pilot mark. After page 1, the PDF's only mark is small footer text, and the file is named like an issued edition. The pilot footer also drops "Confidential" | Compliance | Pass the pilot flag to the backlog. Begin its first line "Internal pilot – not for issue." Add a watermark and a running-header mark to the PDF. End the file names "-internal-pilot". Keep "Confidential" in the footer. Add a check for each |
| R6 | **Gap titles contradict the state beside them.** 45 titles are false for a client at level 2. For example, "Responsibilities … are not mapped" beside "A responsibility matrix covers internal teams and suppliers" | Cloud | Apply the cloud lead's 45 replacement titles, 7 actions, 2 milestones and 4 first steps (cloud report section 4), and the REL-04 re-test after REL-11. Only then release the library |
| R7 | **No named preparer or reviewer** (CIO question 6). The cover says "Prepared by: LTM consultant" | CIO | Decision M3 |
| R8 | **Three claims fall due in January** (H5). CLM-FIN-060 and 065 fall due on 12 Jan 2027, and CLM-FIN-211 on 20 Jan. From 13 Jan, the report checks refuse WS2-type reports | Compliance | Re-source them to documentation pages (060 already lists one), and add a warning 30 days before any claim falls due |

**Should fix (selected; the full lists are in the raw reports)**
- **Plan and roadmap:**
  - Print the first step only when the full fix starts after quarter 1, and add its missing full stop.
  - Show find-out work as "1–2 weeks", not "1–1 months", and schedule the discovery plan by week.
  - Say that a capping high finding starts in the first wave even when it is large.
  - The plan times dependents of an item that has a first step from month 1, not from its full fix. This is latent; no scenario shows it yet.
  - AUTO-07 and AUTO-08 plan for level 3, but their target is 2.
- **What the client reads:**
  - A "so what" line for multi-cloud estates (WS2: every critical and high finding is on Azure).
  - Move the indicative line back onto page 1 of the brief.
  - Correct the WS4 tie explanation.
  - Show one capacity line in the client edition.
- **Coverage and routes:**
  - The SOW's Sovereign IQ route carries the Gulf caveat.
  - Correct the J10 sentence: Cloud IQ assesses those estates; Sovereign IQ assesses where data may run.
  - The brief gets a "public cloud only" line.
- **Notices and checks:**
  - Check the consultant edition for verdict words too (H1).
  - Complete the data-handling notice (H4): who sends what, the cloud data, the rights sentence. The compliance lead's draft is for counsel.

## 3. Decisions for the owner

| # | Decision | Recommended default (a) | Alternative |
|---|---|---|---|
| M1 | **Build the must-fix list now (W4c-4)** | **R1–R6 and R8, plus the should-fix items above**, then re-render the pack | (b) R1–R5 only, the library text later |
| M2 | **Finish J1: one roadmap table** | **Merge the priority list into the roadmap**: one table with reference, finding, cloud, severity, owner, start quarter and a quarter bar. Medium and low rows are grouped by quarter. The CIO lead calls the split the main cause of confusion | (b) keep the two sections and fix R4 only |
| M3 | **Preparer and reviewer on the cover** | **Two set-up fields, "Prepared by" and "Reviewed by"** (LTM staff names, kept in the file). The client edition is refused while either is empty | (b) the consultant's sign-in name only; (c) leave as is |
| M4 | **The data-handling notice** | **Send the compliance lead's draft to counsel with the other notices.** No retention period is stated until counsel and the owner set one | (b) keep the current text |
| M5 | **Checking India's adequacy status** | **Allow `commission.europa.eu` and `ico.org.uk` on this environment**, so the statement can be re-read before counsel signs off | (b) counsel checks it |

## 4. Not changed by this re-check

The gates remain:
- counsel's review;
- the owner's release of the library;
- W4d.

W4d covers the playbook for the remaining 45 controls and the third-party options, and it lifts the J8 gate.
