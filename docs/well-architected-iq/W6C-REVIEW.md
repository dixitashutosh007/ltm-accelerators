# Well-Architected IQ: W6c practice-lead review of the live connectors

**Date:** 28 Dec 2026. **Reviewed:** main at 2ec6649, the live connectors as built in W6a and W6b (W6-DESIGN sections 11 to 14):
- the AWS, Azure and Google Cloud scan jobs and the shared `waiq_connector.py`;
- the scan API, its authorisation record, audit record and receipt;
- the client setup and teardown files (CloudFormation template, Azure and Google Cloud scripts);
- the CodeBuild projects and LTM's scan roles;
- the page's live scan flow and data handling statement.

**Status:** decisions V1 to V27 taken by Claude under W-D20 (27 Dec 2026), with the reason for each. The owner can override any of them. Counsel review remains the gate for launch, not for building (section 4). **W6c-2 built 28 Dec 2026** (W6-DESIGN section 15). **W6c-3 built 28 Dec 2026** (W6-DESIGN section 16), in ALERT mode; switching to BLOCK is a sandbox check (section 5).

**Reviewers.** Two practice-lead agents, each on its own domain, advising the owner and not signing off. Their reports are filed in `reviews/w6c/`:

| Lead | Scope | Report | Findings |
|---|---|---|---|
| Cloud | Setup scripts, scan jobs, federation, LTM's IAM, time budgets, the network allowlist, page and receipt | [cloud.md](reviews/w6c/cloud.md) | 13: 4 must-fix, 7 should-fix, 2 minor (C1–C13) |
| Sovereignty and compliance | Authorisation and consent, personal data, retention, residency and exclusions, client-facing statements, receipt, counsel's list | [sovereignty.md](reviews/w6c/sovereignty.md) | 14: 5 must-fix, 6 should-fix, 3 minor (S1–S14) |

I checked every finding that is a code bug against the code, and each is correct:
- **S2:** `status()` serves a held bundle without checking its `expiresAt` (handler.ts:367–369), and the scan table has point-in-time recovery with no shorter period set.
- **C1 and S3:** the Azure and Google Cloud jobs record the AWS token's `exp` as `accessExpiresAt` (connector-azure.py:86, connector-gcp.py:96).
- **C3:** the Google Cloud script binds the new service account with no wait, and every create step fails on a re-run.
- **C4:** the Azure script creates the service principal and federated credential with no check for an existing one.
- **S5:** nothing in `liveClouds()` or `authorise()` reads the client's markets.
- **S10:** the retention comment cites Cost IQ OD-7, which is a scoring decision.

I also checked four provider facts the fixes rely on:
- AWS documents `sts:SubjectMode` with the value `AWSIdentity` (outbound federation policies page).
- gcloud's `create-cred-config` takes `--service-account-token-lifetime-seconds`.
- `gcloud organizations remove-iam-policy-binding` takes `--all`.
- CDK's DynamoDB table takes `recoveryPeriodInDays`.

## 1. Verdict

**Changes needed before the first client scan. Building and sandbox runs can continue.**

What holds, confirmed by both leads:
- No client secret is held.
- The client creates the trust itself.
- The token's subject is LTM's role ARN, and the audience formats are right for both clouds.
- The Google audience wildcard does not allow replay to another client's provider, because Google requires the audience to name the provider.
- Bundles are signed, and error text is scrubbed.

Four kinds of problem:
1. **Client text overstates.**
   - For live scans, the page repeats the offline collector's promise that names and identifiers never leave the client's cloud (S1).
   - It gives the AWS token's 30 minutes as the life of the client's access (C1, S3).
   - It says audit logs record the scan when, by default, Azure and Google Cloud do not record reads (S3).
2. **The setup scripts will fail or leave too much behind.**
   - The Google Cloud script names too few roles and races a new service account (C3).
   - The Azure script leaves elevated access in place, and neither script can be re-run (C4, S9).
3. **What LTM can prove is weak.**
   - The authorisation is the consultant's word (S4).
   - The restricted-client exclusion is text only (S5).
   - The 24-hour hold on bundles is not enforced, and backups keep deleted items for 35 days (S2).
4. **The scan builds have no network allowlist** (C2), as W6-DESIGN recorded.

## 2. Decisions

"Now" means it is built in W6c. "Sandbox" means it is checked on the first live runs against LTM's own tenants (E8). "Later" means it is recorded with a trigger.

| # | Finding | Decision | When | Reason |
|---|---|---|---|---|
| V1 | S1 | Rewrite the live `reads` text and the "Where" item. They now say that LTM's job in Mumbai reads the raw configuration, which can include personal data, reduces it in memory, and keeps none of it. Correct PROPOSAL section 7 and W6-DESIGN section 7. | Now | The statement is false for live scans |
| V2 | S1, S6 | Processor terms, SCCs module 2 or the UK IDTA, and a transfer impact assessment for live scans go on counsel's list. Live scans for EU and UK clients wait for them. | Counsel | A legal instrument, not code |
| V3 | S2 | The API refuses a bundle or job whose `expiresAt` has passed. | Now | Makes "at most 24 hours" true |
| V4 | S2 | Set point-in-time recovery on the scan table to 7 days, and state this in the retention text. | Now | The shortest window that still covers an operational restore |
| V5 | S2, S10 | Rewrite "What LTM keeps": the authoriser's name and role, logs for one year, the bundle for at most 24 hours, backups for 7 days. Correct the retention comment. Add a retention schedule to W6-DESIGN. | Now | Each stored item has a stated period and purpose |
| V6 | C1, S3 | Record `ltmTokenExpiresAt` (the AWS token) and `accessExpiresAt` as an upper bound. For Azure that is sign-in plus 90 minutes. For Google Cloud it is sign-in plus 30 minutes, because the credential configuration now asks for 1,800-second impersonation tokens. | Now | The receipt must not understate how long access can last |
| V7 | C1, S3 | Rewrite the Azure and Google Cloud `control` and teardown text: token lifetimes, what sign-out does and does not do, the time role removal takes, and which logs record what (activity log, sign-in log retention, Data Access logs off by default). | Now | Accurate statements for the client's security officer |
| V8 | S3 | Add claims for each provider statement the text relies on. | Now | Every factual statement to a client has a claim |
| V9 | C3 | Google Cloud script: name the project roles (Workload Identity Pool Admin, Service Account Admin, Service Usage Admin, or Owner); retry the service account bindings; check before each create so it can be re-run; undelete the custom role if it was deleted. | Now | It fails as written |
| V10 | C4, S9 | Azure script: check before creating the service principal and federated credential; end with the command to remove elevated access (also printed in teardown); describe Policy.Read.All accurately on the page. | Now | Microsoft says to remove elevation; the script must be re-runnable |
| V11 | C5 | Azure job: also retry AADSTS700016; wait up to 10 minutes for subscriptions to be visible, and stop with a reason if none are; the page says to wait 10 minutes after setup. | Now | Access can take 10 minutes to apply |
| V12 | C5 | Warm up Graph and management tokens before collection. | Sandbox | Needs a real tenant to tune |
| V13 | C6 | Raise the build timeout to 45 minutes. | Now | The worst case exceeds 30 |
| V14 | C7 | Name each CodeBuild project after its stack, add `aws:SourceArn` to each scan role's trust, and add `sts:SubjectMode: AWSIdentity` to both token statements. Assert all of this in the synth check. | Now | Only the named project can use each role |
| V15 | C7 | Fixed scan role names. | Later | Amplify stack names can exceed IAM's 64-character limit. Trigger: before the first client scan, when production stack names are fixed. Until then a role replacement means clients re-run setup. |
| V16 | C8 | Per-authorisation Entra audience. | Sandbox | Microsoft allows it, but whether `az login` accepts a non-default audience is not sourced. Only LTM's account can mint the token, so the residual risk is internal. |
| V17 | C9 | Google Cloud grants carry a `request.time` condition ending at the authorisation's `validUntil`. Teardown removes them with `--all`. For Azure, the page shows an open teardown reminder once the authorisation ends. | Now | Access ends on its own when the authorisation does |
| V18 | C10 | Fail fast if the image's AWS CLI lacks `sts get-web-identity-token`. Per-cloud images in ECR, and a pinned Resource Graph extension, are recorded for later. | Now / later | Trigger for images: before the first client scan, or if a sandbox install fails |
| V19 | C11 | When billing is authorised, enable the Cloud Billing and Billing Budget APIs in the setup project. Teardown removes the billing viewer grant. | Now | Billing checks fail otherwise |
| V20 | C12 | Per-cloud teardown wording. Recording teardown per authorisation is recorded for later. | Now / later | Wording is cheap; the record change is not needed for launch |
| V21 | C13, S11 | Keep tenant-root and organisation scope. The authorisation records a new confirmation that the authoriser can authorise every subscription or project in it, and that none belongs to an excluded entity. | Now | A management-group scope is a later option |
| V22 | S4 | The authorisation records the reference and SHA-256 digest of a signed **Live scan authorisation** form, not the form itself. LTM drafts the form in `docs/well-architected-iq/LIVE-SCAN-AUTHORISATION.md`, and counsel approves it. A date earlier than today is refused unless a signed reference is given (it always is now). | Now | Evidence of the authoriser's authority; counsel approves the wording |
| V23 | S4 | The setup file and scripts carry the authorisation summary and the data handling statement in their headers. | Now | The administrator who executes the consent sees it |
| V24 | S5 | Ask a required question before an authorisation is recorded: is the client, or any entity in scope, a restricted entity? "Yes" or "Not known" refuses live scans unless a clearance reference is recorded. Pre-fill "Yes" from the client's Saudi Arabia, UAE or Qatar markets with financial services or the public sector. Rewrite the "Not for" text. | Now | The design's exclusion becomes a gate |
| V25 | S6 | DORA Art. 30(2) schedule for EU financial-entity clients. | Counsel | Whether LTM is an ICT third-party provider is counsel's call |
| V26 | S7, S8, S12, S13 | Receipt: add correlation details (LTM's principal or issuer and subject, the role session name) and the signed authorisation reference; rename teardown to `teardownReportedByClientAt`. AWS text: disclose the deliberate attempt without the external ID; CloudTrail wording with event history's 90 days; "only LTM's scan role in LTM's AWS account". | Now | The client can match the scan in its own logs |
| V27 | C2 | Build the network allowlist: a VPC with private subnets, one NAT gateway, S3 and DynamoDB gateway endpoints, STS, KMS and Logs interface endpoints, and Route 53 Resolver DNS Firewall with a per-cloud allow list. It runs in ALERT mode until the sandbox runs have confirmed the list, then BLOCK. AWS Network Firewall is recorded for later. | Now (W6c-3) | It gates the first client scan, not sandbox runs. About USD 90–100 a month, only while live scans are enabled. |

S14 needs no change: the text already says "hashed", never "anonymised". It is noted for the transfer impact assessment.

## 3. Build

- **W6c-2:** V1, V3 to V11, V13, V14, V17 to V24 and V26, with the claims for V8.
  - The claims register is a governed path, so this PR needs the owner's advisory and decision comments.
- **W6c-3:** V27, the network allowlist.
  - It needs no claims change unless the text cites AWS pricing.

## 4. Counsel's list (W6 additions)

Added to the counsel pack:
1. The data handling statement and setup headers after V1, V5, V7 and V26: are they accurate, and are they enough notice?
2. LTM's role for live scans: processor for clients, controller of the authorisation record. Also the processor terms, SCCs module 2 or the IDTA, and the transfer impact assessment for India (V2).
3. The live scan authorisation form (V22):
   - its wording and signatory authority;
   - multi-entity scope (V21);
   - whether it is sufficient under computer misuse law in the UK, EU, US, India, Saudi Arabia, the UAE and Qatar.
4. The restricted-client gate and its wording (V24): Saudi Arabia (SAMA, NCA, NDMO and the PDPL, CST), the UAE and Qatar.
5. DORA: is LTM an ICT third-party service provider for live scans, and what goes in the Art. 30(2) schedule (V25)? Also the UK equivalent under SS2/21.
6. The retention purpose and period for authorisation and scan records, the authoriser notice, and reliance on DPDP s.17(1)(d).
7. Whether the page needs its own "not legal advice" notice for live scans.

## 5. Checks for the first sandbox runs (E8)

- Re-run each setup script after a deliberate failure, and run it a second time on success.
- Start an Azure scan within two minutes of setup (V11).
- Confirm on the sandbox:
  - that `az login` accepts a per-authorisation audience (V16);
  - which host the Resource Graph extension downloads from;
  - that the billing APIs take their quota from the setup project (V19).
- After teardown, check that no app, service principal, role, pool, service account or binding remains.
- Run the DNS Firewall in ALERT mode and set the allow list from its query log before switching to BLOCK (V27).
- Read the scan VPC's DNS query log (log group `WaiqScanDnsQueries`) for ALERT matches from each cloud's scan. Add any name the jobs need to `ALLOWED_DOMAINS` in `amplify/backend.ts`; the likeliest gaps are the hosts `aka.ms` redirects to during `az extension add`, and Google API hosts for services the client uses that collect-gcp.py reaches through Cloud Asset Inventory. Then set `LTM_WAIQ_DNS_FIREWALL=block` and run each cloud's scan again.
