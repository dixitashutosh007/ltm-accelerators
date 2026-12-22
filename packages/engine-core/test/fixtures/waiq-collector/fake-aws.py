#!/usr/bin/env python3
"""A stand-in for the AWS CLI in the collector tests: answers from a fixture file and logs every call.

WAIQ_FIXTURE: JSON {"responses": {key: reply}}; keys tried in order "svc op@region|args", "svc op|args", "svc op@region",
"svc op~text" (the arguments contain text), "svc op". A reply is {"out": obj}, {"err": "Code"} or {"throttle": n, "out": obj} (throttled n times first).
Unlisted calls answer {}. WAIQ_CALLLOG: a file each call is appended to, one JSON line per call.
"""
import json, os, sys

argv = sys.argv[1:]
service, op, rest = argv[0], argv[1], argv[2:]
region, args, i = None, [], 0
while i < len(rest):
    if rest[i] == "--output":
        i += 2
        continue
    if rest[i] == "--region":
        region = rest[i + 1]
        i += 2
        continue
    args.append(rest[i])
    i += 1
cli = "%s %s" % (service, op)
with open(os.environ["WAIQ_CALLLOG"], "a") as f:
    f.write(json.dumps({"cli": cli, "region": region, "args": args}) + "\n")
fx = json.load(open(os.environ["WAIQ_FIXTURE"]))["responses"]
a = " ".join(args)
reply = None
for k in (cli + "@" + str(region) + "|" + a, cli + "|" + a, cli + "@" + str(region)):
    if k in fx:
        reply = fx[k]
        break
if reply is None:   # "svc op~text": the arguments contain text (for long JSON arguments such as a cost filter)
    reply = next((fx[k] for k in fx if k.startswith(cli + "~") and k[len(cli) + 1:] in a), None)
if reply is None and cli in fx:
    reply = fx[cli]
reply = reply if reply is not None else {"out": {}}
if "throttle" in reply:
    counter = os.environ["WAIQ_CALLLOG"] + ".throttle"
    n = int(open(counter).read()) if os.path.exists(counter) else 0
    if n < reply["throttle"]:
        open(counter, "w").write(str(n + 1))
        sys.stderr.write("An error occurred (ThrottlingException) when calling the %s operation: Rate exceeded\n" % op)
        sys.exit(254)
if "err" in reply:
    sys.stderr.write("An error occurred (%s) when calling the %s operation: fixture\n" % (reply["err"], op))
    sys.exit(254)
sys.stdout.write(json.dumps(reply["out"]))
