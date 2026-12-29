import { defineBackend } from '@aws-amplify/backend';
import { Stack, Duration, RemovalPolicy } from 'aws-cdk-lib';
import { CorsHttpMethod, HttpApi, HttpMethod, CfnStage, CfnRoute } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpJwtAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { Effect, Policy, PolicyStatement, Role, ServicePrincipal } from 'aws-cdk-lib/aws-iam';
import { Key, KeySpec, KeyUsage } from 'aws-cdk-lib/aws-kms';
import { Asset } from 'aws-cdk-lib/aws-s3-assets';
import { BuildSpec, ComputeType, LinuxBuildImage, Project, Source } from 'aws-cdk-lib/aws-codebuild';
import { fileURLToPath } from 'node:url';
import { Function as LambdaFunction, type IFunction } from 'aws-cdk-lib/aws-lambda';
import { Table, AttributeType, BillingMode } from 'aws-cdk-lib/aws-dynamodb';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { StringParameter } from 'aws-cdk-lib/aws-ssm';
import { Vpc, SubnetType, SecurityGroup, Peer, Port, GatewayVpcEndpointAwsService, InterfaceVpcEndpointAwsService } from 'aws-cdk-lib/aws-ec2';
import { CfnFirewallDomainList, CfnFirewallRuleGroup, CfnFirewallRuleGroupAssociation, CfnResolverQueryLoggingConfig, CfnResolverQueryLoggingConfigAssociation } from 'aws-cdk-lib/aws-route53resolver';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { evaluateFinOpsIqFunction } from './functions/evaluate-finops-iq/resource';
import { evaluateSovereignIqFunction } from './functions/evaluate-sovereign-iq/resource';
import { evaluateWellArchitectedIqFunction } from './functions/evaluate-well-architected-iq/resource';
import { wellArchitectedIqReportFunction } from './functions/well-architected-iq-report/resource';
import { evaluateCloudIqFunction } from './functions/evaluate-cloud-iq/resource';
import { evaluateCostIqFunction } from './functions/evaluate-cost-iq/resource';
import { evaluateStrategyIqFunction } from './functions/evaluate-strategy-iq/resource';
import { evaluateModernizationIqFunction } from './functions/evaluate-modernization-iq/resource';
import { reportsServiceFunction } from './functions/reports-service/resource';
import { evaluateResilienceIqFunction } from './functions/evaluate-resilience-iq/resource';
import { manageResilienceEvidenceFunction } from './functions/manage-resilience-evidence/resource';
import { manageResilienceAssessmentFunction } from './functions/manage-resilience-assessment/resource';
import { manageFinOpsAssessmentFunction } from './functions/manage-finops-assessment/resource';
import { manageSovereignAssessmentFunction } from './functions/manage-sovereign-assessment/resource';
import { retentionSweepFunction } from './functions/retention-sweep/resource';
import { manageCostAssessmentFunction } from './functions/manage-cost-assessment/resource';
import { manageSessionFunction } from './functions/manage-session/resource';
import { costIqReportFunction } from './functions/cost-iq-report/resource';
import { sovereignIqReportFunction } from './functions/sovereign-iq-report/resource';
import { sovereignIqNarrativeFunction } from './functions/sovereign-iq-narrative/resource';
import { costIqNarrativeFunction } from './functions/cost-iq-narrative/resource';
import { costIqNarrativeWorkerFunction } from './functions/cost-iq-narrative-worker/resource';
import { finopsIqReportFunction } from './functions/finops-iq-report/resource';
import { wellArchitectedIqScanFunction } from './functions/well-architected-iq-scan/resource';
import {
  ADMIN_GROUP, API_GATEWAY_CORS_ORIGINS, API_BURST_LIMIT, API_RATE_LIMIT, KEEP_LEGACY_API,
  REGION, REPORTS_BUCKET, SUPER_ADMIN_EMAILS, SIGNUP_ALLOWED_DOMAINS, SIGNUP_ALLOWED_EMAILS, PROTECTED_DOMAINS,
  COST_IQ_RELEASE_ENVIRONMENT, COST_IQ_DRAFT_RELEASE_USERS, COST_IQ_CLIENT_EDITIONS, WAIQ_LIVE_SCANS, WAIQ_DNS_FIREWALL_BLOCK
} from './config';

export const backend = defineBackend({
  auth,
  data,
  evaluateFinOpsIqFunction,
  evaluateSovereignIqFunction,
  evaluateWellArchitectedIqFunction,
  wellArchitectedIqReportFunction,
  evaluateCloudIqFunction,
  evaluateCostIqFunction,
  evaluateStrategyIqFunction,
  evaluateModernizationIqFunction,
  reportsServiceFunction,
  evaluateResilienceIqFunction,
  manageResilienceEvidenceFunction,
  manageResilienceAssessmentFunction,
  manageFinOpsAssessmentFunction,
  manageSovereignAssessmentFunction,
  manageSessionFunction,
  manageCostAssessmentFunction,
  retentionSweepFunction,
  sovereignIqReportFunction,
  costIqReportFunction,
  sovereignIqNarrativeFunction,
  costIqNarrativeFunction,
  costIqNarrativeWorkerFunction,
  finopsIqReportFunction,
  // Well-Architected IQ live scans (W6a): deployed only when switched on (LTM_WAIQ_LIVE_SCANS=enabled).
  ...(WAIQ_LIVE_SCANS ? { wellArchitectedIqScanFunction } : {})
});

const apiStack = backend.createStack('AcceleratorsApiStack');

/* ------------------------------------------------------------------
 * User activity (platform workstream P2): who signed in and when, and the status and times of each person's
 * assessments (no answers, no client names). A table of its own, in a stack of its own, so the sign-in trigger has no
 * dependency on the data stack. Every item expires 12 months after it was written (decision S4).
 * ------------------------------------------------------------------ */
const activityStack = backend.createStack('ActivityStack');
const activityTable = new Table(activityStack, 'UserActivity', {
  partitionKey: { name: 'pk', type: AttributeType.STRING },
  sortKey: { name: 'sk', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: 'expiresAt',
  pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
  deletionProtection: true,
  removalPolicy: RemovalPolicy.RETAIN
});

/* ------------------------------------------------------------------
 * Sign-in: the user pool this backend defines. Accounts are created by
 * an administrator only (Access Control); the pre-sign-up trigger limits
 * them to the allowlist in config.ts. The portal signs in with
 * USER_PASSWORD_AUTH (assets/ltm-api.js), so the app client allows it.
 * Deletion protection: the pool holds every account.
 * ------------------------------------------------------------------ */
const { userPool, userPoolClient } = backend.auth.resources;
const { cfnUserPool, cfnUserPoolClient } = backend.auth.resources.cfnResources;
cfnUserPool.adminCreateUserConfig = { ...(cfnUserPool.adminCreateUserConfig as object), allowAdminCreateUserOnly: true };
cfnUserPool.deletionProtection = 'ACTIVE';
cfnUserPoolClient.explicitAuthFlows = ['ALLOW_USER_PASSWORD_AUTH', 'ALLOW_USER_SRP_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'];
// The sign-up and sign-in triggers read the domain rules (P1). They live in the auth stack, so their role is found there.
for (const node of Stack.of(userPool).node.findAll()) {
  if (node instanceof LambdaFunction && /auth-pre-(sign-up|authentication)/i.test(node.node.path)) {
    node.addToRolePolicy(new PolicyStatement({
      actions: ['s3:GetObject'],
      resources: [`arn:aws:s3:::${REPORTS_BUCKET}/config/domain-rules.json`]
    }));
  }
  // The sign-in recorder (P2) may write a person's summary and sign-in items, and nothing else.
  if (node instanceof LambdaFunction && /auth-post-authentication/i.test(node.node.path)) {
    node.addEnvironment('ACTIVITY_TABLE', activityTable.tableName);
    node.addToRolePolicy(new PolicyStatement({ actions: ['dynamodb:UpdateItem', 'dynamodb:PutItem'], resources: [activityTable.tableArn] }));
  }
}
const USER_POOL_ID = userPool.userPoolId;
const USER_POOL_CLIENT_ID = userPoolClient.userPoolClientId;
const COGNITO_ISSUER = `https://cognito-idp.${REGION}.amazonaws.com/${USER_POOL_ID}`;

/* ------------------------------------------------------------------
 * Retention (FinOps IQ M6): DynamoDB time to live deletes a saved
 * assessment once expiresAt passes, 24 months after its last change.
 * ------------------------------------------------------------------ */
backend.data.resources.cfnResources.amplifyDynamoDbTables['FinOpsIqAssessment'].timeToLiveAttribute = { attributeName: 'expiresAt', enabled: true };
backend.data.resources.cfnResources.amplifyDynamoDbTables['SovereignIqAssessment'].timeToLiveAttribute = { attributeName: 'expiresAt', enabled: true };
backend.data.resources.cfnResources.amplifyDynamoDbTables['ResilienceAssessment'].timeToLiveAttribute = { attributeName: 'expiresAt', enabled: true };
backend.data.resources.cfnResources.amplifyDynamoDbTables['CostIqAssessment'].timeToLiveAttribute = { attributeName: 'expiresAt', enabled: true };
// WP3 (OD-7, I-5): each Cost IQ audit event expires 24 months after it was written, not with its assessment.
backend.data.resources.cfnResources.amplifyDynamoDbTables['CostIqAuditEvent'].timeToLiveAttribute = { attributeName: 'expiresAt', enabled: true };
backend.data.resources.cfnResources.amplifyDynamoDbTables['SavedSession'].timeToLiveAttribute = { attributeName: 'expiresAt', enabled: true };

/*
 * Cost IQ data access by function, in IAM as well as in code (WP3 review rounds 1 and 2). Amplify grants every function with
 * Data API access appsync:GraphQL on all of Query/* and Mutation/*, so without this any of them could read the Cost IQ
 * audit trail, rewrite or delete it, or change an assessment directly and bypass the audited write (commitWithAudit). An
 * explicit Deny overrides that grant. Field patterns cover every operation Amplify generates for the model (get, list,
 * create, update, delete, and any index query or subscription added later):
 *   - audit events: read only by manage-cost-assessment (the Admin's audit trail); created only by manage-cost-assessment
 *     and cost-iq-narrative (in their audited writes); never updated or deleted by anyone;
 *   - assessments: created only by manage-cost-assessment; updated only by manage-cost-assessment and cost-iq-narrative,
 *     whose every governed change goes through commitWithAudit; never deleted (soft delete only).
 * The narrative worker keeps read access and gets no Cost IQ mutation at all: it records the narrative outcome straight to
 * the table with dynamodb:UpdateItem, allowed only when the request names no attribute but assessmentId, narrativeJson
 * and narrativeGenerationId (the pending generation's token, which the write requires and clears: finding 5) and when
 * ReturnValues is absent or NONE, so it cannot touch the answers, result, calculations, AI switch, status, deletion fields,
 * retention or audit outbox. What IAM does not cover (finding 6): DynamoDB has no condition key for
 * ReturnValuesOnConditionCheckFailure, so this policy alone does not stop a request that asks for ALL_OLD when its
 * condition fails. The worker's code sets it to NONE (outcome-store.ts, with tests); that is a code-enforced control. Its
 * reads are narrowed in code too (finding 7): the role keeps the Data API's Query access, as every Cost IQ function does.
 * The table name reaches it as an SSM-backed environment entry (Amplify's own mechanism), so the function stack gains no
 * dependency on the data stack. These policies sit in the data stack, next to Amplify's own grants, for the same reason.
 * scripts/check-backend-synth.cjs evaluates the synthesized result for every role.
 */
{
  const api = backend.data.resources.graphqlApi;
  const dataStack = Stack.of(api);
  const field = (type: 'Query' | 'Mutation' | 'Subscription', pattern: string) => `${api.arn}/types/${type}/fields/${pattern}`;
  const AUDIT_READ = [field('Query', '*CostIqAuditEvent*'), field('Subscription', '*CostIqAuditEvent*')];
  const AUDIT_CREATE = [field('Mutation', 'createCostIqAuditEvent')];
  const AUDIT_CHANGE = [field('Mutation', 'updateCostIqAuditEvent'), field('Mutation', 'deleteCostIqAuditEvent')];
  const ASSESSMENT_CREATE = [field('Mutation', 'createCostIqAssessment')];
  const ASSESSMENT_UPDATE = [field('Mutation', 'updateCostIqAssessment')];
  const ASSESSMENT_DELETE = [field('Mutation', 'deleteCostIqAssessment')];
  const ASSESSMENT_WATCH = [field('Subscription', '*CostIqAssessment*')];
  const manage = backend.manageCostAssessmentFunction, narrative = backend.costIqNarrativeFunction;
  const functions = [
    backend.evaluateFinOpsIqFunction, backend.evaluateSovereignIqFunction, backend.evaluateCloudIqFunction, backend.evaluateCostIqFunction,
    backend.evaluateStrategyIqFunction, backend.evaluateModernizationIqFunction, backend.reportsServiceFunction, backend.evaluateResilienceIqFunction,
    backend.manageResilienceEvidenceFunction, backend.manageResilienceAssessmentFunction, backend.manageFinOpsAssessmentFunction,
    backend.manageSovereignAssessmentFunction, backend.manageSessionFunction, manage, backend.retentionSweepFunction,
    backend.sovereignIqReportFunction, backend.costIqReportFunction, backend.sovereignIqNarrativeFunction, narrative,
    backend.costIqNarrativeWorkerFunction, backend.finopsIqReportFunction, backend.evaluateWellArchitectedIqFunction, backend.wellArchitectedIqReportFunction
  ];
  const deniedFor = (fn: unknown) => [
    ...AUDIT_CHANGE, ...ASSESSMENT_DELETE, ...ASSESSMENT_WATCH,
    ...(fn === manage ? [] : [...AUDIT_READ, ...ASSESSMENT_CREATE]),
    ...(fn === manage || fn === narrative ? [] : [...AUDIT_CREATE, ...ASSESSMENT_UPDATE])
  ];
  functions.forEach((fn, i) => new Policy(dataStack, `CostIqDataAccess${i}`, {
    roles: [fn.resources.lambda.role!],
    statements: [new PolicyStatement({ effect: Effect.DENY, actions: ['appsync:GraphQL'], resources: deniedFor(fn) })]
  }));

  // The narrative worker's one write: narrativeJson on an existing assessment, while its generation token still matches (outcome-store.ts).
  const worker = backend.costIqNarrativeWorkerFunction;
  const table = backend.data.resources.tables['CostIqAssessment'];
  const outcome = new Policy(dataStack, 'CostIqNarrativeWorkerOutcome', {
    statements: [new PolicyStatement({
      effect: Effect.ALLOW,
      actions: ['dynamodb:UpdateItem'],
      resources: [table.tableArn],
      conditions: {
        'ForAllValues:StringEquals': { 'dynamodb:Attributes': ['assessmentId', 'narrativeJson', 'narrativeGenerationId'] },
        StringEqualsIfExists: { 'dynamodb:ReturnValues': ['NONE'] }
      }
    })]
  });
  const ns = String(backend.stack.node.tryGetContext('amplify-backend-namespace') ?? 'local');
  const name = String(backend.stack.node.tryGetContext('amplify-backend-name') ?? 'local');
  const type = String(backend.stack.node.tryGetContext('amplify-backend-type') ?? 'sandbox');
  // Unique per backend as Amplify's own resource-reference paths are (they add a hash of these same three values).
  const tablePath = `/amplify/resource_reference/${ns}/${name}-${type}/COST_IQ_ASSESSMENT_TABLE`;
  new StringParameter(dataStack, 'CostIqAssessmentTableNameParameter', { parameterName: tablePath, stringValue: table.tableName });
  // Amplify's own path for SSM-backed environment entries (the one it uses for the GraphQL endpoint). The backend type hides
  // the method; check-backend-synth.cjs fails if the entry, the parameter or the worker's read of it is missing.
  (worker as unknown as { getResourceAccessAcceptor(): { acceptResourceAccess(policy: Policy, entries: { name: string; path: string }[]): void } })
    .getResourceAccessAcceptor().acceptResourceAccess(outcome, [{ name: 'COST_IQ_ASSESSMENT_TABLE', path: tablePath }]);
}

/* ------------------------------------------------------------------
 * Accelerator access on the server (amplify/functions/_shared/access.ts):
 * every accelerator service reads the saved permissions (read-only, the
 * one object) and knows who the administrators are. Cost IQ's scoring service is
 * wrapped too (CQ1).
 * ------------------------------------------------------------------ */
for (const fn of [
  backend.evaluateFinOpsIqFunction, backend.manageFinOpsAssessmentFunction, backend.finopsIqReportFunction,
  backend.evaluateSovereignIqFunction, backend.evaluateCloudIqFunction,
  backend.evaluateStrategyIqFunction, backend.evaluateModernizationIqFunction, backend.evaluateResilienceIqFunction,
  backend.manageResilienceAssessmentFunction, backend.manageResilienceEvidenceFunction, backend.manageSovereignAssessmentFunction, backend.manageSessionFunction, backend.manageCostAssessmentFunction, backend.sovereignIqReportFunction, backend.costIqReportFunction,
  backend.sovereignIqNarrativeFunction, backend.costIqNarrativeFunction, backend.evaluateCostIqFunction,
  backend.evaluateWellArchitectedIqFunction, backend.wellArchitectedIqReportFunction
]) {
  fn.addEnvironment('REPORTS_BUCKET', REPORTS_BUCKET);
  fn.addEnvironment('SUPER_ADMIN_EMAILS', SUPER_ADMIN_EMAILS);
  fn.addEnvironment('ADMIN_GROUP', ADMIN_GROUP);
  // The domain rules (P1): the baseline allow lists and the protected domains, and the one object that holds the rules.
  fn.addEnvironment('ALLOWED_DOMAINS', SIGNUP_ALLOWED_DOMAINS);
  fn.addEnvironment('ALLOWED_EMAILS', SIGNUP_ALLOWED_EMAILS);
  fn.addEnvironment('PROTECTED_DOMAINS', PROTECTED_DOMAINS);
  fn.resources.lambda.addToRolePolicy(new PolicyStatement({
    actions: ['s3:GetObject'],
    resources: [`arn:aws:s3:::${REPORTS_BUCKET}/config/rbac-permissions.json`, `arn:aws:s3:::${REPORTS_BUCKET}/config/domain-rules.json`]
  }));
}

// Cost IQ release control (Phase 2, increment 1: D4): every Cost IQ service checks the release against these (fail closed).
for (const fn of [backend.evaluateCostIqFunction, backend.manageCostAssessmentFunction, backend.costIqReportFunction, backend.costIqNarrativeFunction]) {
  fn.addEnvironment('COST_IQ_RELEASE_ENVIRONMENT', COST_IQ_RELEASE_ENVIRONMENT);
  fn.addEnvironment('COST_IQ_DRAFT_RELEASE_USERS', COST_IQ_DRAFT_RELEASE_USERS);
}
// Cost IQ client editions wait for counsel review (Sales Preview condition 3): only the report service issues them.
backend.costIqReportFunction.addEnvironment('COST_IQ_CLIENT_EDITIONS', COST_IQ_CLIENT_EDITIONS);

// The services that record assessment activity (P2) write one item per assessment; only those that can delete an
// assessment may delete its activity item.
for (const [fn, canDelete] of [[backend.manageFinOpsAssessmentFunction, true], [backend.manageSovereignAssessmentFunction, true], [backend.manageSessionFunction, true], [backend.manageCostAssessmentFunction, true], [backend.manageResilienceAssessmentFunction, false]] as const) {
  fn.addEnvironment('ACTIVITY_TABLE', activityTable.tableName);
  fn.resources.lambda.addToRolePolicy(new PolicyStatement({
    actions: canDelete ? ['dynamodb:UpdateItem', 'dynamodb:DeleteItem'] : ['dynamodb:UpdateItem'],
    resources: [activityTable.tableArn]
  }));
}

/* ------------------------------------------------------------------
 * Reports service permissions: the existing reports bucket and the
 * Cognito admin calls used by the Access Control screen.
 * ------------------------------------------------------------------ */
const reportsLambda = backend.reportsServiceFunction.resources.lambda;
backend.reportsServiceFunction.addEnvironment('USER_POOL_ID', USER_POOL_ID);
backend.reportsServiceFunction.addEnvironment('COGNITO_CLIENT_ID', USER_POOL_CLIENT_ID);
const account = Stack.of(reportsLambda).account;
reportsLambda.addToRolePolicy(new PolicyStatement({
  actions: ['s3:GetObject', 's3:PutObject', 's3:DeleteObject'],
  resources: [`arn:aws:s3:::${REPORTS_BUCKET}/reports/*`, `arn:aws:s3:::${REPORTS_BUCKET}/config/rbac-permissions.json`]
}));
// Domain rules (P1): read and write the rules, write and read the audit entries. Never delete: the audit trail is kept.
reportsLambda.addToRolePolicy(new PolicyStatement({
  actions: ['s3:GetObject', 's3:PutObject'],
  resources: [`arn:aws:s3:::${REPORTS_BUCKET}/config/domain-rules.json`, `arn:aws:s3:::${REPORTS_BUCKET}/config/domain-rules-audit/*`]
}));
// The Activity screen reads the activity table (P2); it never writes it.
backend.reportsServiceFunction.addEnvironment('ACTIVITY_TABLE', activityTable.tableName);
reportsLambda.addToRolePolicy(new PolicyStatement({ actions: ['dynamodb:Query', 'dynamodb:Scan'], resources: [activityTable.tableArn] }));
reportsLambda.addToRolePolicy(new PolicyStatement({
  actions: ['s3:ListBucket'],
  resources: [`arn:aws:s3:::${REPORTS_BUCKET}`]
}));
reportsLambda.addToRolePolicy(new PolicyStatement({
  actions: ['cognito-idp:ListUsers', 'cognito-idp:AdminCreateUser', 'cognito-idp:AdminSetUserPassword'],
  resources: [userPool.userPoolArn]
}));

// Deleting a Resilience IQ assessment, or the daily retention sweep, also deletes evidence files, and only those.
for (const fn of [backend.manageResilienceAssessmentFunction, backend.retentionSweepFunction]) fn.resources.lambda.addToRolePolicy(new PolicyStatement({
  actions: ['s3:DeleteObject'],
  resources: [`arn:aws:s3:::${REPORTS_BUCKET}/resilience-iq/evidence/*`]
}));

// Resilience IQ evidence files: read and write only under resilience-iq/evidence/ in the same bucket.
backend.manageResilienceEvidenceFunction.resources.lambda.addToRolePolicy(new PolicyStatement({
  actions: ['s3:GetObject', 's3:PutObject'],
  resources: [`arn:aws:s3:::${REPORTS_BUCKET}/resilience-iq/evidence/*`]
}));

/* ------------------------------------------------------------------
 * Advisory API: every route requires a valid Cognito ID token, checked by
 * API Gateway before any Lambda runs. CORS is answered by API Gateway
 * (preflight never reaches the authorizer) and limited to the portal origins.
 * ------------------------------------------------------------------ */
const jwtAuthorizer = new HttpJwtAuthorizer('CognitoJwtAuthorizer', COGNITO_ISSUER, {
  jwtAudience: [USER_POOL_CLIENT_ID],
  identitySource: ['$request.header.Authorization']
});

const advisoryApi = new HttpApi(apiStack, 'AdvisoryHttpApi', {
  apiName: 'ltm-advisory-api',
  defaultAuthorizer: jwtAuthorizer,
  corsPreflight: {
    allowOrigins: API_GATEWAY_CORS_ORIGINS,
    allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.POST, CorsHttpMethod.OPTIONS],
    allowHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    // Content-Disposition carries the report's file name to the page (FinOps IQ report route).
    exposeHeaders: ['X-Request-Id', 'Content-Disposition'],
    maxAge: Duration.hours(1)
  }
});

const integrate = (id: string, fn: { resources: { lambda: IFunction } }) =>
  new HttpLambdaIntegration(id, fn.resources.lambda);

const integrations = {
  finopsIq: integrate('AdvisoryFinOpsIq', backend.evaluateFinOpsIqFunction),
  finopsAssessment: integrate('AdvisoryFinOpsIqAssessment', backend.manageFinOpsAssessmentFunction),
  sovereignAssessment: integrate('AdvisorySovereignIqAssessment', backend.manageSovereignAssessmentFunction),
  sessions: integrate('AdvisorySessions', backend.manageSessionFunction),
  costAssessment: integrate('AdvisoryCostIqAssessment', backend.manageCostAssessmentFunction),
  costReport: integrate('AdvisoryCostIqReport', backend.costIqReportFunction),
  sovereignReport: integrate('AdvisorySovereignIqReport', backend.sovereignIqReportFunction),
  sovereignNarrative: integrate('AdvisorySovereignIqNarrative', backend.sovereignIqNarrativeFunction),
  costNarrative: integrate('AdvisoryCostIqNarrative', backend.costIqNarrativeFunction),
  finopsReport: integrate('AdvisoryFinOpsIqReport', backend.finopsIqReportFunction),
  sovereign: integrate('AdvisorySovereignIq', backend.evaluateSovereignIqFunction),
  wellArchitected: integrate('AdvisoryWellArchitectedIq', backend.evaluateWellArchitectedIqFunction),
  wellArchitectedReport: integrate('AdvisoryWellArchitectedIqReport', backend.wellArchitectedIqReportFunction),
  cloud: integrate('AdvisoryCloudIq', backend.evaluateCloudIqFunction),
  strategy: integrate('AdvisoryStrategyIq', backend.evaluateStrategyIqFunction),
  modernization: integrate('AdvisoryModernizationIq', backend.evaluateModernizationIqFunction),
  reports: integrate('AdvisoryReportsService', backend.reportsServiceFunction)
};

const route = (path: string, methods: HttpMethod[], integration: HttpLambdaIntegration) =>
  advisoryApi.addRoutes({ path, methods, integration });

// Scoring engines
// FinOps IQ (engine v3; FinOps Value Case is its executive mode). The v2 engine and route were retired at cutover
// (execution phase M8, 22 Oct 2026).
route('/api/evaluate/finops-iq/v3', [HttpMethod.POST], integrations.finopsIq);
route('/api/finops-iq/assessment', [HttpMethod.GET, HttpMethod.POST], integrations.finopsAssessment);
// Report PDF and backlog CSV of a completed assessment (execution phase M4).
route('/api/finops-iq/report', [HttpMethod.GET], integrations.finopsReport);
// Sovereign IQ (engine v4; Posture IQ is part of it). The v1 engine, the Posture IQ engine and their routes were
// retired at the switch-over (PLAN S5, 26 Oct 2026).
route('/api/evaluate/sovereign-iq/v4', [HttpMethod.POST], integrations.sovereign);
// Well-Architected IQ (W2): scoring only; the page saves assessments as files until the W3 store.
route('/api/evaluate/well-architected-iq', [HttpMethod.POST], integrations.wellArchitected);
route('/api/well-architected-iq/report', [HttpMethod.POST], integrations.wellArchitectedReport);

/* ------------------------------------------------------------------
 * Well-Architected IQ live scans (W6a; docs/well-architected-iq/W6-DESIGN.md section 11). Deployed only when switched on
 * (LTM_WAIQ_LIVE_SCANS=enabled); otherwise none of this exists and the scoring service refuses connector bundles.
 *   - A KMS key (ECC_NIST_P256, sign and verify) signs each scan's bundle digest (CLM-WAF-322). Only the scan job may sign;
 *     scoring and reports may read the public key, to verify (CLM-WAF-323).
 *   - The scan job: a CodeBuild project, one build per scan, 30 minutes at most, running connector-aws.py and the unchanged
 *     collect-aws.py from an S3 asset. Its role may assume only roles named ltm-waiq-scan-* in other accounts, never one in
 *     LTM's own (role chaining caps the session at one hour, CLM-WAF-318), sign with the key, and touch only the job, scan
 *     and bundle items it needs. The outbound network allowlist is deferred to W6c.
 *   - The Azure and Google Cloud scan jobs (W6b, section 13): a CodeBuild project each, with its own role. Neither may
 *     assume any role; each may only ask AWS outbound identity federation for an RS256 token of 30 minutes at most, for
 *     its own cloud's audience (CLM-WAF-330), sign with the key, and touch the same scan table items. The role's ARN is
 *     the token's subject, which the client's federated credential or provider trusts, and nothing else does.
 *     The Azure CLI and gcloud are installed at pinned versions in each build (reviewed quarterly, W6-DESIGN M4).
 *   - The scan table: authorisations and scan records (24 months), jobs (deleted when the job ends) and signed bundles
 *     (deleted when collected, 24 hours at most), all expired by time to live.
 *   - The scan API, consultants only (checked in the service): GET and POST /api/well-architected-iq/scan. It reads LTM's
 *     federation issuer (iam:GetOutboundWebIdentityFederationInfo) and offers Azure and Google Cloud only once it is on.
 * ------------------------------------------------------------------ */
if (WAIQ_LIVE_SCANS) {
  // Present when switched on; the optional key in defineBackend loses its type, so it is given the type of any other function.
  const scanFn = (backend as unknown as { wellArchitectedIqScanFunction: typeof backend.evaluateWellArchitectedIqFunction }).wellArchitectedIqScanFunction;
  const scanStack = backend.createStack('WellArchitectedIqScanStack');
  const scanAccount = Stack.of(scanStack).account;
  const signingKey = new Key(scanStack, 'WaiqConnectorSigningKey', {
    keySpec: KeySpec.ECC_NIST_P256,
    keyUsage: KeyUsage.SIGN_VERIFY,
    description: 'LTM Well-Architected IQ live connector: signs the digest of each scan bundle (W6a)',
    removalPolicy: RemovalPolicy.RETAIN
  });
  const scanTable = new Table(scanStack, 'WaiqScans', {
    partitionKey: { name: 'pk', type: AttributeType.STRING },
    billingMode: BillingMode.PAY_PER_REQUEST,
    timeToLiveAttribute: 'expiresAt',
    // Backups keep deleted job and bundle items for 7 days, the shortest window that still covers a restore (W6c V4; CLM-WAF-355).
    pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true, recoveryPeriodInDays: 7 },
    deletionProtection: true,
    removalPolicy: RemovalPolicy.RETAIN
  });
  const scanLogs = new LogGroup(scanStack, 'WaiqScanLogs', { retention: RetentionDays.ONE_YEAR, removalPolicy: RemovalPolicy.RETAIN });
  // The job runs the published files, unchanged: the collector the client can read, and the scan job beside it.
  const jobSource = new Asset(scanStack, 'WaiqConnectorSource', {
    path: fileURLToPath(new URL('../Accelerators/assets/well-architected-iq/collectors', import.meta.url)),
    exclude: ['*', '!collect-aws.py', '!connector-aws.py', '!collect-azure.py', '!connector-azure.py', '!collect-gcp.py', '!connector-gcp.py', '!waiq_connector.py']
  });
  // The scan builds' network (W6c-3, W6C-REVIEW V27). The builds run in private subnets of their own VPC. They reach
  // LTM's own AWS services through endpoints (S3 and DynamoDB gateway endpoints; STS, KMS and CloudWatch Logs interface
  // endpoints), and everything else through one NAT gateway, on HTTPS only. Route 53 Resolver DNS Firewall answers only
  // the domains the three jobs need: the client's AWS endpoints, the Azure and Google Cloud sign-in and API hosts, and the
  // package hosts the federated builds install their CLIs from. Anything else is logged (ALERT) until the sandbox scans
  // have confirmed the list, then refused (LTM_WAIQ_DNS_FIREWALL=block). DNS Firewall filters names, not addresses: a
  // process that connects straight to an IP address passes it, so the main control stays that the build holds only the
  // client's read-only sign-in.
  const scanVpc = new Vpc(scanStack, 'WaiqScanVpc', {
    maxAzs: 2,
    natGateways: 1,
    subnetConfiguration: [
      { name: 'nat', subnetType: SubnetType.PUBLIC, cidrMask: 28 },
      { name: 'scan', subnetType: SubnetType.PRIVATE_WITH_EGRESS, cidrMask: 24 }
    ],
    gatewayEndpoints: { S3: { service: GatewayVpcEndpointAwsService.S3 }, DynamoDB: { service: GatewayVpcEndpointAwsService.DYNAMODB } }
  });
  const scanSg = new SecurityGroup(scanStack, 'WaiqScanBuilds', { vpc: scanVpc, allowAllOutbound: false, description: 'LTM Well-Architected IQ scan builds: HTTPS and DNS out, nothing in' });
  scanSg.addEgressRule(Peer.anyIpv4(), Port.tcp(443), 'HTTPS to the endpoints and, through the NAT gateway, the allowed hosts');
  scanSg.addEgressRule(Peer.ipv4(scanVpc.vpcCidrBlock), Port.udp(53), 'DNS to the VPC resolver');
  scanSg.addEgressRule(Peer.ipv4(scanVpc.vpcCidrBlock), Port.tcp(53), 'DNS to the VPC resolver');
  const endpointSg = new SecurityGroup(scanStack, 'WaiqScanEndpoints', { vpc: scanVpc, allowAllOutbound: false, description: 'LTM Well-Architected IQ scan endpoints: HTTPS from the scan builds only' });
  endpointSg.addIngressRule(scanSg, Port.tcp(443), 'HTTPS from the scan builds');
  for (const [id, service] of [['Sts', InterfaceVpcEndpointAwsService.STS], ['Kms', InterfaceVpcEndpointAwsService.KMS], ['Logs', InterfaceVpcEndpointAwsService.CLOUDWATCH_LOGS]] as const)
    scanVpc.addInterfaceEndpoint(`WaiqScan${id}Endpoint`, { service, privateDnsEnabled: true, open: false, securityGroups: [endpointSg], subnets: { subnetType: SubnetType.PRIVATE_WITH_EGRESS } });
  const ALLOWED_DOMAINS = [
    // AWS: LTM's own services and the client's regional endpoints (the AWS collector reads every enabled Region), and
    // the Amazon Linux 2023 package repositories, which are served from S3.
    '*.amazonaws.com', '*.api.aws', 'cdn.amazonlinux.com',
    // Azure: Entra sign-in, Azure Resource Manager, Microsoft Graph; the Azure CLI package and its Resource Graph extension.
    'login.microsoftonline.com', 'management.azure.com', 'graph.microsoft.com', 'packages.microsoft.com', 'aka.ms', 'azcliextensionsync.blob.core.windows.net',
    // Google Cloud: token exchange and impersonation, and the APIs collect-gcp.py calls; the gcloud package repository.
    'sts.googleapis.com', 'iamcredentials.googleapis.com', 'oauth2.googleapis.com', 'www.googleapis.com', 'cloudresourcemanager.googleapis.com',
    'orgpolicy.googleapis.com', 'cloudasset.googleapis.com', 'compute.googleapis.com', 'sqladmin.googleapis.com', 'iam.googleapis.com',
    'secretmanager.googleapis.com', 'logging.googleapis.com', 'monitoring.googleapis.com', 'cloudkms.googleapis.com', 'container.googleapis.com',
    'cloudbilling.googleapis.com', 'billingbudgets.googleapis.com', 'packages.cloud.google.com'
  ];
  const allowList = new CfnFirewallDomainList(scanStack, 'WaiqScanAllowedDomains', { name: 'ltm-waiq-scan-allowed', domains: ALLOWED_DOMAINS });
  const everything = new CfnFirewallDomainList(scanStack, 'WaiqScanEveryDomain', { name: 'ltm-waiq-scan-everything', domains: ['*'] });
  const firewall = new CfnFirewallRuleGroup(scanStack, 'WaiqScanDnsFirewall', {
    name: 'ltm-waiq-scan',
    firewallRules: [
      // A provider's host often answers with a CNAME to its CDN or traffic manager: the allowed name is trusted, not its chain.
      { priority: 100, firewallDomainListId: allowList.attrId, action: 'ALLOW', firewallDomainRedirectionAction: 'TRUST_REDIRECTION_DOMAIN' },
      WAIQ_DNS_FIREWALL_BLOCK
        ? { priority: 200, firewallDomainListId: everything.attrId, action: 'BLOCK', blockResponse: 'NXDOMAIN' }
        : { priority: 200, firewallDomainListId: everything.attrId, action: 'ALERT' }
    ]
  });
  new CfnFirewallRuleGroupAssociation(scanStack, 'WaiqScanDnsFirewallAssociation', {
    firewallRuleGroupId: firewall.attrId, vpcId: scanVpc.vpcId, priority: 101, name: 'ltm-waiq-scan', mutationProtection: 'DISABLED'
  });
  // The resolver's query log, where the ALERT rule's matches show which names the list is missing.
  const dnsLogs = new LogGroup(scanStack, 'WaiqScanDnsQueries', { retention: RetentionDays.THREE_MONTHS, removalPolicy: RemovalPolicy.RETAIN });
  const queryLog = new CfnResolverQueryLoggingConfig(scanStack, 'WaiqScanDnsQueryLog', { name: 'ltm-waiq-scan', destinationArn: dnsLogs.logGroupArn });
  new CfnResolverQueryLoggingConfigAssociation(scanStack, 'WaiqScanDnsQueryLogAssociation', { resolverQueryLogConfigId: queryLog.attrId, resourceId: scanVpc.vpcId });
  const inVpc = { vpc: scanVpc, subnetSelection: { subnetType: SubnetType.PRIVATE_WITH_EGRESS }, securityGroups: [scanSg] };

  // Each project has a fixed name, so each scan role's trust can name the one project that may use it (W6c V14; CLM-WAF-356).
  const scanRegion = Stack.of(scanStack).region;
  const projectNames = { aws: `${Stack.of(scanStack).stackName}-waiq-aws-scan`, azure: `${Stack.of(scanStack).stackName}-waiq-azure-scan`, gcp: `${Stack.of(scanStack).stackName}-waiq-gcp-scan` };
  const onlyProject = (cloud: keyof typeof projectNames) => new ServicePrincipal('codebuild.amazonaws.com').withConditions({
    StringEquals: { 'aws:SourceAccount': scanAccount, 'aws:SourceArn': `arn:aws:codebuild:${scanRegion}:${scanAccount}:project/${projectNames[cloud]}` }
  });
  const scanRole = new Role(scanStack, 'WaiqScanRole', {
    assumedBy: onlyProject('aws'),
    description: "LTM Well-Architected IQ scan job: assumes a client's ltm-waiq-scan role for one hour at most (W6a)"
  });
  const items = (...kinds: string[]) => ({ 'ForAllValues:StringLike': { 'dynamodb:LeadingKeys': kinds.map(k => `${k}#*`) } });
  scanRole.addToPolicy(new PolicyStatement({ actions: ['sts:AssumeRole'], resources: ['arn:aws:iam::*:role/ltm-waiq-scan-*'] }));
  scanRole.addToPolicy(new PolicyStatement({ effect: Effect.DENY, actions: ['sts:AssumeRole'], resources: [`arn:aws:iam::${scanAccount}:role/*`] }));
  scanRole.addToPolicy(new PolicyStatement({
    actions: ['kms:Sign'], resources: [signingKey.keyArn],
    conditions: { StringEquals: { 'kms:SigningAlgorithm': 'ECDSA_SHA_256', 'kms:MessageType': 'RAW' } }
  }));
  scanRole.addToPolicy(new PolicyStatement({ actions: ['dynamodb:GetItem', 'dynamodb:DeleteItem'], resources: [scanTable.tableArn], conditions: items('job') }));
  scanRole.addToPolicy(new PolicyStatement({ actions: ['dynamodb:UpdateItem'], resources: [scanTable.tableArn], conditions: items('scan') }));
  scanRole.addToPolicy(new PolicyStatement({ actions: ['dynamodb:PutItem'], resources: [scanTable.tableArn], conditions: items('bundle') }));
  const scanProject = new Project(scanStack, 'WaiqConnectorScan', {
    projectName: projectNames.aws,
    description: 'LTM Well-Architected IQ live connector: one build per scan (W6a)',
    role: scanRole,
    source: Source.s3({ bucket: jobSource.bucket, path: jobSource.s3ObjectKey }),
    environment: { buildImage: LinuxBuildImage.AMAZON_LINUX_2023_5, computeType: ComputeType.SMALL, privileged: false },
    ...inVpc,
    environmentVariables: { WAIQ_TABLE: { value: scanTable.tableName }, WAIQ_SIGNING_KEY_ARN: { value: signingKey.keyArn } },
    buildSpec: BuildSpec.fromObject({ version: '0.2', phases: { build: { commands: ['python3 connector-aws.py'] } } }),
    timeout: Duration.minutes(30),
    queuedTimeout: Duration.minutes(30),
    concurrentBuildLimit: 5,
    logging: { cloudWatch: { logGroup: scanLogs } }
  });

  // The Azure and Google Cloud scan jobs (W6b): sign in with LTM's federated token, never assume a role.
  const AZURE_CLI_VERSION = '2.94.1';
  const GCLOUD_VERSION = '596.0.2';
  const install = {
    azure: [
      // Fails fast if the image's AWS CLI predates outbound identity federation (W6c V18).
      'aws sts get-web-identity-token help > /dev/null',
      'rpm --import https://packages.microsoft.com/keys/microsoft.asc',
      'dnf install -y https://packages.microsoft.com/config/rhel/9.0/packages-microsoft-prod.rpm',
      `dnf install -y azure-cli-${AZURE_CLI_VERSION}`,
      'az extension add --name resource-graph --only-show-errors'
    ],
    gcp: [
      'aws sts get-web-identity-token help > /dev/null',
      "printf '[google-cloud-cli]\\nname=Google Cloud CLI\\nbaseurl=https://packages.cloud.google.com/yum/repos/cloud-sdk-el9-x86_64\\nenabled=1\\ngpgcheck=1\\nrepo_gpgcheck=0\\ngpgkey=https://packages.cloud.google.com/yum/doc/rpm-package-key.gpg\\n' > /etc/yum.repos.d/google-cloud-sdk.repo",
      'dnf install -y libxcrypt-compat',
      `dnf install -y google-cloud-cli-${GCLOUD_VERSION}`
    ]
  } as const;
  const audiences = {
    azure: { 'ForAllValues:StringEquals': { 'sts:IdentityTokenAudience': ['api://AzureADTokenExchange'] } },
    gcp: { 'ForAllValues:StringLike': { 'sts:IdentityTokenAudience': ['https://iam.googleapis.com/projects/*/locations/global/workloadIdentityPools/ltm-waiq-*/providers/ltm-waiq-aws'] } }
  } as const;
  const federatedJobs = (['azure', 'gcp'] as const).map(cloud => {
    const Name = cloud === 'azure' ? 'Azure' : 'Gcp';
    const role = new Role(scanStack, `Waiq${Name}ScanRole`, {
      assumedBy: onlyProject(cloud),
      description: `LTM Well-Architected IQ ${cloud === 'azure' ? 'Azure' : 'Google Cloud'} scan job: signs in with a federated token, assumes no role (W6b)`
    });
    role.addToPolicy(new PolicyStatement({
      actions: ['sts:GetWebIdentityToken'], resources: ['*'],
      // AWSIdentity: the token's subject is always this role's ARN, the subject the client trusts (W6c V14; CLM-WAF-357).
      conditions: { ...audiences[cloud], Null: { 'sts:IdentityTokenAudience': 'false' }, NumericLessThanEquals: { 'sts:DurationSeconds': 1800 },
        StringEquals: { 'sts:SigningAlgorithm': 'RS256', 'sts:SubjectMode': 'AWSIdentity' } }
    }));
    role.addToPolicy(new PolicyStatement({ effect: Effect.DENY, actions: ['sts:AssumeRole'], resources: ['*'] }));
    role.addToPolicy(new PolicyStatement({
      actions: ['kms:Sign'], resources: [signingKey.keyArn],
      conditions: { StringEquals: { 'kms:SigningAlgorithm': 'ECDSA_SHA_256', 'kms:MessageType': 'RAW' } }
    }));
    role.addToPolicy(new PolicyStatement({ actions: ['dynamodb:GetItem', 'dynamodb:DeleteItem'], resources: [scanTable.tableArn], conditions: items('job') }));
    role.addToPolicy(new PolicyStatement({ actions: ['dynamodb:UpdateItem'], resources: [scanTable.tableArn], conditions: items('scan') }));
    role.addToPolicy(new PolicyStatement({ actions: ['dynamodb:PutItem'], resources: [scanTable.tableArn], conditions: items('bundle') }));
    const project = new Project(scanStack, `Waiq${Name}ConnectorScan`, {
      projectName: projectNames[cloud],
      description: `LTM Well-Architected IQ live connector for ${cloud === 'azure' ? 'Azure' : 'Google Cloud'}: one build per scan (W6b)`,
      role,
      source: Source.s3({ bucket: jobSource.bucket, path: jobSource.s3ObjectKey }),
      environment: { buildImage: LinuxBuildImage.AMAZON_LINUX_2023_5, computeType: ComputeType.SMALL, privileged: false },
      ...inVpc,
      environmentVariables: { WAIQ_TABLE: { value: scanTable.tableName }, WAIQ_SIGNING_KEY_ARN: { value: signingKey.keyArn }, ...(cloud === 'gcp' ? { CLOUDSDK_SKIP_PY_COMPILATION: { value: '1' } } : {}) },
      buildSpec: BuildSpec.fromObject({ version: '0.2', phases: { install: { commands: [...install[cloud]] }, build: { commands: [`python3 connector-${cloud}.py`] } } }),
      // Install, up to 15 minutes of sign-in and assignment waits, and the collector's 25 (W6c V13).
      timeout: Duration.minutes(45),
      queuedTimeout: Duration.minutes(30),
      concurrentBuildLimit: 5,
      logging: { cloudWatch: { logGroup: scanLogs } }
    });
    return { cloud, role, project };
  });

  // The scan API: the platform's accelerator access check, then consultants only.
  for (const [k, v] of Object.entries({
    WAIQ_SCAN_TABLE: scanTable.tableName, WAIQ_SCAN_PROJECT: scanProject.projectName, WAIQ_SCAN_PRINCIPAL: scanRole.roleArn, WAIQ_SIGNING_KEY_ARN: signingKey.keyArn,
    REPORTS_BUCKET, SUPER_ADMIN_EMAILS, ADMIN_GROUP, ALLOWED_DOMAINS: SIGNUP_ALLOWED_DOMAINS, ALLOWED_EMAILS: SIGNUP_ALLOWED_EMAILS, PROTECTED_DOMAINS
  })) scanFn.addEnvironment(k, v);
  for (const j of federatedJobs) {
    scanFn.addEnvironment(`WAIQ_${j.cloud.toUpperCase()}_SCAN_PROJECT`, j.project.projectName);
    scanFn.addEnvironment(`WAIQ_${j.cloud.toUpperCase()}_SCAN_PRINCIPAL`, j.role.roleArn);
  }
  const scanLambda = scanFn.resources.lambda;
  scanLambda.addToRolePolicy(new PolicyStatement({
    actions: ['s3:GetObject'],
    resources: [`arn:aws:s3:::${REPORTS_BUCKET}/config/rbac-permissions.json`, `arn:aws:s3:::${REPORTS_BUCKET}/config/domain-rules.json`]
  }));
  scanLambda.addToRolePolicy(new PolicyStatement({ actions: ['codebuild:StartBuild', 'codebuild:BatchGetBuilds'], resources: [scanProject.projectArn, ...federatedJobs.map(j => j.project.projectArn)] }));
  scanLambda.addToRolePolicy(new PolicyStatement({ actions: ['iam:GetOutboundWebIdentityFederationInfo'], resources: ['*'] }));
  scanLambda.addToRolePolicy(new PolicyStatement({ actions: ['dynamodb:GetItem'], resources: [scanTable.tableArn], conditions: items('auth', 'scan', 'bundle') }));
  scanLambda.addToRolePolicy(new PolicyStatement({ actions: ['dynamodb:PutItem'], resources: [scanTable.tableArn], conditions: items('auth', 'scan', 'job') }));
  scanLambda.addToRolePolicy(new PolicyStatement({ actions: ['dynamodb:UpdateItem'], resources: [scanTable.tableArn], conditions: items('auth', 'scan') }));
  scanLambda.addToRolePolicy(new PolicyStatement({ actions: ['dynamodb:DeleteItem'], resources: [scanTable.tableArn], conditions: items('job', 'bundle') }));

  // Scoring and reports verify a connector bundle's signature with the public key; neither may sign.
  for (const fn of [backend.evaluateWellArchitectedIqFunction, backend.wellArchitectedIqReportFunction]) {
    fn.addEnvironment('WAIQ_SIGNING_KEY_ARN', signingKey.keyArn);
    fn.resources.lambda.addToRolePolicy(new PolicyStatement({ actions: ['kms:GetPublicKey'], resources: [signingKey.keyArn] }));
  }
  route('/api/well-architected-iq/scan', [HttpMethod.GET, HttpMethod.POST], integrate('AdvisoryWellArchitectedIqScan', scanFn));
}
route('/api/sovereign-iq/assessment', [HttpMethod.GET, HttpMethod.POST], integrations.sovereignAssessment);
route('/api/sessions', [HttpMethod.GET, HttpMethod.POST], integrations.sessions);
route('/api/cost-iq/assessment', [HttpMethod.GET, HttpMethod.POST], integrations.costAssessment);
route('/api/cost-iq/report', [HttpMethod.GET], integrations.costReport);
route('/api/sovereign-iq/report', [HttpMethod.GET], integrations.sovereignReport);
route('/api/sovereign-iq/narrative', [HttpMethod.POST], integrations.sovereignNarrative);
route('/api/cost-iq/narrative', [HttpMethod.POST], integrations.costNarrative);

/* ------------------------------------------------------------------
 * AI narrative (Sovereign IQ PLAN S9, WS-S1): Claude in Amazon Bedrock
 * through the Messages API. The function only calls the model when
 * AI_ENABLED is 'true'. Inference stays in India (owner decision D29):
 * the role may invoke only the India inference profile from Mumbai, and
 * the model only in the two regions that profile routes to (Mumbai and
 * Hyderabad), and only through that profile.
 * ------------------------------------------------------------------ */
const narrativeAccount = Stack.of(backend.sovereignIqNarrativeFunction.resources.lambda).account;
const indiaProfileArn = `arn:aws:bedrock:ap-south-1:${narrativeAccount}:inference-profile/in.anthropic.claude-opus-5`;
// The shared Bedrock service: the Sovereign IQ narrative and the Cost IQ narrative worker (CQ8) have the same, narrow permission.
for (const narrativeLambda of [backend.sovereignIqNarrativeFunction.resources.lambda, backend.costIqNarrativeWorkerFunction.resources.lambda]) {
  narrativeLambda.addToRolePolicy(new PolicyStatement({
    actions: ['bedrock:InvokeModel', 'bedrock:InvokeModelWithResponseStream'],
    resources: [indiaProfileArn]
  }));
  narrativeLambda.addToRolePolicy(new PolicyStatement({
    actions: ['bedrock:InvokeModel', 'bedrock:InvokeModelWithResponseStream'],
    resources: ['ap-south-1', 'ap-south-2'].map(r => `arn:aws:bedrock:${r}::foundation-model/anthropic.claude-opus-5`),
    conditions: { StringEquals: { 'bedrock:InferenceProfileArn': indiaProfileArn } }
  }));
}
// The Cost IQ narrative API starts its worker asynchronously (CQ10 F1): it may invoke that one function and nothing else.
backend.costIqNarrativeFunction.addEnvironment('NARRATIVE_WORKER_FUNCTION', backend.costIqNarrativeWorkerFunction.resources.lambda.functionName);
backend.costIqNarrativeFunction.resources.lambda.addToRolePolicy(new PolicyStatement({
  actions: ['lambda:InvokeFunction'],
  resources: [backend.costIqNarrativeWorkerFunction.resources.lambda.functionArn]
}));
route('/api/evaluate/cloud-iq', [HttpMethod.POST], integrations.cloud);
route('/api/evaluate/strategy-iq', [HttpMethod.POST], integrations.strategy);
route('/api/evaluate/modernization-iq', [HttpMethod.POST], integrations.modernization);

// Identity, user administration and the reports archive
route('/api/me', [HttpMethod.GET], integrations.reports);
route('/api/users', [HttpMethod.GET], integrations.reports);
route('/api/users/create', [HttpMethod.POST], integrations.reports);
route('/api/users/set-password', [HttpMethod.POST], integrations.reports);
route('/api/users/permissions', [HttpMethod.POST], integrations.reports);
// Domain access (P1): which domains and addresses may use the platform. Administrators only (checked in the service).
route('/api/domain-rules', [HttpMethod.GET, HttpMethod.POST], integrations.reports);
route('/api/domain-rules/audit', [HttpMethod.GET], integrations.reports);
route('/api/domain-rules/check', [HttpMethod.POST], integrations.reports);
// Users and activity (P2): administrators only (checked in the service).
route('/api/activity/users', [HttpMethod.GET], integrations.reports);
route('/api/activity/assessments', [HttpMethod.GET], integrations.reports);
route('/api/activity/user', [HttpMethod.GET], integrations.reports);
route('/api/activity/export', [HttpMethod.GET], integrations.reports);
route('/api/reports/list', [HttpMethod.GET], integrations.reports);
route('/api/reports/save', [HttpMethod.POST], integrations.reports);
route('/api/reports/delete', [HttpMethod.POST], integrations.reports);
route('/api/reports/rename', [HttpMethod.POST], integrations.reports);

// Stage: throttling (tighter on admin and paid-AI routes) and JSON access logs.
const accessLogs = new LogGroup(apiStack, 'AdvisoryApiAccessLogs', {
  retention: RetentionDays.ONE_YEAR,
  removalPolicy: RemovalPolicy.RETAIN
});
const stage = advisoryApi.defaultStage!.node.defaultChild as CfnStage;
// `routeSettings` is untyped JSON passed to CloudFormation verbatim, so its keys must be PascalCase
// (unlike the typed `defaultRouteSettings`, which CDK converts).
const tight = { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 5 };
stage.defaultRouteSettings = { throttlingRateLimit: API_RATE_LIMIT, throttlingBurstLimit: API_BURST_LIMIT };
stage.routeSettings = {
  'POST /api/users/create': tight,
  'POST /api/users/set-password': tight,
  'POST /api/users/permissions': tight,
  'POST /api/domain-rules': tight,
  'POST /api/reports/delete': tight,
  // Each live scan starts a build (W6a).
  ...(WAIQ_LIVE_SCANS ? { 'POST /api/well-architected-iq/scan': tight } : {})
};
// API Gateway rejects RouteSettings that name a route which does not exist yet, and CloudFormation
// has no implicit ordering between the stage and the routes: make the stage wait for every route.
advisoryApi.node.findAll()
  .filter((c): c is CfnRoute => c instanceof CfnRoute)
  .forEach(cfnRoute => stage.addDependency(cfnRoute));
stage.accessLogSettings = {
  destinationArn: accessLogs.logGroupArn,
  format: JSON.stringify({
    requestId: '$context.requestId',
    time: '$context.requestTime',
    ip: '$context.identity.sourceIp',
    method: '$context.httpMethod',
    route: '$context.routeKey',
    status: '$context.status',
    latencyMs: '$context.responseLatency',
    user: '$context.authorizer.claims.email',
    authError: '$context.authorizer.error'
  })
};

/* ------------------------------------------------------------------
 * Accelerators API (pre-Phase-1, no authorizer).
 * - Cost IQ and Resilience IQ are served here, unchanged, and are maintained
 *   separately; their pages read this API's URL from custom.apiUrl.
 * - The seven accelerators that moved to the Advisory API keep their old routes
 *   here only during cutover: set LTM_KEEP_LEGACY_API=false to remove those routes.
 * ------------------------------------------------------------------ */
const acceleratorsApi = new HttpApi(apiStack, 'AcceleratorsHttpApi', { apiName: 'ltm-accelerators-api' });
const legacyRoute = (path: string, methods: HttpMethod[], integration: HttpLambdaIntegration) =>
  acceleratorsApi.addRoutes({ path, methods, integration });

// Resilience IQ assessment persistence. Same platform Cognito identity as the Advisory API (no separate
// login); API Gateway validates the ID token before the Lambda runs. OPTIONS stays open so the browser's
// CORS preflight reaches the Lambda, which answers it. Construct IDs match the earlier dev deployment.
const resilienceAssessmentAuthorizer = new HttpJwtAuthorizer('ResilienceAssessmentJwtAuthorizer', COGNITO_ISSUER, {
  jwtAudience: [USER_POOL_CLIENT_ID],
  identitySource: ['$request.header.Authorization']
});
const resilienceAssessmentIntegration = integrate('ManageResilienceAssessmentIntegration', backend.manageResilienceAssessmentFunction);
acceleratorsApi.addRoutes({
  path: '/api/resilience-iq/assessment',
  methods: [HttpMethod.GET, HttpMethod.POST],
  integration: resilienceAssessmentIntegration,
  authorizer: resilienceAssessmentAuthorizer
});
legacyRoute('/api/resilience-iq/assessment', [HttpMethod.OPTIONS], resilienceAssessmentIntegration);

// Cost IQ and Resilience IQ (as on main)
const costIqIntegration = integrate('EvaluateCostIqIntegration', backend.evaluateCostIqFunction);
const resilienceIntegration = integrate('EvaluateResilienceIqIntegration', backend.evaluateResilienceIqFunction);
const resilienceEvidenceIntegration = integrate('ManageResilienceEvidenceIntegration', backend.manageResilienceEvidenceFunction);
// Resilience IQ scoring (POST) and evidence (GET lists an assessment's evidence, POST changes its status) need
// the platform Cognito token (the page already sends it); OPTIONS stays open for the preflight, which the Lambdas answer.
for (const [path, integration, methods] of [
  ['/api/evaluate/resilience-iq', resilienceIntegration, [HttpMethod.POST]],
  ['/api/resilience-iq/evidence', resilienceEvidenceIntegration, [HttpMethod.GET, HttpMethod.POST]]
] as const) {
  acceleratorsApi.addRoutes({ path, methods: [...methods], integration, authorizer: resilienceAssessmentAuthorizer });
  legacyRoute(path, [HttpMethod.OPTIONS], integration);
}
// Cost IQ scoring, questions and AI routes were open to anyone; they now need the platform Cognito token (CQ1) and the
// handler checks the caller's Cost IQ access. OPTIONS stays open for the preflight, which the Lambda answers.
for (const [path, methods] of [
  ['/api/evaluate/cost-iq', [HttpMethod.POST]],
  ['/api/evaluate/cost-iq/{proxy+}', [HttpMethod.GET, HttpMethod.POST]]
] as const) {
  acceleratorsApi.addRoutes({ path, methods: [...methods], integration: costIqIntegration, authorizer: resilienceAssessmentAuthorizer });
  legacyRoute(path, [HttpMethod.OPTIONS], costIqIntegration);
}

// Advisory-API accelerators: old unauthenticated routes, kept only during cutover. FinOps IQ, FinOps Value
// Case, Sovereign IQ and Posture IQ are already off (CIO-readiness F0, decision D11; Sovereign IQ PLAN S5): their pages
// use the Advisory API only.
if (KEEP_LEGACY_API) {
  legacyRoute('/api/evaluate/cloud-iq', [HttpMethod.POST, HttpMethod.OPTIONS], integrate('EvaluateCloudIqIntegration', backend.evaluateCloudIqFunction));
  legacyRoute('/api/evaluate/strategy-iq', [HttpMethod.POST, HttpMethod.OPTIONS], integrate('EvaluateStrategyIqIntegration', backend.evaluateStrategyIqFunction));
  legacyRoute('/api/evaluate/modernization-iq', [HttpMethod.POST, HttpMethod.OPTIONS], integrate('EvaluateModernizationIqIntegration', backend.evaluateModernizationIqFunction));
}

backend.addOutput({
  custom: {
    // Read by scripts/generate-cost-iq-runtime-config.cjs (Cost IQ and Resilience IQ pages).
    apiUrl: acceleratorsApi.url,
    // Read by scripts/generate-runtime-config.cjs (portal and the seven Advisory-API accelerators).
    advisoryApiUrl: advisoryApi.url,
    cognito: { region: REGION, userPoolId: USER_POOL_ID, clientId: USER_POOL_CLIENT_ID },
    // Read by scripts/generate-runtime-config.cjs: pages show a feature only when the backend deploys it.
    features: { wellArchitectedIqLiveScans: WAIQ_LIVE_SCANS }
  }
});
