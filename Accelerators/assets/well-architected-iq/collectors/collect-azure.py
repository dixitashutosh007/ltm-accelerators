#!/usr/bin/env python3
"""LTM Well-Architected IQ collector for Microsoft Azure (read-only).

Run it in Azure Cloud Shell (Bash), or anywhere the Azure CLI is signed in to the tenant to review:

    python3 collect-azure.py --out waiq-azure.json
    python3 collect-azure.py --dry-run          # list every call and query it would make, and make none

What it does
  * Reads only. Almost every check is an Azure Resource Graph query that counts inside Azure, so only totals come
    back to this script. Sign-in policy is read from Microsoft Graph, and each subscription's activity log export
    setting from Azure Monitor. It never changes anything and never starts a job. The access it needs is in
    azure-read-access.json beside this file: Reader on the subscriptions or management groups in scope, and an
    Entra ID reader role for the sign-in checks.
  * Writes counts, shares and yes/no facts only. No resource names, identifiers, tag values or data leave the
    tenant. The tenant id is hashed.
  * A read that is refused is recorded as "not permitted". That is never treated as a weak control.
  * Resource Graph returns only what the signed-in identity can read: subscriptions without Reader are not seen.

Python 3 standard library only; nothing to install. Design: LTM Well-Architected IQ W3-DESIGN.md.
"""
import argparse
import datetime
import hashlib
import hmac
import json
import os
import re
import secrets
import subprocess
import sys
import time

COLLECTOR = {"name": "waiq-collect-azure", "version": "0.4.0", "rulesVersion": "0.5.0"}
FORMAT_VERSION = 1
READ_VERBS = ("list", "show", "query", "get")
DENIED = {"AuthorizationFailed", "Forbidden", "Authorization_RequestDenied", "AccessDenied", "InsufficientAccountPermissions",
          "LinkedAuthorizationFailed", "AuthenticationFailed", "InvalidAuthenticationToken"}
THROTTLED = {"TooManyRequests", "RateLimiting", "Throttled", "ServerBusy"}
# Ownership tags: the Cloud Adoption Framework's businessunit and opsteam, and common owner keys. Cost-centre keys are
# accounting tags, not owners, and are left out (practice review P1).
DEFAULT_OWNER_TAGS = "owner,team,ownerteam,application-owner,businessunit,opsteam"
OWNER_ROLE = "8e3af657-a8ff-443c-a75c-2fe8c4bcb635"
PHISHING_RESISTANT = "00000000-0000-0000-0000-000000000004"
# Built-in policies: Allowed locations, Require a tag on resources, Require a tag on resource groups,
# Require a tag and its value on resources, Allowed virtual machine size SKUs.
COST_POLICIES = ["e56962a6-4747-49cd-b67b-bf8b01975c4c", "871b6d14-10aa-478d-b590-94f262ecfa99", "96670d01-0a4d-4649-9c89-2d3abc0a5025",
                 "1e30110a-5ceb-460c-a204-c1c3969c6d62", "cccc23c7-8427-4f53-ad12-b6a63eb452b3"]
GRAPH = "https://graph.microsoft.com/v1.0/"
ARM = "https://management.azure.com/"
REST = {
    "conditional-access": GRAPH + "identity/conditionalAccess/policies",
    "security-defaults": GRAPH + "policies/identitySecurityDefaultsEnforcementPolicy",
    # Billing grant (E9): Cost Management Reader. Read per subscription.
    "budgets": ARM + "subscriptions/{sub}/providers/Microsoft.Consumption/budgets?api-version=2023-05-01",
    "anomaly-alerts": ARM + "subscriptions/{sub}/providers/Microsoft.CostManagement/scheduledActions?api-version=2023-11-01",
    # Child resources Resource Graph does not hold, read per parent (P19). Only counts leave the script.
    "deployments": ARM + "{id}/deployments?api-version=2024-10-01",
    "rai-policies": ARM + "{id}/raiPolicies?api-version=2024-10-01",
    "federated-credentials": ARM + "{id}/federatedIdentityCredentials?api-version=2023-01-31",
}
# Policy and role assignments are read from the tenant root group, so those inherited from management groups are seen (P2).
TENANT_SCOPED = {"policy-assignments", "owner-assignments"}
KNOWN_CODES = DENIED | THROTTLED | {"ResourceNotFound", "SubscriptionNotFound", "NotFound", "BadRequest", "InvalidQuery",
                                    "InternalServerError", "ServiceUnavailable", "GatewayTimeout", "ResourceGroupNotFound"}


def kql(owner_tags):
    """Resource Graph queries. Each counts inside Azure; only subscription ids leave Azure, and only to this script's memory."""
    # One regex over the tag bag replaces mv-apply, which Resource Graph does not support (practice review P15).
    owners = "|".join(re.escape(t) for t in owner_tags)
    tagged = "tostring(%%s) matches regex @'(?i)\"(%s)\"\\s*:\\s*\"[^\"]'" % owners
    cost = " or ".join("def contains '%s'" % g for g in COST_POLICIES)
    return {
        "locations": "resources | where isnotempty(location) and location !~ 'global' | summarize locations = dcount(location)",
        "subscriptions": "resourcecontainers | where type =~ 'microsoft.resources/subscriptions' | project subscriptionId",
        # Top-level resource types only (child types often cannot take tags), and a resource counts as owned when it or
        # its resource group carries an owner tag: resources do not inherit resource-group tags (P15).
        "owner-tags": "resources | where array_length(split(type, '/')) == 2 "
                      "| extend rgId = tolower(strcat('/subscriptions/', subscriptionId, '/resourcegroups/', resourceGroup)) "
                      "| join kind=leftouter (resourcecontainers | where type =~ 'microsoft.resources/subscriptions/resourcegroups' "
                      "| project rgId = tolower(id), rgTags = tags) on rgId "
                      "| summarize resources = count(), withOwnerTag = countif(%s or %s)" % (tagged % "tags", tagged % "rgTags"),
        "ai-accounts": "resources | where type =~ 'microsoft.cognitiveservices/accounts' and kind in~ ('OpenAI', 'AIServices') | project id",
        "managed-identities": "resources | where type =~ 'microsoft.managedidentity/userassignedidentities' | project id",
        "site-recovery": "recoveryservicesresources | where type =~ 'microsoft.recoveryservices/vaults/replicationfabrics/replicationprotectioncontainers/replicationprotecteditems' "
                         "| summarize siteRecoveryItems = count()",
        "management-groups": "resourcecontainers | where type =~ 'microsoft.management/managementgroups' | summarize managementGroups = count()",
        "subscription-placement": "resourcecontainers | where type =~ 'microsoft.resources/subscriptions' "
                                  "| extend depth = array_length(properties.managementGroupAncestorsChain) "
                                  "| summarize subscriptions = count(), subscriptionsAtRoot = countif(depth == 1)",
        "nsgs": "resources | where type =~ 'microsoft.network/networksecuritygroups' "
                "| summarize nsgsInUse = countif(array_length(properties.networkInterfaces) > 0 or array_length(properties.subnets) > 0)",
        "nsg-open": "resources | where type =~ 'microsoft.network/networksecuritygroups' "
                    "| where array_length(properties.networkInterfaces) > 0 or array_length(properties.subnets) > 0 "
                    "| mv-expand r = properties.securityRules | extend d = r.properties "
                    "| where tostring(d.direction) =~ 'Inbound' and tostring(d.access) =~ 'Allow' "
                    "| where tostring(d.sourceAddressPrefix) in~ ('*', 'Internet', '0.0.0.0/0', 'Any') or d.sourceAddressPrefixes has '0.0.0.0/0' "
                    "| where tostring(d.destinationPortRange) in ('*', '22', '3389') or d.destinationPortRanges has '22' or d.destinationPortRanges has '3389' "
                    "| summarize openAdminPortsInUse = dcount(id)",
        "storage": "resources | where type =~ 'microsoft.storage/storageaccounts' | summarize storageAccounts = count(), "
                   "storageWithoutHttpsOnly = countif(tobool(properties.supportsHttpsTrafficOnly) == false), "
                   "storageBelowTls12 = countif(tostring(properties.minimumTlsVersion) in ('TLS1_0', 'TLS1_1')), "
                   "storageWithCustomerKey = countif(tostring(properties.encryption.keySource) =~ 'Microsoft.Keyvault'), "
                   "storageAllowingPublicBlobAccess = countif(tobool(properties.allowBlobPublicAccess) == true)",
        "disks": "resources | where type in~ ('microsoft.compute/disks', 'microsoft.compute/snapshots') | summarize disks = count(), "
                 "disksWithCustomerKey = countif(tostring(properties.encryption.type) contains 'CustomerKey'), "
                 "disksOpenToInternet = countif(tostring(properties.networkAccessPolicy) =~ 'AllowAll' and tostring(properties.publicNetworkAccess) !~ 'Disabled')",
        "defender-plans": "securityresources | where type =~ 'microsoft.security/pricings' "
                          "| summarize anyPlan = countif(tostring(properties.pricingTier) =~ 'Standard'), "
                          "servers = countif(name =~ 'VirtualMachines' and tostring(properties.pricingTier) =~ 'Standard') by subscriptionId "
                          "| summarize subscriptionsWithDefender = countif(anyPlan > 0), subscriptionsWithDefenderForServers = countif(servers > 0)",
        "sentinel": "resources | where type =~ 'microsoft.operationsmanagement/solutions' and name startswith 'SecurityInsights' "
                    "| summarize sentinelWorkspaces = count()",
        "compute-zones": "resources | where type in~ ('microsoft.compute/virtualmachines', 'microsoft.compute/virtualmachinescalesets') "
                         "| extend z = iff(isnull(zones), 0, array_length(zones)), vm = type =~ 'microsoft.compute/virtualmachines' "
                         "| summarize vms = countif(vm), vmsWithoutZone = countif(vm and z == 0), scaleSets = countif(not(vm)), scaleSetsSingleZone = countif(not(vm) and z <= 1)",
        "backup-vaults": "resources | where type =~ 'microsoft.recoveryservices/vaults' | summarize vaults = count(), "
                         "geoRedundantVaults = countif(tostring(properties.redundancySettings.standardTierStorageRedundancy) =~ 'GeoRedundant'), "
                         "crossRegionRestoreVaults = countif(tostring(properties.redundancySettings.crossRegionRestore) =~ 'Enabled'), "
                         "immutableLockedVaults = countif(tostring(properties.securitySettings.immutabilitySettings.state) =~ 'Locked'), "
                         "softDeleteOff = countif(tostring(properties.securitySettings.softDeleteSettings.softDeleteState) =~ 'Disabled')",
        "protected-items": "recoveryservicesresources | where type =~ 'microsoft.recoveryservices/vaults/backupfabrics/protectioncontainers/protecteditems' "
                           "| summarize protectedItems = count()",
        "policy-assignments": "policyresources | where type =~ 'microsoft.authorization/policyassignments' "
                              "| extend def = tolower(tostring(properties.policyDefinitionId)) "
                              "| summarize policyAssignments = countif(name !~ 'SecurityCenterBuiltIn'), costPolicyAssignments = countif(%s)" % cost,
        "secure-score": "securityresources | where type =~ 'microsoft.security/securescores' and name =~ 'ascScore' "
                        "| summarize subscriptionsWithSecureScore = count(), secureScore = avg(todouble(properties.score.percentage))",
        "owner-assignments": "authorizationresources | where type =~ 'microsoft.authorization/roleassignments' "
                             "| where tolower(tostring(properties.roleDefinitionId)) endswith '%s' "
                             "| summarize ownerAssignmentsAtBroadScope = countif(tolower(tostring(properties.scope)) !contains '/resourcegroups/')" % OWNER_ROLE,
        "key-vaults": "resources | where type =~ 'microsoft.keyvault/vaults' | summarize keyVaults = count(), "
                      "keyVaultsWithPurgeProtection = countif(tobool(properties.enablePurgeProtection) == true)",
        "compute-identity": "resources | where type in~ ('microsoft.compute/virtualmachines', 'microsoft.compute/virtualmachinescalesets', 'microsoft.web/sites') "
                            "| summarize compute = count(), computeWithManagedIdentity = countif(isnotempty(identity) and tostring(identity.type) !~ 'None')",
        "ai-resources": "resources | where (type =~ 'microsoft.cognitiveservices/accounts' and kind in~ ('OpenAI', 'AIServices')) "
                        "or type =~ 'microsoft.machinelearningservices/workspaces' "
                        "| summarize aiResources = count(), aiResourcesPublic = countif(tostring(properties.publicNetworkAccess) !~ 'Disabled')",
        "monitoring": "resources | where type in~ ('microsoft.operationalinsights/workspaces', 'microsoft.insights/components', 'microsoft.insights/metricalerts', "
                      "'microsoft.insights/scheduledqueryrules', 'microsoft.insights/activitylogalerts') "
                      "| summarize workspaces = countif(type =~ 'microsoft.operationalinsights/workspaces'), appInsights = countif(type =~ 'microsoft.insights/components'), "
                      "alertRules = countif(type in~ ('microsoft.insights/metricalerts', 'microsoft.insights/scheduledqueryrules', 'microsoft.insights/activitylogalerts'))",
        "autoscale": "resources | where type in~ ('microsoft.insights/autoscalesettings', 'microsoft.compute/virtualmachinescalesets') "
                     "| summarize autoscaleSettings = countif(type =~ 'microsoft.insights/autoscalesettings'), "
                     "enabledAutoscaleSettings = countif(type =~ 'microsoft.insights/autoscalesettings' and tobool(properties.enabled) == true), "
                     "scaleSets = countif(type =~ 'microsoft.compute/virtualmachinescalesets')",
        "changes": "resourcechanges | extend a = properties.changeAttributes | where todatetime(a.timestamp) > ago(14d) "
                   "| where tostring(a.changedByType) !in~ ('System', 'Unspecified') "
                   "| summarize changes = count(), portalChanges = countif(tostring(a.clientType) =~ 'Azure Portal'), userChanges = countif(tostring(a.changedByType) =~ 'User')",
        "chaos": "resources | where type =~ 'microsoft.chaos/experiments' | summarize chaosExperiments = count()",
    }


# Every call each rule may make. It must match collector-rules.json; the LTM test suite checks it.
CALLS = {
    "setup": ["account show", "graph query#locations"],
    "AZ-OPS-01": ["graph query#owner-tags"],
    "AZ-OPS-07": ["graph query#management-groups", "graph query#subscription-placement"],
    "AZ-SEC-01": ["graph query#secure-score"],
    "AZ-SEC-02": ["rest get#conditional-access", "rest get#security-defaults"],
    "AZ-SEC-03": ["graph query#owner-assignments"],
    "AZ-SEC-04": ["graph query#key-vaults", "graph query#compute-identity"],
    "AZ-SEC-05": ["graph query#nsgs", "graph query#nsg-open"],
    "AZ-SEC-07": ["graph query#storage", "graph query#disks"],
    "AZ-SEC-08": ["graph query#subscriptions", "graph query#defender-plans"],
    "AZ-SEC-09": ["graph query#subscriptions", "graph query#defender-plans", "graph query#sentinel", "monitor diagnostic-settings subscription list"],
    "AZ-SEC-12": ["graph query#storage", "graph query#disks"],
    "AZ-REL-02": ["graph query#compute-zones"],
    "AZ-REL-03": ["graph query#backup-vaults", "graph query#protected-items"],
    "AZ-COST-09": ["graph query#policy-assignments"],
    "AZ-AUTO-02": ["graph query#managed-identities", "rest get#federated-credentials"],
    "AZ-AUTO-03": ["graph query#policy-assignments"],
    "AZ-AIR-03": ["graph query#ai-resources", "graph query#ai-accounts", "rest get#deployments"],
    "AZ-AIR-06": ["graph query#ai-accounts", "rest get#rai-policies"],
    "AZ-OPS-03": ["graph query#monitoring"],
    "AZ-REL-05": ["graph query#autoscale"],
    "AZ-AUTO-01": ["graph query#changes"],
    "AZ-REL-09": ["graph query#chaos"],
    "AZ-REL-11": ["graph query#backup-vaults", "graph query#site-recovery"],
    "AZ-COST-02": ["rest get#budgets", "rest get#anomaly-alerts"],
}
BILLING = ["AZ-COST-02"]


class Refused(Exception):
    def __init__(self, cli, code):
        super().__init__(cli)
        self.cli, self.code = cli, code


class Failed(Exception):
    def __init__(self, cli, code):
        super().__init__(cli)
        self.cli, self.code = cli, code


class OutOfTime(Exception):
    pass


class Az:
    """Runs read-only Azure CLI calls, with retries on throttling, a time budget, a cache and an aggregate log."""

    def __init__(self, budget_seconds, queries):
        self.deadline = time.monotonic() + budget_seconds
        self.queries = queries
        self.cache = {}
        self.log = {}
        self.rule = "setup"
        self.tenant = None

    def command(self, cli, args):
        name = cli.split("#")[1] if "#" in cli else None
        if cli.startswith("graph query#"):
            cmd = ["az", "graph", "query", "-q", "// waiq:%s\n%s" % (name, self.queries[name]), "--first", "1000", "--output", "json"]
            if name in TENANT_SCOPED and self.tenant:
                cmd += ["--management-groups", self.tenant]
            return cmd + (["--skip-token", args[0]] if args else [])   # paging (P22)
        if cli.startswith("rest get#"):
            url = REST[name].format(sub=args[0], id=args[0].lstrip("/")) if args else REST[name]
            return ["az", "rest", "--method", "get", "--url", url, "--output", "json"]
        return ["az"] + cli.split(" ") + list(args) + ["--output", "json"]

    def call(self, cli, args=()):
        verb = cli.split("#")[0].split(" ")[-1]
        if verb not in READ_VERBS or cli not in CALLS[self.rule]:
            raise RuntimeError("not an allowed read for %s: %s" % (self.rule, cli))
        key = (cli, tuple(args))
        if key in self.cache:
            return self.cache[key]
        outcome, delay = "ok", 0.5
        try:
            for attempt in range(5):
                if time.monotonic() > self.deadline:
                    outcome = "out-of-time"
                    raise OutOfTime()
                p = subprocess.run(self.command(cli, args), capture_output=True, text=True, timeout=300)
                if p.returncode == 0:
                    out = json.loads(p.stdout) if p.stdout.strip() else {}
                    self.cache[key] = out
                    return out
                m = re.search(r"\(([A-Za-z_]+)\)", p.stderr) or re.search(r'"code"\s*:\s*"([A-Za-z_]+)"', p.stderr)
                code = m.group(1) if m else "CliError"
                code = code if code in KNOWN_CODES else "CliError"   # never copy other text from an error into the bundle (P25)
                if (code in THROTTLED or "429" in p.stderr) and attempt < 4:
                    time.sleep(delay)
                    delay *= 2
                    continue
                if code in DENIED or "Insufficient privileges" in p.stderr or "does not have authorization" in p.stderr:
                    outcome = "refused"
                    raise Refused(cli, code)
                outcome = code
                raise Failed(cli, code)
        finally:
            k = (self.rule, cli, outcome)
            self.log[k] = self.log.get(k, 0) + 1


class Rule:
    def __init__(self, az, subscriptions):
        self.az, self.subscriptions = az, subscriptions
        self.refused, self.failed = set(), set()

    def maybe(self, cli, args=()):
        try:
            return self.az.call(cli, args)
        except Refused:
            self.refused.add(cli)
        except Failed as e:
            self.failed.add("%s (%s)" % (cli, e.code))
        return None

    def row(self, name):
        """The one summary row a Resource Graph query returns, or None if it was refused or failed."""
        out = self.maybe("graph query#" + name)
        if out is None:
            return None
        rows = out.get("data", []) if isinstance(out, dict) else out
        return rows[0] if rows else {}

    def all_rows(self, name):
        """Every row of a query that projects one row per item, following skip tokens; None if refused or failed."""
        rows, token = [], None
        while True:
            out = self.maybe("graph query#" + name, [token] if token else [])
            if out is None:
                return None
            rows += out.get("data", []) if isinstance(out, dict) else out
            token = out.get("skip_token") if isinstance(out, dict) else None
            if not token:
                return rows

    def pick(self, name, *metrics):
        r = self.row(name)
        return {m: (None if r is None else r.get(m, 0)) for m in metrics}


def r_ops01(ctx):
    r = ctx.pick("owner-tags", "resources", "withOwnerTag")
    total, owned = r["resources"], r["withOwnerTag"]
    m = {"resources": total, "withOwnerTag": owned}
    if total and owned is not None:
        m["ownerTagShare"] = owned / total
    return m


def r_ops07(ctx):
    mg = ctx.pick("management-groups", "managementGroups")["managementGroups"]
    m = ctx.pick("subscription-placement", "subscriptions", "subscriptionsAtRoot")
    # The tenant root group is always there when management groups can be read; none seen means none readable.
    m["managementGroups"] = None if not mg else mg - 1
    return m


def r_sec02(ctx):
    m = {}
    ca = ctx.maybe("rest get#conditional-access")
    if ca is not None:
        on = [p for p in ca.get("value", []) if p.get("state") == "enabled"]
        def all_users(p):
            return "All" in (((p.get("conditions") or {}).get("users") or {}).get("includeUsers") or [])
        def grant(p):
            return p.get("grantControls") or {}
        m["enabledPolicies"] = len(on)
        m["mfaForAllUsers"] = any(all_users(p) and ("mfa" in (grant(p).get("builtInControls") or []) or grant(p).get("authenticationStrength")) for p in on)
        m["phishingResistantForAllUsers"] = any(all_users(p) and (grant(p).get("authenticationStrength") or {}).get("id") == PHISHING_RESISTANT for p in on)
    sd = ctx.maybe("rest get#security-defaults")
    if sd is not None:
        m["securityDefaults"] = bool(sd.get("isEnabled"))
    return m


def r_sec05(ctx):
    return {**ctx.pick("nsgs", "nsgsInUse"), **ctx.pick("nsg-open", "openAdminPortsInUse")}


def r_sec07(ctx):
    return {**ctx.pick("storage", "storageAccounts", "storageWithoutHttpsOnly", "storageBelowTls12", "storageWithCustomerKey"),
            **ctx.pick("disks", "disks", "disksWithCustomerKey")}


def r_sec12(ctx):
    return {**ctx.pick("storage", "storageAccounts", "storageAllowingPublicBlobAccess"), **ctx.pick("disks", "disks", "disksOpenToInternet")}


def r_sec08(ctx):
    d = ctx.pick("defender-plans", "subscriptionsWithDefenderForServers")
    return {"subscriptions": None if ctx.subscriptions is None else len(ctx.subscriptions), **d}


def r_sec09(ctx):
    m = ctx.pick("sentinel", "sentinelWorkspaces")
    if ctx.subscriptions is None:
        ctx.refused.add("graph query#subscriptions")
        return m
    n = len(ctx.subscriptions)
    d = ctx.pick("defender-plans", "subscriptionsWithDefender")["subscriptionsWithDefender"]
    m.update({"subscriptions": n, "subscriptionsWithoutDefender": None if d is None else max(0, n - d)})
    without = 0
    for s in ctx.subscriptions:
        out = ctx.maybe("monitor diagnostic-settings subscription list", ["--subscription", s])
        if out is None:   # a subscription not read: the count would be incomplete
            without = None
            break
        settings = out.get("value", []) if isinstance(out, dict) else out
        without += not settings
    m["subscriptionsWithoutLogExport"] = without
    return m


def r_rel02(ctx):
    return ctx.pick("compute-zones", "vms", "vmsWithoutZone", "scaleSets", "scaleSetsSingleZone")


def r_rel03(ctx):
    return {**ctx.pick("backup-vaults", "vaults", "immutableLockedVaults", "softDeleteOff"), **ctx.pick("protected-items", "protectedItems")}


def r_auto03(ctx):
    return ctx.pick("policy-assignments", "policyAssignments")


def r_cost09(ctx):
    return ctx.pick("policy-assignments", "policyAssignments", "costPolicyAssignments")


def per_parent(ctx, query, rest, keep=lambda x: True):
    """Items under each parent a query lists, read one parent at a time; None if any read failed or was refused."""
    parents = ctx.all_rows(query)
    if parents is None:
        return None
    n = 0
    for p in parents:
        out = ctx.maybe("rest get#" + rest, [p.get("id", "")])
        if out is None:
            return None
        n += sum(1 for x in out.get("value", []) if keep(x))
    return n


def r_auto02(ctx):
    return {"federatedCredentials": per_parent(ctx, "managed-identities", "federated-credentials")}


def r_sec01(ctx):
    m = ctx.pick("secure-score", "subscriptionsWithSecureScore", "secureScore")
    if m["subscriptionsWithSecureScore"] == 0:
        m["secureScore"] = None
    elif m["secureScore"] is not None and m["secureScore"] > 1:   # some API versions give a percentage
        m["secureScore"] = m["secureScore"] / 100
    return m


def r_sec03(ctx):
    return ctx.pick("owner-assignments", "ownerAssignmentsAtBroadScope")


def r_sec04(ctx):
    return {**ctx.pick("key-vaults", "keyVaults", "keyVaultsWithPurgeProtection"), **ctx.pick("compute-identity", "compute", "computeWithManagedIdentity")}


def r_air03(ctx):
    m = ctx.pick("ai-resources", "aiResources", "aiResourcesPublic")
    sku = lambda x: str((x.get("sku") or {}).get("name", ""))
    m["deployments"] = per_parent(ctx, "ai-accounts", "deployments")
    if m["deployments"] is not None:
        m["globalDeployments"] = per_parent(ctx, "ai-accounts", "deployments", lambda x: sku(x).startswith("Global"))
        m["dataZoneDeployments"] = per_parent(ctx, "ai-accounts", "deployments", lambda x: sku(x).startswith("DataZone"))
    return m


def r_air06(ctx):
    # The built-in Microsoft.Default policies apply everywhere; only custom ones count.
    return {"customContentFilters": per_parent(ctx, "ai-accounts", "rai-policies", lambda x: not str(x.get("name", "")).startswith("Microsoft."))}


def r_rel11(ctx):
    return {**ctx.pick("backup-vaults", "vaults", "geoRedundantVaults", "crossRegionRestoreVaults"), **ctx.pick("site-recovery", "siteRecoveryItems")}


def r_ops03(ctx):
    return ctx.pick("monitoring", "workspaces", "alertRules", "appInsights")


def r_rel05(ctx):
    return ctx.pick("autoscale", "autoscaleSettings", "enabledAutoscaleSettings", "scaleSets")


def r_auto01(ctx):
    return ctx.pick("changes", "changes", "portalChanges", "userChanges")


def r_rel09(ctx):
    return ctx.pick("chaos", "chaosExperiments")


def r_cost02(ctx):
    if ctx.subscriptions is None:
        ctx.refused.add("graph query#subscriptions")
        return {}
    m = {"subscriptions": len(ctx.subscriptions), "subscriptionsWithBudget": 0, "subscriptionsWithAnomalyAlert": 0}
    for key, metric, keep in (("budgets", "subscriptionsWithBudget", lambda x: True),
                              ("anomaly-alerts", "subscriptionsWithAnomalyAlert", lambda x: x.get("kind") == "InsightAlert")):
        for sub in ctx.subscriptions:
            out = ctx.maybe("rest get#" + key, [sub])
            if out is None:   # one subscription not read: the count would be incomplete
                m[metric] = None
                break
            m[metric] += any(keep(x) for x in out.get("value", []))
    if m["subscriptionsWithBudget"] is None and m["subscriptionsWithAnomalyAlert"] is None:
        return {}   # nothing billing-related could be read: the grant was refused, not a gap
    return m


RULES = [("AZ-OPS-01", r_ops01), ("AZ-OPS-07", r_ops07), ("AZ-SEC-01", r_sec01), ("AZ-SEC-02", r_sec02), ("AZ-SEC-03", r_sec03),
         ("AZ-SEC-04", r_sec04), ("AZ-SEC-05", r_sec05), ("AZ-SEC-07", r_sec07), ("AZ-SEC-08", r_sec08), ("AZ-SEC-09", r_sec09),
         ("AZ-SEC-12", r_sec12), ("AZ-REL-02", r_rel02), ("AZ-REL-03", r_rel03), ("AZ-COST-09", r_cost09), ("AZ-AUTO-02", r_auto02),
         ("AZ-AUTO-03", r_auto03), ("AZ-AIR-03", r_air03), ("AZ-AIR-06", r_air06),
         ("AZ-OPS-03", r_ops03), ("AZ-REL-05", r_rel05), ("AZ-AUTO-01", r_auto01), ("AZ-REL-09", r_rel09), ("AZ-REL-11", r_rel11), ("AZ-COST-02", r_cost02)]


def now():
    fixed = os.environ.get("WAIQ_NOW")
    return datetime.datetime.strptime(fixed, "%Y-%m-%dT%H:%M:%SZ") if fixed else datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None, microsecond=0)


def clean(m):
    """Aggregates only: yes/no values and numbers, rounded; whole numbers written as integers so the digest is stable."""
    out = {}
    for k, v in m.items():
        if isinstance(v, bool):
            out[k] = v
        elif isinstance(v, (int, float)):
            v = round(float(v), 4)
            out[k] = int(v) if v == int(v) else v
    return out


def canonical(o):
    return json.dumps(o, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def run_rule(az, ctx, rid, fn):
    az.rule = rid
    try:
        m = clean(fn(ctx))
    except Refused as e:
        return {"rule": rid, "status": "not-permitted", "reason": ("Read refused: %s (%s)" % (e.cli, e.code))[:300]}
    except OutOfTime:
        return {"rule": rid, "status": "error", "reason": "The time budget ran out before this check finished"}
    except (KeyError, TypeError, AttributeError, ValueError, IndexError) as e:   # an unexpected reply shape
        return {"rule": rid, "status": "error", "reason": ("Unexpected reply (%s)" % type(e).__name__)[:300]}
    except Failed as e:
        return {"rule": rid, "status": "error", "reason": ("%s failed (%s)" % (e.cli, e.code))[:300]}
    if not m:
        if ctx.refused:
            return {"rule": rid, "status": "not-permitted", "reason": ("Read refused: " + ", ".join(sorted(ctx.refused)))[:300]}
        return {"rule": rid, "status": "error", "reason": ("Nothing could be read: " + ", ".join(sorted(ctx.failed)))[:300]}
    sig = {"rule": rid, "status": "partial" if (ctx.refused or ctx.failed) else "collected", "metrics": m}
    notes = (["refused: " + ", ".join(sorted(ctx.refused))] if ctx.refused else []) + \
            (["unavailable: " + ", ".join(sorted(ctx.failed))] if ctx.failed else [])
    if notes:
        sig["reason"] = ("Some reads were " + "; ".join(notes))[:300]
    return sig


def scope_hash(scope_id, key):
    """A keyed hash of the scope id (practice review D5). With the consultant's engagement key the same scope gives the
    same hash in every file of the engagement; without one, a random key is used and discarded, so the hash links to
    nothing. Either way the id cannot be recovered by hashing candidate ids."""
    k = key.encode("utf-8") if key else secrets.token_bytes(32)
    return hmac.new(k, scope_id.encode("utf-8"), hashlib.sha256).hexdigest()[:16]


def grant(states):
    """How much of a grant worked: not requested (no checks run), denied, partial or granted."""
    if not states:
        return "not-requested"
    if all(s == "not-permitted" for s in states):
        return "denied"
    return "partial" if any(s in ("not-permitted", "partial") for s in states) else "granted"


def main(argv=None):
    ap = argparse.ArgumentParser(description="Read-only Azure collector for LTM Well-Architected IQ.")
    ap.add_argument("--out", default="waiq-azure.json", help="where to write the bundle (default waiq-azure.json)")
    ap.add_argument("--owner-tags", default=DEFAULT_OWNER_TAGS, help="tag keys that name an accountable owner, case-insensitive")
    ap.add_argument("--time-budget", type=int, default=1200, help="seconds before the collector stops reading (default 1200)")
    ap.add_argument("--billing", action="store_true", help="also run the billing checks; needs the optional billing grant (E9)")
    ap.add_argument("--engagement-key", help="the key the LTM consultant gave you; it links this file to the review without revealing the scope id")
    ap.add_argument("--dry-run", action="store_true", help="list every call and query it would make, then stop without calling Azure")
    ap.add_argument("--list-calls", action="store_true", help=argparse.SUPPRESS)
    # LTM's live connector (W6b) runs this same script and labels its bundle; the scan job then signs it. A bundle labelled
    # this way without LTM's signature is refused by the server, so the option gives a client nothing.
    ap.add_argument("--connector", action="store_true", help=argparse.SUPPRESS)
    a = ap.parse_args(argv)
    # Tag keys go into a query, so only plain characters are kept.
    tags = [t for t in (re.sub(r"[^a-z0-9_.-]", "", t.strip().lower()) for t in a.owner_tags.split(",")) if t]
    queries = kql(tags)
    if a.list_calls:
        print(json.dumps(CALLS, indent=2))
        return 0
    if a.dry_run:
        print("Read-only calls this collector makes:")
        for rid in ["setup"] + [r for r, _ in RULES]:
            for cli in CALLS[rid]:
                name = cli.split("#")[1] if "#" in cli else None
                detail = queries[name] if cli.startswith("graph query#") else REST[name] if cli.startswith("rest get#") else ""
                print("  %-11s az %s%s" % (rid, cli.split("#")[0], ("\n      " + detail) if detail else ""))
        return 0

    az = Az(a.time_budget, queries)
    try:
        tenant = az.call("account show")["tenantId"]
        az.tenant = tenant
        out = az.call("graph query#locations")
        rows = out.get("data", []) if isinstance(out, dict) else out
        locations = int(rows[0].get("locations", 0)) if rows else 0
    except (Refused, Failed) as e:
        sys.stderr.write("Cannot start: %s was refused or failed (%s). Check that the Azure CLI is signed in.\n" % (e.cli, e.code))
        return 2
    az.rule = "AZ-SEC-09"   # the subscription list is read once, under a rule that declares it
    try:
        subscriptions, token = [], None
        while True:   # more than 1,000 subscriptions are read page by page (P22)
            subs = az.call("graph query#subscriptions", [token] if token else [])
            subscriptions += [r["subscriptionId"] for r in (subs.get("data", []) if isinstance(subs, dict) else subs)]
            token = subs.get("skip_token") if isinstance(subs, dict) else None
            if not token:
                break
    except (Refused, Failed):
        subscriptions = None   # not readable: subscription counts are left out rather than reported as zero
    signals = []
    for rid, fn in RULES:
        if not a.billing and rid in BILLING:
            continue
        signals.append(run_rule(az, Rule(az, subscriptions), rid, fn))
        sys.stderr.write("  %-11s %s\n" % (rid, signals[-1]["status"]))
    states = [s["status"] for s in signals]
    base = grant([s["status"] for s in signals if s["rule"] not in BILLING])
    billing = grant([s["status"] for s in signals if s["rule"] in BILLING])
    bundle = {
        "format": "waiq-bundle", "formatVersion": FORMAT_VERSION, "collector": COLLECTOR,
        "collectedAt": now().strftime("%Y-%m-%dT%H:%M:%SZ"), "collectedBy": "connector" if a.connector else "client", "cloud": "azure",
        "scope": {"kind": "tenant", "hash": scope_hash(tenant, a.engagement_key), "regions": locations},
        "permissions": {"base": base, "billing": billing},
        "signals": signals,
    }
    bundle["digest"] = hashlib.sha256(canonical(bundle).encode("utf-8")).hexdigest()
    bundle["log"] = [{"rule": r, "call": c, "outcome": o, "count": n} for (r, c, o), n in sorted(az.log.items())]
    with open(a.out, "w") as f:
        json.dump(bundle, f, indent=2)
        f.write("\n")
    sys.stderr.write("Wrote %s: %d checks, %d collected, %d partial, %d not permitted. Read it before sending it.\n" % (
        a.out, len(signals), states.count("collected"), states.count("partial"), states.count("not-permitted")))
    return 0


if __name__ == "__main__":
    sys.exit(main())
