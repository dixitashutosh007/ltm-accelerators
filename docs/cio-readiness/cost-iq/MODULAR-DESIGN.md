# Cost IQ modular design

**Date:** 18 Dec 2026
**Decided by:** the product owner. The decisions were: keep authentication, UI, questions, answers and weightage, engine, reports and AI recommendations separate, so each can be worked on alone; support more than one way of scoring; and use the Latin names below ("Latin set, start step 1").
**Status:** step 1 is done (this change). Steps 2 to 4 are planned and not built.

## 1. The components

| Component | Where it lives | Separate today? |
|---|---|---|
| Authentication | Cognito; the access guard in `amplify/functions` | Yes |
| UI | `Accelerators/cost-iq-v10.html` | Yes. It still holds the method text and the market-context data |
| Questions and answers | `canon/config/source/questions.json` | **Yes, from step 1** |
| Weightage (scoring) | `canon/config/source/scoring.json` | **Yes, from step 1** |
| Framework: dimensions, findings, recommendations, settings | `canon/config/source/framework.json`, with finding rules in the calibration file | **Yes, from step 1** |
| Engine | `canon/costiq-engine-v10.cjs`, `evaluate.cjs` | Yes |
| Reports | `report.ts` | Yes, but some sections depend on particular questions (step 2) |
| AI recommendations | the narrative service (switched off) | Yes |

The stable question and option IDs are the contract between the components. A change to an ID touches every component that uses it.

## 2. Scoring methods: the names

One method scores each release; the methodology chooses it, not the consultant or the client. Profiles for different kinds of enterprise adjust it. Other views, if built, are shown beside the headline score and never replace it. Findings, sizing and recommendations are the same whichever view is shown.

| Role | Name | What it does |
|---|---|---|
| Method of record | **Gravitas** | The weighted model of methodology 9.0.0: each answer counts by how much it matters (critical ×3, important ×2, supporting ×1), with control curves, the critical-gap cap and a minimum weight |
| Breadth view | **Amplitude** | Equal weights: how widely good practice reaches |
| Value-at-stake view | **Fulcrum** | Weighted by spend: where effort moves the most money |
| Enterprise profiles | **Meridians**, e.g. Meridian Regulated, Meridian Public Sector, Meridian Outsourced, Meridian Cloud-native | Sets of weight and modifier adjustments, fixed at the start of an assessment and recorded with its result |

A report would read: *"Scored by Gravitas, Meridian Regulated, methodology 9.0.0."* The names are not yet in the bank, the engine or the reports: adding them is a methodology change (step 3). Before they appear in client reports, someone should check they do not clash with existing LTM or market product names.

## 3. Step 1: editing questions and weightage separately (done)

The bank is edited as three source files in `packages/engine-core/src/accelerators/cost-iq/canon/config/source/`:

- **`questions.json`**: wording, options, help, areas, when each question is shown, and links to findings. Each question keeps `"scoring": "see scoring.json"` where its scoring goes.
- **`scoring.json`**: each question's scoring (method, dimensions, tier, answer values, curve), keyed by question ID, and the scoring model (`settings`: tier weights, cap, minimum weight, modifiers).
- **`framework.json`**: the manifest (including `masterVersion`), dimensions, rules, findings, recommendations, other settings, the audit record and the top-level field order.

`scripts/build-cost-iq-bank.cjs` (`npm run build:costiq-bank`) combines them into the runtime bank, `canon/config/master-v6.6.json`. That file is still the one the engine, services, reports, governance and the version lock read, so nothing downstream changed. Step 1 changed no score, no wording and no byte of the runtime bank.

**To edit:**

1. Change `questions.json` (wording), `scoring.json` (weightage) or `framework.json`.
2. Run `npm run build:costiq-bank`. It refuses sources that do not fit together. Examples: a question without scoring, scoring for a question that does not exist, scoring left in `questions.json`, or a duplicate ID.
3. Bump `manifest.masterVersion` in `framework.json`, rebuild, and run `node scripts/update-cost-iq-version-lock.cjs`.
4. Regenerate the reference results if scores move (`npx tsx scripts/update-cost-iq-goldens.ts`).
5. Open a pull request. The runtime bank is a governed file, so the change needs the owner's advisory and decision comments.

`cost-iq-bank-sources.test.ts` fails in CI if the runtime bank and its sources ever differ, so an edit to a source file cannot take effect without going through the governed rebuild.

The first rebuild after a real edit rewrites the whole runtime bank in Node's number format (`100.0` becomes `100`). That is a formatting change, not a content change; the pull request should say so.

## 4. Next steps (planned)

**Step 2: reports that keep up with question edits.**
- A report-links file names the questions each report section depends on (for example, the spend section depends on CORE-04 and CORE-05).
- Validation fails before merge when an edit removes or changes a question a section depends on.
- Every question edit re-renders the reference reports and runs the report checks.

**Step 3: named scoring methods.**
- Gravitas becomes the named method in `scoring.json`.
- The engine reads methods from a registry, so Amplitude, Fulcrum and the Meridians are scoring files, not engine changes.
- The result records the method and profile, and the report names them.

**Step 4: every released bank archived automatically.**
- Each assessment records the versions of its questions, scoring, engine and report.
- An old assessment renders with its own wording without a hand-built archive. Today 7.0.1 and 8.0.0 are archived by hand.

Edit types, once step 2 is in:

| Edit | What happens |
|---|---|
| Wording only | Reports pick it up; old reports keep the old wording. The owner may choose a lighter approval route |
| New question | Needs a tier and an area. It appears in the answers appendix automatically, and in a section only if one is linked to it |
| Retired question | New assessments stop asking it; old reports keep it |
| Option change | Needs a scoring and finding-rule review: a full methodology change |
