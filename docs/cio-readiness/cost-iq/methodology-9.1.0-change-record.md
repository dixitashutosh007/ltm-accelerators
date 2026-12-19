# Cost IQ methodology 9.1.0: change record

**Date:** 18 Dec 2026
**Release:** `COSTIQ-2.3.0-PREVIEW`, status `APPROVED` (product owner, 18 Dec 2026).
**Previous release:** `COSTIQ-2.2.0-PREVIEW`, methodology 9.0.0, approved by the product owner on 18 Dec 2026.
**Source:** the modular design (`MODULAR-DESIGN.md`), step 3. The product owner asked for more than one scoring method, named the methods (Gravitas, Amplitude, Fulcrum, Meridians) and said "Start step 3" on 18 Dec 2026.

## 1. Release status

**Approved by the product owner on 18 Dec 2026** ("Approve release 2.3.0"): status `APPROVED`, Sales Preview, consultant-led use, as for 2.0.0 to 2.2.0. The manifest records the approver as "Product owner"; no individual is named.

No practice-lead validation is recorded, and the owner accepted that risk (`RELEASE-DECISION.md`). As a governed change it still needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request.

## 2. Versions

| Component | 2.2.0 release | 2.3.0 release |
|---|---|---|
| Methodology (bank) | 9.0.0 | **9.1.0** |
| Engine | 11.0.0 | **11.1.0** |
| Finding calibration | 7.4.0 | 7.4.0 |
| Opportunity gates | 7.1.0 | 7.1.0 |
| Consultant inputs | 1.2.0 | 1.2.0 |

No 9.0.0 archive is needed. Questions, options and wording are unchanged, so a report of a 9.0.0 result reads the same wording from this bank.

## 3. What changed

| | 9.0.0 | 9.1.0 |
|---|---|---|
| Scoring settings | one unnamed weighted model under `settings.scoring` | a registry: `method` names the method of record, `methods` holds each method by ID |
| Methods | n/a | **Gravitas** only: the 9.0.0 weighting, parameters unchanged, recorded as approved by the product owner on 18 Dec 2026 |
| Engine | reads the one model | reads the method of record, or a registered method a run names (`options.scoringMethod`, engine only). It refuses an unregistered method or an unknown model rather than falling back |
| Result | `scoring.model` | also `scoring.method: { id, name }` |
| Report | weighted wording | the same, led by "Scoring method: Gravitas (method of record)." in the scores section and the calculation appendix |
| Page | weighted wording | the same, led by "Scored with Gravitas." |

**Unchanged:** every score, headline, finding, recommendation, range, question, option and wording. `cost-iq-scoring-methods.test.ts` scores all seven reference clients under the 9.0.0 settings and under Gravitas, and they match dimension by dimension.

The rebuilt runtime bank also rewrites numbers in Node's format (`100.0` becomes `100`). That is a formatting change, not a content change.

## 4. Not in this change

- **Amplitude, Fulcrum and the Meridians.** Each needs the owner's approval of its design before it is registered.
- **Fulcrum's calculation.** It weights by spend at stake, which needs a new calculation in the engine.
- **Choosing a method on the page or through the API.** The engine supports it; offering it to consultants is a separate change.

## 5. Testing

**Claude-run, local, on this branch:**
- typecheck clean;
- full unit suite passing, including 7 new tests in `cost-iq-scoring-methods.test.ts`;
- `check:repo`, `validate:costiq`, `test:costiq`, `test:reports`, `check:backend` and `check:costiq-report-links` passing;
- the bank build reports that the runtime bank matches its sources.

GitHub Actions CI runs on the pull request. There is no deployment or production check until the owner approves and merges.
