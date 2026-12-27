# Well-Architected IQ W3: sandbox run sheet (E8)

**Date:** 22 Dec 2026. **For:** the product owner, who sets up one sandbox per cloud. **Checks:** collector rules 0.5.0 (83 checks), scripts 0.3.0.

No check counts as evidence until it has read a real account correctly (E8). This sheet covers:
1. setting up each sandbox, with some settings deliberately weak and others done well;
2. running each collector under its read-only access file;
3. sending back the files.

I then fix each rule against what it read and mark it verified.

## 1. Ground rules

- **Sandboxes only.** Do not use an account that holds client or production data. Everything seeded here should be empty or test content.
- **Run as the read-only identity, not as an admin.** A missing permission only shows up under the access file we give clients, so that is how runs A and B are made. Run C, as an admin, is optional and only separates permission gaps from rule bugs.
- **Never send credentials.** Send only the files the collector writes and the status lines it prints. They hold counts and yes/no values only, and the scope is a keyed hash.
- **Use one engagement key for every run:** `--engagement-key sandbox-e8`. Files from the same account then match each other.
- **Cost.** Every seeded resource is small, and most are free or nearly free. Items marked *optional* cost more and can be skipped. Tear everything down after the last run (section 7).

**Getting the scripts.** The scripts are on the branch `claude/focused-carson-kg0jm5`, folder `Accelerators/assets/well-architected-iq/collectors/`. The branch is not on the live site yet. Download from GitHub the collector and access file for each cloud:

| Cloud | Collector | Read-only access | Billing access |
|---|---|---|---|
| AWS | `collect-aws.py` | `aws-read-policy.json` | `aws-billing-policy.json` |
| Azure | `collect-azure.py` | `azure-read-access.json` | Covered by the read role |
| Google Cloud | `collect-gcp.py` | `gcp-read-access.json` | `billing` section of the access file |
| OCI | `collect-oci.py` | `oci-read-policy.json` | `billing` section of the access file |

Upload them to the cloud's shell; each shell has an upload button.

## 2. Accounts to set up

| Cloud | Structure | Why |
|---|---|---|
| AWS | An organisation with a management account and one member account. Put the member in one organisational unit (OU) and leave the management account at the root | The organisation, policy and cost checks read "not in an organisation" without it. Running in both accounts tests the single-account note (D6) and where the cost data sits |
| Azure | One tenant: one management group under the tenant root, subscription S1 under it, and subscription S2 left at the tenant root | Tests the tenant-root reads (P2) and the subscription placement check |
| Google Cloud | One organisation: folder F with project P1 under it, and project P2 directly under the organisation | Tests the folder policy reads (P3), project placement and a hidden organisation (P5) |
| OCI | One tenancy that uses identity domains (every new tenancy does), with child compartment `sandbox` | Settles OCI-SEC-02 (identity domains) and the child-compartment reads (P4) |

## 3. What to seed, and what each check should read

For each seed, the last column is what I expect the check to read and the level range it should allow. If a check reads anything else, that is a finding, not a failed run. Record in the **Seeded?** column whether you made it, and note anything you did differently.

### 3.1 AWS (seed in the member account unless stated)

| # | Seed | Check | Expected reading | Seeded? |
|---|---|---|---|---|
| A1 | Three S3 buckets: one tagged `Owner=sandbox`, two tagged `Env=test` only | AWS-OPS-01 | `withOwnerTag` 1 of `taggedResources` 3 or more (share below 0.5); at most level 2 | |
| A2 | Member account created through Organizations, so its root user has no password (leave it so) | AWS-SEC-02 | `rootCredentialsPresent` no; root MFA sets no cap | |
| A3 | Management account: root user with a password and no MFA (run in the management account only; restore MFA afterwards) | AWS-SEC-02 | `rootCredentialsPresent` yes, `rootMfa` no; at most level 1 | |
| A4 | One IAM user with a console password and no MFA device | AWS-SEC-02 | `consoleUsersWithoutMfa` 1; at most level 1 | |
| A5 | One t4g.nano instance (it can be stopped) with a security group allowing TCP 22 from 0.0.0.0/0 | AWS-SEC-05 | `openAdminPortsInUse` 1; at most level 1 | |
| A6 | One unencrypted 1 GiB EBS volume (turn default encryption off in that Region first, then back on) | AWS-SEC-07 | `unencryptedVolumes` 1; at most level 1 | |
| A7 | An organisation trail in the management account, multi-Region and logging | AWS-SEC-09 | Member: `multiRegionTrailLogging` yes and `organizationTrail` yes, or a refused status read. Either way, note which | |
| A8 | GuardDuty off in every Region | AWS-SEC-09 | `regionsWithoutGuardDuty` equals `regions`; no cap (inform only) | |
| A9 | Account Block Public Access off; one empty bucket with a policy granting `s3:GetObject` to `*` | AWS-SEC-12 | `publicBuckets` 1, `accountBlockPublicAccess` no; at most level 2 | |
| A10 | Then turn on **organisation-level** Block Public Access (an S3 policy in Organizations) and run again | AWS-SEC-12 | Open question (D8): does the account read show it as on? Record what it reads | |
| A11 | One service control policy attached to the OU | AWS-AUTO-03, AWS-COST-09 | `serviceControlPolicies` 1 or more; no cap | |
| A12 | Management account: activate `Owner` as a cost allocation tag; one monthly budget with a forecast alert; one Data Export of CUR 2.0 | AWS-COST-01, AWS-COST-02 (with `--billing`) | `ownerTagActive` yes; `allocatedShare` between 0 and 1; `costExports` 1; `budgets` 1, `budgetsWithForecast` 1 | |
| A13 | *Optional:* one AWS Backup vault locked in compliance mode, after its grace period | AWS-REL-03 | `lockedVaults` 1 | |

### 3.2 Azure

| # | Seed | Check | Expected reading | Seeded? |
|---|---|---|---|---|
| Z1 | Structure from section 2 (one management group, S2 at the root) | AZ-OPS-07 | `managementGroups` 1, `subscriptionsAtRoot` 1; at most level 2 | |
| Z2 | In S1: resource group `rg-owned` tagged `owner=sandbox` with one storage account, and resource group `rg-plain` (no tags) with two storage accounts | AZ-OPS-01 | Owner share counts the resource-group tag: 1 of 3 or more top-level resources; at most level 2. **This is the regex check (D8)** | |
| Z3 | In `rg-plain`: one storage account with "Secure transfer required" off | AZ-SEC-07 | `storageWithoutHttpsOnly` 1; at most level 1 | |
| Z4 | The other storage account in `rg-plain` with "Allow blob anonymous access" on | AZ-SEC-12 | `storageAllowingPublicBlobAccess` 1; at most level 2 | |
| Z5 | A VNet with a subnet whose NSG allows inbound TCP 22 from Any | AZ-SEC-05 | `openAdminPortsInUse` 1; at most level 1 | |
| Z6 | The built-in policy "Allowed locations", assigned at the **management group** (not the subscription) | AZ-AUTO-03, AZ-COST-09 | `policyAssignments` 1 or more and `costPolicyAssignments` 1. If it reads 0, the tenant-root read (P2) is not working | |
| Z7 | Leave security defaults as the tenant has them; *optional* (needs Entra ID P1): one conditional access policy requiring MFA for all users | AZ-SEC-02 | **Open question (D8):** whether the read is permitted at all. If permitted, `securityDefaults` or `mfaForAllUsers` matches what you set. Informs only | |
| Z8 | Activity log exported (diagnostic setting) from S1 only | AZ-SEC-09 | `subscriptionsWithoutLogExport` 1; at most level 1 | |
| Z9 | One Recovery Services vault in S1, geo-redundant, cross-region restore on | AZ-REL-11, AZ-REL-03 | `geoRedundantVaults` 1, `crossRegionRestoreVaults` 1 | |
| Z10 | One user-assigned managed identity with one federated credential (any GitHub repository) | AZ-AUTO-02 | `federatedCredentials` 1 | |
| Z11 | A budget on S1 | AZ-COST-02 (with `--billing`) | `subscriptionsWithBudget` 1 | |
| Z12 | *Optional* (cost and access approval): one Azure OpenAI account with one Data Zone deployment and one custom content filter | AZ-AIR-03, AZ-AIR-06 | `dataZoneDeployments` 1; `customContentFilters` 1 | |

### 3.3 Google Cloud

| # | Seed | Check | Expected reading | Seeded? |
|---|---|---|---|---|
| G1 | Structure from section 2 | GCP-OPS-07 | `inOrganization` yes, `folders` 1, `projectsAtRoot` 1; at most level 2 | |
| G2 | Three buckets in P1: one labelled `owner=sandbox`, two unlabelled | GCP-OPS-01 | Owner share 1 of 3 or more labelled-type resources; at most level 2 | |
| G3 | On folder F: the constraint `storage.publicAccessPrevention` enforced, and `gcp.resourceLocations` set | GCP-SEC-12, GCP-COST-09, GCP-AUTO-03 | `projectsWithoutPreventionPolicy` 1 (P2 only); `orgPolicies` 1 or more and `resourceLocationsPolicy` yes; COST-09 and AUTO-03 set no cap. If they read 0, the folder read (P3) is not working | |
| G4 | In P2: one empty bucket with prevention left "inherited", granted `roles/storage.objectViewer` to `allUsers` | GCP-SEC-12 | `publicBuckets` 1; at most level 2 | |
| G5 | In P1: one bucket with a customer-managed key (a Cloud KMS key in P1) | GCP-SEC-07 | `bucketsWithCmek` 1. **This checks the bucket field names (D8).** If it reads 0, the names are wrong | |
| G6 | In P1: the default network (its `default-allow-ssh` rule is open to 0.0.0.0/0), and one running e2-micro instance with no network tags | GCP-SEC-05 | `openAdminRules` 1 or more, `openAdminRulesInUse` 1 or more; no cap (inform only) | |
| G7 | One managed instance group in P1 (one e2-micro, zonal) with no autoscaler | GCP-REL-02, GCP-REL-05 | `zonalManagedGroups` 1; `autoscalers` 0 of `managedGroups` 1 | |
| G8 | A budget on the billing account | GCP-COST-02 (with `--billing`) | `billingAccountsWithBudget` 1 | |
| G9 | *Optional* (Cloud SQL costs): one small Cloud SQL primary with a read replica in another region | GCP-REL-02, GCP-REL-03, GCP-REL-11 | `sqlInstances` 1 (the replica is left out); `primariesWithCrossRegionReplica` 1 | |

APIs: enable Cloud Asset, Cloud Resource Manager, Organization Policy, Compute, Cloud SQL Admin, Cloud Billing and Cloud Billing Budget in the project the reader's Cloud Shell uses. One run with Cloud Asset switched off is useful too (run D in section 5).

### 3.4 OCI

| # | Seed | Check | Expected reading | Seeded? |
|---|---|---|---|---|
| O1 | Compartment `sandbox`; one Always Free instance in the **root** compartment; one bucket in `sandbox` | OCI-OPS-07 | `compartments` 1, `resourcesInRootCompartment` 1 or more; at most level 2 | |
| O2 | A budget and an event rule in the root compartment | OCI-OPS-07 | Not counted in `resourcesInRootCompartment` (P6) | |
| O3 | Freeform tag `Owner=sandbox` on the bucket only | OCI-OPS-01 | Owner share below 0.5 (the instance, its boot volume and network are untagged); at most level 2 | |
| O4 | In the Default identity domain: one local user with console access and no MFA, one with MFA enrolled, and one with an API signing key | OCI-SEC-02 | **Open question (D8):** whether `users` and `usersWithoutMfa` see these domain users (expected 1 without MFA). Informs only | |
| O5 | The VCN's default security list (it allows SSH from 0.0.0.0/0), attached to the instance's subnet | OCI-SEC-05 | `openAdminSecurityListsInUse` 1 or more; no cap | |
| O6 | The bucket in `sandbox` set to public (ObjectRead) | OCI-SEC-12 | `publicBuckets` 1; at most level 3 | |
| O7 | A tag default in `sandbox` (any tag key) | OCI-COST-09 | `tagDefaults` 1; no cap. If it reads 0, the per-compartment read (P4) is not working | |
| O8 | A Security Zone on `sandbox` | OCI-SEC-01 | `securityZones` 1 | |
| O9 | Cloud Guard left off | OCI-SEC-09 | `cloudGuardEnabled` no; no cap (inform only) | |
| O10 | The instance from O1, in the home region | OCI-REL-02 | `instances` 1 and `regionsWithInstances` 1; if the home region has one availability domain, `regionsUsingOneAvailabilityDomain` 1. **This checks the `read instances` permission (P14)** | |
| O11 | An alert rule on the budget from O2 | OCI-COST-02 (with `--billing`) | `budgets` 1, `budgetsWithAlertRule` 1 | |

## 4. Grant the read-only access

Do this as an admin, then switch to the reader for the runs.

### AWS (in each account you run in)

Create a role that the admin's account can assume, with the two policies:

```bash
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
cat > trust.json <<EOF
{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"AWS":"arn:aws:iam::${ACCOUNT}:root"},"Action":"sts:AssumeRole"}]}
EOF
aws iam create-role --role-name waiq-reader --assume-role-policy-document file://trust.json
aws iam put-role-policy --role-name waiq-reader --policy-name waiq-read --policy-document file://aws-read-policy.json
aws iam put-role-policy --role-name waiq-reader --policy-name waiq-billing --policy-document file://aws-billing-policy.json
```

Then, in CloudShell, become the reader. Run C skips this step.

```bash
eval "$(aws sts assume-role --role-arn arn:aws:iam::${ACCOUNT}:role/waiq-reader --role-session-name waiq-e8 \
  --query 'Credentials.[AccessKeyId,SecretAccessKey,SessionToken]' --output text \
  | awk '{print "export AWS_ACCESS_KEY_ID="$1" AWS_SECRET_ACCESS_KEY="$2" AWS_SESSION_TOKEN="$3}')"
aws sts get-caller-identity
```

### Azure

Assigning a role at the tenant root needs "Access management for Azure resources" turned on for your admin account (Entra ID, Properties). Create the custom role from the access file, then assign it to a test user:

```bash
TENANT=$(az account show --query tenantId -o tsv)
jq --arg t "$TENANT" '.customRole | .AssignableScopes = ["/providers/Microsoft.Management/managementGroups/" + $t]' azure-read-access.json > waiq-role.json
az role definition create --role-definition @waiq-role.json
```

```bash
az role assignment create --assignee waiq-reader@<your-domain> --role "LTM Well-Architected IQ Reader" --scope "/providers/Microsoft.Management/managementGroups/$TENANT"
```

In Entra ID, give the test user the **Security Reader** role. Sign in to Azure Cloud Shell as that user and choose "No storage account required".

### Google Cloud

Create a test user (`waiq-reader@<your-domain>`) and grant the roles at the organisation:

```bash
ORG=<organisation-id>
READER=user:waiq-reader@<your-domain>
for r in $(jq -r '.roles[]' gcp-read-access.json); do gcloud organizations add-iam-policy-binding "$ORG" --member="$READER" --role="$r" --condition=None; done
gcloud iam roles create waiqSinksReader --organization="$ORG" --title="LTM Well-Architected IQ log sinks reader" --permissions=logging.sinks.list,logging.sinks.get --stage=GA
gcloud organizations add-iam-policy-binding "$ORG" --member="$READER" --role="organizations/$ORG/roles/waiqSinksReader" --condition=None
```

For the billing run, grant Billing Account Viewer as well:

```bash
gcloud billing accounts add-iam-policy-binding <billing-account-id> --member="$READER" --role=roles/billing.viewer
```

Do not grant anything else. If the asset reads come back refused with a "user project" message, the reader also needs Service Usage Consumer on its Cloud Shell project. That is a finding for the access file, so note it before you grant it.

### OCI

Create group `waiq-readers` in the Default identity domain and add a test user to it. Then create the policy from the access file in the root compartment:

```bash
oci iam policy create --compartment-id "$OCI_TENANCY" --name waiq-read --description "LTM Well-Architected IQ read-only" \
  --statements "$(jq -c '[.statements[] | sub("<reviewer-group>"; "waiq-readers")]' oci-read-policy.json)"
```

```bash
oci iam policy create --compartment-id "$OCI_TENANCY" --name waiq-shell --description "Cloud Shell for the reader" \
  --statements '["Allow group waiq-readers to use cloud-shell in tenancy", "Allow group waiq-readers to read usage-budgets in tenancy"]'
```

The second policy lets the reader open Cloud Shell, and covers the billing grant. `use cloud-shell` opens the shell only, with no access to resources.

## 5. The runs

In each cloud's shell, as the reader, run A and then run B:

```bash
python3 collect-<cloud>.py --out waiq-<cloud>-A.json --engagement-key sandbox-e8 2> waiq-<cloud>-A.txt
python3 collect-<cloud>.py --out waiq-<cloud>-B.json --engagement-key sandbox-e8 --billing 2> waiq-<cloud>-B.txt
```

- **A:** read-only access, no billing.
- **B:** the same, with billing.
- **C (optional):** run B again as the admin, saved as `-C`.
- **D (Google Cloud only, optional):** run A again with the Cloud Asset API disabled in the reader's project, saved as `-D`. GCP-OPS-01, GCP-AIR-03 and GCP-OPS-03 should end as errors, never as "0 resources".

Extra arguments:

| Cloud | Arguments |
|---|---|
| AWS | Run in both the member and the management account, adding `-member` or `-mgmt` to the file names. Add `--regions <list>` only if a run is too slow |
| Google Cloud | `--organization <id>` if the reader sees more than one organisation |
| OCI | `--tenancy "$OCI_TENANCY"` if the shell does not set it |

Each run takes a few minutes and stops itself after 30. The `.txt` file holds one status line per check and nothing else.

For AWS seed A10, run A again after turning on organisation-level Block Public Access and save it as `-A10`.

## 6. What to send back

For each cloud, send:
- the `.json` and `.txt` files from each run;
- this sheet's section 3 with the **Seeded?** column filled in.

Read the files before you send them, as a client would: they should hold counts and yes/no values only.

I will sort every check into one of five outcomes:

| Outcome | What I do |
|---|---|
| Reads the seeded state correctly | Mark it `verified: true` (only after runs A and B both agree) and record the run in the design note |
| Not permitted under the access file, but collected in run C | Fix the access file (add the missing action or role) |
| Wrong reading | Fix the rule or the call. If the counts cannot show the cause, I will send you one CLI command to run in the sandbox and paste back |
| Failed, or an unexpected reply | Fix the call, then you re-run that cloud only |
| Not seeded | Stays unverified; it informs only, as now |

Checks marked verified start to count as automated evidence (they raise confidence, never the score). The claims register entry CLM-WAF-013 and the "no check is verified yet" test change with the first verified check.

**Settled first (D8).** These can fail outright or cap wrongly:
1. AZ-SEC-02 (Z7).
2. OCI-SEC-02 (O4).
3. The Google Cloud bucket field names (G5).
4. Organisation-level S3 Block Public Access (A10).
5. The Azure query comment line and owner-tag regex (Z2).
6. The OCI permission and Search type names (O1, O2, O10).
7. The Azure custom role's action names (every Azure check reading "not permitted" in run A but not in run C).

## 7. Tear-down

After the last run:
- delete the seeded resources, roles, policies and test users;
- restore root MFA in the AWS management account (A3) and turn Block Public Access back on (A9);
- turn off "Access management for Azure resources" for your admin account;
- delete the Google Cloud custom role and the OCI policies.
