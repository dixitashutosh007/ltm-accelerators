# Cost IQ methodology 8.0.0: change record

**Date:** 18 Dec 2026
**Release:** `COSTIQ-2.1.0-PREVIEW`, status `DRAFT_PENDING_PRACTICE_LEAD`. The release decision is not recorded yet.
**Previous release:** `COSTIQ-2.0.0-PREVIEW`, methodology 7.0.1. The product owner approved it on 14 Dec 2026.
**Source:** the infrastructure gap analysis; an independent reviewer's seven gaps and the revisions they asked for; the 26-question draft (revision 2) the owner reviewed.

## 1. Release status: the owner decides

This change is a **draft release**. While the manifest says `DRAFT_PENDING_PRACTICE_LEAD`, production serves Cost IQ **only to pilot users** (`COST_IQ_DRAFT_RELEASE_USERS`), and the server refuses everyone else. Merging this PR as it stands would therefore take Cost IQ away from every consultant who is not a pilot user.

The PR must not merge until one of these happens:

- **The owner approves the release.** The owner records approvedBy, approvedOn and a note. These go into `RELEASE_MANIFEST.json` (status `APPROVED`), into the bank's `manifest.releaseStatus` (`approved`), and into the three release tests that name the draft. No approval identity or date is filled in here.
- **The owner keeps it as a pilot.** The owner names the pilot users and chooses deliberately to serve only them.

The governed-change evidence still applies as usual: the `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments, both posted by the owner.

## 2. Versions

| Component | 7.0.1 release | This draft |
|---|---|---|
| Methodology (question bank) | 7.0.1 | **8.0.0** |
| Finding calibration | 7.3.0 | **7.4.0** |
| Opportunity gates | 7.1.0 | 7.1.0 |
| Indicative library | 1.3.0 | 1.3.0 (unchanged, see 6.4) |
| Consultant inputs | 1.1.0 | **1.2.0** |
| Engine | 10.9.0 | **10.10.0** |
| Questions / dimensions / findings / recommendations | 123 / 16 / 35 / 20 | **143 / 18 / 40 / 20** |

## 3. What changes in the bank

### 3.1 Questions added (25)

Most questions are single-select with five options scored 100/80/60/40/20, and "Don't know" scores 20. ADP-93 is the exception: it is a range question that also allows "Don't know". An option meaning "not applicable" (no commercial database, no VDI, not applicable) is excluded from the score instead of scoring low. Every question has `questionDesignVersion: "8.0"`.

| ID | Section | Scores into |
|---|---|---|
| ADP-85 | Cloud & SaaS Economics | Cloud Economics: commitment coverage of steady usage |
| ADP-86 | Cloud & SaaS Economics | Cloud Economics: idle and oversized resources |
| ADP-87 | Storage & Database | Platform, Storage & Data Economics: storage tiering |
| ADP-88 | Storage & Database | Platform, Storage & Data Economics: backup copies and retention |
| ADP-89 | Storage & Database | Platform, Storage & Data Economics: commercial database licensing |
| ADP-90 | Non-Production | Platform, Storage & Data Economics: non-production sizing and scheduling |
| ADP-91 | Non-Production | Platform, Storage & Data Economics: non-production software licences |
| ADP-107 | Non-Production | Platform, Storage & Data Economics: data supplied to non-production |
| ADP-92 | Technical Debt | Strategic Agility: funding of debt reduction and automation |
| ADP-93 | Technical Debt | Strategic Agility: share of estate out of vendor support |
| ADP-94 | Security | Strategic Agility: known gaps left unfixed for budget reasons |
| ADP-95 | Contracts | Vendor & Commercial Economics: pricing metric checked at renewal |
| ADP-96 | Contracts | Vendor & Commercial Economics: annual price increases |
| ADP-97 | Contracts | Vendor & Commercial Economics: renewal and notice dates |
| ADP-98 | AI | Platform, Storage & Data Economics: AI inference cost control |
| ADP-99 | Workplace | Workplace, Network & Support Economics: virtual desktop cost per user |
| ADP-100 | Workplace | Workplace, Network & Support Economics: productivity licence tiers |
| ADP-101 | IT Tools | Operations Economics: IT management tool overlap |
| ADP-102 | Service Support | Workplace, Network & Support Economics: support cost per ticket and user |
| ADP-103 | Service Support | Workplace, Network & Support Economics: joiner, mover and leaver handling of accounts, devices and access |
| ADP-104 | Asset Lifecycle | Infrastructure Economics: hardware asset register |
| ADP-105 | Disaster Recovery | Infrastructure Economics: DR and HA matched to criticality |
| ADP-106 | Network | Workplace, Network & Support Economics: network design reviewed at renewal |
| CORE-47 | Spend & Financial Visibility (baseline) | Spend Transparency: showback to consuming teams |
| CORE-48 | Cost Governance & Investment (baseline) | Cost Governance: how claimed savings are confirmed |

### 3.2 Questions retired (5)

ADP-16, ADP-35, ADP-44, ADP-49 and ADP-50 leave the question list. They are listed in `settings.selection.retired` (since 8.0.0), and the M&A focus area is listed there too. The engine refuses an answer to a retired question with `retired_question`, and a retired area with `retired_area`. It never drops them silently or reports them as unknown. ADP-55 and ADP-57 were proposed for retirement but are **kept**, because they feed the CIO context and the report's CIO comparison.

### 3.3 Dimensions, findings and rules

- **Dimensions:** COST-11 *Platform, Storage & Data Economics* and COST-12 *Workplace, Network & Support Economics* are new. The definition of COST-05 (Infrastructure) is narrowed to match. ADP-26, ADP-64, ADP-65 and ADP-75 move to COST-12.
- **Findings:** five are new:
  - F-036 Deferred investment (Strategic Agility, high)
  - F-037 Non-production (COST-11, high)
  - F-038 Storage, backup and database (COST-11, medium)
  - F-039 End-user and support cost to serve (COST-12, medium)
  - F-040 IT tool overlap (Operations Economics, medium)

  F-020 (M&A) is set inactive and has a retirement note. F-029 moves to COST-12.
- **Rules:** TR-07, TR-25 and TR-29 are disabled because they relied on retired questions. TR-18's action text is updated.
- **Calibration 7.4.0:** the triggers for retired questions and F-020 are removed. New triggers fire on the two weakest options of the new questions, and keep each question's footprint gate.

### 3.4 Focus areas

| Area | Sections |
|---|---|
| Infrastructure (default) | Infrastructure & Operations, On-Prem, Data Center, Colocation, Disaster Recovery, VMware |
| **Platform & Data** (new, optional) | Storage & Database, Non-Production, Asset Lifecycle |
| Operations & Service Management | adds IT Tools |
| **Workplace & Support** (new, optional) | Workplace, Service Support |
| M&A | retired |

### 3.5 Who sees the new questions: `shownWith: "area"`

Until now, a question gated on the footprint (CORE-01) appeared whenever the footprint named its estate, whatever areas were chosen. Applied to the new questions, that rule would have lengthened the default run past the executive cap of 72 questions: the mixed estate reached 84. So the 15 new footprint-gated questions outside the baseline are marked `shownWith: "area"`. They still need the footprint, but they appear only when their focus area is in scope. The rule for existing questions does not change. The engine (`costiq-engine-v10.cjs`) and the page (`selectQuestions`) apply the same rule.

Questions asked, by profile (from the test profiles):

| Profile | 7.0.1 default | 8.0.0 default | 8.0.0, all areas |
|---|---|---|---|
| On-premises-heavy | 62 | 64 | 124 |
| Cloud-heavy | 58 | 61 | 122 |
| SaaS-heavy | 59 | 60 | 114 |
| Outsourced | 56 | 56 | 109 |
| Mixed | 71 | 72 | 134 |

The default run grows mainly by the two baseline questions, CORE-47 and CORE-48, and by ADP-105 under Infrastructure. Retired questions offset some of the growth.

### 3.6 Spend split and weighting (consultant inputs 1.2.0)

The spend split by CORE-05 category (`BASE:SHARE:*`) already weights the cost score by where the money is. This change only maps the new dimensions:
- COST-05 → INFRA
- COST-11 → INFRA and DATA
- COST-12 → END_USER and NETWORK

The page now shows the reviewer's classification hints under the share fields, adapted to the CORE-05 categories. Examples: mainframe hardware under infrastructure and its software under software licences; WAN and egress under network; Microsoft 365 under SaaS; AI services and GPUs under data platforms; managed service providers and integrators under external services.

## 4. Earlier assessments stay as they were scored

- **Archived bank.** `canon/config/archive/master-7.0.1.json` is a byte copy of the 7.0.1 bank (sha256 `f3b8ff64…690a5f`), and a test pins the hash.
- **Report wording.** `report.ts` `bankFor()` words a report from the bank that scored the stored result: the archive for a calculation whose completion methodology is 7.x or earlier, the current bank otherwise. It keys on the completion methodology. As a result, a revision calculated under 8.0.0 for an assessment scored under 7.0.0 (for example, new evidence) keeps the 7.0.1 wording.
- **Scope counts.** `evaluate.cjs` `bankForMethodology()` counts questions shown and answered against that same bank. This applies both in the stored calculation (`calculation.ts`) and in the report service's fallback (`cost-iq-report/handler.ts`).
- **Verified.** The historical-report test (`cost-iq-historical-reports.test.ts`) passes **unchanged from `main`**. Reports from the 10.7.0 fixtures match `main` exactly, apart from the renderer version line.
- **Drafts saved before 8.0.0.** On resume, the page removes answers to retired questions and the M&A area. It then tells the consultant what it removed, and saves the draft without them on the next save. Completed assessments are not touched.

## 5. Score impact: golden reference clients

`docs/cio-readiness/cost-iq/goldens.json` is regenerated with `scripts/update-cost-iq-goldens.ts`. The script now removes recorded answers to retired questions; every other recorded answer is kept. New questions take the evaluation set's answer. The Cost IQ headline now averages 12 cost dimensions instead of 10.

| Client | Cost IQ | Value IQ | Answers removed | Findings |
|---|---|---|---|---|
| On-premises-heavy | 59 → 58 | 70 → 70 | ADP-35 | unchanged |
| Cloud-heavy | 64 → 62 | 62 → 62 | none | unchanged |
| SaaS-heavy | 52 → 52 | 58 → 58 | ADP-16 | unchanged |
| Outsourced | 53 → 49 | 58 → 58 | ADP-16, ADP-35 | unchanged |
| Mixed | 57 → 58 | 63 → 63 | ADP-16, ADP-35 | + F-003 |
| Best possible | 100 → 100 | 100 → 100 | ADP-16, ADP-35 | none, as before |
| Worst possible | 14 → 14 | 19 → 19 | ADP-16, ADP-35 | unchanged |

Recommendations are unchanged for every client. The goldens file stays `proposed`.

## 6. Deviations from the reviewed draft

1. **CORE-46 (spend split by tower) is dropped.** The CORE-05 spend split already captures it and already weights the score. Its classification hints were moved onto the share fields.
2. **ADP-55 and ADP-57 are kept** (see 3.2).
3. **ADP-90's optional figure** (non-production share of spend) is deferred. It would need a new consultant input and sizing rule, which is out of scope for this change.
4. **ADP-35 stays in the F-011 sizing triggers** (`indicative-ranges.json` unchanged). This keeps recalculations of earlier assessments sized as before.
5. **Asset Lifecycle is in "Platform & Data", not Infrastructure.** This keeps the default run within the cap.
6. **Release is a draft** (see section 1).

## 7. Testing

**Claude-run, local, on this branch:**
- typecheck clean;
- full unit suite (2,071 tests) passing;
- `check:repo`, `validate:costiq`, `test:costiq`, `test:reports` and `check:backend` passing;
- Playwright `tests/e2e/cost-iq.spec.ts`: 37 passing.

A new test file, `cost-iq-methodology-8.test.ts`, covers:
- the archive hash;
- the choice of bank;
- the scope counts;
- the retired codes;
- the byte-identical browser contract;
- area-only display;
- the scoring direction of the new questions.

**Not yet done:**
- GitHub Actions CI;
- independent review;
- Amplify deployment;
- a production smoke test;
- an end-to-end test of the resume clean-up for a pre-8.0.0 draft (the page code has no automated test yet and was not exercised in a browser).
