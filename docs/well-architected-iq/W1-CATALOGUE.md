# Well-Architected IQ W1: control catalogue

**Date:** 20 Dec 2026  **Status:** draft catalogue built; **not released**. Two gates remain open (section 5).  **Plan:** [PROPOSAL.md](PROPOSAL.md), phase W1.

## 1. What was built

| Item | Where |
|---|---|
| Pillars (8) | `packages/engine-core/src/accelerators/well-architected-iq/catalogue/pillars.json` |
| Controls (71) | `.../catalogue/controls.json` |
| Questions (71, one per control) | `.../catalogue/questions.json` |
| Provider links and LTM provenance | `.../catalogue/mappings.json` |
| Types, cross-file checks, release gate | `.../well-architected-iq/catalogue.ts` |
| Tests (17) | `packages/engine-core/test/well-architected-iq-catalogue.test.ts` |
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
- **Provider links:** 266 links to provider framework items (AWS 73, Google Cloud 70, Azure 67, OCI 56). AWS and Azure links point to individual questions or checklist items. Google Cloud and OCI links point to a pillar or area for now, and will be narrowed to principles and topics when verified.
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
- **AUTO-08**, governance of AI assistants and agents in operations, has no provider equivalent. It is the only control with no provider link, which the checks allow for the AUTO and AIR pillars only.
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

## 5. Open gates before release

| # | Gate | What it needs |
|---|---|---|
| G-W1-1 | **Verify the 266 provider references** | The provider sites (docs.aws.amazon.com, learn.microsoft.com, docs.cloud.google.com, docs.oracle.com) are blocked from this environment. Web search confirmed only fragments: AWS question topics such as REL 1 (quotas), REL 9 (backup) and REL 13 (DR), and Azure SE:01 (baseline), SE:12 (incident response), RE:01 (simplicity) and RE:10 (health monitoring). Search found nothing for **OE:12**; the operational-excellence checklist may now end at OE:11, which would make OPS-05's link wrong. AWS also publishes several framework versions (2023-10-03, 2024-06-27 and 2025-02-25 appear), so the links must be pinned to one version. Every reference stays `verified: false` until it is checked against the published page |
| G-W1-2 | **Practice-lead review** | `cloud-modernization-lead` reviews the whole catalogue. `sovereignty-compliance-lead` reviews SEC, `resilience-lead` REL, `finops-cost-lead` COST and SUS, and `strategy-lead` AIR. The product owner approves |

## 6. Carried into later phases

- **W2:** scoring with maturity and confidence, the roll-up per cloud and overall (W-D18), follow-up questions in workshop mode triggered by answers, and timed dry runs of the executive set (CLM-WAF-003).
- **W3:** turn each automated signal into a collector rule. Until then, each signal names the provider service and setting to read and is a candidate, not a verified capability. GCP, Azure and OCI have no signal for REL-09 (fault-injection history), and OCI has none for AIR-06 (guardrails) or SUS-05 (carbon data); W3 confirms whether those sources exist.
- **W5:** the BFSI overlay adds controls and reweights existing ones by sector and market.
