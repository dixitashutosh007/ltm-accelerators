# Well-Architected IQ W6: live connectors, design

**Date:** 27 Dec 2026. **Status:** decisions L1 to L10 below are taken by Claude under owner decision W-D20 (PROPOSAL section 11), using the recommended options; the owner can override any of them. L3 settles W-D11 (data residency) for W6. Nothing is built yet.
**Plan:** [PROPOSAL.md](PROPOSAL.md), phase W6 and section 7. **Builds on:** the W3 bundle format and collectors ([W3-DESIGN.md](W3-DESIGN.md)).

W6 lets a consultant scan a client's cloud from the product, using temporary read-only access the client grants and can revoke. The offline collector (W3) stays as the default for clients who issue no access at all, which is common in BFSI and the public sector.

## 1. What W6 must keep

These come from PROPOSAL section 7 and the W3 principles, and W6 does not relax them:

1. **Read-only, temporary access.** No write permission, and no standing access. Each grant expires on its own or is revoked by the client after the scan.
2. **No secrets held.** Credentials are never written to storage, never logged and never sent to the browser.
3. **Aggregates, not data.** A live scan produces exactly the W3 bundle: counts, percentages and yes/no facts, identifiers hashed, no data contents, no billing line items or negotiated rates.
4. **The consultant decides, the cloud informs.** A live signal prefills or corroborates an answer and never changes a score by itself.
5. **No unverified signal reaches a client.** Rules stay advisory until they have read a real account correctly (W3 decision E8). W6 does not change this.
6. **Every scan is logged.** The log records who ran it, the scope, the permissions used, and when access ended.

## 2. How it works

```text
Consultant's page ──(1) client authorisation recorded──▶ API (Cognito)
       │                                                   │
       │ (2) "Run scan" for one cloud and scope            ▼
       │                                        Scan job (isolated, one per scan)
       │                                          ├─ obtains short-lived access (section 3)
       │                                          ├─ runs the same collector rules as W3
       │                                          ├─ builds a waiq-bundle, signs its digest
       │                                          └─ writes an audit record (section 6)
       ◀───────────(3) signed bundle returned to the page──┘
```

The page loads the bundle exactly as it loads an uploaded one. The engine sees `collectedBy: "connector"` and a valid signature, and labels the evidence "collected by LTM's connector" instead of "client-collected".

## 3. Access per cloud

No cloud needs the client to hand over a password or key. AWS, Azure and Google Cloud all trust an identity LTM already runs, so nothing secret crosses between the parties.

| Cloud | What the client sets up | How the scan job gets access | Ends |
|---|---|---|---|
| AWS | An IAM role in their account or organisation, with LTM's published read-only policy (the W3 access file) and a trust policy for LTM's scan role, conditioned on an ExternalId unique to the engagement | `sts:AssumeRole` with the ExternalId, session of at most one hour | Session expiry; the client deletes the role after the scan |
| Azure | Admin consent to LTM's multi-tenant app, plus Reader and Security Reader (and optional Cost Management Reader) on the chosen scope | The app signs in with a federated credential issued to LTM's AWS scan role. LTM holds no client secret | Token expiry; the client removes the role assignments and the app's consent |
| Google Cloud | A workload identity pool and provider trusting LTM's AWS account and scan role, with Viewer and Security Reviewer (and optional billing viewer) granted to that principal | Workload identity federation exchanges the AWS identity for a short-lived Google token. No service-account key | Token expiry; the client deletes the provider or the grant |
| OCI | **Not in W6's first release** (L5). OCI has no comparable way to trust an identity outside OCI without a key or an identity-domain federation built per client | — | — |

The page gives the client the exact setup files. These are the W3 access files plus each cloud's trust or federation template, filled in with the engagement's ExternalId or audience. It also gives a teardown checklist to run after the scan.

**Sources to add before code (W6a).** Every provider statement above becomes a V claim in the register before the code that relies on it, read at the providers' documentation:
- AWS role assumption with ExternalId and maximum session duration;
- Entra workload identity federation with an external identity provider;
- Google workload identity federation with AWS;
- OCI's identity-federation options, to confirm L5.

## 4. The scan job

- **Same rules, same output.** The job runs the W3 collector scripts unchanged (`collect-aws.py`, `collect-azure.py`, `collect-gcp.py`), with the providers' CLIs, in a container. One implementation of each rule serves both routes, so a fix reaches both, and the client's security team can read the same scripts whether they run them or LTM does.
- **Isolated per scan.** Each scan is its own short-lived container task with no persistent disk, receiving the temporary credentials in memory. AWS Lambda's 15-minute limit is shorter than the collectors' 20-minute budget, so the job runs as an ECS Fargate task.
- **Narrow identity.** LTM's scan role may only assume roles that carry the engagement's ExternalId, and federate to Azure and Google. It can read nothing in LTM's own account except the signing key it uses.
- **Network.** The task reaches only the providers' API endpoints, through a domain allowlist.
- **Signed result.** The job signs the bundle's digest with an asymmetric KMS key. The engine verifies the signature, which closes the gap W3 recorded: a client-collected bundle can be edited before upload, but a connector bundle cannot be edited without breaking the signature.
- **Time and retries.** As W3: paced calls, backoff, a 20-minute budget, and "not collected" with a reason for anything not reached.

## 5. Consent and authorisation in the product

Before the **Run scan** button is enabled, the consultant records:
- the client's authoriser (role, not personal data beyond a name), the date, the cloud, the scope, and whether billing is included;
- confirmation that the client has seen the permission file and the data handling statement (section 7).

The authorisation is valid for 14 days. A scan outside that window, or wider than the recorded scope, is refused. Only users with the consultant role can run scans.

## 6. Scan audit log

One append-only record per scan, kept for the retention period the platform already applies to audit records:

| Field | Value |
|---|---|
| Scan id, engagement | Generated ids |
| Run by | Cognito user id and role |
| Authorisation | Authoriser's role, date, recorded scope |
| Cloud and scope | Cloud, scope kind, scope hash (as in the bundle) |
| Access | Method (assume-role, federation), role or app reference hashed, granted and expiry times |
| Permissions used | The rule ids run, and the provider actions they call (from the rules file) |
| Outcome | Signals collected, not permitted, not enabled, errors; bundle digest |
| Access ended | Session or token expiry time, and whether the client confirmed teardown |

The log never holds credentials, tokens, resource names or metrics. The client gets a scan receipt: the same fields, downloadable from the page and listed in the consultant edition's evidence appendix.

## 7. Data residency (settles W-D11 for W6)

**What moves.**
- A live scan moves temporary credentials (in memory, inside the scan job) and returns a bundle of aggregates.
- Well-Architected IQ stores no assessment server-side today. Each request is evaluated and answered, and the answers and bundles stay in the consultant's browser.
- What persists on LTM's side is the audit record of section 6, which holds no client data beyond hashed scope and counts.

**The decision (L3).**
- Keep the platform in AWS Mumbai (ap-south-1). The scan job runs there.
- State the transfer plainly in the data handling statement the client sees before authorising a scan. Configuration aggregates are processed in India for the duration of the scan, nothing but the audit record is stored, and the bundle can be inspected.
- For Saudi government entities, critical national infrastructure, and any client whose contracts or regulator restrict processing outside the country, live scans are off by default. They use the offline collector and review the bundle before sending it.

**Why.**
- The bundle is minimised by design: hashed identifiers, no contents, no billing lines.
- Nothing is stored except the audit record.
- In-country scan runners in the EU, the US and the Gulf add cost and operations for a risk that minimisation already reduces.

**Revisit when:**
- a client requires in-country processing as a condition of a live scan; or
- the product starts storing assessments server-side.

The design keeps the scan job region-independent, so a regional runner can be added without changing the bundle or the engine.

## 8. Decisions (taken under W-D20; the owner can override)

| # | Topic | Options | Taken |
|---|---|---|---|
| L1 | Implementation | (a) run the W3 scripts in a container; (b) rewrite the rules with provider SDKs in TypeScript | **(a)**: one rule implementation, and the client can read the code |
| L2 | Where the job runs | (a) ECS Fargate task per scan; (b) Lambda | **(a)**: the 20-minute budget exceeds Lambda's limit |
| L3 | Data residency (W-D11) | (a) Mumbai, disclosed, nothing stored but the audit record, live scans off by default for restricted clients; (b) in-country runners per region now | **(a)**, revisited on the triggers in section 7 |
| L4 | Access model | (a) role trust or federation only, no client secrets; (b) accept short-lived secrets entered in the page | **(a)** |
| L5 | OCI | (a) offline collector only for W6, live later; (b) temporary API key entered in the page | **(a)**: (b) would make LTM hold a client key, against L4 |
| L6 | Bundle trust | (a) KMS-signed connector bundles, labelled as such; (b) unsigned, same label as client bundles | **(a)** |
| L7 | Authorisation | (a) recorded client authorisation, valid 14 days, scope-bound; (b) consultant's word | **(a)** |
| L8 | Audit log | (a) append-only record plus a client receipt; (b) application logs only | **(a)** |
| L9 | Unverified rules | (a) live scans run only rules verified on a sandbox, others shown as advisory; (b) run all rules, advisory flag as in W3 | **(b)** as in W3, plus the first live scan of each cloud is against LTM's own sandbox, which also completes E8 |
| L10 | Order | (a) AWS first, then Azure and Google Cloud; (b) all three at once | **(a)**: AWS needs no federation, so it proves the job, signing and audit first |

## 9. Order of build

1. **W6a: AWS.** Claims for section 3; the scan role, ExternalId flow and setup files; the Fargate job running `collect-aws.py`; signing; engine check of connector bundles; the authorisation record; the audit log and receipt; page flow. Tests use a stubbed STS and a recorded collector run. The first live run is against LTM's AWS sandbox (E8).
2. **W6b: Azure and Google Cloud** through federation from the same scan role, with their setup and teardown templates.
3. **W6c: practice review** by the cloud and sovereignty leads, then fixes.
4. **OCI** stays on the offline collector until a federation route without a held key is confirmed (L5).

## 10. What the owner needs to do

Nothing before the build starts. Two steps come later, when W6a is ready to run:

1. **Provide an AWS sandbox account**, with no client or production data, for the first live scan. The W3 run sheet already describes one, and the same account serves both.
2. **Approve the backend deployment.** The new scan job, role and key change the platform's AWS resources, and they go through the normal pull request and CI. They need LTM's AWS account to accept the new stack.
