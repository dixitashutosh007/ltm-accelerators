#!/usr/bin/env python3
"""LTM Well-Architected IQ collector for Oracle Cloud Infrastructure (read-only).

Run it in OCI Cloud Shell, or anywhere the OCI CLI is configured for the tenancy to review:

    python3 collect-oci.py --out waiq-oci.json
    python3 collect-oci.py --dry-run           # list every call it would make, and make none

What it does
  * Reads only: OCI CLI list, get and search commands. It never changes anything. The IAM policy statements it
    needs (inspect and read verbs only) are in oci-read-policy.json beside this file.
  * Writes counts, shares and yes/no facts only. No OCIDs, names, tag values or data leave the tenancy. The tenancy
    OCID is hashed.
  * A read that is refused is recorded as "not permitted". That is never treated as a weak control.

Python 3 standard library only; nothing to install. Design: LTM Well-Architected IQ W3-DESIGN.md.
"""
import argparse
import configparser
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

COLLECTOR = {"name": "waiq-collect-oci", "version": "0.3.0", "rulesVersion": "0.5.0"}
FORMAT_VERSION = 1
READ_VERBS = ("list", "get", "structured-search")
DENIED = {"NotAuthorizedOrNotFound", "NotAuthenticated", "NotAuthorized", "Forbidden"}
THROTTLED = {"TooManyRequests"}
# Ownership tags: the Cloud Adoption Framework's businessunit and opsteam, and common owner keys. Cost-centre keys are
# accounting tags, not owners, and are left out (practice review P1).
DEFAULT_OWNER_TAGS = "owner,team,ownerteam,application-owner,businessunit,opsteam"
# Workload types (Search resource-type names, lower case). Ownership and placement are measured on these only: Oracle's
# landing zone puts tags, policies, budgets, events, Cloud Guard and notifications in the root compartment, and identity
# objects are not owned workloads (practice review P6, P25).
WORKLOAD_TYPES = {"instance", "volume", "bootvolume", "vcn", "subnet", "bucket", "autonomousdatabase", "dbsystem", "database",
                  "loadbalancer", "networkloadbalancer", "clusterscluster", "functionsapplication", "functionsfunction",
                  "filesystem", "mysqldbsystem", "instancepool", "containerinstance", "apigateway", "datasciencemodeldeployment"}
GONE = ("TERMINATED", "TERMINATING", "DELETED", "DELETING", "FAILED")
ADMIN = re.compile(r"^\s*allow\s+(group|any-user|dynamic-group)\s*(\S*)\s+to\s+manage\s+all-resources\s+in\s+tenancy", re.I)

# Every call each rule may make. It must match collector-rules.json; the LTM test suite checks it.
CALLS = {
    "setup": ["iam region-subscription list", "iam compartment list"],
    "OCI-OPS-01": ["search resource structured-search"],
    "OCI-OPS-07": ["iam compartment list", "search resource structured-search"],
    "OCI-SEC-01": ["iam compartment list", "cloud-guard security-zone list"],
    "OCI-SEC-02": ["iam user list", "iam user api-key list"],
    "OCI-SEC-03": ["iam policy list"],
    "OCI-SEC-05": ["iam region-subscription list", "iam compartment list", "network security-list list", "network subnet list"],
    "OCI-SEC-07": ["iam region-subscription list", "iam compartment list", "bv volume list", "bv boot-volume list", "os ns get", "os bucket list", "os bucket get"],
    "OCI-SEC-09": ["cloud-guard configuration get", "audit config get"],
    "OCI-SEC-12": ["iam region-subscription list", "iam compartment list", "os ns get", "os bucket list", "os bucket get"],
    "OCI-REL-02": ["iam region-subscription list", "iam compartment list", "compute instance list"],
    "OCI-COST-09": ["iam compartment list", "iam tag-default list", "limits quota list"],
    "OCI-AIR-03": ["iam region-subscription list", "iam compartment list", "generative-ai dedicated-ai-cluster list", "data-science model-deployment list"],
    "OCI-OPS-03": ["iam region-subscription list", "iam compartment list", "logging log-group list", "monitoring alarm list"],
    "OCI-REL-05": ["iam region-subscription list", "iam compartment list", "compute-management instance-pool list", "autoscaling configuration list"],
    "OCI-AUTO-01": ["iam region-subscription list", "iam compartment list", "resource-manager stack list"],
    # Billing grant (E9): read usage-budgets.
    "OCI-COST-02": ["budgets budget list", "budgets alert-rule list"],
}
BILLING = ["OCI-COST-02"]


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


class Oci:
    """Runs read-only OCI CLI calls, with retries on throttling, a time budget, a cache and an aggregate log."""

    def __init__(self, budget_seconds):
        self.deadline = time.monotonic() + budget_seconds
        self.cache = {}
        self.next_page = {}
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
                p = subprocess.run(["oci"] + cli.split(" ") + list(args), capture_output=True, text=True, timeout=300)
                if p.returncode == 0:
                    out = json.loads(p.stdout) if p.stdout.strip() else {}
                    self.next_page[key] = out.get("opc-next-page") if isinstance(out, dict) else None
                    out = out.get("data", out) if isinstance(out, dict) else out
                    if isinstance(out, dict) and isinstance(out.get("items"), list):   # some services wrap lists in items
                        out = out["items"]
                    self.cache[key] = out
                    return out
                m = re.search(r'"code"\s*:\s*"([A-Za-z]+)"', p.stderr)
                code = m.group(1) if m else "CliError"
                if code in THROTTLED and attempt < 4:
                    time.sleep(delay)
                    delay *= 2
                    continue
                if code in DENIED:
                    outcome = "refused"
                    raise Refused(cli, code)
                outcome = code
                raise Failed(cli, code)
        finally:
            k = (self.rule, cli, outcome)
            self.log[k] = self.log.get(k, 0) + 1


class Rule:
    def __init__(self, oci, tenancy, regions, compartments, owner_tags):
        self.oci, self.tenancy, self.regions, self.compartments, self.owner_tags = oci, tenancy, regions, compartments, owner_tags
        self.refused, self.failed = set(), set()

    def maybe(self, cli, args=()):
        try:
            return self.oci.call(cli, args)
        except Refused:
            self.refused.add(cli)
        except Failed as e:
            self.failed.add("%s (%s)" % (cli, e.code))
        return None

    def each_region(self, cli, extra=()):
        """Results over every subscribed region, or None if any region was refused. A region where the service is not
        offered fails with another code and is skipped, with a note."""
        out = []
        for r in self.regions:
            got = self.maybe(cli, ["--region", r] + list(extra))
            if got is None:
                if cli in self.refused:
                    return None
                continue
            out.extend(got)
        return out

    def each_compartment(self, cli, extra=()):
        """Results over every compartment in every subscribed region, or None if any read was refused."""
        out = []
        for c in [self.tenancy] + self.compartments:
            got = self.each_region(cli, ["--compartment-id", c, "--all"] + list(extra))
            if got is None:
                return None
            out.extend(got)
        return out

    def search(self):
        """Workload resources in every region, page by page (Search returns at most 1,000 a call; P16). Terminated and
        deleted resources are left out. If the time budget runs out the rule ends as an error, never with a sample."""
        q = ["--query-text", "query all resources where lifeCycleState != 'TERMINATED' && lifeCycleState != 'DELETED'", "--limit", "1000"]
        out = []
        for r in self.regions:
            page = None
            while True:
                args = ["--region", r] + q + (["--page", page] if page else [])
                got = self.maybe("search resource structured-search", args)
                if got is None:
                    if "search resource structured-search" in self.refused:
                        return None
                    break
                out.extend(got)
                page = self.oci.next_page.get(("search resource structured-search", tuple(args)))
                if not page:
                    break
        return [x for x in out if str(x.get("resource-type", "")).lower() in WORKLOAD_TYPES and x.get("lifecycle-state") not in GONE]

    def in_compartments(self, cli, extra=()):
        """A non-regional list read in the root and every compartment, or None if any read was refused or failed."""
        out = []
        for c in [self.tenancy] + self.compartments:
            got = self.maybe(cli, ["--compartment-id", c, "--all"] + list(extra))
            if got is None:
                return None
            out.extend(got)
        return out

    def buckets(self):
        ns = self.maybe("os ns get")
        if ns is None:
            return None
        listed = []
        for c in [self.tenancy] + self.compartments:
            for r in self.regions:
                got = self.maybe("os bucket list", ["--region", r, "--compartment-id", c, "--namespace", ns, "--all"])
                if got is None:
                    if "os bucket list" in self.refused:
                        return None
                    continue
                listed.extend((r, b.get("name")) for b in got)
        out = []
        for r, name in listed:
            b = self.maybe("os bucket get", ["--region", r, "--namespace", ns, "--bucket-name", name])
            if b is None:
                return None
            out.append(b)
        return out


def n_of(items, pred):
    return None if items is None else sum(1 for x in items if pred(x))


def tag_keys(x):
    keys = set(k.lower() for k, v in (x.get("freeform-tags") or {}).items() if v)
    for ns in (x.get("defined-tags") or {}).values():
        keys |= set(k.lower() for k, v in (ns or {}).items() if v)
    return keys


def r_ops01(ctx):
    s = ctx.search()
    if s is None:
        return {}
    owned = n_of(s, lambda x: bool(tag_keys(x) & ctx.owner_tags))
    m = {"resources": len(s), "withOwnerTag": owned}
    if s:
        m["ownerTagShare"] = owned / len(s)
    return m


def r_ops07(ctx):
    s = ctx.search()
    return {"compartments": len(ctx.compartments),
            "resourcesInRootCompartment": n_of(s, lambda x: x.get("compartment-id") == ctx.tenancy)}


def r_sec01(ctx):
    z = ctx.in_compartments("cloud-guard security-zone list")   # zones usually sit on child compartments (P25)
    return {} if z is None else {"securityZones": len(z)}


def r_sec02(ctx):
    users = ctx.maybe("iam user list", ["--compartment-id", ctx.tenancy, "--all"])
    if users is None:
        return {}
    live = [u for u in users if u.get("lifecycle-state", "ACTIVE") == "ACTIVE"]
    # Only users who sign in to the console with a local password need local MFA: service users (no console password)
    # and federated users (MFA at their identity provider) are left out of the count.
    console = [u for u in live if (u.get("capabilities") or {}).get("can-use-console-password", True) and not u.get("identity-provider-id")]
    m = {"users": len(console), "usersWithoutMfa": n_of(console, lambda u: not u.get("is-mfa-activated"))}
    with_keys = 0
    for u in live:
        k = ctx.maybe("iam user api-key list", ["--user-id", u.get("id", "")])
        if k is None:
            return m
        with_keys += bool([x for x in k if x.get("lifecycle-state", "ACTIVE") == "ACTIVE"])
    m["usersWithApiKeys"] = with_keys
    return m


def r_sec03(ctx):
    pols = ctx.maybe("iam policy list", ["--compartment-id", ctx.tenancy, "--all"])
    if pols is None:
        return {}
    st = [s for p in pols for s in p.get("statements") or []]
    def broad(s):
        m = ADMIN.match(s)
        return bool(m) and not (m.group(1).lower() == "group" and m.group(2).split("/")[-1].strip("'\"").lower() == "administrators")
    return {"policyStatements": len(st), "manageAllStatements": n_of(st, broad)}


def opens_admin(rule):
    if rule.get("source") not in ("0.0.0.0/0", "::/0") or str(rule.get("protocol")) not in ("6", "all"):
        return False
    rng = (rule.get("tcp-options") or {}).get("destination-port-range")
    if not rng:
        return True
    return rng.get("min", 0) <= 22 <= rng.get("max", 65535) or rng.get("min", 0) <= 3389 <= rng.get("max", 65535)


def r_sec05(ctx):
    lists = ctx.each_compartment("network security-list list")
    if lists is None:
        return {}
    opens = lambda x: any(opens_admin(r) for r in x.get("ingress-security-rules") or [])
    m = {"securityLists": len(lists), "openAdminSecurityLists": n_of(lists, opens)}
    subnets = ctx.each_compartment("network subnet list")
    if subnets is not None:
        used = {i for sn in subnets if sn.get("lifecycle-state") not in GONE for i in sn.get("security-list-ids") or []}
        m["openAdminSecurityListsInUse"] = n_of(lists, lambda x: opens(x) and x.get("id") in used)   # P12
    return m


def r_sec07(ctx):
    v = ctx.each_compartment("bv volume list")
    bv = ctx.each_compartment("bv boot-volume list")
    v = None if v is None or bv is None else [x for x in v + bv if x.get("lifecycle-state") not in GONE]   # block and boot volumes (P25)
    b = ctx.buckets()
    return {"volumes": None if v is None else len(v), "volumesWithVaultKey": n_of(v, lambda x: bool(x.get("kms-key-id"))),
            "buckets": None if b is None else len(b), "bucketsWithVaultKey": n_of(b, lambda x: bool(x.get("kms-key-id")))}


def r_sec09(ctx):
    m = {}
    cg = ctx.maybe("cloud-guard configuration get", ["--compartment-id", ctx.tenancy])
    if cg is not None:
        m["cloudGuardEnabled"] = cg.get("status") == "ENABLED"
    a = ctx.maybe("audit config get", ["--compartment-id", ctx.tenancy])
    if a is not None and a.get("retention-period-days") is not None:
        m["auditRetentionDays"] = a["retention-period-days"]
    return m


def r_sec12(ctx):
    b = ctx.buckets()
    return {} if b is None else {"buckets": len(b), "publicBuckets": n_of(b, lambda x: x.get("public-access-type", "NoPublicAccess") != "NoPublicAccess")}


def r_rel02(ctx):
    """Spread per region, kept in memory; only counts leave (P14). Each availability domain name carries its region."""
    i = ctx.each_compartment("compute instance list")
    if i is None:
        return {}
    live = [x for x in i if x.get("lifecycle-state") not in GONE]
    by_region = {}
    for x in live:
        by_region.setdefault(x.get("region") or str(x.get("availability-domain", "")).split(":")[-1].rsplit("-AD-", 1)[0], []).append(x)
    ads = {r: {x.get("availability-domain") for x in xs} for r, xs in by_region.items()}
    by_ad = {}
    for x in live:
        by_ad.setdefault(x.get("availability-domain"), set()).add(x.get("fault-domain"))
    return {"instances": len(live), "regionsWithInstances": len(by_region),
            "regionsUsingOneAvailabilityDomain": sum(1 for r in ads if len(ads[r]) == 1),
            "instancesInRegionsUsingOneAvailabilityDomain": sum(len(by_region[r]) for r in ads if len(ads[r]) == 1),
            "availabilityDomainsWithOneFaultDomain": sum(1 for f in by_ad.values() if len(f) == 1)}


def r_cost09(ctx):
    t = ctx.in_compartments("iam tag-default list")   # tag defaults are set per compartment (P4)
    q = ctx.maybe("limits quota list", ["--compartment-id", ctx.tenancy, "--all"])
    return {"tagDefaults": None if t is None else len(t), "quotas": None if q is None else len(q)}


def r_air03(ctx):
    c = ctx.each_compartment("generative-ai dedicated-ai-cluster list")
    d = ctx.each_compartment("data-science model-deployment list")
    if c is None or d is None:
        return {}
    return {"aiResources": sum(1 for x in c + d if x.get("lifecycle-state") not in GONE)}


def r_ops03(ctx):
    lg = ctx.each_compartment("logging log-group list")
    al = ctx.each_compartment("monitoring alarm list")
    return {"logGroups": None if lg is None else len(lg), "alarms": None if al is None else len(al),
            "enabledAlarms": n_of(al, lambda x: x.get("is-enabled"))}


def r_rel05(ctx):
    pools = ctx.each_compartment("compute-management instance-pool list")
    conf = ctx.each_compartment("autoscaling configuration list")
    return {"instancePools": n_of(pools, lambda x: x.get("lifecycle-state") not in GONE),
            "autoscalingConfigurations": n_of(conf, lambda x: x.get("is-enabled", True))}


def r_auto01(ctx):
    st = ctx.each_compartment("resource-manager stack list")
    return {} if st is None else {"stacks": n_of(st, lambda x: x.get("lifecycle-state") != "DELETED")}


def r_cost02(ctx):
    b = ctx.maybe("budgets budget list", ["--compartment-id", ctx.tenancy, "--target-type", "ALL", "--all"])
    if b is None:
        return {}
    m = {"budgets": len(b), "budgetsWithAlertRule": 0}
    for x in b:
        rules = ctx.maybe("budgets alert-rule list", ["--budget-id", x.get("id", ""), "--all"])
        if rules is None:
            return {"budgets": len(b)}
        m["budgetsWithAlertRule"] += bool(rules)
    return m


RULES = [("OCI-OPS-01", r_ops01), ("OCI-OPS-07", r_ops07), ("OCI-SEC-01", r_sec01), ("OCI-SEC-02", r_sec02), ("OCI-SEC-03", r_sec03),
         ("OCI-SEC-05", r_sec05), ("OCI-SEC-07", r_sec07), ("OCI-SEC-09", r_sec09), ("OCI-SEC-12", r_sec12), ("OCI-REL-02", r_rel02),
         ("OCI-COST-09", r_cost09), ("OCI-AIR-03", r_air03),
         ("OCI-OPS-03", r_ops03), ("OCI-REL-05", r_rel05), ("OCI-AUTO-01", r_auto01), ("OCI-COST-02", r_cost02)]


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


def run_rule(oci, ctx, rid, fn):
    oci.rule = rid
    try:
        m = clean(fn(ctx))
    except OutOfTime:
        return {"rule": rid, "status": "error", "reason": "The time budget ran out before this check finished"}
    except (KeyError, TypeError, AttributeError, ValueError, IndexError) as e:   # an unexpected reply shape
        return {"rule": rid, "status": "error", "reason": ("Unexpected reply (%s)" % type(e).__name__)[:300]}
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


def tenancy_ocid(arg):
    if arg:
        return arg
    for k in ("OCI_TENANCY", "OCI_CLI_TENANCY"):
        if os.environ.get(k):
            return os.environ[k]
    cfg = configparser.ConfigParser()
    cfg.read(os.path.expanduser(os.environ.get("OCI_CLI_CONFIG_FILE", "~/.oci/config")))
    profile = os.environ.get("OCI_CLI_PROFILE", "DEFAULT")
    return cfg.get(profile, "tenancy", fallback=None)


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
    ap = argparse.ArgumentParser(description="Read-only OCI collector for LTM Well-Architected IQ.")
    ap.add_argument("--out", default="waiq-oci.json", help="where to write the bundle (default waiq-oci.json)")
    ap.add_argument("--tenancy", help="tenancy OCID (default: OCI_TENANCY, as set in Cloud Shell, or the CLI config)")
    ap.add_argument("--owner-tags", default=DEFAULT_OWNER_TAGS, help="tag keys that name an accountable owner, case-insensitive")
    ap.add_argument("--time-budget", type=int, default=1800, help="seconds before the collector stops reading (default 1800)")
    ap.add_argument("--billing", action="store_true", help="also run the billing checks; needs the optional billing grant (E9)")
    ap.add_argument("--engagement-key", help="the key the LTM consultant gave you; it links this file to the review without revealing the scope id")
    ap.add_argument("--dry-run", action="store_true", help="list every call it would make, then stop without calling OCI")
    ap.add_argument("--list-calls", action="store_true", help=argparse.SUPPRESS)
    a = ap.parse_args(argv)
    if a.list_calls:
        print(json.dumps(CALLS, indent=2))
        return 0
    if a.dry_run:
        print("Read-only calls this collector makes (per compartment and region where it says so):")
        for rid in ["setup"] + [r for r, _ in RULES]:
            for cli in CALLS[rid]:
                print("  %-12s oci %s" % (rid, cli))
        return 0
    tenancy = tenancy_ocid(a.tenancy)
    if not tenancy:
        sys.stderr.write("Cannot start: no tenancy OCID. Pass --tenancy or run in OCI Cloud Shell.\n")
        return 2
    oci = Oci(a.time_budget)
    try:
        regions = [r["region-name"] for r in oci.call("iam region-subscription list", ["--tenancy-id", tenancy]) if r.get("status", "READY") == "READY"]
        comps = oci.call("iam compartment list", ["--compartment-id", tenancy, "--compartment-id-in-subtree", "true", "--access-level", "ACCESSIBLE", "--all"])
    except (Refused, Failed) as e:
        sys.stderr.write("Cannot start: %s was refused or failed (%s). Check the CLI configuration and the policy.\n" % (e.cli, e.code))
        return 2
    compartments = [c["id"] for c in comps if c.get("lifecycle-state", "ACTIVE") == "ACTIVE"]
    owner_tags = {t.strip().lower() for t in a.owner_tags.split(",") if t.strip()}
    signals = []
    for rid, fn in RULES:
        if not a.billing and rid in BILLING:
            continue
        signals.append(run_rule(oci, Rule(oci, tenancy, regions, compartments, owner_tags), rid, fn))
        sys.stderr.write("  %-12s %s\n" % (rid, signals[-1]["status"]))
    states = [s["status"] for s in signals]
    base = grant([s["status"] for s in signals if s["rule"] not in BILLING])
    billing = grant([s["status"] for s in signals if s["rule"] in BILLING])
    bundle = {
        "format": "waiq-bundle", "formatVersion": FORMAT_VERSION, "collector": COLLECTOR,
        "collectedAt": now().strftime("%Y-%m-%dT%H:%M:%SZ"), "collectedBy": "client", "cloud": "oci",
        "scope": {"kind": "tenancy", "hash": scope_hash(tenancy, a.engagement_key), "regions": min(len(regions), 100)},
        "permissions": {"base": base, "billing": billing},
        "signals": signals,
    }
    bundle["digest"] = hashlib.sha256(canonical(bundle).encode("utf-8")).hexdigest()
    bundle["log"] = [{"rule": r, "call": c, "outcome": o, "count": n} for (r, c, o), n in sorted(oci.log.items())]
    with open(a.out, "w") as f:
        json.dump(bundle, f, indent=2)
        f.write("\n")
    sys.stderr.write("Wrote %s: %d checks, %d collected, %d partial, %d not permitted. Read it before sending it.\n" % (
        a.out, len(signals), states.count("collected"), states.count("partial"), states.count("not-permitted")))
    return 0


if __name__ == "__main__":
    sys.exit(main())
