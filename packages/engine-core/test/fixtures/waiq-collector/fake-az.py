#!/usr/bin/env python3
"""A stand-in for the Azure CLI in the collector tests: answers from a fixture file and logs every call.

Keys: "graph query#<name>" (the name is the '// waiq:<name>' line the collector puts first in each query),
"rest get#<name>", and for other commands the words before the first option, then "|" and the options
("monitor diagnostic-settings subscription list|--subscription s1"), falling back to the words alone.
A reply is {"out": obj}, {"err": "Code"} or {"throttle": n, "out": obj}. Unlisted calls answer {"data": [{}]}.
"""
import json, os, re, sys

argv = [a for a in sys.argv[1:]]
if "--output" in argv:
    i = argv.index("--output")
    del argv[i:i + 2]
words = []
for a in argv:
    if a.startswith("-"):
        break
    words.append(a)
rest = argv[len(words):]
if words[:2] == ["graph", "query"]:
    q = rest[rest.index("-q") + 1]
    name = "graph query#" + re.search(r"// waiq:([\w-]+)", q).group(1)
    page = rest[rest.index("--skip-token") + 1] if "--skip-token" in rest else None
    keys = [name + "|" + page] if page else [name]   # a later page is keyed by its skip token
    log = {"cli": name, "query": q, "options": [x for x in rest if x in ("--management-groups", "--skip-token")]}
elif words[:1] == ["rest"]:
    url = rest[rest.index("--url") + 1]
    name = "conditional-access" if "conditionalAccess/policies" in url else "security-defaults" if "SecurityDefaults" in url else \
        "budgets" if "Consumption/budgets" in url else "anomaly-alerts" if "scheduledActions" in url else \
        "deployments" if "/deployments?" in url else "rai-policies" if "/raiPolicies?" in url else \
        "federated-credentials" if "/federatedIdentityCredentials?" in url else "unknown"
    keys = ["rest get#" + name]
    log = {"cli": keys[0], "method": rest[rest.index("--method") + 1], "url": url}
else:
    cli = " ".join(words)
    keys = [cli + "|" + " ".join(rest), cli]
    log = {"cli": cli, "args": rest}
with open(os.environ["WAIQ_CALLLOG"], "a") as f:
    f.write(json.dumps(log) + "\n")
fx = json.load(open(os.environ["WAIQ_FIXTURE"]))["responses"]
reply = next((fx[k] for k in keys if k in fx), {"out": {"data": [{}]}})
if "throttle" in reply:
    counter = os.environ["WAIQ_CALLLOG"] + ".throttle"
    n = int(open(counter).read()) if os.path.exists(counter) else 0
    if n < reply["throttle"]:
        open(counter, "w").write(str(n + 1))
        sys.stderr.write("ERROR: (TooManyRequests) Too many requests\n")
        sys.exit(1)
if "err" in reply:
    sys.stderr.write("ERROR: (%s) fixture\n" % reply["err"])
    sys.exit(1)
sys.stdout.write(json.dumps(reply["out"]))
