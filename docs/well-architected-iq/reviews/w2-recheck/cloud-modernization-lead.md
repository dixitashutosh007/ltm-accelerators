# Well-Architected IQ W2 recheck: Cloud and Modernization

**Date:** 22 Dec 2026  **Reviewer:** `cloud-modernization-lead` (AI practice-lead agent; advises, does not sign off)  **Reviewed:** commit 5e1a15b, engine 0.3.0, rules 0.3.0, catalogue 0.5.1, goldens WS1–WS24.

**Method.** I read the code and the golden file, and `vitest run well-architected-iq` passes (96 tests). I ran all 24 scenarios through the consultant result and `clientView()`, and re-ran my earlier probes. The scripts are in `/tmp/claude-0/s/997277037040/scratchpad/cml-recheck/`. Every constant is an LTM heuristic. This report makes no regulatory statements.

## 1. Verdict

- **WS5: I sign it.** The client view has no score anywhere: the headline, pillars, per-cloud scores, lowest pillars, caps and AI readiness are all withheld. The page shows "Withheld: insufficient information". The 56 findings remain until W4 (V18).
- **WS19: I sign it.** Core posture is 3.0 and missing share is 0. The AI readiness score is withheld from the client. The folded finding has plain wording and the right next step ("Establish which AI services and tools are in use…").
- **Lifting the banner:** I have no remaining must items. From my side the banner can lift after counsel approves the notice text (V21) and the FinOps lead signs WS16. I recommend building RCK-CML-01 and 02 first.

## 2. Implementation check

| Item | Result |
|---|---|
| SCN-CML-01 | Built. In WS5 every client-view score, confidence and cap is null |
| SCN-CML-02 | Built. Headline probe: the same core answers give the same result under all four AI settings (1.3 with 0.49 missing; insufficient at 0.55). AI readiness has its own test |
| SCN-CML-03 | Built. No review code and no "scores are not changed" in any of the 24 scenarios, in either view |
| CML-04 | Built. No ordering violation in any scenario |
| CML-05 | Built. WS4 and WS19 show all pillars tied; WS16 shows COST and SUS at 1.0 |
| CML-06, 08, 11 | Built. The indicative notice counts core questions apart from AI questions; cap notes name the cloud and its share |
| CML-07 | Built. WS1 OPS is Low, with OPS-07 not confirmed |
| Cross-cloud cap, OPS | Holds. WS11: SEC 2.0 held by SEC-02 on Azure, headline 3.7. WS13: OPS 2.0 held by OPS-04 |
| WS20–WS24 | WS20 SEC 2.0, core 3.7; WS21 COST 3.8; WS22 REL 3.1; WS23 REL 3.3; WS24 COST 1.0, SUS 0.4. PERF and AUTO as expected |

## 3. New problems

| ID | Tag | Problem | Change | Golden effect |
|---|---|---|---|---|
| RCK-CML-01 | should | In WS21 the guard reads "COST-01 on Azure, 10% of spend cannot exceed 2.0" beside COST 3.8. `pillar.cap` is `{value: 2, binds: true}` on a pillar scoring 3.8, so a PDF or backlog that reads it would state the wrong limit | Word it as "Azure (10% of spend): cost cannot exceed 2.0 there while COST-01 is at level 0". Either document `cap.value` as the per-cloud cap, or set `binds` to false at pillar level | WS21 `capped` and COST `cap` if the field changes; otherwise page only |
| RCK-CML-02 | should | The client view shows each finding's priority number ("Critical 9"). In WS5 these are the only figures left on a page that promises no scores | Remove `priority`, `gap` and `weight` from the client view; keep severity | None |
| RCK-CML-03 | consider | WS21 shows a 4.0 High headline (3.97 rounded) beside a Critical finding | Build V19 in W4 as planned, with WS21 as its test | WS21 headline 4.0→3.9 when V19 lands |
| RCK-CML-04 | consider | "Next step" is the next level's description, so it reads as a state, not an action. COST-01 at level 0 gives "Under 70% of cost allocated" | In W4, write each next step as an action toward the target | None (`nextStep` is not in the golden file) |
| RCK-CML-05 | consider | The notice says "These scores describe…" even when every score is withheld | Change it to "This assessment describes…" before counsel's review | Notice text in all 24 scenarios |

## 4. Sources

None cited. The evidence is the repository at commit 5e1a15b.
