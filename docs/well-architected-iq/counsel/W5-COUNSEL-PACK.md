# Counsel pack: Well-Architected IQ BFSI overlay

Generated 2026-12-26 from commit 1b77633 by `npm run build:well-architected-iq-counsel-pack`. Overlay 0.1.0, status **draft**. Engine notice review: **pending**.

**Confidential: LTM internal and counsel only. Draft for legal review, not for clients.**

## How to use this pack

**What it is.** Well-Architected IQ reviews a client's cloud estate across AWS, Azure, Google Cloud and OCI. For banks, insurers and other financial firms, a regulatory overlay maps the controls we assess to the regulatory clauses they help meet, in the EU, the UK, the US and Saudi Arabia. The UAE and Qatar are recorded but not assessed. The overlay never says a client complies: it says a control *helps meet* a clause, and every edition carries a "not a compliance verdict, not legal advice" notice.

**Decision rules counsel is reviewing (owner decisions T1–T12 and X1–X16):**

- *Raised target.* Where a binding clause asks for more than our default target of level 3, the target rises (to 4).

- *Raised severity (T8, narrowed by X5).* A finding moves up one band (High can become Critical) only when the control is at level 1 or below and the mapped clause (a) belongs to a regime the client's set-up answers select, (b) binds without a condition we do not ask about, and (c) has a full fit or is marked as the control's core clause.

- *Assumed regime (T6).* When a set-up answer is missing, every regime that might apply is shown and marked "assumed". An assumed regime never raises severity.

- *Fit.* "Most of it" (full): the control's level-3 anchor addresses every element of the clause, within the cloud estate assessed. "Part of it" (partial): other measures are needed too.

- *Scores.* The overlay never changes a pillar score; its own five controls (BFSI-01 to 05) are kept out of pillar scores.

**What we ask.** For each item, reply with its id and one of: *Approve*, *Change* (with wording), or *Remove*. Section 1 holds the judgement calls; sections 2 to 7 hold the client-visible text; section 8 shows rendered client text; the annex lists every claim with its source.

**Claim status codes.** V: verified against the official text. P: primary source given, article not re-read. S: secondary source only. COUNSEL: reviewed by counsel.

**Release.** When counsel approves, the owner releases overlay 1.0.0 and sets the notice review to approved. Until then client editions are held as internal pilots.

## 1. Questions for counsel (judgement calls)

| Id | Topic | Question |
|---|---|---|
| Q1 | Severity rule | Is the X5 rule (section "How to use") a fair basis for calling a gap Critical? In particular: High can rise to Critical for a binding clause at level 1 or below (B4); partial fits raise only where marked core (see "Raises" in section 4). |
| Q2 | SAMA binding grade | SAMA's Cyber Security, BCM and Outsourcing frameworks are written in "should" language but are graded binding here; the Ethical Red Teaming Framework, in the same register, is graded guidance. How does SAMA enforce these frameworks, and are the grades right (S15)? |
| Q3 | Rule behind guidance | PRA Rulebook Notifications 2.3(1)(e) is mapped as binding although it sits under the PRA SS2/21 regime, which is graded guidance (M-row marked binding). Is that presentation acceptable? |
| Q4 | PCI DSS | PCI DSS is graded non-binding (an industry standard that binds through card-scheme contracts) and never raises severity. Agree? |
| Q5 | Scope assumptions | UK operational resilience is marked assumed for an FCA-only firm until it confirms SYSC 15A scope; DORA is marked assumed for entity type "other" (Art. 2(3) exclusions). Agree with both, and with the DORA reason text asking the client to confirm Art. 2 scope? |
| Q6 | DORA Art. 26 | TLPT is shown with the condition "only if the competent authority has identified the entity" and never raises severity. Should the set-up ask the identification question instead? |
| Q7 | DORA proportionality | For the simplified framework (Art. 16) the overlay drops the Art. 11–12 and RTS 2024/1774 mappings and the REL-04 target; for microenterprises it drops the Art. 12(4) mapping and REL-04 target. Is this the right reading of Art. 16 and the RTS's Title III? |
| Q8 | NIS2 and the CTP regime | NIS2 is not applied because DORA is lex specialis (Art. 1(2), recital 16). The UK critical third parties regime is not applied because it binds designated providers. Agree? |
| Q9 | US scope | The FTC Safeguards Rule is applied only to firms naming the FTC as supervisor; banks get the 36-hour notice rule (12 CFR 53.3 and equivalents) and the bank information security guidelines are listed as not assessed. SEC cyber disclosure applies only when the client says it is an SEC registrant. Agree? |
| Q10 | EBA guidelines | The 2026 EBA third-party risk guidelines are shown as "not yet applicable" for planning, with the 2019 outsourcing guidelines listed as not assessed. Is showing them helpful or misleading? |
| Q11 | UAE and Qatar | For the UAE and Qatar the product gives no regulatory content beyond "not assessed … take local advice", and PCI DSS is not applied for a client recorded only there. Is that the intended position? |
| Q12 | Language | SAMA and NCA rows are paraphrased from the English texts. Under T9 the Arabic text may be authoritative. Is an English-text caveat needed in client editions? |
| Q13 | SAMA CSF 3.3.15 | Incident notice is shown as "immediately" for medium and high incidents. Is there any later SAMA instruction setting a timed deadline? |
| Q14 | Disclaimer | Is the verdict notice (A1) sufficient for all six markets, and does the "Regulatory reference" column in the findings appendix and backlog CSV need its own qualifier? |
| Q15 | Wording style | Are "helps meet", "Most of it / Part of it" and "Closing this helps meet:" acceptable formulations? |

## 2. Notices and framing text

Shown in both editions unless stated. Text in braces is filled in at report time.

| Id | Key | Where shown | Text |
|---|---|---|---|
| A1 | verdict | Every edition, coverage callout | This assessment describes cloud posture against LTM's control catalogue. It is not a compliance verdict, a certification or legal advice. For regulatory exposure and data sovereignty in the jurisdictions it covers, see Sovereign IQ. |
| A2 | coverage | Coverage statement, when no overlay applies | Regulatory and industry requirements are assessed only where an overlay applies. In this review none applies, so none is assessed. Oman, Bahrain and Kuwait are not covered by this module. |
| A3 | coverageOverlay | Coverage statement, when an overlay applies | Regulatory and industry requirements are assessed only where an overlay is applied, and only for the regimes and markets the coverage statement names; elsewhere they are not assessed. Oman, Bahrain and Kuwait are not covered by this module. |
| A4 | overlays | Industry or market recorded, nothing applied | Recorded but not applied ({overlays}): no overlay requirement is applied for these, so scores, targets and findings here do not depend on them. |
| A5 | overlaysPartial | Some recorded items not applied | Recorded but not applied ({overlays}): no overlay requirement is applied for these. |
| A6 | gccNotCovered | GCC markets Sovereign IQ does not cover | Sovereign IQ does not yet cover {markets}. Take local legal advice for {these}. |
| A7 | overlay.applied | BFSI overlay | The banking, financial services and insurance overlay is applied for {markets}. It raises targets where a cited clause requires more, marks findings with the clauses they relate to, and adds {controls} controls. Scores are not changed. A control that helps meet a clause does not by itself meet it. |
| A8 | overlay.assumed | BFSI overlay | Some regimes are applied and marked assumed because a set-up answer was not given or does not settle scope: {regimes}. Confirm the answers to narrow the list. An assumed regime never raises severity. |
| A9 | overlay.notAssessed | BFSI overlay | Not assessed in this edition: {items}. Take local advice for these. |
| A10 | overlay.draft | BFSI overlay | The banking, financial services and insurance overlay is a draft awaiting review of its regulatory text; client editions are internal pilots until it is released. |
| A11 | report.complianceIntro | Compliance view intro (report) | The banking, financial services and insurance overlay maps the controls asked in this review to the clauses they help meet. A control that helps meet a clause does not by itself meet it, and a level at or above target is not a finding of compliance. Scores are not changed by the overlay; targets rise only where a cited binding clause asks for more. The overlay's own controls are planned like any other but kept out of the pillar scores, so scores stay comparable across industries. |
| A12 | report.fitLegend | Under every clause table | How much of the clause the control addresses: "Most of it" means the control's level-3 anchor addresses every element of the clause, within the cloud estate assessed; "Part of it" means other measures are needed too. Level against target is the lowest known level across the clouds, "(all clouds)" when they are level; a control answered once for the estate has no suffix. |
| A13 | report.unscored | Pillar tables, priority list, page | Regulatory overlay control, not in the pillar score |
| A14 | report.findingLabel | Page, under a finding | Closing this helps meet: {clauses} (severity raised: binding clause) |
| A15 | report.methodology | Methodology | A regulatory overlay raises targets and, for a binding clause the set-up answers select, severity; its own controls are planned like any other but kept out of the pillar scores, so scores stay comparable across industries. |

## 3. Regimes

One row per regime the overlay can apply. "Applies when" uses the set-up answers; a missing answer applies the regime as assumed.

| Id | Regime | Market | Grade | Applies when | Reason shown | Citation | Claims |
|---|---|---|---|---|---|---|---|
| R-EU_DORA | Digital Operational Resilience Act | European Union | binding | every firm in the sector in this market; assumed when the entity type 'other' may fall outside DORA Art. 2 | DORA applies to EU financial entities, including banks, insurers, investment firms, payment and e-money institutions and market infrastructures. Confirm the entity is within Art. 2(1) and not excluded by Art. 2(3), such as smaller insurers outside Solvency II. | Regulation (EU) 2022/2554 [CLM-SOV-033] | CLM-SOV-033 (V), CLM-SOV-034 (V) |
| R-EU_EBA_TPRM | EBA Guidelines on third-party risk management (non-ICT services) | European Union | not yet applicable | entityTypes: bank, investment, payment | Not yet applicable: EBA guidelines for non-ICT third parties of banks, investment firms and payment institutions, shown for planning. Until they apply, the 2019 EBA Guidelines on outsourcing arrangements cover non-ICT outsourcing; ICT and cloud fall under DORA. | EBA final report, 18 Sep 2026 [CLM-SOV-293] | CLM-SOV-293 (V) |
| R-UK_OPRES | UK operational resilience (PRA SS1/21, FCA PS21/3 / SYSC 15A) | United Kingdom | binding | supervisors: pra, fca; assumed when only the FCA was named; confirm the firm is in SYSC 15A scope | UK operational resilience rules apply to PRA-regulated firms and to the FCA firms in SYSC 15A scope. | PRA SS1/21; FCA SYSC 15A [CLM-SOV-085] [CLM-SOV-086] | CLM-SOV-085 (V), CLM-SOV-086 (V) |
| R-UK_PRA_SS2_21 | PRA SS2/21 Outsourcing and third party risk management | United Kingdom | guidance or standard | supervisors: pra | PRA supervisory statement on outsourcing and third-party risk, for PRA-regulated firms. | PRA Supervisory Statement SS2/21 (Nov 2024 update) [CLM-SOV-088] | CLM-SOV-088 (V), CLM-SOV-089 (V) |
| R-US_NYDFS_500 | NYDFS Cybersecurity Regulation (23 NYCRR Part 500) | United States | binding | supervisors: nydfs | Part 500 applies to entities licensed or authorised by NYDFS. | 23 NYCRR Part 500 [CLM-SOV-120] | CLM-SOV-120 (V) |
| R-US_GLBA | Gramm-Leach-Bliley Act and FTC Safeguards Rule | United States | binding | supervisors: ftc | The FTC Safeguards Rule applies to non-bank financial institutions under FTC jurisdiction (16 CFR 314.1(b)); banks follow the banking agencies' information security guidelines, which are not assessed in this edition. | 15 U.S.C. § 6801 ff.; 16 CFR Part 314 [CLM-SOV-117] | CLM-SOV-117 (V), CLM-SOV-312 (V) |
| R-US_INTERAGENCY_TPRM | Interagency Guidance on Third-Party Relationships: Risk Management | United States | guidance or standard | entityTypes: bank; supervisors: us_banking | Interagency guidance for banks supervised by the OCC, the Federal Reserve or the FDIC. | OCC Bulletin 2023-17 (6 Jun 2023) [CLM-SOV-294] | CLM-SOV-294 (V) |
| R-US_BANK_INCIDENT | Computer-security incident notification rule (OCC, Federal Reserve, FDIC) | United States | binding | entityTypes: bank; supervisors: us_banking | The banking agencies' computer-security incident notification rule applies to banking organisations supervised by the OCC, the Federal Reserve or the FDIC. | 12 CFR 53.3, 225.302 and 304.23 [CLM-SOV-311] | CLM-SOV-311 (V) |
| R-US_SEC_CYBER | SEC cybersecurity disclosure rules | United States | binding | secRegistrant: yes | SEC cybersecurity disclosure rules apply to SEC registrants: listed companies and others filing Exchange Act reports. | Form 8-K Item 1.05; Regulation S-K Item 106 [CLM-SOV-126] | CLM-SOV-126 (V) |
| R-SA_SAMA_CSF | SAMA Cyber Security Framework | Saudi Arabia | binding | supervisors: sama | The SAMA Cyber Security Framework applies to SAMA-regulated banks, insurers, financing companies, credit bureaus and market infrastructure. | SAMA circular 381000091275 (24 May 2017) [CLM-SOV-281] | CLM-SOV-281 (V) |
| R-SA_SAMA_BCM | SAMA Business Continuity Management Framework | Saudi Arabia | binding | supervisors: sama | The SAMA BCM Framework applies to SAMA-regulated financial institutions. | SAMA circular 381000058504 (27 Feb 2017) [CLM-SOV-288] | CLM-SOV-288 (V) |
| R-SA_SAMA_OUTSOURCING | SAMA Rules on Outsourcing | Saudi Arabia | binding | entityTypes: bank; supervisors: sama | SAMA's Rules on Outsourcing apply to banks. | SAMA circular 41027017 (15 Dec 2019) [CLM-SOV-276] | CLM-SOV-276 (V) |
| R-SA_SAMA_REDTEAM | SAMA Financial Entities Ethical Red Teaming Framework | Saudi Arabia | guidance or standard | supervisors: sama | SAMA selects member organisations for red-team testing at least every three years. | SAMA circular 562240000067 (13 May 2019) [CLM-SOV-289] | CLM-SOV-289 (V) |
| R-SA_NCA_ECC | NCA Essential Cybersecurity Controls (ECC-2:2024) | Saudi Arabia | binding | supervisors: nca_cni | NCA controls apply to Saudi government entities and private-sector critical national infrastructure. | NCA ECC-2:2024 [CLM-SOV-292] | CLM-SOV-292 (V) |
| R-SA_NCA_CCC | NCA Cloud Cybersecurity Controls (CCC-2:2024) | Saudi Arabia | binding | supervisors: nca_cni | NCA cloud controls apply to in-scope tenants using cloud services. | NCA CCC-2:2024 [CLM-SOV-290] | CLM-SOV-290 (V) |
| R-PCI_DSS | PCI DSS v4.0.1 | All markets | guidance or standard | cardData: yes | PCI DSS applies where cardholder data is stored, processed or transmitted. It is an industry standard, not a law: it binds through the card schemes' contracts. | PCI DSS v4.0.1 [CLM-SOV-299] | CLM-SOV-299 (V) |
| R-US_SEC_REGSP | SEC Regulation S-P (safeguards, incident response and customer notice) | United States | binding | supervisors: sec | Regulation S-P applies to SEC-registered brokers and dealers, investment companies, investment advisers and transfer agents; exchanges are not covered institutions. | 17 CFR 248.30, as amended 2024 [CLM-SOV-322] | CLM-SOV-322 (V) |
| R-EU_ECB_CLOUD | ECB Guide on outsourcing cloud services (July 2025) | European Union | guidance or standard | entityTypes: bank; supervisors: ecb_nca | Not binding: the ECB's good practice for applying DORA to cloud outsourcing, addressed to banks it supervises directly. Banks supervised only by a national authority can use it as a reference. | ECB Guide on outsourcing cloud services to cloud service providers [CLM-SOV-323] | CLM-SOV-323 (V) |

## 4. Clause mappings

Each row says the control *helps meet* the clause. "Raises" shows whether the row can raise severity under the X5 rule when its regime is answered. "Left out when" names set-up answers that remove the row.

### European Union: Digital Operational Resilience Act

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M1 | BFSI-01 A register of ICT third-party arrangements, cloud included, is kept and reported | DORA Art. 28(3) | Keeping a register of information on all ICT third-party contractual arrangements | Most of it | yes |  | CLM-SOV-038 (V) |
| M2 | BFSI-04 Material cloud outsourcing is notified to or approved by the supervisor before go-live | DORA Art. 28(3), last subparagraph | Informing the competent authority in a timely manner about any planned contractual arrangement for ICT services supporting critical or important functions | Most of it | yes |  | CLM-SOV-314 (V) |
| M3 | REL-10 Concentration on one provider or region is assessed and exit is planned | DORA Art. 28(8), Art. 29 | Exit strategies for ICT services supporting critical or important functions, and assessing ICT concentration risk | Part of it | yes |  | CLM-SOV-039 (V), CLM-SOV-040 (V), CLM-RES-052 (V) |
| M4 | OPS-02 Responsibilities for running the cloud are defined across teams, suppliers and providers | DORA Art. 30(2)-(3) | Contractual provisions with ICT third-party providers: data locations, access to and return of data, and termination rights; for critical or important functions also audit rights and exit strategies | Part of it | no |  | CLM-SOV-041 (V) |
| M5 | REL-01 Recovery objectives are set for each critical workload | DORA Art. 11(5), Art. 12(6) | Business impact analysis, and recovery time and point objectives set by criticality of each function | Part of it | no | left out for DORA simplified | CLM-RES-039 (V), CLM-RES-047 (V) |
| M6 | REL-03 Backups are automated, tested and out of reach of production administrators | DORA Art. 12(1)-(3) | Backup policies and restoration procedures, with restores onto ICT systems segregated from the source | Part of it | no | left out for DORA simplified | CLM-RES-043 (V), CLM-RES-044 (V) |
| M7 | REL-11 Recovery strategy matches the objectives | DORA Art. 12(4) | Redundant ICT capacity adequate for business needs | Part of it | no | left out for DORA simplified, micro | CLM-RES-045 (V) |
| M8 | REL-04 Disaster recovery is tested against the objectives | DORA Art. 11(6)(a) | Testing ICT business continuity and response and recovery plans at least yearly and after substantive changes; crisis communication tests (11(6)(b)) and plan, people and third-party testing go wider than a DR test | Part of it | yes | left out for DORA simplified | CLM-RES-040 (V), CLM-RES-053 (V) |
| M9 | BFSI-02 Critical services have impact tolerances, are mapped to their cloud resources, and are scenario-tested | DORA Art. 11(5)-(6) | Identifying critical or important functions through the business impact analysis, and testing ICT business continuity plans for them | Part of it | yes | left out for DORA simplified | CLM-RES-039 (V) |
| M10 | BFSI-02 Critical services have impact tolerances, are mapped to their cloud resources, and are scenario-tested | DORA Art. 24(6) | Testing at least yearly the ICT systems and applications that support critical or important functions (other than microenterprises) | Part of it | yes |  | CLM-RES-051 (V) |
| M11 | BFSI-03 Threat-led penetration testing covers critical functions running in the cloud | DORA Art. 26 | Threat-led penetration testing, for financial entities the competent authority identifies | Part of it | no | Only if the competent authority has identified the entity for threat-led penetration testing (DORA Art. 26(8)) | CLM-SOV-037 (V) |
| M12 | BFSI-03 Threat-led penetration testing covers critical functions running in the cloud | DORA Art. 24(4), 24(6), 25(1) | Testing at least yearly, by independent testers, the ICT systems and applications that support critical or important functions, with penetration testing among the tests (other than microenterprises) | Part of it | yes |  | CLM-RES-051 (V), CLM-SOV-313 (V) |
| M13 | BFSI-05 Major ICT incidents are classified and reported to supervisors within the regulatory deadlines | DORA Art. 18-19; Delegated Regulations (EU) 2024/1772 and 2025/301 Art. 5 | Classifying ICT-related incidents on the regulatory criteria, and reporting major ones within 4 hours of classification and no later than 24 hours from awareness, an intermediate report within 72 hours of the initial notification, and a final report within one month of the latest intermediate report | Most of it | yes |  | CLM-SOV-315 (V), CLM-SOV-036 (V) |
| M14 | OPS-09 Provider support and service health match workload criticality | DORA Art. 19 | Provider incidents reaching the team that classifies and reports major ICT-related incidents | Part of it | no |  | CLM-SOV-036 (V) |
| M15 | SEC-10 Security incidents follow tested playbooks, including regulator notice | DORA Art. 19 | Regulator notice built into incident response | Part of it | no |  | CLM-SOV-036 (V) |
| M16 | SEC-03 Permissions follow least privilege and privileged access is time-limited | DORA Art. 9(4)(c)-(d) | Limiting physical and logical access to what is required, with strong authentication | Part of it | no |  | CLM-SOV-274 (V) |
| M17 | SEC-03 Permissions follow least privilege and privileged access is time-limited | RTS (EU) 2024/1774 Art. 21 | An access control policy with least privilege and periodic reviews of access rights | Part of it | no | left out for DORA simplified | CLM-SOV-275 (V) |
| M18 | SEC-07 Data is encrypted at rest and in transit, with keys under defined control | RTS (EU) 2024/1774 Art. 6-7 | An encryption and cryptographic key management policy | Part of it | no | left out for DORA simplified | CLM-SOV-275 (V) |
| M19 | SEC-09 Audit logging and threat detection cover the whole estate | RTS (EU) 2024/1774 Art. 12, 23 | Logging the events the RTS lists, protected against tampering and kept for a set period, and analysing those logs and provider incident notices to detect anomalous activity | Part of it | no | left out for DORA simplified | CLM-SOV-316 (V), CLM-SOV-317 (V) |
| M20 | AUTO-01 Infrastructure is defined and changed through code | RTS (EU) 2024/1774 Art. 17 | ICT change management for all changes, with security checks, independent approval, controlled testing and fall-back procedures | Part of it | no | left out for DORA simplified | CLM-SOV-318 (V) |
| M21 | AUTO-02 Applications and infrastructure ship through automated pipelines | RTS (EU) 2024/1774 Art. 17 | ICT change management for all changes, with security checks, independent approval, controlled testing and fall-back procedures | Part of it | no | left out for DORA simplified | CLM-SOV-318 (V) |
| M22 | AUTO-03 Guardrails are enforced as policy as code | RTS (EU) 2024/1774 Art. 17 | ICT change management for all changes, with security checks, independent approval, controlled testing and fall-back procedures | Part of it | no | left out for DORA simplified | CLM-SOV-318 (V) |
| M23 | OPS-05 Changes reach production in small, reversible steps | RTS (EU) 2024/1774 Art. 17 | ICT change management for all changes, with security checks, independent approval, controlled testing and fall-back procedures | Part of it | no | left out for DORA simplified | CLM-SOV-318 (V) |
| M24 | SEC-08 Compute is hardened, patched and scanned for vulnerabilities | RTS (EU) 2024/1774 Art. 10 | Vulnerability management with automated scanning by asset criticality, and tracking of third-party and open-source libraries | Part of it | no | left out for DORA simplified | CLM-SOV-319 (V) |
| M25 | SEC-05 Networks are segmented and exposure to the internet is controlled | RTS (EU) 2024/1774 Art. 13 | Network segregation and segmentation by criticality, a separate administration network, network access controls and encrypted connections | Part of it | no | left out for DORA simplified | CLM-SOV-320 (V) |
| M26 | SEC-11 Security is built into development and the software supply chain | RTS (EU) 2024/1774 Art. 16 | Security requirements and safeguards against manipulation across the acquisition, development and maintenance of ICT systems | Part of it | no | left out for DORA simplified | CLM-SOV-321 (V) |

### European Union: EBA Guidelines on third-party risk management (non-ICT services)

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M27 | BFSI-01 A register of ICT third-party arrangements, cloud included, is kept and reported | EBA guidelines on third-party risk management (non-ICT) | Covering non-ICT third parties in the same register; ICT and cloud arrangements stay under DORA | Part of it | no |  | CLM-SOV-293 (V) |

### United Kingdom: UK operational resilience (PRA SS1/21, FCA PS21/3 / SYSC 15A)

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M28 | BFSI-02 Critical services have impact tolerances, are mapped to their cloud resources, and are scenario-tested | SYSC 15A.2.1R, 15A.2.5R, 15A.4.1R, 15A.5.1R, 15A.5.3R; PRA SS1/21 | Identifying important business services, setting impact tolerances approved by the board, mapping resources and scenario testing; the self-assessment and communications plans are not covered | Part of it | yes |  | CLM-RES-055 (V), CLM-RES-056 (V), CLM-RES-061 (V), CLM-RES-062 (V), CLM-RES-064 (V) |
| M29 | REL-01 Recovery objectives are set for each critical workload | PRA SS1/21 3.14 | Setting recovery objectives for the resources behind a service within its impact tolerance | Part of it | no | graded guidance (regime differs) | CLM-RES-057 (V) |
| M30 | REL-04 Disaster recovery is tested against the objectives | SYSC 15A.5.3R | Scenario testing of the ability to remain within impact tolerance in a severe but plausible disruption | Part of it | no |  | CLM-RES-062 (V) |
| M31 | BFSI-02 Critical services have impact tolerances, are mapped to their cloud resources, and are scenario-tested | PRA Rulebook, Operational Resilience 2.1, 2.2, 4.1, 5.1, 7.1-7.2 | Important business services and impact tolerances approved by the management body, mapped to their resources and scenario-tested | Part of it | no | Applies to CRR firms (banks, building societies and PRA-designated investment firms); insurers follow the Solvency II firms' Operational Resilience Part | CLM-SOV-324 (V) |

### United Kingdom: PRA SS2/21 Outsourcing and third party risk management

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M32 | BFSI-01 A register of ICT third-party arrangements, cloud included, is kept and reported | PRA SS2/21, outsourcing register | Keeping an outsourcing register; SS2/21 frames the register for banks, so confirm the expectation for insurers | Part of it | no |  | CLM-SOV-089 (V) |
| M33 | BFSI-04 Material cloud outsourcing is notified to or approved by the supervisor before go-live | PRA SS2/21, materiality | Assessing materiality of outsourcing arrangements before entering them | Part of it | no |  | CLM-SOV-089 (V) |
| M34 | BFSI-04 Material cloud outsourcing is notified to or approved by the supervisor before go-live | PRA Rulebook, Notifications 2.3(1)(e) (SS2/21 5.14) | Notifying the PRA before entering into, or significantly changing, a material outsourcing arrangement | Most of it | yes | graded binding (regime differs) | CLM-SOV-305 (V) |
| M35 | REL-10 Concentration on one provider or region is assessed and exit is planned | PRA SS2/21, exit | Exit plans for material outsourcing, and concentration risk | Part of it | no |  | CLM-SOV-089 (V) |
| M36 | OPS-02 Responsibilities for running the cloud are defined across teams, suppliers and providers | PRA SS2/21, contracts | Access, audit and information rights in material outsourcing agreements | Part of it | no |  | CLM-SOV-089 (V) |

### United States: NYDFS Cybersecurity Regulation (23 NYCRR Part 500)

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M37 | SEC-03 Permissions follow least privilege and privileged access is time-limited | 23 NYCRR 500.7 | Least privilege, limited privileged accounts and at least yearly access reviews | Part of it | no |  | CLM-SOV-296 (V) |
| M38 | SEC-02 People sign in through a central identity provider with strong authentication | 23 NYCRR 500.12 | Multi-factor authentication for any individual accessing information systems | Most of it | yes |  | CLM-SOV-297 (V) |
| M39 | SEC-09 Audit logging and threat detection cover the whole estate | 23 NYCRR 500.6 | Audit trails designed to detect and respond to cybersecurity events, kept for at least three years | Part of it | no |  | CLM-SOV-306 (V) |
| M40 | SEC-07 Data is encrypted at rest and in transit, with keys under defined control | 23 NYCRR 500.15 | Encryption of nonpublic information in transit over external networks and at rest, or compensating controls approved by the CISO | Part of it | no |  | CLM-SOV-122 (V) |
| M41 | BFSI-03 Threat-led penetration testing covers critical functions running in the cloud | 23 NYCRR 500.5(a)(1) | Penetration testing from inside and outside the system boundaries at least yearly | Most of it | yes |  | CLM-SOV-295 (V) |
| M42 | SEC-08 Compute is hardened, patched and scanned for vulnerabilities | 23 NYCRR 500.5(a)(2)-(c) | Automated vulnerability scans and risk-based remediation | Part of it | no |  | CLM-SOV-295 (V) |
| M43 | OPS-01 Every workload and account has a named owner | 23 NYCRR 500.13 | An asset inventory recording owner, location, classification and recovery time objectives | Part of it | no |  | CLM-SOV-298 (V) |
| M44 | BFSI-05 Major ICT incidents are classified and reported to supervisors within the regulatory deadlines | 23 NYCRR 500.17(a) | Notifying the superintendent within 72 hours of determining that a cybersecurity incident has occurred at the covered entity, its affiliates, or a third-party service provider | Most of it | yes |  | CLM-SOV-121 (V) |
| M45 | OPS-09 Provider support and service health match workload criticality | 23 NYCRR 500.17(a)(1) | Provider incidents reaching the team that classifies them, because the 72-hour notice runs from incidents at third-party service providers too | Part of it | no |  | CLM-SOV-121 (V) |
| M46 | SEC-10 Security incidents follow tested playbooks, including regulator notice | 23 NYCRR 500.17(a) | Regulator notice built into incident response | Part of it | no |  | CLM-SOV-121 (V) |
| M47 | REL-04 Disaster recovery is tested against the objectives | 23 NYCRR 500.16(d)(1) | Testing the incident response and BCDR plans at least yearly with all staff and management critical to the response | Part of it | no |  | CLM-RES-090 (V) |
| M48 | REL-03 Backups are automated, tested and out of reach of production administrators | 23 NYCRR 500.16(e) | Backups adequately protected from unauthorised alteration or destruction | Most of it | yes |  | CLM-RES-091 (V) |
| M49 | REL-03 Backups are automated, tested and out of reach of production administrators | 23 NYCRR 500.16(d)(2) | Testing at least yearly the ability to restore critical data and systems from backups | Most of it | yes |  | CLM-RES-090 (V) |
| M50 | OPS-02 Responsibilities for running the cloud are defined across teams, suppliers and providers | 23 NYCRR 500.11 | Third-party service provider security policy, due diligence and periodic assessment | Part of it | no |  | CLM-SOV-123 (V) |

### United States: Gramm-Leach-Bliley Act and FTC Safeguards Rule

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M51 | SEC-07 Data is encrypted at rest and in transit, with keys under defined control | 16 CFR 314.4(c)(3) | Encrypting customer information at rest and in transit over external networks | Most of it | yes |  | CLM-SOV-118 (V) |
| M52 | BFSI-05 Major ICT incidents are classified and reported to supervisors within the regulatory deadlines | 16 CFR 314.4(j) | Notifying the FTC within 30 days of discovering a notification event involving the information of at least 500 consumers | Most of it | yes |  | CLM-SOV-312 (V) |

### United States: Interagency Guidance on Third-Party Relationships: Risk Management

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M53 | BFSI-01 A register of ICT third-party arrangements, cloud included, is kept and reported | Interagency guidance, life cycle | Knowing every third-party relationship and its criticality across the risk management life cycle | Part of it | no |  | CLM-SOV-294 (V) |
| M54 | OPS-02 Responsibilities for running the cloud are defined across teams, suppliers and providers | Interagency guidance, contract negotiation and oversight | Defining responsibilities and oversight of third parties, scaled to criticality | Part of it | no |  | CLM-SOV-294 (V) |

### United States: Computer-security incident notification rule (OCC, Federal Reserve, FDIC)

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M55 | BFSI-05 Major ICT incidents are classified and reported to supervisors within the regulatory deadlines | 12 CFR 53.3, 225.302, 304.23 | Notifying the primary federal regulator as soon as possible and no later than 36 hours after determining that a notification incident has occurred | Most of it | yes |  | CLM-SOV-311 (V) |
| M56 | SEC-10 Security incidents follow tested playbooks, including regulator notice | 12 CFR 53.3, 225.302, 304.23 | Regulator notice within 36 hours built into incident response | Part of it | no |  | CLM-SOV-311 (V) |

### United States: SEC cybersecurity disclosure rules

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M57 | BFSI-05 Major ICT incidents are classified and reported to supervisors within the regulatory deadlines | Form 8-K Item 1.05 | Disclosing a material cybersecurity incident within four business days of determining materiality | Part of it | no |  | CLM-SOV-126 (V) |

### Saudi Arabia: SAMA Cyber Security Framework

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M58 | BFSI-04 Material cloud outsourcing is notified to or approved by the supervisor before go-live | SAMA CSF 3.4.3, 3.4.2 | SAMA approval before using cloud services and before material outsourcing; cloud in Saudi Arabia unless SAMA approves otherwise | Most of it | yes |  | CLM-SOV-282 (V), CLM-SOV-283 (V) |
| M59 | SEC-06 Data is classified, and the classification sets its controls and permitted locations | SAMA CSF 3.4.3 | Data location within Saudi Arabia in principle, and logical segregation of the institution's data | Part of it | no |  | CLM-SOV-282 (V) |
| M60 | SEC-02 People sign in through a central identity provider with strong authentication | SAMA CSF 3.3.5 | Multi-factor authentication for remote access and, by risk, privileged access to critical systems | Most of it | yes |  | CLM-SOV-284 (V) |
| M61 | SEC-03 Permissions follow least privilege and privileged access is time-limited | SAMA CSF 3.3.5 | Periodic review of user access rights and privileged accounts | Part of it | no |  | CLM-SOV-284 (V) |
| M62 | SEC-07 Data is encrypted at rest and in transit, with keys under defined control | SAMA CSF 3.3.9 | A cryptographic standard with key lifecycle management | Most of it | yes |  | CLM-SOV-285 (V) |
| M63 | BFSI-05 Major ICT incidents are classified and reported to supervisors within the regulatory deadlines | SAMA CSF 3.3.15 | Informing SAMA immediately of medium and high incidents, with a formal report after recovery | Most of it | yes |  | CLM-SOV-286 (V) |
| M64 | BFSI-03 Threat-led penetration testing covers critical functions running in the cloud | SAMA CSF 3.2.4 | Annual review and penetration tests of customer and internet facing services, with results followed up | Part of it | no |  | CLM-SOV-307 (V) |
| M65 | SEC-10 Security incidents follow tested playbooks, including regulator notice | SAMA CSF 3.3.15 | Regulator notice built into incident response | Part of it | no |  | CLM-SOV-286 (V) |
| M66 | AUTO-01 Infrastructure is defined and changed through code | SAMA CSF 3.3.7 | A defined and approved change management process controlling all changes to information assets | Part of it | no |  | CLM-SOV-308 (V) |
| M67 | AUTO-02 Applications and infrastructure ship through automated pipelines | SAMA CSF 3.3.7 | A defined and approved change management process controlling all changes to information assets | Part of it | no |  | CLM-SOV-308 (V) |
| M68 | AUTO-03 Guardrails are enforced as policy as code | SAMA CSF 3.3.7 | A defined and approved change management process controlling all changes to information assets | Part of it | no |  | CLM-SOV-308 (V) |
| M69 | OPS-05 Changes reach production in small, reversible steps | SAMA CSF 3.3.7 | A defined and approved change management process controlling all changes to information assets | Part of it | no |  | CLM-SOV-308 (V) |
| M70 | SEC-09 Audit logging and threat detection cover the whole estate | SAMA CSF 3.3.14 | Security event management that analyses operational and security logging and responds to security events | Part of it | no |  | CLM-SOV-309 (V) |

### Saudi Arabia: SAMA Business Continuity Management Framework

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M71 | REL-01 Recovery objectives are set for each critical workload | SAMA BCM Framework 2.4 | Recovery time and point objectives and maximum acceptable outage for critical activities from the business impact analysis; the yearly update and the BCM committee's endorsement go beyond this control | Part of it | no |  | CLM-SOV-288 (V) |
| M72 | REL-04 Disaster recovery is tested against the objectives | SAMA BCM Framework 2.9.1-2.9.2 | Testing business continuity plans and disaster recovery at least yearly; the combined BCP and DR test also involves the crisis management team | Part of it | no |  | CLM-SOV-288 (V) |
| M73 | BFSI-02 Critical services have impact tolerances, are mapped to their cloud resources, and are scenario-tested | SAMA BCM Framework 2.4, 2.9 | Critical activities with maximum acceptable outage, tested yearly | Part of it | yes |  | CLM-SOV-288 (V) |
| M74 | REL-11 Recovery strategy matches the objectives | SAMA BCM Framework 2.6 | An alternative data centre that does not share the main site's risks, located upon SAMA approval, with capacity commensurate with the main site | Part of it | no |  | CLM-SOV-310 (V) |
| M75 | REL-03 Backups are automated, tested and out of reach of production administrators | SAMA BCM Framework 2.6 | Backup and recovery procedures, with backups held offsite | Part of it | no |  | CLM-SOV-310 (V) |

### Saudi Arabia: SAMA Rules on Outsourcing

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M76 | BFSI-01 A register of ICT third-party arrangements, cloud included, is kept and reported | Rules on Outsourcing, rule 40 | A register of all outsourcing arrangements | Most of it | yes |  | CLM-SOV-278 (V) |
| M77 | BFSI-04 Material cloud outsourcing is notified to or approved by the supervisor before go-live | Rules on Outsourcing, rules 10, 23 and 42 | Written SAMA no objection before material and overseas outsourcing, applied for at least 15 business days ahead for domestic banks and 30 days for foreign banks | Most of it | yes |  | CLM-SOV-277 (V) |
| M78 | REL-10 Concentration on one provider or region is assessed and exit is planned | Rules on Outsourcing, rules 31-32 | A contingency plan for each material outsourcing and alternative providers in the BCP | Part of it | no |  | CLM-SOV-279 (V) |
| M79 | OPS-02 Responsibilities for running the cloud are defined across teams, suppliers and providers | Rules on Outsourcing, rules 33-34 | SAMA access to records and data held at the provider | Part of it | no |  | CLM-SOV-280 (V) |

### Saudi Arabia: SAMA Financial Entities Ethical Red Teaming Framework

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M80 | BFSI-03 Threat-led penetration testing covers critical functions running in the cloud | Ethical Red Teaming Framework 1.3 | A red team test by a certified external provider at least every three years, scheduled by SAMA | Part of it | no |  | CLM-SOV-289 (V) |

### Saudi Arabia: NCA Essential Cybersecurity Controls (ECC-2:2024)

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M81 | SEC-01 A security baseline is defined and measured across all clouds | ECC-2:2024 | Applicability recorded: the NCA's minimum cybersecurity controls apply to in-scope entities; the controls are not mapped one by one in this edition | Part of it | no |  | CLM-SOV-292 (V) |

### Saudi Arabia: NCA Cloud Cybersecurity Controls (CCC-2:2024)

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M82 | SEC-01 A security baseline is defined and measured across all clouds | CCC-2:2024 | Applicability recorded: the NCA's cloud cybersecurity controls apply to in-scope cloud tenants, in addition to the ECC; the controls are not mapped one by one in this edition | Part of it | no |  | CLM-SOV-290 (V) |
| M83 | SEC-06 Data is classified, and the classification sets its controls and permitted locations | CCC-2:2024 Annex D | Data localisation, now set by the National Data Management Office rather than the CCC | Part of it | no |  | CLM-SOV-291 (V) |

### All markets: PCI DSS v4.0.1

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M84 | SEC-05 Networks are segmented and exposure to the internet is controlled | PCI DSS v4.0.1 Requirement 1 | Network security controls around the cardholder data environment | Part of it | no |  | CLM-SOV-299 (V) |
| M85 | SEC-07 Data is encrypted at rest and in transit, with keys under defined control | PCI DSS v4.0.1 Requirements 3-4 | Protecting stored account data and encrypting it over open networks | Part of it | no |  | CLM-SOV-299 (V) |
| M86 | SEC-08 Compute is hardened, patched and scanned for vulnerabilities | PCI DSS v4.0.1 Requirements 6 and 11 | Vulnerability management and regular security testing | Part of it | no |  | CLM-SOV-299 (V) |
| M87 | SEC-03 Permissions follow least privilege and privileged access is time-limited | PCI DSS v4.0.1 Requirements 7-8 | Restricting access by need to know, and authenticating users | Part of it | no |  | CLM-SOV-299 (V) |
| M88 | SEC-09 Audit logging and threat detection cover the whole estate | PCI DSS v4.0.1 Requirement 10 | Logging and monitoring access to system components and cardholder data | Part of it | no |  | CLM-SOV-299 (V) |

### United States: SEC Regulation S-P (safeguards, incident response and customer notice)

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M89 | SEC-10 Security incidents follow tested playbooks, including regulator notice | 17 CFR 248.30(a)(3) | A response program to detect, respond to and recover from unauthorised access to customer information, including assessing scope and containing the incident | Part of it | no |  | CLM-SOV-322 (V) |
| M90 | BFSI-05 Major ICT incidents are classified and reported to supervisors within the regulatory deadlines | 17 CFR 248.30(a)(4) | Notifying affected individuals no later than 30 days after becoming aware of unauthorised access to their sensitive customer information | Part of it | no |  | CLM-SOV-322 (V) |
| M91 | OPS-02 Responsibilities for running the cloud are defined across teams, suppliers and providers | 17 CFR 248.30(a)(5)(i) | Overseeing service providers, which must notify the firm no later than 72 hours after becoming aware of a breach | Part of it | no |  | CLM-SOV-322 (V) |

### European Union: ECB Guide on outsourcing cloud services (July 2025)

| Id | Control | Clause | What the control helps meet | Fit | Raises | Condition / left out when | Claims |
|---|---|---|---|---|---|---|---|
| M92 | REL-03 Backups are automated, tested and out of reach of production administrators | ECB cloud guide 2.2.1 | Backups considered for segregated storage, and backup and restoration tested periodically | Part of it | no |  | CLM-SOV-323 (V) |
| M93 | REL-11 Recovery strategy matches the objectives | ECB cloud guide 2.2.1-2.2.2 | Continuity planning for the loss of some or all cloud services, so that losing a provider stays within maximum tolerable downtime and data loss | Part of it | no |  | CLM-SOV-323 (V) |
| M94 | REL-10 Concentration on one provider or region is assessed and exit is planned | ECB cloud guide 2.4.2-2.4.3 | Exit plans with milestones, skills, time and cost, reviewed and tested at least through a desktop review and walkthrough | Part of it | no |  | CLM-SOV-323 (V) |

## 5. Raised targets and plan dependencies

| Id | Control | Target | Regime | Clause | Reason shown | Left out when | Claims |
|---|---|---|---|---|---|---|---|
| T1 | REL-04 Disaster recovery is tested against the objectives | 4 | Digital Operational Resilience Act | DORA Art. 11(6)(a) | DORA requires recovery plans to be tested yearly and after substantive changes, including cyber-attack and switchover scenarios, which is level 4 | simplified, micro | CLM-RES-040 (V) |
| T2 | REL-10 Concentration on one provider or region is assessed and exit is planned | 4 | Digital Operational Resilience Act | DORA Art. 28(8) | DORA requires exit plans for critical or important functions to be sufficiently tested; level 4 is the first level with tested exit plans |  | CLM-RES-052 (V) |

| Id | Control waits for | Before | When these regimes apply | Reason (consultant plan) |
|---|---|---|---|---|
| D1 | BFSI-04 Material cloud outsourcing is notified to or approved by the supervisor before go-live | REL-11 Recovery strategy matches the objectives | SAMA Cyber Security Framework; SAMA Rules on Outsourcing; SAMA Business Continuity Management Framework; PRA SS2/21 Outsourcing and third party risk management; Digital Operational Resilience Act | A recovery location or alternative provider can itself need the supervisor's approval or notice (SAMA BCM 2.6; PRA Notifications 2.3(1)(e); DORA Art. 28(3)) |
| D2 | BFSI-04 Material cloud outsourcing is notified to or approved by the supervisor before go-live | REL-10 Concentration on one provider or region is assessed and exit is planned | SAMA Cyber Security Framework; SAMA Rules on Outsourcing; SAMA Business Continuity Management Framework; PRA SS2/21 Outsourcing and third party risk management; Digital Operational Resilience Act | An alternative provider in an exit plan can itself be a material arrangement needing notice or approval |
| D3 | BFSI-04 Material cloud outsourcing is notified to or approved by the supervisor before go-live | OPS-07 The cloud estate sits in a governed landing zone | SAMA Cyber Security Framework; SAMA Rules on Outsourcing; SAMA Business Continuity Management Framework; PRA SS2/21 Outsourcing and third party risk management; Digital Operational Resilience Act | A landing zone for material workloads, in or outside the market, can need the supervisor's notice or approval first (SAMA CSF 3.4.3) |

## 6. Not assessed

Listed in the coverage statement of every edition for the markets recorded.

| Id | Market | What | Reason shown |
|---|---|---|---|
| N1 | European Union | EBA Guidelines on outsourcing arrangements (2019) for non-ICT outsourcing | They apply until the 2026 third-party risk guidelines do; ICT and cloud arrangements fall under DORA, and the ECB cloud guide is shown as guidance |
| N2 | European Union | DORA Art. 11-12 for entities under the simplified framework (Art. 16), and Art. 11(6) and 12(4) duties for microenterprises | Left out when the set-up says so; when it is not answered, the full framework is assumed |
| N3 | United Kingdom | PRA and FCA operational incident and material third-party reporting (PRA PS7/26, FCA PS26/2) | Applies from 18 March 2027; to be mapped to BFSI-04 and BFSI-05 in the next overlay version |
| N4 | All markets | Data protection law: GDPR, UK GDPR, the Saudi Personal Data Protection Law, UAE Federal Decree-Law 45/2021 and Qatar Law 13/2016 | GDPR and UK GDPR are assessed in Sovereign IQ; the Saudi, UAE and Qatar laws are not covered in this edition |
| N5 | United Arab Emirates | Central Bank of the UAE rules (outsourcing, business continuity, technology risk) and the UAE Information Assurance Regulation; PCI DSS is also not applied for a client recorded only in these markets | The regulators' rulebooks could not be read at the primary source in this edition |
| N6 | Qatar | Qatar Central Bank circulars on cloud, outsourcing and technology risk, and the National Information Assurance Standard; PCI DSS is also not applied for a client recorded only in these markets | The regulators' sites could not be read at the primary source in this edition |
| N7 | Saudi Arabia | CST Cloud Computing Regulatory Framework, and the National Data Management Office's data localisation rules; the SAMA IT Governance Framework; and SAMA's outsourcing rules for insurers and finance companies (the outsourcing rules applied here are for banks) | Not read at the primary source in this edition |
| N8 | United Kingdom | FCA SYSC 8 outsourcing rules, and the critical third parties regime (which binds the designated providers, not the firm) | SYSC 8 could not be read at the primary source; the critical third parties regime places no new duty on the firm |
| N9 | United States | FFIEC IT Examination Handbook, and the banking agencies' Interagency Guidelines Establishing Information Security Standards (12 CFR 30 Appendix B and equivalents) | Not read at the primary source in this edition; the FTC Safeguards Rule is applied to non-bank firms only, and Regulation S-P to SEC-registered firms |
| N10 | European Union | NIS2 for financial entities (DORA applies as the more specific law) | DORA is lex specialis for financial entities in scope (DORA Art. 1(2) and recital 16) |
| N11 | All markets | Insurance-only regimes (Solvency II system of governance, EIOPA cloud guidelines, NAIC model laws), payments-only regimes other than PCI DSS, and the AI Act's financial-services uses | Outside the W5 scope (decision T3) |
| N12 | All markets | Financial free zones (DIFC and DFSA, ADGM and FSRA, QFC and QFCRA) | Outside the W5 scope (decision T4) |
| N13 | Other Middle East and Africa | Other Middle East and Africa jurisdictions | No overlay for these markets |

## 7. Overlay controls (BFSI-01 to 05)

Client-visible: title, statement, why it matters, the five maturity anchors (also the question options), and the gap and action in the roadmap.

### BFSI-01 A register of ICT third-party arrangements, cloud included, is kept and reported

| Field | Text |
|---|---|
| Statement | Every arrangement with an ICT third party, each cloud provider included, is recorded with the services and functions it supports, its criticality, its subcontractors, data locations and exit plan, and the register can be given to the supervisor. |
| Why it matters | Financial supervisors ask for the register first: without it a firm cannot show which functions depend on which cloud provider, or answer a supervisor's request on time. |
| Question | How complete is your register of ICT third-party arrangements, cloud providers included? |
| Level 0 | No register of third-party ICT arrangements is kept |
| Level 1 | A list of major cloud and ICT contracts exists, kept by procurement, without the services each supports |
| Level 2 | A register records every ICT third-party arrangement, cloud included, with the provider, the services and functions it supports and its criticality |
| Level 3 | Plus subcontractors of critical arrangements, data locations and exit plans recorded, kept current through procurement and change, and in the format the supervisor asks for |
| Level 4 | Plus reconciled at least yearly with the cloud bills and accounts actually in use, and reported to the board and the supervisor on request without rework |
| Gap | There is no complete register of ICT third-party arrangements that can be given to the supervisor |
| Action | Build a register of every ICT third-party arrangement, cloud providers included, with the functions each supports, criticality, subcontractors, data locations and exit plans, and keep it current through procurement and change |
| Decision | Name an owner for the ICT third-party register and require every cloud contract to be recorded before signature |
| Risk | The register is built once for a supervisor request and then goes stale |
| Owner role | Head of third-party risk |
| Claims | CLM-SOV-038 (V), CLM-SOV-089 (V), CLM-SOV-278 (V) |

### BFSI-02 Critical services have impact tolerances, are mapped to their cloud resources, and are scenario-tested

| Field | Text |
|---|---|
| Statement | The firm's important business services (UK), critical or important functions (DORA) or critical activities (SAMA) each have an impact tolerance or maximum acceptable outage approved by the board, are mapped to the cloud accounts, regions, providers and shared services they depend on, and are tested against severe but plausible scenarios. |
| Why it matters | Supervisors judge resilience by whether a firm can keep its critical services within tolerance, not by system uptime; the cloud resources behind each service decide whether it can. This control covers the service level and its tolerance; workload recovery objectives and disaster recovery tests sit in REL-01 and REL-04. |
| Question | How far are your important business services (UK), critical or important functions (DORA) or critical activities (SAMA) mapped to the cloud and tested against their impact tolerances or maximum acceptable outages? |
| Level 0 | Important business services, critical or important functions, or critical activities are not identified |
| Level 1 | Identified and named, without impact tolerances or maximum acceptable outages, or mapping to systems |
| Level 2 | Each has an impact tolerance or maximum acceptable outage with a time-based metric, approved by the board, and is mapped to the applications that support it |
| Level 3 | Plus mapped to the cloud accounts, regions, providers and shared services it depends on, with resource recovery objectives set within the tolerance, and scenario-tested (paper-based, simulation or live) against severe but plausible disruptions, with remediation planned where a service cannot stay within tolerance |
| Level 4 | Plus live or simulation tests at least yearly and after material change, including loss of a cloud region or provider, with the results and the self-assessment reviewed by the board |
| Gap | Critical services are not mapped to their cloud resources and scenario-tested against their impact tolerances |
| Action | Agree each critical service's impact tolerance or maximum acceptable outage with the board, map the service to the cloud accounts, regions, providers and shared services it depends on, and scenario-test it against severe but plausible disruptions, including a cloud outage |
| Decision | Approve the important business services, their impact tolerances and the scenario testing plan |
| Risk | Mapping stops at applications and misses shared cloud services such as identity and networking |
| Owner role | Head of operational resilience (or business continuity) |
| Claims | CLM-SOV-085 (V), CLM-RES-056 (V), CLM-RES-061 (V), CLM-RES-062 (V), CLM-RES-064 (V), CLM-RES-051 (V), CLM-SOV-288 (V) |

### BFSI-03 Threat-led penetration testing covers critical functions running in the cloud

| Field | Text |
|---|---|
| Statement | Critical functions running in the cloud are covered by penetration testing at least yearly and, where the supervisor requires it, by threat-led testing in production in the form the supervisor sets. |
| Why it matters | Supervisors expect testing that reflects real attackers against critical functions in production; tests of single applications miss the cloud identities and control planes attackers use. |
| Question | How are critical functions running in the cloud penetration tested? |
| Level 0 | No penetration testing of cloud-hosted critical functions |
| Level 1 | Ad hoc penetration tests of individual applications |
| Level 2 | Penetration tests of internet-facing and critical cloud workloads by a qualified, independent party at least yearly, with findings tracked to closure |
| Level 3 | Plus tests informed by threat intelligence, covering the firm's own cloud identities, federation, management-plane permissions and pipeline credentials, within each provider's testing policy |
| Level 4 | Plus a threat-led red-team test of critical functions in production on the cycle and in the form the supervisor sets (such as TIBER-EU, CBEST or the SAMA framework), with the cloud provider's participation or pooled testing where it is in scope, and remediation verified |
| Gap | Critical functions in the cloud are not covered by penetration or threat-led testing |
| Action | Commission yearly penetration tests of critical cloud workloads by an independent party, covering the firm's own cloud identities and management-plane permissions within each provider's testing policy, and prepare for the threat-led testing the supervisor requires |
| Decision | Fund yearly penetration testing of critical cloud functions and name the owner of threat-led testing |
| Risk | Tests are scoped to applications and leave out cloud identities and control planes |
| Owner role | Chief information security officer |
| Claims | CLM-RES-051 (V), CLM-SOV-313 (V), CLM-SOV-037 (V), CLM-SOV-295 (V), CLM-SOV-307 (V), CLM-SOV-289 (V), CLM-WAF-313 (V), CLM-WAF-314 (V) |

### BFSI-04 Material cloud outsourcing is notified to or approved by the supervisor before go-live

| Field | Text |
|---|---|
| Statement | A documented test of materiality decides which cloud arrangements need notice to or approval from the supervisor, and the notice or approval is obtained before material workloads go live. |
| Why it matters | Several supervisors require notice or prior approval before material cloud use; moving a material workload without it can stop the programme and draw supervisory action. |
| Question | How do you decide whether a cloud arrangement must be notified to or approved by your supervisor, and when? |
| Level 0 | Supervisor notification or approval of cloud outsourcing is not considered |
| Level 1 | Considered case by case, after contracts are signed |
| Level 2 | A documented test of materiality decides which cloud arrangements need notice to or approval from the supervisor, applied before contracts are signed |
| Level 3 | Plus the notice or approval obtained before material workloads go live, with the decision and its evidence kept, and changes to material arrangements notified |
| Level 4 | Plus the material arrangements reconciled with the register at least yearly, and supervisor questions answered from the record without rework |
| Gap | Material cloud arrangements are not notified to or approved by the supervisor before go-live |
| Action | Write the test of materiality into the cloud onboarding process, and obtain the supervisor's notice or approval before material workloads go live |
| Decision | Make the supervisor's notice or approval a gate before any material workload moves to the cloud |
| Risk | Workloads move before the approval arrives because the programme plan does not wait for it; SAMA asks for at least 15 business days for domestic banks and 30 days for foreign banks |
| Owner role | Head of third-party risk, with Compliance for the submission |
| Claims | CLM-SOV-314 (V), CLM-SOV-089 (V), CLM-SOV-305 (V), CLM-SOV-277 (V), CLM-SOV-282 (V), CLM-SOV-310 (V) |

### BFSI-05 Major ICT incidents are classified and reported to supervisors within the regulatory deadlines

| Field | Text |
|---|---|
| Statement | The incident process classifies ICT incidents against each supervisor's criteria, with a named decision-maker, and reports major incidents, cloud provider incidents included, within the regulatory deadlines. |
| Why it matters | Reporting deadlines run from hours, not days; a firm that classifies late or cannot report a cloud provider's incident misses them even when its technical response is good. |
| Question | How are ICT incidents classified and reported to your supervisors? |
| Level 0 | ICT incidents are not classified against regulatory criteria |
| Level 1 | Incidents are classified by internal severity only |
| Level 2 | Regulatory classification criteria and reporting deadlines for each supervisor are written into the incident process |
| Level 3 | Plus a named decision-maker classifies each major incident in time to meet the earliest deadline, provider incidents included (provider health events reach that person), and report templates for each supervisor are ready |
| Level 4 | Plus classification and reporting exercised at least yearly against the deadlines, including a cloud provider incident, with the timings measured and lessons applied |
| Gap | Major ICT incidents are not classified and reported against the supervisors' criteria and deadlines |
| Action | Write each supervisor's classification criteria and deadlines into the incident process, name the decision-maker, prepare report templates, and exercise them yearly with a cloud provider incident |
| Decision | Name the person who classifies major ICT incidents for regulatory reporting |
| Risk | The criteria sit in a policy the incident team does not use |
| Owner role | Chief information security officer |
| Claims | CLM-SOV-315 (V), CLM-SOV-036 (V), CLM-SOV-121 (V), CLM-SOV-286 (V), CLM-SOV-311 (V), CLM-SOV-312 (V) |

## 8. Rendered client text

The text the client edition prints for reference scenarios, block by block; line breaks inside a cell are shown as " — ". Answers cycle through levels 0 to 4, so these are not real clients.

### WS25 EU bank: compliance view

The banking, financial services and insurance overlay maps the controls asked in this review to the clauses they help meet. A control that helps meet a clause does not by itself meet it, and a level at or above target is not a finding of compliance. Scores are not changed by the overlay; targets rise only where a cited binding clause asks for more. The overlay's own controls are planned like any other but kept out of the pillar scores, so scores stay comparable across industries.

**Regimes in scope**

- Digital Operational Resilience Act (European Union): applies to the sector in this market. DORA applies to EU financial entities, including banks, insurers, investment firms, payment and e-money institutions and market infrastructures. Confirm the entity is within Art. 2(1) and not excluded by Art. 2(3), such as smaller insurers outside Solvency II.
- EBA Guidelines on third-party risk management (non-ICT services) (European Union; not yet applicable): Not yet applicable: EBA guidelines for non-ICT third parties of banks, investment firms and payment institutions, shown for planning. Until they apply, the 2019 EBA Guidelines on outsourcing arrangements cover non-ICT outsourcing; ICT and cloud fall under DORA.
- PCI DSS v4.0.1 (all markets; guidance or industry standard): selected by the set-up answers. PCI DSS applies where cardholder data is stored, processed or transmitted. It is an industry standard, not a law: it binds through the card schemes' contracts.
- ECB Guide on outsourcing cloud services (July 2025) (European Union; guidance or industry standard): selected by the set-up answers. Not binding: the ECB's good practice for applying DORA to cloud outsourcing, addressed to banks it supervises directly. Banks supervised only by a national authority can use it as a reference.

Set-up answers: entity type Bank or credit institution; supervisors ECB or a national competent authority; card data in the cloud yes; DORA framework not given, so the full framework is assumed.

Raised targets: disaster recovery is tested against the objectives from 3 to 4 (DORA Art. 11(6)(a)); concentration on one provider or region is assessed and exit is planned from 3 to 4 (DORA Art. 28(8)).

**European Union: Digital Operational Resilience Act**

| Clause: what the control helps meet | Control | Level against target | How much of the clause the control addresses |
|---|---|---|---|
| DORA Art. 28(3): Keeping a register of information on all ICT third-party contractual arrangements | A register of ICT third-party arrangements, cloud included, is kept and reported — Regulatory overlay control, not in the pillar score | 0 of 3 | Most of it |
| DORA Art. 28(3), last subparagraph: Informing the competent authority in a timely manner about any planned contractual arrangement for ICT services supporting critical or important functions | Material cloud outsourcing is notified to or approved by the supervisor before go-live — Regulatory overlay control, not in the pillar score | 2 of 3 | Most of it |
| DORA Art. 28(8), Art. 29: Exit strategies for ICT services supporting critical or important functions, and assessing ICT concentration risk | Concentration on one provider or region is assessed and exit is planned | 2 of 4 | Part of it |
| DORA Art. 30(2)-(3): Contractual provisions with ICT third-party providers: data locations, access to and return of data, and termination rights; for critical or important functions also audit rights and exit strategies | Responsibilities for running the cloud are defined across teams, suppliers and providers | 2 of 3 | Part of it |
| DORA Art. 11(5), Art. 12(6): Business impact analysis, and recovery time and point objectives set by criticality of each function | Recovery objectives are set for each critical workload | 3 of 3 | Part of it |
| DORA Art. 12(1)-(3): Backup policies and restoration procedures, with restores onto ICT systems segregated from the source | Backups are automated, tested and out of reach of production administrators | 0 of 3 | Part of it |
| DORA Art. 12(4): Redundant ICT capacity adequate for business needs | Recovery strategy matches the objectives | 3 of 3 | Part of it |
| DORA Art. 11(6)(a): Testing ICT business continuity and response and recovery plans at least yearly and after substantive changes; crisis communication tests (11(6)(b)) and plan, people and third-party testing go wider than a DR test | Disaster recovery is tested against the objectives | 2 of 4 | Part of it |
| DORA Art. 11(5)-(6): Identifying critical or important functions through the business impact analysis, and testing ICT business continuity plans for them | Critical services have impact tolerances, are mapped to their cloud resources, and are scenario-tested — Regulatory overlay control, not in the pillar score | 2 of 3 | Part of it |
| DORA Art. 24(6): Testing at least yearly the ICT systems and applications that support critical or important functions (other than microenterprises) | Critical services have impact tolerances, are mapped to their cloud resources, and are scenario-tested — Regulatory overlay control, not in the pillar score | 2 of 3 | Part of it |
| DORA Art. 26: Threat-led penetration testing, for financial entities the competent authority identifies — Condition: Only if the competent authority has identified the entity for threat-led penetration testing (DORA Art. 26(8)). | Threat-led penetration testing covers critical functions running in the cloud — Regulatory overlay control, not in the pillar score | 1 of 3 | Part of it |
| DORA Art. 24(4), 24(6), 25(1): Testing at least yearly, by independent testers, the ICT systems and applications that support critical or important functions, with penetration testing among the tests (other than microenterprises) | Threat-led penetration testing covers critical functions running in the cloud — Regulatory overlay control, not in the pillar score | 1 of 3 | Part of it |
| DORA Art. 18-19; Delegated Regulations (EU) 2024/1772 and 2025/301 Art. 5: Classifying ICT-related incidents on the regulatory criteria, and reporting major ones within 4 hours of classification and no later than 24 hours from awareness, an intermediate report within 72 hours of the initial notification, and a final report within one month of the latest intermediate report | Major ICT incidents are classified and reported to supervisors within the regulatory deadlines — Regulatory overlay control, not in the pillar score | 3 of 3 | Most of it |
| DORA Art. 19: Provider incidents reaching the team that classifies and reports major ICT-related incidents | Provider support and service health match workload criticality | 2 of 3 | Part of it |
| DORA Art. 19: Regulator notice built into incident response | Security incidents follow tested playbooks, including regulator notice | 2 of 3 | Part of it |
| DORA Art. 9(4)(c)-(d): Limiting physical and logical access to what is required, with strong authentication | Permissions follow least privilege and privileged access is time-limited | 0 of 3 | Part of it |
| RTS (EU) 2024/1774 Art. 21: An access control policy with least privilege and periodic reviews of access rights | Permissions follow least privilege and privileged access is time-limited | 0 of 3 | Part of it |
| RTS (EU) 2024/1774 Art. 6-7: An encryption and cryptographic key management policy | Data is encrypted at rest and in transit, with keys under defined control | 3 of 3 | Part of it |
| RTS (EU) 2024/1774 Art. 12, 23: Logging the events the RTS lists, protected against tampering and kept for a set period, and analysing those logs and provider incident notices to detect anomalous activity | Audit logging and threat detection cover the whole estate | 0 of 3 | Part of it |
| RTS (EU) 2024/1774 Art. 17: ICT change management for all changes, with security checks, independent approval, controlled testing and fall-back procedures | Infrastructure is defined and changed through code | 0 of 3 | Part of it |
| RTS (EU) 2024/1774 Art. 17: ICT change management for all changes, with security checks, independent approval, controlled testing and fall-back procedures | Applications and infrastructure ship through automated pipelines | 2 of 3 | Part of it |
| RTS (EU) 2024/1774 Art. 17: ICT change management for all changes, with security checks, independent approval, controlled testing and fall-back procedures | Guardrails are enforced as policy as code | 1 of 3 | Part of it |
| RTS (EU) 2024/1774 Art. 17: ICT change management for all changes, with security checks, independent approval, controlled testing and fall-back procedures | Changes reach production in small, reversible steps | 0 of 3 | Part of it |
| RTS (EU) 2024/1774 Art. 10: Vulnerability management with automated scanning by asset criticality, and tracking of third-party and open-source libraries | Compute is hardened, patched and scanned for vulnerabilities | 4 of 3 | Part of it |
| RTS (EU) 2024/1774 Art. 13: Network segregation and segmentation by criticality, a separate administration network, network access controls and encrypted connections | Networks are segmented and exposure to the internet is controlled | 1 of 3 | Part of it |
| RTS (EU) 2024/1774 Art. 16: Security requirements and safeguards against manipulation across the acquisition, development and maintenance of ICT systems | Security is built into development and the software supply chain | 1 of 3 | Part of it |

**European Union: EBA Guidelines on third-party risk management (non-ICT services)**

| Clause: what the control helps meet | Control | Level against target | How much of the clause the control addresses |
|---|---|---|---|
| EBA guidelines on third-party risk management (non-ICT): Covering non-ICT third parties in the same register; ICT and cloud arrangements stay under DORA | A register of ICT third-party arrangements, cloud included, is kept and reported — Regulatory overlay control, not in the pillar score | 0 of 3 | Part of it |

**European Union: ECB Guide on outsourcing cloud services (July 2025)**

| Clause: what the control helps meet | Control | Level against target | How much of the clause the control addresses |
|---|---|---|---|
| ECB cloud guide 2.2.1: Backups considered for segregated storage, and backup and restoration tested periodically | Backups are automated, tested and out of reach of production administrators | 0 of 3 | Part of it |
| ECB cloud guide 2.2.1-2.2.2: Continuity planning for the loss of some or all cloud services, so that losing a provider stays within maximum tolerable downtime and data loss | Recovery strategy matches the objectives | 3 of 3 | Part of it |
| ECB cloud guide 2.4.2-2.4.3: Exit plans with milestones, skills, time and cost, reviewed and tested at least through a desktop review and walkthrough | Concentration on one provider or region is assessed and exit is planned | 2 of 4 | Part of it |

**All markets: PCI DSS v4.0.1**

| Clause: what the control helps meet | Control | Level against target | How much of the clause the control addresses |
|---|---|---|---|
| PCI DSS v4.0.1 Requirement 1: Network security controls around the cardholder data environment | Networks are segmented and exposure to the internet is controlled | 1 of 3 | Part of it |
| PCI DSS v4.0.1 Requirements 3-4: Protecting stored account data and encrypting it over open networks | Data is encrypted at rest and in transit, with keys under defined control | 3 of 3 | Part of it |
| PCI DSS v4.0.1 Requirements 6 and 11: Vulnerability management and regular security testing | Compute is hardened, patched and scanned for vulnerabilities | 4 of 3 | Part of it |
| PCI DSS v4.0.1 Requirements 7-8: Restricting access by need to know, and authenticating users | Permissions follow least privilege and privileged access is time-limited | 0 of 3 | Part of it |
| PCI DSS v4.0.1 Requirement 10: Logging and monitoring access to system components and cardholder data | Audit logging and threat detection cover the whole estate | 0 of 3 | Part of it |

How much of the clause the control addresses: "Most of it" means the control's level-3 anchor addresses every element of the clause, within the cloud estate assessed; "Part of it" means other measures are needed too. Level against target is the lowest known level across the clouds, "(all clouds)" when they are level; a control answered once for the estate has no suffix.

Each finding is shown next to the provider framework items it relates to, for reference, in the appendix "Framework alignment". A finding is not a failed framework item, and an item not listed has not been assessed. The providers do not set a pass mark: AWS describes a Well-Architected review as "a constructive conversation … not an audit mechanism".

**Coverage statement**

- The banking, financial services and insurance overlay is applied for the European Union. It raises targets where a cited clause requires more, marks findings with the clauses they relate to, and adds 5 controls. Scores are not changed. A control that helps meet a clause does not by itself meet it.
- Not assessed in this edition: EBA Guidelines on outsourcing arrangements (2019) for non-ICT outsourcing; DORA Art. 11-12 for entities under the simplified framework (Art. 16), and Art. 11(6) and 12(4) duties for microenterprises; Data protection law: GDPR, UK GDPR, the Saudi Personal Data Protection Law, UAE Federal Decree-Law 45/2021 and Qatar Law 13/2016; NIS2 for financial entities (DORA applies as the more specific law); Insurance-only regimes (Solvency II system of governance, EIOPA cloud guidelines, NAIC model laws), payments-only regimes other than PCI DSS, and the AI Act's financial-services uses; Financial free zones (DIFC and DFSA, ADGM and FSRA, QFC and QFCRA). Take local advice for these.
- Regulatory and industry requirements are assessed only where an overlay is applied, and only for the regimes and markets the coverage statement names; elsewhere they are not assessed. Oman, Bahrain and Kuwait are not covered by this module.
- Public cloud only: on-premises, private cloud and hybrid estates are out of scope. Cloud IQ assesses those estates; Sovereign IQ assesses where data and workloads may run, in the jurisdictions it covers.

### WS27 US bank (NYDFS): compliance view

The banking, financial services and insurance overlay maps the controls asked in this review to the clauses they help meet. A control that helps meet a clause does not by itself meet it, and a level at or above target is not a finding of compliance. Scores are not changed by the overlay; targets rise only where a cited binding clause asks for more. The overlay's own controls are planned like any other but kept out of the pillar scores, so scores stay comparable across industries.

**Regimes in scope**

- NYDFS Cybersecurity Regulation (23 NYCRR Part 500) (United States): selected by the set-up answers. Part 500 applies to entities licensed or authorised by NYDFS.
- SEC cybersecurity disclosure rules (United States): applied and marked assumed because whether the firm is an SEC registrant is not known.

Set-up answers: entity type Bank or credit institution; supervisors New York Department of Financial Services; card data in the cloud no; SEC registrant not given.

**United States: NYDFS Cybersecurity Regulation (23 NYCRR Part 500)**

| Clause: what the control helps meet | Control | Level against target | How much of the clause the control addresses |
|---|---|---|---|
| 23 NYCRR 500.7: Least privilege, limited privileged accounts and at least yearly access reviews | Permissions follow least privilege and privileged access is time-limited | 0 of 3 (all clouds) | Part of it |
| 23 NYCRR 500.12: Multi-factor authentication for any individual accessing information systems | People sign in through a central identity provider with strong authentication | 4 of 3 (all clouds) | Most of it |
| 23 NYCRR 500.6: Audit trails designed to detect and respond to cybersecurity events, kept for at least three years | Audit logging and threat detection cover the whole estate | 0 of 3 | Part of it |
| 23 NYCRR 500.15: Encryption of nonpublic information in transit over external networks and at rest, or compensating controls approved by the CISO | Data is encrypted at rest and in transit, with keys under defined control | 3 of 3 (all clouds) | Part of it |
| 23 NYCRR 500.5(a)(1): Penetration testing from inside and outside the system boundaries at least yearly | Threat-led penetration testing covers critical functions running in the cloud — Regulatory overlay control, not in the pillar score | 1 of 3 (all clouds) | Most of it |
| 23 NYCRR 500.5(a)(2)-(c): Automated vulnerability scans and risk-based remediation | Compute is hardened, patched and scanned for vulnerabilities | 4 of 3 (all clouds) | Part of it |
| 23 NYCRR 500.13: An asset inventory recording owner, location, classification and recovery time objectives | Every workload and account has a named owner | 1 of 3 (all clouds) | Part of it |
| 23 NYCRR 500.17(a): Notifying the superintendent within 72 hours of determining that a cybersecurity incident has occurred at the covered entity, its affiliates, or a third-party service provider | Major ICT incidents are classified and reported to supervisors within the regulatory deadlines — Regulatory overlay control, not in the pillar score | 3 of 3 | Most of it |
| 23 NYCRR 500.17(a)(1): Provider incidents reaching the team that classifies them, because the 72-hour notice runs from incidents at third-party service providers too | Provider support and service health match workload criticality | 2 of 3 | Part of it |
| 23 NYCRR 500.17(a): Regulator notice built into incident response | Security incidents follow tested playbooks, including regulator notice | 2 of 3 | Part of it |
| 23 NYCRR 500.16(d)(1): Testing the incident response and BCDR plans at least yearly with all staff and management critical to the response | Disaster recovery is tested against the objectives | 2 of 3 (all clouds) | Part of it |
| 23 NYCRR 500.16(e): Backups adequately protected from unauthorised alteration or destruction | Backups are automated, tested and out of reach of production administrators | 0 of 3 (all clouds) | Most of it |
| 23 NYCRR 500.16(d)(2): Testing at least yearly the ability to restore critical data and systems from backups | Backups are automated, tested and out of reach of production administrators | 0 of 3 (all clouds) | Most of it |
| 23 NYCRR 500.11: Third-party service provider security policy, due diligence and periodic assessment | Responsibilities for running the cloud are defined across teams, suppliers and providers | 2 of 3 | Part of it |

**United States: SEC cybersecurity disclosure rules**

| Clause: what the control helps meet | Control | Level against target | How much of the clause the control addresses |
|---|---|---|---|
| Form 8-K Item 1.05: Disclosing a material cybersecurity incident within four business days of determining materiality | Major ICT incidents are classified and reported to supervisors within the regulatory deadlines — Regulatory overlay control, not in the pillar score | 3 of 3 | Part of it |

How much of the clause the control addresses: "Most of it" means the control's level-3 anchor addresses every element of the clause, within the cloud estate assessed; "Part of it" means other measures are needed too. Level against target is the lowest known level across the clouds, "(all clouds)" when they are level; a control answered once for the estate has no suffix.

Each finding is shown next to the provider framework items it relates to, for reference, in the appendix "Framework alignment". A finding is not a failed framework item, and an item not listed has not been assessed. The providers do not set a pass mark: AWS describes a Well-Architected review as "a constructive conversation … not an audit mechanism".

**Coverage statement**

- The banking, financial services and insurance overlay is applied for the United States. It raises targets where a cited clause requires more, marks findings with the clauses they relate to, and adds 5 controls. Scores are not changed. A control that helps meet a clause does not by itself meet it.
- Some regimes are applied and marked assumed because a set-up answer was not given or does not settle scope: SEC cybersecurity disclosure rules. Confirm the answers to narrow the list. An assumed regime never raises severity.
- Not assessed in this edition: Data protection law: GDPR, UK GDPR, the Saudi Personal Data Protection Law, UAE Federal Decree-Law 45/2021 and Qatar Law 13/2016; FFIEC IT Examination Handbook, and the banking agencies' Interagency Guidelines Establishing Information Security Standards (12 CFR 30 Appendix B and equivalents); Insurance-only regimes (Solvency II system of governance, EIOPA cloud guidelines, NAIC model laws), payments-only regimes other than PCI DSS, and the AI Act's financial-services uses; Financial free zones (DIFC and DFSA, ADGM and FSRA, QFC and QFCRA). Take local advice for these.
- Regulatory and industry requirements are assessed only where an overlay is applied, and only for the regimes and markets the coverage statement names; elsewhere they are not assessed. Oman, Bahrain and Kuwait are not covered by this module.
- Public cloud only: on-premises, private cloud and hybrid estates are out of scope. Cloud IQ assesses those estates; Sovereign IQ assesses where data and workloads may run, in the jurisdictions it covers.

### WS28 Saudi bank: executive brief, regulatory overlay section

The banking, financial services and insurance overlay was applied for Saudi Arabia. The regimes below relate most to the findings: binding regimes selected by the set-up answers first, then guidance, standards and assumed regimes, each ranked by the severity of the findings that relate to them. A control that helps meet a clause does not by itself meet it.

- SAMA Cyber Security Framework (Saudi Arabia): 6 findings relate to it, through SAMA CSF 3.3.5; SAMA CSF 3.3.14; SAMA CSF 3.3.7; SAMA CSF 3.3.9; SAMA CSF 3.4.3, 3.4.2. Most severe: Not everyone signs in centrally with phishing-resistant MFA, or long-lived user keys remain (critical).
- SAMA Business Continuity Management Framework (Saudi Arabia): 2 findings relate to it, through SAMA BCM Framework 2.9.1-2.9.2; SAMA BCM Framework 2.4, 2.9. Most severe: Disaster recovery has not been shown to meet the objectives (critical).
- SAMA Rules on Outsourcing (Saudi Arabia): 3 findings relate to it, through Rules on Outsourcing, rules 33-34; Rules on Outsourcing, rule 40; Rules on Outsourcing, rules 10, 23 and 42. Most severe: Responsibilities are not mapped for each cloud service across teams, suppliers and providers (medium).
- PCI DSS v4.0.1 (all markets; assumed): 2 findings relate to it, through PCI DSS v4.0.1 Requirement 10; PCI DSS v4.0.1 Requirements 3-4. Most severe: Audit logs and threat detections are not complete, protected and monitored across the estate (critical).

5 regimes are in scope in all. Not assessed in this edition: Data protection law: GDPR, UK GDPR, the Saudi Personal Data Protection Law, UAE Federal Decree-Law 45/2021 and Qatar Law 13/2016; CST Cloud Computing Regulatory Framework, and the National Data Management Office's data localisation rules; the SAMA IT Governance Framework; and SAMA's outsourcing rules for insurers and finance companies (the outsourcing rules applied here are for banks); Insurance-only regimes (Solvency II system of governance, EIOPA cloud guidelines, NAIC model laws), payments-only regimes other than PCI DSS, and the AI Act's financial-services uses; Financial free zones (DIFC and DFSA, ADGM and FSRA, QFC and QFCRA). Take local advice for these. The workshop report maps each clause to its control.

### WS29 UAE bank (not assessed): coverage

Each finding is shown next to the provider framework items it relates to, for reference, in the appendix "Framework alignment". A finding is not a failed framework item, and an item not listed has not been assessed. The providers do not set a pass mark: AWS describes a Well-Architected review as "a constructive conversation … not an audit mechanism".

**Coverage statement**

- Not assessed in this edition: Data protection law: GDPR, UK GDPR, the Saudi Personal Data Protection Law, UAE Federal Decree-Law 45/2021 and Qatar Law 13/2016; Central Bank of the UAE rules (outsourcing, business continuity, technology risk) and the UAE Information Assurance Regulation; PCI DSS is also not applied for a client recorded only in these markets; Insurance-only regimes (Solvency II system of governance, EIOPA cloud guidelines, NAIC model laws), payments-only regimes other than PCI DSS, and the AI Act's financial-services uses; Financial free zones (DIFC and DFSA, ADGM and FSRA, QFC and QFCRA). Take local advice for these.
- Recorded but not applied: Banking, financial services and insurance; United Arab Emirates. No overlay requirement is applied for these, so scores, targets and findings here do not depend on them.
- Regulatory and industry requirements are assessed only where an overlay applies. In this review none applies, so none is assessed. Oman, Bahrain and Kuwait are not covered by this module.
- Sovereign IQ does not yet cover the United Arab Emirates. Take local legal advice for this market.
- Public cloud only: on-premises, private cloud and hybrid estates are out of scope. Cloud IQ assesses those estates; Sovereign IQ assesses where data and workloads may run, in the jurisdictions it covers.

## Annex: claims cited by the overlay

Every claim the overlay cites, with the source counsel can check. Rows below V are listed first.

| Claim | Status | Statement | Source | Article | Checked |
|---|---|---|---|---|---|
| CLM-RES-039 | V | DORA Art. 11(5): as part of the overall business continuity policy, financial entities conduct a business impact analysis of their exposures to severe business disruptions, considering the criticality of business functions, support processes, third-party dependencies and information assets, and design ICT assets and services in full alignment with it, including redundancy of all critical components. | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 11(5) | 2026-10-28 |
| CLM-RES-040 | V | DORA Art. 11(6): financial entities test the ICT business continuity plans and the ICT response and recovery plans at least yearly, and after substantive changes to ICT systems supporting critical or important functions; financial entities other than microenterprises include scenarios of cyber-attacks and switchovers between the primary ICT infrastructure and the redundant capacity, backups and redundant facilities. | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 11(6) | 2026-10-28 |
| CLM-RES-043 | V | DORA Art. 12(1)-(2): financial entities document backup policies (scope and minimum frequency by criticality) and restoration and recovery procedures, set up backup systems whose activation does not jeopardise security, and test the backup and the restoration and recovery procedures periodically. | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 12(1)-(2) | 2026-10-28 |
| CLM-RES-044 | V | DORA Art. 12(3): when restoring backup data using their own systems, financial entities use ICT systems that are physically and logically segregated from the source ICT system, securely protected from unauthorised access or ICT corruption, and that allow timely restoration of services. | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 12(3) | 2026-10-28 |
| CLM-RES-045 | V | DORA Art. 12(4): financial entities other than microenterprises maintain redundant ICT capacities with resources, capabilities and functions adequate for business needs; microenterprises assess the need for them based on their risk profile. | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 12(4) | 2026-10-28 |
| CLM-RES-047 | V | DORA Art. 12(6): in determining recovery time and recovery point objectives for each function, financial entities take into account whether it is a critical or important function and the potential overall impact on market efficiency; the time objectives ensure that agreed service levels are met in extreme scenarios. | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 12(6) | 2026-10-28 |
| CLM-RES-051 | V | DORA Art. 24(6): financial entities other than microenterprises ensure, at least yearly, that appropriate tests are conducted on all ICT systems and applications supporting critical or important functions; Art. 24(4) requires the tests to be undertaken by independent parties, internal or external. | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 24(4), 24(6) | 2026-10-28 |
| CLM-RES-052 | V | DORA Art. 28(8): for ICT services supporting critical or important functions, financial entities put in place exit strategies; exit plans are comprehensive, documented and sufficiently tested and reviewed periodically, with alternative solutions and transition plans to move the services and data to alternative providers or in-house. | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 28(8) | 2026-10-28 |
| CLM-RES-053 | V | Delegated Regulation (EU) 2024/1774 Art. 25: testing of ICT business continuity plans takes account of the business impact analysis, uses an adequate set of severe but plausible scenarios, includes ICT services from third-party providers where applicable and, for entities other than microenterprises, switchover to redundant capacity, backups and redundant facilities, and verifies that critical or important functions can operate for a sufficient period and normal functioning can be restored. | https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj | Art. 25(1)-(2) | 2026-10-28 |
| CLM-RES-055 | V | FCA SYSC 15A.2.1R-2.2R: a firm must identify its important business services and review that identification after a material change and in any event no later than one year after the last assessment; PRA SS1/21 2.10 expects firms to review their important business services at least annually. | https://www.handbook.fca.org.uk/handbook/SYSC/15A/ | SYSC 15A.2.1R, 15A.2.2R; SS1/21 2.10 | 2026-10-28 |
| CLM-RES-056 | V | FCA SYSC 15A.2.5R: a firm must set an impact tolerance for each important business service. PRA SS1/21 3.10-3.12: at least one impact tolerance per service, always with a time-based metric, used where appropriate with other metrics (for example a volume of interrupted transactions, or delivering less than a percentage of normal capacity for a period). | https://www.handbook.fca.org.uk/handbook/SYSC/15A/ | SYSC 15A.2.5R; SS1/21 3.10-3.12 | 2026-10-28 |
| CLM-RES-057 | V | PRA SS1/21 3.14: setting an impact tolerance lets firms set resilience requirements for the resources behind the service, which might include recovery time objectives and recovery point objectives, set to enable the firm to deliver the service within its impact tolerance. | https://www.bankofengland.co.uk/-/media/boe/files/prudential-regulation/supervisory-statement/2021/ss121-march-22.pdf | 3.14 | 2026-10-28 |
| CLM-RES-061 | V | FCA SYSC 15A.4.1R: a firm must identify and document the people, processes, technology, facilities and information necessary to deliver each important business service, sufficient to identify and remedy vulnerabilities. PRA SS1/21 5.9: firms update their mapping at least annually, or sooner after significant change. | https://www.handbook.fca.org.uk/handbook/SYSC/15A/ | SYSC 15A.4.1R; SS1/21 5.9 | 2026-10-28 |
| CLM-RES-062 | V | FCA SYSC 15A.5.1R and 15A.5.3R: a firm must keep a testing plan and carry out scenario testing of its ability to remain within impact tolerance for each important business service in a severe but plausible disruption (PRA SS1/21 chapter 6). | https://www.handbook.fca.org.uk/handbook/SYSC/15A/ | SYSC 15A.5.1R, 15A.5.3R; SS1/21 ch. 6 | 2026-10-28 |
| CLM-RES-064 | V | PRA SS1/21 7.1-7.2: boards approve the important business services and their impact tolerances, and should have appropriate management information to challenge senior management on operational resilience. | https://www.bankofengland.co.uk/-/media/boe/files/prudential-regulation/supervisory-statement/2021/ss121-march-22.pdf | 7.1-7.2 | 2026-10-28 |
| CLM-RES-090 | V | 23 NYCRR 500.16(d): a covered entity tests, periodically and at a minimum annually, (1) its incident response and BCDR plans with all staff and management critical to the response, revising them as necessary, and (2) its ability to restore its critical data and information systems from backups. | https://www.dfs.ny.gov/system/files/documents/2023/12/rf23_nycrr_part_500_amend02_20231101.pdf | 500.16(d)(1)-(2) | 2026-10-28 |
| CLM-RES-091 | V | 23 NYCRR 500.16(e): a covered entity maintains backups necessary to restore material operations, adequately protected from unauthorized alterations or destruction. | https://www.dfs.ny.gov/system/files/documents/2023/12/rf23_nycrr_part_500_amend02_20231101.pdf | 500.16(e) | 2026-10-28 |
| CLM-SOV-033 | V | DORA is Regulation (EU) 2022/2554; it applies from 17 January 2025. | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 64 | 2026-10-13 |
| CLM-SOV-034 | V | DORA Art. 2(1) lists the financial entities in scope, including credit institutions, payment and e-money institutions, investment firms, crypto-asset service providers, insurers and reinsurers, and ICT third-party service providers; Art. 2(3) excludes, among others, alternative investment fund managers under Art. 3(2) AIFMD, insurers under Art. 4 of Solvency II, small occupational pension schemes and insurance intermediaries that are micro, small or medium-sized enterprises. | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 2(1), 2(3) | 2026-12-26 |
| CLM-SOV-036 | V | DORA Art. 19 and Delegated Regulation (EU) 2025/301: initial notification of a major ICT-related incident within 4 hours of classification and no later than 24 hours after becoming aware; intermediate report within 72 hours; final report within one month. | https://eur-lex.europa.eu/eli/reg_del/2025/301/oj | Art. 5 | 2026-10-13 |
| CLM-SOV-037 | V | DORA Art. 26: threat-led penetration testing is required only of financial entities identified by competent authorities, at least every three years; it is not a duty of every financial entity. | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 26 | 2026-10-13 |
| CLM-SOV-038 | V | DORA Art. 28(3): financial entities maintain a register of information on all contractual arrangements for ICT services provided by ICT third-party service providers, required from 17 January 2025. | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 28(3) | 2026-10-13 |
| CLM-SOV-039 | V | DORA Art. 28(8): financial entities put in place exit strategies for ICT services supporting critical or important functions. | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 28(8) | 2026-10-13 |
| CLM-SOV-040 | V | DORA Art. 29: before contracting ICT services that support critical or important functions, financial entities assess ICT concentration risk, including substitutability and multiple arrangements with the same or closely connected providers, and the risks of sub-contracting chains. | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 29(1)-(2) | 2026-12-26 |
| CLM-SOV-041 | V | DORA Art. 30: every ICT contract states the services, subcontracting conditions, data processing and storage locations with advance notice of changes, data protection, access to, recovery and return of data, service levels, incident assistance, cooperation with authorities and termination rights (30(2)); for ICT services supporting critical or important functions it also sets full service levels, provider contingency plans, participation in TLPT, unrestricted rights of access, inspection and audit, and exit strategies with a mandatory transition period (30(3)). | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 30(2)-(3) | 2026-12-26 |
| CLM-SOV-085 | V | PRA SS1/21 (with PS6/21) requires PRA-regulated firms to identify important business services, set impact tolerances and remain within them in severe but plausible scenarios by 31 March 2025. Firms set their own time-based tolerances; there is no prescribed 4-hour figure. | https://www.bankofengland.co.uk/prudential-regulation/publication/2021/march/operational-resilience-impact-tolerances-for-important-business-services-ss | SS1/21 | 2026-10-13 |
| CLM-SOV-086 | V | FCA SYSC 15A (PS21/3) applies to enhanced scope SM&CR firms, banks, designated investment firms, building societies, Solvency II firms, UK recognised investment exchanges, e-money institutions, payment institutions, registered account information service providers and consolidated tape providers, with carve-outs for certain small firms and UK branches of overseas firms. | https://www.handbook.fca.org.uk/handbook/SYSC/15A/1.html | SYSC 15A.1.1R | 2026-10-14 |
| CLM-SOV-088 | V | PRA SS2/21 Outsourcing and third party risk management has applied since 31 March 2022 (updated November 2024); the 31 March 2025 deadline belongs to SS1/21, not SS2/21. | https://www.bankofengland.co.uk/-/media/boe/files/prudential-regulation/supervisory-statement/2024/ss221-november-2024-update.pdf | SS2/21 | 2026-10-13 |
| CLM-SOV-089 | V | PRA SS2/21 expects firms to keep records of their outsourcing arrangements (4.15), determine the materiality of every outsourcing and third-party arrangement (5.1-5.6), set out outsourcing in written agreements (chapter 6), secure access, audit and information rights (chapter 8), and keep exit plans that cover stressed exits and are documented and tested as far as possible (10.10). | https://www.bankofengland.co.uk/-/media/boe/files/prudential-regulation/supervisory-statement/2024/ss221-november-2024-update.pdf | 4.15; 5.1-5.6; chapters 6, 8; 10.10 | 2026-12-27 |
| CLM-SOV-117 | V | Under 15 U.S.C. 6801(b) each federal agency or authority named in section 6805(a) sets safeguarding standards for the financial institutions under its jurisdiction; for non-bank financial institutions under FTC jurisdiction these are the FTC Safeguards Rule (16 CFR Part 314), which implements sections 501 and 505(b)(2) of the GLBA. | https://www.govinfo.gov/link/uscode/15/6801?link-type=html | 6801(b) | 2026-12-27 |
| CLM-SOV-118 | V | FTC Safeguards Rule 16 CFR 314.4 (CFR edition of 1 January 2026): encrypt all customer information in transit over external networks and at rest, or use compensating controls approved by the Qualified Individual (314.4(c)(3)); oversee service providers (314.4(f)); notify the FTC as soon as possible and no later than 30 days after discovering a notification event involving the information of at least 500 consumers (314.4(j)). | https://www.govinfo.gov/link/cfr/16/314?link-type=xml&year=mostrecent | 314.4(c)(3), (f), (j) | 2026-12-27 |
| CLM-SOV-120 | V | 23 NYCRR Part 500 applies to covered entities: any person operating under a license, registration, charter or similar authorisation under the New York Banking Law, Insurance Law or Financial Services Law (500.1). The second amendment took effect on 1 November 2023 and its transitional periods ran up to two years (500.22(c)-(e)), so all its requirements have applied since 1 November 2025. | https://www.dfs.ny.gov/cybersecurity/23-NYCRR-Part-500 | 500.1(e); 500.21(b); 500.22(c)-(e) | 2026-12-27 |
| CLM-SOV-121 | V | 23 NYCRR 500.17(a): notify the superintendent electronically as promptly as possible and no later than 72 hours after determining that a cybersecurity incident has occurred at the covered entity, its affiliates, or a third-party service provider, and provide requested information and material updates; 500.17(c) adds notice within 24 hours of an extortion payment. | https://www.dfs.ny.gov/cybersecurity/23-NYCRR-Part-500 | 500.17 Notices to superintendent | 2026-12-25 |
| CLM-SOV-122 | V | 23 NYCRR 500.15: a written policy requiring encryption that meets industry standards for nonpublic information both in transit over external networks and at rest, with effective compensating controls, approved by the CISO, where encryption at rest is infeasible. | https://www.dfs.ny.gov/cybersecurity/23-NYCRR-Part-500 | 500.15 Encryption of nonpublic information | 2026-12-25 |
| CLM-SOV-123 | V | 23 NYCRR 500.11: written third-party service provider security policies covering identification and risk assessment of providers, minimum cybersecurity practices, due diligence and periodic assessment, with guidance on access controls, multi-factor authentication, encryption and incident notice in contracts. | https://www.dfs.ny.gov/cybersecurity/23-NYCRR-Part-500 | 500.11 Third-party service provider security policy | 2026-12-24 |
| CLM-SOV-126 | V | SEC Form 8-K Item 1.05: registrants disclose a material cybersecurity incident within four business days after determining it is material. | https://www.sec.gov/files/rules/final/2023/33-11216.pdf | Form 8-K Item 1.05 | 2026-10-13 |
| CLM-SOV-274 | V | DORA Art. 9(4)(c)-(d): as part of the ICT risk management framework a financial entity implements policies that limit physical or logical access to information assets and ICT assets to what is required for legitimate and approved functions, and policies and protocols for strong authentication and for protection measures of cryptographic keys, whereby data is encrypted based on approved data classification and ICT risk assessment. These are related obligations; DORA does not require keys to be held outside the cloud provider or each provider access to be approved by the client. | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 9(4)(c)-(d) | 2026-11-06 |
| CLM-SOV-275 | V | Commission Delegated Regulation (EU) 2024/1774 (RTS on the ICT risk management framework): Art. 6 requires a policy on encryption and cryptographic controls whose rules include cryptographic key management; Art. 7 requires key management across the whole lifecycle (generating, renewing, storing, backing up, archiving, retrieving, transmitting, retiring, revoking, destroying) with controls against loss, unauthorised access, disclosure and modification, and methods to replace lost or compromised keys; Art. 21 requires an access control policy (need-to-know and least privilege including for emergency access, privileged access on a need-to-use or ad-hoc basis, access rights reviewed at least every six months for systems supporting critical or important functions). They are related obligations; none requires customer-held keys or client approval of each provider access. | https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj | Art. 6, 7 and 21 | 2026-11-06 |
| CLM-SOV-276 | V | SAMA Rules on Outsourcing were issued under circular 41027017 of 15 December 2019 (18/4/1441H), are in force, and replace the 2008 SAMA rules on outsourcing. | https://rulebook.sama.gov.sa/en/entiresection/6269 | Rules 1-2; status | 2026-12-24 |
| CLM-SOV-277 | V | SAMA Rules on Outsourcing: banks need a written SAMA no objection for material outsourcing, applied for in writing at least 15 business days (domestic banks) or 30 days (foreign banks) before the arrangement starts, and for any outsourcing to a third-party service provider located overseas. | https://rulebook.sama.gov.sa/en/entiresection/6269 | Rules 10, 23 and 42 | 2026-12-24 |
| CLM-SOV-278 | V | SAMA Rules on Outsourcing, rule 40: banks keep a register of all outsourcing arrangements, with additional information for material outsourcing. | https://rulebook.sama.gov.sa/en/entiresection/6269 | Rule 40 | 2026-12-24 |
| CLM-SOV-279 | V | SAMA Rules on Outsourcing: for each material outsourcing a bank keeps a separate contingency plan, records alternative providers or the time to select one in its business continuity plans, and notifies SAMA immediately when a material outsourcing agreement is terminated, with the transition arrangements. | https://rulebook.sama.gov.sa/en/entiresection/6269 | Rules 31-32 and 37 | 2026-12-24 |
| CLM-SOV-280 | V | SAMA Rules on Outsourcing, rules 33-34: for all outsourcing arrangements SAMA has unrestricted and timely access to records and data, including data held at the service provider. | https://rulebook.sama.gov.sa/en/entiresection/6269 | Rules 33-34 | 2026-12-24 |
| CLM-SOV-281 | V | The SAMA Cyber Security Framework (circular 381000091275, 24 May 2017, in force) applies to the financial institutions SAMA regulates: banks, insurance and reinsurance companies, financing companies and credit bureaus operating in Saudi Arabia, and financial market infrastructure; all domains apply to banks. | https://rulebook.sama.gov.sa/en/cyber-security-framework-2 | 1.4 Applicability | 2026-12-24 |
| CLM-SOV-282 | V | SAMA Cyber Security Framework 3.4.3 (hybrid and public cloud): obtain SAMA approval before using cloud services or signing with the cloud provider; in principle use only cloud services located in Saudi Arabia, with explicit SAMA approval for services outside it; keep the institution's data logically segregated; meet business continuity requirements; and keep the right to perform cyber security reviews and audits at the provider. | https://rulebook.sama.gov.sa/en/cyber-security-framework-2 | 3.4.3 Cloud Computing | 2026-12-24 |
| CLM-SOV-283 | V | SAMA Cyber Security Framework 3.4.2: the outsourcing process includes approval from SAMA before material outsourcing, involvement of the cyber security function and compliance with the SAMA circular on outsourcing. | https://rulebook.sama.gov.sa/en/cyber-security-framework-2 | 3.4.2 Outsourcing | 2026-12-24 |
| CLM-SOV-284 | V | SAMA Cyber Security Framework 3.3.5: multi-factor authentication for sensitive and critical systems, for all remote access and, based on risk assessment, for privileged access to critical systems; user access rights and privileged accounts are reviewed periodically. | https://rulebook.sama.gov.sa/en/cyber-security-framework-2 | 3.3.5 Identity and Access Management | 2026-12-24 |
| CLM-SOV-285 | V | SAMA Cyber Security Framework 3.3.9: a cryptographic security standard is defined and implemented, including the management of encryption keys through their lifecycle, archiving and recovery. | https://rulebook.sama.gov.sa/en/cyber-security-framework-2 | 3.3.9 Cryptography | 2026-12-24 |
| CLM-SOV-286 | V | SAMA Cyber Security Framework 3.3.15: inform SAMA IT Risk Supervision immediately when a medium or high classified security incident has occurred and been identified, and submit a formal incident report after resuming operations. | https://rulebook.sama.gov.sa/en/cyber-security-framework-2 | 3.3.15 Cyber Security Incident Management | 2026-12-24 |
| CLM-SOV-288 | V | SAMA Business Continuity Management Framework (circular 381000058504, 27 February 2017, in force): institutions define recovery time and recovery point objectives and maximum acceptable outage for critical activities, update the business impact analysis annually, test business continuity plans at least once a year and run a disaster recovery test combined with the BCP at least once a year, and ensure key service providers have tested business continuity plans. | https://rulebook.sama.gov.sa/en/entiresection/3709 | 2.4, 2.9 | 2026-12-24 |
| CLM-SOV-289 | V | SAMA Financial Entities Ethical Red Teaming Framework (circular 562240000067, 13 May 2019): each SAMA-regulated member organisation in the financial sector should be tested under the framework at least once every three years, by a certified external red teaming provider, with SAMA acting as the Green Team. | https://rulebook.sama.gov.sa/en/entiresection/2898 | 1.3 Applicability | 2026-12-24 |
| CLM-SOV-290 | V | NCA Cloud Cybersecurity Controls (CCC-2:2024) apply to cloud service providers serving in-scope tenants, and to tenants that are Saudi government agencies or private-sector entities owning, operating or hosting critical national infrastructure; NCA encourages other entities to use them. | https://cdn.nca.gov.sa/api/files/public/upload/6d5408a3-d8e6-4e96-963b-2c7198e5b7c2_CCC-2-2024-EN-.pdf | Scope of work and applicability | 2026-12-24 |
| CLM-SOV-291 | V | CCC-2:2024 deleted the CCC-1:2020 subcontrols requiring cloud services, including storage, processing, disaster recovery, monitoring and support, to be provided from within the Kingdom; data localisation was transferred to the National Data Management Office at the Saudi Data and Artificial Intelligence Authority, which entities must consult before acting on it. | https://cdn.nca.gov.sa/api/files/public/upload/6d5408a3-d8e6-4e96-963b-2c7198e5b7c2_CCC-2-2024-EN-.pdf | Annex D, list of updates | 2026-12-24 |
| CLM-SOV-292 | V | NCA Essential Cybersecurity Controls (ECC-2:2024) apply to Saudi government agencies and to private-sector entities owning, operating or hosting critical national infrastructure. | https://cdn.nca.gov.sa/api/files/public/upload/86e09090-44e4-481f-bc28-355673607654_ECC--2024-EN.pdf | Scope of work and applicability | 2026-12-24 |
| CLM-SOV-293 | V | The EBA published final Guidelines on the sound management of third-party risk related to non-ICT services on 18 September 2026; they are not yet applicable and, once applicable, repeal the 2019 Guidelines on outsourcing arrangements. The EBA 2017 recommendations on outsourcing to cloud service providers are repealed. ICT services, cloud included, fall under DORA. | https://www.eba.europa.eu/activities/single-rulebook/regulatory-activities/internal-governance/guidelines-third-party-risk-management | Status | 2026-12-24 |
| CLM-SOV-294 | V | The OCC, the Federal Reserve Board and the FDIC issued the Interagency Guidance on Third-Party Relationships: Risk Management on 6 June 2023 (OCC Bulletin 2023-17). It applies to all banks with third-party relationships, sets out a risk management life cycle, and scales expectations to the criticality of the activity the third party supports. | https://www.occ.gov/news-issuances/bulletins/2023/bulletin-2023-17.html | Summary | 2026-12-24 |
| CLM-SOV-295 | V | 23 NYCRR 500.5: covered entities conduct penetration testing of their information systems from inside and outside their boundaries by a qualified party at least annually, run automated vulnerability scans at a risk-based frequency and after material changes, and remediate vulnerabilities by risk. | https://www.dfs.ny.gov/cybersecurity/23-NYCRR-Part-500 | 500.5 Vulnerability management | 2026-12-24 |
| CLM-SOV-296 | V | 23 NYCRR 500.7: limit user and privileged access to what each job needs, use privileged accounts only when needed, review all user access at least annually and remove what is no longer needed; Class A companies also monitor privileged access activity and use a privileged access management solution. | https://www.dfs.ny.gov/cybersecurity/23-NYCRR-Part-500 | 500.7 Access privileges and management | 2026-12-24 |
| CLM-SOV-297 | V | 23 NYCRR 500.12: multi-factor authentication for any individual accessing any of the covered entity's information systems, including remote access to cloud-based third-party applications holding nonpublic information; entities with the 500.19(a) limited exemption need it for remote access and privileged accounts. | https://www.dfs.ny.gov/cybersecurity/23-NYCRR-Part-500 | 500.12 Multi-factor authentication | 2026-12-24 |
| CLM-SOV-298 | V | 23 NYCRR 500.13: a complete, accurate and documented asset inventory of information systems that records, as applicable, each asset's owner, location, classification, support expiration date and recovery time objectives. | https://www.dfs.ny.gov/cybersecurity/23-NYCRR-Part-500 | 500.13 Asset management | 2026-12-24 |
| CLM-SOV-299 | V | PCI DSS v4.0.1 is the current version of the Payment Card Industry Data Security Standard in the PCI SSC document library; it applies to entities that store, process or transmit cardholder data or sensitive authentication data, or could affect the security of the cardholder data environment. | https://www.pcisecuritystandards.org/document_library/ | Document library; standard overview | 2026-12-24 |
| CLM-SOV-305 | V | PRA Rulebook, Notifications 2.3(1)(e): a PRA-authorised firm must give the PRA notice of any proposed restructuring, reorganisation or business expansion which could have a significant impact on its risk profile or resources, including entering into, or significantly changing, a material outsourcing arrangement. | https://www.prarulebook.co.uk/pra-rules/notifications | 2.3(1)(e) | 2026-12-25 |
| CLM-SOV-306 | V | 23 NYCRR 500.6: covered entities securely maintain systems that, to the extent applicable and based on their risk assessment, include audit trails designed to detect and respond to cybersecurity events with a reasonable likelihood of materially harming normal operations, and keep those records for at least three years. | https://www.dfs.ny.gov/cybersecurity/23-NYCRR-Part-500 | 500.6 Audit trail | 2026-12-25 |
| CLM-SOV-307 | V | SAMA Cyber Security Framework 3.2.4 (cyber security review), control consideration 2: customer and internet facing services should be subject to annual review and penetration tests; reviews are recorded, reported to the business owner and followed up. | https://rulebook.sama.gov.sa/en/cyber-security-framework-2 | 3.2.4 Cyber Security Review | 2026-12-25 |
| CLM-SOV-308 | V | SAMA Cyber Security Framework 3.3.7 (change management): a change management process controlling all changes to information assets should be defined, approved and implemented, with compliance monitored and its cyber security controls measured and periodically evaluated. | https://rulebook.sama.gov.sa/en/cyber-security-framework-2 | 3.3.7 Change Management | 2026-12-25 |
| CLM-SOV-309 | V | SAMA Cyber Security Framework 3.3.14 (cyber security event management): a security event management process should be defined, approved and implemented to analyse operational and security logging and respond to security events, supported by a security event monitoring standard that sets the mandatory events to log for all information assets. | https://rulebook.sama.gov.sa/en/cyber-security-framework-2 | 3.3.14 Cyber Security Event Management | 2026-12-25 |
| CLM-SOV-310 | V | SAMA Business Continuity Management Framework 2.6 (IT disaster recovery plan): institutions maintain an IT DRP aligned with the business impact analysis; establish an alternative data centre that does not share the main site's risks, located upon approval from SAMA; keep configurations and capacities there commensurate with the main data centre and apply the same security controls; define a backup and recovery process with offsite backup storage; and evaluate the DRP's effectiveness at least yearly. | https://rulebook.sama.gov.sa/en/entiresection/3709 | 2.6 IT Disaster Recovery Plan | 2026-12-25 |
| CLM-SOV-311 | V | Computer-security incident notification rule for banking organisations: a banking organisation must notify its primary federal regulator (OCC, Federal Reserve or FDIC) of a notification incident as soon as possible and no later than 36 hours after determining that it has occurred (12 CFR 53.3, 12 CFR 225.302, 12 CFR 304.23). | https://www.govinfo.gov/link/cfr/12/53?link-type=pdf&sectionnum=3&year=mostrecent | 12 CFR 53.3; 225.302; 304.23 | 2026-12-25 |
| CLM-SOV-312 | V | FTC Safeguards Rule scope and notice: 16 CFR Part 314 applies to the handling of customer information by financial institutions over which the Federal Trade Commission has jurisdiction (314.1(b)), so not to banks; under 314.4(j) such an institution notifies the FTC as soon as possible and no later than 30 days after discovering a notification event involving the information of at least 500 consumers. | https://www.govinfo.gov/link/cfr/16/314?link-type=pdf&sectionnum=4&year=mostrecent | 314.1(b); 314.4(j) | 2026-12-25 |
| CLM-SOV-313 | V | DORA Art. 25(1): the digital operational resilience testing programme provides for appropriate tests, such as vulnerability assessments and scans, network security assessments, scenario-based tests, end-to-end testing and penetration testing. | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 25(1) | 2026-12-26 |
| CLM-SOV-314 | V | DORA Art. 28(3), last subparagraph: financial entities inform the competent authority in a timely manner about any planned contractual arrangement on the use of ICT services supporting critical or important functions, and when a function has become critical or important. | https://eur-lex.europa.eu/eli/reg/2022/2554/oj | Art. 28(3) | 2026-12-26 |
| CLM-SOV-315 | V | DORA Art. 18 and Delegated Regulation (EU) 2024/1772: financial entities classify ICT-related incidents and determine their impact on criteria including clients, financial counterparts and transactions affected, duration and service downtime, geographical spread and data losses; the delegated regulation specifies how each criterion is measured. | https://eur-lex.europa.eu/eli/reg_del/2024/1772/oj | Art. 18 (DORA); Art. 1 (2024/1772) | 2026-12-26 |
| CLM-SOV-316 | V | Delegated Regulation (EU) 2024/1774 Art. 12: financial entities implement logging procedures that identify the events to log and their retention, log access control, change management, ICT operations and network traffic, protect logs against tampering and deletion, detect logging failures and synchronise clocks. | https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj | Art. 12 | 2026-12-26 |
| CLM-SOV-317 | V | Delegated Regulation (EU) 2024/1774 Art. 23: financial entities set roles to detect and respond to ICT-related incidents, collect and analyse at least the logs kept under Art. 12, threat scenarios and incident notifications from ICT third-party service providers, and generate alerts for anomalous activity at least for assets supporting critical or important functions. | https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj | Art. 23 | 2026-12-26 |
| CLM-SOV-318 | V | Delegated Regulation (EU) 2024/1774 Art. 17: ICT change management covers all changes to software, hardware, firmware, systems or security parameters, with a check of security requirements, independence of approval from implementation, controlled testing, documented fall-back procedures and safeguards for emergency changes. | https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj | Art. 17 | 2026-12-26 |
| CLM-SOV-319 | V | Delegated Regulation (EU) 2024/1774 Art. 10: vulnerability management procedures include automated vulnerability scanning commensurate with each asset's classification and risk, checks that ICT third-party providers handle and report vulnerabilities, and tracking of third-party and open-source libraries. | https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj | Art. 10 | 2026-12-26 |
| CLM-SOV-320 | V | Delegated Regulation (EU) 2024/1774 Art. 13: network security management includes segregation and segmentation of ICT systems and networks by criticality and risk, documentation of network connections and data flows, a separate administration network, network access controls and encryption of network connections. | https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj | Art. 13 | 2026-12-26 |
| CLM-SOV-321 | V | Delegated Regulation (EU) 2024/1774 Art. 16: a policy and procedure for the acquisition, development and maintenance of ICT systems sets security practices, security requirements approved by the business and asset owner, and measures against unintended alteration or manipulation during development, maintenance and deployment to production. | https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj | Art. 16 | 2026-12-26 |
| CLM-SOV-322 | V | SEC Regulation S-P as amended in 2024 (17 CFR 248.30) requires covered institutions (brokers or dealers, investment companies, and investment advisers or transfer agents registered with the SEC or another appropriate regulatory agency) to keep a response program to detect, respond to and recover from unauthorised access to customer information (248.30(a)(3)); to notify affected individuals as soon as practicable and no later than 30 days after becoming aware of the incident (248.30(a)(4)(iii)); and to oversee service providers, which must notify the institution no later than 72 hours after becoming aware of a breach (248.30(a)(5)(i)). Compliance was due 18 months after publication on 3 June 2024 for larger entities and 24 months for smaller ones. | https://www.govinfo.gov/content/pkg/FR-2024-06-03/html/2024-11116.htm | 248.30(a)(3), (a)(4)(iii), (a)(5)(i); section II.F | 2026-12-27 |
| CLM-SOV-323 | V | The ECB Guide on outsourcing cloud services to cloud service providers (July 2025) does not lay down legally binding requirements and is addressed to institutions directly supervised by ECB Banking Supervision. As good practice it expects backup data and systems to be considered for physically and logically segregated storage and restoration to be tested (2.2.1), business continuity to address an extreme scenario where some or all cloud services are unavailable (2.2.1), abrupt discontinuation of a provider's services for critical or important functions not to cause disruption beyond the maximum tolerable downtime or data loss (2.2.2), and exit plans to be reviewed and tested, at a minimum through an in-depth desktop review and a walkthrough (2.4.3). | https://www.bankingsupervision.europa.eu/ecb/pub/pdf/ssm.supervisory_guides202507.en.pdf | 1.2; 2.2.1; 2.2.2; 2.4.3 | 2026-12-27 |
| CLM-SOV-324 | V | The PRA Rulebook Operational Resilience Part applies to every CRR firm (1.1). A firm must identify its important business services (2.1), set an impact tolerance for each (2.2), identify and document the people, processes, technology, facilities and information needed to deliver each (4.1), carry out regular scenario testing of its ability to remain within impact tolerance in a severe but plausible disruption (5.1), and have its management body approve the important business services and impact tolerances (7.1-7.2). | https://www.prarulebook.co.uk/pra-rules/operational-resilience | 1.1; 2.1; 2.2; 4.1; 5.1; 7.1; 7.2 | 2026-12-27 |
| CLM-WAF-313 | V | AWS lets customers penetration test their own resources on listed services without prior approval, but not AWS infrastructure or the AWS services themselves; denial-of-service testing follows a separate policy, and covert adversarial simulations or command-and-control hosting need a Simulated Events form submitted for review. | https://aws.amazon.com/security/penetration-testing/ |  | 2026-12-25 |
| CLM-WAF-314 | V | Microsoft's Cloud Unified Penetration Testing Rules of Engagement prohibit denial-of-service testing under all circumstances, testing tenants the tester does not own or have permission to test, and any post-compromise or post-exploit action such as lateral movement. | https://www.microsoft.com/en-us/msrc/pentest-rules-of-engagement |  | 2026-12-25 |

**Not read at the primary source in this edition**: the banking agencies' Interagency Guidelines Establishing Information Security Standards (12 CFR 30 Appendix B and equivalents), and the Solvency II firms' Operational Resilience Part of the PRA Rulebook. The FCA Handbook (SYSC 15A) could not be read automatically; the SYSC claims were read on 28 Oct 2026. sec.gov refuses automated readers that do not give contact details, so Regulation S-P was read in the Federal Register text at govinfo.
