# Cost IQ methodology 9.4.0: change record

**Date:** 22 Dec 2026
**Release:** `COSTIQ-2.6.0-PREVIEW`, status `APPROVED` (product owner, 22 Dec 2026).
**Previous release:** `COSTIQ-2.5.0-PREVIEW`, methodology 9.3.0, approved by the product owner on 21 Dec 2026.
**Source:** the modular design (`MODULAR-DESIGN.md`). On 22 Dec 2026 the product owner chose "Meridians Option B" (profiles with their own area weights) over profiles made from Gravitas's modifiers (which moved no headline by more than 1 point) and parking them, then approved the drafted proposal (`meridians-proposal.md`, "Approve Meridians").

## 1. Release status

**Approved by the product owner on 22 Dec 2026** ("Approve release 2.6.0"): status `APPROVED`, Sales Preview, consultant-led use, as for 2.0.0 to 2.5.0. The manifest records the approver as "Product owner"; no individual is named. No practice-lead validation is recorded, and the owner accepted that risk (`RELEASE-DECISION.md`). The approved 9.4.0 bank was archived by the build (`archive/master-9.4.0.json`, sha256 pinned in `cost-iq-bank-archive.test.ts`). As a governed change it needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request.

The registry entries record the owner's approval of the Meridians' *design* (22 Dec 2026). That is separate from the release decision.

## 2. Versions

| Component | 2.5.0 release | 2.6.0 release |
|---|---|---|
| Methodology (bank) | 9.3.0 | **9.4.0** |
| Engine | 11.3.0 | **11.4.0** (Meridian weights in the headlines) |
| Finding calibration | 7.4.0 | 7.4.0 |
| Opportunity gates | 7.1.0 | 7.1.0 |
| Consultant inputs | 1.2.0 | 1.2.0 |

## 3. What changed

`settings.scoring.meridians` in the bank registers four enterprise profiles, as approved: **Meridian Regulated**, **Meridian Public Sector**, **Meridian Outsourced** and **Meridian Cloud-native**. Their weights, rationale and rules are in `meridians-proposal.md`.

- A Meridian is chosen, never inferred from the answers. It multiplies each dimension's headline weight by its own (1 where it names none).
- With a valid spend split, the Meridian weight multiplies the spend weight, and the combined weight is held within 0.5 to 2, the bounds of decision 1 (30 Nov 2026).
- Dimension scores, findings and recommendations do not change.
- It is allowed with Gravitas and Amplitude, and refused with Fulcrum, whose weights come from the spend split. An unregistered Meridian is refused, never ignored.
- The result records it: `scoring.meridian: { id, name }` and `weighting.meridian`.
- The adapter applies it (`evaluateWithMethod(input, method, meridian)`, engine only). The services' entry point `evaluateCostIq` chooses no Meridian and refuses engine options, so every stored result is unchanged.

## 4. Effect on the reference clients

As in the approved proposal, and pinned by `cost-iq-scoring-methods.test.ts`. No headline moves by more than 4 points (for example, the outsourced client from 48 / 63 under Gravitas to 51 / 65 under Meridian Public Sector).

## 5. Not in this change

- **Choosing a method or a Meridian on the page or through the API**, and their report wording ("Scored with Gravitas, Meridian Regulated").
- **The name check.** Before "Meridian" appears in client reports, someone checks it does not clash with an existing LTM or market product name. Name check done on 23 Dec 2026 (`profile-name-check.md`): "Meridian" is in use elsewhere, Infosys Meridian among others, so the product owner decided that clients see these as "Enterprise profile" permanently. "Meridian" stays an internal registry name only.

## 6. Testing

**Claude-run, local, on this branch:**
- typecheck clean;
- unit suites (2,146 tests across engine-core and the Amplify functions) passing, including 4 new Meridian tests;
- `check:repo`, `validate:costiq`, `test:costiq`, `test:reports`, `check:backend` and `check:costiq-report-links` passing;
- the bank build reports that the runtime bank matches its sources and the archive is up to date.

GitHub Actions CI runs on the pull request. There is no deployment or production check until the owner approves and merges.
