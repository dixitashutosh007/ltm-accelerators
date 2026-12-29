# Well-Architected IQ W6: live connectors, design

**Date:** 27 Dec 2026. **Status:** decisions L1 to L10 below are taken by Claude under owner decision W-D20 (PROPOSAL section 11), using the recommended options; the owner can override any of them. L3 settles W-D11 (data residency) for W6. **W6a in build** (section 11 records what changed while building, including L2).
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
- **Isolated per scan.** Each scan is its own short-lived build container with no persistent disk, holding the temporary credentials in memory. AWS Lambda's 15-minute limit is shorter than the collectors' 20-minute budget, so the job runs as an AWS CodeBuild build (L2, revised in section 11).
- **Narrow identity.** LTM's scan role may only assume roles that carry the engagement's ExternalId, and federate to Azure and Google. It can read nothing in LTM's own account except the signing key it uses.
- **Network.** The task reaches only the providers' API endpoints, through a domain allowlist. Deferred to W6c (section 11).
- **Signed result.** The job signs the bundle's digest with an asymmetric KMS key. The engine verifies the signature, which closes the gap W3 recorded: a client-collected bundle can be edited before upload, but a connector bundle cannot be edited without breaking the signature.
- **Time and retries.** As W3: paced calls, backoff, a 20-minute budget, and "not collected" with a reason for anything not reached.

## 5. Consent and authorisation in the product

Before the **Run scan** button is enabled, the consultant records:
- the client's authoriser (role, not personal data beyond a name), the date, the cloud, the scope, and whether billing is included;
- confirmation that the client has seen the permission file and the data handling statement (section 7);
- from W6c: the reference and SHA-256 digest of the client's signed [Live scan authorisation](LIVE-SCAN-AUTHORISATION.md) form; the answer to the restricted-client question (a "yes" or "not known" refuses live scans unless a clearance is recorded); and, for Azure and Google Cloud, confirmation that the authoriser can authorise the whole tenant or organisation (section 15).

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
- What persists on LTM's side is the audit record of section 6, which holds no client data beyond hashed scope and counts. The signed bundle is held only until the consultant's page collects it, and for at most 24 hours (section 11).
- **Corrected in W6c (V1):** the scan job reads the raw configuration in LTM's account, in memory, before reducing it to aggregates. That configuration includes names, tags and identity details that can be personal data. The offline collector does the reduction inside the client's cloud; the live connector does it in Mumbai. For EU and UK clients this is processing by LTM as a processor and a transfer to India, which needs processor terms, SCCs or the UK IDTA, and a transfer impact assessment before live scans are offered to them (W6C-REVIEW V2, counsel's list).

**The decision (L3).**
- Keep the platform in AWS Mumbai (ap-south-1). The scan job runs there.
- State the transfer plainly in the data handling statement the client sees before authorising a scan. Configuration aggregates are processed in India for the duration of the scan. The bundle is held for at most 24 hours until the consultant collects it, nothing else but the audit record is stored, and the bundle can be inspected.
- For Saudi government entities, critical national infrastructure, and any client whose contracts or regulator restrict processing outside the country, live scans are off by default. They use the offline collector and review the bundle before sending it. **W6c (V24)** widens this to government entities, critical national infrastructure and regulated financial institutions in Saudi Arabia, the UAE and Qatar, and makes it a gate: a required question before an authorisation is recorded.

**Why.**
- The bundle is minimised by design: hashed identifiers, no contents, no billing lines.
- Nothing is stored except the audit record, and the bundle for at most 24 hours.
- In-country scan runners in the EU, the US and the Gulf add cost and operations for a risk that minimisation already reduces.

**Revisit when:**
- a client requires in-country processing as a condition of a live scan; or
- the product starts storing assessments server-side.

The design keeps the scan job region-independent, so a regional runner can be added without changing the bundle or the engine.

## 8. Decisions (taken under W-D20; the owner can override)

| # | Topic | Options | Taken |
|---|---|---|---|
| L1 | Implementation | (a) run the W3 scripts in a container; (b) rewrite the rules with provider SDKs in TypeScript | **(a)**: one rule implementation, and the client can read the code |
| L2 | Where the job runs | (a) ECS Fargate task per scan; (b) Lambda; (c) CodeBuild build per scan | **(c)**, revised while building (section 11): the managed image already has the AWS CLI and Python, so there is no image to build; the 20-minute budget exceeds Lambda's limit |
| L3 | Data residency (W-D11) | (a) Mumbai, disclosed, nothing stored but the audit record (and the bundle for at most 24 hours until collected), live scans off by default for restricted clients; (b) in-country runners per region now | **(a)**, revisited on the triggers in section 7 |
| L4 | Access model | (a) role trust or federation only, no client secrets; (b) accept short-lived secrets entered in the page | **(a)** |
| L5 | OCI | (a) offline collector only for W6, live later; (b) temporary API key entered in the page | **(a)**: (b) would make LTM hold a client key, against L4 |
| L6 | Bundle trust | (a) KMS-signed connector bundles, labelled as such; (b) unsigned, same label as client bundles | **(a)** |
| L7 | Authorisation | (a) recorded client authorisation, valid 14 days, scope-bound; (b) consultant's word | **(a)** |
| L8 | Audit log | (a) append-only record plus a client receipt; (b) application logs only | **(a)** |
| L9 | Unverified rules | (a) live scans run only rules verified on a sandbox, others shown as advisory; (b) run all rules, advisory flag as in W3 | **(b)** as in W3, plus the first live scan of each cloud is against LTM's own sandbox, which also completes E8 |
| L10 | Order | (a) AWS first, then Azure and Google Cloud; (b) all three at once | **(a)**: AWS needs no federation, so it proves the job, signing and audit first |

## 9. Order of build

1. **W6a: AWS.** Claims for section 3; the scan role, ExternalId flow and setup files; the CodeBuild job running `collect-aws.py`; signing; engine check of connector bundles; the authorisation record; the audit log and receipt; page flow. Tests use a stubbed STS and a recorded collector run. The first live run is against LTM's AWS sandbox (E8).
2. **W6b: Azure and Google Cloud** through federation from the same scan role, with their setup and teardown templates.
3. **W6c: practice review** by the cloud and sovereignty leads, then fixes.
4. **OCI** stays on the offline collector until a federation route without a held key is confirmed (L5).

## 10. What the owner needs to do

Nothing before the build starts. Two steps come later, when W6a is ready to run:

1. **Provide an AWS sandbox account**, with no client or production data, for the first live scan. The W3 run sheet already describes one, and the same account serves both.
2. **Approve the backend deployment.** The new scan job, role and key change the platform's AWS resources, and they go through the normal pull request and CI. They need LTM's AWS account to accept the new stack.
3. **For Azure and Google Cloud scans (W6b), turn on outbound identity federation** in LTM's AWS account, once: `aws iam enable-outbound-web-identity-federation`, or IAM > Account settings in the console (section 13, M1). Until then the page offers AWS live scans only.

## 11. W6a: decisions while building (27 Dec 2026)

Taken under W-D20 while building the AWS connector. Each provider statement is a verified claim, CLM-WAF-316 to 327.

**L2 revised: the scan job runs as an AWS CodeBuild build, not an ECS Fargate task.**
- CodeBuild's managed Amazon Linux 2023 image already has the AWS CLI version 2 and Python 3 (CLM-WAF-321). There is no container image to build, patch or store, and the platform's Amplify deployment cannot be relied on to build one.
- Each scan is a fresh build container. The timeout is set to 30 minutes, above the collector's 20-minute budget. Billing is per build minute, so idle cost is nil, and no VPC is needed.
- The network allowlist in section 4 is deferred to W6c, because it needs a VPC with a NAT gateway and a DNS firewall. Until then:
  - the collector calls only read verbs on AWS endpoints, which the test suite enforces;
  - the collector process holds only the client's one-hour, read-only session, and never LTM's own credentials.

**Access checks in the scan job.**
- Before scanning, the job tries to assume the client's role without the external ID, as AWS advises (CLM-WAF-317). If that works, it stops and reports that the trust policy must require the external ID.
- The external ID is generated by LTM, one per engagement and account, as AWS recommends (CLM-WAF-316).
- The job assumes the client's role from its own role. That is role chaining, so the session lasts at most one hour (CLM-WAF-318). The setup template also sets the role's maximum session to one hour.
- LTM's scan role may assume only roles named `ltm-waiq-scan-…`, and none in LTM's own account.

**Setup and teardown.**
- The client deploys a CloudFormation template that the scan service builds and the page downloads. It holds the read-only policy, the optional billing policy, a trust policy for LTM's scan role, and the engagement's external ID. The service builds it from the same functions that write `aws-read-policy.json`, so the policy has one source.
- Deleting the stack removes the role and its policies (CLM-WAF-320).
- To end a session before it expires, the client revokes the role's active sessions in IAM (CLM-WAF-319). Otherwise the session ends on its own within the hour.

**Bundle hand-over.**
- The page cannot receive the bundle directly from the build. The signed bundle is therefore held in the scan record until the consultant's page collects it, and for at most 24 hours.
- The bundle is deleted when the page collects it, or when the 24 hours run out. The data handling statement in section 7 says so.

**Signing.**
- The job signs `scan id + bundle digest` with an asymmetric KMS key (ECC_NIST_P256, ECDSA_SHA_256; CLM-WAF-322).
- The scoring and report services verify the signature with the key's public half (CLM-WAF-323).
- A connector bundle whose signature does not verify is refused, as a client bundle whose digest does not match is.

**Switched off until the owner turns it on.**
- Live scans need `LTM_WAIQ_LIVE_SCANS=enabled` at deployment. Without it, the platform deploys none of the scan resources, and the page offers only the offline collector.
- This keeps the first deployment of the scan role, key and project a deliberate step, taken when the AWS sandbox (section 10) is ready.

**W6b approach confirmed from the sources.**
- **Azure:** the client creates an app registration in their own tenant, with a federated identity credential that trusts LTM's AWS issuer and scan role (CLM-WAF-324, 325). No outside app needs consent in the client's tenant, and deleting the app ends access.
- **Google Cloud:** the client's workload identity pool trusts LTM's AWS account, with an attribute condition naming the scan role (CLM-WAF-326).
- **OCI:** L5 stands. OCI's token exchange needs a client application's credentials, which LTM would have to hold (CLM-WAF-327).

## 12. W6a as built (27 Dec 2026)

**Switched off by default.** Everything below is deployed only when `LTM_WAIQ_LIVE_SCANS=enabled` at deployment. Without it there is no scan stack, function or route, the page shows no live scan section, and the scoring and report services refuse connector bundles ("live scans are not switched on"). CI synthesizes the backend both ways and checks each.

**What is deployed (stack `WellArchitectedIqScanStack`).**

| Resource | Settings |
|---|---|
| Signing key | KMS, ECC_NIST_P256, sign and verify, retained if the stack is deleted |
| Scan table | DynamoDB, one key `pk`, on demand, point-in-time recovery, deletion protection, retained, expiry on `expiresAt` |
| Scan project | CodeBuild, Amazon Linux 2023 standard image 5.0, small, not privileged, 30-minute build and queue timeouts, at most 5 builds at once. Its source is the two scripts `collect-aws.py` and `connector-aws.py`, nothing else |
| Scan role | Trusted by CodeBuild for LTM's account only. It may assume roles named `ltm-waiq-scan-*` in other accounts, and is denied every role in LTM's own account. It may sign with the key (ECDSA_SHA_256, raw messages only) and touch only its own item kinds in the table |
| Scan API | `GET` and `POST /api/well-architected-iq/scan`, consultants only; `POST` is rate-limited like the other write routes. It may start and read builds of the scan project and touch only its item kinds; it holds no STS or KMS permission |
| Scoring and report services | May read the signing key's public half, to verify connector bundles |
| Logs | One year, as for the other services |

**What the table holds.** Each kind of item is limited by IAM to the role that needs it.

| Item | Holds | Kept |
|---|---|---|
| `auth#<id>` | The authorisation: authoriser's name and role, date, billing, the external ID and role name, the scope hash (not the account id), who recorded it, and the number of scans used | 24 months |
| `scan#<id>` | The audit record of section 6 | 24 months |
| `job#<id>` | What the scan job needs: the role ARN, the external ID, the engagement key, the scope hash, billing and home Region | Deleted by the job when it ends; expires after 2 hours in any case |
| `bundle#<id>` | The signed bundle | Deleted when the page collects it; expires after 24 hours in any case |

**The flow.**
1. The consultant records the client's authorisation on the page. It is valid for 14 days including the day it was given, for one account, and allows 5 scans. The service returns the external ID (`ltm-waiq-` and 32 random hex characters), the role name (`ltm-waiq-scan-` and 8) and the setup file.
2. The client creates a CloudFormation stack from the setup file in the authorised account and sends back the role ARN.
3. The consultant runs the scan. The service checks the role ARN against the authorisation (account and role name), records the scan, and starts a build.
4. The build (`connector-aws.py`) reads its job, tries the role without the external ID and stops if that works, assumes the role with it for one hour, runs `collect-aws.py --connector` with only the client's session in its environment, checks that the bundle is for the authorised account, signs it, and stores it with the audit record. It then deletes its job.
5. The page polls the scan, loads the signed bundle as it would a collector file, and tells the service, which deletes its copy. The consultant downloads the receipt, and records teardown once the client has deleted the stack.

**What is recorded about provider errors.** Only error codes, never provider messages, which can name accounts or resources.

**Tests.**
- The scan job runs end to end against a stand-in AWS CLI that records every call and the identity it was made with. The tests check the calls (900 seconds without the external ID, then one hour with it), that the collector made its calls with the client's session only and the job's own calls with LTM's role only, that nothing identifying leaks into the record, the failure paths, and that the result verifies.
- The scan API runs with an in-memory table, and once with the real scan job between its writes and reads.
- The page runs the whole flow in a browser test, with the real API handler behind it.
- The backend checks assert each IAM grant above, so a wider grant fails CI.

**Still to do for W6a.** The first live scan, against LTM's AWS sandbox with live scans switched on (section 10), which also completes E8.

## 13. W6b: decisions before building (28 Dec 2026)

Taken under W-D20 for the Azure and Google Cloud connectors. Each provider statement is a verified claim, CLM-WAF-328 to 341. Where this section differs from the Azure and Google Cloud rows of section 3, this section applies.

**M1. One token for both clouds: AWS outbound identity federation.**
- The scan job asks AWS STS for a signed token (GetWebIdentityToken). Its subject is LTM's scan role ARN, and its issuer is the URL AWS gives LTM's account (CLM-WAF-324, 328, 329). The client's Azure and Google Cloud setup trusts that issuer and that subject only, so LTM holds no secret for either cloud.
- The token is signed with RS256, the one algorithm both clouds accept (Entra supports only RS256 issuers; Google accepts RS256 or ES256; CLM-WAF-331, 338). It lasts 30 minutes, which covers the collector's 20-minute budget.
- The scan role may ask for tokens only with RS256, at most 30 minutes, and only for the Entra audience `api://AzureADTokenExchange` or a Google workload identity provider (CLM-WAF-330).
- **Owner step, once:** outbound identity federation is an account setting (CLM-WAF-328). The owner turns it on in LTM's AWS account when switching live scans on (section 10). The deployment does not change account settings by itself. Until it is on, the page offers Azure and Google Cloud scans as unavailable, and AWS scans work as before.

**M2. Azure: an app registration in the client's tenant.**
- The client runs a setup script in Azure Cloud Shell. It creates an app registration named `ltm-waiq-scan-…` with one federated credential: LTM's issuer, LTM's scan role ARN as subject, audience `api://AzureADTokenExchange` (CLM-WAF-325, 331).
- The app gets the collector's custom reader role (from `azure-read-access.json`) on the tenant root management group, and the Microsoft Graph application permission Policy.Read.All with admin consent for the sign-in checks. Security Reader, which the offline collector uses, covers only a signed-in user, and the scan app signs in without one (CLM-WAF-332 to 334).
- The scan job signs the Azure CLI in with `az login --service-principal --federated-token` and the tenant and app ids (CLM-WAF-335). A new federated credential can take minutes to propagate (CLM-WAF-331), so a sign-in refused just after setup is retried for up to five minutes.
- Teardown: a script deletes the role assignment and the app, which removes its credential and consent.

**M3. Google Cloud: impersonating a key-less service account.**
- The client runs a setup script in Cloud Shell, in a project they choose. It creates a workload identity pool and an OIDC provider that trusts LTM's issuer, maps `google.subject=assertion.sub`, and accepts only tokens whose subject is LTM's scan role ARN (CLM-WAF-326, 338, 339).
- Google recommends granting roles to the federated principal directly, but the Organizations API does not support federation, and Cloud Storage supports it only for some buckets (CLM-WAF-340). The collector lists organisations and buckets. The script therefore creates a service account with no keys, grants it the collector's roles (from `gcp-read-access.json`) on the organisation, and lets only LTM's federated principal impersonate it (roles/iam.workloadIdentityUser). Service accounts are not subject to federation limits.
- The scan job signs gcloud in with a credential configuration file that points at the token (`gcloud auth login --cred-file`, CLM-WAF-338).
- Teardown: a script deletes the provider, the pool and the service account, and removes its organisation roles.

**M4. The scan job.**
- One CodeBuild project per cloud, each installing its CLI at a pinned version from the vendor's signed package repository: Azure CLI 2.94.1 with the Resource Graph extension, and gcloud 596.0.2 (CLM-WAF-336, 337, 341). The pins are reviewed each quarter with those claims, because Google keeps package versions for a year.
- The job code shared with the AWS job (table access, signing, the audit record) moves into one module, so the three jobs cannot drift apart.
- As for AWS: the collector runs with no AWS credentials in its environment, holding only the client's signed-in CLI. The job checks that the bundle is for the authorised tenant or organisation, signs it, and records only error codes.
- Unlike the AWS external ID check, there is no "without the trust" test to run. The trust names LTM's role in the client's own setup, and the job checks the scope instead.

**M5. Authorisation and scope.**
- Azure: the authorisation names the tenant (hashed, as in the bundle). The scan names the app (client) id the setup script printed.
- Google Cloud: the authorisation names the organisation (hashed). The scan names the project number, the pool and provider ids, and the service account the setup script printed.
- Projects outside an organisation stay on the offline collector, because the scope hash of the collector's project list cannot be checked before the scan.

## 14. W6b as built (28 Dec 2026)

**Switched off by default, as W6a.** Nothing below is deployed without `LTM_WAIQ_LIVE_SCANS=enabled`. With it, Azure and Google Cloud are offered only once LTM's outbound identity federation is on: the scan API reads the issuer with `iam:GetOutboundWebIdentityFederationInfo` (once an hour, or every five minutes while it is off), and the page lists a cloud only when the API reports it available.

**Two changes from section 13, taken while building (W-D20).**
- **A scan role per cloud.** Each of the Azure and Google Cloud jobs has its own CodeBuild role, and that role's ARN is the token's subject. The client's trust therefore names a role that can do one thing: get an RS256 token of at most 30 minutes for that one cloud's audience. Neither role may assume any role (an explicit deny), and the AWS scan role may get no token. A token obtained for Azure cannot be presented to a client's Google Cloud provider, or the reverse.
- **LTM names the Google Cloud pool and provider.** The authorisation fixes the pool id (`ltm-waiq-` and the same eight hex digits as the service account) and the provider id (`ltm-waiq-aws`). The script prints the project number and the service account only, and the service checks the service account's name against the authorisation.

**What is added to the scan stack.**

| Resource | Settings |
|---|---|
| Azure and Google Cloud scan projects | CodeBuild, as the AWS project (Amazon Linux 2023 standard image 5.0, small, not privileged, 30-minute timeouts, at most 5 builds at once, the same log group). The install phase adds the Azure CLI 2.94.1 with the Resource Graph extension, or gcloud 596.0.2, from the vendor's signed repository |
| Their roles | Trusted by CodeBuild for LTM's account only. `sts:GetWebIdentityToken` only with `sts:SigningAlgorithm` RS256, `sts:DurationSeconds` at most 1,800, and an audience that is `api://AzureADTokenExchange` (Azure) or matches `https://iam.googleapis.com/projects/*/locations/global/workloadIdentityPools/ltm-waiq-*/providers/ltm-waiq-aws` (Google Cloud), with a Null condition so an audience must be named (CLM-WAF-330). Signing and table grants as the AWS role |
| Job source | The same S3 asset, which now holds the three collectors, the three scan jobs and the shared module `waiq_connector.py`. A test fails if a scan job imports a module the asset leaves out |
| Scan API | May also start and read builds of the two new projects, and read the federation issuer. Nothing else in IAM |

**What the table holds, in addition.**

| Item | Holds |
|---|---|
| `auth#<id>` for Azure | As for AWS, but the tenant hash in place of the account hash, and the app's display name, LTM's issuer and the Azure scan role in place of the external ID and role name |
| `auth#<id>` for Google Cloud | The organisation hash, the service account's id, LTM's issuer and the Google Cloud scan role |
| `job#<id>` | Azure: the tenant id and app (client) id. Google Cloud: the organisation id, project number, pool and provider ids and the service account. These identifiers are held on the job item only, deleted when the job ends (two hours at most), so the scan job can sign in |
| `scan#<id>` | As for AWS, with `access.method` "federated", a keyed hash of the app id or service account, and `accessEndedAt`, when the job signed the CLI out |

**The flow.**
1. The consultant chooses the cloud (when more than one is in scope and available) and records the authorisation with the tenant id or the organisation id. The service returns a setup script and a teardown script, written for that authorisation.
2. The client reads the script and runs it: in Azure Cloud Shell as a Global Administrator with elevated access, or in Cloud Shell with `ORGANIZATION_ID` and `PROJECT_ID` set. No secret, password, certificate or key is created. The script prints the ids to send back.
3. The consultant enters the ids and runs the scan. The service checks the tenant or organisation against the authorisation's hash, and the Google Cloud service account's name, then starts that cloud's build.
4. The build (`connector-azure.py` or `connector-gcp.py`) gets one token, signs its CLI in within a folder of its own (`az login --service-principal --federated-token`, retried while Entra answers AADSTS70021; or `gcloud auth login --cred-file` with an external account configuration that impersonates the service account), runs the collector with `--connector` and no AWS setting in its environment, signs the CLI out, deletes the folder and the token, checks the scope, signs and stores the bundle and the record, and deletes its job.
5. The page loads the signed bundle as for AWS, then the receipt and the teardown record ("the client ran the teardown script").

**Tests.**
- Both scan jobs run end to end against stand-ins for the AWS CLI (the table, KMS and the token) and for the Azure CLI or gcloud, which check the sign-in against the client's trust: LTM's issuer, the scan role as subject and the cloud's audience. The tests check the token request (RS256, 1,800 seconds, the audience, the Regional endpoint), that every collector call was made signed in as the client's identity with no AWS credential in reach, that the sign-in is removed when the job ends, the wrong-scope and refused-trust paths, the retry while a credential propagates, and that nothing identifying reaches the record.
- The AWS job keeps its 13 tests unchanged after moving to the shared module.
- The scan API tests cover availability, both setup scripts (checked with `bash -n`, and against the published access files), the checks before a scan, and the real Azure job between the API's writes and reads.
- The browser test runs the Azure flow with the real API handler behind it, and a second checks that Azure and Google Cloud are not offered while federation is off.
- The backend checks assert the new projects, roles, token conditions and API grants, with live scans on and off.

**Still to do for W6b.** The first live Azure and Google Cloud scans, against LTM sandbox tenants, once outbound identity federation is on (section 10). They also confirm two things the tests cannot: that the CLIs install from the vendors' repositories on the CodeBuild image, and that the CodeBuild image's AWS CLI has `sts get-web-identity-token` (if it does not, the job stops with "could not get its sign-in token (CliError)", and the build installs a newer AWS CLI). The network allowlist for the scan builds is W6c.

## 15. W6c: review fixes as built (28 Dec 2026)

The practice-lead review, and the decisions V1 to V27, are in [W6C-REVIEW.md](W6C-REVIEW.md). W6c-2 built V1, V3 to V11, V13, V14, V17 to V24 and V26. The network allowlist (V27) is W6c-3.

**What the client is told.**
- The page, setup headers and teardown steps now say:
  - that the job reads the raw configuration in Mumbai;
  - how long access tokens can outlast LTM's 30-minute token (Azure up to 90 minutes, Google Cloud 30, CLM-WAF-342, 349);
  - that sign-out does not revoke tokens already issued (CLM-WAF-348);
  - that removing an Azure role takes up to 10 minutes (CLM-WAF-346);
  - which logs record what:
    - the activity log does not record reads (CLM-WAF-343);
    - Entra sign-in log retention (CLM-WAF-344);
    - Data Access audit logs are off by default (CLM-WAF-347);
    - CloudTrail event history covers 90 days (CLM-WAF-353).
- The AWS setup file discloses the deliberate attempt without the external ID.
- The setup file's description and the scripts' headers carry the authorisation summary and the data handling statement (V23).

**What LTM records.**
- The authorisation holds the signed form's reference and digest, the restricted-client answer and any clearance, and the scope confirmation.
- The scan record and receipt hold:
  - `ltmTokenExpiresAt` (LTM's own token);
  - `accessExpiresAt`, an upper bound: the end of the scan plus 90 minutes for Azure, or 30 for Google Cloud, whose credential configuration now asks for 1,800-second tokens;
  - `expiryBasis`;
  - correlation details the client can match in its logs (LTM's principal and session name, or issuer and subject);
  - `teardownReportedByClientAt`, labelled as not verified by LTM.

**Retention schedule.**

| Item | Purpose | Kept |
|---|---|---|
| Authorisation (authoriser's name and role, date, signed form reference and digest, hashed scope) | Evidence of what the client authorised | 24 months after the last change (platform audit retention; purpose and period on counsel's list) |
| Scan record and receipt fields | Evidence of what LTM did | 24 months |
| Job item (the ids the job signs in with) | Running the scan | Deleted when the job ends; refused after two hours |
| Signed bundle | Hand-over to the consultant's page | Deleted when collected; not served after 24 hours (V3, CLM-WAF-354) |
| Scan job logs | Operations; hold no identifiers | One year |
| Point-in-time backups of the table | Restore after an operational fault | 7 days (V4, CLM-WAF-355) |

**Setup scripts.**
- Both scripts can be run again: each step checks for what an earlier run made.
- A step a new identity may not yet see is retried six times, 20 seconds apart (CLM-WAF-350).
- The Azure script prints, and does not run, the command that removes the administrator's elevated access (CLM-WAF-345).
- The Google Cloud script:
  - names the project roles it needs (CLM-WAF-352);
  - restores a pool or custom role an earlier teardown deleted;
  - ends every grant with an IAM condition at the authorisation's end (CLM-WAF-351);
  - enables the billing APIs when billing is authorised.
- The teardown scripts tolerate what is already gone. The Google Cloud teardown removes conditional bindings with `--all` and prints the billing viewer removal.
- Tests run each script twice against stand-in CLIs, with refusals, then the teardown, then the setup again.

**Scan jobs.**
- The Azure job retries AADSTS700016 as well as AADSTS70021.
- Until the app sees a subscription, it signs in again with a fresh LTM token, for up to 10 minutes. If the app still sees none, it stops without reading.
- Every job refuses a job item past its expiry.

**Infrastructure.**
- Each CodeBuild project has a fixed name, derived from its stack, and each scan role's trust names its own project with `aws:SourceArn` (CLM-WAF-356).
- Both token statements require `sts:SubjectMode: AWSIdentity` (CLM-WAF-357).
- The federated builds:
  - check first that the image's AWS CLI has `sts get-web-identity-token`;
  - may run for 45 minutes.
- The scan table's point-in-time recovery keeps 7 days.
- The synth check asserts all of this.

**Left for later** (W6C-REVIEW): fixed scan role names (V15); a per-authorisation Entra audience (V16, sandbox); token warm-up (V12, sandbox); per-cloud images in ECR and a pinned Resource Graph extension (V18); teardown recorded per authorisation (V20); management-group scope (V21).

## 16. W6c-3: the scan network as built (28 Dec 2026)

W6C-REVIEW V27, finding C2. The three scan builds (AWS, Azure, Google Cloud) now run in a VPC of their own, deployed only with live scans:

| Part | As built |
|---|---|
| Subnets | Two Availability Zones. Private subnets (/24) for the builds; small public subnets (/28) only for the NAT gateway. |
| Way out | One NAT gateway. The builds' security group allows HTTPS (TCP 443) out, and DNS to the VPC resolver; nothing in. |
| LTM's own services | S3 and DynamoDB gateway endpoints; STS, KMS and CloudWatch Logs interface endpoints with private DNS, reachable only from the builds' security group. |
| Names | Route 53 Resolver DNS Firewall, one rule group on the VPC. Rule 100 allows the list below (trusting a provider's CNAME chain); rule 200 matches every other domain. |
| Mode | ALERT by default: the query passes and is logged. `LTM_WAIQ_DNS_FIREWALL=block` makes rule 200 answer NXDOMAIN. |
| Query log | Resolver query logging to the log group `WaiqScanDnsQueries`, kept three months. |

Allow list (`ALLOWED_DOMAINS` in `amplify/backend.ts`):

- **AWS:** `*.amazonaws.com`, `*.api.aws` (the client's regional endpoints and LTM's own services), `cdn.amazonlinux.com`.
- **Azure:** `login.microsoftonline.com`, `management.azure.com`, `graph.microsoft.com`, `packages.microsoft.com`, `aka.ms`, `azcliextensionsync.blob.core.windows.net`.
- **Google Cloud:** `sts`, `iamcredentials`, `oauth2`, `www`, `cloudresourcemanager`, `orgpolicy`, `cloudasset`, `compute`, `sqladmin`, `iam`, `secretmanager`, `logging`, `monitoring`, `cloudkms`, `container`, `cloudbilling` and `billingbudgets` `.googleapis.com`, and `packages.cloud.google.com`.

Limits, recorded rather than hidden:

- DNS Firewall filters names. A process that connects straight to an IP address is not stopped by it, and the NAT gateway allows any HTTPS destination. The main control stays that a build holds only the client's read-only sign-in and LTM's signing permission. Filtering by address or TLS name (AWS Network Firewall) is recorded for later (V27).
- `*.amazonaws.com` covers every AWS customer's endpoints, including S3 buckets in other accounts. The AWS job needs the client's endpoints in every enabled Region, so the name cannot be narrower; the scan role's permissions are what limit it.
- The list is checked against the jobs' code, not yet against a scan. ALERT mode is how the first sandbox scans confirm it (W6C-REVIEW section 5).

Cost while live scans are enabled: one NAT gateway, three interface endpoints in two Availability Zones, DNS Firewall queries and the query log. LTM's estimate is about USD 90–100 a month in Mumbai; none of it is deployed while live scans are off.

Checked by `scripts/check-backend-synth.cjs`: one VPC and one NAT gateway; every scan project in the private subnets with the one security group; HTTPS-only egress and DNS to the VPC; the five endpoints; the rule group's allow-then-alert (or block) order, the required names and no catch-all in the allow list; the association with the scan VPC; and the query log.

