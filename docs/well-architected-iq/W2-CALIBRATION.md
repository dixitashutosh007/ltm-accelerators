# Well-Architected IQ W2: scoring calibration review

Status: **reviews complete, owner decisions open** (21 Dec 2026). Nothing in the engine, catalogue, goldens or claims has changed yet.

Five practice-lead agents reviewed the W2 scoring heuristics against the nine reference scenarios (WS1–WS9) and their own probes. They advise. The product owner decides. Full reports are in [reviews/w2-calibration/](reviews/w2-calibration/).

| Lead | Scope | Verdict | Report |
|---|---|---|---|
| `cloud-modernization-lead` | Cross-cutting constants; OPS, PERF, AUTO | Calibrated with changes | [cloud-modernization-lead.md](reviews/w2-calibration/cloud-modernization-lead.md) |
| `resilience-lead` | REL, OPS-09, REL-01 dependency | Calibrated with changes | [resilience-lead.md](reviews/w2-calibration/resilience-lead.md) |
| `finops-cost-lead` | COST, SUS, cloud shares, priority, AIR-08 fold | Calibrated with changes | [finops-cost-lead.md](reviews/w2-calibration/finops-cost-lead.md) |
| `strategy-lead` | AIR, AUTO-07/08, headline, executive mode | Calibrated with changes | [strategy-lead.md](reviews/w2-calibration/strategy-lead.md) |
| `sovereignty-compliance-lead` | SEC, overlays, evidence, Sovereign IQ boundary | Calibrated with changes | [sovereignty-compliance-lead.md](reviews/w2-calibration/sovereignty-compliance-lead.md) |

## 1. What the leads agree on

- **Keep:** target level 3, the 2.0 cap value, evidence points (automated 1, document 0.8, stated 0.5), High confidence from 0.75, priority = weight × gap, the half-weight rule for rating a pillar, equal pillar weighting, Unknown scores 0 (D1).
- **Every headline in WS1–WS9 is believable as arithmetic.** What is not yet client-ready is how findings are produced and how per-cloud caps and missing answers reach the result.
- **The goldens test mechanics, not credibility.** None of them contains a single critical gap in an otherwise strong estate, which is where the problems show.

## 2. Problems found

| # | Problem | Found by | Example |
|---|---|---|---|
| P1 | The weakest-link cap is lost when clouds are combined | all four leads with multi-cloud scope | WS2 shows REL 2.1 beside "Cannot exceed 2.0". AWS 90 / Azure 10 with SEC-02 at 0 on Azure: SEC 3.8, overall 4.0, next to a Critical finding |
| P2 | Questions left blank appear as Critical client risks | CML, STL, RES | WS3's first finding is "SEC-03 Not answered, Critical 9" |
| P3 | Four pillars can never be capped, because only weight-3 controls cap | CML, STL, FIN | No incident process (OPS-04 at 0): OPS 2.5. AI in production with no AI inventory or governance: AIR 2.1. Cost allocation unknown: COST 2.5 |
| P4 | Level 1 on a critical control never caps | RES, SCL | Backups never restore-tested (REL-03 at 1): REL 3.5. MFA not enforced (SEC-02 at 1): SEC 3.7, overall 4.0 |
| P5 | Too many Criticals | CML, RES | WS5: 37 of 63 findings Critical. Any weight-2 control at 0 or Unknown is Critical |
| P6 | Executive mode can show High confidence | STL, SCL | All 22 executive questions with documents: High, from 47 of 110 control weight |
| P7 | Medium confidence sits on a knife edge | CML, STL | An all-stated pillar is exactly 0.50; one Unknown weight-1 control turns it Low |
| P8 | The overall score depends on the AI setting, not the estate | STL | Same answers: 3.0 with no AI in scope, 2.8 with AI in production |
| P9 | "Works well" lists items the client only stated, or that other answers contradict | SCL, RES | Encryption "works well" on the client's word; DR strategy "works well" while DR has never been tested |
| P10 | Overlays are recorded but not applied, and the page says so only in a footnote; no statement that scores are not a compliance verdict | SCL | WS4 GCC bank |
| P11 | COST-02 (budgets and anomaly alerts) is weight 1 against the catalogue's own weight rule | FIN | AWS rates COST01-BP01 High. No budgets ranks below carbon findings |
| P12 | The AIR-08 → COST-01 fold has no claim | FIN | Not in `coverage.heuristics` |

## 3. Decisions for the owner

Each has a recommended default. "Accept all defaults" applies every recommendation below.

| # | Decision | Options | Recommended | Leads |
|---|---|---|---|---|
| K1 | Cap in a multi-cloud estate (P1) | (a) The combined pillar is held at the lowest cap any rated cloud carries; (b) keep share-weighting and word the cap per cloud | **(a)** for every pillar. WS2 REL 2.1 → 2.0 | CML-01, RES-02, SCL-02; FIN-02 preferred (b) for now |
| K2 | Blank answers (P2) | (a) No severity; listed as "complete before issue"; the client view is blocked while any asked question is blank; the score still counts them as 0; (b) as now | **(a)** | CML-02, STL-04, RES-11 |
| K3 | Which controls can cap a pillar (P3) | (a) A `capsPillar` flag in the catalogue, separate from weight: the nine weight-3 controls plus OPS-04, OPS-07, AIR-03, AIR-07 and COST-01; (b) keep weight 3 as the trigger | **(a)**, catalogue 0.5.0. Weights unchanged. No cap for PERF or AUTO | CML-04, STL-02, FIN-05 |
| K4 | Cap levels (P4) | (a) A capping control at 0, Unknown or blank caps at 2.0; at level 1 it caps at 2.5; REL-03, REL-04 and REL-11 at level 1 cap at 2.0; two or more capping controls at 0, Unknown or blank cap at 1.5; (b) keep a single 2.0 cap at level 0 | **(a)** | SCL-01, SCL-07, RES-01 |
| K5 | Severity bands (P5) | (a) Critical only for capping controls with priority ≥ 6; other bands unchanged; (b) Critical 9, High 4–6, Medium 2–3, Low 1 | **(a)**: it follows K3 and the cloud lead measured its effect (WS1 Criticals 9 → 4, WS5 37 → 9). Plus: the REL-04 recovery-capability-gap flag raises its finding one band | CML-03, RES-06/07 |
| K6 | Confidence (P6, P7) | (a) Medium from 0.4; executive mode at most Medium, labelled "indicative" with its coverage share; a pillar with no evidenced capping control is labelled "Self-reported"; (b) as now | **(a)**. Stated evidence stays 0.5 | CML-05, STL-03/06, SCL-04/09 |
| K7 | Headline (P8) | (a) Overall = "core posture", the mean of the seven non-AI pillars; AI readiness shown on its own with its profile; beside the overall, show the lowest pillar, pillars below target, capped pillars and the control holding each, and per-cloud scores; "Insufficient information" when more than half the asked weight is Unknown or blank; (b) as now | **(a)** | STL-01/07/08, CML-06 |
| K8 | "Works well" (P9) | (a) A capping control counts as "works well" only with document or automated evidence; otherwise "reported, not yet evidenced". While REL-04 is at 1 or below, REL-11 and REL-12 are not listed and their documents count 0.5; (b) as now | **(a)** | SCL-03, RES-04 |
| K9 | New rules between controls | (a) REL-01 dependency triggers at level 2 or below in estate scope (1 in workload); REL-12 at 0 caps REL-11 at 2; COST-01 at 1 or below caps COST-02 and COST-07 at 2; `aiUse: unknown` caps AIR-07 at 1 and folds the AIR Unknown findings into one; (b) none | **(a)**. WS1 REL 1.7 → 1.5 (worked example updated), WS4 REL 2.3 → 2.0 | RES-03/08, FIN-04, STL-08 |
| K10 | Catalogue 0.5.0 data changes | (a) COST-02 to weight 2; SEC-12 into the estate executive set (22 → 23); AUTO-08 option "not used, not checked" at level 1; document types for REL-01, 03, 04, 11; N/A per cloud allowed on AIR questions; AUTO-07 target 2; (b) none | **(a)** | FIN-01, SCL-08, STL-09/11/12, RES-05 |
| K11 | Findings order and wording | (a) Ties broken by weight, then confirmed gap before Unknown, then pillar order; weakest cloud named only when displayed scores differ; a pillar rated only with at least 2 scored controls; a fixed statement that scores are not a compliance verdict or legal advice (pointing to Sovereign IQ); a prominent "overlays not applied" notice when an industry or region is set; (b) as now | **(a)** | CML-07/08, STL-05/10, SCL-05/06 |
| K12 | Claims and goldens | (a) New CLM-WAF-012 (AIR-08 fold) and claims for K3, K4, K9; update CLM-WAF-002, 007, 008, 009, 010, 011; regenerate WS1–WS9 with the diff explained; add new reference scenarios (below); (b) — | **(a)** | all |

**Release gate:** the page banner ("scores are not yet for clients") stays until K1–K12 are applied, the new goldens are reviewed by the leads, and any regulatory wording is reviewed by counsel (SCL O6).

### New reference scenarios proposed

The leads proposed 12 between them. Merged, with duplicates removed:

1. Realistic mid-maturity estate, single cloud (CML WS10).
2. Critical gap in the minority cloud: AWS 90 / Azure 10, SEC-02 at 0 on Azure (CML WS11, SCL WS11).
3. One critical security gap, everything else strong: SEC-02 at 1 (SCL WS10).
4. Hidden operations gap: OPS-04 at 0, rest at 3 (CML WS12).
5. Regulated executive review with two stacked security gaps (SCL WS12).
6. Untested recovery: REL-03 and REL-04 at 1, rest at 4 with documents (RES WS10–12).
7. "Crawl" FinOps estate split 90/10 (FIN WS10).
8. Executive GCC bank with SUS-01 N/A (FIN WS11).
9. AI in production with AIR-03 and AIR-07 at 0, and `aiUse: unknown` (STL RS-A to RS-D).

## 4. Deferred, not for W2

- Merge multi-cloud findings per control and group into themes; route the AI pilots advice to AI Readiness IQ (STL-14, W4).
- Show the share of spend each COST/SUS finding affects and step severity down below 25% (FIN-07; needs a new heuristic claim).
- Cloud weights by workload criticality for SEC and REL (FIN OD-3, W4).
- Split document evidence into policy and operating record (SCL-11, W3).
- Overlays change data only (targets, weights, added controls, clause mappings), never the global constants (SCL O5): adopted as a W5 design principle.
- Contradiction warnings between answers (CML-11); REL-03 caps REL-04 at 3 and REL-02 in the REL-01 rule (RES-09/10, owner's discretion).

## 5. Sources and limits

Constants remain LTM heuristics in the claims register. The leads cited AWS Well-Architected pages (definitions, OPS10-BP01, REL09-BP04, REL13-BP03, COST01-BP01), checked 21 Dec 2026. Still unsourced: the AWS risk levels behind COST-05, 06, 08 and 09 weights; UK and GCC banking inputs for W5. The NIST AI RMF hosts and the EUR-Lex text of Delegated Regulation 2024/1774 could not be reached from this session.
