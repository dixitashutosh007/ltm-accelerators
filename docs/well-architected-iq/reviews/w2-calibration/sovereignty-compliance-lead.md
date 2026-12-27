# W2 calibration review: security pillar, overlays, evidence and the Sovereign IQ boundary

**Reviewer:** sovereignty-compliance-lead (agent). I advise; the product owner decides.  **Date:** 21 Dec 2026.  **Engine** 0.1.0, **rules** 0.1.0, **catalogue** 0.4.0, branch `claude/focused-carson-kg0jm5`.
**Scope:** the SEC pillar (weights, the weakest-link cap, severity), industry and regional overlays, the confidence model for security evidence, and the boundary with Sovereign IQ.
**Method:** I read the design, rules, engine, goldens, claims and catalogue, and ran the nine scenarios plus twelve probes through the engine (scratch scripts only; nothing in the repository changed). Every constant here is an LTM heuristic. The only regulatory references come from register claims, cited by ID.

## 1. Verdict

**Calibrated with changes.** For the SEC pillar, the cap value, weights, severity bands and confidence points are sound. But three gaps let a strong-looking security score sit on top of a Critical finding: a weight-3 control at level 1 is never capped, a gap in a minority cloud is averaged away, and an executive score from 4 of 12 controls can read "4.0, High". WS4 also lists encryption as "works well" on the client's word alone, so I would not sign it in front of a bank CISO until CAL-SCL-01 to 06 are in.

## 2. Constants in scope

| Constant | Current | Keep / change | Proposed | Reason | Effect on goldens |
|---|---|---|---|---|---|
| Target level (CLM-WAF-006) | 3 for every control | Keep | Overlays raise it per control in W5 (CAL-SCL-05) | First level that is defined, applied and checked | None |
| Weakest-link cap (CLM-WAF-007) | 2.0 when one weight-3 control is at 0, Unknown or blank | Keep | Unchanged | Right size for one exposure | None |
| Stacked cap | None | Add (should) | 1.5 when **two or more** weight-3 controls in a cloud's pillar are at 0, Unknown or blank | Five critical zeros now score 1.9 and "the cap does not bind" (probe P3b) | WS2 SEC 1.9 → 1.5 (with the cross-cloud rule) |
| Critical-finding cap | None | Add (must) | 2.5 when the pillar has any **Critical** finding (weight × gap ≥ 6). Below the cap, this means a weight-3 control at level 1 or a weight-2 control at level 0 | A pillar with a Critical finding should not read above "partial" | None today. No golden exercises it, so WS10 is added |
| Cross-cloud combination (CLM-WAF-010) | Share-weighted mean of the per-cloud scores, each cloud capped separately | Change (must) | The combined pillar score is also held at the lowest cap that any rated cloud carries | An exposure in one cloud is exposure for the whole organisation (probe P4) | WS2 REL 2.1 → 2.0. WS2 SEC 1.9 → 1.5 with the stacked cap |
| Confidence points (CLM-WAF-008) | automated 1.0, document 0.8, stated 0.5 | Keep (owner decision O3) | Alternative: stated 0.4 | 0.5 is what puts self-reported pillars exactly on the Medium line | With 0.4, every all-stated pillar in WS2 and WS7–WS9 drops to Low |
| Confidence bands | High 0.75, Medium 0.5; Low if a weight-3 control is Unknown or blank | Keep, plus an executive ceiling (must) | In executive mode a pillar's band is capped at Medium, and its coverage (share of in-scope weight that was asked) is shown | Executive SEC asks 11 of 29 weight units in estate scope (38%) and 9 of 22 in workload scope (41%) | None in the goldens (WS4 is already Medium). Probe P5 goes from High to Medium |
| Priority and severity (CLM-WAF-009) | weight × gap; Critical 6+, High 4–5, Medium 2–3, Low 1 | Keep | Unchanged | SEC results read correctly. Open management ports (SEC-05 level 0) and secrets in code (SEC-04 level 0) already come out Critical | None |
| SEC weights (CLM-WAF-002) | Weight 3: SEC-02, 03, 07, 09, 12. Weight 2: the rest | Keep | No reweighting. The Critical-finding cap covers SEC-04 and SEC-05 at level 0 | More weight would tilt the pillar further towards security, against D3 | None |
| "Works well" evidence | Any evidence grade | Change (must) | Weight-3 controls need document or automated evidence. Stated ones are listed as "reported, not yet evidenced" | A client's word is not a strength in a CISO-facing report | The worksWell lists change in WS1–WS4 and WS7–WS9 (for example, SEC-07 in WS4) |
| Not-rated threshold | Half of the in-scope weight | Keep | Unchanged | No SEC question allows Not applicable, so security cannot be removed from the score | None |

## 3. SEC judgement per scenario

| # | SEC result today | Judgement |
|---|---|---|
| WS1 | 2.0, Low (0.49). Capped by SEC-09 Unknown (the mean of 2.09 is held). Critical: SEC-09 (9), SEC-03 level 1 (6), SEC-05 level 0 (6) | **Right.** I would sign this score and band. Fix: SEC-02, SEC-07 and SEC-12 appear in "works well" on stated evidence (CAL-SCL-03) |
| WS2 | 1.9, Medium (0.50). AWS 2.7, Azure 0.7, Azure named as weakest. Four weight-3 controls at 0 on Azure | **Flattering.** Azure, 40% of the estate, has no MFA, no encryption of sensitive data, missing logs and unknown public storage. With CAL-SCL-02 and CAL-SCL-07 the headline becomes 1.5. Confidence Medium on stated-only evidence; see O3 |
| WS3 | 2.0, Low (0.49). Capped by SEC-03 not answered | **Right.** "Not answered" on least privilege is shown as Critical 9 and does not flatter |
| WS4 | 2.0, Medium (0.64), no cap. Critical: SEC-09 level 1 (6). Works well: SEC-07 level 3 *stated* | **Not signable as is.** The number is plausible, but: (a) it comes from 4 of 12 controls (38% of weight), and the two weight-3 controls that can show live exposure, SEC-03 and SEC-12, are not asked, so they can never cap; (b) customer-managed encryption is presented as a strength on the client's word; (c) BFSI, Saudi Arabia and the UAE appear only as a footnote ("recorded but not yet applied"); (d) nothing says the score is not a compliance view. With CAL-SCL-01 to 06 it is signable as an *indicative executive view* |
| WS5 | 0.0, Low (0.00) | **Right.** Nothing is flattered |
| WS6 | 4.0, High (0.80), all backed by documents | **Acceptable** as the ceiling test; see CAL-SCL-11 |
| WS7 | 3.0, Medium (0.50), all stated | **Right.** Does not test SEC. Stated-only band: O3 |
| WS8 | 2.5, Medium (0.50). Only Medium findings | **Right.** Fix the stated weight-3 entries in "works well" (SEC-03, SEC-07, SEC-09) |
| WS9 | 3.0, Medium (0.50), all stated | **Right.** Does not test SEC; twelve SEC controls "work well" on stated evidence (CAL-SCL-03) |

No golden exercises these failure cases (workshop estate on AWS, every other answer at level 4 with a document):

- **P1:** SEC-02 at level 1 (MFA not enforced for all) gives SEC **3.7 High**, and the overall posture rounds to **4.0**.
- **P4:** AWS/Azure at 0.8/0.2 with unknown public storage on Azure (SEC-12 level 0) gives SEC **3.6 High**, and the overall posture is **4.0**.
- **P5:** executive mode for a bank, every answer at level 4 with a document, gives SEC **4.0 High** from four questions.

## 4. Findings

**CAL-SCL-01 (must): cap a pillar at 2.5 while it has a Critical finding.** Evidence: probe P1. A weight-3 control at level 1 (SEC-02 "MFA not enforced for all", SEC-07 "in transit not enforced everywhere", SEC-12 "public resources owners know of but have not approved") raises a Critical finding but leaves SEC at 3.7. Change: add `criticalFindingCap: { severity: "Critical", cap: 2.5 }` to `engine-rules.json`, applied per cloud before the shares are combined. Report it like the weakest-link cap ("Cannot exceed 2.5: SEC-02"). It is one sentence for every pillar, and it links scores to overlays without a sector constant, because a raised target turns a gap into a Critical finding (CAL-SCL-05). Extend CLM-WAF-007.

**CAL-SCL-02 (must): carry caps across clouds.** Evidence: probe P4, and WS2. Change: after the share-weighted mean, hold the combined pillar at `min(combined, lowest cap of any rated cloud)`. The weakest cloud stays named. Recommended for every pillar, so there is one model. Effect: WS2 REL 2.1 → 2.0. Add the rule to CLM-WAF-010.

**CAL-SCL-03 (must): "works well" needs evidence for weight-3 controls.** Evidence: WS4 "SEC-07 … 3 stated"; WS9 all twelve SEC controls stated. Change: a weight-3 control enters `worksWell` only with `document` or `automated` evidence; stated ones go to a new `reportedStrengths[]` ("Reported by the client, not yet evidenced"). Scores are unchanged.

**CAL-SCL-04 (must): show executive coverage and cap executive confidence at Medium.** Evidence: probe P5, and the coverage shares in section 2. Change: add `coverage: { askedWeight, inScopeWeight, share }` to each pillar, and show it beside the score ("4 of 12 security controls"). In executive mode, set the band ceiling to Medium. The score itself does not change, which keeps principle 6 (the mode never changes how an answer scores).

**CAL-SCL-05 (must): overlays are recorded only. Make that prominent now, and define what they may change in W5.** Fact: in W2, `industry` and `regions` change nothing. They appear only in `coverage.overlaysNotApplied` (`evaluate.ts`; the page footnote reads "Recorded but not yet applied"). The brief's premise that overlays already change applicability and advice does not match the code.

- **Now:** when `industry` is `bfsi` or `healthcare`, or any region is set, show above the scores: "Measured against LTM's base targets. Sector and market expectations (BFSI; Saudi Arabia, UAE) are not yet applied."
- **W5:** an overlay changes only data: per-control **targets**, **weights** (weight 3 makes a control able to cap), **added controls** and **clause mappings**, never the cap values, confidence points or severity bands. A 2.0 then means the same for a bank and a retailer, and no constant implies a regulatory weighting. Each raised target or weight cites a register claim or is labelled an LTM heuristic.

**CAL-SCL-06 (must): state in the result that the score is not a compliance verdict.**

- Add a fixed methodology statement, carried in the result and in the client view: "Scores measure cloud security and architecture practice against LTM's targets. They are not an assessment of compliance with any law, regulation or standard, and are not legal advice. Legal exposure, data transfers, extraterritorial access and sovereign architecture are assessed in Sovereign IQ."
- With a region set and SEC-03, SEC-06 or SEC-07 below target, point to Sovereign IQ (W1 SCL-27).
- W5 mappings read "relates to Article X"; add "compliant", "non-compliant" and "meets [regulation]" to this accelerator's banned phrases.

**CAL-SCL-07 (should): stack the cap at 1.5 for two or more weight-3 gaps.** Evidence: probe P3b. Five weight-3 controls at 0 score 1.9, the same reading as one gap, and the page says the cap "does not bind". Two independent ways in are worse than one. Change: `weakestLink.stacked: { count: 2, cap: 1.5 }`. Effect: WS2 SEC 1.9 → 1.5. Probe P3 2.0 → 1.5.

**CAL-SCL-08 (should): add SEC-12 to the estate executive set.** In estate executive mode only SEC-02, SEC-07 or SEC-09 can cap SEC. Public exposure (weight 3, prefilled in W3) is the result a CIO can act on that day. Change: SEC-12 `executive: ["estate","workload"]`; the estate set goes from 22 to 23, inside CLM-WAF-003's 16–24. SEC-03 stays workshop-only. Owner decision O2.

**CAL-SCL-09 (should): label self-reported pillars.** If no weight-3 control in a pillar has document or automated evidence, show "Self-reported" beside the confidence band. This is the low-disruption alternative to lowering stated evidence to 0.4 (O3).

**CAL-SCL-10 (should): add WS10–WS12 to the goldens** (section 5), so the cap rules and the executive regulated case are pinned.

**CAL-SCL-11 (consider): grade documents in W3.** A logging *standard* counts as much (0.8) as a dated triage *report*, yet only the report shows SEC-09 operating. In the W3 contract, consider `document.kind: policy | record` at 0.65 and 0.8, and automated points only up to the level the data can show (W1 SCL-11).

**CAL-SCL-12 (consider): tighten the claim wording.** The CLM-WAF-002 statement lists "identity, encryption, audit logging, public data exposure, recovery objectives, backups and disaster-recovery testing". List the nine weight-3 controls by ID, which adds least privilege (SEC-03) and REL-11. Register each new rule (CAL-SCL-01, 02, 04, 07) under its claim before the goldens are regenerated.

**CAL-SCL-13 (consider): W5 BFSI inputs for SEC.**

- **EU:** CLM-SOV-275 (Delegated Regulation (EU) 2024/1774, Articles 6, 7 and 21; register-verified 6 Nov 2026; EUR-Lex returned no content when I re-checked on 21 Dec 2026) supports raising the SEC-03 target for EU financial entities, and citing key-management policy on SEC-07 without claiming customer-held keys are required (CLM-SOV-101).
- **UK and GCC:** UK (PRA, FCA) and GCC (Saudi Arabia, UAE, Qatar) equivalents are **UNSOURCED**; source them from the regulators' sites before raising any target.

## 5. Additional reference scenarios

All use `assessedOn` 2026-12-21. "Today" is the current engine output. "Expected" assumes CAL-SCL-01, 02, 04 and 07 are in.

| # | Inputs | Today | Expected headline |
|---|---|---|---|
| WS10 Strong estate, one critical security gap | Workshop, estate, `aws`, aiUse `production`. Every question at level 4 with a document, except `SEC-02-Q1` = `o1` (stated) | SEC 3.7 High (0.77); overall 4.0 | SEC **2.5** "Cannot exceed 2.5: SEC-02", confidence High (0.77); Critical 6 SEC-02; overall **3.8**. SEC-02 is not in "works well" |
| WS11 Exposure in the minority cloud | Workshop, estate, `aws`+`azure`, shares 0.8/0.2, aiUse `production`. Every question at level 4 with a document; `SEC-12-Q1` byCloud azure = `o0` with a document | SEC 3.6 High (AWS 4.0, Azure 2.0); overall 4.0 | SEC **2.0**, held by SEC-12 on Azure, weakest cloud Azure; Critical 9 SEC-12 [azure]; overall **3.8** |
| WS12 Regulated executive, stacked gaps | Executive, estate, `aws`, aiUse `none`, industry `bfsi`, regions `eu`,`uk`. `SEC-02-Q1` = `o0`; `SEC-09-Q1` = unknown; `SEC-01-Q1` and `SEC-07-Q1` at level 4 with documents; every other question at level 3, stated | SEC 1.8 Low (0.50), cap applies but does not bind; overall 2.8 | SEC **1.5** Low, "4 of 12 security controls"; Critical 9 SEC-02 and SEC-09; overall **2.8**; the overlay notice and the compliance-boundary statement are present; AIR not assessed |

## 6. Decisions for the owner

| # | Decision | Options | Recommended default |
|---|---|---|---|
| O1 | Critical-finding cap and cross-cloud carry (CAL-SCL-01, 02) | (a) Both, all pillars; (b) SEC only; (c) neither | **(a).** One model, explainable in one sentence each. No current golden score moves except WS2 REL (2.1 → 2.0) |
| O2 | SEC-12 in the estate executive set (CAL-SCL-08) | 23 questions / stay at 22 | **23** |
| O3 | Points for stated evidence | (a) keep 0.5 and add the "Self-reported" label (CAL-SCL-09); (b) lower to 0.4, so self-reported pillars read Low | **(a).** Option (b) changes every pillar and needs the other practice leads' agreement |
| O4 | Stacked cap (CAL-SCL-07) | 1.5 for two or more / none | **1.5** |
| O5 | What overlays may change in W5 (CAL-SCL-05) | (a) targets, weights, added controls and mappings only; (b) also sector-specific caps and bands | **(a).** Keeps scores comparable and avoids constants that read as regulatory weightings |
| O6 | Client release of scores | After CAL-SCL-01 to 06 and WS10–WS12 are approved / now | **After.** Keep the page's "not yet for clients" banner until then. Counsel reviews any regulatory wording before external use (FRAMEWORK area 9) |

## Sources

Repository files read 21 Dec 2026: `engine-rules.json`, `evaluate.ts`, catalogue, goldens, `Accelerators/assets/well-architected-iq/app.js`, claims register (CLM-WAF-002, 003, 006–011; CLM-SOV-101; CLM-SOV-275 with https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj, register-verified 6 Nov 2026), and the W1 SEC review (SCL-11, 22, 25, 27).
