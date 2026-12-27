# Well-Architected IQ W3: practice review of the collector rules

**Date:** 22 Dec 2026. **Reviewed:** collector rules 0.4.0 (81 checks), the four collector scripts (0.2.0) and the generated access files (commit 9251b44).

**Reviewers:** four AI practice-lead agents. Each checked its controls against primary vendor documentation and the catalogue's level anchors:
- cloud and modernization: OPS, AUTO and AIR;
- FinOps and cost: COST, SUS and the billing grant;
- resilience: REL;
- sovereignty and compliance: SEC, and the collector's own security.

They advise; the product owner decides. Their full reports, with a source for every finding, are in `reviews/w3-practice/`.

**Status:** the owner accepted every recommended default (D1–D8) on 22 Dec 2026. Built as recorded in W3-DESIGN.md section 15.

## 1. Verdict

**No lead signs. All four say changes are needed before sandbox verification (E8).**

| Lead | Rules | High | Medium | Low |
|---|---|---|---|---|
| Cloud and modernization | 27 | 10 | 9 | 6 |
| FinOps and cost | 13 and the billing grant | 6 | 9 | 9 |
| Resilience | 13 | 1 | 6 | 7 |
| Sovereignty and compliance | 31 and collector security | 13 | 11 | 5 |

**What is sound:**
- Every call is a read, and refused reads never set a bound.
- Only numbers and yes/no values reach the metrics.
- No amount, currency, budget name or tag value can reach the bundle.
- Scores are never affected (E3, E4).
- The FinOps lead agrees that the six billing checks should inform only.
- No lead found an informational rule that could safely gain a cap.

**What is not sound:**
- **Wrong caps.** About 20 bounds can cap a well-run client wrongly. Typical causes:
  - the catalogue anchor allows evidence the cloud cannot show (owners recorded outside the cloud, third-party detection, approved public buckets);
  - a setting is read at the wrong scope (policies at management-group or folder level, tag defaults in child compartments);
  - something harmless is counted (removed root credentials, platform-enforced MFA, unattached firewall rules).
- **Failing or wrong calls.** Several calls would fail or misreport on a real account. The stand-in CLIs used in the tests cannot catch these, because they do not enforce IAM or the providers' query languages.
- **Access files too broad.** Two access files grant roles that can read data:
  - Google Cloud basic Viewer and Logs Viewer;
  - Azure Reader at the tenant root, which can query Log Analytics.
- **Scope hash not anonymous.** The unsalted hash of a 12-digit AWS account id can be reversed by brute force, contrary to E5.

## 2. Findings, consolidated

Where two leads found the same problem, it is one item. References in brackets are the leads' finding numbers: C = cloud, F = FinOps, R = resilience, S = security.

### 2.1 Caps that can be wrong (all High)

| # | Rules | Problem |
|---|---|---|
| P1 | OPS-01, all clouds (C1, C2) | The level-2 anchor allows owners recorded outside the cloud, so missing tags cannot cap at 0 or 1. The shares count every environment, while level 3 is about production. The default tag keys also miss Microsoft's ownership tags (`businessunit`, `opsteam`) |
| P2 | AZ-AUTO-03, AZ-COST-09, AZ-SEC-03 (C5, F4) | Resource Graph at subscription scope leaves out policy and role assignments inherited from management groups, so a landing-zone tenant reads 0 |
| P3 | GCP-AUTO-03, GCP-COST-09 (C10, F5) and GCP-SEC-12 (S7) | Only organisation-level policy is read. Constraints set on folders or projects are missed |
| P4 | OCI-COST-09 (F6) | Tag defaults are read in the root compartment only |
| P5 | GCP-OPS-07 (C8, C9) | A refused organisation read becomes "not in an organisation". With several organisations visible, other organisations' projects count |
| P6 | OCI-OPS-07 (C6) | Budgets, event rules, Cloud Guard and notification topics, which Oracle's landing zone puts in the root compartment, count as misplaced |
| P7 | AWS-SEC-02 (S1) | "Root MFA off" fires when root credentials were removed, as AWS recommends for member accounts |
| P8 | AZ-SEC-02 (S2, S3, S18) | Ignores the MFA Microsoft has enforced on all Azure management sign-ins since October 2024 and October 2025. Whether the `az rest` token can read conditional access is unverified |
| P9 | AZ-SEC-07 (S4) | Azure Storage now accepts only TLS 1.2 and 1.3, so a leftover "TLS 1.0" setting is not an exposure |
| P10 | AWS, Azure and OCI SEC-09 (S5) | Native detection off sets level 0, but third-party detection is valid, and SEC-01 and SEC-08 already inform only for that reason |
| P11 | AWS, Google Cloud and OCI SEC-12 (S6); AZ-SEC-12 disks (S17) | Any public bucket caps at 1, but the anchors allow approved public resources at levels 2 to 4. AWS and Google Cloud also count grants that a block already overrides. The Azure disk export default is unverified |
| P12 | GCP-SEC-05, OCI-SEC-05 (S8, S21) | Rules and security lists that protect nothing are counted. Hierarchical firewall policies and network security groups are not read. IPv6 `::/0` is missed |
| P13 | OCI-SEC-02 (S13) | MFA is read from legacy IAM fields that may not reflect identity-domain MFA (unverified) |

### 2.2 Calls that fail or report wrongly

| # | Rules | Problem |
|---|---|---|
| P14 | OCI-REL-02 (R, High) | `inspect instances` does not allow `ListInstances`; it needs `read instances`, so the check is always refused. Counts summed across regions hide single-domain regions |
| P15 | AZ-OPS-01 (C3, C4) | `mv-apply` is not a supported Resource Graph operator, so the owner-tag read fails. The share also counts types that cannot take tags, and resources do not inherit resource-group tags |
| P16 | OCI-OPS-01, OCI-OPS-07 (C7) | Search is never paged beyond 1,000 results per region |
| P17 | AWS-COST-02 (F-H1) | The budgets reads also need `aws-portal:ViewBilling` |
| P18 | GCP-COST-02 (F-H2, F-H3) | Crashes the whole run when the Cloud Billing API is off, and reads "no budgets" when the Budget API is off |
| P19 | Azure AIR-03 deployments, AIR-06, AUTO-02 (C) | Resource Graph does not list those child resource types, so they always read 0. "0 Global deployments" would falsely reassure on residency |
| P20 | AWS-OPS-03 (C) | Composite alarms always read 0 without `--alarm-types` |
| P21 | AWS-COST-01 (F) | Credits, refunds and tax can push the share outside 0 to 1; only the first page is read |
| P22 | Azure subscription list (S19) | Stops at 1,000 subscriptions, with no paging |
| P23 | Billing Region (F) | Cost Explorer, Budgets and Data Exports calls should pin `us-east-1` |
| P24 | GCP-REL-02, GCP-REL-03 (R) | Cloud SQL read replicas cannot have backups and count as non-HA, so they read as gaps |
| P25 | Smaller data fixes (C, R, S) | Leads list about 20 more, each with a fix:<br>- AWS-REL-09: experiments are kept only 120 days, and failed ones count as run.<br>- AWS-REL-03: governance-mode vault locks count as locked.<br>- AWS-REL-02: Neptune and DocumentDB are counted.<br>- AWS-AUTO-02: EKS OIDC providers count as pipelines.<br>- AZ-AUTO-01: platform changes dilute the portal share.<br>- OCI-AIR-03: deleted AI resources may be counted.<br>- GCP-REL-05: the autoscaler should come from the managed-group list.<br>- OCI-SEC-01: only root-compartment zones are read.<br>- AWS-SEC-09: CloudTrail Lake stores are missed.<br>- Boot volumes and snapshots are missing from SEC-07.<br>- Error-code scraping could copy a name into a reason. |

### 2.3 Access and identifiers

| # | Area | Problem |
|---|---|---|
| P26 | Google Cloud access (S9, S10) | `roles/viewer` reads objects in uniform-access buckets, and `roles/logging.viewer` reads all `_Default` log data. The collector needs neither |
| P27 | Azure access (S11) | Reader at the tenant root can query every Log Analytics workspace. Global Reader is offered where Security Reader is enough |
| P28 | Billing grant (F) | It is not really separate: Azure Reader and OCI `inspect all-resources` already allow the budget reads, so "leave this out to skip" is wrong. Cost Management Reader includes `Microsoft.Support/*`, which is not read-only |
| P29 | Scope hash (S12) | 16 hex characters of unsalted SHA-256. An AWS account id can be brute-forced, and an Azure tenant id can be confirmed from the client's domain |
| P30 | Single-account AWS bundle (S24) | Its bounds apply to the whole AWS estate in the disagreement note |

## 3. Decisions for the owner

| # | Decision | Recommended default |
|---|---|---|
| D1 | Caps that can be wrong (P1 to P13) | **Fix where a reliable read exists; otherwise inform only.** <br>- **OPS-01:** one cap only, share below 0.5 allows at most level 2. Add `businessunit` and `opsteam` to the default tag keys, and drop the cost-centre keys. <br>- **Scope fixes:** P2 reads from the tenant root with `--management-groups`; P3 reads effective policy per project; P4 reads tag defaults per compartment; P5 and P6 handle a refused read and the landing-zone types; P7 caps only when a root password or key exists. <br>- **Inform only:** P8, P9 (keep the HTTP cap), P10 (keep the audit-trail caps), P12 and P13. <br>- **P11:** public buckets allow at most level 3; overridden grants are not counted; Azure disk export informs only |
| D2 | Calls that fail or report wrongly (P14 to P25) | **Fix all**, each as the lead recommends. Where the lead could not verify the fix, mark the rule for the first sandbox run |
| D3 | Least-privilege access (P26, P27) | **Ship custom read-only roles in the access files.** <br>- **Google Cloud:** `roles/storage.bucketViewer`, and a custom role with the sink list and get permissions. <br>- **Azure:** a custom role with the read actions the queries need, in place of Reader. <br>- **Entra ID:** Security Reader recommended in place of Global Reader |
| D4 | Billing grant (P28) | **Make billing opt-in (`--billing`), not opt-out (`--skip-billing`), so a client who has not reviewed the billing file runs no billing call.** Ship a custom Azure role in place of Cost Management Reader, and add `aws-portal:ViewBilling` to the AWS billing policy (P17) |
| D5 | Scope hash (P29) | **HMAC-SHA-256 with a per-engagement key.** The page shows the key to the consultant, the client passes it with `--engagement-key`, and the bundle keeps the same 16-character format. Without a key, the collector uses a random one, so the hash links to nothing |
| D6 | Single-account bundles (P30) | **The disagreement note names the scope ("one AWS account"); no other change** |
| D7 | Next checks | **Add the resilience lead's first three REL-11 and REL-03 reads, which need no new permission. Leave the rest until sandbox data.** |
| D8 | Sandbox order (E8) | **First verify the checks that can fail completely or cap wrongly:** AZ-SEC-02 (Graph token), OCI-SEC-02 (identity domains), the gcloud bucket field names, organisation-level S3 Block Public Access, the Resource Graph comment line and the OCI permission names |

D1 to D6 change rules and scripts only, plus the access files and the collector page. No reference scenario changes its score, because cloud data never changes one. WS25 to WS30 change their disagreement notes where a cap is removed or moved, and each change will be explained.
