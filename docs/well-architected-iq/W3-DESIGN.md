# Well-Architected IQ W3: offline collector, design

**Date:** 22 Dec 2026. **Status:** E1–E9 accepted by the owner on 22 Dec 2026 (all defaults). **W3a built** (section 11); **W3b built** (section 12); **W3c built** (section 13); **W3d built** (section 14). **Practice review** decisions D1–D8 accepted and built (section 15, [W3-PRACTICE-REVIEW.md](W3-PRACTICE-REVIEW.md)). Sandbox verification (E8) remains; the run sheet is [W3-SANDBOX-RUN-SHEET.md](W3-SANDBOX-RUN-SHEET.md).
**Plan:** [PROPOSAL.md](PROPOSAL.md), phase W3 and section 7. **Builds on:** catalogue 0.5.1 and engine 0.3.0 ([W2-DESIGN.md](W2-DESIGN.md)).

W3 lets a client who will not issue credentials run a read-only script in their own cloud shell. The script writes a JSON bundle, and the consultant loads it into the assessment. The live connectors in W6 will produce the same bundle, so W3 also fixes the format both use.

## 1. Principles

1. **The client stays in control.** The script runs in the client's cloud, under their identity, with permissions they can read beforehand. The bundle is plain JSON that they can inspect before sending.
2. **Aggregates, not data.** The bundle holds counts, percentages and yes/no facts. It holds no resource names or identifiers, no data contents, no billing line items and no negotiated rates (PROPOSAL section 7; workstream S6). Account and subscription identifiers are hashed.
3. **The consultant decides; the cloud informs.** A signal never changes a score by itself. It proposes an answer (prefill) or is shown beside the client's answer (corroborate). The consultant accepts, keeps or overrides it; an override needs a reason and is logged.
4. **Missing access is not a gap.** If a read is not permitted or a service is off, the signal is recorded as "not collected" with the reason. That is never evidence of a weak control, except where the catalogue says so: a billing export that is not enabled is itself evidence for COST-01 and COST-02 (W1-CATALOGUE section 7).
5. **No unverified signal reaches a client.** Each rule names the provider API it reads and cites the provider's documentation page. Until the rule has run against a real account, it is marked `verified: false` and treated as advisory (section 8).

## 2. What W3 builds

| Part | What it is |
|---|---|
| Bundle format | `waiq-bundle` JSON schema, version 1: manifest, per-cloud signals, collection log. Shared with W6 |
| Collector scripts | One file per cloud: `collect-aws.py`, `collect-azure.py`, `collect-gcp.py`, `collect-oci.py`. Python 3 standard library only, calling the provider CLI that every cloud shell already has. No installs |
| Rule catalogue | `collector-rules.json`: one rule per signal, naming the control, cloud, CLI call, how the result is reduced to an aggregate, and how the aggregate maps to a maturity level or to a yes/no fact |
| Permission files | The exact read-only policy per cloud, base and billing, generated from the rules, for the client to review before running |
| Engine integration | The request may carry a bundle. The engine checks it, links each signal to its control and cloud, and applies the rules in section 5 |
| Page | Load a bundle; see what was collected and not collected; accept or override proposed answers; see disagreements |
| Rules from W2 deferred to W3 | AIR-07 capped at 2 when the cloud shows AI services the client did not declare; a disagreement note when a corroborating signal contradicts an answer (W2-DESIGN section 3) |

## 3. Bundle format (version 1)

As built in W3a: one bundle per cloud, since each script covers one cloud.

```text
bundle
├─ format: "waiq-bundle", formatVersion: 1
├─ collector { name, version, rulesVersion }
├─ collectedAt (UTC time), collectedBy: "client"
├─ cloud
├─ scope { kind (account | organization | subscription | management-group | project | folder | tenancy | compartment),
│          hash (first 16 hex characters of the SHA-256 of the account id), regions (count) }
├─ permissions { base, billing: granted | partial | denied | not-requested }
├─ signals[] { rule, status: collected | partial | not-permitted | not-enabled | error,
│              metrics { name: number or yes/no, as the rule declares }, reason? }
├─ digest: SHA-256 of the canonical JSON of everything above
└─ log[] { rule, call, outcome, count }   // what was called and how it ended; outside the digest; the page drops it
```

The server turns metrics into levels with `collector-rules.json`, so the level mapping stays with LTM, not with the script.

- **Integrity.** The server recomputes the digest and rejects a bundle whose digest does not match. This catches accidental edits and corruption, not a determined forger: the client runs the script, so the bundle is labelled "client-collected" wherever it is used. A signed bundle needs the live connector (W6).
- **Age.** A bundle older than 30 days at `assessedOn` is shown but not used as automated evidence.
- **Size.** Capped at 64 KiB per bundle, without the log, which fits inside the 256 KB request cap.

## 4. Collector scripts

- **Run:** the client opens their cloud shell (AWS CloudShell, Azure Cloud Shell, Google Cloud Shell, OCI Cloud Shell), uploads one file, and runs `python3 collect-aws.py --out bundle.json`. Options: `--scope` (account, organisation, subscription list and so on), `--skip-billing`, `--dry-run` (print every call it would make and exit).
- **Reads only.** The scripts call only list, describe and get operations. A test checks every CLI call in the rules against an allowlist of read verbs per cloud, and fails the build on anything else.
- **Never starts work in the client's cloud.** No assessment runs, drift detection jobs or exports are started. The collector reads existing results (W1-CATALOGUE section 7).
- **Throttling and time.** Calls are paced and retried with backoff; a run stops after a time budget (default 20 minutes) and records what it did not reach.
- **Plain to review.** Each script is a single readable file. The client's security team can read every call before running it, and the `--dry-run` output lists them.

## 5. How a signal meets an answer

| Rule kind | Catalogue `use` | What the engine does |
|---|---|---|
| Prefill | `prefill` (19 controls) | The rule maps the aggregate to a level. The page proposes that answer, marked "from cloud data". The consultant accepts it (evidence becomes `automated`, 1.0 confidence points) or overrides it with a reason (evidence is whatever the consultant records; the override is logged) |
| Corroborate | `corroborate` (33 controls) | The signal is shown beside the client's answer. If the answer is consistent, the consultant may mark the evidence `automated`. If the signal contradicts the answer, a disagreement note is raised (below) |
| No signal | 21 controls | Questions only, as in W2 |

- **`automated` evidence needs a signal.** The contract accepts `evidence: "automated"` only when the bundle holds a collected signal for that control and cloud that supports the answer. This replaces W2's blanket refusal of automated evidence.
- **Disagreement.** When a collected signal points at least one level below the stated answer, the finding (or the "works well" entry) carries "Cloud data suggests level N or below: <signal>", and the answer cannot count as `automated`. Scores still use the consultant's answer; the disagreement is listed for the consultant to resolve before issue. Golden effect: none without a bundle.
- **Undeclared AI.** If the bundle shows managed AI services in use on a cloud where `aiUse` is `none` or the AI inventory (AIR-03) is answered at level 2 or above with no such service listed, AIR-07 counts at most level 2 and a disagreement is raised.
- **Overrides** are kept in the result (`overrides[]`: control, cloud, proposed level, chosen answer, reason, who, when) and shown in the methodology section of the report.

## 6. Order of build

The 257 candidate signals are too many to build and verify at once. W3 is split so that each step is usable and reviewed:

| Step | Content |
|---|---|
| W3a | Bundle format, digest and age checks, engine and contract integration, page flow, overrides, disagreement and undeclared-AI rules. AWS collector with the rules for the 19 prefill controls and the security corroborate rules. Tests on recorded CLI output |
| W3b | Azure collector, same scope |
| W3c | Google Cloud and OCI collectors, same scope |
| W3d | The remaining corroborate rules on all four clouds, billing and carbon reads, practice-lead review of every rule |

## 7. Testing without a client cloud

This environment cannot reach a cloud account. Each collector is tested against **recorded CLI output**: a fake CLI on the test path returns fixture JSON for each call, including throttling errors, access-denied answers and empty estates. The tests check:

- the bundle validates against the schema and its digest;
- every call is a read verb on the allowlist;
- no identifier or name from the fixtures appears in the bundle;
- each rule's aggregate and level for good, poor, empty and denied fixtures;
- the engine invariants still hold with a bundle (a better signal never lowers a score; a bundle never raises a score on its own).

Fixture shapes follow the provider CLI reference pages, cited per rule.

## 8. Verification before client use

Recorded output proves the script logic, not the provider's behaviour. Before a rule's signal can be used in a client assessment, it must run once against a real account set up for the purpose: an LTM sandbox account per cloud with known good and poor settings. Until then the rule is `verified: false`. Its signal is shown to the consultant as advisory, and it cannot support `automated` evidence. This needs sandbox accounts, which only the owner can arrange (decision E8).

## 9. Decisions for the owner

| # | Decision | Options | Recommended default |
|---|---|---|---|
| E1 | Script runtime | (a) Python 3 standard library calling the provider CLI; (b) provider SDKs (needs installs); (c) shell scripts | **(a)**: present in all four cloud shells, no installs, one readable file |
| E2 | Build order | (a) W3a–W3d as in section 6, AWS first; (b) all four clouds at once | **(a)** |
| E3 | Can a signal change a score without the consultant? | (a) No: prefill proposes, the consultant accepts or overrides with a reason; (b) yes, automatically | **(a)** |
| E4 | Contradicting signal | (a) Disagreement note; answer cannot count as automated; score unchanged; (b) also cap the control at the signal's level | **(a)**, revisit after W3d calibration |
| E5 | Identifiers in the bundle | (a) None; scopes hashed; (b) resource identifiers too, for a remediation backlog | **(a)**; identifiers wait for W6 and the data-residency decision (W-D11) |
| E6 | Where the bundle is kept | (a) In the consultant's saved file only, as the answers are (D7); the server reads it to score and keeps nothing; (b) stored server-side | **(a)** until W-D11 |
| E7 | Bundle age limit | 30 days / 90 days / none | **30 days** |
| E8 | Sandbox accounts for verification | (a) LTM provides one sandbox account per cloud before client use; (b) verify on the first client's estate with their consent | **(a)**. Until then signals are advisory only |
| E9 | Billing and carbon reads | (a) Optional second grant; skipped cleanly when not given; (b) required | **(a)** |

## 10. Effect on W2

- Without a bundle, nothing changes: every W2 golden stays as it is.
- With a bundle: new reference scenarios WS25 onward (AWS prefill accepted; one override; one disagreement; undeclared AI; a stale bundle; a denied billing grant).
- Engine 0.4.0, rules 0.4.0. New heuristics go in the claims register: the 30-day age limit, the disagreement threshold, the undeclared-AI cap and each prefill rule's level mapping.

## 11. W3a as built (22 Dec 2026)

**Files.** `collector-rules.json` and `collector.ts` (engine-core, Well-Architected IQ); `Accelerators/assets/well-architected-iq/collectors/collect-aws.py` and the generated `aws-read-policy.json` (built by `npm run build:well-architected-iq-questions`); tests in `well-architected-iq-collector.test.ts` with recorded AWS responses in `test/fixtures/waiq-collector/`; reference scenarios WS25–WS30 in `golden/well-architected-iq-cloud-data.json`. Engine 0.4.0; collector rules 0.1.0; claim CLM-WAF-013.

**AWS checks (18).** Each turns counts into the range of levels the data allows.

| Sets a bound | Informs only (the data cannot bound the level honestly) |
|---|---|
| OPS-01 owner tags, OPS-07 organisation, SEC-02 sign-in, SEC-05 open admin ports, SEC-07 unencrypted storage, SEC-09 audit trail and GuardDuty, SEC-12 public storage, AUTO-03 guardrails, COST-09 cost policies | SEC-01 Security Hub, SEC-03 Access Analyzer, SEC-04 secrets rotation, SEC-08 Inspector, REL-02 single-zone resources, REL-03 backups, AUTO-02 pipeline identity, AIR-03 AI resources, AIR-06 guardrails |

Every rule cites the AWS CLI reference page for each call, and every rule is `verified: false` (E8).

**What the cloud data does.**
- A **range** per control and cloud; several checks narrow it. A metric that was not read sets no bound.
- A **proposal** only where the data fixes one level (in the poorly run test account, SEC-09 at level 0). The page offers "Use this answer".
- A **disagreement** where the stated level is above the range: a consultant note on the finding or "works well" entry, and a list in the result (E4).
- An **override reason** where the answer departs from a proposal. A missing reason blocks the client view, the same way unanswered questions do, rather than refusing the request; otherwise the consultant could not see the proposals before answering.
- **Automated evidence** only where a verified, current check shows at least the stated level. No check is verified, so in practice none is accepted yet.
- **Stale bundles** (over 30 days) are listed and not used.
- The **client view** carries no cloud data.

**Changes from the design, found while building.**
1. **The undeclared-AI cap is dropped.** The W2 rule already caps AI governance (AIR-07) at level 1 when AI use is unknown, and the AI questions are not asked when it is none, so a cap at 2 could never apply. AI resources found when the set-up records none or unknown are flagged to the consultant instead. Cloud data therefore never changes a score.
2. **A refused read drops the count.** If any Region refuses a read, the count behind it is left out, because a count missing a Region could set a false bound (for example, zero Config rules). Found by the all-refused test, which first produced zeros.
3. **Bundle per cloud** and the field changes in section 3.

**Deferred.** COST-01 (billing read, W3d); AUTO-01 (CloudTrail event history, W3d); OPS-03, REL-05, REL-06 and REL-09 AWS checks (W3d); Azure (W3b); Google Cloud and OCI (W3c); practice-lead review of every rule (W3d); sandbox verification (E8, needs the owner's sandbox accounts).

**Tests.** The collector runs against a stand-in AWS CLI. The tests check that:
- every call is a declared read and matches the published policy;
- no identifier, name, tag value or Region name from the recorded responses reaches the bundle;
- throttled calls are retried;
- refused reads become "not permitted";
- partial refusals drop counts;
- a changed bundle fails its digest;
- cloud data never changes a score, verified or not;
- the client view carries none of it.

The W2 reference results (WS1–WS24) are unchanged.

## 12. W3b as built: Azure (22 Dec 2026)

**Files.** `collectors/collect-azure.py` and the generated `azure-read-access.json`; 18 Azure rules in `collector-rules.json` (rules 0.2.0, so the AWS script moves to 0.1.1 with no other change); tests in the "Azure collector (W3b)" block of `well-architected-iq-collector.test.ts` with recorded responses `azure-good.json` and `azure-poor.json` read by a stand-in Azure CLI (`fake-az.py`).

**How it reads.** Almost every check is an Azure Resource Graph query that ends in `summarize`, so Azure counts and only totals reach the script. Exceptions:
- the subscription list, held in memory only to read each subscription's activity log export setting through Azure Monitor;
- two Microsoft Graph GET requests for conditional access and security defaults.

The bundle scope is the tenant, hashed.

**Access.** Reader on the tenant root management group, or on each management group or subscription in scope. Resource Graph shows only what the identity can read, so Reader is the narrowest grant that works. The sign-in check (AZ-SEC-02) also needs the Global Reader or Security Reader role in Entra ID; without it, that check alone is not permitted. The access file lists every call.

**Checks (18), the same controls as AWS.**

| Sets a bound | Informs only |
|---|---|
| OPS-01 owner tags, OPS-07 management groups, SEC-02 MFA for all users, SEC-05 open admin ports, SEC-07 HTTP and old TLS on storage, SEC-09 Defender and activity-log export, SEC-12 public blob access and open disk export (at most level 2: settings, not proven exposure), AUTO-03 and COST-09 no policy assignments | SEC-01 secure score, SEC-03 broad Owner assignments, SEC-04 managed identities and Key Vault, SEC-08 Defender for Servers, REL-02 zonal compute, REL-03 vault immutability and protected items, AUTO-02 federated credentials, AIR-03 AI resources and Global deployments, AIR-06 content filters |

**Two Azure details.**
- Management groups readable means at least the tenant root group is seen. A count of zero is therefore treated as "not readable", not as "no hierarchy". The same applies to the subscription list.
- Owner-tag share counts every resource the identity can read, untagged ones included. It is still only an upper bound on the production share.

**Tests.** The tests cover the same ground as AWS: every query ends in a summary, the requests are GETs to Microsoft Graph, and other commands are list or show. They also check that no tenant, subscription, user, policy or workspace name reaches the bundle, that a throttled call is retried, and that refused reads become "not permitted". The poorly run tenant is bounded on the nine expected controls and the well-run one on none. An AWS and an Azure bundle are read together, each against its own cloud, without changing the score. A browser test loads both files.

**Not yet read on Azure (W3d).** Cost allocation (billing), infrastructure as code (activity log writes), databases and AI resources in SEC-07, Privileged Identity Management, app-registration federated credentials, and whether a policy denies or audits. All 18 rules are `verified: false` until a sandbox tenant runs them (E8).

## 13. W3c as built: Google Cloud and OCI (22 Dec 2026)

**Files.**
- `collectors/collect-gcp.py` (gcloud) and `collectors/collect-oci.py` (OCI CLI). Each is standalone, uses the Python standard library only, and runs in its cloud's shell.
- Generated access files: `gcp-read-access.json` (predefined viewer and reviewer roles) and `oci-read-policy.json` (IAM policy statements using only the inspect and read verbs).
- 26 rules in `collector-rules.json`, which moves to version 0.3.0. The AWS script becomes 0.1.2 and the Azure script 0.1.1, with no other change.
- Tests: the "gcp collector (W3c)" and "oci collector (W3c)" blocks, and "Four clouds together". They run against `fake-cli.py`, which stands in for both CLIs, with recorded good and poor estates for each cloud.

**How it reads.** Both collectors list resources and count them in memory. Names and identifiers stay in the script's memory and never reach the bundle.
- **Google Cloud.** Most counts come from Cloud Asset Inventory searches at the organisation; the rest are per-project list commands. The scope is the organisation, hashed. Without an organisation, the scope is the hashed project list, and the two organisation-policy checks are recorded as "not enabled" rather than as weak.
- **OCI.** Commands loop over every compartment in every subscribed region. The scope is the tenancy, hashed. Search results count resources and owner tags, and spot resources misplaced in the root compartment (users, groups, policies and the like are expected there and are not counted).

**Checks.**

| Cloud | Sets a bound | Informs only |
|---|---|---|
| Google Cloud (14) | OPS-01 owner labels; OPS-07 no organisation, no folders, or projects at the root; SEC-05 firewall rules open to SSH or RDP; SEC-12 buckets granted to everyone, or prevention not enforced anywhere (level 2); COST-09 and AUTO-03 no organisation policies | SEC-03 Owner grants, SEC-04 secrets and service account keys, SEC-07 customer-managed keys and old TLS, SEC-09 Data Access logs, REL-02 single-zone groups and databases, REL-03 Cloud SQL backups, AUTO-02 workload identity pools, AIR-03 Vertex AI resources |
| OCI (12) | OPS-01 owner tags; OPS-07 no compartments, or resources in the root (level 2); SEC-02 users without MFA, or users with API keys (level 2); SEC-05 security lists open to SSH or RDP; SEC-09 Cloud Guard off (level 0); SEC-12 public buckets; COST-09 no tag defaults and no quotas | SEC-01 Security Zones, SEC-03 broad manage statements, SEC-07 Vault keys, REL-02 availability and fault domains, AIR-03 dedicated AI clusters and model deployments |

**Two details.**
- **Regions.** The Google Cloud bundle reports 0 regions: its checks read at organisation or project level and do not count regions. The OCI bundle reports the tenancy's subscribed regions.
- **Refused reads.** A refused project, compartment or region drops that count altogether rather than reporting a smaller number, as on AWS.

**Tests.** Each cloud has the same tests as AWS and Azure:
- the declared calls match the rules, and only those read commands run;
- a dry run makes no calls;
- the access file grants reading only;
- the bundles pass the server checks;
- no organisation or tenancy id, project, user, member, tag value, region or key fingerprint reaches the bundle;
- a throttled call is retried;
- refused reads never set a bound;
- the poor estate is bounded on the expected controls and the good one on none.

The "Four clouds together" test reads one bundle per cloud without changing the score, and a browser test loads all four files. WS1 to WS30 are unchanged.

**Not yet read (W3d).**
- Google Cloud: billing, IAM Recommender, Security Command Center, VPC Service Controls, Model Armor, Backup and DR vaults, and folder-level policies.
- OCI: network security groups, Cloud Guard problems, identity-domain sign-on policies, database backups, Generative AI guardrails, and policies below the root compartment.

All 26 rules are `verified: false` until a sandbox runs them (E8).

## 14. W3d as built: billing grant, remaining checks and rule review (22 Dec 2026)

**Files.** Collector rules 0.4.0 hold 81 checks (AWS 25, Azure 23, Google Cloud 17, OCI 16). All four scripts move to 0.2.0. New generated file: `aws-billing-policy.json`. The Azure, Google Cloud and OCI access files gain an optional `billing` section. Tests are in the "Billing grant (W3d, E9)" and "Remaining checks (W3d)" blocks of `well-architected-iq-collector.test.ts`.

**Billing grant (E9).** Six checks need the second grant: AWS COST-01, COST-02 and SUS-05, and COST-02 on Azure, Google Cloud and OCI.
- **The grant is separate.** On AWS it is its own policy file. On the other clouds it is its own section of the access file: Cost Management Reader on Azure, Billing Account Viewer on Google Cloud, and `read usage-budgets` on OCI.
- **`--skip-billing` skips it cleanly.** The collector makes no billing call, writes no billing signal and records `billing: not-requested`.
- **A refused grant is recorded as `billing: denied`.** Each billing check then reads "not permitted", and the base checks are untouched.
- **No amounts leave the cloud.** AWS COST-01 writes the share of last month's amortised cost that carries an owner tag value, never an amount. The tests check that no amount, currency, tag value or budget name reaches the bundle.

**Remaining checks.** OPS-03 (telemetry and alerting), REL-05 (autoscaling), AUTO-01 (infrastructure as code) and REL-09 (fault injection) now have checks wherever a reliable read exists:

| Control | AWS | Azure | Google Cloud | OCI |
|---|---|---|---|---|
| OPS-03 | Log groups and retention; alarms | Workspaces, alert rules, Application Insights | Alerting policies; log sinks | Log groups; alarms |
| REL-05 | Groups with scaling and predictive policies | Autoscale settings | Autoscalers per managed group | Autoscaling configurations per pool |
| AUTO-01 | Console share of sampled CloudTrail writes; stacks | Portal and user share of Resource Graph changes (14 days) | Not read: no sourced way to tell console writes | Resource Manager stacks |
| REL-09 | Fault Injection Service experiments (12 months) | Chaos Studio experiments | Not read: no native service | Not read: no native service |
| COST-01 | Owner tag activation and allocated share (billing) | Not read: needs a POST query | Not read: needs a BigQuery export | Not read: needs a POST query |
| COST-02 | Budgets, forecast alerts, anomaly monitors (billing) | Budgets and anomaly alerts per subscription (billing) | Budgets per billing account (billing) | Budgets and alert rules (billing) |
| SUS-05 | Data Exports of the carbon table (billing) | Not read | Not read | Not read |

AWS `lookup-events` joins the read verbs. It reads CloudTrail event history and changes nothing.

**Why none of the W3d checks sets a bound.** Each W3d check leaves a valid answer unseen, so all 19 inform only:
- telemetry can go to a third-party tool;
- fixed capacity with proven headroom is a valid REL-05 answer;
- the console-write sample covers every environment, not only production;
- fault injection can use other tools;
- budgets and anomaly monitors can sit in a management account or billing scope the collector does not read.

The consultant sees the counts beside the question, as for every check, and E4 is revisited after calibration on sandbox data.

**Rule review.** I reviewed every rule that sets a bound (31 across the four clouds) and fixed three that could cap a score wrongly:

| Rule | Problem found | Fix |
|---|---|---|
| OCI-SEC-02 | Service users (no console password) and federated users (MFA at their identity provider) were counted as "without MFA" | Counts console users with a local password only; fixtures now include both kinds |
| GCP-OPS-01 | Resource types that cannot carry labels pulled the owner-label share down | Counts only workload types that take labels |
| OCI-OPS-01 | Users, groups and policies were counted as unowned resources | Identity objects left out of the share |

Two bounds stay as they are, with clearer caveats:
- **GCP-SEC-05 and OCI-SEC-05** count the default network's or VCN's own rules. Those rules allow SSH from anywhere unless changed, which is itself an exposure that CIS benchmarks flag.
- **The other bounds** match those accepted in calibration for AWS (W3a).

This review is my own, not a practice-lead sign-off. The practice leads still review the rules before the checks are verified (E8).

**Tests.**
- For each cloud: `--skip-billing` makes no billing call and writes no billing signal; a refused billing grant leaves the base checks granted; the billing checks set no bound; the base and billing AWS policies do not overlap.
- AWS cost data produces shares only, never amounts.
- The W3d checks inform only, and the recorded estates read as expected.
- The browser test shows the billing permissions link and the billing status.
- Reference scenario WS25 gains the seven new AWS signals, each at the full 0–4 range: no score, proposal or disagreement changes. WS1 to WS24 are unchanged.

**What remains.**
- **Sandbox verification (E8):** one sandbox per cloud from the owner.
- **Practice-lead sign-off:** of all 81 rules.
- **Reads that need a query API, not a list:**
  - COST-01 outside AWS;
  - deeper checks, such as Security Command Center, Cloud Guard problems, Privileged Identity Management, network security groups and Model Armor;
  - the catalogue's other automated signals: OPS-09, SEC-06, SEC-11, REL-06, REL-08, REL-11, PERF-03 to PERF-08, COST-03 to COST-06, SUS-02, SUS-04, AUTO-04, AUTO-05, AUTO-07, AUTO-08, and AIR-02, AIR-04, AIR-05, AIR-07, AIR-08 and AIR-09.

  These are a later increment, to be prioritised once sandbox data shows which checks earn their place.

## 15. Practice review fixes as built (22 Dec 2026)

The four practice leads reviewed all 81 rules ([W3-PRACTICE-REVIEW.md](W3-PRACTICE-REVIEW.md)). The owner accepted every recommended default (D1–D8), and this section records what was built. Collector rules are now 0.5.0 (83 checks, 26 with a cap, down from 31); the four scripts are 0.3.0.

**Caps (D1).**

| Rules | Before | After |
|---|---|---|
| OPS-01, all clouds | Caps at 0, 1, 2 and 3 by share | One cap: below half tagged allows at most level 2. Default keys add `businessunit` and `opsteam` and drop the cost-centre keys |
| AWS-SEC-02 | Root MFA off caps at 1 | Only when the root user has a password or key |
| AZ-SEC-02, OCI-SEC-02, GCP-SEC-05, OCI-SEC-05, OCI-SEC-09 | Caps | Inform only (platform MFA, identity domains and hierarchical firewall policies are not read; third-party detection is valid) |
| AWS-SEC-09, AZ-SEC-09 | Native detection off caps at 0 or 1 | Inform only; the audit-trail caps stay |
| AZ-SEC-07 | TLS below 1.2 caps at 1 | Shown, no cap; the HTTP cap stays |
| SEC-12 on AWS, Google Cloud and OCI | A public bucket caps at 1 | At 3. Grants a block overrides are not counted. Azure disk export informs only |
| AZ-AUTO-03, AZ-COST-09, AZ-SEC-03 | Subscription scope | Read from the tenant root management group |
| GCP-AUTO-03, GCP-COST-09, GCP-SEC-12 | Organisation only | Organisation, folders and projects; prevention read as each project's effective policy |
| OCI-COST-09, OCI-SEC-01 | Root compartment only | Every compartment |
| GCP-OPS-07 | A refused organisation read became "not in an organisation" | Left unread; the project filter names the organisation |
| OCI-OPS-07, OCI-OPS-01 | Landing-zone types counted as misplaced; terminated objects counted | Workload types only; deleted and terminated left out |

**Calls (D2).**
- OCI-REL-02 uses `read instances`, and reports spread per region.
- AZ-OPS-01 uses a regex in place of `mv-apply`, counts top-level types, and counts a resource-group owner tag.
- OCI Search and the Azure subscription list are paged.
- The GCP-COST-02 crash is fixed. A Google API switched off in the caller's project is an error, never "nothing found". Any unexpected reply now fails one check, never the run.
- The AWS billing policy adds `aws-portal:ViewBilling`, and Cost Explorer, Budgets and Data Exports are pinned to `us-east-1`.
- AWS-COST-01 uses two ungrouped totals, with credits, refunds and tax left out; it takes the best of every active owner key and counts cost exports.
- Azure deployments, content-filter policies and federated credentials are read per parent through Azure Resource Manager, since Resource Graph does not hold them.
- Smaller fixes:
  - composite alarms;
  - Cloud SQL read replicas;
  - compliance-mode vault locks and completed restores;
  - completed FIS experiments within the 120 days AWS keeps;
  - relational RDS engines only;
  - EKS OIDC providers left out;
  - platform changes left out of AZ-AUTO-01;
  - autoscalers from the managed-group list;
  - CloudTrail Lake;
  - boot volumes;
  - IPv6 `::/0`;
  - an allow-list of Azure error codes.

**Access (D3, D4).**
- **Azure:** a custom role with `*/read`, less the actions that query Log Analytics and Application Insights data, assigned at the tenant root. Security Reader in Entra ID. The lead suggested listing read actions per type; that would hide most types from OPS-01's denominator, so the role keeps `*/read` and removes the data reads instead. The exact action names are to be confirmed on the sandbox.
- **Google Cloud:** `roles/storage.bucketViewer` replaces basic Viewer, and a custom role with `logging.sinks.list` and `logging.sinks.get` replaces Logs Viewer.
- **Billing:** opt-in, with `--billing`.

**Scope hash (D5).** HMAC-SHA-256 keyed with a per-engagement key. The page creates the key, saves it with the assessment and shows it in the run command (`--engagement-key`). Without a key, a random one is used and discarded.

**Single-account bundles (D6).** A disagreement from an AWS bundle read in one account ends "Read from one AWS account, not the whole estate.

**New checks (D7).**
- **AZ-REL-11:** geo-redundant and cross-region-restore vaults, and Site Recovery items.
- **GCP-REL-11:** Cloud SQL primaries with a cross-region replica, plus Backup and DR vaults, plans and associations, and snapshot schedules.

Both inform only. AWS-REL-11 (`backup:GetBackupPlan`) and OCI-REL-11 need new permissions and wait for sandbox data.

**Tests.**
- Existing tests are updated to the new caps; each changed expectation names the decision behind it.
- New tests (W3e) cover:
  - the keyed hash;
  - tenant-root scoping;
  - subscription paging;
  - the Google billing API off;
  - an unexpected reply;
  - a hidden organisation;
  - folder policies;
  - OCI Search paging and workload types;
  - OCI spread per region and the read verb;
  - Google least-privilege access;
  - the inform-only rules.
- WS25 to WS30 change their disagreement notes only: AWS OPS-01 and SEC-12 move from "at most 1" to "at most 2". No score or proposal changes.

**Sandbox order (D8).** The setup, seeds, commands and expected readings are in [W3-SANDBOX-RUN-SHEET.md](W3-SANDBOX-RUN-SHEET.md).
1. AZ-SEC-02 (Graph token).
2. OCI-SEC-02 (identity domains).
3. The gcloud bucket field names.
4. Organisation-level S3 Block Public Access.
5. The Resource Graph comment line and regex.
6. The OCI permission names and Search type names.
7. The Azure custom role's action names.
