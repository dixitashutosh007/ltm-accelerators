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

Python 3 standard library and the AWS CLI only; the code the three scan jobs share is in waiq_connector.py beside this
file. Design: LTM Well-Architected IQ W6-DESIGN.md, section 11.
Environment: WAIQ_SCAN_ID (set per build), WAIQ_TABLE and WAIQ_SIGNING_KEY_ARN (set on the build project).
"""
import datetime
import os
import subprocess
import sys
import tempfile

from waiq_connector import AwsError, Stop, aws, begin, collect, finish, iso, now, run

HERE = os.path.dirname(os.path.abspath(__file__))
SESSION_SECONDS = 3600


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
    job = begin(table, scan_id)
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
    args = ["--engagement-key", job["engagementKey"]] + (["--billing"] if job.get("billing") else [])
    bundle = collect(os.path.join(HERE, "collect-aws.py"), args, client_env(creds, job.get("homeRegion") or "us-east-1"), os.path.join(work, "bundle.json"))
    del creds
    if bundle is None:
        raise Stop("The collector could not start in the client's account: reading the account or its Regions was refused. Check the home Region and the role's permissions.")

    # 5 and 6. The authorised account, LTM's signature, the hand-over and the record.
    finish(table, scan_id, key_arn, bundle, job, "aws", {"precheck": precheck, "accessGrantedAt": iso(granted), "accessExpiresAt": expires}, work,
           "The role is in a different account from the one the client authorised, so the bundle was discarded.")


def session_end(value, granted):
    """When the client's session expires, as STS states it; at most an hour after it was granted (CLM-WAF-318)."""
    latest = granted + datetime.timedelta(seconds=SESSION_SECONDS)
    try:
        t = datetime.datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        t = t.astimezone(datetime.timezone.utc).replace(tzinfo=None, microsecond=0) if t.tzinfo else t
        return iso(min(t, latest))
    except ValueError:
        return iso(latest)


if __name__ == "__main__":
    sys.exit(run(scan))
