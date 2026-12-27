# W4c review: Cloud and Modernization practice lead

Reviewed 23 Dec 2026. This is advice to the product owner, not a sign-off. Evidence comes from the review pack in this folder (the review pack was generated from the reference scenarios at commit 4c6ea85; `.txt` line numbers refer to its PDF extracts, which are not kept in the repository), plus `plan.ts`, `catalogue/delivery.json`, the offerings and playbook files, and `evaluate.ts`.

## Must fix before issue

1. **The "What to improve" column and the roadmap action show the next anchor level, not the fix.** In `evaluate.ts` around line 716, `nextStep = anchor(level+1)`. Two things go wrong:
   - For a Critical public-storage gap, the advice reads "Public resources found that owners know of but have not approved" (ws2-client.txt 1371). The milestone beside it says "blocked by default".
   - Because the anchors are cumulative, many cells start with "Plus …" (lines 218, 255, 276–283).
   - For Unknown answers, the question text leaks into the cell: "Establish the current position: How mature is…" (ws5-client).

   **Fix:** in the report, show the target-level anchor, or the delivery `milestone`, as the action. Never print an anchor that starts with "Plus" unless the previous level's text is joined to it first. For Unknown answers, use `unknownAction`.

2. **Critical findings land in Next or Later, but the text says "Severity sets the wave".**
   - WS2: REL-04 is Critical and starts in month 13, in the Later wave. SEC-03 is Critical and sits in Next.
   - WS10: REL-04 starts in month 13.
   - WS5: COST-01 is Critical and starts in month 6.

   The cause is `plan.ts` line 79. A dependency waits for the prerequisite's start plus its *upper* duration, and REL-11 is L (4–9 months). The design says a dependent starts at the prerequisite's *milestone*.

   **Fix:**
   - Change REL-04 `dependsOn` to `["REL-01"]` only. AWS REL13-BP03 asks for regular testing of the recovery you have. The first action in Now becomes a baseline DR test, with a re-test after REL-11.
   - Base dependency timing on the lower bound or the milestone, not the upper bound.
   - Reword the roadmap text to: "Severity sets the earliest wave; a prerequisite can delay it."

3. **Unknown answers are planned like remediation work.** In WS5, find-out actions inherit the fix's effort (SEC-02 "M, 2–4 months") and its dependencies (REL-04 Unknown in month 12, COST-01 in month 6). Discovery does not need a landing zone or tagging in place first.

   **Fix:** when `answer === 'unknown'`:
   - effort S, with no dependencies;
   - wave Now if the control caps its pillar, otherwise Next;
   - no "quick win" label;
   - the backlog "Technical action" column shows the find-out step, not the implementation.

4. **Some dates fall past the 18-month horizon.** WS2 puts AIR-04 in month 22 (ws2-client.txt 2158), and `waveOfMonth` silently files it under "Later (10–18)". **Fix:** add a "Beyond month 18" note, or keep starts within month 18 and say that the end date slips. Add a report check for this.

5. **Split-by-cloud items have no cloud label in the roadmap.** Two "Recovery strategy matches the objectives" rows appear in the WS2 roadmap with no cloud named (pages 21 and 24), and the same happens with "Access to data for AI…". **Fix:** name the clouds on every plan row (see decision D1 for merging them).

6. **WS5 SOW over-sells.** With every answer Unknown, the SOW still proposes all eight offerings, including a landing zone build and managed operations (ws5-sow.txt). **Fix:**
   - Map Unknown findings to a discovery item: evidence collection plus the read-only collector.
   - Lead the SOW with it.
   - Suppress implementation offerings whose findings are all Unknown.

7. **SOW scope contradicts the roadmap.**
   - Landing zone: the SOW says "8–16 weeks"; OPS-07 is L, 4–9 months.
   - Security posture: the SOW says "6–12 weeks" but serves SEC-03 and SEC-06, which are L.
   - The resilience review is "3–6 weeks, advisory" but is listed against REL-11, REL-03 and REL-02, which are implementation work.

   **Fix:** split the work into phases ("phase 1 covers …"), or reconcile with the effort scale. Add a Resilience Engineering *implementation* offering for REL-02, -03, -11 and -12, so that an advisory review is not shown as closing them.

8. **GCC bank gets no Sovereign IQ route.** WS4 records BFSI, Saudi Arabia and UAE overlays as not applied, yet `routes` holds only Resilience IQ. The cause is `plan.ts` line 105, which fires only on SEC-06 or AIR-03 findings. Design section 6 says "regulated-industry … and no overlay was applied". **Fix:** also route when an industry or regional overlay is recorded but not applied.

9. **AWS OPS-01 playbook entry is wrong.** It says "Enforce the owner tag standard with AWS Organizations tag policies". AWS states that "untagged resources … aren't evaluated for compliance with the tag policy". **Fix:**
   - Use `report_required_tag_for` with IaC enforcement (the CloudFormation hook or the Terraform provider).
   - Use an SCP on `aws:RequestTag` for create calls.
   - Keep Config required-tags as the detective control.

10. **The SOW cites a personal GitHub repository URL** for CLM-WAF-015 (ws2-sow.txt page 3). The SOW is meant to be edited and sent to the client. **Fix:** cite "LTM method note (available on request)", as the client edition already does.

## Should fix

- **Cross-cloud dependencies.** In WS2, COST-05@aws waits for OPS-01@azure, and AUTO-04@azure waits for AUTO-01@aws. Technical controls should depend only on the same cloud. Process controls (the playbook `any` entries) can stay cross-cloud.
- **Quick wins starting in month 4 or 10.** In WS2, COST-03, OPS-01, PERF-01 and COST-04 start in month 4, and COST-02 in month 10. Either pull quick wins without dependencies into Now, or label them only when they start by month 3 (decision D3).
- **Executive summary misses the main fact of the multi-cloud estate.** Per-cloud posture is AWS 2.8 against Azure 0.8 (`overall.byCloud`). The summary says only "weakest pillar is Security". Add a line, and show the 60/40 spend weighting.
- **Appendix A gives no worked numbers.** "Security 1.5" is not shown as AWS 2.7, Azure 0.7, weights 0.6 and 0.4, capped at 1.5. Appendix B lists caps of 2 and 2.5 only, but the engine also applies `stacked` and `strict` caps (`evaluate.ts` lines 361–367), which is where 1.5 comes from. Add them.
- **Labels.**
  - "Held by a cap": change "Not binding: …" to "Cap not reached: …", and "—" to "No capping control below target".
  - "Weakest cloud": when clouds tie, show "Tied" rather than "—" (`report.ts` line 134).
  - "Quick win" is printed inside the finding title; give it its own column or a badge.
  - WS5 says "On the client's word only" when nothing was stated. Change it to "No answers".
- **Heat map:** the 2–2.9 (yellow) and 1–1.9 (orange) tones are hard to tell apart, the map breaks across pages 3 and 4, and it has no combined column. Keep it on one page with a clearer tone ramp.
- **Compliance view shows raw URL slugs as labels**, for example "sustainability/sustainability-get-started: Sustainable workloads on Azure" (ws2-client.txt 1018). Use the page titles instead.
- **Technical execution gaps, each checked against provider docs:**
  - **AWS SEC-12:** use the Organizations S3 policy (org-level Block Public Access) and the EC2 declarative policy `snapshot_block_public_access: block_all_sharing`. They are stronger than an SCP. Note that `block_new_sharing` leaves existing public snapshots public.
  - **Azure SEC-09:** the entry covers the activity log only. Add Entra ID sign-in and audit logs, and Defender for Cloud threat-protection plans. Sentinel is the SIEM, not the threat detector.
  - **GCP SEC-02:** there is no MFA step. Add 2SV enforcement in Cloud Identity, or IdP MFA for federated users. Google is phasing in mandatory 2SV.
  - **AWS SEC-02:** the verification should also confirm phishing-resistant MFA at the IdP.
  - **Azure SEC-07:** Azure Storage now accepts only TLS 1.2 and above. Verify that HTTPS-only is set and `MinimumTlsVersion` is set (it is null by default on accounts created through the API).
- **Offerings.**
  - OPS-02, OPS-06 and OPS-09 (writing a RACI, readiness reviews, support plans) map to *Managed cloud operations*, a run service. Map them to an advisory or operations-readiness item, and keep the managed service as an option.
  - The client text "A responsibility matrix across your teams, LTM and the providers" presumes LTM will be involved. Change "LTM" to "suppliers".
  - Practice names: resilience work is delivered by "Cloud Architecture", but the framework names "Resilience Engineering".
- **COST-01 milestone** reads "Between 85% and 90%". Make it "At least 85%", to match the playbook verification.
- **Executive brief:** page 5 is a whole page for one source line; an all-2.0 heat map takes half a page (collapse it to one line); the roadmap is a run-on paragraph (use a three-row table). For a GCC bank, put the overlay statement (BFSI, Saudi Arabia, UAE recorded, not applied) and the Sovereign IQ route on page 1, not only in the page-4 fine print.

## Owner decisions

| # | Decision | Options | Recommended default |
|---|---|---|---|
| D1 | Merge findings split by cloud in the body | (a) One row per control, with a level column for each cloud; (b) keep one row per cloud | **(a)**: WS2 drops from 88 to 63 rows. The backlog stays one row per cloud |
| D2 | Workshop report length (WS2 is 50 pages: roadmap 11, technical execution 7, Appendix A 8) | (a) Body of about 20 pages: summary, posture, merged findings, a one-line-per-action roadmap table with a Gantt bar. Milestone/KPI detail, technical execution, compliance mapping and the full priority list go to appendices and the CSV; (b) as built | **(a)** |
| D3 | Quick-win timing | (a) Quick wins with no dependencies start in Now, whatever their severity band; (b) severity only | **(a)**: a CIO expects quick wins inside 90 days |
| D4 | Owner capacity | (a) Warn when one owner role has more than 3 concurrent starts (in WS2 the CISO has 4 in month 1); (b) no levelling | **(a)**: a warning only, no new scoring |
| D5 | Platforms beyond the four hyperscalers | (a) Keep the "public cloud only" statement, route on-premises, private and sovereign estates to Cloud IQ and Sovereign IQ, and record this in the distinctness note; (b) add those entries in W4d | **(a)** now, and revisit after pilots |
| D6 | Third-party options | (a) Add one open-source or third-party alternative where relevant (SIEM, CSPM, backup, IaC), with no partner claims; (b) native only | **(a)**: design section 7 promises them, and the vendor-neutral rule needs them |
| D7 | Modernisation pull-through | (a) Add an *Application modernisation* transformation offering, or a Modernization IQ route, for SUS-04 (Arm), PERF-02 (managed services) and SEC-04 (legacy apps that cannot use managed identities); (b) leave them in the FinOps and review offerings | **(a)** |

## Verified OK

- **Effort sizes and owner roles are broadly realistic.** Examples: SEC-12 S (CISO), REL-01 S (business continuity manager), OPS-07 L, SEC-03 L after SEC-02, COST-01 after OPS-01, AUTO-06 after OPS-07 and AUTO-01. Milestones and KPIs are measurable.
- **The design's reasoning for not making security wait on the landing zone (SEC-05, SEC-09, AUTO-03) is sound.**
- **SOW wording is safe:** "Draft for discussion, subject to contract: not an offer or a quotation." There is no money in either edition. "Not a compliance verdict" and the jurisdictions not covered (Oman, Bahrain, Kuwait) are present in the workshop edition.
- **The client "How LTM can help" carries no scope**, and says the work can be delivered by the client or another firm. The tone reads as advice.
- **Playbook spot-checks (11 entries, correct and current):** AWS SEC-02 root access management, SEC-12 snapshot block public access, REL-04 Elastic Disaster Recovery drills (REL13-BP03); Azure SEC-12 `allowBlobPublicAccess`, SEC-07 TLS deny policy, SEC-01 Defender for Cloud benchmark; GCP SEC-12 `storage.publicAccessPrevention`; OCI SEC-12 `deny public_buckets`. AWS OPS-07, SEC-09 and OCI REL-04 were not fetched; their service names match current services.

## Sources (all checked 23 Dec 2026)

- AWS tag policies: https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_tag-policies.html
- AWS tag policy syntax (`report_required_tag_for`, `enforced_for`): https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_example-tag-policies.html
- AWS declarative policies: https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_declarative.html
- AWS EC2 policy syntax (snapshot block public access): https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_ec2_syntax.html
- AWS S3 policies (org-level Block Public Access): https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_s3.html
- AWS root user, central root access management: https://docs.aws.amazon.com/IAM/latest/UserGuide/id_root-user.html
- AWS REL13-BP03 (test DR): https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_planning_for_recovery_dr_tested.html
- Azure Storage minimum TLS: https://learn.microsoft.com/en-us/azure/storage/common/transport-layer-security-configure-minimum-version
- Microsoft Defender for Cloud overview: https://learn.microsoft.com/en-us/azure/defender-for-cloud/defender-for-cloud-introduction
- Google Cloud MFA requirement: https://docs.cloud.google.com/docs/authentication/mfa-requirement
- Google Cloud public access prevention: https://docs.cloud.google.com/storage/docs/public-access-prevention
- OCI Security Zone policies: https://docs.oracle.com/en-us/iaas/security-zone/using/security-zone-policies.htm
