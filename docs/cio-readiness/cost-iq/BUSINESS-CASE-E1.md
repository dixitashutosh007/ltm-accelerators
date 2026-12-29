# Cost IQ: business case per lever (E1)

**Date:** 29 Dec 2026. **Engine:** 11.6.0. **Plan item:** production plan 4.7, product-grade plan E1. This rebuilds the feature of old PR 133 on the current engine: that PR was written before the exact-spend rule (B-1), the evidence gate, the reconciliation and stored calculations, and could no longer merge.

## Owner decisions (29 Dec 2026)
| # | Question | Decision |
|---|---|---|
| 1 | Which levers get a business case | **Every sized lever**: a counted finding that has an amount, which needs the exact annual spend in scope (B-1). Each line shows its evidence status. The totals add up only the levers in the evidence-supported total. |
| 2 | Phasing | **A-09**, the rule the measured licence lever uses: year one earns a quarter of the run rate, years two and three all of it, and a fifth of the one-off cost recurs each year. It is read from that lever (`non-cloud-levers.json`, LEV-11), so there is one source. |
| 3 | Advisory steps | **The step is costed as itself.** The report says the cost of making the change is agreed once the saving is measured, so its payback is optimistic. A step serving several levers is costed once, on the largest. |

## How it works
- **One-off cost:** the effort of the first recommended step that addresses the finding, which is the sum of its delivery-library workstreams in FTE-weeks, at the client's own cost of one FTE-month. That rate is the one the consultant already records with the measured figures (`internalRatePerFteMonth`).
- **No rate, or a rate in another currency:** the case shows effort only and says why. LTM never assumes a salary or an exchange rate.
- **Payback:** the first month in which the saving earned so far covers the one-off cost and the running cost so far, shown from the best case (high saving, low cost) to the worst. Beyond 36 months it says "Not within three years".
- **Net over three years:** the run rate × (a quarter + 1 + 1), less the one-off cost and three years of running cost.
- **When it's computed:** with each calculation, at completion and on every supported change after it (`calculation.ts`), and stored with it. An issued report never changes. A calculation made before engine 11.6.0 has no business case, and its report shows none.
- **Where it appears:** the full report, consultant and client editions, after the value charts. Not in the two-page brief. Client editions stay blocked pending counsel.
- **Traced figures:** every figure is traced (`case.lines[F-…].*`, `case.total.*`, `case.ratePerFteMonth`), with assumption A-21 and the indicative assumptions.

## Limits
- **Confidence:** the phasing is an LTM heuristic copied from the licence lever, confidence Low, pending calibration on delivered work.
- **Advisory steps:** the case for one is optimistic by design. The cost of the change it recommends is not known until the saving is measured.
- **Exclusions:** external fees, tools and contract penalties are not included.
