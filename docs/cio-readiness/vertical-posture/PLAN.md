# Industry Vertical Posture: phased plan

**Date:** 25 Dec 2026  **Status:** approved 25 Dec 2026: the owner accepted every recommended default (V-D1 to V-D8). V0 design pack approved 25 Dec 2026 ([design/DESIGN.md](design/DESIGN.md)): the owner accepted every recommended default for VQ-1 to VQ-10. V1 built 25 Dec 2026, awaiting practice-lead review (status note under Phases).
**Owner request:** "Create a Vertical posture for LTM Vantage" (an industry vertical view across accelerators).
**Verticals in scope (owner, this request):** BFSI; Healthcare & life sciences; Public sector; Telecom, energy & manufacturing.

## What it is

One page per client, and one brief per industry, that answers the CIO question: **"Given my industry and where I operate, what applies to me, where do I stand, and what should I do first?"**

It draws on the accelerators LTM already runs. It does not ask a new questionnaire or compute a new score:

| Source | What it contributes to the vertical view |
|---|---|
| Sovereign IQ (engine 4.9.0; registry 1.2.0 and questions 4.4.0 since V1) | The sector-specific regulations that apply (DORA, PRA SS2/21, NYDFS 500, MAS TRM, APRA CPS 230/234, HIPAA, FedRAMP, SecNumCloud, NIS2, SOCI, UK NIS and others), and the client's exposure and gaps against them |
| Resilience IQ | Operational-resilience obligations (today 7 regimes, all financial sector) and the client's resilience posture |
| FinOps IQ (engine 3.6.4) and Cost IQ (engine 11.5.0) | Cost and value position, and where a sector obligation raises cost (for example a sovereignty or residency requirement) |
| Cloud IQ, Strategy IQ | Context only until their CIO-readiness phases land |
| Offerings catalogue (WS-S5) and platform playbook (WS-S3) | "How LTM can help" for that industry, typed advisory, implementation or transformation |

## Rules it must keep

1. **Sector is a context fact** (GLOBAL-COVERAGE rule). It selects regulations, wording, published data and offerings. It is never scored and never re-weights a score.
2. **No new score.** The page shows each accelerator's own results side by side, plus the obligations the sector brings. Any combined headline is a count or a list, not an index.
3. **Every statement has a claim ID** (WS-S2), the same register and checks as the accelerators. Unsourced items are consultant-only.
4. **No sector benchmark without a published source** (Cloud IQ's current sector medians are unsourced and are not used).
5. **Coverage statement** (G3): markets and sectors not covered are named.
6. Scorecard area 13 applies to the client page and the industry brief: every number traces; assumptions are registered; nothing reads as a commitment.

## What exists and what is missing (discovery, 25 Dec 2026)

| Item | State |
|---|---|
| Sector taxonomy | Four different vocabularies: Sovereign IQ `org.sector` (23 values), FinOps IQ `SECTORS` (12), Cost IQ CORE-02 (15), Cloud IQ labels (8). No crosswalk |
| Regulations by sector | In Sovereign IQ's 42 regimes, sector lives only inside applicability rules (`org.sector`, `ent.flags`, `ent.ci_regimes`, predicates such as `financial_sector`, `nis2_annex_i`). No sector index |
| BFSI | Strong: 13 sector regimes in Sovereign IQ; all 7 Resilience IQ regimes |
| Healthcare & life sciences | Thin: HIPAA plus health branches of SecNumCloud, C5 and AU Privacy. Missing: EHDS, UK DSPT/NHS, GxP (EU Annex 11, FDA 21 CFR Part 11), EU MDR for software; added by V0 (VQ-1): France HDS certification, Germany §393 SGB V, Australia My Health Records Act s.77 |
| Public sector | Moderate: EU CSF SEAL, SecNumCloud, C5, FedRAMP. Missing: UK government security classifications and G-Cloud/Cyber Essentials, US StateRAMP, AU IRAP/PSPF |
| Telecom, energy & manufacturing | Moderate via NIS2, UK NIS, UK Cyber Security and Resilience Bill, SOCI, SG Cybersecurity Act. Missing: UK Telecommunications (Security) Act 2021 and Code of Practice; NERC CIP; IEC 62443 (OT); EU CER Directive. A telecom sector option was added in V1. EU EECC Art. 40 is withdrawn (VQ-1): NIS2 Art. 43 deleted it from 18 Oct 2024 and NIS2 is in the registry |
| Resilience obligations outside finance | None |
| Client or engagement entity | None. Assessments are joined only by free-text client name (one link: Cost IQ to FinOps IQ) |
| Practice lead for industries | None (five domain leads exist) |

## Phases

| Phase | Name | Delivers | Gate |
|---|---|---|---|
| V0 | Design pack | Decision, buyer, edge; the client page and industry brief layouts; data model; sector crosswalk design; list of content gaps per vertical with sources to obtain | Owner approves |
| V1 | Sector taxonomy and regulation index | One shared sector list with a crosswalk from all four vocabularies (adds a telecom option); a derived, tested index of which Sovereign IQ and Resilience IQ regimes apply to each vertical and jurisdiction, computed from the existing applicability rules (no hand tags); CI test that the index cannot drift from the registries | Tests in CI; practice-lead review |
| V2 | Content gaps | Sourced registry entries for the missing regulations above, through the owning accelerator's registry (Sovereign IQ or Resilience IQ), with CLM IDs and counsel flag. Resilience obligations for healthcare, public sector and critical infrastructure | Claims check passes; practice-lead review; counsel flag set |
| V3 | Industry briefs | A pre-engagement brief per vertical, by jurisdiction: what applies and why, the main risks the regulations target, which LTM accelerator assesses each, published market data with source/year/sample, and How LTM can help. Server-rendered PDF (WS-S4) | Area 13 audit; CIO challenge test (ten hardest questions) |
| V4 | Engagement link | An `Engagement` record (client, sector, jurisdictions, owner) that FinOps IQ, Sovereign IQ, Cost IQ and Resilience IQ assessments reference by ID. Retention and access rules as the existing models (WS-S6) | `check:backend`; data-protection review |
| V5 | Client vertical posture page | One page per engagement: sector obligations that apply, each accelerator's headline and top findings mapped to those obligations, cross-domain dependencies (for example a residency requirement and its cloud-cost effect from FinOps/Cost IQ), sequenced roadmap, How LTM can help. Executive PDF and backlog CSV | Trace test; reconciliation with each accelerator's own report; browser tests |
| V6 | Re-score | Scored against all 13 areas | All Pass, or Partials accepted in writing |

**V1 status (25 Dec 2026): built, awaiting practice-lead review.** `packages/engine-core/src/industry-posture/` holds the taxonomy (25 sectors, 9 verticals), the crosswalk (61 rows; every option of Sovereign IQ A3, FinOps IQ SC-07, Cost IQ CORE-02 and the Cloud IQ labels maps once), the profile set (25 profiles × 8 jurisdictions × 2 tiers plus a neutral baseline; VQ-7: domain leads review the typical-entity answers, the owner approves) and `buildRegulationIndex()`, which runs Sovereign IQ and the shared condition evaluator with no hand tags. `test/industry-posture.test.ts` checks crosswalk completeness and sync, schemas, coverage, dead sector rules, drift against `test/golden/industry-posture-index.json` (792 entries) and expected membership per vertical. Owner-approved logic fixes (VQ-8) applied as rule data: R1 (A3 `telecom`), R3, R4, R5, R7 and R14 (B1 `us_federal_banking_supervised`); Sovereign IQ registry 1.2.0, questions 4.4.0. FinOps IQ SC-07 split `telecom_media` into `telecom` and `media_entertainment` (VQ-2; `telecom_media` retired but valid; engine 3.6.4). Golden changes and their reasons: [design/V1-golden-diffs.md](design/V1-golden-diffs.md). Open items for `sovereignty-compliance-lead` are listed there.

**V1 review round (25 Dec 2026).** Two practice-lead reviews ([sovereignty](design/V1-review-sovereignty.md): changes required; [industry](design/V1-review-industry.md): approve with changes). Applied: sovereignty H1, H2, M1 to M4, L1, L2, L4, L5; industry H1 to H4, H6 and H7 (IRDAI likely, confirm; HKMA through sovereignty H1); new claims CLM-SOV-276 to -279; profiles 1.1.0 (`ps.university` added); `notCovered` from operator profiles only (16 pairs). Details and golden diffs: [design/V1-golden-diffs.md](design/V1-golden-diffs.md) section 5.

**V1 gate items:**
- **S4 calibration engine patch: approved by the owner on 25 Dec 2026; built as a separate commit in this change.** sovereignty review H3 option A, Sovereign IQ engine 4.9.1. A per-assessment single-answer swing guard replaces the count-only `MIN_SCORED_CONTROLS` guard, and ASM-SOV-004 is restated. Built: engine 4.9.1 (`maturity.maxSingleAnswerSwing`, `maturity.withheldReason`); swing tests run over all 300 frozen samples and a new corpus with every current option. Open for the owner: T1 (transfer routes) is outside the guard, like T2; counting it would withhold ARC3 and ARC5 executive (21.4 points).
- VQ-7: the owner signed off profiles 1.1.0 on 25 Dec 2026 (industry review R-1, option B).

**V2 inputs from the reviews (not V1 blockers):**
- Industry H5: `US_CCPA` and `SG_PDPA` must not apply to public bodies. It needs claims for the CCPA government exclusion and PDPA s.4(1)(c) first.
- Industry M1: health payers. Remove "payers" from `healthcare_provider`; add a `bfsi.health_insurer` profile with HIPAA; `DE_C5.1` and German statutory insurers.
- Industry M2: NYDFS Part 500 and national banks. Make the conditional reason, and the NYDFS flag on `bfsi.payments`, one rule.
- Industry M3: `bfsi.market_infra` entries for UK, US, AU, HK and JP; SEC Regulation SCI as gap G-BFSI-5.
- Industry M4: `bfsi.payments` AU entry; `AU_APRA_CPS230.2` and `CPS234.2` for `other_financial` lowered to advisory.
- Industry M5: split A3 `health` into provider and pharma or medtech; restrict `UK_NIS.2`, `DE_C5.1`, `FR_SECNUMCLOUD.2` and `AU_PRIVACY.1` to providers.
- Industry M6: `SG_CYBERSECURITY_ACT.2` sector-only rule.
- Industry M7: verification and claims per tier in the index; client-visible counts per pair; VQ-5 client editions wait for V on DORA and NIS2.
- Industry M8: proposed gaps G-TEM-7 (HK Cap. 653, High), G-TEM-8, G-PS-7, G-PS-8, G-BFSI-5 to -8, G-TEM-9, G-TEM-10.
- Industry L2 to L7: the `natural_resources` basis; aligning the Cloud IQ manufacturing candidates; `verticalPrefills: false` for cross-vertical partial rows; leaving UNSOURCED rules out of the sector-driven counts and `notCovered`; explicit blank profile cells with reasons; `ps.body` government level.
- Sovereignty: SA-2 mapped to `HK_HKMA` required controls (G-BFSI-3); A3 `research` added to `AU_SOCI.2`; the CRA flag split into "manufacture products with digital elements"; the SS2/21 March 2026 update in the next status sweep; an A3 education option; `DE_C5.2` narrowed to federal bodies once CLM-SOV-075 is sourced.

V1 and V3 can ship before V4: the industry briefs are useful in pre-sales without any client data.

## Owner decisions (approved 25 Dec 2026, all recommended defaults)

| # | Decision | Recommended default |
|---|---|---|
| V-D1 | Shape | A read-only aggregation with no new score (rules 1 and 2). An industry brief (pre-engagement) and a client page (in engagement) |
| V-D2 | Name | "Industry Posture" inside LTM Vantage (not a new IQ accelerator, since it scores nothing) |
| V-D3 | Sector taxonomy | One shared list with a crosswalk; keep each accelerator's existing question and map it. Add a telecom option to Sovereign IQ A3 and FinOps IQ SC-07 (context only, no score change) |
| V-D4 | Regulation index | Derived from existing applicability rules, not hand-tagged; a `sectors` field is added only where a rule cannot express it |
| V-D5 | Practice lead | One new agent, `industry-verticals-lead`, for briefs and cross-domain mapping; regulatory content still goes through `sovereignty-compliance-lead` and `resilience-lead` |
| V-D6 | Client linkage | Add an `Engagement` record (V4). Without it, the client page can only match by typed client name, which is not reliable |
| V-D7 | Order | V0, V1, V3 first (briefs usable in pre-sales), then V2 gaps, then V4 to V6 |
| V-D8 | Market data | Published sector data only, with source, year and sample; none shown as LTM peer benchmarks |

## Dependencies and risks

- Counsel review (area 9) still blocks external use of any regulatory statement, as for every accelerator.
- The portfolio review's platform blockers (hosting account, transfer instrument, pilots) apply here too.
- This overlaps the portfolio review's Phase 3.2 "integrated CIO view" and its owner decision 4. Recommended: treat this plan as that phase, with the industry lens.
- Resilience IQ v2 is not built; its contribution to V5 is the current engine until RQ3 onward lands.
