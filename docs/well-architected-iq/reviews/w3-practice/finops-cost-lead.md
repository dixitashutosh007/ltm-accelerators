# Well-Architected IQ W3 collector rules: FinOps and Cost practice-lead review

**Scope:** every COST- and SUS- rule on AWS, Azure, Google Cloud and OCI (AWS-COST-01, AWS-COST-02, AWS-SUS-05, AZ/GCP/OCI-COST-02, and the four COST-09 base rules), plus the billing grant design (E9).
**Reviewed:** 22 Dec 2026, branch `claude/focused-carson-kg0jm5`, collector rules 0.4.0, scripts 0.2.0.
**Role:** this is advice to the product owner from the FinOps and Cost practice lead. It is not a sign-off. No repository file was changed.

## Summary verdict

**Changes needed before sandbox verification (E8).**

- **The billing-grant rules are well designed.** Making all six billing rules informational is correct, and the FinOps Framework supports it (see "Bound soundness" below). Data minimisation holds: I found no path by which an amount, currency, budget name or tag value can reach the bundle.
- **Three billing reads will fail, or will report wrongly, on a typical client estate:**
  - The AWS budgets read lacks a permission that AWS documents as required.
  - On Google Cloud, a budget API that is switched off in the Cloud Shell project is recorded as "no budgets", and the check still shows as collected.
  - On Google Cloud, a billing API that is switched off crashes the whole collector, and no bundle is written. I reproduced this.
- **The larger risk sits in the COST-09 base rules, which do set a bound.** On Azure, Google Cloud and OCI, the rule reads policy only at one scope:
  - Azure reads subscription scope and misses assignments made at management-group level.
  - Google Cloud reads the organisation and misses folders.
  - OCI reads the root compartment and misses child compartments.

  A well-run client that applies guardrails at the scope the providers recommend can therefore be capped at level 1. That would raise a false disagreement note.
- **The "separate billing grant" is only separate on AWS and Google Cloud.** On Azure, the base Reader role already permits the billing reads. On OCI it probably does too. The access files tell the client otherwise.

Counts: 6 High, 9 Medium, 9 Low.

## Findings

| # | Severity | Rule | Finding | Evidence | Recommended change |
|---|---|---|---|---|---|
| H1 | High | AWS-COST-02 (billing policy) | The budgets reads will be refused. AWS documents that viewing budgets needs `aws-portal:ViewBilling` as well as `budgets:ViewBudget`. The Service Authorization Reference lists both actions for `DescribeBudgets` and `DescribeNotificationsForBudget`. The Cost Management permissions page says: "budgets:ViewBudget … To allow users to view budgets, you must also allow `ViewBilling`". AWS's own `AWSBudgetsReadOnlyAccess` policy includes `aws-portal:ViewBilling`. `aws-billing-policy.json` grants only `budgets:ViewBudget`. The `aws-portal` namespace reached end of standard support in July 2023, so whether the API still enforces it is UNVERIFIED until the sandbox runs. The documentation says it is required. | https://docs.aws.amazon.com/service-authorization/latest/reference/list_awsbudgetservice.html ; https://docs.aws.amazon.com/cost-management/latest/userguide/billing-permissions-ref.html ; `Accelerators/assets/well-architected-iq/collectors/aws-billing-policy.json` | Add `aws-portal:ViewBilling` to the billing policy, carried as a second action on the two budgets calls so the generator emits it. Note in the policy that it is a read action. Check it first in the E8 sandbox. |
| H2 | High | GCP-COST-02 | **The collector crashes and writes no bundle.** When `gcloud billing projects describe` fails with SERVICE_DISABLED (Cloud Billing API off in the project gcloud uses), `maybe()` treats it as "not enabled" and returns `[]`. `r_cost02` then calls `b.get(...)` on a list, which raises `AttributeError`. `run_rule` catches only `OutOfTime`, so the whole run aborts and every base check is lost. I reproduced this with the repository's `fake-cli.py` and the `gcp-good.json` fixture, changing only that reply. | `collect-gcp.py:145-146`, `:370-373`, `run_rule` at about `:411-416`; reproduction under `/tmp/claude-0/s/997277037040/scratchpad/gcpsim/` (fx1: traceback, no output file) | Treat any non-dict reply as "not read" in `r_cost02`. Have `run_rule` catch any exception for one rule and record it as `error`, so that one rule can never cost the client the whole bundle. Add a test fixture for this case. |
| H3 | High | GCP-COST-02 | **A budget API that is switched off reads as "no budgets".** Google's docs say: "You must enable the Cloud Billing Budget API in the project you are using to call the Cloud Billing Budget API". In Cloud Shell that is the user's current project, where this API is often off. The collector maps SERVICE_DISABLED to "not enabled → []". It then writes `billingAccountsWithBudget: 0, budgets: 0` with status `collected` and billing `granted`. I reproduced this (fx2). The consultant would see "0 of 1 billing accounts have a budget" for a client that has budgets. | https://docs.cloud.google.com/billing/docs/how-to/budget-api-setup ; `collect-gcp.py:32`, `:145-146`, `:377-381`; reproduction fx2 | Never map "API not enabled" to an empty list for billing calls. Record the check as `error`, with a reason telling the client to enable `billingbudgets.googleapis.com` (and the Cloud Billing API) in the project gcloud uses, or to set the gcloud quota project. Add that prerequisite to the `billing` section of `gcp-read-access.json`. |
| H4 | High | AZ-COST-09 (also AZ-AUTO-03) | **The bound can cap a well-run tenant wrongly.** `az graph query` is run without `--management-groups`, so the scope defaults to the caller's subscriptions. Resource Graph's `AuthorizationScopeFilter` defaults to `AtScopeAndBelow`, which returns policy assignments at the given scope and below, not those inherited from parent scopes. Policies assigned at management groups are therefore not counted. That is the usual landing-zone pattern. If no assignment sits on a subscription, `policyAssignments = 0` triggers `max: 1`, and a client with preventive policies (level 3 to 4) receives a false disagreement. | https://learn.microsoft.com/en-us/azure/governance/resource-graph/concepts/query-language (sections "Query scope" and `AuthorizationScopeFilter`); `collect-azure.py:101-103`, `:194`; `collector-rules.json` AZ-COST-09 (about line 1492) | Run the policy query with `--management-groups <tenant root group id>` (the access file already recommends Reader at the root), or with `authorizationScopeFilter: AtScopeAboveAndBelow`. Until that is built and verified, remove the AZ-COST-09 bound (and the AZ-AUTO-03 bound, outside my scope). Add a fixture with assignments only at management-group level. |
| H5 | High | GCP-COST-09 (also GCP-AUTO-03) | **The bound ignores folders.** Only `org-policies list --organization` is read. Policies set on folders apply to every project below them: "Descendants of the resource to which the organization policy is attached inherit the organization policy". A client that sets location and resource constraints on its production folder, and none at the organisation, gets `orgPolicies = 0`, which triggers `max: 1`. The caveat admits that folders are not read, but the bound still applies. | https://docs.cloud.google.com/resource-manager/docs/organization-policy/overview ; https://docs.cloud.google.com/sdk/gcloud/reference/resource-manager/org-policies/list ; `collect-gcp.py:322-331` | Read the folders under the organisation and run `org-policies list --folder` on each, counting policies across all levels. Or apply the bound only when the organisation has no folders. Until then, drop the bound. |
| H6 | High | OCI-COST-09 | **The bound ignores child compartments.** Tag defaults "are defined for a specific compartment" and apply to that compartment and its children. The rule reads tag defaults in the root compartment only. A tenancy with required-value tag defaults on each business-unit compartment, and no quotas, gets `tagDefaults = 0, quotas = 0`, which triggers `max: 1`. Whether quota policies can also sit below the root is UNVERIFIED: the Oracle pages I read do not say. | https://docs.oracle.com/en-us/iaas/Content/Tagging/Tasks/managingtagdefaults.htm ; `collect-oci.py:299-302` | Use the existing `each_compartment` helper for `iam tag-default list` (it is not regional: loop compartments only). Keep the bound only once all compartments are read, and confirm where quotas live in the sandbox. |
| M1 | Medium | AWS-COST-01 | **The share can exceed 100%, or can invalidate the bundle.** `AmortizedCost` grouped by tag includes credit, refund and tax records, which are normally untagged and can be negative. A client using credits can get `allocatedShare > 1`, shown as "130%". If the tagged sum is ever negative, the share is negative. The server then rejects the whole bundle, because the validator requires every metric to be at least 0. | `collect-aws.py:507-517`; `packages/engine-core/src/accelerators/well-architected-iq/collector.ts:116`; RECORD_TYPE is a valid dimension per https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_GetCostAndUsage.html | Filter out the Credit, Refund and Tax record types (or keep only usage and fee record types). Clamp the share to 0–1 and record a note if clamping happened. |
| M2 | Medium | AWS-COST-01 | **Only the first page of groups is read.** `get-cost-and-usage` is not auto-paginated by the CLI: it exposes `--next-page-token`, and the page does not call it a paginated operation. The script does not follow `NextPageToken`. An estate with many owner values can be cut short, which skews the share. Each Cost Explorer request also costs $0.01 per page. | https://docs.aws.amazon.com/cli/latest/reference/ce/get-cost-and-usage.html ; https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_GetCostAndUsage.html ; https://docs.aws.amazon.com/cost-management/latest/userguide/bcm-lite-cost-explorer.html | Replace the grouped call with two ungrouped calls: the total cost, and the cost with `Filter: {Tags: {Key: <key>, MatchOptions: [ABSENT]}}`. Then share = 1 − untagged / total. There is no pagination, the cost is $0.02, and tag values never reach the script's memory at all. |
| M3 | Medium | AWS-COST-01 | **Only one owner key is measured.** The first active key in `--owner-tags` order wins (`owner` before `costcentre`). A client that allocates on `CostCenter` but also has a sparsely used `Owner` tag active is reported low. Allocation through Cost Categories or split-charge rules is also not seen, and the caveat names only account-based allocation. The FinOps Framework counts account- and hierarchy-based allocation as valid at every stage. | `collect-aws.py:503`; https://www.finops.org/framework/capabilities/allocation/ | Measure each active candidate key (at most 7, using the M2 method) and report the highest share, plus the number of candidate keys active. Add Cost Categories and split charges to the caveat. |
| M4 | Medium | AZ-COST-02, OCI-COST-02 (grant design) | **The billing grant is not separate on Azure, and probably not on OCI.** The base Azure Reader role is `*/read`, which already includes `Microsoft.Consumption/budgets/read` and `Microsoft.CostManagement/scheduledActions/read`. So the billing reads run, and succeed, under the base grant unless `--skip-billing` is passed. The access file says "Leave this out, or run the collector with --skip-billing, to skip them": the first half is wrong. On OCI, the base policy grants `inspect all-resources in tenancy`, and Oracle describes `inspect usage-budgets` as "inspect budgets including spend". The budget list very likely runs without the billing statement (UNVERIFIED until sandbox). Principle 1 (the client stays in control) depends on this being stated correctly. | https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles/general ; https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/assign-access-acm-data ; https://docs.oracle.com/en-us/iaas/Content/Billing/Concepts/budgetsoverview.htm ; `azure-read-access.json` and `oci-read-policy.json`, the `billing.for` fields | Recommended default: make billing **opt-in**. Skip it unless `--include-billing` is given, so the client's choice does not depend on how the base grant is scoped. At minimum, correct both access files: "your base Reader grant already permits these reads; pass --skip-billing to skip them." |
| M5 | Medium | Billing grant (Azure, Google Cloud) | **The named grants are broader than the reads need.** Azure *Cost Management Reader* includes `Microsoft.Support/*` ("Create and update a support ticket"). That is not read-only, and it contradicts the access file's "Nothing here allows a change". Google Cloud `roles/billing.viewer` grants "View billing account cost and pricing information, transactions…", while the rule needs only `billing.budgets.list` and the project-to-account link. | https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles/management-and-governance ; https://docs.cloud.google.com/billing/docs/how-to/billing-access | Azure: drop Cost Management Reader. Reader already suffices (M4), or offer a two-action custom role. Google Cloud: offer a custom role with `billing.budgets.list` and `billing.resourceAssociations.list` (the exact set needed for the project-to-account lookup is UNVERIFIED). Keep `billing.viewer` as the simpler documented fallback. |
| M6 | Medium | COST-01, COST-02 (all clouds) | **A design rule is not built.** Principle 4 (W3-DESIGN section 1) and W1-CATALOGUE section 7 say: "If a billing export is not enabled, that is recorded as evidence for COST-01 and COST-02". No rule reads cost exports. AWS-SUS-05 already lists and opens every Data Export but counts only the carbon ones. | `docs/well-architected-iq/W3-DESIGN.md` section 1 item 4; `docs/well-architected-iq/W1-CATALOGUE.md:130`; `collect-aws.py:543-554` | Add a `costExports` metric (exports whose query reads `COST_AND_USAGE_REPORT` or a FOCUS table) to AWS-COST-01 as information only, at no extra call. Or amend the principle so it says what is built. |
| M7 | Medium | AWS-SUS-05, AWS-COST-01/02 | **The endpoint Region is left to chance.** Data Exports has one endpoint (`bcm-data-exports.us-east-1.api.aws`), and Cost Explorer's is `ce.us-east-1.amazonaws.com`. The script passes no `--region` for non-regional calls, so the CloudShell Region is used. Whether the CLI resolves Data Exports to us-east-1 when called from, for example, eu-west-2 is UNVERIFIED. If it does not, SUS-05 ends as `error`. | https://docs.aws.amazon.com/general/latest/gr/billing.html ; https://docs.aws.amazon.com/cost-management/latest/userguide/ce-api.html ; `collect-aws.py:104` | Pass `--region us-east-1` on the `ce`, `budgets` and `bcm-data-exports` calls. It is harmless and documented. |
| M8 | Medium | GCP-COST-02 | **One CLI call per project.** One `billing projects describe` per project is slow for large organisations (1,000 projects is about 1,000 gcloud runs inside the 30-minute budget). One refused project voids the whole check (`return {}`). | `collect-gcp.py:364-374` | Use `gcloud billing accounts list`, then `billing budgets list` per open account. Report `billingAccounts` and `billingAccountsWithBudget` from that. This needs the same `billing.viewer` grant. |
| M9 | Medium | COST-09 (all four) | **Policy outside the cloud is not seen.** The bound reads only the cloud's native policy objects. The FinOps Framework's Policy and Governance "Run" stage is "Policy is embedded in build and deployment tooling; standards are enforced automatically before merge or deploy". Its "Walk" stage uses "vendor-provided and third-party tooling". A client whose tag and Region rules sit in pipeline policy-as-code, or in a third-party posture tool, has no native objects and is capped at 1. The caveats do not say this. | https://www.finops.org/framework/capabilities/policy-governance/ ; `collector-rules.json` COST-09 caveats | This is a judgement for the owner. Recommended default: keep `max: 1` only where H4 to H6 are fixed. Add to each caveat and to the disagreement note: "Policies enforced in deployment pipelines or third-party tools are not seen." Revisit at E4 calibration. |
| L1 | Low | COST-01 | **Catalogue and rule disagree.** The catalogue's `evidence.use` is `prefill`, but the only rule is `corroborate` with no levels, so no proposal can ever be made. `catalogue.ts:242` ties the question's prefill flag to `evidence.use`, so the page may show COST-01 as a prefill question that never receives a proposal. | `catalogue/controls.json` (COST-01); `catalogue.ts:242`; `collector-rules.json` about line 2829 | Set COST-01 `evidence.use` to `corroborate`, or document why it stays prefill. |
| L2 | Low | AZ-COST-02 | **One metric is mislabelled and one is missing.** "Subscriptions with a budget at subscription scope" is inaccurate: the documented list at subscription scope also returns resource-group budgets. No forecast count is kept, unlike AWS. The api-versions (budgets 2023-05-01, scheduledActions 2023-11-01) and `kind == 'InsightAlert'` are correct. | https://learn.microsoft.com/en-us/rest/api/consumption/budgets/list ; https://learn.microsoft.com/en-us/rest/api/cost-management/scheduled-actions/list-by-scope | Reword to "with at least one budget". Optionally add a count of budgets with a `Forecasted` threshold. |
| L3 | Low | AWS-SUS-05 | **Documentation and catalogue wording.** The docs list cites only `list-exports`. The table name `CARBON_EMISSIONS` is correct but its source is not cited. The catalogue's "(needs sustainability:GetCarbonFootprintSummary)" is the permission to read carbon data, not to list exports, so it reads as if the collector needs it. | https://docs.aws.amazon.com/cur/latest/userguide/table-dictionary-carbon-emissions.html ; https://docs.aws.amazon.com/cli/latest/reference/bcm-data-exports/get-export.html | Add both URLs to `docs`. Reword the catalogue: "the export itself needs sustainability:GetCarbonFootprintSummary; reading its definition does not". |
| L4 | Low | AWS-COST-09 | **Missing citation.** The docs cite only `organizations list-policies`, not `config describe-config-rules`. | `collector-rules.json` about line 731 | Add the AWS Config CLI reference. |
| L5 | Low | AWS-COST-01/02 | **The client is not told about charges.** The Cost Explorer API charges $0.01 per paginated request. The client is not told the run makes a few billable calls. | https://docs.aws.amazon.com/cost-management/latest/userguide/bcm-lite-cost-explorer.html | Add one line to `aws-billing-policy.json` notes and the script header: "about 4–10 Cost Explorer requests at $0.01 each". |
| L6 | Low | GCP-COST-02 (all GCP rules) | **Error reasons carry no information.** The `Failed` code regex `\b([A-Z][A-Z_]{3,})\b` always matches `ERROR` from gcloud's "ERROR: (gcloud…)" prefix. | `collect-gcp.py` about `:131-133` | Skip the `ERROR:` prefix, or match the gRPC status names explicitly. |
| L7 | Low | Grant design | **The dry run ignores `--skip-billing`.** `--dry-run` lists the billing calls even when `--skip-billing` is given, so the client's security team sees calls that will not run. | `collect-aws.py` `main()` (dry-run block comes before the skip logic); same pattern in the other three scripts | Apply `--skip-billing` to the dry-run listing. |
| L8 | Low | OCI-COST-02 | **Two details are UNVERIFIED.** I could not read the OCI CLI reference pages (redirect loop), so I could not verify that `--target-type ALL` is an accepted value, or whether budgets must be read from the home region. Oracle confirms that budgets live in the root compartment. | https://docs.oracle.com/en-us/iaas/Content/Billing/Concepts/budgetsoverview.htm | Pin `--region` to the home region (from `region-subscription list`, `is-home-region`). Confirm both points in the sandbox. |
| L9 | Low | AWS-COST-01 | **Member-account behaviour is UNVERIFIED.** I did not confirm what `ListCostAllocationTags` returns in a member account. The API page is silent; tags are activated in the management account. A member-account run may read "owner tag not active" when it is active. | https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_ListCostAllocationTags.html | Extend the caveat: "run in the management account". Check it in the sandbox. |

## Bound soundness: the W3d informational choice (W3-DESIGN section 14)

**I agree that all six billing rules should inform only.** In each case the data cannot see a valid answer:

- **COST-01:** allocation by account or hierarchy is valid at every FinOps stage ("Costs of accounts, projects, or subscriptions are allocated … using a list of accounts", Crawl; "tied to cost centers through metadata or naming standards", Walk). The tag share therefore understates allocation. Junk tag values (such as "tbd") overstate it. Because the error runs both ways, neither a maximum nor a minimum bound is honest. Holding back matters more here than elsewhere, because COST-01 caps its pillar (`capsPillar: true`).
- **COST-02:** the FinOps Framework accepts anomaly tooling from "the technology service provider, third party, or custom tooling" (Walk). AWS documents that "You can only access cost monitors and alert subscriptions under the account that created them". A zero count therefore does not prove a gap.
- **SUS-05:** carbon data read in the console tool or in another product is not seen, and the anchors turn on reporting to leadership, which no API shows.

**Safe bounds left on the table:** none worth adding now.

- A minimum of 1 on COST-02 when at least one budget exists would be safe. But a minimum never raises a disagreement and seldom produces a proposal, so it adds little.
- The real bound risk is in the **COST-09 base rules (H4 to H6, M9)**, which do set `max: 1`.

## Data minimisation

No leak found. Why it holds:

- `clean()` keeps only numbers and yes/no values, and the server rejects any metric name the rule does not declare (`collector.ts:111-117`).
- The AWS share is a ratio. Tag values, budget names, export identifiers and billing account ids are held in memory only.
- Error reasons and the log carry the CLI command name and error code, never the arguments.
- The GCP error regex in L6 could in theory capture an uppercase token from an error message, but in practice it always matches `ERROR` first.
- Residual exposure: budget names travel as command-line arguments in AWS `describe-notifications-for-budget`. They are visible in the client's own process list during the run, but never in the bundle. This is acceptable.
- M2's recommended change would remove tag values from memory altogether.

## Rules checked with no finding on call, fields or permission

Each rule below still has the findings listed against it above.

- **AWS-COST-09:**
  - `organizations list-policies` with `AwsManaged` excluded, and `config describe-config-rules` per Region, are correct.
  - A refusal in a member account correctly sets no bound.
- **AWS-COST-01, call shape:**
  - The group key format `key$value`, with `key$` for untagged costs, is read correctly.
  - `list-cost-allocation-tags --status Active` is auto-paginated and returns `TagKey`.
- **AWS-COST-02:**
  - `describe-budgets` is called with `--account-id`.
  - The `FORECASTED` notification type is checked correctly.
  - `ce:GetAnomalyMonitors` and `ce:GetAnomalySubscriptions` are the right actions.
  - The caveat matches AWS's "account that created them" rule.
- **AWS-SUS-05:**
  - `CARBON_EMISSIONS` is the documented table name.
  - `get-export` returns `Export.DataQuery.QueryStatement`, which is what the script reads.
  - The permission names are correct.
- **AZ-COST-02:**
  - The URLs, api-versions and `InsightAlert` kind are correct. `InsightAlert` is "Available only on subscription scope", which matches the per-subscription loop.
- **AZ-COST-09:**
  - All five built-in policy GUIDs match the Microsoft list: Allowed locations, Require a tag on resources, Require a tag on resource groups, Require a tag and its value, and Allowed VM size SKUs. I checked them against the downloaded page.
  - The only problem with this rule is the scope issue in H4.
- **GCP-COST-02:**
  - `billing budgets list --billing-account` is the documented command, and `roles/billing.viewer` includes `billing.budgets.list`.
- **OCI-COST-02:**
  - Budgets live in the root compartment, so `--compartment-id <tenancy>` is correct.
  - `read usage-budgets` is a documented statement.
- **`--skip-billing` (all four scripts):**
  - No billing call is made, no billing signal is written, and `billing: not-requested` is recorded.
  - A fully refused grant becomes `denied` without touching the base checks.
  - The AWS base and billing policies do not overlap.

## Sources (all checked 22 Dec 2026)

- AWS GetCostAndUsage API: https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_GetCostAndUsage.html
- AWS CLI get-cost-and-usage: https://docs.aws.amazon.com/cli/latest/reference/ce/get-cost-and-usage.html
- AWS ListCostAllocationTags API: https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_ListCostAllocationTags.html
- AWS CLI list-cost-allocation-tags: https://docs.aws.amazon.com/cli/latest/reference/ce/list-cost-allocation-tags.html
- AWS Budget Service authorization reference: https://docs.aws.amazon.com/service-authorization/latest/reference/list_awsbudgetservice.html
- AWS Cost Management IAM policies: https://docs.aws.amazon.com/cost-management/latest/userguide/billing-permissions-ref.html
- AWS Data Exports carbon table: https://docs.aws.amazon.com/cur/latest/userguide/table-dictionary-carbon-emissions.html
- AWS Data Exports overview: https://docs.aws.amazon.com/cur/latest/userguide/what-is-data-exports.html
- AWS CLI bcm-data-exports get-export: https://docs.aws.amazon.com/cli/latest/reference/bcm-data-exports/get-export.html
- AWS Billing and Cost Management endpoints: https://docs.aws.amazon.com/general/latest/gr/billing.html
- AWS Cost Explorer API endpoint: https://docs.aws.amazon.com/cost-management/latest/userguide/ce-api.html
- AWS Cost Explorer API charge: https://docs.aws.amazon.com/cost-management/latest/userguide/bcm-lite-cost-explorer.html
- AWS Cost Anomaly Detection getting started: https://docs.aws.amazon.com/cost-management/latest/userguide/getting-started-ad.html
- Azure Resource Graph query language and scope: https://learn.microsoft.com/en-us/azure/governance/resource-graph/concepts/query-language
- Azure Scheduled Actions list by scope: https://learn.microsoft.com/en-us/rest/api/cost-management/scheduled-actions/list-by-scope
- Azure Consumption budgets list: https://learn.microsoft.com/en-us/rest/api/consumption/budgets/list
- Azure built-in roles, management and governance: https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles/management-and-governance
- Azure built-in roles, general (Reader): https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles/general
- Azure Cost Management access: https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/assign-access-acm-data
- Azure built-in policies: https://learn.microsoft.com/en-us/azure/governance/policy/samples/built-in-policies
- gcloud billing budgets list: https://docs.cloud.google.com/sdk/gcloud/reference/billing/budgets/list
- Cloud Billing Budget API setup: https://docs.cloud.google.com/billing/docs/how-to/budget-api-setup
- Cloud Billing access control: https://docs.cloud.google.com/billing/docs/how-to/billing-access
- gcloud resource-manager org-policies list: https://docs.cloud.google.com/sdk/gcloud/reference/resource-manager/org-policies/list
- Google Cloud organization policy overview: https://docs.cloud.google.com/resource-manager/docs/organization-policy/overview
- OCI budgets overview: https://docs.oracle.com/en-us/iaas/Content/Billing/Concepts/budgetsoverview.htm
- OCI tag defaults: https://docs.oracle.com/en-us/iaas/Content/Tagging/Tasks/managingtagdefaults.htm
- OCI quotas authorization: https://docs.oracle.com/en-us/iaas/Content/Quotas/Concepts/resourcequotas_authentication_and_authorization.htm (silent on where quotas live)
- FinOps Framework, Allocation: https://www.finops.org/framework/capabilities/allocation/
- FinOps Framework, Anomaly Management: https://www.finops.org/framework/capabilities/anomaly-management/
- FinOps Framework, Policy and Governance: https://www.finops.org/framework/capabilities/policy-governance/

**UNVERIFIED** (needs the E8 sandbox):

- whether the Budgets API still enforces `aws-portal:ViewBilling` (H1);
- CLI endpoint resolution for `bcm-data-exports` from other Regions (M7);
- whether OCI `inspect usage-budgets` permits ListBudgets (M4);
- OCI `--target-type ALL` and budgets Region behaviour (L8);
- where OCI quota policies can be created (H6);
- AWS `ListCostAllocationTags` in member accounts (L9);
- the exact Google Cloud custom-role permission set (M5).
