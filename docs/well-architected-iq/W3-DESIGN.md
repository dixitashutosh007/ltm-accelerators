# Well-Architected IQ W3: offline collector, design

**Date:** 22 Dec 2026. **Status:** E1–E9 accepted by the owner on 22 Dec 2026 (all defaults). **W3a built** (section 11); **W3b built** (section 12); W3c and W3d to follow.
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
