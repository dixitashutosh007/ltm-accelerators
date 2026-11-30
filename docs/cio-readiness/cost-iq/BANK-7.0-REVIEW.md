# Cost IQ bank 7.0: review pack for practice-lead workshop 1

**Date:** 30 Nov 2026. **Drafted by:** Claude, for the product owner. **For:** the LTM practice lead (workshop 1, week 3 of `PRODUCTION-PLAN.md`). The practice lead calibrates; the owner decides. Nothing here is approved.

**What changed:** 17 new questions (ADP-68 to ADP-84), 13 new findings (F-023 to F-035), a `MAINFRAME` option on the footprint question (CORE-01), six proposed planning rates, methodology `7.0.0`, release `COSTIQ-2.0.0-DRAFT`. Saved assessments keep the release they were made under.

## What to decide in the workshop

1. **Wording and option ladders** for each question below: is each level distinct, ordered best to worst, and answerable by a CIO in under a minute?
2. **Triggers:** which answers raise each finding (listed per question).
3. **Planning rates** for F-029 to F-034 (section 3). Proposed within the span already used for comparable levers; no published source.
4. **Score steps:** each new question scores 100/70/40/20 with Don't know at 20; the older bank mostly uses 100/80/60/40/20 on five levels. Keep, or move to five levels?
5. **Run length:** an executive run is now 56 to 71 questions (was 49 to 63). Six of the new questions are asked of every client. In 2.0 the run is split across several respondents (plan 4.2).
6. **Data platforms (F-033):** sized here today; drop the range if FinOps IQ sizes data cloud platforms for the same client.

## 1. New questions

| ID | Asked when | Scores | Question | Raises |
|---|---|---|---|---|
| ADP-68 | every client (baseline) | Investment Effectiveness, Strategic Agility | How well do you know, and manage, the split of technology spend between running the business and changing it (new capability and transformation)? | F-023 on NOT_SPLIT, UNKNOWN |
| ADP-69 | every client (baseline) | Spend Transparency | How consistently is technology spend planned and reported as capital and operating spend, under a capitalisation policy that technology and finance apply the same way? | F-024 on FINANCE_ONLY, INCONSISTENT, UNKNOWN |
| ADP-70 | every client (baseline) | Cost Governance | How accurately is technology spend forecast, and how quickly are differences from budget acted on? | F-025 on ANNUAL, LATE, UNKNOWN |
| ADP-71 | every client (baseline) | Vendor & Commercial Economics | How well do you know how concentrated technology spend is across suppliers, and is that concentration managed? | F-026 on PARTIAL, NOT_CONSOLIDATED, UNKNOWN |
| ADP-72 | focus area: AI & Emerging Technology | SaaS & Software Economics | For paid AI assistant seats (for example assistants built into productivity, development or customer-service tools), how well is the number of seats matched to the people who actually use them? | F-027 on BROAD, NOT_KNOWN, UNKNOWN |
| ADP-73 | focus area: AI & Emerging Technology | Cloud Economics | How is the cost of metered AI model use (tokens, inference and API calls) tracked and controlled? | F-027 on INVOICE, UNTRACKED, UNKNOWN |
| ADP-74 | focus area: SaaS & Licensing | SaaS & Software Economics | How well do you know your exposure to a licence audit or true-up from your largest software vendors? | F-028 on ON_NOTICE, NOT_RECONCILED, UNKNOWN |
| ADP-75 | focus area: Network | Infrastructure Economics | How actively are telecom and mobile services (circuits, lines, mobile plans, calling and collaboration services) matched to use and to current contracts? | F-029 on INVOICE_ONLY, UNMANAGED, UNKNOWN |
| ADP-76 | focus area: Security | Architecture & Technology Economics | How often is the security tool estate reviewed for overlapping capability, and are overlapping tools retired? | F-030 on AD_HOC, NOT_REVIEWED, UNKNOWN |
| ADP-77 | footprint includes ON_PREM, PRIVATE_CLOUD, VMWARE, COLO, MAINFRAME, SOFTWARE | Vendor & Commercial Economics | For hardware and software that is stable or near the end of the vendor's main support period, how is support bought? | F-031 on DEFAULT, UNKNOWN |
| ADP-78 | footprint includes MAINFRAME | Infrastructure Economics | How actively is mainframe cost managed, including software charges tied to capacity and a plan for each workload? | F-032 on CONTRACT, FIXED, UNKNOWN |
| ADP-79 | focus area: Data | Architecture & Technology Economics | For consumption-priced data platforms (cloud data warehouses, lakehouses and analytics services), how is consumption governed? | F-033 on INVOICE, UNGOVERNED, UNKNOWN |
| ADP-80 | focus area: Workforce | Workforce Economics | How actively are management spans and layers in the technology organisation reviewed? | F-034 on ON_REORG, NOT_MEASURED, UNKNOWN |
| ADP-81 | focus area: Workforce | Workforce Economics | How is the location of technology work (onshore, nearshore or offshore; own centres or suppliers) decided? | F-034 on SUPPLIER_LED, HISTORIC, UNKNOWN |
| ADP-82 | every client (baseline) | Business Satisfaction | How is business leaders' satisfaction with the value of technology measured, and is it used? | F-014 on INFORMAL, NOT_GATHERED, UNKNOWN |
| ADP-83 | every client (baseline) | Business Alignment | Who decides the order of technology investment, and against what? | F-021 on TECH_LED, SPONSOR_LED, UNKNOWN |
| ADP-84 | footprint includes ON_PREM, COLO | Infrastructure Economics | How well is data-centre energy use known and managed? | F-035 on BILLED, HIDDEN, UNKNOWN |

### Options, best to worst

**ADP-68.** How well do you know, and manage, the split of technology spend between running the business and changing it (new capability and transformation)?

- `MANAGED` (100.0): The run and change split is measured at least quarterly, has a target agreed with the business, and run savings are deliberately moved into change.
- `MEASURED` (70.0): The split is measured at least once a year and reported to leadership, but there is no target and no deliberate shift.
- `ESTIMATED` (40.0): The split is estimated when the budget is set, but actual spend is not tracked against it.
- `NOT_SPLIT` (20.0): Technology spend is not split between run and change.
- `UNKNOWN` (20.0): We do not know.

*Guidance shown:* Run means keeping current services going (operations, support, maintenance, licences). Change means new capability, enhancement and transformation.  
*Evidence to validate:* the run and change split for the last two years, its definition, and the decision record that moved funds between them.

**ADP-69.** How consistently is technology spend planned and reported as capital and operating spend, under a capitalisation policy that technology and finance apply the same way?

- `ALIGNED` (100.0): A written capitalisation policy is applied the same way by technology and finance; capital and operating spend are planned and reported together, including the running cost a capital project leaves behind.
- `REPORTED` (70.0): Capital and operating spend are reported separately and reconcile, but the running cost a capital project leaves behind is not planned.
- `FINANCE_ONLY` (40.0): Finance classifies spend after the fact; technology plans without the split.
- `INCONSISTENT` (20.0): Classification differs between teams or changes from year to year, and technology and finance figures do not reconcile.
- `UNKNOWN` (20.0): We do not know.

*Guidance shown:* Think about how a subscription replacing a perpetual licence, or cloud replacing owned hardware, moves cost from capital to operating spend.  
*Evidence to validate:* the capitalisation policy, the capital and operating split for the last two years, and the reconciliation between technology and finance figures.

**ADP-70.** How accurately is technology spend forecast, and how quickly are differences from budget acted on?

- `ROLLING` (100.0): Spend is forecast at least monthly by service or owner; differences from budget are explained and acted on within the month, and the year ends close to forecast.
- `QUARTERLY` (70.0): Spend is forecast quarterly; large differences are explained, but action often comes late.
- `ANNUAL` (40.0): The budget is set once a year and actual spend is compared with it, but there is no rolling forecast.
- `LATE` (20.0): Overspend or underspend is usually found late, often at year end.
- `UNKNOWN` (20.0): We do not know.

*Guidance shown:* Answer for the technology budget as a whole, including spend held by business functions where it is material.  
*Evidence to validate:* budget against actual by month for the last year, the forecast history, and the variance actions taken.

**ADP-71.** How well do you know how concentrated technology spend is across suppliers, and is that concentration managed?

- `MANAGED` (100.0): The share of spend with the largest suppliers is known, reviewed at least once a year, and managed for both leverage and dependency risk, with exit plans for critical suppliers.
- `KNOWN` (70.0): The share with the largest suppliers is known and reported, but it is not used to plan leverage or exit.
- `PARTIAL` (40.0): Supplier spend is consolidated for some categories or business units only.
- `NOT_CONSOLIDATED` (20.0): Technology spend is not consolidated by supplier across the organisation.
- `UNKNOWN` (20.0): We do not know.

*Guidance shown:* Include spend by business functions and through resellers or systems integrators where you can.  
*Evidence to validate:* technology spend by supplier for the last year, the top suppliers' share, and exit or contingency plans for critical suppliers.

**ADP-72.** For paid AI assistant seats (for example assistants built into productivity, development or customer-service tools), how well is the number of seats matched to the people who actually use them?

- `MATCHED` (100.0): Seat use is measured monthly; unused seats are removed or reassigned before each renewal, and new seats need a stated use.
- `REVIEWED` (70.0): Use is reviewed at renewal and some unused seats are removed.
- `BROAD` (40.0): Seats were bought for broad groups, and use is not compared with the seats paid for.
- `NOT_KNOWN` (20.0): We do not know how many AI seats we pay for across the organisation.
- `NOT_APPLICABLE` (not scored): We do not pay for AI assistant seats.
- `UNKNOWN` (20.0): We do not know.

*Guidance shown:* Count seats bought by business functions as well as by technology.  
*Evidence to validate:* aI seat counts by product, active-use reports for the last quarter, and renewal dates.

**ADP-73.** How is the cost of metered AI model use (tokens, inference and API calls) tracked and controlled?

- `CONTROLLED` (100.0): Cost is tracked by application and team, with budgets, alerts and a cost per business outcome (for example per case or per document).
- `TRACKED` (70.0): Cost is tracked by application or team and reviewed monthly, without budgets or unit costs.
- `INVOICE` (40.0): Cost is seen only as a total on the provider's invoice.
- `UNTRACKED` (20.0): Cost is not tracked; use is spread across teams' own accounts or cards.
- `NOT_APPLICABLE` (not scored): We do not pay for metered AI model use.
- `UNKNOWN` (20.0): We do not know.

*Guidance shown:* Include model use through cloud providers, model providers and software that bills AI use separately.  
*Evidence to validate:* aI model and API invoices for the last quarter, by account, and any cost allocation by application.

**ADP-74.** How well do you know your exposure to a licence audit or true-up from your largest software vendors?

- `PROVIDED` (100.0): The licence position is reconciled at least once a year for the largest vendors, any shortfall is quantified, and it is provided for in the budget.
- `RECONCILED` (70.0): The position is reconciled for the largest vendors, but any shortfall is not quantified or provided for.
- `ON_NOTICE` (40.0): The position is reconciled for some vendors, or only when an audit is announced.
- `NOT_RECONCILED` (20.0): The position is not reconciled; audits and true-ups arrive as surprises.
- `UNKNOWN` (20.0): We do not know.

*Guidance shown:* Common areas are database, ERP indirect or digital access, virtualisation and desktop licences.  
*Evidence to validate:* the effective licence position for the largest vendors, recent audit or true-up letters, and any provision in the budget.

**ADP-75.** How actively are telecom and mobile services (circuits, lines, mobile plans, calling and collaboration services) matched to use and to current contracts?

- `MANAGED` (100.0): One inventory of circuits, lines and mobile plans is reconciled to invoices at least quarterly, and unused services are cancelled.
- `REVIEWED` (70.0): Inventory and invoices are reviewed once a year or at contract renewal.
- `INVOICE_ONLY` (40.0): Invoices are paid as received, and the inventory is incomplete.
- `UNMANAGED` (20.0): There is no inventory; services are ordered and paid for by different teams or countries.
- `UNKNOWN` (20.0): We do not know.

*Guidance shown:* Include services bought locally by countries or business units.  
*Evidence to validate:* the telecom and mobile inventory, a year of invoices by carrier, and the contract terms.

**ADP-76.** How often is the security tool estate reviewed for overlapping capability, and are overlapping tools retired?

- `RATIONALISED` (100.0): Security tools are mapped to a control framework at least once a year; overlaps are found and tools are retired without losing coverage.
- `MAPPED` (70.0): Tools are mapped to a framework, but overlapping tools are rarely retired.
- `AD_HOC` (40.0): The estate is reviewed only when a contract renews or a tool fails.
- `NOT_REVIEWED` (20.0): Tools are added for each new threat or audit finding and are not reviewed for overlap.
- `UNKNOWN` (20.0): We do not know.

*Guidance shown:* A control framework could be the organisation's own, or a published one it follows.  
*Evidence to validate:* the security tool inventory with cost and contract dates, mapped to the control framework in use.

**ADP-77.** For hardware and software that is stable or near the end of the vendor's main support period, how is support bought?

- `DECIDED` (100.0): At each renewal, each estate is assessed for vendor support, third-party support or self-support by business criticality, and the choice is reviewed yearly.
- `SELECTIVE` (70.0): Third-party or reduced support is used for some estates, case by case.
- `DEFAULT` (40.0): Vendor support is renewed by default for everything, on the vendor's terms.
- `LAPSED` (20.0): Some systems run without any support contract and without an agreed risk decision.
- `UNKNOWN` (20.0): We do not know.

*Guidance shown:* Third-party support means support from a provider other than the original vendor.  
*Evidence to validate:* the support and maintenance contract list with cost, renewal dates and the criticality of what each covers.

**ADP-78.** How actively is mainframe cost managed, including software charges tied to capacity and a plan for each workload?

- `MANAGED` (100.0): Capacity and software charges are tracked monthly by workload; peak use is managed to limit charges, and each workload has a decision to keep, optimise or move.
- `TRACKED` (70.0): Charges are tracked by workload, but there is no plan by workload.
- `CONTRACT` (40.0): Cost is known only as the outsourcing or vendor contract total.
- `FIXED` (20.0): Cost is not tracked; the mainframe is treated as a fixed cost.
- `UNKNOWN` (20.0): We do not know.

*Guidance shown:* Software charges on many mainframes depend on peak capacity used, so peaks matter as much as averages.  
*Evidence to validate:* monthly capacity and software charge reports for the last year, the contract, and the workload list.

**ADP-79.** For consumption-priced data platforms (cloud data warehouses, lakehouses and analytics services), how is consumption governed?

- `GOVERNED` (100.0): Consumption is tracked by team and workload with budgets and alerts; heavy queries and idle compute are found and fixed, and retention follows policy.
- `TRACKED` (70.0): Consumption is tracked by team and reviewed monthly, without budgets or workload fixes.
- `INVOICE` (40.0): Consumption is seen only as the provider's invoice total.
- `UNGOVERNED` (20.0): Teams create compute and storage freely, and nobody owns the total.
- `NOT_APPLICABLE` (not scored): We do not use consumption-priced data platforms.
- `UNKNOWN` (20.0): We do not know.

*Guidance shown:* Answer for the platforms that carry most of the cost.  
*Evidence to validate:* data platform invoices and usage reports for the last half-year, by team or workload.

**ADP-80.** How actively are management spans and layers in the technology organisation reviewed?

- `MANAGED` (100.0): Spans and layers are measured at least once a year against a stated design, and changes follow.
- `MEASURED` (70.0): Spans and layers are measured, but no design target is set or acted on.
- `ON_REORG` (40.0): Spans and layers are looked at only during a reorganisation.
- `NOT_MEASURED` (20.0): Spans and layers are not measured.
- `UNKNOWN` (20.0): We do not know.

*Guidance shown:* A span is the number of people reporting to a manager; a layer is a level of management.  
*Evidence to validate:* the technology organisation chart with headcount by layer and the number of direct reports per manager.

**ADP-81.** How is the location of technology work (onshore, nearshore or offshore; own centres or suppliers) decided?

- `STRATEGY` (100.0): A location strategy sets which work is done where, by cost, skills, risk and time zone; it is reviewed yearly and applied to new work and suppliers.
- `CASE_BY_CASE` (70.0): Location is decided case by case on cost and skills, without an overall strategy.
- `SUPPLIER_LED` (40.0): Location is left to suppliers' delivery models.
- `HISTORIC` (20.0): Work stays where it has always been done, and location is not reviewed.
- `UNKNOWN` (20.0): We do not know.

*Guidance shown:* Include internal staff, contractors and supplier teams.  
*Evidence to validate:* the technology workforce and supplier effort by location, with loaded cost, and any location strategy document.

**ADP-82.** How is business leaders' satisfaction with the value of technology measured, and is it used?

- `SURVEYED_USED` (100.0): A structured survey of business leaders runs at least once a year, results are reported by service, and they change funding or service priorities.
- `SURVEYED` (70.0): Leaders are surveyed at least once a year and results are reported, but they rarely change priorities.
- `INFORMAL` (40.0): Satisfaction is gathered informally, through relationship managers or steering meetings.
- `NOT_GATHERED` (20.0): Satisfaction is not gathered.
- `UNKNOWN` (20.0): We do not know.

*Guidance shown:* Answer for how it is measured, not for how satisfied leaders are.  
*Evidence to validate:* the latest business satisfaction survey, its results by service, and decisions that followed it.

**ADP-83.** Who decides the order of technology investment, and against what?

- `JOINT` (100.0): A joint business and technology board ranks all material investment against named strategy objectives and expected value, and revisits it at least quarterly.
- `JOINT_ANNUAL` (70.0): A joint board ranks investment once a year, in the budget round.
- `TECH_LED` (40.0): Technology ranks investment, with business input on request.
- `SPONSOR_LED` (20.0): Investment follows the strongest sponsor or the most pressing demand.
- `UNKNOWN` (20.0): We do not know.

*Guidance shown:* Material means large enough to need executive approval in your organisation.  
*Evidence to validate:* terms of reference and minutes of the investment board, and the ranked investment list.

**ADP-84.** How well is data-centre energy use known and managed?

- `MANAGED` (100.0): Energy use and cost are metered by site or hall and reported monthly with an efficiency measure (such as power usage effectiveness), and there is a reduction plan.
- `METERED` (70.0): Energy use is metered and reported, without a reduction plan.
- `BILLED` (40.0): Energy is known only from utility or colocation bills.
- `HIDDEN` (20.0): Energy cost is not separated from facilities or colocation charges.
- `UNKNOWN` (20.0): We do not know.

*Guidance shown:* Power usage effectiveness compares total facility energy with the energy used by IT equipment.  
*Evidence to validate:* energy and metering reports by site for the last year, and colocation invoices showing power charges.

## 2. New findings

| ID | Title | Dimension | Severity | Step | Sized |
|---|---|---|---|---|---|
| F-023 | The split between running and changing the business is not managed | Investment Effectiveness | medium | R-010 Build a 12–24 Month Investment Roadmap | no: enabler or risk |
| F-024 | Capital and operating spend are not planned and reported consistently | Spend Transparency | medium | R-001 Establish an Enterprise Technology Spend Baseline | no: enabler or risk |
| F-025 | Technology spend is not forecast closely enough to act in time | Cost Governance | medium | R-002 Launch Cost & Value Governance | no: enabler or risk |
| F-026 | Supplier concentration is not known or managed | Vendor & Commercial Economics | medium | R-007 Reset Vendor Strategy | no: enabler or risk |
| F-027 | AI seats and AI usage cost are not matched to use | SaaS & Software Economics | high | R-004 Run SaaS & Licensing Rationalization | by FinOps IQ |
| F-028 | Software licence audit exposure is not known or provided for | SaaS & Software Economics | high | R-004 Run SaaS & Licensing Rationalization | no: enabler or risk |
| F-029 | Telecom and mobile services are not matched to use | Infrastructure Economics | medium | R-007 Reset Vendor Strategy | NETWORK 5% to 12% |
| F-030 | Overlapping security tools are not retired | Architecture & Technology Economics | medium | R-008 Rationalize Application & Technology Portfolio | SECURITY 3% to 8% |
| F-031 | Support for mature systems is renewed at vendor terms by default | Vendor & Commercial Economics | medium | R-005 Optimize Infrastructure Footprint | INFRA 3% to 8% |
| F-032 | Mainframe cost is treated as fixed | Infrastructure Economics | high | R-005 Optimize Infrastructure Footprint | INFRA 3% to 10% |
| F-033 | Consumption of data platforms is not governed | Architecture & Technology Economics | medium | R-003 Run a Cloud Economics Diagnostic | DATA 5% to 12% |
| F-034 | Organisation design (spans, layers and location) is not managed | Workforce Economics | medium | R-006 Optimize Workforce & Operations | PEOPLE 2% to 5% |
| F-035 | Data-centre energy use is not measured or managed | Infrastructure Economics | medium | R-005 Optimize Infrastructure Footprint | no: enabler or risk |

Existing findings with a new trigger: F-014 (ADP-82), F-021 (ADP-83).

## 3. Proposed planning rates

Each rate is the share of the category's spend the lever typically removes, at full delivery, before the cost to deliver. Findings in one category overlap, so only the largest range in a category counts. Labelled in the report as an LTM planning estimate, not a benchmark.

| Finding | Category | Proposed rate | Lever |
|---|---|---|---|
| F-029 | NETWORK | 5% to 12% | Reconcile telecom inventory to invoices and cancel unused services |
| F-030 | SECURITY | 3% to 8% | Retire overlapping security tools without losing coverage |
| F-031 | INFRA | 3% to 8% | Match support to criticality; use third-party or reduced support where the risk is accepted |
| F-032 | INFRA | 3% to 10% | Manage mainframe peaks and capacity charges; decide each workload |
| F-033 | DATA | 5% to 12% | Give data-platform consumption owners, budgets and workload fixes |
| F-034 | PEOPLE | 2% to 5% | Reset spans, layers and the location of technology work |

## 4. Not yet done (Phase 1b, next)

- New findings map to the existing ten recommendations; splitting them into about 20, each with a delivery-library package, is Phase 1b.
- Feasibility questions per finding (plan 1c) feed the engine's practical figure in Phase 2.
- Every new question basis is `LTM-heuristic` with no source opened (`question-bases.json`).
