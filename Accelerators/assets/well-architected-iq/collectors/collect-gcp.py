#!/usr/bin/env python3
"""LTM Well-Architected IQ collector for Google Cloud (read-only).

Run it in Cloud Shell, or anywhere gcloud is signed in with access to the organisation or projects to review:

    python3 collect-gcp.py --out waiq-gcp.json
    python3 collect-gcp.py --dry-run           # list every call it would make, and make none

What it does
  * Reads only: gcloud list, describe, search and get-iam-policy commands. It never changes anything. The roles it
    needs are in gcp-read-access.json beside this file.
  * Writes counts, shares and yes/no facts only. No project ids, resource names, members, label values or data
    leave the cloud. The organisation id (or, without one, the project list) is hashed.
  * A read that is refused is recorded as "not permitted". That is never treated as a weak control.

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

COLLECTOR = {"name": "waiq-collect-gcp", "version": "0.4.0", "rulesVersion": "0.5.0"}
FORMAT_VERSION = 1
READ_VERBS = ("list", "describe", "search-all-resources", "search-all-iam-policies", "get-iam-policy")
DENIED = ("PERMISSION_DENIED", "does not have permission", "403", "UNAUTHENTICATED", "SERVICE_DISABLED")
NOT_ENABLED = ("has not been used in project", "is disabled", "SERVICE_DISABLED")
THROTTLED = ("RESOURCE_EXHAUSTED", "429", "Quota exceeded", "rateLimitExceeded")
# Ownership tags: the Cloud Adoption Framework's businessunit and opsteam, and common owner keys. Cost-centre keys are
# accounting tags, not owners, and are left out (practice review P1).
DEFAULT_OWNER_TAGS = "owner,team,ownerteam,application-owner,businessunit,opsteam"
# Workload resource types that take labels. Types that cannot carry labels are left out of the owner-label share,
# so they cannot pull it down. https://cloud.google.com/resource-manager/docs/labels-overview
LABELLED_TYPES = {"compute.googleapis.com/Instance", "compute.googleapis.com/Disk", "compute.googleapis.com/Image", "compute.googleapis.com/Snapshot",
                  "compute.googleapis.com/ForwardingRule", "storage.googleapis.com/Bucket", "sqladmin.googleapis.com/Instance",
                  "container.googleapis.com/Cluster", "bigquery.googleapis.com/Dataset", "bigquery.googleapis.com/Table", "run.googleapis.com/Service",
                  "cloudfunctions.googleapis.com/CloudFunction", "pubsub.googleapis.com/Topic", "pubsub.googleapis.com/Subscription",
                  "spanner.googleapis.com/Instance", "redis.googleapis.com/Instance", "dataproc.googleapis.com/Cluster", "secretmanager.googleapis.com/Secret",
                  "aiplatform.googleapis.com/Endpoint", "aiplatform.googleapis.com/Model"}
AI_TYPES = {"aiplatform.googleapis.com/Endpoint", "aiplatform.googleapis.com/Model", "aiplatform.googleapis.com/IndexEndpoint",
            "aiplatform.googleapis.com/NotebookRuntime", "notebooks.googleapis.com/Instance"}

# Every call each rule may make. It must match collector-rules.json; the LTM test suite checks it.
CALLS = {
    "setup": ["organizations list", "projects list"],
    "GCP-OPS-01": ["asset search-all-resources"],
    "GCP-OPS-07": ["organizations list", "resource-manager folders list", "projects list"],
    "GCP-SEC-03": ["asset search-all-iam-policies"],
    "GCP-SEC-04": ["projects list", "secrets list", "iam service-accounts list", "iam service-accounts keys list"],
    "GCP-SEC-05": ["projects list", "compute firewall-rules list", "compute instances list"],
    "GCP-SEC-07": ["projects list", "storage buckets list", "compute disks list", "compute ssl-policies list"],
    "GCP-SEC-09": ["projects list", "projects get-iam-policy"],
    "GCP-SEC-12": ["projects list", "storage buckets list", "asset search-all-iam-policies", "resource-manager org-policies describe"],
    "GCP-REL-11": ["projects list", "sql instances list", "asset search-all-resources"],
    "GCP-REL-02": ["projects list", "compute instance-groups managed list", "sql instances list"],
    "GCP-REL-03": ["projects list", "sql instances list"],
    "GCP-COST-09": ["resource-manager folders list", "projects list", "resource-manager org-policies list"],
    "GCP-AUTO-03": ["resource-manager folders list", "projects list", "resource-manager org-policies list"],
    "GCP-AUTO-02": ["projects list", "iam workload-identity-pools list", "iam service-accounts list", "iam service-accounts keys list"],
    "GCP-AIR-03": ["asset search-all-resources"],
    "GCP-OPS-03": ["asset search-all-resources", "projects list", "logging sinks list"],
    "GCP-REL-05": ["projects list", "compute instance-groups managed list"],
    # Billing grant (E9): Billing Account Viewer on the billing accounts the projects use.
    "GCP-COST-02": ["projects list", "billing projects describe", "billing budgets list"],
}
BILLING = ["GCP-COST-02"]


class Refused(Exception):
    def __init__(self, cli, code):
        super().__init__(cli)
        self.cli, self.code = cli, code


class Failed(Exception):
    def __init__(self, cli, code):
        super().__init__(cli)
        self.cli, self.code = cli, code


class NotEnabled(Failed):
    pass


class OutOfTime(Exception):
    pass


class GCloud:
    """Runs read-only gcloud calls, with retries on throttling, a time budget, a cache and an aggregate log."""

    def __init__(self, budget_seconds):
        self.deadline = time.monotonic() + budget_seconds
        self.cache = {}
        self.log = {}
        self.rule = "setup"

    def call(self, cli, args=()):
        if cli.split(" ")[-1] not in READ_VERBS or cli not in CALLS[self.rule]:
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
                p = subprocess.run(["gcloud"] + cli.split(" ") + list(args) + ["--format=json", "--quiet"],
                                   capture_output=True, text=True, timeout=300)
                if p.returncode == 0:
                    out = json.loads(p.stdout) if p.stdout.strip() else []
                    self.cache[key] = out
                    return out
                err = p.stderr
                if any(t in err for t in THROTTLED) and attempt < 4:
                    time.sleep(delay)
                    delay *= 2
                    continue
                if any(t in err for t in NOT_ENABLED):
                    outcome = "not-enabled"
                    raise NotEnabled(cli, "API not enabled")
                if any(t in err for t in DENIED):
                    outcome = "refused"
                    raise Refused(cli, "PERMISSION_DENIED")
                m = re.search(r"\b([A-Z][A-Z_]{3,})\b", err)
                outcome = m.group(1) if m else "CliError"
                raise Failed(cli, outcome)
        finally:
            k = (self.rule, cli, outcome)
            self.log[k] = self.log.get(k, 0) + 1


class Rule:
    def __init__(self, g, org, projects, owner_tags, org_hidden=False):
        self.g, self.org, self.projects, self.owner_tags = g, org, projects, owner_tags
        self.org_hidden = org_hidden   # projects sit under an organisation this identity cannot list
        self.refused, self.failed = set(), set()

    def maybe(self, cli, args=(), off_means_none=True):
        try:
            return self.g.call(cli, args)
        except NotEnabled:
            if off_means_none:
                return []   # the service is not in use in that project: nothing to count
            # An API off in the caller's project says nothing about the estate (practice review P18, C14)
            self.failed.add("%s (SERVICE_DISABLED)" % cli)
        except Refused:
            self.refused.add(cli)
        except Failed as e:
            self.failed.add("%s (%s)" % (cli, e.code))
        return None

    def each_project(self, cli, extra=()):
        """Concatenated results over every project, or None if any project was refused (a partial count would mislead)."""
        if self.projects is None:
            self.refused.add("projects list")
            return None
        out = []
        for p in self.projects:
            r = self.maybe(cli, ["--project=" + p] + list(extra))
            if r is None:
                if cli in self.refused:
                    return None
                continue
            out.extend(r)
        return out

    def scopes(self):
        return ["organizations/" + self.org] if self.org else ["projects/" + p for p in (self.projects or [])]

    def each_scope(self, cli, extra=()):
        if not self.org and self.projects is None:
            self.refused.add("projects list")
            return None
        out = []
        for s in self.scopes():
            r = self.maybe(cli, ["--scope=" + s] + list(extra), off_means_none=False)
            if r is None:
                return None
            out.extend(r)
        return out

    def assets(self):
        return self.each_scope("asset search-all-resources", ["--read-mask=assetType,labels"])

    def user_keys(self):
        accounts = self.each_project("iam service-accounts list")
        if accounts is None:
            return None, None
        keys = 0
        for a in accounts:
            r = self.maybe("iam service-accounts keys list", ["--iam-account=" + a.get("email", ""), "--managed-by=user"])
            if r is None:
                return len(accounts), None
            keys += len(r)
        return len(accounts), keys


def n_of(items, pred):
    return None if items is None else sum(1 for x in items if pred(x))


def r_ops01(ctx):
    a = ctx.assets()
    if a is None:
        return {}
    a = [x for x in a if x.get("assetType") in LABELLED_TYPES]
    owned = n_of(a, lambda x: any(k.lower() in ctx.owner_tags and v for k, v in (x.get("labels") or {}).items()))
    m = {"resources": len(a), "withOwnerLabel": owned}
    if a:
        m["ownerLabelShare"] = owned / len(a)
    return m


def r_ops07(ctx):
    # inOrganization is left unread when projects have an organisation or folder parent that this identity cannot see (P5)
    m = {"inOrganization": True if ctx.org else (None if ctx.org_hidden else False),
         "projects": None if ctx.projects is None else len(ctx.projects)}
    if ctx.org:
        f = ctx.maybe("resource-manager folders list", ["--organization=" + ctx.org])
        m["folders"] = None if f is None else len(f)
        p = ctx.maybe("projects list", ["--filter=parent.type:organization parent.id:%s lifecycleState:ACTIVE" % ctx.org])
        m["projectsAtRoot"] = None if p is None else len(p)
    return m


def r_sec03(ctx):
    pol = ctx.each_scope("asset search-all-iam-policies", ["--query=policy:roles/owner"])
    if pol is None:
        return {}
    owner = [b for x in pol for b in ((x.get("policy") or {}).get("bindings") or []) if b.get("role") == "roles/owner"]
    return {"ownerBindings": len({x.get("resource") for x in pol if any(b.get("role") == "roles/owner" for b in ((x.get("policy") or {}).get("bindings") or []))}),
            "ownerUserBindings": sum(1 for b in owner if any(m.startswith("user:") for m in b.get("members", [])))}


def r_sec04(ctx):
    s = ctx.each_project("secrets list")
    accounts, keys = ctx.user_keys()
    return {"secrets": None if s is None else len(s), "secretsWithRotation": n_of(s, lambda x: bool(x.get("rotation"))),
            "serviceAccounts": accounts, "userManagedKeys": keys}


def opens_admin(rule):
    srcs = rule.get("sourceRanges") or []
    if rule.get("disabled") or rule.get("direction", "INGRESS") != "INGRESS" or not ("0.0.0.0/0" in srcs or "::/0" in srcs):
        return False
    for a in rule.get("allowed") or []:
        if str(a.get("IPProtocol")) not in ("tcp", "6", "all"):
            continue
        ports = a.get("ports")
        if not ports:
            return True
        for p in ports:
            lo, _, hi = str(p).partition("-")
            lo, hi = int(lo), int(hi or lo)
            if lo <= 22 <= hi or lo <= 3389 <= hi:
                return True
    return False


def r_sec05(ctx):
    rules = ctx.each_project("compute firewall-rules list")
    if rules is None:
        return {}
    live = [r for r in rules if not r.get("disabled") and r.get("direction", "INGRESS") == "INGRESS"]
    m = {"firewallRules": len(live), "openAdminRules": n_of(live, opens_admin)}
    # Rules that apply to a running instance: no target, or a target tag or service account a running instance carries (P12)
    vms = ctx.each_project("compute instances list", ["--filter=status:RUNNING"])
    if vms is not None:
        tags = {t for v in vms for t in ((v.get("tags") or {}).get("items") or [])}
        sas = {a.get("email") for v in vms for a in (v.get("serviceAccounts") or [])}
        def applies(r):
            tt, ts = r.get("targetTags") or [], r.get("targetServiceAccounts") or []
            return bool(vms) and ((not tt and not ts) or bool(tags & set(tt)) or bool(sas & set(ts)))
        m["openAdminRulesInUse"] = n_of(live, lambda r: opens_admin(r) and applies(r))
    return m


def r_sec07(ctx):
    b = ctx.each_project("storage buckets list")
    d = ctx.each_project("compute disks list")
    ssl = ctx.each_project("compute ssl-policies list")
    return {"buckets": None if b is None else len(b), "bucketsWithCmek": n_of(b, lambda x: bool(x.get("default_kms_key"))),
            "disks": None if d is None else len(d), "disksWithCmek": n_of(d, lambda x: bool((x.get("diskEncryptionKey") or {}).get("kmsKeyName"))),
            "sslPolicies": None if ssl is None else len(ssl), "sslPoliciesBelowTls12": n_of(ssl, lambda x: x.get("minTlsVersion") in ("TLS_1_0", "TLS_1_1"))}


def r_sec09(ctx):
    if ctx.projects is None:
        ctx.refused.add("projects list")
        return {}
    on = 0
    for p in ctx.projects:
        pol = ctx.maybe("projects get-iam-policy", [p])
        if pol is None:
            return {}
        for c in pol.get("auditConfigs") or []:
            kinds = {x.get("logType") for x in c.get("auditLogConfigs") or []}
            if c.get("service") == "allServices" and {"DATA_READ", "DATA_WRITE"} <= kinds:
                on += 1
                break
    return {"projects": len(ctx.projects), "projectsWithDataAccessLogs": on}


def enforced(p):
    rules = (p.get("spec") or {}).get("rules") or []
    return bool((p.get("booleanPolicy") or {}).get("enforced")) or any(r.get("enforce") in (True, "TRUE", "true") for r in rules)


def r_sec12(ctx):
    """Prevention is read as the effective policy of each project, so a constraint set on a folder or project counts (P3)."""
    m = {}
    covered = set()
    if ctx.projects is not None:
        for pr in ctx.projects:
            p = ctx.maybe("resource-manager org-policies describe", ["constraints/storage.publicAccessPrevention", "--project=" + pr, "--effective"])
            if p is None:
                covered = None
                break
            if enforced(p):
                covered.add(pr)
    if covered is not None and ctx.projects is not None:
        m["projectsWithoutPreventionPolicy"] = len(ctx.projects) - len(covered)
    b = []
    for pr in ctx.projects or []:
        r = ctx.maybe("storage buckets list", ["--project=" + pr])
        if r is None:
            b = None
            break
        b += [dict(x, _project=pr) for x in r]
    if ctx.projects is None:
        b = None
    protected = lambda x: x.get("public_access_prevention") == "enforced" or (covered is not None and x["_project"] in covered)
    m["buckets"] = None if b is None else len(b)
    m["bucketsPreventionNotEnforced"] = n_of(b, lambda x: not protected(x)) if covered is not None else None
    pub = ctx.each_scope("asset search-all-iam-policies", ["--query=policy:(allUsers OR allAuthenticatedUsers)", "--asset-types=storage.googleapis.com/Bucket"])
    if pub is not None and b is not None:
        # A grant to allUsers on a bucket whose prevention is enforced grants nothing (P11)
        guarded = {"//storage.googleapis.com/" + x.get("name", "") for x in b if protected(x)}
        m["publicBuckets"] = len({x.get("resource") for x in pub} - guarded)
    return m


def primaries(s):
    # Read replicas cannot fail over and cannot hold backups; only primaries count (P24)
    return None if s is None else [x for x in s if x.get("instanceType", "CLOUD_SQL_INSTANCE") == "CLOUD_SQL_INSTANCE"]


def single_zone(g):
    zones = ((g.get("distributionPolicy") or {}).get("zones")) or []
    return ("zone" in g and "region" not in g) or ("region" in g and 0 < len(zones) < 2)


def r_rel02(ctx):
    g = ctx.each_project("compute instance-groups managed list")
    s = primaries(ctx.each_project("sql instances list"))
    return {"managedGroups": None if g is None else len(g), "zonalManagedGroups": n_of(g, single_zone),
            "sqlInstances": None if s is None else len(s),
            "zonalSqlInstances": n_of(s, lambda x: (x.get("settings") or {}).get("availabilityType") != "REGIONAL")}


def r_rel03(ctx):
    s = primaries(ctx.each_project("sql instances list"))
    def bc(x):
        return (x.get("settings") or {}).get("backupConfiguration") or {}
    return {"sqlInstances": None if s is None else len(s), "sqlWithoutBackups": n_of(s, lambda x: not bc(x).get("enabled")),
            "sqlWithoutPitr": n_of(s, lambda x: not (bc(x).get("pointInTimeRecoveryEnabled") or bc(x).get("binaryLogEnabled")))}


def org_policies(ctx):
    """Policies set on the organisation, its folders and its projects, since all are inherited downwards (P3)."""
    if not ctx.org:
        return None if ctx.org_hidden else "no-org"
    out = ctx.maybe("resource-manager org-policies list", ["--organization=" + ctx.org])
    folders = ctx.maybe("resource-manager folders list", ["--organization=" + ctx.org])
    if out is None or folders is None or ctx.projects is None:
        return None
    for f in folders:
        r = ctx.maybe("resource-manager org-policies list", ["--folder=" + str(f.get("name", "")).split("/")[-1]])
        if r is None:
            return None
        out = out + r
    for pr in ctx.projects:
        r = ctx.maybe("resource-manager org-policies list", ["--project=" + pr])
        if r is None:
            return None
        out = out + r
    return out


def r_cost09(ctx):
    p = org_policies(ctx)
    if p in ("no-org", None):
        return p
    return {"orgPolicies": len(p), "resourceLocationsPolicy": any(str(x.get("constraint", x.get("name", ""))).endswith("gcp.resourceLocations") for x in p)}


def r_auto03(ctx):
    p = org_policies(ctx)
    return p if p in ("no-org", None) else {"orgPolicies": len(p)}


def r_auto02(ctx):
    pools = ctx.each_project("iam workload-identity-pools list", ["--location=global"])
    _, keys = ctx.user_keys()
    return {"workloadIdentityPools": None if pools is None else len(pools), "userManagedKeys": keys}


def r_air03(ctx):
    a = ctx.assets()
    return {} if a is None else {"aiResources": n_of(a, lambda x: x.get("assetType") in AI_TYPES)}


def r_ops03(ctx):
    a = ctx.assets()
    sinks = ctx.each_project("logging sinks list")
    return {"alertPolicies": n_of(a, lambda x: x.get("assetType") == "monitoring.googleapis.com/AlertPolicy"),
            "logSinks": n_of(sinks, lambda x: x.get("name") not in ("_Default", "_Required"))}


def r_rel05(ctx):
    g = ctx.each_project("compute instance-groups managed list")
    return {} if g is None else {"managedGroups": len(g), "autoscalers": n_of(g, lambda x: bool((x.get("status") or {}).get("autoscaler")))}


def r_rel11(ctx):
    # Primaries with a read replica in another region, from the list REL-02 already reads; names stay in memory
    s = ctx.each_project("sql instances list")
    if s is None:
        return {}
    region = {x.get("name"): x.get("region") for x in s}
    cross = {x.get("masterInstanceName") for x in s
             if x.get("instanceType") == "READ_REPLICA_INSTANCE" and region.get(x.get("masterInstanceName")) not in (None, x.get("region"))}
    m = {"sqlPrimaries": len(primaries(s)), "primariesWithCrossRegionReplica": len(cross)}
    a = ctx.assets()   # Backup and DR and snapshot schedules, from the inventory OPS-01 already reads
    if a is not None:
        t = lambda name: n_of(a, lambda x: x.get("assetType") == name)
        m.update({"backupVaults": t("backupdr.googleapis.com/BackupVault"), "backupPlans": t("backupdr.googleapis.com/BackupPlan"),
                  "backupPlanAssociations": t("backupdr.googleapis.com/BackupPlanAssociation"),
                  "snapshotSchedules": t("compute.googleapis.com/ResourcePolicy")})
    return m


def r_cost02(ctx):
    if ctx.projects is None:
        ctx.refused.add("projects list")
        return {}
    accounts = set()
    for p in ctx.projects:
        b = ctx.maybe("billing projects describe", [p], off_means_none=False)
        if not isinstance(b, dict):   # refused, failed, or the Cloud Billing API is off in the caller's project (P18)
            return {}
        if b.get("billingEnabled") and b.get("billingAccountName"):
            accounts.add(b["billingAccountName"].split("/")[-1])
    m = {"billingAccounts": len(accounts), "billingAccountsWithBudget": 0, "budgets": 0}
    for acct in sorted(accounts):
        budgets = ctx.maybe("billing budgets list", ["--billing-account=" + acct])
        if budgets is None:
            return {"billingAccounts": len(accounts)}
        m["budgets"] += len(budgets)
        m["billingAccountsWithBudget"] += bool(budgets)
    return m


RULES = [("GCP-OPS-01", r_ops01), ("GCP-OPS-07", r_ops07), ("GCP-SEC-03", r_sec03), ("GCP-SEC-04", r_sec04), ("GCP-SEC-05", r_sec05),
         ("GCP-SEC-07", r_sec07), ("GCP-SEC-09", r_sec09), ("GCP-SEC-12", r_sec12), ("GCP-REL-02", r_rel02), ("GCP-REL-03", r_rel03),
         ("GCP-COST-09", r_cost09), ("GCP-AUTO-03", r_auto03), ("GCP-AUTO-02", r_auto02), ("GCP-AIR-03", r_air03),
         ("GCP-OPS-03", r_ops03), ("GCP-REL-05", r_rel05), ("GCP-REL-11", r_rel11), ("GCP-COST-02", r_cost02)]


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


def run_rule(g, ctx, rid, fn):
    g.rule = rid
    try:
        raw = fn(ctx)
    except OutOfTime:
        return {"rule": rid, "status": "error", "reason": "The time budget ran out before this check finished"}
    except (KeyError, TypeError, AttributeError, ValueError, IndexError) as e:   # an unexpected reply shape
        return {"rule": rid, "status": "error", "reason": ("Unexpected reply (%s)" % type(e).__name__)[:300]}
    if raw == "no-org":
        return {"rule": rid, "status": "not-enabled", "reason": "The projects are not in a Google Cloud organisation, so there are no organisation policies"}
    m = clean(raw or {})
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
    ap = argparse.ArgumentParser(description="Read-only Google Cloud collector for LTM Well-Architected IQ.")
    ap.add_argument("--out", default="waiq-gcp.json", help="where to write the bundle (default waiq-gcp.json)")
    ap.add_argument("--organization", help="organisation id, when the identity can see more than one")
    ap.add_argument("--owner-tags", default=DEFAULT_OWNER_TAGS, help="label keys that name an accountable owner, case-insensitive")
    ap.add_argument("--time-budget", type=int, default=1800, help="seconds before the collector stops reading (default 1800)")
    ap.add_argument("--billing", action="store_true", help="also run the billing checks; needs the optional billing grant (E9)")
    ap.add_argument("--engagement-key", help="the key the LTM consultant gave you; it links this file to the review without revealing the scope id")
    ap.add_argument("--dry-run", action="store_true", help="list every call it would make, then stop without calling Google Cloud")
    ap.add_argument("--list-calls", action="store_true", help=argparse.SUPPRESS)
    # LTM's live connector (W6b) runs this same script and labels its bundle; the scan job then signs it. A bundle labelled
    # this way without LTM's signature is refused by the server, so the option gives a client nothing.
    ap.add_argument("--connector", action="store_true", help=argparse.SUPPRESS)
    a = ap.parse_args(argv)
    if a.list_calls:
        print(json.dumps(CALLS, indent=2))
        return 0
    if a.dry_run:
        print("Read-only calls this collector makes (per project where it says so):")
        for rid in ["setup"] + [r for r, _ in RULES]:
            for cli in CALLS[rid]:
                print("  %-12s gcloud %s" % (rid, cli))
        return 0

    g = GCloud(a.time_budget)
    try:
        orgs = g.call("organizations list")
    except (Refused, Failed):
        orgs = []
    org = a.organization or (orgs[0].get("name", "").split("/")[-1] if len(orgs) == 1 else None)
    if not a.organization and len(orgs) > 1:
        sys.stderr.write("More than one organisation is visible; pass --organization.\n")
        return 2
    try:
        listed = g.call("projects list", ["--filter=lifecycleState:ACTIVE"])
        projects = [p["projectId"] for p in listed]
        org_hidden = not org and any((p.get("parent") or {}).get("type") in ("organization", "folder") for p in listed)
    except Refused:
        projects, org_hidden = None, False
    except Failed as e:
        sys.stderr.write("Cannot start: projects list failed (%s). Check that gcloud is signed in.\n" % e.code)
        return 2
    if not org and not projects:
        sys.stderr.write("Cannot start: no organisation or project is visible to this identity.\n")
        return 2
    owner_tags = {t.strip().lower() for t in a.owner_tags.split(",") if t.strip()}
    signals = []
    for rid, fn in RULES:
        if not a.billing and rid in BILLING:
            continue
        signals.append(run_rule(g, Rule(g, org, projects, owner_tags, org_hidden), rid, fn))
        sys.stderr.write("  %-12s %s\n" % (rid, signals[-1]["status"]))
    states = [s["status"] for s in signals]
    base = grant([s["status"] for s in signals if s["rule"] not in BILLING])
    billing = grant([s["status"] for s in signals if s["rule"] in BILLING])
    scope_id = "organizations/" + org if org else ",".join(sorted(projects))
    bundle = {
        "format": "waiq-bundle", "formatVersion": FORMAT_VERSION, "collector": COLLECTOR,
        "collectedAt": now().strftime("%Y-%m-%dT%H:%M:%SZ"), "collectedBy": "connector" if a.connector else "client", "cloud": "gcp",
        "scope": {"kind": "organization" if org else "project", "hash": scope_hash(scope_id, a.engagement_key), "regions": 0},
        "permissions": {"base": base, "billing": billing},
        "signals": signals,
    }
    bundle["digest"] = hashlib.sha256(canonical(bundle).encode("utf-8")).hexdigest()
    bundle["log"] = [{"rule": r, "call": c, "outcome": o, "count": n} for (r, c, o), n in sorted(g.log.items())]
    with open(a.out, "w") as f:
        json.dump(bundle, f, indent=2)
        f.write("\n")
    sys.stderr.write("Wrote %s: %d checks, %d collected, %d partial, %d not permitted. Read it before sending it.\n" % (
        a.out, len(signals), states.count("collected"), states.count("partial"), states.count("not-permitted")))
    return 0


if __name__ == "__main__":
    sys.exit(main())
