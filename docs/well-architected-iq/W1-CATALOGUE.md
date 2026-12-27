# Well-Architected IQ W1: control catalogue

**Date:** 20 Dec 2026, updated 21 Dec 2026  **Status:** catalogue 0.5.0, **released** 21 Dec 2026. Provider links verified, all five practice-lead reviews applied ([W1-REVIEW.md](W1-REVIEW.md)), and signed off by the product owner (section 6). 0.5.0 applies the W2 calibration's catalogue changes ([W2-CALIBRATION.md](W2-CALIBRATION.md), K3 and K10).  **Plan:** [PROPOSAL.md](PROPOSAL.md), phase W1.

## 1. What was built

| Item | Where |
|---|---|
| Pillars (8) | `packages/engine-core/src/accelerators/well-architected-iq/catalogue/pillars.json` |
| Controls (73) | `.../catalogue/controls.json` |
| Questions (73, one per control) | `.../catalogue/questions.json` |
| Provider links and LTM provenance | `.../catalogue/mappings.json` |
| Types, cross-file checks, release gate | `.../well-architected-iq/catalogue.ts` |
| Tests (31) | `packages/engine-core/test/well-architected-iq-catalogue.test.ts` |
| Heuristics in the claims register | `CLM-WAF-001` maturity scale, `CLM-WAF-002` weights, `CLM-WAF-003` executive time box, `CLM-WAF-004` percentage and time bands, `CLM-WAF-005` 12-month DR test interval |

The four JSON files are the source of truth and are edited directly, as Cost IQ's bank is. `scripts/check-claims.cjs` now checks them for unregistered claim IDs and banned phrases.

No scoring is built in this phase; that is W2.

## 2. The catalogue in numbers

| Pillar | Controls | Executive (estate / workload) | With automated signals | Prefilled | Adapted from LTM questions | Objective / rating questions |
|---|---|---|---|---|---|---|
| OPS Operational excellence | 9 | 3 / 2 | 4 | 3 | 4 | 6 / 3 |
| SEC Security | 12 | 5 / 3 | 11 | 4 | 5 | 6 / 6 |
| REL Reliability | 12 | 3 / 3 | 7 | 5 | 8 | 8 / 4 |
| PERF Performance efficiency | 8 | 2 / 2 | 5 | 0 | 2 | 3 / 5 |
| COST Cost optimisation | 9 | 2 / 2 | 7 | 2 | 9 | 9 / 0 |
| SUS Sustainability | 5 | 2 / 2 | 3 | 0 | 1 | 4 / 1 |
| AUTO Automation and AI operations | 9 | 3 / 2 | 7 | 3 | 3 | 7 / 2 |
| AIR AI readiness | 9 | 3 / 2 | 8 | 2 | 6 | 6 / 3 |
| **Total** | **73** | **23 / 18** | **52** | **19** | **38** | **49 / 24** |

- **Executive mode:** 23 questions for an estate review and 18 for a workload review, each with at least two per pillar. That's under a minute each in a 15–20 minute conversation (W-D19, CLM-WAF-003).
- **Workshop mode:** all 73 questions.
- **Controls that cap their pillar (`capsPillar`, 0.5.0):** the nine weight-3 controls plus OPS-04, OPS-07, AIR-03, AIR-07 and COST-01 (CLM-WAF-007).
- **Calibration changes in 0.5.0:** COST-02 weight 2; SEC-12 in the estate executive set; AUTO-08 option "Not used in operations as far as known; not blocked or checked" at level 1; document types for REL-01, REL-03, REL-04 and REL-11; Not applicable on AI readiness questions for one cloud of several only.
- **AI readiness** is scored only when AI is in scope (applicability profile). Six other questions allow *Not applicable* with a rationale.
- **Provider links:** 321 links, all checked against the published frameworks on 20 and 21 Dec 2026 (AWS 94, Azure 88, Google Cloud 80, OCI 49, AWS lenses 10). Every control outside AUTO and AIR has at least one.
  - AWS links point to a question page, Azure links to a checklist item or an AI workload or sustainability page, and Google Cloud links to a principle page.
  - Oracle publishes no separate pages for its topics, so each OCI link names a topic on the framework's overview page.
  - Ten links go to the AWS Generative AI Lens or Machine Learning Lens and are marked as lens links. Twelve links cover only part of their control and are marked `fit: partial`. SEC-11 has no OCI link, because OCI publishes no secure-development topic (overview read 21 Dec 2026).
- **LTM reuse:** 61 links to existing LTM questions: FinOps IQ 19, Resilience IQ 16, Sovereign IQ 10, Cloud IQ 9, AI Readiness IQ 7. Each question is adapted to the cloud context; the bank version it came from is recorded, and a test fails if the question disappears or the bank version moves.

## 3. How a control is built

Each control has:
- a **statement** of what good looks like, in LTM's own words (W-D12);
- **why it matters**, as a business consequence;
- a **scope** (workload, estate, or both) and a **weight** of 1–3;
- **five maturity anchors**, levels 0 to 4;
- **automated signals** for each cloud, marked either to *prefill* an answer or to *corroborate* the client's answer;
- where relevant, the **documents** that would back an answer and the **claims** its wording relies on.

Every control has one question of one of two types:
- **Objective:** options run from worst to best, each mapped to a maturity level. The options are cumulative, and the engine shows one rule with every objective question: choose the highest option where every part is true.
- **Rating:** the consultant rates against the anchors and must record a rationale.

*Unknown* is always available and is never listed as an option, because the engine adds it.

Where cloud data can select the answer, the question is marked `prefill`, and the consultant confirms or overrides it with a reason (proposal section 5). Where the data shows a state but not the level asked, the signals *corroborate*: they are shown beside the client's answer, and a disagreement is a finding. Only objective questions are prefilled.

**Where the catalogue goes beyond the provider frameworks:**
- **AUTO-08**, governance of AI assistants and agents in operations, goes further than the provider guidance. AWS covers AI assistants in observability (OPS02-BP06) and agent-assisted remediation (PERF 5), and Google Cloud covers using AI securely. None gives a cross-cloud maturity scale for agents that act on the estate.
- **REL-10**, concentration risk, carries over the exit and concentration questions from Sovereign IQ and Resilience IQ. None of the AWS, Azure or Google Cloud frameworks addresses provider concentration or exit; only OCI's distributed-cloud pillar touches it.
- **AIR-07** cross-checks the client's declared AI inventory against the AI services found in the cloud.
- **AIR-03**, model hosting and data boundary, carries over Sovereign IQ I1.

## 4. What the checks enforce

`checkCatalogue()` and the tests reject:
- a control with no question, or with more than one;
- a question pointing at an unknown control;
- a mismatch between a question and its control in scope, executive mode or prefill;
- an executive scope the control does not cover;
- automated signals without a stated use, or a rating question marked for prefill;
- an applicability profile that scores another pillar's control;
- objective options that are out of order, don't reach both level 0 and level 4, are duplicated, or list Unknown in any wording ("not known", "not sure");
- unsourced superlatives in statements and "why it matters" lines ("most common", "one of the largest");
- a control outside AUTO and AIR with no provider link;
- an LTM source that doesn't exist or whose bank version has moved;
- the four files disagreeing on version, status or date;
- unknown fields;
- banned overclaiming phrases. The check caught one ("immutable rebuilds"), which was reworded.

The link test also checks that each AWS lens link and Azure page link points at the provider's own URL for that reference.

**Release gate:** `releaseBlockers()` lists what stops the status changing from `draft` to `released`. A test keeps the status at `draft` while that list is not empty.

## 5. Provider links: what checking them found

The links were first written from memory, then checked against the published frameworks once the four provider documentation sites were allowed on 20 Dec 2026. That check changed a lot:

| Provider | Edition read | What changed in the catalogue |
|---|---|---|
| AWS | The current framework, document history dated 16 Nov 2026 | AWS has **restructured** the framework. Operational excellence now has 7 questions (OPS 1 "Observe from multiple perspectives" to OPS 7 "Learn and evolve from events"), cost has 10 and sustainability 4. A new **Foundations** section (FND 1–7) covers the multi-account environment, identity, central observability, inventory, security and compliance, cloud financial management, and networking. Every operations, cost and sustainability link was remapped, and FND links were added where they fit. Security, reliability and performance numbering was unchanged |
| Azure | Design-review checklists: reliability, security and cost dated Nov 2023; operational excellence 11 Feb 2026; performance efficiency 20 Apr 2026 | **OE:12 no longer exists**; the operational-excellence checklist ends at OE:11, so OPS-05 now links to OE:11 only. **OE:09 now covers workload quality, not task automation**, so AUTO-05 links to OE:10. The other IDs matched |
| Google Cloud | Framework last updated 13 Oct 2026 | Links are narrowed from pillars to **principle pages**, and AI readiness controls now point to the **AI and ML perspective** pages. Google also publishes a **financial services perspective**, which W5 (the BFSI overlay) should use |
| Oracle | "Well-Architected Framework for Oracle Cloud Infrastructure", page dated 2 May 2025 | The framework has been **renamed** and has five pillars; the new one is **distributed cloud**. Links now name its topics, such as "Data backup" and "Service limits and quotas". REL-10 (concentration) links to the distributed-cloud topic "Resilience and disaster recovery" |

`verified: true` means the item exists under that ID and title in the edition read. The practice-lead review then judged fit: 14 links were removed or replaced, 64 added, and 7 marked as partial fits ([W1-REVIEW.md](W1-REVIEW.md)). The Azure reliability checklist now reads "last updated 29 May 2026". `mappings.json` records the edition and the date read for each framework, so a later revision can be spotted.

## 6. Open gates before release

| # | Gate | What it needs |
|---|---|---|
| G-W1-1 | ~~Verify the provider references~~ | **Done**: all 321 verified (section 5 and the security review) |
| G-W1-2 | **Practice-lead review** | All five reviews **done and applied**: cloud modernisation, FinOps, resilience and strategy in 0.2.0 and 0.3.0, security in 0.4.0 ([W1-REVIEW.md](W1-REVIEW.md)). Product owner sign-off **done** (21 Dec 2026) |

### Boundary with Sovereign IQ (security review, SCL-13 and SCL-27)

SEC-03, SEC-06 and SEC-07 assess the technical state of provider access, data location and key custody across four clouds. Legal exposure, transfers, extraterritorial access and the sovereign target architecture are assessed in Sovereign IQ, and a weak result here points to it. Levels are not comparable across modules: Sovereign IQ measures key custody and operator access against legal exposure; this module measures security practice. How the two scales correspond:

| Sovereign IQ 4.3.0 answer | Well-Architected IQ | Why they differ |
|---|---|---|
| K3 "no" / "partial" / "most" / "all" | SEC-07 level 0 / 1 / 1 / 2 or above | Same subject. SEC-07 adds key control above level 2 |
| K1 "provider" | SEC-07 level 2 at most | Same |
| K1 "byok" (state 1 of 3) | SEC-07 level 3 possible | Sovereign IQ measures custody against legal and operator access; SEC-07 measures security practice, where customer-managed keys are the target |
| K1 "dedicated_hsm" or "external", with K2 "tested" | SEC-07 level 4 possible, if custody matches classification | Level 4 does not require them |
| O1 "approve_log" / "log_only" / "standard" | SEC-03 provider-access part of level 3 met / not met / not met | SEC-03 accepts "approved where offered"; AWS has no approval step |
| R1 "enforced" / "partial" / "convention" | SEC-06 location part of level 3 / level 2 / level 1 | Same subject |
| G2 "tested" / "documented_untested" | SEC-10 level 3 possible / level 2 at most | SEC-10 also asks for cloud playbooks and forensic access |

## 7. Carried into later phases

- **W2:** scoring with maturity and confidence, the roll-up per cloud and overall (W-D18), follow-up questions in workshop mode triggered by answers, and timed dry runs of both executive sets (CLM-WAF-003). The engine also applies the applicability profile and *Not applicable* (left out of the pillar score, never raising it), and the review's cross-checks (W1-REVIEW.md section 5).
- **W3:** turn each automated signal into a collector rule. Until then, each signal names the provider service and setting to read and is a candidate, not a verified capability. GCP, Azure and OCI have no signal for REL-09 (fault-injection history); W3 confirms whether one exists. The collector reads existing drift results and never starts a detection job.
  - **Permissions beyond the base read-only scope.** COST and SUS signals need billing and carbon read access, which `SecurityAudit` and view-only roles do not give (PROPOSAL section 7). REL-12 has no automated signals; it is a rating question backed by documents. The AWS signals for REL-09 and REL-11 need `fis:ListExperiments`, `fis:GetExperiment`, `resiliencehub:List*`, `resiliencehub:Describe*` and `drs:Describe*`; W3 adds them to the scan policy or drops the signals.
  - If a billing export is not enabled, that is recorded as evidence for COST-01 and COST-02, not as a failed signal.
- **W5:** the BFSI overlay adds controls and reweights existing ones by sector and market.
