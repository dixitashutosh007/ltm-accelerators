# Cost IQ methodology 9.5.0: change record

**Date:** 23 Dec 2026
**Release:** `COSTIQ-2.7.0-PREVIEW`, status `APPROVED` (product owner, 23 Dec 2026).
**Previous release:** `COSTIQ-2.6.0-PREVIEW`, methodology 9.4.0, approved by the product owner on 22 Dec 2026.
**Source:** the modular design (`MODULAR-DESIGN.md`). On 23 Dec 2026 the product owner asked to start the method choice ("Start method choice") and decided:
- reports and the page name a profile neutrally ("Enterprise profile: Regulated") until the owner confirms the name check on "Meridian";
- the choice is open until the assessment is completed, then fixed. (Re-scoring a completed assessment would replace the result every earlier calculation is verified against; that can follow as its own change.)

## 1. Release status

**Approved by the product owner on 23 Dec 2026** ("Approve release 2.7.0"): status `APPROVED`, Sales Preview, consultant-led use, as for 2.0.0 to 2.6.0. The manifest records the approver as "Product owner"; no individual is named. No practice-lead validation is recorded, and the owner accepted that risk (`RELEASE-DECISION.md`). The approved 9.5.0 bank was archived by the build (`archive/master-9.5.0.json`, sha256 pinned in `cost-iq-bank-archive.test.ts`). As a governed change it needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request.

A new methodology version is needed even though no weight changes: the release ID is part of the bank, and a released bank cannot change.

## 2. Versions

| Component | 2.6.0 release | 2.7.0 release |
|---|---|---|
| Methodology (bank) | 9.4.0 | **9.5.0** (neutral profile labels; registry note) |
| Engine | 11.4.0 | **11.5.0** (the services score with the choice; method-aware report wording) |
| Consultant inputs | 1.2.0 | **1.3.0** (`BASE:SCORING_METHOD`, `BASE:MERIDIAN`) |
| Finding calibration | 7.4.0 | 7.4.0 |
| Opportunity gates | 7.1.0 | 7.1.0 |

## 3. What changed

- **Where the choice is made.** On the question screen for CORE-05, beside the spend baseline, consultants only: a "Scoring" block with the scoring method (Gravitas, the method of record, by default; Amplitude; Fulcrum) and an optional enterprise profile. Fulcrum says it needs a split of spend, takes no profile, and clears one already chosen, saying so.
- **How it is stored.** As two consultant inputs in the saved answers, like the spend baseline: `BASE:SCORING_METHOD` and `BASE:MERIDIAN`. No new data field. Leaving them out means Gravitas and no profile.
- **Validation.** The input contract (server, browser copy and engine) refuses:
  - a method or profile that is not registered (`not_option`);
  - a profile the method does not allow (`not_allowed_with_method`);
  - at completion, Fulcrum without a split of spend (`needs_spend_split`).
- **Scoring.** The services (`evaluateCostIq`) score with the choice. The stored result records `scoring.method` and `scoring.meridian` (with its neutral `label`). Completion fixes the answers, so the choice cannot change afterwards.
- **Report.** The scores section and the calculation appendix describe the method that scored the result:
  - Amplitude: every question counts the same; no cap; one answer scores a dimension.
  - Fulcrum: spend weighting with no bounds (A-02, A-17).
  - With a profile: "Enterprise profile: Regulated", the dimensions it counts more or less, and a new assumption A-20 with its weights.
  - The word "Meridian" does not appear in reports or on the page.
  - Gravitas wording is unchanged, and results without a choice read exactly as before.
- **Page result.** "How it is scored" follows the method and profile: "Scored with Amplitude, enterprise profile Regulated. …".

## 4. Not in this change

- **Changing the choice after completion.** Fixed at completion, by the owner's decision.
- **The name check on "Meridian".** Name check done on 23 Dec 2026 (`profile-name-check.md`): "Meridian" is in use elsewhere, Infosys Meridian among others, so the product owner decided that clients see these as "Enterprise profile" permanently. "Meridian" stays an internal registry name only. The report wording does not change.
- **Client editions.** They stay blocked pending counsel review, as before.

## 5. Testing

**Claude-run, local, on this branch:**
- typecheck clean;
- unit suites (2,152 tests across engine-core and the Amplify functions) passing, including:
  - 6 new tests in `cost-iq-scoring-methods.test.ts` (contract codes; services scoring with the choice; report wording for Amplitude, Fulcrum and a profile; Gravitas wording unchanged; report checks in both editions);
  - 1 in the assessment-service tests (Fulcrum without a split is refused at completion, an unregistered profile is refused on save, the choice is stored with the result, and a save after completion is refused);
- the Cost IQ browser tests (38) passing, including a new one: choosing the method and profile, Fulcrum clearing a profile, the choice saved and sent with the answers, and the result naming it;
- `check:repo`, `validate:costiq`, `test:costiq`, `test:reports`, `check:backend` and `check:costiq-report-links` passing; the bank build reports the runtime bank matches its sources.

The approval commit (manifest, bank status, archive, release tests) was checked again with the full unit suites and repository checks. GitHub Actions CI runs on the pull request. There is no deployment or production check until the owner approves and merges.
