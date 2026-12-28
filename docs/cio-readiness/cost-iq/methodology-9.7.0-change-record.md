# Cost IQ methodology 9.7.0: coverage (change record)

**Date:** 23 Dec 2026. **Decided by:** the product owner, from `COVERAGE-PROPOSAL-9.7.0.md` ("Start 9.7.0 coverage", with the choices recorded there). This is LTM-internal work; no practice-lead validation is recorded.

## 1. Release status
**Release:** `COSTIQ-2.9.0-PREVIEW`, status `APPROVED` (product owner, 25 Dec 2026).

**Approved by the product owner on 25 Dec 2026** ("Approve release 2.9.0"): status `APPROVED`, Sales Preview, consultant-led use, as for 2.0.0 to 2.8.0. The manifest records the approver as "Product owner"; no individual is named. The owner approved it as built, with the F-018 departure and without adding an F-013 trigger (section 5). No practice-lead validation is recorded, and the owner accepted that risk (`RELEASE-DECISION.md`). The approved 9.7.0 bank was archived by the build (`archive/master-9.7.0.json`, sha256 pinned in `cost-iq-bank-archive.test.ts`). As a governed change, it needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request.

## 2. Versions
| Component | 2.8.0 release | 2.9.0 release |
|---|---|---|
| Methodology (bank) | 9.6.0 | **9.7.0** |
| Finding calibration | 7.5.0 | **7.6.0** |
| Opportunity gates | 7.1.0 | 7.1.0 |
| Consultant inputs | 1.3.0 | 1.3.0 |
| Engine | 11.5.0 | 11.5.0 |
| Questions | 143 | **142** |

## 3. What changed
- **C1a, default areas.** Platform & Data joins Infrastructure and Applications as a default focus area, so a default run scores Platform, Storage & Data Economics (COST-11).
- **C2, critical questions, full curve.** ADP-62 (Workforce), ADP-59 (Operations), ADP-45 (Architecture), ADP-102 (Workplace, Network & Support), ADP-67 (Technology Productivity) and ADP-82 (Business Satisfaction) are critical. Each moves onto the critical curve the bank already uses: 100/85/60/30/0 for five levels and 100/70/35/0 for four, with "We do not know" at 0. Every one of the 18 dimensions now has a critical question.
- **C3, two cloud questions, as drafted.** ADP-109 asks what share of cloud spend can be assigned to an owner (important). ADP-110 asks how unexpected cloud cost rises are found (supporting). Both are scored in Cloud Economics and scored 100/80/60/40/20. They are shown only when the footprint includes public cloud **and** the consultant has chosen the Cloud Economics area (or another area that carries them), so a default run does not ask them. "We do not know" counts as 20 only under the equal model; under Gravitas an unknown answer on these non-critical questions is left out of the score (corrected 27 Dec 2026, section 7). Neither question raises a finding. Their topics follow the FinOps Framework capabilities Allocation and Anomaly Management. The answer levels are LTM's.
- **C4, overlaps.**
  - Retired: ADP-23 (repeats CORE-41), CORE-44 (repeats CORE-20), ADP-38 (repeats ADP-105) and ADP-29. ADP-108 replaces ADP-29 and asks for the share of transformation spend that has a measurable outcome, so the slider reads higher-is-better.
  - The input contract refuses answers to the retired questions by name. A reopened draft removes them and says which were removed, as for the 8.0.0 retirements.
  - ADP-06 and ADP-11 no longer score (CORE-27 and ADP-37 score the same ground). They still raise F-007 and F-009.
  - The Regulated modifier (M2) no longer lists ADP-38.
- **Finding calibration 7.6.0.**
  - F-018 fires on ADP-108 below 50%, in place of ADP-29 above 50%, and keeps ADP-30.
  - **Not as proposed:** the proposal moved the CORE-44 trigger to CORE-20. That would make F-018 fire on the very answers that raise F-004, and an existing rule requires the two findings to have different triggers. So the CORE-44 trigger is removed with no replacement.
  - The ADP-23 trigger (F-013) and the ADP-38 trigger (F-009) are removed, because CORE-41 and ADP-105 already raise those findings.
- **Reference clients re-recorded.**
  - The five profile clients take the evaluation set's answers for the questions a default run now asks. Their recorded answers are kept, apart from those to retired questions.
  - The scoring audit's best and worst clients now give an unscored, finding-raising question the answer that raises the fewest findings (best client) or the most (worst client). Before, they took its first answer, which would have given the best client F-009 from one star on ADP-11.
- **Plausibility.** The waste check on ADP-29 stays for reports re-rendered from earlier assessments. `report-links.json` lists ADP-29 as a retired dependency with that reason.

## 4. What does not change
- The engine (11.5.0) and the scoring methods: Gravitas, Amplitude and Fulcrum, with their tier weights, cap, minimum weight and modifier factors.
- The enterprise profiles.
- The monetary values and sizing.
- An assessment completed under 9.6.0 keeps its released result: its report regenerates from the archived 9.6.0 bank. `cost-iq-9.6.0-wording.test.ts` now tests that archived bank.

## 5. Before and after: the reference clients
Gravitas, with the default areas. The reference clients were re-recorded for 9.7.0 (see section 3).

| Client | Cost IQ | Value IQ | Dimensions not scored | Findings |
|---|---|---|---|---|
| on-premises-heavy | 58 → 54 | 58 → 64 | 7 → 5 | +F-038 +F-037 |
| cloud-heavy | 56 → 55 | 63 → 48 | 6 → 4 | +F-028 +F-038 +F-037 −F-013 |
| SaaS-heavy | 59 → 60 | 42 → 50 | 8 → 6 | +F-037 |
| outsourced | 48 → 46 | 63 → 52 | 7 → 5 | +F-037 |
| mixed | 51 → 56 | 60 → 56 | 7 → 4 | +F-037 |
| best possible answers | 100 → 100 | 100 → 100 | 4 → 2 | none |
| worst possible answers | 12 → 12 | 9 → 7 | 7 → 4 | +F-010 +F-022 +F-028 +F-038 +F-037 |

- The added findings come from the Platform & Data questions, which a default run now asks.
- **F-013 is lost for the cloud-heavy client.** It answered ADP-23 "no link between lifecycle decisions and value" and CORE-41 "periodic". With ADP-23 retired, only CORE-41 can raise F-013, and "periodic" does not. The product owner may want to add CORE-41 PERIODIC to F-013's triggers before approval. That would be a calibration decision; this release does not make it.
- Amplitude, Fulcrum and the enterprise profiles were re-measured on these clients. The new values are pinned in `cost-iq-scoring-methods.test.ts`.

## 6. Testing
Claude-run, local, on the branch:
- typecheck;
- all unit suites, including the new `cost-iq-9.7.0-coverage.test.ts`;
- the Cost IQ browser tests;
- `check:repo`, `validate:costiq`, `test:costiq`, `test:reports`, `check:backend` and `check:costiq-report-links`.

GitHub Actions CI runs on the pull request. There is no deployment or production check before approval and merge.

## 7. After merge: advisory review, corrections and smoke test (27 Dec 2026)
**Merged and deployed.** Pull request 176 merged on 27 Dec 2026 (merge commit `1463e7c`), after the owner's governance comments. CI on `main` passed. The owner ran the production smoke test that day and reported it passed. The live page matched `main` at `1463e7c`.

**Advisory review.** The FinOps and Cost practice-lead agent reviewed 9.7.0 after approval: `ADVISORY-REVIEW-9.7.0.md`. It is AI advice, not validation. The owner merged 9.7.0 as approved, and its points are open for the owner and the second reader.

**Corrections to this record.** Two statements in section 3 (C3) were wrong and are corrected there. The scoring and the bank are unchanged.
- **Unknown answers.** "We do not know" on ADP-109 and ADP-110 scores 20 only under the equal model. Under Gravitas an unknown answer on a non-critical question is left out of the score (`costiq-engine-v10.cjs`, `weightedDimensions`).
- **When the two questions show.** They need public cloud in the footprint and an area that carries them (`shownWith: area`), not public cloud alone. The cloud-heavy reference client's default run does not ask them.

**Open point from the review: overlap with FinOps IQ.** ADP-109 and ADP-110 cover topics that the owner decision of 3 Nov 2026 (`BOUNDARY.md`, PLAN.md CD4) moved to FinOps IQ.
- ADP-109's bands (40/70/90%) differ from FinOps IQ's allocation threshold THR-FIN-01 (70/85/over 90%), so one client can be rated differently in the two tools.
- **Decided 28 Dec 2026:** the product owner chose to align both with FinOps IQ, in methodology 9.8.0 (`methodology-9.8.0-change-record.md`). The 9.7.0 bank is unchanged and stays archived.

