# Cost IQ methodology 9.0.0: change record

**Date:** 18 Dec 2026
**Release:** `COSTIQ-2.2.0-PREVIEW`, status `DRAFT_PENDING_PRACTICE_LEAD`, approval `PENDING`.
**Previous release:** `COSTIQ-2.1.0-PREVIEW`, methodology 8.0.0. The product owner approved it on 18 Dec 2026. Its pull request is [dixitashutosh007/ltm-accelerators#160](https://github.com/dixitashutosh007/ltm-accelerators/pull/160), and this change is stacked on it.
**Source:** the Cost IQ weighting proposal, revision 2. The product owner approved it as proposed on 18 Dec 2026, after asking that every question count towards the score and that important coverage count for more than non-critical coverage.

## 1. Release status

This is a **draft**. The manifest records no approver and no date. Until the product owner records a release decision, production serves 2.2.0 only to pilot users (`COST_IQ_DRAFT_RELEASE_USERS`). Everyone else is refused, by the same fail-closed control as before. Approving the weighting proposal approved the *method*. It did not approve the *release*: that decision is still the owner's to make. When it is made, the manifest, the bank's `releaseStatus` and the release tests change together, as they did for 2.1.0.

No practice-lead validation of the weights is recorded. They are LTM judgement: no published framework gives a weight for each question. The report says so in assumption A-02.

## 2. Versions

| Component | 2.1.0 release | 2.2.0 release |
|---|---|---|
| Methodology (bank) | 8.0.0 | **9.0.0** |
| Engine | 10.10.0 | **11.0.0** |
| Finding calibration | 7.4.0 | 7.4.0 (no option IDs changed) |
| Opportunity gates | 7.1.0 | 7.1.0 |
| Consultant inputs | 1.2.0 | 1.2.0 |

The 8.0.0 bank is kept as released at `canon/config/archive/master-8.0.0.json`, with its sha256 pinned in `cost-iq-weighted.test.ts`.

## 3. The weighted model

| Rule | 8.0.0 | 9.0.0 |
|---|---|---|
| Question weight | every scored question counts once | critical ×3, important ×2, supporting ×1 (20 / 57 / 30 questions; 107 in all) |
| Answer values | a ladder from 100 down to the lowest value | unchanged, except on critical questions: a control curve of 100 / 85 / 60 / 30 / 0 |
| "Don't know" and blanks | the question's lowest value | critical: 0. Elsewhere: left out of the score and counted against coverage |
| Critical gap | none | a critical question at 0 holds its dimension at 50 or below |
| Minimum to score a dimension | one scored answer | answered weight of 3 (one critical answer, or two others) |
| Client-context modifiers | spend split only (dimension level) | also M2 regulated ×1.5, M3 large estate ×1.25 / small ×0.75, M4 high external sourcing ×1.5. Each applies to a named list of questions and is held within 0.75 to 1.5 |
| Headlines | mean of dimension scores, weighted by spend split | unchanged. The result now also carries coverage and critical gaps |

These questions changed how they are scored:

- **CORE-19** (investment evidence) is now scored by the *combination* of evidence required: business case or TCO, expected benefits, and a measurement plan. The scores are 10 / 35 / 65 / 100. Choosing more options never raises the score by itself. "None consistently" scores 0. A **"We do not know"** option was added because every scored question must offer one. It scores like "Don't know". On the page, choosing it or a "none" option clears the other selections.
- **ADP-20** (self-rated SaaS management, stars) is now scored: supporting weight, in COST-07.
- **CORE-17** (share of spend allocated) is scored on a band: 20% or less scores 0 and 90% or more scores 100.
- **ADP-93** uses a control curve: `<5%` 100, `5–15%` 85, `15–30%` 60, `30–50%` 30, `>50%` 0.

The engine returns `scoring` with each result: the model, the cap, the minimum weight, the modifiers that applied, cost and value coverage, and the critical gaps. The report shows coverage (traced to `scoring.coverage.cost/value`) and names each critical gap. The result page shows the same under the heat map.

## 4. Correction to the proposal

Revision 1 of the proposal said 18 context questions "feed nothing". It proposed retiring CORE-38, ADP-10, ADP-12 and ADP-40, and adding a hypotheses section to the report. **That was wrong.** My check missed `cio-context.json`: its `findingContext` already places every one of those answers beside the findings, and `unconfirmedHotspots` already lists unconfirmed "where" answers. Revision 2 of the proposal corrects this. **Nothing is retired and no report section is added.** The bank still has 143 questions, and context questions are still reported but not scored.

## 5. Earlier assessments stay as they were scored

A stored result keeps the scores it was completed with. A result without `scoring`, or with model `equal`, keeps the equal-weight wording in the report: the scores paragraph, the calculation appendix, and assumptions A-01 and A-02. The 9.0.0 questions, answer labels and selection rules are the same as 8.0.0's, so an 8.x report reads its wording from the current bank. A 7.x report still reads from the 7.0.1 archive. A critical gap whose question is not in the report's bank takes its wording from the current bank, and is left out rather than shown as a bare ID.

## 6. Score impact: golden reference clients

`docs/cio-readiness/cost-iq/goldens.json`, regenerated with `scripts/update-cost-iq-goldens.ts`:

| Client | Cost IQ 8.0.0 → 9.0.0 | Value IQ 8.0.0 → 9.0.0 |
|---|---|---|
| On-premises-heavy | 58 → 58 | 70 → 58 |
| Cloud-heavy | 62 → 56 | 62 → 63 |
| SaaS-heavy | 52 → 59 | 58 → 42 |
| Outsourced | 49 → 48 | 58 → 63 |
| Mixed | 58 → 51 | 63 → 60 |
| Best possible answers | 100 → 100 | 100 → 100 |
| Worst possible answers | 14 → 12 | 19 → 9 |

These match the proposal's figures. The proposal's five ordering tests fail under 8.0.0 and pass under 9.0.0. They are now unit tests (section 8).

## 7. Limits

- **Weights are judgement.** The tiers, curves, cap and modifiers are LTM's, approved by the product owner. No practice lead has validated them, and they are not benchmarked.
- **"Don't know" can now raise a score on a non-critical question.** Leaving out a weak answer can lift the dimension average. This is by design: coverage falls instead, and the report and page show it. The "no blank flatters" test still holds for critical questions and for the best-answer and all-unknown profiles.
- **Thin dimensions.** In a default run, COST-11 and COST-12 have no questions. COST-08 and COST-09 have one question each, and COST-09's is supporting (weight 1), so it cannot be scored on its own. A run that answers "Don't know" to non-critical questions can score fewer dimensions than 8.0.0 did. The on-premises reference run with random answers scores 9 of 18 dimensions, against 10 before.
- **Modifiers move weights, not answers.** They make a gap count for more or less. They never change what was answered.

## 8. Testing

Claude ran these checks locally on this branch. They are not GitHub Actions CI, not an independent review, and not a deployment check:

- `npx tsc --noEmit -p tsconfig.typecheck.json`: clean.
- `npx vitest run`: 85 files, 2,089 tests passed. This includes the new `cost-iq-weighted.test.ts` (18 tests: the configured model, tiers and curves, the five ordering tests, cap, minimum weight, "Don't know", modifiers, CORE-19, CORE-17, the top improvements, weighted and equal report wording with the report checks, and the 8.0.0 archive pin).
- Updated tests: bank (ADP-20 scored, minimum weight, a floor for runs without "Don't know"), unknown (probes for CORE-19), release (2.2.0 draft), engine version (11.0.0), baseline contract, and goldens.
- `npm run check:repo`, `validate:costiq`, `test:costiq`, `test:reports` and `check:backend`: passed.
- Playwright `tests/e2e/cost-iq.spec.ts`: 37 passed, including the result page's coverage card.
