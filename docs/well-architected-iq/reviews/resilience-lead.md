# Well-Architected IQ W1: Reliability pillar review (resilience-lead)

**Date:** 20 Dec 2026  **Reviewer:** `resilience-lead` (AI practice-lead agent; advises, does not sign off)  **Catalogue:** 0.1.0, status `draft`  **Scope:** REL-01 to REL-10, OPS-04, OPS-09, plus overlaps with other pillars that touch them.

Files read: `docs/well-architected-iq/PROPOSAL.md`, `docs/well-architected-iq/W1-CATALOGUE.md`, `packages/engine-core/src/accelerators/well-architected-iq/catalogue/{pillars,controls,questions,mappings}.json`, `.../well-architected-iq/catalogue.ts`, `resilience-iq/knowledge/{question-bank,scoring-model,decision-tree,patterns}.json`, `packages/engine-core/src/report-checks/banned-phrases.json`, `packages/engine-core/src/accelerators/sovereign-iq/v4/question-bank.json` (X1, X2).

## Verdict

**Not ready.** The ten REL controls cover the AWS, Azure, Google Cloud and OCI reliability basics in clear language, and the executive picks (REL-01, REL-03, REL-04) are the right ones. But the pillar does not deliver its own stated edge. PROPOSAL section 4 says P3 goes deeper with "recovery objectives checked against the architecture actually deployed, and multi-region design", yet no control asks which recovery strategy is deployed or whether it can meet the objectives. Nothing covers recovery that depends on the thing that has failed: the region's control plane, the identity provider, production credentials, or keys and configuration held in the failed region. Resilience IQ applies critical-gap penalties to both gaps (`scoring-model.json`, `critical_gap_penalties`: "critical recovery relies on the same failure domain as production", 10, and "identity/control plane compromise can block recovery…", 8).

REL-03 also weakens the meaning of the Resilience IQ questions it adapts. It treats "a separate account **or region**" as isolation, but a cross-region copy in the same account can still be deleted with production credentials, which is the case AF-CY-01 tests and AWS REL09-BP05 names as an anti-pattern. Three questions (REL-03, REL-04, OPS-09) have options that leave real cases with no answer.

With the nine must-fix items applied (two new controls, REL-11 and REL-12, plus the rewrites below), I would expect to recommend **approve with changes**.

**Counts:** must fix 9, should fix 12, consider 9 (30 findings).

## Findings

Severity: **must fix** blocks release; **should fix** before W2 golden outputs; **consider** is a recommendation the owner may decline. Each "proposed change" can be applied as written. Long texts are in the appendices.

| ID | Control | Severity | Issue | Proposed change |
|---|---|---|---|---|
| RL-01 | REL (new REL-11) | must fix | **No control checks the deployed recovery strategy against the objectives.** PROPOSAL section 4 (P3) claims it. AWS REL13-BP02 ("Use defined recovery strategies to meet the recovery objectives") and Azure RE:09 ("DR plans that align with the recovery targets") both treat it as a basic. Resilience IQ's own logic is built on it (`decision-tree.json` BR-02 to BR-07 rule out patterns by RTO and RPO). Without it, a workload with a 15-minute RTO and backup-and-restore DR can score well on REL-01, REL-03 and REL-04. Cross-region data replication, capacity in the recovery location and failback are also missing. | Add **REL-11 "Recovery strategy matches the objectives"** (Appendix A.1: control, question, mapping). Weight 3, scope both, workshop. Add `"REL-11"` to `pillars.json` REL controls after REL-04. In W2, add a consistency rule that reuses Resilience IQ's pattern elimination (BR-02, BR-03, BR-07) so the two modules never disagree (see RL-30). |
| RL-02 | REL (new REL-12) | must fix | **Nothing covers recovery that depends on the failed domain:** control-plane actions during recovery, static stability, an identity recovery path independent of the primary IdP, or keys, secrets, infrastructure code and configuration held outside the failure domain. These are cloud reliability basics: AWS REL11-BP04 "Rely on the data plane and not the control plane during recovery", REL11-BP05 "Use static stability to prevent bimodal behavior", REL13-BP04 "Manage configuration drift at the DR site or Region". They are also Resilience IQ questions AF-DR-04, AF-CL-02, AF-OP-03, AF-CL-04, EX-19 and AF-CY-03. SEC-02 covers break-glass lock-down, not recovery when the IdP is down or compromised. | Add **REL-12 "Recovery does not depend on what has failed"** (Appendix A.2). Weight 2, scope both, workshop, rating. Add `"REL-12"` to `pillars.json` after REL-11. |
| RL-03 | REL-03 | must fix | **The isolation test is wrong, and the adaptation changes the meaning of its source.** The statement accepts "copied to a separate account **or region**". A cross-region copy in the same account is not isolated from production credentials. Resilience IQ AF-CY-01 ("Can attackers modify, encrypt or delete backup infrastructure using production credentials?") would answer "Yes" for that design, while REL-03 scores it at level 3. "Retention lock" is also not qualified: AWS Vault Lock governance mode and an Azure immutable vault that is *Enabled* but not *Locked* can both be removed by privileged users. AWS REL09-BP05 lists both as anti-patterns ("same identities that administer production"; immutability "without deletion protection"), and requires recovery points to be checked for safety. | Replace the REL-03 `title`, `statement`, `whyItMatters` and `maturity` with Appendix B.1. Move the cross-region copy into REL-11, which is about DR, not cyber isolation. Keep weight 3, executive. |
| RL-04 | REL-03-Q1 | must fix | **Options leave real cases unanswered and are not cumulative.** For example: isolated and locked but never restore-tested (fits none of o1 to o3); manual backups with tested restores; automated, tested, same-account. Resilience IQ EX-09 scores "locked but restore not proven" (60) and "restore proven but not locked" (55) about equal, so neither should drop to level 1. | Replace the options with Appendix B.2. Add `help`: "Choose the highest option whose every condition holds…" (text in B.2). The labels avoid the banned forms of "immutable" and "recoverable". |
| RL-05 | REL-04-Q1 | must fix | **There is no option for "tested in the last 12 months, but missed the objectives".** That is a common result and the case Resilience IQ flags as `recovery_capability_gap` (BR-08). "End to end" is not defined, and in estate scope it is unclear whose test counts ("a critical workload"). | Replace the options and anchors with Appendix B.3, and add the `help` text there (defines end to end; estate scope answers for the least-tested critical workload). In W2, add a follow-up question that separates "old test" from "recent test, objectives missed" and raises the capability-gap flag. |
| RL-06 | REL-10 | must fix | **Unsourced regulatory claim.** `whyItMatters` says "Regulators in several markets now expect concentration and exit risk to be understood and managed", with no claim ID or source. Under FRAMEWORK area 8 an unsourced claim must be removed or sourced. | Replace `whyItMatters` with: "A regional outage or a provider failure can stop every service concentrated on it at once. In the EU, financial entities must assess ICT concentration risk and keep exit strategies for ICT services supporting critical or important functions (DORA, Regulation (EU) 2022/2554, Articles 28(8) and 29, applicable from 17 January 2025)." Register it as a claim (for example CLM-WAF-005, owner `resilience-lead`, counsel review in W5). UK (PRA SS2/21) and GCC equivalents are **UNSOURCED** in this review: the Bank of England site could not be reached from this session. Add them only in W5, after sourcing. |
| RL-07 | REL-02 | must fix | **It treats fault domains as equal to zones.** "Across more than one availability zone **or fault domain**" lets an Azure availability set or an OCI fault-domain spread count as surviving zone loss. Microsoft: availability sets "are still susceptible to certain shared infrastructure failures, such as datacenter-level network outages". Oracle: a fault domain is "a grouping of hardware and infrastructure **within** an availability domain". | Statement: "Critical tiers run across at least two availability zones, with no single-zone component that stops the service. Where a region has only one zone (for example single-availability-domain OCI regions), spread across fault domains counts as partial protection only: fault domains and Azure availability sets protect against hardware failure, not the loss of a data centre." Anchor 1 and option o1: "Some tiers multi-zone with single points remaining, or spread only across fault domains or availability sets". Anchor 4 and o4: "Zone loss handled automatically within the workload's objectives, verified by tests" (replaces the absolute "without customer impact"). |
| RL-08 | REL-01 | must fix | **It records whether objectives exist, not what they are or which workloads are critical.** REL-11 (RL-01) cannot be checked without the RTO and RPO band, and nothing in the catalogue defines "critical workload". The adaptation of EX-03 and EX-04 keeps Resilience IQ's scoring principle ("a defined objective is a business requirement, not a capability", `scoring-model.json` EX-03 note), which is correct, but drops the values. | (a) Statement: "Every workload is tiered by business criticality, and each critical workload has a recovery time objective and a recovery point objective agreed with the business, based on the impact of disruption." Anchor 3: "Workloads tiered; objectives agreed for all critical workloads, based on business impact". Add Azure link RE:02 "Identify and rate user and system flows" (`https://learn.microsoft.com/en-us/azure/well-architected/reliability/identify-flows`; existence not checked in this review, so W1 link verification applies). (b) In W2, allow an **unscored context capture** on REL-01-Q1, for example `"context": [{"id":"rto","options":["<15 minutes","15-60 minutes","1-4 hours","4-24 hours",">24 hours","Unknown"]},{"id":"rpo","options":["Near-zero","<15 minutes","15-60 minutes","1-4 hours","4-24 hours",">24 hours","Unknown"]}]`. These are Resilience IQ EX-03 and EX-04's bands, verbatim. This needs a `catalogue.ts` schema change, because the check allows only one question per control. Owner decision D1. |
| RL-09 | OPS-09-Q1 | must fix | **The options mix two independent things, support plan and notification routing, and are not cumulative.** For example, routed to on-call with basic support fits no option; matched support with a mailbox fits o2 or o1. | Replace the options and anchors with Appendix B.4 and add the `help` text there. |
| RL-10 | REL-01-Q1 | should fix | **The options overlap.** "Set by IT only" (o1) and "Agreed for some" (o2) are both true when IT set objectives for all workloads and the business agreed some. o3 drops "based on business impact", which anchor 3 requires. "Some critical workloads" has no meaning in workload scope. | Options: o0 "No recovery objectives"; o1 "Objectives exist but were set by IT without business agreement"; o2 "Agreed with the business for some critical workloads"; o3 "Agreed with the business for all critical workloads, based on business impact"; o4 "Plus reviewed after major changes and used to choose and fund the recovery design". `help`: "Choose the highest option whose every condition holds. In workload scope, choose o2 if the objectives are agreed with the business but not based on an impact assessment." |
| RL-11 | REL-04 | should fix | "At least yearly" is a constant with no claim ID. | Register **CLM-WAF-004** "DR test interval of 12 months": an LTM heuristic, consistent with DORA Article 11(6)(a) ("test … the ICT response and recovery plans … at least yearly, as well as in the event of any substantive changes") for EU financial entities, and with Resilience IQ EX-07's 12-month boundary. Cite the claim ID in the REL-04 note. |
| RL-12 | REL-03 (signals) | should fix | **The signals use the wrong names and miss signals that can be read.** The Azure signal "immutable vault (retention lock)" mixes two terms: Azure's states are Disabled, Enabled and Locked. Google Cloud calls its control "enforced retention", with a lock that takes effect on a date. OCI has no deletion-protection signal, though locked Object Storage retention rules exist. No signal measures backup *coverage* or restore *testing*, though both can be read. Native backups (RDS, Cloud SQL, snapshots) are missed. | Replace `evidence.automated` with Appendix B.5. |
| RL-13 | REL-09, REL-11 (signals) | should fix | **These signals need permissions outside the proposed read-only scope.** I checked the managed-policy reference (20 Dec 2026): `SecurityAudit` and `ViewOnlyAccess` include `backup:*` reads, `health:*`, `servicequotas:*` and `synthetics:*`. They include **no** `fis:`, `resiliencehub:` or `drs:` actions. So the REL-09 AWS signal (FIS experiment history) and the proposed REL-11 Resilience Hub and Elastic Disaster Recovery signals cannot be read with the role in PROPOSAL section 7. | In W1-CATALOGUE section 7 (W3), add: "REL-09 and REL-11 AWS signals need `fis:ListExperiments`, `fis:GetExperiment`, `resiliencehub:List*`, `resiliencehub:Describe*` and `drs:Describe*` in addition to SecurityAudit and ViewOnlyAccess; W3 adds them to the scan policy or drops the signals." |
| RL-14 | REL-06 | should fix | **The question is a rating with prefill, though the signals support an objective answer.** Headroom for failover in the recovery region is in the statement but not in any anchor below 3. Azure PE:02 (capacity planning) does not mention quotas (keyword check of the page, 20 Dec 2026). | Make REL-06-Q1 objective: o0 "Not tracked"; o1 "Raised only when a limit is hit"; o2 "Tracked for key services in production regions"; o3 "Alerts before limits, and quotas in the recovery region sized for failover"; o4 "Quota management automated and part of capacity planning". Signals: AWS "Service Quotas applied values against CloudWatch AWS/Usage metrics, alarms on usage metrics, and quotas in recovery Regions"; Azure "Compute and network usage against limits, and alert rules on quota usage where configured"; GCP "Cloud Quotas values against quota usage metrics, and alerting policies on quota metrics"; OCI "Limits service resource availability and quota policies". Keep Azure PE:02 only if no closer item exists; Azure has no quota item in the reliability checklist. |
| RL-15 | REL-05-Q1 | should fix | **Fixed capacity always scores 0**, even for a steady-demand workload sized with proven headroom. That penalises a valid design. | Options: o0 "Fixed capacity; headroom above peak not known"; o1 "Scaled manually, or fixed capacity with estimated headroom"; o2 "Automatic scaling for some critical tiers, or fixed capacity with headroom proven by a load test"; o3 "Automatic scaling for all critical tiers, load-tested to peak"; o4 "Predictive or scheduled scaling for known peaks, tested beyond peak with headroom known". Align the anchors. |
| RL-16 | OPS-02 vs REL-01 | should fix | **Double count.** OPS-02's statement includes "(availability, latency, **recovery**)" objectives, so recovery objectives score in both OPS and REL. | OPS-02 statement: "Each critical workload has written service-level objectives for availability and latency, agreed with the business, and operations priorities follow them. Recovery objectives are assessed under REL-01." |
| RL-17 | REL-08 | should fix | **No automated signals, though synthetic checks and SLO objects can be read.** AWS `synthetics:Describe*` is in SecurityAudit. The Google Cloud link misses the principle written for this control. | Signals: AWS "CloudWatch Synthetics canaries and their last runs; Application Signals service-level objectives"; Azure "Application Insights availability tests"; GCP "Cloud Monitoring uptime checks and service-level objectives"; OCI "Health Checks monitors". (prefill becomes true, which the check requires.) Add a Google Cloud link: `reliability/define-reliability-based-on-user-experience-goals` (`https://docs.cloud.google.com/architecture/framework/reliability/define-reliability-based-on-user-experience-goals`, page exists, checked 20 Dec 2026). |
| RL-18 | REL-02 | should fix | **Scope is `workload` only**, yet zone spread is the clearest estate-wide signal. An estate assessment would not ask it. The signals also miss common single-zone points. | Set scope `both` on the control and REL-02-Q1. Add signals: AWS "NAT gateways and load balancers per Availability Zone; ElastiCache Multi-AZ; EFS One Zone file systems"; Azure "Availability sets (fault domains only, not zone-redundant); public IP and load balancer zone configuration". |
| RL-19 | REL-03, REL-10 (mappings) | should fix | **Link fit.** REL-03's AWS link is REL 9 as a whole, but the item that matches the control is REL09-BP05 "Implement cyber resilience for backup data". REL-10's links (AWS REL 13, Azure RE:05, Google Cloud build-highly-available-systems) do not address provider concentration or exit. A keyword check of the Azure and Google pages found no mention of concentration. Only OCI's distributed-cloud topic fits. | REL-03: keep the REL 9 link and set its `title` to "Back up data (see REL09-BP05 Implement cyber resilience for backup data)". REL-10: replace AWS REL 13 with REL 10 "Use fault isolation to protect your workload", which fits for region concentration. Keep Azure RE:05 and Google Cloud HA as partial. Add to W1-CATALOGUE section 3 ("goes beyond the provider frameworks"): "REL-10: none of the AWS, Azure or Google Cloud frameworks addresses provider concentration or exit; only OCI's distributed-cloud pillar touches it." |
| RL-20 | OPS-04 | should fix | **Runbooks and playbooks now sit under AWS OPS 5** (OPS05-BP01, OPS05-BP02), and Google Cloud has a postmortem principle. The anchors ignore incidents that start with the provider, and communication to stakeholders. | Add links: AWS OPS 5 "Establish workload supportability for production" (`https://docs.aws.amazon.com/wellarchitected/latest/framework/ops05.html`) and GCP `reliability/conduct-postmortems` (`https://docs.cloud.google.com/architecture/framework/reliability/conduct-postmortems`), both checked 20 Dec 2026. Anchor 2: "Severities, runbooks (including for provider outages) and reviews for major incidents". Anchor 3: "Reviews for all significant incidents, actions tracked to closure, stakeholder communication defined". |
| RL-21 | REL-07 | should fix | **Anchor 4 ("validated by fault-injection tests") makes REL-07 level 4 depend on REL-09**, so one practice is credited twice. | Anchor 4: "Dependency map kept current automatically and reviewed at each major change; failure-mode analysis updated after incidents". |
| RL-22 | mappings (frameworks) | consider | The recorded Azure edition says "reliability … dated Nov 2023", but the reliability checklist page reads "Last updated on 2026-05-29" (checked 20 Dec 2026). | Update `frameworks.azure.edition` to state the reliability checklist date as read. |
| RL-23 | REL-01, REL-03, REL-04, REL-07 (provenance) | consider | Resilience IQ scores 1–5 (`scoring-model.json` maturity_scale) and Well-Architected IQ scores 0–4. REL-01 also adapts EX-03 and EX-04 from *value* questions into a *definedness* question. Without a note, someone may compare levels across modules. | Add to the mappings `note`: "Resilience IQ adaptations keep its meaning and terms; maturity levels are not comparable across modules (Resilience IQ 1–5, Well-Architected IQ 0–4). REL-01 adapts EX-03/EX-04 to whether objectives are defined; the values are captured as unscored context (RL-08)." |
| RL-24 | REL-11 | consider | Whether REL-11 belongs in the executive set. The 22-question time box (CLM-WAF-003) argues against adding it; the P3 claim argues for it. | Owner decision D2. Recommended default: workshop only. The executive report states "Strategy fit against objectives not assessed in executive mode". |
| RL-25 | REL-10 | consider | Region concentration is now covered per workload by REL-11 and REL-12. REL-10 mixes region concentration with provider exit. | Narrow it to estate-level provider and region concentration with exit plans. Title: "Concentration on one provider or region is assessed and exit is planned". Keep Sovereign IQ X1 and X2 and Resilience IQ EX-11 as sources. |
| RL-26 | REL-05 vs PERF-06; REL-06 vs PERF-08 | consider | Load testing appears in both REL-05 ("load-tested beyond expected peaks") and PERF-06. Reserved capacity for peaks appears in PERF-08 and quota headroom in REL-06. | REL-05: scaling behaviour proven under load (AWS REL12-BP03). PERF-06: latency and throughput against targets before release. State the split in each `statement` so the two are not double-counted. |
| RL-27 | REL pillar (pull-through) | consider | FRAMEWORK area 12 needs each finding typed. The REL controls map naturally, but nothing records this yet. | For S5 in W4, record: advisory "DR and cyber recovery assessment" (REL-01, REL-10, REL-11); implementation "DR build" (REL-02, REL-11, REL-12) and "cyber recovery vault with isolated, retention-locked copies" (REL-03); transformation "resilience engineering programme" (REL-04, REL-07, REL-09). All under the Resilience Engineering practice. |
| RL-28 | OPS-04 (BFSI overlay) | consider | In the EU, the W5 BFSI overlay needs incident classification and reporting for major ICT-related incidents, not only security ones (SEC-10). | W5 adds an OPS-04 overlay question on classification against DORA Articles 18 and 19 and the applicable RTS. Source it in W5; not verified here beyond the DORA text read. |
| RL-29 | REL-04 (BFSI overlay) | consider | DORA Article 11(6), second subparagraph, requires testing plans to include cyber-attack scenarios and switchovers to redundant capacity. | W5 reweights REL-04 and REL-03 for EU BFSI and cites Article 11(6). The base wording in B.3 already names destructive cyber scenarios at level 4. |
| RL-30 | REL-11 rule (W2) | consider | Resilience IQ BR-07 (near-zero RPO) rules out only DR-01 and DR-02, which leaves warm standby (`patterns.json` DR-03, RPO band "minutes") as a candidate for near-zero RPO. If Well-Architected IQ copies this, the inconsistency spreads. | W2 uses one shared pattern-capability table (RTO and RPO band per pattern) for both modules, with monotonic elimination: a tighter objective never admits a pattern that a looser one ruled out. Raise the DR-03 band question with the Resilience IQ owner. |

## Answers to the six review questions

1. **Coverage gaps and overlaps.** The gaps are DR strategy per tier against RTO and RPO, cross-region replication, capacity and keys in the recovery location, failback (RL-01, REL-11), and control-plane dependence, static stability, and backup of configuration and identity (RL-02, REL-12). Backup isolation needs fixing (RL-03). The overlaps are OPS-02 with REL-01 (RL-16), REL-07 with REL-09 (RL-21), and REL-05 and REL-06 with PERF-06 and PERF-08 (RL-26).
2. **Question quality.** REL-03, REL-04 and OPS-09 leave cases with no answer (RL-04, RL-05, RL-09). REL-01 overlaps (RL-10). REL-05 penalises a valid design (RL-15). Every rewrite uses a cumulative "highest option whose every condition holds" rule in `help`, so every combination has exactly one answer. Objective versus rating: REL-06 should be objective (RL-14). REL-07, REL-08, REL-10 and the new REL-12 stay ratings. The executive picks REL-01, REL-03 and REL-04 are right; see D2 for REL-11.
3. **Weights and scope.** The current weights are sound. The new controls are REL-11 at 3 and REL-12 at 2, which takes the REL weight total from 19 to 24. REL-02 scope moves to both (RL-18).
4. **Provider links.** Most fit. Fixes are in RL-19 and RL-20. Weak fits: REL-06 Azure PE:02 (RL-14) and REL-10 for AWS, Azure and Google Cloud (RL-19).
5. **Automated signals.** All the named services and settings exist. The fixes are the REL-03 terminology (RL-12) and the missing permissions for FIS, Resilience Hub and DRS (RL-13). REL-08 gains signals (RL-17).
6. **Banned language.** Nothing in scope fails the lint. The REL-03 Azure signal passes only because "(retention lock)" follows "immutable" in the same sentence, and that term is wrong for Azure (RL-12). REL-02's "without customer impact" is an absolute claim, reworded in RL-07. The Resilience IQ source EX-09 uses "recoverable" in prose. The adaptation rightly avoids it, and the proposed labels do too.

## Decisions for the owner

| # | Decision | Options | Recommended default |
|---|---|---|---|
| D1 | How to capture RTO and RPO values (RL-08) | (a) Unscored `context` on REL-01-Q1 (schema change). (b) A second, unscored question type. (c) Don't capture them; REL-11 is answered by judgement only | (a). It keeps one scored question per control, and the bands copy Resilience IQ EX-03 and EX-04 |
| D2 | REL-11 in executive mode (RL-24) | Executive / workshop only | Workshop only, with the gap stated in the executive report |
| D3 | Add REL-11 and REL-12 (RL-01, RL-02) as new controls, or fold them into REL-04 and REL-07 | New controls / fold in | New controls. Folding them in would recreate the multi-dimension options this review is fixing |

## Appendix A: new controls

### A.1 REL-11

```json
{
  "id": "REL-11",
  "pillar": "REL",
  "area": "Recovery strategy",
  "title": "Recovery strategy matches the objectives",
  "statement": "Each critical workload has a defined recovery strategy (backup and restore, pilot light, warm standby, hot standby or active-passive, or active-active) deployed to a separate region or location, with data replicated or copied there, encryption keys and enough capacity and quota available there, and a planned return to the primary, so that the strategy can meet the workload's recovery time and recovery point objectives.",
  "whyItMatters": "A strategy that cannot meet the objectives leaves the business exposed to outages longer than it agreed to tolerate, and it is often found only during a real event.",
  "scope": "both",
  "weight": 3,
  "executive": false,
  "maturity": [
    { "level": 0, "anchor": "No defined recovery strategy; recovery would be improvised" },
    { "level": 1, "anchor": "Strategy defined on paper but not deployed, or it cannot meet the objectives" },
    { "level": 2, "anchor": "Deployed and consistent with the objectives for some critical workloads" },
    { "level": 3, "anchor": "Deployed and consistent for all critical workloads, with data, keys and capacity in the recovery location and a failback plan" },
    { "level": 4, "anchor": "Consistency checked automatically against the objectives and reviewed whenever objectives or architecture change" }
  ],
  "evidence": {
    "automated": {
      "aws": [
        "Cross-Region replication: S3 replication rules, RDS and Aurora cross-Region replicas or global databases, DynamoDB global tables",
        "AWS Backup copy rules to another Region; multi-Region KMS keys",
        "Resilience Hub applications, resiliency policies and assessment results; Elastic Disaster Recovery source servers (extra read actions, see RL-13)"
      ],
      "azure": [
        "Site Recovery replicated items and replication health",
        "Azure SQL failover groups; storage account redundancy (GRS, RA-GRS, GZRS); Cosmos DB multi-region accounts",
        "Backup vault cross-region restore setting"
      ],
      "gcp": [
        "Cloud SQL cross-region read replicas; Spanner and Cloud Storage dual-region or multi-region configurations",
        "Backup and DR backup plans targeting vaults in another region"
      ],
      "oci": [
        "Full Stack Disaster Recovery protection groups and DR plans",
        "Data Guard and Autonomous Database standby databases; Object Storage replication policies; block volume cross-region replication"
      ]
    },
    "documents": []
  }
}
```

The automated signals are candidates for W3, as the catalogue note says. In this review I confirmed only the AWS permission gap (RL-13). W3 confirms each read path.

Question:

```json
{
  "id": "REL-11-Q1",
  "control": "REL-11",
  "modes": ["workshop"],
  "scope": "both",
  "type": "objective",
  "text": "Which recovery strategy is in place for critical workloads, and can it meet their recovery objectives?",
  "help": "Choose the highest option whose every condition holds. Strategies, from slowest to fastest: backup and restore, pilot light, warm standby, hot standby or active-passive, active-active (provider names: AWS backup and restore to multi-site active/active; Google Cloud cold, warm, hot; Azure active-passive cold or warm standby, active-active). In estate scope, an option applies only if it holds for all critical workloads.",
  "options": [
    { "id": "o0", "label": "No defined recovery strategy", "maturity": 0 },
    { "id": "o1", "label": "Defined but not deployed, or cannot meet the objectives", "maturity": 1 },
    { "id": "o2", "label": "Deployed and consistent with objectives for some critical workloads", "maturity": 2 },
    { "id": "o3", "label": "Deployed and consistent for all critical workloads, with data, keys, capacity and failback planned", "maturity": 3 },
    { "id": "o4", "label": "Plus consistency checked automatically and reviewed when objectives or architecture change", "maturity": 4 }
  ],
  "unknown": true,
  "prefill": true
}
```

Mapping:

```json
"REL-11": {
  "wording": "ltm-adapted",
  "baseline": [
    { "framework": "aws", "ref": "REL 13", "title": "Plan for Disaster Recovery (DR)", "url": "https://docs.aws.amazon.com/wellarchitected/latest/framework/rel13.html", "verified": true },
    { "framework": "azure", "ref": "RE:09", "title": "Implement structured, tested, and documented disaster recovery (DR) plans", "url": "https://learn.microsoft.com/en-us/azure/well-architected/reliability/disaster-recovery", "verified": true },
    { "framework": "gcp", "ref": "reliability/build-highly-available-systems", "title": "Reliability: Build high availability through redundancy", "url": "https://docs.cloud.google.com/architecture/framework/reliability/build-highly-available-systems", "verified": true },
    { "framework": "oci", "ref": "Data replication", "title": "Reliability and resilience: Data replication", "url": "https://docs.oracle.com/en/solutions/oci-best-practices/index.html", "verified": true },
    { "framework": "oci", "ref": "Disaster recovery", "title": "Reliability and resilience: Disaster recovery", "url": "https://docs.oracle.com/en/solutions/oci-best-practices/index.html", "verified": true }
  ],
  "ltmSources": [
    { "accelerator": "resilience-iq", "bankVersion": "1.0", "question": "AF-OP-01", "use": "adapted" },
    { "accelerator": "resilience-iq", "bankVersion": "1.0", "question": "AF-DR-06", "use": "adapted" }
  ]
}
```

(`verified: true` here means I found the item on the provider page on 20 Dec 2026: AWS REL 13 lists REL13-BP02; the Azure checklist lists RE:09; the Google principle page exists; the OCI overview lists "Data replication" and "Disaster recovery".)

### A.2 REL-12

```json
{
  "id": "REL-12",
  "pillar": "REL",
  "area": "Recovery dependencies",
  "title": "Recovery does not depend on what has failed",
  "statement": "Recovery of critical workloads still works when the failed region's control plane, the primary identity provider or production credentials are unavailable: recovery shifts load to capacity that already exists, routes traffic with health checks rather than record changes, has an identity path independent of the primary identity provider, and keeps the infrastructure code, configuration, keys and secrets it needs outside the failure domain.",
  "whyItMatters": "Recovery that needs the failed region's management services, the compromised identity provider or a pipeline in the same region can stall at exactly the moment it is needed.",
  "scope": "both",
  "weight": 2,
  "executive": false,
  "maturity": [
    { "level": 0, "anchor": "Not considered; recovery relies on the failed region, identity provider or pipeline" },
    { "level": 1, "anchor": "Known informally; some recovery steps need the failed control plane or identity provider" },
    { "level": 2, "anchor": "Recovery dependencies listed; break-glass access and infrastructure code held outside the primary region" },
    { "level": 3, "anchor": "Runbooks use only pre-provisioned capacity and data-plane actions; independent identity recovery path tested" },
    { "level": 4, "anchor": "Loss of control plane, identity provider and production credentials simulated in tests" }
  ],
  "evidence": { "automated": {}, "documents": [] }
}
```

Question: `{"id":"REL-12-Q1","control":"REL-12","modes":["workshop"],"scope":"both","type":"rating","text":"Could critical workloads be brought back if the failed region's management services, the main identity provider or production credentials were unavailable?","rationaleRequired":true,"unknown":true,"prefill":false}`

Mapping: `wording: "ltm-adapted"`. Baseline: AWS REL 11 "Design your workload to withstand component failures" (`.../rel11.html`, lists REL11-BP04 and REL11-BP05) and AWS REL 13 (`.../rel13.html`, lists REL13-BP04), both verified 20 Dec 2026; Azure RE:07 (`.../reliability/self-preservation`); Google Cloud `reliability/build-highly-available-systems`; OCI "Disaster recovery". ltmSources (Resilience IQ 1.0, adapted): AF-DR-04, AF-CL-02, AF-OP-03, EX-19, AF-CY-03.

## Appendix B: rewrites

### B.1 REL-03 control

- `title`: "Backups are automated, tested and out of reach of production administrators"
- `statement`: "Backups of all critical data are automated and restore-tested. At least one copy is held in a separate account, subscription, project or tenancy that production administrators cannot change, under a retention lock that no one can shorten or remove once it takes effect, and recovery points are checked for safety before use."
- `whyItMatters`: "Ransomware and operator error target backups first; backups that production credentials can delete fail when they are needed most."
- `maturity`:
  0 "No consistent backups of critical data";
  1 "Backups exist but are manual, partial or never restore-tested";
  2 "Automated, and either restore-tested in the last 12 months or held as an isolated, retention-locked copy, not both";
  3 "Automated, restore-tested in the last 12 months, and an isolated retention-locked copy exists";
  4 "Clean restore from the isolated copy tested after a simulated compromise; recovery points checked for safety before use"

Basis: AWS REL09-BP05 names three properties: deletion protection, logical isolation from production, and validated safety. Resilience IQ AF-CY-01, AF-CY-02 and AF-CY-04 cover the same ground.

### B.2 REL-03-Q1 options and help

- o0 "No consistent backups of critical data" (0)
- o1 "Backups exist but are manual, partial or never restore-tested" (1)
- o2 "Automated, with either a recent restore test or an isolated locked copy, not both" (2)
- o3 "Automated, restore-tested in the last 12 months, and an isolated locked copy" (3)
- o4 "Plus a clean restore from the isolated copy tested after a simulated compromise" (4)

`help`: "Choose the highest option whose every condition holds. Isolated: production administrators cannot change or delete the copy; a copy in another region of the same account is not isolated. Locked: a retention lock no one can shorten or remove once in effect, for example AWS Backup Vault Lock in compliance mode or a logically air-gapped vault, an Azure Backup immutable vault in the Locked state, a Google Cloud backup vault with locked enforced retention, or an OCI Object Storage locked retention rule. In estate scope, an option applies only if it holds for all critical workloads."

### B.3 REL-04-Q1 options, anchors and help

- o0 / anchor 0 "Never tested"
- o1 / anchor 1 "Component tests only (for example one database restore)"
- o2 / anchor 2 "End-to-end test over 12 months ago, or a recent test that missed the objectives"
- o3 / anchor 3 "End-to-end test in the last 12 months met the recovery time and point objectives"
- o4 / anchor 4 "Tested yearly and after major changes, including the scenarios the strategy covers (such as region loss or a destructive cyber attack); gaps fixed and retested"

`help`: "Choose the highest option whose every condition holds. End to end means the workload was brought into service in the recovery location, including data, identity, network and business validation, with the actual recovery time and data loss recorded. In estate scope, answer for the least-tested critical workload."

### B.4 OPS-09-Q1 options, anchors and help

- o0 / 0 "No paid support for critical workloads and service-health notifications not routed"
- o1 / 1 "Paid support or routed notifications for some accounts only, or notifications to an unowned mailbox"
- o2 / 2 "Support plan matched to criticality in all accounts; notifications reach an owned channel"
- o3 / 3 "Plus service-health events routed to on-call with provider escalation paths agreed"
- o4 / 4 "Plus health events integrated into incident tooling and provider escalation exercised"

`help`: "Choose the highest option whose every condition holds."

### B.5 REL-03 automated signals

- **aws:** "AWS Backup plans, selections and protected resources (coverage of critical resources)"; "Backup vaults: Vault Lock mode (governance or compliance), lock date and minimum retention; logically air-gapped vaults; copy rules to another account"; "AWS Backup restore jobs history (restore testing)"; "Native backups: RDS automated backup retention, DynamoDB point-in-time recovery"
- **azure:** "Recovery Services and Backup vaults: protected items (coverage), soft-delete state and immutability state (Disabled, Enabled, Locked)"; "Multi-user authorization (Resource Guard) on vaults"; "Restore jobs in Backup center"
- **gcp:** "Backup and DR backup vaults: minimum enforced retention, lock effective time and access restriction setting"; "Backup plans and protected data sources (coverage)"; "Cloud SQL automated backups and point-in-time recovery; Compute Engine snapshot schedules"
- **oci:** "Block volume and database backup policies and their assignments (coverage); cross-region backup copies"; "Object Storage retention rules and whether they are locked"

All the AWS read actions above (`backup:ListProtectedResources`, `backup:DescribeBackupVault`, `backup:ListRestoreJobs`, `backup:ListCopyJobs`) appear in the ViewOnlyAccess managed policy, and most also appear in SecurityAudit (checked 20 Dec 2026).

## Sources (all checked 20 Dec 2026)

- AWS Well-Architected, REL 1, REL 9, REL 10, REL 11, REL 12, REL 13, OPS 5, OPS 6, OPS 7 question pages: https://docs.aws.amazon.com/wellarchitected/latest/framework/rel01.html (and rel09, rel10, rel11, rel12, rel13, ops05, ops06, ops07)
- AWS REL09-BP05 Implement cyber resilience for backup data: https://docs.aws.amazon.com/wellarchitected/latest/framework/rel09-bp05.html
- AWS REL13-BP01 and REL13-BP02: https://docs.aws.amazon.com/wellarchitected/latest/framework/rel13-bp01.html, https://docs.aws.amazon.com/wellarchitected/latest/framework/rel13-bp02.html
- AWS REL11-BP04 and REL11-BP05: https://docs.aws.amazon.com/wellarchitected/latest/framework/rel11-bp04.html, https://docs.aws.amazon.com/wellarchitected/latest/framework/rel11-bp05.html
- AWS Disaster Recovery of Workloads whitepaper, DR options: https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html
- AWS managed policies SecurityAudit and ViewOnlyAccess: https://docs.aws.amazon.com/aws-managed-policy/latest/reference/SecurityAudit.html, https://docs.aws.amazon.com/aws-managed-policy/latest/reference/ViewOnlyAccess.html
- Azure reliability checklist (last updated 29 May 2026): https://learn.microsoft.com/en-us/azure/well-architected/reliability/checklist
- Azure RE:09 disaster recovery: https://learn.microsoft.com/en-us/azure/well-architected/reliability/disaster-recovery
- Azure security checklist (SE:12): https://learn.microsoft.com/en-us/azure/well-architected/security/checklist
- Azure Backup immutable vault (states Disabled, Enabled, Locked; last updated 17 Dec 2026): https://learn.microsoft.com/en-us/azure/backup/backup-azure-immutable-vault-concept
- Azure Backup soft delete: https://learn.microsoft.com/en-us/azure/backup/secure-by-default
- Azure availability sets: https://learn.microsoft.com/en-us/azure/virtual-machines/availability-set-overview
- Google Cloud reliability pillar and principles: https://docs.cloud.google.com/architecture/framework/reliability
- Google Cloud Backup and DR backup vaults (enforced retention, lock; last updated 17 Dec 2026): https://docs.cloud.google.com/backup-disaster-recovery/docs/concepts/backup-vault
- Google Cloud DR planning guide (cold, warm, hot patterns): https://docs.cloud.google.com/architecture/dr-scenarios-planning-guide
- OCI Well-Architected Framework overview (focus areas incl. Data replication, Disaster recovery): https://docs.oracle.com/en/solutions/oci-best-practices/index.html
- OCI regions, availability domains and fault domains: https://docs.oracle.com/en-us/iaas/Content/General/Concepts/regions.htm
- OCI Object Storage retention rules (locking irreversible, 14-day delay): https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/usingretentionrules.htm
- DORA, Regulation (EU) 2022/2554, Articles 11(6), 12(3), 28(8), 29, 64: https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32022R2554
- **UNSOURCED:** PRA SS2/21 exit-plan expectations. The Bank of England site was not reachable from this session. To settle it, read SS2/21 chapter 10 on bankofengland.co.uk in W5.
