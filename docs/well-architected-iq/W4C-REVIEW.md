# Well-Architected IQ W4c: practice review and CIO challenge test of the report

**Date:** 23 Dec 2026. **Reviewed:** the W4b report, backlog and SOW draft (commit 4c6ea85). The review pack held both editions of four reference scenarios:
- WS2: workshop, AWS and Azure, 88 findings;
- WS4: executive brief for a GCC bank;
- WS10: workshop, one cloud;
- WS5: every answer Unknown.

**Reviewers:** three AI practice-lead agents. They advise; the product owner decides.
- **Cloud and modernization:** the plan, technical execution, offerings and the SOW draft. Its 15 playbook spot-checks were made against provider documentation on 23 Dec 2026.
- **Strategy:** the CIO challenge test of the client editions.
- **Sovereignty and compliance:** the compliance view, the notices, client-edition leakage, sources and language. Its 8 claim spot-checks were made against provider pages.

Their full reports are in `reviews/w4c/`.

**Status:** decisions J1–J13 accepted by the owner with the recommended defaults ("Accept all defaults", 23 Dec 2026). W4c-1 to W4c-3 built the same day (section 5). The client edition stays closed by the J8 and J9 gates until counsel approves the notices, the owner releases the delivery library and W4d writes the remaining playbook entries.

## 1. Verdict

**Neither practice lead endorses issuing the reports, and the CIO test fails.**
- **Consultant edition:** usable internally as a working document.
- **Client edition:** must not reach a client until the must-fix items below are built and the release gates (J9) are met.

**What is sound:**
- No money appears anywhere, and the report says so.
- Planning estimates are labelled throughout.
- "Not a compliance verdict" and "subject to contract" are present in every edition.
- No banned phrase appears, and "immutable" always names its mechanism.
- The executive brief's "Indicative view" box is the strongest credibility device in the pack.
- WS5 withholds every score instead of printing zeros, apart from one route reason (C6).
- The CIO decisions are real decisions.
- Every action has an owner role, a milestone, a KPI and its dependencies.
- 11 of 15 playbook entries and all 8 provider claims checked are correct and current.
- The client "How LTM can help" carries no scope, and says the work can be done by the client's own teams or another firm.

**What is not sound:**
- **The plan breaks its own rules.** Critical findings start in month 6 or 13. An action starts in month 22 but sits in the wave that ends at month 18. Quick wins sit in later waves. Unknown answers are planned as full remediation.
- **The action text is wrong.** It prints the next maturity level, not the fix, for example "Public resources found that owners know of but have not approved" for a Critical public-storage gap. Some cells start with a bare "Plus …".
- **Finding titles read as achievements** under a Critical label.
- **The coverage statement misleads GCC clients.**
  - It implies Saudi Arabia, the UAE and Qatar are covered.
  - It sends GCC clients to Sovereign IQ, which covers none of their markets.
  - The executive brief carries no coverage statement at all.
- **The client backlog CSV carries control IDs and is not checked.** The github.com check can be bypassed by the line-break hints in URLs.
- **The report does not explain its own numbers.** Security's 1.5 comes from caps that the assumption register leaves out, and the cloud spend shares are never printed.
- **The workshop report is 50 pages.** Each finding appears in four or five sections.

## 2. Findings, consolidated

### A. The plan (all three leads)

| # | Finding | Evidence | Fix |
|---|---|---|---|
| A1 | Critical findings start late, against "severity sets the wave" | REL-04 starts in month 13 (WS2, WS10) and month 6 (WS4); SEC-03 sits in Next (WS2); COST-01 sits in Next (WS5). Cause: `plan.ts` waits for the prerequisite's *upper* duration | Decision J2 |
| A2 | Starts past the 18-month horizon are filed under Later without a word | AIR-04 starts in month 22 in WS2 | Show "beyond month 18" in its own row, with an explanation. Add a report check that every start month is inside its wave or flagged |
| A3 | Unknown answers are planned like remediation | WS5: a "find out" step takes 2–4 months and waits for a landing zone | When the answer is Unknown: effort S and no dependencies; wave Now if the control caps its pillar, else Next; no quick-win label; the backlog shows the find-out step |
| A4 | Quick wins sit in Next and Later | 5 in WS2, 7 in WS5 | Decision J3 |
| A5 | Dependencies cross clouds | COST-05@aws waits for OPS-01@azure | Technical controls depend only on the same cloud; process controls (the playbook's "any" entries) may cross |
| A6 | Rows split by cloud carry no cloud name | Two "Recovery strategy …" rows in the WS2 roadmap | Decision J1 merges them; until then, name the clouds on every row |

### B. Text the client reads (CIO test and cloud lead)

| # | Finding | Fix |
|---|---|---|
| B1 | "What to improve" and the roadmap action print the next level up (`evaluate.ts` sets the next step to the anchor one level up). Some cells start with "Plus …", and for Unknown answers the question text leaks in | In the report, the action is the delivery library's written action: a new `action` field for each of the 73 records, or the milestone. Show the current state as the full anchor with its earlier levels joined, so no cell starts with "Plus". The engine's `nextStep` is unchanged, so scores and engine goldens do not move |
| B2 | Finding titles state the target, so "Critical: Audit logging … cover the whole estate" reads as praise | Add a `gap` title for each control in the delivery library ("Threat detection does not cover the whole estate"), followed by the current state and one line of business consequence |
| B3 | The brief never says what "2.0 of 4" means | Add a one-line legend of the five levels under the headline, in both modes |
| B4 | WS5 contradicts itself: "64 of 64 answered" beside "100% Unknown", and "On the client's word only" when nothing was stated | Count answered with a level separately from Unknown. Drop the client's-word line when there are no answers |
| B5 | WS5 decisions demand fixes for things nobody knows | Take the decisions from `unknownAction` and frame them as "find out" steps |
| B6 | Labels | "Not binding" becomes "Cap not reached". A dash in "Held by a cap" becomes "No capping control below target". Tied clouds show "Tied". "Quick win" gets its own column, not a suffix on the title |
| B7 | The collector is promised as proof: "re-running it shows the fix" | Use: "Where a step names the LTM read-only collector, re-running it gives an indication; it counts as evidence once that check is verified." Use "a read-only check confirms …" where no cloud data was collected |
| B8 | Clutter | Key risks: three per wave, not a 25-item paragraph. "Not a compliance verdict" once in the body plus the cover status. Engine versions off the cover (they stay in Methodology). The brief folds its Sources page into the methodology fine print, which brings it to 4 pages (H2) |

### C. Compliance, coverage and routes (compliance lead; the cloud lead agrees on C4)

| # | Finding | Fix (wording from the compliance lead) |
|---|---|---|
| C1 | Sovereign IQ covers none of the GCC markets, yet the verdict notice sends every client there | Notice: "… For regulatory exposure and data sovereignty in the jurisdictions it covers, see Sovereign IQ." When sa, ae, qa or mea-other is recorded, add: "Sovereign IQ does not yet cover Saudi Arabia, the United Arab Emirates, Qatar or other Middle East and Africa jurisdictions. For these markets, take local legal advice." |
| C2 | "Jurisdictions not covered: Oman, Bahrain, Kuwait" implies that the others are covered | "Regulatory and industry requirements are not assessed for any jurisdiction or industry in this version. Saudi Arabia, the United Arab Emirates and Qatar can be recorded, but no requirement for them is applied yet. Oman, Bahrain and Kuwait are not covered by this module." |
| C3 | The executive brief has no coverage statement | A "Coverage" callout on page 1 of the brief, holding the recorded overlays, C2 and, where it applies, C1. A report check requires it in both modes whenever an overlay is recorded and not applied |
| C4 | The Sovereign IQ route fires for the wrong clients: on SEC-06 or AIR-03 findings only, so not for the GCC bank (WS4), but for WS2, which recorded no overlay | Route when a regulated industry (BFSI, healthcare, public sector) or any region overlay is recorded and not applied, as design section 6 says. When C1 applies, the route text is the C1 sentence |
| C5 | The mapping table can read as pass or fail, and "the baseline it goes beyond" is an unsourced claim | Columns: "Finding (LTM control)" and "Related items in …". Text: "Each finding is shown next to the provider framework items it relates to, for reference. A finding is not a failed framework item, and an item not listed has not been assessed. The providers do not set a pass mark: AWS describes a Well-Architected review as 'a constructive conversation … not an audit mechanism'." Source: AWS framework welcome page, checked 23 Dec 2026 |
| C6 | WS5 leaks a withheld score: "The cost pillar is below level 2" | When scores are withheld, the route reads "a full FinOps assessment would establish the cost position". A check fails any route reason that names a level while scores are withheld |
| C7 | The mapping table repeats 16 controls and prints URL slugs as labels | One row per control. Labels use page titles. The four provider frameworks, with their read-on dates, go in Sources |

### D. Client outputs and checks (compliance lead; the CIO test agrees on D1)

| # | Finding | Fix |
|---|---|---|
| D1 | The client backlog CSV has control IDs (all 88 WS2 rows) and IDs in "Depends on". It is returned without any check and carries no notice | Decision J4 for the reference. Add a first line: "LTM planning estimates; not a compliance verdict; confidential." Run the language, claims and ID checks on the CSV before returning it |
| D2 | The github.com and file-path check is bypassed: the line-break hints in URLs stop it matching, and an OCI client edition printed a github.com URL and passed | Strip the hints before the client checks. Decision J13 covers provider-owned repositories |
| D3 | The SOW cites a personal GitHub repository (CLM-WAF-014/015/016) and prints plan IDs ("REL-04@aws+azure") | Cite "LTM method note (available on request)" everywhere a method claim is shown. Use finding names in the SOW |
| D4 | Delivery library 1.0.0 is printed as released while it is still under this review | Decision J9 |

### E. Explaining the numbers (all three leads)

| # | Finding | Fix |
|---|---|---|
| E1 | Security "at most 1.5" cannot be traced. The assumption register lists caps of 2 and 2.5 only; the stacked cap, the strict DR cap and the weakest-cloud rule are missing | Add all three to the assumption register, with one sentence under the cap table |
| E2 | Spend shares are never printed; the per-cloud split (AWS 2.8, Azure 0.8) is missing from the summary | Print the shares in posture and the assumption register. Add one summary line for multi-cloud estates |
| E3 | Appendix A is eight pages of numbers with no item named | State each rule once, with one worked example per pillar (cloud scores, shares, cap). Months stay in the roadmap rows. Every traced value is still listed, but grouped by finding |
| E4 | "All pillars 2.0" (WS4) is stated, not explained | When every rated pillar ties, add a line saying why (for example, every answer at one level) and flag it for confirmation in a workshop |
| E5 | 39 starts in month 4 | Decision J6 |

### F. Technical execution (cloud lead, checked against provider documentation)

| # | Entry | Fix |
|---|---|---|
| F1 | AWS OPS-01 claims tag policies "enforce" the owner tag; AWS documents that untagged resources are not evaluated | Use tag policies with `report_required_tag_for`, IaC enforcement and an SCP on `aws:RequestTag` for create calls; Config required-tags stays the detective control |
| F2 | AWS SEC-12 | Use the Organizations S3 policy (organisation Block Public Access) and the EC2 declarative policy `snapshot_block_public_access: block_all_sharing`. `block_new_sharing` leaves existing public snapshots public |
| F3 | Azure SEC-09 covers the activity log only | Add Entra ID sign-in and audit logs, and the Defender for Cloud threat-protection plans |
| F4 | GCP SEC-02 has no MFA step | Add 2-Step Verification enforcement, or MFA at the identity provider for federated users |
| F5 | AWS SEC-02 and Azure SEC-07 verification | Confirm phishing-resistant MFA at the identity provider. Check `MinimumTlsVersion` is set, because it is null on accounts created through the API |
| F6 | 35 findings in WS2 say "to be confirmed in discovery", 3 of them Critical | W4d. Decision J8 |

### G. Offerings and SOW (cloud lead; the CIO test agrees on G3)

| # | Finding | Fix |
|---|---|---|
| G1 | With every answer Unknown, WS5's SOW proposes all eight offerings, including a landing zone build and managed operations | Unknown findings map to a discovery item (evidence collection plus the read-only collector), which leads the SOW. An implementation offering whose findings are all Unknown is left out |
| G2 | SOW scopes contradict the plan: landing zone 8–16 weeks against L (4–9 months); a 3–6-week advisory review shown as closing REL-11, REL-03 and REL-02 | Phrase scopes as phases ("phase 1 covers …"). Add a resilience implementation offering for REL-02, REL-03, REL-11 and REL-12 |
| G3 | RACI and support-plan findings map to a managed run service. "Your teams, LTM and the providers" presumes LTM. DR work is not delivered by Resilience Engineering | Map OPS-02, OPS-06 and OPS-09 to an operations-readiness advisory item. Change "LTM" to "suppliers". Use the practice names from the framework, with resilience work under Resilience Engineering |
| G4 | The COST-01 milestone reads "between 85% and 90%" | "At least 85%", to match the verification |

### H. Should fix (smaller items)

- **H1.** Add bare "compliant", "non-compliant" and "meets the requirements of" to the Well-Architected IQ forbidden patterns, in both editions and the SOW. The current text passes; the only hits are provider proper names, which are allowed.
- **H2.** "Security incidents follow tested playbooks, including regulator notice" gains "(notification deadlines are not assessed here)".
- **H3.** The brief says the heuristics are "listed in the assumption register", which the brief does not contain. Change it to "… in the full report (available on request)", and fix "the executive set of control".
- **H4.** Add the data-handling notice Cost IQ carries: the assessment and client name are processed in the India (Mumbai) region.
- **H5.** Three reused FinOps claims fall due on 12 and 20 Jan 2027, and two of them cite marketing pages. Re-source them to documentation pages before then, and add a warning 30 days before any claim falls due.
- **H6.** The heat map's yellow and orange are hard to tell apart, and the map breaks across pages. Use a clearer tone ramp, keep it on one page, and add a combined column. In the brief, replace a map of identical cells with a one-line table.
- **H7.** Show "After: …" in the priority list, so a delayed Critical carries its reason.
- **H8.** The review pack lacked a scenario with cloud data, and the WS5 client backlog. Add both to the report tests, so the cloud-data rule (H9) is tested from output.

## 3. Decisions for the owner

| # | Decision | Recommended default (a) | Alternative |
|---|---|---|---|
| J1 | **Workshop report shape** | **A body of about 15–20 pages:** summary, posture, Critical and High findings, a roadmap that merges the priority list (one line per action, quarters, a bar), How LTM can help, and methodology. Findings split by cloud are merged into one row per control, with a level for each cloud (WS2 goes from 88 to 63 rows). The appendices hold all findings, framework alignment, technical execution, the trace, assumptions and sources. The backlog stays one row per finding per cloud | (b) keep the full report as built; (c) a report plus a separate technical annex |
| J2 | **A Critical finding waiting on a prerequisite** | **Start it in Now with an interim action** ("run a baseline DR test of the recovery you have"). Its prerequisite is pulled into Now. REL-04 depends on REL-01 only. Dependency timing uses the prerequisite's *lower* duration. The roadmap says "Severity sets the earliest wave; a prerequisite can delay the full fix" | (b) keep strict order and explain the delay in the report |
| J3 | **Quick wins** | **A quick win with no open dependency starts in Now; otherwise it loses the label** | (b) severity alone sets the wave |
| J4 | **References in client outputs** | **A neutral finding reference (F-01, F-02 …) in both the PDF and the CSV**, so the two cross-reference. No control IDs in either. "Depends on" uses the references. This meets both the CIO lead (cross-referencing) and the compliance lead (no internal IDs) | (b) remove references from both; (c) control IDs in the CSV only |
| J5 | **Name of section 4** | **"Framework alignment and coverage"** until W5 adds regulatory requirements | (b) keep "Compliance view" |
| J6 | **Capacity** | **Show start quarters, not months**, with the note "Start dates assume parallel teams; discovery sets capacity and may phase the Next wave over two quarters". Add a consultant warning when one owner role has more than three actions starting in the same quarter. No levelling and no new scoring | (b) build capacity levelling into the plan |
| J7 | **Assessments that are mostly Unknown** | **A discovery-plan layout.** When information is insufficient, the report becomes the find-out tasks (sized in weeks), the open questions and the offer of a read-only check, instead of an 18-month roadmap | (b) the full layout as built |
| J8 | **Workshop client reports before W4d** | **Refuse the client edition of a workshop report while any Critical or High finding lacks technical execution**, with the reason shown on the page. The consultant edition is unaffected. W4d (playbook for the remaining 45 controls) lifts the gate | (b) issue with "to be confirmed in discovery" |
| J9 | **Release gates for client editions** | **Refuse every client edition until counsel has approved the notice text (`counselReview`) and the owner has released delivery library 1.0.0**, with an internal-pilot override the consultant must tick, which marks the PDF "Internal pilot – not for issue" | (b) no gate; rely on process |
| J10 | **Platforms beyond the four hyperscalers** | **Keep "public cloud only"**, and route on-premises, private and sovereign-cloud estates to Cloud IQ and Sovereign IQ | (b) add those platforms in W4d |
| J11 | **Third-party options in the playbook** | **Add one open-source or third-party option where relevant (SIEM, CSPM, backup, IaC), with no partner claims, in W4d.** Design section 7 promises them | (b) native options only |
| J12 | **Modernisation pull-through** | **A route to Modernization IQ** for SUS-04 (Arm), PERF-02 (managed services) and SEC-04 (legacy applications). No new offering claims | (b) a new application-modernisation offering; (c) leave as is |
| J13 | **Public provider repositories in client sources** | **Allow-list named provider-owned GitHub organisations** (for example oci-landing-zones); every other github.com address stays banned | (b) re-source to documentation pages only |

## 4. If the defaults are accepted: build order

1. **W4c-1: plan and text** (A1–A6, B1–B8, E1–E5, J1–J3, J6, J7). This needs the delivery library to gain `action` and `gap` text for the 73 controls. Those are drafted from the catalogue anchors and the milestones, and reviewed by the cloud lead before release.
2. **W4c-2: coverage, routes and outputs** (C1–C7, D1–D4, G1–G4, H1–H8, J4, J5, J8, J9, J12, J13). The notice changes go to counsel with the rest of the notice text.
3. **W4c-3: playbook fixes** (F1–F5), then a re-run of the review pack and a short re-check by the three leads.
4. **W4d:** playbook entries for the remaining 45 controls, with third-party options (J11). This lifts the J8 gate.

The engine's scores are not affected. The engine golden files do not change. The report golden file changes and is re-approved, with the differences explained.

## 5. As built (W4c-1 to W4c-3, 23 Dec 2026)

**Plan** (`plan.ts`; findings A1–A6, J2, J3, J6).
- A critical finding with a confirmed gap always starts in Now. Where its full fix waits on a prerequisite, it starts with the library's new `interimAction`, and the full fix follows once the prerequisite reaches its milestone. The prerequisite is pulled into Now.
- Dependency timing uses the prerequisite's lower duration. A dependency counts only when the two findings share a cloud (A5). This is simpler than the review's rule, which let process controls cross clouds.
- A quick win (critical or high, effort S, a confirmed gap, nothing to wait for) starts in Now.
- Unknown answers become find-out work: effort S, about a month, no dependencies, Now on a capping control and Next otherwise. They are never quick wins, and they map to the new Evidence and discovery offering (A3, G1).
- Starts are shown as quarters, and anything past month 18 is flagged (A2; no scenario now starts past month 12).
- Capacity warnings go to the consultant checks when an owner role has more than three starts in one quarter. WS2 has ten such warnings, most in quarter 2.
- Every control gets one neutral reference, F-01 and so on, in priority order (J4).
- Routes: FinOps IQ, Resilience IQ, Sovereign IQ and Modernization IQ (C4, J12). Sovereign IQ fires when a regulated industry or any region overlay is recorded. No route reason names a level (C6).
- Effect on the reference scenarios:
  - REL-04 starts in quarter 1 in WS2, WS4 and WS10 (it started in months 13, 6 and 13).
  - WS2 has 16 actions in Now, 54 in Next and 18 in Later.

**Delivery library 1.1.0** (`catalogue/delivery.json`, still a draft; B1, B2, G2–G4).
- Every record gains a `gap` title and an `action`, and records with a prerequisite gain an `interimAction`.
- REL-04 depends on REL-01 only.
- COST-01's milestone reads "At least 85%".
- OPS-02, OPS-06 and OPS-09 map to a new Operating model and readiness offering. REL-02, REL-03, REL-11 and REL-12 map to a new Recovery capability build.
- Offerings also gain Evidence and discovery, and the Modernization IQ route.
- Longer scopes are written as phases.
- The managed-operations outline says "suppliers", not "LTM".

**Report** (`report.ts`; J1, J5, J7, B1–B8, C1–C7, D2, D3, E1–E4, H1–H7).
- The workshop body holds:
  - the summary;
  - posture;
  - "What works well, what does not, and what to do", one row per control with the level on each cloud;
  - "Framework alignment and coverage";
  - the priority list (reference, gap title, "After:", start quarter and a Quick win column);
  - the roadmap: full rows for critical and high actions, medium and low actions listed by reference, three key risks per wave, and a "Beyond month 18" row when needed;
  - How LTM can help;
  - methodology.
- The appendices hold:
  - all findings;
  - framework alignment (one row per control, page titles, the C5 wording, the provider frameworks listed in Sources);
  - technical execution;
  - the calculation (the rules once, a worked example per pillar, every value grouped by finding);
  - the assumption register (adds the strict recovery cap, stacked caps, the weakest-cloud rule and spend shares);
  - sources.
- Page counts: WS2's body went from 28 pages to 20, WS10's is 12, and the executive brief is 4 pages (H2).
- When information is insufficient, the roadmap becomes a discovery plan: find-out tasks, open questions and the offer of a read-only check (J7).
- The "today" text joins "Plus …" anchors to the levels below them.
- The decisions come from the library.
- A five-level legend sits under the headline.
- Answers given with a level are counted apart from Unknowns.
- Cap labels read "Cap not reached", "No capping control below target" and "Tied".
- Ties are explained.
- Spend shares and the per-cloud line are printed.
- One box on page 1 carries the coverage statement and the verdict (C3).
- The heat map uses three tones and has a combined column. In the brief, a map of identical cells becomes a one-line table (H6).
- The cover carries the edition, not engine versions.
- The brief folds its sources into the methodology.
- LTM method claims are shown as "LTM method note (available on request)" in both editions (D3).
- The SEC-10 works-well line notes that notification deadlines are not assessed (H2).
- The methodology carries the data-handling notice for the Mumbai region (H4).

**Notices** (`engine-rules.json` 0.4.0; engine 0.5.0; C1, C2).
- The verdict notice points to Sovereign IQ only "in the jurisdictions it covers".
- New notices:
  - `coverage` (C2);
  - `gcc-not-covered`, shown when Saudi Arabia, the United Arab Emirates, Qatar or other MEA markets are recorded (C1);
  - `dataHandling`.
- `counselReview` stays "pending": all the notice text goes to counsel.
- The engine golden file changes only in notice text. No score, level or finding moved.

**Checks and outputs** (`report-checks`; D1, D2, H1, J8, J9, J13).
- The report check now requires:
  - the new sections;
  - the coverage and GCC notices where they apply;
  - "Beyond month 18" where it applies;
  - the internal-pilot marking on a client edition issued before release.
- It reconciles the plan rules: critical findings and quick wins start in Now, prerequisites share a cloud and reach their milestone first, references are consistent, and no route reason names a level.
- New forbidden patterns: bare "compliant", "non-compliant", "meets the requirements of", and plan IDs.
- The checks strip URL line-break hints before matching (D2). github.com stays banned except the provider-owned `oci-landing-zones` organisation (J13).
- The backlog CSV starts with "LTM planning estimates; not a compliance verdict; confidential." It uses references, and the client file has no control IDs. The endpoint runs the report checks on it before returning it (D1).
- The SOW names findings, never plan IDs.
- The endpoint returns 409 `not_released` for any client edition while counsel has not approved the notices or the library is a draft, and for a workshop report while a critical or high finding lacks technical execution (J8, J9). It lists the reasons.
- The page has an "Internal pilot" tick box. With it ticked, the client edition and backlog are produced, and the cover, footer and status read "Internal pilot – not for issue".

**Playbook** (F1–F5; seven new claims, CLM-WAF-091 to 097, each read on the provider's page on 23 Dec 2026).
- AWS OPS-01: tag policy with `report_required_tag_for`, IaC enforcement, an SCP on `aws:RequestTag`, and Config as the detective control.
- AWS SEC-12: an Organizations S3 policy, and an EC2 declarative policy with `block_all_sharing`.
- Azure SEC-09: adds Entra ID sign-in and audit logs, and the Defender for Cloud plans.
- GCP SEC-02: adds 2-step verification, or MFA at the identity provider.
- AWS SEC-02: the check confirms phishing-resistant MFA at the identity provider.
- Azure SEC-07: the check confirms the minimum TLS version is set explicitly.

**Tests.** The report tests (91) cover each new rule:
- both backlog files and the SOW for every scenario;
- a cloud-data scenario (WS10's answers with the recorded AWS bundle);
- the WS5 client backlog (H8);
- the gates and the pilot marking;
- the github.com check with hidden line-break hints;
- the verdict words.

The report golden file was re-approved after review. Its differences: the new section list, references, quarters, first steps, capacity warnings and execution gaps, and the plan changes above.

**Still open**
- **J1, partly built.** The priority list stays a separate section; it is not merged into the roadmap with a bar.
- **H5.** Re-source CLM-FIN-060, 065 and 211 before 12 and 20 Jan 2027, and add a 30-day warning.
- **Counsel review** of all notice text (C1, C2, H4, the pilot marking).
- **Owner release** of the delivery library, after the cloud lead reviews the 73 `gap`, `action` and `interimAction` texts.
- **W4d.** Playbook entries for the remaining 45 controls, with third-party options (J11), which lifts the J8 gate. For example, WS2 has 11 critical or high controls without technical execution.
- **Re-check** by the three leads on the new review pack.
