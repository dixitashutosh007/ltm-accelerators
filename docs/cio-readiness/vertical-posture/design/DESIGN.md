# Industry Posture: V0 design pack

**Date:** 25 Dec 2026  **Author:** `industry-verticals-lead` (AI practice-lead agent). I advise; I do not sign off. The product owner approves this pack (gate V0 in [PLAN.md](../PLAN.md)). `sovereignty-compliance-lead` and `resilience-lead` review every regulatory item in sections 6 and 11 before V2, and qualified counsel reviews regulatory statements before any external use (scorecard area 9).

**Status:** draft for owner approval. Internal consultant use only. Nothing in this pack is legal advice, and no regulatory statement in it may go to a client before the claims check and the counsel gate.

**What this pack settles before any code is written:**
- the decision, the buyer and the edge over free alternatives (section 1);
- what Industry Posture is and is not (section 2);
- the industry brief (section 3) and the client Industry Posture page (section 4), including the cross-domain effects and their engine fields;
- the shared sector taxonomy and the crosswalk from all four vocabularies (section 5);
- the derived regulation index, its CI drift test, and the rules that cannot express a sector (section 6);
- the `Engagement` data model (section 7);
- the outputs on the existing report framework (section 8);
- how scorecard area 13 (a) to (g) is met, with the ten hardest CIO questions for a brief and for a client page (section 9);
- content gaps by vertical, with sources, owning registry, applicability and priority (section 10);
- "How LTM can help" per vertical (section 11);
- open questions for the owner, each with a recommended default (section 12).

**Companion files (same folder):**
- JSON Schema draft 2020-12: `engagement.schema.json` and `industry-brief.schema.json`.
- *Moved in V1 (25 Dec 2026)* to [`packages/engine-core/src/industry-posture/`](../../../../packages/engine-core/src/industry-posture/), where the V1 build and its tests use them: the V0 `sector-crosswalk.json` (now `sector-taxonomy.json` and `crosswalk.json`) and the schemas `sector-taxonomy.schema.json`, `crosswalk.schema.json` and `regulation-index.schema.json` (under `schemas/`, with a new `profiles.schema.json`). The V0 versions are in git history at commit f06837d.
- `regulation-index-preview.md`: the index computed by running the engine's own applicability evaluator over 9 profiles × 8 jurisdictions × 2 tiers, with the surprises it found.

**Owner decisions applied:** V-D1 to V-D8 (PLAN.md, all recommended defaults, approved 25 Dec 2026). In particular:
- V-D1: read-only aggregation, no new score.
- V-D3: one shared list, accelerator questions kept, plus a telecom option.
- V-D4: the index is derived, not hand-tagged.
- V-D6: an `Engagement` record.
- V-D7: V1 and V3 first.
- V-D8: published market data only.

**Departures from PLAN.md that this pack proposes (flagged for the owner):**
- **EU EECC Art. 40 is not a gap** (section 10.4, G-TEM note). NIS2 Art. 43 deleted EECC Articles 40 and 41 with effect from 18 Oct 2024, and the registry already holds NIS2.
- **FinOps IQ already has a telecom value**, `telecom_media`. V-D3's "add a telecom option to SC-07" becomes a split into `telecom` and `media_entertainment` (VQ-2).
- **Healthcare gaps add three items PLAN.md does not list:** France HDS certification, Germany §393 SGB V, and Australia's My Health Records Act s.77 (section 10.2).

---

## 0. Conventions

### 0.1 Verification status

The same scale as the other design packs. Every regulatory or market statement carries a source in section 13 and one of these statuses.

| Status | Meaning |
|---|---|
| **V** | Verified on 25 Dec 2026 by reading the primary source |
| **P** | Primary URL known; the wording or date was not re-read in this session. V2 confirms |
| **S** | Seen only in search results (secondary sources or snippets of the primary). V2 must confirm against the primary source or remove |
| **Registry** | Already in the Sovereign IQ or Resilience IQ registry with its own claim ID and status; not re-verified here |
| **LTM heuristic** | A design rule chosen by LTM, with its reasoning stated. Not a market or legal fact |
| **UNSOURCED** | No trusted source found; says what would settle it |

**Access limits in this session.** Direct fetches of `eur-lex.europa.eu` and `www.legislation.gov.uk` failed: the hosts are outside this session's allowed network. I did not try to work around this and fetched no other primary site. So **no regulatory statement in this pack is V**. Every new item in section 10 is S (I saw it in search results that quote or link the official page) or P (I know the primary URL but did not read it). For V2 to verify, the session's network needs `eur-lex.europa.eu`, `www.legislation.gov.uk`, `www.ecfr.gov`, `www.gov.uk`, `rbi.org.in`, `www.legislation.gov.au` and the regulator sites in section 13.

### 0.2 Naming

- **Industry Posture** is the feature (V-D2). An **industry brief** is pre-engagement, per vertical and jurisdiction set. The **client Industry Posture page** (the client page) is in-engagement, per `Engagement`.
- **Vertical:** one of the four in scope (BFSI; healthcare and life sciences, HLS; public sector, PS; telecom, energy and manufacturing, TEM). **Sector:** a shared taxonomy value inside a vertical (section 5).
- **Regime:** a Sovereign IQ registry record, or a Resilience IQ obligations record (`RES:` prefix where both exist).
- **Grade:** the registry grade (`applies`, `likely_confirm`, `advisory`, `not_applicable`). Industry Posture never invents a grade.
- **Sector-driven:** a regime whose grade for a sector profile is higher than for a neutral baseline (section 6.2). **Horizontal:** a regime that applies whatever the sector (GDPR, PDPA, CLOUD Act, CERT-In).

---

## 1. Decision, buyer, edge

**Decision it informs.** "Given my industry and where I operate, which obligations bind me, where do I stand against them across sovereignty, resilience and cost, and what do I fund first?" It is one named CIO decision: **the sequenced regulatory-and-platform investment plan for the next 12 to 24 months**, with the cross-domain trade-offs visible. An example trade-off is a residency requirement that moves data, and so affects the cloud commitments FinOps IQ recommends.

**Buyer.**
- *Brief (pre-engagement):* the CIO, or a CISO or Chief Risk Officer in a regulated firm, during qualification. The consultant brings it to the first meeting.
- *Client page (in engagement):* the CIO who owns the plan, with the CRO, CFO and DPO as readers.
- *Commercial owner:* LTM Infra Tech Advisory. Portfolio review item 3.2, owner decision 4, recommended in PLAN.md as this phase.

**Edge over free alternatives (written down for area 1).**

| Alternative | What it gives | What Industry Posture adds |
|---|---|---|
| Hyperscaler compliance hubs and industry pages (AWS, Microsoft and Google compliance and industry offerings) | The provider's certifications per regime and its reference architectures | Applicability to *this* client, computed from rules with cited articles. It is vendor-neutral and covers several providers and on-premises estates. It shows the client's measured gaps, not the provider's attestations |
| Regulator self-assessment tools (for example the NHS DSPT, NCSC CAF self-assessment, CISA Cyber Resilience Review) | Depth on one regime | Several regimes across jurisdictions on one page, reconciled with the client's own sovereignty, resilience and cost results |
| GRC platforms with regulatory content libraries (commercial) | Obligation libraries and control mapping | No licence or implementation needed before the first conversation. It shows the cost and sovereignty consequences, which a GRC library does not model. The brief is usable in pre-sales |
| Big-four regulatory horizon publications (free PDFs) | Narrative on what is coming | Grades for this client's footprint, gaps measured by LTM's accelerators, and a sequenced roadmap tied to findings |

The USP, as an LTM heuristic: **the only view that joins applicability (Sovereign IQ and Resilience IQ registries) to measured posture (four accelerators) and to cost (FinOps IQ and Cost IQ) for one client, without a new questionnaire.** Everything above is about capability, not market share, so it needs no source. Any claim that a competitor "does not" do something is limited to what their free materials show, and V3 re-checks it before it appears in a client-facing text.

**Overlap.** None with another accelerator: Industry Posture asks no question and computes no score. It overlaps portfolio review 3.2, which it implements with the industry lens.

---

## 2. What Industry Posture is and is not

| It is | It is not |
|---|---|
| A read-only aggregation of registry applicability and each accelerator's own results | A new IQ accelerator or questionnaire (V-D2) |
| Context-driven: sector and jurisdictions select regimes, wording, published data and offerings | A score, an index, or a re-weighting of any accelerator's score (rule 1; GLOBAL-COVERAGE) |
| A list or count headline: "N regimes apply, M likely; K findings mapped to them" | A "compliance percentage" or "industry readiness score" |
| A reconciler: figures are shown as each accelerator computed them | A place where figures are recomputed, netted or combined (sovereignty cost to fix and FinOps value are never added or subtracted) |
| A reader of the registries | An owner of regulatory content: gaps go to the owning registry (section 10) |

**Headline rule (LTM heuristic, enforced by test).** Every number the brief or the page shows comes from one of these:
- a count over registry or index entries;
- a count over an accelerator's findings;
- a figure an accelerator's own result already traces (FinOps `Figure`, Sovereign IQ `costToFix`, report `Trace`).

The report checks fail on any other number (section 9).

---

## 3. The industry brief

### 3.1 Audience and use

- **Who reads it:** the CIO and the CRO or CISO of a prospect, given by the consultant before or at the first meeting. A consultant edition adds consultant-only items: S and P entries, the CIO challenge answers and the gap list.
- **What it holds:** no client data. One vertical, filtered to the jurisdictions the consultant picks (one or more of EU, UK, US, SG, AU, IN, HK, JP), and optionally to sectors within the vertical (for example insurance only).
- **Length:** layout `brief` in the report model, a masthead with no cover, about four pages for one jurisdiction and about six for three.

### 3.2 Sections and layout

| # | Section | Content | Source of every statement |
|---|---|---|---|
| 1 | Masthead and summary | Situation, issue and recommendation in at most four sentences. Example: "Banks in the EU and UK now face operational-resilience rules with tested recovery limits and supervision of critical ICT providers; the first step is a register of critical services and third parties." | Claims attached to the regimes in section 2; LTM recommendation labelled as such |
| 2 | What applies, and to whom | A table per jurisdiction. Columns: regime, grade, the entity condition in words ("if you are a PRA-regulated firm"), why (the registry reason quoted), dates (applies now / applies from), article. Then the horizontal regimes, listed once | Regulation index rows (typical-entity and sector-only tiers) and registry records with their claim IDs |
| 3 | Key dates | A dated timeline over the review date: what applies now and what applies later (for example CRA full application 11 Dec 2027; EHDS from 26 Mar 2027 once added) | Registry `dates` and `phaseIn` |
| 4 | What the rules aim at | Three to six risks in business terms (third-party concentration, untested recovery, data leaving jurisdiction, incident reporting clocks), each linked to the regimes that target it | Registry reasons and obligations (Resilience IQ `summary`), with claims |
| 5 | How LTM assesses it | For each applying regime: which accelerator measures it (Sovereign IQ controls in `requiredControls`, Resilience IQ `checks`) and what is not assessed | Registry `requiredControls`; Resilience IQ `checks` and `findingControls` |
| 6 | Published sector data | At most six figures, each with source, year, sample and region. Never labelled as an LTM benchmark (V-D8) | Claims register `market` entries (WS-S2) |
| 7 | How LTM can help | Offerings for the vertical (section 11), typed, with the regimes each serves | Offerings catalogue (WS-S5) |
| 8 | Coverage and method | Coverage statement (G3): markets covered and not covered, and the obligations known to be missing from the registries (the gap IDs in section 10). How applicability was derived. Registry versions and dates, not-legal-advice notice, counsel status | `report/coverage.ts`; index `generatedFrom`; gap list |

### 3.3 Jurisdiction filter and the two tiers

The brief reads the regulation index (section 6) for the vertical's profiles and the chosen jurisdictions.
- **Typical-entity grade first,** with its condition in words; the **sector-only grade** as the fallback line ("if you are not licensed, this is likely, confirm"). This avoids the EU bank case in which NIS2 "applies" from the sector alone, while DORA as sector-specific law makes it advisory for a licensed credit institution (preview R8).
- **Empty cells are "not assessed", never "nothing applies".** Where a vertical and jurisdiction pair has no sector-driven regime (for example HLS in Singapore, or any vertical in Japan), the brief says that LTM's registries do not yet hold that jurisdiction's sector rules and names the known gaps.
- Regimes graded `advisory` are shown under "Relevant frameworks and schemes" (for example SecNumCloud, C5, SEAL, FedRAMP), not under "Obligations".
- S or P rules appear only in the consultant edition. UNSOURCED rules never appear (the registry already marks them `consultantOnly`).

---

## 4. The client Industry Posture page

### 4.1 Sections

One page per `Engagement` (section 7), with an executive PDF and a backlog CSV.

| # | Section | Content |
|---|---|---|
| 1 | Executive summary | Situation (sector, jurisdictions, accelerators run and their dates); issue (counts: regimes applying, regimes likely, findings mapped to them, findings with a cross-domain dependency); recommendation (the first wave); the value and cost figures as each accelerator states them, side by side with their basis, never summed |
| 2 | What applies to you | Sovereign IQ's own `regimes[]` grades for this client where it has been run. Otherwise the regulation index for the Engagement's sector and jurisdictions, labelled "from your sector and footprint, not yet confirmed by an assessment" |
| 3 | Where you stand, by obligation | One row per applying regime: Sovereign IQ exposure RAG and the controls behind it; Resilience IQ status (section 4.2); the findings from any accelerator that the regime's controls name; what is not assessed |
| 4 | Cross-domain effects | The dependencies in section 4.3, each with the fields it reads and a plain statement of the consequence |
| 5 | Sequenced roadmap | The union of the accelerators' own roadmap items, ordered by each finding's own `startMonth`, with dependencies across accelerators added from section 4.3. No item is re-sized: effort, duration and cost are the owning accelerator's |
| 6 | How LTM can help | Offerings from each accelerator's `help[]`, de-duplicated by offering ID, plus the vertical offerings in section 11 where a regime applies and no accelerator has been run |
| 7 | Methodology, sources and coverage | Versions of every engine and registry read, assessment dates, coverage statement, assumption register (section 9) and the "How we calculated this" appendix |

### 4.2 How each accelerator's results map to the sector's obligations

| Accelerator | What the page reads (engine field) | How it maps to an obligation | Notes |
|---|---|---|---|
| Sovereign IQ 4.9.0 | `regimes[]` (grade, rule, reason, claims, verification); `exposure.regimes[]` (regime, grade, `rag`, `controls[]`); `findings[]` (`regimes[]`, `control`, `severity`, `startMonth`, `durationMonths`, `dependsOn`, `cost`); `costToFix`; `jurisdictions` | Direct: each finding already lists the regimes that require its control, and `exposure.regimes[]` gives the per-regime status | The page reuses Sovereign IQ's own wording. A regime graded `likely_confirm` keeps that grade |
| Resilience IQ (current engine) | `score`, `rating`, `criticalExposure`, `gapRegister[]`, `roadmap[]`, `mandatoryControls[]` | The obligations registry links each obligation to `findingControls` (RES.*), but the current engine does not evaluate obligations (GLOBAL-COVERAGE: "not in the report yet"). Until RQ6, the page lists each Resilience IQ obligation that applies as **"applies; status not assessed by this edition"** and shows the posture headline beside it. It never computes the obligation's `checks` itself | When RQ6 lands, the page reads the engine's obligation results and nothing else changes |
| FinOps IQ 3.6.3 | `value.totals` (conservative, expected, upper `Figure`s); `value.levers[]` (`id`, `startMonth`, `status`); `findings[]`; `facts.footprint` (providers, scopes); `help[]` | FinOps findings carry no regime. They map to obligations only through the cross-domain effects in 4.3 | Value figures are shown with FinOps IQ's own range and notice ("indicative, not a savings commitment") |
| Cost IQ 11.5.0 | Result dimensions and findings; `finopsSummaryJson` (existing link) | No regime. Context for cost of compliance (section 4.3 X6) | Coverage statement: Cost IQ assesses no regulatory obligation (GLOBAL-COVERAGE) |
| Cloud IQ, Strategy IQ | Not read (PLAN.md: context only until their CIO-readiness phases) | — | Cloud IQ sector medians are unsourced and never shown (rule 4) |

### 4.3 Cross-domain effects to show

Each effect is a **dependency statement, not a number**, unless an accelerator already computes the number. None of them computes a sovereignty premium or a compliance cost: there is no published source with a stated method and sample that would support one (UNSOURCED; it would need published price data per sovereign offering and region). The page states the dependency and leaves sizing to the accelerators.

| # | Effect (what the CIO sees) | Fires when (engine fields) | Shown as |
|---|---|---|---|
| X1 | **A residency or sovereignty requirement will move data, so do not lock in commitments on the spend that moves** | Sovereign IQ `advisory.placement[]` with `status == 'move'` for a data class on a provider; and FinOps IQ `value.levers[id=LEV-01]` (commitment discounts) `status == 'quantified'` with `facts.footprint.publicCloudProviders` including that provider | "Sovereign IQ finds {class} data must move off {provider} standard regions (finding {id}, start month {m}). FinOps IQ's commitment lever starts in month {n}: size commitments on the spend that stays." The roadmap adds a dependency: the move finding comes before the commitment lever. Months are the engines' own traced figures |
| X2 | **Sovereign landing zone and FinOps allocation share one tagging and account model** | Sovereign IQ finding on `SOV.RES.REGION_LOCK` or `SOV.DATA.MAP`; FinOps IQ finding on capability `ALLOCATION` | One combined roadmap item note: "design the tagging and account structure once" (LTM heuristic) |
| X3 | **Exit and concentration duties versus long commitments** | Sovereign IQ `controls[]` `SOV.EXIT.PLAN` or `SOV.CONC.PROVIDER` below full and a regime that requires them in scope (DORA, UK CTP, APRA CPS 230, MAS); FinOps LEV-01 quantified | "Commitment terms should match the exit plan's assumptions." No number |
| X4 | **Tested recovery requirements raise run cost** | Resilience IQ `preferredPattern` (for example multi-region or active-active) and an applying resilience obligation (Resilience IQ `EU_DORA.BC_TESTING`, `UK_OPRES` impact tolerances); FinOps IQ `value.spend` present | "The resilience pattern recommended will change the spend base FinOps IQ sized; re-run FinOps IQ after the pattern is chosen." No premium shown |
| X5 | **Data-transfer findings on both sides** | Sovereign IQ `facts['derived.personal_transfer'] == true` or a finding on `SOV.XFER.BASIS`; FinOps IQ `value.levers[id=LEV-08]` (data transfer) | Linked findings: a placement change can remove a transfer and egress at once |
| X6 | **Cost IQ and FinOps IQ disagree on cloud spend** | Cost IQ `finopsAssessmentId` set and its `finopsSummaryJson` version differs from the FinOps result now linked | A reconciliation warning (the existing CQ3b link), not a figure |
| X7 | **AI obligations and AI cost** | Sovereign IQ `regimes[EU_AI_ACT].grade` applies or likely, or a finding on `SOV.AI.DATA_LOCATION`; FinOps `value.levers[id=LEV-10]` or scope `ai_api` | "AI workloads appear in both: place them before optimising them" |
| X8 | **Incident-reporting clocks need detection that works** | Sovereign IQ finding on `SOV.IR.REPORTING` with a regime that sets a clock (NIS2, DORA, NYDFS 500, and others in registry); Resilience IQ gap on detection or response | Linked findings; the clock is quoted from the registry with its claim |

Each effect is a rule in a versioned file, `cross-domain.json` (V5), with its trigger written in the Sovereign IQ condition language over a namespaced fact view (`sov.*`, `fin.*`, `res.*`, `cost.*`). A test asserts that every field the file names exists in each engine's result type. An effect fires only when every accelerator it names has been run.

### 4.4 When an accelerator has not been run

| Case | What the page shows |
|---|---|
| Sovereign IQ not run | Section 2 uses the regulation index for the Engagement's sector, jurisdictions and entity flags, under the label "From your sector and footprint; an assessment confirms it". Section 3 shows each regime with "status not assessed". "How LTM can help" adds `OFF.SOV.ASSESS` (route) |
| Resilience IQ not run | Applying Resilience IQ obligations show "not assessed". X4 and X8 do not fire. `REF.RESILIENCE_IQ` route shown |
| FinOps IQ not run | No value figures. X1, X3, X5 and X7 show only the sovereignty side, with "FinOps IQ would size the commitment and transfer levers" |
| Cost IQ not run | X6 does not fire; nothing else changes |
| An assessment is older than its registry or engine | Shown with its own date and version and a "re-run to refresh" notice. It is never re-evaluated silently |
| Two assessments of one accelerator on the Engagement | The latest completed one is used; the others are listed |
| No assessment at all | The page is the industry brief for the Engagement's sector and jurisdictions, plus the Engagement header |

In every case the page shows **which accelerators were run, when, and on which engine version**. An effect that needs a missing accelerator is listed under "Not assessed", so absence never reads as "no issue".

---

## 5. Shared sector taxonomy and crosswalk

### 5.1 Principles

1. **Keep every accelerator's own question** (V-D3). Sovereign IQ A3, FinOps IQ SC-07, Cost IQ CORE-02 and Cloud IQ's sector label stay as they are, with their stored values and their uses. No accelerator reads the shared taxonomy, and no score changes.
2. **One shared list, two levels:** vertical, then sector. Sector boundaries follow NIS2 Annexes I and II where one exists, because the regulation index has to line up with the registry's sector predicates. This is an LTM heuristic: the most detailed legal sector list in the covered markets, which A3 already cites.
3. **Every source option maps** (the V1 test fails on an unmapped option or a sector no row reaches). A mapping has a precision: `exact`, `source_narrower`, `source_broader` (the consultant chooses between candidates), `partial` (overlaps another sector or vertical), or `none`.
4. **The sector lives once, on the Engagement** (section 7), and the consultant confirms it. Accelerator answers pre-fill it and never override it.
5. **Regulations come from Sovereign IQ's own A3 answer when Sovereign IQ has been run,** not from the crosswalk. The crosswalk feeds the regulation index profiles, the brief filter, published data and offerings.

### 5.2 Taxonomy (version 0.1.0)

25 sectors in 9 verticals. Four verticals are in scope; the other five are named in the coverage statement as not covered.

| Vertical | Coverage | Sectors (shared IDs) |
|---|---|---|
| Banking, financial services and insurance (BFSI) (`bfsi`) | in scope | `banking`, `capital_markets`, `insurance`, `payments_fintech` |
| Healthcare and life sciences (`hls`) | in scope | `healthcare_provider`, `life_sciences` |
| Public sector (`public_sector`) | in scope | `public_administration`, `education_research` |
| Telecom, energy and manufacturing (`tem`) | in scope | `telecom`, `energy`, `water_waste`, `manufacturing`, `chemicals`, `food_agri`, `natural_resources`, `space` |
| Retail and consumer (`retail_consumer`) | not covered | `retail_consumer` |
| Technology, digital services and media (`technology_media`) | not covered | `digital_infrastructure_cloud`, `ict_managed_services`, `software_saas`, `digital_platforms`, `media_entertainment` |
| Professional services (`professional_services`) | not covered | `professional_services` |
| Transport, logistics and postal (`transport_logistics`) | not covered | `transport`, `postal_courier` |
| Other or not stated (`other`) | not covered | — |

Full definitions and the legal basis of each boundary are in `packages/engine-core/src/industry-posture/sector-taxonomy.json` (`sectors[].definition`, `basis`).

**Placement choices for the owner (VQ-3):**
- education and research are under public sector;
- utilities, chemicals, food, natural resources and space are under telecom, energy and manufacturing, because they share critical-infrastructure regulation;
- transport is a named, not-covered vertical;
- cloud and managed-service providers are under "technology", not covered. They appear in Industry Posture as *suppliers* to the four verticals (DORA ICT third parties, UK CTP, FedRAMP), not as a vertical.

### 5.3 Crosswalk (61 rows: 58 current, 3 proposed)

Generated from the source files (V0 `sector-crosswalk.json`; since V1 `packages/engine-core/src/industry-posture/crosswalk.json`, where the `proposed` rows below are `current` and FinOps IQ `telecom_media` is `retired`). Each row's `sourceOptionId` is the value the accelerator stores. For Sovereign IQ A3, `regulatoryUse` in the JSON lists every predicate, applicability rule and question trigger that reads the value; V1 regenerates it and the test fails on drift.


**Sovereign IQ A3 `org.sector`** (23 current options; `packages/engine-core/src/accelerators/sovereign-iq/v4/question-bank.json`)

| Source option ID | Label | Status | Shared vertical | Shared sector | Precision | Candidates |
|---|---|---|---|---|---|---|
| `banking` | Banking (credit institutions) | current | `bfsi` | `banking` | exact | — |
| `financial_market_infra` | Financial market infrastructure (trading venues, central counterparties) | current | `bfsi` | `capital_markets` | source narrower | — |
| `insurance` | Insurance and pensions | current | `bfsi` | `insurance` | exact | — |
| `other_financial` | Payments, e-money, investment, crypto-assets and other financial services | current | `bfsi` | `payments_fintech` | partial | `capital_markets` |
| `energy` | Energy | current | `tem` | `energy` | exact | — |
| `transport` | Transport | current | `transport_logistics` | `transport` | exact | — |
| `health` | Healthcare providers, pharmaceutical and medical-device manufacturing | current | `hls` | — | source broader | `healthcare_provider`, `life_sciences` |
| `water` | Drinking water and waste water | current | `tem` | `water_waste` | source narrower | — |
| `digital_infrastructure` | Digital infrastructure (cloud, data centres, CDN, DNS, trust services, telecoms) | current | `technology_media` | `digital_infrastructure_cloud` | partial | `telecom` |
| `ict_service_management_b2b` | Managed IT or managed security services for other businesses | current | `technology_media` | `ict_managed_services` | exact | — |
| `public_administration` | Public administration | current | `public_sector` | `public_administration` | exact | — |
| `space` | Space | current | `tem` | `space` | exact | — |
| `postal` | Postal and courier | current | `transport_logistics` | `postal_courier` | exact | — |
| `waste_management` | Waste management | current | `tem` | `water_waste` | source narrower | — |
| `chemicals` | Chemicals | current | `tem` | `chemicals` | exact | — |
| `food` | Food production and distribution | current | `tem` | `food_agri` | exact | — |
| `manufacturing_critical` | Manufacturing of medical devices, electronics, electrical equipment, machinery or vehicles | current | `tem` | `manufacturing` | partial | `life_sciences` |
| `digital_providers` | Online marketplaces, search engines or social networks | current | `technology_media` | `digital_platforms` | exact | — |
| `research` | Research organisations | current | `public_sector` | `education_research` | source narrower | — |
| `professional_services` | Professional, consulting or IT services that are not managed IT services | current | `professional_services` | `professional_services` | exact | — |
| `retail_consumer` | Retail and consumer | current | `retail_consumer` | `retail_consumer` | exact | — |
| `other` | Other | current | `other` | — | none | — |
| `unknown` | Not sure | current | `other` | — | none | — |
| `telecom` | Telecommunications (fixed, mobile and satellite networks and services) | proposed | `tem` | `telecom` | exact | — |

**FinOps IQ SC-07 `org.sector` (`SECTORS`)** (12 current options; `packages/engine-core/src/accelerators/finops-iq/v3/contract.ts (SECTORS); labels in v3/public-schema.ts`)

| Source option ID | Label | Status | Shared vertical | Shared sector | Precision | Candidates |
|---|---|---|---|---|---|---|
| `banking` | Banking | current | `bfsi` | `banking` | exact | — |
| `insurance` | Insurance | current | `bfsi` | `insurance` | exact | — |
| `capital_markets` | Capital markets | current | `bfsi` | `capital_markets` | exact | — |
| `public_sector` | Public sector | current | `public_sector` | — | source broader | `public_administration`, `education_research` |
| `healthcare` | Healthcare | current | `hls` | — | source broader | `healthcare_provider`, `life_sciences` |
| `retail` | Retail | current | `retail_consumer` | `retail_consumer` | exact | — |
| `manufacturing` | Manufacturing | current | `tem` | — | source broader | `manufacturing`, `chemicals`, `food_agri`, `life_sciences` |
| `telecom_media` | Telecoms and media | current | `tem` | `telecom` | partial | `media_entertainment` |
| `technology_saas` | Technology and SaaS | current | `technology_media` | — | source broader | `software_saas`, `digital_infrastructure_cloud`, `ict_managed_services`, `digital_platforms` |
| `energy_utilities` | Energy and utilities | current | `tem` | — | source broader | `energy`, `water_waste` |
| `professional_services` | Professional services | current | `professional_services` | `professional_services` | exact | — |
| `other` | Other | current | `other` | — | none | — |
| `telecom` | Telecoms | proposed | `tem` | `telecom` | exact | — |
| `media_entertainment` | Media and entertainment | proposed | `technology_media` | `media_entertainment` | exact | — |

**Cost IQ CORE-02** (15 current options; `packages/engine-core/src/accelerators/cost-iq/canon/config/source/questions.json`)

| Source option ID | Label | Status | Shared vertical | Shared sector | Precision | Candidates |
|---|---|---|---|---|---|---|
| `BANKING_FINANCIAL_SERVICES` | Banking / Financial Services | current | `bfsi` | — | source broader | `banking`, `capital_markets`, `payments_fintech` |
| `INSURANCE` | Insurance | current | `bfsi` | `insurance` | exact | — |
| `HEALTHCARE_LIFE_SCIENCES` | Healthcare / Life Sciences | current | `hls` | — | source broader | `healthcare_provider`, `life_sciences` |
| `MANUFACTURING` | Manufacturing | current | `tem` | — | source broader | `manufacturing`, `chemicals`, `food_agri`, `life_sciences` |
| `RETAIL_CONSUMER` | Retail / Consumer | current | `retail_consumer` | `retail_consumer` | exact | — |
| `ENERGY_UTILITIES` | Energy / Utilities | current | `tem` | — | source broader | `energy`, `water_waste` |
| `TELECOM` | Telecommunications | current | `tem` | `telecom` | exact | — |
| `TECHNOLOGY` | Technology | current | `technology_media` | — | source broader | `software_saas`, `digital_infrastructure_cloud`, `ict_managed_services`, `digital_platforms` |
| `TRAVEL_TRANSPORTATION` | Travel / Transportation | current | `transport_logistics` | `transport` | partial | `retail_consumer` |
| `PUBLIC_SECTOR` | Public Sector | current | `public_sector` | — | source broader | `public_administration`, `education_research` |
| `PROFESSIONAL_SERVICES` | Professional Services | current | `professional_services` | `professional_services` | exact | — |
| `EDUCATION` | Education | current | `public_sector` | `education_research` | source narrower | — |
| `MEDIA_ENTERTAINMENT` | Media / Entertainment | current | `technology_media` | `media_entertainment` | exact | — |
| `NATURAL_RESOURCES` | Natural Resources / Mining and Metals | current | `tem` | `natural_resources` | exact | — |
| `OTHER` | Other | current | `other` | — | none | — |

**Cloud IQ sector label** (8 current options; `packages/engine-core/src/accelerators/cloud-iq/knowledge-base.json (benchmarks)`)

| Source option ID | Label | Status | Shared vertical | Shared sector | Precision | Candidates |
|---|---|---|---|---|---|---|
| `BFSI (Banking & Financial Services)` | (same) | current | `bfsi` | — | source broader | `banking`, `capital_markets`, `insurance`, `payments_fintech` |
| `Public Sector & Government` | (same) | current | `public_sector` | — | source broader | `public_administration`, `education_research` |
| `Healthcare & Life Sciences` | (same) | current | `hls` | — | source broader | `healthcare_provider`, `life_sciences` |
| `Retail & Consumer Goods` | (same) | current | `retail_consumer` | `retail_consumer` | exact | — |
| `Manufacturing & Industrial` | (same) | current | `tem` | — | source broader | `manufacturing`, `chemicals`, `food_agri`, `natural_resources` |
| `Telecom & Media` | (same) | current | `tem` | `telecom` | partial | `media_entertainment` |
| `Energy & Utilities` | (same) | current | `tem` | — | source broader | `energy`, `water_waste` |
| `Other` | (same) | current | `other` | — | none | — |

**The new telecom value (V-D3).**
- *Sovereign IQ A3* gains `telecom`, labelled "Telecommunications (fixed, mobile and satellite networks and services)", and `digital_infrastructure` drops "telecoms" from its label. This is not cosmetic: today a telecoms operator choosing `digital_infrastructure` is told UK NIS "likely, confirm", but telecoms providers under Communications Act ss.105A–C are outside the NIS duties (preview R1; S).
- V1 adds `telecom` to the `nis2_annex_i` predicate (NIS2 Annex I sector 8 includes public electronic communications), to `AU_SOCI.2` (SOCI covers communications; S) and to the B3 trigger. It is kept out of `UK_NIS.2`.
- Context only, no score change. The golden files change only for archetypes whose A3 changes.
- *FinOps IQ SC-07* already has `telecom_media`, which spans two verticals. Recommended (VQ-2, option A): add `telecom` and `media_entertainment`, and stop offering `telecom_media` while keeping it valid for saved assessments (crosswalk: partial, candidates `media_entertainment`).
- *Cost IQ CORE-02* already has `TELECOM` (exact). *Cloud IQ*'s "Telecom & Media" stays partial.

### 5.4 Resolving a client's sector

1. On Engagement create, the consultant picks the shared vertical and sector.
2. If an assessment linked to the Engagement has a sector answer, the page shows the crosswalk result next to the Engagement value:
   - `exact` and `source_narrower` rows pre-fill the value;
   - `source_broader` and `partial` rows offer their candidates;
   - a conflict, such as Sovereign IQ A3 `insurance` against Engagement `banking`, is a consultant-visible warning, never silently resolved.
3. The brief and page then use the Engagement sector to choose profiles in the regulation index, published data and offerings. When Sovereign IQ has been run, they use its own `regimes[]` grades.

---

## 6. Regulation index

### 6.1 Derivation (V-D4: no hand tags)

The index answers "which regimes apply to vertical V in jurisdiction J, and on what condition?" It is computed, never typed:

1. **Profiles** (`profiles.json`, versioned and schema-checked) give, for each shared sector:
   - a representative Sovereign IQ answer set: A3 value from the crosswalk; large group; entity and people in J; AWS and Azure; internal AI use;
   - per jurisdiction, the *typical-entity* answers (B1 flags, B2 special type, B3 critical-infrastructure regimes) and a signed reason for each.
2. **Run.** For each profile × jurisdiction × tier (sector only; typical entity) and a neutral baseline (sector `other`, no flags):
   - call `evaluateSovereignIqV4` in workshop mode on the build date and read `regimes[]`;
   - for each Resilience IQ record, take the Sovereign IQ grade (`source: sovereign_registry`) or run its own rules with the exported `evaluateCondition` over the same `facts` and registry predicates (`source: resilience_record`).
   
   This uses the engines' own evaluators. Industry Posture holds no copy of any rule.
3. **Classify.** A regime is *sector-driven* when either tier's grade is above the baseline's. Otherwise it is horizontal.
4. **Write** `regulation-index.json` (schema `regulation-index.schema.json`). Every entry carries the rule that fired, its verification status and its claims, so the brief can cite and filter S, P and UNSOURCED entries.

The V0 run of exactly this method is in `regulation-index-preview.md`: 314 rows, 9 profiles, 8 jurisdictions.

### 6.2 CI tests (V1 gate)

| Test | Fails when |
|---|---|
| **Drift** | Rebuilding the index from the current registries, engine and profiles gives a different `regulation-index.json` from the committed one. A registry PR that moves a sector's regimes must ship the regenerated index, and the golden diff shows the change in sector terms |
| **Coverage** | A sector value in A3 (other than `other` and `unknown`) has no profile, or a shared sector in an in-scope vertical has no profile |
| **Dead sector rule** | A registry rule or predicate that reads `org.sector` fires for no profile in any jurisdiction |
| **Crosswalk sync** | A source option has no crosswalk row; a row's `regulatoryUse` differs from the rules that read that value; a row names a sector not in the taxonomy |
| **Brief sync** | A brief section lists a regime not in the index for its vertical and jurisdictions, or omits a sector-driven one |

### 6.3 Regimes whose rules cannot express a sector, and the minimal fix

V-D4 allows a `sectors` field only where a rule cannot express the sector. I found **no regime that needs a new `sectors` field**: every defect below is fixed inside the existing condition language. Each fix is rule data only; `sovereignty-compliance-lead` or `resilience-lead` reviews it.

| Regime | Problem | Minimal fix |
|---|---|---|
| `UK_NIS` (rule 2), `AU_SOCI` (rule 2), predicate `nis2_annex_i`, B3 trigger | Telecoms cannot be expressed: A3 has no telecom value, and `digital_infrastructure` mixes telecoms with cloud and DNS, so UK NIS fires wrongly for telecoms (preview R1) | Add A3 `telecom` (V-D3). List it in `nis2_annex_i`, `AU_SOCI.2` and the B3 trigger, but not in `UK_NIS.2` |
| `EU_CSF_SEAL` (1), `FR_SECNUMCLOUD` (1), `DE_C5` (2) | Public sector is expressed only through the B1 flag, so the sector answer `public_administration` alone does not trigger them (R3) | Make each flag test `any: [ent.flags includes public_sector_body, org.sector eq public_administration]` |
| `HK_HKMA` | No sector-only rule: banking in Hong Kong is invisible to a brief (R4) | Add a rule: `likely_confirm` when HK establishment and `org.sector in [banking]` |
| `UK_PRA_SS2_21` | Flag only; inconsistent with `UK_OPRES.3` (R5) | Add a rule: `likely_confirm` when UK establishment and `org.sector in [banking, insurance]` |
| `US_FEDRAMP` | Flag only. A cloud supplier with sector `ict_service_management_b2b` and a US entity gets nothing without the flag | Leave as is (a FedRAMP duty depends on selling to federal agencies, not on sector). The brief for the public-sector supplier profile uses the typical-entity tier. No fix |
| `US_HIPAA`, `IN_RBI_PAYMENT`, `US_FFIEC_BCM` | Sector expressed; fine | — |
| `IN_RBI_PAYMENT` and India banking | No Indian banking regime and no B1 flag for an RBI-regulated bank (R6) | Content gap G-BFSI-1, with a new flag `in_rbi_regulated_entity` |
| Resilience IQ `US_FFIEC_BCM.1` | Reads `us_federal_banking_supervised`, which no Sovereign IQ question sets (R14) | Add the value to B1, or have the Engagement's `entityFlags` carry it (section 7.2) |

## 7. The `Engagement` data model (V4)

### 7.1 Fields

The schema is `engagement.schema.json`. The Amplify model follows the existing assessment models.

| Field | Type | Notes |
|---|---|---|
| `engagementId` | string, identifier | Server-generated UUID |
| `clientName` | string, required | Display only; never a join key (V-D6) |
| `ownerEmail` | string, required | From the caller's token on create, like `respondentEmail` today. The only personal data on the record (WS-S6 minimisation) |
| `status` | `active` or `archived` | |
| `sectorJson` | JSON string | `{ vertical, sector, confirmedAt, derivedFrom? }`, where `derivedFrom` names the crosswalk row and assessment that pre-filled it |
| `jurisdictionsJson` | JSON string | `{ hq, entities[], peopleIn[], eeaMemberStates[], usStates[] }`, in Sovereign IQ zone codes |
| `entityFlagsJson`, `ciRegimesJson` | JSON string | Optional. Sovereign IQ B1 and B3 values, so the page can show typical-entity regimes before Sovereign IQ runs |
| `currency`, `reportLocale`, `dataProvidedBy` | string | G4; portfolio review 3.4; report meta |
| `consultantNotes` | string | Consultant-only |
| `createdAt`, `updatedAt`, `archivedAt` | datetime | |
| `expiresAt` | integer | Time to live (section 7.4) |
| `deletedAt`, `deletedBy`, `deletionReason` | | Soft delete, as Cost IQ WP3 |

### 7.2 How the assessments reference it

- Add one optional field, **`engagementId: a.string()`**, to `FinOpsIqAssessment`, `SovereignIqAssessment`, `CostIqAssessment` and `ResilienceAssessment`, each with a secondary index on `engagementId`. The Engagement does not store a list of assessments; the page queries the four indexes.
- **Link and unlink** go through each accelerator's existing manage Lambda: a new action `link_engagement`. The Lambda checks that the caller can access *both* records (rule in 7.3) and records the change in the assessment's activity history.
- `clientName` and `clientSector` stay on each assessment for compatibility. The page shows a consultant warning when an assessment's `clientName` differs from the Engagement's.
- **Precedence of facts.** A linked Sovereign IQ assessment's own answers (A1 to A7, B1 to B3) win over the Engagement's `jurisdictions` and `entityFlags`. A difference is shown, never merged. Resilience IQ REG-02 values are read the same way.
- **Existing link.** Cost IQ's `finopsAssessmentId` stays. When both are linked to one Engagement, the page checks they agree (X6).
- **Migration.** None needed. Unlinked assessments keep working. A consultant can attach existing assessments to a new Engagement: the server offers matches by exact `clientName` for the same owner, and a person confirms each one.

### 7.3 Access control (in line with the existing per-owner rules)

- The model's schema-level authorisation is `allow.group('Admin').to(['read'])` plus `allow.resource(manageEngagementFunction)`. This is the pattern `FinOpsIqAssessment` and `SovereignIqAssessment` use: the browser never reads the table directly.
- A new `manage-engagement` Lambda applies the shared `canAccess(event, item.ownerEmail)` from `_shared/resilience-data`: the owner or an Admin can read, update, archive or delete. Create requires the Consultant or Admin group.
- **Linking** needs `canAccess` on the Engagement *and* on the assessment. The page's read needs `canAccess` on the Engagement, and **each linked assessment is filtered by its own `canAccess`**: an Admin sees all, and an owner sees only assessments they own. A finding from an assessment the caller cannot open never reaches the page or its PDF.
- **Client editions** follow each accelerator's own client-view rules (Sovereign IQ `client-view.ts`, FinOps IQ public schema). Consultant-only fields stay consultant-only.
- Sharing an Engagement across consultants is not in V4. The current model has a single owner, and adding delegates is an owner decision (VQ-6).

### 7.4 Retention (in line with WS-S6)

- `expiresAt` is set to **24 months after the last change** (the same `RETENTION_MONTHS` constant FinOps IQ uses, `finops-iq/v3/retention.ts`). DynamoDB time to live deletes the record.
- A change to a linked assessment also refreshes the Engagement's `expiresAt`, so an Engagement never expires before the assessments it joins. Deleting an Engagement never deletes its assessments: they keep their own retention, and their `engagementId` is cleared by `retention-sweep`.
- `retention-sweep` gains an Engagement backfill (records without `expiresAt`) and the orphan clean-up above. The data notice and privacy page name the Engagement record, and the transfer impact assessment adds it. It holds client organisation data and one consultant email, and no respondent personal data.
- Generated PDFs and CSVs are not stored. They are rendered on request, as the existing report services do.

## 8. Outputs on the existing report framework

All three come from one server-side builder per output, producing a `ReportDocument` (`report/model.ts`). Screen, PDF and CSV cannot drift: every number is a traced segment, and the report checks (`report-checks`) run on each.

| Output | Built as | Notes |
|---|---|---|
| **Industry brief PDF** | `ReportDocument` with `meta.layout = 'brief'`, `product = 'Industry Posture'`; sections as 3.2 | Rendered by `renderPdf`. Coverage block from `jurisdictionCoverage()`, with the assessed set read from the index. Client and consultant editions (`meta.view`). No client name: `meta.client` reads "Pre-engagement brief". Served by a new `industry-brief` report function or a route on `reports-service` |
| **Client page PDF** | Full `ReportDocument` (cover, contents, appendices) with sections as 4.1 | Appendix A "How we calculated this" lists every traced number with its engine field (for example `sov:costToFix.total[0]`, `fin:value.totals.expected.netRunRate`). Appendix B is the assumption register; Appendix C, sources and registry versions. Each accelerator's figure keeps its own trace, prefixed by accelerator |
| **Backlog CSV** | `Backlog` via `toCsv()` | One row per roadmap item, merged from the accelerators. Columns: ID, accelerator, finding ID, regimes, severity, owner role, start month, duration, depends on (cross-accelerator dependencies included), playbook entry IDs, offering ID. No value or cost columns beyond the owning accelerator's own |

A new `report-checks` accelerator entry, `industry-posture`, adds three checks:
- no number without a trace to an accelerator field, the index, or a count;
- no figure that combines figures from two accelerators;
- every regime row has a claim, and no S or P row appears in a client edition.

---

## 9. Scorecard area 13 and the CIO challenge

### 9.1 How (a) to (g) are met

| Area 13 | Industry brief | Client page | Automated test (V3 / V5) |
|---|---|---|---|
| (a) Every number traces | Its only numbers are counts over index entries (for example "4 regimes apply in the UK") and dates from the registry. Each count is a traced segment over `index:entries[...]` | Counts over registry or findings; every money or month figure is the owning accelerator's traced figure, shown with its own field path (`sov:...`, `fin:...`, `cost:...`) in Appendix A | Trace test: every traced segment resolves to the index, a registry record or an engine result field and re-formats to the shown text (existing `report-checks` mechanism) |
| (b) Assumption register | Assumptions: the profile set (which entity a "typical bank" is), the review date, and the baseline used to call a regime sector-driven. Each is an `ASM-IND-*` entry with basis (LTM heuristic and reasoning), confidence and what changes if it is wrong | The brief's assumptions, plus each accelerator's own register entries carried by reference, and the cross-domain rules (`cross-domain.json`, LTM heuristic) | The register check fails on an `ASM-IND` ID used in a document but absent from the register, or one without basis |
| (c) Ranges, conservative, net, phased, never guaranteed | No value figures | Industry Posture adds no value figure. FinOps IQ ranges and Sovereign IQ cost-to-fix ranges are shown exactly as their engines produce them, with their notices; they are never summed or netted | Inflation guard: fails on any money figure whose trace is not an accelerator field, and on any figure derived from two accelerators |
| (d) No inflation | n/a (no value) | No new lever; no double counting possible because nothing is combined. X1 to X8 are statements, not amounts | Same guard; and a reconciliation test that each figure equals the one in the accelerator's own report for the same assessment |
| (e) Delivery-grade roadmap | Not a roadmap: "first steps" only, each labelled as an LTM recommendation | Roadmap items keep each accelerator's owner role, start month, duration, dependencies, milestone, KPI and risk. Industry Posture adds only cross-accelerator dependencies (X1 to X5), each citing its rule | Test: every item traces to a finding ID; every added dependency names a `cross-domain.json` rule |
| (f) Consulting-grade presentation | Executive summary (situation, issue, recommendation), citations per row, method and coverage, version, registry dates, "data provided by: LTM registries", not-legal-advice notice, counsel status | Same, plus "data provided by" from the Engagement, assessment dates and engine versions | Existing report checks: banned-phrase lint, required sections, version and date present |
| (g) CIO challenge test | Ten questions in 9.2, each answered from the brief's own pages | Ten questions in 9.3 | V3 and V5 gates: the practice lead re-runs the test on generated samples, records answered / partly / not, and any "not" is a finding |

### 9.2 Ten hardest CIO questions for an industry brief

| # | Question | Where the brief answers it |
|---|---|---|
| 1 | "On what basis do you say this regulation applies to us? Which article?" | Section 2: each row quotes the registry reason, article and claim; the grade says applies, likely (confirm) or advisory; the entity condition is in words |
| 2 | "Is this legal advice, and has a lawyer checked it?" | Section 8 notice: not legal advice; counsel-review status and date; S and P entries are consultant-only |
| 3 | "What applies to us that you have *not* listed?" | Section 8 coverage: markets not covered, verticals not covered, and the named missing obligations (gap IDs) for this vertical and jurisdiction |
| 4 | "My counsel says NIS2 applies to our bank. Why do you say advisory?" | Section 2: the DORA-as-sector-specific-law reason from `EU_NIS2.7`, and the sector-only line underneath ("if you are not a licensed credit institution, it applies") |
| 5 | "How current is this? Rules change every quarter." | Section 3 and the masthead: review date; registry `statusAsOf` per regime; pending items (for example the UK Cyber Security and Resilience Bill, CIRCIA) marked as pending with their stage |
| 6 | "Are these market figures about firms like us? Who measured them?" | Section 6: source, year, sample and region for every figure; "not an LTM benchmark" stated |
| 7 | "What will compliance cost us?" | Partly: the brief says it does not estimate cost without an assessment, and that Sovereign IQ's cost-to-fix and FinOps IQ's value model give ranges once run. This is a deliberate partial |
| 8 | "Why not just use our cloud provider's compliance pages?" | Section 5: applicability is computed from your footprint across all providers and on-premises; provider attestations are not a client's compliance. One sentence, no competitor claims |
| 9 | "Which of these carry real penalties?" | Section 2 consultant edition: maximum penalty from the registry, labelled "cap, not expected fine" (the Sovereign IQ convention). Client edition: the same where counsel has cleared it |
| 10 | "If I only do one thing this year, what is it, and why?" | Summary: the recommendation, labelled LTM recommendation, with the regimes it serves and the date that drives it |

### 9.3 Ten hardest CIO questions for a client page

| # | Question | Where the page answers it |
|---|---|---|
| 1 | "You say nine regimes apply. We are not a credit institution under CRR. Prove it." | Section 2: each grade shows the answer it came from (Sovereign IQ fact and rule ID) and how to change it. `likely_confirm` items are flagged "confirm with counsel" |
| 2 | "Sovereignty fixes cost X and FinOps saves Y. So what is the net?" | Section 1 and Appendix A: the figures have different bases (cost of work versus run-rate value) and are never netted. Each is shown with its own range and notice |
| 3 | "On what basis is the FinOps saving?" | Appendix A carries FinOps IQ's own trace, cap and assumption IDs; the page links to the FinOps IQ report of the same assessment |
| 4 | "Why must we move data before buying commitments? What if the regulator accepts what we have?" | Section 4, X1: the dependency cites the Sovereign IQ finding, its regime grade and its start month. If the grade is `likely_confirm`, the item reads "decision: confirm with counsel before committing" |
| 5 | "Are we compliant with DORA's testing rules?" | Section 3: if Resilience IQ has not been run, or before RQ6, "status not assessed by this edition". Never implied compliant |
| 6 | "Who owns each action and when is it done?" | Section 5: owner role, start month, duration, milestone and KPI from the owning accelerator; cross-accelerator dependencies named |
| 7 | "Do these numbers match the individual reports you gave us?" | Methodology: the reconciliation statement ("each figure equals the figure in the {accelerator} report of {date}"), enforced by test |
| 8 | "What do you store about us, where and for how long?" | Methodology and data notice: the Engagement holds client organisation facts and one consultant email; hosted as stated in the platform notice; deleted 24 months after the last change |
| 9 | "Is 'How LTM can help' a sales pitch?" | Section 6: each offering lists the findings and regimes it serves and its type. No partner claims; generic practice names; indicative scope only in the consultant SOW draft |
| 10 | "What changes if our sector or footprint answer is wrong?" | Section 2: for each `likely_confirm` or sector-only grade, the answer that would change it (from the rule). The Engagement shows the consultant-confirmed sector and any conflicting accelerator answer |

---

## 10. Content gaps by vertical

**How to read this.** Each gap is a regulation or obligation missing from the registries. It gives:
- the official source URL;
- the registry it belongs in (owner: `sovereignty-compliance-lead` for Sovereign IQ, `resilience-lead` for Resilience IQ);
- the applicability it needs, written in the condition language (new B1 flags or B3 values are proposed where no fact can express it);
- priority;
- verification status (section 0.1).

None of these is V: eur-lex and legislation.gov.uk were not reachable (section 0.1). **V2 drafts each entry with claim IDs, reads the primary source, and sets the counsel flag.**

**Priority (LTM heuristic):**
- **High:** it binds a typical client of an in-scope vertical in a covered market today, or within 12 months of the review date, and the brief for that pair is empty or wrong without it.
- **Medium:** it binds a subset (suppliers, a sub-sector), or it is guidance a supervisor examines against.
- **Low:** voluntary or a framework only.

### 10.1 BFSI (4 gaps: 1 High, 2 Medium, 1 Low; plus 2 logic fixes in 6.3)

| ID | Gap | Official source | Registry | Applicability needed | Priority | Status |
|---|---|---|---|---|---|---|
| G-BFSI-1 | **RBI Master Direction on IT Governance, Risk, Controls and Assurance Practices** (7 Nov 2023, in force 1 Apr 2024) and **RBI Master Direction on Outsourcing of IT Services** (10 Apr 2023, in force 1 Oct 2023) | https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12562 ; https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12486 (V2 to confirm which ID is which) | Sovereign IQ (outsourcing, cloud and data-location controls); BCP and DR parts to Resilience IQ with the India work already planned (GLOBAL-COVERAGE G1, RQ2) | New B1 flag `in_rbi_regulated_entity` → applies. `org.establishments includes in` and `org.sector in [banking, other_financial]` → likely_confirm | High (India is a covered market and banks get no sector regime today; preview R6) | S |
| G-BFSI-2 | **HK Insurance Authority GL20 Guideline on Cybersecurity** (revised, effective 1 Jan 2025; incident report within 72 hours) | https://www.ia.org.hk/en/legislative_framework/files/GL20_Eng.pdf | Sovereign IQ (cyber governance, incident reporting control `SOV.IR.REPORTING`) | New B1 flag `hk_ia_authorised_insurer` → applies. HK establishment and `org.sector eq insurance` → likely_confirm | Medium | S |
| G-BFSI-3 | **HKMA Supervisory Policy Manual OR-2 (operational resilience)** as a Resilience IQ record; today HKMA appears only as an advisory Sovereign IQ regime | HKMA SPM index, https://www.hkma.gov.hk (module URL to obtain) | Resilience IQ (`source: sovereign_registry`, regime `HK_HKMA`) | As HK_HKMA after the 6.3 fix | Medium | UNSOURCED: module date and deadlines not checked; settle by reading SPM OR-2 on hkma.gov.hk |
| G-BFSI-4 | **FISC Security Guidelines on Computer Systems for Financial Institutions** (Japan; voluntary, referenced by FSA in supervision; edition 13 (Mar 2025) or 14 (Mar 2026): sources differ) | https://www.fisc.or.jp/english/ | Sovereign IQ, kind `framework` | JP establishment and `derived financial_sector` → advisory | Low | S |

### 10.2 Healthcare and life sciences (9 gaps: 6 High, 3 Medium)

| ID | Gap | Official source | Registry | Applicability needed | Priority | Status |
|---|---|---|---|---|---|---|
| G-HLS-1 | **European Health Data Space, Regulation (EU) 2025/327**. Published in the OJ on 5 Mar 2025, in force 20 days later (sources give 25 or 26 Mar 2025). General application 26 Mar 2027; further dates in 2029, 2031 and 2035 (Art. 105) | https://eur-lex.europa.eu/eli/reg/2025/327/oj | Sovereign IQ (secondary-use access, EHR system requirements, data location), with `phaseIn` | `org.establishments includes eea` and A3 `health` → likely_confirm. A new B1 flag `eu_ehr_system_manufacturer` → applies (from the Art. 105 dates) | High | S |
| G-HLS-2 | **EU GMP Annex 11, Computerised Systems** (EudraLex Vol. 4; the 2011 text is in force; the revision drafted on 7 Jul 2025, consultation closed 7 Oct 2025, adoption not confirmed) | https://health.ec.europa.eu/medicinal-products/eudralex/eudralex-volume-4_en | Sovereign IQ, kind `framework` (supplier agreements, data integrity, data location); its business-continuity and backup clauses as a Resilience IQ record | New B1 flag `gxp_regulated` (manufactures or tests medicines, or runs clinical trials) → applies; EEA and `health` → advisory | High (life sciences) | S |
| G-HLS-3 | **FDA 21 CFR Part 11**, electronic records and electronic signatures | https://www.ecfr.gov/current/title-21/chapter-I/subchapter-A/part-11 | Sovereign IQ (obligation; audit trail, record retention, system controls) | `gxp_regulated` and (US establishment or US people) → applies | High (life sciences) | S |
| G-HLS-4 | **NHS Data Security and Protection Toolkit**, CAF-aligned for large organisations: v8 2025-26 (deadline 30 Jun 2026); v9 2026-27 aligned to CAF 4.0 (deadline 30 Jun 2027) | https://www.dsptoolkit.nhs.uk/ | Sovereign IQ (obligation for organisations with access to NHS patient data and systems); CAF resilience outcomes to Resilience IQ | New B1 flag `uk_nhs_data_access` → applies. UK establishment and `health` → likely_confirm | High | S |
| G-HLS-5 | **France: HDS certification** (Code de la santé publique art. L.1111-8; revised référentiel published in the JO on 16 May 2024; certified hosts had until 16 May 2026 to move to it) | https://esante.gouv.fr/ (HDS page) ; https://www.legifrance.gouv.fr (art. L.1111-8) | Sovereign IQ (obligation on hosts; a duty on health organisations to use a certified host; residency and transfer requirements) | EEA, A6 `FR` (or unknown) and `health` → likely_confirm. `cloud_or_data_processing_provider` hosting French health data → applies | High (the registry currently shows a SecNumCloud *advisory* for French health, not the HDS obligation) | S |
| G-HLS-6 | **Germany: §393 SGB V**, cloud processing of health and social data: a C5 Type 2 attestation (or equivalent) from 1 Jul 2025; processing in Germany, the EU, the EEA or Switzerland | https://www.gesetze-im-internet.de/sgb_5/__393.html | Sovereign IQ: upgrade `DE_C5.1` from advisory to an obligation record (or a new `DE_SGB_V_393`) with a location floor | EEA, A6 `DE` (or unknown) and `health` → likely_confirm | High | S |
| G-HLS-7 | **Australia: My Health Records Act 2012 s.77**, "Requirement not to hold or take records outside Australia" | https://www.legislation.gov.au/C2012A00063/latest/text | Sovereign IQ (residency floor for health data of participating organisations) | New B1 flag `au_mhr_participant` → applies. AU establishment and `health` → likely_confirm | Medium (scope and exceptions not read) | S (heading only) |
| G-HLS-8 | **EU MDR (EU) 2017/745 and IVDR (EU) 2017/746**: software as a medical device, and the cybersecurity requirements in the general safety and performance requirements | https://eur-lex.europa.eu/eli/reg/2017/745/oj ; https://eur-lex.europa.eu/eli/reg/2017/746/oj | Sovereign IQ, kind `framework` (product security; overlaps the CRA's exclusion of medical devices, to confirm) | New B1 flag `eu_medical_device_manufacturer` → advisory | Medium | P (search returned nothing on the classification rules) |
| G-HLS-9 | **HIPAA Security Rule amendments**: NPRM of 6 Jan 2025; final action now projected for Jul 2027; the current rule stays in force | https://www.hhs.gov/hipaa/for-professionals/regulatory-initiatives | Sovereign IQ: update `US_HIPAA` with a dated pending item | As `US_HIPAA` | Medium | S |

### 10.3 Public sector (6 gaps: 2 High, 2 Medium, 2 Low)

| ID | Gap | Official source | Registry | Applicability needed | Priority | Status |
|---|---|---|---|---|---|---|
| G-PS-1 | **UK Government Security Classifications Policy** (June 2023; PPN 012 updated Feb 2025; OFFICIAL, SECRET, TOP SECRET) | https://www.gov.uk/government/publications/government-security-classifications ; https://www.gov.uk/government/publications/ppn-012-security-classifications-policy | Sovereign IQ (handling floor for data class `government`) | UK establishment and (`public_sector_body` or `public_administration`) → applies; a supplier holding HMG data (`government` data class, UK) → likely_confirm | High | S |
| G-PS-2 | **Australia: Protective Security Policy Framework** (Release 2025 issued 24 Jul 2025; Release 2026 published), **ISM**, **IRAP** and the **Hosting Certification Framework** | https://www.protectivesecurity.gov.au/ ; https://www.cyber.gov.au/ism ; https://www.cyber.gov.au/irap ; https://www.dta.gov.au/our-projects/hosting-strategy/hosting-certification-framework | Sovereign IQ (government data; certified hosting, which is a residency and ownership floor) | AU establishment and `public_sector_body` → applies (non-corporate Commonwealth entities; V2 to confirm scope); suppliers to AU government → advisory | High | S |
| G-PS-3 | **UK Cyber Essentials for government contracts, PPN 014** (replaces PPN 09/14 and 09/23; applies to central government, its agencies and NDPBs, and NHS bodies) | https://www.gov.uk/government/publications/ppn-014-cyber-essentials-scheme | Sovereign IQ, kind `framework` | Supplier to UK central government or NHS (new B1 flag `uk_gov_supplier`) → advisory | Medium | S |
| G-PS-4 | **GovRAMP** (StateRAMP, doing business as GovRAMP since 2025): US state and local cloud security verification | https://govramp.org/ | Sovereign IQ, kind `framework` (like `US_FEDRAMP`) | New B1 flag `us_state_local_cloud_supplier` → advisory | Medium | S |
| G-PS-5 | **G-Cloud** (UK Crown Commercial Service framework): procurement route, not a regulation | https://www.crowncommercial.gov.uk/ (agreement page to obtain) | Neither registry: offerings and brief context only | — | Low | UNSOURCED: the current iteration and dates were not checked |
| G-PS-6 | **Public-sector resilience**: UK GovAssure and the CAF for government; US FISMA for federal agencies | https://www.ncsc.gov.uk/collection/cyber-assessment-framework (CAF) | Resilience IQ (CAF outcomes); Sovereign IQ for FISMA | UK `public_sector_body` → likely_confirm | Low until the owner confirms public-sector targets (VQ-4) | UNSOURCED: GovAssure scope and FISMA not checked this session |

### 10.4 Telecom, energy and manufacturing (6 gaps: 3 High, 2 Medium, 1 Low; one PLAN.md item withdrawn)

| ID | Gap | Official source | Registry | Applicability needed | Priority | Status |
|---|---|---|---|---|---|---|
| G-TEM-1 | **UK Telecommunications (Security) Act 2021** (Communications Act 2003 ss.105A onward), the **Electronic Communications (Security Measures) Regulations 2022** (regime in force 1 Oct 2022), and the **Telecommunications Security Code of Practice** (v1.0 Dec 2022; v1.1 dated 14 Jul 2026). Tier 1 is relevant turnover of GBP 1bn or more | https://www.legislation.gov.uk/ukpga/2021/31 ; https://www.gov.uk/government/publications/revised-telecommunications-security-code-of-practice-2026-version-11 | Sovereign IQ (obligation: supply chain, admin access, data location of network management); resilience measures to Resilience IQ | UK establishment and A3 `telecom` (proposed) → applies; tiering read from turnover | High | S |
| G-TEM-2 | **EU Critical Entities Resilience Directive (EU) 2022/2557**: member states identify critical entities by 17 Jul 2026; designated entities comply within 10 months of notification (per secondary source) | https://eur-lex.europa.eu/eli/dir/2022/2557/oj | **Resilience IQ** (resilience measures, risk assessment, incident notification), as a `resilience_record` | New B3 value `eu_cer_critical_entity` → applies. EEA and a CER sector (energy, transport, banking, FMI, health, water, digital infrastructure, public administration, space, food) with B3 unknown → advisory | High | S |
| G-TEM-3 | **NERC CIP Reliability Standards** (FERC-approved; CIP-002 to CIP-015; CIP-015-1 internal network security monitoring approved by Order No. 907, 26 Jun 2025; virtualisation changes approved Mar 2026) | https://www.nerc.com/pa/Stand/Pages/ReliabilityStandards.aspx ; https://www.ferc.gov | Sovereign IQ (CIP-011 information protection, CIP-013 supply chain); Resilience IQ (CIP-009 recovery plans) | New B3 value `us_nerc_registered_entity` → applies. US establishment and A3 `energy` → likely_confirm | High | S |
| G-TEM-4 | **IEC 62443** series (industrial automation and control systems security; standard, not law). Its role as a harmonised standard for the CRA is unsettled in the sources | https://webstore.iec.ch/ (series search) | Sovereign IQ, kind `framework` | Data class `ot_ci` or A3 in [`energy`, `manufacturing_critical`, `water`, `chemicals`] → advisory | Medium | P |
| G-TEM-5 | **US CIRCIA** (Cyber Incident Reporting for Critical Infrastructure Act): final rule under OMB review since 1 Oct 2026; proposed 72-hour incident and 24-hour ransom-payment reports | https://www.cisa.gov/topics/cyber-threats-and-advisories/information-sharing/cyber-incident-reporting-critical-infrastructure-act-2022-circia | Sovereign IQ, `status: pending` | US establishment and a critical-infrastructure sector → advisory until the final rule | Medium | S |
| G-TEM-6 | **India power-sector cyber security** (CEA guidelines) and NCIIPC critical information infrastructure | https://cea.nic.in ; https://nciipc.gov.in | Sovereign IQ | IN establishment and A3 `energy` → likely_confirm | Low | UNSOURCED: not searched this session |
| ~~EECC Art. 40~~ | **Withdrawn from PLAN.md's list.** NIS2 Art. 43 deleted EECC Articles 40 and 41 with effect from 18 Oct 2024; electronic-communications security sits under NIS2, which the registry holds (`EU_NIS2.5` for `public_ecomms`) | https://eur-lex.europa.eu/eli/dir/2022/2555/oj (Art. 43) | — | — | — | S |

### 10.5 Cross-vertical resilience obligations (Resilience IQ; 3 gaps: 1 High, 2 Medium)

Today Resilience IQ has no record outside finance (preview R13). The quickest way to give HLS, PS and TEM clients resilience obligations is to add Resilience IQ records that read regimes the Sovereign IQ registry already grades (`source: sovereign_registry`). That needs no new applicability rule.

| ID | Gap | Official source | Applicability | Priority | Status |
|---|---|---|---|---|---|
| G-X-1 | **NIS2 Art. 21(2)(c)** business continuity, backup management, disaster recovery and crisis management; **Art. 23** staged incident reporting | https://eur-lex.europa.eu/eli/dir/2022/2555/oj | `source: sovereign_registry`, regime `EU_NIS2` | High (covers every NIS2 sector in all three non-BFSI verticals) | Registry (NIS2 is sourced; article-level mapping to Resilience IQ checks is new: `resilience-lead`) |
| G-X-2 | **UK NIS: NCSC CAF** resilience outcomes for operators of essential services | https://www.ncsc.gov.uk/collection/cyber-assessment-framework | `source: sovereign_registry`, regime `UK_NIS` | Medium | P |
| G-X-3 | **AU SOCI: critical infrastructure risk management programme** (Part 2A) | https://www.legislation.gov.au (SOCI Act 2018) ; https://www.cisc.gov.au | `source: sovereign_registry`, regime `AU_SOCI` | Medium | P |

### 10.6 Summary of gaps

| Vertical | High | Medium | Low | Total |
|---|---|---|---|---|
| BFSI | 1 | 2 | 1 | 4 |
| Healthcare and life sciences | 6 | 3 | 0 | 9 |
| Public sector | 2 | 2 | 2 | 6 |
| Telecom, energy and manufacturing | 3 | 2 | 1 | 6 |
| Cross-vertical resilience | 1 | 2 | 0 | 3 |
| **Total** | **13** | **11** | **4** | **28** |

Plus six logic fixes to existing rules and questions (section 6.3; preview R1, R3, R4, R5, R7 and R14), which are V1 work, not V2 content. Recommended V2 order: G-X-1, G-TEM-1, G-HLS-4, G-HLS-5, G-HLS-6, G-PS-1, G-TEM-2, G-TEM-3, G-BFSI-1, G-HLS-1, G-HLS-2, G-HLS-3, G-PS-2, then the Medium items. Reasoning (LTM heuristic): EU and UK first (the stated focus), then items that fill an empty brief cell, then the rest.

---

## 11. How LTM can help, per vertical

Existing offerings come from the WS-S5 catalogues (`offerings/sovereign-iq.json`, `offerings/finops-iq.json`). The proposed ones are new generic offerings for the shared catalogue, each with a name, practice, type, purpose and execution outline; WS-S5 sets their indicative scope later (consultant SOW draft only). Practice names are generic. No partner claims are made; providers are named only as options chosen from the client's requirements.

### 11.1 Proposed new generic offerings

| ID (proposed) | Name | Practice | Type | Purpose and outline |
|---|---|---|---|---|
| `OFF.IND.READINESS` | Industry regulatory readiness assessment | Sovereign Cloud with Resilience Engineering and FinOps | Advisory | Runs the accelerators the vertical needs (Sovereign IQ, Resilience IQ, FinOps IQ) on one Engagement and produces the client Industry Posture page. Outline: confirm sector and footprint; counsel-confirm the `likely_confirm` regimes; run the assessments; agree the sequenced roadmap |
| `OFF.IND.PROGRAMME` | Sector regulatory change programme | Sovereign Cloud, Resilience Engineering | Advisory, then transformation | Runs a multi-regime programme (for example DORA with NIS2 and the UK regimes) as one plan: obligation register, control ownership, evidence, supervisor-facing reporting. Builds on `OFF.REG.PROGRAMME` and extends it beyond financial services |
| `OFF.RES.BUILD` | Resilience build: tested recovery and impact tolerances | Resilience Engineering | Implementation | Designs and builds the recovery pattern the Resilience IQ findings call for, and tests it against the regime's scenario requirements (for example DORA Art. 11(6) or UK impact tolerances). Outline: important services and tolerances; pattern; build; scenario test; evidence pack |
| `OFF.RES.OT` | Operational technology and critical-infrastructure security uplift | Resilience Engineering with Cloud Transformation | Implementation | Segmentation, remote-access control and monitoring for OT estates, against the applying regimes (NIS2, SOCI, NERC CIP once added) and IEC 62443 as the reference framework |
| `OFF.CT.GXP` | Validated (GxP) cloud platform | Cloud Transformation | Implementation | A landing zone and operating model for computerised systems under EU GMP Annex 11 and 21 CFR Part 11: qualification, audit trail, supplier agreements, data integrity |
| `OFF.DAI.HEALTHDATA` | Health data platform and secondary-use readiness | Data and AI | Implementation | A health-data platform with residency, consent and access controls for EHDS secondary use and national hosting rules (HDS, §393 SGB V, My Health Records s.77) |

### 11.2 Per vertical

| Vertical | Advisory | Implementation | Transformation |
|---|---|---|---|
| **BFSI** | `OFF.IND.READINESS`; `OFF.REG.PROGRAMME` (DORA, UK operational resilience and CTP, APRA CPS 230, MAS); `OFF.SOV.ASSESS`; `OFF.FIN.ASSESS` | `OFF.RES.BUILD` (tested recovery, impact tolerances); `OFF.SOV.LZ`; `OFF.DATA.RESIDENCY` (RBI payment data, India); `OFF.FIN.TOOLING` | `OFF.IND.PROGRAMME`; `OFF.SOV.MIGRATION` (exit and concentration); `OFF.FIN.MANAGED` |
| **Healthcare and life sciences** | `OFF.IND.READINESS`; `OFF.SOV.ASSESS` (health data residency and transfers) | `OFF.CT.GXP` (Annex 11, Part 11); `OFF.DAI.HEALTHDATA` (EHDS, HDS, §393 SGB V); `OFF.DATA.RESIDENCY`; `OFF.SOV.LZ` (certified hosting, for example an HDS-certified or C5-attested option chosen against requirements); `OFF.RES.BUILD` (NIS2 Art. 21 continuity) | `OFF.SOV.MIGRATION` (move to certified or sovereign hosting); `OFF.IND.PROGRAMME` |
| **Public sector** | `OFF.IND.READINESS`; `OFF.SOV.ASSESS` (classification, SEAL tender minimums) | `OFF.SOV.LZ` (classification-aligned hosting; SEAL, SecNumCloud or C5 options as the tender requires); `OFF.DATA.RESIDENCY`; `OFF.SOV.AI`; `OFF.FIN.OPMODEL` | `OFF.SOV.MIGRATION`; `OFF.IND.PROGRAMME` |
| **Telecom, energy and manufacturing** | `OFF.IND.READINESS`; `OFF.REG.PROGRAMME` extended to NIS2, TSA, SOCI and CER (as `OFF.IND.PROGRAMME`) | `OFF.RES.OT`; `OFF.RES.BUILD`; `OFF.SOV.LZ` (network-management data location under TSA); `OFF.FIN.SPRINT` | `OFF.IND.PROGRAMME`; `OFF.CT.PLACEMENT` (OT and edge placement); `OFF.FIN.MANAGED` |

Each brief shows the vertical's row, filtered to offerings whose regimes apply in the chosen jurisdictions. The client page shows the accelerators' own `help[]`, then the vertical's advisory entry where an accelerator has not been run.

---

## 12. Open questions for the owner

**Decided 25 Dec 2026:** the owner accepted every recommended default below (VQ-1 to VQ-10).

| # | Question | Options | Recommended default |
|---|---|---|---|
| VQ-1 | Accept the withdrawal of "EU EECC Art. 40" from PLAN.md's gap list (NIS2 Art. 43 deleted it), and the three added healthcare gaps (HDS, §393 SGB V, My Health Records s.77)? | A accept; B keep PLAN.md as is | **A.** Correct PLAN.md at V1 |
| VQ-2 | FinOps IQ already has `telecom_media`. How should V-D3's telecom option land? | A add `telecom` and `media_entertainment`, stop offering `telecom_media` but keep it valid for saved assessments; B add `telecom` only and leave `telecom_media`; C no FinOps change | **A.** One clean vertical per value; context only, no score change |
| VQ-3 | Vertical placement: education and research under public sector; utilities, chemicals, food, natural resources and space under TEM; transport as a not-covered vertical | A as proposed; B transport inside TEM ("critical infrastructure"); C education as its own not-covered vertical | **A.** It follows the shared-regulation logic. Transport is next in line because it is an NIS2 Annex I sector |
| VQ-4 | Public-sector focus: which buyers? (UK central government and NHS, EU public bodies, AU Commonwealth, US federal or state) | A EU, UK and AU public bodies plus suppliers to US government; B add US federal agencies (FISMA) | **A.** It sets G-PS-6 to Low. US federal agencies are a separate market with their own procurement |
| VQ-5 | Industry briefs before V2: publish the brief for a vertical and jurisdiction pair whose cells are mostly empty? | A client edition only for pairs with at least one sector-driven regime already in the registry with claims; other pairs consultant edition only; B all pairs, with "not assessed" stated | **A.** Client editions first for BFSI (EU, UK, US, SG, AU) and for every vertical in the EU. The rest stay consultant-only until V2 |
| VQ-6 | Engagement sharing: single owner (as today), or delegates? | A single owner plus Admin (V4); B named delegate consultants | **A** for V4. Delegates need a role model change (portfolio review 1.4), so decide after M8 |
| VQ-7 | Typical-entity profiles: who signs them? They decide what a "typical bank" brief shows | A `industry-verticals-lead` drafts, the domain lead reviews, the owner approves in the V1 gate; B domain leads draft | **A** |
| VQ-8 | Apply the logic fixes (preview R1, R3, R4, R5, R7, R14; section 6.3) in V1, before V2 content? | A yes, as rule-data PRs through the owning lead with goldens; B wait for V2 | **A.** They change who sees which regime today. Sovereign IQ's golden files change only for archetypes with the affected sector |
| VQ-9 | Name the cross-domain effects file and keep it in Industry Posture rather than in either accelerator? | A `cross-domain.json` owned by Industry Posture, reviewed by both domain leads; B split across accelerators | **A.** One place to test; neither accelerator gains a dependency on the other |
| VQ-10 | `us_federal_banking_supervised` (used by Resilience IQ) has no Sovereign IQ question. Add it to B1, or carry it on the Engagement only? | A add to B1 (context only); B Engagement `entityFlags` only | **A.** One question bank sets each fact; the Engagement mirrors it |

---

## 13. Sources

Checked 25 Dec 2026. Status: as in each row of section 10. **None is V**, because eur-lex.europa.eu and legislation.gov.uk could not be reached from this session (section 0.1). Search-result sources are listed so V2 can trace what I saw; V2 replaces them with the primary text.

**Repository (read in this session):** `docs/cio-readiness/vertical-posture/PLAN.md`; `FRAMEWORK.md`; `PRACTICE_LEAD_METHOD.md`; `GLOBAL-COVERAGE.md`; `PORTFOLIO-REVIEW-2026-11-08.md` (item 3.2, decision 4); `packages/engine-core/src/accelerators/sovereign-iq/registry/regimes.json` (1.1.0, status 25 Oct 2026); `sovereign-iq/v4/question-bank.json`, `facts.ts`, `conditions.ts`, `evaluate.ts` (4.9.0), `advisory.ts`; `resilience-iq/registry/obligations.json` (1.0.0), `runtime.ts`; `finops-iq/v3/contract.ts`, `public-schema.ts`, `value-model.ts`, `retention.ts`, `registry/levers.json`; `cost-iq/canon/config/source/questions.json`; `cloud-iq/knowledge-base.json`; `offerings/catalogue.ts` and catalogues; `playbook/catalogue.ts`; `report/model.ts`, `coverage.ts`; `amplify/data/resource.ts`; `amplify/functions/manage-finops-assessment/handler.ts`, `retention-sweep/handler.ts`; `test/resilience-iq-content.test.ts`.

| Topic | Primary URL (for V2) | What I saw (search results) |
|---|---|---|
| NIS2 Art. 43 (EECC Arts 40 and 41 deleted, 18 Oct 2024) | https://eur-lex.europa.eu/eli/dir/2022/2555/oj | https://www.springlex.eu/en/packages/nis2/nis2-directive/article-43/ ; https://lawplayer.com/eu/article/32022L2555/art_43 ; https://www.cullen-international.com/news/2024/10/EU-countries-late-in-transposing-new-EU-cybersecurity-rules--NIS2-.html |
| UK NIS digital infrastructure; telecoms exclusion (ss.105A–C) | https://www.legislation.gov.uk/uksi/2018/506/schedule/2 ; https://www.legislation.gov.uk/uksi/2020/1245/made | https://www.ofcom.org.uk/__data/assets/pdf_file/0019/262090/Ofcom-Network-and-Information-Systems-Guidance.pdf ; https://www.legislation.gov.uk/uksi/2020/1245/pdfs/uksi_20201245_en.pdf |
| UK Telecommunications (Security) Act, regulations, Code of Practice | https://www.legislation.gov.uk/ukpga/2021/31 | https://www.gov.uk/government/publications/revised-telecommunications-security-code-of-practice-2026-version-11/telecommunications-security-code-of-practice-2026-version-11 ; https://www.osborneclarke.com/insights/regulatory-outlook-june-2026-telecoms ; https://www.nccgroup.com/the-uk-telecoms-security-act/ |
| EHDS (EU) 2025/327 | https://eur-lex.europa.eu/eli/reg/2025/327/oj | https://health.ec.europa.eu/ehealth-digital-health-and-care/european-health-data-space_en ; https://www.eumonitor.eu/9353000/1/j9vvik7m1c3gyxp/vmlg5gptv7zp |
| EU GMP Annex 11 revision | https://health.ec.europa.eu/medicinal-products/eudralex/eudralex-volume-4_en | https://health.ec.europa.eu/consultations/stakeholders-consultation-eudralex-volume-4-good-manufacturing-practice-guidelines-chapter-4-annex_en ; https://picscheme.org/en/news/joint-stakeholders-consultation-on-the-revision-of-chapter-4 |
| FDA 21 CFR Part 11 | https://www.ecfr.gov/current/title-21/chapter-I/subchapter-A/part-11 | https://www.govinfo.gov/content/pkg/CFR-2024-title21-vol1/pdf/CFR-2024-title21-vol1-part11.pdf |
| NHS DSPT | https://www.dsptoolkit.nhs.uk/ | https://dsptoolkit.nhs.uk/News/DSPT-Changes ; https://www.england.nhs.uk/long-read/board-and-executive-assurance-cyber-security-risk/ ; https://digital.nhs.uk/cyber-and-data-security/guidance-and-resources/caf-aligned-dspt-guidance |
| France HDS | https://www.legifrance.gouv.fr (CSP art. L.1111-8) | https://esante.gouv.fr/espace-presse/publication-au-journal-officiel-du-referentiel-de-certification-hds-souverainete-des-donnees-et-ameliorations-du-referentiel ; https://cms.law/en/fra/news-information/nouveau-referentiel-de-certification-des-hebergeurs-de-donnees-de-sante-hds |
| Germany §393 SGB V | https://www.gesetze-im-internet.de/sgb_5/__393.html | https://www.pwc.de/en/risk-regulatory/cloud-usage-in-healthcare-with-bsi-c5.html ; https://www.srd-rechtsanwaelte.de/en/blog/section-393-sgb-v-cloud-c5-attestation |
| AU My Health Records Act s.77 | https://www.legislation.gov.au/C2012A00063/latest/text | Search listing of the compilation (heading only) |
| HIPAA Security Rule NPRM status | https://www.hhs.gov/hipaa/for-professionals/regulatory-initiatives | https://www.hklaw.com/en/insights/publications/2026/07/hipaa-security-rule-amendments-now-projected-for-july-2027 ; https://www.fiercehealthcare.com/health-tech/feds-push-back-hipaa-security-rule-overhaul-july-2027 |
| UK Security Classifications; PPN 012; PPN 014 | https://www.gov.uk/government/publications/government-security-classifications ; https://www.gov.uk/government/publications/ppn-014-cyber-essentials-scheme | Same gov.uk pages in search results |
| GovRAMP | https://govramp.org/ | https://govramp.org/blog/stateramp-announces-rebrand-to-govramp-reflecting-mission-to-unite-public-and-private-sectors-in-advancing-cybersecurity/ ; https://statetechmagazine.com/article/2025/04/stateramp-rebrands-to-govramp-perfcon |
| AU PSPF, ISM, IRAP, HCF | https://www.protectivesecurity.gov.au/pspf-annual-release ; https://www.cyber.gov.au/ism ; https://www.dta.gov.au/our-projects/hosting-strategy/hosting-certification-framework | https://www.mallesons.com/au/en/insights/latest-thinking/the-protective-security-policy-framework-has-been-updated-whats-new.html |
| EU CER Directive | https://eur-lex.europa.eu/eli/dir/2022/2557/oj | https://home-affairs.ec.europa.eu/policies/internal-security/counter-terrorism-and-radicalisation/protection/critical-infrastructure-resilience-eu-level_en ; https://www.dlapiper.com/en/insights/publications/2026/07/cer-directive-enters-a-new-phase-as-critical-entity |
| NERC CIP | https://www.nerc.com/pa/Stand/Pages/ReliabilityStandards.aspx | https://www.govinfo.gov/content/pkg/FR-2026-03-24/html/2026-05716.htm ; https://www.ferc.gov/news-events/news/ferc-action-new-reliability-safeguards-american-power-grid |
| IEC 62443 and CRA standards | https://webstore.iec.ch/ ; https://digital-strategy.ec.europa.eu/en/policies/cra-standardisation | https://www.cencenelec.eu/news-events/news/2025/newsletter/ots-62-cra/ |
| CIRCIA | https://www.cisa.gov (CIRCIA page) | https://www.insideprivacy.com/critical-infrastructure/cisa-submits-final-circia-rule-for-omb-review/ ; https://www.hunton.com/privacy-and-cybersecurity-law-blog/cisa-plans-to-finalize-cyber-incident-reporting-regulations-in-september-2026 |
| RBI IT Governance and IT Outsourcing Directions | https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12562 ; https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12486 | Same RBI pages in search results; https://website.rbi.org.in/web/rbi/-/notifications/master-direction-on-information-technology-governance-risk-controls-and-assurance-practices |
| HK IA GL20 | https://www.ia.org.hk/en/legislative_framework/files/GL20_Eng.pdf | https://ia.org.hk/en/legislative_framework/circulars/reg_matters/files/Cir_dd_11122024_GL20.pdf |
| FISC (Japan) | https://www.fisc.or.jp/english/ | https://www.fsa.go.jp/en/news/2025/20250527-2.html ; provider compliance pages (not used as evidence) |
