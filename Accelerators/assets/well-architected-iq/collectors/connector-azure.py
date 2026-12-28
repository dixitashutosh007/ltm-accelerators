#!/usr/bin/env python3
"""LTM Well-Architected IQ live connector for Microsoft Azure: the scan job (W6b).

LTM runs this file, unchanged, in an AWS CodeBuild build in LTM's own AWS account (Mumbai, ap-south-1): one build per
scan. It is published beside the collector so that the client's security team can read exactly what LTM runs.

  1. Reads the scan's job from LTM's scan table: the client's tenant and the app registration their setup script made,
     whether the billing checks were authorised, and the engagement key that hashes the tenant id.
  2. Gets a token from AWS outbound identity federation for the Entra audience api://AzureADTokenExchange. Its subject is
     LTM's scan role, the one subject the app's federated credential trusts (CLM-WAF-324, 325, 331). No secret is used.
  3. Signs the Azure CLI in as the client's app with that token (az login --federated-token, CLM-WAF-335), in a
     configuration folder of its own. A credential created minutes before can take time to propagate (CLM-WAF-331), so a
     refusal saying so is retried for up to five minutes.
  4. Runs collect-azure.py, unchanged, as that app only: the collector's environment has no AWS settings or credentials.
  5. Checks that the bundle is for the tenant the client authorised, signs its digest with LTM's KMS key, and leaves the
     signed bundle in the scan table for the consultant's page to collect (deleted when collected, at most 24 hours).
  6. Signs the Azure CLI out and deletes its folder, then records the outcome as the AWS job does.

Python 3 standard library, the AWS CLI and the Azure CLI only; the code the three scan jobs share is in waiq_connector.py
beside this file. Design: LTM Well-Architected IQ W6-DESIGN.md, sections 11 and 13.
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time

from waiq_connector import Stop, begin, collect, finish, iso, now, run, web_identity_token, without_aws

HERE = os.path.dirname(os.path.abspath(__file__))
AUDIENCE = "api://AzureADTokenExchange"
GUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
PROPAGATION_SECONDS = 300
PROPAGATION_WAIT = int(os.environ.get("WAIQ_PROPAGATION_WAIT", "30"))   # tests shorten the wait


def az_env(folder):
    env = without_aws()
    env.update({"AZURE_CONFIG_DIR": folder, "AZURE_CORE_COLLECT_TELEMETRY": "false", "AZURE_CORE_NO_COLOR": "true"})
    return env


def sign_in(job, token, env):
    """az login as the client's app with LTM's token. Only the AADSTS code of a refusal is kept."""
    deadline = time.monotonic() + PROPAGATION_SECONDS
    while True:
        p = subprocess.run(["az", "login", "--service-principal", "--username", job["clientId"], "--tenant", job["tenantId"],
                            "--federated-token", token, "--allow-no-subscriptions", "--output", "none"],
                           capture_output=True, text=True, timeout=120, env=env)
        if p.returncode == 0:
            return
        m = re.search(r"\b(AADSTS\d+)\b", p.stderr)
        code = m.group(1) if m else "CliError"
        if code == "AADSTS70021" and time.monotonic() < deadline:   # the federated credential is still propagating
            time.sleep(PROPAGATION_WAIT)
            continue
        raise Stop("LTM's connector could not sign in to the client's tenant as the scan app (%s). Check that the setup script finished, "
                   "and that the tenant and app ids are the ones it printed." % code)


def scan(table, scan_id, key_arn):
    job = begin(table, scan_id)
    if not GUID.match(str(job.get("tenantId", ""))) or not GUID.match(str(job.get("clientId", ""))):
        raise Stop("The scan's job does not name a tenant and an app.")
    token, token_expires = web_identity_token(AUDIENCE)
    work = tempfile.mkdtemp(prefix="waiq-")
    folder = os.path.join(work, "azure")
    os.mkdir(folder, 0o700)
    env = az_env(folder)
    try:
        sign_in(job, token, env)
        del token
        granted = now()
        args = ["--engagement-key", job["engagementKey"]] + (["--billing"] if job.get("billing") else [])
        bundle = collect(os.path.join(HERE, "collect-azure.py"), args, env, os.path.join(work, "bundle.json"))
    finally:
        subprocess.run(["az", "logout"], capture_output=True, timeout=60, env=env)
        shutil.rmtree(folder, ignore_errors=True)
    ended = now()
    if bundle is None:
        raise Stop("The collector could not start in the client's tenant: reading the tenant was refused. Check the app's role assignment.")
    finish(table, scan_id, key_arn, bundle, job, "azure",
           {"precheck": "federated sign-in as the client's app; no secret held", "accessGrantedAt": iso(granted),
            "accessExpiresAt": token_expires, "accessEndedAt": iso(ended)}, work,
           "The app signed in to a different tenant from the one the client authorised, so the bundle was discarded.")


if __name__ == "__main__":
    sys.exit(run(scan))
