# Well-Architected IQ: W5 design — first overlay (BFSI)

**Date:** 23 Dec 2026. **Status:** decisions T1–T12 accepted by the owner with the recommended defaults ("Accept all defaults", 23 Dec 2026). W5a, W5b and W5c built (sections 12 to 14); W5d (review and counsel) to follow.

W5 applies the first industry and regional overlay: banking, financial services and insurance (BFSI), in the US, EU, UK, Saudi Arabia, the UAE and Qatar (PROPOSAL section 6, W-D16). Until now, Well-Architected IQ has recorded the industry and regions but not used them, and the report says so ("Recorded but not applied"). W5 is the first phase in which the choice of industry and region changes targets, findings and the report.

## 1. What exists

- **Recorded but unused.** The setup records an industry (seven values, `bfsi` among them) and regions (`us`, `eu`, `uk`, `sa`, `ae`, `qa`, `mea-other`). The engine passes them to the plan, which only routes regulated industries to the Sovereign IQ referral. The report shows the "overlays-not-applied" notice and, for GCC regions, "gcc-not-covered".
- **Regimes in Sovereign IQ.** Sovereign IQ's registry (`sovereign-iq/registry/regimes.json`) already holds sourced, counsel-gated entries for the BFSI regimes in three of the six markets:
  - EU: DORA (EU_DORA), NIS2, GDPR;
  - UK: operational resilience (UK_OPRES: PRA SS1/21, FCA SYSC 15A), PRA SS2/21 outsourcing, the critical third parties regime, the NIS Regulations;
  - US: NYDFS Part 500, GLBA and the FTC Safeguards Rule, the SEC cybersecurity disclosure rules.
- **Gaps in the registry.** There is nothing for the GCC. Nor are there entries for the EBA outsourcing guidelines, the US interagency guidance on third-party relationships, the FFIEC IT Examination Handbook, or PCI DSS.
- **Controls already fit.** The 73 controls already cover most of what BFSI regulators ask about cloud: recovery objectives and tests (REL-01, 03, 04, 11, 12), concentration and exit (REL-10), shared responsibilities and suppliers (OPS-02), incidents and regulator notice (SEC-10), privileged access (SEC-03), encryption and keys (SEC-07), logging (SEC-09), data location (SEC-06). What they lack are a few BFSI-specific objects: an ICT third-party register, important business services with impact tolerances, threat-led testing, and regulator notification of material cloud outsourcing.

## 2. Principles

1. **An overlay is data.** One file per overlay holds its regimes, clause mappings, target changes and extra controls. The engine applies whichever overlays the setup selects. It has no BFSI-specific code, so the W7 overlays need no engine work.
2. **One registry of regimes.** Well-Architected IQ cites Sovereign IQ's regime entries and claims; it does not hold a copy. New regimes, the GCC included, go into that registry under the sovereignty and compliance lead. Sovereign IQ gains the GCC markets as a result, and the "gcc-not-covered" notice is removed for whatever W5 covers.
3. **"Helps meet", never "compliant".** A mapping says that a control helps meet a clause, never that meeting the control meets the clause. The compliance view is a posture view, not a verdict, and keeps the existing "not a compliance verdict" notice.
4. **Scores stay comparable.** An overlay never changes a control's weight, so pillar and overall scores mean the same for every industry. It changes targets, and with them the findings, severity and roadmap. (The proposal allows weight changes; T2 explains why this design avoids them.)
5. **Every regulatory statement is a claim**, read at its primary source, client-visible only after counsel's review (J9 already gates client editions on it).
6. **Paraphrase and cite.** Clause text is paraphrased in LTM's words and cited by article or section number. Standards whose text is licensed (PCI DSS, NCA controls, ISO) are cited by requirement number only.

## 3. Scope of the BFSI overlay

The proposed regimes, by market. **Bold** marks regimes already in the Sovereign IQ registry; the rest are new.

| Market | Regimes |
|---|---|
| EU | **DORA** (Regulation (EU) 2022/2554) with the RTS on ICT risk management, the ICT third-party register and contractual arrangements, and incident reporting; EBA Guidelines on outsourcing arrangements (EBA/GL/2019/02); **NIS2** where a financial entity is not covered by DORA's lex specialis |
| UK | **PRA SS1/21 and FCA SYSC 15A** (operational resilience); **PRA SS2/21** (outsourcing and third-party risk); **critical third parties regime**; FCA SYSC 8 outsourcing |
| US | **NYDFS 23 NYCRR Part 500**; **GLBA and the FTC Safeguards Rule** (non-bank financial institutions); Interagency Guidance on Third-Party Relationships: Risk Management (2023); FFIEC IT Examination Handbook (Business Continuity Management, Architecture, Infrastructure and Operations); **SEC cybersecurity disclosure** (listed firms) |
| Saudi Arabia | SAMA Cyber Security Framework; SAMA Business Continuity Management Framework; SAMA rules on outsourcing; NCA Essential Cybersecurity Controls (ECC) and Cloud Cybersecurity Controls (CCC), where they apply; CST Cloud Computing Regulatory Framework |
| UAE | CBUAE Outsourcing Regulation and Standards for banks; CBUAE Business Continuity Management requirements; UAE Information Assurance Regulation (TDRA) where it applies. Free zones (DIFC and DFSA; ADGM and FSRA) are left to T4 |
| Qatar | QCB circulars and instructions on cloud computing, outsourcing and technology risk; National Information Assurance Standard (NCSA) where it applies. QFC (QFCRA) is left to T4 |
| All | PCI DSS v4.0.1 where card data is in scope (T5) |

Not in W5: insurance-only regimes (Solvency II system of governance, EIOPA cloud guidelines, NAIC model laws), payments-only regimes beyond PCI DSS, and the AI Act's financial-services uses (credit scoring, insurance pricing). They are listed in the coverage statement as not assessed (T3).

## 4. Overlay file

`packages/engine-core/src/accelerators/well-architected-iq/overlays/bfsi.json`, checked by a validator and the claims check.

- **Header:** `overlayVersion`, `status` (draft or released), `statusAsOf`, and `signOff`, as for the delivery library.
- **`applies`:** `industry: bfsi`, plus the regions it covers. A regime applies when its market is among the setup's regions and its `appliesWhen` conditions on the new setup answers hold (section 5).
- **`regimes`:** for each, the Sovereign IQ regime id (new ones are added there first), the market, `appliesWhen`, and `claims`.
- **`mappings`:** control → regime → clause references, each with:
  - the clause cited (for example "DORA Art. 12(1)–(3)");
  - a paraphrase of what the clause requires that the control helps meet;
  - `fit`: full or partial;
  - claim ids.
- **`targets`:** control → target level when the overlay applies, with the regime that justifies it (T2).
- **`controls`:** the extra overlay controls (section 6), in the same shape as catalogue controls, with questions, maturity anchors, evidence and delivery records.
- **`notices`:** overlay-specific notice text, language-checked like `engine-rules.json`.

## 5. Setup questions

Applying the overlay well needs three facts the setup does not ask today. Each is shown only when the industry is BFSI:

1. **Entity type**, any of: bank or credit institution; insurer; investment firm or asset manager; payment or e-money institution; market infrastructure; other financial entity. This sets, for example, whether DORA or NIS2 applies, or whether GLBA reaches a non-bank.
2. **Supervisors**, any of a list per market (for example ECB/NCA, PRA, FCA, NYDFS, OCC/FDIC/Fed, SEC, SAMA, CBUAE, DFSA, FSRA, QCB, QFCRA), plus "not known". "Not known" applies every regime for the market and says so (T6).
3. **Card data in the cloud**, yes, no or not known, for PCI DSS.

These are setup answers, not scored questions. The consultant can change them, and the report states them in the coverage statement.

## 6. Overlay controls

Five controls, in the existing pillars, scored and planned like any other, and shown only when the overlay applies (T7):

| Id | Pillar | Title | Why BFSI regulators ask |
|---|---|---|---|
| BFSI-01 | OPS | A register of ICT third-party arrangements, cloud included, is kept and reported | DORA register of information; EBA outsourcing register; PRA SS2/21; SAMA and CBUAE outsourcing |
| BFSI-02 | REL | Important business services have impact tolerances, are mapped to their cloud resources, and are tested against severe but plausible scenarios | PRA SS1/21, FCA SYSC 15A; DORA critical or important functions; SAMA BCM |
| BFSI-03 | SEC | Threat-led penetration testing covers critical functions running in the cloud | DORA TLPT (Art. 26–27); CBEST; NYDFS Part 500 penetration testing; SAMA CSF |
| BFSI-04 | OPS | Material cloud outsourcing is notified to or approved by the supervisor before go-live | PRA SS2/21; EBA GL notification; SAMA, CBUAE and QCB prior approval |
| BFSI-05 | SEC | Major ICT incidents are classified and reported to supervisors within the regulatory deadlines | DORA Art. 19 and RTS; NYDFS 72-hour notice; SAMA and CBUAE incident reporting. Complements SEC-10 with the classification and deadlines |

Each has maturity anchors 0–4 in LTM's words, workshop and executive questions, delivery and playbook entries (`platform: any`, since they are process controls), and routes to existing offerings. None needs a new collector rule. BFSI-01 and BFSI-02 can use Resilience IQ's outputs where the client has them.

## 7. Targets, findings and the roadmap

- **Raised targets (T2).** When the overlay applies, these controls target level 3 at least, or level 4 where a regime requires testing or enforcement:
  - REL-01, REL-03, REL-04, REL-10, REL-11 and REL-12 (DORA Art. 11–12, PRA SS1/21, SAMA BCM);
  - SEC-03, SEC-07, SEC-09 and SEC-10;
  - OPS-02.

  Every raised target cites the clause that justifies it. A regime that only names a theme does not raise a target.
- **Severity.** A finding on a mapped control gains a "regulatory" tag, which lists the regimes and clauses. Severity rises one band (Medium to High, High to Critical) only where the clause is a binding requirement and the control is at level 1 or below (T8). Guidance alone (FFIEC, EBA guidelines in the UK) never raises severity.
- **Roadmap.** No new waves. Raised severity moves findings into earlier waves under the existing rules. BFSI-04 (supervisor notification) becomes a dependency of the actions that move material workloads.
- **Routes.** The existing Sovereign IQ and Resilience IQ routes stay. The overlay adds the regime names to the route text.

## 8. Report

- **Compliance view (section 4 of the report).** It replaces "Recorded but not applied" for the overlays applied. It has:
  1. a table per market, regime → clauses → controls, showing each control's current level against its overlay target, with "helps meet" wording and partial fits marked;
  2. a list of the regimes in scope and the setup answers that selected them;
  3. a coverage statement naming the regimes, entity types and markets *not* assessed, including `mea-other` and anything left out by T3 and T4.
- **Notices.** "Not a compliance verdict" stays. "Overlays not applied" remains only for the industries without an overlay (W7). "gcc-not-covered" is dropped for Saudi Arabia, the UAE and Qatar once their regimes are released.
- **Editions.** The compliance view is in both editions, gated like everything else by counsel's review (J9). The consultant edition adds the claim ids and verification status for each mapping.
- **Backlog CSV.** It gains a "Regulatory reference" column on mapped findings.
- **Executive mode.** A short version: the five regimes most relevant to the findings, and the coverage statement.

## 9. Build steps and tests

| Step | Content |
|---|---|
| W5a | **Sourcing.** The sovereignty and compliance lead, with the resilience lead for BCM, reads each new regime at its primary source and drafts registry entries and claims; existing entries are re-read where W5 relies on new clauses. Needs the regulators' sites allowed in this environment (T11). |
| W5b | **Engine.** Overlay file and validator; the setup questions; applying targets, severity and overlay controls; the five controls with their questions, delivery and playbook entries. |
| W5c | **Report.** Compliance view, coverage statement, notices, the CSV column, executive version. |
| W5d | **Review.** Practice-lead review (sovereignty and compliance, resilience, cloud), then the owner's decisions on findings, then counsel's review of every client-visible regulatory statement before the overlay is released. |

**Tests:**
- every mapping cites a released regime and verified claims;
- no mapping or notice uses "compliant", "compliance with" or a verdict word;
- scores are identical with and without the overlay (T2);
- targets rise only where a clause is cited;
- the overlay controls appear only when the overlay applies;
- new reference scenarios for an EU bank, a UK insurer, a US NYDFS-licensed firm, and a Saudi and a UAE bank, with golden files;
- the coverage statement names what is not assessed;
- the question page data changes only by the setup questions.

## 10. Decisions for the owner

**Owner, 23 Dec 2026:** all twelve accepted with the recommended default (a).

| # | Decision | Options | Recommended default |
|---|---|---|---|
| T1 | Where regimes live | (a) In the Sovereign IQ registry, shared, with the sovereignty lead as owner; (b) a separate Well-Architected IQ list | **(a)**: one sourced, counsel-reviewed record per regime; Sovereign IQ gains the GCC as a by-product |
| T2 | How the overlay changes results | (a) Raise targets and severity, never weights, so scores stay comparable across industries; (b) also change weights, as the proposal allowed | **(a)**: a bank and a retailer with the same answers get the same scores; the overlay changes what counts as good enough and how urgent the gap is |
| T3 | Sub-sectors in W5 | (a) Banks, investment firms, payment institutions and insurers under the cross-sector regimes in section 3; insurance-only and payments-only regimes listed as not assessed; (b) also Solvency II, EIOPA and NAIC now | **(a)**: covers most of the named opportunities without doubling the sourcing |
| T4 | GCC financial free zones | (a) Onshore regulators only (SAMA, CBUAE, QCB) in W5; DIFC, ADGM and QFC listed as not assessed; (b) include DFSA, FSRA and QFCRA now | **(a)**: the onshore regimes come first; the free zones are a W5 follow-up if an opportunity names one |
| T5 | PCI DSS | (a) Include, cited by requirement number only, when card data is in the cloud; (b) leave out | **(a)**: common in BFSI cloud estates; citing numbers only avoids the licensing question |
| T6 | "Supervisor not known" | (a) Apply every regime for the market and say so in the coverage statement; (b) apply none until the consultant answers | **(a)**: errs towards showing the obligations; the statement makes the assumption visible |
| T7 | Extra controls | (a) The five BFSI controls in section 6; (b) none, mappings only | **(a)**: the register, impact tolerances, TLPT, notification and incident classification are what supervisors examine, and none of the 73 covers them |
| T8 | Severity rule | (a) One band up only for a binding clause and a control at level 1 or below; (b) no severity change, tags only | **(a)**: keeps severity meaningful; a binding gap that is barely started is urgent for a regulated firm |
| T9 | Language and translations | (a) English only; Arabic texts of SAMA, CBUAE and QCB rules read where they are the authoritative version, with the English cited where official; (b) English sources only | **(a)**: several GCC rules are authoritative in Arabic; reading only English could miss a later amendment |
| T10 | Client release | (a) The overlay ships with status draft and client editions stay internal pilots until counsel reviews the regulatory text (extends J9); (b) release with the build | **(a)**: the same gate as the notices; regulatory statements are what counsel most needs to see |
| T11 | Sources and network | (a) Add the regulators' official sites to this environment's allowed hosts when W5a starts, one approval card for the list (for example sama.gov.sa, nca.gov.sa, cst.gov.sa, centralbank.ae, rulebook.centralbank.ae, tdra.gov.ae, qcb.gov.qa, ncsa.gov.qa, eba.europa.eu, bankofengland.co.uk, handbook.fca.org.uk, dfs.ny.gov, ffiec.gov, occ.gov, federalregister.gov, pcisecuritystandards.org); (b) use secondary summaries where a site is blocked | **(a)**: primary sources only, as for every claim; a site that refuses automated reads (as publications.parliament.uk does) is noted as unverified, not replaced by a summary |
| T12 | Order of markets | (a) EU, UK and US first, reusing the registry, then Saudi Arabia, the UAE and Qatar in the same phase; (b) the GCC first, for the named opportunities | **(a)**: the engine and report are proven on markets already sourced, and the GCC sourcing runs in parallel; either way all six ship together in W5 |

## 11. Effect on earlier phases

- **W2 scoring:** no change to weights or scores (T2). Target levels become overlay-aware.
- **W3 collector:** no change; the overlay controls are process controls.
- **W4 report:** the compliance view section is rebuilt; the "Recorded but not applied" text remains for industries without an overlay.
- **Delivery library and playbook:** five records and five entries added; library 1.3.0, released by the owner after the W5 review.
- **Sovereign IQ:** new regime entries (GCC, EBA, US interagency guidance, FFIEC, PCI DSS), reviewed by the sovereignty lead. Sovereign IQ's own applicability rules for them are a separate decision for its owner; W5 adds the records only.

## 12. W5a as built (24 Dec 2026)

**Read at the primary source.** 24 new claims (CLM-SOV-276 to 299), all V. Two existing NYDFS claims were re-read and raised to V: CLM-SOV-123 (500.11) and CLM-SOV-124 (500.4, previously unsourced). The NYDFS governance row in Sovereign IQ now has a sourced basis; Sovereign IQ outputs are unchanged by this.

| Market | Read | Claims |
|---|---|---|
| Saudi Arabia | SAMA Rules on Outsourcing (2019); SAMA Cyber Security Framework (2017); SAMA BCM Framework (2017); SAMA Ethical Red Teaming Framework (2019); NCA ECC-2:2024 and CCC-2:2024 | 276–292 |
| EU | EBA third-party risk management guidelines (non-ICT), final report 18 Sep 2026, not yet applicable | 293 |
| US | OCC Bulletin 2023-17, interagency guidance on third-party relationships; 23 NYCRR 500.4, 500.5, 500.7, 500.11, 500.12, 500.13 | 294–298, 123, 124 |
| Cross-market | PCI DSS v4.0.1, current version and scope (cited by number only, T5) | 299 |

**Registry.** Eight records were added to the shared registry: SA_SAMA_OUTSOURCING, SA_SAMA_CSF, SA_SAMA_BCM, SA_SAMA_REDTEAM, SA_NCA_ECC, SA_NCA_CCC, EU_EBA_TPRM and US_INTERAGENCY_TPRM. Each carries `assessedBy: ["well-architected-iq"]`, a new optional field in regime.schema.json. Sovereign IQ skips such records, so its grading, its coverage statement and its "gcc not covered" behaviour are unchanged. This keeps T1 (one sourced record per regime) without giving Sovereign IQ GCC coverage it has no questions for. Whether Sovereign IQ later assesses them is its owner's decision (section 11). The schema also gained jurisdiction `sa`, market `gcc`, and two entity flags: `sa_sama_regulated` and `sa_nca_in_scope`. The report's `marketOf` maps sa, ae and qa to the GCC market.

**Findings that change the design**

1. **EU cloud overlay rests on DORA.** The EBA 2017 cloud recommendations are repealed. The 2019 outsourcing guidelines will be repealed by the new guidelines, which cover non-ICT services only. ICT and cloud third-party risk for EU financial entities is therefore DORA's (the existing CLM-SOV-033 to 045). EU_EBA_TPRM is graded advisory.
2. **Saudi data localisation has moved.** CCC-2:2024 deleted the CCC-1:2020 in-Kingdom hosting subcontrols and refers entities to the National Data Management Office at SDAIA (CLM-SOV-291). The NDMO rules were not read. The binding cloud-location requirement for banks is SAMA CSF 3.4.3: cloud in Saudi Arabia in principle, with explicit SAMA approval otherwise (CLM-SOV-282).
3. **SAMA approval gates.** These gate cloud adoption rather than configuration. A SAMA no objection is needed before material outsourcing and before any overseas outsourcing (CLM-SOV-277), and SAMA approval before using cloud services (CLM-SOV-282). The overlay should raise them as roadmap prerequisites, not as control gaps.

**Not read, and why (T11: noted as unverified, not replaced by summaries)**

| Source | Reason | Effect |
|---|---|---|
| CBUAE Rulebook (rulebook.centralbank.ae, centralbank.ae) | Site refuses automated reads (403) | UAE banking regimes not assessed in this edition |
| QCB (www.qcb.gov.qa) | TLS handshake fails | Qatar banking regimes not assessed |
| NCSA Qatar | Page is a script shell with no text | Not assessed |
| CST (www.cst.gov.sa) | Times out | Saudi cloud computing regulatory framework not assessed |
| FCA Handbook (SYSC 8, SYSC 15A) | Served only to a script-running browser | UK relies on the existing PRA SS2/21 and operational resilience claims |
| FFIEC IT Examination Handbook | Site refuses automated reads (403) | US relies on the interagency guidance, NYDFS and the existing FFIEC BCM record in Resilience IQ |
| Federal Register, eCFR | Bot gate | Not needed for W5 |

The UAE and Qatar therefore appear in the W5 coverage statement as markets whose supervisors' rules are not assessed, even when a supervisor is named. Readers are told to obtain local advice. If the owner wants UAE and Qatar covered, the texts will need to come from a source the owner supplies, such as files from the client or counsel, recorded as such.

**Hosts.** handbook.fca.org.uk, centralbank.ae, cdn.nca.gov.sa and blog.pcisecuritystandards.org were added on 24 Dec 2026, on top of the list approved for W5a.

## 13. W5b as built (25 Dec 2026)

**Built**
- `overlays/bfsi.json` (version 0.1.0, status draft) holds:
  - the three set-up answers (entity type, supervisors, card data);
  - 15 regimes: 14 records in the shared registry, plus PCI DSS held in the overlay;
  - 60 clause mappings and 3 raised targets;
  - the five controls BFSI-01 to BFSI-05, each with its question, maturity anchors and delivery record;
  - the not-assessed list and four notices.
- `overlay.ts` loads the file, checks it with `validateOverlay` and resolves which regimes a set-up brings into scope. The engine has no BFSI-specific code (principle 1).
- The claims check language-checks the overlay and resolves its claim ids. A mapping, target or regime cannot cite an unsourced claim.
- The engine (0.6.0, rules 0.5.0):
  - raises targets;
  - tags findings with the clauses in scope;
  - applies T8;
  - asks the overlay controls;
  - replaces the "not applied" and coverage notices when the overlay applies;
  - returns an `overlay` section saying what was applied and on what basis.
- The contract accepts `setup.bfsi`, and only for industry bfsi. The client view removes claim ids.
- The page asks the BFSI set-up questions, adds the overlay questions to the plan, and sends `setup.bfsi`.
- The report states coverage from the overlay notices. The full compliance view is W5c.
- Five playbook entries (one per control, `platform: any`).

**Where the design left a choice, and what was built.** These are for the W5d review.

| # | Question | Built |
|---|---|---|
| B1 | Section 6 says the overlay controls are "scored like any other"; T2 and section 9 say scores are identical with and without the overlay | Overlay controls are asked, get findings, severity and a place in the plan, but count in no pillar score, AI readiness or missing-answer share. A test runs eight scenarios with and without the overlay and finds every score, confidence, cap and coverage share identical |
| B2 | Section 11 puts the five delivery records in library 1.3.0 | They sit in the overlay file and are released with it (T10), so library 1.2.0 keeps its release and no report gains a library blocker |
| B3 | Section 7 lists eleven controls whose target rises "to level 3 at least" | Level 3 is already every control's target, so only two rise: REL-04 to 4 (DORA Art. 11(6); SYSC 15A.5.3R) and REL-10 to 4 (DORA Art. 28(8)). The other nine are tagged with their clauses but keep target 3. Each raised target cites its clause and claim |
| B4 | T8 "one band up" against the existing rule that only capping controls reach Critical | Built as T8 says: High rises to Critical for any control. Otherwise the rule never fires, because every binding gap at level 1 or below is already High or Critical. An Unknown is find-out work and is not raised. PCI DSS and the supervisory guidance (EBA, PRA SS2/21, the US interagency guidance, the SAMA red-team framework) are not binding, so they never raise severity |
| B5 | T6 when a supervisor is named for one market but not another | The other market is treated as not known: its regimes apply, marked assumed |
| B6 | PCI DSS when the card-data question is not answered | Applied and marked assumed, as for "not known" |
| B7 | NIS2 for EU financial entities | Not applied, because DORA is the more specific law; listed as not assessed |
| B8 | UK critical third parties regime | Not applied: it binds the designated providers, not the firm (CLM-SOV-092); listed as not assessed |

**Effect on existing scenarios.** WS4, WS14 and WS17 record a BFSI client, so the overlay now applies to them. Their scores are unchanged.
- **WS14 (EU and UK):** REL-04 now targets level 4 and gains a Medium finding.
- **All three:** the BFSI controls asked in executive mode (BFSI-01, 02 and 04) appear as findings or as working well.
- **Notices:** "overlay applied", "assumed", "draft" and "not assessed" replace "recorded but not applied" for the markets the overlay covers.

No other scenario changed beyond the engine and rules version numbers.

**Not yet built (W5c)**
- The compliance view tables (regime, clause, control, level against target);
- the report's per-finding regulatory references;
- the CSV "Regulatory reference" column;
- the executive short version;
- the reference scenarios with their own golden files (EU bank, UK insurer, US NYDFS firm, Saudi bank, UAE bank). The W5b tests already run these five as fixtures.

Counsel's review of every client-visible regulatory statement remains the release gate (T10).

## 14. W5c as built (25 Dec 2026)

**Built**
- **Workshop report, section 4** ("Regulatory overlay, framework alignment and coverage"):
  - the regimes in scope, each saying why it applies (selected by the set-up answers, applying to the whole sector in that market, or assumed and why);
  - the set-up answers and the raised targets with their clauses;
  - one table per regime, grouped by market, showing the clause and what the control helps meet, the control, its lowest known level across the clouds against its target, and full or partial fit;
  - the coverage statement.
- **Editions:**
  - the consultant edition adds a Claims column with each claim id and its verification status (V, P, S or COUNSEL);
  - the client edition has no control ids and no claim ids, and the clause cells cite their claims in Sources.
- **All-findings appendix:** gains a "Regulatory reference" column when an overlay applies.
- **Executive brief:** a "Regulatory overlay" section after the priorities. It lists up to five regimes that relate to the findings, ranked by the severity of those findings, then the count of regimes in scope and the not-assessed statement. The brief stays at five pages for the Saudi scenario.
- **Backlog CSV:** gains a "Regulatory reference" column, holding the clauses of each finding, in both editions. The column appears only when an overlay applies, so other clients' files keep their columns.
- **Client-issue gate:** while an applied overlay is a draft, the client edition is held. The consultant sees "The banking, financial services and insurance overlay (0.1.0) is a draft; counsel reviews its regulatory text and the owner releases it before a client edition is issued." This puts T10 into effect; in W5b only the notice said so.
- **Sovereign IQ route:** names the regimes applied here that Sovereign IQ also assesses. When none are, as for SAMA and NCA, it says that instead of implying Sovereign IQ covers them.
- **GCC notice:** names only the markets that neither Sovereign IQ nor the overlay covers, for example "the United Arab Emirates" for a Saudi and UAE review.
- **Consultant page:** each finding shows the clauses it helps meet, and says when a binding clause raised its severity.
- **Report checks:** the client ID check now also catches BFSI control ids.
- **Reference scenarios WS25 to WS29**, with entries in both golden files:
  - WS25: EU bank;
  - WS26: UK insurer, card data not answered;
  - WS27: US NYDFS bank on AWS and Azure;
  - WS28: Saudi bank, executive mode;
  - WS29: UAE bank, a market the overlay does not assess.

  Every edition of each scenario passes the report and backlog checks.
- **Test K5** ("Critical only for capping controls") now allows a T8 raise, as decided in B4.

**Golden changes.**
- Engine golden: WS25 to WS29 added; WS4's GCC notice now names only the United Arab Emirates.
- Report golden: WS25 to WS29 added; WS4, WS14 and WS17 gain the overlay sections.
- No other scenario changed.

**For the W5d review**
- **C1. Secondary-only claims.** The compliance view shows each claim's verification status, so counsel can see which mappings rest on less than a verified primary text. In WS25, DORA Art. 30 (CLM-SOV-041) is S, secondary only. Counsel's review (T10) should cover every mapping not marked V or COUNSEL.
- **C2. Level shown.** "Level against target" shows the lowest known level across the clouds. A per-cloud breakdown is in the assessment section and the backlog.
- **C3. Ranking in the brief.** Regimes are ranked by the severity points of related findings (Critical 4, High 3, Medium 2, Low 1); ties keep the overlay's order.
