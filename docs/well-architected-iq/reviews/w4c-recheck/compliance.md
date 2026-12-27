# W4c re-check: compliance, coverage and client outputs (Well-Architected IQ)

Reviewer: sovereignty-compliance-lead (agent). I advise; the product owner decides, and counsel reviews the notice text. Checked on 23 Dec 2026 against commit 26e1850 and the pack in `/tmp/claude-0/s/997277037040/scratchpad/w4c/after/`. Page numbers are PDF pages. I rendered the PDFs with `pdftotext -layout` because the pack's plain `*.txt` files leave out the cover, status line and footer. My extracts are in `/tmp/claude-0/s/997277037040/scratchpad/w4c/recheck/txt/` (files ending `.L.txt`).

Scope: C1–C7, D1–D4, H1–H5 and decisions J4, J5, J8, J9, J10, J13. My original IDs (M1–M8, S1–S11) are shown in brackets.

## 1. Verdicts on the original findings

| # | Verdict | Evidence |
|---|---|---|
| C1 (M1) Sovereign IQ hand-off for GCC | **Fixed** | `engine-rules.json` `notices.verdict` and `notices.gccNotCovered` match my wording word for word. In `ws4-client.pdf`, page 1 (Coverage box) and page 3 ("Other LTM assessments") carry the GCC sentence. The Sovereign IQ registry still covers no GCC country: 42 regimes across au, cn, de, eu, fr, hk, in, jp, kr, nz, sg, uk, us, us_ca and us_ny (re-checked in `sovereign-iq/registry/regimes.json`). |
| C2 (M2) "Not covered" list implied the others were covered | **Fixed** | `notices.coverage` matches my wording. It appears on page 1 of `ws4-client.pdf` and in section 4 of `ws2-client.pdf` (page 10). There is one small wording point (N9). |
| C3 (M3) No coverage statement in the brief | **Fixed** | In `ws4-client.pdf`, page 1 ends with a "Coverage: not a compliance verdict" box. It holds the recorded overlays, the coverage notice, the GCC sentence and the verdict. In both modes, `checkWellArchitectedIqReport` requires "Regulatory and industry requirements are not assessed" and the Oman/Bahrain/Kuwait sentence. It also requires "Recorded but not applied" when an overlay is recorded, and "take local legal advice" when a GCC region is recorded. The pack has no workshop scenario with a GCC overlay, so the workshop page-1 box with overlays has not been seen in output (N10). |
| C4 (M4) Sovereign IQ route fired for the wrong clients | **Fixed in the report** | `plan.ts` lines 161–164 route on a regulated industry or any region overlay. WS4 is now routed with the GCC sentence (`ws4-client.pdf`, page 3). WS2 and WS10 are no longer routed. One new issue: the SOW route line for WS4 names Sovereign IQ with no caveat (N4). |
| C5 (M5) Mapping table read as pass or fail | **Fixed** | Column heads are "Finding (LTM control)" and "Related items in …". The C5 text appears in section 4 (`ws2-client.pdf`, page 10) and in Appendix B (page 27). I re-read the AWS quote on 23 Dec 2026: "The process for reviewing an architecture is a constructive conversation about architectural decisions, and is not an audit mechanism." (https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html, page last updated 16 Nov 2026). |
| C6 (M8) WS5 leaks a withheld score | **Partly fixed** | The FinOps route now reads "A full FinOps assessment would establish the cost position." (`ws5-client.pdf`, page 14). On the same page, with every answer Unknown, the Resilience route still says recovery testing is "below target". That text is the offering's `purpose`, printed by `report.ts` line 456. The new check (`accelerators.ts`, "the route reason names a level") reads only the plan's `reason` field, never the printed text, so it cannot catch this (N5). |
| C7 (S5, S6) Repeated rows, URL slugs, frameworks not in Sources | **Fixed** | Appendix B has one row per control and shows page titles, with no slugs (`ws2-client.pdf`, page 27 onwards). Sources lists "AWS Well-Architected Framework (2026-12-20)" and "Microsoft Azure Well-Architected Framework (2026-12-21)" (page 50). |
| D1 (M6) Client CSV had control IDs and no check | **Fixed, with one gap** | Every CSV starts with "LTM planning estimates; not a compliance verdict; confidential." The client files have no Control column, and "Depends on" uses F-references (WS2 has 88 rows, all with references). I scanned all four client CSVs and found no control ID, plan ID, claim ID, path or github.com address. The handler runs `checkWellArchitectedIqBacklog` before returning the file. Gap: a pilot CSV carries no pilot marking (N1). |
| D2 (M7) github.com and path check bypassed | **Fixed** | `report-checks/index.ts` line 63 strips U+200B before the checks. U+200B is the only hint `wrapUrl` inserts (`report.ts` line 487). No github.com address appears in any PDF in the pack. Two small residual gaps are listed in N11. |
| D3 (S8, S9) Personal repository and plan IDs in the SOW | **Fixed in output** | All four SOWs cite "LTM method note (available on request)" and name findings, with no plan IDs. Residual: the claims register still points CLM-WAF-014/015/016 at a personal GitHub repository, and the SOW Sources table prints the claim ID "CLM-WAF-015" (`ws2-sow.pdf`, page 3) (N12). |
| D4 Delivery library shown as released | **Fixed** | The methodology prints "delivery library 1.1.0 (draft)" (`ws4-client.pdf`, page 4), and the J9 gate refuses issue while the library is a draft. |
| H1 (S1) Bare verdict words | **Partly fixed** | `WAIQ_FORBIDDEN` (`accelerators.ts` line 183) now bans bare "compliant", "non-compliant" and "meets the requirements of". The ban applies to client editions, client backlogs and the SOW. It does not apply to the consultant edition, which H1 also asked for (N13). There are no hits in the pack. The remaining matches are context words: "not a compliance verdict, a certification", "not an audit mechanism", Azure's "auditable identity …" title, and "Audit logging …". |
| H2 (S4) Regulator-notice line | **Fixed** | "… including regulator notice (notification deadlines are not assessed here)" (`ws2-client.pdf`, page 5). |
| H3 (S3) Brief cited a register it lacks | **Fixed** | "… listed in the assumption register of the full report (available on request)" and "the executive set of controls" (`ws4-client.pdf`, page 4). |
| H4 (S10) Data-handling notice | **Partly fixed** | The notice is present in every edition's methodology (`ws4-client.pdf`, page 4), and its core is accurate (section 3). It does not mirror the Cost IQ notice: there is no rights sentence, no "please do not enter any [personal details]", no mention of cloud data, and no retention rule for the assessment file (N3). |
| H5 (S7) Claims falling due | **Not fixed** (listed as still open) | In `claims-register.json`, CLM-FIN-060 and CLM-FIN-065 fall due on 2027-01-12 and CLM-FIN-211 on 2027-01-20. CLM-FIN-060 still cites https://aws.amazon.com/savingsplans/faq/ and CLM-FIN-211 still cites https://www.oracle.com/cloud/universal-credits/. Both are marketing pages. WS2 prints the AWS FAQ URL in its client Sources (`ws2-client.pdf`, page 50). There is no 30-day warning in `scripts/check-claims.cjs`. From 13 Jan 2027, R4 will refuse (422) every report that cites these claims (N6). |

### Decisions

| Decision | Verdict | Evidence |
|---|---|---|
| J4 neutral references | **Built** | F-01 … in the PDF, the CSV and "Depends on". No control IDs appear in the client PDF or CSV (scan of all four scenarios). |
| J5 section name | **Built** | "4. Framework alignment and coverage" (`ws2-client.pdf`, page 10). |
| J8 workshop gate | **Built** | `clientIssueBlockers` lists the execution gaps. The consultant edition shows "Before issue: Technical execution is not yet written for 11 critical or high findings …" (`ws2-consultant.pdf`, page 56). The WS2 client CSV still has 48 "To be confirmed in discovery" rows; that is acceptable only in a pilot copy. |
| J9 release gate and pilot override | **Partly built** | The gate works (`handler.ts` lines 82–85; `counselReview` is "pending"). Every page of every client PDF carries "Internal pilot – not for issue" in the footer (4/4, 26/26, 28/28 and 51/51 pages). Page 1 also carries it on the cover line and the status line. However, the marking is small grey text, the CSV carries none, the file name looks like an issued file, and the pilot footer drops "Confidential" (N1, N2, N7). |
| J10 public cloud only | **Partly built** | The workshop body says "Public cloud only …" (`ws2-client.pdf`, page 10; `ws10-client.pdf`, page 8). The brief does not say it (`ws4-client.pdf`). Also, "Cloud IQ and Sovereign IQ cover those estates" overstates what Sovereign IQ does (N8). |
| J13 provider repositories | **Built** | `index.ts` line 120: `github\.com\/(?!oci-landing-zones\/)`. I could not re-verify the organisation's ownership this session (the GitHub org API is outside this session's scope). The claim's publisher is recorded as Oracle (CLM-WAF-031). |

## 2. New issues

### Must fix before client use (and before any pilot copy is shown outside LTM)

**N1. The pilot backlog CSV is not marked.** `wellArchitectedIqBacklog(result, view)` takes no pilot flag, so a pilot CSV is byte-for-byte what an issued one would be. Its first line reads only "LTM planning estimates; not a compliance verdict; confidential." (all four client CSVs; none contains "pilot"). The page's tick box promises to "mark the client edition and backlog" (`app.js` line 563). The backlog check does not require the mark.
*Fix:* pass `pilot` to the backlog. When the gates are closed, make the first line "Internal pilot – not for issue. LTM planning estimates; not a compliance verdict; confidential." Require that line in `checkWellArchitectedIqBacklog` whenever `clientIssueBlockers` is not empty, and add a test.

**N2. The PDF marking is too easy to miss.** On pages 2 onward, the only mark is grey footer text of about 8 point ("Well-Architected IQ · Internal pilot – not for issue"). The running header reads "Well-Architected IQ · Example Client", as an issued report would. A cropped print, a screenshot or a pasted page passes as issued. The file is named `…-client.pdf` (`handler.ts` `fileName`), the same name an issued edition would get.
*Fix (recommended default):*
- a diagonal light-red watermark "INTERNAL PILOT – NOT FOR ISSUE" on every page;
- the running header, not only the footer, reads "Internal pilot – not for issue";
- the file name ends `-internal-pilot.pdf` and `-internal-pilot.csv`.

Add a report test for the header and the file name.

### Should fix

**N3. Make the data-handling notice accurate and complete (H4).** Proposed text for counsel (it keeps the Cost IQ sentences that apply):
> "LTM is responsible for the information in this assessment. To score it and build this report, the consultant sends the answers, any read-only cloud data collected and your organisation's name to LTM's service in Amazon Web Services, Mumbai region (India). If you are in the EU or UK, this is a transfer to India, which the EU and the UK have not recognised as giving adequate data protection. The service does not store the assessment; the consultant keeps the assessment file and deletes it when the engagement ends or when you ask. Access logs, which record the consultant's email and network address, are kept for one year. The assessment needs no personal details about individuals, so please do not enter any, including in notes. LTM's privacy notice explains your data protection rights and how to contact LTM's data protection team."

Reasons:
- **"What is sent" is unclear to a client reader.** The client sends nothing; the consultant does.
- **The cloud-data bundle is also sent**, not only the answers (`app.js` `loadBundle`).
- **"The assessment file stays with the consultant" is incomplete.** The consultant is LTM, so the file stays with LTM, and no retention rule is given. The retention rule I propose is an owner and counsel decision; today it is UNSOURCED, because no LTM records policy is cited.
- **The rights sentence is missing.** Cost IQ, FinOps IQ and Sovereign IQ all carry it.

**N4. The WS4 SOW routes the GCC bank to Sovereign IQ with no caveat.** `ws4-sow.pdf`, page 1, says "Routed to other accelerators: Resilience IQ; Sovereign IQ." The SOW goes to procurement, and this line reads as if Sovereign IQ covers the bank's markets.
*Fix:* when `gcc-not-covered` applies, write "Sovereign IQ (does not yet cover Saudi Arabia, the United Arab Emirates, Qatar or other Middle East and Africa jurisdictions; take local legal advice)". Do the same in the consultant edition's SOW appendix.

**N5. WS5 still asserts "below target" while every score is withheld (C6).** The text reads: "Resilience IQ: Recovery objectives, backups or disaster recovery testing are below target …" (`ws5-client.pdf`, page 14).
*Fix:* when `overall.sufficient` is false, print "Resilience IQ: recovery objectives, backups and disaster recovery testing are not yet known; Resilience IQ assesses business continuity and recovery in depth." Extend the C6 check to the printed route text, not only `rt.reason`. It should fail on "level \d" or "below target" while scores are withheld.

**N6. Re-source the three FinOps claims before 12 Jan 2027 (H5).** Without this, WS2-type reports stop issuing on 13 Jan 2027. CLM-FIN-060 already lists docs.aws.amazon.com secondary URLs (`savingsplans/latest/userguide/sp-ris.html`), so promote one of them to the primary source. For CLM-FIN-211, use a docs.oracle.com page. Add the 30-day warning.

**N7. The pilot footer drops "Confidential".** `report.ts` line 715 gives a pilot copy the footer `Well-Architected IQ · Internal pilot – not for issue`. An issued edition's footer reads `LTM Vantage · Responsible Advisory · Well-Architected IQ · Confidential`. A pilot copy is the more sensitive of the two.
*Fix:* "LTM Vantage · Responsible Advisory · Well-Architected IQ · Internal pilot – not for issue · Confidential".

**N8. J10 wording: the brief has no scope statement, and the body overstates Sovereign IQ.** "Public cloud only: on-premises, private cloud and hybrid estates are out of scope. Cloud IQ and Sovereign IQ cover those estates." (`ws2-client.pdf`, page 10). Sovereign IQ assesses regulatory exposure and where data and workloads may run, in the jurisdictions it covers. It does not assess the posture of on-premises estates. For a GCC client, the sentence also contradicts the GCC notice.
*Fix:* "Public cloud only: on-premises, private cloud and hybrid estates are out of scope. Cloud IQ assesses those estates; Sovereign IQ assesses where data and workloads may run, in the jurisdictions it covers." Add the same sentence to the brief's Coverage box.

### Minor

**N9. "This module" is undefined.** The report never calls itself a module. Use "Oman, Bahrain and Kuwait are not covered by Well-Architected IQ." Optional: in reports with no GCC region recorded, the Saudi/UAE/Qatar sentence is noise for an EU or US reader. Counsel may prefer to show it only when a Gulf or MEA region is recorded, keeping the first sentence for everyone.

**N10. Pack gap.** No workshop scenario with a GCC overlay, and no scenario that records both a covered region (eu, uk or us) and a GCC one. With both recorded, `report.ts` line 456 replaces the Sovereign IQ purpose with the GCC sentence. The EU part then loses its positive route. Show both sentences in that case, and add the scenario to the tests.

**N11. Small check gaps.**
- The github.com pattern is case-sensitive ("GitHub.com" passes).
- It ignores `raw.githubusercontent.com`.
- It needs a trailing slash.

Use `/github(?:usercontent)?\.com(?!\/oci-landing-zones\/)/i`.

**N12. Internal references in the register and the SOW.**
- CLM-WAF-014/015/016 still have a personal GitHub URL as their source in `claims-register.json`. The output masks it, but the register is the audit trail. Point them at an LTM-controlled document.
- The SOW Sources table prints claim IDs ("CLM-WAF-015"). Drop the ID column in the SOW, which goes to procurement.

**N13. The consultant edition is not checked for verdict words (H1).** Apply `WAIQ_FORBIDDEN` patterns 4 to 6 to both editions.

**N14. Check failures log report text.** On a 422, the handler logs the failures (`handler.ts`, `console.error … failures`). An R2 failure includes up to 80 characters of report text, which can include the client's name. The logs are kept for one year (`resource.ts` `logging.retention`). This sits uneasily with "does not keep them". Either redact the excerpt in the log, or add "apart from short extracts logged when an automated check fails" to the notice.

**N15. Collector wording (my old S2) is still slightly contradictory.** The text reads: "a read-only check confirms the change; it counts as evidence once that check is verified" (`ws2-client.pdf`, page 31). Use "re-running it gives an indication; it counts as evidence once that check is verified."

**N16. The page banner overstates review.** "The practice leads have signed every reference result" (`well-architected-iq.html` line 26). Practice leads advise and do not sign off (FRAMEWORK.md, Practice-lead agents). Use "reviewed".

**N17. GCC transfer rules for the data notice.** The notice speaks only of EU and UK transfers. Saudi Arabia's PDPL and the UAE's federal PDPL also regulate transfers of personal data abroad, and Gulf banking regulators set outsourcing and data-location rules. The assessment holds little personal data, but counsel should say whether a sentence is needed for Gulf clients. UNSOURCED today: I could not reach the regulators' sites in this session. It is settled by the official texts (SDAIA PDPL and its transfer regulation; UAE Federal Decree-Law 45 of 2021, cross-border articles) and counsel's view.

## 3. Data-handling notice: accuracy check

- **"Built by LTM's service in Amazon Web Services, Mumbai region (India)": consistent with the code.** FRAMEWORK.md (Hosting) states ap-south-1, and the report function sits in the shared Advisory API stack (`amplify/backend.ts` lines 333 and 355).
- **"Does not keep them": accurate for the report endpoint.** `handler.ts` re-scores the posted assessment, builds the file, runs the checks and returns it. It has no table or bucket write. The function is denied the Cost IQ AppSync operations (`backend.ts` lines 170–181). The one caveat is N14.
- **"Access logs … consultant's email and network address … one year": accurate.** The access log format records `ip` and `user: $context.authorizer.claims.email` (`backend.ts` lines 438–450). Retention is `RetentionDays.ONE_YEAR`. The function logs are also kept one year (`resource.ts`).
- **"The EU and the UK have not recognised [India] as giving adequate data protection".** The wording is the same as the Cost IQ and FinOps IQ notices, which were sourced in `docs/cio-readiness/finops-iq/design/M6-data-protection.md`. I could not re-check it today: commission.europa.eu and ico.org.uk do not resolve in this session and need to be allowed in its network settings. Re-check before counsel signs off.
- **Not mentioned: the cloud-data bundle and the client logo**, which are also sent (N3).

## 4. Notice texts for counsel (exactly as they now stand)

1. **Verdict** (`notices.verdict`): "This assessment describes cloud posture against LTM's control catalogue. It is not a compliance verdict, a certification or legal advice. For regulatory exposure and data sovereignty in the jurisdictions it covers, see Sovereign IQ."
2. **Coverage** (`notices.coverage`): "Regulatory and industry requirements are not assessed for any jurisdiction or industry in this version. Saudi Arabia, the United Arab Emirates and Qatar can be recorded, but no requirement for them is applied yet. Oman, Bahrain and Kuwait are not covered by this module."
3. **Gulf markets** (`notices.gccNotCovered`): "Sovereign IQ does not yet cover Saudi Arabia, the United Arab Emirates, Qatar or other Middle East and Africa jurisdictions. For these markets, take local legal advice."
4. **Overlays** (`notices.overlays`): "Industry and regional overlays are recorded but not yet applied ({overlays}): scores, targets and findings are the same for every industry and region."
5. **Coverage box lead** (`report.ts` line 204): "Recorded but not applied: {overlays}. Scores, targets and findings are the same for every industry and region."
6. **Scope** (`report.ts` line 300): "Public cloud only: on-premises, private cloud and hybrid estates are out of scope. Cloud IQ and Sovereign IQ cover those estates."
7. **Framework alignment** (`report.ts` line 292): "Each finding is shown next to the provider framework items it relates to, for reference, in the appendix "Framework alignment". A finding is not a failed framework item, and an item not listed has not been assessed. The providers do not set a pass mark: AWS describes a Well-Architected review as "a constructive conversation … not an audit mechanism"."
8. **Data handling** (`notices.dataHandling`): "LTM is responsible for the information in this assessment. The report is built by LTM's service in Amazon Web Services, Mumbai region (India); if you are in the EU or UK, what is sent is transferred to India, which the EU and the UK have not recognised as giving adequate data protection. The service builds the report from the answers and does not keep them; the assessment file stays with the consultant. Access logs, which record the consultant's email and network address, are kept for one year. The assessment needs no personal details about individuals."
9. **Backlog first line** (`BACKLOG_NOTICE`): "LTM planning estimates; not a compliance verdict; confidential."
10. **Pilot marking** (`PILOT_MARK`): "Internal pilot – not for issue"
11. **How LTM can help** (client edition): "Each item can be delivered by your own teams or by another firm; the findings and the roadmap do not depend on it."
12. **SOW callout** (`report.ts` line 664): "Consultant edition only. Draft for discussion, subject to contract: not an offer or a quotation. Indicative scope is an LTM heuristic to agree per engagement; longer work is phased."
13. **Incident line** (H2): "(notification deadlines are not assessed here)"

My proposed replacements for items 6 and 8 are in N8 and N3, and the "this module" change in item 2 is in N9. Counsel should see both the current and the proposed text.

## 5. Verdict

The internal-pilot edition is safe to show inside LTM. Every client PDF page carries the pilot mark. The coverage and GCC statements are right and appear on page 1 of the brief and in the workshop body. No client PDF, CSV or SOW carries a control ID, plan ID, verdict word, internal path or banned github.com address. The release gate refuses a client edition while counsel's review is pending.

The pilot is not yet robust enough to leave the review team:
- The pilot CSV is unmarked (N1).
- The PDF mark is small grey footer text under a file name that looks issued (N2).

Fix both before any pilot copy is shown to a CIO or forwarded.

Before counsel's sign-off:
- Correct the data-handling notice (N3) and the scope sentence (N8).
- Remove the withheld-score "below target" line in WS5 (N5) and caveat the SOW's Sovereign IQ route (N4).
- Re-check the India adequacy statement on EUR-Lex/Commission and ICO sources.
- Ask counsel whether Gulf transfer rules need a sentence (N17).
- Then give counsel items 1–13 above, with the proposed replacements.

Separately, re-source CLM-FIN-060/065/211 before 12 Jan 2027 (N6), or WS2-type reports stop issuing on 13 Jan 2027.

## Sources (checked 23 Dec 2026)

- AWS Well-Architected Framework, welcome page: https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html (page updated 16 Nov 2026; quote confirmed).
- India adequacy: as sourced in `docs/cio-readiness/finops-iq/design/M6-data-protection.md`. Not re-checked today because commission.europa.eu and ico.org.uk were unreachable in this session.
- Repository code at 26e1850: `engine-rules.json`, `report.ts`, `report-checks/index.ts` and `accelerators.ts`, `amplify/functions/well-architected-iq-report/handler.ts` and `resource.ts`, `amplify/backend.ts`, `cost-iq/notices.ts`, `claims-register.json`, `sovereign-iq/registry/regimes.json`, `Accelerators/assets/well-architected-iq/app.js`, `Accelerators/well-architected-iq.html`.
