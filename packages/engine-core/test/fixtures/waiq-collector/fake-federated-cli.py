#!/usr/bin/env python3
"""A stand-in for the Azure CLI and gcloud in the live connector tests (W6b). Installed as "az" or "gcloud".

Sign-in commands are checked against the token from the stand-in AWS CLI: az login takes it as --federated-token;
gcloud auth login reads it through the credential configuration's token file. A sign-in that matches the client's
setup (WAIQ_FED: {"app", "tenant", "audience", "serviceAccount", "propagating": n, "unassigned": n, "refuse": bool}) writes login.json in
the CLI's own folder (AZURE_CONFIG_DIR or CLOUDSDK_CONFIG); sign-out removes it.

Every other call is the collector's: it is logged to WAIQ_CALLLOG with whether the CLI was signed in and whether any AWS
credential was in reach, then answered by the collector stand-in (fake-az.py or fake-cli.py) from WAIQ_FIXTURE.
"""
import base64, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
tool = os.path.basename(sys.argv[0])
argv = sys.argv[1:]
folder = os.environ.get("AZURE_CONFIG_DIR" if tool == "az" else "CLOUDSDK_CONFIG", "")
cfg = json.loads(os.environ.get("WAIQ_FED", "{}"))
aws_in_reach = any(k in os.environ for k in ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN", "AWS_CONTAINER_CREDENTIALS_RELATIVE_URI", "AWS_PROFILE"))


def log(entry):
    with open(os.environ["WAIQ_CALLLOG"], "a") as f:
        f.write(json.dumps(dict(entry, tool=tool, awsInReach=aws_in_reach, folder=bool(folder))) + "\n")


def claims(token):
    part = token.split(".")[1]
    return json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4)))


def opt(name):
    for i, a in enumerate(argv):
        if a == name and i + 1 < len(argv):
            return argv[i + 1]
        if a.startswith(name + "="):
            return a.split("=", 1)[1]
    return None


def signed_in(who):
    with open(os.path.join(folder, "login.json"), "w") as f:
        json.dump({"as": who}, f)


def trusted(c):
    """The client's trust: LTM's issuer, LTM's scan role as subject, and this provider's audience."""
    return c.get("iss") == os.environ["WAIQ_ISSUER"] and c.get("sub") == os.environ["WAIQ_SCAN_ROLE"] and c.get("aud") == cfg["audience"]


if tool == "az" and argv[:1] == ["login"]:
    c = claims(opt("--federated-token"))
    log({"cli": "login", "username": opt("--username"), "tenant": opt("--tenant"), "servicePrincipal": "--service-principal" in argv, "claims": c})
    counter = os.path.join(os.path.dirname(os.environ["WAIQ_CALLLOG"]), "propagating")
    left = int(open(counter).read()) if os.path.exists(counter) else cfg.get("propagating", 0)
    if left > 0:
        open(counter, "w").write(str(left - 1))
        if cfg.get("propagatingCode") == "AADSTS700016":
            sys.stderr.write("ERROR: AADSTS700016: Application with identifier '%s' was not found in the directory.\n" % opt("--username"))
        else:
            sys.stderr.write("ERROR: AADSTS70021: No matching federated identity record found for presented assertion. Assertion Issuer: '%s'.\n" % c.get("iss"))
        sys.exit(1)
    if cfg.get("refuse") or not trusted(c) or opt("--username") != cfg["app"] or opt("--tenant") != cfg["tenant"]:
        sys.stderr.write("ERROR: AADSTS700213: No matching federated identity record found for presented assertion subject '%s'.\n" % c.get("sub"))
        sys.exit(1)
    signed_in(opt("--username"))
    sys.exit(0)
if tool == "gcloud" and argv[:2] == ["auth", "login"]:
    conf = json.load(open(opt("--cred-file")))
    token = open(conf["credential_source"]["file"]).read()
    c = claims(token)
    log({"cli": "auth login", "config": conf, "claims": c})
    sa = conf.get("service_account_impersonation_url", "").split("serviceAccounts/")[-1].split(":")[0]
    if cfg.get("refuse") or not trusted(c) or conf["audience"] != cfg["audience"].replace("https:", "") or sa != cfg["serviceAccount"]:
        sys.stderr.write("ERROR: (gcloud.auth.login) There was a problem refreshing your current auth tokens: invalid_grant\n")
        sys.exit(1)
    signed_in(sa)
    sys.exit(0)
if (tool == "az" and argv[:1] == ["logout"]) or (tool == "gcloud" and argv[:2] == ["auth", "revoke"]):
    log({"cli": " ".join(argv[:2] if tool == "gcloud" else argv[:1])})
    if folder and os.path.exists(os.path.join(folder, "login.json")):
        os.unlink(os.path.join(folder, "login.json"))
    sys.exit(0)

who = json.load(open(os.path.join(folder, "login.json")))["as"] if folder and os.path.exists(os.path.join(folder, "login.json")) else None
if tool == "az" and argv[:2] == ["account", "list"]:
    # The connector's check that the role assignment applies: "unassigned": n answers no subscription n times.
    log({"cli": "account list", "signedInAs": who})
    counter = os.path.join(os.path.dirname(os.environ["WAIQ_CALLLOG"]), "unassigned")
    left = int(open(counter).read()) if os.path.exists(counter) else cfg.get("unassigned", 0)
    if left > 0:
        open(counter, "w").write(str(left - 1))
    print(0 if who is None or left > 0 else cfg.get("subscriptions", 2))
    sys.exit(0)
words = [a for a in argv if not a.startswith("-")][:3]
log({"cli": " ".join(words), "signedInAs": who})
if who is None:
    sys.stderr.write("ERROR: Please run 'az login' to setup account.\n" if tool == "az" else "ERROR: (gcloud) You do not currently have an active account selected.\n")
    sys.exit(1)
env = dict(os.environ, WAIQ_CALLLOG=os.environ["WAIQ_CALLLOG"] + ".collector")
fake = "fake-az.py" if tool == "az" else "fake-cli.py"
sys.exit(subprocess.run([sys.executable, os.path.join(HERE, fake)] + argv, env=env).returncode)
