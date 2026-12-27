# Well-Architected IQ: W5d practice-lead review of the BFSI overlay

**Date:** 25 Dec 2026. **Reviewed:** commit 2d50ac8, the BFSI overlay as built in W5a to W5c (W5-DESIGN sections 12 to 14):
- the overlay file (15 regimes, 60 mappings, 3 raised targets, BFSI-01 to 05);
- the engine rules for targets, severity and assumed regimes;
- the setup questions and page;
- the compliance view, the executive section and the backlog column;
- scenarios WS25 to WS29.

**Status:** decisions X1 to X16 accepted by the owner with the recommended defaults ("Accept all defaults", 25 Dec 2026); X15's four hosts approved on the environment card the same day. Built as W5d-2 on 26 Dec 2026 (section 4). The overlay stays a draft and client editions stay held (T10) until counsel's review.

**Reviewers.** Three practice-lead agents, each on its own domain, advising the owner and not signing off. Their reports are filed in `reviews/w5d/`:

| Lead | Scope | Report | Findings |
|---|---|---|---|
| Sovereignty and compliance | Regimes, applicability, clause mappings (22 checked at source), binding grades, wording, not-assessed list, counsel's list | [sovereignty.md](reviews/w5d/sovereignty.md) | 22: 6 must-fix, 10 should-fix, 6 minor (S1–S22) |
| Resilience | BFSI-01, 02 and 04; the REL target raises; DORA, UK operational resilience and SAMA BCM mappings; agreement with Resilience IQ | [resilience.md](reviews/w5d/resilience.md) | 18: 4 must-fix, 9 should-fix, 5 minor (R1–R18) |
| Cloud | BFSI-03 and 05; SEC, OPS and AUTO mappings; setup flow, compliance view, brief and backlog; B1 | [cloud.md](reviews/w5d/cloud.md) | 18: 4 must-fix, 8 should-fix, 6 minor (CL1–CL18) |

I checked the three findings that are code bugs against the code and the golden files, and each is correct:
- **S2 and CL1:** CLM-SOV-275 itself describes Art. 21 as access control.
- **S3:** the WS29 notices still say no jurisdiction is assessed.
- **S4, R4 and CL4:** `report.ts` prints the offering's `purpose`, never the route's reason.

## 1. Verdict

**Changes needed before counsel sees the client text.**

What holds, confirmed by all three leads:
- the structure: one registry, overlay as data, "helps meet" wording, no verdict words;
- the five controls are the right ones;
- the DORA raises (REL-04 to 4 under Art. 11(6), REL-10 to 4 under Art. 28(8)) are supported by the text, and no other catalogue target needs to rise;
- B1 (overlay controls outside pillar scores) is the right product call, provided the report labels it;
- the UAE and Qatar are handled correctly as not assessed.

Five kinds of problem:
1. **Wrong or overstated regulatory statements in client text.**
   - Two of them stem from mistakes I made when building W5a to W5c (S2/CL1 and S3):
     - **S2 and CL1:** a wrong RTS article on logging, Art. 21 for Art. 12;
     - **S3:** two notices that W5 made false.
   - **S1 and CL9:** the FTC Safeguards Rule is applied to banks.
   - **S12, R6, CL5:** several "full" fits overstate the clause.
2. **The severity raise (T8) fires where the duty may not bind the client.** This was found by all three leads (S6, CL2, CL10, R8):
   - on DORA Art. 26 threat-led testing, which binds only entities the authority identifies;
   - on regimes that are only assumed;
   - on partial fits, which lifts owner tags to Critical in WS27.
3. **Route text contradicts the overlay.** All three leads found this (S4, R4, CL4). The report says the requirement "was recorded but is not assessed here" after pages of regime tables. DORA and UK operational resilience depth also belongs to Resilience IQ, not Sovereign IQ.
4. **Gaps a BFSI client will expect.** These are:
   - the binding duties behind BFSI-04 (DORA Art. 28(3), PRA Notifications 2.3(1)(e));
   - yearly testing under DORA Art. 24–25 and SAMA CSF 3.2.4;
   - US incident notices;
   - no mapping at all for the AUTO controls;
   - the UK incident and third-party reporting regime that applies from 18 March 2027 (S8, S9, CL8, R3, R7, R12).
5. **The UK REL-04 raise and BFSI-02's testing level disagree with UK guidance** (S5, R1, R2, S16). PRA SS1/21 allows proportionate and paper-based tests, but expects scenario testing for important business services. As built, one requirement gives two findings.

## 2. Decisions

Recommended options are in bold. "Fix" means W5d-2 builds the change with tests; nothing in it changes a pillar score (T2).

| # | Topic (findings) | Options | Recommendation |
|---|---|---|---|
| X1 | **Routes in the report** (S4, R4, CL4) | (a) fix the report and split ownership; (b) fix the report text only | **(a)**: <ul><li>the report prints the route reason;</li><li>the Resilience IQ route names DORA's resilience chapters and UK operational resilience, and includes BFSI-02;</li><li>the Sovereign IQ route names only data-sovereignty regimes it assesses;</li><li>neither route claims SAMA BCM;</li><li>the SOW line about Saudi Arabia is corrected.</li></ul> Add a test that no edition with an applied overlay says "recorded but is not assessed here" |
| X2 | **False notices** (S3) | fix | **Fix**: rewrite `coverage` and `overlays` for reviews where no overlay applies, without "no jurisdiction" or "same for every industry" |
| X3 | **SEC-09 article** (S2, CL1) | fix | **Fix**: <ul><li>SEC-09 maps to RTS 2024/1774 Art. 12 and 23, partial, with a new claim read at EUR-Lex;</li><li>SEC-03 maps to Art. 21 under CLM-SOV-275;</li><li>the validator checks that each cited article appears in its claim</li></ul> |
| X4 | **GLBA applicability** (S1, CL9) | (a) key US_GLBA to the `ftc` supervisor and list bank guidelines as not assessed; (b) add 12 CFR 30 App. B now | **(a)**: eCFR cannot be read here, so App. B waits for a readable primary source |
| X5 | **When T8 raises severity** (S6, CL2, CL10, R8; addition to B4) | (a) as built; (b) only when the regime is answered, the mapping's clause binds the client unconditionally, and the fit is full or the mapping is marked core | **(b)**: <ul><li>each mapping gains `raises` (default: binding regime and full fit);</li><li>DORA Art. 26 and other conditional clauses never raise;</li><li>assumed regimes are tagged but not raised;</li><li>WS27's OPS-01 stops being Critical.</li></ul> The High-to-Critical rule of B4 otherwise stands |
| X6 | **UK REL-04 raise** (S5, R2) | drop | **Drop it.** It keeps the DORA raises, and REL-04 keeps its SYSC 15A mapping without a raised target, so one UK requirement no longer gives two findings |
| X7 | **UK scenario testing in BFSI-02** (R1, S16) | (a) move proportionate scenario testing and board approval into level 3 (resilience lead); (b) allow per-regime targets on overlay controls, BFSI-02 to 4 where testing is required (sovereignty lead) | **(a)**: one target of 3 across the overlay, with level 4 kept for live, region-loss testing. BFSI-02 wording becomes regime-neutral: important business service / critical or important function / critical activity (R10). The two leads differ, so this is your call |
| X8 | **BFSI-04 duties** (R3, S8, S14, CL8a, R11) | fix | **Fix**: <ul><li>BFSI-04 maps to DORA Art. 28(3), last subparagraph, binding;</li><li>it also maps to PRA Notifications 2.3(1)(e) once read at source (X15);</li><li>BFSI-04 becomes a dependency of actions that move material workloads or choose a recovery location (SAMA BCM 2.6.2(b), CSF 3.4.3)</li></ul> |
| X9 | **Missing mappings** (CL2, CL8, R7, S9, CL7) | add those read at source; list the rest as not assessed | **Add**: <ul><li>BFSI-03 to DORA Art. 24(4), 24(6), 25(1) and SAMA CSF 3.2.4;</li><li>AUTO-01, 02, 03 and OPS-05 to RTS Art. 17 and SAMA CSF 3.3.7;</li><li>SEC-09 to NYDFS 500.6 and SAMA CSF 3.3.14;</li><li>SEC-11, SEC-08 and SEC-05 to RTS Art. 16, 10 and 13;</li><li>OPS-09 to NYDFS 500.17(a)(1) and DORA Art. 19;</li><li>SAMA BCM 2.6 to REL-03 and REL-11, with section numbers on every SAMA citation;</li><li>US 36-hour bank notice (12 CFR 53.3) and FTC 30-day notice: not assessed until readable (X15).</li></ul> NCA ECC and CCC: "applicability recorded, controls not mapped" unless control numbers are sourced (CL8g) |
| X10 | **"Full" fit and the client legend** (CL3, CL5, R6, S12) | fix | **Fix**: <ul><li>define "full" as "the level-3 anchor addresses every element of the clause, within the cloud estate assessed";</li><li>downgrade the fits the leads list;</li><li>rename the column to "How much of the clause the control addresses" (most of it / part of it);</li><li>print the legend under every table in both editions;</li><li>show "(all clouds)" on a tie and no suffix for estate-wide answers (CL11)</li></ul> |
| X11 | **Label overlay controls as unscored** (CL12) | fix | **Keep B1 and label it**: <ul><li>"Regulatory overlay control, not in the pillar score" in pillar tables, the brief and the page;</li><li>one count line in section 4 ("BFSI controls at or above target: n of 5");</li><li>a methodology sentence</li></ul> |
| X12 | **Anchors, playbook and delivery for BFSI-02, 03 and 05; REL-10** (CL6, CL7, R5, R11, R14; resilience D1, D3) | fix, with two choices | **Fix**: <ul><li>BFSI-03 scope stays within provider testing policies (AWS Simulated Events form, Microsoft rules of engagement), with independence at level 2;</li><li>provider incidents move to BFSI-05 level 3;</li><li>verifications prove level 3;</li><li>BFSI-05 effort is M when more than one market applies.</li></ul> **Choice (i):** a tested exit plan for REL-10 level 4 is tiered: a walkthrough for most services, a partial rehearsal for the most critical (align Resilience IQ EXIT-01). **Choice (ii):** add an advisory offering "Operational resilience and DR assessment" for BFSI-02 and route BFSI-03 scoping to OFF.CLOUD.DISCOVERY. **Recommended: both yes** |
| X13 | **Applicability details** (S7, S10, S11, R9, R16, S21, CL15) | fix | **Fix**: <ul><li>mark the EBA guidelines "not yet applicable" in the overlay and registry;</li><li>split the SEC option into listed registrant and SEC-registered firm;</li><li>apply DORA's Art. 16 and microenterprise carve-outs as Resilience IQ does;</li><li>narrow the UK register mapping for insurers;</li><li>correct DORA incident timing (RTS 2025/301 Art. 5)</li></ul> |
| X14 | **UK reporting regime from 18 Mar 2027** (S8, R12) | (a) not-assessed line now, mappings in the first release after 18 Mar 2027; (b) mappings now, marked "applies from" | **(a)** |
| X15 | **Hosts for the remaining reads** (sovereignty D5, R13) | allow fca.org.uk, prarulebook.co.uk, sec.gov and bankingsupervision.europa.eu (one approval card) / leave as not verified | **Allow them**, so the PRA Rulebook citations, the SEC rules and the ECB cloud guide can be read at source. EUR-Lex, eCFR and the FCA Handbook stay as they are: they refuse automated reads or need a script, and we do not get round that |
| X16 | **Claims hygiene and minor items** (S17, CL14, CL13, CL16, CL17, CL18, S18, R15) | fix | **Fix**: <ul><li>raise CLM-SOV-040, 041 (reworded: audit rights in Art. 30(3)(e)), 120 to 122 and 034 to V where read at source;</li><li>tag `well-architected-iq` on every claim the overlay cites, checked in CI;</li><li>the brief ranks binding regimes before guidance;</li><li>a scenario with BFSI-03 and BFSI-05 at level 1 (EU bank);</li><li>wording fixes, and supervisors filtered by ticked markets;</li><li>name the AWS Financial Services Industry Lens in the distinctness statement;</li><li>no double count in the executive priorities</li></ul> |

## 3. After the decisions

1. **W5d-2 (build).** Build X1 to X16 as decided, then:
   - re-run the overlay validator and claims check;
   - update the goldens (WS25 to WS29 and the BFSI scenarios WS4, WS14, WS17);
   - re-render the PDFs, and add tests for each must-fix.
2. **Counsel's review (T10).** The sovereignty report holds counsel's list, grouped A to F:
   - A: notices and framing;
   - B: mappings on claims below V;
   - C: V claims checked only through search results;
   - D: SAMA, NCA, PCI DSS and UK rows to read anyway;
   - E: applicability and binding judgements;
   - F: the disclaimer.

   It is refreshed after W5d-2, so counsel reviews the corrected text. The pack for counsel is [counsel/W5-COUNSEL-PACK.md](counsel/W5-COUNSEL-PACK.md), generated from the overlay, notices, rendered reports and claims register by `npm run build:well-architected-iq-counsel-pack`, with a Word copy for sending ([W5-COUNSEL-PACK.docx](counsel/W5-COUNSEL-PACK.docx), `npm run build:well-architected-iq-counsel-docx`, needs pandoc); rebuild both after any change counsel asks for.
3. **Release.** The owner releases overlay 1.0.0 once counsel approves. The draft gate then opens and client editions can be issued.

## 4. W5d-2 as built (26 Dec 2026)

Built as decided ("Accept all defaults", 25 Dec 2026, repeated 26 Dec). No pillar score changes (T2); the scenario goldens change only where a decision says they should.

**Sources read at the primary text.** Each is a new or raised V claim:
- UK: PRA Rulebook Notifications 2.3(1)(e) (CLM-SOV-305).
- US: NYDFS 500.6 (306), 500.17(a) and (c) (121, raised), 500.15 (122, raised); 12 CFR 53.3, 225.302 and 304.23, the 36-hour bank notice (311); 16 CFR 314.1(b) and 314.4(j), FTC scope and 30-day notice (312).
- Saudi Arabia: SAMA CSF 3.2.4, 3.3.7 and 3.3.14 (307 to 309); SAMA BCM 2.6 (310).
- EU, from the Official Journal copy at publications.europa.eu (added to the environment on 26 Dec): DORA Art. 25(1) (313), Art. 28(3) last subparagraph (314), Art. 18 with Delegated Regulation 2024/1772 (315); RTS 2024/1774 Art. 12, 23, 17, 10, 13 and 16 (316 to 321); CLM-SOV-034 (Art. 2(1) and 2(3)), 040 (Art. 29) and 041 (Art. 30, reworded: audit rights sit in 30(3)(e)) raised to V.
- Providers: AWS penetration testing policy and Microsoft rules of engagement (CLM-WAF-313, 314); AWS Financial Services Industry Lens (315).
- Not raised: CLM-SOV-120 (NYDFS phased dates, not re-read). Not read although the hosts are now allowed: SEC Regulation S-P (sec.gov), the ECB cloud outsourcing guide, and the PRA Operational Resilience Part paragraphs. They stay in the not-assessed list and on counsel's list.

**Engine (overlay.ts, evaluate.ts, plan.ts).**
- X5: a mapping raises severity only when its regime is answered (not assumed, not pending), it binds without a condition, and it has a full fit or `raises: true`. Mappings can carry `binding`, `condition`, `raises` and `notWhen`. DORA Art. 26 carries its TLPT condition and never raises; WS27's OPS-01 is High, not Critical.
- New set-up answers: SEC registrant (US_SEC_CYBER keys to it, X13) and DORA framework (full, simplified, microenterprise; the Art. 11-12 and RTS mappings and the REL-04 raise are left out where they do not apply, R9).
- `assumeIfOnly`: UK operational resilience is assumed for an FCA-only firm (S21); DORA for entity type "other" (S13).
- X8: overlay dependencies make REL-11, REL-10 and OPS-07 wait for BFSI-04 when a SAMA, PRA or DORA regime applies. X12: BFSI-05 effort is M with more than one market.
- The validator checks each "Art. n" a mapping cites against its claims (X3), conditions, `raises` on non-binding clauses, `notWhen` answers and dependencies.

**Overlay data (bfsi.json, 86 mappings).**
- X3: SEC-09 → RTS Art. 12, 23; SEC-03 → RTS Art. 21. X4: US_GLBA keys to the FTC supervisor, with the 314.4(j) notice; the bank guidelines are listed as not assessed. A held regime US_BANK_INCIDENT carries the 36-hour notice for BFSI-05 and SEC-10.
- X6: the UK REL-04 target is removed. X7/X12: BFSI-02, 03 and 05 anchors, questions, delivery and playbook as the leads proposed; regime-neutral BFSI-02 wording; REL-10 level 4 tiered tested exit.
- X8/X9: the mappings listed in X9, with SAMA BCM section numbers; NCA rows read "applicability recorded, controls not mapped". X10: fits downgraded as listed; "full" defined in the note. X13: EBA guidelines pending; DORA timing per 2025/301 Art. 5; UK register narrowed for insurers. X14: the UK 2027 regime and the other S13 items are on the not-assessed list.

**Delivery.** New advisory offering OFF.RES.ASSESS "Operational resilience and DR assessment" for BFSI-02, REL-01 and REL-04; BFSI-03 scoping goes to OFF.CLOUD.DISCOVERY.

**Report and page.**
- X1: the help section prints each route's reason. Resilience IQ names DORA ICT business continuity and resilience testing and UK operational resilience; Sovereign IQ names DORA ICT third-party risk and the data-sovereignty regimes. Neither names SAMA BCM. The SOW line names only the markets recorded.
- X2: new `coverage` and `overlays` notices.
- X10: the column is "How much of the clause the control addresses" (Most of it / Part of it), with a legend in both editions, "(all clouds)" on ties, and no suffix for estate-wide controls. Conditions are printed under the clause.
- X11: overlay controls are labelled "Regulatory overlay control, not in the pillar score" in pillar tables, the priority list and the page, with a count line and a methodology sentence.
- X16: the brief ranks binding, answered regimes first and names the most severe finding for each. In the brief, BFSI-02 carries REL-01 and REL-04 ("Also covers"). Other changes: "Closing this helps meet:", "the European Union", supervisors and questions filtered by the ticked markets, the FSI Lens in PROPOSAL's distinctness statement, and claims the overlay cites tagged `well-architected-iq` with a check in check-claims.

**Tests.** New WS30 scenario (EU bank, BFSI-03 and BFSI-05 at level 1). Tests cover the X5 raise rules, the Art. 26 condition, assumed regimes, the simplified framework, FTC and bank notice scoping, the BFSI-04 dependency and the absence of "recorded but is not assessed here". Goldens updated. Results: `npm test` 2,524 passed, claims check passed, Playwright 15 passed.

**Counsel's list, refreshed.** Counsel now reviews the corrected text. Changes to the list:
- B shrinks to the four overlay claims still below V: CLM-SOV-089 (P), 117 (P), 118 (S) and 120 (S).
- A adds the new notices, the column legend and the condition text.
- E adds the X5 raise rule, the `assumeIfOnly` scope calls and the binding grade of PRA Notifications 2.3(1)(e) under a guidance regime.
- Open for counsel: SAMA's binding grades (S15), and the unread items above.

## 5. W5e: remaining source reads (27 Dec 2026)

Done under owner decision W-D20 (Claude decides; counsel reviews at launch).

**Raised to V.**
- CLM-SOV-089: PRA SS2/21 4.15, 5.1-5.6, chapters 6 and 8, and 10.10.
- CLM-SOV-117: 15 U.S.C. 6801(b), read at govinfo.
- CLM-SOV-118: 16 CFR 314.4, CFR edition of 1 January 2026. The effective date of 314.4(j) is dropped, because the CFR text does not state it.
- CLM-SOV-120: 23 NYCRR 500.1 and 500.22. Every phased date of the second amendment had passed by 1 November 2025.

Every claim the overlay cites is now V.

**New claims and regimes.**
- **SEC Regulation S-P (2024), CLM-SOV-322.** Read in the Federal Register at govinfo; sec.gov refuses automated readers that give no contact details, and we do not invent them. It is an overlay-held binding regime, US_SEC_REGSP, keyed to the SEC supervisor. It maps:
  - SEC-10 to 248.30(a)(3), the response program;
  - BFSI-05 to 248.30(a)(4), the 30-day customer notice;
  - OPS-02 to 248.30(a)(5)(i), the 72-hour notice from service providers.

  All three are partial, so none raises severity.
- **ECB Guide on outsourcing cloud services (July 2025), CLM-SOV-323.** It is not binding, so it is an overlay-held guidance regime, EU_ECB_CLOUD, for banks with an ECB or national supervisor. It maps:
  - REL-03 to 2.2.1, segregated and tested backups;
  - REL-11 to 2.2.1-2.2.2, loss of a provider within maximum tolerable downtime;
  - REL-10 to 2.4.2-2.4.3, exit plans tested at least by desktop review and walkthrough.

  It never raises severity.
- **PRA Rulebook Operational Resilience Part, CLM-SOV-324.** BFSI-02 maps to rules 2.1, 2.2, 4.1, 5.1 and 7.1-7.2 under UK operational resilience. The mapping carries the condition that the Part applies to CRR firms, which keeps it from raising severity; insurers have their own Part, not read.

**Report.** A regime the set-up answers select now prints its scope reason, for example "Not binding" for the ECB guide and "exchanges are not covered institutions" for Regulation S-P.

**Still not read.**
- The banking agencies' Interagency Guidelines (12 CFR 30 App. B and equivalents).
- The Solvency II firms' Operational Resilience Part.
- The FCA Handbook, which refuses automated reads.

**Checks.** All tests pass except a Cost IQ document test (`cost-iq-wp3-access.spec.ts`, rows 21 to 23). It times out at 5 seconds only when the full suite runs in parallel here, and passes alone with and without these changes. The 12 BFSI sample PDFs were re-rendered for review and are not committed.

