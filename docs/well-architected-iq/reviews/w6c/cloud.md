# W6c review: Cloud and Modernization practice lead (live connectors)

Reviewed 28 Dec 2026 against main at 2ec6649. This is advice to the product owner, not a sign-off. Provider sources were read on 28 Dec 2026 (see Sources). I changed no code, data or test.

**Scope.** The Azure and Google Cloud setup and teardown scripts (`scripts.ts`), the three scan jobs and `waiq_connector.py`, the scan API (`handler.ts`), the live scan block in `amplify/backend.ts`, the page's live scan section in `app.js`, and claims CLM-WAF-316 to 341. The AWS job is covered only where it shares a design point.

## Verdict

The federation design is sound and matches the providers' documentation. Outbound identity federation puts the role ARN in `sub` (CLM-WAF-329). The audience formats are right for both clouds. The Google credential configuration is in the documented `external_account` form. `az login --service-principal --federated-token` is the documented sign-in. Each cloud's scan role can get a token only for its own cloud. A token minted for one client's Google provider is refused by any other provider, because Google requires the audience to match the provider's own name, so the `ltm-waiq-*` wildcard in the audience condition does not allow replay.

Four things must change before the first client scan:
- The page and the receipt overstate how fast access ends (C1).
- The scan builds have no network allowlist (C2).
- The Google Cloud script will fail as written for an administrator with only the roles it names (C3).
- The Azure script leaves the administrator's elevated access in place and cannot be re-run (C4).

None of these can be caught by the stand-in CLIs the tests use. The first sandbox runs should include re-running each setup script, a scan started within two minutes of setup, and a check that teardown leaves nothing behind.

Counts: 4 must-fix, 7 should-fix, 2 minor.

## Findings

### C1. The page, the teardown steps and the receipt overstate how quickly access ends. **Must-fix**

**Evidence.**
- `app.js:275` (Azure) and `app.js:282` (Google Cloud) tell the client that each sign-in "lasts 30 minutes at most", is "signed out" or "revoked" when the scan ends, and that teardown ends access "at once".
- `scripts.ts:240` says that deleting the app makes Entra refuse LTM's token. `scripts.ts:245` says the service account "can then no longer be impersonated".
- `handler.ts:321` records `maxSessionSeconds: 1800`. `connector-azure.py:341` and `connector-gcp.py:442` set `accessExpiresAt` from the AWS token's own `exp`.

**Why it matters.** The 30 minutes is the life of LTM's AWS token. It is not the life of the access that token buys.
- Entra gives an access token "a random value ranging between 60-90 minutes" (Microsoft Learn, access tokens).
- Google service account impersonation tokens default to one hour (Google, workload identity federation with other providers).
- `az logout` and `gcloud auth revoke` clear the local CLI cache. I found no source saying either revokes tokens already issued, so I treat that as UNSOURCED.
- Deleting the app stops new token exchanges. Graph tokens already issued carry their roles until they expire.
- Azure role assignment removal can take up to 10 minutes to take effect (Microsoft Learn, Troubleshoot Azure RBAC).

A client security officer authorises on the basis of this statement, so it has to be accurate.

**Fix.**
- Record `accessExpiresAt` as an upper bound: sign-in time plus 90 minutes for Azure, plus 60 minutes for Google Cloud. Add a field such as `accessBasis: "tokens already issued remain valid until they expire"`.
- Reword the page and teardown text along these lines: "LTM's sign-in token lasts 30 minutes. Access tokens issued from it last up to 90 minutes (Azure) or 60 minutes (Google Cloud). Running the teardown stops any new sign-in at once. Removing the role assignment stops Azure Resource Manager reads within about 10 minutes."
- Add claims for the Entra and Google token lifetimes.

### C2. The scan builds have no egress control. **Must-fix before the first client scan; not before sandbox runs**

**Evidence.**
- W6-DESIGN.md:59 and :148 defer the allowlist to W6c.
- The Azure and Google Cloud projects (backend.ts:436–448) download packages and an extension at run time, then hold a client sign-in for up to 25 minutes.

**Recommended design.**
1. **VPC.**
   - Two private subnets for CodeBuild. CodeBuild in a VPC needs private subnets and a NAT gateway (CodeBuild VPC support).
   - One NAT gateway in one AZ. Scans are short batch jobs, and a failed AZ means the consultant runs the scan again.
   - A security group with no inbound rules and outbound TCP 443 only, plus UDP and TCP 53 to the VPC resolver.
2. **Gateway endpoints** for S3 (job source) and DynamoDB, with endpoint policies limited to LTM's bucket and table.
3. **Interface endpoints** for STS, KMS and CloudWatch Logs in ap-south-1, with endpoint policies. LTM's own calls then never leave AWS's network.
4. **Route 53 Resolver DNS Firewall**, one rule group per project type:
   - an ALLOW list;
   - a final BLOCK rule on `*` that returns NXDOMAIN;
   - query logging switched on.

   Run the sandbox scans in ALERT mode first, and fix the list from the logs before switching to BLOCK.

**Domain lists.** The runtime hosts below are read from the collectors' calls. Install-time hosts disappear if C10's images are adopted.

| Job | Runtime | Install time (current buildspec) |
|---|---|---|
| All | Through endpoints: `sts.ap-south-1.amazonaws.com`, `kms.ap-south-1.amazonaws.com`, `logs.ap-south-1.amazonaws.com`, the S3 and DynamoDB endpoints | AL2023 repositories (host names to be taken from the ALERT logs) |
| AWS | `*.amazonaws.com` (the collector calls the client's regional endpoints in every enabled Region; a narrower list is not practical) | none |
| Azure | `login.microsoftonline.com`, `management.azure.com`, `graph.microsoft.com` | `packages.microsoft.com`, plus the extension index and wheel host (`azcliextensionsync.blob.core.windows.net`, UNSOURCED: confirm in ALERT mode) |
| Google Cloud | `sts.googleapis.com`, `iamcredentials.googleapis.com`, `cloudresourcemanager.googleapis.com`, `cloudasset.googleapis.com`, `compute.googleapis.com`, `sqladmin.googleapis.com`, `secretmanager.googleapis.com`, `iam.googleapis.com`, `storage.googleapis.com`, `logging.googleapis.com`, `cloudbilling.googleapis.com`, `billingbudgets.googleapis.com`, `oauth2.googleapis.com` | `packages.cloud.google.com` |

List the Google hosts by name rather than `*.googleapis.com`.

**Limits to state plainly.**
- DNS Firewall filters only queries that pass through the VPC Resolver (Route 53 DNS Firewall documentation). A process that connects straight to an IP address bypasses it.
- An allowed domain such as `*.amazonaws.com` or `storage.googleapis.com` can still reach an attacker's bucket.

The allowlist narrows the risk. The main control remains that the build holds only the client's read-only sign-in.

**Cost, at list price (LTM heuristic).**
- NAT gateway: about USD 33–41 a month plus data. The only published example is USD 0.045 an hour in Ohio; the Mumbai rate is UNSOURCED, so confirm it on the price list.
- Three interface endpoints in two AZs at USD 0.013 an hour each (Mumbai price list): about USD 57 a month.
- DNS Firewall: USD 0.0005 per domain a month, and USD 0.60 per million queries, which is negligible here.
- Total: roughly USD 90–100 a month.

**Rejected or deferred.**
- AWS Network Firewall with SNI domain rules closes the direct-IP gap. It costs USD 0.395 an hour per AZ endpoint (about USD 290 a month; the NAT hourly charge is waived when associated). Add it if a client's security review requires IP-level enforcement.
- CodeBuild's managed proxy works only on reserved-capacity fleets and not with a VPC (CodeBuild managed proxy documentation), so it does not fit per-scan builds.

**Gate.** Sandbox scans can run without the allowlist. The first client scan should wait for it. This is the owner's decision; my recommended default is to make it a launch gate.

### C3. The Google Cloud setup script will fail as written. **Must-fix**

**Evidence.**
- `scripts.ts:162–163` asks for Organization Administrator and Organization Role Administrator only.
- Google lists Workload Identity Pool Admin and Service Account Admin to create pools, providers and the service account. Enabling services also needs `serviceusage.services.enable` (UNSOURCED for the exact role, Service Usage Admin; Owner or Editor also grant it).
- `scripts.ts:191–193` binds `roles/iam.workloadIdentityUser` straight after `service-accounts create`. Google says a new service account "might need to wait for 60 seconds or more", and to retry with backoff.
- Under `set -e`, a failure there leaves the pool and provider in place. A second run then fails at `workload-identity-pools create`, because the pool already exists.

**Fix.**
- Name the project roles in the header: Workload Identity Pool Admin, Service Account Admin and Service Usage Admin on `PROJECT_ID`, or Owner of that project.
- Wrap both SA bindings in a retry loop, as the Azure script does: six tries, 20 seconds apart.
- Make every create step check first (`describe ... || create`), so the script can be re-run.
- If `roles describe` shows `deleted: true`, run `gcloud iam roles undelete` before binding.

### C4. The Azure setup script leaves elevated access on and cannot be re-run. **Must-fix**

**Evidence.**
- `scripts.ts:75–76` requires a Global Administrator with elevated access.
- Neither the setup script nor the teardown text (`scripts.ts:238–242`) says to remove that access. Microsoft: "You should remove this elevated access once you have made the changes you need to make at root scope."
- `az ad sp create` (`scripts.ts:92`) and `az ad app federated-credential create` (`:98`) fail when the object already exists. If the role assignment loop exits after six tries (`:111`), the client cannot simply re-run the script.

**Fix.**
- End the setup script with an explicit step:

  ```
  echo "Now remove your elevated access:"
  az role assignment delete --assignee "$(az ad signed-in-user show --query id -o tsv)" --role "User Access Administrator" --scope "/"
  ```

  This is Microsoft's documented CLI removal, made optional and printed so the administrator runs it knowingly.
- Repeat the step in the teardown script.
- Add show-then-create guards for the service principal (`az ad sp show --id "$APP"`) and the credential (`az ad app federated-credential show --id "$APP" --federated-credential-id ltm-well-architected-iq`).

### C5. The Azure scan can start before access is effective. **Should-fix**

**Evidence.**
- `connector-azure.py:311` retries only AADSTS70021.
- `app.js:447` says "the scan waits for it".
- The collector reads only what the sign-in can see. Subscriptions are listed at `az login` (`--allow-no-subscriptions`), and a role assignment at management group scope can take up to 10 minutes to take effect (Troubleshoot Azure RBAC).
- Microsoft recommends retries "for every request even after a token was successfully obtained" while a federated credential propagates (WIF considerations). The collector's later Graph token requests are not retried.
- AADSTS700016 ("application wasn't found in the directory") is the documented error for an app the tenant does not yet see, and it is not retried.

**Fix.**
- Retry AADSTS700016 as well as AADSTS70021.
- After sign-in, request a Graph token and a management token once each, with retries, before the collector starts.
- Stop with a clear reason if `az account list` returns no subscriptions within 10 minutes of the setup, rather than collecting from an empty estate. I have not verified what `az graph query` returns with no subscriptions in the profile.
- Change the page text to "wait 10 minutes after the script finishes".

### C6. The time budgets do not fit inside the build timeout. **Should-fix**

**Evidence.**
- The build timeout is 30 minutes (backend.ts:480), and the install phase sits inside it.
- The Azure sign-in can take up to 5 minutes of retries plus a 120-second attempt (`connector-azure.py:290, 306`).
- The collector stops reading at 1,200 s, but its process timeout is 1,500 s (`waiq_connector.py:219`), and a single call can run 300 s.

The worst case is about 2 (install) + 7 (sign-in) + 25 (collector) = 34 minutes or more. That exceeds the build timeout, and also LTM's 30-minute token if a resource is first called late. A timed-out build is reported as failed by `status()`, so this is a reliability problem, not a security one.

**Fix.**
- Raise the build timeout to 45 minutes.
- Derive the collector's budget from the time left on the token, less 5 minutes.
- Move installs out of the build (C10).

### C7. LTM's scan roles need tighter trust and stable names. **Should-fix**

**Evidence.**
- backend.ts:409 and :458 trust `codebuild.amazonaws.com` with `aws:SourceAccount` only. Any CodeBuild project in LTM's account that is passed one of these roles could therefore mint tokens that every client trusts. For AWS, it could also assume client roles, given an external ID.
- CodeBuild recommends `aws:SourceArn` with the full project ARN (CodeBuild confused deputy prevention).
- The role names are generated by CDK. The role ARN is the subject written into every client's trust, so a replaced role silently breaks every existing Azure and Google setup.
- AWS advises restricting `sts:SubjectMode` to `AWSIdentity` "if an external service expects sub to contain an IAM principal ARN". `sts:TokenType` separates JWT-SVID requests from standard tokens. Neither is constrained today.

**Fix.**
- Give each project a fixed `projectName`.
- Add `aws:SourceArn: arn:aws:codebuild:ap-south-1:<account>:project/<name>` to each role's trust. Build the ARN as a string to avoid a CDK dependency cycle.
- Give each scan role a fixed `roleName` per environment.
- Add `StringEquals: { sts:SubjectMode: AWSIdentity, sts:TokenType: AWSIdentity }` to both token statements.
- Assert all of these in `check-backend-synth.cjs`.

### C8. Every Azure client trusts the same issuer, subject and audience. **Should-fix**

**Evidence.**
- `scripts.ts:71` and backend.ts:452 fix the audience at `api://AzureADTokenExchange` for every client. A token minted during one client's scan is therefore valid at every other client's app for 30 minutes, given that app's tenant and client ids.
- Microsoft documents a single audience of up to 600 characters. `api://AzureADTokenExchange` is the recommended value, not a required one: "you should pick a value that is unique for tokens meant for Microsoft Entra ID".

**Fix.**
- Use a per-authorisation audience, for example `api://AzureADTokenExchange/ltm-waiq-scan-<8 hex>`.
- Allow it with `ForAllValues:StringLike` on `api://AzureADTokenExchange/ltm-waiq-scan-*`.
- Have the job request the audience named on its job item.
- Confirm on the sandbox tenant that `az login --federated-token` accepts it. UNSOURCED for a non-default value, though the credential documentation allows one.

Google Cloud needs no change: its audience is already the client's own provider.

### C9. Google Cloud grants should expire on their own. **Should-fix**

**Evidence.**
- `scripts.ts:201` grants the organisation roles with `--condition None`, so access lasts until the client runs the teardown.
- W6-DESIGN.md:12 says each grant "expires on its own or is revoked by the client".
- Google supports `request.time` conditions "for all Google Cloud services and resource types".

**Fix.**
- Bind with `--condition='expression=request.time < timestamp("<validUntil>"),title=ltm-waiq-<8 hex>'`, both on the organisation roles and on the `workloadIdentityUser` binding.
- Make the teardown script remove the conditional bindings by the same title.
- For Azure, which has no equivalent without Privileged Identity Management, have the page show an open teardown reminder once the authorisation expires.

### C10. The build toolchain is unsupported and partly unpinned. **Should-fix**

**Evidence.**
- backend.ts:440–448 installs RHEL 9 repositories on Amazon Linux 2023. AWS states that there are "no EPEL versions that are binary compatible with AL2023". It also warns: "Only add repositories designed to be used with AL2023". Microsoft's dnf instructions name RHEL and CentOS Stream only.
- `az extension add --name resource-graph` (:443) takes whatever the index serves at build time. The pinned CLI therefore runs an unpinned extension.
- The CodeBuild image installs the latest AWS CLI at image build time (Dockerfile line 71). Whether it has `sts get-web-identity-token` depends on the image date.

**Fix (recommended default).**
- Build one image per cloud in LTM's pipeline, push it to ECR, and scan it. Each image holds the AWS CLI v2, Azure CLI 2.94.1 with a pinned `resource-graph --version`, or gcloud 596.0.2 from Google's versioned archive with its published checksum.
- This removes the install-time hosts from C2 and about two minutes from each build.
- If W6 keeps "no image to build", at least pin the extension version.
- Add a first install command that fails fast: `aws sts get-web-identity-token help >/dev/null`.

### C11. Google Cloud billing checks will fail, and teardown leaves the billing grant. **Should-fix**

**Evidence.**
- `scripts.ts:183` enables five APIs.
- With service account credentials, including impersonation, Google takes the quota project of client-based APIs from the service account's own project (Google, quota project). The collector's billing calls (`billing projects describe`, `billing budgets list`) will be refused as SERVICE_DISABLED unless Cloud Billing and Billing Budget are enabled in `PROJECT_ID`. That these two are client-based is UNSOURCED; it should be confirmed on the sandbox.
- The teardown (`scripts.ts:227–233`) does not remove the `roles/billing.viewer` binding that `:209–210` asks the client to add.

**Fix.**
- When billing is authorised, enable `cloudbilling.googleapis.com` and `billingbudgets.googleapis.com` in `PROJECT_ID`.
- Print the matching `remove-iam-policy-binding` command in the teardown.

### C12. Teardown wording and the teardown record reuse AWS terms. **Minor**

**Evidence.**
- handler.ts:387 asks to confirm "once the client has deleted the setup stack" for every cloud.
- Teardown is recorded per scan, not per authorisation, so five scans need five confirmations.

**Fix.**
- Use cloud-specific wording.
- Record teardown on the `auth#` item and show it on every scan receipt that authorisation covers.

### C13. Azure offers only tenant-root scope. **Minor (owner decision)**

**Evidence.** `scripts.ts:86` assigns at the tenant root management group. Many BFSI tenants will not grant a third party anything at root.

**Recommendation.** Leave this as it is for W6. Record as a later option a management-group scope, with the scope hash taken from that group. The collector would need to scope its Resource Graph queries to the group.

## Sources (read 28 Dec 2026)

- AWS, outbound identity federation: https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_providers_outbound.html
- AWS, outbound federation IAM policies (SubjectMode, TokenType): https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_providers_outbound_policies.html
- AWS CodeBuild, VPC support: https://docs.aws.amazon.com/codebuild/latest/userguide/vpc-support.html
- AWS CodeBuild, managed proxy: https://docs.aws.amazon.com/codebuild/latest/userguide/run-codebuild-in-managed-proxy-server.html
- AWS CodeBuild, confused deputy prevention: https://docs.aws.amazon.com/codebuild/latest/userguide/cross-service-confused-deputy-prevention.html
- AWS CodeBuild AL2023 standard 5.0 Dockerfile: https://raw.githubusercontent.com/aws/aws-codebuild-docker-images/master/al/x86_64/standard/5.0/Dockerfile
- AWS, AL2023 and EPEL: https://docs.aws.amazon.com/linux/al2023/ug/epel.html
- Route 53 Resolver DNS Firewall: https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resolver-dns-firewall.html
- Route 53 pricing: https://aws.amazon.com/route53/pricing/
- VPC pricing: https://aws.amazon.com/vpc/pricing/
- AWS price list (Mumbai): https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonVPC/current/ap-south-1/index.json
- AWS Network Firewall pricing: https://aws.amazon.com/network-firewall/pricing/
- Microsoft, federated identity credentials: https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-create-trust
- Microsoft, WIF considerations (propagation, AADSTS70021): https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-considerations
- Microsoft, access token lifetime: https://learn.microsoft.com/en-us/entra/identity-platform/access-tokens
- Microsoft, Entra error codes (AADSTS700016): https://learn.microsoft.com/en-us/entra/identity-platform/reference-error-codes
- Microsoft, elevate access: https://learn.microsoft.com/en-us/azure/role-based-access-control/elevate-access-global-admin
- Microsoft, Azure custom roles: https://learn.microsoft.com/en-us/azure/role-based-access-control/custom-roles
- Microsoft, Troubleshoot Azure RBAC: https://learn.microsoft.com/en-us/azure/role-based-access-control/troubleshooting
- Microsoft Graph, list conditional access policies: https://learn.microsoft.com/en-us/graph/api/conditionalaccessroot-list-policies?view=graph-rest-1.0
- Microsoft, install the Azure CLI with dnf: https://learn.microsoft.com/en-us/cli/azure/install-azure-cli-linux?pivots=dnf
- Google, workload identity federation with other providers: https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-other-providers
- Google, gcloud providers create-oidc: https://docs.cloud.google.com/sdk/gcloud/reference/iam/workload-identity-pools/providers/create-oidc
- Google, create service accounts: https://docs.cloud.google.com/iam/docs/service-accounts-create
- Google, IAM conditions attributes: https://docs.cloud.google.com/iam/docs/conditions-attribute-reference
- Google, quota project: https://docs.cloud.google.com/docs/quotas/quota-project
