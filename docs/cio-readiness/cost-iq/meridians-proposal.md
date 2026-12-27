# Cost IQ Meridians: weighting proposal (approved)

**Date:** 22 Dec 2026
**Status:** approved by the product owner on 22 Dec 2026 ("Approve Meridians"), as drafted: the four profiles, the weights in section 2, the approved steps (0.75 / 1.25 / 1.5) and the rules in section 4. The weights are LTM judgement; no published framework gives per-area weights by enterprise type. Built in methodology 9.4.0 (`methodology-9.4.0-change-record.md`).
**Source:** the owner chose "Meridians Option B" on 22 Dec 2026: profiles with their own area weights, drafted for approval before any build.

## 1. What a Meridian is

- An enterprise profile the consultant **chooses at the start of an assessment**. It is never inferred from the answers, which Gravitas's modifiers already do.
- It sets **how much each area (dimension) counts** in the cost and value headlines. Area scores themselves do not change: they are Gravitas's.
- It is **recorded on the result** and named in the report: "Scored with Gravitas, Meridian Regulated."
- With no Meridian chosen, scoring is exactly as today.

## 2. The four profiles and their weights

An area not listed counts 1, as today. The weights use the same steps as Gravitas's approved modifiers: 0.75 (less), 1.25 (more), 1.5 (much more).

| Area | Regulated | Public Sector | Outsourced | Cloud-native |
|---|---|---|---|---|
| COST-01 Spend Transparency | 1.25 | 1.5 | 1.25 | |
| COST-02 Cost Governance | 1.5 | 1.5 | 1.25 | |
| COST-03 Cloud Economics | | | | 1.5 |
| COST-04 SaaS & Software Economics | | | | 1.25 |
| COST-05 Infrastructure Economics | | | 0.75 | 0.75 |
| COST-06 Workforce Economics | | 1.25 | 0.75 | |
| COST-07 Vendor & Commercial Economics | 1.25 | 1.5 | 1.5 | |
| COST-08 Operations Economics | | | 1.25 | 1.25 |
| COST-09 Architecture & Technology Economics | 1.25 | | | 1.25 |
| VALUE-02 Investment Effectiveness | 1.25 | 1.25 | | |
| VALUE-03 Benefits Realization | | 1.5 | | |
| VALUE-04 Technology Productivity | | | | 1.25 |
| VALUE-05 Strategic Agility | | | | 1.25 |
| VALUE-06 Business Satisfaction | | | 1.25 | |

**Why:**
- **Regulated** (banking, insurance, healthcare, energy, telecoms). Supervisors expect governed, explainable spend and control of third-party and technology risk. So governance, transparency, vendors, architecture (which carries data and security) and investment effectiveness count more.
- **Public Sector.** Accountability for public money, procurement rules and benefits realisation dominate, and workforce cost is often the largest controllable line. So transparency, governance and vendors count much more, and benefits realisation, investment effectiveness and workforce count more.
- **Outsourced** (most delivery by suppliers). Commercial and supplier management is where cost is won or lost, and the client runs little infrastructure or internal workforce itself. So vendors count much more, transparency, governance, operations and business satisfaction count more, and infrastructure and workforce count less.
- **Cloud-native.** Cloud and SaaS are the main cost lines, and the cost of running them depends on operations and architecture. So cloud counts much more; SaaS, operations, architecture, productivity and agility count more; and infrastructure counts less.

## 3. Effect on the reference clients

Cost / value headlines out of 100. The reference clients record no spend split.

| Reference client | Gravitas | Regulated | Public Sector | Outsourced | Cloud-native |
|---|---|---|---|---|---|
| On-premises-heavy | 58 / 58 | 58 / 57 | 57 / 60 | 56 / 58 | 58 / 58 |
| Cloud-heavy | 56 / 63 | 55 / 63 | 55 / 63 | 56 / 63 | 56 / 62 |
| SaaS-heavy | 59 / 42 | 60 / 42 | 60 / 38 | 60 / 42 | 59 / 43 |
| Outsourced | 48 / 63 | 50 / 62 | 51 / 65 | 50 / 63 | 46 / 62 |
| Mixed | 51 / 60 | 51 / 59 | 52 / 60 | 51 / 60 | 50 / 61 |
| Best / worst possible answers | 100 / 100, 12 / 9 | 100 / 100, 13 / 9 | 100 / 100, 12 / 8 | 100 / 100, 13 / 9 | 100 / 100, 12 / 9 |

**The effect is modest: at most 4 points.** Two reasons:
1. A weight of 1.5 against 1 moves a headline only where the area's score differs a lot from the others.
2. Several areas are unscored for these clients (too few answers), so their weights have nothing to act on. For example, Cloud-native's Cloud Economics weight does nothing for the outsourced client, which has no cloud score.

A stronger scale (0.5 / 1.5 / 2 in place of 0.75 / 1.25 / 1.5) roughly doubles the effect. For example, the outsourced client under Public Sector goes from 48 / 63 to 53 / 67, and under Cloud-native from 48 / 63 to 44 / 60. That scale goes beyond the bounds the owner approved for Gravitas's modifiers (0.75 to 1.5).

## 4. Rules proposed

1. **Which methods:** a Meridian applies with Gravitas and Amplitude. It is refused with Fulcrum, whose area weights come from the spend split.
2. **With a spend split:** the Meridian weight multiplies Gravitas's spend weight. The combined weight is held between 0.5 and 2, the bounds approved on 30 Nov 2026.
3. **Recording:** the result records the Meridian's ID and name. A result without one is unchanged.
4. **Not in the first build:** choosing a Meridian on the page or the API. As with Amplitude and Fulcrum, it is engine-only until the method-choice change.
5. **Names:** before "Meridian" appears in client reports, check that it does not clash with an existing LTM or market product name (as the modular design already notes).

## 5. Decisions for the product owner

1. **Profiles:** these four, or a different list.
2. **Weights:** approve the table in section 2, or amend it.
3. **Scale:** the approved steps (0.75 / 1.25 / 1.5, as proposed), or the stronger scale (0.5 / 1.5 / 2).
4. **Rules:** approve section 4, or amend it.

After approval, the build is a governed draft release with its own change record, the same process as Amplitude and Fulcrum.
