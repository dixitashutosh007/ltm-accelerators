# Cost IQ methodology 9.6.0: change record

**Date:** 23 Dec 2026
**Release:** `COSTIQ-2.8.0-PREVIEW`, status `APPROVED` (product owner, 23 Dec 2026).
**Previous release:** `COSTIQ-2.7.0-PREVIEW`, methodology 9.5.0, approved by the product owner on 23 Dec 2026.
**Source:** the coverage and wording review (`COVERAGE-REVIEW-9.5.md`). The product owner chose to build its wording decisions first ("Build 9.6.0 wording"): W1, W2, W3 and C1b. The coverage and weighting decisions (C1a, C2, C3, C4) are left for 9.7.0.

## 1. Release status

**Approved by the product owner on 23 Dec 2026** ("Approve release 2.8.0"): status `APPROVED`, Sales Preview, consultant-led use, as for 2.0.0 to 2.7.0. The manifest records the approver as "Product owner"; no individual is named. No practice-lead validation is recorded, and the owner accepted that risk (`RELEASE-DECISION.md`). The approved 9.6.0 bank was archived by the build (`archive/master-9.6.0.json`, sha256 pinned in `cost-iq-bank-archive.test.ts`). As a governed change it needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request.

## 2. Versions

| Component | 2.7.0 release | 2.8.0 release |
|---|---|---|
| Methodology (bank) | 9.5.0 | **9.6.0** (wording, new answer options) |
| Finding calibration | 7.4.0 | **7.5.0** (three triggers also fire on the new visibility-gap answer) |
| Engine | 11.5.0 | 11.5.0 (unchanged) |
| Opportunity gates, consultant inputs | 7.1.0, 1.3.0 | unchanged |

## 3. What changed

**W1: British spelling.** Prompts, answers and answer guidance use British spelling, as the reports do: organisation, utilisation, licence, programme, and so on (90 text fields). Option IDs are unchanged.

**W2: "We do not know".**
- **Added** to ADP-07, ADP-13 and ADP-14, the three scored questions that had none. As elsewhere, it is left out of the score on a question that is not critical.
- **Visibility gap as its own answer.** On CORE-26, ADP-09, ADP-25, ADP-27, ADP-31, ADP-32, ADP-39, ADP-41, ADP-48, ADP-51 and ADP-60, the old Unknown was worded as a visibility gap (for example "Observability economics are not sufficiently visible"). That wording is now a separate answer, `NO_VISIBILITY`, scored as Unknown was, and Unknown reads "We do not know.". Before this change, a client who chose the visibility-gap wording on a non-critical question was left out of the score, as if they did not know. Choosing the new answer now counts as a weak answer.
- **Relabelled** the Unknown answer of ADP-06 and ADP-93 to "We do not know.".
- **"Not applicable" last.** ADP-72, ADP-73 and ADP-79 now put "not applicable" after "We do not know", as ADP-63, ADP-89, ADP-98 and ADP-99 already did.
- **Findings.** F-007 (CORE-26) and F-019 (ADP-31, ADP-32) fired on the old Unknown; they also fire on `NO_VISIBILITY` (calibration 7.5.0).

**W3: prompts.**
- **Reworded** ADP-30, ADP-45 and ADP-60, which asked "How often" but whose answers describe practice; ADP-37 and ADP-10, which used assumptive or consultant wording; ADP-42, which now explains FinOps; and ADP-66, now shorter.
- **Answer label.** CORE-31's "Savings Plan" answer no longer names one vendor's product.
- **Left for 9.7.0.** ADP-29 is not reworded, because its proposed wording reverses the slider. ADP-38 is not changed, because the review proposes retiring it.

**C1b: thin dimensions on the area screen.**
- The focus-area screen names the dimensions the selection cannot score, and those with one question at most. It counts every scored question the selection can show, so it is a best case: the client's footprint can only lower it.
- The start page now reads the number of dimensions (18) and findings (40) from the engine. It said 16 and 20.

## 4. What does not change

- No weight, tier, dimension, curve, cap, modifier or applicability rule changes, and no option ID is removed.
- An answer saved under 9.5.0 scores the same and raises the same findings. This is tested on every golden client, under Gravitas and Amplitude, with the default and with all areas, against the archived 9.5.0 bank.
- Findings, recommendations and report text are not respelled. The review covered the questions only.

## 5. Testing

**Claude-run, local, on this branch:**
- A new `cost-iq-9.6.0-wording.test.ts`, 6 tests, checks that:
  - the same questions keep every 9.5.0 option, score, tier and rule;
  - the golden clients score the same as the 9.5.0 bank;
  - every scored single choice offers "We do not know";
  - the visibility gap counts where Unknown is left out;
  - the triggers are carried over;
  - the spelling and the option order are as described.
- The 8.0.0 comparison in `cost-iq-weighted.test.ts` now compares option IDs, allowing the 9.6.0 additions.
- A new browser test covers the area-screen hint and the start-page counts.
- The full unit suites, the Cost IQ browser tests and the repository checks are run before the pull request.

GitHub Actions CI runs on the pull request. There is no deployment or production check until the owner approves and merges.
