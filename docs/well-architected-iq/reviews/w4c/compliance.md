# W4c compliance and language review: Well-Architected IQ report

Reviewer: sovereignty-compliance-lead (agent). Advisory only: the product owner decides, and counsel reviews the notice text. Checked 23 Dec 2026 against the repo as it stands and the pack in this folder.

## Must fix before issue

**M1. The hand-off to Sovereign IQ points GCC clients to a tool that does not cover their markets.** The verdict notice (`engine-rules.json` `notices.verdict`) says "For regulatory exposure and data sovereignty, use Sovereign IQ". Sovereign IQ's regime registry (`sovereign-iq/registry/regimes.json`, 42 regimes) covers au, cn, de, eu, fr, hk, in, jp, kr, nz, sg, uk, us, us_ca and us_ny. It has nothing for Saudi Arabia, the UAE, Qatar or any other MEA country. WS4 (a GCC bank) is sent there anyway.
*Fix:* add a sentence that is shown when sa, ae, qa or mea-other is recorded: "Sovereign IQ does not yet cover Saudi Arabia, the United Arab Emirates, Qatar or other Middle East and Africa jurisdictions. For these markets, take local legal advice." Change the general notice to: "For regulatory exposure and data sovereignty in the jurisdictions it covers, see Sovereign IQ."

**M2. The not-covered statement implies that Saudi Arabia, the UAE and Qatar are covered.** The text "Jurisdictions not covered by this module: Oman, Bahrain, Kuwait. Jurisdictions not listed in the set-up were not considered." (`report.ts:184`) reads as if every other market is assessed. Before W5, no jurisdiction is assessed.
*Fix (exact wording):* "Regulatory and industry requirements are not assessed for any jurisdiction or industry in this version. Saudi Arabia, the United Arab Emirates and Qatar can be recorded, but no requirement for them is applied yet. Oman, Bahrain and Kuwait are not covered by this module." Then update the required notice in `checkWellArchitectedIqReport` to match.

**M3. The executive brief has no coverage statement.** The brief layout leaves out `compliance` (`report.ts:423`). The check asks for "Jurisdictions not covered…" only in workshop mode (`accelerators.ts`, `requiredNotices`). As a result, the WS4 client brief (BFSI, Saudi Arabia, UAE) has no GCC statement and no "public cloud only" scope. The overlays notice appears only as fine print under Methodology on page 4.
*Fix:* add a short "Coverage" callout to the brief summary, with the overlays recorded, the M2 text and the M1 sentence. Require it whenever `coverage.overlaysNotApplied` is not empty, in both modes.

**M4. The Sovereign IQ route does not fire for the regulated GCC client, but does fire for clients with no overlay.** The route triggers only on findings for SEC-06 or AIR-03 (`plan.ts:54,106`). The WS4 SOW says "Routed to other accelerators: Resilience IQ". WS2, which has no overlay, gets the Sovereign IQ route. A probe with healthcare and mea-other in executive mode also produced no route. This goes against design §6: "regulated-industry findings … and no overlay was applied".
*Fix:* also route when a regulated industry (BFSI, healthcare, public sector) or any region overlay is recorded and not applied. When M1 applies, use the M1 text as the route's purpose.

**M5. The mapping table can read as pass or fail, and it overclaims.** The column head is "Finding", set against provider item IDs. The text "the frameworks are the baseline it goes beyond" (`report.ts:174`) is an unsourced superiority claim.
*Fix:* rename the column to "Finding (LTM control)" and the framework columns to "Related items in …". Replace the paragraph with: "Each finding is shown next to the provider framework items it relates to, for reference. A finding is not a failed framework item, and an item not listed has not been assessed. The providers do not set a pass mark: AWS describes a Well-Architected review as 'a constructive conversation … not an audit mechanism'." Source: https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html (checked 23 Dec 2026).

**M6. The client backlog CSV carries control IDs and is not checked at all.** In `ws2-workshop-client-backlog.csv`, the "Control" column has IDs in all 88 rows and "Depends on" has IDs in 34. WS4 has the same issue (32 and 2 rows). The handler returns the CSV without running any report check (`handler.ts:72-76`). The CSV also has no notice ("not a compliance verdict", "LTM planning estimates", "Confidential"). That breaks the design §9 test ("no … internal IDs").
*Fix:* in the client view, drop "Control" (or replace it with a neutral row key) and give "Depends on" as names. Add a first notice line: "LTM planning estimates; not a compliance verdict; confidential." Run R4, R5 and the ID check on the CSV text before returning it.

**M7. The client-edition github.com and path check can be bypassed.** `sources()` puts U+200B after every "/" and "." in URLs (`report.ts:406`). The R5 checks `/github\.com/` and the `packages/…` pattern therefore never match. A probe client edition (OCI, workshop) printed `https://github.com/oci-landing-zones/terraform-oci-core-landingzone` (CLM-WAF-031) and passed.
*Fix:* remove U+200B before running the R5 client checks. Then either move CLM-WAF-031 to a docs.oracle.com page, or allow-list that one public Oracle repository on purpose (see O4).

**M8. WS5 leaks a withheld score.** With every score withheld, the client edition still says "FinOps IQ: The cost pillar is below level 2" (`ws5-unknown-client.txt:1929`).
*Fix:* when `overall.sufficient` is false, either show the route without its reason or use: "FinOps IQ: a full FinOps assessment would establish the cost position." Add a check that no route reason mentions a level when scores are withheld.

## Should fix

- **S1. Banned list gaps.** Bare "compliant", "non-compliant" and "meets the requirements of" are not in `banned-phrases.json`, which has only "compliant with". Add them as Well-Architected IQ `clientForbidden` patterns, or as shared patterns after a sweep of the other accelerators. Apply them to both editions and the SOW. The current WAIQ data passes; the only hits are provider proper names ("Foundational Security Best Practices", Google's "Ensure operational readiness…").
- **S2. Collector wording overclaims while checks are unverified (E8).** The client edition says "Where a step names the collector, re-running it shows the fix". Its methodology says no check is evidence until verified. Use: "Where a step names the LTM read-only collector, re-running it gives an indication; it counts as evidence once that check is verified."
- **S3. The brief cites a register it does not contain.** The brief methodology says the heuristics are "listed in the assumption register", which is not in the brief. Use "…in the assumption register of the full report (available on request)". Also fix "the executive set of control" to "controls".
- **S4. Works well: "Security incidents follow tested playbooks, including regulator notice"** (WS2). Read by a bank, this sounds like assurance on notification deadlines. Add: "(notification deadlines are not assessed here)".
- **S5. Raw slug in the client mapping table:** "ai/responsible-ai: Responsible AI in Azure workloads". Show it as "AI workloads: Responsible AI".
- **S6. Provider framework editions are not in Sources.** The mapping table cites four frameworks, but the Sources appendix does not list them with their read-on dates (`mappings.json` `frameworks`). Add them.
- **S7. Claims expiring soon.** CLM-FIN-065 and CLM-FIN-060 are due on 12 Jan 2027, and CLM-FIN-211 on 20 Jan 2027. After those dates, R4 will block every report that cites them. CLM-FIN-060 (aws.amazon.com FAQ) and CLM-FIN-211 (oracle.com product page) are marketing pages, not documentation. Re-source them to docs hosts, and add a CI warning 30 days before a review falls due.
- **S8. Personal repository URL.** CLM-WAF-014, 015 and 016 cite a personal GitHub repository. Consultant editions and SOW drafts print it. Use an LTM-controlled reference or "LTM method note, version x".
- **S9. Internal plan IDs in the SOW draft** ("REL-04@aws+azure"). SOW drafts get adapted for clients, so use finding names.
- **S10. No data-handling notice.** Cost IQ carries the Mumbai/India transfer notice (`cost-iq/notices.ts`). Well-Architected IQ sends the assessment and client name to ap-south-1 (FRAMEWORK S6) and says nothing. Add the same notice.
- **S11. Pack gaps.** No scenario in the pack has cloud data, so H9 could not be checked from output, only from code. The WS5 client backlog is missing. Add both to the W4c pack.

## Owner or counsel decisions

- **O1. Section title "Compliance view".** It sits awkwardly next to "not a compliance verdict". *Default:* rename it "Framework mapping and coverage". W-D6 is still met in substance.
- **O2. Issuing before counsel review** (`notices.counselReview: "pending"`). *Default:* no client edition goes to an external client until counsel signs off. Add a check that fails the client edition while the status is pending, with an override flag for internal pilots.
- **O3. Should the text say GCC overlays are "planned"?** *Default:* no. Say "not applied yet" and make no forward commitment (as in M2).
- **O4. Public provider repositories in client sources.** *Default:* allow-list named provider-owned GitHub organisations explicitly, and keep everything else on github.com banned.
- **O5. Control IDs as a client tracking key in the CSV.** *Default:* none. If the client wants a Jira key, use a neutral row number.

## Verified OK

- The verdict notice ("not a compliance verdict, a certification or legal advice") appears in the summary, compliance, methodology and page status of every edition. The overlays notice lists BFSI, Saudi Arabia and UAE for WS4.
- No "guarantee", "ensure", "certified", "100%" security claim or "compliant with" in any edition or SOW. "Immutable" always names its mechanism ("locked immutable vault"; claim titles name vault lock).
- PDF client editions contain no control, collector-rule or decision IDs, no indicative scope, no rationale and no file paths (pack grep). WS5 withholds every pillar, headline and AI score ("Withheld" or "Insufficient information").
- Client Sources show LTM notes as "LTM method note (available on request)". No CLM-WAF claim is past review: provider claims are due 22 Mar 2027 and heuristics June 2027.
- SOW drafts: "Consultant edition only. Draft for discussion, subject to contract: not an offer or a quotation." The check requires "subject to contract". Effort and dates are labelled "LTM planning estimates" in the priority list, the roadmap and the assumption register.
- Spot-check of 8 provider claims, all fetched 23 Dec 2026, all supported:
  - CLM-WAF-052 (AWS Backup Vault Lock compliance mode: root and AWS cannot delete): https://docs.aws.amazon.com/aws-backup/latest/devguide/vault-lock.html
  - CLM-WAF-053 (Azure immutable vault; locking is irreversible; page updated 17 Dec 2026): https://learn.microsoft.com/en-us/azure/backup/backup-azure-immutable-vault-concept
  - CLM-WAF-054 (Google backup vault: "isolated, immutable, and indelible", enforced minimum retention): https://docs.cloud.google.com/backup-disaster-recovery/docs/concepts/backup-vault
  - CLM-WAF-055 (OCI locked retention rules cannot be removed or shortened): https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/usingretentionrules.htm
  - CLM-WAF-057 (Azure Site Recovery test failover "without any data loss or downtime"): https://learn.microsoft.com/en-us/azure/site-recovery/site-recovery-test-failover-to-azure. The page also warns that testing into the production network causes downtime; the report text does not repeat the absolute.
  - CLM-WAF-062 (Dpsv6 on Cobalt 100): https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/general-purpose/dpsv6-series
  - CLM-WAF-065 (AWS Sustainability: emissions by scope, Region and service): https://docs.aws.amazon.com/sustainability/latest/userguide/what-is-sustainability.html
  - CLM-WAF-090 (OCI Generative AI guardrails for content moderation, prompt injection and PII): https://docs.oracle.com/en-us/iaas/Content/generative-ai/guardrails.htm
- Not re-checked: the AWS "FND n" item IDs in `mappings.json`. They are marked verified, but the framework welcome page does not show them, so W4d should confirm them.
