# Well-Architected IQ W2 recheck: strategy lead

**Date:** 22 Dec 2026. **Reviewer:** strategy-lead (agent). I advise; the owner decides.
**Inputs:** commit 5e1a15b, engine 0.3.0, code, page and goldens. Tests pass (57 of 57). Every constant is an LTM heuristic. I make no regulatory statements.

## 1. Verdict

- **WS5: signed.** The client view has no number anywhere. The headline, pillars, per-cloud scores, lowest pillars, below-target list, caps and AI readiness are all null; the page shows "Withheld: insufficient information". Both notices show; no codes.
- **WS19: signed.** Core posture is 3.0 Medium, with a missing share of 0. AI readiness reads "Insufficient information to score… The client cannot say whether AI is in use." There is one AIR-07 finding, and its next step is "Establish which AI services and tools are in use…".
- **Banner:** the condition I set (V1 to V3 built and rechecked) is met. The items below need not hold the banner. Fix N3 and N4 before first client issue. The rest of V21 is the owner's to close.

## 2. Implementation check

| Item | Built as intended? | Notes |
|---|---|---|
| STL-01 | Yes | When core posture is insufficient, AI readiness is also withheld. I agree: it is the conservative choice |
| STL-02 | Yes | In executive mode, 1 of 3 AI questions Unknown gives a share of 0.33, so a score is shown. 2 of 3 gives 0.67, so it is withheld. Exactly half Unknown gives 0.50, so a score is shown (1.2 Low), as the `>` rule intends. See N5 |
| STL-03 | Yes | The test covers every scenario. With partial answers the wording is wrong (N1) |
| STL-04 | Yes | WS19 reads "All rated pillars at 3.0" |
| STL-05 | Yes | "Indicative" with coverage as a weight share (43%). This is acceptable |
| STL-06 | Yes | The AI setting cannot move the core score, its sufficiency or its missing share |
| STL-07 | Yes, with a side effect | Critical Unknowns now sit below every confirmed gap (N2) |
| STL-08 | Yes | WS11 reads "SEC-02 on Azure, 10% of spend". The AI card cap names the cloud too |

## 3. New problems

**N1 (should): the AI-use fold text overstates.** Take `aiUse: unknown`, with AIR-07 at 3, AIR-03 at 2 and the rest Unknown. The kept finding says "the AI readiness questions could not be answered", but two were answered. AIR-07 also raises its own finding with nearly the same next step, so one cause gives two findings. Fix: say "N AI readiness questions could not be answered", and fold the Unknowns into AIR-07's finding when it has one. Golden effect: none (only WS5 and WS19 use `aiUse: unknown`, with every AI answer Unknown).

**N2 (should): the split buries Critical Unknowns.** In a WS1-style probe, 34 confirmed gaps, 8 of them Low, are listed before 2 Critical Unknowns. Fix: add a "Top five" across both lists, or split within each severity band. This is a page change only.

**N3 (should): the client view shows the priority number** (weight × gap) beside the severity. Client mode should hide scoring internals (FRAMEWORK S7). This is a page change only.

**N4 (should): the AI card says "9 controls scored"** when the score is withheld. Say "asked" instead. This is a page change only.

**N5 (consider): sufficiency is tested on the rounded share.** With spend split 52/48 between two clouds and 8 and 6 of 14 AI weight Unknown, the true share is 0.503. It is rounded to 0.50, so the result counts as sufficient and the client sees 1.5. Fix: compare the unrounded share. Golden effect: none.

**N6 (consider):** the WS5 client view has no scores, but the verdict notice begins "These scores describe…". Pass a variant to counsel with V8. Golden effect: notice text in WS5 only if it is a variant, or in all 24 scenarios if the notice is reworded.

**N7 (consider):** the client JSON still carries per-control `scoredLevel` and confidence values. The PDF (S4) must withhold them under the same rule. Golden effect: none.

## 4. Sources

None cited.
