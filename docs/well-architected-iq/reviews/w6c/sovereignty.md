# W6c review: Sovereignty and Compliance practice lead

Reviewed 28 Dec 2026 at main commit 2ec6649. This is advice to the product owner, not a sign-off. Under W-D20, counsel's review is the launch gate, not a gate on building; the "Counsel's list" at the end extends [counsel/W5-COUNSEL-PACK.md](../../counsel/W5-COUNSEL-PACK.md).

**Inputs.** W6-DESIGN (all), PROPOSAL W-D11 and W-D20, W5D-REVIEW; `app.js` lines 252–523 (live scan flow, `LIVE`, data handling statement); `handler.ts`, `store.ts`, `template.ts`, `scripts.ts`; `connector-*.py`, `waiq_connector.py` and the three collectors; the scan stack in `amplify/backend.ts`; claims CLM-WAF-316 to 341. Primary sources were read on 28 Dec 2026 (see Sources).

## Verdict

**Changes needed before launch; building can continue.** The access design is sound and better than most consultancy practice. No client secret is held. The client creates the trust itself. Sessions are short and scope-bound. Error text is scrubbed, and the bundle is signed. The problems are in what the client is told and what LTM can prove. The data handling statement repeats the W3 promise that names and identifiers "never leave the account". For a live scan that is false: LTM's job reads the raw configuration in Mumbai, including personal data such as IAM user names and IAM policy members, and only then reduces it to counts. That makes LTM a processor importing personal data into India. The retention and audit-log statements are also overstated, and the recorded authorisation rests on the consultant's word. The restricted-client exclusion is text only, with no gate. Counts: **5 must-fix, 6 should-fix, 3 minor.**

Severity: **must-fix** means a client-facing statement is wrong or overstated, or a design rule (W6-DESIGN sections 1, 5, 7) is not enforced. **Should-fix** means incomplete or weak evidence. **Minor** means precision.

## Findings

### S1. Live scans move raw configuration, including personal data, to India; the statement says they do not. Must-fix.
- **Evidence.**
  - `app.js:267`, `274` and `281` say "No resource names, identifiers, tag values, data or billing items leave the account". `app.js:371` says "The configuration aggregates are processed there".
  - The collectors run in LTM's CodeBuild build in ap-south-1 (`connector-azure.py:4`). They read `iam list-users` (`collect-aws.py:46`, `187`), project IAM policies with their `members` (`collect-gcp.py:242`, `303`) and conditional access policies (`collect-azure.py:52`). All of these contain names, emails or object ids.
  - The W3 statement was true because the offline collector aggregates inside the client's cloud. The live connector does the aggregation in LTM's account.
- **Why it matters.**
  - Reading those records in memory is "processing" (GDPR Art. 4(2): "retrieval, consultation, use").
  - For EU and UK clients, LTM acts as a processor and the data goes to India, which has no adequacy decision (CLM-SOV-008, 201, 205). That needs Art. 28 processor terms, SCCs (module 2) or the UK IDTA or Addendum (CLM-SOV-080), and a transfer impact assessment (CLM-SOV-012, 081).
  - It also contradicts PROPOSAL section 7, which says billing is reduced "inside the client's cloud".
- **Fix.** Replace the `reads` and "Where" items with:
  > "What LTM reads: LTM's scan job, in AWS Mumbai (ap-south-1), India, reads the {account's} configuration through the read-only {role}. That includes resource names, tags and identity details such as user names and policy members, which can be personal data. The job reduces them in memory to counts and yes/no facts and keeps none of them. The result holds no resource names, identifiers, tag values, data contents or billing line items, and the {account} id is replaced by a keyed hash."

  Also:
  - add an S6 work item: a processor addendum, SCCs or IDTA, and a TIA for live scans;
  - correct PROPOSAL section 7 and W6-DESIGN section 7 ("What moves").

### S2. Retention statements are incomplete and the 24-hour limit is not enforced. Must-fix.
- **Evidence.**
  - The statement (`app.js:372`) omits several things:
    - the authoriser's name, kept 24 months (`handler.ts:227`, `229`);
    - the CodeBuild logs, kept one year (`backend.ts:402`);
    - point-in-time recovery on the scan table (`backend.ts:398`), with no shorter recovery period set.
  - Under recovery, deleted `job#` items stay restorable. They hold the role ARN (which contains the account id), the tenant id, the organisation id, the service account email and the engagement key. Deleted `bundle#` items are also restorable. PITR keeps a 1 to 35 day window (AWS PITR guide). The 35-day default when no period is set is UNSOURCED; the CloudFormation reference would settle it.
  - TTL deletes "within a few days of their expiration time" (AWS TTL guide). `status()` (`handler.ts:367–371`) serves a held bundle without checking `expiresAt`, so "at most 24 hours" can be exceeded.
  - The handler comment at `handler.ts:14–18` ("never stored, only its keyed hash") is untrue while recovery holds the job item.
- **Fix.**
  - Set `recoveryPeriodInDays` to the shortest the owner accepts (recommended 7), or move `job#` and `bundle#` to a table without PITR.
  - Refuse a bundle or job whose `expiresAt` has passed.
  - Replace "What LTM keeps" with:
    > "What LTM keeps, in AWS Mumbai: the authorisation (your authoriser's name and role, the date, the hashed scope) and a record of each scan (who ran it and when, the checks run, how each call ended, the outcome counts, when access ended) for 24 months; the scan job's logs, which hold no identifiers, for one year; and the signed result until the consultant collects it, for at most 24 hours. Deleted items remain in encrypted database backups for up to {N} days. No credential is stored."

### S3. Session-length, revocation and audit-log statements to the client are overstated. Must-fix.
- **Azure** (`app.js:275`, `scripts.ts:240`).
  - "Each sign-in lasts 30 minutes at most and is signed out when the scan ends." The 30 minutes is LTM's AWS token. Entra access tokens default to "a random value ranging between 60-90 minutes" (Entra access tokens). `az logout` only clears the job's local cache.
  - "The Azure activity log records the access." The activity log "doesn't typically capture read operations" (Azure Monitor activity log). It records the setup's role assignment, not the scan.
  - Entra sign-in logs are kept 7 days on Free and 30 days on P1 or P2 (Entra data retention).
- **Google Cloud** (`app.js:282`, `scripts.ts:245`).
  - "Revoked when the scan ends." `gcloud auth revoke` "does not revoke the corresponding token on the server" for external accounts (gcloud auth revoke).
  - An impersonated access token lasts "a default value of 1 hour" (generateAccessToken). The credential file sets no shorter lifetime (`connector-gcp.py:44–55`).
  - "Cloud Audit Logs record the access." Data Access audit logs, which cover API calls "that read the configuration or metadata", are "disabled by default" except for BigQuery (Cloud Audit Logs).
- **Receipt.** `accessExpiresAt` for Azure and Google Cloud is the AWS token's expiry (`connector-azure.py:86`, `connector-gcp.py:96`), not the last cloud token's.
- **Register.** CLM-WAF-316 to 341 contain none of these statements.
- **Fix.**
  - Add claims for each statement.
  - In the Google credential configuration, set `service_account_impersonation.token_lifetime_seconds` to 1800. Verify that field against Google's credential-configuration documentation; UNSOURCED here.
  - Azure `control` text:
    > "the app's federated credential trusts only tokens that LTM's AWS account issues for LTM's Azure scan role. The scan job's own token lasts 30 minutes; Azure access tokens it obtains with it can stay valid for up to 90 minutes after issue, and the job discards them when the scan ends. Run the teardown script, or delete the app registration, to stop new sign-ins at once. Entra sign-in logs (service principal sign-ins) record each sign-in: 7 days on Entra ID Free, 30 days on P1 or P2, longer if exported. The Azure activity log records the setup's role assignment, not the scan's reads."
  - Google Cloud `control` text:
    > "the provider accepts only tokens that LTM's AWS account issues for LTM's Google Cloud scan role, and only that identity may impersonate the service account. Google access tokens it obtains last up to {30 minutes}; the job discards its copy when the scan ends but cannot revoke it. Delete the service account to stop any further use. Admin Activity audit logs always record the setup; the scan's reads and its impersonation of the service account are logged only if Data Access audit logs are on for those services (off by default)."
  - Receipt: rename the field to `ltmTokenExpiresAt` and add `cloudTokenLifetimeUpTo`.

### S4. The authorisation is the consultant's word, with no evidence of the authoriser's authority. Must-fix (before launch).
- **Evidence.**
  - The server stores a free-text name and role, a date the consultant types, and two ticks saying "the client has seen…" (`app.js:394–398`, `handler.ts:210–228`).
  - The date can be backdated up to 13 days and still be valid (`handler.ts:217–222`). Nothing links the record to a document the client signed. L7(a) "recorded client authorisation" is in substance L7(b) "consultant's word", written down.
- **Law.**
  - UK: access is unauthorised unless consent comes "from any person who is so entitled" to control access (Computer Misuse Act 1990 s.17(5)(b)).
  - EU: Directive 2013/40/EU Art. 3 criminalises access "without right", meaning conduct the owner or right holder has not authorised (Art. 2(d)).
  - US CFAA (18 U.S.C. 1030), India IT Act 2000 s.43 and s.66, the UAE Federal Decree-Law 34/2021, the Saudi Anti-Cyber Crime Law and Qatar Law 14/2014 are UNSOURCED here: uscode.house.gov and indiacode.nic.in are blocked in this session, and the GCC portals were not tried. All of them turn on authorisation by the owner or a person entitled.
- **Mitigation already present.** The client's own administrator creates the role or app, and the client's logs record who did it. That is strong evidence of technical consent, but not of organisational authority. A junior administrator, or an administrator of an affiliate's tenant, can run the script.
- **Fix.**
  - Add a one-page **Live scan authorisation** that the client signs (LTM to draft; counsel to approve). It names:
    - the client's legal entity and the entities whose accounts are in scope;
    - the account, tenant or organisation ids;
    - the authoriser's statement: "I am authorised by {entity} to permit this access, and {entity} owns or controls these accounts";
    - purpose, read-only access, the window, the number of scans and the permission file (its version or digest);
    - the version of the data handling statement, the processing location and retention;
    - revocation;
    - the LTM legal entity, and the governing engagement (SOW reference).
  - The authorisation record stores the signed document's reference and SHA-256 digest, not the document.
  - Refuse an authorisation date earlier than the date it is recorded, unless a signed reference is given.
  - Put the authorisation summary and the data handling statement in the CloudFormation `Description` and the script headers (`template.ts:20`, `scripts.ts:54–63`). The administrator who executes the consent then sees them.

### S5. The restricted-client exclusion is text only, and its list is incomplete. Must-fix.
- **Not enforced.**
  - W6-DESIGN:98 says live scans are "off by default" for restricted clients. The code has no such switch. `liveClouds()` (`app.js:287–291`) and `authorise()` ignore the client's markets.
  - The page already records markets, industry and supervisors (`app.js:35`, `90`).
- **Incomplete.** "Not for: government entities in Saudi Arabia, critical national infrastructure, or a client whose contracts or regulator restrict processing outside the country" (`app.js:374`) has these gaps:
  - **SAMA-regulated entities.** CSF 3.4.3 says cloud "in principle" in Saudi Arabia with SAMA approval otherwise (CLM-SOV-282). Overseas outsourcing needs SAMA no objection (CLM-SOV-277). Whether a one-off scan is "outsourcing" is for counsel, but the default should be offline.
  - **The Saudi basis.** NCA ECC and CCC apply to government and critical national infrastructure (CLM-SOV-290, 292), but CCC-2:2024 moved data localisation to NDMO and SDAIA (CLM-SOV-291). The Saudi PDPL transfer rules and the CST Cloud Computing Regulatory Framework are UNSOURCED.
  - **UAE and Qatar.** These include federal and emirate government entities, CBUAE- and QCB-regulated firms, DIFC and ADGM, and the NCSA standards. All UNSOURCED; W5D records the UAE and Qatar as not assessed.
  - **EU financial entities under DORA** (see S6).
- **Multi-entity scope.** An Azure tenant root or a Google organisation can include subsidiaries in excluded categories.
- **Fix.**
  - Before **Record authorisation**, ask a required question: "Is the client, or any entity whose accounts are in this scope, (a) a government entity or critical national infrastructure operator in Saudi Arabia, the UAE or Qatar, (b) a financial institution regulated in those countries, or (c) under a contract or regulator that restricts processing of its configuration data outside its country?"
  - If the answer is yes or not known, offer only the offline collector, unless a counsel or regulator clearance reference is recorded.
  - Pre-select "yes" when the setup ticks `sa`, `ae` or `qa` with BFSI or the public sector.
  - Replacement text:
    > "Not offered for: government entities and critical national infrastructure in Saudi Arabia, the UAE or Qatar; financial institutions regulated there; or any client whose contracts or regulator restrict processing outside its country, including any entity in the scanned scope. These clients use the collector script and review its file before sending it."

### S6. DORA: LTM may be an ICT third-party service provider. Should-fix.
- **Law.**
  - An "ICT third-party service provider" is "an undertaking providing ICT services" (Art. 3(19)). ICT services are "digital and data services provided through ICT systems … on an ongoing basis" (Art. 3(21)).
  - A single scan within an advisory engagement may fall outside "ongoing". Repeated scans, or the platform used across an engagement, may not. That judgement is for counsel.
  - If a financial entity treats LTM as one, three things follow:
    - LTM appears in its register of information (Art. 28(3));
    - the contract must carry the Art. 30(2) terms, including (b) "the locations … where data is to be processed, including the storage location", with advance notice of any change;
    - LTM must support the entity's own TPRM checks.
- **Fix.**
  - Prepare a DORA Art. 30(2) schedule for live scans (service description, India location, notice of changes, security, access and audit, termination).
  - Offer it to EU financial-entity clients.
  - Add the ICT TPSP question to the counsel list.
  - Have the S5 gate ask EU BFSI clients whether their TPRM has cleared the arrangement.

### S7. The receipt does not give the client what its own audit needs. Should-fix.
- **Evidence** (`handler.ts:155–173`).
  - "Who" is a Cognito `sub` and a role, which is meaningless to the client. No LTM legal entity or consultant name is given.
  - Nothing helps the client match the scan in its own logs: no LTM principal ARN, issuer or subject, and no role session name (`ltm-waiq-<scan8>`, `connector-aws.py:59`).
  - Teardown is a consultant's click (`handler.ts:384–390`), yet it is labelled "teardownConfirmedAt".
  - The authoriser appears only as a role. That is right for minimisation, but the receipt should carry the signed authorisation reference (S4).
- **Kept that should not be.** Nothing beyond S2. The `calls` field holds only "service operation" strings (`collect-aws.py:101–133`).
- **Fix.**
  - Add `ltm: {entity, consultantName}` to the receipt as the client knows them. These are printed on the receipt, not stored beyond the existing `runBy`.
  - Add `correlation: {principalArn | issuer+subject, roleSessionName, appId or serviceAccount hash}` and `authorisation.reference`.
  - Rename the teardown field to `teardownReportedByClientAt`, with the note "reported by the client to the LTM consultant; not verified by LTM".
  - Issue one receipt per authorisation that summarises all its scans.

### S8. The deliberate attempt without the external ID is not disclosed. Should-fix.
- **Evidence.** Before scanning, the job calls AssumeRole without the external ID and expects a refusal (`connector-aws.py:63`). That attempt appears as a denied call in the client's CloudTrail and can trigger the client's security operations.
- **Fix.** Add to the template `Description` and the AWS `control` text:
  > "Before each scan LTM's job tries once to assume the role without the external ID, to prove the trust requires it; CloudTrail will show that attempt as denied."

### S9. Azure setup leaves Global Administrator elevation in place and understates Policy.Read.All. Should-fix.
- **Elevation.** The script needs elevated access (`scripts.ts:75–76`). Elevation grants User Access Administrator at root scope, and Microsoft says "You should remove this elevated access once you have made the changes" (Elevate access). Neither script says so.
- **Policy.Read.All.** The page says the consent is "to read conditional access policies" (`app.js:440`). Policy.Read.All reads all of the organisation's policies (CLM-WAF-332 to 334).
- **Fix.**
  - End the setup output with: "Now remove your elevated access: Entra ID > Properties > Access management for Azure resources > No."
  - Tell the teardown user to elevate again and then remove it.
  - Page text: "grants Microsoft Graph Policy.Read.All (read all of the tenant's Entra policies), used for the conditional access and security defaults checks."

### S10. The authoriser's name: lawful basis, notice and the 24-month basis are not set. Should-fix.
- **Evidence.**
  - `handler.ts:37` gives the basis as "Cost IQ OD-7". OD-7 is a scoring decision (`reviews/w2-calibration/finops-cost-lead.md:90`). The real source is the platform-wide 24 months (Cost IQ PLAN CD2; ACCESS-AND-SESSIONS-PLAN, owner decision of 5 Nov 2026). That retention was chosen for assessments, not for evidence of authorisation.
  - No notice tells the authoriser that LTM holds their name.
- **Law.**
  - GDPR Art. 5(1)(e) requires a period "no longer than is necessary" for the purpose. The likely basis is legitimate interests: evidence of authorisation and defence of claims. Counsel to confirm; the Art. 13 or 14 notice applies.
  - India's DPDP Act exempts most duties when an Indian entity processes non-residents' data under a foreign contract (s.17(1)(d), CLM-SOV-164). For Indian clients the Act applies in full (s.3, CLM-SOV-162), with most Rules from May 2027 (CLM-SOV-161).
  - The Saudi PDPL and the UAE PDPL (Decree-Law 45/2021) are UNSOURCED.
- **Judgement.**
  - If the purpose is defending against a claim of unauthorised access, 24 months may be shorter than the limitation periods. The claim period for England and Wales is UNSOURCED here.
  - Recommended default: keep the record for the purpose counsel sets, cite that purpose in the code and the statement, and keep the name only with the signed reference (S4).
- **Fix.**
  - Correct the comment.
  - Add a retention schedule entry: item, purpose, basis, period.
  - Add the authoriser to the S6 privacy notice.

### S11. The scope is wider than "the client" for Azure and Google Cloud. Should-fix.
- **Evidence.** The role is assigned at the tenant root management group (`scripts.ts:86`, `110`), or on the organisation (`scripts.ts:200–201`). That covers every subscription or project, including affiliates in other jurisdictions.
- **Fix.**
  - Add a confirmation: "The authoriser can authorise access for every subscription or project under this {tenant root / organisation}, and none belongs to an entity listed under 'Not offered for'."
  - Record it with the authorisation.

### S12. "CloudTrail in your account records every call". Minor.
- **Evidence.** Event history holds "the past 90 days of management events in an AWS Region". It has no organisation-level view. Longer records need a trail (CloudTrail event history).
- **Fix.**
  > "CloudTrail in your account records the role's API calls as management events: event history shows the last 90 days in each Region, and a trail keeps them longer."

### S13. "Only LTM's scan job". Minor.
- **Evidence.** The trust names LTM's role (`template.ts:33`) or LTM's issuer and subject (`scripts.ts:71`). "Only the scan job" is a promise about LTM's internal IAM controls, which the client cannot verify.
- **Fix.** Use "only LTM's scan role in LTM's AWS account {id}" throughout `app.js:266–282`. Describe LTM's controls (CodeBuild-only trust, explicit denies) in the setup header.

### S14. The hashed scope is pseudonymous, not anonymous. Minor.
- **Evidence.** The account id is a 12-digit number. Its HMAC (`handler.ts:127`) can be reversed by anyone holding the engagement key, which the page holds and the job item carries.
- **Fix.** Keep "hashed". Never write "anonymised". Record this in the TIA.

**Checked and accurate:**
- "No credential passes through this page". The external ID passes through, but AWS does not treat it as a secret (CLM-WAF-316).
- "Creates no secret, password, certificate or key".
- "Revoke its sessions to end access at once" (CLM-WAF-319).
- "Deleting the stack deletes the role" (CLM-WAF-320).

## Counsel's list (W6 additions)

1. Data handling statement and setup headers after S1 to S3, S8 and S9: accuracy, and whether they are enough notice.
2. LTM's role for live scans (processor for clients, controller of the authorisation record). The processor terms, SCCs module 2 and the IDTA or Addendum, and the TIA for India.
3. The live scan authorisation form (S4): wording, signatory authority, the multi-entity scope (S11), and sufficiency under computer misuse law in the UK, EU, US, India, Saudi Arabia, the UAE and Qatar.
4. The exclusion list and gate (S5): Saudi (SAMA, NCA, NDMO/PDPL, CST), the UAE and Qatar.
5. DORA: whether LTM is an ICT third-party service provider for live scans, and the Art. 30(2) schedule (S6). The UK equivalent under SS2/21 for PRA firms.
6. Retention purpose and period for authorisation and scan records, and the authoriser notice (S10). DPDP s.17(1)(d) reliance.
7. Disclaimer: live scans are covered by the "not legal advice" notice only through the report. Confirm the page needs none of its own.

## Sources (checked 28 Dec 2026 unless stated)

**Read at source**
- Regulation (EU) 2022/2554, Arts 3(19), 3(21), 28(3), 30(1), 30(2)(a)–(b): https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32022R2554
- Regulation (EU) 2016/679, Arts 4(2), 5(1)(e): https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32016R0679 (Art. 28(3) not re-read)
- Directive 2013/40/EU, Arts 2(d), 3: https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32013L0040
- Computer Misuse Act 1990 s.17(5): https://www.legislation.gov.uk/ukpga/1990/18/section/17
- Azure Monitor activity log: https://learn.microsoft.com/en-us/azure/azure-monitor/platform/activity-log
- Entra access tokens (lifetime): https://learn.microsoft.com/en-us/entra/identity-platform/access-tokens
- Entra sign-in logs: https://learn.microsoft.com/en-us/entra/identity/monitoring-health/concept-sign-ins
- Entra data retention: https://learn.microsoft.com/en-us/entra/identity/monitoring-health/reference-reports-data-retention
- Elevate access for a Global Administrator: https://learn.microsoft.com/en-us/azure/role-based-access-control/elevate-access-global-admin
- Cloud Audit Logs: https://docs.cloud.google.com/logging/docs/audit
- gcloud auth revoke: https://docs.cloud.google.com/sdk/gcloud/reference/auth/revoke
- IAM Credentials generateAccessToken: https://docs.cloud.google.com/iam/docs/reference/credentials/rest/v1/projects.serviceAccounts/generateAccessToken
- CloudTrail event history: https://docs.aws.amazon.com/awscloudtrail/latest/userguide/view-cloudtrail-events.html
- CloudTrail supported and unsupported services: https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-aws-services.html
- DynamoDB TTL: https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/TTL.html
- DynamoDB PITR: https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/PointInTimeRecovery_Howitworks.html
- Register claims relied on (their own sources and dates): CLM-SOV-008, 012, 080, 081, 161–164, 201, 205, 277, 282, 290–292; CLM-WAF-316, 319, 320, 332–334.

**UNSOURCED (what would settle it)**
- 18 U.S.C. 1030: uscode.house.gov (blocked in this session; needs allowing).
- DPDP Act text and India IT Act 2000 s.43 and s.66: indiacode.nic.in (blocked) or meity.gov.in (403).
- Saudi Anti-Cyber Crime Law, PDPL transfer regulation, CST Cloud Computing Regulatory Framework: the BOE, SDAIA and CST portals.
- UAE Decree-Laws 34/2021 and 45/2021, CBUAE outsourcing, DIFC and ADGM: the UAE legislation portal and the regulators.
- Qatar Laws 13/2016 and 14/2014, NCSA standards, QCB: Al Meezan, NCSA, QCB.
- The DynamoDB PITR default period when none is set: the CloudFormation `AWS::DynamoDB::Table` reference.
- Google `token_lifetime_seconds` in external-account configuration: Google's credential-configuration documentation.
- Whether deleting an Entra app or Google service account invalidates access tokens already issued: Microsoft and Google documentation.
- The limitation period for claims in England and Wales: Limitation Act 1980 at legislation.gov.uk.
