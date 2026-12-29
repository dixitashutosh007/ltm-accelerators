#!/usr/bin/env python3
"""A stand-in for the Azure CLI and gcloud as a client administrator would run them (W6c V9, V10): installed as "az" or
"gcloud" to run the setup and teardown scripts the scan API writes. It keeps what the script has created in
WAIQ_SETUP_STATE, logs every call to WAIQ_SETUP_LOG, and can refuse a step a few times as a new identity not yet visible
would (WAIQ_SETUP_FAIL: {"assign": n, "sa-binding": n}).
"""
import json, os, sys

tool = os.path.basename(sys.argv[0])
argv = sys.argv[1:]
state_file = os.environ["WAIQ_SETUP_STATE"]
state = json.load(open(state_file)) if os.path.exists(state_file) else {}
fails = json.loads(os.environ.get("WAIQ_SETUP_FAIL", "{}"))


def save():
    json.dump(state, open(state_file, "w"))


def log(kind, **extra):
    with open(os.environ["WAIQ_SETUP_LOG"], "a") as f:
        f.write(json.dumps(dict(extra, tool=tool, kind=kind, argv=argv)) + "\n")


def opt(name):
    for i, a in enumerate(argv):
        if a == name and i + 1 < len(argv):
            return argv[i + 1]
    return None


def refuse(step):
    used = state.setdefault("refused", {}).get(step, 0)
    if used < fails.get(step, 0):
        state["refused"][step] = used + 1
        save()
        log("refused", step=step)
        sys.exit(1)


words = " ".join(a for a in argv if not a.startswith("-"))[:80]
if tool == "az":
    if argv[:2] == ["account", "show"]:
        print("72f988bf-86f1-41af-91ab-2d7cd011db47")
    elif argv[:3] == ["ad", "app", "list"]:
        print(state.get("app", ""))
    elif argv[:3] == ["ad", "app", "create"]:
        state["app"] = "3f2e1d0c-9b8a-4776-8554-433221100fed"; log("create", what="app"); print(state["app"])
    elif argv[:3] == ["ad", "sp", "show"]:
        if "sp" not in state: sys.exit(1)
        print(state["sp"])
    elif argv[:3] == ["ad", "sp", "create"]:
        state["sp"] = "5e5e5e5e-0000-4000-8000-000000000001"; log("create", what="sp"); print(state["sp"])
    elif argv[:4] == ["ad", "app", "federated-credential", "show"]:
        sys.exit(0 if state.get("fic") else 1)
    elif argv[:4] == ["ad", "app", "federated-credential", "create"]:
        state["fic"] = True; log("create", what="federated-credential")
    elif argv[:3] == ["role", "definition", "list"]:
        print("/providers/role/1" if state.get("roledef") else "")
    elif argv[:3] == ["role", "definition", "create"]:
        state["roledef"] = True; log("create", what="role-definition")
    elif argv[:3] == ["role", "assignment", "create"]:
        refuse("assign"); state["assigned"] = True; log("grant", role=opt("--role"), scope=opt("--scope"))
    elif argv[:3] == ["role", "assignment", "delete"]:
        state.pop("assigned", None); log("revoke")
    elif argv[:3] == ["ad", "app", "delete"]:
        for k in ("app", "sp", "fic"): state.pop(k, None)
        log("delete", what="app")
    elif argv[:3] == ["role", "definition", "delete"]:
        state.pop("roledef", None); log("delete", what="role-definition")
    elif argv[:3] == ["ad", "signed-in-user", "show"]:
        print("admin-object-id")
    else:
        log("other", words=words)
else:
    if argv[:2] == ["projects", "describe"]:
        print("987654321098")
    elif argv[:3] == ["iam", "workload-identity-pools", "describe"]:
        if "pool" not in state: sys.exit(1)
        print(state["pool"])
    elif argv[:3] == ["iam", "workload-identity-pools", "create"]:
        state["pool"] = "ACTIVE"; log("create", what="pool")
    elif argv[:3] == ["iam", "workload-identity-pools", "undelete"]:
        state["pool"] = "ACTIVE"; log("undelete", what="pool")
    elif argv[:3] == ["iam", "workload-identity-pools", "delete"]:
        state["pool"] = "DELETED"; log("delete", what="pool")
    elif argv[:4] == ["iam", "workload-identity-pools", "providers", "describe"]:
        if "provider" not in state: sys.exit(1)
        print(state["provider"])
    elif argv[:4] == ["iam", "workload-identity-pools", "providers", "create-oidc"]:
        state["provider"] = "ACTIVE"; log("create", what="provider")
    elif argv[:3] == ["iam", "service-accounts", "describe"]:
        sys.exit(0 if state.get("sa") else 1)
    elif argv[:3] == ["iam", "service-accounts", "create"]:
        state["sa"] = True; log("create", what="service-account")
    elif argv[:3] == ["iam", "service-accounts", "delete"]:
        if not state.pop("sa", None): sys.exit(1)
        log("delete", what="service-account")
    elif argv[:3] == ["iam", "service-accounts", "add-iam-policy-binding"]:
        refuse("sa-binding"); log("grant", role=opt("--role"), condition=opt("--condition"))
    elif argv[:3] == ["iam", "roles", "describe"]:
        if "role" not in state: sys.exit(1)
        print("True" if state["role"] == "deleted" else "")
    elif argv[:3] == ["iam", "roles", "create"]:
        state["role"] = "active"; log("create", what="custom-role")
    elif argv[:3] == ["iam", "roles", "undelete"]:
        state["role"] = "active"; log("undelete", what="custom-role")
    elif argv[:2] == ["organizations", "add-iam-policy-binding"]:
        log("grant", role=opt("--role"), condition=opt("--condition"))
    elif argv[:2] == ["organizations", "remove-iam-policy-binding"]:
        log("revoke", role=opt("--role"), all="--all" in argv)
    else:
        log("other", words=words)
save()
