# Well-Architected IQ W1: practice-lead review and changes

**Date:** 21 Dec 2026  **Catalogue:** 0.1.0 reviewed, 0.2.0 applies the review, 0.3.0 adds REL-12, 0.4.0 applies the security review  **Status:** **released** 21 Dec 2026: the product owner signed off catalogue 0.4.0 (section 6).

The practice-lead agents advise. The product owner decides. This page records what each lead found, what the owner decided, what was changed, and what is still open. The full reviews are in [reviews/](reviews/).

## 1. Who reviewed what

| Lead | Scope | Verdict | Findings (must / should / consider) | Report |
|---|---|---|---|---|
| `cloud-modernization-lead` | Whole catalogue; OPS, PERF and AUTO in depth; fit of every provider link | Approve with changes | 37 (11 / 18 / 8) | [cloud-modernization-lead.md](reviews/cloud-modernization-lead.md) |
| `finops-cost-lead` | COST and SUS | Approve with changes | 32 (11 / 15 / 6) | [finops-cost-lead.md](reviews/finops-cost-lead.md) |
| `resilience-lead` | REL, plus OPS-09 | Not ready; approve with changes once REL-11 and REL-12 are added | 30 (9 / 12 / 9) | [resilience-lead.md](reviews/resilience-lead.md) |
| `strategy-lead` | AIR, AUTO-07 and AUTO-08 | Approve with changes | 26 (8 / 13 / 5) | [strategy-lead.md](reviews/strategy-lead.md) |
| `sovereignty-compliance-lead` | SEC | **Not yet run.** The review stopped at a usage limit before it wrote its report | – | – |

## 2. Owner decisions (21 Dec 2026)

| # | Question | Decision |
|---|---|---|
| WR-1 | How should controls that may not apply be handled (STL-01, CML-24, FCL-08)? | **Add an applicability profile.** AI readiness is scored only when AI is in scope. A few named questions may be answered *Not applicable*, with a rationale |
| WR-2 | Which proposed new controls should be added (RL-01, RL-02, STL-03, STL-10)? | **REL-11** ("Recovery strategy matches the objectives") at first; **REL-12** ("Recovery does not depend on what has failed") added later the same day. AIR-10 and AIR-11 are not added |
| WR-3 | Should REL-01 capture the recovery time and point values as unscored context (RL-08)? | Not decided. Nothing was added |
| WR-4 | One executive set, or one per scope (CML-01)? | **Separate sets** for estate and workload reviews |

Two reviewer questions were not put to the owner. I applied the reviewers' recommended defaults, and the owner can reverse either:
- **AWS lens links (strategy D2):** links to the AWS Generative AI Lens and Machine Learning Lens are allowed. Each is marked `lens` so it is never mistaken for the core framework.
- **AI executive slot (strategy D4):** AIR-02 (data access follows classification) replaces AIR-01 (data foundation) in the estate executive set.

The other new controls proposed (OPS-10 lifecycle currency, COST-10 data transfer, COST-11 licensing) were also left out, under WR-2.

The security review ([sovereignty-compliance-lead.md](reviews/sovereignty-compliance-lead.md), 21 Dec 2026) proposed no new controls. Its five decisions were not put to the owner; I applied the recommended defaults, and the owner can reverse any of them:
- **Data location (its D1):** SEC-06 is extended to permitted locations (SCL-03). A separate SEC-13 control was not added.
- **Network foundation (its D2, CML-30):** completed in OPS-07 (SCL-09). A separate network control was not added.
- **Provider staff access (its D3):** SEC-03 is extended (SCL-10).
- **SEC-12 in the workload executive set (its D4):** yes. The workload set goes from 17 to 18 (CLM-WAF-003 updated).
- **Security pull-through (its D5):** mapped to Cloud Transformation and Sovereign Cloud for W4 (SCL-24); no new practice name.

## 3. What changed

### Model changes (`catalogue.ts`)

- **Executive sets per scope.** `executive` now lists the scopes in which a control is in the executive set. An estate review asks 22 questions and a workload review 17, each with at least two per pillar. A test checks both sets.
- **Applicability profile.** A pillar may carry a set-up question that decides which of its controls are scored. AI readiness uses it: *None* means the pillar is not assessed and is listed in the coverage statement, not scored as zero. *Pilots only* scores AIR-01, AIR-02, AIR-03 and AIR-07. *In production* scores all nine.
- **Not applicable.** Six questions allow it, each with a stated condition and a required rationale: PERF-04 (stateless workload), PERF-05 (internal batch, no users), COST-03 (no steady usage), COST-05 (no non-production), SUS-01 (region fixed by residency) and AUTO-08 (AI kept out of operations by an enforced decision).
- **Signal use.** Each control with automated signals says whether they *prefill* an answer or *corroborate* the client's answer. Corroborating signals are shown beside the answer, and a disagreement is a finding. Only objective questions can be prefilled. 21 questions are prefilled; 30 more controls have corroborating signals.
- **One option rule.** `OPTION_RULE` is shown with every objective question: choose the highest option where every part is true. Option ladders were rewritten to be cumulative.
- **Disguised Unknown.** The check now rejects option labels such as "not known" or "not sure", not only "Unknown". It caught one in the reviewers' own REL-05 wording, which was reworded.
- **Link detail.** Provider links can be marked `fit: partial`, can name the single `bestPractice` that carries the fit, and can point to a `lens`.
- **Claims.** Controls can cite claims register entries. REL-10 cites the DORA concentration and exit claims already in the register (CLM-RES-052, CLM-SOV-040).

### Content changes, by theme

| Theme | Findings | What changed |
|---|---|---|
| Executive sets | CML-01, CML-37, FCL-17, STL-08 | Estate: OPS-02 replaces OPS-03, SUS-01 replaces SUS-02, AIR-02 replaces AIR-01. Workload set built from controls that apply per workload. PERF-01, AUTO-03, AIR-01 to AIR-03, AIR-05, AIR-08, COST-02, COST-07, SUS-01, REL-02 and PERF-08 widened to scope `both` |
| Double counting | CML-07, CML-08, CML-13, FCL-03, FCL-05, FCL-16, FCL-19, FCL-24, RL-16, RL-21, RL-26, STL-13 | Right-sizing is scored once (PERF-03). COST-04 is now idle and orphaned resources only, and drops its FinOps IQ OP-04 source. SUS-02 is utilisation. SUS-03 is retention, and tiering stays in COST-06. Guardrail structure (OPS-07), engineering (AUTO-03) and cost content (COST-09) are separated. OPS-02 no longer scores recovery objectives. Each control that shares ground names where the other part is assessed |
| Missing operating model | CML-08 | OPS-02 replaced by "Responsibilities for running the cloud are defined across teams, suppliers and providers" (estate, weight 2, adapted from Cloud IQ Q5.1) |
| Recovery strategy | RL-01, RL-02 | **REL-11 added**: recovery strategy deployed and able to meet the objectives, with data, keys, capacity and failback in the recovery location (weight 3, workshop). **REL-12 added** (0.3.0): recovery still works without the failed region's control plane, the primary identity provider or production credentials, and keeps code, configuration, keys and secrets outside the failure domain (weight 2, workshop, rating; adapted from Resilience IQ AF-DR-04, AF-CL-02, AF-OP-03, EX-19 and AF-CY-03) |
| Backup isolation | RL-03, RL-04, RL-12, RL-19 | REL-03 no longer accepts a same-account copy in another region as isolated, and names the lock states that cannot be removed. Options cover every combination of tested and locked. Signals cover coverage, lock state and restore jobs |
| Answer options | CML-02 to CML-06, CML-14, CML-15, CML-23, RL-05, RL-09, RL-10, RL-14, RL-15, FCL-01, FCL-07, FCL-09, FCL-14, FCL-15, FCL-18, STL-02, STL-04, STL-05, STL-07 | Ladders made cumulative, with no overlaps and no disguised Unknown. Top levels no longer need several clouds (OPS-03, SEC-09, AIR-05). AUTO-01, AUTO-09 and OPS-01 use fixed bands (CLM-WAF-004). REL-04 has an answer for "tested recently, objectives missed". AUTO-04, AUTO-05, REL-06, COST-06 to COST-08, SUS-01, SUS-02, SUS-04, AIR-02 converted from rating to objective |
| COST-01 bands | FCL-01 | Bands now match FinOps IQ: under 70%, 70% to under 85%, 85% to 90%, more than 90%, measured by cost (CLM-FIN-124). A client assessed in both modules gets the same allocation level |
| Unsourced claims | CML-09, FCL-06, RL-06, STL-06 | Every superlative or comparative "why it matters" line rewritten as a plain consequence, including SEC-02, SEC-04, SEC-08, SEC-11 and SEC-12. REL-10 now cites DORA Articles 28(8) and 29 through existing register claims. A test fails on "most common", "one of the largest", "than any other", "no amount of" or "increasingly expect" |
| Signals | CML-10, CML-11, CML-16, CML-19, CML-28, RL-17, RL-18, FCL-07, FCL-15, STL-02, STL-04, STL-07, STL-12 to STL-14, STL-18, STL-20 | Drift signals read existing results only and never start a detection job. Console-origin signals not tied to a documented field are marked UNSOURCED for W3. New signals for AUTO-02, AUTO-07, PERF-04, PERF-05, PERF-07, PERF-08, REL-08, COST-05, SUS-02, SUS-04, AIR-02, AIR-07 to AIR-09. Vertex AI safety settings (per request, not readable) replaced by Model Armor; the Azure guardrail signal now reads content filter policies; OCI guardrails added. Product names updated to Microsoft Foundry and Gemini platform (Vertex AI). Amazon DevOps Guru is not used (AWS has announced its end of support) |
| AI readiness content | STL-02, STL-07, STL-08, STL-09, STL-11 to STL-14 | AIR-03 asks where prompts are *processed*, not only where models run. AIR-07 cross-checks the declared AI inventory against AI services found in the cloud. AIR-01 is technology-neutral. AIR-02 covers retrieval indexes and vector stores. AIR-09 adds AI incident handling |
| Weights | CML-16, CML-17, CML-21, CML-33, STL-05 | OPS-06, PERF-01, AUTO-02 and AUTO-08 raised to 2, on the basis now recorded in CLM-WAF-002 |
| Provider links | CML-06, CML-08, CML-12 to CML-15, CML-25, FCL-14, FCL-21 to FCL-23, RL-01, RL-08, RL-17, RL-19, RL-20, STL-16, STL-17 | 64 links added and 14 removed or replaced: 314 links in all after 0.2.0 (AWS 91, Azure 87, Google Cloud 78, OCI 48, AWS lenses 10); REL-12 adds five more, for 319. Every new page was fetched on 21 Dec 2026 and found under the title used. The OCI topics were checked against the overview page read on 20 Dec. Azure sustainability and AI workload guidance now linked. 7 links marked `fit: partial` (10 with REL-12). The Google Cloud high-availability page title was aligned to the page as it reads on 21 Dec 2026 |
| Evidence documents | CML-26 | Documents named for 16 OPS, PERF and AUTO controls and for REL-11. The other controls name none yet |
| Provenance | STL-19, RL-23 | AI Readiness IQ bank version is now its page's `ACCEL_VERSION` ("0.9"), and the test reads it from the page |

### Claims register

- **CLM-WAF-001** notes the FinOps Crawl / Walk / Run mapping for cost controls (FCL-26).
- **CLM-WAF-002** records the weight basis (CML-33) and that pillar scores are weight-normalised (STL-23).
- **CLM-WAF-003** now states the two executive sets.
- **CLM-WAF-004** is new: the percentage and time bands. It is an LTM heuristic.
- **CLM-WAF-005** is new: a disaster recovery test counts as current for 12 months. It is an LTM heuristic, consistent with DORA Article 11(6) (CLM-RES-040).

## 4. Where I departed from a reviewer

- **COST-06 still covers data transfer.** The finops lead proposed splitting transfer into a new COST-10. Because WR-2 adds no new cost control, transfer stays in COST-06, at levels 3 and 4 only. Tiering is now separate from SUS-03.
- **AUTO-07 does not allow Not applicable.** CML-24 listed it, but not using machine-learning detection is a maturity gap, not a case where the control can't apply. Third-party AIOps tools count (STL-20).
- **Corroborate rather than prefill** for REL-08, REL-11, AIR-02, AIR-07, AIR-08 and AIR-09. RL-17 and STL proposed prefill. These signals show that something exists, not the level asked, and CML-22 and FCL-04 set that rule.
- **The DORA application date is not stated in REL-10.** The register holds no claim for it, and a direct fetch of the regulation was not possible from this session.

## 5. Not done in this pass

- **Agentic AI workloads (STL-03) and model sourcing and retirement (STL-10) are not covered.** AUTO-08 covers agents that run the estate, not agents built into business applications.
- **W2 engine rules** that the reviews call for: REL-11 consistency with Resilience IQ's pattern table (RL-30), the AIR-07 inventory cap, the AIR-08 cap when COST-01 is low, the REL-04 follow-up, the COST-01 container and multi-cloud follow-ups (FCL-13) and the COST-03 spot follow-up (FCL-28).
- **W3 checks:** the exact API and permission for each signal; provider defaults for budgets and anomaly monitors (FCL-29); and the extra permissions for billing, carbon, FIS, Resilience Hub and Elastic Disaster Recovery (now in PROPOSAL section 7).
- **W4 pull-through:** the offering for each control (CML-31, FCL-32, RL-27, STL-22) is recorded in the reviews and not yet in the catalogue.
- **W5 overlays:** DORA incident classification for OPS-04 (RL-28), BFSI reweighting of REL-03 and REL-04 (RL-29), UK and GCC equivalents of the DORA concentration rules (not yet sourced), and AI Act content (STL-24).
- **Landing-zone links in the Azure Cloud Adoption Framework and the Google Architecture Center (CML-34).** The schema allows only the four well-architected frameworks and AWS lenses.

### Security review applied (0.4.0, 21 Dec 2026)

All 27 findings (7 must fix, 13 should fix, 7 consider) were applied as written, except where noted:
- **Sourcing:** SEC-10's "why it matters" now cites the GDPR, UK GDPR and NIS2 deadlines through register claims, and its help gives other regimes' deadlines, each with a claim (SCL-01, SCL-14). SEC-07 no longer says key control "decides who can ever read the data", and cites CLM-SOV-101 (SCL-02). The cited CLM-SOV claims now list `well-architected-iq`.
- **Cumulative options:** SEC-02, SEC-05, SEC-09 and SEC-12 (SCL-04 to SCL-07), with help text, and SEC-07 (SCL-12).
- **Extensions:** SEC-06 data location (SCL-03, Sovereign IQ R1), SEC-03 supplier and provider staff access (SCL-10, Sovereign IQ O1), SEC-07 AI resources (SCL-08, STL-25 applied), OPS-07 network foundation (SCL-09, CML-30 applied), SEC-05 outbound filtering and data perimeter at level 4 (SCL-23), SEC-09 logging of access to sensitive data (SCL-18).
- **Signals and links:** SEC-01 and SEC-09 now corroborate instead of prefill (SCL-11; prefilled questions 21 to 19). New signals on SEC-02, SEC-03, SEC-06, SEC-07, SEC-09, SEC-11 and SEC-12; AWS best practices SEC08-BP01 and SEC03-BP03 named; new links AWS SEC 6 (SEC06-BP04) for SEC-11 and Google Cloud "Meet regulatory, compliance, and privacy needs" for SEC-03 (321 links).
- **Documents** for every SEC control (SCL-20) and overlap sentences (SCL-19).
- **Recorded in the docs rather than the catalogue,** because the mappings schema has no per-control note: the Sovereign IQ correspondence and module boundary (SCL-13, SCL-27) in W1-CATALOGUE section 6, and SEC-11's missing OCI link in W1-CATALOGUE section 2.
- **CLM-WAF-002** records the SEC-09 and SEC-12 weight departures (SCL-26).
- **Left for W5:** the financial-services overlay for SEC-03, SEC-07 and SEC-10 (SCL-25). **UNSOURCED** in the review and not added: GCC notification deadlines, UK equivalents of the DORA key and access rules, an OCI data perimeter, and OCI deploy-time signature checks.
- **W2 goldens** do not change: no weight or option-to-level mapping moved, and no reference scenario uses executive mode in workload scope.

## 6. Before release

| # | Gate | Status |
|---|---|---|
| G-W1-1 | Provider links verified | **Done.** All 321 verified (20 and 21 Dec 2026) |
| G-W1-2a | Reviews of OPS, PERF, AUTO, COST, SUS, REL and AIR | **Done and applied** (this page) |
| G-W1-2b | Security pillar review by `sovereignty-compliance-lead` | **Done and applied** in 0.4.0 (21 Dec 2026). STL-25 applied in SEC-07; CML-30 applied in OPS-07 without a new control |
| G-W1-2c | Product owner sign-off on 0.4.0, including the five security-review defaults in section 2 | **Done.** Accepted 21 Dec 2026; recorded as `signOff` in `mappings.json` |

`releaseBlockers()` now returns no blockers, and the catalogue status is `released`. The sign-off names version 0.4.0, so any later catalogue version is blocked again until the owner signs it off.
