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

## 3. The index as first built (before the review round; the current results are in section 5.4)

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

## 4. Left for `sovereignty-compliance-lead` (and `resilience-lead` where marked), as first built (status after the review in section 5.5)

1. **Review every change in section 1.** In particular R7: whether `EU_CRA.1` should stay `likely_confirm` or become `applies` for the reporting duty, and whether `HK_HKMA.1` (authorised institution) should rise above `advisory` (R4 left it as is).
2. **SOCI sector list (R1):** `AU_SOCI.2` cites CLM-SOV-155, which states the incident-reporting duty but not the list of SOCI sectors. Adding `telecom` follows the design's reading (S) that SOCI covers communications; a claim for the SOCI sector and asset-class list is a V2 content item.
3. **Small telecoms operators, sector only:** NIS2 brings public electronic communications providers in whatever their size (Art. 2(2)(a), CLM-SOV-023), but with A3 `telecom` and no B2 special type, a small or micro operator is graded by `EU_NIS2.10` (not applicable). B2 is asked and `EU_NIS2.5` fires first once answered. The same holds for DNS and TLD providers under `digital_infrastructure`. Consider a size-independent sector rule.
4. **S4 calibration invariant:** with at least 5 required controls, one weight-2 control can move workshop maturity by 25 points (section 2). The test keeps the approved corpus, so it no longer reshuffles when options are added, but the "20 points" bound is not guaranteed by the engine. Decide whether to raise `MIN_SCORED_CONTROLS`, cap the weight share, or restate the invariant.
5. **Typical-entity profiles (VQ-7):** `packages/engine-core/src/industry-posture/profiles.json` was drafted by industry-verticals-lead. The domain leads review the B1, B2 and B3 answers and their reasons; the owner approves at the V1 gate.
6. **Resilience IQ (resilience-lead):** `us_federal_banking_supervised` is now a Sovereign IQ B1 option. The Resilience IQ question REG-02 can still set it, so one fact has two questions until the Engagement carries entity flags (V4, DESIGN 7.2).

## 5. Review round (25 Dec 2026): fixes from V1-review-sovereignty.md and V1-review-industry.md

Registry stays 1.2.0 and questions 4.4.0: both are unreleased, and the review fixes ship in the same V1 change. Profiles go to 1.1.0. Engine unchanged (4.9.0; FinOps IQ 3.6.4).

### 5.1 Sovereign IQ rule and question changes

| Item | Change | Claims |
|---|---|---|
| Sovereignty H1 | `HK_HKMA.1` advisory → **applies**, reason as the review specifies; this removes the inversion where stating the authorisation graded lower than sector alone (`HK_HKMA.2`, likely_confirm). CLM-SOV-180's primary source is now the HKMA circular, with SA-2 on hkma.gov.hk; the law-firm page is secondary | CLM-SOV-180 |
| Sovereignty H2 | New `EU_NIS2.12` (telecom) and `EU_NIS2.13` (digital_infrastructure), likely_confirm, between `EU_NIS2.9` and `EU_NIS2.10`, exactly as the review gives them: small public e-comms, DNS, TLD and trust-service providers are no longer graded out of NIS2 when B2 is unanswered (always in executive mode). A3 `telecom` relabelled "Telecommunications: public fixed, mobile or satellite networks and services"; help adds "A private network for your own use is not telecommunications here." | CLM-SOV-023 |
| Sovereignty L1 | New `EU_NIS2.14` before `EU_NIS2.2`: a telecoms provider with no EU establishment serving EU people → likely_confirm (Art. 26(1)(a)). **UNSOURCED, consultant-only** | **new** CLM-SOV-279 (UNSOURCED, clientVisible false, basisNote says what settles it) |
| Sovereignty M1 | `EU_CRA.1` reason and basis (`Art. 2(2), 14, 69(3), 71(2)`) as the review specifies: the Act's MDR, IVDR and vehicle exclusions, Art. 69(3), manufacturers only, and **no fixed date** (L3). Grade stays likely_confirm | CLM-SOV-064, -065, **new** CLM-SOV-278 (S, CRA Art. 2(2) and 69(3)) |
| Sovereignty M2 | `UK_PRA_SS2_21.2` gains `not ent.flags includes uk_fca_solo_regulated`; status V → **S** | **new** CLM-SOV-276 (S, SS2/21 scope; PRA Rulebook chapter 2), also cited by `UK_PRA_SS2_21.1` |
| Sovereignty M3 | `AU_SOCI.2` status V → **S** | **new** CLM-SOV-277 (S, SOCI s.8D sector list as seen: communications, data storage or processing, energy, transport; Part 2B for carriers' critical telecommunications assets; the rest of s.8D unconfirmed) |
| Sovereignty L2 | B1 basis leads with the FFIEC IT Examination Handbook BCM booklet (Nov 2019); the three letters are adoption evidence, FIL-71-2019 noted as inactive | — |
| Sovereignty L4 | `DE_C5.2` note: path to source CLM-SOV-075 (BSI minimum standard binds federal bodies only); the V3 brief must drop UNSOURCED entries in client mode | — |
| Sovereignty L5 | Sovereign IQ page (`Accelerators/assets/sovereign-iq/app.js`): an unfinished assessment started before 25 Dec 2026 whose A3 is `digital_infrastructure` shows "Please re-confirm the sector" until A3 changes | — |
| Industry H7 | `IN_SEBI_IRDAI.1` advisory → **likely_confirm**: a stated SEBI or IRDAI licence brings frameworks the existing claims say apply to regulated entities and insurers; which rules bind is still to confirm. HK part is sovereignty H1 | CLM-SOV-172, -174 (unchanged) |
| Industry H5 | **Not applied (V2).** No claim in the register states the CCPA's government exclusion or PDPA s.4(1)(c), so the fix is not a clear rule-logic change on existing claims. The test records the current state so the V2 fix updates it on purpose | — |

New claims CLM-SOV-276 to -279 are in `packages/engine-core/src/claims/claims-register.json` (register `updated` 2026-12-25; version unchanged so result stamps do not move). The test `archetypes.json` expectation for ARC4 `HK_HKMA` is now applies, with the reason.

### 5.2 Profiles 1.1.0 and the index code

- Industry H1 / sovereignty M1: `hls.lifesci` EU flag `digital_product_vendor_eu` removed (MDR and IVDR products are outside the CRA).
- Industry H2: `hls.lifesci` US flag `us_hipaa_covered_or_ba` removed (a manufacturer is not a covered entity; `US_HIPAA.2` asks it to confirm).
- Industry H3: `ps.research` relabelled "Commercial research organisation (NIS2 Art. 6(41))"; new `ps.university` (A3 `other`, `public_sector_body` in EU, UK, AU). Taxonomy `education_research` basis and the crosswalk `research` row carry the Art. 6(41) exclusion.
- Industry H6: `bfsi.bank` IN flag `in_rbi_payment_operator`, quoting the RBI storage FAQ.
- Sovereignty M1 / industry L1: `tem.manufacturing` label drops "vehicles".
- Industry H4: `notCovered` counts operator profiles only (`index.ts`); 16 pairs.

### 5.3 Golden diffs and reasons

| Golden | What changed | Why |
|---|---|---|
| `test/golden/sovereign-iq-v4.json` | ARC4 (both modes): `HK_HKMA` advisory → applies; summary "8 (9) regimes apply … 3 for awareness" → "9 (10) … 2 for awareness". Nothing else | Sovereignty H1. No archetype is a small NIS2 provider, a UK FCA-solo bank or insurer, an EU telecoms provider abroad, a CRA flag holder or an IRDAI licensee, so H2, L1, M1, M2 and H7 move no archetype |
| `test/golden/finops-iq-v3.json` | No change in this round | — |
| `test/golden/industry-posture-index.json` | 792 → 822 entries (+30 for `ps.university`), 123 sector-driven; `notCovered` 14 → 16 pairs (adds public_sector UK and US) | Per entry, below |

Index entry changes (typical | sector-only):
- `bfsi.bank` HK `HK_HKMA`: advisory → **applies** (HK_HKMA.1) | likely_confirm (sovereignty H1).
- `bfsi.bank` IN `IN_RBI_PAYMENT`: new, **applies** (IN_RBI_PAYMENT.1) | not applicable (industry H6).
- `bfsi.insurer` and `bfsi.market_infra` IN `IN_SEBI_IRDAI`: advisory → **likely_confirm** (industry H7).
- `bfsi.bank` and `bfsi.insurer` UK `UK_PRA_SS2_21`: grades unchanged; verification V → S, claims add CLM-SOV-276 (M2).
- Every AU `AU_SOCI` entry (bank, insurer, market infrastructure, provider, life sciences, energy, telecom, water, food, space, digital infrastructure, transport): grades unchanged; verification V → S, claims add CLM-SOV-277 (M3).
- `hls.lifesci` EU `EU_CRA`: likely_confirm → removed (both tiers not applicable) (industry H1).
- `hls.lifesci` US `US_HIPAA`: applies (US_HIPAA.1) → **likely_confirm (US_HIPAA.2)** (industry H2).
- `tem.manufacturing` EU `EU_CRA`: grade unchanged; claims add CLM-SOV-278 (M1).
- `ps.university` (new): EU SEAL, SecNumCloud and C5 advisory from the public-body flag; **no NIS2**; nothing sector-driven elsewhere.
- No profile is small or established outside its jurisdiction, so `EU_NIS2.12` to `.14` fire for none (listed as footprint-only rules in the dead-rule test and tested directly in `sovereign-iq-v4.test.ts`).

### 5.4 Index after the review (operator profiles; supplier-only regimes in brackets)

| Vertical | EU | UK | US | SG | AU | IN | HK | JP |
|---|---|---|---|---|---|---|---|---|
| BFSI | 3 | 4 | 5 | 3 | 4 | 2 | 1 | 0 |
| Healthcare and life sciences | 3 | 1 | 1 | 0 | 1 | 0 | 0 | 0 |
| Public sector | 4 (+1 supplier) | 0 (+1 supplier) | 0 (+1 supplier) | 0 | 0 | 0 | 0 | 0 |
| Telecom, energy and manufacturing | 3 | 2 | 0 | 1 | 1 | 0 | 0 | 0 |

- BFSI: EU DORA, NIS2, RES:DORA; UK OPRES, PRA SS2/21, CTP, RES:OPRES; US GLBA, NYDFS 500, SEC Cyber, RES:NYDFS 500, RES:FFIEC BCM; SG MAS TRM, RES:MAS BCM, RES:MAS TRM; AU CPS 230, CPS 234, SOCI, RES:CPS 230; IN RBI payment (now for banks too), SEBI/IRDAI (likely, confirm); HK HKMA (now applies for an authorised bank).
- Healthcare and life sciences: EU NIS2, SecNumCloud, C5 (CRA gone); UK NIS; US HIPAA; AU SOCI.
- Public sector: EU NIS2, SEAL, SecNumCloud, C5 (bodies); Data Act (EU), UK Bill and FedRAMP (US) are supplier-only and no longer count as coverage.
- Telecom, energy and manufacturing: EU NIS2, SecNumCloud, CRA; UK NIS (not telecoms), UK Bill; SG Cybersecurity Act; AU SOCI.
- Not covered (16): BFSI JP; HLS SG, IN, HK, JP; public sector UK, US, SG, AU, IN, HK, JP; TEM US, IN, HK, JP.

### 5.5 Tests

- `sovereign-iq-v4.test.ts`: rule count 99. The invariant corpus `SAMPLES` now uses every current option (all invariants pass on it); the frozen `S4_CALIBRATION_CORPUS` is used only by the two 20-point swing tests and is labelled as such. New tests: small EU telecom in executive and workshop mode (`EU_NIS2.12`), B2 `none` (`EU_NIS2.10`), B2 `public_ecomms` (`EU_NIS2.5`), large telecom (`EU_NIS2.8`), small digital infrastructure (`EU_NIS2.13`), non-EU telecom (`EU_NIS2.14`, consultant-only), UK telecom (no UK NIS or UK Bill), AU telecom with B3 blank (`AU_SOCI.2`, B3 asked), HKMA, PRA with FCA-solo, the B1 option in the contract, and **adding a B1 or B3 flag never lowers a regime's grade** except three listed exclusions (EU financial-entity flags under NIS2 Art. 4; FCA-solo for SS2/21; any B3 answer ends the UK NIS and SOCI sector-only "confirm" rules).
- `industry-posture.test.ts` (47 tests): assertions at the old lines 303 (HKMA now applies, with a comment), 345 (life-sciences CRA now not applicable) and 350 (Japan moved into the exact `notCovered` list) fixed; the review's 10 proposed assertions added. Proposal 8's H5 part and proposal 9's M6 part assert today's state with a comment, so the V2 fixes update them on purpose.

### 5.6 Still open

- **V1 gate item (owner approval, own PR):** the S4 calibration engine patch (sovereignty review H3 option A, engine 4.9.1): a per-assessment single-answer swing guard and ASM-SOV-004 restated. Not applied here; approved on 25 Dec 2026 and built since (section 6).
- V2 registry items: industry H5 (CCPA and SG PDPA for public bodies), industry M4 to M6 and the M8 gaps; sovereignty V2 notes (HK_HKMA required controls for SA-2; SOCI `research`; split of the CRA flag; SS2/21 March 2026 update in the next status sweep).
- Profile items for VQ-7 sign-off: industry M1 to M3, M7 and L2 to L7 (listed in PLAN.md V1 status).

## 6. S4 calibration patch (engine 4.9.0 → 4.9.1; owner-approved 25 Dec 2026, V1 gate item)

Sovereignty review H3 option A (`V1-review-sovereignty.md`, question 5). Registry 1.2.0 and questions 4.4.0 unchanged.

- **Engine.** `maturity.maxSingleAnswerSwing` is computed for each assessment: for each single-choice maturity question the mode asked, except T2, the weight share of the required controls it feeds times the part of the 0-3 scale its options span (whole scale, as the S4 swing tests measure it). Every control except `SOV.CONC.PROVIDER` has one feeding question, so the figure is exact; for that one (the lower of X2 and B6) it is an upper bound, and a Supporting (1) control cannot reach 20 points over 5 or more controls. The number is withheld when the swing is above `MAX_SINGLE_ANSWER_SWING = 20`; `MIN_SCORED_CONTROLS = 5` stays as a floor. New result field `maturity.withheldReason`: `too_few_controls`, `single_answer_swing` or `null` (also in the client view). The swing wording names the size ("one answer could move it by up to 25 points, more than the 20 allowed") and keeps the mode endings ("the workshop gives the score"; "each control's state is shown instead").
- **Page and report.** Both render `maturity.wording` where the number would be; the report's KPI note now reads "One answer could move it too far for a reliable number" for the swing reason (it read "Too few controls required" for every withheld case). A shown score adds "One answer other than the transfer impact assessment can move it by at most N points". The methodology (report and page) states the swing rule; `questions.json` carries `maxSingleAnswerSwing: 20`.
- **ASM-SOV-004** restated: "A maturity number is shown only when no single answer (T2 aside) can move it by more than 20 points; the engine checks this for each assessment, and never shows a number over fewer than 5 required controls."
- **Golden diffs (`sovereign-iq-v4.json`, all ten archetype runs):** the engine stamp 4.9.0 → 4.9.1 and the two new maturity fields, `withheldReason: null` and `maxSingleAnswerSwing` (ARC1 13.6 / 6.4, ARC2 13.6 / 7.7, ARC3 14.3 / 8.3, ARC4 15 / 7.3, ARC5 14.3 / 8.3, executive / workshop). No score, band, control, finding or wording changed. `industry-posture-index.json`: `sovereignEngine` 4.9.1 only.
- **Behaviour change outside the archetypes.** Over the 300 current-option samples one workshop result (sample 140: five controls weighted 2/1/2/1/2, B5 moves 25 points) and one executive result are now withheld; in the S4 corpus, executive sample 248 (K1 moved 23 points; the old tests only read samples 1-150). `npm run audit:engines`: Sovereign IQ maturity nulls 47 → 48 of the audit's draws, withheld band 5.9% → 6.0%; no fault, sensitivity and dead-question lists unchanged. The audit's band label now reads "Withheld (too few controls, or one answer could move it over 20 points)". `docs/phase3` is not regenerated in this change.
- **Not covered by the guard, for the owner.** T1 (multi-select transfer routes) sets the transfer basis jointly with T2 and is left out with it, as in the S4 tests. Counted in, it would reach 21.4 points for ARC3 and ARC5 executive (3 of 14), so those two numbers would be withheld. Location (D3) and level (L2) answers are scope answers and change the required set; they are outside the guard, as before.
- **Tests (`sovereign-iq-v4.test.ts`, 240, +8).** The two swing tests now run over all 300 samples of the frozen S4 corpus and over a second, un-frozen corpus `SWING_CORPUS_CURRENT` (100 questionnaires with hashed seeds; a test asserts that every A3 and B1 option appears, `telecom` and `us_federal_banking_supervised` included). Wherever a number is shown, no answer except T2 moves it by more than 20 points or by more than the engine's `maxSingleAnswerSwing`, and T2 stays under 30. New guard tests: the 2/1/2/1/2 case is withheld with `single_answer_swing` and 25 points; the executive wording; a well-spread case (ARC3 executive, six controls, 14.3) and every archetype is shown; exactly 20 is shown; the client view and both report editions carry the reason and pass the report checks. Full suite: `npm test` passes (2225 engine tests); `npm run test:e2e` 131 pass.
