# Cost IQ methodology 9.2.0: change record

**Date:** 20 Dec 2026
**Release:** `COSTIQ-2.4.0-PREVIEW`, status `APPROVED` (product owner, 20 Dec 2026).
**Previous release:** `COSTIQ-2.3.0-PREVIEW`, methodology 9.1.0, approved by the product owner on 18 Dec 2026.
**Source:** the modular design (`MODULAR-DESIGN.md`), section 5. On 20 Dec 2026 the product owner chose to design Amplitude first, then chose its definition ("Option 1": Gravitas with the weighting removed) over the alternative (the pre-9.0.0 simple average).

## 1. Release status

**Approved by the product owner on 20 Dec 2026** ("Approve release 2.4.0"): status `APPROVED`, Sales Preview, consultant-led use, as for 2.0.0 to 2.3.0. The manifest records the approver as "Product owner"; no individual is named. No practice-lead validation is recorded, and the owner accepted that risk (`RELEASE-DECISION.md`). As a governed change it needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request.

The registry entry records the owner's approval of Amplitude's *design* (20 Dec 2026). That is separate from the release decision.

## 2. Versions

| Component | 2.3.0 release | 2.4.0 release |
|---|---|---|
| Methodology (bank) | 9.1.0 | **9.2.0** |
| Engine | 11.2.0 | 11.2.0 (no code change) |
| Finding calibration | 7.4.0 | 7.4.0 |
| Opportunity gates | 7.1.0 | 7.1.0 |
| Consultant inputs | 1.2.0 | 1.2.0 |

The 9.1.0 bank is in the archive, and the approved 9.2.0 bank was archived by the build (`archive/master-9.2.0.json`, sha256 pinned in `cost-iq-bank-archive.test.ts`).

## 3. What changed

A second method in the scoring registry, **Amplitude**, role "Comparison":

| Parameter | Gravitas (method of record) | Amplitude |
|---|---|---|
| Question weight | critical 3, important 2, supporting 1 | 1 for every question |
| Modifiers (regulated, scale, sourcing) | applied, within 0.75 to 1.5 | none |
| Critical-gap cap | 50 | none (100) |
| Minimum answered to score a dimension | weight 3 (one critical, or two others) | weight 1 (one question) |
| "Don't know" or blank | lowest on a critical question, excluded otherwise | the same |
| Answer curves, findings, headlines | unchanged | the same |

A difference between the two methods therefore comes from the weighting alone. No engine change was needed: Amplitude uses the engine's existing weighted model with these parameters.

**Unchanged:** Gravitas stays the method of record. Every score, headline, finding, recommendation, range, question, option and wording of every result produced by the services is unchanged, because the services refuse engine options and so always score with Gravitas.

## 4. Amplitude against Gravitas on the reference clients

Cost IQ / Value IQ headlines, out of 100:

| Reference client | Gravitas | Amplitude |
|---|---|---|
| On-premises-heavy | 58 / 58 | 57 / 66 |
| Cloud-heavy | 56 / 63 | 61 / 59 |
| SaaS-heavy | 59 / 42 | 54 / 52 |
| Outsourced | 48 / 63 | 48 / 56 |
| Mixed | 51 / 60 | 57 / 59 |
| Best possible answers | 100 / 100 | 100 / 100 |
| Worst possible answers | 12 / 9 | 10 / 11 |

Amplitude also scores some dimensions Gravitas leaves unscored (for example COST-06 and COST-08 for the mixed client), because one answered question is enough. `cost-iq-scoring-methods.test.ts` pins these figures.

## 5. Not in this change

- **Choosing a method on the page or through the API.** An Amplitude result cannot reach a stored assessment, a page or a report yet. The report and page wording describe Gravitas's weights and cap; Amplitude wording (no cap, equal weights) comes with the method-choice change.
- **Fulcrum and the Meridians.** Each needs the owner's approval of its design.

## 6. Testing

**Claude-run, local, on this branch:**
- typecheck clean;
- full unit suite passing, including 4 new Amplitude tests in `cost-iq-scoring-methods.test.ts`, and the Amplify function tests;
- `check:repo`, `validate:costiq`, `test:costiq`, `test:reports`, `check:backend` and `check:costiq-report-links` passing;
- the bank build reports that the runtime bank matches its sources and the archive is up to date.

GitHub Actions CI runs on the pull request. There is no deployment or production check until the owner approves and merges.
