# Well-Architected IQ: W7 design — remaining industry overlays

**Date:** 29 Dec 2026. **Status:** decisions U1–U14 taken by Claude under W-D20 (27 Dec 2026). **W7a built 29 Dec 2026** (section 6) (owner: "act based on your best knowledge and interest of product to take decisions"), each with its reason. The owner can override any of them. Counsel's review remains the gate for client release, not for building (T10 carries over).

W7 adds the four remaining industry overlays named in W-D4: healthcare; FMCG, retail and consumer goods (one overlay, W-D14); media and entertainment; and manufacturing. They cover the same six markets as BFSI: the US, the EU, the UK, Saudi Arabia, the UAE and Qatar (PROPOSAL section 6). The W5 principles carry over unchanged: an overlay is data, regimes live in the shared registry, overlays raise targets and never weights, "helps meet" and never "compliant", every regulatory statement is a claim, and text is paraphrased and cited.

## 1. What exists

- **One overlay, BFSI-shaped plumbing.** `overlay.ts` resolves any overlay file, but the set-up it reads is BFSI's: entity types, supervisors (each tied to a market), card data, SEC registrant and DORA scope. The contract accepts only `setup.bfsi`; the page asks only the BFSI questions; the report names only the BFSI overlay. W5's principle 1 said W7 would need no engine work; that holds for targets, tags, severity and the compliance view, but not for the set-up questions.
- **Registry coverage.** The shared registry already holds sourced records the new overlays can cite: EU_GDPR, EU_NIS2, EU_CRA, EU_AI_ACT, EU_DATA_ACT, UK_GDPR, UK_NIS, UK_CSR_BILL, US_HIPAA, US_CCPA, US_STATE_PRIVACY, US_DOJ_DSP, SA_NCA_ECC and SA_NCA_CCC. Nothing yet for the GCC data protection laws, health-sector rules in the UK or the GCC, EHDS, or any OT or content-security standard.
- **The 73 controls already fit much of it.** Encryption and keys (SEC-07), logging (SEC-09), data location (SEC-06), privileged access (SEC-03), incidents (SEC-10), recovery (REL-01 to REL-12), elasticity (PERF and REL controls), and suppliers (OPS-02). What they lack are a few sector objects: a register of regulated health data flows, OT-to-cloud segmentation, peak-event readiness, and studio content protection.
- **Not applied today.** For these four industries the report says "Recorded but not applied" (W5d X2 rewrote it truthfully). W7 replaces it industry by industry as each overlay ships.

## 2. Decisions

| # | Decision | Taken | Reason |
|---|---|---|---|
| U1 | **Order** | Engine generalisation first (W7a), then healthcare (W7b), manufacturing (W7c), FMCG and RCG (W7d), media and entertainment (W7e), then one practice-lead review of all four (W7f) | Healthcare is the most regulated and already routes to Sovereign IQ; manufacturing rests on NIS2, the CRA and the Saudi OT controls; FMCG and RCG reuse PCI DSS and privacy law; M&E rests mostly on industry practice, not law, and needs the least sourcing |
| U2 | **Generic set-up questions** | Each overlay file declares its own set-up questions (id, label, single or multiple answer, options, and for regulator-type questions the market of each option). `appliesWhen` refers to those ids. The answers are recorded in `setup.<industry id>`. BFSI moves to the same format with identical results | Keeps principle 1 true from W7 on; the golden files prove BFSI is unchanged |
| U3 | **Cross-sector regional layer** | Privacy and cyber laws that bind every sector (GDPR, UK GDPR, CCPA and the other state laws, the Saudi PDPL, the UAE PDPL, the Qatar PDPPL, NIS2 and the UK NIS Regulations where the sector is in scope) are held once, in `overlays/shared/regional.json`, and each industry overlay includes the parts it needs | One mapping per clause, not four copies that drift. Applied only through an industry overlay, so "other" and public sector keep "not applied". BFSI keeps its own mappings until its next review (no golden churn now; recorded for W8) |
| U4 | **Scores** | Unchanged: overlays raise targets, never weights; overlay controls are planned but kept out of pillar scores (T2, B1, X11) | Two clients with the same answers get the same scores whatever their industry |
| U5 | **Severity** | T8 as amended by X5: one band up only for an answered regime, a binding unconditional clause, and a full fit. Industry standards and certification schemes (HITRUST, IEC 62443, PCI DSS, MPA best practices, TPN, NHS DSPT) never raise severity | A contract or a certification is not law; it still tags the finding and appears in the compliance view |
| U6 | **Healthcare scope** | US: HIPAA Security Rule and Breach Notification Rule; the proposed Security Rule update is shown as pending, never applied. EU: GDPR Art. 9 and NIS2 (healthcare providers are in Annex I); EHDS shown as pending until its dates apply. UK: UK GDPR, the NIS Regulations (health sector), and the NHS Data Security and Protection Toolkit as a contractual standard. GCC: the Saudi PDPL with its health-data rules, the UAE ICT-in-health law (Federal Law No. 2 of 2019) and its local-storage rule, the Abu Dhabi and Dubai health-data standards, and the Qatar PDPPL. Set-up: entity type (provider, payer, life sciences, health technology), whether US covered entity or business associate, and whether patient data is in the cloud | The duties that change cloud posture are data location, access, encryption, audit and breach notice; the set-up questions decide which apply |
| U7 | **Manufacturing scope** | EU: NIS2 (Annex II manufacturing sectors, medium and large), the CRA for makers of products with digital elements (reporting duties from 11 Sep 2026, the rest from 11 Dec 2027, shown with their dates). UK: the NIS Regulations only where an operator is designated; the Cyber Security and Resilience Bill as pending. US: CMMC for defence suppliers (where read at source); NIST SP 800-82 and IEC 62443 as standards. GCC: NCA ECC and the NCA Operational Technology Cybersecurity Controls for Saudi critical infrastructure; others not assessed. Set-up: OT connected to the cloud (yes, no, not known), makes products with digital elements, defence supplier | OT to cloud connectivity is the posture theme the proposal names; the CRA and NIS2 are the binding drivers in the EU |
| U8 | **FMCG and RCG scope** | One overlay (W-D14) with a sub-sector answer (retail, FMCG, both). Privacy law in every market through the shared layer; PCI DSS when card data is in the cloud (shared with BFSI, cited by number only); NIS2 for food production, processing and distribution (Annex II) where the firm is medium or large. Posture themes without a regime: peak-event elasticity and loyalty-data protection | Retail's cloud risk is card data, customer data and peak trading; FMCG adds food-sector NIS2 |
| U9 | **Media and entertainment scope** | Privacy law through the shared layer, including children's data where a service is directed at children (COPPA, where read at source). Content security from industry practice: the MPA Content Security Best Practices and the TPN assessment, both standards that never raise severity. Posture themes: pre-release content protection, delivery at peak and chain of custody for assets | M&E clients are assessed by studios against TPN; that is the question a CIO will be asked |
| U10 | **Overlay controls** | Three to five per overlay, in the existing pillars, unscored (B1, X11), each with maturity anchors, workshop and executive questions, a delivery record and a playbook entry. Ids HC-, MFG-, RCG-, ME- | The same pattern the BFSI review accepted |
| U11 | **Sources and network** | Primary sources only. One request to allow the regulators' and standards bodies' sites for all four overlays; a site that still refuses automated reads is recorded as not assessed, never replaced by a summary (T11) | As for W5; the GCC health and data protection sites are the likeliest gaps |
| U12 | **Licensed standards** | IEC 62443, HITRUST CSF, PCI DSS, ISO 27001 and similar are cited by number only, with no paraphrase of their text | Avoids reproducing licensed text (W5 principle 6) |
| U13 | **Release** | Each overlay ships as a draft. While an applied overlay is a draft, the client edition is held (the W5c gate), and counsel's review of the regulatory text is the release gate | T10 carries over |
| U14 | **One industry per review** | The set-up keeps one industry. A conglomerate (for example a retailer with a pharmacy arm) is reviewed once per industry, or under its main industry with the others listed as not assessed | Combining overlays would double-count shared clauses and complicate the coverage statement; no named opportunity needs it yet |

## 3. Overlay file format (U2)

`overlays/<industry>.json`, checked by `validateOverlay` and the claims check, as for BFSI, with these changes:

- **`setup.questions`:** an ordered list of `{ id, label, kind: 'single' | 'multiple', options: [{ id, label, market? }], unknown?: true, because }`. `market` on an option makes it a regulator-type answer, resolved per market as the BFSI supervisors are (T6, B5). `because` is the phrase printed when the answer is not given and a regime is assumed.
- **`appliesWhen`:** `{ <question id>: [option ids] }`. A question not answered, or answered "not known", applies the regime and marks it assumed.
- **`includes`:** ids of shared regional sections (U3) the overlay applies, such as `gdpr`, `uk-gdpr`, `us-state-privacy`, `sa-pdpl`, `ae-pdpl`, `qa-pdppl`, `nis2`.
- Everything else (regimes, mappings, targets, dependencies, controls, notAssessed, notices) is unchanged.

The contract accepts `setup.<industry>` only for that industry, and checks each answer against the overlay's own options.

## 4. Build steps and tests

| Step | Content | Governed paths |
|---|---|---|
| W7a | Generic set-up format; BFSI migrated; contract, page and report read the overlay's own questions and name; shared-layer loader with no sections yet. Golden files unchanged | None |
| W7b | Healthcare: sourcing, registry records, claims, the shared sections it needs, the overlay file, controls HC-01 to HC-0n, scenarios | Claims register |
| W7c | Manufacturing, as W7b | Claims register |
| W7d | FMCG and RCG, as W7b | Claims register |
| W7e | Media and entertainment, as W7b | Claims register |
| W7f | Practice-lead review of all four (sovereignty and compliance, cloud, and the resilience lead for healthcare), decisions, fixes | Claims register if claims change |

**Tests carried from W5:** every mapping cites a released regime and verified claims; no verdict words; scores identical with and without each overlay; targets rise only where a clause is cited; overlay controls appear only when the overlay applies; the coverage statement names what is not assessed; client editions hold no control or claim ids. **New:** BFSI's results are byte-identical before and after W7a; each new overlay has at least two reference scenarios (one EU or UK, one GCC or US) in both golden files; a shared section is applied once even when two of its regimes map the same control.

## 5. Effect on earlier phases

- **W5 BFSI:** set-up format changes (U2), results do not. Adopting the shared layer is an item for its next review.
- **Sovereign IQ:** new registry records are tagged `assessedBy: ["well-architected-iq"]`, so Sovereign IQ's outputs do not change (as in W5a).
- **Report and page:** "Recorded but not applied" disappears industry by industry; the BFSI-specific wording in the report and page becomes the overlay's own name.
- **Delivery library and playbook:** overlay controls carry their own delivery records in the overlay file (B2), so the library's release is unaffected.

## 6. W7a as built (29 Dec 2026)

- **Overlay file.** `setup` is now `{ intro, questions }`; each question has an id, label, kind (single or multiple), its options, and the phrases the engine and report use (`because`, `becauseNone`, `report`, `reportStyle`, `notGiven`). A per-market question (BFSI's supervisors) resolves per market, and the engine adds "Not known". A question with a `market` is asked and reported only for that market. The overlay also gains `name`.
- **Regimes, mappings and targets.** `appliesWhen` and `notWhen` are maps from question id to answers; `assumeIfOnly` is `{ answers, because }`. The resolver handles multiple answers first, then the "assume if only" checks, then single answers, which is the BFSI order, so the "assumed because" phrases are unchanged.
- **Validator.** Checks the questions (unique ids, kinds, markets, options, no engine-owned "unknown") and every answer a regime, `assumeIfOnly` or `notWhen` names, including that a per-market answer belongs to the regime's market and that a market-only question selects regimes of that market only.
- **Contract.** Accepts `setup.<industry>` for each industry with an overlay, only with that industry, and checks each answer against the overlay's own options. Error texts are as before.
- **Report.** The set-up line and the overlay's name come from the overlay file.
- **Page.** The set-up form is built from each overlay's questions (one fieldset per overlay, shown for its industry); the industry hint lists every overlay and where it applies. Saved files keep their `setup.bfsi`.
- **BFSI.** Migrated to the new format. Every golden file, the 2,639 tests and the 19 browser tests pass unchanged, apart from the page-schema test, which now reads the question list.
- **Not built in W7a.** The shared regional layer (U3) is built with the first overlay that uses it (W7b), so its format is tested against real mappings.


## 7. W7b healthcare as built (29 Dec 2026)

- **Set-up questions.** Organisation type (provider, payer, life sciences, health technology, other); and one question per market: HIPAA role (US), NIS2 size (EU), access to NHS patient data or systems (UK), NCA scope (Saudi Arabia). A blank or Not known answer applies the regimes it selects and marks them assumed.
- **Regimes.**

  | Market | Regime | Held in | Binding | Applies when |
  |---|---|---|---|---|
  | US | HIPAA Security and Breach Notification Rules | registry (`US_HIPAA`) | yes | covered entity or business associate |
  | US | Proposed Security Rule amendments (Jan 2025) | overlay, pending | no | as HIPAA |
  | EU | GDPR (Art. 9, 28, 32, 33, 35) | registry | yes | always |
  | EU | NIS2 (Annex I health sector, Art. 21(2), 23(4)) | registry | yes | provider or life sciences, and medium-sized or larger |
  | EU | European Health Data Space Regulation | overlay, pending | no | always (applies from 26 Mar 2027) |
  | UK | UK GDPR | registry | yes | always |
  | UK | NHS Data Security and Protection Toolkit | overlay | no (assurance standard) | access to NHS patient data or systems |
  | SA | NCA ECC and CCC | registry | yes | in the NCA's scope |

  The UAE and Qatar are recorded and listed as not assessed: their health-data laws could not be read at source (U11).
- **Controls.** HC-01 health data inventory (SEC), HC-02 agreements for every service handling health data (OPS), HC-03 health-data breach notice (SEC), HC-04 clinical continuity (REL). Unscored (U4), with delivery records, playbook entries and offerings like the BFSI controls.
- **Mappings.** 39 mappings, no raised targets. HIPAA implementation specifications marked Addressable are mapped as partial fits, because the rule lets an organisation document an equivalent measure. Full fits that raise severity for an answered HIPAA, GDPR or NIS2 regime: SEC-02, SEC-09, REL-03, HC-02, HC-03, HC-04, SEC-10 (NIS2 Art. 23(4)).
- **Claims.** CLM-SOV-325 to 338 added, each read at source on 29 Dec 2026 (45 CFR Part 164, the Federal Register, GDPR, NIS2, EHDS, the DSPT site); the two status claims (proposed HIPAA rule, DSPT) are volatile with a 90-day review. CLM-SOV-004, 005, 006 and 030 re-read at the Official Journal text and raised from P to V.
- **Scenarios.** WS31 US hospital, WS32 EU pharmaceutical manufacturer with NIS2 size not answered, WS33 UK provider with NHS data in executive mode; golden outputs added, all earlier goldens unchanged.
- **Shared regional layer (U3).** Deferred to W7c, when manufacturing became the third overlay to use the NCA controls; healthcare now takes its NIS2 and NCA mappings from it (section 8), with unchanged results.

## 8. W7c manufacturing and the shared regional layer as built (29 Dec 2026)

- **Shared regional layer (U3).** `overlays/shared/regional.json` holds the clause mappings of cross-sector regimes in sections: `eu-nis2-measures` (NIS2 Art. 21(2) and 23(4)), `sa-nca-ecc` and `sa-nca-ccc`. An overlay lists the sections it applies in `includes` and still declares each regime itself (market, `appliesWhen`, reason), because who is in scope differs by industry. Sections are merged into the overlay's mappings at load; a mapping with the same control, regime and clause is kept once. The validator checks that an included section exists, is listed once and maps a regime the overlay declares. Healthcare moved its NIS2 and NCA mappings to the layer; its golden outputs are unchanged. BFSI keeps its own mappings until its next review (U3); GDPR and the other privacy laws join the layer with FMCG and RCG (W7d), their first second user.
- **Set-up questions.** OT connected to the cloud (all markets); products with digital elements, NIS2 sector and NIS2 size (EU); defence supplier handling FCI or CUI (US); NCA scope (Saudi Arabia).
- **Regimes.**

  | Market | Regime | Held in | Binding | Applies when |
  |---|---|---|---|---|
  | EU | NIS2 (Annex II manufacturing, chemicals and food sectors) | registry | yes | NIS2 sector, and medium-sized or larger |
  | EU | Cyber Resilience Act | registry (`EU_CRA`) | yes; Annex I mapped as not yet binding until 11 Dec 2027 | places products with digital elements on the EU market |
  | UK | Cyber Security and Resilience Bill | registry, pending | no | always (awaiting Royal Assent; the NIS Regulations 2018 do not list manufacturing) |
  | US | CMMC (32 CFR Part 170) | overlay | yes | defence supplier |
  | all | NIST SP 800-82 Rev. 3 | overlay | no (guidance) | always |
  | SA | NCA ECC, CCC and OTCC-1:2022 | registry (ECC, CCC); overlay (OTCC) | yes | in the NCA's scope |

  IEC 62443 is listed as not assessed (licensed, U12). The UAE and Qatar are recorded and listed as not assessed.
- **Controls.** MFG-01 OT-to-cloud boundary (SEC), MFG-02 remote access to plant systems (SEC), MFG-03 connected-product security and CRA reporting (OPS), MFG-04 plant recovery and production without the cloud (REL). Unscored, with delivery records and playbook entries. The OT-to-cloud mapping is dropped when the set-up says OT is not connected to the cloud (`notWhen`).
- **Severity.** Full fits that can raise severity for an answered regime: MFG-03 (CRA Art. 14 reporting) and MFG-02 (OTCC 2-2-1-7), plus the shared NIS2 Art. 23(4) mapping. CRA Annex I mappings are `binding: false` until 11 December 2027; NIST SP 800-82 never raises.
- **Claims.** CLM-SOV-339 to 348 read at source on 29 Dec 2026 (CRA and NIS2 at the Official Journal, 32 CFR Part 170 at govinfo, the DFARS rule through the Federal Register API, NIST SP 800-82 at csrc.nist.gov, OTCC-1:2022 at nca.gov.sa). CLM-SOV-064, 065 (CRA dates and Art. 14) and 020 (NIS2 Art. 2(1)) re-read and raised from S to V. The CMMC phase-in and NIST SP 800-82 claims are volatile (90-day review).
- **Scenarios.** WS34 EU machinery maker with connected products, WS35 Saudi petrochemical plant in executive mode, WS36 US defence supplier with OT not connected to the cloud; golden outputs added, earlier goldens unchanged.
- **For W7f.** Whether MFG-01 should be marked not applicable, rather than only losing its mappings, when OT is not connected to the cloud.
