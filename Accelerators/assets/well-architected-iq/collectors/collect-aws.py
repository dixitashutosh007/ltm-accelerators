#!/usr/bin/env python3
"""LTM Well-Architected IQ collector for AWS (read-only).

Run it in AWS CloudShell, or anywhere the AWS CLI v2 is signed in to the account to review:

    python3 collect-aws.py --out waiq-aws.json
    python3 collect-aws.py --dry-run          # list every call it would make, and make none

What it does
  * Calls only AWS CLI operations that read (describe-, list-, get-, batch-get-). It never changes anything and never
    starts a job, scan or export. The permissions it needs are in aws-read-policy.json beside this file.
  * Writes counts, shares and yes/no facts only. No resource names, identifiers, tags values, data or billing items
    leave the account. The account id is hashed.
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

COLLECTOR = {"name": "waiq-collect-aws", "version": "0.4.0", "rulesVersion": "0.5.0"}
FORMAT_VERSION = 1
READ_VERBS = ("describe-", "list-", "get-", "batch-get-", "lookup-")
DENIED = {"AccessDenied", "AccessDeniedException", "UnauthorizedOperation", "UnauthorizedException", "AuthorizationError",
          "AuthFailure", "UnrecognizedClientException", "InvalidClientTokenId", "OptInRequired", "SubscriptionRequiredException"}
THROTTLED = {"Throttling", "ThrottlingException", "TooManyRequestsException", "RequestLimitExceeded", "SlowDown"}
# Ownership tags: the Cloud Adoption Framework's businessunit and opsteam, and common owner keys. Cost-centre keys are
# accounting tags, not owners, and are left out (practice review P1).
DEFAULT_OWNER_TAGS = "owner,team,ownerteam,application-owner,businessunit,opsteam"

# Every call each rule may make. It must match collector-rules.json; the LTM test suite checks it.
CALLS = {
    "setup": ["sts get-caller-identity", "ec2 describe-regions"],
    "AWS-OPS-01": ["resourcegroupstaggingapi get-resources"],
    "AWS-OPS-07": ["organizations describe-organization", "organizations list-roots", "organizations list-organizational-units-for-parent",
                   "organizations list-accounts", "organizations list-accounts-for-parent"],
    "AWS-SEC-02": ["iam get-account-summary", "iam list-users", "iam get-login-profile", "iam list-mfa-devices", "iam list-access-keys",
                   "iam list-saml-providers", "sso-admin list-instances"],
    "AWS-SEC-05": ["ec2 describe-security-groups", "ec2 describe-network-interfaces"],
    "AWS-SEC-07": ["ec2 get-ebs-encryption-by-default", "ec2 describe-volumes", "rds describe-db-instances"],
    "AWS-SEC-09": ["cloudtrail describe-trails", "cloudtrail get-trail-status", "cloudtrail list-event-data-stores", "guardduty list-detectors", "guardduty get-detector"],
    "AWS-SEC-12": ["s3control get-public-access-block", "s3api list-buckets", "s3api get-bucket-policy-status",
                   "ec2 get-snapshot-block-public-access-state", "ec2 describe-snapshots"],
    "AWS-REL-02": ["rds describe-db-instances", "autoscaling describe-auto-scaling-groups", "elbv2 describe-load-balancers"],
    "AWS-REL-03": ["backup list-backup-plans", "backup list-backup-vaults", "backup list-restore-jobs"],
    "AWS-AUTO-03": ["organizations list-policies", "config describe-config-rules", "config describe-conformance-packs"],
    "AWS-COST-09": ["organizations list-policies", "config describe-config-rules"],
    "AWS-AUTO-02": ["iam list-open-id-connect-providers", "iam list-users", "iam list-access-keys"],
    "AWS-SEC-01": ["securityhub get-enabled-standards"],
    "AWS-SEC-03": ["accessanalyzer list-analyzers"],
    "AWS-SEC-04": ["secretsmanager list-secrets", "iam list-users", "iam list-access-keys"],
    "AWS-SEC-08": ["inspector2 batch-get-account-status"],
    "AWS-AIR-03": ["bedrock list-custom-models", "bedrock list-provisioned-model-throughputs", "bedrock-agent list-agents",
                   "bedrock-agent list-knowledge-bases", "sagemaker list-endpoints", "ec2 describe-vpc-endpoints"],
    "AWS-AIR-06": ["bedrock list-guardrails"],
    "AWS-OPS-03": ["logs describe-log-groups", "cloudwatch describe-alarms"],
    "AWS-REL-05": ["autoscaling describe-auto-scaling-groups", "autoscaling describe-policies"],
    "AWS-AUTO-01": ["cloudtrail lookup-events", "cloudformation list-stacks"],
    "AWS-REL-09": ["fis list-experiments"],
    # Billing grant (E9): run only with --billing; permissions in aws-billing-policy.json.
    "AWS-COST-01": ["ce list-cost-allocation-tags", "ce get-cost-and-usage", "bcm-data-exports list-exports", "bcm-data-exports get-export"],
    "AWS-COST-02": ["budgets describe-budgets", "budgets describe-notifications-for-budget", "ce get-anomaly-monitors", "ce get-anomaly-subscriptions"],
    "AWS-SUS-05": ["bcm-data-exports list-exports", "bcm-data-exports get-export"],
}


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


class Aws:
    """Runs read-only AWS CLI calls, with retries on throttling, a time budget, a cache and an aggregate log."""

    def __init__(self, budget_seconds):
        self.deadline = time.monotonic() + budget_seconds
        self.cache = {}
        self.log = {}
        self.rule = "setup"

    def call(self, cli, region=None, args=()):
        service, op = cli.split(" ")
        if not op.startswith(READ_VERBS) or cli not in CALLS[self.rule]:
            raise RuntimeError("not an allowed read for %s: %s" % (self.rule, cli))
        key = (cli, region, tuple(args))
        if key in self.cache:
            return self.cache[key]
        cmd = ["aws", service, op, "--output", "json"] + (["--region", region] if region else []) + list(args)
        outcome, delay = "ok", 0.5
        try:
            for attempt in range(5):
                if time.monotonic() > self.deadline:
                    outcome = "out-of-time"
                    raise OutOfTime()
                p = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
                if p.returncode == 0:
                    out = json.loads(p.stdout) if p.stdout.strip() else {}
                    self.cache[key] = out
                    return out
                m = re.search(r"An error occurred \(([A-Za-z0-9.]+)\)", p.stderr)
                code = m.group(1) if m else "CliError"
                if code in THROTTLED and attempt < 4:
                    time.sleep(delay)
                    delay *= 2
                    continue
                if code in DENIED or "not authorized" in p.stderr:
                    outcome = "refused"
                    raise Refused(cli, code)
                outcome = code
                raise Failed(cli, code)
        finally:
            k = (self.rule, cli, outcome)
            self.log[k] = self.log.get(k, 0) + 1


class Rule:
    """The context one rule runs in: optional reads that are refused or fail make the signal partial."""

    def __init__(self, aws, regions, account, owner_tags):
        self.aws, self.regions, self.account, self.owner_tags = aws, regions, account, owner_tags
        self.refused, self.failed = set(), set()

    def call(self, cli, region=None, args=()):
        return self.aws.call(cli, region, args)

    def maybe(self, cli, region=None, args=(), absent=()):
        """A read that may be refused or unavailable. Returns None then; codes in absent mean 'not set up' and return {}."""
        try:
            return self.aws.call(cli, region, args)
        except Refused:
            self.refused.add(cli)
        except Failed as e:
            if e.code in absent:
                return {}
            self.failed.add("%s (%s)" % (cli, e.code))
        return None

    def each_region(self, cli, args=(), absent=()):
        """Every Region's answer, or None if any Region refused the read: a count missing a Region could set a false bound.
        Regions where the call fails for another reason (often: the service is not offered there) are skipped and noted."""
        outs = []
        refused = False
        for r in self.regions:
            try:
                outs.append((r, self.aws.call(cli, r, args)))
            except Refused:
                self.refused.add(cli)
                refused = True
            except Failed as e:
                if e.code in absent:
                    outs.append((r, {}))
                else:
                    self.failed.add("%s (%s)" % (cli, e.code))
        return None if refused else outs

    def total(self, cli, count, args=(), absent=()):
        """The sum of count(answer) over Regions, or None if a Region refused."""
        outs = self.each_region(cli, args, absent)
        return None if outs is None else sum(count(o) for _, o in outs)


def n_of(key, pred=None):
    return lambda out: sum(1 for x in out.get(key, []) if pred is None or pred(x))


def users_with_active_keys(ctx):
    users = ctx.maybe("iam list-users")
    if users is None:
        return None, None
    users = users.get("Users", [])
    n = 0
    for u in users:
        keys = ctx.maybe("iam list-access-keys", args=["--user-name", u["UserName"]])
        if keys is None:
            return users, None
        n += any(k.get("Status") == "Active" for k in keys.get("AccessKeyMetadata", []))
    return users, n


def r_ops01(ctx):
    tags = set(t.strip().lower() for t in ctx.owner_tags.split(",") if t.strip())
    outs = ctx.each_region("resourcegroupstaggingapi get-resources")
    if outs is None:
        return {}
    res = [x for _, o in outs for x in o.get("ResourceTagMappingList", [])]
    owned = sum(1 for x in res if any(t.get("Key", "").lower() in tags and t.get("Value") for t in x.get("Tags", [])))
    m = {"taggedResources": len(res), "withOwnerTag": owned}
    if res:
        m["ownerTagShare"] = owned / len(res)
    return m


def r_ops07(ctx):
    try:
        ctx.call("organizations describe-organization")
    except Failed as e:
        if e.code == "AWSOrganizationsNotInUseException":
            return {"inOrganization": False}
        raise
    m = {"inOrganization": True}
    roots = ctx.maybe("organizations list-roots")
    if roots and roots.get("Roots"):
        root = roots["Roots"][0]["Id"]
        ous = ctx.maybe("organizations list-organizational-units-for-parent", args=["--parent-id", root])
        if ous is not None:
            m["organizationalUnits"] = len(ous.get("OrganizationalUnits", []))
        at_root = ctx.maybe("organizations list-accounts-for-parent", args=["--parent-id", root])
        if at_root is not None:
            m["accountsAtRoot"] = len(at_root.get("Accounts", []))
    accounts = ctx.maybe("organizations list-accounts")
    if accounts is not None:
        m["accounts"] = len(accounts.get("Accounts", []))
    return m


def r_sec02(ctx):
    summary = ctx.call("iam get-account-summary").get("SummaryMap", {})
    # Root credentials removed (AWS's recommended pattern for member accounts) means root MFA is moot (practice review P7).
    m = {"rootMfa": summary.get("AccountMFAEnabled", 0) == 1,
         "rootCredentialsPresent": summary.get("AccountPasswordPresent", 0) == 1 or summary.get("AccountAccessKeysPresent", 0) == 1}
    users, with_keys = users_with_active_keys(ctx)
    m["usersWithActiveKeys"] = with_keys
    if users is not None:
        console = no_mfa = 0
        for u in users:
            profile = ctx.maybe("iam get-login-profile", args=["--user-name", u["UserName"]], absent=("NoSuchEntity",))
            if profile is None:   # refused: the console counts would be incomplete
                console = no_mfa = None
                break
            if profile:           # {} means no console password
                console += 1
                mfa = ctx.maybe("iam list-mfa-devices", args=["--user-name", u["UserName"]])
                if mfa is None:
                    console = no_mfa = None
                    break
                no_mfa += not mfa.get("MFADevices")
        m["consoleUsers"], m["consoleUsersWithoutMfa"] = console, no_mfa
    saml = ctx.maybe("iam list-saml-providers")
    m["samlProviders"] = None if saml is None else len(saml.get("SAMLProviderList", []))
    outs = ctx.each_region("sso-admin list-instances")
    if outs is not None:
        m["identityCenter"] = any(o.get("Instances") for _, o in outs)
    return m


def r_sec05(ctx):
    groups = ctx.each_region("ec2 describe-security-groups")
    enis = ctx.each_region("ec2 describe-network-interfaces")
    if groups is None or enis is None:
        return {}
    attached = dict((r, set(g["GroupId"] for n in o.get("NetworkInterfaces", []) for g in n.get("Groups", []))) for r, o in enis)
    in_use = [sg for r, o in groups for sg in o.get("SecurityGroups", []) if sg.get("GroupId") in attached.get(r, set())]
    return {"securityGroupsInUse": len(in_use), "openAdminPortsInUse": sum(1 for sg in in_use if any(open_admin(p) for p in sg.get("IpPermissions", [])))}


def open_admin(p):
    anywhere = any(r.get("CidrIp") == "0.0.0.0/0" for r in p.get("IpRanges", [])) or \
        any(r.get("CidrIpv6") == "::/0" for r in p.get("Ipv6Ranges", []))
    if not anywhere:
        return False
    if p.get("IpProtocol") == "-1":
        return True
    lo, hi = p.get("FromPort"), p.get("ToPort")
    return lo is not None and hi is not None and any(lo <= port <= hi for port in (22, 3389))


def r_sec07(ctx):
    m = {}
    enc = ctx.each_region("ec2 get-ebs-encryption-by-default")
    if enc is not None:
        m["regions"] = len(enc)
        m["regionsWithoutDefaultEncryption"] = sum(1 for _, o in enc if not o.get("EbsEncryptionByDefault", False))
    m["volumes"] = ctx.total("ec2 describe-volumes", n_of("Volumes"))
    m["unencryptedVolumes"] = ctx.total("ec2 describe-volumes", n_of("Volumes", lambda v: not v.get("Encrypted")))
    m["dbInstances"] = ctx.total("rds describe-db-instances", n_of("DBInstances"))
    m["unencryptedDbInstances"] = ctx.total("rds describe-db-instances", n_of("DBInstances", lambda d: not d.get("StorageEncrypted")))
    return m


def r_sec09(ctx):
    trails = ctx.call("cloudtrail describe-trails").get("trailList", [])
    logging, unread = [], False
    for t in trails:
        if not t.get("IsMultiRegionTrail"):
            continue
        st = ctx.maybe("cloudtrail get-trail-status", t.get("HomeRegion"), ["--name", t["TrailARN"]])
        unread = unread or st is None
        if st and st.get("IsLogging"):
            logging.append(t)
    # A CloudTrail Lake event data store that is enabled and multi-Region also records management events (P25).
    stores = ctx.maybe("cloudtrail list-event-data-stores")
    lake = bool(stores) and any(d.get("Status") == "ENABLED" and d.get("MultiRegionEnabled") for d in stores.get("EventDataStores", []))
    if lake:
        logging.append({"IsOrganizationTrail": any(d.get("OrganizationEnabled") for d in stores.get("EventDataStores", []))})
    m = {}
    if logging or not unread:   # one logging trail settles it; otherwise every status must have been read
        m = {"multiRegionTrailLogging": bool(logging), "organizationTrail": any(t.get("IsOrganizationTrail") for t in logging),
             "logFileValidation": any(t.get("LogFileValidationEnabled") for t in logging)}
    dets = ctx.each_region("guardduty list-detectors")
    if dets is not None:
        without = 0
        for region, out in dets:
            enabled = False
            for d in out.get("DetectorIds", []):
                det = ctx.maybe("guardduty get-detector", region, ["--detector-id", d])
                if det is None:
                    return m
                enabled = enabled or det.get("Status") == "ENABLED"
            without += not enabled
        m["regions"], m["regionsWithoutGuardDuty"] = len(dets), without
    return m


def r_sec12(ctx):
    m = {}
    pab = ctx.maybe("s3control get-public-access-block", args=["--account-id", ctx.account], absent=("NoSuchPublicAccessBlockConfiguration",))
    if pab is not None:
        c = pab.get("PublicAccessBlockConfiguration", {})
        m["accountBlockPublicAccess"] = all(c.get(k) for k in ("BlockPublicAcls", "IgnorePublicAcls", "BlockPublicPolicy", "RestrictPublicBuckets"))
    restricted = bool(pab) and (pab.get("PublicAccessBlockConfiguration") or {}).get("RestrictPublicBuckets")
    buckets = ctx.maybe("s3api list-buckets")
    if buckets is not None and restricted:
        # The account restricts public bucket policies, so a public policy grants nothing (P11).
        m["buckets"], m["publicBuckets"] = len(buckets.get("Buckets", [])), 0
    elif buckets is not None:
        names = [b["Name"] for b in buckets.get("Buckets", [])]
        public = 0
        for n in names:
            st = ctx.maybe("s3api get-bucket-policy-status", args=["--bucket", n], absent=("NoSuchBucketPolicy",))
            if st is None:
                public = None
                break
            public += bool(st.get("PolicyStatus", {}).get("IsPublic"))
        m["buckets"], m["publicBuckets"] = len(names), public
    state = ctx.each_region("ec2 get-snapshot-block-public-access-state")
    if state is not None:
        m["regions"] = len(state)
        m["regionsSnapshotSharingUnblocked"] = sum(1 for _, o in state if o.get("State") == "unblocked")
    m["publicSnapshots"] = ctx.total("ec2 describe-snapshots", n_of("Snapshots"), ["--owner-ids", "self", "--restorable-by-user-ids", "all"])
    return m


def r_rel02(ctx):
    # Relational engines only: Aurora (cluster storage), Neptune and DocumentDB are left out, and so are read replicas (P25).
    not_aurora = lambda d: str(d.get("Engine", "")).startswith(("mysql", "postgres", "mariadb", "oracle", "sqlserver", "db2")) \
        and not d.get("ReadReplicaSourceDBInstanceIdentifier")
    return {
        "dbInstances": ctx.total("rds describe-db-instances", n_of("DBInstances", not_aurora)),
        "singleAzDbInstances": ctx.total("rds describe-db-instances", n_of("DBInstances", lambda d: not_aurora(d) and not d.get("MultiAZ"))),
        "autoScalingGroups": ctx.total("autoscaling describe-auto-scaling-groups", n_of("AutoScalingGroups")),
        "singleAzGroups": ctx.total("autoscaling describe-auto-scaling-groups", n_of("AutoScalingGroups", lambda g: len(g.get("AvailabilityZones", [])) == 1)),
        "loadBalancers": ctx.total("elbv2 describe-load-balancers", n_of("LoadBalancers")),
        "singleAzLoadBalancers": ctx.total("elbv2 describe-load-balancers", n_of("LoadBalancers", lambda b: len(b.get("AvailabilityZones", [])) == 1)),
    }


def compliance_locked(v):
    if v.get("VaultType") == "LOGICALLY_AIR_GAPPED_BACKUP_VAULT":
        return True
    lock = str(v.get("LockDate") or "")
    return bool(v.get("Locked")) and bool(lock) and lock[:19] <= now().strftime("%Y-%m-%dT%H:%M:%S")


def r_rel03(ctx):
    since = (now() - datetime.timedelta(days=365)).strftime("%Y-%m-%dT%H:%M:%SZ")
    return {
        "backupPlans": ctx.total("backup list-backup-plans", n_of("BackupPlansList")),
        "vaults": ctx.total("backup list-backup-vaults", n_of("BackupVaultList")),
        # Compliance mode only: a governance-mode lock can be removed. Locked with a lock date passed, or logically air-gapped (P25).
        "lockedVaults": ctx.total("backup list-backup-vaults", n_of("BackupVaultList", lambda v: compliance_locked(v))),
        "restoreJobsLast12Months": ctx.total("backup list-restore-jobs", n_of("RestoreJobs", lambda j: j.get("Status") == "COMPLETED"), ["--by-created-after", since]),
    }


def org_policies(ctx, kind):
    out = ctx.maybe("organizations list-policies", args=["--filter", kind], absent=("AWSOrganizationsNotInUseException",))
    return None if out is None else sum(1 for p in out.get("Policies", []) if not p.get("AwsManaged"))


def r_auto03(ctx):
    return {"serviceControlPolicies": org_policies(ctx, "SERVICE_CONTROL_POLICY"),
            "configRules": ctx.total("config describe-config-rules", n_of("ConfigRules")),
            "conformancePacks": ctx.total("config describe-conformance-packs", n_of("ConformancePackDetails"))}


def r_cost09(ctx):
    return {"serviceControlPolicies": org_policies(ctx, "SERVICE_CONTROL_POLICY"), "tagPolicies": org_policies(ctx, "TAG_POLICY"),
            "configRules": ctx.total("config describe-config-rules", n_of("ConfigRules"))}


def r_auto02(ctx):
    # EKS cluster providers serve pods, not pipelines (P25).
    oidc = [p for p in ctx.call("iam list-open-id-connect-providers").get("OpenIDConnectProviderList", []) if "oidc.eks." not in p.get("Arn", "")]
    return {"oidcProviders": len(oidc), "usersWithActiveKeys": users_with_active_keys(ctx)[1]}


def r_sec01(ctx):
    outs = ctx.each_region("securityhub get-enabled-standards", absent=("InvalidAccessException",))
    if outs is None:
        return {}
    live = ("READY", "PENDING", "INCOMPLETE")
    return {"regions": len(outs), "regionsWithSecurityHub": sum(1 for _, o in outs if "StandardsSubscriptions" in o),   # {}: not on there
            "enabledStandards": sum(1 for _, o in outs for x in o.get("StandardsSubscriptions", []) if x.get("StandardsStatus") in live)}


def r_sec03(ctx):
    active = lambda x: x.get("status") in (None, "ACTIVE")
    return {"accessAnalyzers": ctx.total("accessanalyzer list-analyzers", n_of("analyzers", active)),
            "unusedAccessAnalyzers": ctx.total("accessanalyzer list-analyzers", n_of("analyzers", lambda x: active(x) and str(x.get("type", "")).endswith("UNUSED_ACCESS")))}


def r_sec04(ctx):
    return {"secrets": ctx.total("secretsmanager list-secrets", n_of("SecretList")),
            "secretsWithRotation": ctx.total("secretsmanager list-secrets", n_of("SecretList", lambda x: x.get("RotationEnabled"))),
            "usersWithActiveKeys": users_with_active_keys(ctx)[1]}


def r_sec08(ctx):
    outs = ctx.each_region("inspector2 batch-get-account-status")
    if outs is None:
        return {}
    return {"regions": len(outs), "regionsWithInspector": sum(1 for _, o in outs if any(a.get("state", {}).get("status") == "ENABLED" for a in o.get("accounts", [])))}


def r_air03(ctx):
    # Resources found show AI in use even if some reads were refused, so a partial count is kept when it is above zero.
    lists = [("bedrock list-custom-models", "modelSummaries"), ("bedrock list-provisioned-model-throughputs", "provisionedModelSummaries"),
             ("bedrock-agent list-agents", "agentSummaries"), ("bedrock-agent list-knowledge-bases", "knowledgeBaseSummaries"),
             ("sagemaker list-endpoints", "Endpoints")]
    found, complete = 0, True
    for cli, key in lists:
        n = ctx.total(cli, n_of(key))
        if n is None:
            complete = False
            n = sum(len(o.get(key, [])) for (c, r, a), o in ctx.aws.cache.items() if c == cli)
        found += n
    return {"aiResources": found if (complete or found) else None,
            "bedrockPrivateEndpoints": ctx.total("ec2 describe-vpc-endpoints", n_of("VpcEndpoints", lambda e: ".bedrock" in e.get("ServiceName", "")))}


def r_air06(ctx):
    return {"guardrails": ctx.total("bedrock list-guardrails", n_of("guardrails"))}


def r_ops03(ctx):
    groups = ctx.each_region("logs describe-log-groups")
    alarms = ctx.each_region("cloudwatch describe-alarms", ["--alarm-types", "MetricAlarm", "CompositeAlarm"])
    g = None if groups is None else [x for _, o in groups for x in o.get("logGroups", [])]
    return {"logGroups": None if g is None else len(g), "logGroupsWithRetention": None if g is None else sum(1 for x in g if x.get("retentionInDays")),
            "metricAlarms": None if alarms is None else sum(len(o.get("MetricAlarms", [])) for _, o in alarms),
            "compositeAlarms": None if alarms is None else sum(len(o.get("CompositeAlarms", [])) for _, o in alarms)}


def r_rel05(ctx):
    groups = ctx.each_region("autoscaling describe-auto-scaling-groups")
    policies = ctx.each_region("autoscaling describe-policies")
    if groups is None:
        return {}
    names = {(r, g.get("AutoScalingGroupName")) for r, o in groups for g in o.get("AutoScalingGroups", [])}
    m = {"autoScalingGroups": len(names)}
    if policies is not None:
        pol = [(r, p) for r, o in policies for p in o.get("ScalingPolicies", [])]
        m["groupsWithScalingPolicy"] = len(names & {(r, p.get("AutoScalingGroupName")) for r, p in pol})
        m["groupsWithPredictivePolicy"] = len(names & {(r, p.get("AutoScalingGroupName")) for r, p in pol if p.get("PolicyType") == "PredictiveScaling"})
    return m


def r_auto01(ctx):
    since = (now() - datetime.timedelta(days=7)).strftime("%Y-%m-%dT%H:%M:%SZ")
    outs = ctx.each_region("cloudtrail lookup-events", ["--lookup-attributes", "AttributeKey=ReadOnly,AttributeValue=false",
                                                        "--start-time", since, "--max-items", "200"])
    m = {"stacks": ctx.total("cloudformation list-stacks", n_of("StackSummaries", lambda st: st.get("StackStatus") != "DELETE_COMPLETE"))}
    if outs is not None:
        writes = console = 0
        for _, o in outs:
            for e in o.get("Events", []):
                try:
                    rec = json.loads(e.get("CloudTrailEvent") or "{}")
                except ValueError:
                    continue
                who = rec.get("userIdentity") or {}
                if who.get("type") == "AWSService" or who.get("invokedBy") or rec.get("eventType") == "AwsServiceEvent":
                    continue   # writes AWS makes on the client's behalf are not a choice between console and code
                writes += 1
                console += str(rec.get("sessionCredentialFromConsole")).lower() == "true"
        m["writeEventsSampled"] = writes
        if writes:
            m["consoleWriteShare"] = console / writes
    return m


def r_rel09(ctx):
    # FIS keeps finished experiments for 120 days, so that is the window read; only completed experiments count (P25).
    return {"completedExperiments": ctx.total("fis list-experiments", n_of("experiments", lambda e: (e.get("state") or {}).get("status") == "completed"))}


def last_full_month():
    first = now().replace(day=1, hour=0, minute=0, second=0)
    prev = (first - datetime.timedelta(days=1)).replace(day=1)
    return prev.strftime("%Y-%m-%d"), first.strftime("%Y-%m-%d")


BILLING_REGION = "us-east-1"   # Cost Explorer, Budgets and Data Exports have their endpoint there (P23)
NOT_CHARGES = {"Not": {"Dimensions": {"Key": "RECORD_TYPE", "Values": ["Credit", "Refund", "Tax"]}}}


def amortised(ctx, flt):
    start, end = last_full_month()
    out = ctx.maybe("ce get-cost-and-usage", BILLING_REGION, ["--time-period", "Start=%s,End=%s" % (start, end), "--granularity", "MONTHLY",
                                                              "--metrics", "AmortizedCost", "--filter", json.dumps(flt, sort_keys=True)])
    if out is None:
        return None
    return sum(float(((p.get("Total") or {}).get("AmortizedCost") or {}).get("Amount", 0)) for p in out.get("ResultsByTime", []))


def r_cost01(ctx):
    """Allocated share by owner tag: 1 - untagged / total, from two ungrouped totals per candidate key, so no tag value and
    no amount reaches the bundle, and credits, refunds and tax are left out (P21)."""
    tags = ctx.maybe("ce list-cost-allocation-tags", BILLING_REGION, ["--status", "Active"])
    m = {}
    if tags is not None:
        wanted = [t.strip().lower() for t in ctx.owner_tags.split(",") if t.strip()]
        keys = [t.get("TagKey", "") for t in tags.get("CostAllocationTags", []) if t.get("TagKey", "").lower() in wanted]
        m["ownerTagActive"] = bool(keys)
        m["ownerTagsActive"] = len(keys)
        total = amortised(ctx, NOT_CHARGES) if keys else None
        if total and total > 0:
            shares = []
            for k in keys[:7]:
                untagged = amortised(ctx, {"And": [NOT_CHARGES, {"Tags": {"Key": k, "MatchOptions": ["ABSENT"]}}]})
                if untagged is not None:
                    shares.append(min(1.0, max(0.0, 1 - untagged / total)))
            if shares:
                m["allocatedShare"] = max(shares)
    ex = ctx.maybe("bcm-data-exports list-exports", BILLING_REGION)
    if ex is not None:
        cost = 0
        for e in ex.get("Exports", []):
            d = ctx.maybe("bcm-data-exports get-export", BILLING_REGION, ["--export-arn", e.get("ExportArn", "")])
            if d is None:
                cost = None
                break
            q = str(((d.get("Export") or {}).get("DataQuery") or {}).get("QueryStatement", "")).upper()
            cost += "COST_AND_USAGE_REPORT" in q or "FOCUS_" in q
        m["costExports"] = cost   # principle 4: whether cost data is exported is itself evidence (P25, FinOps M6)
    return m


def r_cost02(ctx):
    b = ctx.maybe("budgets describe-budgets", BILLING_REGION, ["--account-id", ctx.account], absent=("NotFoundException",))
    m = {}
    if b is not None:
        budgets = b.get("Budgets", [])
        m["budgets"] = len(budgets)
        forecast = 0
        for x in budgets:
            n = ctx.maybe("budgets describe-notifications-for-budget", BILLING_REGION, ["--account-id", ctx.account, "--budget-name", x.get("BudgetName", "")],
                          absent=("NotFoundException",))
            if n is None:
                forecast = None
                break
            forecast += any(y.get("NotificationType") == "FORECASTED" for y in n.get("Notifications", []))
        m["budgetsWithForecast"] = forecast
    mon = ctx.maybe("ce get-anomaly-monitors", BILLING_REGION)
    sub = ctx.maybe("ce get-anomaly-subscriptions", BILLING_REGION)
    m["anomalyMonitors"] = None if mon is None else len(mon.get("AnomalyMonitors", []))
    m["anomalySubscriptions"] = None if sub is None else len(sub.get("AnomalySubscriptions", []))
    return m


def r_sus05(ctx):
    ex = ctx.maybe("bcm-data-exports list-exports", BILLING_REGION)
    if ex is None:
        return {}
    exports = ex.get("Exports", [])
    carbon = 0
    for e in exports:
        d = ctx.maybe("bcm-data-exports get-export", BILLING_REGION, ["--export-arn", e.get("ExportArn", "")])
        if d is None:
            return {"exports": len(exports)}
        carbon += "CARBON_EMISSIONS" in str(((d.get("Export") or {}).get("DataQuery") or {}).get("QueryStatement", "")).upper()
    return {"exports": len(exports), "carbonExports": carbon}


BILLING = ["AWS-COST-01", "AWS-COST-02", "AWS-SUS-05"]


RULES = [("AWS-OPS-01", r_ops01), ("AWS-OPS-07", r_ops07), ("AWS-SEC-01", r_sec01), ("AWS-SEC-02", r_sec02), ("AWS-SEC-03", r_sec03),
         ("AWS-SEC-04", r_sec04), ("AWS-SEC-05", r_sec05), ("AWS-SEC-07", r_sec07), ("AWS-SEC-08", r_sec08), ("AWS-SEC-09", r_sec09),
         ("AWS-SEC-12", r_sec12), ("AWS-REL-02", r_rel02), ("AWS-REL-03", r_rel03), ("AWS-COST-09", r_cost09), ("AWS-AUTO-02", r_auto02),
         ("AWS-AUTO-03", r_auto03), ("AWS-AIR-03", r_air03), ("AWS-AIR-06", r_air06),
         ("AWS-OPS-03", r_ops03), ("AWS-REL-05", r_rel05), ("AWS-AUTO-01", r_auto01), ("AWS-REL-09", r_rel09),
         ("AWS-COST-01", r_cost01), ("AWS-COST-02", r_cost02), ("AWS-SUS-05", r_sus05)]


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


def run_rule(aws, ctx, rid, fn):
    aws.rule = rid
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
    ap = argparse.ArgumentParser(description="Read-only AWS collector for LTM Well-Architected IQ.")
    ap.add_argument("--out", default="waiq-aws.json", help="where to write the bundle (default waiq-aws.json)")
    ap.add_argument("--regions", help="comma-separated Regions to read (default: every Region enabled for the account)")
    ap.add_argument("--owner-tags", default=DEFAULT_OWNER_TAGS, help="tag keys that name an accountable owner, case-insensitive")
    ap.add_argument("--time-budget", type=int, default=1200, help="seconds before the collector stops reading (default 1200)")
    ap.add_argument("--billing", action="store_true", help="also run the billing checks; needs the optional billing grant (E9)")
    ap.add_argument("--engagement-key", help="the key the LTM consultant gave you; it links this file to the review without revealing the scope id")
    ap.add_argument("--dry-run", action="store_true", help="list every call it would make, then stop without calling AWS")
    ap.add_argument("--list-calls", action="store_true", help=argparse.SUPPRESS)
    # LTM's live connector (W6a) runs this same script and labels its bundle; the scan job then signs it. A bundle labelled
    # this way without LTM's signature is refused by the server, so the option gives a client nothing.
    ap.add_argument("--connector", action="store_true", help=argparse.SUPPRESS)
    a = ap.parse_args(argv)
    if a.list_calls:
        print(json.dumps(CALLS, indent=2))
        return 0
    if a.dry_run:
        print("Read-only calls this collector makes (per Region where marked in aws-read-policy.json):")
        for rid in ["setup"] + [r for r, _ in RULES]:
            for cli in CALLS[rid]:
                print("  %-12s aws %s" % (rid, cli))
        return 0

    aws = Aws(a.time_budget)
    try:
        account = aws.call("sts get-caller-identity")["Account"]
        regions = [r.strip() for r in a.regions.split(",")] if a.regions else \
            sorted(r["RegionName"] for r in aws.call("ec2 describe-regions").get("Regions", []))
    except (Refused, Failed) as e:
        sys.stderr.write("Cannot start: %s was refused or failed (%s). Check that the AWS CLI is signed in.\n" % (e.cli, e.code))
        return 2
    signals = []
    for rid, fn in RULES:
        if not a.billing and rid in BILLING:
            continue
        signals.append(run_rule(aws, Rule(aws, regions, account, a.owner_tags), rid, fn))
        sys.stderr.write("  %-12s %s\n" % (rid, signals[-1]["status"]))
    states = [s["status"] for s in signals]
    base = grant([s["status"] for s in signals if s["rule"] not in BILLING])
    billing = grant([s["status"] for s in signals if s["rule"] in BILLING])
    bundle = {
        "format": "waiq-bundle", "formatVersion": FORMAT_VERSION, "collector": COLLECTOR,
        "collectedAt": now().strftime("%Y-%m-%dT%H:%M:%SZ"), "collectedBy": "connector" if a.connector else "client", "cloud": "aws",
        "scope": {"kind": "account", "hash": scope_hash(account, a.engagement_key), "regions": len(regions)},
        "permissions": {"base": base, "billing": billing},
        "signals": signals,
    }
    bundle["digest"] = hashlib.sha256(canonical(bundle).encode("utf-8")).hexdigest()
    bundle["log"] = [{"rule": r, "call": c, "outcome": o, "count": n} for (r, c, o), n in sorted(aws.log.items())]
    with open(a.out, "w") as f:
        json.dump(bundle, f, indent=2)
        f.write("\n")
    sys.stderr.write("Wrote %s: %d checks, %d collected, %d partial, %d not permitted. Read it before sending it.\n" % (
        a.out, len(signals), states.count("collected"), states.count("partial"), states.count("not-permitted")))
    return 0


if __name__ == "__main__":
    sys.exit(main())
