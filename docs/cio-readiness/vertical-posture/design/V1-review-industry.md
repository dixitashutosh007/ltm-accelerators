# Industry Posture V1: industry-verticals-lead review

**Date:** 25 Dec 2026  **Reviewer:** `industry-verticals-lead` (AI practice-lead agent)  **Reviewed:** branch `claude/dreamy-ramanujan-4tb9bg` at `b33d029`.
I advise; I do not sign off. The owner approves the typical-entity profiles at the V1 gate (VQ-7). `sovereignty-compliance-lead` and `resilience-lead` own every registry change proposed here, and counsel reviews before any external use. Internal consultant use only; nothing here is legal advice.

**What I checked:** `profiles.json` (25 profiles × 8 jurisdictions × 2 tiers, plus baseline), `sector-taxonomy.json`, `crosswalk.json`, `index.ts`, the golden `test/golden/industry-posture-index.json` (792 entries), `V1-golden-diffs.md` section 3, `test/industry-posture.test.ts` (37 tests, all pass on this commit), and the Sovereign IQ rules the index fires. I recomputed the empty pairs from the golden at vertical, sector and role level.

**Sourcing limits this session:** direct fetches of `eur-lex.europa.eu`, `sso.agc.gov.sg` and `leginfo.legislature.ca.gov` failed (hosts are outside this session's allowed network). Every external fact below is therefore **S** (seen in search results from a regulator page or a named secondary source) or **UNSOURCED**, using the DESIGN 0.1 scale. None is V. All sources were checked on 25 Dec 2026.

---

## 1. Verdict

**Approve with changes.** The mechanism is sound. The taxonomy and crosswalk are clean, and the index really is derived from the engines with no hand tags. The drift, sync and dead-rule tests do their job, and the retired FinOps `telecom_media` value is handled correctly. The **profile set (1.0.0) should not be approved as it stands**, though. Three typical-entity answers make the index say something a CIO in that market would reject: CRA and HIPAA for a pharmaceutical maker, and NIS2 for a university. A fourth gap in `notCovered` hides that UK and US public bodies get no sector regime at all. All four fixes are data or a few lines of code. I recommend the owner approves VQ-7 once H1 to H4 have landed, with the regenerated golden. H5 to H7 and the Medium items go to the domain leads as V2 inputs and must not block V1.

---

## 2. Ranked findings

### High

**H1. A life-sciences maker gets the Cyber Resilience Act from a profile answer the CRA itself excludes.**
- *Where:* `profiles.json:331-336` (`hls.lifesci` EU: `digital_product_vendor_eu`, reason "Device makers with software or connected devices place products with digital elements on the EU market"). Golden: `hls.lifesci eu EU_CRA` typical `likely_confirm`. Asserted by `test/industry-posture.test.ts:345`.
- *Why it is wrong:* the CRA (Regulation (EU) 2024/2847) Art. 2 excludes products with digital elements covered by the MDR (2017/745) and the IVDR (2017/746), and vehicles under 2019/2144 (S; EUR-Lex not reachable, and the paragraph number is to be confirmed against the OJ). A medical-device maker's devices fall under the MDR. A pharmaceutical maker typically places no product with digital elements on the market.
- *What a CIO sees:* "CRA likely applies" for a pharma or medtech company. Their regulatory affairs lead will say the opposite, and the brief loses credibility on its first regime.
- *Fix:* set `hls.lifesci` EU to `flags: ["none"]` with the reason "Medical devices and IVDs are excluded from the CRA (Art. 2, MDR/IVDR); GxP and MDR obligations are gaps G-HLS-2 and G-HLS-8". Change the test at line 345 to expect `not_applicable`. Regenerate the golden. HLS EU stays covered through NIS2.

**H2. A life-sciences maker gets HIPAA "applies" in the US.**
- *Where:* `profiles.json:337-342` (`us_hipaa_covered_or_ba`, reason "handles patient data as a business associate (patient-support programmes)").
- *Why it is wrong:* HIPAA covers health plans, clearinghouses and providers that conduct standard electronic transactions (45 CFR 160.103), plus their business associates. Manufacturers are not covered entities, and business-associate status depends on the contract (S: Cornell LII text, HHS covered-entities page). A typical manufacturer is therefore not a business associate, and "applies" overstates.
- *Fix:* remove the flag (`flags: ["none"]`). The sector-only rule `US_HIPAA.2` already gives `likely_confirm` (health with special-category data), which is the right message: "confirm whether you act as a business associate". HLS US stays covered.

**H3. "University or research organisation" gets NIS2 "applies", but NIS2 excludes educational institutions.**
- *Where:* `profiles.json:410-422` (`ps.research`, A3 `research`, label "University or research organisation"). Also `sector-taxonomy.json:116-117`, which says "Universities, schools and research organisations, public or private" with basis "NIS2 Annex II sector 7", and the crosswalk row at `crosswalk.json:463`. Golden: `ps.research eu EU_NIS2` applies in both tiers.
- *Why it is wrong:* NIS2 Art. 6(41) defines a research organisation as an entity whose primary goal is applied research or experimental development for commercial exploitation, "but which does not include educational institutions". Member states *may* bring education institutions in (Art. 2(5)(b)) (S: Finnish NCSC-FI regulator page; Irish NCSC entity guide).
- *What a CIO sees:* a university CIO is told NIS2 applies when, in most member states, it does not. The public-sector EU brief overstates.
- *Fix (recommended default):*
  1. Relabel `ps.research` to "Commercial research organisation (NIS2 Art. 6(41))" and quote the exclusion in its reason.
  2. Add `ps.university` (sector `education_research`, A3 `other`, B1 `public_sector_body` in EU, UK and AU, with a reason for each). It will show SEAL, SecNumCloud and C5 as advisory through the flag, plus the horizontal regimes, and "not assessed" for sector rules.
  3. Add the Art. 6(41) caveat to the taxonomy `basis` and to the crosswalk `research` row note.
  4. Ask `sovereignty-compliance-lead` whether A3 needs an `education` option (V2).

**H4. `notCovered` counts supplier profiles, so the UK and US public sector read as covered when no public body gets anything.**
- *Where:* `index.ts:248-251`. The test `industry-posture.test.ts:264-268` checks only the current list.
- *Evidence:* public_sector × UK is covered only by `ps.supplier` → `UK_CSR_BILL` (advisory, a Bill not yet law). Public_sector × US is covered only by `ps.supplier` → `US_FEDRAMP` (advisory). Recomputed from operator profiles only, `notCovered` has **16** pairs, not 14: it adds public_sector UK and public_sector US. Under DESIGN 3.3, advisory items go under "Relevant frameworks", so the "Obligations" section of a UK public-body brief would be empty and not labelled "not assessed". VQ-5 rule A would also make UK public sector eligible for a client edition on the strength of a supplier-only Bill.
- *Fix:*
  1. Compute `notCovered` from `role: operator` profiles.
  2. Add `notCoveredBySector` (profile × jurisdiction with no sector-driven entry; list in section 4.2) and `obligationsEmpty` (pairs whose only sector-driven entries are advisory: today BFSI HK, HLS none, PS UK, PS US).
  3. Make supplier rows a separate "What your suppliers face" block in the brief.

**H5. Horizontal rows tell public bodies that private-sector privacy laws apply.**
- *Where:* registry rules `US_CCPA.1` (`regimes.json:3940`) and `SG_PDPA.1` (`regimes.json:4864`). Golden: `ps.body us US_CCPA applies`, `ps.research us US_CCPA applies`, `ps.body sg SG_PDPA applies`. `regimesFor()` includes horizontal rows by default (`index.ts:273-275`), and DESIGN 3.2 section 2 lists horizontal regimes once per brief.
- *Why it is wrong:*
  - The CCPA "business" is a for-profit entity. The CPPA states that government entities are not covered, and nonprofits are generally not covered either (S: CPPA regulations text and compliance checklist).
  - The Singapore PDPA's data-protection provisions impose no obligation on a public agency, s.4(1)(c) (S: PDPC advisory guidelines; SSO text not reachable).
- *Fix:* this is a registry fix for `sovereignty-compliance-lead`. Add a first rule `not_applicable` when `ent.flags includes public_sector_body` (or `org.sector eq public_administration`) to `US_CCPA` and `SG_PDPA`. Note for the future HK Cap. 653 entry that the Ordinance does not bind the Government (S, secondary). Until then, the brief builder suppresses these two rows for public-sector profiles. Whether the AU Privacy Act reaches state and territory agencies is UNSOURCED (OAIC guidance would settle it).

**H6. An Indian bank shows no sector regime, but RBI payment-data storage applies to every bank in India.**
- *Where:* `profiles.json:121-126` (`bfsi.bank` IN: `none`, reason "B1 has no option for an RBI-regulated bank"). Registry `IN_RBI_PAYMENT.2` (`regimes.json:6406`) reads only `other_financial`.
- *Why it is wrong:* RBI's FAQ on the 6 Apr 2018 storage directive states that it applies to all banks operating in India as operators of, or participants in, payment systems (RTGS, NEFT, NPCI, card schemes). Data must be stored only in India, and data processed abroad must be brought back within one business day or 24 hours (S: rbi.org.in FAQ Id=130). For an Indian bank CIO this is the first residency question.
- *Fix:*
  - Profile, now: set `bfsi.bank` IN flags to `["in_rbi_payment_operator"]`. The B1 label "or part of its payment ecosystem" fits a participant bank. Quote the RBI FAQ in the reason.
  - Registry, V2: add `banking` to `IN_RBI_PAYMENT.2`, alongside G-BFSI-1.

**H7. In two jurisdictions, saying you are licensed lowers the grade, so licensed banks and insurers see their supervisor's rules as "advisory".**
- *Where:*
  - `HK_HKMA.1` (`regimes.json:6963`): advisory with the flag, while `HK_HKMA.2` gives likely_confirm without it. Golden: `bfsi.bank hk HK_HKMA` typical advisory, sector-only likely_confirm.
  - `IN_SEBI_IRDAI.1` (`regimes.json:6661`): advisory even with the flag, although its own reason says IRDAI's 2023 guidelines apply to insurers.
- *What a CIO sees:* DESIGN 3.3 shows the typical tier first and puts advisory items under "Relevant frameworks", so a Hong Kong bank's brief has no obligation, and BFSI HK is covered only by this advisory. Compare `SG_MAS_TRM.1`: MAS guidelines, also non-statutory, are graded `applies`.
- *Fix:* `sovereignty-compliance-lead` (already open item 1 in V1-golden-diffs section 4). Raise `HK_HKMA.1` and `IN_SEBI_IRDAI.1` to at least `likely_confirm`. Until then the brief shows the higher of the two tiers for these two regimes, with the condition in words.

### Medium

**M1. Health insurers sit in two places, and neither profile gives them HIPAA.**
- *Where:* `sector-taxonomy.json:90-92` ("Healthcare providers and payers … health insurers acting as payers") overlaps the `insurance` sector (`:74-78`). Sovereign IQ A3 sends insurers to `insurance` (BFSI).
- *Evidence:* `bfsi.insurer` holds special-category data "for life and health lines" (`profiles.json:147`), but its US entry (`:161-167`) has no HIPAA flag. Health plans are HIPAA covered entities (45 CFR 160.103, S). No profile represents a payer.
- *Fix (recommended):*
  - Payers stay in BFSI `insurance`. Remove "health insurers acting as payers" from `healthcare_provider` and leave a cross-reference instead.
  - Add `bfsi.health_insurer`: A3 `insurance`, data special and financial. US flags `us_glba_fi`, `us_nydfs_licensed` and `us_hipaa_covered_or_ba`; EU `eu_insurer`.
  - Note for `sovereignty-compliance-lead`: German statutory health insurers are within §393 SGB V, but `DE_C5.1` reads only `health`.

**M2. NYDFS "applies" for a typical US bank overstates for national banks, and the US BFSI profiles are inconsistent.**
- *Where:* `profiles.json:94-102`.
- *Why:* DFS FAQs state that Part 500 does not treat federally chartered banks, or federal branches of foreign banks licensed by the OCC, as covered entities. DFS-licensed NY branches of foreign banks are covered (S: dfs.ny.gov FAQ; Arnold & Porter summary).
- *Inconsistency:* `bfsi.payments` US (`:258-263`) omits NYDFS, although money transmitters doing business in New York are NYDFS-licensed (UNSOURCED this session; the DFS licensing page would settle it).
- *Fix:* keep the flag on the bank, but reword the reason to "state-chartered NY bank or NY branch of a foreign bank; a national bank is not a Part 500 covered entity, though NY-licensed affiliates are". The brief condition then reads "if NYDFS-licensed". Add `us_nydfs_licensed` to `bfsi.payments` US with the same conditional reason, or remove it from all three profiles. Pick one rule.

**M3. The market-infrastructure profile has no UK, US, AU, HK or JP answer.**
- *Where:* `profiles.json:201-232`.
- *Evidence:* US gets only `US_GLBA` likely_confirm, which is odd for an exchange. The US regime a market-infrastructure CIO expects, SEC Regulation SCI (17 CFR 242.1000 onward), is missing from both the registry and DESIGN 10 (UNSOURCED this session; eCFR would settle it).
- *Fix:*
  - Add explicit entries with reasons. US: `us_sec_registrant` (exchanges and clearing agencies are SEC-registered).
  - UK: `none`, with the reason that FMIs are supervised by the Bank of England and recognised investment exchanges by the FCA. `UK_OPRES.3` likely_confirm stands.
  - AU, HK, JP: `none`, with the reasons ASIC/RBA, SFC and FSA (no B1 option).
  - Add Reg SCI as gap G-BFSI-5 (Medium).

**M4. An Australian payment company is told APRA CPS 230 and 234 are "likely".**
- *Where:* `AU_APRA_CPS230.2` and `AU_APRA_CPS234.2` (`regimes.json:5566`, `:5741`) include `other_financial`. `bfsi.payments` has no AU entry.
- *Evidence:* APRA regulates ADIs, insurers and superannuation. Most payment and e-money firms are licensed by ASIC instead (UNSOURCED this session; APRA's "who we regulate" page would settle it).
- *Fix:* add a `bfsi.payments` AU entry (`none`, with the reason). `sovereignty-compliance-lead` lowers `.2` to `advisory` for `other_financial`.

**M5. Life sciences inherits provider-only health rules because A3 has one `health` value.**
- *Where:* golden `hls.lifesci`: `UK_NIS` likely_confirm, `DE_C5` and `FR_SECNUMCLOUD` advisory. The rules are `UK_NIS.2` (`regimes.json:3253`), `DE_C5.1` (`:2431`, §393 SGB V: providers and statutory insurers) and `FR_SECNUMCLOUD.2` (`:2294`).
- *Why:* UK NIS health covers healthcare settings, not pharmaceutical manufacturing (UNSOURCED this session; NIS Regulations 2018 Sch. 2 would settle it).
- *Fix:* V2, `sovereignty-compliance-lead`. Split A3 `health` into `health_provider` and `pharma_medtech` (the crosswalk already treats `health` as `source_broader`), and restrict these three rules and `AU_PRIVACY.1` to providers. Until then, the life-sciences brief prints the entity condition "applies to healthcare providers".

**M6. The Singapore Cybersecurity Act never shows from sector alone, which leaves SG healthcare and SG public sector empty.**
- *Where:* `SG_CYBERSECURITY_ACT` has only rule `.1` (flag `sg_cii_owner`).
- *Evidence:* CSA lists 11 CII sectors, including healthcare, government, and banking and finance. The list of CII owners is not published (S: csa.gov.sg).
- *Fix:* `sovereignty-compliance-lead` adds `.2`: likely_confirm for an SG establishment, a CII sector and B3 unknown. This is the same pattern as `UK_NIS.2` and `AU_SOCI.2`, and it would fill SG × HLS and SG × public sector. Profiles need no change.

**M7. Verification and claims are merged across tiers, and almost nothing is client-visible.**
- *Where:* `index.ts:235-244` gives each entry the *weakest* status of the two tiers.
- *Evidence:* DESIGN 3.3 shows S and P rules only in the consultant edition. Recomputed from the golden, the client-visible (V) sector-driven regimes for operator profiles are:
  - BFSI: UK has UK_OPRES and PRA SS2/21; US has RES FFIEC BCM; SG has RES MAS BCM; AU has SOCI; IN has RBI payment. EU has **none**, because DORA's rules are P/S.
  - HLS: AU has SOCI.
  - TEM: AU has SOCI.
  - Every other pair has nothing.

  The client edition VQ-5 promised for "BFSI EU" would therefore show no DORA.
- *Fix:*
  - Store `verification` and `claims` per tier (`typical.verification`, `sectorOnly.verification`).
  - Add a CI report of the client-visible count per pair.
  - Flag to the owner: VQ-5 client editions are not achievable until V2 reaches V on DORA and NIS2. This needs `eur-lex.europa.eu` allowed in the session network.

**M8. Gaps a CIO will raise that are not in DESIGN section 10** (proposed IDs for the V2 list; owners in brackets).

| Proposed ID | Gap | Pairs it fills | Status | Priority |
|---|---|---|---|---|
| G-TEM-7 | **HK Protection of Critical Infrastructures (Computer Systems) Ordinance (Cap. 653)**, in force 1 Jan 2026, with a Code of Practice issued the same day. It covers eight sectors, including energy (others per secondary sources: IT, banking and financial services, transport, healthcare, telecom and broadcasting) | HK × TEM, and HK BFSI and HLS | S (news.gov.hk, info.gov.hk; sector list from a secondary source) | **High**: in force, and fills an empty in-scope pair [sovereignty] |
| G-TEM-8 | **Japan Economic Security Promotion Act**, specified essential infrastructure: prior screening of important equipment and of maintenance outsourcing, since 17 May 2024. Statute lists 14 sectors (electricity and telecom confirmed; finance among them per the Cabinet Office explainer) | JP × TEM, JP × BFSI | S (cao.go.jp explainer) | Medium [sovereignty] |
| G-PS-7 | **US FERPA** (34 CFR Part 99), education records | US × education | UNSOURCED this session (eCFR would settle it) | Medium [sovereignty] |
| G-PS-8 | **AU SOCI critical education assets**: a narrower definition, and the CISC page says they do not need to meet the other positive security obligations | AU × education | S (cisc.gov.au) | Low |
| G-BFSI-5 | SEC Regulation SCI | US × market infrastructure | UNSOURCED | Medium |
| G-BFSI-6 | NAIC Insurance Data Security Model Law (#668), as adopted by states | US × insurer | UNSOURCED | Medium |
| G-BFSI-7 | HKMA supervision of stored value facility licensees | HK × payments | UNSOURCED | Low |
| G-BFSI-8 | Japan FSA cybersecurity guidelines for the financial sector (reported 2024) | JP × BFSI | UNSOURCED | Medium |
| G-TEM-9 | US telecom (FCC CPNI rules, 47 CFR 64.2001 onward), water (AWIA 2018 s.2013), pipelines (TSA security directives) | US × TEM sub-sectors | UNSOURCED | Medium |
| G-TEM-10 | India Telecommunications Act 2023 and the Telecom Cyber Security Rules | IN × telecom | UNSOURCED | Medium |

### Low

- **L1** `profiles.json:731-737`: the `tem.manufacturing` label includes vehicles, which are outside the CRA (Reg. 2019/2144). Say so in the reason.
- **L2** `sector-taxonomy.json:169-174`: `natural_resources` has no `basis`. State "no NIS2 sector" explicitly so the empty row reads as deliberate. `profiles.json:781` already says so.
- **L3** `crosswalk.json:1031` vs `:633`: Cloud IQ "Manufacturing & Industrial" offers `natural_resources` and not `life_sciences`, while FinOps and Cost IQ manufacturing offer the reverse. Align the candidates or note why they differ.
- **L4** `crosswalk.json:652` with `index.ts:79-81`: `resolveSector` returns vertical `tem` for the retired `telecom_media` row, a partial row whose candidates span two verticals. A page could pre-select TEM for a media company. When candidates span verticals, add `verticalPrefills: false`. Retirement handling is otherwise correct: not offered, still accepted, and labelled "(no longer offered)" (`Accelerators/assets/finops-iq/app.js` selectWidget; test lines 146-155).
- **L5** `index.ts:242`: "sector-driven" is in fact profile-driven. The baseline holds only `personal` data and no flags, so data classes and B1 flags also lift a grade. For example, `FR_SECNUMCLOUD` for energy, telecom and water comes from `FR_SECNUMCLOUD.3`, which is UNSOURCED, and still counts toward TEM EU in V1-golden-diffs section 3. Exclude UNSOURCED rules from the counts and from `notCovered`.
- **L6** Profiles leave many jurisdictions blank, for example `hls.provider` EU, SG, IN, HK and JP, and `bfsi.payments` AU, HK and JP. They then default to `none` without a recorded decision. Make blanks explicit, with a reason each, so the VQ-7 sign-off covers every cell.
- **L7** `ps.body` reasons are tautological ("A government body is a public-sector body"). Name the government level the profile represents (central government), which matters for NIS2 Art. 2(2)(f) and the AU Privacy Act.

---

## 3. Review by focus item

### 3.1 Profiles (`profiles.json`)

| Profile | Verdict | Notes |
|---|---|---|
| footprint and baseline (`:48-67`) | Sound | A large group with entities in DE and FR (EU) and CA and NY (US) is the right typical client. Briefs must print "if you operate in France/Germany/New York" next to SecNumCloud, C5, NYDFS and CCPA |
| `bfsi.bank` | Changes | EU, UK, SG, AU and HK flags are correct. US: M2. IN: H6. JP: correct as `none` (gap) |
| `bfsi.insurer` | Changes | Correct except the health-lines point (M1). HK `none` is right until G-BFSI-2 |
| `bfsi.market_infra` | Changes | M3 |
| `bfsi.payments` | Changes | M2, M4; HK SVF (M8) |
| `hls.provider` | Approve | The US HIPAA flag is correct. Leaving UK and AU as `unknown` is the honest answer. L6 |
| `hls.lifesci` | **Changes required** | H1, H2, M5 |
| `ps.body` | Approve the flags | H5 (registry) and L7 |
| `ps.research` | **Changes required** | H3 |
| `ps.supplier` | Approve | Supplier role is right, but it must not count toward coverage (H4) |
| `tem.energy`, `tem.water` | Approve | UK OES, SG CII and AU SOCI are realistic for a large utility. US and IN rely on gaps G-TEM-3, -5 and -6 |
| `tem.telecom` | Approve | The NIS2 special type `public_ecomms` (fires `EU_NIS2.5`) and UK `ci: none` are both correct |
| `tem.manufacturing` | Approve | L1 |
| `tem.chemicals`, `tem.food`, `tem.space`, `tem.waste`, `tem.natural_resources` | Approve | Empty typical entries are honest |
| out-of-scope profiles | Approve | They exist to exercise A3 values |

### 3.2 Taxonomy and crosswalk

- **Placement:** correct against NIS2 Annexes I and II and VQ-3. Every `basis` I checked matches the NIS2 annex numbering. There are two exceptions: education (H3) and the payer overlap (M1).
- **No double mapping:** each source option maps exactly once (61 rows: 24 + 14 + 15 + 8). The test at `:78-86` enforces this, and `regulatoryUse` matches the rules (`:119-125`). The only conceptual overlaps are payers (M1) and `ps.supplier` sharing `ict_managed_services` with `tech.msp`, which is deliberate and tested at `:232-234`.
- **Retired value:** `telecom_media` is retired, partial, with a media candidate, still accepted and shown as "(no longer offered)". Correct apart from L4.

### 3.3 Per-vertical results against CIO expectations

| Vertical | Matches expectation | Surprises a CIO would raise |
|---|---|---|
| BFSI | EU (DORA, NIS2 advisory for a credit institution), UK (OPRES, SS2/21, CTP advisory), SG (MAS TRM, BCM), AU (CPS 230/234, SOCI) | IN bank empty (H6); HK bank only advisory (H7); IRDAI advisory (H7); NYDFS for national banks (M2); APRA for payments (M4); US market infrastructure gets GLBA only (M3); no DORA in a client edition (M7) |
| HLS | EU provider (NIS2, C5 and SecNumCloud advisory), US provider (HIPAA) | CRA and HIPAA for pharma (H1, H2); UK NIS, C5 and SecNumCloud for pharma (M5); no HIPAA for health insurers (M1); SG empty while healthcare is a CII sector (M6) |
| Public sector | EU body (NIS2 likely, SEAL, SecNumCloud, C5 advisory) | UK and US bodies get nothing but read as covered (H4); CCPA and SG PDPA "apply" to government (H5); NIS2 for universities (H3); DE_C5.2 is UNSOURCED but counted (L5) |
| TEM | EU (NIS2 for all eight sectors), UK energy and water (NIS), SG energy, telecom and water (CSA), AU (SOCI) | UK telecom empty (G-TEM-1, known); US energy empty (G-TEM-3, known); HK empty although Cap. 653 is in force (M8); FR SecNumCloud for OIV is UNSOURCED but counted (L5) |

---

## 4. Empty pairs the briefs must label "not assessed"

### 4.1 Vertical × jurisdiction (operator profiles; recommended `notCovered` after H4)

| Pair | In current `notCovered` | Gap IDs to name in the brief (DESIGN 10, plus M8 proposals) |
|---|---|---|
| BFSI × JP | yes | G-BFSI-4 (Low), G-BFSI-8 (proposed), G-TEM-8 (proposed) |
| HLS × SG | yes | **none in DESIGN 10.** M6 rule fix; Singapore health data rules UNSOURCED |
| HLS × IN | yes | **none in DESIGN 10** (UNSOURCED: Indian health-data rules not searched) |
| HLS × HK | yes | **none in DESIGN 10**; G-TEM-7 (Cap. 653 healthcare services) |
| HLS × JP | yes | **none in DESIGN 10** (UNSOURCED: MHLW medical information system guidelines) |
| Public sector × UK | **no (H4)** | G-PS-1 (High), G-PS-3, G-PS-6 |
| Public sector × US | **no (H4)** | G-PS-4, G-PS-6, G-PS-7 (proposed); VQ-4 sets US federal agencies out of focus |
| Public sector × SG | yes | **none in DESIGN 10**; M6 (government is a CII sector) |
| Public sector × AU | yes | G-PS-2 (High), G-PS-8 (proposed) |
| Public sector × IN | yes | **none in DESIGN 10** |
| Public sector × HK | yes | **none in DESIGN 10** (Cap. 653 does not bind the Government) |
| Public sector × JP | yes | **none in DESIGN 10** |
| TEM × US | yes | G-TEM-3 (High), G-TEM-5, G-TEM-9 (proposed) |
| TEM × IN | yes | G-TEM-6 (Low, UNSOURCED), G-TEM-10 (proposed) |
| TEM × HK | yes | **none in DESIGN 10**; G-TEM-7 (proposed, High) |
| TEM × JP | yes | **none in DESIGN 10**; G-TEM-8 (proposed) |

Eight of the sixteen pairs have no gap entry in DESIGN 10. The brief's "Coverage and method" section (DESIGN 3.2 section 8) must say "no sector rules held for this jurisdiction" rather than name a gap ID.

### 4.2 Sector × jurisdiction inside covered verticals (for briefs filtered to a sector, DESIGN 3.1)

From the golden, these operator profiles have no sector-driven entry in these jurisdictions:
- `bfsi.bank`: IN (H6), JP
- `bfsi.insurer`: HK (G-BFSI-2), JP
- `bfsi.market_infra`: HK, JP
- `bfsi.payments`: HK, JP
- `hls.provider` and `hls.lifesci`: SG, IN, HK, JP
- `ps.body`: UK, US, SG, AU, IN, HK, JP (EU only)
- `ps.research`: every jurisdiction except EU, and EU is wrong (H3)
- `tem.telecom`: UK (G-TEM-1), US, IN, HK, JP
- `tem.energy` and `tem.water`: US, IN, HK, JP
- `tem.waste`, `tem.manufacturing`, `tem.chemicals`: every jurisdiction except EU
- `tem.food` and `tem.space`: every jurisdiction except EU and AU
- `tem.natural_resources`: all eight

### 4.3 Pairs covered only by advisory items (empty "Obligations" section under DESIGN 3.3)

BFSI × HK (H7), public sector × UK and × US (supplier-only, H4).

---

## 5. Tests (`test/industry-posture.test.ts`)

**Are the current membership assertions the right ones?** They are mostly right, and they target the V1 rule fixes, which is the correct focus. Three should change:
- **`:345`** asserts `hls.lifesci eu EU_CRA = likely_confirm`. It encodes H1; invert it.
- **`:303`** asserts `HK_HKMA` typical is `advisory`. It encodes the H7 paradox as expected behaviour. Keep it only with a comment pointing to H7, so the fix updates it on purpose.
- **`:350`** ("Japan has no sector-driven regime in any vertical") is a statement about a gap, not about membership. Move it into the exact `notCovered` assertion (proposal 1) so that adding G-BFSI-4 is a reviewed diff.

The assertions mostly check `not.toBe('not_applicable')` and single grades. The proposals below add exact sets and rule IDs, which catch a rule firing for the wrong reason.

**Proposed additional assertions (10):**

1. **Exact operator-based `notCovered`.** After H4, `INDEX.notCovered` sorted equals the 16 pairs in section 4.1. A change to coverage is then always a reviewed diff.
2. **Exact sector-driven set for the bank, typical tier.** `regimesFor(INDEX, 'bfsi', j, {sectorDrivenOnly: true}).filter(e => e.profile === 'bfsi.bank')` mapped to `registry:regime` equals:
   - EU: `{EU_DORA, EU_NIS2, res:EU_DORA}`
   - UK: `{UK_OPRES, UK_PRA_SS2_21, UK_CTP, res:UK_OPRES}`
   - US: `{US_GLBA, US_NYDFS_500, US_SEC_CYBER, res:US_NYDFS_500, res:US_FFIEC_BCM}`
   - SG: `{SG_MAS_TRM, res:SG_MAS_BCM, res:SG_MAS_TRM}`
   - AU: `{AU_APRA_CPS230, AU_APRA_CPS234, AU_SOCI, res:AU_APRA_CPS230}`
   - IN after H6: `{IN_RBI_PAYMENT}`
3. **DORA across EU BFSI.** For `bfsi.bank`, `bfsi.insurer`, `bfsi.market_infra` and `bfsi.payments` in the EU, typical `EU_DORA` is `applies`, and Resilience IQ `EU_DORA` is `applies`. `EU_NIS2` is `not_applicable` for the insurer and payments profiles and `advisory` (rule `EU_NIS2.7`) for the bank and market infrastructure.
4. **Rule IDs, not just grades, for the telecom NIS2 path.**
   - EU: `tem.telecom` typical rule = `EU_NIS2.5` (the size-independent special type) and sector-only rule = `EU_NIS2.8`.
   - UK: `tem.telecom` never has `UK_NIS`, `UK_CSR_BILL` or `EU_NIS2.1`.
5. **Life sciences after H1 and H2.** `hls.lifesci`: `EU_CRA` is `not_applicable` in both tiers; `US_HIPAA` typical = `likely_confirm`, rule `US_HIPAA.2`. Control case: `hls.provider` US `US_HIPAA` typical rule = `US_HIPAA.1`.
6. **Universities after H3.** `ps.university` EU: `EU_NIS2` `not_applicable`. `ps.research` (commercial research organisation) EU: `EU_NIS2` `applies` via `EU_NIS2.8`.
7. **No jurisdiction leak.** For every entry whose grade in either tier is above `not_applicable`, the regime's registry `jurisdiction` is the profile's jurisdiction, or a member state in its `memberStates` (`fr`, `de`), or a US state in its `states` (`us_ca`, `us_ny`), or one of the provider-driven extraterritorial regimes (`US_CLOUD_ACT`, `US_FISA_702`). This catches a rule that loses its establishment test.
8. **Horizontal regimes are never sector-driven.** `EU_GDPR`, `UK_GDPR`, `EU_AI_ACT`, `US_CCPA`, `SG_PDPA`, `AU_PRIVACY`, `IN_DPDP`, `IN_CERT_IN`, `HK_PDPO`, `JP_APPI`, `US_CLOUD_ACT` and `US_FISA_702` have `sectorDriven === false` for every profile. After H5, `US_CCPA` and `SG_PDPA` are `not_applicable` for `ps.body`.
9. **Singapore CII.** `SG_CYBERSECURITY_ACT` typical = `applies` for `tem.energy`, `tem.telecom` and `tem.water` in SG, and appears for no profile outside SG. After M6, sector-only = `likely_confirm` for `hls.provider` and `ps.body` in SG.
10. **Supplier rows never create coverage.** For every `role: supplier` profile, removing its entries leaves `notCovered` unchanged. With `UK_CTP.1` and `dora_ctpp_designated` (designation-only), no in-scope operator profile's typical tier is graded `applies`.

---

## 6. Decisions for the owner

| # | Decision | Options | Recommended default |
|---|---|---|---|
| R-1 | VQ-7 sign-off on profiles 1.0.0 | A approve as is; B approve after H1 to H4 land with the regenerated golden; C defer to V2 | **B.** The fixes are data plus a small `notCovered` change |
| R-2 | Health payers (M1) | A BFSI `insurance` plus a `bfsi.health_insurer` profile; B HLS `healthcare_provider` with an A3 mapping change | **A.** It matches Sovereign IQ A3 and DORA and Solvency II, and HIPAA is carried by the flag |
| R-3 | Universities (H3) | A split into `ps.university` and `ps.research`; B keep one profile and add a condition note | **A.** Only a split lets the index show both the NIS2 exclusion and the member-state option |
| R-4 | Add the M8 gaps to DESIGN section 10 | A add all, with HK Cap. 653 High; B add only the S items | **A.** UNSOURCED items stay consultant-only until sourced |
| R-5 | VQ-5 client editions given M7 | A keep VQ-5 and accept that the first client editions are thin until V2; B allow S-status rules in client editions with a "secondary source, counsel to confirm" label | **A.** B would put unverified regulatory statements before a client, against area 9 |

---

## 7. Sources (all checked 25 Dec 2026)

| Topic | Source | Status |
|---|---|---|
| NIS2 Art. 6(41) research organisation excludes educational institutions; Art. 2(5)(b) member-state option | NCSC-FI (Traficom): https://www.kyberturvallisuuskeskus.fi/en/our-activities/regulation-and-supervision/public-administration-and-research-organisations ; Irish NCSC: https://www.ncsc.gov.ie/pdfs/NCSC_NIS2_2_ENTITIES.pdf ; primary (not reachable): https://eur-lex.europa.eu/eli/dir/2022/2555/oj | S |
| CRA Art. 2 exclusions (MDR, IVDR, vehicle type-approval) | Primary (not reachable): https://eur-lex.europa.eu/eli/reg/2024/2847/oj ; secondary: https://www.european-cyber-resilience-act.com/Cyber_Resilience_Act_Article_2.html ; https://insights.citeline.com/MT145842/Medical-Devices-Excluded-From-EU-Cyber-Resilience-Act-Proposals | S (paragraph number to confirm) |
| HIPAA covered entities | https://www.law.cornell.edu/cfr/text/45/160.103 ; https://www.hhs.gov/hipaa/for-professionals/covered-entities/index.html | S |
| CCPA "business" excludes government and (generally) nonprofits | https://cppa.ca.gov/regulations/pdf/ccpa_updates_cyber_risk_admt_appr_text.pdf ; https://www.cppa.ca.gov/pdf/business_comply.pdf | S |
| Singapore PDPA s.4(1)(c) public agencies | PDPC: https://www.pdpc.gov.sg/-/media/Files/PDPC/PDF-Files/Sector-Specific-Advisory/advisory-guidelines-for-the-social-services-sector.pdf ; primary (not reachable): https://sso.agc.gov.sg/Act/PDPA2012 | S |
| RBI payment-data storage applies to all banks | https://www.rbi.org.in/Scripts/FAQView.aspx?Id=130 | S |
| NYDFS Part 500 and national banks | https://www.dfs.ny.gov/cybersecurity/faqs ; https://www.arnoldporter.com/en/perspectives/advisories/2018/02/nydfs-issues-new-cybersecurity-faqs | S |
| HK Cap. 653 in force 1 Jan 2026; sectors; does not bind Government | https://www.news.gov.hk/eng/2025/06/20250627/20250627_104150_298.html ; https://www.info.gov.hk/gia/general/202506/27/P2025062700238.htm ; https://sb.gov.hk/eng/CI/faq.html ; https://www.stephensonharwood.com/insights/protection-of-critical-infrastructures-computer-systems-ordinance | S (sector list and the Government point from secondary sources) |
| Japan ESPA specified essential infrastructure, since 17 May 2024 | https://www.cao.go.jp/keizai_anzen_hosho/suishinhou/infra/doc/infra_gaiyou_eng.pdf | S |
| Singapore CII sectors (11, including healthcare, government, banking and finance) | https://www.csa.gov.sg/legislation/cybersecurity-act/ | S |
| AU SOCI critical education assets | https://www.cisc.gov.au/information-for-your-industry/higher-education-and-research/legislation-regulation-and-compliance/soci-act-2018 | S |
| APRA regulated population; NYDFS money transmitters; UK NIS health scope; Reg SCI; NAIC #668; FERPA; FCC CPNI; AWIA; TSA; India telecom rules; JP FSA guidelines; HK SVF; AU Privacy Act and state agencies | — | **UNSOURCED** (what would settle each is given in the finding) |

For V2 to reach V, the session network needs `eur-lex.europa.eu`, `sso.agc.gov.sg`, `leginfo.legislature.ca.gov`, `www.ecfr.gov`, `www.legislation.gov.uk` and `www.elegislation.gov.hk` allowed.
