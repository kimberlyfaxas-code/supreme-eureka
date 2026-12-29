# FY2027 forecast build (Apps Script)

Separate from `../apps-script/` (the FY2026 dashboard tooling, left untouched).

## Install (in the FY2027 sheet: Extensions > Apps Script)
**Easiest, and the way to avoid "Identifier ... has already been declared":** delete every file in the project and paste `dist/FY27All.gs`
(all four files combined) into ONE file. For every update, replace that one file's whole contents (Ctrl+A, paste). Regenerate it with
`./build-bundle.sh` after changing any source file.

Or, with separate files:
Add four script files with the contents of: `FY27Config.gs`, `FY27Engine.gs`, `FY27Build.gs`, `FY27Backtest.gs`.
Reload the sheet; a **FY27 Forecast** menu appears.

## Refresh loop
1. Paste new Tableau / OTC / Salesforce exports over the input tabs
   (OTC and Salesforce tabs are found by name prefix, so renamed tabs are fine).
2. **FY27 Forecast > Build / refresh forecast**.
3. Review the `Forecast Review` tab (flags, month coverage), fix data or add overrides.

`ACTUALS_THROUGH` defaults to "auto" (the current month), so every refresh rolls forward as
November/December and then 2027 bookings land. Orders OTC marks Complete become **Booked / Captured**;
everything else stays **Forecast / Expected**.

## What it produces
`Forecast` tab, one row per account x product group x month x credit type (`Forecast Detail` keeps the ungrouped lines), with the same account
fields as the FY2026 working forecast plus: Forecast Month/Quarter, Baseline Amount, Value If Booked,
Forecast Amount, cohort names/codes, 2027 Booking Type (Rebooking / Roster Chasing / Mix), Credit Type
(New / Renewal), Status (Booked / Forecast), Forecast Category (Captured / Expected / Not Expected),
Flags, Line Key. Forecast Category uses the FY2026 roll-up names so existing dashboard logic carries over.

## Rules implemented (from the Forecast Goals tab)
- Accounts match on FULL ID (15-char). Billing IDs like `A123456` are BOS: baseline only, never matched to OTC.
- Each OTC cohort order starting in the forecast year is assigned to the nearest Tableau baseline row of the
  same account + product group + product family (RN/PN, Step 1/2, iHuman) within `MATCH_TOLERANCE_MONTHS`.
  Matched: forecast uses the OTC cohort month and students x price. Unmatched baseline: baseline value is
  carried at its Tableau forecast month (assumed rebooking). Unmatched OTC: its own line (new cohort / not in Tableau).
- Cohort code present = rebooking; absent = roster chasing (first booking). Mixed = Mix.
- `ADJUSTMENT_MAX_ABS` ($2,000): lines larger than this are treated as real bookings already in the baseline total and are never
  derived as positive adjustments; large negative lines are flagged LARGE for review. The `Adjustments` tab is not read by default
  (`USE_ADJUSTMENTS_TAB`) because it does not list the individual 2026 adjustments.
- Adjustments, summarised: any negative amount is an adjustment. A positive line is an adjustment when OTC actuals reconcile it
  ("Adjustment (derived)") or when it is far smaller than the product's other bookings and falls outside its normal booking months
  ("Adjustment (likely)", `LIKELY_ADJ_FRACTION`). All are forecast $0 with baseline kept, and flagged.
- Pending contracts (contract ended, no OTC contract / data) are not review flags: the Forecast Category is `Pending Contract`
  (`PENDING_CATEGORY`) and the amount still counts, like the 2026 forecast.
- Negative adjustments (any negative amount in the Tableau tab, plus the `Adjustments` tab if enabled) are baseline rows that are never
  forecast. The Review tab's Baseline check compares the forecast's Baseline Amount with Tableau + Adjustments tab; the difference
  should be 0 apart from rows whose forecast month falls outside the forecast year.
- OTC amounts only replace a baseline when the matched cohorts' total is within `MATCH_AMOUNT_BAND` (0.5x-2x) of it; otherwise the
  baseline is kept and flagged (annual fees, $0 OTC estimates).
- At Risk and weighting: a baseline line with no OTC cohort behind it (baseline repeated by assumption) is `At Risk`
  (`AT_RISK_BASELINE_ONLY`). `Weighted Forecast Amount` = Forecast Amount x `WEIGHTS[Forecast Category]` (Captured/Expected 100%,
  Pending Contract 65%, At Risk 55%, Not Expected 0%). Totals and dashboards should use the weighted amount, not the full value, so At Risk
  is not counted at 100%. Starting weights come from the 2026 backtest; recalibrate after each backtest.
- Med and Allied Health are flat fees (`FLAT_FEE_GROUPS`): a baseline-only flat-fee line follows the contract (ended 40%, covers 30%, no contract data 50%; set 2026-11-23, and ended above covers is flagged for the weights review),
  and a line smaller than `FLAT_FEE_OVERAGE_FRACTION` (15%) of the SAME client's largest line in that group (a $2k line next to a $25k flat fee) is a one-time add-on: Not Expected, reason Non-Recurring, $0 (value kept in Value If Booked). Additional-cohort logic is not applied to them.
- Contract ended before the forecast month (corrected as-of backtest, no later-renewal leak): kept 77%; weights by how long ago: 1-3 months 85%, 4-6 months 70%, 7+ months 60%.
- Segment weights (`AT_RISK_WEIGHT_RULES`) for baseline-only lines, from the 2026 backtest: (older note) Med course 25%, contract ended 30%, Red 55%,
  iHuman 85%, contract covers year 80%, no OTC contract data 90% (calibrated on the as-of backtest).
- `AMOUNT_BASIS` ("baseline" default): for a Tableau baseline row with matched OTC cohorts, the Tableau total is kept and split across the
  cohorts by their OTC share (OTC supplies timing). "min" caps OTC amounts at Tableau; "otc" uses OTC amounts + trend. "otc" = OTC amounts + trend, "baseline" = Tableau total split across cohorts. In the backtest OTC/trend amounts
  ran ~17% above what the team ended with, and trend-adjusted lines were worse than repeating the baseline.
- Backtest runs "as of" the start of 2026 (`BT_AS_OF`): 2026 orders are treated as estimates, new cohort codes are removed, and orders created after 1 Jan 2026
  (`BT_AS_OF_DROP_CREATED_AFTER`) are dropped so a renewal signed during 2026 cannot make a contract look live on 1 Jan.
- Dormant programs (`EXCLUDE_UNBOOKED_PROGRAMS`, `DORMANT_PROGRAM_ACTION`): a FIRST-TIME OTC cohort (no cohort code) in a program (the OTC `program` field, e.g. NCLEX RN / NCLEX PN)
  with no booking at that account in the baseline year is flagged, set At Risk and weighted down (`DORMANT_PROGRAM_WEIGHT`, placeholder 25%) so a CSM decides; set
  the action to `zero` to make it Not Expected. A coded cohort is an existing class and is never dormant. (older behavior note:) an OTC cohort for a program (account + product group + RN/PN/Step family) with no booking in the
  baseline year is Not Expected, value kept in Value If Booked, flagged for review (`EXCLUDE_UNBOOKED_PROGRAMS`). Accounts
  missing from Tableau entirely are exempt and flagged instead.
- Gray / black ratings come from the Tableau Bookings Data tab only (the Salesforce tab's rating is not used). (`IGNORE_ROSTER_CHASING_GRAY_BLACK`): OTC may not know about teach-outs or dropped accounts, so OTC roster-chasing
  cohorts (no cohort code) are ignored and only rebookings of existing cohorts are used. Gray repeats the baseline by assumption; black
  does not (only OTC-backed rebookings are forecast). Ignored cohorts are counted on the Review tab.
- (older note) Rating: Gray drops roster-chasing lines (rebookings only); Black zeroes the client (Value If Booked is kept).
- Positive adjustments are tagged Not Expected. Adjustments are also derived by reconciling Tableau baseline-year bookings with OTC
  baseline-year actuals: if OTC cohorts starting in month M total more than Tableau's month-M amount and later Tableau rows
  (months with no OTC cohort start) close the gap exactly, those rows are added students, not recurring bookings, and forecast $0.
- Cohort-size trend: estimate x (history final/estimate) when >= 2 completed orders and the gap is >= 10%.
- New vs Renewal credit is OFF (`TAG_CREDIT: false`): Credit Type / Credit Basis columns are omitted and do not split rows. The
  code is kept for later: credit would be set per product group, 12 months after its first new sale.
- Accounts with no Tableau rows are left out (counted on the Review tab; `INCLUDE_NOT_IN_TABLEAU` brings them back).
- Flags: contract covers the year but no upcoming cohort (CE Hub case), contract ended/expiring before the
  forecast month, no OTC data, not in Tableau, baseline month still incomplete, cohort after contract end.

## Forecast Source
`Tableau` = the line is tied to a Tableau baseline row (the amount may come from OTC cohort data); `OTC` = OTC cohort with
no Tableau baseline line; `Manual Add On` = reserved for the manual add-on feature (not built yet). A grouped row that mixes
sources shows both, e.g. `Tableau; OTC`.

## Simplified vocabulary (for CSMs)
Three short dropdowns replace the 2026 Outreach Status x Forecast Category grid:
- **Forecast Category** (5): Captured, Expected, At Risk, Pending Contract, Not Expected.
- **Not Expected Reason** (5, only for Not Expected): Lost, No Revenue This Term, Non-Recurring, Adjustment, Data Error.
- **Roster Stage** (6): Not started, Outreach sent, In progress, Received - held, Submitted, Not needed. "Outreach sent" is set by the Roster outreach mark-as-sent step; "In progress" means the client is working on the roster.
Early / On time / Late is calculated (`Timing vs Baseline`), not picked. The engine pre-fills all of it; CSMs only change what is wrong,
in the yellow cells of the **CSM Forecast** tab (dropdowns). The weighted forecast follows the category.

## Cohort sizing for cohorts with no baseline (`ENROLLMENT_BASIS` = "actual")
OTC estimates are what the rep expected at signing; actual enrollment moves through the term. A cohort with no Tableau baseline line is sized
from the same cohort's (same account + cohort_name) most recent actual enrollment x the upcoming price, else the account's actual-vs-estimate history.

## Predicted additional cohorts (`EXTRA_COHORTS`)
For each Tableau baseline row the engine counts the cohorts (booked OTC orders) that made it up last year and the OTC cohorts now expected in the same
window. If there are more now (e.g. 4 last year, 5 predicted), the extra cohort(s) add value on top of the baseline: each is valued at last year's average
cohort value (baseline / last year's count, never above the extra cohort's own OTC estimate), source `OTC`, category `EXTRA_COHORT_CATEGORY` (At Risk) weighted `EXTRA_COHORT_WEIGHT` (25%, from the backtest: predicted extras realized about a quarter of their value) until it books. $0 placeholder rosters are not counted as cohorts. The first-time (roster chasing)
cohorts are chosen as the extras. The baseline itself is not diluted: the other cohorts still add up to the Tableau baseline. Not applied to gray/black accounts.

The Review tab shows a **Weight basis** table (rows, full value, weighted $ by segment) and the Forecast tab a **Weight Basis** column, so you can see why a line is weighted the way it is.

## Summary page: predicted retention by model (`RETENTION_MODELS`)
The Review tab shows, for each model, predicted retention = forecast / Tableau baseline: repeat-the-baseline (100%), OTC amounts + trend, OTC capped at Tableau,
the current Tableau-anchored model, and the current model without additional cohorts. Columns: gross (lines tied to a baseline row) at full value and weighted,
net weighted (adds new/additional OTC cohorts), and confirmed-only (Captured + Expected). Below it, actual retention history from the raw Tableau crosstab
(tab name starting `Flex Hierarchy Crosstab`: account, product group, product, booking type, CSM, month, sales incl. negative adjustments): gross $ (renewals only),
net $ and logo retention per year pair (the current year is compared on the same months of both years), plus the 2026 team forecast as recorded.

## CSM Forecast, overrides and manual add-ons (survive refreshes)
- **CSM Forecast** is the one tab CSMs work in: filter the CSM column, review the row, and **type over the yellow cells** where it is wrong:
  Forecast Month, Forecast $, Forecast Category, Not Expected Reason, Roster Stage, plus a Comment. Calculated columns (baseline, weighted $,
  everything to the right) have a warning-only protection. A cell that differs from the calculated value turns orange; putting the old value back clears it.
- The visible cells are compared with hidden `Calc:` columns (the engine's value before any CSM change). The change is **saved the moment it is typed**
  (`onEdit` writes it to the **Overrides** tab; `Saved?` shows the time) and **applied at the next Build / refresh** (Weighted $ moves then).
  The Overrides tab is just the store. `Forecast Quarter` (right of Forecast Month) is a formula on the Forecast Month cell, so it moves when a CSM types a different month; Full ID, Student Org ID and Source sit at the far right, after the booking type and cohort detail. `Why (flags)` and the cohort detail sit at the far right so the editable cells stay on one laptop screen.
- Override keys are `Full ID | Org ID | product group | month | status | #n`, so a data refresh does not orphan a change unless the
  line itself disappears; those show `Not applied` on the CSM tab and `NOT FOUND` on the Overrides tab (also counted on the Review tab).
- **Manual Add-Ons**: one row per line the data does not know about (new sale, one-off). Needs Full ID or Student Org ID, Product Group,
  Forecast Month (in the forecast year) and Amount. The `Status` column says `Added` / `NOT ADDED: reason` after each refresh.
  Manual lines are never merged with data lines and appear with Source `Manual Add`.
- **Read Me** is regenerated from the config on every build (weights shown there come from `WEIGHTS`).
- The old "Add override for selected Forecast row" menu item and its `Exclude` column are gone; an old Overrides tab is upgraded in
  place (rows kept, `Exclude` -> Not Expected).

## Dashboard (`Dashboard`, `Bridge Data`, `Dashboard History` tabs)
Built from the same run, for leadership. `Bridge Data` is a flat table: one row per amount (month, step, amount, product group, CSM, account, credit type, ...). `Dashboard History` holds actual bookings by month and
product group (from the raw crosstab). The `Dashboard` tab is formulas over those two tabs, so nothing needs a refresh when a viewer changes a picker (yellow cells: **Period**, **Product group**, **CSM**).
- **Waterfall** (baseline to weighted forecast) for the picked period: Baseline, Lost logos, Booked early (prior year), Not expected this term, Not on active iHP list, Moved out (timing), Moved in (timing), Price / volume
  variance, New sales (New Logo / Cross Sell, no baseline), Expansion (existing clients, no baseline), Manual adds, Carried in from prior year, = Forecast (full value), Risk weighting, = Weighted forecast.
  Baseline and the steps that remove it sit in the baseline's own month; what adds to the forecast sits in the forecast month, so a booking that moves from Feb to Mar shows as out of Feb and into Mar. It closes
  to the weighted forecast in every month (tested). The manual January reconciliation used the same categories. It is drawn as a stacked column chart with an invisible base (Sheets has no scriptable waterfall type).
- **KPIs**: baseline, weighted forecast, gross retention (baseline-tied lines / baseline), net retention excluding new sales, new sales, lost logos (distinct accounts) and lost $.
- **Lost logos**: count and a ranked list by account (period / group / CSM apply). **Drill into a bridge step**: pick any step and see the accounts behind it, largest first.
- **Trends**: month by month baseline, weighted forecast, gross / net retention, new sales, lost $, booked early $, next to the last two years' actual bookings (a line chart).
- **By product group** and **by CSM** tables.
A **lost line** is a baseline line set to Not Expected with reason Lost (the engine does this for black-rated teach-outs; a CSM does it on the CSM tab). The bridge is built from the pieces inside each combined
(Med / Allied / iHP) line, so one lost product inside a line that is otherwise kept is still shown as lost. Two counts: **Lost logos (whole accounts)** = accounts with a lost line and nothing left to forecast across
all their lines in the year (`Account fully lost` column on `Bridge Data`); **Accounts with a lost product line** = any account with a lost line, even if it keeps other products. If a CSM changes a line's month,
amount, category or reason on the CSM tab, that line is bridged as a whole (its pieces are no longer valid). The booked-early step needs the data to be pulled before January.

## Sales credit: New Logo / Cross Sell / Renewal (`TAG_CREDIT`, `Credit Type` column)
Kaplan's policy: the **first 12 months** of a product group earn New Logo or Cross Sell credit, and an account needs **18+ months since its last booking of that group** to earn it again (a client
that leaves and returns). Rules, in order:
1. A line tied to a baseline row takes Tableau's **Next Booking Type** (Renewal in the current data).
2. A **Manual Add-On** keeps the booking type picked on that tab.
3. Any other line (an OTC cohort with no baseline, an additional cohort, a carry-in) follows the policy from the account's booking history: no booking of the group in 18+ months (or never) ->
   **New Logo** if the account booked nothing in any group in that time, else **Cross Sell**; otherwise, if the first booking of the group's current run was New Logo / Cross Sell and is under
   12 months old -> that credit; otherwise **Renewal** (an existing client adding to a product it already has, i.e. expansion).
History = the raw Tableau crosstab (account billing ID, product group, booking type, month, sales; negatives are adjustments), the baseline rows, the renewals the baseline forecasts (they keep a client
active) and booked OTC orders. A wrong billing account is fixed with the `Account Merges` tab, which also rewrites the history so the credit lands on the main account. The Review tab has a
sales-credit table and **net retention excluding new sales** next to the other models; `Retention by Group` shows new-sales $ per group. Gross retention = baseline-tied lines over the baseline;
net (excl. new sales) adds existing clients' extra cohorts (Renewal credit, no baseline); New Logo / Cross Sell is reported separately.
Accounts with **no baseline-year bookings** (`INCLUDE_NOT_IN_TABLEAU`, `NOT_IN_TABLEAU_ACTION = "zero"`) now appear, owned by their Salesforce CSM, at $0 / Not Expected with the OTC value in the Why
column and New Logo credit; type the amount to turn them on. The data starts in 2024, so an account whose last booking is older looks like a returning client.

## Pending Contract weighted by health rating
`PENDING_WEIGHT_BY_RATING` (Green 90%, Yellow 80%, Red 55%, Gray 50%, Black 25%, blank 80%) replaces the "how long ago did the contract end" tiers for every Pending Contract line (contract ended, or no contract
in OTC yet): signing can simply take longer, and the client's health is the better guide. Med / Allied flat-fee groups keep their own rules (`PENDING_RATING_INCLUDES_FLAT_FEE`). The Review tab's weight-basis table
shows "Pending contract, Green rating" etc. Set `PENDING_WEIGHT_BY_RATING = null` to go back to the tiers. The values are starting points (the as-of backtest has too few lines per rating to calibrate them);
compare the retention rows on the Review / Retention by Group tabs to the history before publishing. A Pending Contract line set by a CSM and no rating weight falls back to `WEIGHTS["Pending Contract"]` (80%).

## Checking the baseline (`Baseline Review` tab, `Baseline Tags` store)
`Baseline Review` lists every baseline row (Tableau Bookings Data + Adjustments tab), sorted CSM > account > month, with a yellow **Baseline Tag** dropdown and a **Comment**.
Tags (`BASELINE_TAGS`): *Data error / Duplicate - remove from baseline* takes the row out of the baseline altogether (not forecast, not in the baseline check or any retention denominator;
the row stays on the list, greyed, so it can be undone); *One-time fee - keep in baseline, do not forecast* keeps it in the baseline but the line is Not Expected / Non-Recurring at $0;
*Checked - correct* only adds an FYI note. The **Looks like** column suggests rows to check: a possible duplicate (identical rows), an unusually large booking (5x the median of the account's other bookings in the group, over $5,000), a baseline 5x the OTC estimate, or an adjustment; suggestions are highlighted and counted on the Review tab. Edits are saved to `Baseline Tags` as they are typed (`onEdit`) and applied at the next refresh; clearing the cell undoes the tag. Rows are keyed on
billing ID + full ID + product group + product + baseline month + amount (+ a count for identical repeats), so a tag survives a re-paste of the same data; if the Tableau row itself changes the tag
shows `NOT FOUND` on `Baseline Tags` and in the Review count. The source tabs are never edited.

## Cleaning OTC noise (`OTC Review` tab, `OTC Tags` store)
OTC is being replaced by another billing system, so bad OTC rows are tagged, not deleted. `OTC Review` lists every OTC cohort that starts in the forecast year (account, product, cohort, start month, students, price, total)
with a yellow **OTC Tag** dropdown, a **Comment**, and a **How it is used** column (matched to a baseline line, its own line and its category, left out and why, or excluded by tag).
Tags (`OTC_TAGS`): the four *exclude* tags (bad data, duplicate order, test / placeholder, not a real cohort) remove the row from the forecast, the baseline matching, the booking history and the coverage totals;
*Checked - correct* is a note only. Excluded rows stay on the tab, greyed, with their tag and comment, so the information is kept. Edits are saved to `OTC Tags` as they are typed and applied at the next refresh; clear the cell to undo.
Rows are keyed on the OTC order id (`order_enrollment_id`), else on full ID + cohort + month + total + product (+ a count for identical repeats), so a tag survives a re-paste of the export; a tag whose row changed shows `NOT FOUND` on `OTC Tags` and in the Review count.

## Refreshing the Salesforce export
The Tableau Bookings Data and Adjustments tabs get FULL ID, Rating, CSM, owner, parent and so on from an XLOOKUP into the Salesforce tab, which depends on the export's column ORDER. If a new export has a different order those cells come back blank and nothing matches
(OTC cohorts matched to baseline = 0, ratings missing). The build now fills any BLANK attribute straight from the Salesforce rows (billing / student org ID, then FULL ID, by header name, never overwriting a value), and the Review tab says how many cells it filled.
To make the two tabs themselves show the values again, paste the XLOOKUP for the current column order into the first row of each and fill down. The build also retries a Google "Service Spreadsheets failed" error up to twice.

## Refreshing Tableau actuals (Nov complete, Dec to date)
Without a live Tableau connection, refresh by pasting, in this order, and check the `Run Log` tab (one row per refresh: baseline $ and by Oct / Nov / Dec, forecast and weighted $, matched counts, unmatched tags and CSM changes) before and after.
1. Duplicate the tabs you are about to change and name the copies starting with `OLD -` (the build finds the crosstab tab by name prefix, so a copy named `Flex Hierarchy Crosstab...` would be read too).
2. `Flex Hierarchy Crosstab...` (booking history): clear the tab and paste the full pull again (same 7 columns, all of 2024 through today). It is the history behind the credit policy, retention history and the dashboard actuals, so never paste only Nov / Dec. Format the `Transaction Date Group` column as Plain text first (Format > Number > Plain text), then paste: otherwise Sheets turns `Jan-24` into January 24th of this year and every month lands in 2026. The build repairs that case: a date that is not the 1st of a month is read as Mon-YY (the day number is the year), the tab is rewritten with the real text labels on each refresh, and a toast warns when the history covers only one year.
3. `Tableau Bookings Data`: paste the new pull over the Tableau columns only. Do not clear the tab: the OTC columns are written back by the build, and the billing ID / account / Salesforce lookup columns are filled by the build when blank. Fill any formula columns down to the last row if you keep them.
4. Refresh. Dec is still flagged "not complete yet" until January; refresh again in early January for the full month.
Baseline Tags are keyed on the row's amount, so tags on rows whose amount changed show NOT FOUND (re-tag them); CSM changes on lines that moved show up in the "NOT matched" count.

## Baseline from the booking crosstab (menu: Refresh the baseline from the booking crosstab)
The baseline is the NET prior-year total: `Tableau Bookings Data` is the prior year's crosstab summed per account x product group x product x month. Credits and reversals are kept as negative rows (the engine keeps a negative baseline row in the baseline and forecasts it at $0, reason "Adjustment"), so the dashboard baseline equals the crosstab's net total. Prior Booking Type = the largest booking type in the sum; Next Booking Type = Renewal; Forecast Month = baseline month + 12.
The menu step plans the refresh, writes it to the `Baseline Refresh` tab (baseline $ by month before / after, a reconciliation from the crosstab total to the tab, every changed and added row) and applies it only after a Yes. It never deletes.
Existing rows change and positive rows are added only for months from the latest month on the tab onward; older months that differ are deliberate (test accounts left out, accounts remapped to another billing ID) and are left alone, and an account whose earlier positive months are all missing from the tab is skipped. Older negative lines (credits for earlier bookings) of accounts that are not skipped are added so the netting is complete.
Both sides are matched through `Account Merges` (a booking under the old ID on the tab and the new ID in the crosstab is the same row); billing IDs not on that tab but renamed in the baseline (the tab uses one ID, the crosstab another) show up as 'tab only' and 'left off' lines of the same amount, and adding a merge row for them clears both. Added rows with test-looking names are listed for a check. Rows on the tab that the crosstab no longer supports are listed and left as they are. Paste the new full crosstab first, run the step, then Build / refresh forecast.

## Retention by product group (`Retention by Group` tab)
The Review tab's retention models are overall rates, so a weak group (e.g. Med) hides inside them. `Retention by Group` repeats the comparison per product group (`PRODUCT_GROUPS`):
a one-line-per-group summary on top (baseline $, predicted gross / net / confirmed-only retention from the current model, actual gross retention for the last two year pairs from the raw Tableau
crosstab, and the 2026 team forecast like for like), then a block per group with every model, the actual history and the team figure. The baseline per group is the full Tableau baseline of that group
(iHP accounts dropped from the active list stay in the baseline as lost). Needs the raw crosstab tab and the 2026 forecast reference tab for the actual / team columns; blank when they are missing.

## Prep Select is always roster chasing
`ROSTER_CHASING_PRODUCTS` (default: product name contains "prep select", any case) are sold per learner per academic term, so the roster is chased every term:
their OTC cohorts are booking type `Roster Chasing` (stage `Not started`) even when the cohort has a code, and a baseline repeated by assumption is `Roster Chasing`
instead of `Rebooking (assumed)`. Consequences: gray / black accounts ignore their Prep Select OTC cohorts like any other roster chasing; the "program not booked" rule still
treats a coded cohort as an existing class. Some Prep Select orders are a flat fee per term billed the month after the semester starts rather than a per-learner fee.

## iHP student pay / hybrid: FYI note only
Students buy through the term and the booking follows the month after the purchases, so part of a value can land a month later (as it did in 2026). **Nothing is split ahead of time.**
iHP lines of accounts whose `Payment Method` (a column of the `iHP Active Accounts` tab; paste the whole list tab) contains `student pay`, `bookstore pay` or `hybrid` (`IHP_SPLIT_PAYMENT`) carry an
`FYI:` note in the Why column explaining it. FYI notes are not added to the Review flag list; the Review tab counts the lines.

## Med / Allied Health / iHP: one line per product group
`COMBINE_GROUPS` (MED COURSE, ALLIED HEALTH COURSE, IHUMAN; separate from the flat-fee list `FLAT_FEE_GROUPS`, which iHP is not in) are booked per product group, so all products and categories of the group in a month are **one line**
per account x month (each group separately; Med, Allied and iHP are never merged with each other). The line is named by the category carrying the most dollars, the weight is the blend of its
parts (the weighted total is unchanged) and a flag lists the combined categories. `Forecast Detail` still has one row per product. Line keys for these groups change once.

## New / dormant programs start at $0
`DORMANT_PROGRAM_ACTION = "zero"` (default): a first-time OTC cohort (no cohort code) for an account + program (family) with no booking in the baseline
year (never, or last booked earlier, e.g. 2024) is `Not Expected`, reason `No Revenue This Term`, **$0**, with the OTC value kept in `Value If Booked`
and in the Why text. Typing a positive amount in `Forecast $` on such a line counts it as `Expected` at the next refresh (pick At Risk to weight it).
Programs that book every two years or prepay are the exception: CSMs add the amount by typing it in. Coded cohorts (existing classes) are never dormant.
`"weight"` restores the old behaviour (At Risk at `DORMANT_PROGRAM_WEIGHT`).

## Active iHP accounts (`iHP Active Accounts` tab)
Paste the maintained iHP account list (main tab of the iHP Account Database, with its header row; needs at least `Account`) into `iHP Active Accounts`.
Lines match on, in any order: the Business Org ID / Student Org ID columns if present; the **Salesforce ID inside the link behind the account name** (read from the cell's
hyperlink, so paste with formatting / copy the tab rather than pasting values only); or the **account name**, compared ignoring case, punctuation and `&` vs `and`. Once it has rows, any `IHP_ACTIVE_GROUPS` (IHUMAN) line, baseline-driven or OTC-only, whose Full ID /
Student Org ID / account name is not on the list is dropped completely (not forecast, not shown). Other product groups of the same account, Manual Add-Ons
and carry-ins are untouched. The Review tab shows how many lines and baseline $ were ignored and the ten largest accounts; the baseline check subtracts them.
The Review tab also lists list accounts that matched nothing in the data (name/ID mismatch). Empty tab = no filtering. The source database's `Lost 2024-2026` and `SP27 Renewal List` tabs are not used (names only / prospects).

## Combining accounts (`Account Merges` tab)
One row per duplicate: `From ID` (the extra Billing ID / Full ID) and `Into ID` (the main account); either can be a Full ID or a Student Org ID.
At the start of every refresh, every input (Tableau, Adjustments, OTC, Manual Add-Ons, the Nov/Dec tab) has the From ID rewritten to the Into account's
IDs, name, CSM and rating, so baseline rows, OTC cohorts and overrides behave as one account and lines group together. Chains are followed.
The `Status` column says `Applied: N rows ...` or `NOT APPLIED: reason` (ID not found, same account, ...). Merges do not edit the source tabs.

## One name for the same product (`PRODUCT_RENAMES`)

The same product can arrive under two names: Tableau says "NCLEX RN - Curriculum Plus", OTC says "Curriculum Plus". Cohorts are matched on account + product group + program (RN or PN), never on the product name, so the two were already treated as one product; only the label differed. `PRODUCT_RENAMES` in `FY27Config.gs` now shows one name: a bare "Curriculum Plus" becomes "NCLEX RN - Curriculum Plus" when its program is RN and "PN Curriculum Plus" when it is PN. The program comes from the OTC cohort, or, for a baseline-only line, from the account's OTC cohorts in that group when they all agree; a line whose program cannot be told keeps its name. Line keys do not contain the name, so saved CSM changes and tags still match. Rules now cover Curriculum Plus, Prep Select ("NCLEX RN Prep Select"), Total Prep ("NCLEX RN - Total Prep"), Testing Select ("RN Testing Select") and the "PN PrepSelect" spelling. In the data, every bare Prep Select / Total Prep / Testing Select line was tied to an NCLEX RN program and none to PN, so only RN rules exist for the bare names; add one the same way if a PN case shows up. Add a rule per name pair, for example `{ group: "NURS", family: "PN", from: ["Prep Select"], to: "PN Prep Select" }`.

## Where the refresh time goes

The last toast of a refresh and the new "Seconds by stage" column on `Run Log` list the time per stage: read tabs, forecast engine, retention models, forecast tabs, review tabs, dashboard, CSM tab, baseline + OTC review, loss check + status columns. If a refresh is slow, send that line.

What was changed for speed: the engine's likely-adjustment check uses a one-time lookup (the build runs about twice as fast on the real data, output identical); the alternative-model comparison runs its three extra engine passes once and shares them between the overall table and the by-group tab (it used to run them twice); the dashboard, review, retention and run-log writers send their cells in blocks and apply one format call per format (the dashboard went from about 380 range calls to 90 on a small test, more on a real book with many CSMs); column widths are fixed instead of auto-sized on thousands of rows; the booking history and the 2026 reference tab are each read once. `RETENTION_MODELS: false` in `FY27Config.gs` skips the model comparison entirely (the Review and Retention by Group tabs lose their model tables).

## Prior-year loss check (`Prior Loss List` tab, `Prior Loss Check` tab)

A callout list, never a change to the forecast. Paste last year's lost-accounts list (your own analysis, header row included) on `Prior Loss List`; it needs an `Account Name` column and uses `Baseline Amount`, `Latest Comment`, `Outreach Status`, `Q3 First Loss` and `Current CSM` when present. Each refresh, `Prior Loss Check` sets those accounts against the forecast, matched on the account name (case, spacing and punctuation ignored; a similar name is not the same account):

- **Still forecasting - check**: the forecast still carries a Forecast Amount for the account. Sorted by weighted $, with the Salesforce rating, CSM and your old comment beside it. This is the list to double-check.
- **Reviewed**: type a note in the yellow `Review note` column (for example "stayed, confirmed Nov"). The note is kept across refreshes and the row moves out of the check count.
- **Zeroed in forecast**: the forecast agrees the account is gone.
- **Not in FY27 baseline**: no prior-year bookings, so there is nothing to lose.

To actually remove an account from the forecast, tag it on `Baseline Tags` or change it on the CSM tab. An account renamed or consolidated since the list was made will show as not in the baseline until its name matches.

## Link to the current 2026 Nov/Dec forecast
Paste the current 2026 forecast (same columns as the 2026 forecast file) into the tab `FY26Nov_DecForecast` (`SHEETS.CARRY`); the tab is optional.
- **Booked early** (`EARLY_BOOKED_TREATMENT = "prior_year"`): while "now" is before 2027, a 2027 cohort whose OTC order is already booked is a
  2026 booking (the 2026 forecast counts it as Captured). It stays on its baseline row (the baseline month is still in 2027) with forecast $0,
  Not Expected, reason `Booked in 2026`; a booked cohort with **no baseline row** (OTC-only) has no slot to hold, so it is **not a line at all** - it is only counted in the booked-early totals and the monthly coverage; the Review tab shows how many lines / dollars moved, per month, in the Month coverage table (`Booked early in 2026 $`, with a Total row), and every line carries `Booked Early (counted in prior year) $` on the Forecast / Forecast Detail tabs and at the right of the CSM tab - ready for dashboard reporting. The rule switches itself off once the year starts.
  Set `"keep"` to count them in 2027 instead.
- **Pushed out**: open 2026 lines whose Forecast Month has been moved into 2027 on that tab are carried in (source `2026 Carry-In`, category mapped
  Expected / At Risk / Pending Contract). If the same account + product group already has an OTC-only unconfirmed line within the match window, the pushed
  line replaces it (no double count); if a baseline-driven line sits nearby the new line is flagged `CHECK`.
- **Still dated Nov/Dec and open**: not counted unless `CARRY_OPEN_SLIP_RATE` > 0 (share assumed to slip into `CARRY_OPEN_SLIP_MONTH`); the Review tab shows the open value so the rate can be chosen.

## Backtest against the 2026 forecast
**FY27 Forecast > Backtest against 2026 forecast** runs the same engine on the 2025 baseline (`2026 Beginning Forecast Reference`)
and compares it, per Student Org ID + product group + 2026 baseline month, with the final 2026 forecast (`2026 Forecast Reference`).
Outputs `Backtest Summary` (engine vs team agreement table, why the engine zeroed lines, month totals) and `Backtest Detail`
(every disagreement, largest first, with the team's category and comment), a signals table (how often the team zeroed lines the
engine flagged a given way) and a year-level (account x product group) comparison that ignores month moves. The OTC export is from Nov 2026, so treat it as a logic
check, not an accuracy score.

## Tests
`node apps-script-fy27/test/engine.test.js` (pure engine) and `node apps-script-fy27/test/writers.test.js` (sheet writers against a fake SpreadsheetApp that checks range sizes). Do NOT paste the test files into Apps Script.

## Not built yet
Dynamic dashboards (next step: formula-driven views over the `Forecast` tab).

## Blank account names and blank CSMs

- **Account Name blank on a Tableau row**: the export sometimes leaves the column empty while "Account Name with Billing ID" still holds "Name (ID)". The build now takes the name from that row's own label (never from Salesforce by org ID, since sub-accounts share org IDs). A name that is present is never changed.
- **No CSM**: when Salesforce has no Client Success Manager for the account (or the account has no Full ID, for example one waiting on an Account Merges row), the CSM tab shows "(no CSM)" instead of a blank ("(no CSM - dropped)" when the rating is Black: the account left and its CSM was removed), so the lines can be filtered, and lists them after the named CSMs. The fix for those is in Salesforce, or an Account Merges row when the account was re-IDed.

## Accounts billed under the Kaplan Account Number (no merge row needed)

Some accounts (for example "All Access") are now billed under the Kaplan Account Number (A######) instead of the old Student Org ID, while the Salesforce Full ID stays the same. When a Tableau or Adjustments line has no Full ID, rating or CSM, the build looks for the Salesforce row whose `Kaplan Account Number` equals the line's billing ID and fills the blank cells from it (Full ID, rating, CSM, owner, parent, ...). A number that appears on more than one Salesforce row is ignored. Cells that already have a value are never changed. This makes merges that exist only to attach the Salesforce record unnecessary; merges that really combine two accounts are unaffected.

## Refresh time, measured

First measured refresh (about 2,800 forecast lines, 17,000 OTC rows): total 160s, of which the forecast engine was 1.9s. The rest is Sheets reading and writing: reading the input tabs 25s, the Forecast and Forecast Detail tabs 48s (about 400,000 cells), the CSM tab 27s, the baseline and OTC review tabs 24s, the dashboard 20s, the model comparison 5.6s. Apps Script writes plain values at roughly 8,000 cells a second, so the cell count is the main cost.

Changes made after that run: one warning-only protection per tab (with the yellow input columns left unprotected) instead of a separate protection for every calculated block; backgrounds and number formats applied in a few range-list calls; validation and note clean-up limited to the area the tab last used, and skipped on tabs that have neither; finer timing marks inside the slow writers (the last toast lists the seven slowest stages, the Run Log keeps them all). `WRITE_DETAIL_TAB` in `FY27Config.gs` is now `false` by default: the Forecast Detail tab (about 242,000 of the 406,000 cells on the Forecast tabs, about 28 seconds; nothing reads it) is cleared to a one-line note instead of being rewritten. Set it to `true` to get the ungrouped lines back. `RETENTION_MODELS: false` skips the model comparison.

Whole-sheet protection means the header row also warns when edited, and the tab warns on any cell that is not yellow.

## Not Expected zeroes the forecast on its own

A line a CSM sets to **Not Expected** (any reason: Lost, Adjustment, No Revenue This Term, Non-Recurring, Data Error) now counts $0 at the next refresh, the same as a line the engine itself marks Not Expected. Before, only the weighted amount went to $0 and Forecast $ kept its full value, which inflated any total of the Forecast $ column and made the dashboard bridge show the line as a price / volume variance instead of a lost or not-expected step (and it was not counted as a lost logo). The amount it was worth is kept in `Value If Booked` (Forecast tab) and in the hidden `Calc: Amount` column of the CSM tab, so nothing is lost for tracing. If a CSM types an amount and sets Not Expected on the same line, Not Expected wins. A refresh flags the line "Not Expected: forecast set to $0 (value if booked $X kept)". Setting a Not Expected line back to another category does not bring the amount back by itself; type the Forecast $.

Picking a **Not Expected Reason** alone (leaving the Forecast Category as it was) now also marks the line Not Expected, so a CSM does not have to change both cells. Before, the reason was dropped unless the category itself was Not Expected, so the line kept its amount. If the CSM picks another category as well (for example At Risk), their category wins and the reason is ignored. The flag column says "reason Adjustment sets Not Expected".

### Not Expected reads $0 as soon as you pick it, and Saved? keeps its date
Picking Not Expected (or just a Not Expected Reason) on the CSM tab now sets that row's Forecast $ and Weighted $ to $0 straight away; the amount it was worth stays in the hidden `Calc: Amount`, and no amount is saved to the Overrides tab for it (Not Expected wins over a typed amount). Totals, the Forecast tab and the Dashboard still update at the next refresh. If you then change the category or reason so the line is no longer Not Expected, and Forecast $ still shows the $0, the original amount is put back and Weighted $ is left blank until the refresh (an amount you type in the same edit is respected). After a refresh, `Saved?` reads `Applied (saved Dec 6 2:48 PM)` using the Updated At time on the Overrides tab, instead of only `Applied`.

## Adjustment lines are off the CSM tab
Lines the engine itself sets to Not Expected as an adjustment (in the Dec 5 data, before the size limit below: 545 negative baseline rows, 52 extra-student adjustments matched to OTC, 2 positive rows Tableau itself flags, and 108 to 112 "likely adjustments" the engine guesses from a line being small for its product; 707 of 2,821 lines, -$0.74M of baseline) need no decision, so they are left off the CSM tab and listed on the read-only `Adjustment Lines` tab (type, why, CSM, account, product, baseline month and $). Only the CSM tab changes: the engine still builds them, so they count in the baseline, the Forecast tab, the Dashboard bridge, retention and every total (weighted total unchanged). The CSM tab drops from 2,821 to 2,114 rows, which also shortens its write. A line that already has a saved change stays on the CSM tab. To treat one as a real booking, add it on Manual Add-Ons. `CSM_SHOW_ADJUSTMENTS: true` in `FY27Config.gs` puts them back on the CSM tab. Lines flagged "likely adjustment" that are still forecast (not $0) stay on the CSM tab for review.

**Size limit on the likely-adjustment guess** (`LIKELY_ADJ_MAX_AMOUNT`, $2,500; iHuman lines can be very small). The engine guesses that a positive line is an adjustment when it is under 25% of the median of the same account + product's other bookings and falls in a month that product does not normally book. Extra students are small, but that guess caught lines up to $15,840 (Kent State BSN) and zeroed them. A positive line over the limit is now treated as a real booking, stays in the forecast, and gets the flag "Looks like an adjustment ... but $X is too large to be one ... check it". Nine lines changed in the Dec 5 data (Kent State BSN $15,840, WGU College of Nursing $6,877, Tulsa CC $7,260, Michigan State UG Nursing $5,248, Carlow PA $4,122, Trinidad State $3,335, Clayton State $2,850, Rappahannock CC $2,923, Jersey College Teterboro PN $2,600; about $51K of full value, +$41K weighted). Negative lines have no limit. The Adjustment Lines tab labels each positive line by how it was found (matched to OTC, engine guess, or flagged in Tableau), because only the first and last are facts about the data.

## Pending contracts on the Dashboard
A **Pending Contracts** tab (read only, with a filter) lists every Pending Contract line, meaning a contract that has ended or has no contract end date in OTC yet: CSM, account, product group and product, forecast month, contract end, rating, why it is pending (how many months before the forecast month the contract ended, or no end date in OTC), full value, weight, weighted $, baseline $ and month, the weight basis and the Full ID. It is rebuilt on every refresh (about 700 lines). The **Dashboard** reads it, and the Period / Product group / CSM pickers apply:
- two more KPIs after "Accounts with a lost product line": **Pending contract accounts** (distinct accounts, with the line count under it) and **Pending contracts, full value** (with the weighted amount under it);
- a **Pending contracts** block to the right of the lost-logo list (columns M to Q, row 28 down; it sits to the right of the drill-down list, which fills G to L): lines, accounts, full value and weighted by rating (Green / Yellow / Red / Gray / Black / other), then the 25 largest pending accounts by full value.
On the Dec 5 data, full year, all groups and CSMs: 708 lines, 305 accounts, $8.43M at full value, $6.62M weighted (Green 421 lines / 176 accounts, Yellow 238 / 100, Red 28 / 16, Gray 21 / 13). Change a pending line on the CSM Forecast tab, not on the Pending Contracts tab.


### Pending contracts: the full picture (no separate analysis needed)

- **Pending Contracts tab** now carries 33 columns (the first 16 are unchanged, because the Dashboard reads them by column letter; the new ones follow, hidden Line Key stays in P): Parent Account, Forecast Quarter, **Months Past End** (months between the contract end and the forecast month, blank when OTC has no end date), **Age Bucket** (1-3 / 4-6 / 7-12 / 13+ months, or No contract end date), Prior Booking Type, Client Category and Sub-Category, Billing State, Account Owner, Sales Rep, Contract ID and Start, Est. Students, Price, Prior Cohorts, **CSM Note** (the note typed on the CSM tab) and Other Flags. Use the filter row to slice by any of them.
- **Pending Summary tab** (new, formulas over the Pending Contracts tab, so it follows every refresh): pick a Product group and / or a CSM, then see lines, distinct accounts, full $ and weighted $ overall and cut by age, forecast quarter, rating, product group, CSM, client category, account owner and prior booking type; on the right, the 25 largest parent accounts, the 25 largest accounts (with CSM) and the 15 biggest billing states. The Total row of each cut shows distinct accounts overall (an account with several groups or CSMs is counted in each row).
- **Run Log** gets four columns at the end (Pending contract lines, accounts, full $, weighted $), one row per refresh, so the pending pile can be tracked through the year. An older log gets the new headers added on the next refresh.
- On the Dec 5 data: by age, 1-3 months 180 lines / $2.61M full, 4-6 months 117 / $1.44M, 7-12 months 152 / $1.84M, 13+ months 60 / $0.70M, no contract end date 199 / $1.85M. By forecast quarter: Q1 $1.80M, Q2 $1.68M, Q3 $3.45M, Q4 $1.50M. Prior booking type: renewal $7.53M, new logo $0.85M, cross sell $0.05M.

### Dashboard: #REF! fix, and weighted vs full-value vs actuals

- **#REF! under "Drill into a bridge step"**: the drill-down list is six columns wide (G to L) and the new pending block started in column L, so Sheets could not expand the list ("array result was not expanded"). The pending block moved one column right (M to Q); a test now fails if the two ever overlap. The "Other / no rating" row of that block also pointed at the wrong columns and is fixed.
- **Weighted and full value side by side.** The Weighted forecast KPI note now shows the full-value (not weighted) total. The **Monthly trend** has three new columns: *Forecast, full value (not weighted)* (everything before the risk-weighting step), *2027 actual (booked)* (from the booking crosstab; blank until a month has booked) and *Actual less weighted forecast* (only months that have booked). The trend chart shows weighted, full value, 2027 actual and last year's actual. The by-product-group and by-CSM tables have a *Forecast, full value* column. The bridge table already showed both totals ("Forecast (full value)" and "Weighted forecast"); the Forecast tab has Forecast Amount and Weighted Forecast Amount on every line.
- Check on the Dec 5 data: full value $28,616,623 equals the engine's total, weighted $23,629,738.

### Typing over the CSM on a line (shared accounts)

The **CSM** column on the CSM Forecast tab is now yellow (an input). When one account has a different CSM per product group (for example Howard: Justin Sligh on the all-access record, Silvia Martinez on the Med line), type the right name over the CSM cell of that line. It is saved as you type (Saved? shows the time) in a new last column, **CSM Override**, of the `Forecast Overrides` tab, and applied at the next refresh: the line then carries the new CSM everywhere (CSM tab sort and filter, Dashboard CSM picker and tables, Pending Contracts and its summary, Adjustment Lines). It changes no dollars. The cell has a dropdown of the CSMs on the tab, but any name can be typed (a name not on the list is accepted, so check the spelling: a typo makes a new CSM). Type the original name back to undo it. It applies to that one line, so an account with several monthly lines needs the name typed on each. A saved CSM change on a line that disappears in a later refresh is reported as NOT FOUND on the Overrides tab, like any other change. An older Overrides tab just gets the new column added on the right; existing rows are kept.

### Dec 7 weights review: pending contracts

- **Pending Contract weights by rating (working numbers from the management review, may change):** Green 100% (was 90), Yellow 80% (unchanged), Red 25% (was 55). Gray (50%) and Black (25%) were not discussed and are unchanged. Set in `PENDING_WEIGHT_BY_RATING` in `FY27Config.gs`.
- **Med / Allied Health pending contracts now use the same rating weights** (`PENDING_RATING_INCLUDES_FLAT_FEE: true`). Before, a Med / Allied line with an ended contract was weighted 40% and one with no contract data 50%, which sat above the 30% for a contract that still covers the term. The "covers the term, no OTC cohort" rule (30%) is not a pending contract and stays. The old "ended" and "no contract data" flat-fee rules apply again only if the switch is set back to false.
- Effect on the Dec 5 data: weighted forecast $23.63M to $24.32M (+$0.69M): Green 100% adds $0.45M, the Med / Allied lines moving to rating weights adds about $0.4M on 36 lines, Red 25% takes off about $0.15M. Full value is unchanged at $28.62M. One $400K Green Med / Allied line ("no contract data", flagged as a one-time add-on) now counts $400K instead of $200K; check it.
- **Set from history (not discussed in the meeting, open to change):** Gray pending 45% and Black pending 15% (2026 revenue relative to Green: Gray 0.45, Black 0.13; Black has no lines today), and **Med / Allied "contract covers the term, no OTC cohort" 40%** (was 30%: the as-of backtest measured 38% for exactly this line type, and Med retention history, about 64%, says the model was too low). With these, the weighted forecast on the Dec 5 data is $24.48M (full value unchanged at $28.62M). The Red conflict is left as agreed in the meeting: a pending Red line counts 25% while a Red line with no cohort and a live contract counts 55% (the backtest figure); history supports about 55%, so that is the one to revisit.

## Dec 7: Pending Summary parent picker, PN / RN merges

- **Pending Summary** has a third picker, **Parent account** (cell H3, next to Product group and CSM). It applies to every slice and to the three top lists, so picking a system (for example "North Carolina Cmty Clg System") shows only its pending lines, accounts, CSMs and states. The accounts list now also shows each account's parent. A pending line with no parent in Salesforce is shown as "(no parent)". The picker's list sits in a hidden helper column N.
- **Account Merges**: 21 PN accounts were added (From = the PN account, Into = the RN account). In the Nov OTC export every PN product code is on the RN account, so the PN baseline lines had no OTC contract and showed as pending. Simulated effect: pending lines 686 to 632, pending $ full $8.06M to $7.82M, forecast full -$0.21M, weighted -$0.20M. Check the Status column on that tab after the refresh; delete a row to undo one.

- **Pending Contracts tab**: Parent Account is now column C, right after Account Name (it was far to the right, after Line Key). The Dashboard's pending block and the Pending Summary find the tab's columns by header, so nothing else moves. Filter the tab by Parent Account to see a whole system.

## Dec 7: weights adjusted after the OTC / history review

- iHuman, no cohort: 85% to 70% (iHuman kept 71% of 2025 bookings in 2026, 86% the year before).
- New `PENDING_WEIGHT_CAP_BY_GROUP` (iHuman 70%): a pending line never counts above the cap for its product group, applied after the rating weight.
- New `PENDING_FLAT_FEE_AGED` (13+ months, 40%): a Med / Allied flat-fee pending line whose contract ended 13 or more months before the forecast month counts at 40% at most. This catches the Poznan $400K Med flat fee (the $50K add-on beside it was already Not Expected) and a $60K Allied line of the same account.
- Effect on the Dec 7 data (with the 35 account merges): weighted $24.15M to $23.60M, full value unchanged at $28.24M. iHuman 92% to 83% of its 2026 baseline, Med 68% to 60%, Nursing 91%, Allied 57%.
- Left as agreed or open: Green 100 / Yellow 80 / Red 25 pending, Nursing weights. Open for management: Red 25% vs about 55% (history), and a haircut for Nursing pending 7+ months past end (history kept 11-49%).

## Dec 7: Black accounts are gone

Black-rated accounts now count $0. Every line that has not booked yet is Not Expected (reason Lost), including OTC rebookings that used to be kept as a teach-out; booked orders and manual add-ons stay. The Black pending weight is 0. Gray is the teach-out rating: those accounts still finish their existing cohorts (rebookings of cohorts that already exist in OTC), but no new cohorts are expected. Config switch: `BLACK_ACCOUNTS_GONE` (set false for the old behaviour). Effect on the offline run: about -$0.02M weighted.

## Dec 7: forecast snapshots

Every refresh now appends one block of rows to a **Forecast Snapshots** tab: one row per forecast line with the build time (text, to the second), CSM, account, parent, product group and name, rating, category, reason, forecast month, full $, weight, weighted $, weight basis and Full ID. Use it to see what moved between two refreshes (a rating change, a CSM override, new data): filter the Snapshot column to two stamps, or put the two stamps in cells and compare with SUMIFS / QUERY by Line Key. The tab is append-only; see "Dec 9: What Changed over a week" for how the older blocks are thinned (one per earlier day) and capped (`SNAPSHOT_KEEP`, 60). `SNAPSHOT_EACH_REFRESH: false` turns it off. Each block is about 2,800 rows, so 30 snapshots is about 85,000 rows; the write adds a few seconds to a refresh, and a failure here only shows a toast, it never stops the refresh. The first snapshot is written at the first refresh after this version is pasted; earlier refreshes cannot be rebuilt.

## Dec 7: What Changed tab

Each refresh now writes a **What Changed** tab comparing this build with the previous one (it is rewritten every refresh; the history stays on the Run Log and Forecast Snapshots tabs). It has four blocks:
- **Totals** (previous, now, change), from the last Run Log row: baseline $ in total and for Oct / Nov / Dec of the prior year (so a refresh of actuals shows the baseline growing), forecast lines, full and weighted forecast, weighted pending.
- **Why the weighted forecast moved**: every line gets one reason - New line, Dropped line, Rating changed, Category changed, Baseline changed (a refreshed actual), Amount changed, Weight changed, Month moved - and the reasons add up to the total change on the lines.
- **By product group**: weighted and baseline $, previous and now.
- **Biggest movers**: the lines with the largest weighted change (`WHAT_CHANGED_MOVERS`, 40), with rating and category before and after.

The line comparison uses the last block on the Forecast Snapshots tab, so the first refresh after this version only shows totals and the next one shows lines. Snapshots now carry a Baseline $ column; a snapshot made before it existed is compared without the "Baseline changed" reason (a baseline change then shows as an amount change). The tab is built before this refresh's Run Log row and snapshot are added, so it always compares with the refresh before.

## Dec 7: fewer cohorts than last year scale the baseline down

When OTC has fewer upcoming cohorts for an account + product than that program booked last year (4 now vs 5 last year), the forecast is that share of the baseline (80%), for any rating, so a Green account no longer repeats last year's full amount for classes the contract does not have. The amount-band check (half to double) is made against the scaled amount. The line shows "Fewer cohorts: OTC has 4 vs 5 last year ...". Not applied to Med / Allied fixed fees (one fee, not per cohort) or when there is no history of last year's cohorts; $0 placeholder rosters are not counted. More cohorts than last year are unchanged: the extra cohorts are added at last year's average value and counted at 25%. Config: `SCALE_FOR_FEWER_COHORTS` (true). Offline effect on the Dec 7 data: about -$0.9M full and weighted (Nursing about -$0.68M, iHuman about -$0.25M, 89 lines flagged). Cohorts that OTC adds later in the year will lift a scaled line back at the next refresh.

## Dec 8: lines with no product group are flagged

A forecast line whose Product Group is blank (typically an OTC row with no group, such as an "Installment Plan") still counts in the totals but sits under no product line on the Dashboard, which is how a $25,500 gap between the Dashboard and the Run Log arose. Such a line now carries the flag "No product group: ..." (severity High on the Forecast Review tab, visible in the CSM tab's Why column). Not Expected lines worth $0 are not flagged. Nothing about the amount or category changes; the fix is to fill in the Product Group on the source row, or set the line Not Expected if it is not real.

## Dec 9: What Changed over a week, who changed it, and the Change Log

The What Changed tab no longer compares only with the previous refresh (useless once the file refreshes daily). Cell **B3** (yellow) picks the compare point: **Start of this week (Mon)** (default: how the forecast stood when the prior calendar week ended), Last refresh, 7 days ago, Start of last week (Mon), Start of this month. Changing B3 redraws the tab at once (no refresh needed): both sides come from the Forecast Snapshots tab (now = its last block) and the totals from the Run Log rows of those two refreshes. When nothing is old enough for the pick yet, the oldest snapshot kept is used and the tab says so. Default set by `WHAT_CHANGED_DEFAULT`.

**Who changed it.** A new append-only **Change Log** tab records every edit a person makes on the CSM tab, Baseline Review or OTC Review: When (text stamp in the spreadsheet time zone, same form as the snapshots), Who (the editor's Google account), Tab, Account, Product, Line Key, Field, From, To, Comment. One row per field changed, with from and to (CSM tab: "Forecast Category: Expected -> Not Expected", "Not Expected Reason: (blank) -> Lost"). The comment typed on the line is carried on each row. Typing a value back to what the model says is logged as a change too. What Changed uses it two ways: the **biggest movers** table gains *Edited by / What they changed / Their comment / Edited at* (the latest edit since the compare point; "+2 more edits" when there were several), and a new **Edits made by people in this period** list shows every logged edit, newest first (`WHAT_CHANGED_EDITS`, 100). So a line that moved to Lost shows who moved it, when and why. The Change Log keeps `CHANGE_LOG_KEEP` (20,000) rows.

**Limits.** Edits made before this version is installed are not in the Change Log (the Overrides tab only holds the latest edit per line, with its Updated By / At and comment). Who comes from `Session.getActiveUser()`, which is filled in for people in the same Google Workspace domain as the owner; for anyone else the log says "(unknown)". Manual Add-Ons and Merges edits are not logged. A change the data made (a new cohort, a refreshed actual, a rating change from Salesforce) has no editor: its movers row shows the reason and a blank *Edited by*. The tab is now built after the Run Log row and snapshot of the refresh, so "now" is always this refresh.

**Snapshots for daily refreshes.** With `SNAPSHOT_THIN_DAILY` (true), every refresh of today is kept but earlier days are thinned to their last refresh; then only the newest `SNAPSHOT_KEEP` (60) blocks stay, which is about two months of daily history (each block is about 2,800 rows, so around 170,000 rows; lower `SNAPSHOT_KEEP` if the file gets slow).

## Dec 9: Help for this tab

The grey hover hints on column headers are easy to forget and Apps Script cannot make them larger or change their style. New menu item **FY27 Forecast > Help for this tab** shows every hint on the open tab on one large, readable page (blue-edged cards, one per column). It reads the notes live, so it always matches the tab.

## Dec 10: Roster outreach (phase 1: the list, the CSM hold, the Salesloft file, mark as sent)

**Roster Outreach tab** (rebuilt every refresh, after the snapshot): one row per client with a first-time, roster-chasing cohort that OTC already has and whose Roster Stage is still "Not started" (not Not Expected / Captured, not a rebooking, start month this month through `ROSTER_OUTREACH_WINDOW_MONTHS` (3) ahead; a start month that has passed is listed and flagged). One email per client: the cohorts, student counts and start months are summarised in one cell, with the forecast $ at stake, rating, the contact, and "Check before sending" flags (high value `ROSTER_OUTREACH_HIGH_VALUE` 100,000, Red / Gray rating, start month passed, mixed rebooking, several CSMs). Flags never remove a client: the CSM decides.

**The CSM's Hold box.** Yellow columns **Hold** (pick "Hold - I will send it myself") and **Hold reason**. The hold is per client (by Full ID), saved at once to the **Outreach Holds** tab, shown on the row ("Held by CSM"), recorded in the Change Log with the reason, and kept across refreshes. Clearing it releases the client (the status returns to Ready at the next refresh). A held client is never in the Salesloft file.

**Status** per client: Ready, Held by CSM, No contact (no roster contact on the **Outreach Contacts** tab), Renewal first (the contract has ended: a renewal conversation, not a roster request), Sent <date> - waiting (a request went out in the last `ROSTER_OUTREACH_MIN_DAYS` (14) days).

**Contacts.** The forecast file has no contact data. Paste a Salesforce report on **Outreach Contacts** (Full ID, Account Name, First Name, Last Name, Email, Title); the first row per account is used.

**Menu: FY27 Forecast > Roster outreach: make the Salesloft file** writes the **Salesloft Export** tab (one row per Ready client: email, first_name, last_name, title, account_name, csm, first_cohort_start, student_count, cohort_list; plus Full ID, Line Keys and Marked sent, which stay unmapped on import). File > Download > CSV, import into Salesloft, add to the roster-request cadence. **Mark the Salesloft file as sent** (after the import) asks for confirmation, then sets Roster Stage (`ROSTER_OUTREACH_STAGE`, now "Outreach sent": added Dec 10 so a first email does not read as the client working on the roster; "In progress" stays for that) on each client's lines through the Overrides store (the CSM's own comment is kept and a note added; a line already at Received - held or Submitted is not moved back), appends the batch to the **Outreach Log**, writes the Change Log (who, from, to), and shows "Sent <date> - waiting" on the tab. The CSM tab and totals show the stage after the next refresh.

Not built yet: pushing to Salesloft through its API, and reading Salesloft / Salesforce activity back to confirm what was sent (phase 2 and 3, once the Salesloft admin has agreed access). OTC carries a start month, not a day, so there is no roster due date. Roster-chasing lines with no cohort in OTC yet (baseline only) are not listed: there is no roster to ask for.

## Dec 10: Roster Stage "Outreach sent", one stage per line, and the red triangles

- New stage **Outreach sent** (between Not started and In progress). Mark-as-sent now sets it (`ROSTER_OUTREACH_STAGE`), so a first email does not read as the client working on the roster.
- A forecast line made of several cohorts used to show a joined stage such as "Not needed; Not started", which is not on the dropdown and showed a red triangle. A line now carries one stage, the earliest still to do (Not started, Outreach sent, In progress, Received - held, Submitted, Not needed).
- **Red triangles on the CSM Forecast tab come from a Google Sheets "Table" (Table1), not from the script.** Someone converted the tab to a table; the table types its columns (text columns such as Account Name, Product Group and Comment were typed as numbers, so every text cell is flagged) and keeps its own fixed dropdown lists (the CSM names as of that day, the old five roster stages), which replace the script's dropdowns. Fix: click the Table1 chip, choose **Convert to range** (not Delete table), then refresh so the script sets its dropdowns again. Do not convert the tab (or any tab the script rebuilds) to a table.
- If the Roster Outreach tab cannot be built at a refresh, cell A1 of the tab now says why (and the toast stays 15 seconds).


### Dec 10: a Google Sheets Table on a tab no longer stops the refresh
If someone turns a tab into a Table (the "Table1" chip), its columns become typed and Sheets refuses number formats and some dropdowns on them ("You can't set the number format of cells in a typed column"). The refresh now skips only those steps, finishes everything else (snapshot, Roster Outreach, What Changed) and ends with a 60-second message naming the tab. The fix is still to click the Table1 chip > Convert to range (not Delete table).

### Dec 10: roster email from the shared Nursing / Med Gmail inboxes (no Salesloft needed)
Menu items under FY27 Forecast:
- **Roster email: open the wording** - the `Roster Email Templates` tab (made on first use): one row per inbox with From address, Subject, Body, roster template link (e.g. Highspot) and an optional BCC (the Salesforce "Email to Salesforce" address logs each email on the contact). Fields: `{first_name} {account} {cohort_list} {first_start} {student_count} {csm} {mailbox} {roster_link}`.
- **Roster email: send a test to myself** - sends each inbox's email to you (merged with a real ready client when there is one) and says which route worked.
- **Roster email: send to the ready clients** - asks how many (type 5 for a pilot), confirms, sends, then sets Roster Stage "Outreach sent" and writes the Outreach Log and Change Log exactly as "mark as sent" does. A failed send is not marked. Daily cap `ROSTER_EMAIL_DAILY_CAP` (150).
Which inbox: the one whose product groups (`ROSTER_MAILBOXES` in the config) hold most of the client's forecast $; a client with both gets one email and a flag.
How it sends: Gmail's REST API through `UrlFetchApp` with the script's own token, as the shared inbox (delegated access), falling back to your own mailbox when the address is one of your "Send mail as" addresses. The first run asks you to authorize Gmail and external requests. If Kaplan IT blocks that, the test says so and the Salesloft file path still works.

### Dec 11: Retained logos on the dashboard, with consolidated logos in parentheses
- New tile **Retained logos** (L5:L7): accounts with a baseline in the picked period / product group / CSM that are not fully lost (same test as the Lost logos tile). Shown as `412 (14)`: the number in parentheses is how many separate logos were consolidated into those accounts through the Account Merges tab.
- **Account Merges** gets two columns: E `Count as separate logo?` (yellow, Yes / No, owner-managed because it affects compensation) and F `Logo count used` (what the refresh applied and why). Blank in E = automatic: a From ID in the `AXXXXXX` form is admissions dollars that stay with the account (not a logo); any other From ID was its own account (a logo that consolidated, e.g. the PN account merged into the RN account). Only applied merges that matched data are counted.
- The per-account totals sit in `Bridge Data` columns S:T (rewritten each refresh); the tile reads them.
- Limitation: the parenthetical is per account, not per product group, so with a product group picked it can include consolidations in another group of the same account.

### Dec 13: product table rolled up under main products, with client counts
- **Retention by Group**, the product table at the bottom (it follows the Forecast period picker): every product group lists its **main products** (biggest first); click the **+** beside one to open the individual products under it (lengths, billing versions). A main product that is just one product stays a single line. The main line is the total of what is under it; each group ends with an "All products in ..." total. New columns **Clients (forecast)** and **Clients (last year)** count distinct accounts on the product in the period (a baseline last year / a forecast above $0 this year).
- It is built from the pieces behind each billed line (Med / Allied / iHuman lines are combined per account and month, but each product keeps its own main product), so a combined line no longer shows as "Product A; Product B".
- Main products come from rules in `PRODUCT_ROLLUP` in the config: Nursing follows the Product Description Repository's Health - Nursing names (NCLEX RN - Prep Select, NCLEX PN - PN Curriculum Plus, Admissions ...), Med / Allied use the test (USMLE Step 1/2/3, COMLEX Level 1/2/3, PANCE, INBDE), iHuman uses GN iHP / UNE iHP. A name no rule matches loses its length ("... 6 Month") and rolls up under what is left.
- **Product Rollup** tab: every product name in the data with its automatic main product and a yellow column to type your own (applied at the next refresh; an override for a product that left the data is kept).
- Bridge Data gained column R (Main product) and a client list in V:AB; the product table counts accounts from it.
- Dec 13 (tile wording): the dashboard tile is now **Unique logos retained** (L5:L7). The big number is consolidated accounts + account merges (what the count would be if every merged ID were still its own logo, for like-for-like comparisons with earlier years); the note under it spells it out: "421 consolidated accounts / + 28 account merges". Row 7 notes now wrap so they are fully readable.

### Dec 18: Q4 Overlap Check (an order in the prior year's Q4 that OTC shows again in Q1)

An order placed in Q4 for a cohort that starts in Q1 sits in the prior year's forecast (the Q4 baseline slot, and the booking once it is signed). OTC then lists the same cohort in the forecast year with no baseline slot to hold it, so Q1 counted it a second time. Example: Washburn University - DNP Program had a Dec-26 line in the 2026 forecast, and an OTC cohort for Q1 2027 was the same order (it had to be tagged "Duplicate order - exclude" by hand).

- **What is checked.** Every OTC-only line (no baseline) in January to March of the forecast year (`Q4_OVERLAP.LAST_MONTH`) is looked up in Q4 of the prior year (`FROM_MONTH` to December): the original baseline (`2026 Beginning Forecast Reference` tab) and the Q4 forecast (`2026 Forecast Reference` tab plus the carry tab). Same account (Full ID, then Student Org ID, then name, after account merges) and same product group.
- **Result.** New read-only tab `Q4 Overlap Check`, worst first: **Q4 order still open** (the Q4 line is still waiting on an order), **Q4 order already booked** (Captured in Q4), **Only in the original Q4 baseline** (weak). A "Dollars" column reads Same / Close / Different dollars (`SAME_PCT`, `CLOSE_PCT`). The first two groups also add a `CHECK:` flag on the CSM Forecast line and the Review list (Medium), and the refresh ends with a toast with the count.
- **Nothing is removed for you.** The amounts differ often enough (a cohort firms up between order and start) that a person decides. When it is the same order, tag the cohort "Duplicate order - exclude" on the OTC Review tab; the line drops out at the next refresh, and "Checked - correct" settles it (it is then listed as checked, without a flag).
- Skipped without the two reference tabs (the tab says what to add). Switch off with `Q4_OVERLAP.ENABLED = false`.

### Dec 18: roster outreach asks only for NEW cohorts, never for rebookings

A billed month can hold a rebooking cohort (OTC gives it a cohort code) next to a new cohort that needs a roster; the line is a "Mix". The Roster Outreach list used to list every cohort of such a line, count all their students and dollars, and carry a "some cohorts here are rebookings" flag, so the email could ask for a roster the client does not owe. Each merged line now keeps its cohorts' own facts (`cohortParts`), and the outreach takes only the cohorts that are new: no cohort code, not booked or submitted, and Roster Stage "Not started". A line made only of rebooking / booked cohorts is not listed at all. "Cohorts needing a roster", "Students expected", "$ at stake" and the email's cohort list cover those cohorts only (the CSM's amount changes keep the proportions), and the rebookings flag is gone.

### Dec 23: OTC 2, a second (raw) OTC export that fills gaps in the main one

The Nov 10 OTC export was missing contracts and cohorts. Fort Hays State University's new contract (6512, May 2026 to May 2028) was in it, but under the University of Maine - Orono, so Fort Hays looked expired and every Fort Hays line was Pending Contract.

A raw OTC export tab (name starts with `OTC Raw Export`, config `SHEETS.OTC2_PREFIX`; the rightmost one wins) is now read at each refresh (`FY27_otc2Rows_`, settings `OTC2: { ENABLED, FROM_MONTH }`):
- Orders in the raw export that the main OTC tab does not have (matched on booking ID + product code + start month; a repeated match uses up one main row each) and that start on or after `FROM_MONTH` ("2025-01") are rewritten in the main tab's layout and added with source **OTC 2**. Lines made from them show `OTC 2` (or `Tableau + OTC 2`) in Source. The main OTC tab is never edited and nothing in it is removed.
- The raw export has no account ID. Each school is matched by contract ID, then booking ID, then account name (main OTC tab, then Salesforce). A school that does not match exactly one account is held back and listed as "Needs Full ID" on the new **OTC 2 Check** tab: paste the Full ID in "Your Full ID" and refresh.
- Product group, name, type and modality come from the same product code in the main tab (an unknown code is held back).
- **Contract owner differs**: contracts the two exports give to different accounts (11 on Dec 23: Fort Hays/Maine, Chamberlain/Ambassador Education Solutions, OHSU Portland/OHSU Main, Walden/MBS Service Company, Marsha Fuerst/Nevada Career Institute, Northeastern Junior College/Truman State, R3/Medical University of the Americas, EA Fortis Salt Lake City, ...). Nothing moves by itself, because some are master contracts. Type Yes in "Move?" and every main-tab row of that contract counts for the raw export's account from the next refresh (the main tab itself is not edited).
- Gotcha: pasting the raw export turned "Sep-14" (September 2014) into the DATE Sep 14 of the current year, so the year is the day of the month. The loader reads Date cells that way (`FY27_otc2Month_`); text is read normally.
- Black accounts (rating from the Tableau tab, else the Salesforce tab) are skipped: their future orders were taken out of OTC on purpose, so the raw export's copies are not added back. The tab lists them as "Not added (Black)" (TCAT - Memphis, Hampton VA Medical Center on Dec 23). The 18-character IDs are shown on the tab; matching uses the first 15.
- Gray (teach-out) accounts: only orders that are booked or are rebookings (cohort code, not Prep Select) are added, whatever the raw export lists; new roster-chasing cohorts are left out and listed as "Not added (Gray)" / "Partly added". Same rule as the main build (`IGNORE_ROSTER_CHASING_GRAY_BLACK`).
- A contract is never moved to a Black account (Medical University of the Americas - Nevis is Black under its parent R3 Education; Nevada Career Institute is Black under Marsha Fuerst): the row shows "Keep (Black)" and a typed Yes is ignored. A raw-export site that is not in the Salesforce tab by that name (Ambassador Education Solutions, MBS Service Company, OHSU - MAIN, EA Fortis Salt Lake City) has no suggestion: the row says to leave the contract with the main export's account unless you paste the right Full ID.
- No colour rating at all (blank in both the Tableau and Salesforce tabs) is treated as old or bad data: orders for such an account are not added ("Not added (no rating)") and a contract is not moved to it ("Keep (no rating)"). An ID the user types in "Your Full ID" is their call and is honoured (Black still blocks). Ambassador Education Solutions is no longer a real site (Chamberlain has 3), so it stays out.

### Dec 29: Manual Add-Ons: Forecast Month is a dropdown

The CSM Forecast tab's Forecast Month column (the Override Month input) is a dropdown too, listing the twelve months of the forecast year from a hidden "FY27 Lists" tab (real dates, so the cells match by value). A typed bare month name ("June") is also read as that month of the forecast year.

The Forecast Month column on the Manual Add-Ons tab is now a dropdown of the twelve months of the forecast year ("January 2027" ...), kept as text. The refresh also reads a bare month name ("January", "Jan") as that month of the forecast year, so rows typed that way are no longer NOT ADDED. A month in another year is still refused.

### Dec 24: Gray accounts are forecast only for rebookings

Gray = the account is leaving for another provider: it continues the cohorts already enrolled and enrols no new students or cohorts. So a Gray account keeps booked orders and OTC rebookings (a cohort code in OTC); every other line, including Pending Contract lines (unsigned renewals), is set to Not Expected (reason "No Revenue This Term", flagged on the line). The baseline stays. `GRAY_ZERO_ROSTER_CHASING` switches the rule off; `GRAY_KEEP_PENDING: true` keeps Gray pending lines at the 45% weight. On the current data 64 Gray lines are zeroed and the Gray weighted forecast goes from about $454K to $138K. Gray accounts now have no Pending Contract lines, so they are simply absent from the Pending Contracts tab.

### Dec 24: Pending Contracts leaves out Gray accounts

The Pending Contracts tab, the Pending Summary and the Dashboard pending block do not include Gray (teach-out) accounts, and Black accounts are not on it either (they are Not Expected). Gray lines stay in the forecast at the Gray weight; they are only left off the pending list and its totals. The tab note and summaries say so. The run log's pending columns also exclude Gray.

### Dec 23: What Changed no longer shows baseline moving because of a rating

Baseline is last year's actual bookings; a rating never changes it. The "Baseline $ change" column on What Changed is line bookkeeping: when a line is split or re-keyed (for example Falcon Institute, whose contract became visible through OTC 2), the baseline moves to the other line of the same account, product group and month, and the old line showed a baseline drop under whatever reason it was labelled with, often "Rating changed" (-$122,328 on Dec 23). The part that cancels inside such a group now has its own row, "Baseline moved between lines" (nets to $0). The totals did not change: the +$1,503,172 baseline on Dec 23 is the December bookings added by the baseline refresh.
