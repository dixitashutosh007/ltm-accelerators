# Well-Architected IQ W2: engine design

**Date:** 21 Dec 2026  **Status:** accepted 21 Dec 2026 (owner accepted every recommendation in section 9); built 21 Dec 2026, awaiting the W2 practice-lead review (section 11).  **Plan:** [PROPOSAL.md](PROPOSAL.md), phase W2.  **Catalogue:** 0.4.0 ([W1-REVIEW.md](W1-REVIEW.md)).

W2 builds the engine that scores an assessment, and the consultant page that runs both questionnaires end to end without any cloud data. Cloud data arrives in W3 and the report in W4. This note sets out how scoring works, what goes in and what comes out, and what the owner needs to decide.

## 1. Principles

These come from AGENT.md, the CIO-readiness framework and the W1 review.

1. **The server scores.** The page sends answers and renders the result. It never computes a score (AGENT.md rule 2).
2. **The catalogue drives the engine.** Controls, weights, scopes, options and rules are data. Adding or rewording a control needs no code change, so the pending security review doesn't block W2.
3. **Missing answers never flatter.** Unknown and blank answers can only lower a score or its confidence. The engine audit (`npm run audit:engines`) tests this.
4. **Maturity and confidence are separate.** A score says how good the estate is; confidence says how well that is known. The report shows both.
5. **Every scoring constant is a labelled LTM heuristic** in the claims register (AGENT.md rule 5). Section 8 lists the new ones.
6. **One engine for both modes.** The mode selects which questions are asked. It never changes how an answer scores.

## 2. Inputs

### Set-up

| Field | Values | Effect |
|---|---|---|
| `mode` | `executive`, `workshop` | Which questions are asked (22 or 17 in executive mode, all in scope in workshop mode) |
| `scope` | `estate`, `workload` | Which controls apply: those scoped to it or to `both`. Estate: 64 controls. Workload: 57 |
| `clouds` | one or more of `aws`, `azure`, `gcp`, `oci` | One score per cloud, plus an overall score |
| `cloudShares` | optional share per cloud, summing to 1 | How clouds combine into the overall score (decision D4) |
| `aiUse` | `none`, `pilots`, `production`, `unknown` | The AI readiness applicability profile |
| `industry`, `regions` | recorded only | Overlays arrive in W5; W2 records these for the coverage statement |

### Answers

Each answer is keyed by question ID. An answer applies to every cloud in scope unless the consultant gives a different answer for one cloud:

```json
{ "SEC-02-Q1": { "value": "o3", "evidence": "stated" },
  "REL-03-Q1": { "value": "o2", "evidence": "document", "document": "Backup policy v4, Nov 2026",
                 "byCloud": { "azure": { "value": "o1", "evidence": "stated" } } },
  "REL-07-Q1": { "value": 2, "rationale": "Dependency map for the payments service only; no failure-mode analysis.", "evidence": "stated" },
  "PERF-05-Q1": { "value": "na", "rationale": "Overnight batch reconciliation; no interactive users." },
  "OPS-04-Q1": { "value": "unknown" } }
```

- **Objective questions** take an option ID (`o0` to `o4`). **Rating questions** take a level from 0 to 4 and a rationale.
- **`unknown`** is always allowed. **`na`** is allowed only on the six questions the catalogue marks, and needs a rationale.
- **Evidence** is `stated` or `document` in W2, and a document needs a reference. `automated` is reserved for W3, and the W2 contract rejects it: W2 must not be able to present a typed answer as checked in the cloud.
- **A question left out** is *blank*. It is scored like Unknown but labelled "Not answered", so the report can tell "the client doesn't know" from "we didn't ask".

## 3. Scoring

### Control level

The control's level is the maturity of the chosen option, or the rating, from 0 to 4.

| Answer | Level used in scores | Shown as | Confidence |
|---|---|---|---|
| An option or rating | Its level, 0–4 | "Level 2" | By evidence grade (below) |
| Unknown | 0 (decision D1) | "Unknown" | None |
| Blank | 0 | "Not answered" | None |
| Not applicable | Left out of the pillar | "Not applicable", with the rationale | Not counted |
| Not in scope or mode | Left out of the pillar | Listed in the coverage statement | Not counted |

### Rules between controls

Some answers only make sense together. The engine applies these after reading the answers, and the report says when a rule changed a level:

| Rule | Why | Source |
|---|---|---|
| If REL-01 (recovery objectives) is at level 0 or 1, REL-04 (DR tested against objectives) and REL-11 (strategy meets objectives) cannot score above 2 | You cannot meet objectives that were never agreed | Resilience lead, RL-01 and RL-05 |
| AIR-08's allocation gap is reported under COST-01 when COST-01 is at level 0 or 1, not as a second finding. AIR-08's score is not changed | One gap, one finding | Strategy lead, STL-13 |
| Under `aiUse: none`, AI readiness is not assessed. Under `pilots`, only AIR-01, AIR-02, AIR-03 and AIR-07 are scored, and the rest are listed as advice for scaling up | Applicability profile | Owner decision WR-1 |

Two review rules need cloud data, so they are defined now and built in W3. One caps AIR-07 at level 2 when the cloud shows AI services the client did not declare. The other raises a finding when a corroborating signal disagrees with an answer. The check that REL-11 is consistent with Resilience IQ's recovery-pattern table needs recovery time and point values, which the catalogue does not capture (WR-3 is undecided), so it is not built.

### Pillar score

A pillar's score is the **weighted mean of its scored controls' levels**, on the same 0–4 scale, shown to one decimal place. Weights are the catalogue weights, 1 to 3.

**Weakest-link cap (decision D2).** A weighted mean can hide one serious gap behind several good answers. If any weight-3 control in the pillar is at level 0 or Unknown, the pillar cannot score above 2.0. Nine controls have weight 3: SEC-02, SEC-03, SEC-07, SEC-09, SEC-12, REL-01, REL-03, REL-04 and REL-11. The report names the control that set the cap.

**Too little to score.** A pillar is shown as "Not rated" when less than half of its in-scope weight could be scored, because Not applicable answers removed too much of it. In executive mode the measure is against the executive controls only.

### Per cloud and overall

- **Per cloud:** each cloud is scored with its own answers. An answer without a `byCloud` entry counts for every cloud.
- **Overall per pillar:** the clouds combine by `cloudShares`, or equally if none are given (decision D4). The report also names the weakest cloud for each pillar, so a strong cloud never hides a weak one.
- **Overall posture:** the mean of the rated pillars, each weighted equally (decision D3). A pillar that is not assessed or not rated is left out, and the coverage statement says so. This follows the precedent in [SCORING_AUDIT.md](../phase3/SCORING_AUDIT.md): unassessed pillars are excluded and the weights renormalised.

### Confidence

Each scored answer earns evidence points by how it is known, weighted by the control's weight:

| Evidence | Points |
|---|---|
| Checked in the cloud (from W3) | 1.0 |
| Backed by a document | 0.8 |
| Stated by the client | 0.5 |
| Unknown or blank | 0 |

A pillar's confidence is its weighted mean of points: **High** at 0.75 or more, **Medium** from 0.5, **Low** below 0.5. Confidence is also Low whenever a weight-3 control is Unknown or blank. Without cloud data or documents, the best a pillar can reach is Medium. That is deliberate: an assessment built only on what the client says should not read as High confidence.

### Worked example

Reliability, estate scope, workshop mode, one cloud. Eight controls apply.

| Control | Weight | Answer | Evidence | Level × weight | Points × weight |
|---|---|---|---|---|---|
| REL-01 Recovery objectives | 3 | o2 | stated | 6 | 1.5 |
| REL-02 Zone loss | 2 | o3 | stated | 6 | 1.0 |
| REL-03 Backups isolated | 3 | o1 | document | 3 | 2.4 |
| REL-04 DR tested | 3 | Unknown | – | 0 | 0 |
| REL-06 Quotas | 1 | o2 | stated | 2 | 0.5 |
| REL-10 Concentration | 2 | 1 | stated | 2 | 1.0 |
| REL-11 Strategy meets objectives | 3 | o3 | stated | 9 | 1.5 |
| REL-12 Recovery dependencies | 2 | 2 | stated | 4 | 1.0 |
| **Total** | **19** | | | **32** | **8.9** |

- **Score:** 32 ÷ 19 = **1.7**. REL-04 is Unknown, so the weakest-link cap of 2.0 applies, but it does not bind here. REL-01 is at level 2, so the REL-04 and REL-11 rule does not apply.
- **Confidence:** 8.9 ÷ 19 = 0.47, so **Low**. It would be Low anyway, because a weight-3 control (REL-04) is Unknown.

## 4. Findings

W2 produces the findings as data; W4 turns them into the report.

- **Target level.** Every control has a default target of level 3 (decision D5). W5 overlays can raise it for a sector or market.
- **A finding** is raised for each control below its target, including Unknown and blank.
- **Priority** = weight × gap, where the gap is the target minus the level (an Unknown at target 3 has a gap of 3). Priorities of 6 or more are Critical, 4–5 High, 2–3 Medium and 1 Low. In the worked example, REL-04 (Unknown, 9) and REL-03 (6) are Critical, REL-10 (4) is High, REL-01 (3) and REL-12 (2) are Medium, and REL-06 (1) is Low.
- **What works well** lists the controls at or above target that are backed by evidence (stated, document or cloud).
- **What to improve** for each finding is the anchor text of the next level up. The catalogue already holds this, so every finding has a concrete next step in the client's own terms.
- **Workshop follow-ups.** Some answers trigger an extra question that adds detail to a finding without changing its score: REL-04 (old test, or recent test that missed the objectives), COST-01 (container cost allocation; cost data normalised across clouds) and COST-03 (spot capacity). The catalogue gains a `followUps` field for these, with the trigger and options.

The roadmap (now, next, later), owners and time frames, and the "How LTM can help" offering for each finding are built in W4 from these findings.

## 5. Output

```text
result
├─ engineVersion, catalogueVersion, assessedOn, mode, scope, clouds
├─ overall        { score, confidence, ratedPillars, notAssessed[] }
├─ pillars[]      { id, score, confidence, cap?, weakestCloud?, byCloud{ cloud: { score, confidence } } }
├─ controls[]     { id, level | unknown | blank | na, byCloud?, evidence, appliedRules[], target, gap }
├─ findings[]     { control, cloud?, priority, severity, today, nextStep, followUps[] }
├─ worksWell[]    { control, level, evidence }
└─ coverage       { notInScope[], notInMode[], notApplicable[ {control, rationale} ],
                    pillarsNotAssessed[], overlaysNotApplied[], heuristics[] }
```

The coverage statement is what keeps an executive-mode result honest. It lists every control not asked and every pillar not assessed, and names the heuristics that produced the numbers.

Following FinOps IQ v3, the engine also produces a **client view** with rationales and document references removed, for anything that leaves the consultant's hands.

## 6. Contract and API

- **Route:** `POST /api/evaluate/well-architected-iq`, behind the Cognito JWT authoriser like every other route (AGENT.md rule 4). It is served by a new `evaluate-well-architected-iq` function, following `evaluate-sovereign-iq`. The assessment date is set on the server.
- **Contract:** `packages/engine-core/src/accelerators/well-architected-iq/contract.ts`, shared by the function and the tests. It returns every problem at once and rejects:
  - unknown question IDs, and questions outside the chosen scope or mode;
  - option IDs a question does not have, and levels outside 0–4;
  - rating answers or `na` without a rationale, and `na` where the catalogue does not allow it;
  - `byCloud` entries for clouds not in scope;
  - `automated` evidence (until W3), and `document` evidence without a reference;
  - unknown fields and oversized payloads, with the same limits as the other contracts.
- **Saving assessments:** FinOps IQ has its own store (`manage-finops-assessment`). W2 keeps the assessment in the page and lets the consultant save it to a JSON file and load it again. A server-side store is better built alongside W3, when collector bundles also need storing. If the owner wants saved assessments from day one, this adds a store and a route to W2.

## 7. What W2 builds

| Item | Where |
|---|---|
| Engine | `packages/engine-core/src/accelerators/well-architected-iq/evaluate.ts`, with rule constants in `engine-rules.json`, each citing its claim ID |
| Contract | `.../well-architected-iq/contract.ts` |
| Client view | `.../well-architected-iq/client-view.ts` |
| Catalogue addition | `followUps` on the questions that need them, with schema and checks |
| API | `amplify/functions/evaluate-well-architected-iq/` and its route; the local dev server serves it too |
| Consultant page | `Accelerators/well-architected-iq.html`: set-up, both questionnaires, per-cloud answers, rationale and document fields, result view. It uses the shared app session (no second login) and calls the API |
| Tests | Engine invariants, contract, page-to-contract check, browser test of both modes |
| Golden outputs | `packages/engine-core/test/golden/well-architected-iq.json` for the reference scenarios below |
| Engine audit | An adapter in `packages/engine-core/audit/adapters.ts`, so `npm run audit:engines` covers range, sensitivity, dead questions and missing data |

### Reference scenarios (golden outputs)

| # | Scenario | What it proves |
|---|---|---|
| WS1 | Single-cloud AWS estate, workshop, mixed answers | The normal case, with the worked example's reliability pillar inside it |
| WS2 | AWS and Azure estate where Azure is weaker | Per-cloud scores, `cloudShares`, and the weakest cloud named |
| WS3 | Workload review, no AI in scope | Workload control set; AI readiness not assessed and left out of the overall score |
| WS4 | Executive mode, estate, GCC bank (base catalogue only) | 22 questions; coverage lists the workshop controls; overlay recorded as not applied |
| WS5 | Every answer Unknown | The lowest scores and Low confidence everywhere; nothing flattered |
| WS6 | Every answer at the top, with documents | Reaches 4.0 and High confidence only where evidence allows |
| WS7 | Stateless batch workload using Not applicable | Controls left out with rationale; "Not rated" when too little is left |
| WS8 | AI pilots only | Four AIR controls scored; the rest listed as advice |
| WS9 | Recovery objectives at level 1, DR and strategy answered at level 4 | The REL-01 rule caps REL-04 and REL-11 at 2 |

### Invariants tested beyond the goldens

- A better answer never lowers any score.
- Unknown or blank never scores higher than any real answer.
- Not applicable never raises a pillar above the mean of its answered controls.
- Every executive question is valid in a workshop request, and the two modes score the same answer the same way.
- Every control in the catalogue is reachable: some answer moves its pillar score.

## 8. New heuristics for the claims register

Each is UNSOURCED, an LTM heuristic, kept off client-facing text, and named in the report's methodology section.

| Claim | Heuristic |
|---|---|
| CLM-WAF-006 | Default target level 3 for every control |
| CLM-WAF-007 | Weakest-link cap: a weight-3 control at level 0 or Unknown caps its pillar at 2.0 |
| CLM-WAF-008 | Confidence points (1.0 / 0.8 / 0.5 / 0) and bands (High 0.75, Medium 0.5) |
| CLM-WAF-009 | Priority = weight × gap; severity bands Critical 6+, High 4–5, Medium 2–3, Low 1 |
| CLM-WAF-010 | Roll-up: pillars weighted equally; clouds combined by consultant-given shares or equally; a pillar needs half its weight scored |
| CLM-WAF-011 | Dependency rule: REL-04 and REL-11 capped at 2 while REL-01 is at 0 or 1 |

## 9. Decisions for the owner

The owner accepted every recommended option on 21 Dec 2026: D1 (a), D2 (a), D3 (a), D4 (a), D5 level 3 for all, D6 (a), D7 (a).

| # | Question | Options | Recommended |
|---|---|---|---|
| D1 | How does Unknown score? | (a) As level 0 in the score, shown as "Unknown", and lowers confidence; (b) left out of the score, lowers confidence only | **(a).** It matches the framework rule that Unknown counts as risk, and passes the audit's missing-data test. Under (b), a client who answers Unknown to everything weak would score higher |
| D2 | Should one serious gap cap a pillar? | (a) Weakest-link cap at 2.0; (b) weighted mean only | **(a).** Otherwise a pillar with unprotected backups can read as "good". Resilience IQ applies a similar penalty for critical gaps |
| D3 | How do pillars combine into the overall posture? | (a) Equal weight per pillar; (b) by total control weight; (c) consultant chooses per client | **(a).** Each pillar answers one CIO question, and (b) would let the 12 security controls dominate |
| D4 | How do clouds combine in a multi-cloud estate? | (a) Equal unless the consultant gives shares; (b) always equal; (c) shares required | **(a)**, with the weakest cloud always named |
| D5 | What is the default target? | Level 3 for all controls, raised by overlays; or a target set per control now | **Level 3 for all.** Per-control targets are better set with the W5 overlays, which have sector evidence |
| D6 | Pillar results as numbers or named bands? | (a) "2.4 of 4"; (b) also a band name such as "Developing" | **(a) in W2.** Band names are one more heuristic to defend. They can be added in W4 if the report needs them |
| D7 | Saved assessments in W2? | (a) Save and load as a file in W2, server store with W3; (b) server store in W2 | **(a).** It keeps W2 to the engine and the page |

### Build choices not covered by D1–D7

These came up while building and follow the principles in section 1. They are open to the W2 review.

- **Follow-ups** carry a trigger: `answerIn` (asked only after the listed options, as REL-04-F1 after option o2), `cloudsAtLeast` (COST-01-F2 when two or more clouds are in scope) or `consultant` (asked when the consultant judges it relevant, as COST-01-F1 when a container platform is in scope). Follow-up answers never change a score. REL-04-F1 can raise the recovery capability gap flag on the REL-04 finding.
- **Confidence across clouds and pillars** is the share-weighted mean of the values, banded as for a pillar, and Low whenever any weight-3 control behind it is Unknown or not answered.
- **A cloud whose pillar is not rated** (too much Not applicable) is left out of that pillar's overall score and named in the coverage statement. Not applicable comes only with a rationale, so leaving the cloud out cannot hide a missing answer.
- **The REL-01 rule** treats Unknown or not answered on REL-01 as level 0, so it applies then too: missing data never lifts the cap.
- **Unknown or not answered findings** get the next step "Establish the current position" with the question, because the next level up is not known.

## 10. Dependencies and risks

- **The security review** (rerunning today) changes catalogue content only. The engine reads the catalogue, so W2 can start before it lands. The goldens are regenerated afterwards, with the diff explained (AGENT.md rule 3).
- **Owner sign-off on catalogue 0.4.0** should come before the goldens are approved, because the goldens fix the catalogue's current wording and weights in place.
- **WR-3** (recovery time and point capture) remains undecided. Without it, the check against Resilience IQ's pattern table can't be built.
- **Calibration.** The heuristics in section 8 are first estimates. The plan is to run the nine scenarios past the practice leads in the W2 review, and to revisit after the first client assessments.

## 11. Build status (21 Dec 2026)

| Item | State |
|---|---|
| Engine, rules, contract, client view | Built: `packages/engine-core/src/accelerators/well-architected-iq/` (engine 0.1.0, rules 0.1.0). The worked example in section 3 reproduces exactly: reliability 1.7, confidence 0.47 Low, same priorities |
| Follow-ups | REL-04-F1, COST-01-F1, COST-01-F2 and COST-03-F1 in `questions.json`, with schema and checks |
| Claims | CLM-WAF-006 to 011 in the register, each UNSOURCED, kept off client text |
| API | `evaluate-well-architected-iq` function and `POST /api/evaluate/well-architected-iq`, behind the JWT authoriser; `npm run check:backend` passes. The local dev server serves it |
| Page | `Accelerators/well-architected-iq.html` with its question file (built by `npm run build:well-architected-iq-questions`, no scoring data). Save and load as a file (D7) |
| Tests | Engine (goldens WS1–WS9, invariants, contract, page file), audit, handler and browser tests; full suite passes |
| Golden outputs | New file `packages/engine-core/test/golden/well-architected-iq.json`; no earlier version, so there is no diff to explain. They wait for the practice leads' review and the owner's sign-off on catalogue 0.4.0. The security review (0.4.0) left them unchanged |
| Engine audit | Adapter added. No dead questions; leaving answers blank lowers every score and the confidence. The shared audit report (`docs/phase3/AUTOMATED_AUDIT.md`) was not regenerated in this change, because the rerun also moved another engine's random-draw figures |

What the build showed:

- **"Not rated" cannot happen with catalogue 0.4.0.** No combination of the six Not applicable answers removes half of a pillar's weight. The rule is tested on a synthetic pillar and stays for future catalogue changes.
- **The weakest-link cap is reported with whether it bound.** In the worked example it applies but does not lower the score; the page says "Cannot exceed 2.0" there and "Held at 2.0" where it does lower it.
- **Not yet done:** the home-page card and the permission entry in the user administration page, so only super administrators can open the page today; the W3 rules in section 3.
