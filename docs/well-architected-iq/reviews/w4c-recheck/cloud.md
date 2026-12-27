# W4c re-check: Cloud and Modernization practice lead

Re-checked 23 Dec 2026. This is advice to the product owner, not a sign-off.

**Basis.**
- The review pack rendered from commit 26e1850 with the internal-pilot marking (`w4c/after/`).
- Page text was re-extracted from the PDFs into `w4c/recheck/txt/`. Three `*.layout.txt` files in `after/` (ws2-consultant, ws4-consultant, ws5-client) are older than their PDFs, so page references below use the fresh extracts.
- Code read: `plan.ts`, `report.ts`, `catalogue/delivery.json` (1.1.0, draft), `offerings/well-architected-iq.json`, `playbook/well-architected-iq.json`, claims CLM-WAF-091 to 097, and `report/pdf.ts`.
- Provider pages were fetched on 23 Dec 2026 (see Sources).

## 1. Verdicts on my original findings

### Must-fix items from my W4c review

| # | Original finding (consolidated ID) | Verdict | Evidence |
|---|---|---|---|
| 1 | "What to improve" printed the next anchor; bare "Plus …" cells; question text leaked on Unknown (B1) | **Fixed** | The WS2 client section 3 (p.5) prints the library `action`. There are no "Plus " cells in the WS2 or WS10 client. WS5 prints `unknownAction` (p.4–7). This exposed a new problem: the gap titles contradict the current state printed beside them (N2) |
| 2 | Critical findings started in month 6 or 13 (A1, J2) | **Fixed**, with one part missing | REL-04 starts in quarter 1 in WS2 (p.16), WS4 (p.2) and WS10 (p.11). REL-04 depends on REL-01 only (`delivery.json`). Dependency timing uses the lower duration (`plan.ts` line 123). The roadmap wording is now "Severity sets the earliest wave; a prerequisite can delay the full fix" (WS2 p.15). **Missing:** the re-test after REL-11 that I proposed (S1) |
| 3 | Unknown answers planned as remediation (A3) | **Fixed** in the plan | Unknowns get effort S, no dependencies, Now or Next, and no quick-win label (`plan.ts` lines 87, 105, 120–126). The WS5 backlog shows "Find out first" and maps to Evidence and discovery. Presentation gaps remain (S4) |
| 4 | Starts past month 18 filed silently under Later (A2) | **Fixed** (no scenario tests it) | `beyondHorizon` (`plan.ts` line 136) and the "Beyond month 18" row (`report.ts` line 363). No scenario starts after quarter 4 |
| 5 | Rows split by cloud had no cloud name (A6) | **Partly fixed** | The full roadmap rows name the cloud (WS2 p.15–18). The medium and low lists do not, so the same reference shows up in two waves with no cloud named (S5). The merged rows also overstate severity on one cloud (N4) |
| 6 | WS5 SOW proposed all eight offerings (G1) | **Regressed in the PDF** | The mapping is right: the client edition shows Evidence and discovery only (WS5 client p.14). But the SOW table is missing from the PDF. `ws5-sow.pdf` page 2 is blank, and so are consultant Appendix G pages 30–31 (N1) |
| 7 | SOW scopes contradicted the plan; advisory review shown as closing REL-02, -03 and -11 (G2) | **Partly fixed** | Landing zone and security posture are phased. Recovery capability build (Resilience Engineering) now serves REL-02, -03, -11 and -12 (WS2 SOW p.2). Infrastructure as code (8–16 weeks) and the cost sprint (6–8 weeks) are still not phased (S7) |
| 8 | GCC bank had no Sovereign IQ route (C4) | **Fixed** | WS4 routes to Sovereign IQ with the Gulf caveat (consultant p.3–4). WS2 recorded no overlay and now has no Sovereign IQ route (client p.19). The SOW route line lacks the caveat (S8) |
| 9 | AWS OPS-01 claimed tag policies "enforce" the tag (F1) | **Fixed** | Playbook `PB.WAF.OPS-01.aws.platform`, checked against AWS (section 2). No scenario in the pack renders it (M5) |
| 10 | SOW cited a personal GitHub repository (D3) | **Fixed** | All four SOWs cite "LTM method note (available on request)" and name findings, with no plan IDs |

### Should-fix items from my W4c review

| Original item | Verdict | Evidence |
|---|---|---|
| Cross-cloud dependencies (A5) | **Fixed** (stricter than I asked) | `shareCloud` in `plan.ts` line 102. Every dependency now needs a shared cloud, process controls included. That is acceptable |
| Quick wins in month 4 or 10 (A4, J3) | **Fixed** | WS2 F-11, F-12, F-13, F-14 and F-16 start in quarter 1 and are marked Yes. F-15 has a prerequisite and correctly loses the label (p.11–12) |
| Summary misses the per-cloud split (E2) | **Fixed** | "By cloud: AWS 2.8 of 4; Microsoft Azure 0.8 of 4", and spend shares of 60% and 40% (WS2 p.3) |
| Caps missing from Appendix B (E1) | **Fixed** | The assumption register lists the strict recovery cap, stacked caps and the weakest-cloud rule (WS5 p.25). I did not re-audit Appendix D |
| Labels (B6) | **Fixed** | "Cap not reached" and "No capping control below target" (WS2 p.4). Quick win has its own column. The WS5 "client's word" line is gone. "Tied" is not exercised by any scenario |
| Heat map (H6) | **Partly fixed** | Three tones and a combined column. The WS2 map still breaks across pages 3 and 4 |
| URL slugs as labels (C7) | **Fixed** | No slug labels in WS2 Appendix B |
| SEC-12 AWS, SEC-09 Azure, SEC-02 GCP and AWS, SEC-07 Azure (F2–F5) | **Fixed** | See section 2 |
| Offerings: RACI on a run service, "LTM" in the outline, practice names (G3) | **Fixed**, practice names only partly | OPS-02, -06 and -09 map to Operating model and readiness. The outline says "suppliers". Resilience implementation sits under Resilience Engineering. The recovery-objectives and DR-test work under Workload architecture review is still "Cloud Architecture" (M7) |
| COST-01 milestone (G4) | **Fixed** | "At least 85% of cloud spend is allocated to accountable owners" (WS10 p.11) |
| Executive brief layout | **Fixed** | 4 pages. A coverage box on page 1. A three-row roadmap table. The heat map is collapsed to one line (WS4 consultant p.1–4) |

### Owner decisions D1–D7 (built as J1, J3, J6, J10–J12)

- **D1 (merge rows).** Built, but merged rows take the highest severity across clouds (N4).
- **D2 (shorter body).** Built. The WS2 body is p.3–22.
- **D3 (quick wins in Now).** Built.
- **D4 (capacity warnings).** Built, but per-cloud rows are counted twice (M8).
- **D5 (other platforms).** Kept as "public cloud only".
- **D6 (third-party options).** Deferred to W4d.
- **D7 (modernisation pull-through).** Built as the Modernization IQ route (WS2 p.19).

## 2. Playbook F1–F5 and claims CLM-WAF-091 to 097

Each claim was checked against the provider page on 23 Dec 2026.

| Claim / entry | Verdict | What the provider page says |
|---|---|---|
| CLM-WAF-091, AWS OPS-01 | **Correct** | Tag policies page: "Untagged resources or tags that aren't defined in the tag policy aren't evaluated for compliance." The examples page (Example 4) shows `report_required_tag_for`. It says the IaC deployment "will fail or generate a warning", with the CloudFormation hook, the Terraform provider and Pulumi. The SCP part rests on CLM-FIN-088, which says AWS suggests pairing tag policies with SCPs. Caveat: see M4 |
| CLM-WAF-092, AWS SEC-12 (S3) | **Correct** | S3 policies page: "specify whether to enable or disable all four Block Public Access settings". It also lists "Override protection: Prevents account-level modifications" |
| CLM-WAF-093, AWS SEC-12 (snapshots) | **Correct** | EC2 policy syntax page: `block_all_sharing` makes snapshots "already publicly shared … treated as private". Under `block_new_sharing`, they "remain publicly available". Also: "Account administrators will not be able to modify the value" |
| CLM-WAF-094, Azure SEC-09 (Entra logs) | **Correct** | Diagnostic settings send sign-in and audit logs to Log Analytics. Needs at least the Security Administrator role. Page updated 7 Dec 2026 |
| CLM-WAF-095, Azure SEC-09 (Defender) | **Correct** | Overview: CWPP "defends workloads such as virtual machines (VMs), containers, storage, databases, and serverless functions from threats". Page updated 10 Aug 2026 |
| CLM-WAF-096, GCP SEC-02 | **Correct**, but needs dates (M3) | The 2SV requirement is phased in. Enterprise Cloud Identity accounts without SSO are covered "on or after October 20, 2026". The date for federated (SSO) accounts is "To be announced", and they rely on the IdP's 2SV. The playbook's "conformance log" check is right: conformance logs started recording on 1 Aug 2026 |
| CLM-WAF-097, Azure SEC-07 | **Correct** | "When creating a storage account using PowerShell, Azure CLI, or an Azure Resource Manager template, the MinimumTlsVersion property is not set by default". Page updated 26 Oct 2026 |
| AWS SEC-02 (F5) | **Correct** | The verification now requires phishing-resistant MFA at the IdP |

## 3. New issues introduced by the fixes

### Must fix before client use

- **N1. The WS5 SOW table is missing from the PDF.**
  - **What is wrong.** `ws5-sow.pdf` page 2 is blank. Consultant Appendix G (p.30–31) is blank too. The table has one Evidence and discovery row whose findings cell lists 56 names. That row is taller than a page.
  - **Cause.** `report/pdf.ts` line 81 sets `dontBreakRows: true`, and pdfmake drops a row it cannot fit.
  - **Why the tests miss it.** They check the document model, not the PDF.
  - **Fix.**
    - Let SOW rows break across pages, or list references as ranges ("F-01 to F-56").
    - Add a test that extracts the PDF text and checks that every SOW offering name appears.
  - **Wider risk.** This is the shared renderer (S4), so other long cells in any accelerator can vanish the same way.
  - **Scope.** This also blocks pilot use of the SOW on mostly-Unknown assessments.
- **N2. Gap titles contradict the current state printed in the same row.**
  - **Examples** (WS2 client p.5):
    - F-60 "Provider support and health alerts do not match workload criticality", beside "level 2: Support tier matched to criticality on every account running critical workloads".
    - F-17 "Responsibilities … are not mapped", beside AWS "level 2: A responsibility matrix covers internal teams and suppliers".
    - F-30 and F-45 have the same problem.
  - **Rule.** A gap title must be true at every level below target, because a level-2 client sees it.
  - **Fix.** Section 4 gives 45 replacement titles.
- **N3. Unknown answers carry gap titles that assert a gap as fact.**
  - **Examples.** WS5 page 3 reads "Critical: F-05 Storage or snapshots can be exposed to the public by mistake (AWS). Unknown: the client could not say". WS10 F-03 and F-04 do the same.
  - **Fix.** For find-out items, the report should show "Not confirmed: " plus the control title (for example "Not confirmed: no storage or snapshots are exposed to the public by mistake"). This is a report change, not a library change.
- **N4. Merged rows state the wrong severity for one cloud.**
  - **Examples.** The WS2 top risks (p.3) and priority list (p.11) read "Critical: F-01 Storage or snapshots … (Microsoft Azure and AWS)" and "F-03 Sign-in … (Microsoft Azure and AWS)". The backlog shows SEC-12 and SEC-02 on AWS as Medium, starting in quarter 2.
  - **Fix.** Name only the clouds at that severity, or print "Critical on Azure; Medium on AWS".

### Should fix

- **S1. REL-04's full fix is planned before the recovery strategy exists.**
  - **Examples.**
    - WS2: F-06 (REL-04, Azure) runs from quarter 1 for 2–4 months to "met the objectives". F-09 (REL-11, Azure) also starts in quarter 1 but runs 4–9 months.
    - WS10: F-02 starts in quarter 1, while F-25 (REL-11) starts in quarter 2.
  - **Consequence.** A CIO will ask how a test can meet the objectives before the strategy that meets them is built.
  - **Fix.** Change the REL-04 action to the wording in section 4, which adds a re-test after the recovery strategy changes. As a further option, when REL-11 is a gap on the same cloud, label the REL-04 milestone "baseline now, re-test after the recovery strategy is in place".
- **S2. The interim step is shown when the full fix also starts in quarter 1.**
  - **Examples.** WS2 F-06, F-09 and F-10 read "First step now: … The full fix follows from quarter 1."
  - **Fix (rule).** Use the interim only when `fullFixMonth` falls after month 3.
  - **Fix (punctuation).** There is also a missing full stop: "record what it achieved The full fix…". Add "." after the action in `report.ts` line 374.
- **S3. Latent plan bug.**
  - **What is wrong.** A Critical item with an interim step gets `startMonth = 1` (`plan.ts` lines 129–131). Its dependents then compute `ready` from that month 1 (line 123), not from `fullFixMonth`. Today only REL-12 after REL-11 is affected, and the quarter does not move. A longer wait would schedule dependents before their prerequisite's full fix.
  - **Fix.** Use `p.interim?.fullFixMonth ?? p.startMonth` at line 123, and make the report check use the same rule.
- **S4. Find-out rows are presented inconsistently.**
  - **Examples.**
    - The WS10 roadmap (p.11) shows "Quarter 2, 1–1 months".
    - The discovery plan and assumption register say "1–2 weeks", and the backlog says "Under 1".
    - The milestone and KPI columns show the full fix's milestone, for example "A written security baseline is measured continuously…" for a find-out task (WS10 p.11, WS5 backlog).
  - **Fix.** Show "1–2 weeks". For find-out items, use the milestone "Current position recorded with evidence, and the control scored".
- **S5. The medium and low lists name no cloud.**
  - **Example.** In WS2 (p.17–18), F-01, F-03, F-05, F-07 and F-09 appear in Now and again in Next. F-30 to F-38 appear in Next and again in Later. No cloud is named in the repeats.
  - **Fix.** Add the cloud in brackets.
- **S6. The Resilience IQ route says "below target" when nothing is known.**
  - **Example.** WS5 page 14. The text comes from the offerings route `purpose`. The plan's reason says "below target or not confirmed".
  - **Fix.** Change the offerings text to "are below target or not confirmed".
- **S7. Two SOW scopes are still not phased (G2).**
  - **Infrastructure as code and delivery pipelines** is "8–16 weeks" but serves AUTO-01 and AUTO-06, both L (4–9 months).
  - **The cost optimisation sprint** is "6–8 weeks" but serves COST-01, COST-07, SUS-03 and SUS-04, all M (2–4 months) (WS2 SOW p.2).
  - **Fix.**
    - IaC: "Phase 1, 8–16 weeks: modules, pipelines and import for the first workloads; the rest of the estate follows in planned waves".
    - Cost: "Phase 1, 6–8 weeks: allocation, budgets and quick savings; unit costs and retention follow".
- **S8. The SOW routes a GCC bank to Sovereign IQ with no caveat.**
  - **Example.** "Routed to other accelerators: Resilience IQ; Sovereign IQ." (WS4 SOW p.1).
  - **Fix.** Append "(does not yet cover Saudi Arabia, the United Arab Emirates or Qatar)".
- **S9. AUTO-07 and AUTO-08 plan for level 3, but their target is level 2.**
  - **What is wrong.** The targets are set in `engine-rules.json` `targetLevel.byControl`. Yet the actions and milestones are the level-3 anchors.
  - **Also.** The rules note calls AUTO-07 "self-healing remediation", which is AUTO-05's subject. Confirm which control the level-2 target was meant for.
  - **Fix.** Section 4 gives the wording.

### Minor

- **M1. AWS SEC-12 lists a redundant option.** "Service control policy denying changes to the setting" is no longer needed. Both the S3 policy and the EC2 declarative policy already stop account-level changes (sources in section 2). Drop it, or mark it "only where these policy types are not enabled".
- **M2. Azure SEC-09 action wording.** "… and Microsoft Entra sign-in and audit logs to a central workspace by policy" reads as if Azure Policy deploys the Entra logs. They use the tenant's diagnostic setting. Proposed: "Send activity logs from every subscription to a central workspace by Azure Policy, add the Microsoft Entra sign-in and audit logs through the tenant diagnostic setting, turn on the Defender for Cloud threat-protection plans, and run Microsoft Sentinel over the workspace."
- **M3. CLM-WAF-096 needs its dates.** Add: "phased in; enterprise accounts without single sign-on from 20 October 2026; the date for federated accounts is to be announced". This follows the date-sensitivity rule.
- **M4. AWS OPS-01 SCP scope.** Add "for create actions that accept tags in the request". An SCP on `aws:RequestTag` cannot block services that do not support tag-on-create. This is my judgement. The AWS page fetches did not render the condition-key entry, so the exact wording is UNSOURCED. The Service Authorization Reference for each service would settle it.
- **M5. Some fixes are not exercised by the pack.** No scenario renders AWS OPS-01 (F1) or any GCP entry (F4). Add a GCP scenario, or a unit test that renders these entries.
- **M6. Playbook rule text contradicts B7.** It still says "the client can re-run the collector to show the fix" (`playbook/well-architected-iq.json` line 5).
- **M7. Practice names.** Workload architecture review (which serves REL-01 and REL-04) and Evidence and discovery are "Cloud Architecture". Cybersecurity, Cloud Operations and Platform Engineering are not in the framework list. The owner should confirm whether that list is open; otherwise move recovery work to Resilience Engineering.
- **M8. Capacity warnings double-count.** One control on two clouds counts as two actions for the same owner. For example, WS2 shows "Chief information security officer has 8 actions starting in quarter 2".
- **M9. WS5 repeats itself.** The priority list (p.8–11) and the discovery plan (p.11–13) repeat the same 56 rows. In the discovery layout, drop the priority list.
- **M10. The cap column still reads as praise.** "Held by a cap" lists control titles, for example "At most 1.5 of 4: People sign in through a central identity provider with strong authentication" (WS2 p.4). B2 was not applied there; use the gap titles.
- **M11. Confirmed gaps ignore Unknown prerequisites.** A confirmed gap whose prerequisite is Unknown starts without waiting (`plan.ts` line 105). Consider waiting for the one-month find-out.

## 4. Delivery library 1.1.0: texts that need changing

I read all 73 records: each `gap` and `action`, and the 30 `interimAction` texts. I compared each with the level-2 and level-3 anchors and the target level. Only texts that need changing are listed.

### 4a. Gap titles: 45 to change (N2)

Each replacement is true at every level below target.

| Control | Current | Proposed |
|---|---|---|
| OPS-01 | Workloads and accounts lack a named owner | Ownership is not recorded in the cloud for every production workload and account |
| OPS-02 | Responsibilities across teams, suppliers and providers are not mapped | Responsibilities are not mapped for each cloud service across teams, suppliers and providers |
| OPS-03 | Logs, metrics and traces are not collected centrally or correlated | Logs, metrics and traces are not correlated across services in one place |
| OPS-05 | Production changes are not small, checked and reversible | Production changes do not ship in small steps with automated health checks |
| OPS-07 | The cloud estate does not sit in a governed landing zone | The landing zone does not cover every account with shared services held centrally |
| OPS-08 | Operations are not measured and improved | Operational measures are not reviewed with the business and used to plan improvements |
| OPS-09 | Provider support and health alerts do not match workload criticality | Provider health events do not reach on-call, or support and escalation do not match workload criticality |
| SEC-01 | No security baseline is measured across the clouds | The security baseline is not measured continuously in every account and cloud |
| SEC-02 | Sign-in is not central, or strong authentication is not enforced for everyone | Not everyone signs in centrally with phishing-resistant MFA, or long-lived user keys remain |
| SEC-05 | Networks are flat or exposed to the internet | Network exposure is not fully controlled at internet entry points and platform services |
| SEC-07 | Sensitive data is not encrypted under keys you control, or transit is not protected everywhere | Sensitive data is not encrypted under customer-managed keys, or transit is not protected everywhere |
| SEC-09 | Audit logging and threat detection do not cover the whole estate | Audit logs and threat detections are not complete, protected and monitored across the estate |
| SEC-11 | Security checks are not built into development and the software supply chain | Security scanning and release gates do not cover every pipeline |
| REL-05 | Workloads do not scale with demand automatically | Not every critical tier scales automatically and has been load-tested to peak |
| REL-06 | Service quotas and limits are not monitored with headroom | Quotas are not alerted before limits, or recovery-region quotas are not sized for failover |
| REL-07 | Dependencies and failure modes are not mapped | Failure modes of critical workloads are not analysed and designed for |
| REL-09 | Resilience is not tested by injecting faults | Fault injection is not run regularly, including in production |
| REL-10 | Concentration on one provider or region is not assessed, and exit is not planned | Exit plans for critical services are missing, or concentration on one provider or region is not assessed |
| PERF-01 | Performance targets are not set for critical user journeys | Performance targets are not set and measured for every critical user journey |
| PERF-02 | Service and architecture choices are not tied to workload needs | Service and pattern choices are not documented and reviewed for every critical workload |
| PERF-04 | Data stores are not designed or tuned for how they are used | Data stores are not tuned and monitored for query performance |
| PERF-06 | Performance is not tested before release | Performance tests do not run in pipelines with pass or fail against targets |
| PERF-08 | Capacity is not planned ahead of known demand | Capacity for known demand is not forecast and reserved, including scarce types |
| COST-01 | Cloud spend is not allocated to accountable owners | Less than 85% of cloud spend is allocated to accountable owners |
| COST-02 | Budgets, forecasts and anomaly alerts are missing | Not every owner has a budget with alerts, or anomaly detection does not cover every account |
| COST-03 | Commitment discounts do not cover steady usage | Commitment discounts are not managed against written coverage and utilisation targets |
| COST-04 | Idle and orphaned resources are not removed regularly | Idle and orphaned resources are not removed at least monthly |
| COST-06 | Storage is not tiered or expired by policy, and data transfer is not watched | Tiering and expiry policies do not cover every store, or transfer flows are not reviewed |
| COST-07 | Cloud spend is not linked to business value | Unit costs are not defined and trended for every key product |
| COST-08 | Cost is not part of architecture decisions | Cost estimates are not required for every new workload and major change |
| SUS-01 | Region choices do not weigh carbon | Carbon is not weighed in region choice for new workloads, or existing workloads are not reviewed |
| SUS-02 | Utilisation of production compute is not targeted | Utilisation targets are not set and tracked for every production workload |
| SUS-05 | Cloud emissions are not measured or reported | Cloud emissions are not measured for every cloud, or not reported to leadership |
| AUTO-01 | Infrastructure is not defined in code | Less than 90% of infrastructure is defined in code |
| AUTO-02 | Applications and infrastructure do not ship through automated pipelines | Not every application and infrastructure change ships through a pipeline with short-lived credentials |
| AUTO-03 | Guardrails are not enforced as policy as code | Guardrails are not applied across all accounts as versioned policy as code |
| AUTO-04 | Configuration drift is not detected or corrected | Configuration drift is not detected continuously and corrected through code |
| AUTO-05 | Routine operations and known failures are handled by hand | Known failures are fixed by hand, not remediated automatically |
| AUTO-06 | Teams cannot provision approved patterns themselves | Self-service paths with guardrails do not cover most needs |
| AUTO-07 | Operational events are not correlated with machine learning | Anomaly detection is not applied to key operational metrics (target is level 2) |
| AIR-01 | Data for AI is not governed, catalogued or of known quality | Data sets used by AI are not catalogued and owned, or lack quality measures and lineage |
| AIR-03 | Where models run, and what happens to the data, is not controlled | Private network paths and a review of what AI services store are missing for sensitive use |
| AIR-06 | AI applications lack guardrails and misuse testing | Not every production AI application has guardrails and misuse testing |
| AIR-07 | AI risk is not governed through a recognised framework | The AI risk framework is not applied to every use case, or the inventory does not match the cloud |
| AIR-08 | AI costs are not visible per use case | AI costs are not allocated per use case with cost per request known |

The other 28 gap titles are accurate at every level below target.

### 4b. Actions: 7 to change (and 2 milestones)

| Control | Proposed action | Why |
|---|---|---|
| OPS-01 | Publish an owner tag standard, record an owner for every production account, apply the tag to every production resource that supports tags, and report untagged resources weekly | The gap names accounts too. Not every resource type can be tagged |
| OPS-09 | Match provider support plans to workload criticality, route provider health events to the on-call team, and agree a provider escalation path | Level 3 includes the escalation path |
| SEC-05 | Segment networks, close management ports to the internet, use private endpoints for platform services, and put web-application and DDoS protection on internet entry points | Level 3 includes private endpoints |
| SEC-09 | Send audit and sign-in logs from every account to a central store that workload administrators cannot change, turn on threat detection in every account, and have a monitored team triage the detections | The current action assumes detection is already on, and omits protection of the logs (level 3) |
| REL-04 | Run an end-to-end disaster recovery test against the recovery time and point objectives at least yearly, fix the gaps it finds, and re-test after the recovery strategy changes | S1. AWS REL13-BP03 asks for regular testing of the recovery you have |
| AUTO-07 | Turn on anomaly detection for key operational metrics and route it to the on-call team. **Milestone:** Anomaly detection runs on key operational metrics and reaches the on-call team | The target is level 2 (S9) |
| AUTO-08 | Limit AI assistants and agents in operations to read-only or suggestion use by permission; where one must make changes, give it its own scoped identity, log every action and require human approval for production changes. **Milestone:** AI assistants and agents in operations are read-only by permission, or have their own scoped identity, logged actions and human approval for production changes | The target is level 2 (S9) |

The other 66 actions are accurate and can be carried out on every listed cloud.

### 4c. Interim actions: 4 to change

| Control | Proposed interim action | Why |
|---|---|---|
| REL-11 | Record the current recovery set-up of each critical workload and the recovery time and point it can achieve, ready to compare with the objectives once they are agreed | The interim runs only while REL-01 (agreed objectives) is unmet, so "the agreed objectives" do not exist yet (WS2 F-09, p.16) |
| SEC-10 | With legal and compliance, record the regulator notice deadlines that apply and who must act on each | Deciding which deadlines apply is a legal judgement, and H2 says deadlines are not assessed here |
| COST-07 | Choose one key product and estimate its unit cost from the spend that can already be attributed to it | The interim runs while allocation (COST-01) is below target |
| AUTO-06 | Publish templates for the two most requested patterns, deployed through an existing pipeline where one exists | AUTO-02 (pipelines) is not a prerequisite, so a pipeline may not exist |

The other 26 interim actions can start before their prerequisite and are accurate.

## 5. Verdict

**The consultant edition is fit for an internal pilot**, with two warnings to the pilot consultant:
- on a mostly-Unknown assessment, the SOW table can vanish from the PDF (N1), so read the SOW from the screen or the client "How LTM can help" until it is fixed;
- read the merged-cloud severity lines with care (N4).

The plan now keeps its own rules. Critical findings and quick wins start in quarter 1, dependencies share a cloud, and Unknowns become short find-out tasks. F1–F5 and the seven new claims are correct against the provider pages I checked today.

**What blocks release of the delivery library is the text, not the structure.**
- 45 gap titles contradict a level-2 client's current state, and they print beside it (N2).
- 7 actions and 4 interim actions need the changes in section 4. That includes AUTO-07 and AUTO-08, which plan beyond their level-2 target.
- The REL-04 action needs the re-test after the recovery strategy changes (S1).

When those are made, I would advise the owner to release 1.1.x. That release does not open client use by itself. Before any client edition, the report also needs:
- the "Not confirmed" titles for Unknowns (N3);
- per-cloud severity in merged rows (N4);
- the SOW rendering fix (N1).

Counsel and W4d remain gates as recorded.

## Sources (all checked 23 Dec 2026)

- AWS Organizations, tag policies: https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_tag-policies.html
- AWS Organizations, tag policy syntax and examples (Example 4, `report_required_tag_for` and IaC enforcement): https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_example-tag-policies.html
- AWS Organizations, Amazon S3 policies: https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_s3.html
- AWS Organizations, EC2 policy syntax and examples (snapshot block public access): https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_ec2_syntax.html
- AWS Organizations, SCP examples (index; links to the aws-samples repository): https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps_examples_general.html
- AWS REL13-BP03, test disaster recovery (from the original review): https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_planning_for_recovery_dr_tested.html
- Microsoft Entra, integrate logs with Azure Monitor logs: https://learn.microsoft.com/en-us/entra/identity/monitoring-health/howto-integrate-activity-logs-with-azure-monitor-logs
- Microsoft Entra, activity log integration options: https://learn.microsoft.com/en-us/entra/identity/monitoring-health/concept-log-monitoring-integration-options-considerations
- Microsoft Defender for Cloud overview: https://learn.microsoft.com/en-us/azure/defender-for-cloud/defender-for-cloud-introduction
- Azure Storage, enforce a minimum TLS version: https://learn.microsoft.com/en-us/azure/storage/common/transport-layer-security-configure-minimum-version
- Google Cloud, 2-step verification requirement: https://docs.cloud.google.com/docs/authentication/mfa-requirement
