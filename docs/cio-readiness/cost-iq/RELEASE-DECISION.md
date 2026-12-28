# Cost IQ release decision

## COSTIQ-2.10.0-PREVIEW (28 Dec 2026)
**Release label:** `COSTIQ-2.10.0-PREVIEW`, status `APPROVED`. It uses methodology `9.8.0` (FinOps IQ alignment), calibration `7.6.0`, gates `7.1.0`, consultant inputs `1.3.0` and engine `11.5.0`, and has 142 questions and 18 dimensions. It replaces `COSTIQ-2.9.0-PREVIEW` (methodology `9.7.0`).

**Classification:** Sales Preview, for consultant-led use, as for 2.0.0 to 2.9.0. No new release status is added.

**Authority:** the product owner, by the decision "Approve release 2.10.0" of 28 Dec 2026. The manifest records the approver as "Product owner"; no individual is named.

**Approval and validation, stated separately:**
- **Product-owner approval:** recorded (this decision).
- **Practice-lead methodology validation:** not recorded. This covers methodology `9.8.0`, including the new levels of ADP-109 and ADP-110. The 9.7.0 advisory review is AI advice, not validation. Nothing may describe Cost IQ as validated by a practice lead.

**Accepted risk:** the product owner releases methodology 9.8.0 without a recorded practice-lead methodology validation, and accepts that risk. ADP-110's levels follow FinOps IQ's THR-FIN-06, an LTM heuristic, not a published benchmark.

**Conditions of use:** the conditions of COSTIQ-2.0.0-PREVIEW below, with their amendments of 15, 17 and 23 Dec 2026, apply unchanged.

**What changes:** the full record is `methodology-9.8.0-change-record.md`. ADP-109 and ADP-110 use FinOps IQ's levels, and `BOUNDARY.md` records the exception to the decision of 3 Nov 2026. Answer IDs whose meaning changed are new: the engine refuses an old one by name, and a resumed draft removes it and names the question. An assessment completed under 9.7.0 keeps its released result. The reference clients' scores do not change. The approved 9.8.0 bank is archived automatically.

**Governance:** governed files (bank, archive, lock, manifest). The change needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request. Assurance level: owner-approved, AI-advised; not independently reviewed.

**Merge and production check (28 Dec 2026):**
- **Merged:** pull request 185 merged on 28 Dec 2026 (merge commit `bcc44f3`), after the owner's governance comments for head `8f11460` (advisory 8135655654, decision 8135661214). CI on `main` passed.
- **Production smoke test:** run by the owner on 28 Dec 2026 on the live site, using the checklist of 27 Dec, with the 2.10.0 checks: the report's version line reads `Cost IQ 9.8.0 · release COSTIQ-2.10.0-PREVIEW`, and ADP-109 and ADP-110 show the FinOps IQ levels. The owner reported it passed. No screenshots are kept in the repository.
- **Deployment:** Claude found the live `/cost-iq-v10` page identical to `main` at `bcc44f3`. The Amplify build itself was not inspected in the AWS console.

## COSTIQ-2.9.0-PREVIEW (25 Dec 2026)
**Release label:** `COSTIQ-2.9.0-PREVIEW`, status `APPROVED`. It uses methodology `9.7.0` (coverage), calibration `7.6.0`, gates `7.1.0`, consultant inputs `1.3.0` and engine `11.5.0`, and has 142 questions and 18 dimensions. It replaces `COSTIQ-2.8.0-PREVIEW` (methodology `9.6.0`).

**Classification:** Sales Preview, for consultant-led use, as for 2.0.0 to 2.8.0. No new release status is added.

**Authority:** the product owner, by the decision "Approve release 2.9.0" of 25 Dec 2026. The manifest records the approver as "Product owner"; no individual is named.

**Approval and validation, stated separately:**
- **Product-owner approval:** recorded (this decision).
- **Practice-lead methodology validation:** not recorded. This covers methodology `9.7.0`, including the six new critical questions, their curves and the two new cloud questions. The coverage review and proposal are LTM-internal advice, not validation. Nothing may describe Cost IQ as validated by a practice lead.

**Accepted risk:** the product owner releases methodology 9.7.0 without a recorded practice-lead methodology validation, and accepts that risk. The owner approved it knowing the two points in `methodology-9.7.0-change-record.md`: the CORE-44 trigger of F-018 was removed rather than moved, and the cloud-heavy reference client no longer raises F-013. No F-013 trigger was added.

**Conditions of use:** the conditions of COSTIQ-2.0.0-PREVIEW below, with their amendments of 15, 17 and 23 Dec 2026, apply unchanged.

**What changes:** the full record is `methodology-9.7.0-change-record.md`. Scores change (section 5 of the change record). An assessment completed under 9.6.0 keeps its released result. Answers to the four retired questions are refused by name, and a reopened draft removes them and says which were removed. The approved 9.7.0 bank is archived automatically.

**Governance:** governed files (bank, calibration, archive, lock, manifest). The change needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request. Assurance level: owner-approved, AI-advised; not independently reviewed.

**Merge and production check (27 Dec 2026):**
- **Merged:** pull request 176 merged on 27 Dec 2026 (merge commit `1463e7c`), after the owner's governance comments (advisory 8108194749, decision 8108199457). CI on `main` passed.
- **Production smoke test:** run by the owner on 27 Dec 2026 on the live site, using the 10-step checklist (sign-in, start page, focus areas, cloud questions, completion, result, report download with the version line `Cost IQ 9.7.0 · release COSTIQ-2.9.0-PREVIEW`, and deleting the test assessment). The owner reported it passed. No screenshots are kept in the repository.
- **Deployment:** Claude found the live `/cost-iq-v10` page identical to `main` at `1463e7c`. The Amplify build itself was not inspected in the AWS console.
- **After approval:** an advisory review (`ADVISORY-REVIEW-9.7.0.md`, AI advice, not validation) found two errors in the change record, now corrected, and an open overlap with FinOps IQ for the owner to decide (change record, section 7). None of this changes the approved bank.

## COSTIQ-2.8.0-PREVIEW (23 Dec 2026)
**Release label:** `COSTIQ-2.8.0-PREVIEW`, status `APPROVED`. It uses methodology `9.6.0` (question wording from the coverage review), calibration `7.5.0`, gates `7.1.0`, consultant inputs `1.3.0` and engine `11.5.0`, and has 143 questions and 18 dimensions. It replaces `COSTIQ-2.7.0-PREVIEW` (methodology `9.5.0`).

**Classification:** Sales Preview, for consultant-led use, as for 2.0.0 to 2.7.0. No new release status is added.

**Authority:** the product owner, by the decision "Approve release 2.8.0" of 23 Dec 2026. The manifest records the approver as "Product owner"; no individual is named.

**Approval and validation, stated separately:**
- **Product-owner approval:** recorded (this decision).
- **Practice-lead methodology validation:** not recorded. This covers methodology `9.6.0`. The coverage review (`COVERAGE-REVIEW-9.5.md`) is LTM-internal advice, not validation. Nothing may describe Cost IQ as validated by a practice lead.

**Accepted risk:** the product owner releases methodology 9.6.0 without a recorded practice-lead methodology validation, and accepts that risk.

**Conditions of use:** the conditions of COSTIQ-2.0.0-PREVIEW below, with their amendments of 15, 17 and 23 Dec 2026, apply unchanged.

**What changes:** the full record is `methodology-9.6.0-change-record.md`. The wording of questions and answers changes, a "We do not know" answer and a visibility-gap answer are added where they were missing, and the area screen names the dimensions a selection leaves thin. No weight, tier or curve changes: every answer saved under 9.5.0 scores the same. The approved 9.6.0 bank is archived automatically.

**Governance:** governed files (bank, calibration, archive, lock, manifest). The change needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request. Assurance level: owner-approved, AI-advised; not independently reviewed.

## Amendment of 23 Dec 2026: enterprise profile naming
**Decision:** the product owner, "Keep Enterprise profile" (23 Dec 2026). The profiles registered as Meridians are named to clients as "Enterprise profile" with a neutral label (for example "Enterprise profile: Regulated"), permanently. "Meridian" stays an internal registry and code name and is not used in reports, the page or sales material.

**Why:** the name check required by the 2.6.0 and 2.7.0 conditions found "Meridian" in use by other products, notably Infosys Meridian, a named platform of a direct competitor (`profile-name-check.md`). That condition is closed by this decision. The check was a web search, not a trademark clearance.

**What changes:** nothing in the product. Reports and the page already use the neutral wording; methodology, engine and release are unchanged.

## COSTIQ-2.7.0-PREVIEW (23 Dec 2026)
**Release label:** `COSTIQ-2.7.0-PREVIEW`, status `APPROVED`. It uses methodology `9.5.0` (consultants choose the scoring method and an enterprise profile; Gravitas stays the method of record), calibration `7.4.0`, gates `7.1.0`, consultant inputs `1.3.0` and engine `11.5.0`, and has 143 questions and 18 dimensions. It replaces `COSTIQ-2.6.0-PREVIEW` (methodology `9.4.0`).

**Classification:** Sales Preview, for consultant-led use, as for 2.0.0 to 2.6.0. No new release status is added.

**Authority:** the product owner, by the decision "Approve release 2.7.0" of 23 Dec 2026. The manifest records the approver as "Product owner"; no individual is named.

**Approval and validation, stated separately:**
- **Product-owner approval:** recorded (this decision).
- **Practice-lead methodology validation:** not recorded. This covers methodology `9.5.0`, including Amplitude, Fulcrum and the enterprise profiles' weights. Nothing may describe Cost IQ as validated by a practice lead.

**Accepted risk:** the product owner releases methodology 9.5.0 without a recorded practice-lead methodology validation, and accepts that risk.

**Conditions of use:** the conditions of COSTIQ-2.0.0-PREVIEW below, with their amendments of 15 and 17 Dec 2026, apply unchanged. Reports and the page name a profile neutrally ("Enterprise profile: Regulated"); "Meridian" stays out of them until the name is checked against existing LTM and market product names. The method and profile chosen are fixed when an assessment is completed.

**What changes:** the full record is `methodology-9.5.0-change-record.md`. An assessment with no choice scores and reads as under 9.4.0 (Gravitas, no profile). A consultant may choose Amplitude or Fulcrum, and a profile with Gravitas or Amplitude; the result, the report and the page name the choice. The approved 9.5.0 bank is archived automatically.

**Governance:** governed files (bank, archive, adapter, report, input contract, release, lock, manifest). The change needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request. Assurance level: owner-approved, AI-advised; not independently reviewed.

## COSTIQ-2.6.0-PREVIEW (22 Dec 2026)
**Release label:** `COSTIQ-2.6.0-PREVIEW`, status `APPROVED`. It uses methodology `9.4.0` (four Meridians added as enterprise profiles; Gravitas stays the method of record), calibration `7.4.0`, gates `7.1.0`, consultant inputs `1.2.0` and engine `11.4.0`, and has 143 questions and 18 dimensions. It replaces `COSTIQ-2.5.0-PREVIEW` (methodology `9.3.0`).

**Classification:** Sales Preview, for consultant-led use, as for 2.0.0 to 2.5.0. No new release status is added.

**Authority:** the product owner, by the decision "Approve release 2.6.0" of 22 Dec 2026. The manifest records the approver as "Product owner"; no individual is named.

**Approval and validation, stated separately:**
- **Product-owner approval:** recorded (this decision).
- **Practice-lead methodology validation:** not recorded. This covers methodology `9.4.0`, including Amplitude, Fulcrum and the Meridians' weights. Nothing may describe Cost IQ as validated by a practice lead.

**Accepted risk:** the product owner releases methodology 9.4.0 without a recorded practice-lead methodology validation, and accepts that risk.

**Conditions of use:** the conditions of COSTIQ-2.0.0-PREVIEW below, with their amendments of 15 and 17 Dec 2026, apply unchanged. Before "Meridian" appears in client reports, the name is checked against existing LTM and market product names.

**What changes:** the full record is `methodology-9.4.0-change-record.md`. Scores are unchanged from 9.3.0: the services score with Gravitas and no Meridian, and neither a method nor a Meridian can be chosen on the page or the API. The approved 9.4.0 bank is archived automatically.

**Governance:** governed files (bank, archive, adapter, release, lock, manifest). The change needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request. Assurance level: owner-approved, AI-advised; not independently reviewed.

## COSTIQ-2.5.0-PREVIEW (21 Dec 2026)
**Release label:** `COSTIQ-2.5.0-PREVIEW`, status `APPROVED`. It uses methodology `9.3.0` (Fulcrum added as a comparison scoring method; Gravitas stays the method of record), calibration `7.4.0`, gates `7.1.0`, consultant inputs `1.2.0` and engine `11.3.0`, and has 143 questions and 18 dimensions. It replaces `COSTIQ-2.4.0-PREVIEW` (methodology `9.2.0`).

**Classification:** Sales Preview, for consultant-led use, as for 2.0.0 to 2.4.0. No new release status is added.

**Authority:** the product owner, by the decision "Approve release 2.5.0" of 21 Dec 2026. The manifest records the approver as "Product owner"; no individual is named.

**Approval and validation, stated separately:**
- **Product-owner approval:** recorded (this decision).
- **Practice-lead methodology validation:** not recorded. This covers methodology `9.3.0`, including Amplitude and Fulcrum. Nothing may describe Cost IQ as validated by a practice lead.

**Accepted risk:** the product owner releases methodology 9.3.0 without a recorded practice-lead methodology validation, and accepts that risk.

**Conditions of use:** the conditions of COSTIQ-2.0.0-PREVIEW below, with their amendments of 15 and 17 Dec 2026, apply unchanged.

**What changes:** the full record is `methodology-9.3.0-change-record.md`. Scores are unchanged from 9.2.0: the services score with Gravitas only, and Fulcrum is not offered on the page or the API. The approved 9.3.0 bank is archived automatically.

**Governance:** governed files (bank, archive, adapter, release, lock, manifest). The change needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request. Assurance level: owner-approved, AI-advised; not independently reviewed.

## COSTIQ-2.4.0-PREVIEW (20 Dec 2026)
**Release label:** `COSTIQ-2.4.0-PREVIEW`, status `APPROVED`. It uses methodology `9.2.0` (Amplitude added as a comparison scoring method; Gravitas stays the method of record), calibration `7.4.0`, gates `7.1.0`, consultant inputs `1.2.0` and engine `11.2.0`, and has 143 questions and 18 dimensions. It replaces `COSTIQ-2.3.0-PREVIEW` (methodology `9.1.0`).

**Classification:** Sales Preview, for consultant-led use, as for 2.0.0 to 2.3.0. No new release status is added.

**Authority:** the product owner, by the decision "Approve release 2.4.0" of 20 Dec 2026. The manifest records the approver as "Product owner"; no individual is named.

**Approval and validation, stated separately:**
- **Product-owner approval:** recorded (this decision).
- **Practice-lead methodology validation:** not recorded. This covers methodology `9.2.0`, including Amplitude. Nothing may describe Cost IQ as validated by a practice lead.

**Accepted risk:** the product owner releases methodology 9.2.0 without a recorded practice-lead methodology validation, and accepts that risk.

**Conditions of use:** the conditions of COSTIQ-2.0.0-PREVIEW below, with their amendments of 15 and 17 Dec 2026, apply unchanged.

**What changes:** the full record is `methodology-9.2.0-change-record.md`. Scores are unchanged from 9.1.0: the services score with Gravitas only, and Amplitude is not offered on the page or the API. The approved 9.2.0 bank is archived automatically.

**Governance:** governed files (bank, archive, lock, manifest). The change needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request. Assurance level: owner-approved, AI-advised; not independently reviewed.

## COSTIQ-2.3.0-PREVIEW (18 Dec 2026)
**Release label:** `COSTIQ-2.3.0-PREVIEW`, status `APPROVED`. It uses methodology `9.1.0` (named scoring methods; Gravitas is the method of record), calibration `7.4.0`, gates `7.1.0`, consultant inputs `1.2.0` and engine `11.1.0`, and has 143 questions and 18 dimensions. It replaces `COSTIQ-2.2.0-PREVIEW` (methodology `9.0.0`).

**Classification:** Sales Preview, for consultant-led use, as for 2.0.0, 2.1.0 and 2.2.0. No new release status is added.

**Authority:** the product owner, by the decision "Approve release 2.3.0" of 18 Dec 2026. The manifest records the approver as "Product owner"; no individual is named.

**Approval and validation, stated separately:**
- **Product-owner approval:** recorded (this decision).
- **Practice-lead methodology validation:** not recorded. This covers methodology `9.1.0`, whose weights are those of 9.0.0. Nothing may describe Cost IQ as validated by a practice lead.

**Accepted risk:** the product owner releases methodology 9.1.0 without a recorded practice-lead methodology validation, and accepts that risk.

**Conditions of use:** the conditions of COSTIQ-2.0.0-PREVIEW below, with their amendments of 15 and 17 Dec 2026, apply unchanged.

**What changes:** the full record is `methodology-9.1.0-change-record.md`. Scores are unchanged from 9.0.0; results and reports name the scoring method. Assessments completed under 9.0.0 name no method and keep their wording.

**Governance:** governed files (bank, engine, report, lock, manifest). The change needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request. Assurance level: owner-approved, AI-advised; not independently reviewed.

## COSTIQ-2.2.0-PREVIEW (18 Dec 2026)
**Release label:** `COSTIQ-2.2.0-PREVIEW`, status `APPROVED`. It uses methodology `9.0.0` (weighted scoring), calibration `7.4.0`, gates `7.1.0`, consultant inputs `1.2.0` and engine `11.0.0`, and has 143 questions and 18 dimensions. It replaces `COSTIQ-2.1.0-PREVIEW` (methodology `8.0.0`).

**Classification:** Sales Preview, for consultant-led use, as for 2.0.0 and 2.1.0. No new release status is added.

**Authority:** the product owner, by the decision "Approve release 2.2.0" of 18 Dec 2026. The method was approved earlier the same day ("Approve as proposed", weighting proposal revision 2). The manifest records the approver as "Product owner"; no individual is named.

**Approval and validation, stated separately:**
- **Product-owner approval:** recorded (this decision).
- **Practice-lead methodology validation:** not recorded. This covers methodology `9.0.0`: the question tiers, the control curves, the critical-gap cap, the minimum weight, the modifiers, and the regenerated golden outputs. The weights are LTM judgement; no published framework gives weights per question. Nothing may describe Cost IQ as validated by a practice lead.

**Accepted risk:** the product owner releases methodology 9.0.0 without a recorded practice-lead methodology validation, and accepts that risk.

**Conditions of use:** the conditions of COSTIQ-2.0.0-PREVIEW below, with their amendments of 15 and 17 Dec 2026, apply unchanged.

**What changes:** the full record is `methodology-9.0.0-change-record.md`. Assessments completed before 9.0.0 keep the scores they were completed with and the equal-weight wording in their reports.

**Governance:** governed files (bank, engine, report, lock, manifest). The change needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request. Assurance level: owner-approved, AI-advised; not independently reviewed.

## COSTIQ-2.1.0-PREVIEW (18 Dec 2026)
**Release label:** `COSTIQ-2.1.0-PREVIEW`, status `APPROVED`. It uses methodology `8.0.0`, calibration `7.4.0`, gates `7.1.0`, consultant inputs `1.2.0` and engine `10.10.0`, and has 143 questions and 18 dimensions. It replaces `COSTIQ-2.0.0-PREVIEW` (methodology `7.0.1`).

**Classification:** Sales Preview, for consultant-led use, as for 2.0.0. No new release status is added.

**Authority:** the product owner, by the decision "Approve release 2.1.0" of 18 Dec 2026. The manifest records the approver as "Product owner"; no individual is named.

**Approval and validation, stated separately:**
- **Product-owner approval:** recorded (this decision).
- **Practice-lead methodology validation:** not recorded. This covers methodology `8.0.0`, the 25 added and 5 retired questions, the two new dimensions, findings F-036 to F-040, calibration `7.4.0` and the regenerated golden outputs. Nothing may describe Cost IQ as validated by a practice lead.

**Accepted risk:** the product owner releases methodology 8.0.0 without a recorded practice-lead methodology validation, and accepts that risk.

**Conditions of use:** the conditions of COSTIQ-2.0.0-PREVIEW below, with their amendments of 15 and 17 Dec 2026, apply unchanged.

**What changes:** the full record is `methodology-8.0.0-change-record.md`. Assessments completed under methodology 7.x or earlier keep the archived 7.0.1 bank for their wording and scope counts. Drafts saved before 8.0.0 lose answers to retired questions and the M&A area when resumed, and the consultant is told which.

**Governance:** governed files (bank, calibration, consultant inputs, engine, lock, manifest). The change needs the owner's `COSTIQ-ADVISORY-REVIEW` and `COSTIQ-OWNER-DECISION` comments on its pull request. Assurance level: owner-approved, AI-advised; not independently reviewed.

## COSTIQ-2.0.0-PREVIEW (14 Dec 2026)
**Release label:** `COSTIQ-2.0.0-PREVIEW`, status `APPROVED`, methodology `7.0.1`, calibration `7.3.0`, gates `7.1.0`, engine `10.9.0`, 123 questions. It replaces the draft `COSTIQ-2.0.0-DRAFT` (methodology `7.0.0`, status `DRAFT_PENDING_PRACTICE_LEAD`).

**Classification:** Sales Preview, for consultant-led use. The release uses the existing status `APPROVED`; no new release status was added.

**Authority:** the product owner, by the Sales Preview decision of 14 Dec 2026. The manifest records the approver as "Product owner"; no individual is named.

**Decision:** Cost IQ moves from a draft available only to pilot users to Sales Preview, on the conditions below.

**Approval and validation, stated separately:**
- **Product-owner approval:** recorded (this decision).
- **Practice-lead methodology validation:** not recorded. No practice-lead validation is recorded for methodology `7.0.0` or `7.0.1`, the 123-question bank, its option maps, the calibration or the golden outputs. Nothing in this release, the portal or the reports may describe Cost IQ as validated by a practice lead.

**Accepted risk:** the product owner releases Cost IQ for Sales Preview without a recorded practice-lead methodology validation, and accepts that risk.

### Conditions of use, and how each is enforced
| # | Condition | Enforced by |
|---|---|---|
| 1 | Consultant-led demonstrations and assessments only. | Code. Every Cost IQ service requires the Cognito `Consultant` or `Admin` group (`amplify/functions/_shared/cost-iq-access.ts`); saved accelerator permissions and the super-admin list do not grant Cost IQ. Unchanged by this release. |
| 2 | AI narrative stays disabled by default. | Code. The service switch is the compiled constant `COST_IQ_AI_ENABLED = 'false'` (`amplify/functions/cost-iq-narrative/ai-switch.ts`); generating a narrative returns 503 `ai_service_off`. The per-engagement switch starts off. Unchanged by this release. |
| 3 | Client editions (the client report, the CIO brief and the client backlog) stay blocked pending counsel review. | Code. `COST_IQ_CLIENT_EDITIONS` defaults to `disabled`, and the report service refuses client editions with 403 `client_edition_pending_counsel_review` (PR #151). Unchanged by this release. |
| 4 | Production environment, release gate and the Consultant/Admin group requirement stay as they are. | Code and deployment. The release gate (`amplify/functions/_shared/cost-iq-release.ts`) and `LTM_COST_IQ_RELEASE_ENVIRONMENT` are unchanged. An approved release serves every caller the access check admits; the pilot allow-list (`LTM_COST_IQ_DRAFT_RELEASE_USERS`) stays in place and has no effect while the release is approved. |
| 5 | Audit, role boundaries, financial controls (including the B-3 spend confirmation) and historical assessments are preserved. | Code. Unchanged by this release. |

**Amendment, 15 Dec 2026: access follows Access Control (conditions 1 and 4).** The product owner decided that Cost IQ access is managed in the in-app Access Control screen, so consultants need not be added to the Cognito `Consultant` group. A Cost IQ consultant is now a member of the `Consultant` group **or** a user whom Access Control grants Cost IQ "Take assessment" or "Full" (`amplify/functions/_shared/cost-iq-access.ts`). A view permission does not make a consultant, and the super-admin list alone still grants nothing. The grant is read on the server; when it cannot be read, nobody gains consultant access from it. A granted user is held to every Consultant rule: their own assessments only, consultant-level data (Tier C) on their own records only, and the client-edition hold. Admin oversight is unchanged; an Admin without a grant still cannot start or change assessments. Whoever administers Access Control can now give a user consultant-level access to client data, the same trust model as the other accelerators. Otherwise conditions 1 and 4 stand, and conditions 2, 3 and 5 are unchanged.

**Amendment, 17 Dec 2026: counsel hold lifted by the product owner (condition 3).** On 16 and 17 Dec 2026 the product owner decided that one report download is enough, open to everyone with Cost IQ access, with the consultant appendix for consultants only. Because everyone who can open Cost IQ is a consultant (amendment of 15 Dec), the owner chose on 17 Dec that the single "Download report" button gives the **client report**, and that consultants may tick "Include consultant appendix" to get the consultant edition instead. The owner lifts the counsel hold on client editions **without counsel review** and accepts that risk. The client report's data notice and disclaimer have not been read by counsel.
- **How it is lifted.** The owner sets `LTM_COST_IQ_CLIENT_EDITIONS=enabled` in the Amplify environment. The code default stays `disabled`, so the hold returns if the setting is removed or set back. Until the owner sets it, the report service keeps refusing client editions (403 `client_edition_pending_counsel_review`) and the page says so.
- **Unchanged.** Access is still checked on the server: sign-in, Cost IQ access, and the existing owner and administrator rules for documents. The consultant edition still goes only to consultants. The CIO brief and the backlog CSV are no longer offered on the page; the report service still produces them for anyone who calls it directly, under the same rules.
- **Still open.** Counsel review of the data notice and disclaimer before the first external client (COSTIQ-1.0.0 conditions of use). The portal card's line "Client editions held for counsel review" is updated once the owner confirms the setting is live.

### Known residual risk: AI switch wording (not fixed in this release)
A consultant can switch the AI narrative on for an engagement while the AI service itself is off (`amplify/functions/cost-iq-narrative/handler.ts`: the per-engagement switch is handled before the service check). The report's data notice then says the results are processed by Claude in Amazon Bedrock (`packages/engine-core/src/accelerators/cost-iq/notices.ts`), although nothing is sent, because no narrative can be generated while the service is off. This is a wording-accuracy risk, not a data flow. The product owner declined a separate fix (decision D2b); the global AI service switch stays off. AI is not enabled or available in this release.

**Resolved, 16 Dec 2026 (owner decision).** Consultants reported the error "AI narrative is switched off for this service." after switching AI on for an engagement. The narrative services (Cost IQ and Sovereign IQ) now refuse to switch AI on for an engagement while the AI service is off (503 `ai_service_off`); switching off always works. The pages ask the service whether AI is available and, while it is off, show "AI narrative isn't available yet" instead of the switch and the Write narrative button. The data notice can therefore no longer say AI is used while nothing can be sent. Engagements switched on before this change keep their setting until a consultant switches them off. The AI service switch itself is unchanged and stays off.

### Historical compatibility
Assessments saved or completed under `COSTIQ-2.0.0-DRAFT` (methodology `7.0.0`) keep the release and versions stored with them; they are not recomputed or relabelled. Their reports say they were "completed under COSTIQ-2.0.0-DRAFT" (`report.ts`). Historical draft release IDs in stored data and test fixtures are unchanged.

### Governance
The methodology bank and the version lock are governed files (`METHODOLOGY-GOVERNANCE.md`, stage 3), so this release needs an advisory review and the owner's decision on its pull request. Assurance level: owner-approved, AI-advised; not independently reviewed.

### What changed in the code
- `canon/RELEASE_MANIFEST.json`: `releaseId`, `status` (`APPROVED`), `methodology.masterVersion` (`7.0.1`) and the `approval` block (approved by the product owner on 2026-12-14, decision `APPROVED`).
- `canon/config/master-v6.6.json`, `manifest` only: `masterVersion` (`7.0.1`), `releaseId`, `releaseStatus` (`approved`) and `lastUpdated`. No question, option, weight, rule, finding or recommendation changed; 7.0.1 records this metadata change only.
- `component-versions.lock.json`: regenerated with `scripts/update-cost-iq-version-lock.cjs`. Only the methodology entry changed.
- `Accelerators/index.html`: Cost IQ moves to the Sales Preview section with wording that separates product-owner approval from practice-lead validation, and shows 123 questions.

## COSTIQ-1.1.0 (10 Nov 2026)
**Release label:** `COSTIQ-1.1.0`, status `APPROVED_WITH_ACCEPTED_PARTIALS`, methodology `6.7.0`, calibration `7.2.0`. Decided by the product owner on 10 Nov 2026 ("go with your recommendations"), after CQ12 merged (PR #105).

Owner decisions recorded with it:
- **Published spend-to-revenue average on.** Deloitte may be named as the publisher of a dated source citation (CLM-COST-026). `banned-phrases.json` is narrowed to allow only that form (and the source URL); any other mention of Deloitte is still refused by the report check R5 and the claims check.
- **Consultant edition by role (M8 closed).** The consultant edition goes only to the Cognito `Admin` and `Consultant` groups. The owner will add LTM consultants to the `Consultant` group before deployment.
- **Practice-lead review** of the CQ12 calibration judgement calls, the client-view mapping and the golden outputs: noted by the owner, still to come.

The conditions of use below for `COSTIQ-1.0.0` still apply.

## COSTIQ-1.0.0 (5 Nov 2026)
**Release label:** `COSTIQ-1.0.0`, status `APPROVED_WITH_ACCEPTED_PARTIALS` (was `COSTIQ-0.7.8-DRAFT`, `ENGINEERING_INTEGRATION_BASELINE`).
**Decided:** 5 Nov 2026, by the product owner, on the instruction "Conclude release label" given after the CQ11 re-score (`CQ11-REVIEW.md`: 1 Pass, 12 Partial, 0 Fail; baseline 3 Partial, 10 Fail). The label records the owner's decision to release with the Partials below accepted; it is not a claim that all 13 areas Pass.

## What the owner accepted
The six acceptances listed in `CQ11-REVIEW.md` ("What the owner would have to accept in writing"):
1. **Area 5, scoring engine:** the headline keeps single-answer dimensions (S5 decision of 5 Nov 2026: a second scored question for each is question-bank work for the next release). Golden outputs are proposed, with the owner's acceptance; the practice lead's approval is still to come.
2. **Area 8, sources:** constants and sources are cited in the report and `question-bases.json` and registered as CLM-COST-001 to 025; the ten LTM heuristics are UNSOURCED and not client-visible.
3. **Areas 9 and 10, legal and AI:** the data notice and disclaimer are approved by the owner but not yet read by counsel; the AI narrative, its asynchronous worker and permissions, the 24-month deletion and the new data fields are verified only by tests and synthesis, not in a real account; AI stays off at the service until the live eval is run.
4. **Areas 1, 2, 3, 4, 6, 7, 11 and 13 Partials** as listed in the review, including M8 (no role model: anyone with Cost IQ access can download the consultant edition; accepted 5 Nov 2026) and the open Medium and Low items.
5. **Duration and effort ranges** are LTM heuristics with no delivery history (A-11); the upper licence case equals 100% of the client's measured figure (A-08).
6. **The release label is a separate decision from the acceptances;** this document is that decision.

## Conditions of use that go with the label
- **Internal use by LTM consultants** on the development-preview deployment (a personal development AWS account, stated in the on-screen notice). No external client is given a client edition until counsel has read the data notice and disclaimer and the hosting statement has been updated for the LTM account.
- **AI narrative off** (`AI_ENABLED` is `false` in `amplify/functions/cost-iq-narrative/ai-switch.ts`) until the live eval (`scripts/eval-cost-narrative.ts`) passes in the LTM account and the owner switches an engagement on.
- **On the move to the LTM account,** verify in the real account: the Amplify data deploy for `leverEvidenceJson`, `aiEnabled` and `narrativeJson`; DynamoDB deletion at 24 months; IAM for the narrative worker; the API's 30-second limit against the asynchronous narrative; then run the live eval.

## Still open (not blockers by this decision)
- Owner's own answers: the named buyer, unaided CIO use and the engagement it opens (`EDGE.md`, "To confirm"); the font-host sentence in the data notice.
- Practice-lead approval of the golden outputs (`goldens.json`).
- The remaining Medium and Low items in `CQ10-CIO-CHALLENGE.md`, and the question-bank work for single-answer dimensions.
- Counsel review before the first external client.

## What changed in the code
`releaseId`, `releaseStatus` and `lastUpdated` in `canon/config/master-v6.6.json`, and `releaseId`, `status` and an `approval` block in `canon/RELEASE_MANIFEST.json`. The consultant edition's cover and every new saved assessment carry the new label. Assessments saved before today keep the release they were made under (`COSTIQ-0.7.8-DRAFT`); their results are not recomputed.
