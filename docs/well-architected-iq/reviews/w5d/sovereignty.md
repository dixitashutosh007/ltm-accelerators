# W5d review: Sovereignty and Compliance practice lead

Reviewed 25 Dec 2026 at commit 2d50ac8 (branch `claude/focused-carson-kg0jm5`). This is advice to the product owner, not a sign-off. Counsel's review (T10) follows; section "Counsel's list" is prepared for it.

## Scope and inputs

- `overlays/bfsi.json` (0.1.0, draft): 15 regimes, 60 mappings, 3 raised targets, BFSI-01 to 05, the not-assessed list and the notices.
- `overlay.ts` (`resolveOverlay`, `validateOverlay`); `evaluate.ts` (T8 raise, notices); `plan.ts` (routes); `report.ts` (`overlayBlocks`, `overlayBrief`, `clientIssueBlockers`, the "Other LTM assessments" list); `engine-rules.json` notices.
- `sovereign-iq/registry/regimes.json` (the 14 registry records the overlay cites) and every claim id the overlay cites (60 claims) in `claims/claims-register.json`.
- `catalogue/controls.json` level anchors for every mapped control.
- Rendered output: WS25 to WS29 (`BFSI_SCENARIOS`) in the client and consultant editions, plus the backlog, notices and blockers, from a scratch script run with `npx tsx`. Five extra set-ups were run to test B5, B6 and T8: US with supervisor "not known", a US FTC non-bank, a UAE bank with card data, a Saudi insurer and a UK FCA-only payment institution.
- Primary sources were read on 25 Dec 2026 (see Sources). 22 mappings were checked against the primary text; the requested minimum was 15.

## Verdict

**Changes needed before counsel's review.** The overlay's structure is sound. It uses "helps meet" wording throughout, has no verdict words, and keeps one registry of regimes. The EU rows rest mostly on DORA text, which I re-read at EUR-Lex, and the Saudi rows on the SAMA rulebook. Six problems would put a wrong or overstated regulatory statement in front of a client:
- the FTC Safeguards Rule is applied to banks;
- one DORA RTS article number is wrong;
- two notices that W5 made false still appear;
- the Sovereign IQ route text contradicts the overlay;
- one UK target raise rests on a clause that does not require it;
- T8 raises severity on conditional or assumed duties.

Several things have also changed since W5a. The most important is that the PRA and FCA final rules on incident and third-party reporting apply from 18 March 2027. There are also gaps a BFSI client in these markets would expect to see covered. CLM-SOV-041 (DORA Art. 30) can be raised to V with one wording correction (S17). Counts: **6 must-fix, 10 should-fix, 6 minor.**

## Findings

Severity: **must-fix** means a client-visible statement is wrong or overstated, or a rule the design set (principle 3, section 7, T8) is broken. **Should-fix** means a statement is incomplete, out of date or inconsistent. **Minor** covers precision and polish.

### S1. The FTC Safeguards Rule is applied to banks. Must-fix.
- **Problem.** US_GLBA has `appliesWhen: {}`, so every US BFSI client gets "Gramm-Leach-Bliley Act and FTC Safeguards Rule … applies to the sector in this market". It also gets the mapping SEC-07 → "16 CFR 314.4(c)(3): Encrypting customer information at rest and in transit", marked **Full**. This happens in WS27, a NYDFS bank.
- **Why it is wrong.** Part 314 applies only to "financial institutions over which the Federal Trade Commission … has jurisdiction" (16 CFR 314.1(b)). Banks follow the Interagency Guidelines Establishing Information Security Standards instead. Under those Guidelines a bank "must consider whether the following security measures are appropriate … Encryption of electronic customer information" (12 CFR Part 30 App. B, III.C.1.c). That is not the FTC's flat encryption duty. CLM-SOV-117 itself says "banks follow the banking agencies' guidelines".
- **Evidence.** bfsi.json US_GLBA and mapping 34; WS27 compliance view.
- **Fix.**
  - Set US_GLBA `appliesWhen.supervisors: ["ftc"]`.
  - Rename the regime in the overlay context to "FTC Safeguards Rule (16 CFR Part 314)".
  - Reason: "applies to non-bank financial institutions under FTC jurisdiction".
  - Add the bank Guidelines to the not-assessed list until a registry record exists: 12 CFR 30 App. B (OCC), 12 CFR 208 App. D-2 (Fed), 12 CFR 364 App. B (FDIC). Alternatively, add them as a new regime keyed to `us_banking`, with SEC-07 at **partial**.

### S2. SEC-09 cites the wrong RTS article. Must-fix.
- **Problem.** Mapping 14 reads "RTS (EU) 2024/1774 Art. 21: Logging of events relevant to ICT security". Art. 21 is "Access control". Logging is **Art. 12**, which says financial entities "shall … develop, document, and implement logging procedures, protocols and tools". Art. 12(2) includes "measures to protect logging systems and log information against tampering, deletion, and unauthorised access". That is close to SEC-09 level 3.
- **Claim.** CLM-SOV-275 covers Arts 6, 7 and 21, not Art. 12.
- **Evidence.** EUR-Lex 32024R1774.
- **Fix.**
  - Change the clause to "RTS (EU) 2024/1774 Art. 12" and add a new claim for Art. 12. The fit can stay partial.
  - Add SEC-03 → "RTS (EU) 2024/1774 Art. 21(e)(iv)": access rights reviewed at least every 6 months for systems supporting critical or important functions. Cite CLM-SOV-275, which already holds this.

### S3. Two notices are now false once W5 applies anywhere. Must-fix.
- **Problem.** When the overlay does not apply, for example WS29 (UAE bank) or any non-BFSI client, the report still prints two old notices:
  - `coverage`: "Regulatory and industry requirements are not assessed for any jurisdiction or industry in this version. Saudi Arabia, the United Arab Emirates and Qatar can be recorded, but no requirement for them is applied yet."
  - `overlays`: "…scores, targets and findings are the same for every industry and region."

  Both are false at this commit. The BFSI overlay applies Saudi regimes and raises targets for BFSI clients in the EU, the UK and the US.
- **Evidence.** engine-rules.json `coverage` and `overlays`; evaluate.ts (the `NOTICE.coverage` branch); WS29 client, section 4.
- **Fix.**
  - `coverage`: "Regulatory and industry requirements are assessed only where an overlay applies. In this review none applies, so none is assessed. Oman, Bahrain and Kuwait are not covered by this module."
  - `overlays`: "Recorded but not applied ({overlays}): no overlay requirement is applied for these, so scores, targets and findings here do not depend on them."
  - Both texts go to counsel.

### S4. The Sovereign IQ route in the report contradicts the overlay. Must-fix.
- **Problem.** W5c computes a new route reason in plan.ts. One version names the regimes Sovereign IQ also assesses; the other says that the regimes applied here are not among them. The report never shows it. report.ts (the "Other LTM assessments" list) prints the offering's `purpose`: "An industry or regional requirement was recorded but is not assessed here: Sovereign IQ assesses sovereignty and regulatory exposure in the jurisdictions it covers."
- **Effect.** In WS25, WS27 and WS28 the client reads that the requirement "is not assessed here", in the same report that assesses DORA, NYDFS and SAMA. For WS28 it also implies that Sovereign IQ covers Saudi Arabia. The W5c test checks only `delivery.routes[].reason`, so CI did not catch this.
- **Evidence.** WS25, WS27 and WS28 client editions, "How LTM can help"; plan.ts lines 179–183; report.ts line 664.
- **Fix.**
  - Render `rt.reason` for REF.SOVEREIGN_IQ when an overlay applies.
  - Add a report-level test on the printed text.

### S5. The UK raise of REL-04 to 4 is not justified by SYSC 15A.5.3R. Must-fix.
- **What the clause asks.** SYSC 15A.5.3R and its PRA twin (Operational Resilience 5.1; Insurance – Operational Resilience 5.1) require firms "to test regularly their ability to remain within impact tolerances in severe but plausible disruption scenarios" (SS1/21 6.1). SS1/21 6.6 adds that scenario testing "may include paper-based assessments, simulations, or live-systems testing". It also says the frequency should be "proportionate".
- **Why it does not reach level 4.** REL-04 level 4 needs a live disaster-recovery test that is yearly and after major changes, with region-loss or cyber scenarios. The UK rule does not require that. The mapping itself is marked **partial**. Section 7 says a regime that only names a theme does not raise a target.
- **The DORA raise is sound.** Art. 11(6)(a) requires yearly testing and testing after substantive changes. For entities other than microenterprises, it also requires "scenarios of cyber-attacks and switchovers". That matches the level 4 anchor.
- **Evidence.** bfsi.json targets[1]; SS1/21 (March 2022) 6.1 and 6.6; controls.json REL-04.
- **Fix.**
  - Remove the UK_OPRES target.
  - Move the UK testing duty to BFSI-02 (see S16).
  - The FCA Handbook could not be read (Sources), so the SYSC 15A.5 wording stays with counsel.

### S6. T8 raises severity on duties that may not bind the client. Must-fix.
- **Conditional duties.** DORA Art. 26(1) binds only financial entities "identified in accordance with paragraph 8". In WS25, BFSI-03 rises from High to Critical "EU_DORA" through Art. 26, but the set-up never asks whether the entity was identified for TLPT.
- **Assumed regimes.** With supervisor "not known" in the US, NYDFS is applied **assumed**, yet it raises OPS-01 and BFSI-03 to Critical (scratch run). T6 makes the assumption visible; it should not also make a finding Critical.
- **Evidence.** evaluate.ts lines 769–782 (the raise ignores `basis` and mapping conditions); WS25 F-05.
- **Fix.**
  - Raise only for regimes with `basis: answered`.
  - Add an optional per-mapping `binding: false` with a `condition` text. Use it for DORA Art. 26 ("only if the competent authority has identified the entity for TLPT"), and in future for similar conditional clauses.
  - Show the condition in the compliance view.

### S7. The EBA guidelines are shown "in scope" with nothing to say they are not yet applicable. Should-fix.
- **Problem.** The client sees "EBA Guidelines on third-party risk management (non-ICT services) … selected by the set-up answers". The reason, "not yet applicable", is shown only for regimes with an empty `appliesWhen`.
- **Status at the source.** The EBA page reads "Status: Not yet applicable", "Final and awaiting translation", and "once applicable, will repeal the Guidelines on outsourcing arrangements". Until then the 2019 outsourcing guidelines are the instrument that applies to non-ICT outsourcing.
- **Registry conflict.** The registry gives EU_EBA_TPRM `status: in_force`, which contradicts CLM-SOV-293.
- **Fix.**
  - Set the registry status to pending, or not yet applicable.
  - Move the item into `notAssessed`: "EBA Guidelines on outsourcing arrangements (2019) for non-ICT outsourcing, to be replaced by the 2026 third-party risk guidelines once applicable; ICT and cloud fall under DORA".
  - Or keep it and always print the reason for non-binding regimes.

### S8. The UK is missing incident reporting, the binding notification rule, and the 2027 regime. Should-fix.
- **The 2027 regime.** PRA PS7/26 was published 18 Mar 2026: "The implementation date for final rules and policy materials … is 18 March 2027". It brings a new SS1/26 on incident reporting and an updated SS2/21. It also brings an annual register of material third-party arrangements, uploaded to FCA RegData. On initial incident reports, PS7/26 2.41 says "expect this to be within 24 hours of the firm determining an operational incident has met the threshold". The FCA's companion PS26/2 is aligned but could not be read.
- **No UK incident row.** The overlay has no UK mapping for BFSI-05 or SEC-10, and does not list this regime.
- **Binding rule behind SS2/21.** BFSI-04 cites only SS2/21, which is graded non-binding. SS2/21 5.14 says that PRA Rulebook Notifications 2.3(1)(e) "requires all PRA-regulated firms … to notify the PRA when 'entering, or significantly changing a material outsourcing arrangement'".
- **Fix.**
  - Add a registry date "PS7/26 and PS26/2 apply" (18 Mar 2027) and a not-assessed line until then.
  - After that date, map BFSI-05 and BFSI-01 to the new rules.
  - Add BFSI-04 → "PRA Rulebook, Notifications 2.3(1)(e) (SS2/21 5.14)" as a binding mapping with a new claim.
  - The UK SS2/21 record should cite the version in force (Nov 2024 until 18 Mar 2027).

### S9. Binding US incident notices are missing. Should-fix.
- **Bank rule.** Banking organisations must notify the OCC "no later than 36 hours after the banking organization determines that a notification incident has occurred" (12 CFR 53.3; the Fed and FDIC rules are parallel). 12 CFR 53.4 places a notice duty on bank service providers, which is relevant to cloud.
- **FTC rule.** Non-banks must notify the FTC "no later than 30 days after discovery" of a notification event involving at least 500 consumers (16 CFR 314.4(j)).
- **Regulation S-P.** The 2024 SEC amendments (incident response programme, customer notice) could not be read because sec.gov is not reachable: UNSOURCED. Reading SEC Release 34-100155 would settle the point.
- **Fix.**
  - Add BFSI-05 mappings: 12 CFR 53.3 (bank set-ups) and 16 CFR 314.4(j) (FTC set-ups), each with a new V claim from govinfo.
  - List Regulation S-P as not assessed.

### S10. The SEC cyber disclosure rules depend on the "SEC" supervisor answer, not on filer status. Should-fix.
- **Problem.** Form 8-K Item 1.05 binds registrants (CLM-SOV-126; the registry already uses `us_sec_registrant`). As built:
  - an SEC-supervised broker-dealer or adviser that is not listed gets it;
  - a listed bank supervised by the OCC does not.
- **Fix.** Add a BFSI set-up answer "SEC registrant (listed, or files Exchange Act reports)" and key US_SEC_CYBER to it. Relabel the supervisor option "SEC (broker-dealer, adviser or exchange)".

### S11. The DORA incident mapping cites the wrong instrument for classification and states the deadlines incompletely. Should-fix.
- **Classification.** Mapping 10 says "Classifying major ICT-related incidents … DORA Art. 19; Delegated Regulation (EU) 2025/301". Classification sits in Art. 18 and in Delegated Regulation (EU) 2024/1772.
- **Deadlines.** Regulation 2025/301 Art. 5 sets:
  - the initial notification within 4 hours of classification "and no later than 24 hours from the moment the financial entity has become aware";
  - the intermediate report within 72 hours "from the submission of the initial notification";
  - the final report no later than one month after the latest intermediate report.
- **Fix.**
  - Clause: "DORA Art. 18–19; Delegated Regulations (EU) 2024/1772 and 2025/301 Art. 5".
  - Helps text: "Classifying major ICT-related incidents and reporting them within 4 hours of classification and at most 24 hours from awareness, an intermediate report within 72 hours of the initial notification, and a final report within one month".
  - Add a claim for 2024/1772.

### S12. Several "full" fits overstate the clause. Should-fix.
All were checked against the text. Change these to **partial**, or narrow the clause reference:
- **BFSI-02 → SYSC 15A.2.1R, 2.5R, 4.1R, 5.1R.** The chapter also requires self-assessment and communications. The help text says "scenario testing", which is 15A.5.3R, not 5.1R.
- **REL-04 → 23 NYCRR 500.16(d).** 500.16(d)(1) tests the incident response plan "with all staff and management critical to the response". REL-04 covers disaster recovery only.
- **BFSI-05 → 500.17.** The section also holds the 15 April certification (500.17(b)) and the extortion payment notice (500.17(c)). Cite "500.17(a)", and add to the help text "at the covered entity, its affiliates, or a third-party service provider".
- **REL-04 → DORA Art. 11(6).** Cite 11(6)(a); 11(6)(b), crisis communication tests, is not covered.
- **REL-01 → SAMA BCM.** The framework requires the BIA "updated annually and when major changes occur"; REL-01 does not ask for a yearly BIA.
- **SEC-07 → RTS Art. 6–7.** Art. 7 key-lifecycle duties (backup, replacement of compromised keys) go beyond level 3.
- **REL-03 → DORA Art. 12(1)–(3).** Art. 12(3) is about restore targets, not the isolated copy.

### S13. The not-assessed list lacks items a BFSI client in these markets will expect. Should-fix.
- **Problem.** Coverage reads as complete when it is not. Add these lines, each with its reason:
  - **Data protection.** Data protection is assessed in Sovereign IQ, not in this overlay: GDPR and UK GDPR (Sovereign IQ covers both). Saudi PDPL, UAE Federal Decree-Law 45/2021 and Qatar Law 13/2016 are not covered by Sovereign IQ either. These three are UNSOURCED here; to settle them, read SDAIA, the UAE legislation portal and Al Meezan.
  - **ECB.** The ECB Guide on outsourcing cloud services, for significant institutions. UNSOURCED: bankingsupervision.europa.eu is not an allowed host.
  - **SAMA.** The SAMA IT Governance Framework (UNSOURCED), and SAMA's outsourcing rules for insurers and finance companies (the overlay's outsourcing rules are bank-only, per rule 1 scope).
  - **US.** The bank Information Security Guidelines (S1), the 36-hour notice rule (S9) and Regulation S-P.
  - **UK.** PS7/26 and PS26/2 (S8).
  - **DORA scope.** DORA Art. 2(3) exclusions, such as smaller insurers outside Solvency II and SME insurance intermediaries. Add "confirm the entity is within Art. 2(1) and not excluded by Art. 2(3)" to the DORA reason, and mark DORA "assumed" for entity type `other`.
- **UAE and Qatar.** These are handled correctly as not assessed, and the reason ("could not be read at the primary source") is honest. CBUAE and QCB were not retried, as instructed. One gap: PCI DSS (`market: all`) is not applied for a UAE- or Qatar-only client with card data, because `resolveOverlay` skips every regime when no assessed market is selected. Either apply PCI DSS or say so in the not-assessed text.

### S14. The Saudi approval gates and the sovereign pull-through were not built. Should-fix.
- **Problem.** Section 7 and W5a finding 3 make BFSI-04 a prerequisite of the actions that move material workloads. Nothing depends on BFSI-04: in WS28 it starts in quarter 2, after migration-related work. SAMA CSF 3.4.3 says "in principle only cloud services should be used that are located in Saudi Arabia", unless SAMA explicitly approves otherwise. The SEC-06 finding has no route to a sovereign landing zone or data residency remediation in the Kingdom, and the Sovereign IQ route now says Saudi Arabia is not covered.
- **Fix.**
  - Make BFSI-04 a dependency of REL-11, REL-10 and the landing-zone actions whenever a SAMA, PRA or EBA regime is in scope.
  - For SEC-06 with SA_SAMA_CSF, route to the Sovereign Cloud offering, with the outline "in-Kingdom cloud region or local sovereign provider, chosen against SAMA approval and NDMO rules". Name providers only as options, with alternatives.

### S15. Binding grades are inconsistent (B4). Should-fix (owner decision).
- **SAMA.** The red-team framework (graded non-binding) says "Each Member Organization … regulated by SAMA should be tested, as a minimum once every three (3) years". That is the same "should" register as the CSF, which is graded binding (for example CSF 3.4.3 "should obtain SAMA approval"). Grade them consistently, and ask counsel how SAMA enforces its frameworks.
- **UK.** SS2/21 is rightly guidance, but the rule it explains (Notifications 2.3(1)(e)) binds (S8).
- **PCI DSS.** Non-binding for T8 is right: it is not law. It is contractual through the card schemes, and the reason should say so.
- **Recommended default.** Grade by instrument. Add binding mappings to the rules behind guidance where they exist. Use the S6 per-mapping flag for conditional clauses.

### S16. BFSI-02 puts testing at level 4 while four regimes require testing. Should-fix.
- **Problem.** DORA Art. 24(6) ("at least yearly … all ICT systems and applications supporting critical or important functions"), SYSC 15A.5.3R and PRA Operational Resilience 5.1, and SAMA BCM ("at least once a year") all require testing. BFSI-02's target is 3, which needs no test, and the validator forbids raising overlay-control targets.
- **Fix.** Either allow overlay-control targets (target 4 under EU_DORA, UK_OPRES and SA_SAMA_BCM), or move "tested against severe but plausible scenarios at least yearly" into level 3. This replaces the UK REL-04 raise (S5).

### S17. Claims that can be raised, and "V" claims that were not read at source. Minor.
- **CLM-SOV-041 (DORA Art. 30): raise to V with one correction.** Read at EUR-Lex on 25 Dec 2026:
  - 30(2)(b) locations and advance notice of changes;
  - 30(2)(c) data protection;
  - 30(2)(d) "access, recovery and return" of data;
  - 30(2)(h) termination rights;
  - 30(3)(e)(i) "unrestricted rights of access, inspection and audit";
  - 30(3)(f) exit strategies with a mandatory transition period.

  The claim puts audit rights in the general list. They are in **30(3)**, for critical or important functions only. Reword the claim: "…data location, data protection, access to and return of data, and termination rights for all ICT contracts (30(2)); for critical or important functions also full service levels, provider contingency plans, TLPT participation, unrestricted access, inspection and audit rights, and exit strategies with a transition period (30(3))".
- **Also raise to V, each read on 25 Dec 2026:**
  - CLM-SOV-040, DORA Art. 29(1)–(2);
  - CLM-SOV-034, DORA Art. 2(1); add the Art. 2(3) exclusions;
  - CLM-SOV-089, PRA SS2/21 (Nov 2024), citing 4.15–4.16 for the register, 5.2–5.9 for materiality, 5.14 for notification, chapter 8 for access and audit, and chapter 10 for exit;
  - CLM-SOV-121 and CLM-SOV-122, from the DFS text of 500.17(a)(1) and 500.15(a)–(b);
  - CLM-SOV-118, from the govinfo 2025 CFR edition of 314.4(c)(3) and (j).
- **"V" claims whose notes say they were checked through search results.** CLM-SOV-033, 036–039, 085, 086, 088 and 126 do not meet the legend "verified against the official text". I re-read 036 (2025/301 Art. 5), 037 (Art. 26(1)), 038 (Art. 28(3)) and 039 (Art. 28(8)) at EUR-Lex today. The UK and SEC claims need a primary read once the hosts are reachable.

### S18. Wording. Minor.
- **The assumed notice blames the wrong answer.** It reads "applied because the entity type or supervisor was not given: PCI DSS v4.0.1", but PCI is assumed because card data was not answered. Use "{answer} was not given" per regime.
- **Grammar.** "because the card data in the cloud not known" should read "because card data in the cloud is not known".
- **The GCC notice.** It says "For these markets" when it names one market.
- **SAMA notice periods.** The text says "15 or 30 business days". The rule reads "at least 15 business days for domestic banks and 30 days for foreign".
- **NYDFS 500.15.** Add "over external networks", and note the CISO-approved compensating controls.
- **"DORA delivery measures (change failure rate, time to restore)".** This appears in the execution appendix of a DORA (EU 2022/2554) report. Write "DevOps (DORA research) delivery measures" to avoid the clash.

### S19. PCI DSS requirement mappings rest on a version-only claim. Minor.
CLM-SOV-299 supports "v4.0.1 is current", which I confirmed: the PCI SSC library features PCI DSS v4.0.1 on 25 Dec 2026, with no later version listed. It does not support the requirement subjects (1, 3–4, 6, 11, 7–8, 10). Add a claim for the twelve requirement titles from the standard. They are cited by number only (T5), so no licensed text is reproduced.

### S20. The NYDFS source text is the DFS convenience version. Minor.
The DFS consolidated document says "this is not an official version of the Second Amendment". All transitional dates in 500.22 have passed (the last on 1 Nov 2025), so every row is in force today. Counsel should confirm the text against the official NYCRR.

### S21. `appliesWhen` is broader than scope in two places. Minor.
- **UK.** UK_OPRES fires for any `fca` firm. SYSC 15A.1 covers named firm types only (CLM-SOV-086). The reason text says "in SYSC 15A scope"; for an FCA-solo firm, mark the regime assumed unless the firm confirms it is in scope.
- **Microenterprises.** DORA Art. 11(6) scenario testing and Art. 26 TLPT exclude microenterprises. Note this in the target reason.

### S22. Points that are fine, with notes. Minor.
- **B5, B6 and B7: agree.** B7 is supported by DORA Art. 1(2) ("this Regulation shall be considered a sector-specific Union legal act for the purposes of Article 4 of [NIS2]") and recital 16 ("lex specialis"). Cite both in the not-assessed reason.
- **B8: agree.** The CTP regime binds designated providers, so it is correct to list it and not apply it.
- **C1: agree.** S17 lifts most S and P claims; counsel's list B covers the rest.
- **C2 and C3: agree.**
- **REL-10 raise to 4: justified.** DORA Art. 28(8) says exit plans "shall be sufficiently tested and reviewed periodically". The level 4 anchor also includes board reporting of concentration, which Art. 28(8) does not require. Acceptable, because level 4 is the first anchor with tested exit plans.
- **No other catalogue target should rise.** NYDFS 500.12 MFA is met at SEC-02 level 2. The 6-monthly reviews in RTS Art. 21 fit SEC-03 level 3 "regular reviews"; S2 adds the mapping.

## Decisions for the owner

| # | Decision | Options | Recommended default |
|---|---|---|---|
| D1 | T8 for assumed regimes and conditional clauses (S6) | Raise as now / raise only when answered and unconditional | Raise only when answered and unconditional; tag the rest |
| D2 | Targets on overlay controls (S16) | Allow per-regime targets / move testing to level 3 | Allow targets, so BFSI-02 can be 4 where testing is required, and keep anchors stable |
| D3 | Binding grade (S15) | By instrument / by the language of the text | By instrument, with binding mappings to the rules behind guidance and a per-mapping flag for conditions |
| D4 | UK reporting regime from 18 Mar 2027 (S8) | Not-assessed line now and mappings after / mappings now marked "applies from" | A not-assessed line now, then mappings in the first release after 18 Mar 2027 |
| D5 | Hosts for the remaining reads | Allow fca.org.uk, prarulebook.co.uk, sec.gov and bankingsupervision.europa.eu / leave as not verified | Allow them (one approval), so S8, S9, S13 and S17 can be closed at the primary source |

## Counsel's list

Every client-visible regulatory statement, and every mapping whose claim is not V or COUNSEL, grouped so counsel can work through it. "As built" means at 2d50ac8. Items flagged in findings S1 to S22 should be fixed first, so that counsel reviews the corrected text.

**A. Notices and framing text (both editions)**
1. engine-rules.json: `verdict`, `coverage` (S3), `coverageOverlay`, `overlays` (S3), `overlaysPartial`, `gccNotCovered` (S18).
2. bfsi.json `notices`:
   - `applied`, including "raises targets where a cited clause requires more";
   - `assumed` (S18);
   - `notAssessed` ("Take local advice for these");
   - `draft`.
3. report.ts compliance-view intro: "A control that helps meet a clause does not by itself meet it, and a level at or above target is not a finding of compliance … targets rise only where a cited binding clause asks for more."
4. report.ts brief intro and the line "{n} regimes are in scope in all".
5. Regime lines in "Regimes in scope". These include "applies to the sector in this market" followed by the DORA reason (S13) and the GLBA reason (S1), the label "guidance or industry standard", and every `reason` string in bfsi.json regimes.
6. "Raised targets: … (DORA Art. 11(6)); … (DORA Art. 28(8))", plus the UK line, which S5 removes.
7. Routes: the Sovereign IQ route text (S4, both variants in plan.ts) and the offering `purpose` it currently prints. Also the SOW note "it does not yet cover Saudi Arabia, the United Arab Emirates, Qatar…", which is now out of date for Saudi Arabia (report.ts line 909).
8. Every `notAssessed` `what` and `reason`, including the NIS2 lex specialis reason (B7) and the CTP reason (B8).
9. The overlay controls BFSI-01 to 05: `title`, `statement` and `whyItMatters`. Each makes a supervisory assertion, for example "Financial supervisors ask for the register first" and "Reporting deadlines run from hours". Delivery `action` and `gap` text as well.
10. The "Regulatory reference" column in the findings appendix and the backlog CSV. It prints clause references only; confirm that this needs no qualifier.

**B. Mappings whose claim is not V (as built)**

| Mapping (control → clause) | Claim (status) | Note |
|---|---|---|
| REL-10 → DORA Art. 28(8), Art. 29 | CLM-SOV-040 (S) | Read at source; raise (S17) |
| OPS-02 → DORA Art. 30(2)–(3) | CLM-SOV-041 (S) | Read at source; reword, then raise (S17) |
| BFSI-01 → PRA SS2/21, register | CLM-SOV-089 (P) | Cite 4.15–4.16 |
| BFSI-04 → PRA SS2/21, materiality | CLM-SOV-089 (P) | Cite 5.2–5.9, 5.14; add Notifications 2.3(1)(e) (S8) |
| REL-10 → PRA SS2/21, exit | CLM-SOV-089 (P) | Cite chapter 10 |
| OPS-02 → PRA SS2/21, contracts | CLM-SOV-089 (P) | Cite chapters 6 and 8 |
| SEC-07 → 23 NYCRR 500.15 | CLM-SOV-122 (S) | Read in the DFS text; raise (S17, S20) |
| BFSI-05 → 23 NYCRR 500.17 | CLM-SOV-121 (S) | Read; narrow to 500.17(a) (S12) |
| SEC-10 → 23 NYCRR 500.17 | CLM-SOV-121 (S) | As above |
| SEC-07 → 16 CFR 314.4(c)(3) | CLM-SOV-118 (S) | Read; applicability wrong for banks (S1) |
| Regime EU_DORA | CLM-SOV-034 (S) | Read Art. 2; add Art. 2(3) |
| Regime US_GLBA | CLM-SOV-117 (P) | S1 |
| Regime US_NYDFS_500 | CLM-SOV-120 (S) | Scope (500.1) not re-read |

**C. Mappings on "V" claims whose notes say they were checked through search results (S17)**
- BFSI-01 → DORA Art. 28(3) (CLM-SOV-038)
- BFSI-03 → DORA Art. 26 (CLM-SOV-037)
- BFSI-05 and SEC-10 → DORA Art. 19 (CLM-SOV-036)
- REL-10 → Art. 28(8) (CLM-SOV-039)

  I re-read all four at EUR-Lex today.
- Regime claims CLM-SOV-033, 085, 086 and 088.
- BFSI-05 → Form 8-K Item 1.05 (CLM-SOV-126).

  The UK and SEC claims are not re-read, because the FCA Handbook and sec.gov were not reachable.

**D. Mappings counsel should still read, though V**
- All SAMA and NCA rows. They are paraphrased from English texts. Under T9 the Arabic text may be authoritative.
- The PCI DSS rows, where the claim covers the version only (S19).
- The UK SYSC 15A rows: the Handbook was not readable here, and CLM-RES-055/056/061/062 were read on 28 Oct 2026.
- BFSI-05 → SAMA CSF 3.3.15 ("immediately"). Ask whether SAMA has since set a timed reporting rule; I found none on the rulebook page.

**E. Applicability and binding judgements**
- Each regime's `binding` flag and `appliesWhen` (S1, S6, S10, S15, S21).
- B5 and B6 (assumption rules).
- B7 (NIS2 not applied).
- B8 (CTP not applied).
- The two DORA raised targets, and the dropped UK raise (S5).
- The legal status of SAMA frameworks written in "should" language.

**F. Disclaimer.** The "not a compliance verdict … not … legal advice" notice appears in the coverage callout of both editions. Counsel should confirm it is sufficient for the six markets. For the UAE and Qatar the report gives no regulatory content beyond "take local advice"; confirm that this is the intended position.

## Sources (read 25 Dec 2026 unless stated)

**Read at the primary source**
- Regulation (EU) 2022/2554 (DORA), EUR-Lex HTML: https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32022R2554. Articles read: 1(2), 2(1)–(3), 11(4)–(6), 18, 19, 26(1), 28(3), 28(8), 29, 30, and recital 16.
- Delegated Regulation (EU) 2024/1774, Arts 12 and 21: https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R1774 and https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj/eng
- Delegated Regulation (EU) 2025/301, Art. 5: https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32025R0301
- Delegated Regulation (EU) 2024/1772 (classification; title and scope): https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R1772
- EBA, Guidelines on third-party risk management (status page): https://www.eba.europa.eu/activities/single-rulebook/regulatory-activities/internal-governance/guidelines-third-party-risk-management
- PRA SS2/21 (November 2024 update): https://www.bankofengland.co.uk/-/media/boe/files/prudential-regulation/supervisory-statement/2024/ss221-november-2024-update.pdf
- PRA SS1/21 (March 2022): https://www.bankofengland.co.uk/-/media/boe/files/prudential-regulation/supervisory-statement/2021/ss121-march-22.pdf
- PRA PS7/26 (published 18 Mar 2026): https://www.bankofengland.co.uk/prudential-regulation/publication/2026/march/operational-incident-and-third-party-reporting-policy-statement. A web search was used only to find this URL; the content was read at the Bank of England.
- NYDFS, 23 NYCRR Part 500 as amended (DFS text, marked unofficial), 500.15–500.17 and 500.22: https://www.dfs.ny.gov/cybersecurity/23-NYCRR-Part-500
- 16 CFR 314.1 and 314.4 (2025 CFR edition): https://www.govinfo.gov/content/pkg/CFR-2025-title16-vol1/xml/CFR-2025-title16-vol1-sec314-1.xml and …-sec314-4.xml
- 12 CFR Part 30 App. B (2025 edition): https://www.govinfo.gov/content/pkg/CFR-2025-title12-vol1/xml/CFR-2025-title12-vol1-part30-appB.xml
- 12 CFR Part 53 (2025 edition): https://www.govinfo.gov/content/pkg/CFR-2025-title12-vol1/xml/CFR-2025-title12-vol1-part53.xml
- SAMA Rules on Outsourcing: https://rulebook.sama.gov.sa/en/entiresection/6269
- SAMA Cyber Security Framework: https://rulebook.sama.gov.sa/en/cyber-security-framework-2
- SAMA BCM Framework: https://rulebook.sama.gov.sa/en/entiresection/3709
- SAMA Ethical Red Teaming Framework: https://rulebook.sama.gov.sa/en/entiresection/2898
- PCI SSC document library: https://www.pcisecuritystandards.org/document_library/

**Not verified (not replaced by summaries)**
- FCA Handbook (SYSC 15A, SYSC 8): https://www.handbook.fca.org.uk/handbook/SYSC/15A/5.html returns a script shell with no rule text.
- FCA PS26/2 (fca.org.uk), the PRA Rulebook (prarulebook.co.uk), sec.gov (Form 8-K, Regulation S-P) and bankingsupervision.europa.eu (ECB cloud guide): hosts not allowed in this environment (proxy 403).
- eCFR: API returned 406.
- govinfo 17 CFR 248.30: not found.
- CBUAE, QCB, NCSA, CST and SDAIA: not attempted (CBUAE and QCB blocked in W5a; instructed not to retry).

**UNSOURCED (what would settle it)**
- Regulation S-P amendments: SEC Release 34-100155.
- ECB Guide on outsourcing cloud services: the ECB Banking Supervision site.
- SAMA IT Governance Framework: the SAMA rulebook.
- Saudi PDPL, UAE Federal Decree-Law 45/2021 and Qatar Law 13/2016: SDAIA, the UAE legislation portal and Al Meezan.
- PCI DSS v4.0.1 requirement titles: the standard, from the PCI SSC library.
- Whether SAMA has issued a timed incident-reporting rule since CSF 3.3.15: the SAMA rulebook.
