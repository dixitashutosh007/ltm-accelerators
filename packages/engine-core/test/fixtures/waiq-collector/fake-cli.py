#!/usr/bin/env python3
"""A stand-in for gcloud and the OCI CLI in the collector tests: answers from a fixture file and logs every call.

Keys: the words before the first option, then "|" and the remaining arguments ("compute firewall-rules list|--project=p1"),
falling back to the words alone. Output-format flags are ignored. A reply is {"out": obj}, {"err": "text"} (written
to stderr with exit 1) or {"throttle": n, "out": obj}, which fails n times first. Unlisted calls answer [].
"""
import json, os, sys

argv = [a for a in sys.argv[1:] if a not in ("--format=json", "--quiet")]
words = []
for a in argv:
    if a.startswith("-"):
        break
    words.append(a)
opts = argv[len(words):]
fx = json.load(open(os.environ["WAIQ_FIXTURE"]))["responses"]
# gcloud takes positional arguments after the command (a project id, a constraint name): try the longest command first.
cli, rest, reply = " ".join(words), opts, {"out": []}
for i in range(len(words), 0, -1):
    c, r = " ".join(words[:i]), words[i:] + opts
    hit = next((fx[k] for k in (c + "|" + " ".join(r), c) if k in fx), None)
    if hit is not None:
        cli, rest, reply = c, r, hit
        break
with open(os.environ["WAIQ_CALLLOG"], "a") as f:
    f.write(json.dumps({"tool": os.path.basename(sys.argv[0]), "cli": cli, "args": rest}) + "\n")
if "throttle" in reply:
    counter = os.environ["WAIQ_CALLLOG"] + ".throttle"
    n = int(open(counter).read()) if os.path.exists(counter) else 0
    if n < reply["throttle"]:
        open(counter, "w").write(str(n + 1))
        sys.stderr.write(reply.get("throttleText", "ERROR: RESOURCE_EXHAUSTED: Quota exceeded\n"))
        sys.exit(1)
if "err" in reply:
    sys.stderr.write(reply["err"] + "\n")
    sys.exit(1)
sys.stdout.write(json.dumps(reply["out"]))
