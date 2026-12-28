/**
 * The client's setup file for a live scan (Well-Architected IQ W6a; W6-DESIGN.md section 11): a CloudFormation template
 * that creates one read-only role in the authorised account.
 *   - The role trusts LTM's scan role only, and only with this authorisation's external ID (CLM-WAF-316).
 *   - Its sessions last one hour at most (the template's MaxSessionDuration; role chaining caps them at an hour in any case,
 *     CLM-WAF-318).
 *   - Its permissions are the collector's own read-only policy, built from collector-rules.json, and the billing policy only
 *     if the client authorised the billing checks.
 *   - Deleting the stack deletes the role (CLM-WAF-320); revoking its sessions ends access early (CLM-WAF-319).
 * Built here, not in the page, so the policy has one source: the same functions write aws-read-policy.json.
 */
import { awsReadPolicy, awsBillingPolicy } from '../../../packages/engine-core/src/accelerators/well-architected-iq';

export interface TemplateInput { authorisationId: string; roleName: string; externalId: string; principalArn: string; billing: boolean; validUntil: string; authorisedOn?: string; reference?: string }

/**
 * The stack's description: what the administrator who deploys it is told (W6c V23, V26). CloudFormation allows 1,024 bytes.
 * Only generated or pattern-checked values are written into it.
 */
export function templateDescription(a: TemplateInput) {
  const until = a.validUntil.slice(0, 10);
  const ref = a.reference && /^[A-Za-z0-9][A-Za-z0-9._/-]{0,63}$/.test(a.reference) ? ` (signed form ${a.reference})` : '';
  const on = a.authorisedOn && /^\d{4}-\d{2}-\d{2}$/.test(a.authorisedOn) ? `, given on ${a.authorisedOn}` : '';
  const account = /^arn:aws:iam::(\d{12}):/.exec(a.principalArn)?.[1] ?? 'LTM';
  return `LTM Well-Architected IQ live scan, authorisation ${a.authorisationId}${on}${ref}, valid to ${until}, at most five scans. `
    + `Creates one read-only role that only LTM's scan role in AWS account ${account} may assume, with this engagement's external ID, for one hour at a time. `
    + `Before each scan LTM tries once without the external ID, to prove the trust requires it: CloudTrail shows that attempt as denied. `
    + `LTM's job, in AWS Mumbai (ap-south-1), India, reads the configuration, including names and identity details that can be personal data, `
    + `reduces it in memory to counts and yes/no facts, and keeps none of it. Delete this stack when the scan is done: that deletes the role.`;
}

export function setupTemplate(a: TemplateInput) {
  const until = a.validUntil.slice(0, 10);
  return {
    AWSTemplateFormatVersion: '2010-09-09',
    Description: templateDescription(a),
    Resources: {
      LtmWaiqScanRole: {
        Type: 'AWS::IAM::Role',
        Properties: {
          RoleName: a.roleName,
          Description: `LTM Well-Architected IQ live scan: read-only, external ID required (authorisation ${a.authorisationId}).`,
          MaxSessionDuration: 3600,
          AssumeRolePolicyDocument: {
            Version: '2012-10-17',
            Statement: [{
              Sid: 'LtmWellArchitectedIqScanJob',
              Effect: 'Allow',
              Principal: { AWS: a.principalArn },
              Action: 'sts:AssumeRole',
              Condition: { StringEquals: { 'sts:ExternalId': a.externalId } }
            }]
          },
          Policies: [
            { PolicyName: 'ltm-waiq-read', PolicyDocument: awsReadPolicy() },
            ...(a.billing ? [{ PolicyName: 'ltm-waiq-billing', PolicyDocument: awsBillingPolicy() }] : [])
          ],
          Tags: [
            { Key: 'ltm-waiq-authorisation', Value: a.authorisationId },
            { Key: 'ltm-waiq-valid-to', Value: until }
          ]
        }
      }
    },
    Outputs: {
      RoleArn: { Description: 'Send this role ARN to the LTM consultant to run the scan.', Value: { 'Fn::GetAtt': ['LtmWaiqScanRole', 'Arn'] } }
    }
  };
}

/** What the client does when the scan is done, or to stop it early (W6-DESIGN section 11). */
export const TEARDOWN = [
  'Delete the CloudFormation stack the setup file created. Deleting the stack deletes the role, so LTM cannot assume it again.',
  "To end access before the session expires (one hour at most), revoke the role's active sessions in the IAM console first: that denies the credentials already issued.",
  'Tell the LTM consultant once the stack is deleted, so the scan record shows that access was removed.'
];
