# Well-Architected IQ: W4d practice-lead review

**Date:** 23 Dec 2026. **Reviewed:** commit d7ba673, the 138 playbook entries added in W4d (W4-DESIGN section 14), and the open-source options added to SEC-01, SEC-09, REL-03 and AUTO-01 (decision J11).

**Status:** decisions P1–P12 accepted by the owner with the recommended defaults ("Accept all defaults", 23 Dec 2026), and built as W4d-2 the same day (section 6).

**Reviewers.** Four practice-lead agents, each on its own domain, advising the owner and not signing off. Their reports are filed in `reviews/w4d/`:

| Lead | Scope | Report | Findings |
|---|---|---|---|
| Cloud | OPS, SEC, PERF and AUTO entries; process entries in those pillars; J11 additions | [cloud.md](reviews/w4d/cloud.md) | 30: 5 must-fix, 13 should-fix, 11 minor |
| Resilience | REL entries, including the process entries REL-07, REL-10 and REL-12, and Velero on REL-03 | [resilience.md](reviews/w4d/resilience.md) | 25: 7 must-fix, 11 should-fix, 7 minor |
| FinOps | COST, SUS-02, SUS-03 and AIR-08 entries; agreement with FinOps IQ's playbook | [finops.md](reviews/w4d/finops.md) | 14: 7 must-fix, 7 should-fix |
| Strategy (AI) | AIR-01, AIR-04, AIR-05, AIR-09, AUTO-07 and the AI parts of AIR-08 | [ai.md](reviews/w4d/ai.md) | 23: 7 must-fix, 16 should-fix or minor |

## 1. Verdict

**Changes needed before any client sees these entries.**

What holds:
- The structure is sound.
- Owner roles and efforts match the delivery records.
- The open-source options carry no partner wording.
- No money appears in the entries.

Four kinds of problem, each found by more than one lead:

1. **Retiring, closed or preview services recommended as the route to level 3.**
   - **Retiring or closed:**
     - Amazon DevOps Guru stopped taking new customers on 29 Oct 2026 (cloud C1, AI A1).
     - Azure Cache for Redis is retiring (C2).
     - Purview data governance, including Unified Catalog and Data Map labels, is retiring (C3, A4).
     - Start/Stop VMs v2 is archived (finops F1).
   - **Preview without a label:** Gemini Cloud Assist investigations (C16, A3), Vertex AI request-response logging (A5) and Azure alert correlation (A2).
2. **Sources that do not support the option, and a gap in my own source check.**
   - **The gap:** my 23 Dec check confirmed only that each claim's key terms appeared on the page. It did not look for retirement, preview or rename notices, so five pages I marked verified carry one (A16).
   - **A source that contradicts the option:**
     - AWS tag policies do not enforce missing tag keys (F2).
     - The OCI AI cost entry uses cost-tracking tags, which its own claim calls deprecated (F7).
   - **A claim about a different feature:**
     - The Azure SEC-04 entry cites key rotation, not secret rotation (C8).
     - The OCI SEC-03 entry cites the MFA claim (C10).
   - **Errors in my as-built text:** OCI DevOps does have canary releases for OKE (C6), OCI Vault does rotate secrets automatically (C7), and Google Cloud has a preview fault-injection service (R10).
3. **Verification steps that do not prove level 3, or claim more than the collector reads.**
   - **Not proving level 3:**
     - REL-11 checks none of keys, capacity, quota and failback together (R4–R7).
     - REL-09 never checks production experiments (R2).
     - OCI REL-02 accepts fault-domain spread, which the control calls level 1 (R1).
     - AIR-09 monitors neither drift nor quality (A6).
     - Several cost entries fall short of level 3:
       - no OCI anomaly detection (F3);
       - Google Cloud budgets and alerts that don't reach each owner (F4);
       - no snapshot or backup lifecycle (F5);
       - no Google Cloud label enforcement (F6).
   - **Collector overclaims:**
     - Azure REL-09 counts defined experiments, not runs (R3).
     - Google Cloud REL-11 does not read where backup plans write (R7).
     - COST-02 and COST-09 claim "every owner" and "deny effect", which the collector does not read (F8, F9).
     - The existing test checks only that a rule exists for the control, not what it reads.
4. **AI logging without privacy limits.** AIR-09's control says prompts and responses are logged "within privacy limits", but every entry logs content with no masking, sampling, access limits or retention (A5).

Other findings worth noting:
- AWS just-in-time access needs an add-on that IAM Identity Center does not provide (C4).
- OCI cannot unsubscribe from a region, so "subscribe only to approved regions" cannot be enforced (C5).
- Trivy, one of the open-source options, had a supply-chain compromise in March 2026 (C18).
- Velero does not support object-locked buckets, so the provider's native Kubernetes backups should come first on REL-03 (R16).
- Google's product names have changed: "Gemini Enterprise Agent Platform (formerly Vertex AI)" (A8) and Knowledge Catalog (A9).

## 2. What the fixes are

**Must-fix (25 unique).** DevOps Guru was found by two leads, so 26 findings make 25 fixes.

| Area | Findings | Fix in short |
|---|---|---|
| Retiring or closed services | C1/A1, C2, C3, A4, F1 | Replace with current services: CloudWatch anomaly detection and investigations, Azure Managed Redis, Azure Policy classification tag with Defender CSPM data discovery, OneLake catalog in Microsoft Fabric with a Purview migration note, Scheduled Actions or Automation (as FinOps IQ) |
| Options that cannot work as written | C4, C5, F2, F7 | AWS JIT through TEAM (open-source AWS sample); OCI regions by IAM `request.region` conditions or quotas; SCP deny on missing tags plus Region deny; OCI defined tags with a compartment per use case |
| Below level 3 | A2, A3, A6, A7, F3, F4, F5, F6, R1, R2, R4–R7 | Add the missing part to action and verification, as each report proposes |
| AI logging privacy | A5 | Log metadata for every call; log content only where a privacy assessment allows it, sampled, masked, access-restricted and with a set retention |
| Collector overclaim | R3 (and should-fix F8, F9) | Say only what the rule reads; prove the rest with a blocked test deployment or a document |

**Should-fix (about 45)** and **minor (about 25)**: claim corrections, names, missing options (for example Inspector Code Security, Bedrock Prompt management, ARC Region switch, KMS multi-Region keys, native Kubernetes backup), effort and owner alignment with FinOps IQ, and the corrections to W4-DESIGN section 14.

## 3. Decisions for the owner

Each has a recommended default (**bold**). It draws together the decisions the four reports raise.

| ID | Decision | Recommended default | Alternative | From |
|---|---|---|---|---|
| P1 | Scope of the fix round (W4d-2) | **Build all must-fix and should-fix items; minor items where they are one-line text changes; re-verify every changed claim** | Must-fix only now | all |
| P2 | Preview services | **Allowed as options when labelled "(Preview)" with confidence Medium, never as the only route to level 3** | Exclude preview services | C D1, R D5, F D5 |
| P3 | Option lifecycle and the claims check | **Add a lifecycle note to options (preview, closed to new customers, retiring, with date). Have the claims check fetch each provider source and fail on retirement, preview or rename wording that the claim does not record. Add a test that fails when a recommended option is retiring or closed** | Manual review only | C D4, A A16 |
| P4 | Collector wording | **A verification step names the collector only for a metric its rule reads; add a test that checks the metric words, not only that a rule exists. Collector gaps go to the next collector release: Azure Chaos Studio Workspaces, OCI cost anomaly monitors** | Keep the current test | R3, F8, F9, R D6, F D3 |
| P5 | Agreement with FinOps IQ | **Align the cost entries now: options, owner "FinOps lead with the cloud platform team", effort M where FinOps IQ has M, top ten transfer flows. Add a test that the two playbooks agree on effort and do not recommend an option the other marks legacy. File FinOps IQ's own gaps as a separate task: no OCI anomaly entry; no snapshot or backup options on Azure and Google Cloud** | Leave the two to differ | F D1, F D2, F13, F14 |
| P6 | Google product names | **"Gemini Enterprise Agent Platform (formerly Vertex AI)" and "Knowledge Catalog (formerly Dataplex Universal Catalog)" in the playbook and the delivery library now; the question catalogue at its next version** | Keep "Vertex AI" | A D1, A8, A9 |
| P7 | AI logging privacy (AIR-09) | **Metadata for every call; content only after a privacy assessment, sampled, masked, access-restricted and with a set retention; on all four clouds** | Full logging with a privacy caveat | A5 |
| P8 | Open-source options | **Every open-source option says "pinned to a verified release or digest"; Trivy stays, with that wording. On REL-03, the provider's native Kubernetes backup comes first and Velero follows** | Drop Trivy | C D2, C18, R16 |
| P9 | AWS just-in-time access and provider-staff access | **Name TEAM (open-source AWS sample) with a generic privileged-access tool as the alternative, and no partner products. Add provider-staff access approval on Azure, Google Cloud and OCI; say nothing for AWS until a source is found** | Native only | C D3, C D5, C9 |
| P10 | Resilience routing | **Add REL-10 and REL-12 to the Resilience IQ route on the same below-target condition; map REL-09 to OFF.RES.IMPLEMENT; keep REL-12 as one entry now. This changes routes in the report golden file, not scores** | No routing change | R D1–D3 |
| P11 | Break-glass testing | **Sign-in tested every 90 days (Microsoft's guidance); the full recovery path tested in the yearly disaster recovery test** | Yearly only | R D4 |
| P12 | A claim that carries a saving figure | **Cite a claim without AWS's "up to 70%" for COST-05 AWS, so that no figure can reach a report** | Keep it, since claim text is not printed | F D4 |

## 4. Effect on gates

- The J8 gate stays lifted: every finding still has an entry.
- The client edition is still closed by counsel's review and the owner's release of delivery library 1.2.0.
- **Recommended:** treat this fix round as part of the release condition. Release the library only after W4d-2 is built.

## 6. W4d-2 as built (23 Dec 2026)

**Built**
- **Entries (P1):** 133 playbook entries changed: every must-fix and should-fix item, and the minor items that were text changes. Playbook version 1.2.0.
  - Retiring or closed services replaced: CloudWatch anomaly detection, composite alarms and investigations (AWS operations); Azure Managed Redis; Azure Policy classification tag with Defender CSPM data discovery; OneLake catalog; Scheduled Actions or Automation runbooks.
  - Purview Unified Catalog and Start/Stop VMs v2 remain only as "existing deployments only" options, never listed first.
  - Options that could not work as written now use TEAM (AWS just-in-time access), `request.region` conditions or zero quotas (OCI regions), service control policies on missing tags (AWS), and defined tags with a compartment per use case (OCI AI cost).
  - Verification steps now check each level-3 element the leads found missing, such as keys, capacity, quota and failback on REL-11, production experiments on REL-09, drift and quality on AIR-09, and snapshot and backup retention on COST-06.
- **Claims:** 69 new provider claims (CLM-WAF-244 to 312), each fetched and checked on 23 Dec 2026. Eleven existing claims were restated or re-cited where the page had changed or a notice had been missed (CLM-WAF-213, 215, 220, 221, 225, 234, 235, 237, 238, 136, 176).
- **Preview services (P2):** 5 options are labelled "(preview)", each with confidence below High and another route beside it. A test enforces this.
- **Source notices (P3):**
  - `scripts/check-claim-notices.cjs` fetches every provider claim the playbook cites (342) and looks for preview, retirement, closed-to-new-customer, deprecation, rename, maintenance-mode, archive and historical-reference wording. It fails on a notice the claim has not recorded. It needs the network, so it is run by hand when claims are verified.
  - Results recorded on each claim (`noticeCheck`): 264 with no notice; 17 where the notice is now stated in the claim; 59 where the wording concerns another feature on the page, with a note; and 2 pages this session cannot reach, to be checked by hand.
  - The scan found notices beyond the review's: Sentinel is leaving the Azure portal for the Defender portal; Application Insights URL ping tests are deprecated (the playbook now names standard tests); the Security Command Center Enterprise tier is shutting down (the playbook names the Premium tier); and the AWS Well-Architected pages cited are marked historical reference.
  - Options carry a `lifecycle` (preview, closed to new customers, retiring) with the claim that records it. A test fails if a recommended option is retiring or closed, or names one of the services the review found.
- **Collector wording (P4):** 64 verification steps name the collector. Each now does so only in its first clause, lists the metrics that clause rests on (`collectorMetrics`), and avoids what no rule reads, such as "critical", "production", "every owner", "deny effect" and run history. A test checks the metrics against the rules.
- **FinOps IQ (P5):** owner "FinOps lead with the cloud platform team" for COST-05, COST-06, COST-09 and SUS-02, and effort M for COST-06 and COST-09, in the delivery library and the playbook. The ten largest transfer line items, as in FinOps IQ. A test checks effort and option status against FinOps IQ for the same capability; FinOps IQ's Start/Stop VMs v2 option now carries the same retiring status.
- **Google names (P6):** "Gemini Enterprise Agent Platform (formerly Vertex AI)" and "Knowledge Catalog (formerly Dataplex Universal Catalog)" in the playbook and delivery library. The question catalogue keeps its wording until its next version.
- **AI logging (P7):** metadata for every call on all four clouds; content only where a privacy assessment allows it, sampled, masked or access-restricted, with set retention.
- **Open source (P8):** all 75 open-source options carry "Pin to a verified release or image digest". On REL-03, AWS Backup for EKS, Azure Backup for AKS and Backup for GKE come before Velero.
- **AWS access (P9):** TEAM with a generic privileged-access tool as the alternative; Customer Lockbox, Access Approval and Oracle Managed Access added. Nothing said for AWS provider-staff access.
- **Routing (P10):** REL-10 and REL-12 route to Resilience IQ; REL-09 maps to OFF.RES.IMPLEMENT, whose outline now includes fault injection. In the reference scenarios, one more now routes to Resilience IQ.
- **Break-glass (P11):** sign-in validated every 90 days; the full recovery path in the yearly disaster recovery test.
- **Saving figure (P12):** COST-05 AWS cites a new Instance Scheduler claim without AWS's "up to 70%".

**Effect on reports.** No score changes. WS2 body pages are unchanged; the client report grows from 66 to 68 pages and the consultant edition from 71 to 74, all in the appendices. In the report golden file, cost items now rated M move later in their waves, and owner capacity counts change with the new owner role.

**Tests.** 2,466 pass, plus 14 browser tests. The claims check passes. Seven new tests cover P2–P5 and P8.

**Left out, with the reason**
- OCI Log Analytics clustering (A15): no OCI service page found; the tutorial alone was not used.
- Azure Monitor service level indicators (R19): no Learn product page confirms general availability, as the lead advised.
- The AWS operations agent the leads mentioned (C1, A1): not sourced in this round, so not named. CloudWatch anomaly detection, composite alarms and investigations cover the entry.
- Time-bound requests in Oracle Access Governance (C10): not sourced, so not claimed.
- The Trivy advisory (C18) and the Velero object-lock issue (R16) could not be fetched here (GitHub returned 403). The fixes they motivate stand without them, and both are noted on the claims as reported by the leads.

**Follow-ups outside Well-Architected IQ**
- FinOps IQ: add an OCI anomaly entry (OCI Cost Anomaly Detection), and snapshot and backup options on Azure and Google Cloud (FinOps lead). **Done 23 Dec 2026:** FinOps IQ playbook 1.2.0 adds `PB.FIN.ANOMALY_MANAGEMENT.oci.platform` (CLM-FIN-274) and snapshot and backup retention options to the Azure and Google Cloud LEV-05 entries (CLM-FIN-275 to 279). OCI's pages describe email alerts to Cost Anomaly Detection notification groups, not delivery through the OCI Notifications service, so the entry names notification groups.
- Resilience IQ: CLM-RES-001 and CLM-RES-007 cite AWS Reliability Pillar pages that AWS now marks as historical reference; re-cite them to the current Framework.
- Next collector release: Azure Chaos Studio Workspaces (R3, D6) and OCI cost anomaly monitors (F3, D3).
- Question catalogue: the Google names (P6) at its next version.

