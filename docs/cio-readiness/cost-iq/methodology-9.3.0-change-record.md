# Cost IQ methodology 9.3.0: change record

**Date:** 20 Dec 2026
**Release:** `COSTIQ-2.5.0-PREVIEW`, status `APPROVED` (product owner, 21 Dec 2026).
**Previous release:** `COSTIQ-2.4.0-PREVIEW`, methodology 9.2.0, approved by the product owner on 20 Dec 2026.
**Source:** the modular design (`MODULAR-DESIGN.md`), section 5. On 20 Dec 2026 the product owner chose to design Fulcrum, then chose its definition ("Fulcrum Option 1") over spend share only (Option 2) and no Fulcrum (Option 3).

## 1. Release status

**Approved by the product owner on 21 Dec 2026** ("Approve release 2.5.0"): status `APPROVED`, Sales Preview, consultant-led use, as for 2.0.0 to 2.4.0. The manifest records the approver as "Product owner"; no individual is named. No practice-lead validation is recorded, and the owner accepted that risk (`RELEASE-DECISION.md`). The approved 9.3.0 bank was archived by the build (`archive/master-9.3.0.json`, sha256 pinned in `cost-iq-bank-archive.test.ts`). As a governed change it needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request.

The registry entry records the owner's approval of Fulcrum's *design* (20 Dec 2026). That is separate from the release decision.

## 2. Versions

| Component | 2.4.0 release | 2.5.0 release |
|---|---|---|
| Methodology (bank) | 9.2.0 | **9.3.0** |
| Engine | 11.2.0 | **11.3.0** (a scoring method may set its own spend-weighting bounds) |
| Finding calibration | 7.4.0 | 7.4.0 |
| Opportunity gates | 7.1.0 | 7.1.0 |
| Consultant inputs | 1.2.0 | 1.2.0 |

## 3. What changed

Every method already weights the cost headline by the client's split of spend when one is recorded (owner decision 1 of 30 Nov 2026, in `consultant-inputs.json`). Each spend-tied cost dimension counts by its share of spend relative to the average, held between half and twice an equal weight.

**Fulcrum**, role "Comparison", is Gravitas with those bounds removed:

| | Gravitas (method of record) | Fulcrum |
|---|---|---|
| Question weights, modifiers, critical-gap cap, minimum weight | as approved for 9.0.0 | the same |
| Dimension scores | | the same |
| Spend weighting of the cost headline | share relative to the average, between 0.5 and 2 | share relative to the average, **no bounds** |
| Spend transparency, cost governance, operations | weight 1 | weight 1 |
| Value headline | equal weights | the same |
| No valid spend split | equal weights | **refuses to score** |

The bank entry carries `headlineWeighting: { basis: "spend-split", bounds: null, requiresValidSplit: true }`. The adapter (`evaluate.cjs`) reads it; the services' entry point `evaluateCostIq` always scores with the method of record and refuses engine options, so a stored result cannot be a Fulcrum result. `evaluateWithMethod` scores with a named method and is used by the engine tests only.

**Unchanged:** Gravitas stays the method of record. Every score, headline, finding, recommendation, range, question, option and wording of every result produced by the services is unchanged.

## 4. Fulcrum against Gravitas

None of the reference clients records a spend split, so Fulcrum cannot score them. With an illustrative split (cloud 40%, SaaS 15%, applications 15%, people 15%, infrastructure 10%, network 5%; percentages for illustration, not client data), the cost headline is:

| Reference client | Gravitas | Fulcrum |
|---|---|---|
| Mixed | 49 | 48 |
| Outsourced | 43 | 39 |
| Cloud-heavy | 57 | 58 |

The value headlines and every dimension score are the same under both. `cost-iq-scoring-methods.test.ts` pins these figures.

## 5. Not in this change

- **Choosing a method on the page or through the API.** A Fulcrum result cannot reach a page or a report yet. The report's assumption A-17 describes Gravitas's bounds; Fulcrum wording comes with the method-choice change.
- **The Meridians.** They need the owner's approval of their design.

## 6. Testing

**Claude-run, local, on this branch:**
- typecheck clean;
- full unit suite (1,557 tests) passing, including 4 new Fulcrum tests in `cost-iq-scoring-methods.test.ts`, and the Amplify function tests (585);
- `check:repo`, `validate:costiq`, `test:costiq`, `test:reports`, `check:backend` and `check:costiq-report-links` passing;
- the bank build reports that the runtime bank matches its sources and the archive is up to date.

GitHub Actions CI runs on the pull request. There is no deployment or production check until the owner approves and merges.
