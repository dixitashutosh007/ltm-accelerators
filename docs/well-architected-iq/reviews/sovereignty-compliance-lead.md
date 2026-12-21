# Well-Architected IQ W1: Security pillar review (sovereignty-compliance-lead)

**Date:** 21 Dec 2026  **Reviewer:** `sovereignty-compliance-lead` (AI practice-lead agent; advises, does not sign off)  **Catalogue:** 0.3.0, status `draft`  **Scope:** SEC-01 to SEC-12 (titles, statements, why it matters, weights, scope, executive sets, anchors, questions and options, automated signals, documents, provider links and LTM sources), overlaps with OPS-03, OPS-04, OPS-07, REL-03, REL-11, REL-12, AUTO-02, AUTO-03, AUTO-08, AIR-02, AIR-03 and AIR-09, and the two cross-reviewer suggestions STL-25 and CML-30.

Files read: `docs/cio-readiness/FRAMEWORK.md`, `docs/cio-readiness/PRACTICE_LEAD_METHOD.md`, `docs/well-architected-iq/{PROPOSAL,W1-CATALOGUE,W1-REVIEW,W2-DESIGN}.md`, the four reviews in `docs/well-architected-iq/reviews/`, `packages/engine-core/src/accelerators/well-architected-iq/catalogue/{pillars,controls,questions,mappings}.json`, `.../well-architected-iq/{catalogue.ts,evaluate.ts,engine-rules.json}`, `packages/engine-core/src/claims/claims-register.json` (CLM-WAF-001 to 011; CLM-SOV-007, 031, 036, 046, 083, 098, 101, 121, 126, 135, 153, 228 to 230, 239 to 243, 252, 275), `packages/engine-core/src/report-checks/banned-phrases.json`, `packages/engine-core/src/accelerators/sovereign-iq/v4/question-bank.json` 4.3.0 (D1, R1, K1 to K3, O1, G2).

Checks run on 21 Dec 2026: catalogue tests 31 of 31 pass; `scripts/check-claims.cjs` passes; the banned-phrase patterns run over the SEC controls and questions find no hits. Every new provider page proposed below was fetched on 21 Dec 2026 and is listed under Sources with the title it carried. All proposed option labels were checked against `DISGUISED_UNKNOWN` and the banned-phrase list (the list bans one common name for FIDO2 credentials, so the help text says "FIDO2 security keys").

## Verdict

**Approve with changes.** The twelve SEC controls cover the security basics of all four frameworks: every Azure SE:01 to SE:12 item and every OCI security topic is linked, and the AWS SEC 1 to SEC 11 titles still match the edition read today. The weights are sound, and the five weight-3 controls (SEC-02, SEC-03, SEC-07, SEC-09, SEC-12) match CLM-WAF-002. The pillar is not ready for release for three reasons:

- **One unsourced regulatory statement and one overclaim.** SEC-10's "why it matters" is a regulatory claim with no source. SEC-07 says key control "decides who can ever read the data". That is stronger than the providers' own documentation supports, and it sits next to the sovereignty question, where LTM must not overclaim (CLM-SOV-101, CLM-SOV-275).
- **Nothing in the security pillar asks whether data stays where it is allowed to be.** AIR-03 asks this for AI processing, and AUTO-03 asks how guardrails are engineered. No control asks whether permitted locations for data are defined from its classification and enforced. For clients in the EU, UK and GCC (W-D4, W-D10), a CIO would notice the gap. I propose extending SEC-06 rather than adding a control.
- **Four objective questions have options that are not cumulative**, so real cases fall to level 0 under `OPTION_RULE`: SEC-02, SEC-05, SEC-09 and SEC-12. In SEC-12 the `DISGUISED_UNKNOWN` check forced a label to be cut, and the cut label lost the difference between level 0 and level 1.

On the two cross-reviewer suggestions: **accept STL-25** (customer-managed keys for AI resources go in SEC-07, not in a new AIR control; SCL-08). **Do not add a network-foundation control for CML-30.** OPS-07's statement already names network design, but its anchors and options do not, so the fix belongs there (SCL-09).

**This review proposes no new controls.** Two owner decisions (D1, D2) set out the new-control alternative and the recommended default for each.

**Counts:** must fix 7, should fix 13, consider 7 (27 findings).

## Findings

Severity: **must fix** blocks release; **should fix** before W2 golden outputs are approved; **consider** is a recommendation the owner may decline. Each proposed change can be applied as written. Long texts are in the appendices. None of these findings is a new control.

| ID | Control | Severity | Issue | Proposed change |
|---|---|---|---|---|
| SCL-01 | SEC-10 | must fix | **Unsourced regulatory statement.** `whyItMatters` reads "Regulators judge organisations on how they respond and notify, not only on whether they were breached." It cites no claim. Under FRAMEWORK area 8 and AGENT.md rule 5, it must be sourced or removed. The register already holds the sourced deadlines: GDPR Article 33(1), 72 hours (CLM-SOV-007); UK GDPR Article 33 (CLM-SOV-083); NIS2 Article 23(4), early warning within 24 hours (CLM-SOV-031). | Replace `whyItMatters` and add `claims` as in Appendix A.6. Add `well-architected-iq` to the `accelerators` list of each cited CLM-SOV claim. Counsel reviews the wording before external use (FRAMEWORK area 9). |
| SCL-02 | SEC-07 | must fix | **Overclaim on key control, and level 4 is undefined for custody.** "Key control decides who can ever read the data" is absolute. The providers present customer-managed keys as control over policy, rotation and deletion (AWS SEC08-BP01), not over who can ever read the data. LTM's register says customer-held keys "limit what a US provider can technically produce… they do not remove the provider's legal obligation" (CLM-SOV-101), and that DORA's ICT risk RTS does not require customer-held keys (CLM-SOV-275). Anchor 4 ("key ownership matched to data classification") says nothing about custody (provider key service, dedicated HSM or external key manager), and so cannot be compared with Sovereign IQ K1. | Replace `statement`, `whyItMatters` and anchors with Appendix A.4. Level 4 asks for custody matched to classification and its requirements, without requiring external keys. Both AWS and Microsoft say external keys add availability risk (AWS: "the greater risk to availability and latency will, for most customers, exceed the perceived security benefits"; Microsoft: "a last-resort option for organizations with a hard legal or contractual mandate"). Add `claims: ["CLM-SOV-101"]` for the help text. |
| SCL-03 | SEC-06 (extension, not a new control) | must fix | **No security control asks whether data stays in its permitted locations.** AIR-03 covers this only for AI. AUTO-03 says how guardrails are engineered ("security and data location"), and COST-09 mentions "allowed regions" for cost. Neither asks whether permitted locations are defined from the classification and enforced. All four providers offer an enforceable control: AWS Region deny controls and `aws:RequestedRegion` (CLM-SOV-228), Azure Policy "Allowed locations", the Google Cloud `gcp.resourceLocations` constraint, and OCI region subscription. The Google Cloud principle already linked to SEC-06 has a "Control data residency" recommendation. Sovereign IQ R1 asks this question. | Extend SEC-06 as in Appendix A.3: new title, statement, anchors and signals. Add Sovereign IQ R1 to `ltmSources`. Keep weight 2, rating, workshop. The wording avoids any claim that a law requires localisation. CLM-SOV-046 (no general localisation duty in DORA, NIS2, CPS 230/234 or MAS TRM) is itself UNSOURCED, so it is not cited. The alternative is a new control (owner decision D1). |
| SCL-04 | SEC-02-Q1 | must fix | **Options are not cumulative across clouds.** Under `OPTION_RULE`, a client with central sign-in and MFA in two clouds and local IAM users in a third fits no option cleanly. o1 says "some clouds" and o2 says nothing about clouds. "MFA for most users" (o2) and "MFA optional" (o1) are both true when MFA is enforced for most users but not all. Since Microsoft enforces MFA for Azure portal sign-in (phase 1) and for CLI, PowerShell and IaC tools (from 1 October 2025), "MFA optional" cannot describe Azure access. | Replace options and anchors with Appendix A.1 and add its `help`. Level 2 becomes "central sign-in for every cloud in scope, MFA enforced for all human users". The help text defines phishing-resistant MFA using the Entra built-in strength (Windows Hello for Business or platform credential, FIDO2 security key, certificate-based authentication). |
| SCL-05 | SEC-05-Q1 | must fix | **Options are not cumulative.** o0 needs both "flat" and "open ports", and o1 needs both "some segmentation" and "some open ports". A flat network with no open management ports fits no option, so `OPTION_RULE` sends it to level 0, the same as a flat network with open ports. | Replace options and anchors with Appendix A.2 ("either … not both" at level 1, the pattern accepted for REL-03 in RL-04) and add its `help`. |
| SCL-06 | SEC-09-Q1 | must fix | **Options leave real cases unanswered.** Complete audit logs with no threat detection fit no option and fall to o0 ("Partial logs, no detection"). Central logs with detection in some accounts fit neither o1 nor o2. "Detection across clouds" (o2) does not say every account. | Replace options and anchors with Appendix A.5 and add its `help`. |
| SCL-07 | SEC-12-Q1 | must fix | **Level 0 and level 1 have lost their difference, and the ladder is not cumulative.** Anchor 0 is "Public resources found, not known to owners". The label had to drop "not known" to pass `DISGUISED_UNKNOWN`, so o0 "Unapproved public resources found" is now also true of o1. o3 and o4 do not carry forward "no unapproved public resources". "Blocked by default at account level" fits only AWS: Azure sets this per storage account and per disk, Google Cloud per bucket or by organisation policy, and OCI through Security Zones. | Replace options, anchors, `help` and the statement as in Appendix A.7. The labels say "owners were unaware of" and "owners know of", which pass the check. |
| SCL-08 | SEC-07 (STL-25, cross-pillar) | should fix | **STL-25: accept.** Customer-managed keys for AI resources are an encryption and key-custody question, so they belong in SEC-07. A new AIR control would score the same key decision twice. Each provider documents customer-managed keys for its AI resources. Microsoft: Files API data, vector stores, stored completions and Responses API content are "encrypted at rest… with the option of using a customer managed key (certain preview features may not support customer-managed keys)". AWS: separate pages for custom models and knowledge base resources. Google: a CMEK page for the Gemini platform listing covered resources and stated exclusions. OCI: fine-tuning training data "optionally by customer-managed private keys through the OCI Vault service". | Add the AI signals in Appendix A.4 to SEC-07 (`use` stays `prefill`). Name AI resources in the SEC-07 statement and in anchor 3. No AIR change. AIR-03 keeps where prompts are processed; SEC-07 owns how stored AI data is encrypted. Record "STL-25 applied in SEC-07" in W1-REVIEW section 3. |
| SCL-09 | OPS-07, SEC-05 (CML-30) | should fix | **CML-30: no new control; finish the change in OPS-07.** OPS-07's statement already says "network connectivity, DNS and address space designed centrally" and links AWS FND 7. AWS FND 7 has three best practices: network strategy and centralised resources, centralised network protection, and centralised DNS. That is landing-zone structure, which OPS-07 owns. SEC-05 owns the security of the network. But OPS-07's anchors and options do not mention network design, so a client can reach level 3 without it. A separate control would split one landing-zone decision across two pillars. | Replace OPS-07 anchor 3, option o3 and the signals with Appendix A.9. Add to the SEC-05 statement: "Network topology, address space, DNS and hybrid connectivity are assessed in OPS-07." Leave CML-30's alternative (SEC-13) unadopted (owner decision D2). |
| SCL-10 | SEC-03 | should fix | **Access by suppliers and the provider's own staff is not covered.** SEC-03's external-access signal (IAM Access Analyzer) sees third-party roles but nothing else. Three providers offer a customer approval step for their staff's access, and the scan can read it: Customer Lockbox for Microsoft Azure (CLM-SOV-240), Google Access Approval and Access Transparency (CLM-SOV-252), and Oracle Operator Access Control (Exadata infrastructure) and Oracle Managed Access (for subscribers). For AWS, this review found no customer approval step for AWS staff access. AWS instead states a zero-operator-access design for the Nitro System and named services (CLM-SOV-230). Sovereign IQ O1 asks this question. | Extend the SEC-03 statement, anchor 3 and signals as in Appendix A.8. Add Sovereign IQ O1 to `ltmSources`, which makes `wording` `ltm-adapted`. Add the Google Cloud link `security/meet-regulatory-compliance-and-privacy-needs` with `fit: partial`; the page covers Access Transparency and data sovereignty. |
| SCL-11 | SEC-01, SEC-09 | should fix | **Prefill where the signals cannot select the level.** SEC-01 levels 1, 3 and 4 depend on a written baseline, reports to leadership and the board, and exception governance. SEC-09 level 3 depends on a monitored triage team. A posture score or a detector being switched on shows only that something exists. The rule set by CML-22 and FCL-04, and applied to REL-08 and AIR-07, is to corroborate in that case. | Set `evidence.use` to `corroborate` on SEC-01 and SEC-09, and `prefill: false` on SEC-01-Q1 and SEC-09-Q1. The prefilled count goes from 21 to 19 (SEC 6 to 4). Update W1-CATALOGUE section 2. For SEC-02, SEC-05, SEC-07 and SEC-12, keep prefill, but in W3 the prefill proposes at most the highest level the data can show. For example, SEC-07 cannot see which data is "sensitive", so prefill never proposes o3 or o4. |
| SCL-12 | SEC-07-Q1 and signals | should fix | **Level 0 is mislabelled and one signal no longer separates any levels.** Amazon S3 has applied SSE-S3 to all new objects since 5 January 2023, so "S3 default encryption" is true for almost every bucket. o0 "Not enforced" does not say what is unencrypted. The signals miss key rotation policies, organisation-wide CMEK enforcement (Google `constraints/gcp.restrictNonCmekServices`), external key stores and EBS encryption by default. | Replace options, anchors, `help` and `evidence.automated` with Appendix A.4. |
| SCL-13 | SEC-03, SEC-06, SEC-07, SEC-10 (mappings) | should fix | **The scales differ from Sovereign IQ on the same subject, and nothing says so.** Sovereign IQ K1 scores "we create or import keys into the provider's key service" at state 1 of 3. SEC-07 scores customer-managed keys at level 3, the default target (CLM-WAF-006). Both are right for their purpose: Sovereign IQ measures custody against legal and operator access, and Well-Architected IQ measures security practice. A client assessed in both would still see "good" in one report and "weak" in the other without explanation. FCL-01 fixed the same kind of conflict for COST-01. | Add the correspondence in Appendix A.10 to the `mappings.json` note for SEC-03, SEC-06, SEC-07 and SEC-10, and to the report's methodology section: "Levels are not comparable across modules. Sovereign IQ measures key custody and operator access against legal exposure; this module measures security practice." |
| SCL-14 | SEC-10 | should fix | **Deadlines, documents and overlaps.** "Notification deadlines that apply are known" gives the consultant no examples. SEC-10 names no documents. Its overlap with OPS-04 (incident process), AIR-09 (AI incidents) and REL-03/REL-04 (recovery from destructive attack) is not stated. | Add the `help`, `documents` and statement sentence in Appendix A.6. Every deadline in the help cites a register claim (DORA CLM-SOV-036, SEC 8-K CLM-SOV-126, NYDFS CLM-SOV-121, MAS CLM-SOV-135, APRA CPS 234 CLM-SOV-153). **UNSOURCED:** GCC notification deadlines (Saudi Arabia, the UAE, Qatar). They are left to W5 after sourcing from the regulators' sites. |
| SCL-15 | SEC-11 | should fix | **No signals and no OCI link.** The OCI framework overview (read 21 Dec 2026) has seven security topics and none covers secure development or the supply chain, so no OCI link is correct. That should be recorded so that it does not look like an oversight. Signals that show whether pipeline scanning and deploy-time checks exist can be read on every cloud. Level 4 ("provenance checked at deploy") fits AWS SEC06-BP04 "Validate software integrity". | Add corroborating signals and an AWS link as in Appendix A.11. Add to the mappings `note`: "SEC-11 has no OCI link because OCI publishes no secure-development topic (overview read 21 Dec 2026)." |
| SCL-16 | SEC-01 | should fix | **The signal uses an old product name, and the options need clarity.** AWS now documents the service as "AWS Security Hub CSPM". o3 "Measured in all clouds" restates the multi-cloud wording that W1 removed elsewhere. "Recognised framework" gives no examples. | Apply Appendix A.12. |
| SCL-17 | SEC-12 (signals and link) | should fix | **Signals miss readable settings, and the AWS link is too broad.** Missing settings: AWS EBS snapshot block public access (per Region, with "block all sharing" and "block new sharing" modes, settable across accounts by declarative policy); Azure managed disk public network access; the Google Cloud `storage.publicAccessPrevention` constraint; OCI Security Zones ("Deny public access"). The AWS SEC 3 link is the whole question, but the matching item is SEC03-BP03 "Analyze public and cross-account access". | Signals as in Appendix A.7. On the AWS SEC 3 link for SEC-12, set `bestPractice: "SEC03-BP03"`. AWS rates that best practice at "Low" risk, so SEC-12's weight 3 departs from the CLM-WAF-002 base rule. The register already names "public data exposure" as critical. Add a note recording the departure (SCL-26). |
| SCL-18 | SEC-09 (statement) | should fix | **Access to sensitive data is not asked about.** Investigating a personal data breach needs records of who read the data. Both providers leave this off unless it is switched on: "By default, trails and event data stores do not log data events" (AWS CloudTrail), and Google Cloud Data Access audit logs "are disabled by default for most services". | Statement and option o3 as in Appendix A.5. Add signals: AWS "CloudTrail data event selectors on buckets and tables holding sensitive data"; GCP "Data Access audit log configuration at organisation, folder and project level". |
| SCL-19 | SEC-01, SEC-04, SEC-09, SEC-11 (overlaps) | should fix | **Shared ground with other pillars is not stated in four controls,** so double counting is not ruled out. This applies the convention W1 used for COST-04, SUS-02 and PERF-06. SCL-03, SCL-09, SCL-10, SCL-02 and SCL-14 handle SEC-06, SEC-05, SEC-03, SEC-07 and SEC-10. | Add the sentences in Appendix A.13. |
| SCL-20 | SEC-01 to SEC-12 (documents) | should fix | **No SEC control names an evidence document.** CML-26 named them for 16 controls. Under W2 confidence (CLM-WAF-008), without documents a SEC answer with no cloud data can reach only "stated" (0.5). Six SEC controls are ratings, so this matters most here. | Add the `documents` in Appendix A.14. |
| SCL-21 | SEC-02 (signals) | consider | The Azure signal reads MFA registration and conditional access policies. It does not read whether policies require the phishing-resistant authentication strength, which is the level 3 test. | Azure signal: "Microsoft Entra ID (through Microsoft Graph): conditional access policies and the authentication strength each requires (MFA, passwordless MFA, phishing-resistant MFA); MFA registration". |
| SCL-22 | SEC-12 (executive set) | consider | The workload executive set has the minimum two SEC questions (SEC-02, SEC-07). SEC-12 is weight 3 and prefilled. With cloud data it costs almost no time, and public exposure is the security result a CIO can act on that day. The workload set would go from 17 to 18, inside 16 to 24. | Set SEC-12 `executive: ["workload"]` and add `executive` to SEC-12-Q1 `modes`. Update CLM-WAF-003 and W1-CATALOGUE section 2. Estate set unchanged at 22 (owner decision D4). |
| SCL-23 | SEC-05 (level 4) | consider | Outbound control and data perimeters are not in any anchor, though Azure SE:06 covers "ingress and egress flows". All four providers document a data-perimeter or egress control: AWS "Building a Data Perimeter on AWS", Google VPC Service Controls, and Azure network security perimeter. OCI was not checked (UNSOURCED, W3). | Anchor 4 and o4 (Appendix A.2): add "outbound traffic filtered, with a data perimeter around sensitive services". |
| SCL-24 | SEC pillar (pull-through, scorecard area 12) | consider | No SEC control names its follow-on offering, which S5 needs in W4. FRAMEWORK's generic practice names include no security practice. | For S5: **advisory**, Sovereign Cloud: "security and data-sovereignty posture assessment" (SEC-01, SEC-06, SEC-07, SEC-10). **Implementation**, Cloud Transformation: "identity and access foundation" (SEC-02, SEC-03, SEC-04), "secure landing zone and network" (SEC-05, SEC-09, SEC-12, with OPS-07), "DevSecOps pipeline" (SEC-08, SEC-11). **Implementation**, Sovereign Cloud: "key management and data residency remediation" (SEC-06, SEC-07, SEC-03 provider access). **Advisory**, Resilience Engineering: "cyber incident exercise" (SEC-10). Owner decision D5 on whether a security practice name is added. |
| SCL-25 | SEC-03, SEC-07, SEC-10 (W5 BFSI overlay) | consider | For EU financial entities, Delegated Regulation (EU) 2024/1774 requires an encryption and key management policy (Articles 6 and 7) and access rights reviews at least every six months for systems supporting critical or important functions (Article 21) (CLM-SOV-275). DORA Article 19 sets incident deadlines (CLM-SOV-036). | W5 overlay: raise the SEC-03 target where Article 21 applies and cite the six-month review. Cite Articles 6 and 7 on SEC-07, with no claim that customer-held keys are required. Cite CLM-SOV-036 on SEC-10. UK (PRA, FCA) and GCC equivalents are UNSOURCED in this review. |
| SCL-26 | SEC weights (CLM-WAF-002) | consider | The weights are sound. Two depart from the base rule (AWS risk level): SEC-12 (SEC03-BP03 is Low risk, weight 3) and SEC-09 (weight 3 for audit logging). The register names both categories as critical but does not list the departures per control, as its `basisNote` asks. | Add to CLM-WAF-002 `notes`: "Departures from the AWS risk level: SEC-12 (SEC03-BP03 Low) and SEC-09 are weight 3 because public exposure leaks data directly and missing audit logs prevent breach investigation and notice." |
| SCL-27 | W1-CATALOGUE section 3 (distinctness) | consider | SEC-03 (provider access), SEC-06 (permitted locations) and SEC-07 (custody) now touch Sovereign IQ ground. The boundary should be written down so that the two modules do not compete. | Add to W1-CATALOGUE section 3: "SEC-03, SEC-06 and SEC-07 assess the technical state of provider access, data location and key custody across four clouds. Legal exposure, transfers, extraterritorial access and the sovereign target architecture are assessed in Sovereign IQ, and a weak result here points to it." |

## Answers to the two cross-reviewer questions

1. **STL-25 (strategy-lead): customer-managed keys for AI resources.** Recommended: **accept, in SEC-07 signals; no new AIR control** (SCL-08). The key decision is the same for AI resources as for any stored data, so a second control would double-count it. Each provider documents what its keys cover and what they do not. Microsoft: some preview features are not covered. Google: the CMEK page lists exclusions, including the global endpoint and some caching. Microsoft also states that already deployed fine-tuned models keep serving traffic after key access is revoked. That is why level 4 asks for revocation to be tested, including its effect on deployed models (Appendix A.4).
2. **CML-30 (cloud-modernization-lead): network foundation.** Recommended: **no separate control; complete it in OPS-07** (SCL-09). AWS FND 7 is about a centrally governed network foundation (strategy, central protection, central DNS), which is landing-zone structure. OPS-07's statement already carries it and links FND 7; only its anchors, option o3 and signals lag behind. SEC-05 stays the network *security* control, and PERF-05 keeps latency and hybrid sizing. A new SEC-13 would split one landing-zone decision across two pillars and would push the pillar's weight further towards security, which W2 decision D3 sought to avoid.

## Coverage against the provider frameworks (SEC)

| Provider item | Catalogue control | Status after this review |
|---|---|---|
| AWS SEC 1 to SEC 11, FND 2, FND 5 (titles unchanged, read 21 Dec 2026) | SEC-01 to SEC-12 | Covered. Threat modelling (SEC01-BP06) and penetration testing (SEC11-BP04) are not scored. That is acceptable for a posture review; a consultant can raise them under SEC-11 |
| AWS FND 7 (networking and connectivity) | OPS-07 | Covered once SCL-09 is applied (CML-30) |
| Azure SE:01 to SE:12 (security checklist, dated 14 Nov 2023) | All twelve linked | Covered. SE:06 egress is covered once SCL-23 is applied |
| Google Cloud security principles (page updated 28 Oct 2026): security by design, zero trust, shift-left, preemptive cyber defence, meet regulatory compliance and privacy needs, use AI securely | SEC-01 to SEC-12, AIR-03 | Covered. "Use AI for security" and "Shared responsibilities and shared fate" are not linked from SEC; acceptable |
| OCI security topics (7): user authentication and authorisation; resource isolation and access control; database security; data protection; network security; environment monitoring and auditing; optimising security postures | SEC-01 to SEC-10, SEC-12 | Covered. OCI has no secure-development topic, so SEC-11 has no OCI link (SCL-15) |
| Data location (Google "Control data residency"; providers' location policies) | none in SEC | Gap, SCL-03 (SEC-06 extension) |
| Provider staff access (Customer Lockbox, Access Approval, Operator Access Control) | none | Gap, SCL-10 (SEC-03 extension) |

## Distinctness and legal validity (scorecard areas 1 and 9, SEC scope)

- **Edge over free tools.** Defender for Cloud, Security Command Center, Security Hub CSPM and Cloud Guard each score one cloud against provider or industry benchmarks. Once SCL-03, SCL-08 and SCL-10 are applied, SEC scores across all four clouds on one scale the things those tools do not join up: identity across clouds, data location against classification, key custody including AI resources, and provider staff access.
- **Boundary with Sovereign IQ.** SEC asks about the technical state. Sovereign IQ owns legal exposure, transfers (SCCs, IDTA, DPF), extraterritorial access (CLOUD Act, FISA 702) and the sovereign target architecture (SCL-27). SEC wording never says that customer-managed or external keys defeat a foreign legal order (CLM-SOV-101).
- **Regulatory content.** After SCL-01 and SCL-14, the SEC regulatory statements are SEC-10's notification deadlines, each tied to a register claim with an article or section. They are valid for the EU, UK, US and APAC as of the claims' last review. GCC deadlines are UNSOURCED (W5). The SEC-10 help ends "This is not legal advice", and counsel reviews it before external use (FRAMEWORK area 9).

## Decisions for the owner

| # | Decision | Options | Recommended default |
|---|---|---|---|
| D1 | Data location (SCL-03) | (a) Extend SEC-06; (b) **new control** SEC-13 "Data stays in its permitted locations" (estate and workload, weight 2); (c) leave it to Sovereign IQ only | (a). One rating question can cover classification and the locations it permits, without adding a control under WR-2 |
| D2 | Network foundation (CML-30, SCL-09) | (a) Complete OPS-07; (b) **new control** SEC-13 "Network foundation is centrally designed and governed" | (a) |
| D3 | Provider staff access (SCL-10) | (a) Extend SEC-03; (b) leave to Sovereign IQ O1 | (a). The scan can read three of the four providers' settings |
| D4 | SEC-12 in the workload executive set (SCL-22) | Yes (18 questions) / no (17) | Yes |
| D5 | Practice name for security pull-through (SCL-24) | (a) Map to Cloud Transformation and Sovereign Cloud; (b) add a generic security practice name to FRAMEWORK | (a) until the owner adds a name |

## Appendix A: replacement texts

### A.1 SEC-02-Q1 options, anchors and help (SCL-04)

- o0 / anchor 0 "Local users with passwords or long-lived access keys are the usual way in" (0)
- o1 / anchor 1 "Central sign-in for some clouds or users; MFA not enforced for all" (1)
- o2 / anchor 2 "Central sign-in for every cloud in scope, with MFA enforced for all human users" (2)
- o3 / anchor 3 "Plus phishing-resistant MFA for all, and no long-lived user access keys" (3)
- o4 / anchor 4 "Plus access conditioned on device and sign-in risk, and break-glass accounts monitored and tested" (4)

`help`: "Choose the highest option where every part is true. Central sign-in: people use one identity provider federated to each cloud, not users created in each cloud. Phishing-resistant MFA: methods bound to the sign-in site, such as FIDO2 security keys, Windows Hello for Business or certificate-based authentication; one-time codes and push approvals do not count. Break-glass accounts and the AWS root user count as users: a root user without MFA rules out o2 and above. MFA that the provider enforces counts as MFA, not as phishing-resistant MFA."

### A.2 SEC-05-Q1 options, anchors and help (SCL-05, SCL-23)

- o0 / anchor 0 "Management ports open to the internet, and networks flat" (0)
- o1 / anchor 1 "Management ports open to the internet or networks flat, not both" (1)
- o2 / anchor 2 "Segmented by sensitivity, with no management ports open to the internet" (2)
- o3 / anchor 3 "Plus private endpoints for platform services, and web-application and DDoS protection on internet entry points" (3)
- o4 / anchor 4 "Plus segmentation tested, outbound traffic filtered with a data perimeter around sensitive services, and exposure remediated automatically" (4). Without SCL-23: "Plus segmentation tested and exposure monitored, with automatic remediation".

`help`: "Choose the highest option where every part is true. Management ports: remote administration and database ports, such as SSH and RDP. Flat: production and non-production, or data of different sensitivity, share a network with no filtering between them. In estate scope, an option holds only if it is true for every production account. Network topology, address space, DNS and hybrid connectivity are assessed in OPS-07."

Statement, add: "Network topology, address space, DNS and hybrid connectivity are assessed in OPS-07."

### A.3 SEC-06 extension: data location (SCL-03)

- `title`: "Data is classified, and the classification sets its controls and permitted locations"
- `statement`: "Data held in the cloud is classified by sensitivity, the classification is recorded on the resources that hold it, and controls follow from it, including the regions where each class may be stored and processed, enforced by policy. How guardrails are engineered is assessed in AUTO-03, and where AI services process data in AIR-03."
- `whyItMatters`: "Without classification, sensitive data gets the same weak controls as everything else, or everything gets expensive controls. Where a law, a contract or the organisation's own policy limits where data may sit, a rule that is not enforced can be broken by a single deployment to the wrong region."
- `maturity`:
  0 "No classification and no rule on where data may sit";
  1 "Classification or location rules written, not applied";
  2 "Applied to major data stores; permitted locations enforced in some accounts or clouds";
  3 "Recorded on resources and used to set controls; permitted locations enforced by policy in every account in scope";
  4 "Discovered automatically and checked against where data, backups and replicas actually sit"
- `evidence.automated`, add to each cloud (keep the existing classification signals; `use` stays `corroborate`):
  - aws: "Service control policies or AWS Control Tower Region deny controls using aws:RequestedRegion (CLM-SOV-228)"
  - azure: "Azure Policy assignments of 'Allowed locations' and 'Allowed locations for resource groups' with deny effect"
  - gcp: "Organisation policy constraint gcp.resourceLocations"
  - oci: "Regions the tenancy is subscribed to (candidate, W3)"
- `mappings` `ltmSources`, add: `{ "accelerator": "sovereign-iq", "bankVersion": "4.3.0", "question": "R1", "use": "adapted" }`. The existing Google Cloud link (`meet-regulatory-compliance-and-privacy-needs`) already carries "Control data residency" (read 21 Dec 2026).

### A.4 SEC-07 control, question and signals (SCL-02, SCL-08, SCL-12)

- `statement`: "All data stores and connections are encrypted. Keys for sensitive data are customer-managed, rotated, and their use is logged, and key custody (the provider's key service, a dedicated HSM or an external key manager) is chosen to match the data's classification and any contractual or regulatory requirement. This includes AI resources: fine-tuning data, custom models, stored prompts and responses, and vector indexes. Keys in the recovery location are assessed in REL-11, and recovery when a key service is unavailable in REL-12."
- `whyItMatters`: "Encryption limits the impact of exposure. Who holds and can use the keys decides who can decrypt stored data, and how quickly that access can be withdrawn."
- `maturity` and options (option label after the slash):
  0 "Some data stores or connections carrying sensitive data are unencrypted" / "Some sensitive data stores or connections unencrypted";
  1 "Encrypted at rest with provider defaults; encryption in transit not enforced everywhere" / "Provider-default encryption at rest; in transit not enforced everywhere";
  2 "Encrypted at rest and in transit everywhere, with provider-managed keys" / "At rest and in transit everywhere, with provider-managed keys";
  3 "Plus customer-managed keys for sensitive data, including AI resources, rotated and with key use logged" / "Plus customer-managed, rotated keys with logged use for sensitive data, including AI resources";
  4 "Plus key custody matched to each classification and its requirements, and key revocation tested, including its effect on backups, replicas and deployed models" / "Plus key custody matched to classification, and revocation tested"
- `help`: "Choose the highest option where every part is true. Customer-managed: the organisation controls the key's policy, rotation and deletion in the provider's key service (AWS KMS customer managed keys, Azure Key Vault or Managed HSM, Cloud KMS CMEK, OCI Vault). Level 4 does not need a dedicated HSM or an external key manager unless the classification, a contract or a regulator requires one; external key managers add availability risk, which is assessed in REL-12. Revocation tested: withdrawing the key was shown to make provider-held copies unreadable, or the exceptions were recorded (for example, Microsoft states that fine-tuned models already deployed keep serving traffic after key access is revoked). Customer-held keys limit what a provider can technically produce under a foreign legal order; they do not remove the provider's legal obligation (CLM-SOV-101). That exposure is assessed in Sovereign IQ."
- `claims`: `["CLM-SOV-101"]`
- `evidence.automated` (`use` stays `prefill`; signals are candidates until W3):
  - aws: "EBS encryption by default in each Region, and unencrypted EBS volumes, snapshots and RDS instances"; "S3 buckets encrypted with SSE-KMS customer managed keys (SSE-S3 applies to all new objects since 5 January 2023, so it shows level 1 only)"; "KMS customer managed keys: automatic rotation, key policies, external key stores and CloudHSM key stores"; "TLS security policies on load balancers"; "Amazon Bedrock custom models, model customisation jobs and knowledge bases encrypted with customer managed keys (STL-25)"
  - azure: "Storage accounts and managed disks: encryption key source (Microsoft-managed or customer-managed)"; "Key Vault and Managed HSM: key rotation policies and purge protection; External Key Management where used"; "Minimum TLS version on storage and databases"; "Microsoft Foundry resources: customer-managed key configured, which covers uploaded files, stored completions, Responses API content and vector stores, except some preview features (STL-25)"
  - gcp: "Organisation policy constraints gcp.restrictNonCmekServices and gcp.restrictCmekCryptoKeyProjects"; "CMEK on Cloud Storage, BigQuery, Cloud SQL and persistent disks; Cloud KMS rotation periods; Cloud External Key Manager keys"; "SSL policies on load balancers"; "Gemini platform (Vertex AI) resources created with CMEK, such as datasets, tuning jobs and Vector Search indexes; CMEK has stated exclusions, including the global endpoint (STL-25)"
  - oci: "Vault master encryption keys on block and boot volumes, buckets, file systems and databases, and their rotation; External Key Management Service keys"; "Generative AI fine-tuning data encrypted with Vault keys (STL-25)"
- `mappings`: on the AWS SEC 8 link, set `bestPractice: "SEC08-BP01"` ("Implement secure key management", risk High, read 21 Dec 2026).

### A.5 SEC-09 statement, options, anchors and help (SCL-06, SCL-18)

- `statement`: "Audit logs, including access to sensitive data, are on for every account and region, stored centrally where workload administrators cannot change them, and threat detection feeds a monitored security operations process. Operational telemetry is assessed in OPS-03."
- o0 / anchor 0 "Audit logs missing in some accounts or regions, or no threat detection" (0)
- o1 / anchor 1 "Audit logs on in every account and region; threat detection in some accounts" (1)
- o2 / anchor 2 "Plus audit logs collected centrally, and threat detection on in every account" (2)
- o3 / anchor 3 "Plus logs protected from change by workload administrators, access to sensitive data logged, and detections triaged by a monitored team" (3)
- o4 / anchor 4 "Plus detections tuned and correlated across accounts and clouds, with response partly automated" (4)

`help`: "Choose the highest option where every part is true. Central: a log archive account, subscription, project or compartment that workload administrators cannot change. Access to sensitive data must be switched on deliberately: AWS CloudTrail does not log data events by default, and Google Cloud Data Access audit logs are off by default for most services."

### A.6 SEC-10 why it matters, statement, help, documents and claims (SCL-01, SCL-14)

- `whyItMatters`: "Legal deadlines for incident and breach notices are short. Under the GDPR and the UK GDPR, a personal data breach is notified to the supervisory authority within 72 hours of becoming aware of it, where feasible; EU entities in scope of NIS2 send an early warning of a significant incident within 24 hours. Meeting them needs cloud forensic access and notice routes prepared in advance."
- `claims`: `["CLM-SOV-007", "CLM-SOV-083", "CLM-SOV-031", "CLM-SOV-036", "CLM-SOV-126", "CLM-SOV-121", "CLM-SOV-135", "CLM-SOV-153"]`
- `statement`, add: "The operational incident process is assessed in OPS-04, AI incidents in AIR-09, and recovery from a destructive attack in REL-03 and REL-04."
- `help` (SEC-10-Q1): "Rate against the anchors and record the rationale. 'Notification deadlines are known' means the organisation has listed, for each regime that applies to it, who must be told, by when and by whom. Examples from the claims register: DORA major ICT-related incidents, initial notification within 4 hours of classification and no later than 24 hours after becoming aware (CLM-SOV-036); US SEC Form 8-K Item 1.05, four business days after determining materiality (CLM-SOV-126); 23 NYCRR 500.17, 72 hours (CLM-SOV-121); MAS, 1 hour (CLM-SOV-135); APRA CPS 234, 72 hours (CLM-SOV-153). This is not legal advice."
- `documents`: "Cloud incident response plan and playbooks"; "Notification matrix by regime (who, by when, by whom)"; "Report of the last exercise and its actions"

### A.7 SEC-12 statement, options, anchors, help, signals and link (SCL-07, SCL-17)

- `statement`: "Public access to object storage, disk snapshots and database snapshots is blocked by default at account or organisation level, and any intentional public data is approved and recorded."
- o0 / anchor 0 "Public resources found that their owners were unaware of" (0)
- o1 / anchor 1 "Public resources found that owners know of but have not approved" (1)
- o2 / anchor 2 "No unapproved public resources, but no default block" (2)
- o3 / anchor 3 "Plus public access blocked by default in every account, subscription or project" (3)
- o4 / anchor 4 "Plus the block enforced by organisation-level policy, with approved exceptions recorded and monitored" (4)

`help`: "Normally filled in from the automated scan; the consultant confirms. Choose the highest option where every part is true. Default block: AWS S3 Block Public Access at account level and block public access for EBS snapshots in each Region in use; Azure storage accounts with AllowBlobPublicAccess set to false and managed disks with public network access disabled; Google Cloud public access prevention enforced on buckets. Organisation-level policy: for example an AWS declarative or service control policy, an Azure Policy deny assignment, the Google Cloud constraint storage.publicAccessPrevention, or an OCI Security Zone, which denies public access to resources in the zone."

`evidence.automated`, add:
- aws: "EBS snapshot block public access state in each Region (block all sharing or block new sharing)"
- azure: "Managed disks and snapshots: public network access and network access policy"
- gcp: "Organisation policy constraint storage.publicAccessPrevention"
- oci: "Security Zones covering compartments that hold buckets"

`mappings`: on the AWS SEC 3 link for SEC-12, set `bestPractice: "SEC03-BP03"` ("Analyze public and cross-account access", risk Low).

### A.8 SEC-03 extension: supplier and provider staff access (SCL-10)

- `statement`: "Permissions are granted to roles, reviewed regularly, unused access is removed, and privileged access is granted just in time with approval. Access by suppliers, managed service providers and the cloud provider's own staff is known, approved where the provider offers approval, and logged. Identities of AI agents that act on the estate are assessed in AUTO-08."
- anchor 3: "Regular reviews, unused access removed, privileged access just in time; supplier and provider staff access approved where offered, and logged"
- `evidence.automated`, add (`use` stays `corroborate`):
  - azure: "Customer Lockbox for Microsoft Azure enabled (CLM-SOV-240)"
  - gcp: "Access Approval enrolled services and Access Transparency enabled (CLM-SOV-252)"
  - oci: "Operator Access Control operator controls for Exadata infrastructure, and Managed Access where subscribed"
  - aws: none added. No customer approval step for AWS staff access was found; AWS states a zero-operator-access design for the Nitro System and named services (CLM-SOV-230). W3 confirms.
- `mappings`: add `{ "accelerator": "sovereign-iq", "bankVersion": "4.3.0", "question": "O1", "use": "adapted" }` to `ltmSources`, set `wording` to `ltm-adapted`, and add the Google Cloud link `security/meet-regulatory-compliance-and-privacy-needs`, "Security, privacy, and compliance: Meet regulatory, compliance, and privacy needs", `https://docs.cloud.google.com/architecture/framework/security/meet-regulatory-compliance-and-privacy-needs`, `verified: true`, `fit: partial`.

### A.9 OPS-07 anchor 3, option o3 and signals (SCL-09, CML-30)

- anchor 3: "Hierarchy applied to every account, with shared identity, logging and network services held centrally, one address plan, central DNS and a standard hybrid connectivity pattern"
- o3: "Hierarchy applied to every account; identity, logging and network held centrally, with one address plan, central DNS and standard hybrid connectivity"
- `evidence.automated`, add (prefill stays; network signals are candidates until W3):
  - aws: "VPC IP Address Manager (IPAM) pools; Transit Gateway or Cloud WAN attachments; Route 53 Resolver rules shared across accounts"
  - azure: "Hub virtual networks or Virtual WAN; Azure Virtual Network Manager IP address pools; private DNS zones linked to hubs"
  - gcp: "Shared VPC host projects; Network Connectivity Center hubs and spokes; Cloud DNS managed zones"
  - oci: "Dynamic routing gateways and their attachments; VCN address ranges"

### A.10 Correspondence with Sovereign IQ 4.3.0 (SCL-13)

| Sovereign IQ answer | Well-Architected IQ | Why they differ |
|---|---|---|
| K3 "no" / "partial" / "most" / "all" | SEC-07 level 0 / 1 / 1 / 2 or above | Same subject. SEC-07 adds key control above level 2 |
| K1 "provider" | SEC-07 level 2 at most | Same |
| K1 "byok" (state 1 of 3) | SEC-07 level 3 possible | Sovereign IQ measures custody against legal and operator access; SEC-07 measures security practice, where customer-managed keys are the target |
| K1 "dedicated_hsm" or "external", with K2 "tested" | SEC-07 level 4 possible, if custody matches classification | Level 4 does not require them |
| O1 "approve_log" / "log_only" / "standard" | SEC-03 provider-access part of level 3 met / not met / not met | SEC-03 accepts "approved where offered"; AWS has no approval step (A.8) |
| R1 "enforced" / "partial" / "convention" | SEC-06 location part of level 3 / level 2 / level 1 | Same subject |
| G2 "tested" / "documented_untested" | SEC-10 level 3 possible / level 2 at most | SEC-10 also asks for cloud playbooks and forensic access |

### A.11 SEC-11 signals and link (SCL-15)

- `evidence.automated` (`use`: `corroborate`; `prefill` stays false):
  - aws: "Amazon ECR scanning configuration (basic or enhanced) for repositories"
  - azure: "Defender for Cloud DevOps security connectors (Azure DevOps, GitHub, GitLab) and their findings"
  - gcp: "Binary Authorization policies on GKE and Cloud Run; Artifact Analysis scanning"
  - oci: "Container Registry image signatures made with Vault keys (whether signatures are checked at deploy is a W3 check)"
- `mappings`: add AWS `SEC 6` "Protecting compute", `https://docs.aws.amazon.com/wellarchitected/latest/framework/sec06.html`, `verified: true`, `bestPractice: "SEC06-BP04"` ("Validate software integrity"), `fit: partial`.

### A.12 SEC-01 options, help and signals (SCL-16)

- o3 / anchor 3 "Measured continuously in every account and cloud in scope, and reported to leadership"
- o4 / anchor 4 "Plus exceptions governed and time-limited, and the trend reported to the board"
- `help`: "Choose the highest option where every part is true. A recognised framework: for example the CIS Benchmarks, the NIST Cybersecurity Framework, ISO/IEC 27001 or the CSA Cloud Controls Matrix, or a regulator's control set. A provider's default posture score counts as measurement, but not as a baseline unless the organisation has adopted and tailored it."
- aws signal: "AWS Security Hub CSPM: enabled standards (for example AWS Foundational Security Best Practices, CIS, NIST, PCI DSS) and control pass rate"
- statement, add: "How guardrails are engineered is assessed in AUTO-03, and the account structure in OPS-07."

### A.13 Overlap sentences (SCL-19)

- SEC-01: see A.12.
- SEC-04 statement, add: "Where recovery keeps the secrets it needs is assessed in REL-12."
- SEC-09: see A.5.
- SEC-11 statement, add: "Pipeline automation is assessed in AUTO-02; this control assesses the security checks in it."

### A.14 Evidence documents (SCL-20)

| Control | `documents` |
|---|---|
| SEC-01 | "Security baseline and its mapping to the chosen framework"; "Latest posture report to leadership" |
| SEC-02 | "Identity provider sign-in and conditional access policies"; "Break-glass procedure and its last test" |
| SEC-03 | "Last access review record"; "Privileged access procedure"; "Record of approved supplier and provider staff access" |
| SEC-04 | "Secrets management standard"; "Secret-scanning configuration" |
| SEC-05 | "Network security design"; "Latest external exposure scan" |
| SEC-06 | "Data classification policy"; "Permitted locations for each data class" |
| SEC-07 | "Encryption and key management standard"; "Key custody by data class"; "Last key revocation test" |
| SEC-08 | "Patch policy with target windows"; "Latest vulnerability and patch compliance report" |
| SEC-09 | "Logging standard (sources, retention, protection)"; "Security operations runbook and triage measures" |
| SEC-10 | See A.6 |
| SEC-11 | "Secure development standard"; "Pipeline release-gate policy" |
| SEC-12 | "Register of approved public resources" |

## Sources (all checked 21 Dec 2026)

Provider framework pages:
- AWS Well-Architected security questions SEC 1 to SEC 10 and their best-practice lists ("Securely operate your workload", "Identity management", "Permissions management", "Detection", "Protecting networks", "Protecting compute", "Data classification", "Protecting data at rest", "Protecting data in transit", "Incident response"), and SEC 11 best-practice list: https://docs.aws.amazon.com/wellarchitected/latest/framework/sec01.html (and sec02 to sec11)
- AWS "SEC03-BP03 Analyze public and cross-account access" (risk Low): https://docs.aws.amazon.com/wellarchitected/latest/framework/sec03-bp03.html
- AWS "SEC08-BP01 Implement secure key management" (risk High): https://docs.aws.amazon.com/wellarchitected/latest/framework/sec08-bp01.html
- AWS "SEC10-BP02 Develop incident management plans" (risk High): https://docs.aws.amazon.com/wellarchitected/latest/framework/sec10-bp02.html
- AWS "SEC06-BP04 Validate software integrity" (listed on the SEC 6 page): https://docs.aws.amazon.com/wellarchitected/latest/framework/sec06.html
- AWS "Networking and connectivity" (FND 7; FND07-BP01 to BP03): https://docs.aws.amazon.com/wellarchitected/latest/framework/fnd07.html
- Azure Well-Architected security checklist SE:01 to SE:12 (dated 14 Nov 2023): https://learn.microsoft.com/en-us/azure/well-architected/security/checklist
- Google Cloud security pillar (updated 28 Oct 2026): https://docs.cloud.google.com/architecture/framework/security; "Implement security by design": https://docs.cloud.google.com/architecture/framework/security/implement-security-by-design; "Meet regulatory, compliance, and privacy needs" (Control data residency; Access Transparency): https://docs.cloud.google.com/architecture/framework/security/meet-regulatory-compliance-and-privacy-needs
- "Learn About the Well-Architected Framework for Oracle Cloud Infrastructure" (May 2025, F29550-09), pillars and focus areas: https://docs.oracle.com/en/solutions/oci-best-practices/index.html

Provider documentation behind the proposed signals and help:
- "Encryption of custom models - Amazon Bedrock": https://docs.aws.amazon.com/bedrock/latest/userguide/encryption-custom-job.html
- "Encryption of knowledge base resources - Amazon Bedrock": https://docs.aws.amazon.com/bedrock/latest/userguide/encryption-kb.html
- "Data, privacy, and security for Foundry Models sold by Azure in Microsoft Foundry" (15 Dec 2026): https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/openai/data-privacy
- "Configure Customer-Managed Keys for Microsoft Foundry" (24 Aug 2026): https://learn.microsoft.com/en-us/azure/ai-foundry/concepts/encryption-keys-portal
- "Azure OpenAI in Microsoft Foundry Models encryption of data at rest (classic)" (26 Nov 2025; deployed fine-tuned models keep serving after revocation): https://learn.microsoft.com/en-us/azure/ai-foundry/openai/encrypt-data-at-rest
- "CMEK | Gemini platform" (updated 18 Dec 2026): https://docs.cloud.google.com/vertex-ai/docs/general/cmek
- "Data Handling in Generative AI" (OCI): https://docs.oracle.com/en-us/iaas/Content/generative-ai/data-handling.htm
- "Default encryption FAQ - Amazon Simple Storage Service": https://docs.aws.amazon.com/AmazonS3/latest/userguide/default-encryption-faq.html
- "External key stores - AWS Key Management Service": https://docs.aws.amazon.com/kms/latest/developerguide/keystore-external.html
- "External Key Management | Microsoft Learn" (9 Nov 2026): https://learn.microsoft.com/en-us/azure/azure-sovereign-clouds/public/external-key-management
- "Cloud External Key Manager" (updated 16 Dec 2026): https://docs.cloud.google.com/kms/docs/ekm
- "External Key Management Service" (OCI): https://docs.oracle.com/iaas/Content/KeyManagement/Tasks/external_key_management.htm
- "CMEK organization policies" (updated 10 Dec 2026): https://docs.cloud.google.com/kms/docs/cmek-org-policy
- "Restrict resource locations" (updated 10 Dec 2026): https://docs.cloud.google.com/resource-manager/docs/organization-policy/defining-locations
- "List of built-in policy definitions - Azure Policy" ("Allowed locations"; 23 Nov 2026): https://learn.microsoft.com/en-us/azure/governance/policy/samples/built-in-policies
- "AWS: Denies access to AWS based on the requested Region": https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_examples_aws_deny-requested-region.html
- "Customer Lockbox for Microsoft Azure" (21 Jul 2026): https://learn.microsoft.com/en-us/azure/security/fundamentals/customer-lockbox-overview
- "Overview of Access Approval" (updated 16 Dec 2026): https://docs.cloud.google.com/assured-workloads/access-approval/docs/overview
- "Overview of Oracle Operator Access Control": https://docs.oracle.com/iaas/operator-access-control/doc/overview-of-operator-access-control.html
- "Managed Access Overview" (OCI): https://docs.oracle.com/en-us/iaas/Content/managed-access/overview.htm
- "Plan for mandatory Microsoft Entra multifactor authentication (MFA)" (3 Apr 2026): https://learn.microsoft.com/en-us/entra/identity/authentication/concept-mandatory-multifactor-authentication
- "Overview of Conditional Access Authentication Strengths" (phishing-resistant MFA strength): https://learn.microsoft.com/en-us/entra/identity/authentication/concept-authentication-strengths
- "Introduction to AWS Security Hub CSPM": https://docs.aws.amazon.com/securityhub/latest/userguide/what-is-securityhub.html
- "Logging data events - AWS CloudTrail": https://docs.aws.amazon.com/awscloudtrail/latest/userguide/logging-data-events-with-cloudtrail.html
- "Enable Data Access audit logs" (updated 18 Dec 2026): https://docs.cloud.google.com/logging/docs/audit/configure-data-access
- "Block public access for Amazon EBS snapshots": https://docs.aws.amazon.com/ebs/latest/userguide/block-public-access-snapshots.html
- "Remediate anonymous read access to blob data (Azure Resource Manager deployments)" (15 Jul 2026): https://learn.microsoft.com/en-us/azure/storage/blobs/anonymous-read-access-prevent
- "Restrict managed disks from being imported or exported" (16 Sep 2026): https://learn.microsoft.com/en-us/azure/virtual-machines/disks-restrict-import-export-overview
- "Public access prevention" (updated 14 Dec 2026): https://docs.cloud.google.com/storage/docs/public-access-prevention
- "Security Zone Policies" (OCI): https://docs.oracle.com/en-us/iaas/security-zone/using/security-zone-policies.htm
- "Scan images for software vulnerabilities in Amazon ECR": https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-scanning.html
- "Microsoft Defender for Cloud DevOps Security Benefits" (12 Mar 2025): https://learn.microsoft.com/en-us/azure/defender-for-cloud/defender-for-devops-introduction
- "Binary Authorization overview" (updated 15 Dec 2026): https://docs.cloud.google.com/binary-authorization/docs/overview
- "Signing Images for Security" (OCI Container Registry): https://docs.oracle.com/en-us/iaas/Content/Registry/Tasks/registrysigningimages_topic.htm
- "What is IPAM? - Amazon Virtual Private Cloud": https://docs.aws.amazon.com/vpc/latest/ipam/what-it-is-ipam.html
- "What is IP address management (IPAM) in Azure Virtual Network Manager?" (29 Jul 2026): https://learn.microsoft.com/en-us/azure/virtual-network-manager/concept-ip-address-management
- "NCC overview" (Network Connectivity Center, updated 18 Dec 2026): https://docs.cloud.google.com/network-connectivity/docs/network-connectivity-center/concepts/overview
- "Dynamic Routing Gateways" (OCI): https://docs.oracle.com/en-us/iaas/Content/Network/Tasks/managingDRGs.htm
- "Building a Data Perimeter on AWS": https://docs.aws.amazon.com/whitepapers/latest/building-a-data-perimeter-on-aws/building-a-data-perimeter-on-aws.html
- "Overview of VPC Service Controls" (updated 18 Dec 2026): https://docs.cloud.google.com/vpc-service-controls/docs/overview
- "What is a network security perimeter?" (Azure Private Link, 9 Nov 2026): https://learn.microsoft.com/en-us/azure/private-link/network-security-perimeter-concepts

Regulatory statements are cited through the claims register, not re-verified in this review: CLM-SOV-007, 031, 036, 083, 101, 121, 126, 135, 153, 228, 230, 240, 252, 275 (sources and review dates in `claims-register.json`).

**UNSOURCED in this review:**
- GCC incident notification deadlines (Saudi Arabia, the UAE, Qatar). To settle: read the regulators' instruments in W5.
- UK (PRA, FCA) equivalents of the DORA RTS key management and access review rules.
- An OCI data-perimeter or egress control (SCL-23).
- OCI region subscription as a location signal, and deploy-time signature checks in OCI.
- NIST SP 800-63B's definition of phishing resistance: pages.nist.gov and csrc.nist.gov were not reachable from this session, so the Entra built-in strength is used instead.
