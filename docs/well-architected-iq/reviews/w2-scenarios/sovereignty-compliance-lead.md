# W2 scenario review: security pillar, caps, evidence labels and notices

**Reviewer:** sovereignty-compliance-lead (agent). I advise; the product owner decides. **Date:** 21 Dec 2026. **Engine** 0.2.0, **rules** 0.2.0, **catalogue** 0.5.0, branch `claude/focused-carson-kg0jm5`.
**Method:** I read W2-CALIBRATION.md, `engine-rules.json`, `evaluate.ts` (NOTICE, `capFor`, the pillar roll-up), `client-view.ts`, the page (`app.js`), the goldens for WS1–WS19 and the scenario inputs. I ran the WAIQ tests (82 passed), and ran probes and a what-if patch from scratch scripts. Nothing in the repository changed except this file. Every constant is an LTM heuristic. This report makes no regulatory statements.

## 1. Verdict

**Sign off with changes.** I would sign the SEC outcome for all nineteen scenarios. Two of my calibration findings were built differently from what I intended, though. First, secrets in code (SEC-04) or management ports open to the internet (SEC-05) at level 0 no longer cap the pillar or raise a Critical finding. A strong estate with either gap reads SEC 3.7 High with core posture 4.0 (SCN-SCL-01, must). Second, the counsel-facing notice text is not pinned by any test or checked for banned phrases.

## 2. Implementation check

| Finding | Built as | Matches my intent? | Matters? |
|---|---|---|---|
| CAL-SCL-01 cap at 2.5 on a Critical finding | Capping control at level 1 caps at 2.5 (K4) | Partly. I meant any Critical finding, including weight-2 controls at level 0. K5 (Critical only for capping controls) removed that path | **Yes**: SEC-04 or SEC-05 at 0 gives SEC 3.7, a High finding and no cap (SCN-SCL-01) |
| 02 carry caps across clouds | Lowest cap of any rated cloud (K1) | Yes | WS11 SEC 2.0, held by SEC-02 on Azure at 10% of spend |
| 03 "works well" needs evidence | All 14 capping controls; "Reported, not yet evidenced" list | Yes, and wider than I asked | – |
| 04 executive coverage and ceiling | Ceiling Medium; "Executive questions cover 48% of this pillar" | Yes (a percentage instead of "4 of 12") | No |
| 05 overlays prominent; W5 data-only | Notice above the headline; W5 principle in section 4 | Yes | Notice shows raw codes (SCN-SCL-03) |
| 06 not-a-compliance-verdict statement | Fixed notice, always present, in client view | Shorter wording. The region-triggered Sovereign IQ pointer and the new banned phrases were not built, and are not listed as deferred | Partly (SCN-SCL-02, 05, 08) |
| 07 stacked cap 1.5 | Two or more capping controls at 0, Unknown or blank, **within one cloud** | Yes | Cross-cloud case not stated (SCN-SCL-07) |
| 08 SEC-12 in estate executive set | 23 questions | Yes | – |
| 09 "Self-reported" label | No capping control with document or automated evidence | Yes | – |
| 10 add WS10–WS12 | WS11, WS12, WS14 | WS12 exactly as proposed. WS11 uses SEC-02 instead of SEC-12. WS14 uses GCC regions instead of EU and UK, and SEC-07 Unknown instead of SEC-09 | No EU or UK regulated scenario (SCN-SCL-08) |
| 11 graded documents | Deferred to W3 | Deliberate | No |
| 12 claim wording | CLM-WAF-002 lists the nine by ID; CLM-WAF-007 extended | Yes | – |
| 13 W5 BFSI inputs | Deferred; UK and GCC still UNSOURCED (section 7) | Deliberate | No |

## 3. Scenarios

| # | SEC outcome | Sign in front of a CISO? |
|---|---|---|
| WS1 | 2.0 Low, held by SEC-09 Unknown | **Yes with a note**: SEC-05 at 0 (ports open) shows as High, not Critical (SCN-SCL-01). Client view blocked by blanks |
| WS2 | 1.5 Medium, stacked cap from Azure, Azure named weakest | **Yes** |
| WS3 | 2.0 Low, held by blank SEC-03 | **Yes**: the client view stays blocked until it is answered |
| WS4 | 2.0 Medium, indicative, SEC-07 under "reported, not yet evidenced" | **Yes with a note**: all three notices present; the overlay notice reads "(bfsi, sa, ae)" (SCN-SCL-03) |
| WS5 | 0.0 Low, insufficient information | **Yes with a note**: the client view still shows SEC 0.0 under "shown for the consultant only" (SCN-SCL-04) |
| WS6 | 4.0 High, all documented | **Yes** |
| WS7 | 3.0 Medium, self-reported | **Yes** |
| WS8 | 2.5 Medium, Medium findings only | **Yes** |
| WS9 | 3.0 Medium, self-reported | **Yes** |
| WS10 | 2.2 Medium; SEC-07 level 1 Critical; 2.5 cap not binding | **Yes** |
| WS11 | 2.0 High, held by SEC-02 on Azure; core 3.7 | **Yes with a note**: "Security held at 2.0" is shown beside the headline. MFA on AWS appears in "works well" for AWS only, labelled by cloud |
| WS12 | 2.5 High, held by SEC-02 level 1; core 3.8 | **Yes**: exactly the result I proposed |
| WS13 | 3.0 Medium, self-reported | **Yes** |
| WS14 | 1.4 Low; two Critical 9s; 1.5 cap not binding | **Yes with a note**: SEC-07 is Unknown but the cap line names it the same way as a confirmed gap (SCN-SCL-06). GCC rather than EU/UK |
| WS15 | 4.0 High | **Yes** |
| WS16 | 2.0 Medium, all level 2 | **Yes** |
| WS17 | 3.0 Medium, self-reported, executive bank | **Yes**: the labels "Self-reported" and "Indicative" carry it |
| WS18 | 3.0 Medium | **Yes** |
| WS19 | 3.0 Medium | **Yes** |

## 4. Findings

**SCN-SCL-01 (must): secrets in code and open management ports cannot cap SEC.** The catalogue defines level 0 for SEC-04 as "Secrets in code or config files" and for SEC-05 as "Management ports open to the internet, and networks flat". Both are weight 2, not capping, so priority 6 is held at High (K5) and no cap applies. Probe: workshop estate on AWS, every answer at level 4 with a document, then SEC-04 or SEC-05 at 0. Result: SEC 3.7 High, core posture 4.0 High. AWS rates the matching best practices "Level of risk exposed … High": SEC02-BP03 (https://docs.aws.amazon.com/wellarchitected/latest/framework/sec02-bp03.html) and SEC05-BP02 (https://docs.aws.amazon.com/wellarchitected/latest/framework/sec05-bp02.html), both checked 21 Dec 2026. **Change:** set `capsPillar: true` on SEC-04 and SEC-05 (catalogue 0.5.1; weights unchanged). Add them to the CLM-WAF-007 list (16 capping controls). Add a WS20 scenario: strong estate, SEC-04 at 0 with a document, expected SEC 2.0 and core 3.7. **Golden effect** (measured with an in-memory patch):
- WS1: SEC 2.0 → 1.5 (stacked: SEC-05 at 0 and SEC-09 Unknown), core posture 1.7 → 1.6, Criticals 5 → 6.
- WS2: Criticals 9 → 10. No score change.
- WS5: Criticals 13 → 15.
- Stated SEC-04 or SEC-05 entries move from "works well" to "reported, not yet evidenced" in WS1, WS2, WS3, WS7, WS8, WS9, WS10, WS13, WS18 and WS19.
- No executive scenario changes, because neither control is in the executive set.

**SCN-SCL-02 (should): pin and lint the notice text.** The goldens record only notice IDs. The wording counsel will approve lives in `evaluate.ts` code, which `scripts/check-claims.cjs` does not scan, and neither is `engine-rules.json` (its `reason` and `nextStep` text reaches findings). **Change:**
- Move the NOTICE strings into a versioned data file, or into `engine-rules.json`, and add that file to `LANGUAGE_CHECKED`.
- Add the banned patterns `\bnon-?compliant\b` and `\bmeets the requirements of\b`. Neither matches any file checked today.
- Record the notice text in `goldenView`, so any change after counsel's review shows in the diff.

**Golden effect:** every scenario gains its notice text. No score changes.

**SCN-SCL-03 (should): overlay notice shows codes.** The notice reads "(bfsi, sa, ae)". The page's own footnote maps codes to names, but the notice does not. **Change:** the engine writes the labels, for example "(Banking, financial services and insurance; Saudi Arabia, United Arab Emirates)". **Golden effect:** none, unless SCN-SCL-02 is done first.

**SCN-SCL-04 (should; shared with the strategy lead, K7): client view contradicts the insufficient-information notice.** `clientView` withholds only `overall.score`, so the pillar table still shows SEC 0.0 beneath "The scores are shown for the consultant only". **Change:** when the result is insufficient, null the pillar and per-cloud scores in the client view as well, or reword the notice to "The headline score is withheld". Add a client-view test. **Golden effect:** none, because the goldens record the consultant view.

**SCN-SCL-05 (consider; for counsel): notice wording.** The wording below is my proposal for counsel, not legal advice.
- Verdict notice: replace "For regulatory exposure and data sovereignty, use Sovereign IQ" with "Regulatory exposure, data transfers and data sovereignty are assessed separately in LTM's Sovereign IQ." It reads as advice rather than a product push (scorecard area 12).
- Overlay notice: replace "recorded but not yet applied" with "recorded only". The current wording promises future behaviour. When W5 applies overlays, the notice must keep "regulatory requirements are not assessed here".

**Golden effect:** none.

**SCN-SCL-06 (consider): Unknown in the cap line.** "Cannot exceed 1.5 because of SEC-02, SEC-07" (WS14) does not say that SEC-07 is Unknown. **Change:** add "(Unknown)" or "(not answered)" after the control ID on the page. **Golden effect:** none.

**SCN-SCL-07 (consider): stacking is per cloud.** Probe: AWS/Azure 50/50, SEC-02 at 0 on AWS and SEC-07 at 0 on Azure. Result: SEC 2.0, not 1.5. This is defensible, but a CISO may ask about it. **Change:** add "within one cloud" to CLM-WAF-007. **Golden effect:** none.

**SCN-SCL-08 (consider): regulated-market coverage and the deferred pointer.**
- Coverage: all three regulated scenarios (WS4, WS14, WS17) are GCC. **Change:** set WS14 regions to `eu`, `uk`, as I originally proposed. **Golden effect:** only the WS14 `overlaysNotApplied` list changes.
- Deferred pointer: CAL-SCL-06's contextual Sovereign IQ pointer (a region is set and SEC-03, SEC-06 or SEC-07 is below target) is neither built nor recorded. **Change:** list it as deferred to W5 in W2-CALIBRATION section 4.

## 5. Decisions for the owner

| # | Decision | Options | Recommended default |
|---|---|---|---|
| S1 | SEC-04 and SEC-05 at level 0 (SCN-SCL-01) | (a) `capsPillar` on both: one model, cap 2.0 at 0 and 2.5 at level 1, Critical at priority 6; (b) a rules-only cap at level 0 for these two, with "works well" lists unchanged; (c) no change | **(a)**, with WS20 added and the goldens regenerated |
| S2 | Notice text as a pinned, linted data file (SCN-SCL-02) | Yes / keep it in code | **Yes**, before counsel reviews it, so the text counsel approves is the one that ships |
| S3 | Client release | After S1, SCN-SCL-02 to 04 and counsel's review / now | **After.** Keep the page banner until then |
