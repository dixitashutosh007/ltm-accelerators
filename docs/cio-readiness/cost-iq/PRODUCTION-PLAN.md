# Cost IQ: production plan (consultant-led, CIO-ready diagnostic)

**Date:** 30 Nov 2026. **Asked by:** the product owner: "suggest a phase-wise plan to make it a consulting-led, production-ready, CIO-presentable diagnostic accelerator. Ensure we move fast."

**Builds on:** `PRODUCT-GRADE-PLAN.md` (12 Nov 2026). Phase A and items B1 and B2 of that plan are done. This plan replaces its order for everything still open (B3 to B5, C, D, E and F) and adds the content and engine gaps found in the review of 30 Nov 2026.

**Target:** release `COSTIQ-2.0.0`, in the LTM AWS account, signed off by a practice lead, proven in two pilots. **About 10 weeks** if the people-dependent items in Phase 0 start this week.

## 1. Where we start (review of 30 Nov 2026)

| Area | State | Gap to close |
|---|---|---|
| Report builder | Strong: built on the server, traced figures, branded, client and consultant editions, two-page brief | Slides, charts on the brief, scenarios, business case |
| Question bank | 106 questions, 68 scored, good adaptive follow-ups | Missing CFO and 2026 topics (section 3); three dimensions rest on 2 questions |
| Engine | 16 dimensions, equal weights, simple means | Weighting not justified; industry and size change nothing; answers carry no evidence level |
| Value | Category share × 5–15% planning rate × spend band; 8 of 22 findings sized | Rate does not depend on severity; feasibility ("practical") half not fed; not calibrated |
| Benchmarks | One cross-industry spend-to-revenue figure | Industry, size, tower and unit-cost references |
| Consultant workflow | One respondent, self-reported | No workshop mode, no evidence capture, no multi-stakeholder input |
| Go-live | Personal development account (Mumbai), counsel not read, goldens not approved, no pilots, repository public, `main` not green | All of it |

## 2. How we move fast

- **Three tracks in parallel from week 1:** content (questions, findings, recommendations), engine and value, and outputs. Go-live gates run alongside from day 1, because they depend on people, not code.
- **People-dependent items start this week.** Counsel, the practice lead, the LTM account and pilot clients are the critical path, not the code.
- **One practice-lead workshop per phase**, not a review at the end. Claude drafts, the practice lead calibrates in a single two-hour session, the owner decides.
- **Ship behind a version flag.** Methodology 7.0 runs beside 6.7 until the pilots finish; saved assessments keep the release they were made under.
- **Same quality bar as before:** traced figures, claims registered, report checks, engine audit (missing answers never flatter), goldens updated with the diff explained, unit and browser tests.

## 3. Phases

### Phase 0: unblock (week 1)

| # | Item | Owner | Exit check |
|---|---|---|---|
| 0.1 | Make the repository private | Owner | GitHub reports `private: true` |
| 0.2 | Get `main` green: fix the Sovereign report handler test and the overdue claims (CLM-SOV); re-run and commit `audit:engines` (Cost IQ range is 28–71 now, 33–80 committed) | Claude | CI green on `main` |
| 0.3 | Coherence fix: the 100-day plan must lead with the steps that carry the sized value (today the sized finding can be absent from it) | Claude | Test: every sized finding is addressed in the first 100 days |
| 0.4 | Start the LTM AWS account move, with an EU-region option | Owner, LTM cloud team | Account and region agreed |
| 0.5 | Engage counsel: data notice, disclaimer, benchmark-dataset consent clause, pilot terms | Owner | Counsel booked |
| 0.6 | Name the practice lead and book three workshops (weeks 3, 5 and 8) | Owner | Named, dates in the diary |
| 0.7 | Recruit two pilot clients, in at least two regions; ask each for a vendor list, a tower split and a renewal register | Owner | Two pilots agreed in principle |

### Phase 1: content depth, question bank 7.0 (weeks 1 to 3)

**1a. New questions** (about 16, each with an option map, "Don't know" scored lowest, basis and source registered):

| Topic | Scored into | Why a CIO or CFO expects it |
|---|---|---|
| Run versus change share of spend | Investment Effectiveness, Strategic Agility | The first CIO metric |
| Capex versus opex mix and capitalisation policy | Spend Transparency | The CFO's first lens |
| Budget against actual and forecast accuracy | Cost Governance | Financial discipline |
| Vendor concentration (top 5 and top 10 share) | Vendor & Commercial | Leverage and risk |
| AI and copilot seats: share actively used | SaaS & Software | The largest new licence waste in 2026 |
| AI model and token cost: tracked and capped | Cloud Economics | Consumption cost with no ceiling |
| Licence audit exposure (Oracle, SAP indirect access, Microsoft true-up) | SaaS & Software | Unbudgeted cost risk |
| Telecom and mobile expense management | Infrastructure | Classic quick win |
| Security tool overlap | Vendor & Commercial | Tool sprawl |
| Mainframe cost and MIPS trend (gated on footprint) | Infrastructure | Large fixed cost where present |
| Third-party maintenance for out-of-support hardware and software | Infrastructure | Quick win |
| Data platform consumption (consumption-priced warehouses and lakehouses) | Architecture & Technology | Fast-growing line |
| Spans and layers in the technology organisation | Workforce | Organisation design lever |
| Location strategy (scored, not only context) | Workforce | Sourcing lever |
| Data-centre energy cost and sustainability reporting | Infrastructure | Rising cost and board interest |
| Business Satisfaction and Business Alignment: one more question each | Value dimensions | No dimension rests on 2 questions |

**1b. Findings and recommendations.** Add a finding for each new topic where the answer warrants one (about 22 to 30 findings). Split the 10 recommendations into about 20, so no two unrelated findings share a generic step. Each recommendation gets a delivery-library entry.

**1c. Feasibility questions** (consultant-only, asked per raised finding: contract lock-in, regulatory constraint, change capacity). These feed the engine's existing "practical" opportunity model, which nothing feeds today.

**Exit:** bank 7.0 merged behind the version flag; every dimension has at least 3 scored questions; no dead non-context question in the audit; practice-lead workshop 1 (week 3) has reviewed the wording and option maps.

### Phase 2: engine and value 7.0 (weeks 2 to 5)

| # | Item | Exit check |
|---|---|---|
| 2.1 | **Weighting.** Recommended: weight cost dimensions by the client's tower split where given (Phase 3.1), equal weights otherwise, and say which was used. Value dimensions stay equal. | Owner decision recorded; audit; goldens diff explained |
| 2.2 | **Severity-scaled value.** The planning rate moves within its range by how weak the answers behind the finding are (weak end for "partly", strong end for "not at all"). | Monotonic test: worse answers never give a smaller range |
| 2.3 | **Evidence level per answer.** The consultant marks each answer as stated, evidenced or validated. Confidence in each range and in the headline follows the evidence, not only completeness. | Traced; shown in both editions |
| 2.4 | **Practical figure.** With feasibility answered, each range shows economic and practical values; the headline uses practical. | Practical ≤ economic, tested |
| 2.5 | **Industry and size routing.** Industry and size select the published reference shown (Phase 3) and adjust which follow-up questions appear (for example the regulated-industry follow-ups). | Industry and size no longer dead in the audit |
| 2.6 | **Narrower ranges.** When the consultant gives an exact spend figure or a tower split, ranges use it, not the band edges. | Tests per band and currency |

**Exit:** goldens regenerated and approved at practice-lead workshop 2 (week 5), with the planning rates calibrated in the same session.

### Phase 3: baseline and benchmarks (weeks 3 to 6)

| # | Item | Exit check |
|---|---|---|
| 3.1 | **Tower split.** Optional split of spend across TBM-aligned towers, as percentages, with "Don't know" per tower. Replaces the assumed category shares when given. | Mapping documented; feeds 2.1 and the value ranges |
| 3.2 | **Unit measures.** Employees, technology users, servers, applications (ranges allowed). Gives spend per employee and per user. | Traced; covered by the plausibility checks |
| 3.3 | **Published references by industry.** Only free, citable sources with year, sample and region, registered as claims. Where no verified industry split exists, the report says so. | Claims registered; banned-phrase check; no invented peers |
| 3.4 | **Light evidence upload.** One XLSX template the consultant fills with the client: top 20 vendors with annual spend and renewal date, plus the tower split. Gives vendor concentration, spend renewing in 12 months and the realisable base for licence and vendor levers. Full ledger mapping waits for the pilot extracts (Phase 6). | Totals reconcile with the upload; deleted with the assessment |
| 3.5 | **LTM benchmark dataset: design only.** Consent clause (counsel), k-anonymity threshold of 10 per cell, enforced in code before the first contribution. | Consent text approved |

### Phase 4: consultant-led workflow and CIO outputs (weeks 4 to 7)

| # | Item | Exit check |
|---|---|---|
| 4.1 | **Workshop mode.** The consultant runs the assessment live with the client: section notes, evidence level, "challenge this" prompts from the plausibility checks, and a parking lot of open evidence. | Browser test of a full workshop run |
| 4.2 | **Several stakeholders.** Send short sections to the CFO, the head of infrastructure, the head of applications and procurement; the consultant reconciles differing answers before scoring. | Disagreements shown to the consultant; one answer scored |
| 4.3 | **Answer-first results screen.** The value range and the three moves lead; scores and the radar move below. | Browser test on the order |
| 4.4 | **Charts on the brief:** opportunity waterfall, value-against-ease matrix, spend against the reference, dimension heat map. | Drawn only from traced figures |
| 4.5 | **Slide export (PPTX)** in an LTM master: the answer, baseline and benchmark, opportunities, priorities, first 100 days, roadmap, the asks. About 10 slides. | Opens in PowerPoint and Keynote; figures match the PDF |
| 4.6 | **Scenario panel.** A target reduction (for example 10%), with the protected capabilities excluded; shows which levers reach it and with what confidence. | Never shown as a commitment |
| 4.7 | **Business case per lever.** One-off cost from the delivery library's effort × rate, run-rate saving, payback month, three-year net. | Traced; tests |
| 4.8 | **Method paper, consultant playbook, demo client, 20-minute walkthrough.** | Practice lead has read the method paper |

### Phase 5: pilots and go-live (weeks 6 to 10)

| # | Item | Owner | Exit check |
|---|---|---|---|
| 5.1 | Deploy to the LTM AWS account; verify data deletion at 24 months, IAM, the asynchronous narrative and the API time limit in the real account | Owner, Claude | Checklist signed |
| 5.2 | Security: independent penetration test; roles check; procurement pack | Owner | No High open |
| 5.3 | Counsel sign-off on the notice, disclaimer, pilot terms and consent clause | Counsel | Written sign-off |
| 5.4 | Pilot 1 (week 6) and pilot 2 (week 8): timed workshop, CIO readout with the brief and slides, client feedback | Owner, consultants | Feedback recorded |
| 5.5 | Recalibrate the planning rates and wording against what the pilots found; practice-lead workshop 3 (week 8) | Practice lead | Rates and goldens approved in writing |
| 5.6 | AI narrative: run the live eval in the LTM account; switch on per engagement only if it passes | Owner | Eval passes |
| 5.7 | Release `COSTIQ-2.0.0`, with every scorecard area Pass or an accepted Partial in writing | Owner | Release decision recorded |

### Phase 6: scale (after go-live)

- Full ledger and payables upload with mapping to towers, built on the pilot extracts.
- First contributions to the LTM benchmark dataset; peer medians shown once a cell reaches 10 contributors.
- Re-assessment comparison and a planned-against-realised savings tracker.
- One integrated CIO view across Cost IQ, FinOps IQ, Sovereign IQ and Resilience IQ.

## 4. Timeline

```
Week        1   2   3   4   5   6   7   8   9  10
Phase 0     ████
Phase 1     ████████████
Phase 2         ████████████████
Phase 3             ████████████████
Phase 4                 ████████████████
Phase 5                         ████████████████████
Workshops           ▲(1)    ▲(2)        ▲(3)
Pilots                          ▲(1)    ▲(2)
```

**The critical path is people:** the practice lead, counsel, the LTM account and pilot clients. Code is not the constraint. If any of them slips, Phases 1 to 4 still ship behind the version flag; only the release waits.

## 5. Decisions for the owner (this week)

1. **Weighting (2.1):** tower-split weighting with equal weights as the fallback (recommended), or equal weights kept and justified in writing?
2. **Multi-stakeholder input (4.2):** in 2.0, or after the pilots? Recommended: in 2.0, because it is what makes the tool consultant-led rather than a survey.
3. **Light upload (3.4) before the pilots:** recommended yes, because the pilots then produce real vendor and renewal data.
4. **Hosting:** Mumbai only, or an EU-region option from day 1? Recommended: EU option, because the data notice currently tells EU and UK clients their data goes to India.
5. **Practice lead and pilot clients:** names and dates.

### Decided (30 Nov 2026)

The owner: "go with your recommendations", and "keep repo public for today".

| # | Decision |
|---|---|
| 1 | Weighting: cost dimensions weighted by the client's tower split where given; equal weights otherwise; the report says which was used. Value dimensions stay equal. |
| 2 | Several stakeholders answering is in 2.0. |
| 3 | The light vendor and renewal upload (3.4) is built before the pilots. |
| 4 | An EU-region hosting option from day 1 of the LTM account move. |
| 5 | Practice lead: **Ashutosh Dixit** (owner, 30 Nov 2026), who is also the product owner, so calibration and approval sit with one person. To keep a second view: workshops run as written reviews of the packs (`BANK-7.0-REVIEW.md` first), each pilot client's feedback is recorded against the ranges, and the method paper (4.8) is read by one other LTM practitioner before external use. Workshop dates and the two pilot clients: not yet known. |
| 6 | LTM AWS account: the move is expected soon (owner, 30 Nov 2026); 5.1 starts when it is available. |
| 0.1 | The repository stays public for now (owner, 30 Nov 2026). Making it private remains a go-live gate (5.2). |

## 6. What Claude can start now

Phase 0 items 0.2 and 0.3, and the Phase 1 question drafts, which need no decision.

## 7. Progress

| Date | Item | Result |
|---|---|---|
| 30 Nov 2026 | 0.2 `main` green | Three Sovereign IQ claims past their 20 Nov review date (CLM-SOV-096, -097, -161) failed the claims check and made the Sovereign IQ report service refuse client editions (R4). Reviewed from a web search (primary pages not reachable from the review environment; 096 lowered from V to S); the sovereignty-compliance-lead should confirm. Engine audit re-run: Cost IQ missing-answer worst profile now +0. Full suite: 1,405 tests pass. |
| 30 Nov 2026 | 0.3 first 100 days | The first-100-days steps now start with those that address the sized moves, largest first, then follow roadmap order (`report.ts`, `first100Packages`). `cost-iq-first100.test.ts` checks 200 random clients and fails on the old ordering. |
| 30 Nov 2026 | 1a bank 7.0 | 17 questions (ADP-68 to ADP-84) and 13 findings (F-023 to F-035) added; `MAINFRAME` on CORE-01; methodology `7.0.0`, release `COSTIQ-2.0.0-DRAFT`. Six questions are asked of every client (run and change, capital and operating, forecast, supplier concentration, business satisfaction, investment ranking); the deep dives follow their focus area, and support, mainframe and energy follow the footprint. Six planning rates proposed (F-029 to F-034). Executive run 56 to 71 questions (was 49 to 63, not the 33 to 46 earlier documents gave); the bank test's cap is raised from 66 to 72. Goldens regenerated: recorded answers unchanged, new questions answered from the evaluation set, findings only added; status stays proposed. Audit: no new dead question, missing answers +0. 1,405 unit tests and 24 Cost IQ browser tests pass. Review pack: `BANK-7.0-REVIEW.md`. |
| 30 Nov 2026 | Owner input | Practice lead: Ashutosh Dixit (also product owner; see decision 5). Workshop dates and pilot clients not yet known. LTM AWS account move expected soon. |
| 30 Nov 2026 | 1b recommendations | 20 recommendations (R-011 to R-020 added), each with a delivery package (library draft 0.3); 12 findings moved to their own step. Goldens: only recommendation lists change. 1,405 unit tests and 24 Cost IQ browser tests pass. |
| 30 Nov 2026 | 2 engine and value 7.0 | Built: 2.1 weighting by the client's split of spend (bounded 0.5 to 2; cross-cutting and value dimensions stay at 1; equal without a valid split), 2.2 severity-placed rates (lower or upper half of the planning rate; Don't know sizes at the middle), 2.3 evidence level per answer (stated, document seen, checked against data) setting each finding's confidence, 2.4 practical value from a feasibility rating per finding (×1, ×0.75, ×0.5, ×0) recorded after scoring with the measured figures, 2.6 exact spend and the client's split replacing the band and the typical split. Rules in `consultant-inputs.json`; inputs stored as flat keys in the saved answers (no data-model change). New assumptions A-15 to A-17. Consultant-only controls on the page; a user outside the Consultant group sees none. Assessments saved before Phase 2 still report, with the whole planning rate. Without consultant inputs nothing changes: goldens and audit unchanged. 1,421 unit tests and 26 Cost IQ browser tests pass, including accessibility of the new controls. **2.5 (industry and size routing) moves to Phase 3** with the published references it selects: an industry should change the reference shown, not a maturity score. |
| 30 Nov 2026 | Value-model fixes VM1 to VM4 (independent review) | VM1: one evidence gate (`evidence-gate.cjs`) for engine, sizing and report; only named evidence items recorded per finding open it; answer markers set confidence only; the answer-key phrase route is closed and "evidence-validated" is now "evidence-supplied"; the report shows hypotheses and an evidence-supported total apart (A-18). VM2: F-033 is sized only for the share Cost IQ owns, from where the consultant records the spend is billed; with a quantified FinOps IQ result and no record it is left out of totals. VM3: F-011 is sized against external services only when managed-service or outsourcing answers raised it; otherwise an unquantified hypothesis. VM4: the practical total covers rated findings only and is marked provisional until all are rated. No rate, factor or threshold changed; goldens unchanged. Practice-lead decisions listed in the implementation report. |
| 30 Nov 2026 | Review corrections C1 to C3 | C1: F-033 is sized only on the consultant-recorded annual spend on consumption-priced data platforms (`BASE:DATA_PLATFORM_SPEND`, reporting currency), times the share Cost IQ owns; no amount, a non-positive or non-numeric amount, an amount above the in-scope spend or no spend band in the reporting currency gives no range; the general data category is never used in its place (A-19). Totals are summed in money. C2: a finding enters the practical estimate only with its named evidence supplied and a feasibility rating; coverage reports counted, evidence supplied, rated and both. C3: indicative estimate, evidence supplied, evidence verified, measured opportunity and practical estimate are used consistently in the report, the brief and the page; only the software-licence lever outside SaaS and the FinOps IQ cloud line replace an indicative range. No rate, factor, weight or threshold changed; goldens unchanged. |
| 30 Nov 2026 | Review corrections C4 and C5 | C4: F-033's upper share of spend now divides by the greater of the band's floor and the full recorded amount (before ownership), so it can no longer exceed the rate; ownership stays in the numerator; an amount below the floor of an open-ended band is not sized; money unchanged. C5: a finding shows a practical value only with its named evidence supplied and a rating, the same rule as the total; otherwise the report says what is missing. |
| 30 Nov 2026 | C4 follow-up: open-ended bands | The recorded data-platform spend is a component of total spend, so an amount below an open band's floor is sized, not rejected (`base-below-open-band` removed). Smallest plausible spend is max(floor, recorded amount) for any band; a closed band's largest is its top; an open band has no finite largest, so its lowest share is 0% and its base share the conservative 0. Ownership stays in the numerator; money unchanged; the closed-band rejection above the top stays. |
| 1 Dec 2026 | Phase 2 increment 1: release integrity and reproducibility (D1 to D5) | D1: the server stamps the release and methodology from the configuration it loads (`release.cjs`, which also checks the manifest against the loaded bank, calibration and gates); version fields from the browser are ignored. D2: completion stores calculation revision 1 on the record (`calculationsJson`, `calculation.ts`): component versions, sizing parameters, per-finding evidence gate and feasibility, gated opportunities, the indicative result with ownership and practical coverage, the non-cloud result, the FinOps IQ summary, input digests and a content digest. Evidence, feasibility and FinOps IQ changes after completion append revisions; none is rewritten. Reports are built only from a verified calculation (`?revision=N` for an earlier one); a missing or invalid one is refused, never recomputed. An assessment completed before this has no report until a consultant records a calculation, marked retrospective. D3: the cover shows the calculation's versions (client: methodology; consultant: methodology, release, engine, sizing library, calculation revision). D4: every Cost IQ service refuses a draft release except in a development environment or for the server-side pilot allow-list (`LTM_COST_IQ_RELEASE_ENVIRONMENT`, `LTM_COST_IQ_DRAFT_RELEASE_USERS`); an invalid release refuses everyone. D5: sizing library 1.2.0 and consultant inputs 1.1.0 version the Phase 1 content (no rate, share or threshold changed); `component-versions.lock.json` and `scripts/update-cost-iq-version-lock.cjs` stop any versioned component or the calculation code (`ENGINE_VERSION` 10.2.0) changing without a version bump. |
| 1 Dec 2026 | Increment 1 follow-up (independent review) | Report dependencies sorted into (A) values a reader acts on and (B) presentation. A is now recorded with each calculation (`report` in the revision): scope counts (questions asked and answered, focus areas available), the published spend reference and the benchmark range worked from it, the answers flagged to confirm, and the delivery packages (durations, effort, dependencies, offerings) for the assessment's own recommendations. The report reads these instead of the live libraries or the current scope logic, and the consultant edition names the delivery library and references versions. B stays live: layout, notices, question and option wording (pinned by the methodology version and lock), FinOps capability names, the not-sized reasons. Revisions written before the follow-up stay readable and say that these values come from the current libraries. Version lock: `report.ts`, `plausibility.ts` and the shared figure formatting (`report/model.ts`) are now in the engine component (engine 10.3.0, bumped because the calculation and report code changed), and `delivery-library.json` (0.3-draft) and `published-references.json` (1.0.0) are versioned components (their content and versions unchanged). History validation: revisions numbered 1, 2, 3 with no gap, revision 1 following nothing (completion or retrospective), each later one a revision following the one before, one assessment throughout, envelope current revision and count matching; anything else fails closed for reports and for further changes. Storage only: unchanged parameter, delivery and reference blocks are kept once per history, so ten revisions fit comfortably; each revision is still expanded and checked against its own digest. |
| 1 Dec 2026 | Increment 1 final corrections | Reading a history now verifies every revision against its own SHA-256 and every shared block against the hash that names it; one altered, missing or re-keyed block or revision invalidates the whole history for reports, the revision summary and any further change. The R-003 package resolved beside a quantified FinOps IQ result (offering, scope, outcome, risks, workstreams, playbook, statement of work) is stored with the calculation (`report.delivery.resolved`, empty otherwise) and historical reports and backlogs use it as stored. The consultant edition names the calculation engine stored with the calculation and the report renderer running now (engine 10.4.0, bumped for these code changes). Known limitation: wording and presentation that is not stored (layout, notices, question and option text, labels) follows the current renderer; only the values listed in the two rows above are fixed with the calculation. |

### Deploying Phase 2 increment 1

1. Set `LTM_COST_IQ_DRAFT_RELEASE_USERS` (comma-separated addresses) in the Amplify console before this branch is deployed. Without it, the draft release `COSTIQ-2.0.0-DRAFT` refuses every user, administrators included. Leave `LTM_COST_IQ_RELEASE_ENVIRONMENT` unset (production) on any deployment clients can reach. Set it to `development` only on a sandbox.
2. The schema adds one optional field, `CostIqAssessment.calculationsJson`. No data migration is needed.
3. Assessments completed before this change have no calculation. Their report is refused until a consultant uses "Record its calculation now" on the result screen, or the `record_calculation` action. That calculation is made under the release in force at the time and is marked as recorded after completion.
4. After bumping a versioned component, run `node scripts/update-cost-iq-version-lock.cjs`.

