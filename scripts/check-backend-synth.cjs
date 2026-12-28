'use strict';
/**
 * Synthesizes the Amplify backend (the CloudFormation templates Amplify would deploy) without
 * AWS credentials, then asserts the platform's security properties:
 *   - every Advisory API route requires the Cognito JWT authorizer
 *   - CORS never allows "*"
 *   - the stage is throttled and access-logged
 *   - no Lambda IAM policy grants "*" resources
 *   - every Cost IQ function keeps its logs for one year, never indefinitely
 *   - every function bundles successfully (synthesis fails otherwise)
 *   - Well-Architected IQ live scans exist only when LTM_WAIQ_LIVE_SCANS=enabled, and then within the design's limits
 *
 * Run: npm run check:backend   (takes a few minutes: it bundles every Lambda)
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ltm-synth-'));
const legacy = process.env.LTM_KEEP_LEGACY_API;

console.log(`Synthesizing backend into ${outDir} (LTM_KEEP_LEGACY_API=${legacy ?? 'false'}, LTM_WAIQ_LIVE_SCANS=${process.env.LTM_WAIQ_LIVE_SCANS ?? 'disabled'}) ...`);
execFileSync(process.execPath, [require.resolve('tsx/cli'), 'amplify/backend.ts'], {
  cwd: root,
  stdio: ['ignore', 'ignore', 'inherit'],
  env: {
    ...process.env,
    CDK_OUTDIR: outDir,
    CDK_CONTEXT_JSON: JSON.stringify({
      'amplify-backend-namespace': 'ci',
      'amplify-backend-name': 'main',
      'amplify-backend-type': 'branch'
    }),
    CDK_DEFAULT_ACCOUNT: '000000000000',
    CDK_DEFAULT_REGION: 'ap-south-1'
  }
});

const templates = fs.readdirSync(outDir)
  .filter(f => f.endsWith('.template.json'))
  .map(f => ({ file: f, json: JSON.parse(fs.readFileSync(path.join(outDir, f), 'utf8')) }));
const resources = templates.flatMap(t => Object.entries(t.json.Resources || {}).map(([id, r]) => ({ id, ...r, file: t.file })));
const ofType = type => resources.filter(r => r.Type === type);

const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

const apis = ofType('AWS::ApiGatewayV2::Api');
const advisory = apis.find(a => a.Properties.Name === 'ltm-advisory-api');
check(!!advisory, 'Advisory API (ltm-advisory-api) is missing');

if (advisory) {
  const routes = ofType('AWS::ApiGatewayV2::Route').filter(r => r.Properties.ApiId?.Ref === advisory.id);
  // 3 scoring routes; FinOps IQ v3 and Sovereign IQ v4 scoring, save/resume and report (and Sovereign IQ's narrative);
  // identity, user administration and reports archive routes.
  const required = ['POST /api/evaluate/cloud-iq', 'POST /api/evaluate/strategy-iq',
    'POST /api/evaluate/sovereign-iq/v4', 'POST /api/evaluate/well-architected-iq', 'POST /api/well-architected-iq/report', 'GET /api/sovereign-iq/assessment', 'POST /api/sovereign-iq/assessment',
    'GET /api/sovereign-iq/report', 'POST /api/sovereign-iq/narrative',
    'POST /api/evaluate/modernization-iq', 'POST /api/evaluate/finops-iq/v3', 'GET /api/finops-iq/assessment',
    'POST /api/finops-iq/assessment', 'GET /api/finops-iq/report', 'GET /api/me', 'GET /api/users', 'POST /api/users/create',
    'POST /api/users/set-password', 'POST /api/users/permissions', 'GET /api/domain-rules', 'POST /api/domain-rules',
    'GET /api/domain-rules/audit', 'POST /api/domain-rules/check', 'GET /api/activity/users', 'GET /api/activity/user', 'GET /api/activity/assessments',
    'GET /api/activity/export', 'GET /api/reports/list',
    'POST /api/reports/save', 'POST /api/reports/delete', 'POST /api/reports/rename'];
  const keys = routes.map(r => r.Properties.RouteKey);
  for (const k of required) check(keys.includes(k), `Advisory API is missing route ${k}`);
  for (const r of routes) {
    check(r.Properties.AuthorizationType === 'JWT', `route ${r.Properties.RouteKey} does not require the JWT authorizer`);
    check(!/^OPTIONS /.test(r.Properties.RouteKey), `explicit OPTIONS route ${r.Properties.RouteKey} would bypass API Gateway CORS handling`);
  }
  const cors = advisory.Properties.CorsConfiguration || {};
  check(Array.isArray(cors.AllowOrigins) && cors.AllowOrigins.length > 0, 'Advisory API has no CORS origin allowlist');
  check(!(cors.AllowOrigins || []).includes('*'), 'Advisory API CORS allows "*"');
  // API Gateway HTTP APIs reject partial wildcards such as https://*.example.com at deploy time.
  for (const origin of cors.AllowOrigins || []) {
    check(/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin), `Advisory API CORS origin "${origin}" is not an exact origin (API Gateway rejects it)`);
  }

  const authorizers = ofType('AWS::ApiGatewayV2::Authorizer').filter(a => a.Properties.ApiId?.Ref === advisory.id);
  check(authorizers.length === 1 && authorizers[0].Properties.AuthorizerType === 'JWT', 'Advisory API must have exactly one JWT authorizer');
  const jwt = authorizers[0]?.Properties.JwtConfiguration || {};
  // The issuer is the backend's own user pool: in the API stack it is "https://cognito-idp.<region>.amazonaws.com/"
  // joined with a reference to the auth stack's user pool (a fixed pool ID is accepted too).
  const join = jwt.Issuer?.['Fn::Join']?.[1] || [];
  const poolRef = JSON.stringify(join[1] || '');
  check(/^https:\/\/cognito-idp\.[a-z0-9-]+\.amazonaws\.com\/[a-z0-9-]+_[A-Za-z0-9]+$/.test(typeof jwt.Issuer === 'string' ? jwt.Issuer : '') ||
    (/^https:\/\/cognito-idp\.[a-z0-9-]+\.amazonaws\.com\/$/.test(join[0] || '') && /UserPool/.test(poolRef) && !/AppClient/.test(poolRef)),
    `JWT issuer is not a Cognito user pool: ${JSON.stringify(jwt.Issuer)}`);
  check(Array.isArray(jwt.Audience) && jwt.Audience.length > 0, 'JWT authorizer has no audience (app client)');

  // Sign-in (23 Oct 2026): administrator-created accounts only, deletion protection, password sign-in for the portal,
  // and the allowlist on the pre-sign-up trigger.
  const pools = ofType('AWS::Cognito::UserPool');
  check(pools.length === 1, `expected one user pool, found ${pools.length}`);
  for (const p of pools) {
    check(p.Properties.AdminCreateUserConfig?.AllowAdminCreateUserOnly === true, 'user pool allows self-registration');
    check(p.Properties.DeletionProtection === 'ACTIVE', 'user pool has no deletion protection');
  }
  for (const c of ofType('AWS::Cognito::UserPoolClient')) {
    check((c.Properties.ExplicitAuthFlows || []).includes('ALLOW_USER_PASSWORD_AUTH'), `app client ${c.id} does not allow the portal's password sign-in`);
  }
  const preSignUp = ofType('AWS::Lambda::Function').find(f => /presignup/i.test(f.id));
  const allowed = String(preSignUp?.Properties.Environment?.Variables?.ALLOWED_DOMAINS || '').split(',');
  check(['ltm.com', 'ey.com'].every(d => allowed.includes(d)), `pre-sign-up allowlist is ${allowed.join(',') || 'missing'}`);

  // Domain access (P1, 3 Nov 2026): a sign-in check beside the sign-up one, both able to read the rules and nothing else.
  const triggers = ofType('AWS::Lambda::Function').filter(f => /pre-?sign-?up|pre-?authentication/i.test(f.id));
  check(triggers.length === 2, `expected the pre-sign-up and pre-authentication triggers, found ${triggers.map(f => f.id).join(',') || 'none'}`);
  for (const f of triggers) {
    const env = f.Properties.Environment?.Variables || {};
    check(!!env.PROTECTED_DOMAINS && !!env.REPORTS_BUCKET, `${f.id} has no protected entries or rules bucket`);
  }
  const lambdaConfig = pools[0]?.Properties.LambdaConfig || {};
  check(!!lambdaConfig.PreAuthentication, 'the user pool has no pre-authentication trigger');
  const policies = ofType('AWS::IAM::Policy');
  const rulesRead = policies.filter(p => JSON.stringify(p.Properties.PolicyDocument).includes('config/domain-rules.json'));
  check(rulesRead.length >= 3, `expected the triggers, the services and the reports service to read config/domain-rules.json, found ${rulesRead.length} policies`);
  for (const p of rulesRead) {
    const statements = [].concat(p.Properties.PolicyDocument.Statement || []);
    const touching = statements.filter(st => JSON.stringify(st.Resource).includes('domain-rules'));
    for (const st of touching) {
      const actions = [].concat(st.Action);
      const writes = actions.some(a => /Put|Delete/.test(a));
      const reportsRole = JSON.stringify(p.Properties.Roles).includes('reports');
      check(!writes || reportsRole, `${p.id} can write the domain rules but is not the reports service`);
      check(!actions.some(a => /Delete/.test(a)), `${p.id} can delete the domain rules or their audit trail`);
    }
  }

  // User activity (P2, 3 Nov 2026): a table that expires its items, is kept if the stack goes, and is written only by the
  // sign-in recorder and the assessment services (never with Scan or Query), and read only by the reports service.
  const activityTables = ofType('AWS::DynamoDB::Table').filter(t => (t.Properties.KeySchema || []).length === 2 && (t.Properties.KeySchema || []).some(k => k.AttributeName === 'pk') && !JSON.stringify(t.Properties.TableName || '').includes('Amplify'));
  check(activityTables.length === 1, `expected one user activity table, found ${activityTables.length}`);
  for (const t of activityTables) {
    check(t.Properties.TimeToLiveSpecification?.Enabled === true && t.Properties.TimeToLiveSpecification?.AttributeName === 'expiresAt', 'the activity table does not expire its items (expiresAt)');
    check(t.Properties.DeletionProtectionEnabled === true, 'the activity table has no deletion protection');
    check(t.DeletionPolicy === 'Retain', 'the activity table would be deleted with its stack');
    check(t.Properties.PointInTimeRecoverySpecification?.PointInTimeRecoveryEnabled === true, 'the activity table has no point-in-time recovery');
  }
  const activityPolicies = ofType('AWS::IAM::Policy').map(p => ({ p, statements: [].concat(p.Properties.PolicyDocument.Statement || []).filter(st => /dynamodb:/.test(JSON.stringify(st.Action)) && /UserActivity/.test(JSON.stringify(st.Resource))) })).filter(x => x.statements.length);
  check(activityPolicies.length >= 5, `expected the recorder, the three assessment services and the reports service to use the activity table, found ${activityPolicies.length} policies`);
  for (const { p, statements } of activityPolicies) {
    const actions = statements.flatMap(st => [].concat(st.Action));
    const roles = JSON.stringify(p.Properties.Roles);
    if (/reports/i.test(roles)) check(actions.every(a => /Query|Scan/.test(a)), `${p.id} (reports service) may do more than read the activity table: ${actions}`);
    else check(actions.every(a => /UpdateItem|PutItem|DeleteItem/.test(a)) && !actions.some(a => /Scan|Query|GetItem|BatchGet/.test(a)), `${p.id} may read the activity table or do more than write it: ${actions}`);
    check(!statements.some(st => JSON.stringify(st.Resource).includes('*') && !/UserActivity/.test(JSON.stringify(st.Resource))), `${p.id} reaches beyond the activity table`);
  }
  check(!!(pools[0]?.Properties.LambdaConfig || {}).PostAuthentication, 'the user pool has no post-authentication trigger');

  const stage = ofType('AWS::ApiGatewayV2::Stage').find(s => s.Properties.ApiId?.Ref === advisory.id);
  check(!!stage?.Properties.DefaultRouteSettings?.ThrottlingRateLimit, 'Advisory API stage is not throttled');
  check(!!stage?.Properties.AccessLogSettings?.DestinationArn, 'Advisory API stage has no access logging');
  // Per-route settings fail at deploy time unless the stage is created after those routes.
  const routeIdByKey = Object.fromEntries(routes.map(r => [r.Properties.RouteKey, r.id]));
  const dependsOn = [].concat(stage?.DependsOn || []);
  // CloudFormation rejects camelCase keys here ("Unrecognized field throttlingBurstLimit").
  const allowedRouteSettingKeys = ['ThrottlingBurstLimit', 'ThrottlingRateLimit', 'LoggingLevel', 'DetailedMetricsEnabled', 'DataTraceEnabled'];
  for (const settings of [stage?.Properties.DefaultRouteSettings || {}, ...Object.values(stage?.Properties.RouteSettings || {})]) {
    for (const k of Object.keys(settings)) check(allowedRouteSettingKeys.includes(k), `stage route setting key "${k}" is not a CloudFormation property name`);
  }
  for (const key of Object.keys(stage?.Properties.RouteSettings || {})) {
    check(dependsOn.includes(routeIdByKey[key]), `stage RouteSettings names "${key}" but the stage does not DependsOn that route (deploy-time race)`);
  }
}

// The Accelerators API stays (it serves Cost IQ and Resilience IQ). After cutover it must no
// longer expose unauthenticated routes for the seven Advisory-API accelerators.
const legacyApi = apis.find(a => a.Properties.Name === 'ltm-accelerators-api');
// Off by default since 24 Oct 2026 (amplify/config.ts); checked unless LTM_KEEP_LEGACY_API=true restores them.
if (legacyApi && String(legacy).toLowerCase() !== 'true') {
  const moved = /^(POST|OPTIONS) \/api\/evaluate\/(finops-value-case|finops-iq|posture-iq|sovereign-iq|cloud-iq|strategy-iq|modernization-iq)$/;
  const leftovers = ofType('AWS::ApiGatewayV2::Route')
    .filter(r => r.Properties.ApiId?.Ref === legacyApi.id && moved.test(r.Properties.RouteKey))
    .map(r => r.Properties.RouteKey);
  check(leftovers.length === 0, `unauthenticated legacy routes remain after cutover: ${leftovers.join(', ')}`);
}

// Accelerator access on the server (24 Oct 2026): every accelerator service can read the saved permissions.
{
  const services = /(evaluate(finops|sovereign|cloud|strategy|modernization|resilience|wellarchitected)iq|manage(finops|sovereign)assessment|(finops|sovereign)iqreport|manageresilience(assessment|evidence))lambda/i;
  const fns = ofType('AWS::Lambda::Function').filter(f => services.test(f.id));
  check(fns.length === 13, `expected 13 accelerator services, found ${fns.length}`);
  for (const f of fns) {
    const env = f.Properties.Environment?.Variables || {};
    check(!!env.REPORTS_BUCKET && 'SUPER_ADMIN_EMAILS' in env && !!env.ADMIN_GROUP, `${f.id} cannot check accelerator access (REPORTS_BUCKET, SUPER_ADMIN_EMAILS, ADMIN_GROUP)`);
  }
}

// Well-Architected IQ live scans (W6a, W6-DESIGN.md section 11). Off unless LTM_WAIQ_LIVE_SCANS=enabled (amplify/config.ts): then
// none of the live connector exists. On, its parts have the limits the design sets: only the scan job signs, and it may assume
// only ltm-waiq-scan-* roles outside LTM's account; each role touches only the kinds of scan table item it needs; scoring and
// reports may read the public key, nothing more.
{
  const on = process.env.LTM_WAIQ_LIVE_SCANS === 'enabled';
  const scanRoutes = ofType('AWS::ApiGatewayV2::Route').map(r => r.Properties.RouteKey).filter(k => /\/api\/well-architected-iq\/scan/.test(k)).sort();
  const projects = ofType('AWS::CodeBuild::Project');
  const signingKeys = ofType('AWS::KMS::Key').filter(k => k.Properties.KeyUsage === 'SIGN_VERIFY');
  const scanFns = ofType('AWS::Lambda::Function').filter(f => /^wellarchitectediqscanlambda/i.test(f.id));
  const withKey = ofType('AWS::Lambda::Function').filter(f => 'WAIQ_SIGNING_KEY_ARN' in (f.Properties.Environment?.Variables || {}));
  const scanTables = ofType('AWS::DynamoDB::Table').filter(t => /^WaiqScans/.test(t.id));
  const actionsOf = st => [].concat(st.Action || []);
  const grantsTo = logicalId => ofType('AWS::IAM::Policy').filter(p => JSON.stringify(p.Properties.Roles || []).includes(logicalId)).flatMap(p => [].concat(p.Properties.PolicyDocument?.Statement || []));
  const everyGrant = ofType('AWS::IAM::Policy').flatMap(p => [].concat(p.Properties.PolicyDocument?.Statement || []).map(st => ({ roles: JSON.stringify(p.Properties.Roles || []), st })));
  // Scan table grants by action, each listing the item kinds (dynamodb:LeadingKeys) it may touch.
  const tableGrants = sts => {
    const out = {};
    for (const st of sts.filter(s => s.Effect === 'Allow' && actionsOf(s).some(a => /^dynamodb:/.test(a)))) {
      const kinds = [].concat(st.Condition?.['ForAllValues:StringLike']?.['dynamodb:LeadingKeys'] || []);
      check(kinds.length > 0, `a scan table grant (${actionsOf(st).join(',')}) names no item kind`);
      for (const a of actionsOf(st)) out[a] = [...(out[a] || []), ...kinds].sort();
    }
    return JSON.stringify(Object.fromEntries(Object.entries(out).sort()));
  };
  const expect = o => JSON.stringify(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.map(x => `${x}#*`).sort()]).sort()));
  if (!on) {
    check(scanRoutes.length === 0, `live scan routes exist with live scans off: ${scanRoutes.join(', ')}`);
    check(projects.length + signingKeys.length + scanFns.length + scanTables.length === 0, 'live scan resources exist with live scans off');
    check(withKey.length === 0, `functions carry the connector key with live scans off: ${withKey.map(f => f.id).join(', ')}`);
  } else {
    check(JSON.stringify(scanRoutes) === JSON.stringify(['GET /api/well-architected-iq/scan', 'POST /api/well-architected-iq/scan']), `live scan routes are ${scanRoutes.join(', ') || 'missing'}`);
    const stage = ofType('AWS::ApiGatewayV2::Stage').find(s => s.Properties.ApiId?.Ref === advisory?.id);
    check((stage?.Properties.RouteSettings?.['POST /api/well-architected-iq/scan']?.ThrottlingRateLimit ?? 99) <= 2, 'starting a live scan is not on the tight throttle');
    check(signingKeys.length === 1 && signingKeys[0].Properties.KeySpec === 'ECC_NIST_P256' && signingKeys[0].DeletionPolicy === 'Retain', 'expected one ECC_NIST_P256 signing key, kept if its stack goes');
    check(projects.length === 3, `expected three scan jobs (CodeBuild projects: AWS, Azure, Google Cloud), found ${projects.length}`);
    const project = projects.find(p => p.id.startsWith('WaiqConnectorScan'));
    const env = project?.Properties.Environment || {};
    check(env.Image === 'aws/codebuild/amazonlinux-x86_64-standard:5.0' && env.PrivilegedMode === false, `the scan job runs ${env.Image}${env.PrivilegedMode ? ', privileged' : ''}`);
    check(Number(project?.Properties.TimeoutInMinutes) <= 30, `the scan job may run ${project?.Properties.TimeoutInMinutes} minutes`);
    check(project?.Properties.Source?.Type === 'S3' && /python3 connector-aws\.py/.test(String(project?.Properties.Source?.BuildSpec)), 'the scan job does not run connector-aws.py from its S3 source');
    const jobLogs = resources.find(r => r.Type === 'AWS::Logs::LogGroup' && r.id === project?.Properties.LogsConfig?.CloudWatchLogs?.GroupName?.Ref);
    check(jobLogs?.Properties.RetentionInDays === 365, 'the scan job must keep its logs for one year');
    const scanRoleId = project?.Properties.ServiceRole?.['Fn::GetAtt']?.[0];
    const scanRole = resources.find(r => r.Type === 'AWS::IAM::Role' && r.id === scanRoleId);
    const trust = [].concat(scanRole?.Properties.AssumeRolePolicyDocument?.Statement || []);
    check(trust.length === 1 && trust[0].Principal?.Service === 'codebuild.amazonaws.com' && !!trust[0].Condition?.StringEquals?.['aws:SourceAccount'], 'the scan role must be trusted by CodeBuild in this account only');
    // W6c V14: each scan role's trust names its own project, and each project has that fixed name.
    const onlyItsProject = (tr, job, cloud) => JSON.stringify(tr?.Condition?.StringEquals?.['aws:SourceArn'] ?? '').includes(`:project/`)
      && JSON.stringify(tr?.Condition?.StringEquals?.['aws:SourceArn']).includes(`-waiq-${cloud}-scan`) && JSON.stringify(job?.Properties.Name ?? '').includes(`-waiq-${cloud}-scan`);
    check(onlyItsProject(trust[0], project, 'aws'), 'the AWS scan role must be trusted only by its own CodeBuild project (aws:SourceArn)');
    const jobGrants = grantsTo(scanRoleId);
    const assume = jobGrants.filter(st => st.Effect === 'Allow' && actionsOf(st).some(a => /^sts:/.test(a)));
    check(assume.length === 1 && actionsOf(assume[0]).join() === 'sts:AssumeRole' && JSON.stringify(assume[0].Resource) === '"arn:aws:iam::*:role/ltm-waiq-scan-*"', 'the scan role may assume only roles named ltm-waiq-scan-*');
    check(jobGrants.some(st => st.Effect === 'Deny' && actionsOf(st).includes('sts:AssumeRole') && /AWS::AccountId/.test(JSON.stringify(st.Resource)) && /:role\/\*/.test(JSON.stringify(st.Resource))), "the scan role is not denied the roles in LTM's own account");
    const signers = everyGrant.filter(({ st }) => st.Effect === 'Allow' && actionsOf(st).some(a => /^kms:(Sign|\*)$/.test(a)));
    const jobRoleIds = projects.map(p => p.Properties.ServiceRole?.['Fn::GetAtt']?.[0]);
    check(signers.length === 3 && signers.every(s => jobRoleIds.some(id => s.roles.includes(id))), `only the scan jobs may sign; found ${signers.length} grant(s)`);
    for (const s of signers) {
      const cond = s.st.Condition?.StringEquals || {};
      check(cond['kms:SigningAlgorithm'] === 'ECDSA_SHA_256' && cond['kms:MessageType'] === 'RAW', 'a scan job may sign other than RAW messages with ECDSA_SHA_256');
    }
    check(tableGrants(jobGrants) === expect({ 'dynamodb:GetItem': ['job'], 'dynamodb:DeleteItem': ['job'], 'dynamodb:UpdateItem': ['scan'], 'dynamodb:PutItem': ['bundle'] }), `the scan job's table grants are ${tableGrants(jobGrants)}`);
    // The Azure and Google Cloud scan jobs (W6b): each may only get an RS256 token of 30 minutes at most for its own cloud's
    // audience, and may assume no role at all; otherwise they have the AWS job's limits.
    const fedRoleIds = [];
    for (const [cloud, Name, audienceOp, audience] of [
      ['azure', 'Azure', 'ForAllValues:StringEquals', 'api://AzureADTokenExchange'],
      ['gcp', 'Gcp', 'ForAllValues:StringLike', 'https://iam.googleapis.com/projects/*/locations/global/workloadIdentityPools/ltm-waiq-*/providers/ltm-waiq-aws']]) {
      const job = projects.find(p => p.id.startsWith(`Waiq${Name}ConnectorScan`));
      const je = job?.Properties.Environment || {};
      check(je.Image === 'aws/codebuild/amazonlinux-x86_64-standard:5.0' && je.PrivilegedMode === false && Number(job?.Properties.TimeoutInMinutes) <= 45, `the ${cloud} scan job is missing, privileged or long`);
      const spec = String(job?.Properties.Source?.BuildSpec);
      check(spec.includes('aws sts get-web-identity-token help'), `the ${cloud} scan job does not first check that its AWS CLI can get a federated token`);
      check(job?.Properties.Source?.Type === 'S3' && spec.includes(`python3 connector-${cloud}.py`), `the ${cloud} scan job does not run connector-${cloud}.py from its S3 source`);
      check(cloud === 'azure' ? /azure-cli-\d+\.\d+\.\d+/.test(spec) : /google-cloud-cli-\d+\.\d+\.\d+/.test(spec), `the ${cloud} scan job does not install a pinned CLI version`);
      check(job?.Properties.LogsConfig?.CloudWatchLogs?.GroupName?.Ref === project?.Properties.LogsConfig?.CloudWatchLogs?.GroupName?.Ref, `the ${cloud} scan job does not log to the scan log group`);
      const roleId = job?.Properties.ServiceRole?.['Fn::GetAtt']?.[0];
      fedRoleIds.push(roleId);
      const role = resources.find(r => r.Type === 'AWS::IAM::Role' && r.id === roleId);
      const tr = [].concat(role?.Properties.AssumeRolePolicyDocument?.Statement || []);
      check(roleId !== scanRoleId && tr.length === 1 && tr[0].Principal?.Service === 'codebuild.amazonaws.com' && !!tr[0].Condition?.StringEquals?.['aws:SourceAccount'], `the ${cloud} scan role must be its own, trusted by CodeBuild in this account only`);
      check(onlyItsProject(tr[0], job, cloud), `the ${cloud} scan role must be trusted only by its own CodeBuild project (aws:SourceArn)`);
      const g = grantsTo(roleId);
      const sts = g.filter(st => st.Effect === 'Allow' && actionsOf(st).some(a => /^sts:/.test(a)));
      const c = sts[0]?.Condition || {};
      check(sts.length === 1 && actionsOf(sts[0]).join() === 'sts:GetWebIdentityToken'
        && JSON.stringify(c[audienceOp]?.['sts:IdentityTokenAudience']) === JSON.stringify([audience]) && c.Null?.['sts:IdentityTokenAudience'] === 'false'
        && Number(c.NumericLessThanEquals?.['sts:DurationSeconds']) <= 1800 && c.StringEquals?.['sts:SigningAlgorithm'] === 'RS256' && c.StringEquals?.['sts:SubjectMode'] === 'AWSIdentity',
        `the ${cloud} scan role may get tokens other than RS256, 30 minutes at most, with its own ARN as subject (AWSIdentity), for ${audience}`);
      check(g.some(st => st.Effect === 'Deny' && actionsOf(st).includes('sts:AssumeRole') && st.Resource === '*'), `the ${cloud} scan role is not denied every sts:AssumeRole`);
      check(tableGrants(g) === expect({ 'dynamodb:GetItem': ['job'], 'dynamodb:DeleteItem': ['job'], 'dynamodb:UpdateItem': ['scan'], 'dynamodb:PutItem': ['bundle'] }), `the ${cloud} scan job's table grants are ${tableGrants(g)}`);
    }
    const tokenGrants = everyGrant.filter(({ st }) => st.Effect === 'Allow' && actionsOf(st).some(a => /^sts:(GetWebIdentityToken|\*)$/.test(a)));
    check(tokenGrants.length === 2 && tokenGrants.every(t => fedRoleIds.some(id => t.roles.includes(id))), 'only the Azure and Google Cloud scan jobs may get federated tokens');
    check(scanFns.length === 1, `expected one scan API function, found ${scanFns.length}`);
    const fn = scanFns[0];
    const fenv = fn?.Properties.Environment?.Variables || {};
    check(['WAIQ_SCAN_TABLE', 'WAIQ_SCAN_PROJECT', 'WAIQ_SCAN_PRINCIPAL', 'WAIQ_AZURE_SCAN_PROJECT', 'WAIQ_AZURE_SCAN_PRINCIPAL', 'WAIQ_GCP_SCAN_PROJECT', 'WAIQ_GCP_SCAN_PRINCIPAL', 'REPORTS_BUCKET', 'ADMIN_GROUP'].every(k => !!fenv[k]) && 'SUPER_ADMIN_EMAILS' in fenv, 'the scan API lacks its settings or the accelerator access check');
    const apiGrants = grantsTo(fn?.Properties.Role?.['Fn::GetAtt']?.[0] || '-');
    check(tableGrants(apiGrants) === expect({ 'dynamodb:GetItem': ['auth', 'scan', 'bundle'], 'dynamodb:PutItem': ['auth', 'scan', 'job'], 'dynamodb:UpdateItem': ['auth', 'scan'], 'dynamodb:DeleteItem': ['job', 'bundle'] }), `the scan API's table grants are ${tableGrants(apiGrants)}`);
    check(!apiGrants.some(st => st.Effect === 'Allow' && actionsOf(st).some(a => /^(sts|kms):/.test(a))), 'the scan API may assume roles or use the signing key');
    const builds = apiGrants.filter(st => actionsOf(st).some(a => /^codebuild:/.test(a)));
    const buildTargets = [].concat(builds[0]?.Resource || []).map(r => JSON.stringify(r));
    check(builds.length === 1 && actionsOf(builds[0]).sort().join() === 'codebuild:BatchGetBuilds,codebuild:StartBuild' && buildTargets.length === 3
      && ['WaiqConnectorScan', 'WaiqAzureConnectorScan', 'WaiqGcpConnectorScan'].every(n => buildTargets.some(r => r.includes(n))), `the scan API may do more than start and read builds of the three scan jobs: ${buildTargets.join(' ')}`);
    const iamGrants = apiGrants.filter(st => st.Effect === 'Allow' && actionsOf(st).some(a => /^iam:/.test(a)));
    check(iamGrants.length === 1 && actionsOf(iamGrants[0]).join() === 'iam:GetOutboundWebIdentityFederationInfo', 'the scan API may do more in IAM than read the federation issuer');
    const verifiers = everyGrant.filter(({ st }) => actionsOf(st).includes('kms:GetPublicKey'));
    check(verifiers.length === 2 && verifiers.every(v => /evaluatewellarchitectediq|wellarchitectediqreport/.test(v.roles)), 'only scoring and reports may read the connector public key');
    check(withKey.length === 3 && ['evaluatewellarchitectediq', 'wellarchitectediqreport', 'wellarchitectediqscan'].every(n => withKey.some(f => f.id.toLowerCase().startsWith(n))), `the connector key reaches ${withKey.map(f => f.id).join(', ')}`);
    // W6c-3 (W6C-REVIEW V27): the scan builds run in private subnets of their own VPC, with HTTPS and DNS out only, LTM's
    // services through endpoints, one NAT gateway, and a DNS Firewall that answers only the allowed domains.
    const vpcs = resources.filter(r => r.Type === 'AWS::EC2::VPC');
    check(vpcs.length === 1, `expected one scan VPC, found ${vpcs.length}`);
    check(resources.filter(r => r.Type === 'AWS::EC2::NatGateway').length === 1, 'the scan VPC should have one NAT gateway');
    const sgIds = new Set();
    for (const p of projects) {
      const vc = p.Properties.VpcConfig || {};
      check(!!vc.VpcId && [].concat(vc.Subnets || []).length >= 2 && [].concat(vc.SecurityGroupIds || []).length === 1, `${p.id} does not run in the scan VPC's private subnets`);
      for (const g of [].concat(vc.SecurityGroupIds || [])) sgIds.add(g?.['Fn::GetAtt']?.[0]);
      for (const sn of [].concat(vc.Subnets || [])) {
        const subnet = resources.find(r => r.Type === 'AWS::EC2::Subnet' && r.id === sn?.Ref);
        check(subnet?.Properties.MapPublicIpOnLaunch !== true, `${p.id} runs in a public subnet`);
      }
    }
    check(sgIds.size === 1, 'the three scan jobs should share one security group');
    const sg = resources.find(r => r.Type === 'AWS::EC2::SecurityGroup' && sgIds.has(r.id));
    const egress = [].concat(sg?.Properties.SecurityGroupEgress || []);
    check(!(sg?.Properties.SecurityGroupIngress || []).length && egress.length === 3
      && egress.some(e => e.CidrIp === '0.0.0.0/0' && e.IpProtocol === 'tcp' && e.FromPort === 443 && e.ToPort === 443)
      && egress.filter(e => e.CidrIp !== '0.0.0.0/0' && e.FromPort === 53 && e.ToPort === 53).length === 2,
      'the scan builds may send only HTTPS out, and DNS to the VPC resolver, and receive nothing');
    const endpoints = resources.filter(r => r.Type === 'AWS::EC2::VPCEndpoint').map(r => JSON.stringify(r.Properties.ServiceName));
    for (const svc of ['sts', 'kms', 'logs', 's3', 'dynamodb']) check(endpoints.some(e => new RegExp(`\\.${svc}["\\\\]`).test(e)), `the scan VPC has no ${svc} endpoint`);
    const groups = resources.filter(r => r.Type === 'AWS::Route53Resolver::FirewallRuleGroup');
    check(groups.length === 1, 'expected one DNS Firewall rule group for the scan VPC');
    const rules = [].concat(groups[0]?.Properties.FirewallRules || []).sort((a, b) => a.Priority - b.Priority);
    const listOf = rule => resources.find(r => r.Type === 'AWS::Route53Resolver::FirewallDomainList' && r.id === rule?.FirewallDomainListId?.['Fn::GetAtt']?.[0]);
    const allowed = [].concat(listOf(rules[0])?.Properties.Domains || []);
    const catchAll = rules[rules.length - 1];
    const blocking = process.env.LTM_WAIQ_DNS_FIREWALL === 'block';
    check(rules.length === 2 && rules[0].Action === 'ALLOW' && JSON.stringify(listOf(catchAll)?.Properties.Domains) === '["*"]'
      && catchAll.Action === (blocking ? 'BLOCK' : 'ALERT') && (!blocking || catchAll.BlockResponse === 'NXDOMAIN'),
      `the DNS Firewall must allow the list, then ${blocking ? 'block' : 'alert on'} every other domain`);
    for (const d of ['*.amazonaws.com', 'login.microsoftonline.com', 'management.azure.com', 'graph.microsoft.com', 'sts.googleapis.com', 'iamcredentials.googleapis.com', 'cloudasset.googleapis.com'])
      check(allowed.includes(d), `the DNS Firewall allow list lacks ${d}`);
    check(!allowed.includes('*') && !allowed.includes('*.com') && !allowed.includes('*.googleapis.com') && !allowed.includes('*.windows.net'), 'the DNS Firewall allow list is too wide');
    const assoc = resources.filter(r => r.Type === 'AWS::Route53Resolver::FirewallRuleGroupAssociation');
    check(assoc.length === 1 && assoc[0].Properties.VpcId?.Ref === vpcs[0]?.id && assoc[0].Properties.FirewallRuleGroupId?.['Fn::GetAtt']?.[0] === groups[0]?.id, 'the DNS Firewall is not associated with the scan VPC');
    check(resources.some(r => r.Type === 'AWS::Route53Resolver::ResolverQueryLoggingConfigAssociation' && r.Properties.ResourceId?.Ref === vpcs[0]?.id), 'the scan VPC has no DNS query log');
    const table = scanTables[0];
    check(scanTables.length === 1 && table.Properties.TimeToLiveSpecification?.AttributeName === 'expiresAt' && table.Properties.TimeToLiveSpecification?.Enabled === true
      && table.Properties.DeletionProtectionEnabled === true && table.DeletionPolicy === 'Retain' && table.Properties.PointInTimeRecoverySpecification?.PointInTimeRecoveryEnabled === true
      && table.Properties.PointInTimeRecoverySpecification?.RecoveryPeriodInDays === 7,
      'the scan table must expire items on expiresAt, have deletion protection and point-in-time recovery for 7 days (W6c V4), and be kept if its stack goes');
  }
}

// FinOps Value Case and the FinOps IQ v2 engine are retired (22 Oct 2026): no route for either on any API.
{
  const retired = ofType('AWS::ApiGatewayV2::Route').filter(r => /finops-value-case|\/api\/evaluate\/finops-iq$/.test(r.Properties.RouteKey)).map(r => r.Properties.RouteKey);
  check(retired.length === 0, `retired FinOps routes remain: ${retired.join(', ')}`);
}

// Posture IQ and the Sovereign IQ v1 engine are retired (Sovereign IQ PLAN S5, 26 Oct 2026): no route for either on any API.
{
  const retired = ofType('AWS::ApiGatewayV2::Route').filter(r => /\/api\/evaluate\/(posture-iq|sovereign-iq)$/.test(r.Properties.RouteKey)).map(r => r.Properties.RouteKey);
  check(retired.length === 0, `retired Sovereign IQ and Posture IQ routes remain: ${retired.join(', ')}`);
}

// FinOps IQ and FinOps Value Case never have an unauthenticated route (F0, D11), whatever LTM_KEEP_LEGACY_API says.
if (legacyApi) {
  const finops = ofType('AWS::ApiGatewayV2::Route')
    .filter(r => r.Properties.ApiId?.Ref === legacyApi.id && /\/api\/(evaluate\/finops-(iq|value-case)|finops-iq)\b/.test(r.Properties.RouteKey))
    .map(r => r.Properties.RouteKey);
  check(finops.length === 0, `FinOps routes on the unauthenticated Accelerators API: ${finops.join(', ')}`);
}

// Resilience IQ: scoring, evidence and assessment persistence need the platform Cognito token on every
// method except the CORS preflight.
if (legacyApi) {
  const resilienceRoutes = ofType('AWS::ApiGatewayV2::Route')
    .filter(r => r.Properties.ApiId?.Ref === legacyApi.id && /\/api\/(evaluate\/resilience-iq|resilience-iq\/)/.test(r.Properties.RouteKey));
  check(resilienceRoutes.length > 0, 'no Resilience IQ routes found on the Accelerators API');
  for (const r of resilienceRoutes) {
    const key = r.Properties.RouteKey;
    if (key.startsWith('OPTIONS ')) {
      check(!r.Properties.AuthorizationType || r.Properties.AuthorizationType === 'NONE', `${key} must stay open for the CORS preflight`);
    } else {
      check(r.Properties.AuthorizationType === 'JWT' && !!r.Properties.AuthorizerId, `${key} must require the Cognito JWT`);
    }
  }
}

// FinOps IQ retention (M6): saved assessments expire by DynamoDB time to live on expiresAt; FinOps IQ Lambda logs
// are kept for one year, not forever.
const finopsTable = resources.find(r => r.Type === 'Custom::AmplifyDynamoDBTable' && /^FinOpsIqAssessment/.test(r.Properties?.tableName?.['Fn::Join']?.[1]?.[0] ?? r.Properties?.tableName ?? ''));
check(!!finopsTable, 'FinOpsIqAssessment table not found');
const ttl = finopsTable?.Properties.timeToLiveSpecification || finopsTable?.Properties.TimeToLiveSpecification;
check(ttl?.attributeName === 'expiresAt' && ttl?.enabled === true || ttl?.AttributeName === 'expiresAt' && ttl?.Enabled === true, `FinOpsIqAssessment time to live is not enabled on expiresAt: ${JSON.stringify(ttl)}`);
// Sovereign IQ retention (PLAN S10): the same rules.
const sovereignTable = resources.find(r => r.Type === 'Custom::AmplifyDynamoDBTable' && /^SovereignIqAssessment/.test(r.Properties?.tableName?.['Fn::Join']?.[1]?.[0] ?? r.Properties?.tableName ?? ''));
check(!!sovereignTable, 'SovereignIqAssessment table not found');
const sttl = sovereignTable?.Properties.timeToLiveSpecification || sovereignTable?.Properties.TimeToLiveSpecification;
check(sttl?.attributeName === 'expiresAt' && sttl?.enabled === true || sttl?.AttributeName === 'expiresAt' && sttl?.Enabled === true, `SovereignIqAssessment time to live is not enabled on expiresAt: ${JSON.stringify(sttl)}`);
// Cost IQ WP3 (AC-03, K-3, K-7): no Cognito group reaches the Cost IQ models through the Data API (only the Cost IQ
// services, by IAM); the audit trail expires 24 months after each event, by time to live on expiresAt.
for (const model of ['CostIqAssessment', 'CostIqAuditEvent']) {
  const nested = fs.readdirSync(outDir).find(f => new RegExp(`dataamplifyData${model}[0-9A-F]+\\.nested\\.template\\.json$`).test(f));
  check(!!nested, `${model} data stack not found`);
  if (!nested) continue;
  const refs = [...new Set(fs.readFileSync(path.join(outDir, nested), 'utf8').match(/[0-9a-f]{64}\.vtl/g) || [])];
  check(refs.length > 0, `${model}: no resolver templates found`);
  const groupRules = refs.filter(r => { const f = path.join(outDir, `asset.${r}`); return fs.existsSync(f) && /cognito:groups|"(Admin|Consultant)"/.test(fs.readFileSync(f, 'utf8')); });
  check(groupRules.length === 0, `${model} must not be reachable by any Cognito group through the Data API (${groupRules.length} resolver(s) check a group)`);
}
const auditTable = resources.find(r => r.Type === 'Custom::AmplifyDynamoDBTable' && /^CostIqAuditEvent/.test(r.Properties?.tableName?.['Fn::Join']?.[1]?.[0] ?? r.Properties?.tableName ?? ''));
check(!!auditTable, 'CostIqAuditEvent table not found');
const attl = auditTable?.Properties.timeToLiveSpecification || auditTable?.Properties.TimeToLiveSpecification;
check(attl?.attributeName === 'expiresAt' && attl?.enabled === true || attl?.AttributeName === 'expiresAt' && attl?.Enabled === true, `CostIqAuditEvent time to live is not enabled on expiresAt: ${JSON.stringify(attl)}`);
// WP3 review: who may do what to Cost IQ data through the Data API, evaluated from the synthesized policies for every role
// Amplify lets call it (Allow from Amplify's grants, minus any explicit Deny), and the narrative worker's direct table write.
{
  const policies = ofType('AWS::IAM::Policy');
  const roleKey = r => JSON.stringify(r);
  const nameOf = key => (key.match(/function([a-z0-9]+)lambdaServiceRole/) || key.match(/^"?\{"Ref":"([a-z0-9]+)lambdaServiceRole/) || [])[1] || key.slice(0, 120);
  const byRole = new Map();
  for (const p of policies) for (const st of p.Properties.PolicyDocument?.Statement || []) {
    for (const r of (p.Properties.Roles || []).map(roleKey)) { if (!byRole.has(r)) byRole.set(r, []); byRole.get(r).push(st); }
  }
  const isAppSync = st => /appsync:GraphQL/.test([].concat(st.Action).join(','));
  const paths = st => [].concat(st.Resource || []).map(r => (JSON.stringify(r).match(/\/types\/([^"]+)/) || [])[1]).filter(Boolean);
  const glob = pat => new RegExp('^' + pat.replace('/fields/', '/').replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
  const can = (role, op) => {
    const sts = (byRole.get(role) || []).filter(isAppSync);
    const hit = st => paths(st).some(p => glob(p).test(op));
    return sts.some(st => st.Effect === 'Allow' && hit(st)) && !sts.some(st => st.Effect === 'Deny' && hit(st));
  };
  const roles = [...byRole.keys()].filter(r => (byRole.get(r) || []).some(st => isAppSync(st) && st.Effect === 'Allow'));
  const named = n => roles.filter(r => nameOf(r) === n);
  for (const n of ['managecostassessment', 'costiqnarrative', 'costiqnarrativeworker', 'costiqreport']) check(named(n).length === 1, `Data API role for ${n} not found`);
  check(roles.length >= 13, `expected at least 13 roles with Data API access, found ${roles.length} (has Amplify changed how it grants access?)`);
  const OPS = {
    'read audit events': ['Query/getCostIqAuditEvent', 'Query/listCostIqAuditEvents'],
    'create audit events': ['Mutation/createCostIqAuditEvent'],
    'change audit events': ['Mutation/updateCostIqAuditEvent', 'Mutation/deleteCostIqAuditEvent'],
    'create assessments': ['Mutation/createCostIqAssessment'],
    'update assessments': ['Mutation/updateCostIqAssessment'],
    'delete assessments': ['Mutation/deleteCostIqAssessment'],
    'subscribe to Cost IQ data': ['Subscription/onCreateCostIqAuditEvent', 'Subscription/onUpdateCostIqAssessment']
  };
  const allowed = {
    'read audit events': ['managecostassessment'],
    'create audit events': ['managecostassessment', 'costiqnarrative'],
    'change audit events': [],
    'create assessments': ['managecostassessment'],
    'update assessments': ['managecostassessment', 'costiqnarrative'],
    'delete assessments': [],
    'subscribe to Cost IQ data': []
  };
  for (const r of roles) {
    const n = nameOf(r);
    for (const [what, ops] of Object.entries(OPS)) for (const op of ops) {
      const want = allowed[what].includes(n);
      check(can(r, op) === want, `${n} ${want ? 'cannot' : 'can'} ${what} (${op}) through the Data API`);
    }
  }
  // Reads the services need still work, and other accelerators keep their own access.
  for (const n of ['managecostassessment', 'costiqnarrative', 'costiqnarrativeworker', 'costiqreport']) check(named(n).every(r => can(r, 'Query/getCostIqAssessment')), `${n} cannot read assessments`);
  check(named('managefinopsassessment').every(r => can(r, 'Mutation/updateFinOpsIqAssessment')), 'manage-finops-assessment lost its own Data API access');

  // The worker's one direct write: dynamodb:UpdateItem on the assessment table naming only assessmentId, narrativeJson and
  // narrativeGenerationId (the generation token its write is conditional on and clears: WP3 review finding 5).
  const tableGrants = policies.filter(p => !/dataamplifyDataCostIqAssessment/.test(p.file))
    .flatMap(p => (p.Properties.PolicyDocument?.Statement || []).map(st => ({ st, roles: (p.Properties.Roles || []).map(roleKey) })))
    .filter(({ st }) => /dynamodb:/.test([].concat(st.Action).join(',')) && /CostIqAssessment/.test(JSON.stringify(st.Resource)));
  check(tableGrants.length === 1, `expected one direct grant on the Cost IQ assessment table (the narrative worker), found ${tableGrants.length}`);
  const grant = tableGrants[0];
  if (grant) {
    check(grant.roles.length === 1 && nameOf(grant.roles[0]) === 'costiqnarrativeworker', `the direct table grant is attached to ${grant.roles.map(nameOf).join(', ')}, not only the narrative worker`);
    const st = grant.st;
    check(st.Effect === 'Allow' && [].concat(st.Action).join(',') === 'dynamodb:UpdateItem', `the worker's table grant allows ${[].concat(st.Action).join(',')}`);
    const attrs = [].concat(st.Condition?.['ForAllValues:StringEquals']?.['dynamodb:Attributes'] || []);
    const returns = [].concat(st.Condition?.StringEqualsIfExists?.['dynamodb:ReturnValues'] || []);
    // Simulate requests against the condition keys (ForAllValues: every attribute named must be listed).
    const permits = (action, named, ret = 'NONE') => action === 'dynamodb:UpdateItem' && attrs.length > 0 && named.every(a => attrs.includes(a)) && returns.includes(ret);
    const OUTCOME = ['assessmentId', 'narrativeJson', 'narrativeGenerationId'];
    check(attrs.length === OUTCOME.length && OUTCOME.every(a => attrs.includes(a)), `the worker's table grant names ${attrs.join(', ')}, not exactly ${OUTCOME.join(', ')}`);
    check(permits('dynamodb:UpdateItem', OUTCOME), 'the worker cannot record the narrative outcome');
    for (const tamper of ['auditOutboxJson', 'answersJson', 'resultJson', 'calculationsJson', 'deletedAt', 'deletedBy', 'deletionReason', 'respondentEmail', 'status', 'expiresAt', 'updatedAt', 'aiEnabled', 'leverEvidenceJson', 'spendConfirmationJson', 'finopsSummaryJson']) {
      check(!permits('dynamodb:UpdateItem', ['assessmentId', tamper]), `the narrative worker can write ${tamper} directly`);
      check(!permits('dynamodb:UpdateItem', [...OUTCOME, tamper]), `the narrative worker can write ${tamper} alongside the narrative`);
    }
    check(!permits('dynamodb:UpdateItem', OUTCOME, 'ALL_OLD'), 'the narrative worker can read other fields back through ReturnValues');
    // Not checked here, because IAM cannot express it: ReturnValuesOnConditionCheckFailure has no condition key. The worker's
    // code sets it to NONE, and amplify/functions/cost-iq-wp3-review4.spec.ts tests that (WP3 review finding 6).
    for (const a of ['dynamodb:PutItem', 'dynamodb:DeleteItem', 'dynamodb:BatchWriteItem', 'dynamodb:GetItem']) check(!permits(a, ['assessmentId']), `the narrative worker may call ${a}`);
  }
  // The table name reaches the worker through Amplify's SSM-backed environment entry.
  const param = ofType('AWS::SSM::Parameter').find(p => /\/COST_IQ_ASSESSMENT_TABLE$/.test(String(p.Properties.Name)));
  check(!!param, 'SSM parameter for the Cost IQ assessment table name not found');
  const workerFn = ofType('AWS::Lambda::Function').find(f => /costiqnarrativeworker/i.test(f.id));
  const ssmEnv = (() => { try { return JSON.parse(workerFn?.Properties.Environment?.Variables?.AMPLIFY_SSM_ENV_CONFIG || '{}'); } catch { return {}; } })();
  check(!!param && ssmEnv.COST_IQ_ASSESSMENT_TABLE?.path === param.Properties.Name, `the narrative worker's COST_IQ_ASSESSMENT_TABLE is not read from ${param?.Properties.Name}`);
  // The function stack names the worker's role by its own logical id (costiqnarrativeworkerlambdaServiceRole...).
  const ssmGrant = policies.some(p => /costiqnarrativeworker/.test(JSON.stringify(p.Properties.Roles || [])) && (p.Properties.PolicyDocument?.Statement || [])
    .some(st => st.Effect === 'Allow' && /ssm:GetParameters/.test([].concat(st.Action).join(',')) && JSON.stringify(st.Resource).includes(String(param?.Properties.Name || '-').replace(/^\//, ''))));
  check(ssmGrant, 'the narrative worker cannot read the table-name parameter');
}
for (const fn of ['evaluate-finops-iq', 'manage-finops-assessment', 'finops-iq-report', 'evaluate-sovereign-iq', 'manage-sovereign-assessment', 'sovereign-iq-report', 'sovereign-iq-narrative', 'evaluate-well-architected-iq', 'well-architected-iq-report',
  ...(process.env.LTM_WAIQ_LIVE_SCANS === 'enabled' ? ['well-architected-iq-scan'] : [])]) {
  const groups = ofType('AWS::Logs::LogGroup').filter(g => JSON.stringify(g.Properties.LogGroupName ?? '').includes(fn) || g.id.toLowerCase().includes(fn.replace(/-/g, '')));
  check(groups.length > 0 && groups.every(g => g.Properties.RetentionInDays === 365), `${fn} log group must keep logs for one year (found ${groups.map(g => g.Properties.RetentionInDays).join(', ') || 'none'})`);
}

// Every Cost IQ function keeps its logs for one year, as the API access logs and the AI narrative's prompt and output log
// (S9 item 5) do, and never indefinitely. A function with no log group of its own writes to the default /aws/lambda group,
// which Lambda creates on first use with no expiry. The check follows each function's own log group rather than matching
// names. It covers every Cost IQ function in the templates, so a new one is checked from the start. The five known
// functions must be found, so a renamed function or a broken match fails here instead of going unchecked.
{
  const COST_IQ_FUNCTIONS = ['evaluate-cost-iq', 'manage-cost-assessment', 'cost-iq-report', 'cost-iq-narrative', 'cost-iq-narrative-worker'];
  const costIq = ofType('AWS::Lambda::Function').filter(f => /^(?:evaluatecostiq|managecostassessment|costiq)/i.test(f.id));
  for (const name of COST_IQ_FUNCTIONS) {
    check(costIq.some(f => f.id.toLowerCase().startsWith(`${name.replace(/-/g, '')}lambda`)), `Cost IQ function ${name} not found in the synthesized templates`);
  }
  for (const f of costIq) {
    const own = f.Properties.LoggingConfig?.LogGroup;
    const group = own?.Ref ? resources.find(r => r.Type === 'AWS::Logs::LogGroup' && r.id === own.Ref && r.file === f.file) : null;
    const days = group?.Properties.RetentionInDays;
    const why = !own ? 'it has no log group of its own, so its logs go to the default group, which never expires'
      : !group ? `its log group (${JSON.stringify(own)}) is not defined beside it, so its retention cannot be checked`
      : days == null ? 'its log group has no retention period, so its logs never expire'
      : `its log group keeps them for ${days} days`;
    check(days === 365, `Cost IQ function ${f.id} must keep its logs for one year: ${why}`);
  }
  // Sales Preview condition 3 (14 Dec 2026): the report service carries the client-edition switch, off unless set, and no other
  // Cost IQ function carries it (only the report service issues client documents).
  const report = costIq.find(f => f.id.toLowerCase().startsWith('costiqreportlambda'));
  const editions = report?.Properties.Environment?.Variables?.COST_IQ_CLIENT_EDITIONS;
  check(editions !== undefined, 'the Cost IQ report function has no COST_IQ_CLIENT_EDITIONS setting');
  if (!process.env.LTM_COST_IQ_CLIENT_EDITIONS) check(editions === 'disabled', `COST_IQ_CLIENT_EDITIONS must default to "disabled", found ${JSON.stringify(editions)}`);
  for (const f of costIq.filter(f => f !== report)) check(f.Properties.Environment?.Variables?.COST_IQ_CLIENT_EDITIONS === undefined, `Cost IQ function ${f.id} must not carry COST_IQ_CLIENT_EDITIONS`);
}

for (const policy of ofType('AWS::IAM::Policy')) {
  for (const st of policy.Properties.PolicyDocument?.Statement || []) {
    const res = [].concat(st.Resource || []);
    const actions = [].concat(st.Action || []).join(',');
    // Amplify's own SSM/env plumbing is scoped by the framework; check S3 and Cognito grants.
    if (/s3:|cognito-idp:/.test(actions)) {
      check(!res.includes('*'), `IAM policy ${policy.id} grants ${actions} on "*"`);
    }
  }
}

// Every bundled Lambda starts outside the repository, as it does on AWS: a dependency that reads a data file from
// beside its own source (pdfmake's Node entry did, 22 Oct 2026) passes the unit tests but fails at cold start.
// Each bundle is copied alone into an empty directory and imported there, with no node_modules to fall back on.
const bundles = ofType('AWS::Lambda::Function')
  .map(f => ({ id: f.id, asset: f.Metadata?.['aws:asset:path'] || 'asset.' + String(f.Properties.Code?.S3Key || '').replace(/\.zip$/, '') }))
  .filter(b => b.asset && fs.existsSync(path.join(outDir, b.asset, 'index.mjs')));
for (const b of bundles) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ltm-cold-'));
  fs.cpSync(path.join(outDir, b.asset), dir, { recursive: true });
  try {
    execFileSync(process.execPath, ['--input-type=module', '-e', "await import('./index.mjs'); process.exit(0)"], {
      cwd: dir, stdio: ['ignore', 'ignore', 'pipe'], timeout: 30000,
      env: { PATH: process.env.PATH, AWS_REGION: 'ap-south-1', AMPLIFY_SSM_ENV_CONFIG: '{}' }
    });
  } catch (e) {
    check(false, `Lambda ${b.id} fails at cold start outside the repository: ${String(e.stderr || e.message).split('\n').find(l => /Error/.test(l)) || e.message}`);
  }
  fs.rmSync(dir, { recursive: true, force: true });
}
check(bundles.length > 0, 'no Lambda bundles found to start');

const functions = ofType('AWS::Lambda::Function').map(f => f.Properties.FunctionName || f.id);
console.log(`Synthesized ${templates.length} templates, ${functions.length} Lambda functions (${bundles.length} bundles started cold), ${apis.length} HTTP APIs.`);
fs.rmSync(outDir, { recursive: true, force: true });

if (failures.length) {
  console.error('Backend checks failed:\n' + failures.map(f => '  - ' + f).join('\n'));
  process.exit(1);
}
console.log('Backend checks passed.');
