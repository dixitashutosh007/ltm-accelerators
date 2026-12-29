# Well-Architected IQ (working name): design proposal

**Date:** 20 Dec 2026  **Status:** proposal for the product owner. Nothing is built.  **Owner:** product owner. Practice leads (AI agents) to be assigned: `cloud-modernization-lead` (main), with `sovereignty-compliance-lead`, `resilience-lead`, `finops-cost-lead` and `strategy-lead` for the pillars they know.

The name is a placeholder; the module will be renamed before release. "Posture IQ" is not available: it was merged into Sovereign IQ on 26 Oct 2026.

## 1. Purpose

A consultant-led review of a client's **public cloud** posture across AWS, Azure, Google Cloud and Oracle Cloud (OCI). It covers one workload or the whole cloud estate. It answers one CIO question: *how good is our cloud posture, where does it fall short, and what do we fix first?*

It combines two kinds of input in one assessment:
- **Automated evidence**, read from the client's cloud using temporary read-only credentials.
- **Consultant questions**, with objective and subjective answers, for whatever the cloud data cannot show (process, people, intent, governance).

## 2. Owner decisions (20 Dec 2026)

| # | Topic | Decision |
|---|---|---|
| W-D1 | Who runs it | LTM consultants only. No client self-service mode for now |
| W-D2 | Unit of assessment | Either a **single workload** or the **whole cloud estate**, chosen when the assessment starts |
| W-D3 | Relationship to other modules | **Standalone**, with no runtime dependency on other accelerators. Questions may be **copied** from earlier LTM assessments, with their source recorded. The AWS, Azure, Google Cloud and Oracle well-architected frameworks form the baseline; the bank goes deeper and can be customised |
| W-D4 | Markets and industries | Regions: **US, EU, UK, MEA**. Industries: **BFSI, healthcare, FMCG, media and entertainment, retail and consumer goods (RCG), manufacturing** |
| W-D5 | Cloud access | **Temporary read-only credentials.** The automated feed sits alongside objective and subjective questions; it does not replace them |
| W-D6 | Output | All of the following: posture scores, a compliance view, what works well, what does not, what to improve, a priority list, actionable items and a roadmap |
| W-D7 | Scope | **Public cloud only.** On-premises, private cloud and hybrid estates are out |
| W-D8 | Benchmarks | Peer comparisons only if a sourced dataset is found. Otherwise none |
| W-D9 | Pillars | **Automation and AI** is a pillar of its own, alongside AI readiness (see section 4) |
| W-D10 | GCC (owner, 20 Dec 2026) | **GCC is in scope for this module.** LTM has GCC clients for this assessment, which meets G2's "named opportunity" condition. G2 is unchanged for the other accelerators |
| W-D11 | Data residency (owner, 20 Dec 2026) | **Deferred.** Hosting stays in AWS Mumbai. The cross-border transfer of collected cloud data stays an open risk under workstream S6, to be revisited before live connectors (W6). **Settled for W6 on 27 Dec 2026** (W6-DESIGN L3, under W-D20): Mumbai, disclosed before each scan, nothing stored but the audit record (and the signed bundle for at most 24 hours until the consultant collects it), live scans off by default for clients whose processing is restricted to their country |
| W-D13 | Pillars (owner, 20 Dec 2026) | **Eight pillars.** Automation and AI (P7) and AI readiness (P8) stay separate |
| W-D14 | FMCG and RCG (owner, 20 Dec 2026) | **One shared overlay**, with a few questions that apply only to retail or only to FMCG |
| W-D15 | GCC countries (owner, 20 Dec 2026) | **Saudi Arabia, the UAE and Qatar** are sourced first. Oman, Bahrain and Kuwait show as "not covered" in the coverage statement |
| W-D16 | First overlay (owner, 20 Dec 2026) | **BFSI first**, across the US, EU, UK and the three GCC countries |
| W-D17 | OCI (owner, 20 Dec 2026) | **Live OCI connector in W6**, alongside AWS, Azure and Google Cloud |
| W-D18 | Estate scoring (owner, 20 Dec 2026) | **Each cloud scored on its own, then rolled up** into an overall score. The roll-up weighting (share of spend or of workloads) is an LTM heuristic, set and labelled in W2 |
| W-D19 | Modes (owner, 20 Dec 2026) | **Two modes on one engine:** a 15–20 minute executive mode for a first CIO conversation, and the full workshop mode. The executive mode asks fewer questions and its report shows the lower confidence that follows |
| W-D12 | Question wording (owner, 20 Dec 2026) | **LTM writes its own question bank.** Provider frameworks are inspiration only. Their questions are substantially reframed for this module, never copied, and each control links to the provider items it relates to |

### Resolved: MEA and decision G2

G2 ([GLOBAL-COVERAGE.md](../cio-readiness/GLOBAL-COVERAGE.md)) kept GCC content out until a named opportunity existed. W-D10 records that this module has such opportunities, so GCC overlays are in scope here. Which GCC countries come first is still open (Q3).

## 3. What sets it apart (scorecard area 1)

Free alternatives a CIO can already use: the AWS Well-Architected Tool, the Azure Well-Architected Review, the Google Cloud Architecture Framework, the Oracle Cloud Infrastructure Well-Architected Framework, and the cloud providers' own advisors and posture tools (Trusted Advisor, Azure Advisor, Defender for Cloud, Security Command Center, OCI Cloud Guard). For financial services, AWS also publishes a free Financial Services Industry Lens (27 Jan 2026) in the Well-Architected Tool; it is AWS-only and works to risk and control objectives the customer defines, so for AWS-only workloads it is a complement to the BFSI overlay, which maps by clause across four clouds and six markets [CLM-WAF-315]. This module goes further in six ways:

1. **One control catalogue across four clouds.** Each control is written once, independent of any cloud, and linked to how AWS, Azure, Google Cloud and OCI implement it. A multi-cloud estate gets one comparable score; the provider tools each score only their own cloud.
2. **Evidence-graded scoring.** Every answer records how it is known: checked automatically in the cloud, backed by a document, stated by the client, or unknown. The report shows **maturity** and **confidence** side by side. Where an automated check contradicts a client's statement, that contradiction is itself a finding.
3. **Industry and regional overlays.** These add questions, raise the weight of controls that matter more in that sector, and map controls to the clauses they help meet. AWS offers industry lenses for its own cloud. None maps controls across AWS, Azure, Google Cloud and OCI to US, EU, UK and GCC regulatory clauses.
4. **AI scored on one cross-cloud scale.** AWS, Google Cloud and Azure publish AI and generative-AI guidance for their own platforms. This module scores *Automation and AI operations* (how the estate is run) and *AI readiness* (whether the estate can host AI workloads safely) as pillars on one scale across all four clouds.
5. **A roadmap rather than a list of findings.** Findings are prioritised, sequenced and turned into actions, each with an owner and a time frame. A per-cloud technical backlog comes with it.
6. **Commercial follow-through.** Every finding appears under "How LTM can help", typed as advisory, implementation or transformation, as the CIO-readiness framework requires.

The free tools can be extended with custom lenses, so the pillar list alone is not the edge. The edge is the cross-cloud catalogue, evidence grading, regulatory overlays and a delivery-grade roadmap.

**Relationship to FinOps IQ.** The cost pillar is a posture screen of nine controls across the core FinOps capabilities, scored with cloud evidence. FinOps IQ is the full practice assessment (69 questions, FinOps Framework domains and maturity, value model). Where the cost pillar scores below level 2, the report recommends a FinOps assessment as the next step. Allocation bands and option wording match FinOps IQ, so the two never disagree.

## 4. Pillars

| # | Pillar | Baseline from | Where this module goes deeper |
|---|---|---|---|
| P1 | Operational excellence | All four frameworks | Operating model, platform engineering, landing-zone maturity, ownership and tagging |
| P2 | Security | All four frameworks | Identity across clouds, data protection, key ownership, detection and response, supply chain |
| P3 | Reliability | All four frameworks | Recovery objectives checked against the architecture actually deployed, and multi-region design |
| P4 | Performance efficiency | All four frameworks | Right-sizing evidence, scaling behaviour, cost of performance |
| P5 | Cost optimisation | All four frameworks | Unit economics, commitment coverage, waste found by the automated checks |
| P6 | Sustainability | AWS, Azure, Google Cloud | Lighter coverage: region carbon data, utilisation, lifecycle policies. Full sustainability reporting is out of scope |
| P7 | **Automation and AI** | Partly in operational excellence | Infrastructure as code coverage, policy as code, CI/CD, drift detection, self-healing, AIOps and agent-driven operations |
| P8 | **AI readiness** | Not covered as a pillar | Data foundations and lineage, GPU and quota capacity, model operations, guardrails, AI governance (NIST AI RMF, ISO/IEC 42001; EU AI Act for the EU) |

P7 and P8 stay separate (W-D13): one is about *how the cloud is run*, the other about *what the cloud can host*.

## 5. Control and question model

The question bank is data, edited as separate sources the way the Cost IQ bank is (questions, scoring and framework mapping are separate files). Each **control** carries:

| Field | Purpose |
|---|---|
| `id`, `pillar`, `statement`, `rationale` | Written in LTM's own words |
| `baseline` | Links to the equivalent AWS, Azure, Google Cloud and OCI framework items |
| `provenance` | Where the wording came from: new LTM wording, or copied from another LTM accelerator (named, with version). Provider framework items it was inspired by are listed under `baseline`, never as the source of the wording (W-D12) |
| `evidence` | How the control can be known: automated check per cloud, objective question, subjective question, document |
| `maturity` | Levels 0–4, with a written anchor for each level so two consultants score the same way |
| `weight` | Base weight; overlays may change it |
| `scope` | Workload, estate, or both |
| `overlays` | The industries and regions that add to it or reweight it |
| `playbook` | Remediation per cloud, with a step to verify the fix (scorecard area 11) |

### Question types

- **Automated check:** a rule over the collected cloud data, for example "share of storage buckets with public access blocked". It fills the answer in and records the result as *verified*.
- **Objective question:** has a factual answer, with options that don't overlap, plus *Unknown*. For example: "Are recovery objectives defined for this workload?"
- **Subjective question:** a maturity rating against the written anchors, with the consultant's rationale. For example: "How well does the team practise incident response?"
- **Evidence upload:** a document that turns a stated answer into an evidenced one.

*Unknown* is always offered, and it counts as risk; it never flatters the score.

### Hybrid flow

1. The consultant sets the scope (workload or estate), the clouds, the industry and the regions.
2. The automated feed runs and fills in every answer it can.
3. The consultant reviews each automated answer. They may override one, but must give a reason, and the override is logged.
4. The consultant asks the remaining objective and subjective questions in a workshop.
5. The engine scores on the server (AGENT.md rule 2) and produces maturity and confidence for each control, each pillar and overall.

## 6. Industry and regional overlays

An overlay is data: extra controls, weight changes, and clause mappings. Every regulatory statement needs a primary source in the claims register, and counsel must review it before external use (scorecard areas 8 and 9). The regimes below are **candidates for the practice leads to source**; none has been verified yet.

| Industry | US | EU | UK | MEA, GCC first (W-D10) |
|---|---|---|---|---|
| BFSI | FFIEC guidance, NYDFS 23 NYCRR 500, PCI DSS | DORA, EBA outsourcing guidelines, PCI DSS | PRA SS2/21 and SS1/21, FCA operational resilience | SAMA Cyber Security Framework, CBUAE guidance, QCB rules |
| Healthcare | HIPAA Security Rule, HITRUST | GDPR Article 9, EHDS | NHS DSPT, UK GDPR | UAE and Saudi health data rules |
| FMCG and RCG (one overlay) | PCI DSS, state privacy laws (e.g. CCPA/CPRA) | GDPR, NIS2 where it applies | UK GDPR | National data protection laws |
| Media and entertainment | Content security (e.g. MPA best practices, TPN) | Same, plus GDPR | Same, plus UK GDPR | Same |
| Manufacturing | IEC 62443 for OT connected to cloud | NIS2, IEC 62443, Cyber Resilience Act | NIS Regulations, IEC 62443 | IEC 62443, national rules |

Cross-sector regional layers: GDPR, NIS2, the EU AI Act and the Data Act (EU); UK GDPR and the NIS Regulations (UK); federal and state privacy laws (US); and for the GCC, national data protection laws (such as the UAE and Saudi PDPLs) and national cloud and cyber controls (such as the Saudi NCA ECC and CCC). All are candidates to source.

**Industry-specific posture themes** that need no regulation to justify them: peak-season elasticity (RCG, FMCG, M&E), content delivery and protection (M&E), OT and edge connectivity (manufacturing), and data segregation for regulated data (BFSI, healthcare).

FMCG and RCG share one overlay (W-D14).

## 7. Automated evidence

### Access: temporary and read-only

| Cloud | Recommended access | Read-only scope (to be minimised in W3) |
|---|---|---|
| AWS | Cross-account IAM role assumed through STS with an ExternalId; the session expires on its own | `SecurityAudit`, plus view-only access for configuration |
| Azure | App registration with a short-lived secret, or federated credentials | Reader and Security Reader on the scoped subscriptions |
| Google Cloud | Service-account impersonation or workload identity federation; short-lived tokens | Viewer and Security Reviewer on the scoped projects |
| OCI | API signing key for a user in a read-only group, removed after the scan | `inspect` and `read` policies on the scoped compartments |

**Billing and carbon read (cost and sustainability pillars).** The scopes above cannot read most cost and carbon data: AWS `SecurityAudit` and view-only access hold no Cost Explorer, Budgets, Savings Plans or carbon actions, and Google Cloud and OCI keep billing data outside project and compartment scopes (finops-cost-lead review FCL-02, checked 20 Dec 2026). The cost and sustainability signals therefore need a second, equally read-only grant. W3 confirms the exact actions and minimises them.

| Cloud | Billing and carbon read |
|---|---|
| AWS | A read-only billing policy in the management (payer) account covering Cost Explorer, Budgets, Savings Plans and Reserved Instances, Compute Optimizer, Cost Optimization Hub and `sustainability:GetCarbonFootprintSummary` |
| Azure | Cost Management Reader at the management group, plus the Enterprise Agreement billing role where one applies. Emissions data is readable by subscription Readers |
| Google Cloud | A billing-account viewer role with carbon permissions, plus read on the billing-export and carbon-export BigQuery datasets |
| OCI | `read` on `usage-reports` and `carbon-emission-reports` in the tenancy |

Some reliability signals also need actions outside these scopes: on AWS, fault-injection, Resilience Hub and Elastic Disaster Recovery reads (W1-CATALOGUE.md section 7).

**Offline alternative:** a collector script that the client runs in their own cloud shell. It produces a JSON bundle the consultant uploads. This is for clients who will not issue any credentials, which is common in BFSI and the public sector. It also produces the same data the live connectors do, so it is built first and the connectors reuse its format.

### Sources read (configuration and billing aggregates, never data contents)

- **AWS:** Config, Security Hub, Trusted Advisor, IAM Access Analyzer, Cost Explorer, and the Well-Architected Tool API (to import reviews the client has already done)
- **Azure:** Resource Graph, Advisor, Defender for Cloud, Policy, Cost Management
- **Google Cloud:** Cloud Asset Inventory, Recommender, Security Command Center, billing export
- **OCI:** Cloud Guard, Cloud Advisor, the Search service, cost reports

Billing data is reduced to aggregates (coverage and allocation percentages, idle cost totals) by the collector inside the client's cloud (offline collector) or, for a live scan, in memory in LTM's scan job in Mumbai, which keeps none of it (W6C-REVIEW V1). Line items and negotiated rates are not transferred, because they are commercially sensitive client data, not configuration. This is recorded under workstream S6.

### Handling rules

- Credentials are held in memory for one scan job only. They are never written to storage, never logged, and never sent to the browser.
- Every scan is logged: who ran it, which scope, which permissions were used, and when the access ended.
- The collected data is client data. Hosting is AWS Mumbai (ap-south-1), so data from US, EU, UK and MEA clients is transferred to India. The owner has deferred this (W-D11); it stays an open risk under workstream S6. It is revisited at W6, because live connectors move client data directly, and some GCC regimes restrict where government and regulated data may be processed. The offline collector keeps the client in control of what leaves their cloud.
- Before scanning, the consultant shows the client exactly which permissions will be used.

## 8. Output

Following the CIO-readiness report structure:

1. **Executive summary:** overall posture, the top risks, the top five decisions.
2. **Posture by pillar:** maturity and confidence for each of the eight pillars, by cloud when the estate is multi-cloud.
3. **What works well / what does not / what to improve:** for each pillar.
4. **Compliance view:** controls mapped to the clauses of the overlays that apply, with a coverage statement listing the jurisdictions *not* assessed.
5. **Priority list:** findings ranked by risk and effort.
6. **Roadmap:** now, next and later, with owners and time frames.
7. **Actionable backlog:** per cloud, exportable as CSV (Jira later).
8. **How LTM can help:** each finding typed as advisory, implementation or transformation.
9. **Methodology and sources:** the evidence grading, overrides, the provenance of the bank, and any assumptions.

Peer benchmarks appear only if a sourced dataset is approved (W-D8).

## 9. Build on the platform as it stands

- The engine lives at `packages/engine-core/src/accelerators/well-architected-iq/`, with a request contract, golden outputs, and a place in `npm run audit:engines`.
- The bank follows Cost IQ's modular layout: separate question, scoring and framework sources, named scoring methods, and an archive of every released bank.
- Every API route uses the Cognito JWT authorizer. The page uses the shared session.
- Constants are labelled as LTM heuristics. Every claim goes into the claims register.
- The collector and the connectors are a separate service with their own IAM. The page never holds credentials.

## 10. Phases

| # | Phase | Outcome |
|---|---|---|
| W0 | Decisions | The open points in section 11 are answered and practice leads are assigned |
| W1 | Control catalogue | Base controls for the eight pillars in LTM's own wording, each linked to the related items in the four provider frameworks. Questions reused from LTM accelerators, with their provenance. Practice-lead review. **Draft built 20 Dec 2026** ([W1-CATALOGUE.md](W1-CATALOGUE.md)). **Review applied 21 Dec 2026** (catalogue 0.4.0 after all five practice-lead reviews, [W1-REVIEW.md](W1-REVIEW.md)): 73 controls, executive sets of 22 (estate) and 18 (workload), 321 provider links verified. **Signed off and released 21 Dec 2026** |
| W2 | Engine and both modes | Scoring with maturity and confidence, workload and estate scope, per-cloud scores with an overall roll-up, executive and workshop modes, contract, golden outputs, audit. Both questionnaires work end to end without any cloud data. **Built 21 Dec 2026** ([W2-DESIGN.md](W2-DESIGN.md) section 11), owner decisions D1–D7 as recommended. **Calibrated 21 Dec 2026** ([W2-CALIBRATION.md](W2-CALIBRATION.md)): five practice-lead reviews, owner decisions K1–K12 applied (engine 0.2.0, catalogue 0.5.0). **Scenario review 22 Dec 2026** ([W2-SCENARIO-REVIEW.md](W2-SCENARIO-REVIEW.md), V1–V21; engine 0.3.0, catalogue 0.5.1) and **recheck 22 Dec 2026** ([W2-RECHECK.md](W2-RECHECK.md), R1–R14): all five leads sign all 24 reference scenarios. Home-page card and permission built. Before client use: counsel review of the notice wording, and a merge to main |
| W3 | Offline collector | Collector scripts for AWS, Azure, Google Cloud and OCI, the bundle format, automated checks, and the override flow. **Design accepted 22 Dec 2026** ([W3-DESIGN.md](W3-DESIGN.md), E1–E9). **W3a built 22 Dec 2026**: bundle format, engine and page, AWS collector with 18 read-only checks, advisory until verified on sandbox accounts (E8). **W3b built 22 Dec 2026**: Azure collector with 18 read-only checks (Resource Graph summaries, Microsoft Graph for sign-in policy). **W3c built 22 Dec 2026**: Google Cloud (14 checks) and OCI (12 checks) collectors, so all four clouds have one. **W3d built 22 Dec 2026**: optional billing grant on all four clouds, 19 further checks (81 in all), and a rule review that tightened three bounds. **Practice review 22 Dec 2026** ([W3-PRACTICE-REVIEW.md](W3-PRACTICE-REVIEW.md)): decisions D1–D8 accepted and built (83 checks, opt-in billing, least-privilege access, keyed scope hash). Sandbox verification (E8) remains |
| W4 | Report | PDF and backlog, roadmap, How LTM can help, coverage statement. Design accepted 22 Dec 2026 (H1–H12, [W4-DESIGN.md](W4-DESIGN.md)); W4a content built (delivery library, offerings, playbook for the 28 executive controls); W4b built (report PDF in two editions, backlog CSV, SOW draft, report checks, page downloads); W4c review 23 Dec 2026 and fixes built (J1–J13 accepted, [W4C-REVIEW.md](W4C-REVIEW.md)); re-check and W4c-4 built (M1–M5, [W4C-RECHECK.md](W4C-RECHECK.md)); W4d built (playbook for all 73 controls, W4-DESIGN section 14), lifting the J8 gate; W4d review 23 Dec 2026 and fixes built as W4d-2 (P1–P12 accepted, [W4D-REVIEW.md](W4D-REVIEW.md)); delivery library 1.2.0 released 23 Dec 2026; client editions gated until counsel's review |
| W5 | First overlay | BFSI across the US, EU, UK, Saudi Arabia, the UAE and Qatar, sourced and reviewed by counsel. **Design drafted 23 Dec 2026** ([W5-DESIGN.md](W5-DESIGN.md)); decisions T1–T12 accepted 23 Dec 2026. W5a sourcing done 24 Dec; W5b engine, overlay file, set-up and page built 25 Dec (draft; section 13); W5c report, brief, backlog column and scenarios WS25–WS29 built 25 Dec (section 14). W5d practice-lead review 25 Dec ([W5D-REVIEW.md](W5D-REVIEW.md)); decisions X1–X16 accepted 25 Dec and built as W5d-2 26 Dec (section 4 there); counsel next |
| W6 | Live connectors | Temporary read-only access for AWS, Azure, Google Cloud and OCI, and the scan audit log. **Design 27 Dec 2026** ([W6-DESIGN.md](W6-DESIGN.md)): decisions L1–L10 taken under W-D20, including data residency (L3 settles W-D11 for W6) and OCI on the offline collector for now (L5). W5e source reads done the same day (W5D-REVIEW section 5). Build order W6a AWS, W6b Azure and Google Cloud. **W6a built 27 Dec 2026** (W6-DESIGN section 12): CodeBuild scan job, signed bundles verified by the scoring and report services, authorisation and audit record, page flow; switched off until `LTM_WAIQ_LIVE_SCANS=enabled`. First live scan waits for LTM's AWS sandbox. **W6b built 28 Dec 2026** (W6-DESIGN sections 13 and 14): Azure and Google Cloud scan jobs that sign in with AWS outbound identity federation (no client secret held), a role per cloud, setup and teardown scripts written by the server, page flow for choosing the cloud; offered once the owner turns on outbound identity federation. **W6c review 28 Dec 2026** ([W6C-REVIEW.md](W6C-REVIEW.md)): cloud and sovereignty leads, decisions V1–V27; W6c-2 fixes built (W6-DESIGN section 15): accurate client text, signed authorisation form, restricted-client gate, re-runnable setup scripts, expiring Google grants, tighter scan roles. **W6c-3 built 28 Dec 2026** (W6-DESIGN section 16): the scan builds run in their own VPC, HTTPS out only, with a DNS Firewall allow list in ALERT mode until the sandbox scans confirm it |
| W7 | Remaining overlays | Healthcare, FMCG and RCG, M&E and manufacturing, for the same markets. **Design 29 Dec 2026** ([W7-DESIGN.md](W7-DESIGN.md)): decisions U1–U14 taken under W-D20; order healthcare, manufacturing, FMCG and RCG, then M&E, one practice-lead review of all four. **W7a built 29 Dec 2026**: overlays declare their own set-up questions; BFSI migrated with unchanged results. **W7b built 29 Dec 2026**: healthcare overlay for the US, EU, UK and Saudi Arabia (HIPAA, GDPR, NIS2, NHS DSPT, NCA; EHDS and the proposed HIPAA rule shown as pending), four controls HC-01 to HC-04, 14 claims. **W7c built 29 Dec 2026**: manufacturing overlay (NIS2 Annex II, the CRA, CMMC, NCA OTCC, NIST SP 800-82 as guidance; UK CSR Bill pending), four controls MFG-01 to MFG-04, 10 claims; shared regional layer for NIS2 and NCA mappings |
| W8 | Scorecard review | All 13 CIO-readiness areas assessed; validation report written |

## 11. Open questions

All open questions were answered on 20 Dec 2026 (W-D10 to W-D19). New questions will be added here as W1 raises them.

**W-D20 (27 Dec 2026): working without counsel until launch.** The owner has no formal counsel yet. Counsel will review the whole product once it is ready, and the owner will revise from that review. Until then:
- Claude takes product and regulatory-reading decisions on its best judgement, records each one in the phase document with its reason, and keeps every regulatory statement on a primary source (T11).
- Counsel's review stays the **launch gate**, not a gate on building: client editions stay marked as internal pilots and the overlays stay drafts until the pre-launch review. Items for that review are collected in [counsel/W5-COUNSEL-PACK.md](counsel/W5-COUNSEL-PACK.md), which later phases extend.
- Work merges to main through pull requests that Claude opens and merges once CI passes, so the product builds with the least intervention. The owner can stop or revert any merge.
- One exception needs the owner. A pull request that touches a path the Cost IQ methodology governance classifies needs the owner's own `COSTIQ-OWNER-DECISION` comment and an advisory review (docs/cio-readiness/cost-iq/METHODOLOGY-GOVERNANCE.md, section 4). Those paths include the shared claims register, the report checks and the shared report model. Claude never posts the decision. To keep these pull requests rare, Well-Architected IQ formats its own maturity scores instead of extending the shared report model, and batches claims changes.
