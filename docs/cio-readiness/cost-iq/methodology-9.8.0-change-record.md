# Cost IQ methodology 9.8.0: FinOps IQ alignment (change record)

**Date:** 28 Dec 2026. **Decided by:** the product owner ("Align both", 28 Dec 2026), on the overlap the 9.7.0 advisory review found (`ADVISORY-REVIEW-9.7.0.md`, point 1; `methodology-9.7.0-change-record.md`, section 7). This is LTM-internal work; no practice-lead validation is recorded.

## 1. Release status
**Release:** `COSTIQ-2.10.0-PREVIEW`, status `APPROVED` (product owner, 28 Dec 2026).

**Approved by the product owner on 28 Dec 2026** ("Approve release 2.10.0"): Sales Preview, consultant-led use, as for 2.0.0 to 2.9.0. The manifest records the approver as "Product owner"; no individual is named. No practice-lead validation is recorded, and the owner accepted that risk (`RELEASE-DECISION.md`). The approved 9.8.0 bank was archived by the build (`archive/master-9.8.0.json`, sha256 pinned in `cost-iq-bank-archive.test.ts`). As a governed change, it needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request.

## 2. Versions
| Component | 2.9.0 release | 2.10.0 release |
|---|---|---|
| Methodology (bank) | 9.7.0 | **9.8.0** |
| Finding calibration | 7.6.0 | 7.6.0 |
| Opportunity gates | 7.1.0 | 7.1.0 |
| Consultant inputs | 1.3.0 | 1.3.0 |
| Engine | 11.5.0 | 11.5.0 |
| Questions | 142 | 142 |

## 3. Why
Methodology 9.7.0 added ADP-109 (cloud cost allocation) and ADP-110 (unexpected cloud cost rises). Both topics belong to FinOps IQ under the owner decision of 3 Nov 2026 (`BOUNDARY.md`, PLAN.md CD4). ADP-109 also used a 40/70/90% ladder that FinOps IQ had replaced with THR-FIN-01. So one client could be rated differently in the two tools. The owner chose to keep the two questions in Cost IQ, as light questions, on FinOps IQ's levels. The boundary exception is recorded in `BOUNDARY.md`.

## 4. What changed
**ADP-109 follows THR-FIN-01** (FinOps IQ, "foundation_sample_goals_adapted").

| Answer | ID | Score |
|---|---|---|
| More than 90% of cloud spend is assigned to an owner | `GT90` (kept) | 100 |
| 85% to 90% | `85_90` (new) | 80 |
| 70% to 85% | `70_85` (new) | 60 |
| Under 70% | `LT70` (new) | 40 |
| Not measured | `NOT_MEASURED` (kept) | 20 |
| We do not know | `UNKNOWN` | 20 under the equal model; left out under Gravitas |

- FinOps IQ treats everything below 85% as one level. Cost IQ splits it at 70%, the FinOps Foundation's lowest sample goal (Maturity Model page, read on 27 Dec 2026 for the advisory review), so a client below 70% is not rated the same as one at 84%.
- The levels now name the share alone. In 9.7.0 they mixed a share with a remediation practice, so a client with 95% assigned but no monthly fixing had no correct answer.
- The prompt now counts agreed rules for splitting shared costs, which the FinOps Allocation capability covers. The evidence line was updated to match.

**ADP-110 follows THR-FIN-06** (FinOps IQ, "ltm_heuristic": an LTM rule, not a published benchmark).

| Answer | ID | Score |
|---|---|---|
| Automated detection on all accounts, alerts to the owning team, looked at within one business day | `AUTOMATED_ALL` (new) | 100 |
| Automated detection on the major accounts, reviewed at least weekly | `AUTOMATED_MAJOR` (new) | 80 |
| Only fixed budget or threshold alerts | `STATIC_ALERTS` (new) | 60 |
| Found when the invoice arrives | `INVOICE` (kept, was 60) | 40 |
| No routine check | `NONE` (kept) | 20 |
| We do not know | `UNKNOWN` | 20 under the equal model; left out under Gravitas |

- 9.7.0's `REVIEWED` ("weekly or monthly") and `LATE` ("quarter end") are gone. The first straddled FinOps IQ's weekly line, and the second sits below the invoice level THR-FIN-06 already treats as its lowest.

**Unchanged:** both questions keep their tiers (ADP-109 important, ADP-110 supporting), their dimension (Cloud Economics), their display rule (public cloud and an area that carries them) and their lack of findings. No other question, finding, recommendation or weight changes.

## 5. Saved assessments
- **Completed** assessments keep their released result.
- **Answer IDs whose meaning changed are new.** So an old answer is never read on the new scale. The engine refuses one by name (`not_option`).
- **A draft resumed in the page** has any single-choice answer that is no longer one of its question's options removed. The page names those questions and asks the consultant to answer again (`cost-iq-v10.html`, resume). This applies to any future change of answer levels as well.

## 6. Effect on scores
- The seven reference clients (`goldens.json`) do not answer ADP-109 or ADP-110, so none of their scores change. The re-recorded goldens are identical.
- A client who answered either question under 9.7.0 and is re-run moves only in Cloud Economics. Under the new levels, ADP-110 `INVOICE` scores 40 instead of 60.

## 7. Testing
Claude-run, local, on the branch:
- typecheck;
- all unit suites, including the new `cost-iq-9.8.0-finops-align.test.ts`, which links the levels to FinOps IQ's thresholds file so that any future drift fails the build;
- the Cost IQ browser tests;
- `check:repo`, `validate:costiq`, `test:costiq`, `test:reports`, `check:backend` and `check:costiq-report-links`.

GitHub Actions CI runs on the pull request. There is no deployment or production check before approval and merge.

## 8. After merge (28 Dec 2026)
Pull request 185 merged on 28 Dec 2026 (merge commit `bcc44f3`), and CI on `main` passed. The owner ran the production smoke test that day and reported it passed. The live page matched `main` at `bcc44f3`. See `RELEASE-DECISION.md`.
