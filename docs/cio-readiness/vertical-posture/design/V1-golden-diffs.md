# Industry Posture V1: golden diffs and rule changes

**Date:** 25 Dec 2026  **Author:** `industry-verticals-lead` (AI practice-lead agent). I advise; I do not sign off. `sovereignty-compliance-lead` reviews every Sovereign IQ rule change below; the practice lead reviews the golden diffs (AGENT.md rule 3). Internal consultant use only; nothing here is legal advice.

**Owner decisions applied:** VQ-2 (FinOps IQ telecom split), VQ-8 (logic fixes R1, R3, R4, R5, R7 as rule data), VQ-10 (R14: B1 option). No new regulatory claim was added: every new or changed rule cites claims already in the register. V2 adds content.

## 1. Sovereign IQ rule and question changes (registry 1.1.0 → 1.2.0; questions 4.3.0 → 4.4.0; engine stays 4.9.0, no code change)

| Fix | Change (rule data only) | Claims cited | Rule verification |
|---|---|---|---|
| R1 | A3 gains `telecom` ("Telecommunications (fixed, mobile and satellite networks and services)"); `digital_infrastructure` drops "telecoms" from its label and its help text points telecoms providers to the new option. `telecom` added to predicate `nis2_annex_i` (so also `nis2_sector`, the NIS2 size rules EU_NIS2.8 to .10, the B2 trigger and the NIS2 entity class), to `AU_SOCI.2` and to the B3 trigger. Kept out of `UK_NIS.2`, `UK_CSR_BILL.1` and `EU_NIS2.1` (the Art. 26(1)(b) list of non-EU digital providers does not name public electronic communications) | Unchanged: CLM-SOV-020 to -023 (NIS2), CLM-SOV-155 (SOCI) | Unchanged; `AU_SOCI.2` note records the change |
| R3 | `EU_CSF_SEAL.1`, `FR_SECNUMCLOUD.1` and `DE_C5.2`: the flag test becomes `any: [ent.flags includes public_sector_body, org.sector eq public_administration]`. Grades and reasons unchanged | Unchanged: CLM-SOV-067, -070, -071, -075 | Unchanged (DE_C5.2 stays UNSOURCED, consultant-only); notes record the change |
| R4 | New `HK_HKMA.2`: `likely_confirm` when `org.establishments includes hk` and `org.sector in [banking]`. `HK_HKMA.1` (authorised institution, advisory) still fires first | CLM-SOV-180 | S (from CLM-SOV-180) |
| R5 | New `UK_PRA_SS2_21.2`: `likely_confirm` when `org.establishments includes uk` and `org.sector in [banking, insurance]`, consistent with `UK_OPRES.3` | CLM-SOV-088 | V (from CLM-SOV-088) |
| R7 | `EU_CRA.1`: `advisory` → `likely_confirm`. Reason dated: "As of 25 Dec 2026, manufacturers' reporting ... (Art. 14) has applied since 11 Sep 2026, also for products placed on the market before then; the full Act applies from 11 Dec 2027. Confirm that your products are in scope." `likely_confirm`, not `applies`, because the B1 flag ("we sell software or connected products in the EU") does not prove the products are products with digital elements in scope | CLM-SOV-064, -065 (unchanged) | S, checked 25 Dec 2026 |
| R14 | B1 gains `us_federal_banking_supervised` ("Bank supervised by the Federal Reserve, FDIC or OCC"), the fact `US_FFIEC_BCM.1` (Resilience IQ) already reads. B1's basis adds the FFIEC BCM booklet as applied by SR 19-13, FIL-71-2019 and OCC 2019-57, the sources of CLM-RES-094 and CLM-RES-095 (already in the register; the question bank's basis carries citations, not claim IDs) | — (question option, no rule) | — |

Also updated: `docs/cio-readiness/sovereign-iq/design/facts.schema.json` (the `sector` and `entFlag` enums) and the page's question file `Accelerators/assets/sovereign-iq/questions.json` (`npm run build:sovereign-iq-questions`).

## 2. Golden diffs

| Golden | What changed | Why |
|---|---|---|
| `test/golden/sovereign-iq-v4.json` | All 10 outputs (5 archetypes × 2 modes): `versions.registry` 1.1.0 → 1.2.0 and `versions.questionSet` 4.3.0 → 4.4.0. **No grade, rule, score, finding or cost changed** | No archetype meets a changed rule: ARC1 (EU bank) and ARC2 (UK insurer, PRA flag; `UK_PRA_SS2_21.1` fires first) are unaffected; ARC3 (`digital_infrastructure`, US and EU) is not a telecoms operator; ARC4 (banking with an HK entity) holds `hk_hkma_authorised`, so `HK_HKMA.1` fires first; ARC5 (`ict_service_management_b2b`) reads none of the changed rules; no archetype is public administration or holds `digital_product_vendor_eu` |
| `test/golden/finops-iq-v3.json` | All 12 outputs: `versions.engine` 3.6.3 → 3.6.4. Nothing else | VQ-2 changes the request contract (two new sector values, one retired), so the engine takes a patch version. FinOps IQ never scores sector. The same version appears in `docs/cio-readiness/finops-iq/CONSULTANT_PLAYBOOK.md` (`npm run build:finops-iq-playbook`) and in the two FinOps IQ handler specs |
| `test/golden/industry-posture-index.json` | New: 792 entries over 25 profiles × 8 jurisdictions (120 sector-driven) | The V1 regulation index (section 3) |

### Test changes that are not goldens

- `test/sovereign-iq-v4.test.ts`: the rule count is 96 (was 94: `HK_HKMA.2` and `UK_PRA_SS2_21.2`). The random corpus of 300 questionnaires now leaves out the two options added after the S4 calibration (`telecom`, `us_federal_banking_supervised`), so adding an option does not reshuffle the approved corpus. Without this, the corpus shifts and sample 140 (A3 `food`, B1 `dora_ctpp_designated`, `uk_pra_regulated`, `ict_provider_to_eu_fs`) fails the S4 invariant "no single workshop answer moves maturity by more than 20 points over at least 5 controls": B5, X1 and G2 each move it by 25. That sample meets none of the V1 rule changes. Its five required controls weigh 2, 1, 2, 1, 2, so one weight-2 control is a quarter of the score. **The invariant holds for the approved corpus but is not a general property of the engine**; see item 4 in section 4.
- New `test/industry-posture.test.ts` (37 tests, DESIGN 6.2): taxonomy; crosswalk completeness, labels, targets and `regulatoryUse` sync; FinOps IQ VQ-2; schemas (ajv 2020 as the other engine tests use it); drift; index derivation and versions; coverage; dead sector rules; claims; expected membership per vertical.

## 3. The index (typical entity or sector only, sector-driven regimes only)

Sector-driven regimes per in-scope vertical (count of distinct regimes, Resilience IQ records counted separately):

| Vertical | EU | UK | US | SG | AU | IN | HK | JP |
|---|---|---|---|---|---|---|---|---|
| BFSI | 3 | 4 | 5 | 3 | 4 | 2 | 1 | 0 |
| Healthcare and life sciences | 4 | 1 | 1 | 0 | 1 | 0 | 0 | 0 |
| Public sector (bodies and suppliers) | 5 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| Telecom, energy and manufacturing | 3 | 2 | 0 | 1 | 1 | 0 | 0 | 0 |

- **BFSI:** EU: DORA, NIS2, RES:EU_DORA. UK: UK_OPRES, UK_PRA_SS2_21, UK_CTP, RES:UK_OPRES. US: US_GLBA, US_NYDFS_500, US_SEC_CYBER, RES:US_NYDFS_500, RES:US_FFIEC_BCM. SG: SG_MAS_TRM, RES:SG_MAS_BCM, RES:SG_MAS_TRM. AU: AU_APRA_CPS230, AU_APRA_CPS234, AU_SOCI, RES:AU_APRA_CPS230. IN: IN_RBI_PAYMENT (payments), IN_SEBI_IRDAI (insurers, market infrastructure). HK: HK_HKMA. JP: none.
- **Healthcare and life sciences:** EU: NIS2, FR_SECNUMCLOUD, DE_C5, EU_CRA (device makers). UK: UK_NIS. US: US_HIPAA. AU: AU_SOCI.
- **Public sector:** EU: NIS2, EU_CSF_SEAL, FR_SECNUMCLOUD, DE_C5 (bodies), EU_DATA_ACT (suppliers). UK: UK_CSR_BILL (suppliers). US: US_FEDRAMP (suppliers).
- **Telecom, energy and manufacturing:** EU: NIS2, FR_SECNUMCLOUD, EU_CRA. UK: UK_NIS (energy, water; not telecoms), UK_CSR_BILL. SG: SG_CYBERSECURITY_ACT. AU: AU_SOCI.
- **Not covered** (in-scope vertical with no sector-driven regime; a brief says "not assessed"): BFSI in JP; healthcare in SG, IN, HK, JP; public sector in SG, AU, IN, HK, JP; TEM in US, IN, HK, JP.

**What V1 changed against the V0 preview:** UK telecoms no longer get UK NIS or the UK Bill (R1); Australian telecoms keep SOCI; EU public bodies get SEAL, SecNumCloud and C5 from sector alone (R3); a Hong Kong bank shows HKMA "likely, confirm" from sector alone (R4); UK banks and insurers show PRA SS2/21 from sector alone (R5); EU device and machinery makers show CRA "likely, confirm" (R7); a US federally supervised bank's FFIEC BCM now comes from a Sovereign IQ answer (R14). The profile set grew from 9 to 25 so that every A3 sector value and every in-scope shared sector is exercised (DESIGN 6.2 coverage).

## 4. Left for `sovereignty-compliance-lead` (and `resilience-lead` where marked)

1. **Review every change in section 1.** In particular R7: whether `EU_CRA.1` should stay `likely_confirm` or become `applies` for the reporting duty, and whether `HK_HKMA.1` (authorised institution) should rise above `advisory` (R4 left it as is).
2. **SOCI sector list (R1):** `AU_SOCI.2` cites CLM-SOV-155, which states the incident-reporting duty but not the list of SOCI sectors. Adding `telecom` follows the design's reading (S) that SOCI covers communications; a claim for the SOCI sector and asset-class list is a V2 content item.
3. **Small telecoms operators, sector only:** NIS2 brings public electronic communications providers in whatever their size (Art. 2(2)(a), CLM-SOV-023), but with A3 `telecom` and no B2 special type, a small or micro operator is graded by `EU_NIS2.10` (not applicable). B2 is asked and `EU_NIS2.5` fires first once answered. The same holds for DNS and TLD providers under `digital_infrastructure`. Consider a size-independent sector rule.
4. **S4 calibration invariant:** with at least 5 required controls, one weight-2 control can move workshop maturity by 25 points (section 2). The test keeps the approved corpus, so it no longer reshuffles when options are added, but the "20 points" bound is not guaranteed by the engine. Decide whether to raise `MIN_SCORED_CONTROLS`, cap the weight share, or restate the invariant.
5. **Typical-entity profiles (VQ-7):** `packages/engine-core/src/industry-posture/profiles.json` was drafted by industry-verticals-lead. The domain leads review the B1, B2 and B3 answers and their reasons; the owner approves at the V1 gate.
6. **Resilience IQ (resilience-lead):** `us_federal_banking_supervised` is now a Sovereign IQ B1 option. The Resilience IQ question REG-02 can still set it, so one fact has two questions until the Engagement carries entity flags (V4, DESIGN 7.2).
