# Industry Posture V1: review of the Sovereign IQ rule changes

**Date:** 25 Dec 2026  **Reviewer:** `sovereignty-compliance-lead` (AI practice-lead agent). I advise; I do not sign off. The product owner approves, and qualified counsel reviews regulatory statements before external use. Internal consultant use only; nothing here is legal advice.

**Scope:** commit `b33d029` on `claude/dreamy-ramanujan-4tb9bg`, the Sovereign IQ part only: `packages/engine-core/src/accelerators/sovereign-iq/registry/regimes.json` (registry 1.2.0), `.../v4/question-bank.json` (questions 4.4.0), `packages/engine-core/test/sovereign-iq-v4.test.ts`, read against `V1-golden-diffs.md`, `DESIGN.md` section 6.3 and `regulation-index-preview.md`.

**What I ran:** `npx vitest run` on `sovereign-iq-v4.test.ts` and `industry-posture.test.ts` (259 tests, all pass); `npm run audit:engines` (no Sovereign IQ range or blank-flatters fault); and two scratch probes against the engine (assessment date 25 Dec 2026 or the test date 23 Oct 2026). The results are quoted where they support a finding.

**Source access:** direct fetches of `eur-lex.europa.eu` and `www.legislation.gov.au` fail in this session (host not resolvable). Every source below was therefore seen only in search results and is labelled **S**. To upgrade any of them to V, those hosts have to be allowed in the session's network settings.

## 1. Verdict

**Changes required.** Most of the six fixes are right for their regulation. R1 keeps telecoms out of UK NIS, out of the UK Bill and out of the NIS2 Art. 26(1)(b) representative rule. R3, R5, R7 and R14 are sound in direction. Three problems should be fixed before the V1 gate:

- **R4 creates a grade inversion.** A Hong Kong bank that says it is HKMA-authorised now grades lower (advisory, no finding) than one that says nothing (likely_confirm, with a scope finding). The index golden shows it for `bfsi.bank`.
- **R1 leaves small telecoms operators graded "NIS2 not applicable".** This happens in executive mode always, and in workshop mode whenever B2 is blank, although NIS2 covers these providers whatever their size.
- **The S4 freeze hides a real defect.** The rule "at least 5 controls means no single answer moves maturity more than 20 points" does not hold in general. It is stated as fact in the assumption register (ASM-SOV-004).

All three fixes are small. Two are rule data, and the third is one engine guard, for which I recommend a default below. Freezing the corpus is acceptable as test hygiene only if the guard is fixed too.

## 2. Rule-by-rule judgement (question 1)

| Fix | Correct for its regulation? | Claims cited | Judgement |
|---|---|---|---|
| R1 A3 `telecom` | **Yes for NIS2 Annex I**: digital infrastructure includes providers of public electronic communications networks and publicly available services (S). **Yes to keep it out of `UK_NIS.2`**: UK telecoms security sits in the Communications Act 2003 s.105A onward, inserted by the Telecommunications (Security) Act 2021 and enforced by Ofcom (S), not in the NIS Regulations 2018 (CLM-SOV-093). **Yes to keep it out of `UK_CSR_BILL.1`**: CLM-SOV-097 describes the Bill as adding data centres and managed service providers, not telecoms. **Yes to keep it out of `EU_NIS2.1`**: Art. 26(1)(b) and 26(3) (CLM-SOV-025) do not cover public e-comms, which fall under Art. 26(1)(a) instead (S). Adding it to `nis2_annex_i`, B2 and B3 is right | CLM-SOV-020 to -023 support NIS2. CLM-SOV-155 does **not** support the SOCI sector list (question 3) | Approve, with findings H2 and L1 |
| R3 public administration → SEAL, SecNumCloud, C5 | Yes, at **advisory**. SEAL is a procurement framework (CLM-SOV-067). SREN Art. 31 and the "cloud au centre" circular reach French State administrations, certain State operators and listed groupings (CLM-SOV-070, -071). A3 `public_administration` also includes local bodies, but the reason text names the State bodies, so advisory is not an overclaim. `DE_C5.2` stays UNSOURCED and consultant-only (CLM-SOV-075) | Correct | Approve, with finding L4 |
| R4 `HK_HKMA.2` | The sector-only rule is reasonable. Under the Banking Ordinance (Cap. 155) ss.11-12, only an authorised institution may carry on banking or deposit-taking business in Hong Kong, and SA-2 is addressed to authorised institutions (S). `likely_confirm` is right for sector only, because A3 `banking` also covers money lenders and stored-value licensees that are not AIs. **But `HK_HKMA.1` stays advisory, so the grades invert** (H1) | CLM-SOV-180 (S). Its primary URL is a law-firm page, and the HKMA circular sits only in `secondaryUrls` | Changes required (H1) |
| R5 `UK_PRA_SS2_21.2` | Yes for banks and insurers. SS2/21 is addressed to banks, building societies, PRA-designated investment firms and insurers (S). FMIs and FCA-solo firms are correctly left out of the sector list. **But the rule fires for a firm that has said it is FCA solo-regulated**, which by definition is not PRA-authorised (M2) | CLM-SOV-088 gives SS2/21's dates, **not its scope**, so status "V" overstates | Approve with changes (M2) |
| R7 `EU_CRA.1` → likely_confirm | Yes (question 2). The reason omits the Act's sector exclusions, and the typical-entity profiles apply it to medical devices and vehicles, which the CRA excludes (M1) | CLM-SOV-064, -065 support the dates. Art. 69(3) is the article for "already on the market" but is not cited | Approve with changes (M1) |
| R14 B1 `us_federal_banking_supervised` | Yes. The FFIEC BCM booklet (Nov 2019) was issued with OCC Bulletin 2019-57, FDIC FIL-71-2019 and Fed SR 19-13 (S). It is examiner guidance, as `US_FFIEC_BCM.1` says | Basis carries citations. The FDIC lists FIL-71-2019 as inactive (S) | Approve, with finding L2 |

## 3. Findings, ranked

### High

**H1. HKMA grade inversion: stating the authorisation lowers the grade.**
- *Evidence:* `regimes.json:6969` (`HK_HKMA.1` `"grade": "advisory"`) and `regimes.json:6982` (`HK_HKMA.2` likely_confirm). Probe on an HK bank in executive mode:
  - B1 blank → `likely_confirm (HK_HKMA.2)` and scope finding `F-SCOPE-HK_HKMA`;
  - B1 `none` → the same;
  - B1 `hk_hkma_authorised` → `advisory (HK_HKMA.1)` and **no finding**.

  Golden `test/golden/industry-posture-index.json`, `bfsi.bank`/`hk`: `typical` advisory, `sectorOnly` likely_confirm.
- *Consequence for a CIO:* the more precise answer makes the regulation look less relevant. The brief shows "HKMA: for awareness" for a typical HK bank and "may apply – confirm" for an unspecified one. Every sibling rule grades the stated licence `applies`: `UK_PRA_SS2_21.1`, `SG_MAS_TRM.1`, `AU_APRA_CPS230.1`, `AU_APRA_CPS234.1`, `US_GLBA.1`.
- *Fix (recommended default; answers question 2):* raise `HK_HKMA.1` to `applies` at `regimes.json:6969`. Replace its reason with:
  > "You said you are an HKMA-authorised institution. HKMA's Supervisory Policy Manual modules TM-G-1 (technology risk management), SA-2 (outsourcing) and OR-2 (operational resilience), read with its circular on cloud computing of 31 Aug 2022, set the supervisory expectations for your cloud and outsourcing arrangements. This assessment does not yet map these modules to specific controls; confirm the expectations with your HKMA case team."

  Add the verification note "V1 review: advisory → applies to remove the inversion with HK_HKMA.2".
  - *Golden impact:* ARC4 (both modes) changes `HK_HKMA` from advisory to applies, so the summary's "applies" count rises by one. The index `bfsi.bank`/`hk` typical changes to applies.
  - *Also:* in CLM-SOV-180, make the HKMA circular (`https://brdr.hkma.gov.hk/.../20220831-1-TC.pdf`) and SA-2 on hkma.gov.hk the primary sources and move the law-firm page to `secondaryUrls`.
  - *V2:* `HK_HKMA` has no `requiredControls`, so in the exposure view an `applies` grade reads "No control in this assessment is required by this regime". Map SA-2 to `SOV.TP.REGISTER`, `SOV.EXIT.PLAN` and `SOV.TP.AUDIT` (as `SG_MAS_TRM` does) once SA-2 is read on hkma.gov.hk (G-BFSI-3).
  - *Test:* add an invariant that, for every regime, adding a B1 or B3 flag never lowers the grade order (applies > likely_confirm > advisory > not_applicable). It would have caught this.
- *Sources:* HKMA SA-2 and the authorisation regime page (S), listed in section 6.

**H2. Small telecoms operators (and small DNS, TLD and trust-service providers) are graded "NIS2 not applicable" (question 4).**
- *Evidence:* `EU_NIS2.10` at `regimes.json:731` (`nis2_sector` and `small_or_micro` → not_applicable). It is reached whenever `ent.nis2_special_type` is unknown. B2 is `mode: follow_up` (`question-bank.json:153`), so **executive mode never asks it**. Probe, EU establishment, under 50 staff and under €10M turnover, B2 blank:
  - `executive small telecom → not_applicable (EU_NIS2.10), asked B2: false`;
  - `workshop small telecom → not_applicable (EU_NIS2.10), asked B2: true`;
  - the same for `digital_infrastructure`.
- *Law:* NIS2 Art. 2(2)(a) applies the Directive "regardless of their size" to providers of public electronic communications networks or publicly available electronic communications services, trust service providers, TLD registries and DNS service providers. Art. 3(1)(b)-(c) makes QTSPs, TLD registries and DNS providers essential whatever their size, and public e-comms providers essential if at least medium-sized (CLM-SOV-023; Art. 2(2) wording S).
- *Consequence:* the CIO self-serve door-opener tells a small EU telecoms operator that NIS2 does not apply. That is a false negative on the regime with the largest penalty in its sector.
- *Fix (exact rule data):* insert two rules in `EU_NIS2.applicability.rules` **after `EU_NIS2.9` and before `EU_NIS2.10`**. The engine takes the first match, so medium and large operators still reach `EU_NIS2.8` (applies) and uncertain sizes reach `EU_NIS2.9`. Use new IDs so that saved results keep their rule IDs.

```json
{
  "id": "EU_NIS2.12",
  "when": { "all": [
    { "fact": "org.sector", "op": "eq", "value": "telecom" },
    { "fact": "derived.size_class_eu", "op": "eq", "value": "small_or_micro" },
    { "fact": "ent.nis2_special_type", "op": "is_unknown" }
  ] },
  "grade": "likely_confirm",
  "reason": "Providers of public electronic communications networks or publicly available electronic communications services are in NIS2 scope whatever their size; below medium size they are important entities. Confirm that your networks or services are offered to the public.",
  "basis": "Art. 2(2)(a), 3(1)(c), 3(2)",
  "claims": ["CLM-SOV-023"],
  "verification": { "status": "S", "checked": "2026-12-25", "by": "sovereignty-compliance-lead (agent)", "note": "V1 review: size-independent scope for public e-comms when B2 is not answered (always in executive mode)." }
},
{
  "id": "EU_NIS2.13",
  "when": { "all": [
    { "fact": "org.sector", "op": "eq", "value": "digital_infrastructure" },
    { "fact": "derived.size_class_eu", "op": "eq", "value": "small_or_micro" },
    { "fact": "ent.nis2_special_type", "op": "is_unknown" }
  ] },
  "grade": "likely_confirm",
  "reason": "Small digital infrastructure providers are outside NIS2 unless they are a DNS service provider, a top-level domain registry or a trust service provider; these are in scope whatever their size. Confirm whether you are one of these.",
  "basis": "Art. 2(2)(a), 3(1)(b)-(c)",
  "claims": ["CLM-SOV-023"],
  "verification": { "status": "S", "checked": "2026-12-25", "by": "sovereignty-compliance-lead (agent)", "note": "V1 review: size-independent special types when B2 is not answered." }
}
```

  - When B2 is answered `none`, `is_unknown` is false and `EU_NIS2.10` still grades not applicable, which is correct. When B2 is answered `public_ecomms`, `EU_NIS2.5` fires first, as today.
  - The `EU_NIS2.2` guard (no EEA establishment) precedes these rules, so no establishment test is needed.
  - In `nis2Class`, `likely_confirm` carries no class, so no code change is needed.
  - Also change the A3 label at `question-bank.json:45` to "Telecommunications: public fixed, mobile or satellite networks and services". Art. 2(2)(a) is about *public* networks and services. Add to the help text: "A private network for your own use is not telecommunications here."
  - Raise the rule count in `sovereign-iq-v4.test.ts:146` to 98. Add explicit tests:
    - small EU telecom in executive mode → `EU_NIS2.12`;
    - small EU telecom with B2 `none` → `EU_NIS2.10`;
    - large EU telecom → `EU_NIS2.8`.
  - *Golden impact:* none for ARC1-ARC5, because none is small in a NIS2 sector. The index changes only if a profile is small.

**H3. The S4 "20 points" bound is not a property of the engine; freezing the corpus hides it (question 5).**
- *Evidence:*
  - `evaluate.ts:30` uses `MIN_SCORED_CONTROLS = 5`, a count of controls. Weights are C 3, H 2, S 1 (`controls.json` `weights`).
  - Over n controls, one answer can move maturity by up to (its control's weight ÷ the total weight) × 100. With five controls weighted 2, 1, 2, 1, 2 that is 25 points. With one C control and four S controls it is 3/7, or 43 points.
  - `assumptions.json:44` (ASM-SOV-004) tells the reader the opposite: "Below 5, one answer could move the score by more than 20 points", which implies 5 or more is safe.
  - My probe on the un-frozen sample 140, workshop: `B5` moves maturity by **25**.
  - The frozen corpus passes partly because of the slice. The swing tests check only `SAMPLES.slice(0, 150)` (`sovereign-iq-v4.test.ts:493, 505`), and frozen samples 160, 183 and 296 have a single-question weight share above 20%. Their measured swings were 16, because a "lower of" combination caps them.
  - The archetypes' largest executive swings are 14 to 15 points.
- *Judgement:* freezing the corpus is good regression hygiene. A seed set that reshuffles whenever an option is added is a poor regression corpus. But the freeze is **not acceptable as the only response**. The 25-point move is a calibration defect in the guard, and it reaches the client through the assumption register (scorecard area 13(b): an assumption whose stated sensitivity is wrong).
- *Options:*
  - **A (recommended default).** Keep the frozen corpus. Replace the count-only guard with a direct sensitivity guard:
    - The engine computes `maturity.maxSingleAnswerSwing`. For each asked maturity question other than T2, it re-scores the already-built `results` with that question's org-scope controls set to their lowest and highest reachable state, respecting `combine: 'lower'`. This is arithmetic only, with no re-run of applicability.
    - It withholds the number when the swing exceeds 20, with the existing wording, and keeps `MIN_SCORED_CONTROLS = 5` as a floor.
    - The methodology states "one answer can move this score by up to N points".
    - Rewrite ASM-SOV-004 to "A maturity number is shown only when no single answer (T2 aside) can move it by more than 20 points; the engine checks this for each assessment."
    - Extend the two swing tests to all 300 samples. Add a second, un-frozen corpus (including the new options) that asserts the bound whenever a number is shown.
    - *Expected golden impact:* none. The archetypes' largest measured swings are 14 to 15.
  - **B.** Restate the bound as 25 points. Not recommended: a C-weight control can still reach 43.
  - **C.** Raise `MIN_SCORED_CONTROLS`. It needs 13 or more to bound the C and S case, which withholds far too many scores.
- *Owner decision:* this changes engine behaviour (a patch version, 4.9.1), so it needs the owner's approval and its own PR. V1 can merge with the freeze if A is tracked as a V1 gate item.

### Medium

**M1. The CRA reason and the typical profiles ignore the Act's exclusions.**
- *Evidence:*
  - `regimes.json:2037-2045`: the reason has no exclusions and the basis is "Art. 14, 71".
  - `profiles.json:335` (`hls.lifesci`): "Device makers with software or connected devices place products with digital elements on the EU market."
  - `profiles.json:719-736` (`tem.manufacturing`, label "machinery, electronics, vehicles").
  - The index lists EU_CRA for healthcare "(device makers)" (`V1-golden-diffs.md:45`).
- *Law:* CRA Art. 2(2) excludes products covered by the MDR (EU) 2017/745, the IVDR (EU) 2017/746 and type-approved motor vehicles under Regulation (EU) 2019/2144 (S). Art. 14 duties fall on manufacturers, not distributors (S). Art. 69(3) applies Art. 14 to products placed on the market before 11 Dec 2027 (S).
- *Consequence:* `likely_confirm` on a regime with a quantified cap raises a **High** scope finding (probe: `F-SCOPE-EU_CRA` severity High). For a medical-device maker it points at a regime that does not cover its devices.
- *Fix:*
  - `regimes.json:2045`: set basis to `"Art. 2(2), 14, 69(3), 71(2)"`.
  - `regimes.json:2043`: set the reason to:
    > "You sell software or connected products in the EU. If you manufacture products with digital elements in scope, reporting of actively exploited vulnerabilities and severe incidents (Art. 14) has applied since 11 Sep 2026, including for products already on the market (Art. 69(3)); the rest of the Act applies from 11 Dec 2027. Medical and in vitro diagnostic devices and type-approved motor vehicles are outside the Act (Art. 2(2)), and the reporting duty falls on manufacturers, not distributors. Confirm. Product security is outside Sovereign IQ's controls."

    This also drops the hard-coded "As of 25 Dec 2026", which reads wrongly for an assessment dated before 11 Sep 2026 (L3). The `dates` block already carries the phase-in.
  - Add a claim for Art. 2(2) and 69(3) (S until EUR-Lex is reachable).
  - *Profiles* (industry-verticals-lead): remove `digital_product_vendor_eu` from `hls.lifesci` → `eu` (recommended), or restate its reason as "products outside the MDR and IVDR (for example companion apps that are not medical devices, laboratory equipment)". Remove "vehicles" from the `tem.manufacturing` label.
  - *Question 2:* keep `likely_confirm`, not `applies`. The B1 flag ("we sell software or connected products in the EU") does not establish manufacturer status, that the product has digital elements, or that it falls outside the excluded categories. SaaS without a product is also outside the Act. `applies` would overclaim. In V2, split the flag into "We manufacture (or import under our own name) products with digital elements sold in the EU", which can carry `applies`.

**M2. `UK_PRA_SS2_21.2` fires for a firm that said it is FCA solo-regulated, and its status overstates the claim.**
- *Evidence:* `regimes.json:2969-2994`. Probe on a UK insurer with B1 `uk_fca_solo_regulated` → `SS2/21 likely_confirm (UK_PRA_SS2_21.2)`. The status is `"V"` at `regimes.json:2994`, but CLM-SOV-088 states only the dates of SS2/21, not which firms it covers.
- *Consequence:* an insurance intermediary sees an outsourcing-register, exit-plan, audit and concentration requirement set from a regime that cannot apply to it. `UK_PRA_SS2_21` has four `requiredControls`, so this moves its maturity and findings.
- *Fix:*
  - Add to `when.all` at `regimes.json:2969`: `{ "not": { "fact": "ent.flags", "op": "includes", "value": "uk_fca_solo_regulated" } }`.
  - Set `verification.status` to `"S"` with the note "Scope (firm types) not stated in CLM-SOV-088".
  - Add a claim: "SS2/21 applies to UK banks and building societies, PRA-designated investment firms, insurers and reinsurers in scope of Solvency II, and UK branches of overseas banks and insurers", sourced from the PRA Rulebook "Definitions and scope" chapter (S).
  - The same scope claim should then back `UK_PRA_SS2_21.1`.
  - *Informational (S):* a March 2026 update of SS2/21 is shown as effective from 18 Mar 2027. Schedule it in the registry's next status sweep, not in V1.

**M3. `AU_SOCI.2` with telecom: status "V" is not supported for the sector list (question 3).**
- *Evidence:* `regimes.json:5886-5924`. CLM-SOV-155 states the 12-hour and 72-hour reporting duty for responsible entities. It says nothing about which sectors or assets the SOCI Act covers. The rule's sector list, now including `telecom`, has no claim behind it.
- *Judgement:* including telecom is right in substance:
  - SOCI Act s.8D lists the critical infrastructure sectors, including the communications sector (S, Parliamentary Library Bills Digest 29, 2024-25).
  - The 2024 Enhanced Response and Prevention Act moves the telecommunications security regime from Part 14 of the Telecommunications Act into SOCI (new Part 2D).
  - A 2025 instrument applies Parts 2 and 2B (asset register and incident reporting) to critical telecommunications assets owned or operated by carriers (S).
  - The commencement of Part 2D by proclamation is **UNSOURCED**.
  - So CLM-SOV-155 cannot support the telecom line on its own.
- *Fix:*
  - Set `verification.status` to `"S"` at `regimes.json:5924`.
  - Add claim CLM-SOV-xxx: "SOCI Act 2018 s.8D lists the critical infrastructure sectors (including communications; data storage or processing; financial services and markets; energy; transport; health care and medical; food and grocery; water and sewerage; space technology; higher education and research; defence industry). Part 2B (mandatory cyber incident reporting) applies to the asset classes the Act and rules specify, including critical telecommunications assets of carriers from 2025."
  - Source it to legislation.gov.au C2018A00029 s.8D and the CISC communications-sector page. Only communications, data storage or processing, energy and transport are seen in search results (S); the rest of the list is UNSOURCED until s.8D is read.
  - Cite it in `AU_SOCI.2`.
  - *V2:* consider adding A3 `research` (higher education and research sector) to `AU_SOCI.2` and the B3 trigger.

**M4. The new options are excluded from every random invariant, not only the swing test.**
- *Evidence:* `sovereign-iq-v4.test.ts:267-274`. `optionValues` is shadowed for the whole corpus, so monotonicity, "a blank never flatters", the scope-not-scored invariant and the trigger-coverage invariant never see `telecom` or `us_federal_banking_supervised`. The comment says "the new values are tested directly (below ...)", but no test in that file names either value.
- *Fix:* keep the frozen `SAMPLES` and add `SAMPLES_V44 = Array.from({ length: 100 }, (_, i) => randomAnswers(1000 + i, { frozen: false }))`. Run the monotonic, blank, trigger-coverage and executive-controls invariants over it. Run the swing invariant over it once H3 is fixed. Add the explicit applicability tests listed in H2, plus:
  - UK telecom → `UK_NIS` and `UK_CSR_BILL` not applicable (probe confirms);
  - AU telecom with B3 blank → `AU_SOCI.2`.

### Low

- **L1. Non-EU telecoms provider serving the EU.** Probe: US-established telecom with EEA customers → `EU_NIS2.2` not applicable. Art. 26(1)(a) places public e-comms providers under the member state where they provide services, not where they are established (S). This case is rare in practice. Fix: before `EU_NIS2.2`, add a `likely_confirm` rule: `not establishments includes eea`, `org.sector eq telecom`, `data.subject_regions includes eea`. Reason: "Providers of public electronic communications networks or services fall under each member state where they provide them (Art. 26(1)(a)), whatever their size. Confirm whether you provide such services in the EU." Until a claim for Art. 26(1)(a) exists (CLM-SOV-025 covers only 26(1)(b) and 26(3)), mark it UNSOURCED (consultant only).
- **L2. R14 sources.** The FDIC lists FIL-71-2019 as inactive (withdrawn 6 Jan 2022, S). The booklet itself stays current on the FFIEC IT Handbook. At `question-bank.json:149`, lead the B1 basis with "FFIEC IT Examination Handbook, Business Continuity Management booklet (Nov 2019)" and keep the three letters as adoption evidence. The label excludes NCUA-insured credit unions, which the booklet also covers (S). That is acceptable for `US_FFIEC_BCM.1`, but resilience-lead should note it. The one-fact-two-questions overlap with Resilience REG-02 is resilience-lead's item 6.
- **L3. Dated reason text.** "As of 25 Dec 2026" in `EU_CRA.1` (`regimes.json:2043`) goes stale and is wrong for assessments dated before 11 Sep 2026. Replaced in M1.
- **L4. `DE_C5.2` widened while UNSOURCED.** It now fires for any EEA `public_administration` respondent where the member state is DE or unknown. It remains consultant-only, and the index carries `verification: UNSOURCED` for `ps.body`. Confirm that the V3 brief drops UNSOURCED entries in client mode. Path to source CLM-SOV-075: the BSI minimum standard on using external cloud services, issued under the BSIG, requires **federal** bodies (Stellen des Bundes) to procure C5-attested services (S, BSI page). It does not bind Länder or municipalities, so once sourced, narrow the reason to federal bodies.
- **L5. Saved assessments.** A 4.3.0 assessment whose respondent chose `digital_infrastructure` because the old label said "telecoms" still gets `UK_NIS.2` and no telecom treatment. On resume of a pre-4.4.0 assessment with A3 `digital_infrastructure`, prompt the respondent to re-confirm A3.

## 4. Answers to the five questions

1. **Rule correctness:** see section 2. R1, R3, R5, R7 and R14 are correct in direction. R4 needs H1; R5 needs M2; R7 needs M1. The claims cited support NIS2, SEAL, SecNumCloud, C5 (UNSOURCED, as before), PRA dates, HKMA and the CRA dates. They do not support SOCI sectors (M3) or SS2/21 scope (M2).
2. **R7:** keep `likely_confirm`. `applies` would overclaim, because the flag does not prove manufacturer status or a non-excluded product. **HK_HKMA.1:** raise to `applies` (H1). It is the only stated-licence rule below `applies`, and leaving it there inverts the grades.
3. **AU_SOCI.2:** CLM-SOV-155 cannot support telecom; it is a reporting-timeline claim. A claim is needed for the s.8D sector list and for Part 2B's application to critical telecommunications assets (M3). Until then, mark the rule S.
4. **EU_NIS2.10:** add `EU_NIS2.12` (telecom) and `EU_NIS2.13` (DNS, TLD, TSP), exactly as in H2, ordered before `EU_NIS2.10`. Relabel A3 telecom as "public".
5. **S4 freeze:** acceptable as hygiene, but the 25-point move is a real defect in a count-based guard over weighted controls. Recommended default: option A in H3 (a per-assessment single-answer swing guard, ASM-SOV-004 restated, tests over all samples plus an un-frozen corpus). Expected golden impact: none.

## 5. Scorecard effect (areas touched)

| Area | Effect of V1 as committed | After the fixes |
|---|---|---|
| 5 Scoring engine | Partial: grade inversion (H1); count-based guard does not bound swing (H3) | Pass, subject to owner approval of H3 option A |
| 8 Sources | Partial: two rules marked V on claims that do not state the scope (M2, M3) | Partial until EUR-Lex and legislation.gov.au can be read (all S) |
| 9 Legal validity | Partial: small telecoms false negative (H2); CRA exclusions missing (M1) | Partial, pending counsel review as always |
| 13 Defensibility | Partial: ASM-SOV-004 states a sensitivity the engine does not guarantee | Pass for this item |

## 6. Sources (all checked 25 Dec 2026; all **S**, seen only in search results, because direct fetches of eur-lex.europa.eu and legislation.gov.au fail in this session)

- NIS2, Directive (EU) 2022/2555, Art. 2(1)-(2), 3, 26 and Annex I: https://eur-lex.europa.eu/eli/dir/2022/2555/oj (S). Regulator scope summary, Belgian CCB: https://ccb.belgium.be/en/node/2530 (S). Art. 26 commentary: https://advisera.com/nis2/jurisdiction-and-territoriality/ (secondary, S).
- Cyber Resilience Act, Regulation (EU) 2024/2847, Art. 2(2), 14, 69(3), 71(2): https://eur-lex.europa.eu/eli/reg/2024/2847/oj (S). Ireland NCSC CRA page: https://ncsc.gov.ie/cra/ (S). Art. 69(3) and the manufacturer-only duty: https://www.hoganlovells.com/en/publications/eu-cyber-resilience-act-preparing-for-vulnerability-and-incident-reporting (secondary, S). Art. 2(2) exclusions: https://www.mondaq.com/security/1674432/exclusions-and-transitional-scope-under-the-eu-cyber-resilience-act (secondary, S).
- SOCI Act 2018: https://www.legislation.gov.au/C2018A00029/latest (not reachable). Bills Digest 29, 2024-25: https://aph.gov.au/Parliamentary_Business/Bills_Legislation/bd/bd2425/25bd29 (S). CISC communications sector: https://www.cisc.gov.au/information-for-your-industry/communications/legislation-regulation-and-compliance/soci-act-2018 (S). Explanatory statement F2025L00324: https://legislation.gov.au/F2025L00324/asmade/2025-03-13/es/original/pdf (S). Telecoms move to Part 2D: https://www.allens.com.au/insights-news/insights/2025/03/key-regulatory-changes-for-the-telecommunications-sector/ (secondary, S).
- HKMA SPM SA-2: https://www.hkma.gov.hk/media/eng/doc/key-information/guidelines-and-circular/2001/SA-2.pdf (S). HKMA authorisation regime (Banking Ordinance ss.11-12): https://www.hkma.gov.hk/eng/key-functions/banking/banking-regulatory-and-supervisory-regime/authorization-regime (S). HKMA cloud circular, 31 Aug 2022: https://brdr.hkma.gov.hk/chi/doc-ldg/docId/getPdf/20220831-1-TC/20220831-1-TC.pdf (from CLM-SOV-180; not opened).
- PRA SS2/21: https://www.bankofengland.co.uk/prudential-regulation/publication/2021/march/outsourcing-and-third-party-risk-management-ss (S). Scope chapter: https://www.prarulebook.co.uk/guidance/supervisory-statements/ss02-21-outsourcing-and-third-party-risk-management/2-definitions-and-scope/31-03-2022 (S). March 2026 update: https://www.bankofengland.co.uk/-/media/boe/files/prudential-regulation/supervisory-statement/2026/ss221-march-2026-update.pdf (S).
- Telecommunications (Security) Act 2021 (Communications Act 2003 s.105A onward): https://www.legislation.gov.uk/ukpga/2021/31 (S).
- FFIEC BCM booklet and adoption letters: https://ithandbook.ffiec.gov/it-booklets/business-continuity-management/ (S); https://occ.gov/news-issuances/bulletins/2019/bulletin-2019-57.html (S); https://www.federalreserve.gov/supervisionreg/srletters/SR1913.htm (S); https://www.fdic.gov/news/inactive-financial-institution-letters/2019/fil19071.pdf (S, listed inactive); https://www.ncua.gov/newsroom/press-release/2019/financial-regulators-revise-business-continuity-management-booklet-stress-examiners-value-resilience (S).
- BSI minimum standard, external cloud services: https://www.bsi.bund.de/EN/Themen/Oeffentliche-Verwaltung/Mindeststandards/Externe_Cloud-Dienste/Externe_Cloud-Dienste.html (S). BSIG § 44: https://www.gesetze-im-internet.de/bsig_2025/__44.html (S, heading only).
- Register claims read in `packages/engine-core/src/claims/claims-register.json`: CLM-SOV-020 to -025, -064, -065, -067, -070, -071, -075, -088, -093, -096, -097, -155, -180.

## 7. Summary

**Changes required.** These items block the V1 gate:
- **H1:** raise `HK_HKMA.1` to `applies`.
- **H2:** add `EU_NIS2.12` and `EU_NIS2.13` so that small public e-comms, DNS, TLD and trust-service providers are not graded out of NIS2, and relabel A3 telecom as "public".
- **M1:** add the CRA exclusions and Art. 69(3), and drop the device-maker CRA flag from the profile.
- **M2:** guard `UK_PRA_SS2_21.2` against FCA-solo firms and downgrade it to S.
- **M3:** mark `AU_SOCI.2` S until a SOCI sector-list claim exists.

**Answers:**
- R7 stays `likely_confirm`.
- CLM-SOV-155 cannot carry the telecom line.
- The S4 freeze is fine as hygiene, but the 25-point move shows a real guard defect. My recommended default is a per-assessment single-answer swing guard (H3 option A) with ASM-SOV-004 restated, for the owner's approval; it has no expected golden impact.

All sources are S because EUR-Lex and the Australian legislation register are not reachable from this session.
