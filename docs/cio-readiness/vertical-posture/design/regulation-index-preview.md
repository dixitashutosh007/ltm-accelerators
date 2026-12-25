# Regulation index preview (V0): computed from the current applicability rules

**Date:** 25 Dec 2026  **Author:** `industry-verticals-lead` (AI practice-lead agent). I advise; I do not sign off. Internal consultant use only. This file is design evidence, not legal advice; counsel reviews every regulatory statement before external use.

**Superseded by V1 (25 Dec 2026).** The built index is `packages/engine-core/test/golden/industry-posture-index.json`, produced by `buildRegulationIndex()` in `packages/engine-core/src/industry-posture/` over 25 profiles, after the logic fixes R1, R3, R4, R5, R7 and R14. What changed is in [V1-golden-diffs.md](V1-golden-diffs.md). This preview is kept as the V0 record.

**What this is.** The index the V1 build will produce, computed now by running the engine's own applicability evaluator over a set of sector and jurisdiction profiles. Nothing here is hand-tagged. Sovereign IQ grades come from `evaluateSovereignIqV4` (engine 4.9.0; registry 1.1.0, status 25 Oct 2026). Resilience IQ grades (obligations registry 1.0.0, status 28 Oct 2026) come from the Sovereign IQ grade where the record says `source: sovereign_registry`. Where it says `resilience_record`, its own rules are run through the exported `evaluateCondition` over the same facts and registry predicates, first match wins, which is what `test/resilience-iq-content.test.ts` does.

**How it was run.** The throwaway script is `/tmp/claude-0/s/223686591026/scratchpad/index.ts`. It loads TypeScript through a resolve hook (`register.mjs`, `hooks.mjs` in the same folder), with no new dependency. The raw output is `index-out.json` in the same folder: 314 rows, each with profile, jurisdiction, regime, grade and the rule that fired. V1 turns the script into `scripts/build-regulation-index.ts` plus a CI drift test (DESIGN.md section 6).

## 1. Method

1. **Profiles.** Nine sector profiles across the four verticals, each run in eight jurisdictions (EU, UK, US, SG, AU, IN, HK, JP). Every profile is a large group: 250 or more staff, EUR 1bn to 10bn turnover, balance sheet over EUR 43m. It has an entity in the jurisdiction and holds personal data of people there, and it runs on AWS and Azure. Its AI use is internal (B4 `deployer_internal`). EU profiles have entities in Germany and France (A6 `DE`, `FR`), so the national schemes can show. US profiles are in California and New York (A7).
2. **Two tiers per profile.**
   - *Sector only:* A3 sector and footprint only. B1 entity flags and B3 critical-infrastructure regimes are `unknown`. This tier answers "what does the sector alone tell us?", which is what an industry brief can say before any client data exists.
   - *Typical entity:* the B1 flags and B3 or B2 answers a typical regulated entity of that sector would give in that jurisdiction (listed in section 2). This tier is what a brief shows as "if you are a licensed bank in Singapore, these apply".
3. **Baseline.** The same footprint with sector `other` and no flags. A regime is **sector-driven** for a profile and jurisdiction when its grade in either tier is higher than the baseline's (order: not applicable < advisory < likely, confirm < applies). Regimes the baseline also gets, such as GDPR, PDPA, CLOUD Act and CERT-In, are **horizontal**. A brief lists them once and does not present them as industry obligations.
4. **Cell legend.** A = applies; L = likely, confirm; adv = advisory; empty = not sector-driven. "A (L)" means *typical entity* gives A and *sector only* gives L; "– (L)" means the typical entity gets nothing while sector-only gets L. `RES:` marks a Resilience IQ obligations record.

## 2. Profiles

| Profile | Vertical | A3 `org.sector` | Data classes (D1) | Typical-entity answers (B1 flags; B2; B3) |
|---|---|---|---|---|
| `bfsi.bank` | BFSI | `banking` | personal, financial | EU `eu_credit_institution`; UK `uk_pra_regulated`; US `us_glba_fi`, `us_nydfs_licensed`, `us_sec_registrant`, `us_federal_banking_supervised` (a Resilience IQ REG-02 value, not yet a B1 option); SG `sg_mas_licensed`; AU `au_apra_regulated`; HK `hk_hkma_authorised`; IN and JP `none` (no B1 option exists for an Indian or Japanese bank) |
| `bfsi.insurer` | BFSI | `insurance` | personal, special, financial | EU `eu_insurer`; UK `uk_pra_regulated`; US `us_glba_fi`, `us_nydfs_licensed`; SG `sg_mas_licensed`; AU `au_apra_regulated`; IN `in_sebi_irdai_regulated`; HK and JP `none` |
| `hls.provider` | Healthcare and life sciences | `health` | personal, special | US `us_hipaa_covered_or_ba`; B3 `unknown` in UK and AU |
| `hls.lifesci` | Healthcare and life sciences | `health` | personal, special, proprietary | EU `digital_product_vendor_eu`; US `us_hipaa_covered_or_ba` |
| `ps.body` | Public sector | `public_administration` | personal, special, government | `public_sector_body` everywhere |
| `ps.supplier` | Public sector (supplier) | `ict_service_management_b2b` | personal, government | `cloud_or_data_processing_provider` everywhere; US adds `us_federal_cloud_supplier` |
| `tem.energy` | Telecom, energy and manufacturing | `energy` | personal, ot_ci | `critical_infrastructure_operator`; B3 UK `uk_nis_oes`, AU `au_soci_responsible_entity`, SG `sg_cii_owner` |
| `tem.telecom` | Telecom, energy and manufacturing | `digital_infrastructure` (no telecom option exists yet) | personal, ot_ci | `critical_infrastructure_operator`; B2 special type `public_ecomms` (EU); B3 UK `none` (telecoms are outside UK NIS), AU `au_soci_responsible_entity`, SG `sg_cii_owner` |
| `tem.manufacturing` | Telecom, energy and manufacturing | `manufacturing_critical` | personal, proprietary, ot_ci | EU `digital_product_vendor_eu` |

## 3. Results by profile (sector-driven regimes only)

#### Bank (`bfsi.bank`, Sovereign IQ A3 = `banking`)

| Regime | EU | UK | US | SG | AU | IN | HK | JP |
|---|---|---|---|---|---|---|---|---|
| EU_NIS2 | adv (A) |  |  |  |  |  |  |  |
| EU_DORA | A (L) |  |  |  |  |  |  |  |
| RES:EU_DORA | A (L) |  |  |  |  |  |  |  |
| UK_OPRES |  | A (L) |  |  |  |  |  |  |
| UK_PRA_SS2_21 |  | A (–) |  |  |  |  |  |  |
| UK_CTP |  | adv (–) |  |  |  |  |  |  |
| RES:UK_OPRES |  | A (L) |  |  |  |  |  |  |
| US_GLBA |  |  | A (L) |  |  |  |  |  |
| US_NYDFS_500 |  |  | A (–) |  |  |  |  |  |
| US_SEC_CYBER |  |  | A (–) |  |  |  |  |  |
| RES:US_NYDFS_500 |  |  | A (–) |  |  |  |  |  |
| RES:US_FFIEC_BCM |  |  | A (L) |  |  |  |  |  |
| SG_MAS_TRM |  |  |  | A (L) |  |  |  |  |
| RES:SG_MAS_BCM |  |  |  | A (L) |  |  |  |  |
| RES:SG_MAS_TRM |  |  |  | A (L) |  |  |  |  |
| AU_APRA_CPS230 |  |  |  |  | A (L) |  |  |  |
| AU_APRA_CPS234 |  |  |  |  | A (L) |  |  |  |
| AU_SOCI |  |  |  |  | L |  |  |  |
| RES:AU_APRA_CPS230 |  |  |  |  | A (L) |  |  |  |
| HK_HKMA |  |  |  |  |  |  | adv (–) |  |

Horizontal (also apply to the baseline, not sector-driven): EU_GDPR, EU_AI_ACT, EU_DATA_ACT, US_CLOUD_ACT, US_FISA_702, UK_GDPR, US_DOJ_DSP, US_CCPA, SG_PDPA, AU_PRIVACY, IN_DPDP, IN_CERT_IN, HK_PDPO, JP_APPI

#### Insurer (`bfsi.insurer`, Sovereign IQ A3 = `insurance`)

| Regime | EU | UK | US | SG | AU | IN | HK | JP |
|---|---|---|---|---|---|---|---|---|
| EU_DORA | A (L) |  |  |  |  |  |  |  |
| RES:EU_DORA | A (L) |  |  |  |  |  |  |  |
| UK_OPRES |  | A (L) |  |  |  |  |  |  |
| UK_PRA_SS2_21 |  | A (–) |  |  |  |  |  |  |
| UK_CTP |  | adv (–) |  |  |  |  |  |  |
| RES:UK_OPRES |  | A (L) |  |  |  |  |  |  |
| US_GLBA |  |  | A (L) |  |  |  |  |  |
| US_NYDFS_500 |  |  | A (–) |  |  |  |  |  |
| RES:US_NYDFS_500 |  |  | A (–) |  |  |  |  |  |
| SG_MAS_TRM |  |  |  | A (L) |  |  |  |  |
| RES:SG_MAS_BCM |  |  |  | A (L) |  |  |  |  |
| RES:SG_MAS_TRM |  |  |  | A (L) |  |  |  |  |
| AU_APRA_CPS230 |  |  |  |  | A (L) |  |  |  |
| AU_APRA_CPS234 |  |  |  |  | A (L) |  |  |  |
| AU_SOCI |  |  |  |  | L |  |  |  |
| RES:AU_APRA_CPS230 |  |  |  |  | A (L) |  |  |  |
| IN_SEBI_IRDAI |  |  |  |  |  | adv (–) |  |  |

Horizontal (also apply to the baseline, not sector-driven): EU_GDPR, EU_AI_ACT, EU_DATA_ACT, US_CLOUD_ACT, US_FISA_702, UK_GDPR, US_DOJ_DSP, US_CCPA, SG_PDPA, AU_PRIVACY, IN_DPDP, IN_CERT_IN, HK_PDPO, JP_APPI

#### Healthcare provider (`hls.provider`, Sovereign IQ A3 = `health`)

| Regime | EU | UK | US | SG | AU | IN | HK | JP |
|---|---|---|---|---|---|---|---|---|
| EU_NIS2 | A |  |  |  |  |  |  |  |
| FR_SECNUMCLOUD | adv |  |  |  |  |  |  |  |
| DE_C5 | adv |  |  |  |  |  |  |  |
| UK_NIS |  | L |  |  |  |  |  |  |
| US_HIPAA |  |  | A (L) |  |  |  |  |  |
| AU_SOCI |  |  |  |  | L |  |  |  |

Horizontal (also apply to the baseline, not sector-driven): EU_GDPR, EU_AI_ACT, EU_DATA_ACT, US_CLOUD_ACT, US_FISA_702, UK_GDPR, US_DOJ_DSP, US_CCPA, SG_PDPA, AU_PRIVACY, IN_DPDP, IN_CERT_IN, HK_PDPO, JP_APPI

#### Pharma or medical-device maker (`hls.lifesci`, Sovereign IQ A3 = `health`)

| Regime | EU | UK | US | SG | AU | IN | HK | JP |
|---|---|---|---|---|---|---|---|---|
| EU_NIS2 | A |  |  |  |  |  |  |  |
| EU_CRA | adv (–) |  |  |  |  |  |  |  |
| FR_SECNUMCLOUD | adv |  |  |  |  |  |  |  |
| DE_C5 | adv |  |  |  |  |  |  |  |
| UK_NIS |  | L |  |  |  |  |  |  |
| US_HIPAA |  |  | A (L) |  |  |  |  |  |
| AU_SOCI |  |  |  |  | L |  |  |  |

Horizontal (also apply to the baseline, not sector-driven): EU_GDPR, EU_AI_ACT, EU_DATA_ACT, US_CLOUD_ACT, US_FISA_702, UK_GDPR, US_DOJ_DSP, US_CCPA, SG_PDPA, AU_PRIVACY, IN_DPDP, IN_CERT_IN, HK_PDPO, JP_APPI

#### Public-sector body (`ps.body`, Sovereign IQ A3 = `public_administration`)

| Regime | EU | UK | US | SG | AU | IN | HK | JP |
|---|---|---|---|---|---|---|---|---|
| EU_NIS2 | L |  |  |  |  |  |  |  |
| EU_CSF_SEAL | adv (–) |  |  |  |  |  |  |  |
| FR_SECNUMCLOUD | adv (–) |  |  |  |  |  |  |  |
| DE_C5 | adv (–) |  |  |  |  |  |  |  |

Horizontal (also apply to the baseline, not sector-driven): EU_GDPR, EU_AI_ACT, EU_DATA_ACT, US_CLOUD_ACT, US_FISA_702, UK_GDPR, US_DOJ_DSP, US_CCPA, SG_PDPA, AU_PRIVACY, IN_DPDP, IN_CERT_IN, HK_PDPO, JP_APPI

#### Cloud or IT supplier to government (`ps.supplier`, Sovereign IQ A3 = `ict_service_management_b2b`)

| Regime | EU | UK | US | SG | AU | IN | HK | JP |
|---|---|---|---|---|---|---|---|---|
| EU_NIS2 | A |  |  |  |  |  |  |  |
| EU_DATA_ACT | A (adv) |  |  |  |  |  |  |  |
| UK_CSR_BILL |  | adv |  |  |  |  |  |  |
| US_FEDRAMP |  |  | adv (–) |  |  |  |  |  |

Horizontal (also apply to the baseline, not sector-driven): EU_GDPR, EU_AI_ACT, US_CLOUD_ACT, US_FISA_702, UK_GDPR, US_DOJ_DSP, US_CCPA, SG_PDPA, AU_PRIVACY, IN_DPDP, IN_CERT_IN, HK_PDPO, JP_APPI

#### Energy utility (`tem.energy`, Sovereign IQ A3 = `energy`)

| Regime | EU | UK | US | SG | AU | IN | HK | JP |
|---|---|---|---|---|---|---|---|---|
| EU_NIS2 | A |  |  |  |  |  |  |  |
| FR_SECNUMCLOUD | adv (–) |  |  |  |  |  |  |  |
| UK_NIS |  | A (L) |  |  |  |  |  |  |
| UK_CSR_BILL |  | adv (–) |  |  |  |  |  |  |
| SG_CYBERSECURITY_ACT |  |  |  | A (–) |  |  |  |  |
| AU_SOCI |  |  |  |  | A (L) |  |  |  |

Horizontal (also apply to the baseline, not sector-driven): EU_GDPR, EU_AI_ACT, EU_DATA_ACT, US_CLOUD_ACT, US_FISA_702, UK_GDPR, US_DOJ_DSP, US_CCPA, SG_PDPA, AU_PRIVACY, IN_DPDP, IN_CERT_IN, HK_PDPO, JP_APPI

#### Telecoms operator (`tem.telecom`, Sovereign IQ A3 = `digital_infrastructure`)

| Regime | EU | UK | US | SG | AU | IN | HK | JP |
|---|---|---|---|---|---|---|---|---|
| EU_NIS2 | A |  |  |  |  |  |  |  |
| FR_SECNUMCLOUD | adv (–) |  |  |  |  |  |  |  |
| UK_NIS |  | – (L) |  |  |  |  |  |  |
| UK_CSR_BILL |  | adv |  |  |  |  |  |  |
| SG_CYBERSECURITY_ACT |  |  |  | A (–) |  |  |  |  |
| AU_SOCI |  |  |  |  | A (L) |  |  |  |

Horizontal (also apply to the baseline, not sector-driven): EU_GDPR, EU_AI_ACT, EU_DATA_ACT, US_CLOUD_ACT, US_FISA_702, UK_GDPR, US_DOJ_DSP, US_CCPA, SG_PDPA, AU_PRIVACY, IN_DPDP, IN_CERT_IN, HK_PDPO, JP_APPI

#### Manufacturer (machinery, electronics, vehicles) (`tem.manufacturing`, Sovereign IQ A3 = `manufacturing_critical`)

| Regime | EU | UK | US | SG | AU | IN | HK | JP |
|---|---|---|---|---|---|---|---|---|
| EU_NIS2 | A |  |  |  |  |  |  |  |
| EU_CRA | adv (–) |  |  |  |  |  |  |  |

Horizontal (also apply to the baseline, not sector-driven): EU_GDPR, EU_AI_ACT, EU_DATA_ACT, US_CLOUD_ACT, US_FISA_702, UK_GDPR, US_DOJ_DSP, US_CCPA, SG_PDPA, AU_PRIVACY, IN_DPDP, IN_CERT_IN, HK_PDPO, JP_APPI

## 4. Resilience IQ obligations that apply (typical entity)

| Profile | EU | UK | US | SG | AU | IN | HK | JP |
|---|---|---|---|---|---|---|---|---|
| `bfsi.bank` | EU_DORA A | UK_OPRES A | US_NYDFS_500 A, US_FFIEC_BCM A | SG_MAS_BCM A, SG_MAS_TRM A | AU_APRA_CPS230 A |  |  |  |
| `bfsi.insurer` | EU_DORA A | UK_OPRES A | US_NYDFS_500 A | SG_MAS_BCM A, SG_MAS_TRM A | AU_APRA_CPS230 A |  |  |  |
| `hls.provider` |  |  |  |  |  |  |  |  |
| `hls.lifesci` |  |  |  |  |  |  |  |  |
| `ps.body` |  |  |  |  |  |  |  |  |
| `ps.supplier` |  |  |  |  |  |  |  |  |
| `tem.energy` |  |  |  |  |  |  |  |  |
| `tem.telecom` |  |  |  |  |  |  |  |  |
| `tem.manufacturing` |  |  |  |  |  |  |  |  |

All seven Resilience IQ records are financial sector. No healthcare, public-sector, energy, telecom or manufacturing profile gets a resilience obligation in any jurisdiction, as PLAN.md records.

## 5. Number of sector-driven regimes (typical entity, any grade above not applicable)

Counts include Resilience IQ records, so a Resilience IQ record that reads a Sovereign IQ regime (for example `RES:EU_DORA`) counts again.

| Profile | EU | UK | US | SG | AU | IN | HK | JP |
|---|---|---|---|---|---|---|---|---|
| `bfsi.bank` | 3 | 4 | 5 | 3 | 4 | 0 | 1 | 0 |
| `bfsi.insurer` | 2 | 4 | 3 | 3 | 4 | 1 | 0 | 0 |
| `hls.provider` | 3 | 1 | 1 | 0 | 1 | 0 | 0 | 0 |
| `hls.lifesci` | 4 | 1 | 1 | 0 | 1 | 0 | 0 | 0 |
| `ps.body` | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `ps.supplier` | 2 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| `tem.energy` | 2 | 2 | 0 | 1 | 1 | 0 | 0 | 0 |
| `tem.telecom` | 2 | 1 | 0 | 1 | 1 | 0 | 0 | 0 |
| `tem.manufacturing` | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

**Reading.** BFSI is covered in the EU, UK, US, SG and AU. HK has one advisory entry and India and Japan have nothing sector-specific for banks. Outside BFSI, only the EU has more than one sector-driven entry per profile, and Japan has none for any vertical. Today the industry brief can be substantive for BFSI in five markets and for every vertical in the EU. Elsewhere, until V2 lands, the brief has to say plainly that the obligations are not assessed.

## 6. Surprises and defects (for `sovereignty-compliance-lead` and `resilience-lead` to review)

Each item gives what the engine does, why it is a surprise, and the minimal fix proposed for V1 (rule data only, no scoring change). Every fix changes the golden files only for archetypes with that sector or footprint. "Verification" gives the status of the legal point (DESIGN.md section 0.1).

| # | What the engine does | Why it is a surprise | Minimal fix proposed | Verification |
|---|---|---|---|---|
| R1 | **UK telecoms operator, sector only: UK NIS "likely, confirm"** (`UK_NIS.2`, because A3 `digital_infrastructure` includes telecoms in its label) | Telecoms providers subject to Communications Act 2003 ss.105A–105C are excluded from the NIS duties (2020 amendment to the NIS Regulations); the UK digital-infrastructure essential services are TLD registries, DNS and IXPs. The telecom duty is the Telecommunications (Security) Act 2021 regime, which is not in the registry. A false positive and a missed obligation together | Add a `telecom` value to A3 (V-D3). Leave it out of `UK_NIS.2`. Add it to the `nis2_annex_i` predicate, `AU_SOCI.2`, the B3 trigger and the NIS2 size rules wherever `digital_infrastructure` stands for telecoms. Add the UK TSA regime (gap G-TEM-1, DESIGN.md section 10) | S (search results quoting SI 2020/1245 and Ofcom NIS guidance 2023) |
| R2 | **EU telecoms: the plan lists "EU EECC Art. 40" as missing** | NIS2 Art. 43 deleted EECC Articles 40 and 41 with effect from 18 Oct 2024; electronic-communications security now sits under NIS2, which the registry holds (`EU_NIS2.5` fires for `public_ecomms`). Not a gap. PLAN.md should be corrected | None in the registry; correct PLAN.md's gap list. The brief explains that NIS2 replaced EECC Art. 40 for telecoms | S |
| R3 | **Public-sector body, sector only: no SEAL, SecNumCloud or C5 advisory** (`EU_CSF_SEAL.1`, `FR_SECNUMCLOUD.1` and `DE_C5.2` key on the B1 flag `public_sector_body` only) | A3 `public_administration` already says the client is public sector; the brief (sector only) misses three advisory schemes | Change each rule's flag test to `any: [flag public_sector_body, org.sector eq public_administration]`. Grade unchanged (advisory) | Registry reasons already sourced (V or S per rule); logic change only |
| R4 | **Hong Kong bank, sector only: nothing; authorised institution: HKMA advisory only** | Every other BFSI market has a sector-only "likely, confirm" rule (UK_OPRES.3, US_GLBA.2, SG_MAS_TRM.2, AU_APRA_CPS230.2). HK has none, so a brief for HK banking shows no sector regime | Add `HK_HKMA.2` likely_confirm when `org.establishments includes hk` and `org.sector in [banking]`. Keep the authorised-institution grade (advisory) for `sovereignty-compliance-lead` to reconsider, since the reason says the modules are not yet mapped | Logic only; HKMA content already in registry (CLM-SOV-180) |
| R5 | **UK bank or insurer, sector only: PRA SS2/21 not shown** (flag `uk_pra_regulated` only) | Inconsistent with `UK_OPRES.3`, which gives "likely, confirm" from sector and a UK entity | Add `UK_PRA_SS2_21.2` likely_confirm: UK establishment and `org.sector in [banking, insurance]` | Logic only |
| R6 | **India bank: nothing sector-driven** | `IN_RBI_PAYMENT` covers payment operators only, and B1 has no flag for an RBI-regulated bank. RBI's IT Governance Directions (in force 1 Apr 2024) and IT Outsourcing Directions (1 Oct 2023) are not in the registry. G1 already plans Indian resilience obligations | New B1 flag `in_rbi_regulated_entity`; new regime (gap G-BFSI-1) with a sector-only "likely, confirm" rule (IN entity and banking) | S |
| R7 | **Manufacturer with digital products in the EU: CRA "advisory" only** | The registry's own dates say Art. 14 manufacturer reporting has been in force since 11 Sep 2026. On the review date (25 Dec 2026) a reporting duty applies, so "advisory" understates it | `sovereignty-compliance-lead` to decide: grade `EU_CRA.1` "likely, confirm" (the flag does not prove the products are in scope), with the reason dated | Registry dates (CLM-SOV-064, -065) |
| R8 | **EU bank: NIS2 "applies" from sector only and "advisory" as a licensed credit institution** | Expected, not a defect: `EU_NIS2.7` (DORA as sector-specific law, NIS2 Art. 4) fires before the sector-and-size rule. The brief must use the typical-entity tier for banks, or it would tell a bank NIS2 applies in full | Brief rule (DESIGN.md 3.3): where the tiers differ, show the typical-entity grade with the condition ("if you are a licensed credit institution") and the sector-only grade as the fallback | Registry (V/S) |
| R9 | **Insurer: no NIS2** | Correct: insurance is not an NIS2 Annex I or II sector. Shown here so nobody "fixes" it | None | S (NIS2 Annexes, as cited on A3) |
| R10 | **US healthcare: HIPAA only; US energy and telecoms: nothing; US public-sector body: nothing** | NERC CIP (bulk electric system), FISMA for federal agencies and GovRAMP for state suppliers are absent; CIRCIA is pending | Content gaps G-TEM-3, G-PS-4, G-PS-6 and G-TEM-5 (DESIGN.md section 10) | S |
| R11 | **Healthcare: nothing sector-driven in SG, IN, HK or JP; UK only UK NIS "likely, confirm"; EU without the national health-hosting rules** | No NHS DSPT, no France HDS (the registry has a SecNumCloud *advisory* for French health, but the obligation for hosting health data in France is HDS certification), no AU My Health Records Act s.77 residency rule | Content gaps G-HLS-4 to G-HLS-7 | S |
| R12 | **Japan: no sector regime in any vertical** | Only APPI (horizontal). FISC guidelines are voluntary but FSA refers to them in supervision | Coverage statement names Japan as "privacy only". Gap G-BFSI-4 is low priority | S |
| R13 | **No resilience obligations outside finance** | As recorded in PLAN.md | V2: healthcare, public sector and critical infrastructure resilience records (DESIGN.md section 10) | n/a |
| R14 | **`us_federal_banking_supervised` is used by a Resilience IQ rule but is not a Sovereign IQ B1 option** | A Sovereign IQ run can never set it, so `US_FFIEC_BCM.1` fires only from a Resilience IQ answer (REG-02). The index needs the fact to come from one question bank | V4: the Engagement record carries the entity flags once (DESIGN.md 7.2), or B1 gains the option | Registry inspection |

## 7. What V1 must add to make this a CI test

- The profiles in section 2 become a versioned data file, `profiles.json`, validated against `regulation-index.schema.json`. Every profile and every typical-entity answer needs a one-line reason the practice lead signs.
- The build writes `regulation-index.json` (schema in this folder). The CI test re-runs the build and fails when the committed index differs, so a registry change that moves a sector's regimes cannot merge without an updated index and a review.
- A second test fails when an A3 value that is a sector (not `other` or `unknown`) has no profile, or when a regime has a rule on `org.sector` or a sector predicate that no profile reaches. That catches a dead sector rule.
