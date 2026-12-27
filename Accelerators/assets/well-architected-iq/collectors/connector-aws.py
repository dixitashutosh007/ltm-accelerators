#!/usr/bin/env python3
"""LTM Well-Architected IQ live connector for AWS: the scan job (W6a).

LTM runs this file, unchanged, in an AWS CodeBuild build in LTM's own AWS account (Mumbai, ap-south-1): one build per
scan. It is published beside the collector so that the client's security team can read exactly what LTM runs.

  1. Reads the scan's job from LTM's scan table: the client's role, the engagement's external ID, whether the client
     authorised the billing checks, and the engagement key that hashes the account id.
  2. Checks that the role refuses a request without the external ID, as AWS advises (CLM-WAF-317). If the role can be
     assumed without it, the scan stops and nothing is read. The client's CloudTrail shows this refused request.
  3. Assumes the role with the external ID. It does so from its own role, so the session lasts at most one hour
     (role chaining, CLM-WAF-318).
  4. Runs collect-aws.py, unchanged, with that session's credentials only: LTM's own credentials are taken out of the
     collector's environment, so it can read nothing but the client's account, and only what the role allows.
  5. Checks that the bundle is for the account the client authorised, signs its digest with LTM's KMS key, and leaves
     the signed bundle in the scan table for the consultant's page to collect (deleted when collected, at most 24 hours).
  6. Records the outcome: when access was granted and when it expires, each check run and how each call ended, counts
     and the bundle digest. No credential, account id, role name or metric is recorded.

Python 3 standard library and the AWS CLI only. Design: LTM Well-Architected IQ W6-DESIGN.md, section 11.
Environment: WAIQ_SCAN_ID (set per build), WAIQ_TABLE and WAIQ_SIGNING_KEY_ARN (set on the build project).
"""
import datetime
import json
import os
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SIGNATURE_FORMAT = "waiq-connector-signature"
BUNDLE_HOURS = 24
SESSION_SECONDS = 3600


class Stop(Exception):
    """The scan cannot go on; the message is safe to show the consultant (no identifiers, no provider error text)."""


class Duplicate(Exception):
    """Another build already took this scan; leave its record alone."""


class AwsError(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def now():
    fixed = os.environ.get("WAIQ_NOW")
    t = datetime.datetime.strptime(fixed, "%Y-%m-%dT%H:%M:%SZ") if fixed else datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
    return t.replace(microsecond=0)


def iso(t):
    return t.strftime("%Y-%m-%dT%H:%M:%SZ")


def epoch(t):
    return int((t - datetime.datetime(1970, 1, 1)).total_seconds())


def aws(args, env=None):
    """One AWS CLI call. Only the error code is kept from a failure: provider messages can name accounts and roles."""
    p = subprocess.run(["aws"] + args + ["--output", "json"], capture_output=True, text=True, timeout=120, env=env)
    if p.returncode != 0:
        m = re.search(r"An error occurred \(([A-Za-z0-9.]+)\)", p.stderr)
        raise AwsError(m.group(1) if m else "CliError")
    return json.loads(p.stdout) if p.stdout.strip() else {}


# --------------------------------------------------------------------------- scan table (DynamoDB, through the CLI)

def to_ddb(v):
    if isinstance(v, bool):
        return {"BOOL": v}
    if isinstance(v, (int, float)):
        return {"N": str(v)}
    if isinstance(v, str):
        return {"S": v}
    if isinstance(v, list):
        return {"L": [to_ddb(x) for x in v]}
    if isinstance(v, dict):
        return {"M": {k: to_ddb(x) for k, x in v.items()}}
    return {"NULL": True}


def from_ddb(a):
    (t, v), = a.items()
    if t == "S":
        return v
    if t == "N":
        return float(v) if "." in v else int(v)
    if t == "BOOL":
        return v
    if t == "L":
        return [from_ddb(x) for x in v]
    if t == "M":
        return {k: from_ddb(x) for k, x in v.items()}
    return None


class Table:
    def __init__(self, name, env):
        self.name, self.env = name, env

    def _file(self, obj):
        f = tempfile.NamedTemporaryFile("w", suffix=".json", delete=False)
        json.dump(obj, f)
        f.close()
        return f.name

    def get(self, pk):
        out = aws(["dynamodb", "get-item", "--table-name", self.name, "--key", json.dumps({"pk": {"S": pk}}), "--consistent-read"], self.env)
        item = out.get("Item")
        return {k: from_ddb(v) for k, v in item.items()} if item else None

    def put(self, item):
        path = self._file({k: to_ddb(v) for k, v in item.items()})
        try:
            aws(["dynamodb", "put-item", "--table-name", self.name, "--item", "file://" + path], self.env)
        finally:
            os.unlink(path)

    def update(self, pk, values, remove=(), expect_status=None):
        """SET the values (and REMOVE the names), optionally only while the item's status is expect_status."""
        names, vals, sets = {}, {}, []
        for i, (k, v) in enumerate(sorted(values.items())):
            names["#k%d" % i], vals[":v%d" % i] = k, to_ddb(v)
            sets.append("#k%d = :v%d" % (i, i))
        expr = "SET " + ", ".join(sets)
        if remove:
            for j, k in enumerate(remove):
                names["#r%d" % j] = k
            expr += " REMOVE " + ", ".join("#r%d" % j for j in range(len(remove)))
        args = ["dynamodb", "update-item", "--table-name", self.name, "--key", json.dumps({"pk": {"S": pk}}), "--update-expression", expr]
        if expect_status:
            names["#st"], vals[":st"] = "status", {"S": expect_status}
            args += ["--condition-expression", "#st = :st"]
        args += ["--expression-attribute-names", "file://" + self._file(names), "--expression-attribute-values", "file://" + self._file(vals)]
        try:
            aws(args, self.env)
        finally:
            for a in args:
                if a.startswith("file://"):
                    os.unlink(a[7:])

    def delete(self, pk):
        aws(["dynamodb", "delete-item", "--table-name", self.name, "--key", json.dumps({"pk": {"S": pk}})], self.env)


# --------------------------------------------------------------------------- the scan

def client_env(creds, region):
    """The collector's environment: the client's session only. Every AWS_ setting of LTM's build, including the
    container credentials CodeBuild provides, is removed, and the instance metadata service is switched off."""
    env = {k: v for k, v in os.environ.items() if not k.startswith("AWS_")}
    env.update({
        "AWS_ACCESS_KEY_ID": creds["AccessKeyId"], "AWS_SECRET_ACCESS_KEY": creds["SecretAccessKey"], "AWS_SESSION_TOKEN": creds["SessionToken"],
        "AWS_DEFAULT_REGION": region, "AWS_REGION": region, "AWS_EC2_METADATA_DISABLED": "true",
        "AWS_CONFIG_FILE": os.devnull, "AWS_SHARED_CREDENTIALS_FILE": os.devnull,
    })
    return env


def assume(role, session, external_id=None, seconds=SESSION_SECONDS):
    args = ["sts", "assume-role", "--role-arn", role, "--role-session-name", session, "--duration-seconds", str(seconds)]
    if external_id:
        args += ["--external-id", external_id]
    return aws(args)["Credentials"]


def scan(table, scan_id, key_arn):
    job = table.get("job#" + scan_id)
    if not job:
        raise Stop("The scan's job was not found; start the scan again.")
    try:
        table.update("scan#" + scan_id, {"status": "running", "startedAt": iso(now())}, expect_status="queued")
    except AwsError as e:
        if e.code == "ConditionalCheckFailedException":
            raise Duplicate()
        raise
    session = "ltm-waiq-" + scan_id[:8]

    # 2. The role must refuse a request without the external ID (CLM-WAF-317).
    try:
        assume(job["roleArn"], session, None, 900)
    except AwsError:
        precheck = "refused without the external ID"
    else:
        raise Stop("The role can be assumed without the external ID, so nothing was read. Use the setup template, whose trust policy requires the external ID, and run the scan again.")

    # 3. The client's session, at most one hour (CLM-WAF-318).
    try:
        creds = assume(job["roleArn"], session, job["externalId"])
    except AwsError as e:
        raise Stop("LTM's scan role could not assume the role (%s). Check that the setup stack finished, that the role ARN is the stack's output, and that the authorisation is the one the template was made for." % e.code)
    granted = now()
    expires = session_end(creds.get("Expiration"), granted)

    # 4. The collector, unchanged, with the client's session only.
    work = tempfile.mkdtemp(prefix="waiq-")
    out = os.path.join(work, "bundle.json")
    cmd = [sys.executable, os.path.join(HERE, "collect-aws.py"), "--out", out, "--engagement-key", job["engagementKey"], "--connector", "--time-budget", "1200"]
    if job.get("billing"):
        cmd.append("--billing")
    p = subprocess.run(cmd, env=client_env(creds, job.get("homeRegion") or "us-east-1"), timeout=1500)
    del creds
    if p.returncode != 0 or not os.path.exists(out):
        raise Stop("The collector could not start in the client's account: reading the account or its Regions was refused. Check the home Region and the role's permissions.")
    with open(out) as f:
        bundle = json.load(f)
    os.unlink(out)

    # 5. The authorised account, LTM's signature, and the hand-over.
    if bundle.get("collectedBy") != "connector" or bundle.get("cloud") != "aws":
        raise Stop("The collector wrote an unexpected bundle.")
    if bundle.get("scope", {}).get("hash") != job["scopeHash"]:
        raise Stop("The role is in a different account from the one the client authorised, so the bundle was discarded.")
    log = bundle.pop("log", [])
    msg = os.path.join(work, "message")
    with open(msg, "wb") as f:
        f.write(("%s:v1\n%s\n%s" % (SIGNATURE_FORMAT, scan_id, bundle["digest"])).encode("utf-8"))
    signed = aws(["kms", "sign", "--key-id", key_arn, "--message", "fileb://" + msg, "--message-type", "RAW", "--signing-algorithm", "ECDSA_SHA_256"])
    os.unlink(msg)
    bundle["signature"] = {"format": SIGNATURE_FORMAT, "version": 1, "scanId": scan_id, "keyId": signed["KeyId"], "algorithm": "ECDSA_SHA_256", "value": signed["Signature"]}
    done = now()
    table.put({"pk": "bundle#" + scan_id, "bundle": json.dumps(bundle, sort_keys=True, separators=(",", ":")), "createdAt": iso(done),
               "expiresAt": epoch(done + datetime.timedelta(hours=BUNDLE_HOURS))})

    # 6. The scan record: what was done, never what was read.
    states = [s["status"] for s in bundle["signals"]]
    counts = {k: states.count(k) for k in ("collected", "partial", "not-permitted", "not-enabled", "error")}
    table.update("scan#" + scan_id, {
        "status": "complete", "finishedAt": iso(done), "precheck": precheck,
        "accessGrantedAt": iso(granted), "accessExpiresAt": expires,
        "collector": "%s %s" % (bundle["collector"]["name"], bundle["collector"]["version"]),
        "permissions": bundle["permissions"], "counts": counts, "rulesRun": [s["rule"] for s in bundle["signals"]],
        "calls": [{"rule": c["rule"], "call": c["call"], "outcome": c["outcome"], "count": c["count"]} for c in log],
        "digest": bundle["digest"], "bundleHeld": True,
    }, expect_status="running")


def session_end(value, granted):
    """When the client's session expires, as STS states it; at most an hour after it was granted (CLM-WAF-318)."""
    latest = granted + datetime.timedelta(seconds=SESSION_SECONDS)
    try:
        t = datetime.datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        t = t.astimezone(datetime.timezone.utc).replace(tzinfo=None, microsecond=0) if t.tzinfo else t
        return iso(min(t, latest))
    except ValueError:
        return iso(latest)


def main():
    scan_id = os.environ.get("WAIQ_SCAN_ID", "")
    table_name, key_arn = os.environ.get("WAIQ_TABLE", ""), os.environ.get("WAIQ_SIGNING_KEY_ARN", "")
    if not re.match(r"^[0-9a-f-]{36}$", scan_id) or not table_name or not key_arn:
        sys.stderr.write("WAIQ_SCAN_ID, WAIQ_TABLE and WAIQ_SIGNING_KEY_ARN are needed.\n")
        return 2
    table = Table(table_name, None)
    try:
        scan(table, scan_id, key_arn)
        sys.stderr.write("Scan %s complete.\n" % scan_id)
        code = 0
    except Duplicate:
        sys.stderr.write("Scan %s is already being run; nothing done.\n" % scan_id)
        return 0
    except (Stop, AwsError, subprocess.TimeoutExpired, OSError, ValueError, KeyError) as e:
        reason = str(e) if isinstance(e, Stop) else ("The scan failed (%s)." % (e.code if isinstance(e, AwsError) else type(e).__name__))
        sys.stderr.write("Scan %s failed: %s\n" % (scan_id, reason))
        try:
            table.update("scan#" + scan_id, {"status": "failed", "finishedAt": iso(now()), "reason": reason[:300]})
        except Exception:   # the scan record keeps "running" and the page reports the build's own end
            pass
        code = 1
    try:
        table.delete("job#" + scan_id)
    except Exception:       # the job's time to live removes it
        pass
    return code


if __name__ == "__main__":
    sys.exit(main())
