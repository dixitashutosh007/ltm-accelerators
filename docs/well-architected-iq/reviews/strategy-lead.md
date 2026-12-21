# Well-Architected IQ W1: practice-lead review of AI readiness (AIR) and AI in operations (AUTO-07, AUTO-08)

**Reviewer:** `strategy-lead` (AI practice-lead agent; advises, does not sign off)  **Date:** 20 Dec 2026
**Scope:** AIR-01 to AIR-09, AUTO-07, AUTO-08 in `packages/engine-core/src/accelerators/well-architected-iq/catalogue/` (catalogue 0.1.0, draft)
**Read:** PROPOSAL.md (W-D3, W-D12, W-D13), W1-CATALOGUE.md, FRAMEWORK.md, PRACTICE_LEAD_METHOD.md, the four catalogue files, `catalogue.ts`, the AI Readiness IQ `QUESTIONS` array (`Accelerators/ai-readiness-iq.html`, `ACCEL_VERSION = "0.9"`).
**Checks run:** `node scripts/check-claims.cjs` passed; `vitest run test/well-architected-iq-catalogue.test.ts` passed, 20 of 20. No banned phrase was found in the scoped controls.

## 1. Verdict

**Approve with changes.** The two-pillar split (W-D13) works: AUTO-07 and AUTO-08 cover how the estate is run, and AIR covers what the estate can host. The AIR set covers the right themes. It needs eight must-fix changes before release:

- **No applicability rule.** An estate with no AI workloads would score level 0 on all nine AIR controls and drag the overall score down.
- **Thin cloud-posture content.** Four AIR questions (AIR-01, AIR-06, AIR-07, AIR-08) reuse AI Readiness IQ's answer options almost word for word. Two of them, AIR-01 and AIR-07, are executive questions that duplicate AI Readiness IQ's strategy view and carry no cloud evidence.
- **Three coverage gaps** in the areas cloud data can show best:
  - where model inference is *processed* (cross-region and global routing);
  - agentic workloads and the permissions of their tools;
  - model sourcing and retirement.
- **Wrong or weak automated signals.** Vertex AI "safety settings" are set per request and can't be read from configuration. The Azure signal names the wrong resource. OCI has guardrails that the catalogue says are missing.
- **Unsourced claims** in three `whyItMatters` texts.

None of these changes the pillar structure. All the proposed text is below, ready to apply.

**Counts:** 8 must fix, 13 should fix, 5 consider (26 findings).

## 2. Findings

Severity: **must fix** blocks release of the AIR pillar. **Should fix** belongs in W1, or W2 at the latest. **Consider** is a recommendation the owner may decline. Exact replacement text for each finding is in section 3, under the same ID.

| ID | Control | Severity | Issue | Proposed change (full text in section 3) |
|---|---|---|---|---|
| STL-01 | AIR pillar, AUTO-08 | must fix | **No applicability rule.** A client with no AI workloads, or a workload review of a non-AI workload, scores level 0 (or Unknown, counted as risk) on every AIR control. The pillar then pulls the overall posture down for a deliberate choice, and the report shows "AI readiness 0" to a CIO who has no AI plans. AUTO-08 has the same issue (see STL-05) | Add an AI-use profile asked at set-up (None / Pilots only / In production). If None, AIR is reported as "not assessed" (not scored, and not counted as zero) and listed in the coverage statement. If Pilots only, the hosting, data and governance controls are scored and the rest are advisory. Needs an `applicability` field in `pillars.json` and the zod schema, and a W2 engine rule. See 3.STL-01 |
| STL-02 | AIR-03 | must fix | **Processing location is missing, and the options mix three dimensions.** The control asks where models run, but not where prompts are *processed*. Every provider now routes inference across regions unless the client chooses otherwise: Bedrock geographic vs global cross-Region inference; Foundry Global, Data Zone or regional deployment types; Gemini platform (Vertex AI) global vs regional or multi-region endpoints. A client using global routing on EU personal data has a residency exposure that this question can't capture. The options also mix hosting type, contract review and network path, so a client with private endpoints but unreviewed terms fits no option. Option o0 contains the word "unknown", which overlaps the Unknown answer the engine adds. "Model invocation logging" is an observability signal, not a hosting one | Replace the statement, why-it-matters text, anchors, options, help text and signals as in 3.STL-02. Move invocation logging to AIR-09 (STL-14). Note that GCP endpoint choice is made per request and can't be read from configuration |
| STL-03 | new AIR-10 | must fix | **No control for agentic AI workloads.** AUTO-08 covers agents that *run the estate*. Nothing covers agents the client builds into business applications: agent identity, tool permissions, step and spend limits, human approval, tool-call logs. AWS's Generative AI Lens has a whole question on it ("Excessive agency", GENSEC05), and all four providers now ship agent runtimes. This is where a cloud-posture review adds the most over a strategy questionnaire | Add control AIR-10, question AIR-10-Q1 and its mapping, as in 3.STL-03. Weight 2, scope both, workshop |
| STL-04 | AIR-06 | must fix | **Two signals are wrong and one is missing.** (a) GCP "Vertex AI safety settings" are passed per request (`safetySettings` in the API call) or chosen in the console. The collector can't read them. Model Armor templates and floor settings *are* readable. (b) Azure "AI Content Safety configuration" points at a separate resource. Guardrails for Foundry models are the content filter policies (including Prompt Shields) attached to each model deployment. (c) OCI Generative AI does have guardrails (content moderation, prompt-injection and PII detection) that can be set on dedicated endpoints, so W1-CATALOGUE.md section 7 ("OCI has none for AIR-06") is wrong. (d) The options mix technical and paper controls: "Basic filters only" (level 1) vs "Documented policy" (level 2) leaves no place for a client with a policy and no filters. (e) The AWS signal shows that guardrails exist, not that they are enforced. The `bedrock:GuardrailIdentifier` IAM condition key shows enforcement | Replace the options, anchors and signals as in 3.STL-04. Correct W1-CATALOGUE.md section 7 |
| STL-05 | AUTO-08 | must fix | **A deliberate decision not to use AI is scored as level 2.** (a) The help text tells the consultant to pick "Read-only or suggestions only" (level 2) when AI isn't used in operations by decision, which ranks a governed choice below levels 3 and 4. (b) o0 "or use unknown" overlaps the Unknown answer the engine adds. (c) o1 "Policy written, not enforced" and o2 "Read-only…" overlap: a client with read-only use and no policy fits both. (d) The anchors don't mention the agent's *own identity*: agents running under an engineer's admin credentials are the common failure. (e) "at machine speed" reads as hype. (f) Weight 1 is low for the only control on agents with write access to production | Replace the options, anchors, help text and why-it-matters text. Add "Not used, by an enforced decision" as not applicable (STL-01). Raise the weight to 2. Add AWS and Azure signals for the ops agents they now provide. See 3.STL-05 |
| STL-06 | AIR-05, AIR-07, AIR-08 | must fix | **Unsourced factual claims** (FRAMEWORK.md trusted-sources policy: "A claim without a source is removed, or labelled"): AIR-08 "AI costs can grow faster than any other cloud cost line"; AIR-05 "Accelerator capacity is scarce"; AIR-07 "Regulators and customers increasingly expect evidence of AI governance" (a regulatory trend claim with no source, which W5 must not inherit) | Replace with the consequence statements in 3.STL-06. They make no market or regulatory claim |
| STL-07 | AIR-07 | must fix | **Duplicates AI Readiness IQ A3.2 and has no cloud evidence.** Options o0, o1 and o4 copy A3.2's options ("No", "Under discussion", "Board-level oversight with reporting"). As an executive question, it adds nothing that AI Readiness IQ doesn't already ask. The options also skip "documented and applied to some use cases", so they don't cover every case. The cloud-posture angle is missing: whether the declared AI inventory matches the AI services actually running in the estate. That check is this module's edge (PROPOSAL section 3, point 2, "contradiction is itself a finding") | Reword the statement and options. Add discovery signals for each cloud that cross-check the declared inventory. Services found but not declared become a finding. See 3.STL-07 |
| STL-08 | AIR-01, AIR-02 (executive set) | must fix | **AIR-01 copies AI Readiness IQ A1.1 and assumes one architecture.** Options o0 to o2 are A1.1's options with punctuation changes ("Siloed / no data platform", "Data lake with ad-hoc governance", "Governed lake / lakehouse"). As an executive question, it duplicates AI Readiness IQ's lead question (against W-D3 and FRAMEWORK area 1). The options also tie maturity to an architecture (lake, lakehouse), so a well-governed warehouse or data mesh fits none of them | Make AIR-01 technology-neutral and workshop-only. Move the executive slot to AIR-02 (does AI access to data follow its classification?), turned into an objective question. That is a data-exposure question a CIO owns, and the cloud can partly show it. See 3.STL-08. The executive count stays 22 |
| STL-09 | AIR-02 | should fix | **Doesn't cover retrieval indexes and vector stores.** The statement mentions "retrieval" but the anchors don't. Vector stores and RAG indexes copy source data, often without the source's permissions ("security trimming" in Azure's grounding-data guidance; GENSEC01-BP03 in the AWS lens). Scope is estate-only, so a workload review of a RAG application skips it | Covered by the 3.STL-08 rewrite. Scope becomes `both`. Add candidate signals for the vector store behind each knowledge base, index or RAG corpus |
| STL-10 | new AIR-11 | should fix | **No control for model sourcing, provenance or retirement.** (a) Allow-lists of approved models can now be enforced (Azure Policy built-in model-deployment policies; GCP `vertexai.allowedModels`; Bedrock IAM on model ARNs). (b) Open-weight and imported models are artefacts with a supply chain (Google's AI and ML security guidance: "Follow SLSA guidelines for AI artifacts"). (c) Providers retire models on published schedules: Azure gives 60 days' notice for GA models and 15 for preview; Bedrock models move Active → Legacy → End-of-Life. An unplanned retirement is an outage. SEC-11 covers software, not model, supply chain | Add control AIR-11, question AIR-11-Q1 and its mapping, as in 3.STL-10. Weight 1, scope both, workshop |
| STL-11 | AIR-04 | should fix | **Evaluation data sets aren't named.** "Evaluated before release" can be met with a few manual prompts. The AWS Generative AI Lens makes a ground-truth data set a best practice (GENPERF01-BP01) | Reword the statement, level 3 anchor and question text as in 3.STL-11 |
| STL-12 | AIR-05 | should fix | **Covers GPUs only.** Most clients consume models as managed APIs, where the binding limit is model throughput quota (tokens or requests per minute) and provisioned throughput, not GPU quota (GENREL01 "Manage throughput quotas"; Bedrock, Foundry and Gemini platform quotas). The level 4 anchor "multi-provider" sets a vendor choice as the top of the scale. Scope is estate-only | Reword the statement and anchors, add throughput-quota signals and set scope to `both`, as in 3.STL-12 |
| STL-13 | AIR-08 | should fix | **Overlaps COST-01 and COST-07.** AIR-08 levels 2 and 3 (tagged, allocated, unit costs) re-ask COST-01 (allocation) and COST-07 (unit costs) for one cost line, so one gap is penalised twice. AI-specific levers (model choice, prompt length, caching, batch processing, provisioned vs on-demand) are only in level 4. o4 lacks "Plus", so it reads as an alternative to o3, not a superset. No signals, although allocation can be read (Bedrock application inference profiles exist to track usage and cost per application) | Refocus on the AI levers, state the relationship to COST-01 and COST-07, add signals and set scope to `both`. W2 must not count one gap twice (cap AIR-08 at the COST-01 level when the gap is allocation). See 3.STL-13 |
| STL-14 | AIR-09 | should fix | **No AI incident handling, and no signals.** SEC-10 and OPS-04 cover incidents in general, but not AI-specific ones (harmful output, leakage through a model, a switch-off or rollback path for an AI feature). Google's AI and ML security guidance has a section "Implement alerting and incident response procedures". Logging configuration is readable (Bedrock invocation logging; diagnostic settings on Foundry accounts) | Extend the title, statement and anchors, and add signals (including the logging signal moved from AIR-03), as in 3.STL-14 |
| STL-15 | AIR-01, 02, 03, 05, 08 | should fix | **Scope is estate-only for controls that matter per workload.** In a workload review of an AI application, only AIR-04, AIR-06 and AIR-09 apply today. Hosting, data access, capacity and cost are workload properties as much as estate ones | Set `scope: "both"` on AIR-01, AIR-02, AIR-03, AIR-05 and AIR-08 (controls and questions; `checkCatalogue` requires both to match). AIR-07 stays `estate` |
| STL-16 | AIR-01 to AIR-09, AUTO-08 | should fix | **Provider links cover Google only.** Every AIR link except AIR-05 points at Google's AI and ML perspective. Azure's AI workload guidance sits *inside* the Well-Architected Framework site, so it qualifies as a core baseline link under the current rules. AWS's Generative AI Lens and Machine Learning Lens are separate **lenses** (published 19 Nov 2025), outside the core framework. **This finding proposes lens links explicitly**, which needs an owner decision and a schema field | (a) Add the Azure core links in the 3.STL-16 table. (b) Owner decision: add `"source": "core" \| "lens"` to `BaselineRef` (default `core`), record the two AWS lenses in `frameworks`, then add the AWS lens links in 3.STL-16. Recommended default: accept |
| STL-17 | AIR-01, AIR-05, AIR-09 | should fix | **GCP links: one is weak, and two would be better with a second link.** AIR-01 links to the AI and ML perspective *overview* page, not a principle. The reliability page has "Maintain trust and control through data and model governance". AIR-05 (capacity) fits performance optimisation (reservations) but also reliability (quotas). AIR-09 drift monitoring is covered more fully on the reliability page | AIR-01: replace `perspectives/ai-ml` with `perspectives/ai-ml/reliability`. AIR-05 and AIR-09: add `perspectives/ai-ml/reliability` as a second link. Details in 3.STL-16 |
| STL-18 | AIR-03 to AIR-09 signals | should fix | **Product names are out of date.** Microsoft's documentation now says "Microsoft Foundry" (Azure OpenAI resources are upgraded to Foundry resources). Google's Vertex AI documentation now redirects to "Gemini platform" (canonical URLs under `/gemini/platform/`). Consultants and collector authors will search for the current names | Use "Microsoft Foundry (formerly Azure AI Foundry; includes Azure OpenAI)" and "Gemini platform (Vertex AI)" on first use in each signal, as the 3.STL text does. W3 confirms the API service names, which may be unchanged |
| STL-19 | AIR-01, 02, 03, 06, 07, 08 (mappings) | should fix | **AI Readiness IQ provenance can't detect drift.** `ltmBanks["ai-readiness-iq"].bankVersion` is `"page"`. The test only checks that the question IDs still exist, so a change to the wording or options on the page would go unnoticed. The page declares `ACCEL_VERSION = "0.9"` | Set `bankVersion` to `"0.9"` in `ltmBanks` and in every AI Readiness IQ `ltmSources` entry. Make the test read `ACCEL_VERSION` from the page and compare it. See 3.STL-19 |
| STL-20 | AUTO-07 | should fix | **Vague anchors, an overlap and no signals.** Level 1 "Piloted" isn't observable. Level 4 "remediation suggested automatically" overlaps AUTO-05 (automated runbooks). There are no signals, although native anomaly detection is readable. **Do not add Amazon DevOps Guru as a signal:** AWS has announced its end of support (no new customers from 29 Oct 2026; no access after 30 Sep 2027). Many clients use third-party AIOps, so a missing native signal must not lower the answer | Replace the anchors, add help text and add AWS and Azure signals as in 3.STL-20 |
| STL-21 | catalogue check | should fix | **The Unknown check lets "unknown" through inside a label.** The rule `/^unknown$\|don.t know/i` passes labels that merely contain "unknown" (AIR-03 o0, AUTO-08 o0) | In `catalogue.ts`, change the option check to `/\bunknown\b\|don.t know\|not sure/i`. The STL-02 and STL-05 rewrites already comply |
| STL-22 | AIR-01, AIR-07, How LTM can help | consider | **Route to AI Readiness IQ and Data and AI work.** Since this module is standalone (W-D3), a low AIR-01 or AIR-07 score is the natural hand-off to AI Readiness IQ (strategy depth) and the Data and AI practice. There is no link yet | Recorded for W4 and S5: map AIR-01 and AIR-07 findings to the offering "AI strategy and governance (advisory)", which uses AI Readiness IQ as its diagnostic; AIR-03, 06, 10 and 11 to "AI platform landing zone (implementation)"; AIR-04 and 09 to "GenAIOps / MLOps platform (implementation)" |
| STL-23 | AIR weights | consider | With AIR-10 and AIR-11 added, the AIR base weights total 17 (2+2+2+1+1+2+2+1+1+2+1), against 13 today. AIR-06 (guardrails) at weight 2 is lower than SEC-07 and SEC-12 (weight 3) although it guards customer-facing output | Keep AIR-06 at 2 in the base catalogue. Let the BFSI and healthcare overlays (W5, W7) raise AIR-03, AIR-06 and AIR-10 to 3. Record in CLM-WAF-002 that pillar scores are weight-normalised, so adding controls doesn't inflate AIR |
| STL-24 | AIR-07, PROPOSAL section 4 | consider | **Regulatory wording.** The catalogue names NIST AI RMF and ISO/IEC 42001 correctly, as examples only, and doesn't name the EU AI Act. Good. The AIR-07 phrase "the organisation's role under AI regulation identified where it applies" points towards AI Act roles (provider, deployer) without a source. PROPOSAL section 4 row P8 says "EU AI Act for the EU", which is fine for a proposal | Use the 3.STL-07 statement, which drops the role phrase. Keep all AI Act content (roles, Article 113 application dates, any later amendment) for W5 with sourced claims. W1 holds no dates |
| STL-25 | SEC-07 (cross-pillar) | consider | Customer-managed keys for AI resources (stored completions and files in Foundry, Bedrock custom models and knowledge bases, Gemini platform CMEK) belong in SEC-07, not in a new AIR control, to avoid overlap | Suggest to `sovereignty-compliance-lead` (SEC reviewer) that the SEC-07 signals include AI resources. No AIR change |
| STL-26 | AIR-02 | consider | AIR-02 becomes objective in STL-08. If the owner prefers to keep it a rating question, the executive slot should go to AIR-06 (objective already) instead | Default: accept STL-08 (objective AIR-02 in the executive set) |

## 3. Exact proposed changes

Field values are given as JSON fragments to replace the existing fields. "Candidate (W3)" marks a signal named from provider documentation whose readable field W3 must confirm. All signals are candidates until W3, as the catalogue note already says.

### STL-01 Applicability (AIR pillar, AUTO-08)

`pillars.json`, AIR entry, add:
```json
"applicability": {
  "question": "Which AI workloads are in scope (models, AI applications or agents running in or called from this cloud estate or workload)?",
  "options": [
    { "id": "none", "label": "None", "effect": "AIR is not assessed: not scored, not counted as zero, and listed in the coverage statement" },
    { "id": "pilots", "label": "Pilots or experiments only", "effect": "AIR-01, AIR-02, AIR-03 and AIR-07 are scored; the others are reported as advice for scaling up" },
    { "id": "production", "label": "At least one AI workload in production", "effect": "All AIR controls are scored" }
  ],
  "unknownEffect": "All AIR controls are scored; Unknown answers count as risk"
}
```
Schema: add an optional `applicability` object to `Pillar` in `catalogue.ts`. W2: the engine applies it, and the golden outputs include an "AI not in scope" case. The same mechanism gives AUTO-08 its "not applicable" answer (STL-05).

### STL-02 AIR-03

```json
"statement": "The organisation knows where each model runs and where its prompts and responses are processed and stored, uses only approved models and services, keeps processing within the geographies its data requires, and uses private network paths for sensitive use.",
"whyItMatters": "Model hosting and routing choices affect data exposure, data residency and the organisation's regulatory position.",
"maturity": [
  { "level": 0, "anchor": "No record of which AI services are used or what data they receive" },
  { "level": 1, "anchor": "Services known; public endpoints and default settings; processing location not chosen" },
  { "level": 2, "anchor": "Approved services and models only; processing location chosen to match residency needs" },
  { "level": 3, "anchor": "Plus private network paths and a review of data the service stores (logs, stored prompts, abuse monitoring) for sensitive use" },
  { "level": 4, "anchor": "Hosting matched to each data classification and enforced by policy (allowed models, regions or deployment types)" }
],
"evidence": { "automated": {
  "aws": [ "Amazon Bedrock interface VPC endpoints (AWS PrivateLink) in workload VPCs", "Cross-Region inference in use: geographic or global inference profiles, from invocation logs or CloudTrail (candidate, W3); service control policies on aws:RequestedRegion" ],
  "azure": [ "Microsoft Foundry (Azure OpenAI) accounts: public network access and private endpoints", "Deployment type of each model deployment: Global, Data Zone, or regional (Standard or Provisioned)" ],
  "gcp": [ "VPC Service Controls perimeters that restrict the Gemini platform (Vertex AI) API", "Organisation policy gcp.resourceLocations on AI projects" ],
  "oci": [ "Generative AI private endpoints", "Dedicated AI clusters and their regions" ]
}, "documents": [] }
```
`AIR-03-Q1`:
```json
"text": "Where do your AI models run, where are prompts and responses processed, and is that controlled?",
"options": [
  { "id": "o0", "label": "No record of which AI services are used or what data they receive", "maturity": 0 },
  { "id": "o1", "label": "Services known, but public endpoints and default settings; processing location not chosen", "maturity": 1 },
  { "id": "o2", "label": "Approved services and models only; processing location chosen to match residency needs", "maturity": 2 },
  { "id": "o3", "label": "Plus private network paths and a review of data the service stores, for sensitive use", "maturity": 3 },
  { "id": "o4", "label": "Plus hosting matched to each data classification and enforced by policy", "maturity": 4 }
],
"help": "Processing location is set by the deployment or endpoint type: for example Bedrock geographic or global cross-Region inference, Foundry Global, Data Zone or regional deployments, and Gemini platform global, multi-region or regional endpoints. On Google Cloud the endpoint is chosen per request, so ask; configuration can't show it. Data the service stores (abuse-monitoring stores, stored completions, conversation threads) counts as data at rest. Where a gateway can fail over to a third-party endpoint, prompts leave the provider's cloud."
```
Remove "model invocation logging" from the AWS signal (it moves to AIR-09). Scope becomes `both` (STL-15).

### STL-03 New AIR-10 (agentic AI workloads)

`controls.json`, after AIR-09, and add `"AIR-10"` to the AIR pillar list:
```json
{
  "id": "AIR-10", "pillar": "AIR", "area": "Agentic AI",
  "title": "AI agents act under their own scoped identities with limited tools",
  "statement": "Each AI agent in a business application runs under its own identity, can call only the tools and data its task needs, has limits on steps, time and spend, logs every tool call, and needs human approval for actions that have high impact or can't be reversed.",
  "whyItMatters": "An agent with broad permissions can take actions nobody intended, on systems and data beyond its task.",
  "scope": "both", "weight": 2, "executive": false,
  "maturity": [
    { "level": 0, "anchor": "Agents use shared or personal credentials with broad access" },
    { "level": 1, "anchor": "Agent permissions defined in policy, not enforced" },
    { "level": 2, "anchor": "Own identity per agent; tool access limited for some agents" },
    { "level": 3, "anchor": "Every production agent: own identity, least-privilege tools, step and spend limits, tool calls logged, human approval for high-impact actions" },
    { "level": 4, "anchor": "Plus agent permissions reviewed regularly and tested against misuse, including prompt injection through tools and retrieved content" }
  ],
  "evidence": { "automated": {
    "aws": [ "Amazon Bedrock AgentCore and Bedrock Agents: execution roles and their IAM permissions; AgentCore Gateway tool targets (candidate, W3)" ],
    "azure": [ "Microsoft Foundry Agent Service: agent identities, role assignments and connected tools (candidate, W3)" ],
    "gcp": [ "Gemini platform (Vertex AI) Agent Engine deployments and their service accounts (candidate, W3)" ]
  }, "documents": [] }
}
```
`questions.json`:
```json
{ "id": "AIR-10-Q1", "control": "AIR-10", "modes": ["workshop"], "scope": "both", "type": "objective",
  "text": "How are the permissions and actions of AI agents in your applications controlled?",
  "options": [
    { "id": "o0", "label": "Agents use shared or personal credentials with broad access", "maturity": 0 },
    { "id": "o1", "label": "Permissions defined in policy, not enforced", "maturity": 1 },
    { "id": "o2", "label": "Own identity per agent; tools limited for some agents", "maturity": 2 },
    { "id": "o3", "label": "Every production agent has its own identity, least-privilege tools, limits, logged tool calls and human approval for high-impact actions", "maturity": 3 },
    { "id": "o4", "label": "Plus permissions reviewed regularly and tested against misuse", "maturity": 4 }
  ],
  "unknown": true, "prefill": true,
  "help": "Agents that operate the cloud estate itself are covered by AUTO-08. If no agents are built into applications, the AI-use profile marks this control not applicable." }
```
`mappings.json`:
```json
"AIR-10": { "wording": "ltm-new", "baseline": [
  { "framework": "gcp", "ref": "perspectives/ai-ml/security", "title": "AI and ML perspective: Security", "url": "https://docs.cloud.google.com/architecture/framework/perspectives/ai-ml/security", "verified": true }
], "ltmSources": [] }
```
Plus the AWS lens link GENSEC05-BP01 if STL-16(b) is accepted.

### STL-04 AIR-06

```json
"statement": "AI applications filter harmful content, detect prompt injection, protect personal data, and are tested adversarially before release and after major changes.",
"maturity": [
  { "level": 0, "anchor": "No guardrails on AI applications" },
  { "level": 1, "anchor": "Provider default content filters only" },
  { "level": 2, "anchor": "Guardrails configured for some applications (content, prompt attacks, personal data)" },
  { "level": 3, "anchor": "Guardrails configured and enforced for every production AI application; blocked events logged" },
  { "level": 4, "anchor": "Plus adversarial testing before release and after major changes, with results tracked to closure" }
],
"evidence": { "automated": {
  "aws": [ "Amazon Bedrock Guardrails defined, and IAM policies that require them through the bedrock:GuardrailIdentifier condition key" ],
  "azure": [ "Content filter policies on each Microsoft Foundry model deployment, including Prompt Shields" ],
  "gcp": [ "Model Armor templates and floor settings at organisation, folder or project level" ],
  "oci": [ "Guardrails configured on Generative AI dedicated AI cluster endpoints" ]
}, "documents": [] }
```
`AIR-06-Q1` options take the same five anchors as labels (o0 to o4). New text: "How are guardrails applied to your AI applications, and are they tested?"
W1-CATALOGUE.md section 7: delete "OCI has none for … AIR-06 (guardrails)".

### STL-05 AUTO-08

```json
"statement": "Where AI assistants or agents write infrastructure code, triage incidents or act on the estate, each runs under its own scoped identity, its actions are logged, and changes to production need human approval.",
"whyItMatters": "An AI agent with broad permissions can make a damaging change faster than a person can notice it.",
"weight": 2,
"maturity": [
  { "level": 0, "anchor": "AI tools act on the estate with a person's or a broad role's permissions, without rules" },
  { "level": 1, "anchor": "Rules written; permissions and approvals not enforced" },
  { "level": 2, "anchor": "Read-only or suggestion use only, enforced by permissions" },
  { "level": 3, "anchor": "Own scoped identity per agent; every action logged; human approval for production changes" },
  { "level": 4, "anchor": "Plus permissions and tools reviewed regularly, guardrails tested, outcomes measured" }
],
"evidence": { "automated": {
  "aws": [ "AWS Ops Agent (formerly DevOps Agent) Agent Spaces and the IAM roles they use (candidate, W3)" ],
  "azure": [ "Azure SRE Agent: managed identity role assignments and run mode (Review or Autonomous)" ]
}, "documents": [] }
```
`AUTO-08-Q1`: the options take the five anchors above as labels. Replace `help` with: "Include coding assistants and agents that engineers run with their own cloud credentials. If AI is not used in operations by a decision that is enforced (for example blocked by policy), answer 'Not applicable' (STL-01); it is neither scored nor counted as Unknown." Set `prefill: true`, since signals now exist. CLM-WAF-002 notes the weight change.

### STL-06 Unsourced claims

- AIR-05 `whyItMatters`: "AI plans fail late when the accelerator or model-throughput quota they need is not available in the chosen region."
- AIR-07 `whyItMatters`: "Without a complete inventory and risk assessment, the organisation can't show which AI systems it runs, who owns them, or which obligations apply to them."
- AIR-08 `whyItMatters`: "Shared model endpoints make AI spend hard to attribute to a use case unless it is tracked deliberately, so overruns surface late."

### STL-07 AIR-07

```json
"statement": "AI use cases are inventoried, risk-assessed and approved under a recognised framework (for example the NIST AI Risk Management Framework or ISO/IEC 42001), and the inventory matches the AI services actually found in the cloud estate.",
"maturity": [
  { "level": 0, "anchor": "No AI governance framework" },
  { "level": 1, "anchor": "Framework under discussion" },
  { "level": 2, "anchor": "Framework documented and applied to some use cases" },
  { "level": 3, "anchor": "Applied to every use case, with an inventory that matches the AI services found in the cloud" },
  { "level": 4, "anchor": "Plus board oversight with regular reporting" }
],
"evidence": { "automated": {
  "aws": [ "AI services in use by account: Amazon Bedrock, Amazon SageMaker AI and Amazon Q resources or usage" ],
  "azure": [ "Azure Resource Graph: Microsoft Foundry, Azure OpenAI and Azure Machine Learning resources by subscription" ],
  "gcp": [ "Cloud Asset Inventory: Gemini platform (Vertex AI) resources and enabled AI APIs by project" ],
  "oci": [ "Search service: Generative AI and Data Science resources by compartment" ]
}, "documents": [] }
```
`AIR-07-Q1`: the options take the five anchors as labels. `prefill: true`. Add `help`: "The automated feed lists where AI services run. It can't propose levels 3 or 4. If services are found that the client's inventory doesn't list, the answer is capped at level 2 and the gap is recorded as a finding." W2 needs this "cross-check" behaviour, which caps a stated answer instead of proposing one.

### STL-08 AIR-01 and AIR-02 (executive set)

AIR-01: `"executive": false`, `"scope": "both"`; `AIR-01-Q1`: `"modes": ["workshop"]`, `"scope": "both"`, with:
```json
"text": "How well governed is the data that AI will use?",
"options": [
  { "id": "o0", "label": "Held in separate systems with no shared catalogue or owners", "maturity": 0 },
  { "id": "o1", "label": "Partly catalogued; ownership and quality informal", "maturity": 1 },
  { "id": "o2", "label": "Catalogued, with named owners for the main data sets", "maturity": 2 },
  { "id": "o3", "label": "Plus quality measures and lineage for the data sets AI uses", "maturity": 3 },
  { "id": "o4", "label": "Plus quality and freshness monitored with alerts; lineage end to end into AI systems", "maturity": 4 }
]
```
The AIR-01 maturity anchors take the same five texts. The `ltmSources` entry for A1.1 stays (the theme is adapted), and the wording is now LTM's own.

AIR-02: `"executive": true`, `"scope": "both"`. `AIR-02-Q1` becomes objective, with `"modes": ["executive", "workshop"]`:
```json
"type": "objective",
"text": "Can AI services reach only the data their classification allows, including through retrieval indexes and vector stores?",
"options": [
  { "id": "o0", "label": "AI services can reach data with no check against its classification", "maturity": 0 },
  { "id": "o1", "label": "Rules written for AI use of data, not enforced", "maturity": 1 },
  { "id": "o2", "label": "Enforced for some AI use cases only", "maturity": 2 },
  { "id": "o3", "label": "Enforced for all AI use, including retrieval indexes and vector stores that honour source permissions; access logged", "maturity": 3 },
  { "id": "o4", "label": "Plus audited regularly, with lineage from source data into each AI system", "maturity": 4 }
]
```
Remove `rationaleRequired`. The AIR-02 anchors take the same five texts. AIR-02 statement: "Data used for training, retrieval or prompts is checked against its classification; retrieval indexes and vector stores keep the source's access rules; and access by AI services is limited and logged." Candidate signals (W3), which set `prefill: true`:
- aws: "Amazon Bedrock Knowledge Bases: data sources and the vector store each uses, with its network access"
- azure: "Azure AI Search: public network access, private endpoints and key-based authentication"
- gcp: "Gemini platform RAG Engine corpora and Vector Search endpoints: network access"

### STL-10 New AIR-11 (model sourcing and lifecycle)

```json
{
  "id": "AIR-11", "pillar": "AIR", "area": "Model sourcing and lifecycle",
  "title": "Models come from approved sources and their retirement is planned",
  "statement": "Only approved models can be used or deployed; open-weight, imported and fine-tuned model artefacts are kept in a controlled registry with their source and licence recorded and are checked before use; provider retirement dates for models in use are tracked and migrations planned.",
  "whyItMatters": "An unvetted or tampered model, or a provider model retired without a plan, can stop or compromise an AI service.",
  "scope": "both", "weight": 1, "executive": false,
  "maturity": [
    { "level": 0, "anchor": "Any model can be used; sources not recorded" },
    { "level": 1, "anchor": "Approved-model list exists but is not enforced" },
    { "level": 2, "anchor": "Approved models enforced by policy on the main AI platforms" },
    { "level": 3, "anchor": "Plus model artefacts registered with source and licence and checked before use; retirement dates tracked" },
    { "level": 4, "anchor": "Plus replacement models tested before retirement; artefact provenance verified (for example signed artefacts)" }
  ],
  "evidence": { "automated": {
    "aws": [ "IAM and service control policies limiting bedrock:InvokeModel to approved model ARNs; lifecycle status (Active, Legacy) of models in use" ],
    "azure": [ "Azure Policy built-in model-deployment policies assigned (allowed publishers or asset IDs); deployments of models with announced retirement dates" ],
    "gcp": [ "Organisation policy constraint vertexai.allowedModels" ]
  }, "documents": [] }
}
```
Question `AIR-11-Q1`: objective, workshop, scope both, `prefill: true`, text "How are the models you use approved, sourced and kept current?", options o0 to o4 taking the five anchors as labels. Mapping: `ltm-new`, baseline GCP `perspectives/ai-ml/security` ("Follow SLSA guidelines for AI artifacts" is on that page), plus AWS lens GENREL04-BP02 "Implement a model catalog" if STL-16(b) is accepted.

### STL-11 AIR-04

- Statement: "Models and prompts are versioned in a registry, evaluated against versioned evaluation data sets before release, deployed through pipelines, and can be rolled back."
- Level 3 anchor: "Registry, evaluation against versioned evaluation data sets, and pipeline deployment".
- `AIR-04-Q1` text: "How are models and prompts versioned, evaluated against test data and deployed?"

### STL-12 AIR-05

- Statement: "GPU and accelerator quotas, model throughput quotas (tokens or requests per minute, provisioned throughput) and regional availability are planned against the AI roadmap."
- Anchors: level 2 "Quotas checked for current use"; level 3 "Capacity and throughput planned against the roadmap, reserved or provisioned where needed"; level 4 "Fallback capacity in another region or model planned and tested".
- Add these signals to the existing ones:
  - aws: "Service Quotas for Amazon Bedrock (tokens and requests per minute); Provisioned Throughput in use"
  - azure: "Microsoft Foundry model quota (tokens per minute) by region; provisioned deployments"
  - gcp: "Gemini platform (Vertex AI) quotas and Provisioned Throughput"
  - oci: replace with "Service limits for GPU shapes and for dedicated AI clusters"
- `"scope": "both"`.

### STL-13 AIR-08

```json
"statement": "Model, accelerator and token costs are allocated per use case, cost per request or transaction is known, and the levers specific to AI (model choice, prompt length, caching, batch processing, provisioned versus on-demand capacity) are reviewed. Allocation and unit cost across the estate are assessed in COST-01 and COST-07.",
"maturity": [
  { "level": 0, "anchor": "No visibility of AI costs" },
  { "level": 1, "anchor": "AI spend seen on the bill only" },
  { "level": 2, "anchor": "Tagged and budgeted" },
  { "level": 3, "anchor": "Allocated per use case, with cost per request known" },
  { "level": 4, "anchor": "Plus model choice, prompt length, caching and capacity type reviewed against cost per request" }
],
"evidence": { "automated": {
  "aws": [ "Amazon Bedrock application inference profiles with cost allocation tags; Provisioned Throughput in use" ],
  "azure": [ "Cost Management: Microsoft Foundry (Azure OpenAI) cost by tag; provisioned deployments" ],
  "gcp": [ "Billing export: Gemini platform (Vertex AI) SKUs by label" ],
  "oci": [ "Cost reports: Generative AI cost by cost-tracking tag" ]
}, "documents": [] }
```
`AIR-08-Q1`: options take the five anchors as labels; `prefill: true`; `"scope": "both"`. W2 rule: when COST-01 is at or below level 1, AIR-08's allocation gap is reported under COST-01 and isn't counted again.

### STL-14 AIR-09

```json
"title": "AI systems are monitored, and AI incidents are handled",
"statement": "Prompts, responses and model behaviour are logged within privacy limits and monitored for quality, drift, latency and cost. AI-specific incidents (harmful output, data leakage, model failure) have an owner, a playbook and a way to roll back or switch off the feature.",
"maturity": [
  { "level": 0, "anchor": "Not monitored" },
  { "level": 1, "anchor": "Errors and latency only" },
  { "level": 2, "anchor": "Usage and cost monitored" },
  { "level": 3, "anchor": "Quality and drift monitored with alerts; AI incident playbook with a switch-off or rollback path" },
  { "level": 4, "anchor": "Plus playbook exercised; feedback from incidents and users improves models and prompts" }
],
"evidence": { "automated": {
  "aws": [ "Amazon Bedrock model invocation logging configuration (destinations, data types logged)", "CloudWatch alarms on Amazon Bedrock invocation metrics" ],
  "azure": [ "Diagnostic settings on Microsoft Foundry (Azure OpenAI) accounts" ],
  "gcp": [ "Request-response logging on Gemini platform (Vertex AI) endpoints (candidate, W3)" ]
}, "documents": [] }
```
`AIR-09-Q1` text: "How are AI systems monitored in production, and how are AI incidents handled?" `prefill: true`.

### STL-16 and STL-17 Provider links

**(a) Azure core links.** Azure Well-Architected Framework, AI workload guidance. All were read 20 Dec 2026 and exist under these titles; the page dates are `ms.date` values.

| Control | ref | title | url |
|---|---|---|---|
| AIR-01 | ai/data-platform | Data platform for AI workloads on Azure | https://learn.microsoft.com/en-us/azure/well-architected/ai/data-platform |
| AIR-02 | ai/grounding-data-design | Grounding data design for AI workloads on Azure | https://learn.microsoft.com/en-us/azure/well-architected/ai/grounding-data-design |
| AIR-04 | ai/mlops-genaiops | MLOps and GenAIOps for AI workloads on Azure | https://learn.microsoft.com/en-us/azure/well-architected/ai/mlops-genaiops |
| AIR-04 | ai/test | Test and evaluate AI workloads on Azure | https://learn.microsoft.com/en-us/azure/well-architected/ai/test |
| AIR-06, AIR-07 | ai/responsible-ai | Responsible AI in Azure workloads | https://learn.microsoft.com/en-us/azure/well-architected/ai/responsible-ai |
| AIR-09 | ai/operations | AI workload operations on Azure | https://learn.microsoft.com/en-us/azure/well-architected/ai/operations |

**(b) AWS lens links (explicitly lenses, not core).** These need the `"source": "lens"` field and an owner decision. Generative AI Lens and Machine Learning Lens, both with publication date 19 Nov 2025. All IDs were read from the lens tables of contents on 20 Dec 2026.

| Control | ref | title | url |
|---|---|---|---|
| AIR-01 | MLREL02-BP01 | Use a data catalog | https://docs.aws.amazon.com/wellarchitected/latest/machine-learning-lens/mlrel02-bp01.html |
| AIR-02 | GENSEC01-BP03 | Implement least privilege access permissions for foundation models accessing data stores | https://docs.aws.amazon.com/wellarchitected/latest/generative-ai-lens/gensec01-bp03.html |
| AIR-03 | GENSEC01-BP02 | Implement private network communication between foundation models and applications | https://docs.aws.amazon.com/wellarchitected/latest/generative-ai-lens/gensec01-bp02.html |
| AIR-04 | GENOPS04-BP02 | Implement GenAIOps to optimize the application lifecycle | https://docs.aws.amazon.com/wellarchitected/latest/generative-ai-lens/genops04-bp02.html |
| AIR-04 | GENPERF01-BP01 | Define a ground truth data set of prompts and responses | https://docs.aws.amazon.com/wellarchitected/latest/generative-ai-lens/genperf01-bp01.html |
| AIR-05 | GENREL01-BP01 | Scale and balance foundation model throughput as a function of utilization | https://docs.aws.amazon.com/wellarchitected/latest/generative-ai-lens/genrel01-bp01.html |
| AIR-06 | GENSEC02-BP01 | Implement guardrails to mitigate harmful or incorrect model responses | https://docs.aws.amazon.com/wellarchitected/latest/generative-ai-lens/gensec02-bp01.html |
| AIR-08 | GENCOST02-BP01 | Balance cost and performance when selecting inference paradigms | https://docs.aws.amazon.com/wellarchitected/latest/generative-ai-lens/gencost02-bp01.html |
| AIR-09 | GENOPS02-BP02 | Monitor foundation model metrics | https://docs.aws.amazon.com/wellarchitected/latest/generative-ai-lens/genops02-bp02.html |
| AIR-10, AUTO-08 | GENSEC05-BP01 | Implement least privilege access and permissions boundaries for agentic workflows | https://docs.aws.amazon.com/wellarchitected/latest/generative-ai-lens/gensec05-bp01.html |
| AIR-11 | GENREL04-BP02 | Implement a model catalog | https://docs.aws.amazon.com/wellarchitected/latest/generative-ai-lens/genrel04-bp02.html |

**(c) Google links (core).** Fit of the existing links:
- **Keep:** AIR-02, AIR-03 → `ai-ml/security`; AIR-04, AIR-09 → `ai-ml/operational-excellence`; AIR-05 → `ai-ml/performance-optimization`; AIR-06, AIR-07, AUTO-08 → `security/use-ai-securely-and-responsibly`; AIR-08 → `ai-ml/cost-optimization`.
- **Replace:** AIR-01 `perspectives/ai-ml` (overview) with `perspectives/ai-ml/reliability`, title "AI and ML perspective: Reliability", url https://docs.cloud.google.com/architecture/framework/perspectives/ai-ml/reliability.
- **Add as a second link:** the same reliability page on AIR-05 and AIR-09.

**AUTO-07 links:** AWS OPS 2, Azure OE:07 and the OCI workload-monitoring topic fit. No change.

### STL-19 Provenance version

`mappings.json`:
- `"ltmBanks": { "ai-readiness-iq": { "name": "AI Readiness IQ", "bankVersion": "0.9", "path": "Accelerators/ai-readiness-iq.html" } }`
- In every `ltmSources` entry for `ai-readiness-iq`: `"bankVersion": "0.9"`.

Test (`well-architected-iq-catalogue.test.ts` line 132): read `ACCEL_VERSION = "…"` from the page and use it as the version, instead of the literal `'page'`.

### STL-20 AUTO-07

- Anchors: level 1 "Trialled on a few services, not relied on"; level 4 "Probable cause and a suggested fix presented to responders automatically".
- Signals (these set `prefill: true`):
  - aws: "CloudWatch alarms that use anomaly detection bands"
  - azure: "Azure Monitor alert rules with dynamic thresholds"
- `AUTO-07-Q1` help: "Third-party observability and AIOps tools count. A missing native cloud signal doesn't lower the answer. Don't treat Amazon DevOps Guru as a current option: AWS has announced its end of support."

## 4. Distinctness and pull-through (scorecard areas 1 and 12, AIR scope only)

- **Against AI Readiness IQ.** After STL-07 and STL-08, Well-Architected IQ asks whether the *cloud* can host AI safely: hosting and routing, data reach, guardrails, agents, models, capacity, cost and monitoring, each with a cloud signal. AI Readiness IQ keeps strategy, skills, operating model and use-case portfolio (A2.1, A4, A5), none of which this module asks. That's the right division under W-D3.
- **Against free tools.** The AWS Generative AI Lens and Google's AI and ML perspective are single-cloud checklists without scoring across clouds. Azure's AI workload guidance has no question set. The edge here is the cross-cloud inventory cross-check (STL-07), the processing-location question (STL-02), and evidence-graded agent and guardrail checks (STL-03, STL-04).
- **Pull-through** (for S5): see STL-22.

## 5. Decisions for the owner

| Decision | Options | Recommended default |
|---|---|---|
| D1 AI-use applicability (STL-01) | (a) Profile at set-up, AIR "not assessed" when None; (b) score AIR always | (a) |
| D2 AWS lens links (STL-16b) | (a) Add a `source: lens` field and the links; (b) core framework links only | (a) |
| D3 New controls (STL-03, STL-10) | (a) Add AIR-10 and AIR-11 (73 controls); (b) fold them into AIR-06 and AIR-04 | (a). Folding would blur two distinct risks |
| D4 Executive slot (STL-08, STL-26) | (a) AIR-02 replaces AIR-01; (b) AIR-06 replaces AIR-01 | (a) |

## 6. Sources (all checked 20 Dec 2026)

Provider frameworks and lenses:
- AWS Well-Architected Generative AI Lens (publication date 19 Nov 2025), overview and table of contents: https://docs.aws.amazon.com/wellarchitected/latest/generative-ai-lens/generative-ai-lens.html ; https://docs.aws.amazon.com/wellarchitected/latest/generative-ai-lens/toc-contents.json
- AWS Well-Architected Machine Learning Lens (publication date 19 Nov 2025): https://docs.aws.amazon.com/wellarchitected/latest/machine-learning-lens/machine-learning-lens.html ; https://docs.aws.amazon.com/wellarchitected/latest/machine-learning-lens/toc-contents.json
- Azure Well-Architected Framework, AI workloads: https://learn.microsoft.com/en-us/azure/well-architected/ai/get-started, with the sub-pages listed in 3.STL-16(a)
- Google Cloud Well-Architected Framework, AI and ML perspective (last updated 29 Oct 2026): https://docs.cloud.google.com/architecture/framework/perspectives/ai-ml and its security, reliability, operational-excellence, performance-optimization and cost-optimization pages; "Use AI securely and responsibly" (last updated 28 Oct 2026): https://docs.cloud.google.com/architecture/framework/security/use-ai-securely-and-responsibly

Amazon Bedrock and AWS:
- Cross-Region inference (geographic vs global; data residency row): https://docs.aws.amazon.com/bedrock/latest/userguide/cross-region-inference.html
- Data protection (model deployment accounts; third-party endpoints through a gateway): https://docs.aws.amazon.com/bedrock/latest/userguide/data-protection.html
- Gateway, in preview: https://docs.aws.amazon.com/bedrock/latest/userguide/gateway-routing.html
- Model invocation logging: https://docs.aws.amazon.com/bedrock/latest/userguide/model-invocation-logging.html
- Interface VPC endpoints: https://docs.aws.amazon.com/bedrock/latest/userguide/vpc-interface-endpoints.html
- Application inference profiles (cost tracking): https://docs.aws.amazon.com/bedrock/latest/userguide/inference-profiles-create.html
- Model lifecycle (Active, Legacy, EOL): https://docs.aws.amazon.com/bedrock/latest/userguide/model-lifecycle.html
- Guardrails: https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails.html
- Enforcing guardrails (`bedrock:GuardrailIdentifier`): https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-permissions-id.html
- Quotas (TPM and RPM): https://docs.aws.amazon.com/bedrock/latest/userguide/quotas.html
- AgentCore overview: https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/what-is-bedrock-agentcore.html
- CloudWatch anomaly detection: https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Anomaly_Detection.html
- Amazon DevOps Guru end-of-support notice (no new customers from 29 Oct 2026; no access after 30 Sep 2027): https://docs.aws.amazon.com/devops-guru/latest/userguide/welcome.html
- AWS Ops Agent (formerly DevOps Agent): https://docs.aws.amazon.com/devopsagent/latest/userguide/about-aws-devops-agent.html

Microsoft:
- Microsoft Foundry overview: https://learn.microsoft.com/en-us/azure/foundry/what-is-foundry
- Deployment types (Global, Data Zone, regional processing; ms.date 6 Aug 2026): https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/deployment-types
- Data, privacy and security (prompts not used to train; abuse-monitoring data store; stored features; ms.date 15 Dec 2026): https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/openai/data-privacy
- Content filtering and Prompt Shields: https://learn.microsoft.com/en-us/azure/foundry-classic/foundry-models/concepts/content-filter
- Model lifecycle (60-day notice for GA, 15-day for preview): https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirements
- Built-in model deployment policies: https://learn.microsoft.com/en-us/azure/foundry/how-to/model-deployment-policy
- Azure SRE Agent (Review and Autonomous run modes; managed identity and RBAC): https://learn.microsoft.com/en-us/azure/sre-agent/overview
- Azure Monitor dynamic thresholds: https://learn.microsoft.com/en-us/azure/azure-monitor/alerts/alerts-dynamic-thresholds

Google Cloud (last updated 18 Dec 2026; the Vertex AI URLs redirect to Gemini platform):
- Data residency (global endpoints; ML processing location): https://docs.cloud.google.com/gemini/platform/resources/data-residency
- Safety and content filters (per-request settings; console thresholds): https://docs.cloud.google.com/gemini/platform/models/capabilities/configure-safety-filters
- Control access to Model Garden models (`vertexai.allowedModels`): https://docs.cloud.google.com/gemini/platform/models/control-model-access
- VPC Service Controls: https://docs.cloud.google.com/gemini/platform/machine-learning/general/vpc-service-controls
- Model Armor overview and floor settings: https://docs.cloud.google.com/model-armor/overview ; https://docs.cloud.google.com/model-armor/configure-floor-settings
- Gemini platform home: https://docs.cloud.google.com/gemini/platform

Oracle:
- OCI Generative AI overview: https://docs.oracle.com/en-us/iaas/Content/generative-ai/overview.htm
- Guardrails (content moderation, prompt injection, PII; on dedicated endpoints or through ApplyGuardrails): https://docs.oracle.com/en-us/iaas/Content/generative-ai/guardrails.htm
- Private endpoints: https://docs.oracle.com/en-us/iaas/Content/generative-ai/private-endpoint.htm

Not reachable from this session: www.nist.gov (NIST AI RMF, NIST AI 600-1) and genai.owasp.org (OWASP Top 10 for LLM Applications). No finding relies on them. If the owner wants them cited next to the provider sources for AIR-10 (excessive agency) and AIR-02 (vector stores), those hosts need to be allowed. Until then, any such citation is **UNSOURCED**.

Repository: `Accelerators/ai-readiness-iq.html` (the `QUESTIONS` array and `ACCEL_VERSION`); `packages/engine-core/src/accelerators/well-architected-iq/catalogue.ts` (lines 33–80 and 150–200); `packages/engine-core/src/report-checks/banned-phrases.json`.
