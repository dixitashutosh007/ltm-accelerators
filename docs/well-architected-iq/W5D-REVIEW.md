# Well-Architected IQ: W5d practice-lead review of the BFSI overlay

**Date:** 25 Dec 2026. **Reviewed:** commit 2d50ac8, the BFSI overlay as built in W5a to W5c (W5-DESIGN sections 12 to 14):
- the overlay file (15 regimes, 60 mappings, 3 raised targets, BFSI-01 to 05);
- the engine rules for targets, severity and assumed regimes;
- the setup questions and page;
- the compliance view, the executive section and the backlog column;
- scenarios WS25 to WS29.

**Status:** awaiting the owner's decisions X1 to X16. The overlay stays a draft and client editions stay held (T10). Counsel's review follows the fixes.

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

   It is refreshed after W5d-2, so counsel reviews the corrected text.
3. **Release.** The owner releases overlay 1.0.0 once counsel approves. The draft gate then opens and client editions can be issued.
