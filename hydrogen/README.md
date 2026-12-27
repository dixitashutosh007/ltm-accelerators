# Hydrogen: virtual CIO agent for Google Antigravity

Hydrogen is an Antigravity workflow. You start it by hand with `/hydrogen`. It asks you two things, which
tool and which company, and then runs on its own:

1. It plays the CIO of the chosen company, using a researched persona file.
2. It opens the production LTM Vantage portal in Antigravity's browser, signs in and starts a new assessment
   named `[Virtual] <Company> <Tool>`.
3. It answers every question from the persona, estimating where the persona is silent.
4. It downloads the report into `hydrogen/runs/…` and writes an answer log saying where each answer came from.

## What is in this folder

| Path | Purpose |
|---|---|
| `.agent/workflows/hydrogen.md` (repo root) | The workflow prompt. Antigravity lists it as `/hydrogen`. |
| `hydrogen/PLAYBOOK.md` | Answering, estimating, naming, logging and guardrail rules |
| `hydrogen/tools.md` | Portal URL, the seven tools, their paths and report buttons |
| `hydrogen/personas/` | 40 company personas (20 BFSI, 20 other industries) and `INDEX.md` |
| `hydrogen/credentials.local.example.md` | Template for the git-ignored test-account file |
| `hydrogen/runs/` | Run outputs (git-ignored) |

## One-time setup

### 1. Create a dedicated test account on the portal

Do this as an admin on the LTM Vantage home page (production).

1. Create a user such as `hydrogen-test@ltm.com`. The address must be one the platform admits: `ltm.com`
   always is. Any other domain, or the single address, must first be allowed in **Access Control**. Otherwise
   the sign-up check refuses it.
2. Set a password of at least 8 characters with an upper-case letter, a lower-case letter, a number and a
   symbol. The portal sets it as the permanent password, so no first-login change is needed.
3. Give it **Take Assessment** on all seven tools: Cost IQ, Sovereign IQ, FinOps IQ, Strategy IQ, Cloud IQ,
   Resilience IQ and Modernize IQ. Do not give it Edit Engine or admin rights.
4. Make sure the account has **no MFA**. If your user pool forces MFA, the agent stops at the sign-in page.
   Then either exempt this account or sign in by hand before each run (see step 4).

### 2. Install Antigravity and open the workspace

1. Install Google Antigravity from `antigravity.google` and sign in.
2. Clone this repository and open its root folder (`ltm-accelerators`) as the workspace.
3. Copy `hydrogen/credentials.local.example.md` to `hydrogen/credentials.local.md` and fill in the test
   account. The file is git-ignored.

### 3. Let the agent run unattended

In Antigravity **Settings → Agent** (names can differ slightly between versions):

| Setting | Value | Why |
|---|---|---|
| Review policy (artifact review) | **Always proceed** or **Agent decides** | So it does not stop for plan approval |
| Terminal command auto execution | **Auto** (or Turbo) | To create the run folder and move downloads. Keep the deny list for `git push` and `rm -rf`. |
| Browser JavaScript execution | **Allowed** | Some tools use rich controls |
| Browser URL allowlist | add `main.d199dq940iqyj2.amplifyapp.com` | So the browser may open the portal without asking |

The first time the agent uses the browser, Antigravity asks you to install its Chrome extension. Accept it
once. The Antigravity browser profile keeps the session, so later runs may already be signed in.

**Downloads.** The Antigravity browser saves files to its Chrome profile's download folder, usually
`~/Downloads`. The workflow moves the newest matching file into the run folder. If yours goes elsewhere, set
the Chrome download folder in the Antigravity browser profile, or tell the workflow the path in
`hydrogen/tools.md`.

### 4. Check the workflow is visible

Open the Agent panel or the Agent Manager in the workspace and type `/`. `hydrogen` should be in the list.
If it is not, your Antigravity version may read workflows from another folder: open
**Customizations → Workflows → + Workspace**, name it `hydrogen` and paste the contents of
`.agent/workflows/hydrogen.md`.

## Running it

1. In the Agent Manager, start a new conversation in this workspace. The best model is the strongest one you
   have, because long forms need careful reading.
2. Type `/hydrogen`.
3. Reply to its one question, for example `3 workshop, 1` (FinOps IQ in workshop mode, as Absa Group) or
   `Cost IQ, random BFSI`.
4. Leave it. Expect about 20 to 40 minutes for Cost IQ (143 questions) and 5 to 15 minutes for the shorter
   tools. You can watch in the browser window, or check the Agent Manager inbox for when it finishes.

It stops early only if the sign-in needs MFA, a password change or a CAPTCHA, or if the account lacks a
permission.

## Things to know

- **Runs go into production.** Each run creates a real assessment (and for some tools an archived report)
  named `[Virtual] …`. Filter on `[Virtual]` in the reports archive and dashboards, or delete the runs there
  as an admin after testing.
- **Personas are virtual.** Public facts (HQ, revenue, headcount, regulators) are approximate figures from
  annual reports and public information up to 2025. Every technology figure (spend, cloud mix, data centres,
  maturity) is an estimate. Never show a Hydrogen report to the named company or present it as their
  position.
- **Assumed identities.** "Charles and Stanlet" is taken to mean Charles Stanley (UK wealth manager)
  and "FLS Mining" to mean FLSmidth. "Langen" is Langan Engineering and Environmental Services, a US
  engineering consultancy.
- **Repeatable.** The same persona and tool should give much the same answers each time, because the answers
  come from the persona file. To change a company's story, edit its YAML file.
- **The answer log is QA for the tools.** Its "Tool issues seen" line records validation errors and confusing
  questions. Collect these from several runs for the accelerator owners.
