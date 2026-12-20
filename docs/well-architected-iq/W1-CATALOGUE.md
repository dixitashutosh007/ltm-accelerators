# Well-Architected IQ W1: control catalogue

**Date:** 20 Dec 2026  **Status:** draft catalogue built and provider links verified; **not released** until the practice-lead review (section 5).  **Plan:** [PROPOSAL.md](PROPOSAL.md), phase W1.

## 1. What was built

| Item | Where |
|---|---|
| Pillars (8) | `packages/engine-core/src/accelerators/well-architected-iq/catalogue/pillars.json` |
| Controls (71) | `.../catalogue/controls.json` |
| Questions (71, one per control) | `.../catalogue/questions.json` |
| Provider links and LTM provenance | `.../catalogue/mappings.json` |
| Types, cross-file checks, release gate | `.../well-architected-iq/catalogue.ts` |
| Tests (20) | `packages/engine-core/test/well-architected-iq-catalogue.test.ts` |
| Heuristics in the claims register | `CLM-WAF-001` maturity scale, `CLM-WAF-002` weights, `CLM-WAF-003` executive time box |

The four JSON files are the source of truth and are edited directly, as Cost IQ's bank is. `scripts/check-claims.cjs` now checks them for unregistered claim IDs and banned phrases.

No scoring is built in this phase; that is W2.

## 2. The catalogue in numbers

| Pillar | Controls | Executive | With automated signals | Adapted from LTM questions | Objective / rating questions |
|---|---|---|---|---|---|
| OPS Operational excellence | 9 | 3 | 4 | 3 | 5 / 4 |
| SEC Security | 12 | 4 | 10 | 4 | 6 / 6 |
| REL Reliability | 10 | 3 | 5 | 6 | 6 / 4 |
| PERF Performance efficiency | 8 | 2 | 1 | 2 | 3 / 5 |
| COST Cost optimisation | 9 | 2 | 6 | 9 | 6 / 3 |
| SUS Sustainability | 5 | 2 | 1 | 1 | 1 / 4 |
| AUTO Automation and AI operations | 9 | 3 | 4 | 3 | 5 / 4 |
| AIR AI readiness | 9 | 3 | 4 | 6 | 5 / 4 |
| **Total** | **71** | **22** | **35** | **34** | **37 / 34** |

- **Executive mode:** 22 questions, at least two per pillar. That's under a minute each in a 15–20 minute conversation (W-D19, CLM-WAF-003).
- **Workshop mode:** all 71 questions.
- **Provider links:** 264 links, all checked on 20 Dec 2026 against the published frameworks (AWS 82, Google Cloud 71, Azure 69, OCI 42). Every control has at least one.
  - AWS links point to a question page, Azure links to a checklist item, and Google Cloud links to a principle page.
  - Oracle publishes no separate pages for its topics, so each OCI link names a topic on the framework's overview page.
- **LTM reuse:** 52 links to existing LTM questions: FinOps IQ 20, Resilience IQ 9, Cloud IQ 8, Sovereign IQ 8, AI Readiness IQ 7. Each question is adapted to the cloud context; the bank version it came from is recorded, and a test fails if the question disappears or the bank version moves.

## 3. How a control is built

Each control has:
- a **statement** of what good looks like, in LTM's own words (W-D12);
- **why it matters**, as a business consequence;
- a **scope** (workload, estate, or both) and a **weight** of 1–3;
- **five maturity anchors**, levels 0 to 4;
- **automated signals** for each cloud where the W3 collector can propose an answer.

Every control has one question of one of two types:
- **Objective:** options run from worst to best, each mapped to a maturity level.
- **Rating:** the consultant rates against the anchors and must record a rationale.

*Unknown* is always available and is never listed as an option, because the engine adds it.

Where a question can be filled in from cloud data, it is marked `prefill`. The consultant confirms or overrides the proposed answer, with a reason (proposal section 5).

**Where the catalogue goes beyond the provider frameworks:**
- **AUTO-08**, governance of AI assistants and agents in operations, has no equivalent in the provider frameworks' operations guidance. Its only link is Google Cloud's security principle "Use AI securely and responsibly".
- **REL-10**, concentration risk, carries over the exit and concentration questions from Sovereign IQ and Resilience IQ.
- **AIR-03**, model hosting and data boundary, carries over Sovereign IQ I1.

## 4. What the checks enforce

`checkCatalogue()` and the tests reject:
- a control with no question, or with more than one;
- a question pointing at an unknown control;
- a mismatch between a question and its control in scope, executive flag or prefill;
- objective options that are out of order, don't reach both level 0 and level 4, are duplicated, or list Unknown;
- a control outside AUTO and AIR with no provider link;
- an LTM source that doesn't exist or whose bank version has moved;
- the four files disagreeing on version, status or date;
- unknown fields;
- banned overclaiming phrases. The check caught one ("immutable rebuilds"), which was reworded.

**Release gate:** `releaseBlockers()` lists what stops the status changing from `draft` to `released`. A test keeps the status at `draft` while that list is not empty.

## 5. Provider links: what checking them found

The links were first written from memory, then checked against the published frameworks once the four provider documentation sites were allowed on 20 Dec 2026. That check changed a lot:

| Provider | Edition read | What changed in the catalogue |
|---|---|---|
| AWS | The current framework, document history dated 16 Nov 2026 | AWS has **restructured** the framework. Operational excellence now has 7 questions (OPS 1 "Observe from multiple perspectives" to OPS 7 "Learn and evolve from events"), cost has 10 and sustainability 4. A new **Foundations** section (FND 1–7) covers the multi-account environment, identity, central observability, inventory, security and compliance, cloud financial management, and networking. Every operations, cost and sustainability link was remapped, and FND links were added where they fit. Security, reliability and performance numbering was unchanged |
| Azure | Design-review checklists: reliability, security and cost dated Nov 2023; operational excellence 11 Feb 2026; performance efficiency 20 Apr 2026 | **OE:12 no longer exists**; the operational-excellence checklist ends at OE:11, so OPS-05 now links to OE:11 only. **OE:09 now covers workload quality, not task automation**, so AUTO-05 links to OE:10. The other IDs matched |
| Google Cloud | Framework last updated 13 Oct 2026 | Links are narrowed from pillars to **principle pages**, and AI readiness controls now point to the **AI and ML perspective** pages. Google also publishes a **financial services perspective**, which W5 (the BFSI overlay) should use |
| Oracle | "Well-Architected Framework for Oracle Cloud Infrastructure", page dated 2 May 2025 | The framework has been **renamed** and has five pillars; the new one is **distributed cloud**. Links now name its topics, such as "Data backup" and "Service limits and quotas". REL-10 (concentration) links to the distributed-cloud topic "Resilience and disaster recovery" |

`verified: true` means the item exists under that ID and title in the edition read. Whether an item is the *right* link for a control is still a judgement for the practice-lead review. `mappings.json` records the edition and the date read for each framework, so a later revision can be spotted.

## 6. Open gate before release

| # | Gate | What it needs |
|---|---|---|
| G-W1-1 | ~~Verify the provider references~~ | **Done 20 Dec 2026**: all 264 verified (section 5) |
| G-W1-2 | **Practice-lead review** | `cloud-modernization-lead` reviews the whole catalogue, including the fit of each provider link. `sovereignty-compliance-lead` reviews SEC, `resilience-lead` REL, `finops-cost-lead` COST and SUS, and `strategy-lead` AIR. The product owner approves |

## 7. Carried into later phases

- **W2:** scoring with maturity and confidence, the roll-up per cloud and overall (W-D18), follow-up questions in workshop mode triggered by answers, and timed dry runs of the executive set (CLM-WAF-003).
- **W3:** turn each automated signal into a collector rule. Until then, each signal names the provider service and setting to read and is a candidate, not a verified capability. GCP, Azure and OCI have no signal for REL-09 (fault-injection history), and OCI has none for AIR-06 (guardrails) or SUS-05 (carbon data); W3 confirms whether those sources exist.
- **W5:** the BFSI overlay adds controls and reweights existing ones by sector and market.
