#!/usr/bin/env python3
"""A stand-in for the AWS CLI in the live connector tests (W6a): the scan table, STS, KMS and, for every other call, the
collector stand-in fake-aws.py.

Each call is logged to WAIQ_CALLLOG as one JSON line with the identity it was made with: "client" (the client's session
keys), "ltm" (the build's own credentials, CodeBuild's container credentials) or "none". The collector's calls are passed
to fake-aws.py, which answers from WAIQ_FIXTURE.

WAIQ_DDB      the scan table: a JSON file {"table": name, "items": {pk: DynamoDB-typed item}}
WAIQ_STS      JSON {"externalId": "...", "withoutExternalId": false, "refuse": false, "expiration": "...Z"}
WAIQ_WIT      JSON {"refuse": false}: sts get-web-identity-token (W6b), with WAIQ_ISSUER and WAIQ_SCAN_ROLE as iss and sub
WAIQ_KMS_PEM  the private key standing in for LTM's KMS key; WAIQ_KMS_KEY_ID its key ARN
"""
import json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[1:]
service, op, rest = argv[0], argv[1], argv[2:]


def identity():
    key = os.environ.get("AWS_ACCESS_KEY_ID", "")
    if key.startswith("ASIACLIENT"):
        return "client"
    if key:
        return "other"
    return "ltm" if os.environ.get("AWS_CONTAINER_CREDENTIALS_RELATIVE_URI") else "none"


def opts(args):
    o, i = {}, 0
    while i < len(args):
        if args[i].startswith("--"):
            if i + 1 < len(args) and not args[i + 1].startswith("--"):
                o[args[i][2:]] = args[i + 1]
                i += 2
                continue
            o[args[i][2:]] = True
        i += 1
    return o


def arg_json(v):
    if v.startswith("file://"):
        with open(v[7:]) as f:
            return json.load(f)
    return json.loads(v)


def fail(code, msg="fixture"):
    sys.stderr.write("An error occurred (%s) when calling the %s operation: %s\n" % (code, op, msg))
    sys.exit(254)


def reply(obj):
    sys.stdout.write(json.dumps(obj))
    sys.exit(0)


o = opts(rest)
if service not in ("dynamodb", "kms") and (service, op) not in (("sts", "assume-role"), ("sts", "get-web-identity-token")):
    # The collector's own calls: log the identity, then answer as the collector tests do.
    with open(os.environ["WAIQ_CALLLOG"], "a") as f:
        f.write(json.dumps({"cli": "%s %s" % (service, op), "identity": identity(), "containerCredentials": "AWS_CONTAINER_CREDENTIALS_RELATIVE_URI" in os.environ}) + "\n")
    env = dict(os.environ, WAIQ_CALLLOG=os.environ["WAIQ_CALLLOG"] + ".collector")
    sys.exit(subprocess.run([sys.executable, os.path.join(HERE, "fake-aws.py")] + argv, env=env).returncode)

logged = {"cli": "%s %s" % (service, op), "identity": identity(), "containerCredentials": "AWS_CONTAINER_CREDENTIALS_RELATIVE_URI" in os.environ}
if (service, op) == ("sts", "get-web-identity-token"):
    logged.update({"audience": o.get("audience"), "signingAlgorithm": o.get("signing-algorithm"), "durationSeconds": o.get("duration-seconds"),
                   "region": o.get("region"), "endpoint": o.get("endpoint-url")})
elif service == "sts":
    logged["externalId"] = o.get("external-id")
    logged["durationSeconds"] = o.get("duration-seconds")
    logged["sessionName"] = o.get("role-session-name")
with open(os.environ["WAIQ_CALLLOG"], "a") as f:
    f.write(json.dumps(logged) + "\n")

if (service, op) == ("sts", "assume-role"):
    cfg = json.loads(os.environ.get("WAIQ_STS", "{}"))
    if cfg.get("refuse"):
        fail("AccessDenied", "User: arn:aws:sts::000000000000:assumed-role/ltm-scan/x is not authorized to perform: sts:AssumeRole on resource: %s" % o.get("role-arn"))
    if "external-id" not in o and not cfg.get("withoutExternalId"):
        fail("AccessDenied")
    if "external-id" in o and o["external-id"] != cfg.get("externalId"):
        fail("AccessDenied")
    reply({"Credentials": {"AccessKeyId": "ASIACLIENTEXAMPLE", "SecretAccessKey": "client-secret", "SessionToken": "client-token",
                           "Expiration": cfg.get("expiration", "2026-12-20T10:00:00+00:00")},
           "AssumedRoleUser": {"AssumedRoleId": "AROAEXAMPLE:" + o.get("role-session-name", ""), "Arn": "arn:aws:sts::123456789012:assumed-role/x/y"}})

if (service, op) == ("sts", "get-web-identity-token"):
    # Outbound identity federation (W6b): an unsigned stand-in JWT with the claims AWS STS puts in a real one.
    import base64, datetime
    if json.loads(os.environ.get("WAIQ_WIT", "{}")).get("refuse"):
        fail("OutboundWebIdentityFederationDisabledException")
    t0 = datetime.datetime.strptime(os.environ["WAIQ_NOW"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=datetime.timezone.utc)
    iat = int(t0.timestamp())
    claims = {"iss": os.environ["WAIQ_ISSUER"], "aud": o["audience"], "sub": os.environ["WAIQ_SCAN_ROLE"], "iat": iat, "exp": iat + int(o.get("duration-seconds", "300"))}
    enc = lambda x: base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip("=")
    reply({"WebIdentityToken": "%s.%s.c2ln" % (enc({"alg": o.get("signing-algorithm"), "typ": "JWT"}), enc(claims)), "Expiration": iat + int(o.get("duration-seconds", "300"))})

if (service, op) == ("kms", "sign"):
    if o.get("key-id") != os.environ["WAIQ_KMS_KEY_ID"] or o.get("message-type") != "RAW" or o.get("signing-algorithm") != "ECDSA_SHA_256":
        fail("ValidationException")
    msg = o["message"]
    assert msg.startswith("fileb://"), msg
    sig = subprocess.run(["node", "-e", "const c=require('crypto'),f=require('fs');process.stdout.write(c.sign('sha256',f.readFileSync(process.argv[1]),f.readFileSync(process.argv[2],'utf8')).toString('base64'))",
                          msg[8:], os.environ["WAIQ_KMS_PEM"]], capture_output=True, text=True, check=True).stdout
    reply({"KeyId": os.environ["WAIQ_KMS_KEY_ID"], "Signature": sig, "SigningAlgorithm": "ECDSA_SHA_256"})

# ------------------------------------------------------------------ the scan table
path = os.environ["WAIQ_DDB"]
with open(path) as f:
    db = json.load(f)
if o.get("table-name") != db["table"]:
    fail("ResourceNotFoundException")
items = db["items"]
if os.environ.get("WAIQ_DDB_FAIL") == op:
    fail("InternalServerError")


def save():
    with open(path, "w") as f:
        json.dump(db, f, indent=1, sort_keys=True)


def pk_of(key):
    return key["pk"]["S"]


if op == "get-item":
    item = items.get(pk_of(arg_json(o["key"])))
    reply({"Item": item} if item else {})
if op == "put-item":
    item = arg_json(o["item"])
    items[item["pk"]["S"]] = item
    save()
    reply({})
if op == "delete-item":
    items.pop(pk_of(arg_json(o["key"])), None)
    save()
    reply({})
if op == "update-item":
    pk = pk_of(arg_json(o["key"]))
    names = arg_json(o["expression-attribute-names"]) if "expression-attribute-names" in o else {}
    values = arg_json(o["expression-attribute-values"]) if "expression-attribute-values" in o else {}
    item = items.get(pk)
    cond = o.get("condition-expression")
    if cond:
        left, right = [x.strip() for x in cond.split("=")]
        if item is None or item.get(names[left]) != values[right]:
            fail("ConditionalCheckFailedException", "The conditional request failed")
    item = item or {"pk": {"S": pk}}
    expr = o["update-expression"]
    set_part, _, remove_part = expr.partition(" REMOVE ")
    assert set_part.startswith("SET "), expr
    for clause in set_part[4:].split(","):
        n, v = [x.strip() for x in clause.split("=")]
        item[names[n]] = values[v]
    for n in [x.strip() for x in remove_part.split(",") if x.strip()]:
        item.pop(names[n], None)
    items[pk] = item
    save()
    reply({})
fail("UnknownOperation")
