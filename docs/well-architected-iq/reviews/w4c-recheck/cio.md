# W4c re-check: CIO challenge test (strategy lead)

**Reviewer:** strategy-lead (practice-lead agent). I advise the product owner. I do not sign off.
**Date:** 23 Dec 2026.
**Pack:** `/tmp/claude-0/s/997277037040/scratchpad/w4c/after/`, rendered from commit 26e1850 with the internal-pilot marking. Page numbers are PDF pages.
**Method:** I read the WS2, WS4, WS5 and WS10 client PDFs page by page and checked the client backlog CSVs. I confirmed a few behaviours in `plan.ts`, `report.ts` and `engine-rules.json` (read only). The WS2 and WS4 consultant `.layout.txt` files in the pack predate their PDFs (01:18 against 01:29), so I made fresh layouts from the PDFs. No outside facts are relied on. All evidence is from the pack and the code, checked 23 Dec 2026.

## Headline

The fixes are real. Finding titles now state gaps. Actions are written actions. Every critical finding starts in quarter 1, most with a first step. The brief is 4 pages. The legend, spend shares and coverage box are all in place. The PDF and the CSV now cross-reference by F-number, and the client files hold no control IDs.

Three problems remain that a CIO would catch:
1. **Security 1.5 still cannot be worked out.** The printed rules give 2.0, not 1.5.
2. **The roadmap repeats F-numbers across waves without naming the cloud.** "F-01" is critical in Now, then appears again under "medium and low" in Next.
3. **The summary never says the obvious thing.** Every critical and high finding is on Azure.

## Page budgets

| Check | Result | Evidence |
|---|---|---|
| Workshop body about 15–20 pages | **Met.** WS2 body is pp3–22 (20 pages, notices included). Appendix A starts on p23. WS10 body is pp3–14. WS5 body is pp3–14. | ws2-client.pdf contents (p2); ws10-client.pdf p2; ws5-client.pdf p2 |
| Reads as one argument | **Partly.** The order is right: summary, posture, findings, priorities, plan, help, method. But the priority list (pp11–15) repeats section 3 and the roadmap. The summary has numbers but no "so what" sentence. | ws2-client.pdf pp3, 11–15 |
| Brief is 4 pages | **Met.** | ws4-client.pdf, 4 pages |
| Brief page 1 stands on its own | **Mostly.** It has the headline with its meaning, three gap-titled risks, the decisions and the coverage box. It lacks the "Indicative view" box, which moved to p2. It has no 90-day line, and the decisions have no owner or quarter. | ws4-client.pdf pp1–2 |

## Original findings

| # | Finding | Verdict | Evidence |
|---|---|---|---|
| B1 | Anchor text printed as the action; "Plus …" cells | **Partly fixed** | "What to do" is now a written action (ws2-client p5–10; CSV `Action` column). The joined "Plus" anchors sometimes contradict themselves. F-05 on AWS reads "threat detection in some accounts; plus … threat detection on in every account" (ws2-client p6, also in Appendix A). |
| B2 | Titles read as achievements | **Partly fixed** | Titles state the gap ("F-01 Audit logging and threat detection do not cover the whole estate", ws4-client p1). The current state follows. The business-consequence line the fix asked for is missing in every edition. |
| B3 | No meaning for "2.0 of 4" | **Fixed** | Five-level legend under the headline (ws4-client p1; ws2-client p3). |
| B4 | WS5 "64 of 64 answered" beside 100% Unknown | **Fixed** | "0 of 64 asked controls answered with a level, 64 Unknown" (ws5-client p3). The client's-word line is gone. New small mismatch: "Open questions" says "could not answer 56" (p13). |
| B5 | WS5 decisions demand fixes | **Fixed** | "First steps for the CIO" are find-out steps (ws5-client p3). |
| B6 | Labels | **Fixed** | "Cap not reached", "No capping control below target" (ws2-client p4). There is a Quick win column (p11). |
| B7 | Collector promised as proof | **Partly fixed** | The preamble is fixed (ws2-client p31). The Verification cells still say "The collector reads …" 10 times in WS2 Appendix C, 4 times in WS10, and in 13 WS2 CSV rows, although no cloud data was collected. |
| B8 | Clutter | **Partly fixed** | Three key risks per wave (p17, p19). "Not a compliance verdict" appears once in the body plus the cover. Engine versions are off the cover. Brief sources are folded in. New clutter: "Also in this wave (medium and low)" is a single paragraph of about 45 items across two pages (ws2-client pp18–19). That is the same wall-of-text pattern as before. |
| E1 | Security 1.5 cannot be traced | **Not fixed** | The printed rules say level 0 caps at 2, level 1 at 2.5, and "where several caps apply, the lowest holds" (ws2-client p38, p49). By those rules Security would be 2.0. The engine's real rule is missing: two or more capping controls at level 0 on one cloud cap at 1.5 (`engine-rules.json` `weakestLink.stacked`). The register's "Stacked caps" row describes a different rule (`report.ts` lines 582 and 622). The worked example names the five findings but not the rule (p38). |
| E2 | Spend shares not printed | **Fixed** | "Spend shares as given: AWS 60%, Microsoft Azure 40%" (ws2-client p3; register p49). The per-cloud line is on p3. WS4 says "equal weight" (p1, p2). |
| E3 | Appendix A numbers with no item named | **Partly fixed** | The rules appear once, with a worked example per pillar (ws2-client p38), and values are grouped by finding. But the worked examples skip the arithmetic: no spend-weighted value before the cap, and no reason for the cap. "Every value, by finding" still runs 10 pages (pp38–48). It prints a duration range as two bare rows ("1", "2") and two start quarters with no cloud named (F-01, p39). |
| E4 | All pillars 2.0 not explained | **Partly fixed** | "A tie like this usually means the answers sit at one level throughout; confirm it in a workshop" (ws4-client p1). It is hedged, and for WS4 it is not accurate: F-01 (SEC-09) is at level 1 (its current state is the level-1 anchor, p1), and its cap of 2.5 does not bind. |
| E5 / J6 | 39 starts in month 4; capacity | **Partly fixed** | Quarters and the parallel-teams caveat are in place (ws2-client p15). Capacity warnings sit in the consultant checks (ws2-consultant p56: 10 warnings). But 48 of 88 WS2 actions start in quarter 2 (CSV), more than the 39 before. The client sees only the caveat. |
| J1 | Body 15–20 pages, priority list merged into roadmap | **Partly fixed** | Body is 20 pages, with one row per control in section 3. The priority list stays separate (pp11–15). See "Does the J1 gap matter?" below. |
| J2 | Critical with a prerequisite starts in Now with an interim action | **Fixed, with a wording defect** | F-06, F-09 and F-10 start in quarter 1 with "First step now" (ws2-client p16). WS10 F-02 is in quarter 1 (p11). The text reads "… record what it achieved The full fix follows from quarter 1." A full stop is missing. The sentence also adds nothing, because the full fix is in the same quarter. The brief never shows the first step (ws4-client p3). |
| J3 | Quick wins in Now | **Fixed** | Every "Yes" in the Quick win column starts in quarter 1 (ws2-client pp11–12; ws4-client p2). |
| J7 | Discovery-plan layout for mostly-Unknown | **Partly fixed** | Section 6 "Discovery plan" (ws5-client pp11–13) has the find-out tasks, owners, "Open questions" and "A read-only check" (p14). But see the discovery-plan question below. |

### Does the J1 gap matter?

Yes. It is not a blocker for an internal pilot, but it is the main cause of the cross-reference confusion.
- **Length.** The priority list takes about 5 of the 20 body pages. Merged with the roadmap, the body would be about 16 pages.
- **Mixed severity and quarter.** The list shows one row per control, with the highest severity and the earliest quarter across clouds. The roadmap shows one row per cloud. F-19 is "High … Quarter 2" in the list (p12). Its High row (Azure) starts in quarter 3 (p18), and its quarter-2 row is the AWS medium item.
- **Severity overstated.** The list says F-01 is Critical on "Microsoft Azure and AWS" (p11). The AWS row is Medium and starts in quarter 2 (CSV).
- **Repeated work.** A CIO reads the same 63 items three times (section 3, the priority list, the roadmap) before reaching "How LTM can help".

One table would remove all three problems: Ref, finding, cloud, severity, owner, start quarter, and a quarter bar.

## The ten CIO questions, asked again

| # | Question | Before | Now | Where |
|---|---|---|---|---|
| 1 | "Why is Security 1.5 when we passed our audit, and 60% of us is at 2.7?" | Partly | **Partly fixed** | "Not a compliance verdict" (ws2-client p3), the 60/40 shares and AWS 2.7 / Azure 0.7 (p3–4), and the five capping findings (p4, p38) are all there. The rule that gives 1.5 is not, and the printed rules give 2.0 (E1). |
| 2 | "Why does every pillar score exactly 2.0?" (WS4) | No | **Partly fixed** | ws4-client p1 gives a reason, but a hedged and probably wrong one (E4). |
| 3 | "What does 2.0 of 4 mean?" | No | **Fixed** | Legend, ws4-client p1 and ws2-client p3. |
| 4 | "What does this cost?" | Partly | **Partly fixed** | "No cost is estimated", and the estimates "that discovery and a statement of work replace" (ws2-client p15; ws4-client p3). Not on page 1, where a CFO looks first. |
| 5 | "Why trust a score from 23 questions?" | Yes | **Regressed (placement)** | The Indicative view box moved from page 1 to page 2 (ws4-client p2; previously ws4-executive-client p1). Page 1 now shows "Confidence medium" without saying why. |
| 6 | "Who wrote these estimates?" | Partly | **Not fixed** | The cover still says "Prepared by: LTM consultant" (ws2-client p1; ws5 p1; ws10 p1). The brief has no preparer or reviewer at all. |
| 7 | "Why is a Critical DR test last?" | No | **Fixed** | DR starts in quarter 1 with a baseline-test first step (ws2-client p16; ws4-client p2; ws10-client p11). Wording defect noted under J2. |
| 8 | "Does this reflect our banking and KSA/UAE requirements?" (WS4) | Buried | **Fixed** | The coverage box is on page 1 (ws4-client p1). It is long and repeats itself; tighter wording is below. |
| 9 | "How did you combine AWS and Azure?" | Partly | **Fixed** | Shares printed (ws2-client p3, p38, p49). WS4 says "equal weight … no spend shares were given" (p1, p2). |
| 10 | "Can that many workstreams really start at once?" | No | **Partly fixed** | The caveat is printed (ws2-client p15). But 48 actions start in quarter 2, and the CISO alone has 5 in quarter 1 and 8 in quarter 2 (ws2-consultant p56). The client is not shown the load. |

**Score:** 4 fixed, 5 partly fixed, 1 not fixed, 1 regressed in placement (Q5 is counted in both). Before, 2 were answered. The CIO test now **passes partly**. It does not pass until Q1 and Q6 are answered.

## Other checks you asked for

- **WS5 discovery plan: would a CIO act on it?** Partly. The five "First steps for the CIO" (p3) and the read-only check offer (p14) are actionable. The 56-row list is not, for four reasons:
  - It appears three times: section 3 (pp4–7), the priority list (pp8–11) and the discovery plan (pp11–13).
  - 41 of 56 one-to-two-week tasks start in "Quarter 2". No CIO waits three months to find out whether budgets exist.
  - Nothing groups the tasks by owner or gives a total length.
  - Titles still assert a gap nobody has confirmed ("Sign-in is not central …", p3), and cells read "AWS (level Withheld)" 56 times. The headline tile says "15 critical, 19 high" findings about things nobody knows.
- **Roadmap believability.** Critical starts, first steps and quick wins are now consistent. Three things weaken it:
  - The F-number repeats across waves with no cloud named. F-01, F-03, F-04, F-05, F-07, F-08 and F-09 appear in Now and again under "medium and low" in Next (pp15–19). F-30 to F-38 appear in Next and again in Later.
  - Large, high items such as the landing zone sit in quarter 1 without a stated reason (WS2 F-27 p17; WS4 F-06 p2; WS10 F-06 p11). The rule is in `plan.ts` `baseWave`: a high finding that caps its pillar goes to Now. The roadmap note does not say this.
  - WS10 find-out rows read "Quarter 2, 1–1 months" with effort "Find out" (p11). The register says find-out tasks take 1–2 weeks (ws2-client p49).
- **Traceability.** Every summary figure reconciles. For WS2, the core score of 1.9 is the mean of seven pillars (13.5 / 7 = 1.93). AWS is 2.8 and Azure is 0.8 (pp3–4, p38). Security is the exception (E1). The assumption register (p49) is short and readable, with basis and "if it is wrong" for each row.
- **PDF and CSV cross-reference.** It works. The CSV has a `Ref` column, `Depends on` uses references, and the client files hold no control IDs (checked: 0 matches in every client CSV and PDF text). The CSV has one row per cloud, so 25 WS2 references have two rows, with different waves and severities. Section 3 and Appendix A say so ("The backlog file has one row per cloud", p23), but the priority list does not. The consultant checks list control IDs only (ws2-consultant p56). The consultant then has to translate them to F-numbers to talk to the client.
- **Pull-through.** All 63 WS2 findings map to an offering (pp19–21). Resilience work goes to Resilience Engineering, and discovery leads WS5. Two points remain:
  - "Managed cloud operations (transformation: managed run service)" is offered for one medium finding, F-56 (p20–21). That reads as an upsell.
  - The WS2 story is a lagging second cloud. That is an operating-model and portfolio question, and nothing routes it to IT strategy advisory. (Judgement; see Minor.)

## New issues

### Must fix before client use

1. **E1: the printed cap rules contradict the score.** Replace the "Stacked caps" register row and the Appendix D rule sentence. Proposed wording:
   - *Register:* "Stacked caps | Two or more capping controls at level 0 or Unknown on one cloud hold the pillar on that cloud at 1.5 of 4 | LTM heuristic | A pillar could read higher."
   - *Appendix D, Security:* "Security: AWS 2.7, Microsoft Azure 0.7; by spend share 1.9. Five capping controls are at level 0 on Microsoft Azure, which holds Security there at 1.5 of 4. The combined pillar is held at the lowest cap any cloud carries: 1.5 of 4."
   - *Under the cap table (p4):* "Security is held at 1.5 because five capping controls are at level 0 on Microsoft Azure."
   - Add a report test that recomputes every printed pillar score from the printed rules.
2. **Name the cloud on every roadmap row and in the medium-and-low lists** (A6 has regressed in the lists). Example: "F-01 Storage or snapshots can be exposed to the public by mistake (AWS, Quarter 2)". In the priority list and the top risks, show severity per cloud: "Critical on Microsoft Azure; medium on AWS".
3. **"Prepared by" and the reviewer** (Q6). Fill the cover from the engagement record: consultant name, reviewing practice, review date. Add "Prepared by … Reviewed by …" to the brief's methodology line. If no name is recorded, refuse the client edition.
4. **WS5: do not assert unconfirmed gaps.** When the answer is Unknown, use a question title: "Not known: whether sign-in is central and strong authentication is enforced for everyone". Show "AWS: Unknown" instead of "AWS (level Withheld)". The headline tile reads "Critical and high unknowns". "Top risks" becomes "Unknowns to settle first". The Resilience IQ route must not say "below target" when scores are withheld. Use: "Recovery objectives, backups and disaster recovery testing could not be confirmed: Resilience IQ assesses business continuity and recovery in depth." (This is the same class of leak as C6. Extend the check to any route reason while scores are withheld.)

### Should fix

5. **Add a "so what" to the multi-cloud summary** (ws2-client p3). Proposed wording: "All 10 critical and all 19 high findings are on Microsoft Azure; on AWS the findings are medium or low. The main task is to bring Azure up to the AWS baseline, starting with the ten critical findings in quarter 1. No cost is estimated; a costed plan follows discovery." (Counts checked in ws2-client-backlog.csv.)
6. **Finish J1.** Merge the priority list into the roadmap: one table with Ref, finding, cloud, severity, owner, start quarter and a quarter bar. Replace the medium-and-low paragraph with rows grouped by quarter, or a compact table.
7. **Put the Indicative view line back on brief page 1.** Proposed wording: "Indicative: 20 questions covering 45% of the control weight; confidence cannot exceed Medium." Add the owner and start quarter to each decision, for example "Centralise and protect audit logs, and staff a monitored detection team (Chief information security officer, quarter 1)". Add a one-line 90-day statement: "By month 3: [milestones of the Now items]".
8. **State the capping-high rule in the roadmap note.** Proposed wording: "A high finding that can hold its pillar down also starts in the first wave, even when it is large." Add it to the "Waves" row of the register. Optionally add "Starts now: holds its pillar down" on the row.
9. **Fix the first-step sentence** (ws2-client p16). Print it only when the full fix starts after quarter 1. Use: "First step now: …. The full fix starts in quarter 2, once F-02 reaches its milestone." Add the missing full stop.
10. **Discovery work timing and duration.** Show find-out work as "1–2 weeks", not "1–1 months" (ws10-client p11). In the discovery-plan layout (J7), schedule by week, not quarter. Proposed wording: "Weeks 1–4: the 15 critical unknowns. Weeks 5–8: the rest. About 6–8 weeks in total with the owners named below, less with the read-only check." Group the tasks by owner. Drop the separate priority list in this layout, because section 3 and the plan already carry every item.
11. **The tie explanation (E4) should state the fact.** Proposed wording: "Every rated pillar scores 2.0 of 4. Most answers are at level 2; F-01 and F-02 are at level 1, but their caps are not below 2.0. Confirm the levels in a workshop."
12. **Collector wording in Verification cells** (B7). Where no cloud data was collected, use "A read-only check confirms …" in the PDF and the CSV.
13. **Capacity in the client edition** (Q10). Add one line under the roadmap note: "48 actions start in quarter 2; the largest load is the Chief information security officer's team with 8. Discovery confirms what can run in parallel."
14. **Self-contradicting current state** (B1). Where an anchor starts with "Plus", either write a full state text per level in the library, or drop the superseded clause from the lower level. F-05 AWS (p6) is the example.

### Minor

15. WS5: "could not answer 56" (p13) should reconcile with "64 Unknown" (p3). Example: "64 controls are Unknown; 56 of them are findings here because …".
16. The consultant checks should give the F-number beside each control ID (ws2-consultant p56).
17. Map F-56 to Observability or IaC work rather than a managed run service. Offer managed operations only when the client asks for it.
18. Tighten the WS4 coverage box, which says "Not a compliance verdict" three times on page 1 (banner, box title, text). Proposed wording: "Coverage: recorded but not applied: banking and insurance; Saudi Arabia; United Arab Emirates. No regulatory or industry requirement is assessed in this version, for any jurisdiction. Sovereign IQ does not yet cover the Gulf states; take local legal advice. This is not a compliance verdict, a certification or legal advice." (The notice text goes to counsel either way.)
19. The cover field "Version" holds the edition text. Rename it "Status" or show a version number.
20. (Judgement.) When one cloud scores far below another (WS2: 2.8 against 0.8), add a route to IT strategy advisory or Strategy IQ. The CIO's real question is the multi-cloud operating model: why the second cloud lags, and whether to consolidate. This is an LTM pull-through that no specialist accelerator covers.

## Verdict

As an internal pilot, yes. I would put this report in front of a CIO who knows it is a pilot. The plan now obeys its own rules, the titles state gaps, the brief fits on four pages and leads well, and the PDF and the CSV cross-reference. It is a different document from the one I reviewed. Before it goes in front of anyone, I would change one thing: make Security's 1.5 reproducible from the printed rules. Today the appendix gives 2.0, and a sceptical CIO will find that in five minutes. Next, I would name the cloud on every roadmap line, so "F-01" does not appear as both critical and medium. Then I would add the one-sentence "so what" to the summary: every critical and high finding is on Azure. Before client use, the four must-fix items above, the owner's library release and the counsel review all still apply.
