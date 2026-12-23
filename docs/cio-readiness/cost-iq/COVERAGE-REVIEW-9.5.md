# Cost IQ: question coverage and wording review (methodology 9.5.0)

**Date:** 23 Dec 2026
**Asked by:** the product owner ("Coverage review").
**Status:** W1, W2, W3 and C1b were built as methodology 9.6.0 at the product owner's decision of 23 Dec 2026 ("Build 9.6.0 wording"; `methodology-9.6.0-change-record.md`). ADP-29 and ADP-38 are left for 9.7.0. C1a, C2, C3 and C4 await the owner's decision.
**Replaces:** `COVERAGE-MATRIX.md` (3 Nov 2026), which describes the 99-question bank. Several of its findings are now fixed: VALUE-01 has scored questions, the VMware section belongs to the Infrastructure area, and completeness counts only the questions a client is shown.

## 1. Summary

The bank is broad. All 143 questions are reachable, every dimension can be scored, and every section belongs to the baseline or to a focus area. The problems are in four places:

1. **The default run leaves dimensions unscored or thin.** This is the run with no focus areas added, which covers the baseline plus Infrastructure and Applications.
   - Platform, Storage & Data (COST-11) is never scored in it.
   - Four to seven dimensions rest on one question each.
2. **Six dimensions have no critical question,** so the critical-gap cap can never act on them.
3. **About six pairs of questions ask nearly the same thing** and count twice in the same dimension.
4. **Wording is inconsistent:**
   - spelling mixes British and American;
   - three scored questions have no "We do not know" option;
   - several "don't know" options are written as a low-maturity answer;
   - a few prompts don't match their options.

Two FinOps Framework capabilities have no scored question:
- **Allocation:** cloud tagging and account coverage.
- **Anomaly Management.**

## 2. How this was measured

- **Engine.** The current bank (`master-v6.6.json`, methodology 9.5.0) and the engine's own `shownQuestionIds`, which is the same selection the page and completeness use.
- **Profiles.** Three invented footprints, not client data:
  - on-premises-heavy (on-premises, VMware, colocation, network, security, workforce, software, end user, data);
  - cloud and SaaS (public cloud, SaaS, data, AI, security, workforce, network);
  - outsourced (external services, SaaS, network, end user, software).
- **Selections.** The default areas, and all 18 areas.
- **Counts.** Scored questions per dimension, among the questions shown.
- **Wording.** A read of all 143 prompts and their options, plus mechanical checks: missing "We do not know" options, spelling variants, prompt length and scoring direction.
- **FinOps capabilities.** Checked against the FinOps Foundation's domain list (finops.org/framework/domains). The page shows no framework version.

## 3. Coverage

### 3.1 The default run

| Profile | Shown | Scored | Dimensions with fewer than two scored questions |
|---|---|---|---|
| On-premises-heavy | 65 | 42 | COST-03 (0), **COST-11 (0)**, COST-04, COST-08, COST-09, VALUE-03, VALUE-06 (1 each) |
| Cloud and SaaS | 63 | 41 | **COST-11 (0)**, COST-12 (0), COST-08, COST-09, VALUE-06 (1 each) |
| Outsourced | 64 | 42 | **COST-11 (0)**, COST-03, COST-05, COST-08, COST-09, VALUE-03, VALUE-06 (1 each) |

With all 18 areas, every dimension has at least two scored questions. The one exception is COST-05 Infrastructure for the outsourced client, which has one; that is expected.

**What this means.**
- In the default run, every profile gets a report where "Platform, Storage & Data" is not assessed.
- Operations, Architecture and Business Satisfaction each rest on a single answer.
- A consultant who doesn't add focus areas gives the client a thin picture without seeing it.

**Proposed changes (decision C1):**
- **C1a.** Add "Platform & Data" to the default areas, so COST-11 is scored by default. This adds about 8 questions to the default run.
- **C1b.** On the area screen, show which dimensions the current selection leaves unscored or on a single question. This is a page change only, consultant view; scores are unchanged.

Either can be done on its own. C1a changes what the default client is asked; C1b only informs the consultant.

### 3.2 Depth by dimension (whole bank)

| Dimension | Scored questions | Critical | Note |
|---|---|---|---|
| COST-06 Workforce | 6 | 0 | no critical question |
| COST-08 Operations | 6 | 0 | no critical question |
| COST-09 Architecture & Technology | 6 | 0 | no critical question; 4 of 6 are supporting |
| COST-12 Workplace, Network & Support | 9 | 0 | no critical question |
| VALUE-04 Technology Productivity | 3 | 0 | thinnest dimension; no critical question |
| VALUE-06 Business Satisfaction | 3 | 0 | no critical question |
| VALUE-01 Business Alignment | 3 | 1 | all three in one section |
| Others | 4 to 12 | 1 to 3 | adequate |

Under Gravitas, a critical question answered at its weakest level holds its dimension at 50 or below. In the six dimensions with no critical question, no single control can do that, however badly it is answered.

**Proposed changes (decision C2):** name one critical question in each of the six dimensions.

| Dimension | Proposed critical question | Why it is the control |
|---|---|---|
| COST-06 | ADP-62, fully loaded staff and contractor cost | Without it, workforce sourcing decisions are made blind |
| COST-08 | ADP-59, demand prioritised against funding and capacity | The main control on operations demand |
| COST-09 | ADP-46, share of run cost from legacy and technical debt | The control on architecture cost; it is a slider, so its curve needs setting |
| COST-12 | ADP-102, cost of IT support per ticket and per user | The largest workplace cost line |
| VALUE-04 | ADP-67, technology cost per unit of business output | The defining productivity measure |
| VALUE-06 | ADP-82, measured business satisfaction | The only direct measure |

This is a weighting change, so scores move. Before any build, I'd run the before-and-after comparison on the goldens, as was done for 9.0.0.

### 3.3 Gaps against the FinOps Framework

| FinOps capability | In the bank | Gap |
|---|---|---|
| Allocation (Understand Usage & Cost) | CORE-12 and CORE-17 cover spend traceability in general; CORE-14 is context only | **No scored question on cloud tagging and account coverage**, the core of cloud allocation |
| Anomaly Management (Understand Usage & Cost) | none | **No question** |
| Rate Optimization | ADP-85 | covered |
| Usage Optimization | ADP-86, ADP-90 | covered |
| Licensing & SaaS | CORE-26, CORE-30, ADP-07, ADP-74, ADP-95 | covered, with overlaps (3.4) |
| Unit Economics; Invoicing & Chargeback | ADP-67; CORE-47 | covered |
| Forecasting; Budgeting | ADP-70 (all technology spend) | covered for technology spend in general; cloud forecasting is left to FinOps IQ |
| Sustainability | ADP-84 (data-centre energy only) | partial; cloud carbon is left to FinOps IQ |

**Proposed changes (decision C3):** two new questions in the Cloud & SaaS Economics section, both scoring COST-03.

- **Q-A, cloud cost allocation (important).** "What share of cloud spend can be assigned to an owning team or service through tags, accounts or projects, and how is untagged spend handled?" Answers run from "over 90%, with untagged spend reported and fixed" to "not measured".
- **Q-B, cost anomalies (supporting).** "How are unexpected rises in cloud or SaaS cost detected and handled?" Answers run from "automated alerts by service or team, with owners investigating within days" to "found on the invoice".

Their answer ladders, scores and bases would be drafted for your approval, as the Q1 to Q5 additions were. FinOps IQ asks these in depth; Cost IQ needs only the signal.

### 3.4 Questions that ask nearly the same thing

| Pair | Dimension | Overlap | Proposal |
|---|---|---|---|
| CORE-41 / ADP-23 | COST-10 | Both ask how application keep, modernise or retire decisions use value and cost | Retire ADP-23; CORE-41 is critical and fuller |
| CORE-20 / CORE-44 | VALUE-03 | Both ask whether expected benefits are checked after delivery | Keep CORE-20, the critical one. Reword CORE-44 to ask about **quantified baselines before approval** only, which CORE-20 doesn't cover |
| CORE-30 / ADP-74 | COST-04, both critical | Both ask about reconciling licence entitlements | Keep both but separate them: CORE-30 covers deployment against entitlement; ADP-74 covers audit exposure that is quantified and budgeted. Tighten the wording of each |
| CORE-27 / ADP-06 | COST-04 | SaaS overlap process, and a count of overlapping platforms | Make ADP-06 context only (the count feeds the wording, not the score) |
| ADP-38 / ADP-105 | COST-05 | Both ask whether disaster-recovery capacity matches criticality | Retire ADP-38. It is also the weakest-worded question in the bank (3.5) |
| ADP-11 / ADP-37 | COST-05 | Data-centre capacity against demand, as a self-rating and as a share | Make ADP-11, the star self-rating, context only |

A retired question keeps its answers in saved assessments. The retirement mechanism added in 8.0.0 removes it from new ones.

## 4. Wording

### 4.1 Spelling (decision W1)

| Pair | British | American |
|---|---|---|
| organisation / organization | 8 | 19 |
| licence / license | 21 | 3 |
| programme / program | 1 | 6 |
| optimise, prioritise / optimize, prioritize | 3 | 12 |
| utilisation, rationalise, modernise, standardise / -ize forms | 0 | 32 |
| centre / center | 10 | 0 |

The reports and the newer questions use British spelling. **Proposal:** use British spelling throughout the prompts and options. Option IDs don't change, so saved answers are unaffected.

### 4.2 "Don't know" options (decision W2)

- **Three scored questions have no "We do not know" option:** ADP-07, ADP-13 and ADP-14. A client who doesn't know has to pick a maturity level. **Proposal:** add `UNKNOWN = We do not know.`, scored as the bank scores it elsewhere.
- **Fourteen scored questions word their UNKNOWN option as a low-maturity statement,** for example "Actual utilization is largely unknown" (CORE-26) or "The organization cannot reliably judge…" (ADP-25). The full list: CORE-26, ADP-06, ADP-09, ADP-25, ADP-27, ADP-31, ADP-32, ADP-38, ADP-39, ADP-41, ADP-48, ADP-51, ADP-60 and ADP-93. Read as "we lack visibility", the answer means the client knows the answer, and the answer is poor. (ADP-61 to ADP-66 say "We cannot say…", which reads as "don't know" and is fine.)
  - **Proposal:** split these into two options, a lowest-level visibility answer and a plain "We do not know.", in line with the 9.0.0 rule that the worst answer and "Don't know" are treated alike on critical questions.
  - Where the question already has a visibility-gap level, relabel UNKNOWN instead.
- **"Not applicable" options are ordered inconsistently.** ADP-63, ADP-89, ADP-98 and ADP-99 put "We do not use…" after "We do not know"; ADP-72, ADP-73 and ADP-79 put it before. **Proposal:** put "not applicable" last, after "We do not know", everywhere.

### 4.3 Prompts that don't match their options, or lean (decision W3)

| Question | Issue | Proposed prompt |
|---|---|---|
| ADP-38 | "Which DR/BCP technology capacity looks potentially excessive…": asks "which" but the answers are degrees; uses unexplained acronyms; assumes excess | Retire (3.4) |
| ADP-30, ADP-45, ADP-60 | Ask "How often…", but the answers describe practice, not frequency | "How are transformation programmes re-baselined when costs, timelines or benefits change?"; "What happens when an architecture standard creates cost without matching business value?"; "How are service levels set across services of different business criticality?" |
| ADP-29 | "…committed without a clearly measurable business outcome" assumes there is some | "Approximately what share of committed transformation spend has a measurable business outcome defined?" Inverted, so the slider scores directly |
| ADP-37 | "…appears structurally underutilized…" | "Approximately what share of data-centre capacity is unused after allowing for resilience and seasonal peaks?" |
| ADP-10 | "…should be investigated… after evidence review" is consultant language, not a client question | Context only: "Approximately what share of the virtualised estate is a candidate for consolidation, modernisation or migration?" |
| ADP-42 | "FinOps capability" assumes the client knows the term | Add to the prompt: "(the practice of managing cloud cost jointly across finance, technology and business teams)" |
| CORE-31 | Option "Savings Plan" is one vendor's product name | "Reservation, savings-plan or committed-use term expiry" |
| ADP-66 | 35 words, the longest prompt | "How well do you know the unit cost of your own infrastructure (per virtual machine, terabyte or rack), and is it shown to consumers and compared with alternatives?" |

### 4.4 Checked and fine

- **Scoring direction on every star and slider question.** The inverted ones are CORE-34, CORE-40, ADP-08, ADP-22, ADP-29, ADP-37 and ADP-46. They read correctly: a higher value of a bad thing scores lower.
- **CORE-03 and CORE-04 band labels.** They are written in US dollars in the bank; the page relabels them in the reporting currency, as tested.
- **Reachability.** The four questions that only appear behind another answer are correctly gated: ADP-33 and ADP-34 on business-led spend, ADP-51 and ADP-52 on more than one country.

## 5. Decisions needed

| ID | Change | Scores move? | Size |
|---|---|---|---|
| C1a | Add Platform & Data to the default areas | for new default runs only (COST-11 becomes scored) | small |
| C1b | Show unscored and thin dimensions on the area screen (consultant view) | no | small, page only |
| C2 | One critical question in each of COST-06, COST-08, COST-09, COST-12, VALUE-04 and VALUE-06 | yes, needs a before-and-after on the goldens | medium |
| C3 | Two new cloud questions (allocation, anomalies) | yes, COST-03 | medium |
| C4 | Remove the six overlaps (retire ADP-23 and ADP-38; reword CORE-44; separate CORE-30 and ADP-74; make ADP-06 and ADP-11 context only) | yes, small | medium |
| W1 | British spelling throughout | no | small |
| W2 | "We do not know" fixes (add 3, split or relabel 14, fix the order) | small, where an option splits | medium |
| W3 | Reword the prompts in 4.3 | no, except ADP-29, whose curve flips | small |

**Recommendation:** do W1, W2, W3 and C1b first, as methodology 9.6.0. They improve every report, move almost no score, and need no new weighting judgement. Then do C1a, C2, C3 and C4 together as 9.7.0, with the before-and-after comparison, because they are judgements about weight and scope.

## 6. Limits

- The profiles are invented; this review uses no client data.
- No practice lead has reviewed it. It is LTM-internal advice to the product owner, not validation.
- The FinOps capability list comes from the FinOps Foundation's domains page, which shows no version. The individual capability pages were not read.
