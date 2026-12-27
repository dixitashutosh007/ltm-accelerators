# Well-Architected IQ W4: report, design

**Date:** 22 Dec 2026. **Status:** decisions H1–H12 accepted by the owner with the recommended defaults ("Accept all defaults", 22 Dec 2026). W4a built (section 12); W4b built (section 13); W4c review done 23 Dec 2026 ([W4C-REVIEW.md](W4C-REVIEW.md)); decisions J1–J13 accepted and the fixes built the same day (W4C-REVIEW section 5); re-check done ([W4C-RECHECK.md](W4C-RECHECK.md)); decisions M1–M5 accepted and built as W4c-4 the same day; W4d built 23 Dec 2026 (section 14), which lifts the J8 gate; W4d review done and decisions P1–P12 accepted and built as W4d-2 the same day (section 15). Delivery library 1.2.0 released by the owner on 23 Dec 2026. Client editions stay closed by the J9 gate, with an internal-pilot override, until counsel approves the notices.
**Plan:** [PROPOSAL.md](PROPOSAL.md), section 8 (output) and phase W4. **Builds on:** engine 0.4.0 and catalogue 0.5.1 ([W2-DESIGN.md](W2-DESIGN.md)), collector rules 0.5.0 ([W3-DESIGN.md](W3-DESIGN.md)).

W4 turns a scored assessment into what the client receives:
- a PDF report, with a client and a consultant edition;
- a backlog as CSV, one row per action per cloud;
- a roadmap;
- "How LTM can help";
- a coverage statement.

It also meets the CIO-readiness output areas: area 6 (CIO alignment), 7 (output), 11 (technical execution), 12 (commercial pull-through) and 13 (report defensibility).

## 1. What exists, and what W4 adds

**Already in the engine result (W2):**
- overall posture, with maturity and confidence;
- pillar scores per cloud and the roll-up;
- AI readiness, reported on its own;
- findings, with severity, today's level, the target and a next step;
- what works well;
- what is reported but not evidenced;
- the coverage record (not asked, not answered, not applicable, Unknown, overlays not applied);
- the notices;
- the client view rules.

The page shows all of this on screen.

**Already on the platform (FinOps IQ and Sovereign IQ use it):**

| Piece | Where | Reused as is |
|---|---|---|
| Report model: sections, blocks, traced numbers | `packages/engine-core/src/report/model.ts` | Yes |
| PDF rendering (pdfmake, on-brand) and the brief layout | `report/pdf.ts` | Yes |
| Backlog CSV | `report/csv.ts` | Yes |
| Automated report checks, which block issue on failure (REPORT-VALIDATION Layer 1) | `report-checks/` | Yes, with a Well-Architected IQ registration |
| Offerings: "How LTM can help" and the consultant-only SOW draft | `offerings/catalogue.ts` | Yes, with a new catalogue file |
| Platform playbook: technical execution per control and platform, with a verification step | `playbook/catalogue.ts` | Yes, with a new catalogue file |

**What W4 adds:**
1. **Delivery library:** for each of the 73 controls, the owner role, effort, duration, dependencies, milestone, KPI, key risk, the decision it asks of the CIO, and the offering it maps to. This is the roadmap content, and it does not exist yet.
2. **Playbook entries:** what to do on each cloud and how to verify it.
3. **Offerings catalogue** for this module.
4. **Report builder** (`report.ts`) and backlog builder, which turn the result into a report document.
5. **Report endpoint** and the page's download buttons.
6. **Report checks** for this module, and report golden files for the reference scenarios.

## 2. Principles

1. **Built on the server from the engine result.** The PDF and CSV are renderings of one document, so screen, PDF and backlog cannot drift apart. Every number is a traced segment that names its engine field.
2. **No new scoring.** The report sorts, groups and sequences what the engine already decided. It never changes a level, a severity or a score.
3. **No money and no benchmarks.** No sourced basis exists for cost or value figures in a posture review (W-D8). Effort is shown as a size and a duration range, labelled as LTM planning estimates (decision H3).
4. **Two editions, as on screen:**
   - **Client:** withholds levels when information is insufficient (R10) and carries no cloud data (E3, E8).
   - **Consultant:** adds the cloud data, overrides, the SOW draft and checks.
5. **Advice, not a verdict.** The compliance view maps to provider frameworks and, from W5, to regulatory clauses. It always says it is not a compliance verdict, and names the jurisdictions not assessed.
6. **Every finding ends in an action:** with an owner role, a time frame and a verification step (area 6), and an entry in "How LTM can help" (area 12).

## 3. Report structure

| # | Section | Content | From | Edition |
|---|---|---|---|---|
| 1 | Executive summary | Situation, posture headline with confidence, top risks, the top five decisions, and what the assessment covered | `overall`, `findings` (top by severity), delivery library `decision` | Both |
| 2 | Posture by pillar | Heat map of pillar × cloud (level and confidence), with caps and pillars not rated. AI readiness on its own row, never averaged in | `pillars`, `overall.byCloud`, `aiReadiness` | Both |
| 3 | What works well, what does not, what to improve | Per pillar: what works well, findings, reported but not evidenced | `worksWell`, `findings`, `reportedNotEvidenced` | Both |
| 4 | Compliance view | Each finding's control mapped to the AWS, Azure, Google Cloud and OCI framework items. From W5, overlay clauses. Coverage statement: industries and regions not applied, and the GCC countries not covered (Oman, Bahrain, Kuwait) | Catalogue `mappings`, `coverage.overlaysNotApplied` | Both |
| 5 | Priority list | Findings ranked by severity, then effort (quick wins first), each with owner role and wave | `findings`, delivery library | Both |
| 6 | Roadmap | Three waves (decision H4); per action: owner role, start month and duration, effort, what it waits for, milestone and KPI; key risks per wave | Delivery library over `findings` | Both |
| 7 | Technical execution | Per finding and per cloud in scope: action, approach, options, verification step | Playbook | Both |
| 8 | How LTM can help | Offerings typed advisory, implementation or transformation, with purpose, outline and the findings each serves. Routes to FinOps IQ, Resilience IQ and Sovereign IQ where their triggers hold | Offerings catalogue | Both (no scope or price in the client edition) |
| 9 | Methodology and sources | Evidence grading, maturity anchors, roll-up, caps, confidence, Unknown handling, mode and its lower confidence, notices; sources from the claims register | `RULES`, `coverage.heuristics`, claims | Both |
| A | How we calculated this | Each traced number, its field and formula | Report trace | Both |
| B | Assumption register | Effort and duration estimates, roll-up weights, target level | Claims register | Both |
| C | Questions to complete, and not applicable | `toComplete`, `coverage.notApplicable` | Result | Both |
| D | Cloud data | Bundles, signals, disagreements, overrides and their reasons | `cloudData` | Consultant only |
| E | Statement of work draft | Offerings with indicative scope, and the findings behind each | Offerings | Consultant only |
| F | Consultant checks | Client blockers, low-confidence pillars, answers to confirm | `clientBlockers`, confidence | Consultant only |

**Executive mode** uses the brief layout, about four pages: sections 1, 2, 5, a short roadmap and section 8, with methodology as fine print. It says plainly that it is indicative and that a workshop raises confidence (W-D19). Workshop mode produces the full report (decision H2).

## 4. Delivery library

One file, `catalogue/delivery.json`, with one record per control:

| Field | Example (OPS-07) | Use |
|---|---|---|
| `ownerRole` | Head of cloud platform | Roadmap, backlog, priority list |
| `effort` | `L` (S, M, L, as Sovereign IQ) | Priority (quick wins), roadmap |
| `durationMonths` | `[3, 6]` | Roadmap start and end |
| `dependsOn` | `["OPS-01"]` | Sequencing; a dependent starts once its prerequisite reaches its milestone |
| `milestone` | Every account in a governed organisational unit, with baseline guardrails applied | Roadmap |
| `kpi` | Share of accounts outside the landing zone, falling to 0 | Roadmap, backlog |
| `risk` | Migrating accounts can break existing pipelines | Roadmap, per wave |
| `decision` | Fund a governed landing zone as the platform for every new workload | Executive summary, top five decisions |
| `offering` | `OFF.CLOUD.LANDING_ZONE` | How LTM can help, SOW draft |
| `unknownAction` | Establish how accounts are organised and governed today | Used when the answer was Unknown: the first action is to find out |

Effort and duration are LTM planning estimates. They go into the claims register and the assumption register, and discovery and a statement of work replace them. I draft all 73 records; the five practice leads review them in W4c.

## 5. Roadmap and priority rules

**Waves (decision H4).**

| Wave | Months | Contents |
|---|---|---|
| Now | 1–3 | Critical findings; High findings on a control that caps its pillar; and every Unknown on a capping control, as a "find out" action |
| Next | 4–9 | Other High findings, and Medium findings |
| Later | 10–18 | Low findings, and actions waiting on a prerequisite from Next |

- A dependent moves to the wave after its prerequisite's milestone, never earlier.
- A wave with no actions is not shown.
- Start months come from wave start plus dependency end, so every date is derived. The "How we calculated this" appendix shows how.

**Priority list (decision H5).** Severity band first (the engine's order). Within a band, smaller effort first. "Quick win" marks High or Critical findings with effort S. No new score is computed.

**Multi-cloud.** A finding on several clouds gives one roadmap action, with the clouds named. The backlog gives one row per cloud, because the technical work differs per cloud.

## 6. Offerings and routes

A new catalogue `offerings/well-architected-iq.json`, in the shared format. Proposed entries, for the practice leads to confirm in W4c:

| ID | Name | Type |
|---|---|---|
| OFF.CLOUD.WAR_DEEP_DIVE | Workload well-architected deep dive | Advisory |
| OFF.CLOUD.LANDING_ZONE | Landing zone and guardrails | Implementation |
| OFF.SEC.POSTURE | Cloud security posture remediation | Implementation |
| OFF.OPS.OBSERVABILITY | Observability and incident readiness | Implementation |
| OFF.AUTO.PLATFORM | Infrastructure as code and delivery pipelines | Implementation |
| OFF.AI.PLATFORM | AI platform readiness and guardrails | Advisory, then transformation |
| OFF.CLOUD.MANAGED | Managed cloud operations | Transformation (run) |
| REF.FINOPS_IQ | FinOps IQ | Route, when the cost pillar is below level 2 (PROPOSAL section 3) |
| REF.RESILIENCE_IQ | Resilience IQ | Route, when a capping reliability control (backup, recovery, DR testing) is below target |
| REF.SOVEREIGN_IQ | Sovereign IQ | Route, when data residency or regulated-industry findings arise and no overlay was applied |

Indicative scope appears only in the consultant's SOW draft (shared rule D7).

## 7. Technical execution (playbook)

A new file, `playbook/well-architected-iq.json`, in the shared format. Each entry is one control × one cloud × one level, with:
- the action;
- the vendor-neutral approach;
- the native and third-party options;
- a measurable verification step;
- the owner role and effort;
- its claims and review date.

The report shows only entries for the client's findings and the clouds in scope. The rule that every selected platform gets an entry, or an explicit "no platform action", applies to every control with a technical remedy.

**Volume.** The platform level for 73 controls on 4 clouds is up to about 290 entries. I propose writing them in two steps (decision H7):
1. **W4a:** the 28 executive-set controls (about 110 entries). This covers every executive report and the highest-weight workshop findings.
2. **W4d:** the other 45 controls.

Until W4d, a workshop finding without an entry shows "technical options to be confirmed in discovery", and the report checks allow that only for those controls.

Where the W3 collector reads a control, the verification step reuses the check, for example "AWS-SEC-12 reads no public buckets". The client can then re-run the collector to prove the fix.

## 8. Delivery

**Endpoint (decision H1).** Assessments are not stored (W2 decision D7), so the report endpoint takes the assessment the page holds:
- `POST /api/well-architected-iq/report?format=pdf|csv&view=client|consultant`
- It sits behind the same Cognito authorizer and accelerator access check as scoring.
- It re-scores on the server, builds the document, runs the report checks, and returns the PDF or CSV.
- The client edition is refused (409) while asked questions are blank or a departure from cloud data has no reason, as the client view is today.
- A failed report check returns 422 with the failures; nothing is issued.

**Page.** The result screen gets four buttons: "Download report (consultant)", "Download report (client)", "Download backlog (CSV)" and, in the consultant edition only, "Download SOW draft". Client name and logo come from the set-up.

**Report checks (Layer 1).** Register `checkWellArchitectedIqReport`:
- required sections per edition and mode;
- every number traced to the engine result;
- notices present ("not a compliance verdict", "indicative" in executive mode);
- no cloud data, question IDs or file paths in the client edition;
- claims not past review;
- roadmap waves that reconcile with the findings: every finding is in exactly one wave, and dependencies are respected.

The AI review (Layer 2) is not in W4 (decision H11).

**Shared model change.** Pillar scores are 0–4 with one decimal, and the model's `level` unit prints "2 levels". W4 adds a `maturity` unit that prints "2.4 of 4" and is traced the same way. FinOps IQ and Sovereign IQ do not use it, so they are unaffected.

## 9. Build steps and tests

| Step | Content | Done when |
|---|---|---|
| W4a | Delivery library (73 records), offerings catalogue, playbook entries for the 28 executive controls, claims entries | Validators pass (every control has a record; every offering and playbook entry cites live claims) |
| W4b | Report and backlog builders, `maturity` unit, endpoint, page buttons, report checks, report golden files for WS1–WS30 | Trace and reconciliation tests pass; golden files approved; browser test downloads each edition and checks it with pdf.js; axe passes |
| W4c | Practice-lead review of the delivery library, offerings and playbook, and the CIO challenge test (area 13g: the ten hardest questions, each answered from the report's own pages) | Findings filed; owner decisions; fixes built |
| W4d | Playbook entries for the other 45 controls | Every finding in every reference scenario has technical execution |

**Tests.**
- The report never changes a score: the golden engine outputs are unchanged.
- Every traced number resolves to its engine field.
- Every finding appears once in the priority list, once in the roadmap and in at least one offering.
- The client edition holds no cloud data, internal IDs or withheld levels.
- The executive brief fits its page budget.
- The backlog has one row per finding per cloud, and its waves match the roadmap.

## 10. Decisions for the owner

**Owner, 22 Dec 2026:** all twelve accepted with the recommended default (a).

| # | Decision | Options | Recommended default |
|---|---|---|---|
| H1 | How the report is produced | (a) A POST endpoint that re-scores the assessment the page sends; (b) store assessments on the server first | **(a)**: keeps W2 decision D7 (assessments live in the consultant's files) and adds no client data at rest |
| H2 | Layout by mode | (a) Executive mode as a four-page brief, workshop mode as the full report; (b) the full report for both | **(a)**: the executive mode is a first CIO conversation (W-D19); a long report on 28 answers overstates it |
| H3 | Money in the report | (a) None: effort as size and duration ranges, labelled as estimates; (b) cost-to-fix ranges from FTE-months and a day rate, as Sovereign IQ | **(a)**: no sourced basis for cost or value in a posture review (W-D8); add (b) later if the owner sets a rate card |
| H4 | Roadmap waves | (a) Now 1–3, Next 4–9 and Later 10–18 months, by severity and capping, with dependencies (section 5); (b) one ranked list without waves | **(a)**: area 13(e) asks for a delivery-grade roadmap |
| H5 | Priority list | (a) Severity, then effort, with quick wins marked; (b) a new risk × effort score | **(a)**: no new score to calibrate; severity is already reviewed (K, V, R) |
| H6 | Delivery library | (a) I draft all 73 records now and the practice leads review them in W4c; (b) the practice leads write them | **(a)**: the same as W1, faster, and still reviewed before client use |
| H7 | Playbook volume | (a) The 28 executive controls in W4a, the other 45 in W4d; (b) all 73 before any report | **(a)**: reports for executive mode are complete sooner; workshop findings without an entry say so |
| H8 | Offerings and routes | (a) The seven offerings and three routes in section 6, confirmed by the practice leads; (b) reuse only the existing FinOps and Sovereign offerings | **(a)**: the existing offerings do not cover landing zones, security posture, observability or automation |
| H9 | Cloud data in the report | (a) Consultant edition only (appendix D) until checks are verified; verified checks then show as "checked automatically" in both editions; (b) never in a report | **(a)**: follows E3 and E8 |
| H10 | Compliance view before W5 | (a) Provider framework mapping and a coverage statement, with "not a compliance verdict"; (b) leave the section out until W5 | **(a)**: the section is in the report structure the owner accepted (W-D6), and the coverage statement is useful on its own |
| H11 | AI narrative and AI review | (a) Neither in W4; both later, behind the AI toggle (area 10) and REPORT-VALIDATION Layer 2; (b) add an AI-written narrative now | **(a)**: keeps W4 deterministic and avoids the Bedrock work until the report is reviewed |
| H12 | Product name in the PDF | (a) "Well-Architected IQ" from one constant, so a rename is one change; (b) wait for the final name before building | **(a)**: the name is a working name; one constant makes the rename trivial |

## 11. Effect on W2 and W3

- **No scoring change:** engine golden outputs stay as they are.
- **One addition to the result:** a `delivery` block, with the wave, start month and offering for each finding. It is computed from the delivery library, so the screen can show the roadmap too. The block is new, so the golden files for the result gain it and the diff is explained.
- **Cloud data:** unchanged until checks are verified (E8).

## 12. W4a as built (22 Dec 2026)

| Item | Where | What it holds |
|---|---|---|
| Delivery library | `accelerators/well-architected-iq/catalogue/delivery.json` | 73 records, one per control: owner role, effort, dependencies, milestone, KPI, key risk, CIO decision, offering, first action when the answer was Unknown. Version 1.0.0, status draft until W4c |
| Offerings | `offerings/well-architected-iq.json` | Eight offerings and three routes (below) |
| Playbook | `playbook/well-architected-iq.json` | 94 platform-level entries: 22 technical controls × 4 clouds, and 6 process controls with one `any` entry each (OPS-02, REL-01, PERF-01, SUS-01, AUTO-08, AIR-07) |
| Loader and checks | `accelerators/well-architected-iq/delivery.ts` | `WAIQ_DELIVERY`, `WAIQ_OFFERINGS`, `WAIQ_PLAYBOOK`, `validateDelivery()` |
| Claims | `claims/claims-register.json` | CLM-WAF-014 (delivery estimates), CLM-WAF-015 (offerings), CLM-WAF-016 (playbook approaches), and CLM-WAF-020 to 090: 71 provider claims. 27 existing FinOps IQ provider claims are reused for cost and guardrail options |
| Tests | `test/well-architected-iq-w4a.test.ts` | 16 tests (below) |

**Changes from the design, and why:**
1. **Duration comes from effort.** Records carry effort only. The library holds one scale: S 1–2 months, M 2–4, L 4–9. This means one estimate to review instead of 73.
2. **An eighth offering, `OFF.FIN.OPTIMISE`** (cloud cost optimisation sprint). Without it, cost findings that do not trigger the FinOps IQ route had no offering.
3. **Routes are not mapped from records.** Each delivery record maps to an `OFF.*` offering. The three routes apply when their conditions hold, as stated in the catalogue rule. The validator refuses a route in a record.
4. **No dependency on the landing zone for security findings.** SEC-05, SEC-09 and AUTO-03 do not wait for OPS-07, because centralised audit logging and guardrails should not slip to after a landing zone that takes 4–9 months.

**Sources.** Every provider page was fetched on 22 Dec 2026. Each claim's key terms were checked against the page text, and six moved pages were replaced with their current URLs. The OCI landing zone source is the Oracle-owned GitHub repository, checked through its README. Provider claims are volatile and due for review by 22 Mar 2027.

**Tests:**
- the shared offering and playbook checks;
- `validateDelivery`, including a test that it catches a cycle, a route in a record, a missing record and a wave gap;
- every executive control covered on all four clouds;
- technical controls have one entry per cloud, and process controls one `any` entry;
- every cloud option is sourced in a verified provider claim;
- a verification step names the collector only where a collector rule reads that control on that cloud (this caught eight steps in the draft);
- outline scopes name only controls that map to that offering;
- no banned or sales language.

**Next: W4b.** The report and backlog builders, the `maturity` unit, the report endpoint, the page buttons, the report checks and the report golden files.

## 13. W4b as built (22 Dec 2026)

**What it does.** The report, the backlog and the statement of work draft are built on the server from a fresh scoring of the answers the page holds. They change no score: a test builds every file for all 24 reference scenarios and checks the result is byte-for-byte unchanged.

| Part | Where | Notes |
|---|---|---|
| Plan | `well-architected-iq/plan.ts`, `result.delivery` | One plan item per finding. A control split by cloud gives one item per group of clouds, with the id `control@clouds`, so every finding sits in exactly one wave. A dependency waits for every finding of the prerequisite control. The engine golden files did not change: they do not include `delivery`. |
| Report | `well-architected-iq/report.ts` | Workshop mode: sections 1–9, then appendices A (every number and where it comes from), B (assumption register) and C (not applicable; the consultant edition also lists questions to complete), then sources. The consultant edition adds D (cloud data, H9), E (SOW draft) and F (consultant checks). Executive mode is the brief layout: summary, posture, the first 8 priorities, a one-table roadmap, a one-table "How LTM can help", methodology, sources. The client edition is built from the client view, and control and decision IDs are replaced by names. The product name comes from one constant (`PRODUCT`, H12). |
| `maturity` unit | `report/model.ts` | Prints "2.4 of 4": one decimal, never rounded up. Used for every pillar, core-posture, AI readiness and cap value. |
| Backlog | `wellArchitectedIqBacklog` | One row per finding per cloud, in plan order. Each row carries the wave, severity, control, cloud, action, the cloud's playbook action, options and verification (else the KPI), owner, effort, start month, duration, dependencies, milestone, KPI, offering and quick win. The consultant file adds a cloud-data column. |
| Report checks | `checkWellArchitectedIqReport`, `checkWellArchitectedIqSow` | Required sections per mode and edition. Required notices: "not a compliance verdict", "LTM planning estimates", "Indicative view" in executive mode, and "Jurisdictions not covered: Oman, Bahrain, Kuwait" in workshop mode. Every traced number resolves against the edition's result. The client edition carries no control, collector-rule or decision ID, no cloud-data disagreement and no indicative scope. The plan reconciles: each finding once and in one wave, and each start after its prerequisites are expected to finish. |
| Endpoint | `POST /api/well-architected-iq/report?format=pdf\|csv\|sow&view=client\|consultant` (`amplify/functions/well-architected-iq-report`) | Takes the assessment body plus `report: {client, clientLogo?}`, with the logo as a PNG or JPEG up to about 100 KB. Returns 409 for the client edition until `readyForClient`, 422 when a report check fails, and 400 for a SOW draft in the client view. Wired into the backend, the access check, the synth check and the dev server. 1024 MB, 30 s, logs kept for one year. |
| Page | `assets/well-architected-iq/app.js` | Set-up takes an optional client logo, which is saved in the file. The Reports card on the result offers "Download report (consultant)", "Download report (client)" (disabled until ready, with the reason), "Download backlog (CSV)" and "Download SOW draft". The client view shows only the client files. The client-name hint now says the name is sent to name the report. |

**Changes to shared files.**
- `banned-phrases.json`: the "immutable" rule now skips URL slugs, so the Azure immutable-vault page address can be cited.
- The claim behind that page (CLM-WAF-053) is titled "Azure Backup: Immutable vault concept (vault lock)" so that its title names the mechanism.
- `CLOUD_LABELS` is exported from `evaluate.ts`.
- Cost IQ engine 11.2.1 (patch): `report/model.ts`, which gains the unit, is in the Cost IQ version lock; the lock was regenerated. Cost IQ calculations and reports are unchanged.

**Tests.**
- `well-architected-iq-report.test.ts` (59 tests): both editions of all 24 scenarios pass the checks; the maturity unit; no score changes; traced numbers match the shared formatter; no cloud data in the client edition; withholding when information is insufficient; the brief and full outlines; no money; wave and dependency rules; ranking and quick wins; route conditions; backlog rows; PDF rendering; and the report golden file (`test/golden/well-architected-iq-report.json`), which records the outline, waves, start months, decisions, routes and backlog size per scenario.
- Endpoint spec: 8 tests.
- Browser tests: 2 new, covering each download, the closed client report, the client-view files, a server refusal, and axe.

**Sample output.**
- WS4 (executive, two clouds): the client brief is 5 pages.
- WS2 (workshop, two clouds, 88 findings split by cloud): the client report is 50 pages, most of it the per-finding tables and technical execution.
- Recorded for W4c: whether a workshop report should move the per-finding detail to an appendix.

**Differences from section 9.**
- There are 24 reference scenarios, not 30.
- The browser test checks that each file is a PDF (its header) and that it passed the report checks (the `X-Report-Checks` header). It does not parse the PDF with pdf.js.
- The SOW draft is also available on its own (`format=sow`), as well as being appendix E.

**Next: W4d** (playbook for the remaining 45 controls, third-party options), after counsel's review and the owner's release of the delivery library.
- The practice-lead review of the report and the plan.
- The CIO challenge test on a WS2 and a WS4 report.
- Counsel's review of the notice text, which is still pending.
- Then W4d: playbook entries for the remaining 45 controls.

## 14. W4d as built (23 Dec 2026)

**What it adds.** Playbook entries for the other 45 controls, so that all 73 controls have technical execution on AWS, Azure, Google Cloud and OCI.

| Item | Where | What it holds |
|---|---|---|
| Playbook 1.1.0 | `playbook/well-architected-iq.json` | 232 platform-level entries (94 from W4a, 138 new): 31 technical controls × 4 clouds, and 14 process controls with one `any` entry each. 53 of the 73 controls are technical |
| Claims | `claims/claims-register.json` | CLM-WAF-098 to 243: 146 new provider claims (145 cited by the new entries, plus the Prowler claim cited by the W4a SEC-01 entries). The new entries also reuse 32 FinOps IQ claims and 23 W4a claims |
| Tests | `test/well-architected-iq-w4a.test.ts`, `test/well-architected-iq-report.test.ts` | 5 new tests (below) |

**Technical and process controls.**
- **Technical (one entry per cloud):** OPS-05, OPS-09, SEC-03, SEC-04, SEC-05, SEC-06, SEC-08, SEC-11, REL-02, REL-05, REL-06, REL-08, REL-09, REL-11, PERF-04, PERF-05, PERF-07, PERF-08, COST-02, COST-05, COST-06, COST-09, SUS-02, AUTO-04, AUTO-05, AUTO-07, AIR-01, AIR-04, AIR-05, AIR-08 and AIR-09.
- **Process (one `any` entry):** OPS-04, OPS-06, OPS-08, SEC-10, REL-07, REL-10, REL-12, PERF-02, PERF-06, COST-07, COST-08, SUS-03, AUTO-06 and AUTO-09. A process entry's owner role and effort match its delivery record.

**Open-source options (decision J11).**
- Open-source options are named where they fit: Prowler (security checks), Wazuh (detection and log analysis), Velero (Kubernetes backup), OpenTofu (infrastructure as code), Trivy and Sigstore cosign (supply chain), Gitleaks (secrets), Argo Rollouts (progressive delivery), Chaos Mesh and LitmusChaos (fault injection), Grafana k6 (load testing), Cloud Custodian (scheduling and policy), OpenLineage, MLflow, Backstage and OpenCost.
- Prowler, Wazuh, Velero and OpenTofu are also added to the W4a entries for SEC-01, SEC-09, REL-03 and AUTO-01, the four areas J11 named.
- **No commercial third-party product is named,** so no option can read as a partner claim. A test enforces this.
- Each open-source option is sourced from its project's official GitHub README.

**Sources.**
- **How each page was checked.** Every provider page and project README was fetched on 23 Dec 2026, and each claim's key terms were checked against the page text. Pages that had moved were replaced with their current URLs.
- **Pages that were not usable:**
  - OCI Anomaly Detection is retired; its page says "no longer available". OCI's AUTO-07 entry therefore sends metrics and logs through Connector Hub to the estate's correlation platform.
  - ~~No current OCI page was found for canary releases in OCI DevOps or for rotating Vault secrets.~~ Corrected by the W4d review: both exist, and W4d-2 now names them (section 15).
  - ~~No native fault-injection service exists on Google Cloud or OCI.~~ Corrected by the W4d review: Google Cloud Fault Injection Testing exists, in preview, and W4d-2 names it labelled. OCI has none, so its REL-09 entry uses Chaos Mesh and LitmusChaos.
- **Review date.** All new provider claims are volatile and due for review by 23 Mar 2027.

**Collector and regions.**
- A verification step names the collector only where a W3 collector rule reads that control on that cloud. The existing test checks this.
- 25 new entries ask for regional availability to be confirmed, mainly AI, accelerator and disaster recovery services.

**Effect on reports.**
- The J8 gate is lifted: no critical or high finding in any reference scenario lacks technical execution. Before W4d, 8 scenarios had such gaps, including 11 findings in WS2.
- "Technical options to be confirmed in discovery" no longer appears in any report or backlog.
- The gate code stays, so that a future catalogue change that leaves a gap is caught again.
- **Report golden file:** the only change is that `executionGaps` is now empty in those 8 scenarios. The engine golden file is unchanged.
- **Page counts:** the WS2 client report grows from 55 to 66 pages, all of it in Appendix C (Technical execution). The body is still 20 pages and the executive brief still 4.

**Tests.** 2,459 pass, plus 14 browser tests. The new tests check that:
- all 73 controls are covered on all four clouds;
- every control follows the technical or process entry rule;
- the J11 open-source options are present and sourced;
- no commercial third-party option is named;
- no finding in any scenario lacks technical execution, and no workshop client edition is refused for it.

**Still to do before a client edition.**
- Counsel's review of the notices, including the M4 data notice.
- ~~The owner's release of delivery library 1.2.0 (the J9 gate).~~ Released 23 Dec 2026, after W4d-2.
- **Practice-lead review done 23 Dec 2026** ([W4D-REVIEW.md](W4D-REVIEW.md)): changes needed. Decisions P1–P12 accepted with the recommended defaults and built as W4d-2 the same day (section 15).

## 15. W4d-2 as built (23 Dec 2026)

The fixes from the W4d practice-lead review ([W4D-REVIEW.md](W4D-REVIEW.md)), built to decisions P1–P12 as the owner accepted them ("Accept all defaults"). Section 6 of W4D-REVIEW lists what was built, what was left out and why.

- **Playbook 1.2.0:** 133 entries changed, all must-fix and should-fix items, and the minor items that were text changes. Every W4d entry now carries the review as its owner.
- **Claims:** 69 new provider claims (CLM-WAF-244 to 312), 11 restated, and every provider claim the playbook cites scanned for notices.
- **New checks:** the source notice check (`scripts/check-claim-notices.cjs`, run by hand with the network) and its offline test; option lifecycle; collector metrics per verification step; agreement with FinOps IQ; open-source pinning.
- **Routing:** REL-10 and REL-12 route to Resilience IQ, and REL-09 maps to OFF.RES.IMPLEMENT.
- **Reports:** body pages unchanged (WS2 Appendix C still starts on page 32). The WS2 client report grows from 66 to 68 pages, the consultant edition from 71 to 74, all in the appendices. In the report golden file, cost items of effort M move later in their waves, owner capacity counts change with the new owner role, and one more scenario now routes to Resilience IQ. No score changes.

