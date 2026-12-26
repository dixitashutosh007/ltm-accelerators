# Cost IQ methodology 9.7.0: coverage proposal and before-and-after

**Status:** decided by the product owner on 23 Dec 2026: C1a add Platform & Data; C2 **full curve** (not the gentle option this proposal recommended); C3 add both questions as drafted; C4 remove all. Built as methodology 9.7.0, release 2.9.0 draft; see `methodology-9.7.0-change-record.md`, which also records one departure (the CORE-44 trigger of F-018 is removed, not moved to CORE-20). This is LTM-internal analysis, not practice-lead validation.

**Basis:** `COVERAGE-REVIEW-9.5.md`, decisions C1a, C2, C3 and C4, plus ADP-29 and ADP-38 held over from 9.6.0. The simulations ran the released engine (11.5.0) on a modified copy of the 9.6.0 bank, under Gravitas, with no evidence supplied.

## What each change would do

| | Change | Effect on a client who answers everything | Effect on a client who skips questions |
|---|---|---|---|
| C1a | Add **Platform & Data** to the default focus areas (now Infrastructure and Applications) | COST-11 is scored by default. Cost IQ moves by at most 1 point. | Each critical Platform & Data question left blank counts as the worst answer, as today in any area. The test clients, which leave these blank, drop 7 to 11 points. |
| C2 | Make one question **critical** in each of the six dimensions that have none (ADP-62 Workforce, ADP-59 Operations, ADP-45 Architecture, ADP-102 Workplace, ADP-67 Productivity, ADP-82 Business Satisfaction) | Two options below. | A blank or "We do not know" now counts as the worst answer in those six dimensions. |
| C3 | Add two **cloud questions**, on cost allocation (ADP-109) and on finding unexpected cost rises (ADP-110), to Cloud Economics, shown only with public cloud | Cloud Economics moves by 1 to 2 points. | None: a blank non-critical question is left out. |
| C4 | Remove the **overlaps**: retire ADP-23, CORE-44 and ADP-38; replace ADP-29 with ADP-108, a slider asked the right way round; ADP-06 and ADP-11 become signals for findings only, not scored | Movements of 1 to 5 points in Application, SaaS, Infrastructure and Benefits dimensions. | Same. |

**No finding is raised or lost** by any change, in any simulation.

### C2: two ways to make a question critical
- **Gentle (recommended).** Only the worst answer and "We do not know" fall to 0; every other answer keeps its score. A client with middling answers moves by 0 to 2 points.
- **Full curve.** Every answer moves onto the critical curve, as the existing critical questions use (for example 100, 85, 60, 30, 0). A client with middling answers drops 5 points on Value IQ, and Productivity drops 11 to 14 points.

## Before and after: a complete client (every question answered, all estates)
All four changes, with gentle C2. Scores are Cost IQ and Value IQ.

| Answers | Areas | Cost IQ | Value IQ | Dimensions not scored |
|---|---|---|---|---|
| Best | Default | 100 → 100 | 100 → 100 | 4 → 2 |
| Middle | Default | 53 → 54 | 52 → 50 | 4 → 2 |
| Worst | Default | 19 → 15 | 12 → 7 | 4 → 2 |
| Best | All | 100 → 100 | 100 → 100 | 0 → 0 |
| Middle | All | 54 → 54 | 53 → 52 | 0 → 0 |
| Worst | All | 14 → 12 | 13 → 9 | 0 → 0 |

## Before and after: the seven test clients
All four changes, with gentle C2. These clients answer 64 questions and leave the rest blank, so they show the effect of blanks.

| Client | Default areas: Cost / Value | All areas: Cost / Value | Not scored (default, all) |
|---|---|---|---|
| On-premises-heavy | 58→49 / 58→65 | 36→30 / 52→61 | 7→5, 4→0 |
| Cloud-heavy | 56→51 / 63→48 | 37→33 / 59→44 | 6→4, 5→1 |
| SaaS-heavy | 59→48 / 42→52 | 39→30 / 36→48 | 8→6, 7→3 |
| Outsourced | 48→37 / 63→53 | 35→24 / 60→51 | 7→5, 6→2 |
| Mixed | 51→48 / 60→57 | 35→34 / 55→52 | 7→4, 5→0 |
| Best possible | 100→90 / 100→100 | 74→63 / 90→92 | 4→2, 3→0 |
| Worst possible | 12→10 / 9→6 | 8→5 / 7→5 | 7→4, 6→1 |

The test clients' large moves come from blanks in the new default area and on the new critical questions. They would be updated to answer the new questions when 9.7.0 is built.

## What saved assessments see
- An assessment saved under 9.6.0 keeps its released result: reports regenerate from the archived bank.
- Reopening a saved draft under 9.7.0 removes answers to ADP-23, CORE-44, ADP-38 and ADP-29 and says which were removed, as the retirements of 8.0.0 did. ADP-29 is not converted to ADP-108 automatically, because it asks the question the other way round.

## Draft wording (C3 and C4)
- **ADP-109 (important).** "What share of cloud spend can be assigned to an owning team, product or service through tags, accounts or projects, and how is spend that cannot be assigned handled?" Answers run from "More than 90% is assigned; unassigned spend is reported and fixed each month." (100) down through 80, 60, 40 to "The share that can be assigned is not measured." (20), then "We do not know." (20).
- **ADP-110 (supporting).** "How are unexpected rises in cloud cost found and handled?" Answers run from automated alerts by service or team, investigated with the cause recorded (100), through weekly or monthly review against forecast (80), found on the monthly invoice (60), found at quarter end (40), to no routine check (20), then "We do not know." (20).
- **ADP-108 (important, replaces ADP-29).** "Approximately what share of committed transformation spend has a measurable business outcome defined?" (0 to 100%, higher is better).

## Release
Methodology 9.7.0 and a new release (2.9.0), a draft until the product owner approves it.

Four of the questions C4 retires carry finding triggers: F-018 (CORE-44 and ADP-29), F-013 (ADP-23) and F-009 (ADP-38). Each trigger would move to the question that is kept (CORE-20 and ADP-108, CORE-41, ADP-105), in a new finding calibration (7.6.0). The simulations above kept the old triggers, so the build would prove again, client by client, that no finding is lost.
