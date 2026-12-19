# Hydrogen tool catalogue

**Base URL (production):** `https://main.d199dq940iqyj2.amplifyapp.com`

If the portal moves to a custom domain, change the base URL here only.

**Browser download folder:** `~/Downloads` (change this if the Antigravity browser profile saves elsewhere).
After each download, move the newest file there into the run folder.

Sign-in is the shared LTM Vantage (Cognito) sign-in on the home page. One sign-in covers every tool. The test
account needs the **Take Assessment** permission for each tool (set by an admin on the home page). If a tool
refuses access, stop and tell the user which permission is missing.

Start each tool from its card's "Start assessment" or "Take assessment" button on the home page. Use the
path below only if the card is missing.

| # | Tool name (for the run label) | Tool id | Path | Modes to ask about | Report download (on the results page) |
|---|---|---|---|---|---|
| 1 | Cost IQ | cost-iq | `/cost-iq-v10` | none | "Download report" at the end of the page. Choose the consultant edition. |
| 2 | Sovereign IQ | sovereign-iq | `/sovereign-iq` | executive or workshop | "Download report (PDF)", plus "Download backlog (CSV)" |
| 3 | FinOps IQ | finops-iq | `/finops-iq` | executive or workshop | "Download report (PDF)", plus "Download backlog (CSV)" |
| 4 | Strategy IQ | strategy-iq | `/strategy-iq` | none | "Download Executive Vector PDF Pack", plus the ".md SOW" if offered |
| 5 | Cloud IQ | cloud-iq | `/cloud-iq` | none | "Download Executive PDF Pack" |
| 6 | Resilience IQ | resilience-iq | `/resilience-iq` | none | The report or export control on the results view. If there is none, print to PDF. |
| 7 | Modernize IQ | modernization-iq | `/modernization-iq` | none | "Download Executive PDF Dossier" |

## Notes per tool

- **Cost IQ** (143 questions, 18 dimensions). This is the longest run. It asks for spend splits, vendor and
  workforce figures, so take them from `estimated.it_spend` and `estimated.workforce`. Save as you go.
- **Sovereign IQ** (includes the former Posture IQ). It asks about regions, entities, data classes, where
  data and backups are kept, key control, providers' parent jurisdictions, NIS2, DORA, critical-infrastructure
  status and board appetite. The persona's `regulators`, `footprint` and `estimated.data` blocks answer
  most of it.
- **FinOps IQ** asks for the infrastructure posture, cloud providers, scope, annual spend per provider with a
  currency, and the expected change over 12 months. Use `estimated.cloud` for these. Executive mode is the
  short board-level set, and workshop mode is the full set.
- **Strategy IQ** asks for the company and organisation name in its intake. Enter the run label in both.
- **Modernize IQ** asks for a "Client Name". Enter the run label.

Button labels come from the page code as of December 2026. If a label has changed, use the control that does
the same job and note the change in the answer log.
