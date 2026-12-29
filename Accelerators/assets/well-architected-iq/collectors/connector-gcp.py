#!/usr/bin/env python3
"""LTM Well-Architected IQ live connector for Google Cloud: the scan job (W6b).

LTM runs this file, unchanged, in an AWS CodeBuild build in LTM's own AWS account (Mumbai, ap-south-1): one build per
scan. It is published beside the collector so that the client's security team can read exactly what LTM runs.

  1. Reads the scan's job from LTM's scan table: the client's organisation, the workload identity provider and the
     key-less service account their setup script made, whether the billing checks were authorised, and the engagement
     key that hashes the organisation id.
  2. Gets a token from AWS outbound identity federation for the client's provider. Its subject is LTM's scan role, the
     one subject the provider's attribute condition accepts (CLM-WAF-326, 338, 339). No secret is used.
  3. Signs gcloud in with a credential configuration that exchanges the token with Google's Security Token Service and
     impersonates the client's service account (gcloud auth login --cred-file, CLM-WAF-338). Impersonation is used
     because the Organizations API does not accept federated identities (CLM-WAF-340). gcloud gets a folder of its own.
  4. Runs collect-gcp.py, unchanged, for the authorised organisation only: the collector's environment has no AWS
     settings or credentials.
  5. Checks that the bundle is for the organisation the client authorised, signs its digest with LTM's KMS key, and
     leaves the signed bundle in the scan table for the consultant's page to collect (deleted when collected, at most
     24 hours).
  6. Removes gcloud's sign-in and deletes its folder and the token, then records the outcome as the AWS job does.
     gcloud cannot revoke a service account's token on the server (CLM-WAF-348): the configuration asks for tokens that
     last 30 minutes (CLM-WAF-349), so the record gives the end of the scan plus 30 minutes as when access expires.

Python 3 standard library, the AWS CLI and gcloud only; the code the three scan jobs share is in waiq_connector.py
beside this file. Design: LTM Well-Architected IQ W6-DESIGN.md, sections 11 and 13.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import timedelta

from waiq_connector import Stop, begin, collect, finish, iso, now, run, web_identity_token, without_aws

HERE = os.path.dirname(os.path.abspath(__file__))
SA = re.compile(r"^ltm-waiq-scan-[0-9a-f]{8}@[a-z][a-z0-9-]{4,28}[a-z0-9]\.iam\.gserviceaccount\.com$")
ID = re.compile(r"^[a-z0-9-]{4,32}$")
ACCESS_TOKEN_SECONDS = 1800


def provider_name(job):
    return "projects/%s/locations/global/workloadIdentityPools/%s/providers/%s" % (job["projectNumber"], job["poolId"], job["providerId"])


def credential_config(job, token_file):
    """The external account configuration gcloud signs in with: the token file, Google's Security Token Service and the
    service account to impersonate, as gcloud iam workload-identity-pools create-cred-config writes it."""
    return {
        "universe_domain": "googleapis.com",
        "type": "external_account",
        "audience": "//iam.googleapis.com/" + provider_name(job),
        "subject_token_type": "urn:ietf:params:oauth:token-type:jwt",
        "token_url": "https://sts.googleapis.com/v1/token",
        "service_account_impersonation_url": "https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/%s:generateAccessToken" % job["serviceAccount"],
        "credential_source": {"file": token_file, "format": {"type": "text"}},
        # Google's access tokens last an hour unless the configuration asks for less (CLM-WAF-349).
        "service_account_impersonation": {"token_lifetime_seconds": ACCESS_TOKEN_SECONDS},
    }


def gcloud_env(folder):
    env = without_aws()
    env.update({"CLOUDSDK_CONFIG": folder, "CLOUDSDK_CORE_DISABLE_PROMPTS": "1", "CLOUDSDK_CORE_DISABLE_USAGE_REPORTING": "true"})
    return env


def scan(table, scan_id, key_arn):
    job = begin(table, scan_id)
    if not (str(job.get("projectNumber", "")).isdigit() and ID.match(str(job.get("poolId", ""))) and ID.match(str(job.get("providerId", "")))
            and SA.match(str(job.get("serviceAccount", ""))) and str(job.get("organizationId", "")).isdigit()):
        raise Stop("The scan's job does not name a provider, a service account and an organisation.")
    token, token_expires = web_identity_token("https://iam.googleapis.com/" + provider_name(job))
    work = tempfile.mkdtemp(prefix="waiq-")
    folder = os.path.join(work, "gcloud")
    os.mkdir(folder, 0o700)
    token_file, config_file = os.path.join(folder, "token.jwt"), os.path.join(folder, "credential.json")
    with open(os.open(token_file, os.O_WRONLY | os.O_CREAT, 0o600), "w") as f:
        f.write(token)
    del token
    with open(config_file, "w") as f:
        json.dump(credential_config(job, token_file), f)
    env = gcloud_env(folder)
    try:
        p = subprocess.run(["gcloud", "auth", "login", "--cred-file=" + config_file, "--quiet"], capture_output=True, text=True, timeout=120, env=env)
        if p.returncode != 0:
            raise Stop("LTM's connector could not sign gcloud in with the client's provider. Check that the setup script finished, and that the "
                       "project number, pool, provider and service account are the ones it printed.")
        granted = now()
        args = ["--engagement-key", job["engagementKey"], "--organization", str(job["organizationId"])] + (["--billing"] if job.get("billing") else [])
        bundle = collect(os.path.join(HERE, "collect-gcp.py"), args, env, os.path.join(work, "bundle.json"))
    finally:
        subprocess.run(["gcloud", "auth", "revoke", "--all", "--quiet"], capture_output=True, timeout=60, env=env)
        shutil.rmtree(folder, ignore_errors=True)
    ended = now()
    if bundle is None:
        raise Stop("The collector could not start in the client's organisation: reading it was refused. Check the service account's roles on the organisation.")
    finish(table, scan_id, key_arn, bundle, job, "gcp",
           {"precheck": "federated sign-in impersonating the client's service account; no key held", "accessGrantedAt": iso(granted),
            "ltmTokenExpiresAt": token_expires, "accessExpiresAt": iso(ended + timedelta(seconds=ACCESS_TOKEN_SECONDS)),
            "accessEndedAt": iso(ended)}, work,
           "The scan read a different organisation from the one the client authorised, so the bundle was discarded.")


if __name__ == "__main__":
    sys.exit(run(scan))
