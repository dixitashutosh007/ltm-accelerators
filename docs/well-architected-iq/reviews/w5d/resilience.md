# W5d review: Resilience practice lead

Reviewed 25 Dec 2026 at commit 2d50ac8 (branch `claude/focused-carson-kg0jm5`). This is advice to the product owner, not a sign-off. Counsel's review of the regulatory text (T10) is separate and still required.

## Scope and inputs

**Scope**
- Overlay controls BFSI-01, BFSI-02 and BFSI-04: control text, anchors 0–4, question and options, delivery record and playbook entry.
- Every REL-xx mapping and target in the overlay, plus the BFSI-01, 02 and 04 mappings, under DORA, UK operational resilience, PRA SS2/21, SAMA BCM, SAMA outsourcing, NYDFS 500.16 and the US interagency guidance.
- The T8/B4 severity raise, the Resilience IQ route, and agreement with Resilience IQ.

**Inputs**
- `docs/well-architected-iq/W5-DESIGN.md` (T1–T12, sections 12–14)
- `overlays/bfsi.json` (0.1.0, draft)
- `catalogue/controls.json` (REL anchors) and `catalogue/delivery.json`
- `playbook/well-architected-iq.json` (PB.WAF.BFSI-0n, REL-04 and REL-10 entries)
- `offerings/well-architected-iq.json`
- `plan.ts` (`RESILIENCE_CONTROLS`, routes), `evaluate.ts` (T8, lines 769–782) and `engine-rules.json`
- `resilience-iq/registry/obligations.json`
- claims CLM-RES-039 to 065, 090 and 091, CLM-SOV-038 to 040, 085, 086, 088, 089, 277, 282 and 288

**Run.** I ran `evaluateWellArchitectedIq` on WS25 to WS29, then `wellArchitectedIqReport` and `reportText` for WS26 (consultant edition) and WS25 (client edition). The script is at `/tmp/claude-0/s/997277037040/scratchpad/w5d.ts`. Resilience-relevant results:

| Scenario | Finding | Level → target | Severity | Note |
|---|---|---|---|---|
| WS25 EU bank | REL-04 | 2 → 4 | Critical | DORA Art. 11(6) raise |
| WS25 | REL-10 | 2 → 4 | High | DORA Art. 28(8) raise |
| WS25 | BFSI-01 | 0 → 3 | Critical | raised from High by T8 (EU_DORA) |
| WS25 | BFSI-03 | 1 → 3 | Critical | raised by T8 on DORA Art. 26 |
| WS25 | BFSI-04 | 2 → 3 | Medium | **no regulatory reference** |
| WS26 UK insurer | REL-04 | 2 → 4 | Critical | SYSC 15A.5.3R raise |
| WS26 | BFSI-02 | 2 → 3 | Medium | UK mapping marked "full" |
| WS28 Saudi bank | BFSI-02 | 1 → 3 | Critical | raised from High by T8 (SAMA BCM) |

In every scenario the Resilience IQ route lists REL controls only, never BFSI-02.

## Verdict

**Changes needed.** The three controls are the right objects for a BFSI overlay, and the DORA-based raises for REL-04 and REL-10 are justified. Four things need fixing before counsel sees the text:

1. **BFSI-02's target (level 3) leaves out the scenario testing** that UK rules have required since 2022. The UK mapping still calls the fit "full".
2. **REL-04 is raised to level 4 on an FCA rule that the PRA's own guidance says can be met proportionately**, including by paper-based tests. The same clause also drives BFSI-02, so one requirement produces two findings.
3. **BFSI-04 (supervisor notification) has no DORA mapping**, although DORA Art. 28(3) requires timely notice. The UK mapping also misses the binding PRA Notifications rule.
4. **The routes misdirect the client.** The report tells a client whose overlay was applied that the requirement "was recorded but is not assessed here". DORA and UK operational resilience depth is routed to Sovereign IQ, although Resilience IQ owns those obligations.

The T8 raise is sound in principle. It is computed per regime, though, not per clause.

**Answer to question 2.** REL-01, REL-03 and REL-11 should not rise:
- **REL-01:** level 3 already gives business-agreed RTO and RPO by criticality, which is what DORA Art. 12(6), SS1/21 3.14 and SAMA BCM 2.4 ask for.
- **REL-03:** level 3 already gives an isolated, retention-locked and restore-tested copy, which matches DORA Art. 12(1)–(3), NYDFS 500.16(e) and SAMA BCM 2.6.5–2.6.6.
- **REL-11:** level 3 already gives data, keys and capacity in the recovery location, which matches DORA Art. 12(4) and SAMA BCM 2.6.3.
- **None of the three regimes asks for the level 4 anchors:** clean-restore drills after compromise, automated consistency checks, or funding linkage.

What is missing is mappings, not higher targets (R7).

## Findings

Severity: **must-fix** means the overlay states or scores something the clause does not support, or misdirects the client. **Should-fix** means it is inaccurate, incomplete or inconsistent with Resilience IQ. **Minor** covers polish.

### R1. BFSI-02 level 3 omits the testing the UK rules require (must-fix)

**Evidence**
- The anchors put scenario testing only at level 4, but the target is 3. A UK firm at level 3 therefore shows "at target" without ever having tested.
- SS1/21 6.1: "The Operational Resilience Parts require firms to test regularly their ability to remain within impact tolerances in severe but plausible disruption scenarios". Footnote 22 cites Operational Resilience 5.1 and Insurance – Operational Resilience 5.1.
- SS1/21 4.14 and 4.16: firms must be able to remain within tolerance no later than 31 March 2025, and maintain that ability continuously after it.
- Mapping 15 marks the UK fit "full" for "identifying …, setting impact tolerances, mapping resources and scenario testing".
- The playbook verification for BFSI-02 asks for "a scenario test in the last 12 months", which is the level 4 standard.
- Resilience IQ treats UK_OPRES.SCENARIO_TESTING and UK_OPRES.WITHIN_TOLERANCE as rules that apply now.

**Fix.** Rewrite the anchors. Overlay controls are outside pillar scores (B1), so scores do not move.

| Level | Anchor |
|---|---|
| 2 | "Each has an impact tolerance (or maximum acceptable outage) with a time-based metric, approved by the board, and is mapped to its applications" |
| 3 | "Plus mapped to the cloud accounts, regions, providers and shared services it depends on, with resource recovery objectives set within the tolerance, and scenario-tested (paper-based, simulation or live) against severe but plausible disruptions, with remediation planned where a service cannot stay within tolerance" |
| 4 | "Plus live or simulation tests at least yearly and after material change, including loss of a cloud region or provider, with results and the self-assessment reviewed by the board" |

Mark mapping 15 as `partial`: it does not cover the self-assessment (SS1/21 ch. 8) or communications (4.7).

### R2. REL-04 target 4 under SYSC 15A.5.3R is not supported, and it double counts with BFSI-02 (must-fix)

**Evidence**
- REL-04 level 4 is "Tested yearly and after major changes, including the scenarios the strategy covers (such as region loss or a destructive cyber attack); gaps fixed and retested".
- SS1/21 6.6: "the type of scenario testing … may include paper-based assessments, simulations, or live-systems testing". Frequency is "proportionate to the potential impact".
- SS1/21 6.1: the testing is of the *important business service* staying within tolerance, which is BFSI-02's subject, not a workload DR test.
- SYSC 15A.5.3R could not be read (FCA Handbook, JS-only).
- WS26: REL-04 at level 2 becomes Critical on this clause, while BFSI-02, the control that actually carries the clause, is Medium.

**Fix**
- Delete the UK_OPRES target on REL-04. Keep mapping 17 as partial.
- Rely on R1 so that BFSI-02 carries the UK testing obligation.
- Keep the DORA Art. 11(6) raise. Its reason matches level 4: yearly tests, tests after substantive change, and cyber-attack and switchover scenarios (CLM-RES-040).

### R3. BFSI-04 misses DORA Art. 28(3) and the binding PRA notification rule (must-fix)

**Evidence**
- **DORA:** the EBA's final Q&A 2025_7309 states that "financial entities shall inform the competent authority in a timely manner regarding any planned ICT third party contractual arrangements supporting critical or important functions or if a function … becomes critical or important, as per Article 28(3), fifth subparagraph". The overlay has no BFSI-04 mapping under EU_DORA, so WS25 shows BFSI-04 with no reference.
- **UK:** SS2/21 5.14: "Notifications 2.3(1)(e) requires all PRA-regulated firms … to notify the PRA when 'entering, or significantly changing a material outsourcing arrangement'. The PRA expects these notifications to be made before entering into the outsourcing arrangement."
- Mapping 19 paraphrases this as "Assessing materiality". It also sits under UK_PRA_SS2_21, which is marked non-binding, so T8 can never raise it.

**Fix**
- Add an EU_DORA mapping: "DORA Art. 28(3), fifth subparagraph", helps "Informing the competent authority in a timely manner of planned arrangements for ICT services supporting critical or important functions", fit `partial`. DORA asks for notice, not approval, and uses "critical or important" rather than "material".
- Re-word mapping 19: "Notifying the PRA before entering or significantly changing a material outsourcing arrangement (Notifications 2.3(1)(e); Insurance – Notification 2.3(1)(e))".
- Let a mapping carry `binding: true` where it cites a Rulebook rule inside a guidance regime (see R8).
- Change the level 2–3 anchors from "before go-live" to "before the arrangement is entered or the workload goes live, as the supervisor requires". DORA's test is timeliness; the PRA expects notice before entering.

### R4. The routes misdirect: wrong owner, a false notice, and BFSI-02 is missing (must-fix)

**Evidence**
- **Wrong owner.** Resilience IQ owns DORA Art. 11(5), 11(6), 12, 24(6) and 28(8), and the UK_OPRES IBS, tolerance, mapping and testing obligations (`ownedBy: resilience_iq` in `obligations.json`). Yet the Sovereign IQ route says Sovereign IQ assesses "Digital Operational Resilience Act" (WS25) and "UK operational resilience (PRA SS1/21 …)" (WS26) "in depth".
- **False notice.** The report ignores `route.reason` and prints the static offering purpose. The WS25 client edition and the WS26 consultant edition both print "Sovereign IQ: An industry or regional requirement was recorded but is not assessed here", although the overlay was applied (report.ts lines 656–667; offerings `REF.SOVEREIGN_IQ`). This contradicts W5-DESIGN section 14.
- **BFSI-02 missing.** `RESILIENCE_CONTROLS` (plan.ts line 84) omits BFSI-02, the control closest to Resilience IQ's UK_OPRES checks. In WS28 BFSI-02 is Critical and the route lists only REL-04.
- **SAMA not covered.** Resilience IQ has no SAMA BCM obligations, so routing a Saudi bank there must not imply SAMA depth.

**Fix**
- Add BFSI-02 to the Resilience IQ route.
- Give the route the resilience regimes Resilience IQ assesses: "Resilience IQ assesses in depth: DORA Art. 11, 12, 24 and 28(8); UK operational resilience; NYDFS 500.16". For SAMA BCM, say it is not among them.
- Have the Sovereign IQ route name the third-party, data and incident clauses only.
- Render `route.reason` (or an overlay-aware purpose) in the report.

### R5. The REL-10 target of 4 is justified, but level 4 bundles board reporting and "tested" is undefined (should-fix)

**Evidence**
- DORA Art. 28(8): exit plans "sufficiently tested and reviewed periodically" (CLM-RES-052, V).
- The ESAs' final report on the RTS for the policy on ICT services supporting critical or important functions (JC 2023 84), draft Art. 10, requires "periodic review and testing". The feedback table says "The form of test of such plans is not specified. A wide range of test methods is possible" and "Table-top, desk-top or other exercises may be a part of exit plan testing".
- SS2/21 10.1 and 10.10 expect stressed-exit plans "documented and tested as far as possible".
- Problems in the overlay:
  - Level 4 also needs "concentration reported to the board", which Art. 28(8) does not ask for.
  - PB.WAF.REL-10 verifies only "an exit plan reviewed in the last 12 months", which is below the raised target.
  - Resilience IQ's EXIT-01 scores "Tabletop walkthrough only" as *partly*. The anchors here are silent, so the two accelerators can disagree on the same client.

**Fix**
- Level 4: "Exit plans for critical services tested (at least a walkthrough; a partial migration or substitution rehearsal for the most critical), and concentration reported to the board". The raise reason should cite only the testing element.
- Add "and tested in the last 12 months" to the REL-10 verification when the target is 4.
- Owner decision D1 below.

### R6. Several fits are over-stated as "full" (should-fix)

Each of these mappings should be marked partial:

| Mapping | Why partial |
|---|---|
| REL-01 – DORA 11(5), 12(6) | The DORA BIA covers severe-disruption scenarios, third-party dependencies and information assets (CLM-RES-039); REL-01 sets objectives only |
| REL-03 – DORA 12(1)–(3) | REL-03 isolates the *copy*; 12(3) requires restores onto segregated *systems* (CLM-RES-044) |
| REL-04 – DORA 11(6) | ICT business continuity plan testing is wider than a DR test: plans, people and third-party services (RTS 2024/1774 Art. 25, CLM-RES-053) |
| REL-04 – NYDFS 500.16(d) | (d)(1) tests the incident response and BCDR plans "with all staff and management critical to the response" (read at dfs.ny.gov) |
| REL-04 – SAMA BCM | 2.9.1 BCP simulation exercises and 2.9.2 "DR test combined with BCP", which "should cover the activation and involvement of the crisis management team" |
| REL-01 – SAMA BCM | 2.4.4 and 2.4.6: the BCM committee endorses the objectives, and the BIA is "updated annually and when major changes occur"; the REL-01 anchors carry neither |
| BFSI-02 – UK_OPRES | See R1 |

The "helps" texts are otherwise accurate, so keep them.

### R7. Resilience mappings are missing and the SAMA citations are too coarse (should-fix)

Add these mappings:
- **REL-11 – SA_SAMA_BCM 2.6.2–2.6.3:** an alternative data centre that does not share the main site's risks, "upon approval from SAMA", with "capacities … commensurate" with the main data centre. Fit partial.
- **REL-03 – SA_SAMA_BCM 2.6.5–2.6.6:** a backup and recovery process, with backups held offsite. Fit partial.
- **REL-03 – US_NYDFS_500 500.16(d)(2):** test at least yearly the ability to restore critical data and systems from backups. Fit full.
- **REL-11 – UK_OPRES SYSC 15A.2.9R; SS1/21 4.16:** remain within tolerance in a severe but plausible disruption. Fit partial. This matches Resilience IQ, which maps UK_OPRES.WITHIN_TOLERANCE to its DR strategy control.

Fix the citations:
- Replace the clause "SAMA BCM Framework" with section numbers (2.4, 2.6, 2.9.1–2.9.2), as principle 6 requires. CLM-SOV-288 already cites 2.4 and 2.9.
- Add SYSC 15A.5.3R and PRA Operational Resilience 5.1 to mapping 15.

### R8. T8 is right in principle but keyed to the regime, not the clause (should-fix)

**Why the rule is right.** High to Critical for a binding clause at level 1 or below is justified. These obligations already apply: DORA since 17 Jan 2025, UK impact tolerances since 31 Mar 2025, SAMA BCM since 2017. A barely started control is then a live supervisory exposure, and "now" is the right wave. In WS28, BFSI-02 at level 1 (no maximum acceptable outage) becoming Critical is defensible. Capping REL controls at level 1 are already Critical, so the raise mostly affects REL-10, BFSI-01, 02 and 04.

**Where the code goes wrong.** `evaluate.ts` line 776 takes `binding` from the regime:
- PRA SS1/21 3.14 ("might include … recovery time objectives") is an expectation, yet it counts as binding under UK_OPRES.
- DORA Art. 26 applies only to entities the authority identifies for TLPT. Resilience IQ makes it conditional on that identification, yet WS25 raises BFSI-03 on it.
- PRA Notifications 2.3(1)(e) is a binding rule but sits under a non-binding regime (R3).

**Fix**
- Add an optional `binding` field per mapping, defaulting to the regime's value.
- Do not raise on a mapping whose applicability depends on a fact the set-up does not ask (TLPT identification) until that fact is asked.

### R9. DORA proportionality is ignored, which contradicts Resilience IQ (should-fix)

**Evidence**
- Resilience IQ excludes Art. 16(1) simplified-framework entities from Art. 11–12, and microenterprises from the Art. 11(6) cyber and switchover scenarios, 12(4) and 24(6) (`obligations.json` EU_DORA notes).
- The overlay applies the REL-04 and REL-10 raises and every Art. 11–12 mapping to every EU entity type.

**Fix**
- Add a set-up option "DORA simplified framework (Art. 16) or microenterprise", reusing Resilience IQ's REG-02 flags `dora_art16_simplified` and `dora_microenterprise`. Skip the Art. 11–12 mappings and the REL-04 raise when it is set.
- Until then, add a not-assessed line saying so.

### R10. BFSI-02 wording is UK-centric (should-fix)

**Evidence**
- The anchors and question use "impact tolerance" and "important business services or critical functions".
- DORA's term is "critical or important functions" and DORA has no impact tolerance. SAMA BCM uses "critical activities" with a maximum acceptable outage (1.2, 2.4).
- An EU or Saudi respondent with MAOs, or RTOs per critical or important function, could answer level 1 and be raised to Critical (WS28).
- Board approval of IBS and tolerances is a rule (SS1/21 7.1), but the anchors do not mention it.

**Fix**
- Use "important business services (UK), critical or important functions (DORA) or critical activities (SAMA)" and "impact tolerance or maximum acceptable outage" in the question, the anchors and the delivery gap.
- Add board approval at level 2 (R1).

### R11. Delivery records and pull-through need correcting (should-fix)

**BFSI-02 dependency.** BFSI-02 `dependsOn: ["REL-01"]` is inverted. SS1/21 3.14 says the tolerance sets the resources' RTO and RPO, so tolerances must come first. As built, workload objectives are agreed before tolerances exist and then reworked.
- Fix: set `dependsOn: []` and keep the interim action.
- Owner role: "Head of operational resilience (or business continuity)". Effort L is realistic for a bank.

**BFSI-02 offering.** BFSI-02 goes to OFF.RES.IMPLEMENT ("Recovery capability build", implementation). Identifying services, setting tolerances and mapping are advisory work. No advisory resilience offering exists, so REL-01 and REL-04 fall to the "Workload architecture review".
- Fix: add an advisory offering "Operational resilience and DR assessment" (Resilience Engineering), covering service and tolerance definition, mapping, test design and a baseline DR test.
- Route BFSI-02 levels 0–2, REL-01 and the REL-04 baseline to it. Keep build and vault work (REL-03, REL-11, REL-12) on OFF.RES.IMPLEMENT.
- This repeats W4d D3: a transformation "Resilience engineering programme" for continuous testing.

**BFSI-04 dependency.** BFSI-04 is a dependency of nothing, although W5-DESIGN section 7 says it gates moves of material workloads. Standing up a recovery region or an alternative provider can itself need approval or notice. Examples: SAMA BCM 2.6.2(b) requires SAMA approval of the alternative data-centre location, and PRA Notifications 2.3(1)(e) covers significant changes.
- Fix: when the overlay applies, make REL-11 depend on BFSI-04, or give REL-11 an interim step: "confirm whether the recovery location needs supervisor approval or notice".

**BFSI-04 record.** Effort S is fair for writing the gate. The SAMA lead times of 15 or 30 business days belong in the risk text.
- Fix: set the owner role to "Head of third-party risk, with Compliance for the submission".

### R12. The UK reporting regime from 18 March 2027 is not mentioned (should-fix)

**Evidence**
- CLM-RES-065 (V) records FCA PS26/2 and PRA PS7/26: operational incident reporting and material third-party notification, applying from 18 March 2027.
- Resilience IQ lists this as UK_OPRES.REPORTING, applies later. The overlay is silent.
- The method's rule 6 requires obligations that apply later to be stated with their dates.

**Fix.** Add a UK not-assessed or "applies later" line naming the regime and the date, and link it to BFSI-04 and BFSI-05 for the next overlay version.

### R13. UK citations rely on the FCA only, which cannot be verified here (should-fix)

**Evidence**
- WS26 names only the PRA as supervisor, yet every UK_OPRES clause cited is an FCA SYSC 15A rule.
- SS1/21 cites the PRA's own rules: Operational Resilience Parts 2.1–2.6, 5.1 and 6.1, and the Insurance – Operational Resilience equivalents.
- The FCA Handbook cannot be read here (JS-only). The PRA Rulebook host is not allowed in this environment.

**Fix**
- Cite the PRA Part paragraphs from SS1/21's footnotes beside the SYSC numbers.
- Allow prarulebook.co.uk under T11 so counsel's pack has the rule text.

### R14. The BFSI-02 playbook entry has practices only (minor)

**Evidence.** It offers no technical options, though the platforms have them: AWS Resilience Hub and ARC Region switch, FIS, Azure Chaos Studio, Google Cloud Fault Injection Testing (Preview, CLM-RES-032) and OCI Full Stack DR. All are already claimed in W4d.

**Fix**
- Add them as options with their existing claims.
- Add an application-level note: mapping needs the CMDB and the business owners.

### R15. BFSI-02 and REL-01/04 count twice in the executive priorities (minor)

**Evidence.** B1 keeps BFSI-02 out of scores, but its finding and the REL-01 or REL-04 findings can both reach the top five decisions for the same gap.

**Fix**
- State the boundary in BFSI-02's `whyItMatters`: service level and tolerance here; workload objectives and DR tests in REL-01 and REL-04.
- Use `alsoCovers` or a report cross-reference so the brief shows one decision.

### R16. The UK register mapping may not apply to insurers (minor)

**Evidence.** SS2/21 4.16 frames the outsourcing register as an expectation for banks, citing the EBA Outsourcing GL. WS26 (an insurer) shows mapping 18 as "full".

**Fix.** The sovereignty lead should confirm the register expectation for insurers, or mark the fit partial.

### R17. REL-01 anchors have no yearly review (minor)

**Evidence**
- SAMA BCM 2.4.6, SS1/21 2.10 and MAS BCM 6.7 all expect a yearly review.
- REL-01 level 4 says "after major changes" only.

**Fix.** No raise. At the next catalogue version, consider adding "reviewed at least yearly" to level 3 (a scored change, so outside W5).

### R18. Out of domain: the TLPT raise (minor)

**Evidence.** BFSI-03's Critical raise in WS25 rests on DORA Art. 26 for an entity not known to be identified for TLPT.

**Fix.** Refer it to the cloud and security leads (see R8).

## Spot-checks against primary text (25 Dec 2026)

| # | Mapping or target | Primary text read | Result |
|---|---|---|---|
| 1 | BFSI-01 – DORA 28(3) register | EBA Q&A 2025_7309 (quotes Art. 28(3)) | Accurate |
| 2 | BFSI-04 – DORA 28(3) notice | EBA Q&A 2025_7309, fifth subparagraph | Missing (R3) |
| 3 | REL-10 – DORA 28(8), target 4 | ESAs JC 2023 84, draft RTS Art. 10 and feedback | Target justified; anchor needs work (R5) |
| 4 | REL-01 – SS1/21 3.14 | SS1/21 PDF | Accurate, partial right |
| 5 | REL-04 target – SYSC 15A.5.3R | SS1/21 6.1, 6.6 (FCA text not readable) | Not supported (R2) |
| 6 | BFSI-02 – UK_OPRES | SS1/21 4.14, 4.16, 6.1, 7.1 | Fit over-stated; level 3 short (R1) |
| 7 | BFSI-04 – SS2/21 materiality | SS2/21 5.14–5.15 | Misses the notification rule (R3) |
| 8 | REL-10 – SS2/21 exit | SS2/21 10.1, 10.10 | Accurate, partial right |
| 9 | BFSI-01 – SS2/21 register | SS2/21 4.16 | Bank-framed (R16) |
| 10 | REL-01 – SAMA BCM | SAMA BCM 2.4 | Partial, not full (R6) |
| 11 | REL-04 – SAMA BCM | SAMA BCM 2.9.1–2.9.2 | Partial, not full (R6) |
| 12 | BFSI-02 – SAMA BCM | SAMA BCM 1.2, 2.4 | Accurate as partial; terms (R10) |
| 13 | REL-04 – NYDFS 500.16(d) | Part 500 second amendment PDF | Partial, not full (R6) |
| 14 | REL-03 – NYDFS 500.16(e) | Part 500 second amendment PDF | Accurate |

DORA articles 11, 12 and 24 could not be re-read at EUR-Lex, which serves an AWS WAF challenge to automated reads. The checks of those clauses rely on the resilience lead's earlier verified claims CLM-RES-039 to 053 (V, read 28 Oct 2026).

## Decisions for the owner

| # | Decision | Options | Recommended default |
|---|---|---|---|
| D1 | What counts as a tested exit plan (REL-10 level 4)? | Tabletop counts / rehearsal required / tiered | Tiered: a walkthrough meets level 4 for most services, and the most critical need a partial rehearsal. Align Resilience IQ's EXIT-01 the same way |
| D2 | How to carry UK scenario testing | Move testing into BFSI-02 level 3 (R1) / raise BFSI-02's target to 4 | Move testing into level 3: the target stays 3 across the overlay, and level 4 stays for live, region-loss testing |
| D3 | New advisory offering | Add "Operational resilience and DR assessment" / reuse the workload architecture review | Add it (R11) |

## Sources

Read on 25 Dec 2026:
- PRA SS1/21 (March 2022 update): https://www.bankofengland.co.uk/-/media/boe/files/prudential-regulation/supervisory-statement/2021/ss121-march-22.pdf
- PRA SS2/21 (November 2024 update): https://www.bankofengland.co.uk/-/media/boe/files/prudential-regulation/supervisory-statement/2024/ss221-november-2024-update.pdf
- SAMA Business Continuity Management Framework: https://rulebook.sama.gov.sa/en/entiresection/3709
- 23 NYCRR Part 500, second amendment: https://www.dfs.ny.gov/system/files/documents/2023/12/rf23_nycrr_part_500_amend02_20231101.pdf
- EBA Q&A 2025_7309 (DORA Art. 28(3)): https://www.eba.europa.eu/single-rule-book-qa/qna/view/publicId/2025_7309
- EBA Interactive Single Rulebook, DORA Art. 28 (links only, no article text): https://www.eba.europa.eu/regulation-and-policy/single-rulebook/interactive-single-rulebook/17753
- ESAs JC 2023 84, final report on the draft RTS on the policy on ICT services supporting critical or important functions: https://www.eba.europa.eu/sites/default/files/2024-01/88355b09-d6e6-4d39-a3e6-c710549cc717/JC%202023%2084%20-%20Final%20report%20on%20draft%20RTS%20to%20specify%20the%20policy%20on%20ICT%20services%20supporting%20critical%20or%20important%20functions.pdf

**Not verified on 25 Dec 2026**
- EUR-Lex, DORA (https://eur-lex.europa.eu/eli/reg/2022/2554/oj): AWS WAF challenge; not bypassed.
- FCA Handbook, SYSC 15A: JS-only; not attempted.
- PRA Rulebook (prarulebook.co.uk): host not allowed in this environment.
- publications.europa.eu: host not allowed.
- **UNSOURCED:** whether DORA Art. 11(6) also requires testing of crisis communication plans. This would be settled by reading Art. 11(6) at EUR-Lex.
- **UNSOURCED:** whether SYSC 15A sets a minimum testing frequency. This would be settled by reading SYSC 15A.5 in the FCA Handbook.
