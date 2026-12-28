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
| Reports | `report.ts` | Yes. The questions each section depends on are listed in `report-links.json` and checked (step 2) |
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
- **`scoring.json`**: each question's scoring (method, dimensions, tier, answer values, curve), keyed by question ID, and, from 9.1.0, the registry of named scoring methods (`settings.methods`; see section 5).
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

## 4. Step 2: reports that keep up with question edits (done)

`packages/engine-core/src/accelerators/cost-iq/report-links.json` lists every file outside the bank that depends on a particular question: the report sections, the CIO context, the indicative ranges, the plausibility and spend checks, the input contract, the consultant inputs, the published references and the page. Each entry names the questions, and where it matters the options, that the section relies on.

`npm run check:costiq-report-links` (and the bank build, before it writes anything) fails when:
- a linked question is missing or retired, or a linked option is gone, naming the file and the section;
- a file names a question ID that `report-links.json` does not list for it, so a new dependency cannot be added quietly;
- `report-links.json` lists a question the file no longer names, so the list cannot go stale.

The test `cost-iq-report-links.test.ts` also renders all seven reference clients in both editions and runs the report checks, so a question edit that makes a report fail is caught before merge.

**Found while building it: three files still depend on retired questions.** They are listed under `retired` in `report-links.json` with the reason, and printed by the check. Each one serves earlier assessments, so none is removed:
- **ADP-35** is still one of the sizing triggers for finding F-011 in `indicative-ranges.json`. This is deliberate (8.0.0 change record, deviation 4): recalculated earlier assessments, which answered ADP-35, keep their sizing. New assessments size F-011 through ADP-14, which ADP-35 duplicated, or ADP-36.
- **ADP-50** feeds a waste-slider check in `plausibility.ts`. New assessments never answer it; an earlier assessment that did still gets the check when its report is rendered again.
- **ADP-44** is named only in rationale text in `indicative-ranges.json`. No effect on results.

## 5. Step 3: named scoring methods (methodology 9.1.0)

`settings` in `scoring.json` is a registry:
- `method` names the method of record, `gravitas`;
- `methods` holds each method by ID: its name, role, approval, the engine model it uses (`weighted` or `equal`) and its parameters (tier weights, critical-gap cap, minimum weight, modifier bounds, modifiers).

Gravitas is the 9.0.0 weighting, unchanged. Every reference client scores exactly as under 9.0.0, which the test `cost-iq-scoring-methods.test.ts` checks dimension by dimension.

The engine:
- scores with the method of record unless a run names another registered method (`options.scoringMethod`; not yet offered on the page or the API);
- refuses a method that is not registered, or one with an unknown model, rather than falling back to the default;
- records the method on the result (`scoring.method`), and the report and the page name it.

Results saved under 9.0.0 name no method and keep their wording; banks before 9.0.0 keep equal weights.

**Adding a method** (Amplitude, Fulcrum or a Meridian profile), once the product owner approves its design:
1. Add an entry under `methods` in `scoring.json` with its name, role, model and parameters.
2. Rebuild the bank, bump the methodology version, and refresh the version lock.
3. If it needs a calculation the engine cannot express yet (Fulcrum weights by spend), that calculation is an engine change, made once and then reused by any method that names it.
4. Offering a choice of method to consultants is a separate page and API change.

**Amplitude (methodology 9.2.0, release 2.4.0 approved 20 Dec 2026).** Registered on 20 Dec 2026 as a comparison method: Gravitas with the weighting removed (every question weight 1, no modifiers, no critical-gap cap, one answered question scores a dimension). It uses the existing weighted model, so it needed no engine change. It is not offered on the page or the API. See `methodology-9.2.0-change-record.md`.

**Fulcrum (methodology 9.3.0, release 2.5.0 approved 21 Dec 2026; engine 11.3.0).** Registered on 20 Dec 2026 as a comparison method: Gravitas with the spend weighting of the cost headline unbounded (Gravitas holds each dimension between half and twice an equal weight). It needs a valid spend split and refuses to score without one. The method's `headlineWeighting` sets the bounds, read by the adapter. It is not offered on the page or the API. See `methodology-9.3.0-change-record.md`.

**Meridians (methodology 9.4.0, release 2.6.0 approved 22 Dec 2026; engine 11.4.0).** Four enterprise profiles (Regulated, Public Sector, Outsourced, Cloud-native), approved by the product owner on 22 Dec 2026 (`meridians-proposal.md`). A consultant chooses one; it weights dimensions in the headlines on top of Gravitas or Amplitude, and is refused with Fulcrum. It is not offered on the page or the API. See `methodology-9.4.0-change-record.md`.

**Choosing the method and profile (methodology 9.5.0, release 2.7.0 approved 23 Dec 2026; engine 11.5.0).** Consultants choose the scoring method and an optional enterprise profile on the question screen for CORE-05. The choice is stored as consultant inputs in the answers, validated by the input contract, scored by the services, fixed at completion, and named in the result, the report and the page. Profiles are named neutrally ("Enterprise profile: Regulated") permanently: the name check of 23 Dec 2026 found "Meridian" in use elsewhere (`profile-name-check.md`), so it stays an internal registry name. See `methodology-9.5.0-change-record.md`.

**Wording release (methodology 9.6.0, release 2.8.0 approved 23 Dec 2026).** From the coverage review (`COVERAGE-REVIEW-9.5.md`): British spelling, "We do not know" on every scored question, a visibility gap as its own answer, clearer prompts, and the area screen naming the dimensions a selection leaves thin. No score changes. See `methodology-9.6.0-change-record.md`.

**Coverage release (methodology 9.7.0, release 2.9.0 approved 25 Dec 2026).** From `COVERAGE-PROPOSAL-9.7.0.md`: Platform & Data is a default area, every dimension has a critical question (full critical curve), two cloud questions are added (cost allocation and unexpected cost rises), four overlapping questions are retired and two no longer score. Scores change. See `methodology-9.7.0-change-record.md`.

**FinOps IQ alignment (methodology 9.8.0, release 2.10.0 approved 28 Dec 2026).** ADP-109 and ADP-110 use FinOps IQ's levels (THR-FIN-01, THR-FIN-06); answer IDs whose meaning changed are new, and a resumed draft drops an answer that is no longer an option, naming it. See `methodology-9.8.0-change-record.md`.

## 6. Step 4: every released bank archived automatically (done; engine 11.2.0)

- **What each assessment records.** It already recorded what it needs. Each stored calculation names the methodology version (questions, answers and scoring, which are one bank since step 1), the engine version (which covers the report code) and the other component versions (`versions` and `completion` on the calculation).
- **The archive.** `canon/config/archive/master-<version>.json` holds every released bank, byte for byte as released: 7.0.1, 8.0.0, 9.0.0 and 9.1.0. The generated `archive/index.cjs` lists them with their sha256, and the services load it.
- **Automatic.** The bank build (`build:costiq-bank`) archives a bank the first time it is built with `releaseStatus: "approved"`. A release needs no hand-made copy.
- **A released version cannot change.** If a source edit would alter a bank whose version is already archived, the build refuses and leaves `master-v6.6.json` unchanged; bump `masterVersion` and mark it draft instead. A draft is never archived. `--check` fails when the archive or its index is out of date.
- **Reports read their own version.** A report regenerated from a stored calculation reads the questions, answer labels, focus areas and recommendation titles of the exact released version it was completed under. Versions never archived keep the earlier rules: this build's bank from 8.0.0 on, and 7.0.1 before.
- **Protection.** The archive folder is governed (owner decision of 19 Dec 2026, "Govern the archive"): a pull request that adds, edits or deletes anything in it needs the owner's advisory and decision comments. It is classified by folder, so each new release's bank is covered with no change to the verifier. The test `cost-iq-bank-archive.test.ts` also pins each archived bank's sha256.

Edit types, now step 4 is in:

| Edit | What happens |
|---|---|
| Wording only | Reports pick it up; old reports keep the old wording. The owner may choose a lighter approval route |
| New question | Needs a tier and an area. It appears in the answers appendix automatically, and in a section only if one is linked to it |
| Retired question | New assessments stop asking it; old reports keep it |
| Option change | Needs a scoring and finding-rule review: a full methodology change |
