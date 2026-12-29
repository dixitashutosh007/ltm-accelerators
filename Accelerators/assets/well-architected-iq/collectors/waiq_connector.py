"""LTM Well-Architected IQ live connector: what the AWS, Azure and Google Cloud scan jobs share (W6a, W6b).

The scan jobs (connector-aws.py, connector-azure.py, connector-gcp.py) import this file. It holds:
  * the scan table (DynamoDB, through the AWS CLI): the job to run, the scan record and the signed bundle;
  * the start of a scan (the job is read, and the record moves from queued to running exactly once);
  * the token from AWS outbound identity federation that the Azure and Google Cloud jobs sign in with (CLM-WAF-324,
    328, 329): signed with RS256, for one audience, for 30 minutes;
  * the end of a scan: the bundle must be for the authorised scope; it is signed with LTM's KMS key and held for the
    consultant's page, and the record keeps what was done, never what was read;
  * the failure path: only safe reasons and provider error codes are recorded, never provider messages.

Python 3 standard library and the AWS CLI only. Design: LTM Well-Architected IQ W6-DESIGN.md, sections 11 and 13.
"""
import base64
import datetime
import json
import os
import re
import subprocess
import sys
import tempfile

SIGNATURE_FORMAT = "waiq-connector-signature"
BUNDLE_HOURS = 24
TOKEN_SECONDS = 1800   # covers the collector's 20-minute budget; the scan role may ask for no longer (W6-DESIGN M1)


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


def without_aws():
    """This build's environment with every AWS_ setting removed, including the container credentials CodeBuild
    provides: a collector for another cloud can read nothing in AWS."""
    env = {k: v for k, v in os.environ.items() if not k.startswith("AWS_")}
    env.update({"AWS_EC2_METADATA_DISABLED": "true", "AWS_CONFIG_FILE": os.devnull, "AWS_SHARED_CREDENTIALS_FILE": os.devnull})
    return env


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


# --------------------------------------------------------------------------- a scan's start, sign-in token and end

def begin(table, scan_id):
    """The scan's job, once the scan record has moved from queued to running (only one build can do that)."""
    job = table.get("job#" + scan_id)
    if not job:
        raise Stop("The scan's job was not found; start the scan again.")
    # DynamoDB removes expired items only within a few days (CLM-WAF-354): an expired job is refused here.
    if int(job.get("expiresAt") or 0) and int(job["expiresAt"]) < epoch(now()):
        raise Stop("The scan's job has expired; start the scan again.")
    try:
        table.update("scan#" + scan_id, {"status": "running", "startedAt": iso(now())}, expect_status="queued")
    except AwsError as e:
        if e.code == "ConditionalCheckFailedException":
            raise Duplicate()
        raise
    return job


def web_identity_token(audience):
    """A token from AWS outbound identity federation for one audience: subject LTM's scan role, RS256, 30 minutes
    (CLM-WAF-328, 329). Returns the token and when it expires (the token's own exp claim)."""
    region = os.environ.get("AWS_REGION") or os.environ.get("AWS_DEFAULT_REGION") or "ap-south-1"
    try:
        out = aws(["sts", "get-web-identity-token", "--audience", audience, "--signing-algorithm", "RS256",
                   "--duration-seconds", str(TOKEN_SECONDS), "--region", region, "--endpoint-url", "https://sts.%s.amazonaws.com" % region])
    except AwsError as e:
        raise Stop("LTM's scan role could not get its sign-in token (%s). Outbound identity federation may be off in LTM's AWS account." % e.code)
    token = out.get("WebIdentityToken") or ""
    try:
        part = token.split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4)))
        expires = datetime.datetime.fromtimestamp(int(claims["exp"]), datetime.timezone.utc).replace(tzinfo=None)
    except (IndexError, ValueError, KeyError, TypeError):
        raise Stop("LTM's scan role received a sign-in token it could not read.")
    return token, iso(expires)


def finish(table, scan_id, key_arn, bundle, job, cloud, access, work, wrong_scope):
    """Checks the bundle is for the authorised scope, signs it, holds it for the page and completes the record."""
    if bundle.get("collectedBy") != "connector" or bundle.get("cloud") != cloud:
        raise Stop("The collector wrote an unexpected bundle.")
    if bundle.get("scope", {}).get("hash") != job["scopeHash"]:
        raise Stop(wrong_scope)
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
    states = [s["status"] for s in bundle["signals"]]
    counts = {k: states.count(k) for k in ("collected", "partial", "not-permitted", "not-enabled", "error")}
    record = dict(access)
    record.update({
        "status": "complete", "finishedAt": iso(done),
        "collector": "%s %s" % (bundle["collector"]["name"], bundle["collector"]["version"]),
        "permissions": bundle["permissions"], "counts": counts, "rulesRun": [s["rule"] for s in bundle["signals"]],
        "calls": [{"rule": c["rule"], "call": c["call"], "outcome": c["outcome"], "count": c["count"]} for c in log],
        "digest": bundle["digest"], "bundleHeld": True,
    })
    table.update("scan#" + scan_id, record, expect_status="running")


def collect(script, args, env, out):
    """Runs a collector, unchanged, and returns its bundle; None if it did not write one."""
    p = subprocess.run([sys.executable, script, "--out", out, "--connector", "--time-budget", "1200"] + args, env=env, timeout=1500)
    if p.returncode != 0 or not os.path.exists(out):
        return None
    with open(out) as f:
        bundle = json.load(f)
    os.unlink(out)
    return bundle


def run(scan):
    """The build's entry point: runs scan(table, scan_id, key_arn), records a failure, and always deletes the job."""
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
