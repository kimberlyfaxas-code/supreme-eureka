/* FY27 forecast build: ALL-IN-ONE FILE (generated from FY27Config.gs + FY27Engine.gs + FY27Build.gs + FY27Backtest.gs).
 * Install: delete every other file in the Apps Script project, then paste this into ONE file. Do not keep the individual files.
 */

/* ======================= FY27Config.gs ======================= */
/*******************************************************
 * FY27Config.gs
 * All tunable settings for the FY2027 forecast build live here.
 * Nothing in the engine hardcodes a year, sheet name or threshold.
 *******************************************************/
const FY27_CFG = {
  FORECAST_YEAR: 2027,

  // Input tabs. OTC / Salesforce tabs get re-pasted with new names every refresh,
  // so they are found by prefix (first match in tab order wins; exact name tried first).
  SHEETS: {
    CARRY: "FY26Nov_DecForecast",
    MERGES: "Account Merges",
    OTC_REVIEW: "OTC Review",
    OTC_TAGS: "OTC Tags",
    RUN_LOG: "Run Log",
    WHAT_CHANGED: "What Changed",       // what moved since the previous refresh (totals, reasons, product groups, biggest movers); rewritten every refresh
    ROSTER_OUTREACH: "Roster Outreach",     // who needs a roster request, with the CSM's Hold box (rebuilt every refresh)
    OUTREACH_HOLDS: "Outreach Holds",       // the store behind the Hold box: one row per client a CSM keeps out of the auto-send
    OUTREACH_CONTACTS: "Outreach Contacts", // paste: the roster contact per account (Full ID, name, email) from a Salesforce report
    OUTREACH_LOG: "Outreach Log",           // append-only: each batch marked as sent
    PRODUCT_ROLLUP: "Product Rollup",       // every product name in the data, the main product it rolls up under, and a column to type your own
    ROSTER_EMAIL_TEMPLATES: "Roster Email Templates", // the wording, From address and roster link for the Nursing and Med inboxes
    SALESLOFT_EXPORT: "Salesloft Export",   // the file to import into Salesloft (one line per Ready client)
    CHANGE_LOG: "Change Log",          // append-only: who changed what on a CSM / review tab, when, from and to, with their comment
    SNAPSHOTS: "Forecast Snapshots",   // one block of rows per refresh: every forecast line as it stood (append-only, oldest blocks pruned)
    PRIOR_LOSS_LIST: "Prior Loss List",     // paste: last year's lost-accounts list (your own analysis)
    PRIOR_LOSS_CHECK: "Prior Loss Check",   // output: which of those accounts still carry forecast
    BASELINE_REFRESH: "Baseline Refresh",
    DASHBOARD: "Dashboard",
    BRIDGE_DATA: "Bridge Data",
    DASH_HISTORY: "Dashboard History",
    BASELINE_REVIEW: "Baseline Review",
    BASELINE_TAGS: "Baseline Tags",
    RETENTION_GROUP: "Retention by Group",
    IHP_ACTIVE: "iHP Active Accounts",
    TABLEAU: "Tableau Bookings Data",
    OTC: "otc_rerun_nov_10_2026",
    OTC_PREFIX: "otc_",
    OTC2_PREFIX: "OTC Raw Export",   // optional second OTC pull (raw export). Only orders missing from the main OTC tab are added, tagged source "OTC 2"
    OTC2_CHECK: "OTC 2 Check",       // read-only list of what OTC 2 added, plus a Full ID column for accounts it could not match
    SALESFORCE: "Salesforce Data - KF-2026-11-09-10-27-24",
    SALESFORCE_PREFIX: "Salesforce Data",
    // Outputs
    FORECAST: "Forecast",            // grouped: account x product group x month x credit type
    DETAIL: "Forecast Detail",       // ungrouped (one row per OTC cohort / baseline line) for tracing
    ADJUSTMENTS: "Adjustments",     // negative adjustments (baseline only, never forecast); optional
    REVIEW: "Forecast Review",
    RAW_HISTORY_PREFIX: "Flex Hierarchy Crosstab",   // raw Tableau crosstab 2024-2026 (account, group, product, booking type, CSM, month, sales)
    CSM: "CSM Forecast",              // the working tab for CSMs: filter to your accounts, edit the yellow cells
    PENDING_SUMMARY: "Pending Summary",       // formulas over the Pending Contracts tab: totals and cuts by age, quarter, rating, group, CSM, category, owner, parent and state
    PENDING_CONTRACTS: "Pending Contracts",   // read-only list of every Pending Contract line (feeds the Dashboard pending block)
    ADJUSTMENT_LINES: "Adjustment Lines",   // read-only list of the adjustment lines left off the CSM tab (still counted everywhere else)
    LISTS: "FY27 Lists",             // hidden helper tab: the month list behind the Override Month dropdown on the CSM tab
    MANUAL: "Manual Add-Ons",         // lines the data does not know about (new sales, placeholders); source "Manual Add On"
    README: "Read Me",
    Q4_OVERLAP: "Q4 Overlap Check",   // read-only: forecast-year OTC lines with no baseline that look like an order already in the Q4 2026 forecast (counted twice)
    BT_BEGINNING: "2026 Beginning Forecast Reference",
    BT_FINAL: "2026 Forecast Reference",
    BT_ACTUALS_2024: "2024 Actuals",
    BT_ALL: "Backtest All Lines",
    BT_SUMMARY: "Backtest Summary",
    BT_DETAIL: "Backtest Detail",
    OVERRIDES: "Forecast Overrides"
  },

  // Months strictly before this month are treated as "actuals complete".
  // "auto" = first day of the current month (so every refresh rolls forward).
  // Or pin it, e.g. "2026-11".
  ACTUALS_THROUGH: "auto",

  // OTC cohort rows are matched to a Tableau baseline row if their start month is
  // within this many months of the baseline's forecast month (same account + product family).
  MATCH_TOLERANCE_MONTHS: 3,

  // Cohort-size trend: scale OTC "Estimated # of Students" by the account's historical
  // (final enrollment / estimate) ratio when it differs from 1 by at least TREND_MIN_DELTA.
  USE_TREND: true,
  TREND_MIN_ORDERS: 2,
  TREND_MIN_DELTA: 0.10,
  TREND_CLAMP: [0.5, 1.5],

  // An OTC cohort for a program (account + product group + RN/PN/Step family) that had no booking
  // in the baseline year is shown as Not Expected (value kept in "Value If Booked"). Accounts that are
  // not in Tableau at all are exempt: those are flagged for review instead.
  EXCLUDE_UNBOOKED_PROGRAMS: true,
  // What happens to a FIRST-TIME OTC cohort (no cohort code) in a program that had no booking at that account in the baseline year:
  //  "weight" = flag it, set it At Risk and weight it by DORMANT_PROGRAM_WEIGHT (a CSM decides)
  //  "zero"   = Not Expected, $0 (value kept in Value If Booked)
  // Cohorts that already have a code are existing classes and are never treated as dormant.
  // Products whose roster has to be chased every term (sold per learner per academic term, e.g. NCLEX Prep Select). Matched as a fragment of the product name,
  // ignoring case. These are always booking type "Roster Chasing" (stage starts at "Not started"), never an automatic "Rebooking", even when the cohort has a code.
  ROSTER_CHASING_PRODUCTS: ["prep select"],
  // One display name for the same product. The bare OTC / Tableau name is renamed by program family (RN or PN), because "Curriculum Plus" alone can be either.
  // Only the name shown changes: cohorts are matched on account + product group + program, and line keys (CSM changes, tags) do not contain the name.
  // To add one: { group: "NURS", family: "PN", from: ["Prep Select"], to: "PN Prep Select" } (the group is a substring of the product group, family is RN / PN / ...).
  PRODUCT_RENAMES: [
    { group: "NURS", family: "RN", from: ["Curriculum Plus"], to: "NCLEX RN - Curriculum Plus" },
    { group: "NURS", family: "PN", from: ["Curriculum Plus"], to: "PN Curriculum Plus" },
    // Tableau / OTC carry the bare names below on lines whose program is NCLEX RN (checked against the data: no bare name was tied to PN), next to the longer names on other lines
    { group: "NURS", family: "RN", from: ["Prep Select"], to: "NCLEX RN Prep Select" },
    { group: "NURS", family: "RN", from: ["Total Prep"], to: "NCLEX RN - Total Prep" },
    { group: "NURS", family: "RN", from: ["Testing Select"], to: "RN Testing Select" },
    { group: "NURS", family: "PN", from: ["PN PrepSelect"], to: "PN Prep Select" }      // a spelling variant on OTC cohorts of the NCLEX PN program
  ],
  // Main product each individual product rolls up under on the "Retention by Group" product table (the individual products, e.g. one per length, sit under it).
  // Ordered rules, first match wins: group = part of the product group's name; match = regular expression (any case) on the product's display name; main = the roll-up name ($1 = first bracket of the match).
  // A name no rule matches loses its length ("... 6 Month", "(12 Month)") and rolls up under what is left. The "Product Rollup" tab lets you override any name without touching this file.
  PRODUCT_ROLLUP: [
    { group: "NURS", match: "admission|lpn-rn|cohort application", main: "Admissions" },
    { group: "NURS", match: "single test.*\\bpn\\b|\\bpn\\b.*single test", main: "Single Test PN" },
    { group: "NURS", match: "single test.*\\brn\\b|\\brn\\b.*single test", main: "Single Test RN" },
    { group: "NURS", match: "single test", main: "Single Test" },
    { group: "NURS", match: "^pn curriculum plus|\\bpn\\b.*curriculum plus", main: "NCLEX PN - PN Curriculum Plus" },
    { group: "NURS", match: "curriculum plus.*international", main: "NCLEX RN - Curriculum Plus International" },
    { group: "NURS", match: "curriculum plus", main: "NCLEX RN - Curriculum Plus" },
    { group: "NURS", match: "\\bpn\\b.*prep ?select", main: "NCLEX PN - PN Prep Select" },
    { group: "NURS", match: "prep select", main: "NCLEX RN - Prep Select" },
    { group: "NURS", match: "total prep", main: "NCLEX RN - Total Prep" },
    { group: "NURS", match: "testing select", main: "NCLEX RN - Testing Select" },
    { group: "NURS", match: "question select", main: "NCLEX RN - Question Select" },
    { group: "NURS", match: "integrated coaching|^klic$", main: "NCLEX-RN Kaplan Learning Integrated Coaching" },
    { group: "IHUMAN", match: "set up fee", main: "iHP Set Up Fee" },
    { group: "IHUMAN", match: "\\bune\\b", main: "UNE iHP" },
    { group: "IHUMAN", match: "grad", main: "GN iHP" },
    { group: "MED", match: "comlex.*level\\s*([123])", main: "COMLEX Level $1" },
    { group: "MED", match: "step\\s*([123])", main: "USMLE Step $1" },
    { group: "MED", match: "pance|\\bpa\\b", main: "PANCE" },
    { group: "MED", match: "nbde|inbde", main: "INBDE" },
    { group: "ALLIED", match: "pance|\\bpa\\b", main: "PANCE" },
    { group: "ALLIED", match: "nbde|inbde", main: "INBDE" },
    { group: "MED", match: "nremt", main: "NREMT" }
  ],
  DORMANT_PROGRAM_ACTION: "zero",
  DORMANT_PROGRAM_WEIGHT: 0.25,   // placeholder, not yet calibrated: the backtest compares baseline lines, not OTC-only cohorts

  // Accounts with no Tableau rows (no baseline-year bookings) are left out of the forecast.
  // Set true to bring their OTC cohorts in, flagged "Not in Tableau".
  INCLUDE_NOT_IN_TABLEAU: true,
  // An account with no baseline-year bookings (a new account) still has signed cohorts in OTC. "zero" = they are lines at $0, Not Expected (value kept in Value If Booked),
  // owned by the Salesforce CSM, until the CSM types the amount in. "keep" = forecast them at the OTC value.
  NOT_IN_TABLEAU_ACTION: "zero",

  // Sales credit (Credit Type / Credit Basis: New Logo, Cross Sell, Renewal) under Kaplan's 12 / 18 month policy (see README). Off = left out of the output and does not split rows.
  TAG_CREDIT: true,

  // Allowed values for the Forecast Source column.
  //  Tableau    = line is tied to a Tableau baseline row (amount may be refined by OTC cohort data)
  //  OTC        = OTC cohort with NO Tableau baseline line (account is in Tableau, this cohort is not)
  //  Manual Add On = reserved for the manual add-on feature (not built yet)
  // ---- Link to the current prior-year (2026) forecast -------------------------------------------------------------
  // Paste the current Nov/Dec 2026 forecast into the tab below (same columns as the 2026 forecast file). Optional: if the tab is missing nothing changes.
  // "prior_year": a cohort for the forecast year that is already booked while "now" is still before the forecast year is credited to the year it was
  //   signed (it shows as Captured in the 2026 forecast): $0 here, baseline kept, reason "Booked in 2026". Switches itself off once the forecast year starts.
  // "keep": count it in the forecast year as Captured.
  EARLY_BOOKED_TREATMENT: "prior_year",
  // Open prior-year lines still dated Nov/Dec: share assumed to slip into CARRY_OPEN_SLIP_MONTH of the forecast year (0 = none; CSMs push lines explicitly
  // by setting the Forecast Month on the 2026 tab). Lines already moved into the forecast year are always carried in.
  // iHP product group groups checked against the "iHP Active Accounts" tab (paste the maintained iHP account list there). When the tab has rows, an iHP line
  // for an account that is not on it is ignored completely. No rows = no filtering.
  IHP_ACTIVE_GROUPS: ["IHUMAN"],
  // iHP accounts paid by students / bookstore (or hybrid): bookings follow the month after the purchases, so part of a value can land a month later. Nothing is split
  // ahead of time; matching iHP lines just carry an FYI note. The payment method comes from the "Payment Method" column of the iHP list tab (fragments, ignoring case).
  IHP_SPLIT_PAYMENT: ["student pay", "bookstore pay", "hybrid"],
  CARRY_OPEN_SLIP_RATE: 0,
  CARRY_OPEN_SLIP_MONTH: 1,

  SOURCES: { TABLEAU: "Tableau", OTC: "OTC", OTC2: "OTC 2", MANUAL: "Manual Add On", CARRY: "2026 Carry-In" },

  // Adjustments (extra / dropped students) are small. A line larger than this (positive or negative) is
  // treated as a real booking that is already part of the baseline total, so it is never DERIVED as a
  // positive adjustment. Large negative lines are still not forecast (a negative cannot recur) but are
  // flagged for review.
  ADJUSTMENT_MAX_ABS: 0,   // 0 = off (any negative is an adjustment; positives are found by OTC reconciliation or the small-line test)

  // Likely-adjustment test for POSITIVE Tableau lines that OTC could not reconcile: a line is flagged when it is
  // smaller than LIKELY_ADJ_FRACTION x the median of the same account + product's other bookings AND it falls in
  // a month that is not one of that product's normal booking months (months OTC cohorts start, or where
  // normal-sized Tableau bookings land). Needs at least LIKELY_ADJ_MIN_OTHERS other bookings to compare with.
  // A positive line bigger than this is never taken as a likely adjustment (extra students are small; iHuman lines can be very small, so this is kept low): it stays in the forecast as a normal booking with a "check it" note.
  // In the Dec 5 data the likely test caught lines up to $15,840; 0 = no limit.
  LIKELY_ADJ_MAX_AMOUNT: 2500,
  LIKELY_ADJ_FRACTION: 0.25,
  LIKELY_ADJ_MIN_OTHERS: 2,

  // Forecast Category for lines whose contract is pending (expired / not yet renewed / not in OTC).
  // Counts toward the forecast (weighted); not flagged for review. (In the 2026 sheet "Renewal Pending" was an Outreach Status.)
  PENDING_CATEGORY: "Pending Contract",

  // The hidden "Adjustments" tab is not a complete list of individual 2026 adjustments, so it is not read
  // by default. Set true to add its rows as baseline-only lines (never forecast).
  USE_ADJUSTMENTS_TAB: false,

  // OTC cohort amounts only replace a Tableau baseline when they are in the same ballpark. If the matched
  // cohorts' estimated total is below MATCH_AMOUNT_BAND[0] x or above MATCH_AMOUNT_BAND[1] x the baseline, the
  // baseline amount is kept and the difference is flagged (e.g. annual Med fees vs. per-student cohort overages,
  // or an OTC order with a $0 estimate). Booked OTC actuals are never second-guessed.
  MATCH_AMOUNT_BAND: [0.5, 2.0],

  // Forecast snapshots: every refresh appends one block of rows (every forecast line: rating, category, month, full and weighted $) to the SNAPSHOTS tab, so you
  // can see later what moved and why (a rating change, a CSM override, new data). The oldest blocks are deleted once there are more than SNAPSHOT_KEEP.
  SNAPSHOT_EACH_REFRESH: true,
  SNAPSHOT_KEEP: 60,               // blocks kept (newest). With SNAPSHOT_THIN_DAILY, only the LAST refresh of each earlier day is kept, so 60 blocks reach back about two months
  SNAPSHOT_THIN_DAILY: true,       // refresh daily (or more): keep every refresh of today, then only the last one of each earlier day
  ROSTER_OUTREACH_WINDOW_MONTHS: 3,     // list cohorts starting this month through this many months ahead (a start month that has passed is listed too, flagged)
  ROSTER_OUTREACH_MIN_DAYS: 14,         // do not list a client for a new request until this many days after the last one
  ROSTER_OUTREACH_HIGH_VALUE: 100000,   // forecast $ at stake at or above this is flagged "consider sending it yourself" (flag only; the CSM decides). 0 = off
  ROSTER_MAILBOXES: { "Nursing": ["NURSING COURSE", "IHUMAN"], "Med": ["MED COURSE", "ALLIED HEALTH COURSE"] }, // which shared inbox sends for a client: the one with most of its forecast $ in these product groups
  ROSTER_EMAIL_DAILY_CAP: 150,          // most roster emails the menu sends in one day (all inboxes together)
  ROSTER_OUTREACH_STAGE: "Outreach sent", // the Roster Stage set on a client's lines when its request is marked as sent ("In progress" then means the client is working on its roster)
  WHAT_CHANGED_MOVERS: 40,        // rows on the "biggest movers" list of the What Changed tab
  WHAT_CHANGED_DEFAULT: "Start of this week (Mon)",   // what the What Changed tab compares with until someone picks another option (B3 on that tab)
  WHAT_CHANGED_EDITS: 100,        // rows on the "edits made by people" list of the What Changed tab
  CHANGE_LOG_KEEP: 20000,         // rows kept on the Change Log tab (newest)

  // Gray / black accounts: ignore OTC roster-chasing cohorts (no cohort code). OTC may not know about
  // teach-outs or dropped accounts, so only rebookings of existing cohorts are used. Black accounts also do not
  // repeat their baseline by assumption; only OTC-backed rebookings are forecast.
  IGNORE_ROSTER_CHASING_GRAY_BLACK: true,

  // Dec 7: a Black-rated account is gone. Every line that has not booked yet is Not Expected ($0, reason Lost); booked orders and manual
  // add-ons stay. Gray is the teach-out rating: those accounts still finish their existing cohorts, so only rebookings of cohorts that
  // already exist in OTC are forecast. (The OTC-backed rebookings of Black accounts used to be forecast too.)
  BLACK_ACCOUNTS_GONE: true,

  // Dec 24: Gray = the account is leaving for another provider: it only continues the cohorts already enrolled and enrols no new students / cohorts.
  // So a Gray account is forecast only for orders already booked and rebookings of cohorts that exist in OTC (a cohort code). Every other line,
  // including a Pending Contract line (an unsigned renewal), is zeroed (Not Expected, "No Revenue This Term"); the baseline is unchanged.
  // GRAY_KEEP_PENDING: true keeps Pending Contract lines at the Gray pending weight instead.
  GRAY_ZERO_ROSTER_CHASING: true,
  GRAY_KEEP_PENDING: false,

  // At Risk + weighting. Lines with no OTC cohort behind them (baseline repeated by assumption) are the weakest
  // evidence: in the 2026 backtest the team zeroed about half of them. They are marked At Risk, and totals use a
  // WEIGHTED amount (Forecast Amount x weight by Forecast Category) so At Risk is not counted at full value.
  // Starting weights come from the backtest (team kept ~55-65% of these dollars); recalibrate after each backtest.
  // Flat-fee product groups. A line is an add-on (students over the allocation, a one-time fee) when it is smaller than this fraction of the SAME
  // client's largest line in that product group (a $2k line next to a $25k flat fee is 8%). The client's largest line is the flat fee itself.
  // In the 2026 backtest the team zeroed 82% of add-ons defined this way. An add-on is a one-time fee: it is set Not Expected with reason
  // "Non-Recurring" ($0; the value stays in Value If Booked) and does not go through the generic adjustment test.
  // Product groups shown as ONE line per account x month (all products and categories of the group combined; Forecast Detail keeps the products).
  // Separate from FLAT_FEE_GROUPS, which drives the flat-fee weights and add-on rules and does not include iHP.
  // Tags a reviewer can put on a baseline row (Baseline Review tab). action: "remove" = taken out of the baseline altogether (a data error: not counted in retention either);
  // "onetime" = stays in the baseline but is never forecast (Not Expected, Non-Recurring); "note" = just a note on the line.
  BASELINE_TAGS: [
    { name: "Data error - remove from baseline", action: "remove" },
    { name: "Duplicate - remove from baseline", action: "remove" },
    { name: "One-time fee - keep in baseline, do not forecast", action: "onetime" },
    { name: "Checked - correct", action: "note" }
  ],
  // Baseline Review "Looks like" suggestions: a booking of at least BASELINE_REVIEW_MIN that is LARGE_MULT times the median of the account's other bookings in the
  // group, or LARGE_MULT times its OTC estimate, is suggested as a possible data error / one-time fee. Identical repeated rows are suggested as duplicates.
  BASELINE_REVIEW_MIN: 5000,
  BASELINE_REVIEW_LARGE_MULT: 5,
  // Pending Contract lines (contract ended, or no contract in OTC yet) are weighted by the account's health rating, not by how long ago the contract ended: signing
  // can simply take longer. Keys are lower-case ratings; "default" is used when the rating is blank or unknown. null = use the segment rules below instead.
  // Flat-fee groups (Med / Allied) use the same rating weights when PENDING_RATING_INCLUDES_FLAT_FEE is true (decided in the Dec 7 weights review: a pending contract is a
  // pending contract whatever the product group). Their old own weights (ended 40%, no contract data 50%) then no longer apply to pending lines.
  // Dec 7 management review (working numbers, may change): Green 100%, Yellow 80%, Red 25%. Gray 45% was set from history (2026 revenue relative to Green: 0.45), not discussed in the meeting. Black is 0: a Black account is gone (see BLACK_ACCOUNTS_GONE).
  PENDING_WEIGHT_BY_RATING: { green: 1.00, yellow: 0.80, red: 0.25, gray: 0.45, grey: 0.45, black: 0, "default": 0.80 },
  PENDING_RATING_INCLUDES_FLAT_FEE: true,
  // Dec 7 weights review (history-based, applied after the rating weight): a pending line never counts above the cap for its product group, and a flat-fee (Med / Allied) pending
  // line whose contract ended PENDING_FLAT_FEE_AGED.months or more before the forecast month counts at that weight at most.
  // iHuman: accounts with ended contracts kept 36-49% of last year's bookings, and the group kept 71% overall in 2026. Aged flat fee: Med / Allied flat fees with the contract ended kept
  // 4-40% (the largest is a single $400K Med flat fee, 13+ months past end). null = off.
  PENDING_WEIGHT_CAP_BY_GROUP: { IHUMAN: 0.70 },
  PENDING_FLAT_FEE_AGED: { months: 13, weight: 0.40 },
  // Tags a reviewer can put on an OTC cohort row (OTC Review tab). "remove" = left out of the forecast, the matching and the booking history, but kept (with its tag) on the review tab;
  // "note" = just a note on the tab. OTC is being replaced by another billing system, so tagging keeps what was wrong with each row.
  OTC_TAGS: [
    { name: "Bad OTC data - exclude", action: "remove" },
    { name: "Duplicate order - exclude", action: "remove" },
    { name: "Test / placeholder order - exclude", action: "remove" },
    { name: "Not a real cohort - exclude", action: "remove" },
    { name: "Checked - correct", action: "note" }
  ],
  // Q4 overlap check (Dec 18): an order placed in Q4 of the prior year for a cohort that starts early in the forecast year is counted in the prior year's forecast / bookings (it was the Q4
  // baseline slot). OTC then shows the same cohort in the forecast year with no baseline to hold it, so it would be counted a second time and inflate Q1. Every OTC-only line (no baseline) in
  // the first LAST_MONTH months of the forecast year is looked up in the prior year's Q4 (FROM_MONTH..12): the original baseline ("2026 Beginning Forecast Reference" tab) and the Q4 forecast
  // ("2026 Forecast Reference" tab plus the carry tab), same account and product group. SAME_PCT / CLOSE_PCT say how close the dollars must be to read "Same dollars" / "Close dollars".
  Q4_OVERLAP: { ENABLED: true, FROM_MONTH: 10, LAST_MONTH: 3, SAME_PCT: 0.10, CLOSE_PCT: 0.35 },
  COMBINE_GROUPS: ["MED COURSE", "ALLIED HEALTH COURSE", "IHUMAN"],
  FLAT_FEE_GROUPS: ["MED COURSE", "ALLIED HEALTH COURSE"],
  FLAT_FEE_OVERAGE_FRACTION: 0.15,
  AT_RISK_BASELINE_ONLY: true,
  AT_RISK_CATEGORY: "At Risk",
  // Weights for baseline-only lines (no OTC cohort) by segment, first match wins. Set from the AS-OF 2026 backtest (what we would
  // have known at the start of the year), where the share of baseline dollars the team kept was: Med 25%, contract ended 28%,
  // Red 55%, covers-year 81%, iHuman 85%, no OTC contract data 90%. (An earlier backtest that could see 2026 actuals showed much
  // lower keep rates; that one was too pessimistic and under-forecast by 15%.)
  // Fields: group (product group), rating, ended (contract ended before the month), noContract (no OTC contract data), weight.
  AT_RISK_WEIGHT_RULES: [
    // Med and Allied Health are flat fees per contract term plus small add-on bookings when a school exceeds its allocated students. The flat fee
    // repeats only if the contract is alive; add-ons are variable and rarely repeat. Backtest (baseline-only Med/Allied lines): add-ons under
    // $1k kept 8%, $1-5k kept 23%; flat fees with the contract ended kept 4% (that backtest saw later renewals), with the contract covering the
    // term kept 38%. The weights below were set on 2026-11-23 (commit 74a380c) after the corrected as-of backtest: contract ended 40%, covers 30%.
    // NOTE: the "ended" and "no contract data" rules below now only apply when PENDING_RATING_INCLUDES_FLAT_FEE is false: a Med/Allied pending contract is weighted by
    // rating like every other pending contract (Dec 7). The "covers" rule (30%) is not pending and stays.
    { name: "Med/Allied flat fee, contract ended",     flatFee: true, ended: true,      weight: 0.40 },
    { name: "Med/Allied flat fee, contract covers",    flatFee: true, covers: true,     weight: 0.40 },   // was 30%; the backtest measured 38% for exactly this line type and Med / Allied retention history (about 64%) says the model was too low (Dec 7)
    { name: "Med/Allied flat fee, no contract data",   flatFee: true, noContract: true, weight: 0.50 },
    // CORRECTED AS-OF BACKTEST (orders created after 1 Jan 2026 removed, so a later renewal cannot hide an ended contract): lines whose contract had
    // ended before the forecast month were kept 77% (325 lines, $4.4M), not the 27% the leaky backtest showed. By how long ago it ended: 1-3 months 86%,
    // 4-6 months 72%, 7-12 months 62% (clients usually renew late, and a recent end is more likely a renewal in progress).
    { name: "Contract ended 1-3 months before", ended: true, endedMaxMonths: 3, weight: 0.85 },
    { name: "Contract ended 4-6 months before", ended: true, endedMaxMonths: 6, weight: 0.70 },
    { name: "Contract ended 7+ months before",  ended: true,                    weight: 0.60 },
    { name: "Red rating, no cohort",            rating: "red",       weight: 0.55 },
    { name: "iHuman, no cohort",                group: "IHUMAN",     weight: 0.70 },   // was 85% (Dec 7): iHuman kept 71% of 2025 bookings in 2026 (86% the year before) and dollars per account are falling
    { name: "No OTC contract data",             noContract: true,     weight: 0.90 },
    { name: "Contract covers year, no cohort",  covers: true,         weight: 0.80 }
  ],

  // How a Tableau baseline row's amount is set when OTC cohorts match it:
  //  "otc"      = OTC cohort amounts (students x price, trend-adjusted).
  //  "min"      = OTC cohort amounts, scaled DOWN when their total exceeds the Tableau baseline (never above Tableau). No trend.
  //  "baseline" = Tableau baseline total, split across the OTC cohorts by their share (OTC used for timing/split only). No trend.
  // As-of 2026 backtest, line-level error vs what the team ended with ($ across 551 kept lines): baseline 2.27M, min 2.35M,
  // OTC estimate 3.04M. Tableau baseline total was within 0.4% of the team's total. Booked OTC actuals are never scaled.
  AMOUNT_BASIS: "baseline",
  WEIGHTS: { "Captured": 1, "Expected": 1, "Pending Contract": 0.80, "At Risk": 0.55, "Not Expected": 0 },

  // SIMPLIFIED vocabulary (replaces the 2026 Outreach Status x Forecast Category grid; CSMs pick from these on the Overrides tab).
  // Early / On time / Late is no longer chosen by hand: the Timing column is calculated (forecast month vs the baseline month).
  CATEGORIES: ["Captured", "Expected", "At Risk", "Pending Contract", "Not Expected"],
  NOT_EXPECTED_REASONS: ["Lost", "No Revenue This Term", "Non-Recurring", "Adjustment", "Data Error", "Booked in 2026"],
  EARLY_BOOKED_REASON: "Booked in 2026",
  ROSTER_STAGES: ["Not started", "Outreach sent", "In progress", "Received - held", "Submitted", "Not needed"],

  // Additional predicted cohorts. If OTC expects more cohorts in a term than the same account + product actually booked last year
  // (e.g. 4 last year, 5 predicted), the extra cohort(s) add value on top of the Tableau baseline: each is valued at last year's average
  // cohort value (baseline / last year's cohort count), source "OTC", Forecast Category EXTRA_COHORT_CATEGORY (weighted like any At Risk
  // line until it books). Not applied to gray/black accounts.
  EXTRA_COHORTS: true,
  EXTRA_COHORT_CATEGORY: "At Risk",
  // Weight for an additional predicted cohort. As-of 2026 backtest: 257 baseline lines had extra cohorts predicted worth $2.83M (51% of their
  // baseline); the team's final ended 26% of that above where comparable no-extra lines landed (team/baseline 1.05 vs 0.92). So ~25%, not the
  // generic At Risk 55%. Cohorts with a $0 estimate (placeholder rosters) are not counted, and an extra is never valued above its own OTC estimate.
  EXTRA_COHORT_WEIGHT: 0.25,

  // Fewer cohorts than last year (Dec 7, agreed): if OTC has fewer upcoming cohorts for an account + product than that program booked last year (4 now vs 5 last year), the baseline is scaled
  // to that share (80%), whatever the account's rating, so the forecast does not repeat last year's full amount for classes the contract no longer has. Applies when AMOUNT_BASIS is
  // "baseline" or "min". Not for flat-fee groups (one fee, not per cohort). More cohorts than last year are the additional predicted cohorts above (extra cohort at last year's average value, 25%).
  SCALE_FOR_FEWER_COHORTS: true,

  // Cohort size for OTC cohorts that have no Tableau baseline line (the amount cannot come from a baseline):
  //  "actual"   = the same cohort's most recent ACTUAL (final) enrollment, else the account's actual-vs-estimate history x OTC estimate.
  //               OTC estimates are what the rep expected at signing; actual enrollment changes through the term (adds / drops).
  //  "estimate" = OTC estimated students as they are.
  ENROLLMENT_BASIS: "actual",

  // Backtest: pretend it is the start of the backtest year. OTC orders that were actually booked during that year are
  // treated as estimates (students x price, no final enrollment) and cohort codes first assigned during that year are
  // removed, so the engine cannot "see" what happened. Set false to run it on the raw Nov-2026 export.
  BT_AS_OF: true,
  // As-of also drops OTC orders that were CREATED after the backtest year began (order_created_date). A contract renewal signed during 2026 would
  // otherwise make a 2026 line look "covered" when, on 1 Jan 2026, its contract had ended and no renewal existed yet. That leak made "contract ended"
  // look worse than it was and pushed its weight too low.
  BT_AS_OF_DROP_CREATED_AFTER: true,

  // Dropdown lists for the Manual Add-Ons tab
  PRODUCT_GROUPS: ["NURSING COURSE", "MED COURSE", "IHUMAN", "ALLIED HEALTH COURSE"],
  BOOKING_TYPES: ["New Logo", "Renewal", "Cross Sell"],

  // Summary page: predicted retention under each model, next to actual retention history. Re-runs the engine a few times (a bit slower).
  // The "Forecast Detail" tab (one row per OTC cohort / baseline line, for tracing) is about 60% of the cells the Forecast tabs write (about 28 seconds) and nothing reads it.
  // false = skip it; an existing tab is cleared down to a one-line note so a stale copy is never mistaken for current numbers. Set true to write it again.
  // Adjustment lines (negative baseline rows, positive rows Tableau flags as adjustments, and extra-student adjustments derived from OTC) are $0 and need no decision, so they
  // are listed on the Adjustment Lines tab instead of the CSM tab (about a quarter of the rows, and the CSM tab write is the slowest tab). They still count in the baseline,
  // the Forecast tab, the bridge and retention. true = show them on the CSM tab as before. A line that already has a saved change always stays on the CSM tab.
  CSM_SHOW_ADJUSTMENTS: false,
  WRITE_DETAIL_TAB: false,
  RETENTION_MODELS: true,

  // Credit rule: first N months after a cohort's first booking = New, afterwards = Renewal
  NEW_CREDIT_MONTHS: 12,
  // Kaplan sales policy: the first 12 months of a product group get New Logo / Cross Sell credit; an account needs 18+ months since its last booking of that group to earn it again.
  CREDIT_LAPSE_MONTHS: 18,

  // Write match results back into the empty OTC columns of the Tableau tab
  WRITE_BACK_TO_TABLEAU: true,

  // Values in OTC order_status that mean "actually booked". The Nov-2026 export has: Complete 11,214; Roster 5,635; Invoicing 382;
  // AR Review 90; Controller 21; Booking 1. Everything except Roster carries an actual start date and final enrollment, so all
  // of them are booked orders moving through billing. (Any other non-Roster status with an actual start date also counts.)
  OTC_BOOKED_STATUSES: ["complete", "completed", "invoiced", "invoicing", "ar review", "controller", "booking", "booked"],

  // What makes an OTC cohort a "rebooking" (vs roster chasing = first time it will be booked):
  //  "code"   = a Cohort Code is present. The code only exists once the cohort has booked, so a period-2+ row with no code belongs to a
  //             cohort whose first period has not booked yet. Tested on the Nov-2026 export: 332 of the 337 such 2027 rows sit in a cohort
  //             (same account + cohort_name) whose period 1 exists and has not booked. This is the right definition.
  //  "period" = also treat Cohort Code Billing Period >= 2 as a rebooking (not recommended).
  // OTC 2: a second, raw OTC export (tab name starts with SHEETS.OTC2_PREFIX). Orders already in the main OTC tab are never added twice (matched on booking + product code + start month).
  // FROM_MONTH: ignore raw orders that start before this month (old history the main export does not need).
  OTC2: { ENABLED: true, FROM_MONTH: "2025-01" },
  REBOOKING_BASIS: "code",

  // Billing IDs that start with "A" + digits are BOS (new billing system) and never appear in OTC
  BOS_ID_REGEX: "^A\\d+$"
};

/* ======================= FY27Engine.gs ======================= */
/*******************************************************
 * FY27Engine.gs
 * Pure forecast logic: no SpreadsheetApp calls, so it can be unit-tested in Node
 * (see test/engine.test.js) and reused unchanged inside Apps Script.
 *
 * Input rows are plain objects keyed by TRIMMED header text.
 * Months are canonical "YYYY-MM" strings.
 *******************************************************/

/* ---------------- small helpers ---------------- */

function FY27_pad2_(n) { return (n < 10 ? "0" : "") + n; }

/** Any date-ish value -> "YYYY-MM" or "" */
/**
 * Month of a crosstab "Transaction Date Group" cell. The raw Tableau export writes it as text like "Jan-24"; Google Sheets turns pasted text like that into a DATE
 * (January 24th of the current year), which would put every month of 2024-2026 into the paste year. A date that is not the 1st of a month is therefore read back as "Mon-YY":
 * the day number is the year. Real month-start dates and normal text labels are read as before.
 */
function FY27_crosstabMonth_(v) {
  if (Object.prototype.toString.call(v) === "[object Date]" && !isNaN(v.getTime()) && v.getDate() >= 20) {
    return (2000 + v.getDate()) + "-" + FY27_pad2_(v.getMonth() + 1);
  }
  return FY27_monthKey_(v);
}

/**
 * Puts the "Mon-YY" text back into the crosstab's Transaction Date Group column where Sheets turned it into a date (see FY27_crosstabMonth_).
 * grid = the tab's values (header row first). Returns {changed: n, col: index} and edits the grid in place; only date cells that are not month starts are touched.
 */
function FY27_repairMonthColumn_(grid) {
  const out = { changed: 0, col: -1 };
  if (!grid || !grid.length) return out;
  const col = grid[0].indexOf("Transaction Date Group");
  out.col = col;
  if (col < 0) return out;
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  for (let r = 1; r < grid.length; r++) {
    const v = grid[r][col];
    if (Object.prototype.toString.call(v) === "[object Date]" && !isNaN(v.getTime()) && v.getDate() >= 20) {
      grid[r][col] = names[v.getMonth()] + "-" + FY27_pad2_(v.getDate() % 100);
      out.changed++;
    }
  }
  return out;
}

function FY27_monthKey_(v) {
  if (v === null || v === undefined || v === "") return "";
  if (Object.prototype.toString.call(v) === "[object Date]") {
    if (isNaN(v.getTime())) return "";
    return v.getFullYear() + "-" + FY27_pad2_(v.getMonth() + 1);
  }
  const s = String(v).trim();
  if (!s) return "";
  let m = s.match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?/);
  if (m) return m[1] + "-" + FY27_pad2_(parseInt(m[2], 10));
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return m[3] + "-" + FY27_pad2_(parseInt(m[1], 10));
  m = s.match(/^([A-Za-z]{3})-(\d{2})$/);                    // "Dec-26"
  if (m) {
    const mj = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(m[1].toLowerCase());
    if (mj >= 0) return (2000 + parseInt(m[2], 10)) + "-" + FY27_pad2_(mj + 1);
  }
  m = s.match(/^([A-Za-z]{3})[A-Za-z]*\.?[ -]+(\d{4})$/);   // "June 2026", "Jun 2026"
  if (m) {
    const mi = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(m[1].toLowerCase());
    if (mi >= 0) return m[2] + "-" + FY27_pad2_(mi + 1);
  }
  return "";
}
/** A month typed or picked on a manual tab: any form FY27_monthKey_ reads, or a bare month name ("January", "Jan") taken as that month of the forecast year. */
function FY27_monthInYear_(v, year) {
  const k = FY27_monthKey_(v);
  if (k) return k;
  const m = String(v === null || v === undefined ? "" : v).trim().match(/^([A-Za-z]{3})[A-Za-z]*\.?$/);
  if (!m) return "";
  const i = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(m[1].toLowerCase());
  return i < 0 ? "" : year + "-" + FY27_pad2_(i + 1);
}
function FY27_monthIdx_(key) {
  if (!key) return NaN;
  const p = key.split("-");
  return parseInt(p[0], 10) * 12 + parseInt(p[1], 10) - 1;
}
function FY27_addMonths_(key, n) {
  if (!key) return "";
  const idx = FY27_monthIdx_(key) + n;
  return Math.floor(idx / 12) + "-" + FY27_pad2_((idx % 12) + 1);
}
function FY27_monthDiff_(a, b) { return FY27_monthIdx_(a) - FY27_monthIdx_(b); }
function FY27_yearOf_(key) { return key ? parseInt(key.slice(0, 4), 10) : NaN; }
function FY27_quarterOf_(key) {
  if (!key) return "";
  return "Q" + (Math.floor((parseInt(key.slice(5, 7), 10) - 1) / 3) + 1) + " " + key.slice(0, 4);
}

function FY27_num_(v) {
  if (typeof v === "number") return isNaN(v) ? 0 : v;
  if (v === null || v === undefined || v === "") return 0;
  let s = String(v).trim();
  const neg = /^\(.*\)$/.test(s);
  s = s.replace(/[^\d.-]/g, "");
  const n = Number(s);
  if (isNaN(n)) return 0;
  return neg ? -Math.abs(n) : n;
}
var FY27_MONTH_NAMES_ = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function FY27_str_(v) {
  if (v === null || v === undefined) return "";
  // Sheets auto-converts text like "May 2028" into a Date; show it the way OTC does
  if (Object.prototype.toString.call(v) === "[object Date]") {
    return isNaN(v.getTime()) ? "" : FY27_MONTH_NAMES_[v.getMonth()] + " " + v.getFullYear();
  }
  return String(v).trim();
}
/** "New Logo" / "New" -> true. (A bare /new/ test also matches "Re-new-al", which is wrong.) */
function FY27_isNewType_(v) { return /^\s*new/i.test(FY27_str_(v)); }
function FY27_uniqJoin_(arr, sep) {
  const seen = {}, out = [];
  arr.forEach(function (x) { const t = FY27_str_(x); if (t && !seen[t]) { seen[t] = true; out.push(t); } });
  return out.join(sep || "; ");
}
function FY27_bool_(v) {
  if (v === true) return true;
  const s = FY27_str_(v).toLowerCase();
  return s === "true" || s === "yes" || s === "y" || s === "1";
}
/** Salesforce IDs: compare on the 15-char form */
function FY27_id15_(v) { return FY27_str_(v).slice(0, 15); }
function FY27_round2_(n) { return Math.round(n * 100) / 100; }

/** First non-empty value among candidate header names (case/space-insensitive). */
function FY27_pick_(row, names) {
  for (let i = 0; i < names.length; i++) {
    const v = row[names[i]];
    if (v !== undefined && v !== null && String(v).trim() !== "") return v;
  }
  return "";
}

/**
 * Turn a 2-D grid into row objects.
 * - Headers are trimmed. Duplicate header names keep the first as-is and get "__2", "__3" ... after
 *   (this is the bug that produced the $0 forecast column in the 2026 build).
 * - If the row right under the headers looks like raw/system names (OTC export), it is skipped.
 */
function FY27_gridToRows_(grid, opts) {
  opts = opts || {};
  if (!grid || !grid.length) return { headers: [], rows: [] };
  const headers = [];
  const seen = {};
  grid[0].forEach(function (h) {
    let name = FY27_str_(h);
    if (!name) name = "__blank" + headers.length;
    if (seen[name]) { seen[name]++; name = name + "__" + seen[name]; } else { seen[name] = 1; }
    headers.push(name);
  });
  let start = 1;
  if (opts.skipRawHeaderRow && grid.length > 1) {
    const second = FY27_str_(grid[1][0]);
    if (second === opts.skipRawHeaderRow) start = 2;
  }
  const rows = [];
  for (let r = start; r < grid.length; r++) {
    const line = grid[r];
    let any = false;
    const o = {};
    for (let c = 0; c < headers.length; c++) {
      const v = line[c] === undefined ? "" : line[c];
      if (v !== "" && v !== null) any = true;
      o[headers[c]] = v;
    }
    if (any) { o.__row = r + 1; rows.push(o); }
  }
  return { headers: headers, rows: rows };
}

/* ---------------- product family ---------------- */

/** Coarse family used to match Tableau product names to OTC product names. */
function FY27_family_(group, name) {
  const g = FY27_str_(group).toUpperCase();
  const n = FY27_str_(name).toUpperCase();
  if (g.indexOf("NURS") >= 0) {
    if (/\bPN\b/.test(n) || /PRACTICAL/.test(n)) return "PN";
    if (/\bRN\b/.test(n) || /NCLEX-?RN/.test(n)) return "RN";
    return "Other";
  }
  if (g.indexOf("MED") >= 0) {
    if (/STEP\s*1/.test(n)) return "Step1";
    if (/STEP\s*2/.test(n)) return "Step2";
    if (/STEP\s*3/.test(n)) return "Step3";
    return "Other";
  }
  if (g.indexOf("IHUMAN") >= 0) return "iHuman";
  return "Other";
}
/** OTC product names are often just "Curriculum Plus"; the program ("NCLEX RN") and cohort name say RN vs PN. */
function FY27_otcFamily_(group, productName, program, cohortName) {
  // the structured `program` field ("NCLEX RN" / "NCLEX PN" / "USMLE Step 1" ...) is stable; product names are not (9,080 of 13,070
  // nursing rows have names with no RN/PN in them). Program first, then the name, then the cohort name.
  let f = FY27_family_(group, program);
  if (f === "Other") f = FY27_family_(group, productName);
  if (f === "Other") f = FY27_family_(group, cohortName);
  return f;
}
/**
 * One display name for the same product: "Curriculum Plus" (OTC and some Tableau rows) and "NCLEX RN - Curriculum Plus" are the same product, so they should read the same.
 * cfg.PRODUCT_RENAMES = [{ from: [names], family: "RN", to: "..." }]; the family is needed because a bare name can be RN or PN. Only the name shown changes:
 * matching still uses account + group + family, and line keys do not contain the name.
 */
function FY27_canonProduct_(cfg, group, name, family) {
  const n = FY27_str_(name);
  if (!n || !family || family === "Other") return n;
  const rules = (cfg && cfg.PRODUCT_RENAMES) || [];
  const lc = n.toLowerCase();
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (r.family && r.family !== family) continue;
    if (r.group && FY27_str_(group).toUpperCase().indexOf(String(r.group).toUpperCase()) < 0) continue;
    if ((r.from || []).some(function (f) { return String(f).toLowerCase() === lc; })) return r.to;
  }
  return n;
}
function FY27_familiesCompatible_(a, b) {
  return a === b || a === "Other" || b === "Other";
}

/** True when `text` contains any of the (case-insensitive) fragments. */
function FY27_matchesAny_(text, fragments) {
  const t = FY27_str_(text).toLowerCase();
  return (fragments || []).some(function (f) { return f && t.indexOf(String(f).toLowerCase()) >= 0; });
}

/** Credit label from a Tableau booking type: New Logo / Cross Sell / Renewal. */
function FY27_creditLabel_(t) {
  const s = FY27_str_(t);
  if (/^\s*new/i.test(s)) return "New Logo";
  if (/cross/i.test(s)) return "Cross Sell";
  return s ? "Renewal" : "";
}

/**
 * Booking events per account x product group (and per account) for the sales-credit policy: from the raw Tableau crosstab (account (billing ID), product group,
 * booking type, month, sales; negatives are adjustments) and the baseline rows. Accounts are keyed by Full ID when the billing ID is known, else "B:<billing id>".
 */
function FY27_buildCreditEvents_(historyRows, baseRows, billToFull, otcRows, cfg) {
  const sums = {};
  (historyRows || []).forEach(function (r) {
    const l1 = FY27_str_(r["Crosstab Level 1"] || r["Crosstab Level 1 "]);
    const m = l1.match(/\(([A-Za-z0-9]{10,18})\)\s*$/);
    const mo = FY27_crosstabMonth_(r["Transaction Date Group"]);
    if (!m || !mo) return;
    const bill = FY27_id15_(m[1]);
    const acct = billToFull[bill] || "B:" + bill;
    const group = FY27_str_(r["Crosstab Level 2"]).toUpperCase();
    const type = FY27_creditLabel_(r["Crosstab Level 4"]) || "Renewal";
    const k = acct + "|" + group + "|" + mo + "|" + type;
    sums[k] = (sums[k] || 0) + FY27_num_(r["Metric value Sales"]);
  });
  const byAG = {}, byAcct = {}, seen = {};
  const add = function (acct, group, mo, type) {
    const dk = acct + "|" + group + "|" + mo;
    const a = byAG[acct + "|" + group] || (byAG[acct + "|" + group] = []);
    const b = byAcct[acct] || (byAcct[acct] = []);
    const ev = { m: mo, type: type };
    if (!seen[dk]) { seen[dk] = true; a.push(ev); b.push(ev); }
    else if (type !== "Renewal") { a.forEach(function (x) { if (x.m === mo) x.type = type; }); }       // a credit-giving label wins when two rows share a month
  };
  Object.keys(sums).forEach(function (k) {
    if (sums[k] <= 0) return;
    const p = k.split("|");
    add(p[0], p[1], p[2], p[3]);
  });
  (baseRows || []).forEach(function (b) {
    if (!(b.baseAmt > 0) || b.isAdj || !b.baseMonth) return;
    const acct = b.fullId || "B:" + FY27_id15_(b.billingId), grp = FY27_str_(b.group).toUpperCase();
    add(acct, grp, b.baseMonth, FY27_creditLabel_(b.priorType) || "Renewal");
    // the renewal this baseline row forecasts keeps the client active in between (it is the client's expected next booking)
    if (b.fcMonth) add(acct, grp, b.fcMonth, "Renewal");
  });
  const byM = function (x, y) { return x.m < y.m ? -1 : x.m > y.m ? 1 : 0; };
  Object.keys(byAG).forEach(function (k) { byAG[k].sort(byM); });
  Object.keys(byAcct).forEach(function (k) { byAcct[k].sort(byM); });
  const ev = { byAG: byAG, byAcct: byAcct };
  // booked OTC orders are bookings too (a new account's first orders may not be in Tableau yet). They carry no credit label, so each gets the credit the policy would give it.
  const otcEv = (otcRows || []).filter(function (o) { return o.booked && o.actStart && o.fullId; })
    .sort(function (x, y) { return x.actStart < y.actStart ? -1 : x.actStart > y.actStart ? 1 : 0; });
  otcEv.forEach(function (o) {
    const group = FY27_str_(o.group).toUpperCase();
    const k = o.fullId + "|" + group;
    if ((byAG[k] || []).some(function (x) { return x.m === o.actStart; })) return;
    const c = FY27_creditFor_(ev, o.fullId, group, o.actStart, cfg || {});
    const e1 = { m: o.actStart, type: c.credit };
    (byAG[k] = byAG[k] || []).push(e1); (byAcct[o.fullId] = byAcct[o.fullId] || []).push(e1);
    byAG[k].sort(byM); byAcct[o.fullId].sort(byM);
  });
  return ev;
}

/**
 * Sales credit for a line with no baseline row (Kaplan's 12 / 18 month policy):
 *  - 18+ months since the account last booked this product group (or never): New Logo credit if the account has booked nothing at all in the last 18 months, else Cross Sell;
 *  - otherwise, within 12 months of the first booking of this group's current run, the credit the first booking got (New Logo / Cross Sell);
 *  - otherwise Renewal (an existing client adding to a product it already has).
 */
function FY27_creditFor_(ev, acct, group, month, cfg) {
  const lapse = cfg.CREDIT_LAPSE_MONTHS || 18, window = cfg.NEW_CREDIT_MONTHS || 12;
  const g = ((ev && ev.byAG[acct + "|" + FY27_str_(group).toUpperCase()]) || []).filter(function (e) { return e.m < month; });
  const any = ((ev && ev.byAcct[acct]) || []).filter(function (e) { return e.m < month; });
  const last = g.length ? g[g.length - 1] : null;
  if (!last || FY27_monthDiff_(month, last.m) >= lapse) {
    const recent = any.some(function (e) { return FY27_monthDiff_(month, e.m) < lapse; });
    return recent
      ? { credit: "Cross Sell", basis: last ? "No " + group + " booking for " + lapse + "+ months (last " + last.m + "); client has other bookings" : "First booking of this product group; client has other recent bookings" }
      : { credit: "New Logo", basis: last ? "No booking for " + lapse + "+ months (last " + last.m + "): returning client" : "No earlier bookings in the data" };
  }
  let i = g.length - 1;
  while (i > 0 && FY27_monthDiff_(g[i].m, g[i - 1].m) < lapse) i--;
  const first = g[i];
  if (first.type !== "Renewal" && FY27_monthDiff_(month, first.m) < window) {
    return { credit: first.type, basis: "Within " + window + " months of first booking (" + first.m + ", " + first.type + ")" };
  }
  return { credit: "Renewal", basis: "Existing " + group + " client (first booked " + first.m + ")" };
}

/**
 * The bridge from the baseline to the forecast, as flat items (one row per amount) so any month / quarter / product group / CSM can be summed and drilled into.
 * For the month M: Baseline + Lost logos + Booked early + Not expected this term + Moved out + Moved in + Variance + New sales + Expansion + Manual adds + Carried in
 * + Risk weighting = Weighted forecast. Baseline and the steps that remove it sit in the baseline's own month; everything that adds to the forecast sits in the forecast month.
 * `tied` is "Yes" when the amount belongs to a baseline row (so gross retention can be taken as the tied total over the baseline).
 */
const FY27_BRIDGE_STEPS = ["Baseline", "Lost logos", "Booked early (prior year)", "Not expected this term", "Not on active iHP list", "Moved out (timing)", "Moved in (timing)",
  "Price / volume variance", "New sales", "Expansion (existing clients)", "Manual adds", "Carried in from prior year", "Risk weighting"];

function FY27_bridgeItems_(lines, ihpItems, cfg, rollups) {
  const items = [];
  const base = function (L, month, step, amount, tied) {
    if (!amount || Math.abs(amount) < 0.005) return;
    if (!month) return;
    const pn = FY27_str_(L.productName).split("; ")[0];             // a combined line names every product; the pieces below carry their own, a changed line falls back to the first
    items.push({ month: month, step: step, amount: FY27_round2_(amount), tied: tied ? "Yes" : "No", group: L.productGroup, product: pn, main: FY27_mainProduct_(cfg, L.productGroup, pn, rollups), csm: L.csm || "(none)", account: L.accountName,
      fullId: L.fullId, credit: L.credit || "", category: L.expectation, rating: L.rating, reason: L.reason, key: L.key, source: L.forecastSource });
  };
  // one underlying piece: baseline P in its slot month, forecast F (weighted W) in month fm
  const piece = function (L, fm, slot, P, F, W, category, reason, credit, isManual, source, tiedPiece, prod) {
    const meta = { productGroup: L.productGroup, productName: prod, csm: L.csm, accountName: L.accountName, fullId: L.fullId, credit: credit, expectation: category, rating: L.rating, reason: reason, key: L.key, forecastSource: source };
    if (P) base(meta, slot, "Baseline", P, true);
    if (tiedPiece) {
      if (category === "Not Expected" && F === 0) {
        if (P) base(meta, slot, reason === "Lost" ? "Lost logos" : (reason === cfg.EARLY_BOOKED_REASON ? "Booked early (prior year)" : "Not expected this term"), -P, true);
      } else if (P) {
        if (slot !== fm) { base(meta, slot, "Moved out (timing)", -P, true); base(meta, fm, "Moved in (timing)", F, true); }
        else base(meta, fm, "Price / volume variance", F - P, true);
      } else base(meta, fm, "Price / volume variance", F, true);      // an extra cohort of a program that has a baseline row
    } else if (F) {
      const step = isManual ? "Manual adds" : source === cfg.SOURCES.CARRY ? "Carried in from prior year" : (credit === "New Logo" || credit === "Cross Sell") ? "New sales" : "Expansion (existing clients)";
      base(meta, fm, step, F, false);
    }
    base(meta, fm, "Risk weighting", W - F, tiedPiece);
  };
  (lines || []).forEach(function (L) {
    const fm = L.forecastMonth;
    const c = L.calc;
    // a CSM change of month / amount / category / reason is reflected at the line level; otherwise the underlying pieces are used
    const unchanged = L.bridgeParts && L.bridgeParts.length && c && c.month === fm && c.amount === L.forecastAmount && c.category === L.expectation &&
      (L.expectation !== "Not Expected" || c.reason === L.reason);
    if (unchanged) {
      L.bridgeParts.forEach(function (p) {
        const tiedPiece = p.base !== 0 || (p.baseRow !== "" && p.segment !== "Additional predicted cohort" && !p.isManual && p.source !== cfg.SOURCES.CARRY);
        piece(L, fm, p.slot, p.base, p.F, p.W, p.category, p.reason, p.credit, p.isManual, p.source, tiedPiece, p.product);
      });
      return;
    }
    const parts = L.baselineParts && L.baselineParts.length ? L.baselineParts : [];
    const P = parts.reduce(function (t, p) { return t + p.amount; }, 0);
    const F = L.forecastAmount, W = L.weightedAmount;
    const tied = parts.length > 0;
    parts.forEach(function (p) { base(L, p.slot, "Baseline", p.amount, true); });
    let Pout = 0;
    if (tied) {
      if (L.expectation === "Not Expected" && F === 0) {
        const step = L.reason === "Lost" ? "Lost logos" : (L.reason === cfg.EARLY_BOOKED_REASON ? "Booked early (prior year)" : "Not expected this term");
        parts.forEach(function (p) { base(L, p.slot, step, -p.amount, true); });
      } else {
        parts.forEach(function (p) { if (p.slot !== fm) { Pout += p.amount; base(L, p.slot, "Moved out (timing)", -p.amount, true); } });
        const Pret = P - Pout;
        const Fin = P ? F * (Pout / P) : 0;
        base(L, fm, "Moved in (timing)", Fin, true);
        base(L, fm, "Price / volume variance", (F - Fin) - Pret, true);
      }
    } else if (F) {
      const step = L.isManual ? "Manual adds" : L.forecastSource === cfg.SOURCES.CARRY ? "Carried in from prior year"
        : (L.credit === "New Logo" || L.credit === "Cross Sell") ? "New sales" : "Expansion (existing clients)";
      base(L, fm, step, F, false);
    }
    base(L, fm, "Risk weighting", W - F, tied);
  });
  (ihpItems || []).forEach(function (it) {
    const L = { productGroup: it.group, csm: it.csm, accountName: it.account, fullId: it.fullId, credit: "", expectation: "Not Expected", rating: it.rating, reason: "", key: "", forecastSource: "Tableau" };
    base(L, it.slot, "Baseline", it.amount, true);
    base(L, it.slot, "Not on active iHP list", -it.amount, true);
  });
  // an account is a lost LOGO (not just a lost product line) when it has a lost step and nothing left to forecast across all its lines in the year
  const acctForecast = {}, lostAccts = {};
  (lines || []).forEach(function (L) { const k = L.accountName || L.fullId; acctForecast[k] = (acctForecast[k] || 0) + (Number(L.forecastAmount) || 0); });
  items.forEach(function (x) { if (x.step === "Lost logos") lostAccts[x.account || x.fullId] = true; });
  items.forEach(function (x) {
    x.quarter = FY27_quarterOf_(x.month);
    const k = x.account || x.fullId;
    x.acctLost = lostAccts[k] && (acctForecast[k] || 0) < 0.005 ? "Yes" : "No";
  });
  return items;
}


/* ---------------- product roll-up: the main product an individual product sits under ---------------- */

/** The Product Rollup tab's typed overrides as a lookup: rows [{ "Product Group", "Product (as in the data)", "Your roll-up (type to override)" }] -> { "group|product" (lower case): main }. */
function FY27_rollupMap_(rows) {
  const m = {};
  (rows || []).forEach(function (r) {
    const to = FY27_str_(r["Your roll-up (type to override)"]);
    if (to !== "") m[FY27_str_(r["Product Group"]).toLowerCase() + "|" + FY27_str_(r["Product (as in the data)"]).toLowerCase()] = to;
  });
  return m;
}

/** "NCLEX PN Deluxe 4 Month" -> "NCLEX PN Deluxe"; "Nursing Initial Billing (12 Month)" -> "Nursing Initial Billing"; "Step 1 Qbank - 6 month" -> "Step 1 Qbank". A name that is only a length stays as it is. */
function FY27_stripLength_(name) {
  const n = FY27_str_(name);
  const t = n.replace(/\s*[-–,]?\s*\(?\s*\d+\s*(?:months?|mos?\.?|weeks?|wks?|years?|yrs?)\s*\)?(?:\s+SP)?\s*$/i, "").replace(/\s*[-–]\s*$/, "").trim();
  return t || n;
}

/** The main product of one individual product: the tab override, else the first config rule that matches (by product group and name), else the name without its length. "" name -> "(no product)". */
function FY27_mainProduct_(cfg, group, name, overrides) {
  const n = FY27_str_(name);
  if (!n) return "(no product)";
  const g = FY27_str_(group).toUpperCase();
  const ov = overrides && overrides[g.toLowerCase() + "|" + n.toLowerCase()];
  if (ov) return ov;
  const ov2 = overrides && overrides[FY27_str_(group).toLowerCase() + "|" + n.toLowerCase()];
  if (ov2) return ov2;
  const rules = (cfg && cfg.PRODUCT_ROLLUP) || [];
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (r.group && g.indexOf(String(r.group).toUpperCase()) < 0) continue;
    const m = new RegExp(r.match, "i").exec(n);
    if (m) return String(r.main).replace(/\$(\d)/g, function (a, k) { return m[+k] || ""; });
  }
  return FY27_stripLength_(n);
}

/**
 * The product table: for each product group, its main products (biggest first) with the individual products under each (biggest first), from the Bridge Data items,
 * plus every (group, product, automatic main) seen for the Product Rollup tab. Size = the item amounts added up (baseline + every step = weighted forecast).
 */
function FY27_productRollup_(items, cfg) {
  const byG = {}, seen = {};
  (items || []).forEach(function (x) {
    const g = FY27_str_(x.group), p = FY27_str_(x.product), main = x.main || FY27_mainProduct_(cfg, g, p, null);
    const G = byG[g] || (byG[g] = {});
    const M = G[main] || (G[main] = { main: main, size: 0, kids: {} });
    const k = p || "(no product)";
    M.size += Number(x.amount) || 0;
    M.kids[k] = (M.kids[k] || 0) + (Number(x.amount) || 0);
    if (p) seen[g + "|" + p] = { group: g, product: p, auto: FY27_mainProduct_(cfg, g, p, null) };
  });
  const groups = {};
  Object.keys(byG).forEach(function (g) {
    groups[g] = Object.keys(byG[g]).map(function (m) { return byG[g][m]; }).sort(function (a, b) { return (b.size - a.size) || (a.main < b.main ? -1 : a.main > b.main ? 1 : 0); }).map(function (M) {
      return { main: M.main, size: FY27_round2_(M.size), children: Object.keys(M.kids).sort(function (a, b) { return (M.kids[b] - M.kids[a]) || (a < b ? -1 : a > b ? 1 : 0); }).map(function (k) { return { product: k, size: FY27_round2_(M.kids[k]) }; }) };
    });
  });
  const names = Object.keys(seen).map(function (k) { return seen[k]; }).sort(function (a, b) { return (a.group < b.group ? -1 : a.group > b.group ? 1 : 0) || (a.product < b.product ? -1 : a.product > b.product ? 1 : 0); });
  return { groups: groups, names: names };
}

/**
 * Who is on each product, from the Bridge Data items: one row per month, account and individual product, as { month, kind, account, main, group, csm, product }.
 * kind "Baseline" = it had a baseline there (last year's booking); kind "Forecast" = the full forecast there is above zero (every step but risk weighting, which adds up to the full value).
 */
function FY27_productClients_(items) {
  const acc = {};
  (items || []).forEach(function (x) {
    const k = [x.month, x.account, x.group, x.product].join("|");
    const a = acc[k] || (acc[k] = { month: x.month, account: x.account, group: x.group, main: x.main, csm: x.csm, product: x.product, base: 0, full: 0 });
    if (x.step === "Baseline") a.base += Number(x.amount) || 0;
    if (x.step !== "Risk weighting") a.full += Number(x.amount) || 0;
  });
  const out = [];
  Object.keys(acc).forEach(function (k) {
    const a = acc[k];
    if (a.base > 0.005) out.push({ month: a.month, kind: "Baseline", account: a.account, main: a.main, group: a.group, csm: a.csm, product: a.product });
    if (a.full > 0.005) out.push({ month: a.month, kind: "Forecast", account: a.account, main: a.main, group: a.group, csm: a.csm, product: a.product });
  });
  return out;
}

/** Actual bookings by month and product group from the raw Tableau crosstab (for the trend charts). */
function FY27_historyByMonth_(rawRows) {
  const sums = {};
  (rawRows || []).forEach(function (r) {
    const mo = FY27_crosstabMonth_(r["Transaction Date Group"]);
    if (!mo) return;
    const g = FY27_str_(r["Crosstab Level 2"]).toUpperCase();
    const k = mo + "|" + g;
    sums[k] = (sums[k] || 0) + FY27_num_(r["Metric value Sales"]);
  });
  return Object.keys(sums).sort().map(function (k) { const p = k.split("|"); return { month: p[0], group: p[1], amount: FY27_round2_(sums[k]) }; });
}

/** Account-name key used to match the iHP list to the data: lower case, "&" = "and", punctuation and extra spaces ignored. */
function FY27_nameKey_(s) {
  return FY27_str_(s).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}

/** The Salesforce account ID inside a record link (".../Account/0014u000025PBFfAAO/view", "...?id=001...") or "". */
function FY27_idFromUrl_(url) {
  const m = FY27_str_(url).match(/(001[A-Za-z0-9]{12}(?:[A-Za-z0-9]{3})?)(?![A-Za-z0-9])/);
  return m ? m[1] : "";
}

/* ---------------- prior-year loss check ---------------- */

/**
 * Callout list, never a change to the forecast: every account on the user's prior-year lost-accounts list (any sheet with Account Name, Baseline Amount, Latest Comment,
 * Outreach Status, Q3 First Loss, optional Current CSM) set against the forecast lines. Matched on the account name (spelling, case and punctuation ignored).
 *   "Still forecasting - check"  the forecast still carries a Forecast Amount for the account (the one to look at; sorted by weighted $)
 *   "Zeroed in forecast"         the forecast agrees (Forecast Amount is 0 on every line)
 *   "Not in FY27 baseline"       no 2026 bookings, so nothing to lose
 * notes: { nameKey: "text" } review notes the user typed earlier; an account with a note moves from "check" to "Reviewed".
 */
function FY27_priorLossCheck_(lossRows, lines, notes) {
  notes = notes || {};
  const loss = {}, order = [];
  (lossRows || []).forEach(function (r) {
    const name = FY27_str_(FY27_pick_(r, ["Account Name", "Account"]));
    const key = FY27_nameKey_(name);
    if (!key) return;
    if (!loss[key]) { loss[key] = { key: key, name: name, lines: 0, baseline: 0, comment: "", outreach: [], q3: false, csm: "" }; order.push(key); }
    const L = loss[key];
    L.lines++;
    L.baseline += FY27_num_(FY27_pick_(r, ["Baseline Amount", "Baseline"]));
    const c = FY27_str_(FY27_pick_(r, ["Latest Comment", "Comment"]));
    if (c && c.length > L.comment.length) L.comment = c;           // the fullest note is the most useful one
    const o = FY27_str_(FY27_pick_(r, ["Outreach Status"]));
    if (o && L.outreach.indexOf(o) < 0) L.outreach.push(o);
    if (FY27_str_(FY27_pick_(r, ["Q3 First Loss"]))) L.q3 = true;
    if (!L.csm) L.csm = FY27_str_(FY27_pick_(r, ["Current CSM", "Q3 CSM"]));
  });
  const fc = {};
  (lines || []).forEach(function (l) {
    const key = FY27_nameKey_(l.accountName);
    if (!key) return;
    const a = fc[key] || (fc[key] = { baseline: 0, forecast: 0, weighted: 0, lines: 0, ratings: [], csm: "" });
    a.baseline += l.baselineAmount || 0; a.forecast += l.forecastAmount || 0; a.weighted += l.weightedAmount || 0; a.lines++;
    const rt = FY27_str_(l.rating); if (rt && a.ratings.indexOf(rt) < 0) a.ratings.push(rt);
    if (!a.csm) a.csm = FY27_str_(l.csm);
  });
  const rank = { "Still forecasting - check": 0, "Reviewed": 1, "Zeroed in forecast": 2, "Not in FY27 baseline": 3 };
  const rows = order.map(function (key) {
    const L = loss[key], f = fc[key];
    const note = FY27_str_(notes[key]);
    let status;
    if (!f) status = "Not in FY27 baseline";
    else if (Math.abs(f.forecast) < 0.5) status = "Zeroed in forecast";
    else status = note ? "Reviewed" : "Still forecasting - check";
    return {
      key: key, status: status, account: L.name, lossLines: L.lines, lossBaseline: L.baseline, outreach: L.outreach.join("; "), q3: L.q3, comment: L.comment,
      fyBaseline: f ? f.baseline : 0, fyForecast: f ? f.forecast : 0, fyWeighted: f ? f.weighted : 0, fyLines: f ? f.lines : 0,
      rating: f ? f.ratings.join(", ") : "", csm: f ? f.csm || L.csm : L.csm, note: note
    };
  });
  rows.sort(function (a, b) { return (rank[a.status] - rank[b.status]) || (b.fyWeighted - a.fyWeighted) || (b.lossBaseline - a.lossBaseline); });
  const sum = function (st, k) { return rows.filter(function (r) { return r.status === st; }).reduce(function (t, r) { return t + r[k]; }, 0); };
  const cnt = function (st) { return rows.filter(function (r) { return r.status === st; }).length; };
  return {
    rows: rows,
    totals: {
      accounts: rows.length, lossBaseline: rows.reduce(function (t, r) { return t + r.lossBaseline; }, 0),
      check: cnt("Still forecasting - check"), checkWeighted: sum("Still forecasting - check", "fyWeighted"), checkForecast: sum("Still forecasting - check", "fyForecast"),
      reviewed: cnt("Reviewed"), reviewedWeighted: sum("Reviewed", "fyWeighted"),
      zeroed: cnt("Zeroed in forecast"), zeroedBaseline: sum("Zeroed in forecast", "fyBaseline"), notIn: cnt("Not in FY27 baseline")
    }
  };
}

/* ---------------- baseline from the booking crosstab ---------------- */

/**
 * The Tableau Bookings Data tab is the prior year's bookings, one row per account x product group x product x month, and it equals the booking crosstab summed that way
 * (only positive sums are baseline rows; Prior Booking Type = the largest booking type in the sum; Next Booking Type = Renewal; Forecast Month = baseline month + 12).
 * This plans a refresh of that tab from the crosstab without deleting anything: changed amounts / types of existing rows, new rows to append, and the existing rows the crosstab
 * no longer supports (reported, left alone). Pure: nothing is written here.
 * history: crosstab rows; tableauRows: rows of the Tableau tab (with __row).
 */
function FY27_planBaselineRefresh_(history, tableauRows, cfg, merges) {
  const baseYear = String(cfg.FORECAST_YEAR - 1);
  // Account Merges: both sides are keyed on the Into account, so a booking sitting under the old ID on the tab and the new ID in the crosstab (or the reverse) is the same row
  const mergeMap = {};
  (merges || []).forEach(function (m) { const f = FY27_id15_(m["From ID"]), i = FY27_str_(m["Into ID"]); if (f && i && f !== FY27_id15_(i)) mergeMap[f] = i; });
  const resolve = function (id) { let cur = FY27_str_(id); for (let n = 0; n < 10; n++) { const nx = mergeMap[FY27_id15_(cur)]; if (!nx) break; cur = nx; } return FY27_id15_(cur); };
  const bill = function (label) { const m = /\(([^()]+)\)\s*$/.exec(FY27_str_(label)); return m ? m[1].trim() : FY27_str_(label); };
  const agg = {};
  (history || []).forEach(function (r) {
    const mo = FY27_crosstabMonth_(r["Transaction Date Group"]);
    if (!mo || mo.slice(0, 4) !== baseYear) return;
    const label = FY27_str_(r["Crosstab Level 1"]), group = FY27_str_(r["Crosstab Level 2"]), product = FY27_str_(r["Crosstab Level 3"]);
    if (!label || !group) return;
    const rb = resolve(bill(label));
    const key = rb + "|" + group + "|" + product + "|" + mo;
    const a = agg[key] || (agg[key] = { key: key, label: label, billing: bill(label), rb: rb, group: group, product: product, month: mo, amount: 0, types: {}, reps: {} });
    const v = FY27_num_(r["Metric value Sales"]);
    a.amount += v;
    const t = FY27_str_(r["Crosstab Level 4"]);
    if (t) a.types[t] = (a.types[t] || 0) + v;
    const rep = FY27_str_(r["Crosstab Level 5"]);
    if (rep) a.reps[rep] = (a.reps[rep] || 0) + Math.abs(v);
  });
  const top = function (o, sign) { return Object.keys(o).sort(function (x, y) { return sign * (o[y] - o[x]) || (x < y ? -1 : 1); })[0] || ""; };
  const isZero = function (a) { return Math.abs(a.amount) < 0.005; };
  const plan = { year: baseYear, updates: [], inserts: [], notInCrosstab: [], nowZero: [], months: {}, duplicates: 0 };
  const bump = function (mo, which, v) { const m = plan.months[mo] || (plan.months[mo] = { old: 0, next: 0 }); m[which] += v; };
  const existing = {}, typeByBilling = {};
  (tableauRows || []).forEach(function (r) {
    const mo = FY27_monthKey_(r["Baseline Booking Month - Tableau"]);
    if (!mo) return;
    const b = resolve(FY27_str_(r["Billing ID"]) || bill(r["Account Name with Billing ID"]));
    if (b && FY27_str_(r["Customer Type"])) typeByBilling[b] = FY27_str_(r["Customer Type"]);
    const key = b + "|" + FY27_str_(r["Product Group"]) + "|" + FY27_str_(r["Product Name"]) + "|" + mo;
    const old = FY27_num_(r["Baseline Amount - Tableau"]);
    if (existing[key]) { plan.duplicates++; existing[key].dup += old; bump(mo, "old", old); return; }   // two tab rows on one key (e.g. an account and the one merged into it): they count together
    existing[key] = { row: r.__row, key: key, month: mo, old: old, dup: 0, type: FY27_str_(r["Prior Booking Type"]), r: r };
    bump(mo, "old", old);
  });
  // The baseline is the NET prior-year total: every non-zero account x group x product x month is a row, credits and reversals as negative rows (the engine keeps those in the
  // baseline and forecasts them at $0). Only the months being refreshed (the latest month on the tab onward) change existing rows or add positive rows. Older months that differ are
  // deliberate (test accounts left out, accounts remapped to another billing ID), so they are reported, not touched; an account whose earlier months are all missing from the tab is
  // skipped. Older NEGATIVE lines (credits for earlier bookings) of accounts that are not skipped are added so the netting is complete.
  const months = Object.keys(existing).map(function (k) { return existing[k].month; }).sort();
  const from = months.length ? months[months.length - 1] : "";
  plan.from = from;
  const onTab = {}, earlier = {};
  Object.keys(existing).forEach(function (k) { onTab[k.split("|")[0]] = true; });
  Object.keys(agg).forEach(function (k) { const a = agg[k]; if (a.amount > 0 && a.month < from) { (earlier[a.rb] = earlier[a.rb] || { keys: 0, onTab: 0 }); earlier[a.rb].keys++; if (existing[k]) earlier[a.rb].onTab++; } });
  const excludedAcct = function (billing) { return !!(earlier[billing] && earlier[billing].onTab === 0); };
  plan.skipped = {}; plan.olderDiff = 0;
  Object.keys(existing).forEach(function (k) {
    const x = existing[k], a = agg[k], xo = x.old + x.dup;
    if (a && !isZero(a) && x.month < from && Math.abs(FY27_round2_(a.amount) - xo) >= 0.5) plan.olderDiff++;
    if (!a) { plan.notInCrosstab.push({ row: x.row, key: k, amount: xo, month: x.month }); bump(x.month, "next", xo); return; }
    if (isZero(a)) { plan.nowZero.push({ row: x.row, key: k, oldAmount: xo, newAmount: FY27_round2_(a.amount), month: x.month }); bump(x.month, "next", xo); return; }
    const nt = top(a.types, a.amount < 0 ? -1 : 1), na = FY27_round2_(a.amount);
    bump(x.month, "next", x.month >= from ? na : xo);
    if (x.month >= from && (Math.abs(na - xo) >= 0.5 || (nt && nt !== x.type))) {
      plan.updates.push({ row: x.row, key: k, account: a.label, group: a.group, product: a.product, month: a.month, oldAmount: x.old, newAmount: FY27_round2_(na - x.dup), oldType: x.type, newType: nt || x.type });
    }
  });
  const toInsert = {};
  Object.keys(agg).sort().forEach(function (k) {
    const a = agg[k];
    if (existing[k] || isZero(a)) return;
    if (a.month < from) { if (a.amount < 0 && !excludedAcct(a.rb)) toInsert[k] = true; return; }   // older: only the negative lines, of accounts that are not skipped
    if (excludedAcct(a.rb)) { const s = plan.skipped[a.rb] || (plan.skipped[a.rb] = { billing: a.billing, label: a.label, amount: 0, lines: 0 }); s.amount += FY27_round2_(a.amount); s.lines++; return; }
    toInsert[k] = true;
  });
  Object.keys(toInsert).forEach(function (k) {
    const a = agg[k], na = FY27_round2_(a.amount);
    bump(a.month, "next", na);
    plan.inserts.push({ key: k, label: a.label, billing: a.billing, salesRep: top(a.reps, 1), customerType: typeByBilling[a.rb] || "Institutional", group: a.group, product: a.product,
      baseMonth: a.month, forecastMonth: FY27_addMonths_(a.month, 12), amount: na, priorType: top(a.types, a.amount < 0 ? -1 : 1) || "Renewal" });
  });
  // reconciliation: crosstab total -> baseline on the tab (every dollar of the difference explained)
  const R = FY27_round2_;
  const rc = { crosstabTotal: 0, negativeLines: 0, inserts: 0, insertsNegative: 0, leftOff: 0, tabOnly: 0, tabNowZero: 0, amountDiffs: 0 };
  Object.keys(agg).forEach(function (k) {
    const a = agg[k]; rc.crosstabTotal += a.amount;
    if (a.amount < 0) rc.negativeLines += a.amount;
    if (!existing[k] && !isZero(a)) { if (toInsert[k]) { rc.inserts += a.amount; if (a.amount < 0) rc.insertsNegative += a.amount; } else rc.leftOff += a.amount; }
  });
  Object.keys(existing).forEach(function (k) {
    const x = existing[k], a = agg[k];
    const xo = x.old + x.dup;
    if (!a) rc.tabOnly += xo; else if (isZero(a)) rc.tabNowZero += xo; else rc.amountDiffs += xo - a.amount;
  });
  Object.keys(rc).forEach(function (k) { rc[k] = R(rc[k]); });
  rc.tabTotal = R(rc.crosstabTotal - rc.inserts - rc.leftOff + rc.tabOnly + rc.tabNowZero + rc.amountDiffs);
  plan.recon = rc;
  plan.testLike = plan.inserts.filter(function (i) { return /\b(test|testing|integration|sandbox|demo|qa)\b|edlink/i.test(i.label); });
  plan.totals = { old: 0, next: 0 };
  Object.keys(plan.months).forEach(function (m) { plan.totals.old += plan.months[m].old; plan.totals.next += plan.months[m].next; });
  return plan;
}

/* ---------------- Salesforce attributes ---------------- */

const FY27_SF_FIELDS = ["FULL ID", "Rating", "Client Category", "Client Sub-Category", "Billing State/Province", "Account Owner", "Client Success Manager", "Parent Account", "Billing Country", "Parent Account ID", "Account Record Type"];

/**
 * The Tableau and Adjustments tabs get their account attributes (FULL ID, Rating, CSM, ...) from a lookup formula into the Salesforce tab. When the Salesforce export changes column order
 * (or the lookup is lost) those cells come back blank and nothing matches. This fills every BLANK attribute straight from the Salesforce rows (by billing / student org ID, then by FULL ID),
 * so the forecast does not depend on the lookup columns. Cells that already have a value are never changed. Returns copies of the rows.
 */
function FY27_fillFromSalesforce_(input) {
  const sf = input.salesforce || [];
  const out = { input: input, filled: 0, rows: 0 };
  const byOrg = {}, byFull = {}, byKan = {}, kanCount = {};
  sf.forEach(function (r) {
    const o = FY27_id15_(r["Student Org Id"] || r["Student Org ID"] || r["Billing ID"]), f = FY27_id15_(r["FULL ID"]);
    if (o && !byOrg[o]) byOrg[o] = r;
    if (f && !byFull[f]) byFull[f] = r;
    // the Kaplan Account Number is the newer billing ID (A######): Tableau lines billed under it match here, with no merge row needed
    const kn = FY27_id15_(r["Kaplan Account Number"]);
    if (kn) { kanCount[kn] = (kanCount[kn] || 0) + 1; if (!byKan[kn]) byKan[kn] = r; }
  });
  Object.keys(kanCount).forEach(function (k) { if (kanCount[k] > 1) delete byKan[k]; });      // a number shared by several accounts proves nothing: leave those rows alone
  // the billing ID is the last (...) of "Account Name with Billing ID" / "Account Name with Student Org" when the tab's own formula column is missing
  const idFromLabel = function (r) {
    const m = /\(([^()]+)\)\s*$/.exec(FY27_str_(r["Account Name with Billing ID"] || r["Account Name with Student Org"]));
    return m ? m[1].trim() : "";
  };
  const fix = function (rows, idCols) {
    return (rows || []).map(function (r0) {
      let r = r0;
      idCols.forEach(function (c) { if (FY27_str_(r[c]) === "" && idFromLabel(r)) { if (r === r0) r = Object.assign({}, r0); r[c] = idFromLabel(r0); out.filled++; } });
      // the export sometimes leaves "Account Name" blank on rows that still carry "Name (billing ID)": take the name from the row's own label
      // (never from Salesforce by org ID: sub-accounts share org IDs, so that could attach another account's name)
      if (FY27_str_(r["Account Name"]) === "") {
        const nm = FY27_str_(r["Account Name with Billing ID"] || r["Account Name with Student Org"]).replace(/\s*\([^()]*\)\s*$/, "").trim();
        if (nm) { if (r === r0) r = Object.assign({}, r0); r["Account Name"] = nm; }
      }
      let hit = null;
      for (let i = 0; i < idCols.length && !hit; i++) { const k = FY27_id15_(r[idCols[i]]); if (k) hit = byOrg[k] || byFull[k] || byKan[k] || null; }
      if (!hit) { const k = FY27_id15_(r["FULL ID"]); if (k) hit = byFull[k] || null; }
      if (!hit) return r;
      let copy = null;
      FY27_SF_FIELDS.forEach(function (f) {
        if (FY27_str_(r[f]) === "" && FY27_str_(hit[f]) !== "") { if (!copy) copy = Object.assign({}, r); copy[f] = hit[f]; out.filled++; }
      });
      if (copy) out.rows++;
      return copy || r;
    });
  };
  const ni = Object.assign({}, input);
  ni.tableau = fix(input.tableau, ["Billing ID"]);
  ni.adjustments = fix(input.adjustments, ["Student Org ID", "Billing ID"]);
  out.input = ni;
  return out;
}

/* ---------------- account merges ---------------- */

/**
 * Does a merged-away ID count as a logo that disappeared into the main account? "Yes" / "No" typed in the Account Merges tab wins. Blank = automatic:
 * an ID in the AXXXXXX form is an admissions / student-org ID whose dollars stay with the account (never a logo of its own), anything else was its own account (for example the PN account merged into the RN account).
 * Returns { count: true/false, reason }.
 */
function FY27_mergeLogoRule_(fromId, setting) {
  const v = FY27_str_(setting).toLowerCase();
  if (v === "yes" || v === "y" || v === "1") return { count: true, reason: "Counts as a separate logo that consolidated (set on the tab)" };
  if (v === "no" || v === "n" || v === "0") return { count: false, reason: "Not a separate logo (set on the tab)" };
  if (/^A\d+$/i.test(FY27_str_(fromId))) return { count: false, reason: "Not a separate logo (an A-ID: admissions dollars that stay with the account)" };
  return { count: true, reason: "Counts as a separate logo that consolidated (it was its own account)" };
}

/**
 * Account Merges tab: "count this ID as that account". Rows of every input that carry the From ID (as a Full ID or a Student Org / Billing ID) are
 * rewritten to the Into account (its IDs, name, CSM, rating...) BEFORE anything is matched, so baseline, OTC cohorts, overrides and manual lines
 * all behave as one account. Chains (A into B, B into C) are followed. Returns copies; the inputs are not touched.
 * merges: [{ "From ID", "Into ID", "Comment", __row }] -> results [{row, status}]
 */
function FY27_applyMerges_(input) {
  const merges = (input.merges || []).filter(function (m) { return FY27_str_(m["From ID"]) || FY27_str_(m["Into ID"]); });
  const results = [], consolidated = {};
  if (!merges.length) return { input: input, results: results, consolidated: [] };
  const key = function (v) { return FY27_id15_(v); };
  // find the account behind an ID: first Tableau row, else Salesforce row
  const acct = {};
  const fromKeys = {};
  merges.forEach(function (m) { const f = key(m["From ID"]); if (f) fromKeys[f] = true; });
  // a row that carries a From ID is never the description of the Into account (the duplicate may share the Into account's Full ID)
  const isFromRow = function (r) { return !!(fromKeys[key(r["Billing ID"])] || fromKeys[key(r["Student Org Id"])] || (fromKeys[key(r["FULL ID"])] && !key(r["Billing ID"]))); };
  const target = function (id) {
    const k = key(id);
    if (acct[k] !== undefined) return acct[k];
    let found = null;
    (input.tableau || []).some(function (r) { if (!isFromRow(r) && (key(r["FULL ID"]) === k || key(r["Billing ID"]) === k)) { found = { src: "t", r: r }; return true; } return false; });
    if (!found) (input.salesforce || []).some(function (r) { if (!isFromRow(r) && (key(r["FULL ID"]) === k || key(r["Student Org Id"]) === k)) { found = { src: "s", r: r }; return true; } return false; });
    acct[k] = found;
    return found;
  };
  const into = {};   // from key -> into key
  merges.forEach(function (m) {
    const f = key(m["From ID"]), t = key(m["Into ID"]);
    if (!f || !t) { results.push({ row: m.__row, status: "NOT APPLIED: both From ID and Into ID are needed" }); return; }
    if (f === t) { results.push({ row: m.__row, status: "NOT APPLIED: From and Into are the same account" }); return; }
    if (!target(m["Into ID"])) { results.push({ row: m.__row, status: "NOT APPLIED: Into ID not found in the Tableau or Salesforce data" }); return; }
    into[f] = t; m.__ok = true; m.__f = f;
  });
  const finalOf = function (k) { let n = 0; while (into[k] && n++ < 10) k = into[k]; return k; };
  const info = {};
  Object.keys(into).forEach(function (f) {
    const t = finalOf(f);
    if (t === f) return;
    const tt = target(t);
    const r = tt.r;
    info[f] = tt.src === "t" ? {
      full: r["FULL ID"], bill: r["Billing ID"], name: r["Account Name"], nameOrg: r["Account Name with Billing ID"], csm: r["Client Success Manager"], rating: r["Rating"],
      owner: r["Account Owner"], parent: r["Parent Account"], parentId: r["Parent Account ID"]
    } : { full: r["FULL ID"], bill: r["Student Org Id"], name: r["Account Name"], nameOrg: r["Account Name"] + (r["Student Org Id"] ? " (" + r["Student Org Id"] + ")" : ""), csm: r["Client Success Manager"], rating: r["Rating"], owner: r["Account Owner"], parent: r["Parent Account"], parentId: r["Parent Account ID"] };
  });
  const counts = {};
  const bump = function (f) { counts[f] = (counts[f] || 0) + 1; };
  const set = function (o, k, v) { if (v !== undefined && v !== null && String(v) !== "") o[k] = v; };
  // [rowObj, headers for: full ID, org ID] per source
  const remap = function (rows, fullCols, orgCols, apply) {
    return (rows || []).map(function (r) {
      let f = "";
      fullCols.concat(orgCols).forEach(function (c) { const k = key(r[c]); if (!f && k && info[k]) f = k; });
      if (!f) return r;
      const o = {}; for (const k in r) o[k] = r[k];
      apply(o, info[f]);
      bump(f);
      return o;
    });
  };
  const out = {}; for (const k in input) out[k] = input[k];
  out.tableau = remap(input.tableau, ["FULL ID"], ["Billing ID"], function (o, t) {
    set(o, "FULL ID", t.full); set(o, "Billing ID", t.bill); set(o, "Account Name", t.name); set(o, "Account Name with Billing ID", t.nameOrg);
    set(o, "Client Success Manager", t.csm); set(o, "Rating", t.rating); set(o, "Account Owner", t.owner); set(o, "Parent Account", t.parent); set(o, "Parent Account ID", t.parentId);
  });
  out.otc = remap(input.otc, ["Full ID", "account_business_org_id"], [], function (o, t) {
    if (o["Full ID"] !== undefined) set(o, "Full ID", t.full); if (o["account_business_org_id"] !== undefined) set(o, "account_business_org_id", t.full); set(o, "Account Name", t.name);
  });
  out.adjustments = remap(input.adjustments, ["FULL ID"], ["Student Org ID"], function (o, t) {
    set(o, "FULL ID", t.full); set(o, "Student Org ID", t.bill); set(o, "Account Name", t.name); set(o, "Account Name with Student Org", t.nameOrg);
    set(o, "Client Success Manager", t.csm); set(o, "Rating", t.rating);
  });
  out.manual = remap(input.manual, ["Full ID"], ["Student Org ID"], function (o, t) {
    set(o, "Full ID", t.full); set(o, "Student Org ID", t.bill); set(o, "Account Name", t.name);
  });
  out.carry = remap(input.carry, ["Account Full ID"], ["Student Org ID"], function (o, t) {
    set(o, "Account Full ID", t.full); set(o, "Student Org ID", t.bill); set(o, "Account Name", t.name); set(o, "Current CSM", t.csm); set(o, "Health Rating", t.rating);
  });
  out.q4Final = remap(input.q4Final, ["Account Full ID"], ["Student Org ID"], function (o, t) {
    set(o, "Account Full ID", t.full); set(o, "Student Org ID", t.bill); set(o, "Account Name", t.name);
  });
  out.q4Beginning = remap(input.q4Beginning, [], ["Student Org ID"], function (o, t) { set(o, "Student Org ID", t.bill); set(o, "Account Name", t.name); });
  // the raw booking history (crosstab) names the account as "Account name (billing ID)": rewrite a merged billing ID so the credit history follows the main account
  out.history = (input.history || []).map(function (r) {
    const l1 = FY27_str_(r["Crosstab Level 1"] || r["Crosstab Level 1 "]);
    const mm = l1.match(/\(([A-Za-z0-9]{10,18})\)\s*$/);
    if (!mm) return r;
    const f = key(mm[1]);
    if (!info[f]) return r;
    const o = {}; for (const k in r) o[k] = r[k];
    const nv = FY27_str_(info[f].name) + " (" + FY27_str_(info[f].bill) + ")";
    if (r["Crosstab Level 1"] !== undefined) o["Crosstab Level 1"] = nv; else o["Crosstab Level 1 "] = nv;
    bump(f);
    return o;
  });
  merges.forEach(function (m) {
    if (!m.__ok) return;
    const f = m.__f;
    if (!info[f]) { results.push({ row: m.__row, status: "NOT APPLIED: merges back into itself (check the chain)" }); return; }
    const n = counts[f] || 0;
    const rule = FY27_mergeLogoRule_(m["From ID"], m["Count as separate logo?"]);
    results.push({ row: m.__row, status: n ? "Applied: " + n + " rows now count as " + info[f].name : "NOT APPLIED: From ID not found in any data tab (check the ID)", logo: n ? rule.reason : "" });
    if (n && rule.count) consolidated[info[f].name] = (consolidated[info[f].name] || 0) + 1;
  });
  return { input: out, results: results, consolidated: Object.keys(consolidated).sort().map(function (a) { return { account: a, count: consolidated[a] }; }) };
}

/* ---------------- normalizers ---------------- */

function FY27_normOtc_(r, cfg) {
  const statusLc = FY27_str_(r["order_status"]).toLowerCase();
  const estStart = FY27_monthKey_(FY27_pick_(r, ["order_estimated_start_date"]));
  const actStart = FY27_monthKey_(FY27_pick_(r, ["order_actual_start_date"]));
  const booked = (cfg.OTC_BOOKED_STATUSES || []).indexOf(statusLc) >= 0 || (statusLc !== "" && statusLc !== "roster" && !!actStart);
  const period = FY27_num_(FY27_pick_(r, ["Cohort Code Billing Period"]));
  const code = FY27_str_(FY27_pick_(r, ["Cohort Code (if present, then this is a rebooking)", "Cohort Code", "cohort_code"]));
  const group = FY27_str_(FY27_pick_(r, ["Product Group", "reporting_group"]));
  const pname = FY27_str_(FY27_pick_(r, ["Product Name", "product_name"]));
  const est = FY27_num_(FY27_pick_(r, ["Estimated # of Students", "order_enrollment_estimate"]));
  const fin = FY27_num_(FY27_pick_(r, ["order_enrollment_final"]));
  return {
    row: r.__row,
    source: FY27_str_(r["source"]),
    orderId: FY27_str_(FY27_pick_(r, ["order_enrollment_id"])),
    fullId: FY27_id15_(FY27_pick_(r, ["Full ID", "account_business_org_id"])),
    accountName: FY27_str_(r["Account Name"]),
    group: group,
    productName: pname,
    family: FY27_otcFamily_(group, pname, FY27_str_(FY27_pick_(r, ["program", "opportunity_program"])), FY27_str_(r["cohort_name"])),
    bookingId: FY27_str_(FY27_pick_(r, ["booking_id"])),
    contractId: FY27_str_(FY27_pick_(r, ["Contract ID", "contract_id"])),
    contractStart: FY27_monthKey_(FY27_pick_(r, ["Contract Start Date", "contract_start_date"])),
    contractEnd: FY27_monthKey_(FY27_pick_(r, ["Contract End Date", "contract_end_date"])),
    cohortName: FY27_str_(FY27_pick_(r, ["cohort_name"])),
    cohortCode: code,
    billingPeriod: period,
    hasCode: !!code,
    // products sold per term whose roster must be chased every term (e.g. Prep Select): never treated as an automatic rebooking, even with a cohort code
    alwaysChasing: FY27_matchesAny_(pname, cfg.ROSTER_CHASING_PRODUCTS),
    isRebooking: (!!code || (cfg.REBOOKING_BASIS === "period" && period >= 2)) && !FY27_matchesAny_(pname, cfg.ROSTER_CHASING_PRODUCTS),
    productCode: FY27_str_(FY27_pick_(r, ["product_code"])),
    productType: FY27_str_(FY27_pick_(r, ["product_type"])),
    modality: FY27_str_(FY27_pick_(r, ["product_modality"])),
    otcProgram: FY27_str_(FY27_pick_(r, ["program", "opportunity_program"])),
    termMonths: (function () {
      const a = FY27_monthKey_(FY27_pick_(r, ["order_estimated_start_date"])), z = FY27_monthKey_(FY27_pick_(r, ["order_estimated_end_date"]));
      return a && z ? FY27_monthDiff_(z, a) : "";
    })(),
    dne: FY27_bool_(r["cohort_dne_flag"]),
    status: FY27_str_(r["order_status"]),
    booked: booked,
    estStart: estStart,
    actStart: actStart,
    month: actStart || estStart,          // effective start month
    estStudents: est,
    finalStudents: fin,
    price: FY27_num_(FY27_pick_(r, ["Price Per Student", "order_price"])),
    total: FY27_num_(FY27_pick_(r, ["Estimated or Actual Order Total", "order_total"]))
  };
}

function FY27_normBaseline_(r, cfg) {
  const baseMonth = FY27_monthKey_(FY27_pick_(r, ["Baseline Booking Month - Tableau"]));
  let fcMonth = FY27_monthKey_(FY27_pick_(r, ["Forecast Month - Tableau"]));
  if (!fcMonth && baseMonth) fcMonth = FY27_addMonths_(baseMonth, 12);
  const billingId = FY27_str_(r["Billing ID"]);
  const group = FY27_str_(r["Product Group"]);
  const pname = FY27_str_(r["Product Name"]);
  const bosRe = new RegExp(cfg.BOS_ID_REGEX || "^A\\d+$");
  return {
    row: r.__row,
    raw: r,
    fullId: FY27_id15_(r["FULL ID"]),
    billingId: billingId,
    isBOS: bosRe.test(billingId),
    group: group,
    productName: pname,
    family: FY27_family_(group, pname),
    rating: FY27_str_(r["Rating"]),
    baseMonth: baseMonth,
    fcMonth: fcMonth,
    baseAmt: FY27_num_(r["Baseline Amount - Tableau"]),
    isNegAdj: FY27_num_(r["Baseline Amount - Tableau"]) < 0,
    isAdj: FY27_bool_(r["Adjustment (true/false)"]) || FY27_num_(r["Baseline Amount - Tableau"]) < 0,
    priorType: FY27_str_(r["Prior Booking Type"]),
    nextType: FY27_str_(r["Next Booking Type"]),
    bookingId: FY27_str_(r["booking_id"])
  };
}

function FY27_normSf_(r) {
  return {
    fullId: FY27_id15_(r["FULL ID"]),
    attrs: r
  };
}

/* ---------------- OTC 2: a second (raw) OTC export that fills gaps in the main one ---------------- */

/**
 * Month of a raw-export "Mon-YY" cell. When "Sep-14" (September 2014) is pasted, Sheets turns it into the DATE September 14 of the current year,
 * so the real YEAR is the day of the month. Text such as "Sep-14" or "2014-09" is read the normal way.
 */
function FY27_otc2Month_(v) {
  if (Object.prototype.toString.call(v) === "[object Date]") {
    if (isNaN(v.getTime())) return "";
    return (2000 + v.getDate()) + "-" + FY27_pad2_(v.getMonth() + 1);
  }
  return FY27_monthKey_(v);
}

/** A raw-export cohort name. "Dec-27" arrives as the DATE Dec 27 (see FY27_otc2Month_); show it as "Dec 2027". Real text is kept. */
function FY27_otc2CohortName_(v) {
  if (Object.prototype.toString.call(v) === "[object Date]") return isNaN(v.getTime()) ? "" : FY27_MONTH_NAMES_[v.getMonth()] + " " + (2000 + v.getDate());
  return FY27_str_(v);
}

/** Words that do not identify an account ("University of X - Nursing" vs "X College"): left out when two account names are compared. */
var FY27_OTC2_STOP_ = "university college school of the and at in for program programs nursing rn pn community technical tech center centre health sciences science medicine medical state institute inc llc closed use bookings med ihp a an to student educational campus online".split(" ");
function FY27_otc2Tokens_(s) {
  const out = {};
  FY27_str_(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").split(" ").forEach(function (t) { if (t.length > 1 && FY27_OTC2_STOP_.indexOf(t) < 0) out[t] = true; });
  return out;
}
/** Two accounts look alike when they share a word (or the start of one: "children" / "childrens"). */
function FY27_otc2Share_(a, b) {
  return Object.keys(a).some(function (k) { return b[k] || (k.length >= 5 && Object.keys(b).some(function (j) { return j.length >= 5 && (j.indexOf(k) === 0 || k.indexOf(j) === 0); })); });
}

/**
 * Orders that a raw OTC export has and the main OTC tab does not, rewritten in the main tab's layout and tagged source "OTC 2".
 * Nothing in the main OTC tab is removed; a raw order already there (same booking + product code + start month) is skipped.
 * The raw export has no account ID: it is found from the contract ID, then the booking ID, then the account name (main OTC tab, then Salesforce),
 * or from an ID typed on the OTC 2 Check tab (matchRows). An order that cannot be tied to one account is held back and listed, never guessed.
 *
 * It also finds contracts that the two exports give to DIFFERENT accounts (the main export had Fort Hays' new contract under the University of Maine).
 * Those are only listed. If the user types Yes in "Move?" on the OTC 2 Check tab, every main-tab row of that contract is moved to the other account
 * (the one in "Your Full ID", else the suggested one).
 * Returns { main, rows, review, stats }: main = the main OTC rows (a few re-assigned), rows = the OTC 2 rows to add, review = one entry per school + contract.
 */
function FY27_otc2Rows_(rawRows, otcRows, sfRows, matchRows, cfg, tableauRows) {
  const oc = cfg.OTC2 || {};
  const from = oc.FROM_MONTH || "";
  const res = { main: otcRows || [], rows: [], review: [], stats: { raw: (rawRows || []).length, considered: 0, alreadyThere: 0, added: 0, addedValue: 0, held: 0, heldValue: 0, flaggedDne: 0, conflicts: 0, moved: 0, movedRows: 0, black: 0, blackValue: 0, gray: 0, grayValue: 0, noRating: 0, noRatingValue: 0 } };
  if (!rawRows || !rawRows.length) return res;
  const unique = function (map, key, val) { if (!key || !val) return; (map[key] = map[key] || {})[val] = true; };
  const only = function (map, key) { const k = map[key] ? Object.keys(map[key]) : []; return k.length === 1 ? k[0] : ""; };
  const many = function (map, key) { return map[key] ? Object.keys(map[key]).length : 0; };
  const cId = function (r) { return FY27_str_(FY27_pick_(r, ["Contract ID", "contract_id"])); };
  // matching is by the 15-character ID; the review tab shows the full 18-character ID wherever the data has it
  const long = {};
  const seeLong = function (v) { const t = FY27_str_(v); if (t.length > 15 && !long[t.slice(0, 15)]) long[t.slice(0, 15)] = t; };
  const L18 = function (id) { return id ? long[FY27_id15_(id)] || id : ""; };

  // what the main OTC tab already has
  const have = {}, byContract = {}, byBooking = {}, byName = {}, nameOf = {}, prodByCodeType = {}, prodByCode = {}, mainOfContract = {};
  (otcRows || []).forEach(function (r) {
    const full = FY27_id15_(FY27_pick_(r, ["Full ID", "account_business_org_id"]));
    seeLong(FY27_pick_(r, ["Full ID", "account_business_org_id"]));
    const contract = cId(r), booking = FY27_str_(r["booking_id"]), code = FY27_str_(r["product_code"]);
    const k = (booking || "c" + contract) + "|" + code + "|" + FY27_monthKey_(FY27_pick_(r, ["order_estimated_start_date"]));
    have[k] = (have[k] || 0) + 1;
    unique(byContract, contract, full); unique(byBooking, booking, full);
    unique(byName, FY27_nameKey_(r["Account Name"]), full);
    if (full && !nameOf[full] && FY27_str_(r["Account Name"])) nameOf[full] = FY27_str_(r["Account Name"]);
    if (contract && full) {
      const m = mainOfContract[contract] || (mainOfContract[contract] = { names: {}, tokens: {}, full: full, name: FY27_str_(r["Account Name"]), orders: 0, amount: 0, first: "", last: "" });
      m.names[FY27_nameKey_(r["Account Name"])] = true;
      FY27_str_(r["Account Name"]) && Object.keys(FY27_otc2Tokens_(r["Account Name"])).forEach(function (t) { m.tokens[t] = true; });
      const em = FY27_monthKey_(FY27_pick_(r, ["order_estimated_start_date"]));
      if (em && (!from || em >= from)) { m.orders++; m.amount += FY27_num_(FY27_pick_(r, ["Estimated or Actual Order Total"])); if (!m.first || em < m.first) m.first = em; if (!m.last || em > m.last) m.last = em; }
    }
    const group = FY27_str_(r["Product Group"]);
    if (code && group) {
      const a = { group: group, name: FY27_str_(r["Product Name"]), type: FY27_str_(r["product_type"]), modality: FY27_str_(r["product_modality"]), hsk: FY27_str_(r["has_hsk"]), free: FY27_str_(r["free_product"]) };
      if (!prodByCodeType[code + "|" + a.type]) prodByCodeType[code + "|" + a.type] = a;
      if (!prodByCode[code]) prodByCode[code] = a;
    }
  });
  const sfName = {};
  (sfRows || []).forEach(function (r) {
    const id = FY27_id15_(r["FULL ID"]);
    seeLong(r["FULL ID"]);
    unique(sfName, FY27_nameKey_(r["Account Name"]), id);
    if (id && !nameOf[id]) nameOf[id] = FY27_str_(r["Account Name"]);
  });
  // a Black account (rating from the Tableau Bookings tab) is gone: its future orders were taken out of OTC on purpose, so they are not added back
  const black = {}, gray = {};
  const rated = {};
  (tableauRows || []).concat(sfRows || []).forEach(function (r) {           // the Tableau tab's rating wins; the Salesforce tab fills in when it is blank (as the main build does)
    const id = FY27_id15_(r["FULL ID"]), rt = FY27_str_(r["Rating"]).toLowerCase();
    if (id && rt && rated[id] === undefined) { rated[id] = rt; if (rt === "black") black[id] = true; if (rt === "gray" || rt === "grey") gray[id] = true; }
  });
  const resolveName = function (school) { return only(byName, FY27_nameKey_(school)) || only(sfName, FY27_nameKey_(school)); };

  // what the user typed on the OTC 2 Check tab
  const typed = {}, moveYes = {};
  (matchRows || []).forEach(function (m) {
    const id = FY27_str_(m["Your Full ID"]), contract = FY27_str_(m["Contract ID"]);       // kept as typed; matched on its first 15 characters
    if (FY27_str_(m["Type"]) === "Contract owner differs") { if (/^y/i.test(FY27_str_(m["Move?"]))) moveYes[contract] = id || "yes"; }
    else if (id) typed[FY27_nameKey_(m["School"]) + "|" + contract] = id;
  });

  // contracts the two exports give to different accounts
  const rawBy = {};
  rawRows.forEach(function (r) { const c = FY27_str_(r["contract_id"]); if (c && mainOfContract[c]) (rawBy[c] = rawBy[c] || {})[FY27_str_(r["school_name"])] = true; });
  const moveTo = {};
  Object.keys(rawBy).forEach(function (c) {
    const m = mainOfContract[c], schools = Object.keys(rawBy[c]);
    const same = schools.some(function (sch) { return m.names[FY27_nameKey_(sch)] || FY27_otc2Share_(FY27_otc2Tokens_(sch), m.tokens); });
    if (same) return;
    const school = schools[0], suggested = resolveName(school);
    let status = "Check", why = "The raw export puts this contract under '" + school + "'; the main OTC export has it under '" + m.name + "'. If '" + school + "' is right, type Yes in Move?";
    const sugBlack = !!(suggested && black[FY27_id15_(suggested)]);
    const unrated = function (id) { return !!id && !rated[FY27_id15_(id)]; };               // no colour rating at all: probably old or bad data
    if (!suggested && !moveYes[c]) why = "'" + school + "' is not in Salesforce under that name. Leave the contract with '" + m.name + "' unless you know the right account (then paste its Full ID and type Yes).";
    if (unrated(suggested)) { status = "Keep (no rating)"; why = "'" + school + "' has no colour rating in Salesforce or Tableau, which usually means old or bad data. The contract stays with '" + m.name + "'."; }
    if (sugBlack) { status = "Keep (Black)"; why = "'" + school + "' is rated Black, so no OTC data is moved or added for it. The contract stays with '" + m.name + "' (the account the main export uses)."; }
    if (moveYes[c]) {
      const target = moveYes[c] === "yes" ? suggested : FY27_id15_(moveYes[c]);
      if (target && moveYes[c] === "yes" && unrated(target)) { status = "Keep (no rating)"; why = "Not moved: that account has no colour rating (probably old or bad data). The contract stays with '" + m.name + "'."; }
      else if (target && black[FY27_id15_(target)]) { status = "Keep (Black)"; why = "Not moved: that account is rated Black, so no OTC data is moved or added for it. The contract stays with '" + m.name + "'."; }
      else if (target) { moveTo[c] = target; status = "Moved"; why = "Every main-tab row of contract " + c + " now counts for " + (nameOf[target] || target) + "."; res.stats.moved++; }
      else why = "Move? is Yes but no account named '" + school + "' was found: type its Full ID in Your Full ID.";
    }
    res.stats.conflicts++;
    res.review.push({ type: "Contract owner differs", school: school, contractId: c, bookingId: "", account: m.name, fullId: L18(m.full), suggested: L18(suggested), how: "", orders: m.orders, added: 0, held: 0, students: 0, amount: Math.round(m.amount), first: m.first, last: m.last, status: status, why: why, typedId: moveYes[c] && moveYes[c] !== "yes" ? L18(moveYes[c]) : "", move: moveYes[c] ? "Yes" : "" });
  });
  if (Object.keys(moveTo).length) {
    res.main = (otcRows || []).map(function (r) {
      const t = moveTo[cId(r)];
      if (!t || FY27_id15_(FY27_pick_(r, ["Full ID", "account_business_org_id"])) === t) return r;
      const o = {}; Object.keys(r).forEach(function (k) { o[k] = r[k]; });
      o["Full ID"] = t; if (nameOf[t]) o["Account Name"] = nameOf[t];
      res.stats.movedRows++;
      return o;
    });
  }

  const groups = {}, order = [], used = {};
  rawRows.forEach(function (r) {
    const es = FY27_otc2Month_(r["est_start_date"]);
    const as = FY27_otc2Month_(r["act_start_date"]);
    if (from && (as || es) && (as || es) < from) return;
    res.stats.considered++;
    const contract = FY27_str_(r["contract_id"]), booking = FY27_str_(r["booking_id"]), code = FY27_str_(r["product_code"]);
    const k = (booking || "c" + contract) + "|" + code + "|" + es;
    if (have[k] > 0) { have[k]--; res.stats.alreadyThere++; return; }
    const school = FY27_str_(r["school_name"]);
    const gk = FY27_nameKey_(school) + "|" + contract;
    const g = groups[gk] || (groups[gk] = (order.push(gk), { school: school, contractId: contract, bookingId: booking, orders: 0, students: 0, amount: 0, first: "", last: "", typedId: typed[gk] || "", rows: [] }));
    g.orders++; g.students += FY27_num_(r["est_count"]); g.amount += FY27_num_(r["total"]);
    if (es && (!g.first || es < g.first)) g.first = es;
    if (es && (!g.last || es > g.last)) g.last = es;
    g.rows.push(r);
  });

  order.forEach(function (gk) {
    const g = groups[gk], nm = FY27_nameKey_(g.school);
    let full = "", how = "", why = "";
    if (g.typedId) { full = FY27_id15_(g.typedId); how = "Typed on the OTC 2 Check tab"; }
    else if (moveTo[g.contractId]) { full = moveTo[g.contractId]; how = "Contract moved on the OTC 2 Check tab"; }
    else if (only(byContract, g.contractId)) { full = only(byContract, g.contractId); how = "Contract ID is in the main OTC tab"; }
    else if (only(byBooking, g.bookingId)) { full = only(byBooking, g.bookingId); how = "Booking ID is in the main OTC tab"; }
    else if (only(byName, nm)) { full = only(byName, nm); how = "Account name matches the main OTC tab"; }
    else if (only(sfName, nm)) { full = only(sfName, nm); how = "Account name matches Salesforce"; }
    else if (many(byName, nm) > 1 || many(sfName, nm) > 1) why = "Name matches " + Math.max(many(byName, nm), many(sfName, nm)) + " different accounts: type the right Full ID";
    else why = "No account with this name, which usually means old or bad data. Only type a Full ID if you know the account";
    const accountName = (full && nameOf[full]) || g.school;
    let added = 0, heldUnknown = 0, grayLeft = 0;
    const isBlack = !!(full && black[full]);
    const isUnrated = !!(full && !isBlack && !g.typedId && !rated[full]);          // an ID the user typed is their call
    if (full && !isBlack && !isUnrated) {
      g.rows.forEach(function (r) {
        const type = FY27_str_(r["product_type"]);
        const a = prodByCodeType[FY27_str_(r["product_code"]) + "|" + type] || prodByCode[FY27_str_(r["product_code"])];
        if (!a) { heldUnknown++; return; }
        const es = FY27_otc2Month_(r["est_start_date"]), ee = FY27_otc2Month_(r["est_end_date"]), as = FY27_otc2Month_(r["act_start_date"]), ae = FY27_otc2Month_(r["act_end_date"]);
        const ym = function (m) { return m ? m + "-01" : ""; };
        const cs = FY27_monthKey_(r["contract_start_date"]), ce = FY27_monthKey_(r["contract_end_date"]);
        let id = "OTC2|" + g.contractId + "|" + FY27_str_(r["cohort_id"]) + "|" + FY27_str_(r["order_id"]) + "|" + FY27_str_(r["product_code"]) + "|" + es;
        used[id] = (used[id] || 0) + 1; if (used[id] > 1) id += "|" + used[id];
        const dne = FY27_bool_(r["dne_flag"]);
        if (dne) res.stats.flaggedDne++;
        const row = {
          "Account Name": accountName, "Full ID": full, booking_id: FY27_str_(r["booking_id"]), "Contract ID": g.contractId,
          "Contract Start Date": ym(cs), "Contract End Date": ym(ce),
          cohort_name: FY27_otc2CohortName_(r["cohort_name"]), "Cohort Code (if present, then this is a rebooking)": FY27_str_(r["cohort_code"]),
          cohort_dne_flag: dne ? "TRUE" : "FALSE", "Cohort Code Billing Period": FY27_str_(r["order_id"]),
          order_estimated_start_date: ym(es), order_estimated_end_date: ym(ee), order_actual_start_date: ym(as), order_actual_end_date: ym(ae),
          "Estimated # of Students": r["est_count"], order_enrollment_billable: r["billable"], order_enrollment_free: r["free_repeats"], order_enrollment_final: r["final_count"],
          "Price Per Student": r["price"], "Estimated or Actual Order Total": r["total"], order_status: FY27_str_(r["status_desc"]), order_enrollment_id: id,
          product_code: FY27_str_(r["product_code"]), product_type: a.type, product_modality: a.modality, has_hsk: a.hsk, free_product: a.free,
          "Product Name": a.name, program: FY27_str_(r["program"]), "Product Group": a.group, source: cfg.SOURCES.OTC2, __row: id
        };
        if (gray[full]) {      // Gray = teach-out: only orders that are booked or are rebookings count, whatever OTC lists (same rule as the main build)
          const n = FY27_normOtc_(row, cfg);
          if (!n.booked && !n.isRebooking) { grayLeft++; res.stats.gray++; res.stats.grayValue += FY27_num_(r["total"]); return; }
        }
        res.rows.push(row);
        added++; res.stats.addedValue += FY27_num_(r["total"]);
      });
    }
    const held = isBlack || isUnrated ? 0 : full ? heldUnknown : g.orders;
    if (isUnrated) { res.stats.noRating += g.orders; res.stats.noRatingValue += g.amount; why = "No colour rating in Salesforce or Tableau for this account: usually old or bad data, so its orders are not added."; }
    if (isBlack) { res.stats.black += g.orders; res.stats.blackValue += g.amount; why = "Rated Black in Tableau: its future orders were taken out of OTC on purpose, so they are not added back."; }
    else if (!full) { res.stats.held += g.orders; res.stats.heldValue += g.amount; }
    else if (heldUnknown) { res.stats.held += heldUnknown; why = heldUnknown + " order(s) have a product code the main OTC tab has never seen (not added)"; }
    if (grayLeft) why = (why ? why + " " : "") + grayLeft + " new-cohort order(s) not added: Gray (teach-out) accounts keep only booked orders and rebookings.";
    res.stats.added += added;
    res.review.push({ type: "Missing orders", school: g.school, contractId: g.contractId, bookingId: g.bookingId, account: accountName, fullId: L18(full), suggested: "", how: how, orders: g.orders, added: added, held: held, students: g.students, amount: Math.round(g.amount), first: g.first, last: g.last,
      status: isBlack ? "Not added (Black)" : isUnrated ? "Not added (no rating)" : !full ? "Needs Full ID" : heldUnknown || (grayLeft && added) ? "Partly added" : grayLeft ? "Not added (Gray)" : "Added", why: why, typedId: L18(g.typedId), move: "" });
  });
  const rank = function (x) { return x.type === "Contract owner differs" ? 0 : x.status === "Needs Full ID" ? 1 : 2; };
  res.review.sort(function (a, b) { return rank(a) - rank(b) || b.amount - a.amount; });
  return res;
}

/* ---------------- history / trend ---------------- */

/** Per account+group+family: how do completed cohorts compare to their estimates? */
function FY27_buildHistory_(otc, cfg) {
  const byKey = {};
  const firstByAccountGroup = {};
  const firstByCohort = {};
  const lastByFamily = {};
  const cohortLast = {};
  otc.forEach(function (o) {
    if (o.dne || !o.booked || !o.actStart) return;
    const k = o.fullId + "|" + o.group + "|" + o.family;
    const h = byKey[k] || (byKey[k] = { n: 0, est: 0, fin: 0 });
    if (o.estStudents > 0 && o.finalStudents >= 0) { h.n++; h.est += o.estStudents; h.fin += o.finalStudents; }
    if (o.cohortName && o.finalStudents > 0) {
      const ck2 = o.fullId + "|" + o.cohortName;
      if (!cohortLast[ck2] || o.actStart > cohortLast[ck2].month) cohortLast[ck2] = { final: o.finalStudents, price: o.price, total: o.total, month: o.actStart };
    }
    const lk = o.fullId + "|" + o.group + "|" + o.family;
    if (!lastByFamily[lk] || o.actStart > lastByFamily[lk]) lastByFamily[lk] = o.actStart;
    const ag = o.fullId + "|" + o.group;
    if (!firstByAccountGroup[ag] || o.actStart < firstByAccountGroup[ag]) firstByAccountGroup[ag] = o.actStart;
    if (o.cohortCode) {
      const ck = o.fullId + "|" + o.cohortCode;
      if (!firstByCohort[ck] || o.actStart < firstByCohort[ck]) firstByCohort[ck] = o.actStart;
    }
  });
  const ratio = {};
  Object.keys(byKey).forEach(function (k) {
    const h = byKey[k];
    if (h.n >= cfg.TREND_MIN_ORDERS && h.est > 0) {
      const lo = cfg.TREND_CLAMP[0], hi = cfg.TREND_CLAMP[1];
      ratio[k] = { ratio: Math.min(hi, Math.max(lo, h.fin / h.est)), n: h.n };
    }
  });
  return { ratio: ratio, firstByAccountGroup: firstByAccountGroup, firstByCohort: firstByCohort, lastByFamily: lastByFamily, cohortLast: cohortLast };
}

/* ---------------- main engine ---------------- */

/**
 * @param {Object} input { tableau:[rowObj], otc:[rowObj], salesforce:[rowObj], overrides:[rowObj], now: Date }
 * @param {Object} cfg    FY27_CFG
 * @return {{lines:Array, review:Array, writeback:Object, coverage:Array, stats:Object}}
 */
function FY27_buildForecast(input, cfg) {
  const sfFill = FY27_fillFromSalesforce_(input);
  input = sfFill.input;
  const mergeApplied = FY27_applyMerges_(input);
  input = mergeApplied.input;
  const year = cfg.FORECAST_YEAR;
  const now = input.now || new Date();
  const actualsThrough = cfg.ACTUALS_THROUGH === "auto"
    ? now.getFullYear() + "-" + FY27_pad2_(now.getMonth() + 1)
    : FY27_monthKey_(cfg.ACTUALS_THROUGH);

  const otcAllRaw = input.otc.map(function (r, i) { const o = FY27_normOtc_(r, cfg); if (!o.row) o.row = "i" + i; return o; }).filter(function (o) { return o.fullId; });
  // OTC tags (the "OTC Review" tab): a bad OTC row is excluded from everything (matching, history, the forecast) but stays visible on the review tab with its tag
  const otcTagByKey = {};
  (input.otcTags || []).forEach(function (r) { const k = FY27_str_(r["OTC Key"]); if (k && (FY27_str_(r["Tag"]) || FY27_str_(r["Comment"]))) otcTagByKey[k] = r; });
  const otcTagCfg = {};
  (cfg.OTC_TAGS || []).forEach(function (t) { otcTagCfg[t.name] = t.action; });
  const otcOcc = {};
  otcAllRaw.forEach(function (o) {
    const k0 = o.orderId ? "O:" + o.orderId : [o.fullId, o.cohortName, o.month, o.total.toFixed(2), o.productName].join("|");
    otcOcc[k0] = (otcOcc[k0] || 0) + 1;
    o.key = o.orderId ? k0 : k0 + "|" + otcOcc[k0];
    const t = otcTagByKey[o.key];
    o.tag = t ? FY27_str_(t["Tag"]) : ""; o.tagComment = t ? FY27_str_(t["Comment"]) : ""; o.tagAction = o.tag ? (otcTagCfg[o.tag] || "") : "";
    o.usage = "";
  });
  const otcTagStatus = {};
  Object.keys(otcTagByKey).forEach(function (k) { otcTagStatus[k] = otcAllRaw.some(function (o) { return o.key === k; }) ? "Applied" : "Not found"; });
  const otcExcluded = { rows: 0, value: 0 };
  otcAllRaw.forEach(function (o) { if (o.tagAction === "remove") { otcExcluded.rows++; otcExcluded.value += o.total; o.usage = "Excluded by tag"; } });
  otcExcluded.value = FY27_round2_(otcExcluded.value);
  const otcAll = otcAllRaw.filter(function (o) { return o.tagAction !== "remove"; });
  const otcByRowKey = {};
  otcAllRaw.forEach(function (o) { otcByRowKey[o.row] = o; });
  // Rows from the separate Adjustments tab (mostly negative adjustments) are baseline too: they count in the
  // baseline, are never forecast. Mapped onto the Tableau column names so one code path handles both.
  const adjRows = (input.adjustments || []).map(function (r) {
    return {
      "Account Name with Billing ID": r["Account Name with Student Org"], "Billing ID": r["Student Org ID"],
      "Account Name": r["Account Name"], "Sales Rep": r["Sales Rep"], "Customer Type": r["Customer Type"],
      "FULL ID": r["FULL ID"], "Rating": r["Rating"], "Client Category": r["Client Category"],
      "Client Sub-Category": r["Client Sub-Category"], "Billing State/Province": r["Billing State/Province"],
      "Account Owner": r["Account Owner"], "Client Success Manager": r["Client Success Manager"],
      "Parent Account": r["Parent Account"], "Billing Country": r["Billing Country"],
      "Parent Account ID": r["Parent Account ID"], "Account Record Type": r["Account Record Type"],
      "Product Group": r["Product Group"], "Product Name": r["Product Name"],
      "Prior Booking Type": r["Sales Type"], "Next Booking Type": "", "Adjustment (true/false)": "TRUE",
      "Baseline Booking Month - Tableau": r["Booking Month"], "Forecast Month - Tableau": r["Baseline Month"],
      "Baseline Amount - Tableau": r["Baseline Amount"], "booking_id": "", __row: "adj" + r.__row, __adjTab: true
    };
  });
  const base = input.tableau.concat(adjRows).map(function (r, i) {
      const b = FY27_normBaseline_(r, cfg); if (!b.row) b.row = "i" + i; b.fromAdjTab = !!r.__adjTab; return b; })
    .filter(function (b) { return b.fullId || b.baseAmt || b.group; });
  // Baseline tags (the "Baseline Review" tab): a CSM / analyst marks a baseline row as a data error (removed from the baseline), a one-time fee (stays in the
  // baseline, never forecast) or verified (a note). Rows are identified by account, product, month and amount (+ a count if identical rows repeat).
  const baseAll = base.slice();
  const tagCfg = {};
  (cfg.BASELINE_TAGS || []).forEach(function (t) { tagCfg[t.name] = t.action; });
  const tagByKey = {};
  (input.baselineTags || []).forEach(function (r) { const k = FY27_str_(r["Baseline Key"]); if (k && (FY27_str_(r["Tag"]) || FY27_str_(r["Comment"]))) tagByKey[k] = r; });
  const occ = {};
  base.forEach(function (b) {
    const k0 = [b.billingId, b.fullId, b.group, b.productName, b.baseMonth, b.baseAmt.toFixed(2)].join("|");
    occ[k0] = (occ[k0] || 0) + 1; b.key = k0 + "|" + occ[k0]; b.k0 = k0;
    const t = tagByKey[b.key];
    b.tag = t ? FY27_str_(t["Tag"]) : ""; b.tagComment = t ? FY27_str_(t["Comment"]) : ""; b.tagAction = b.tag ? (tagCfg[b.tag] || "") : "";
  });
  base.forEach(function (b) { b.dupCount = occ[b.k0]; });
  const baselineRemoved = { rows: 0, value: 0 };
  const baselineTagStatus = {};
  Object.keys(tagByKey).forEach(function (k) { baselineTagStatus[k] = baseAll.some(function (b) { return b.key === k; }) ? "Applied" : "Not found"; });
  for (let i = base.length - 1; i >= 0; i--) {
    if (base[i].tagAction === "remove") { baselineRemoved.rows++; baselineRemoved.value += base[i].baseAmt; base.splice(i, 1); }
  }
  baselineRemoved.value = FY27_round2_(baselineRemoved.value);
  const oneTimeRows = {};
  base.forEach(function (b) { if (b.tagAction === "onetime") oneTimeRows[b.row] = b; });
  const sfById = {};
  (input.salesforce || []).forEach(function (r) {
    const s = FY27_normSf_(r);
    if (s.fullId && !sfById[s.fullId]) sfById[s.fullId] = s.attrs;
  });

  // Reconcile Tableau baseline-year bookings with OTC baseline-year actuals to find adjustments
  // (extra students added after a cohort started) - those must not recur.
  const derivedAdj = FY27_deriveAdjustments_(base, otcAll, year - 1, cfg.ADJUSTMENT_MAX_ABS);
  const likelyAdj = FY27_flagLikelyAdjustments_(base, otcAll, year - 1, cfg);

  const history = FY27_buildHistory_(otcAll, cfg);

  // Index OTC by account
  const otcByAcct = {};
  otcAll.forEach(function (o) { (otcByAcct[o.fullId] = otcByAcct[o.fullId] || []).push(o); });

  // Account-level contract end per group (for flags)
  const contractEnd = {};
  otcAll.forEach(function (o) {
    if (!o.contractEnd) return;
    const k = o.fullId + "|" + o.group;
    if (!contractEnd[k] || o.contractEnd > contractEnd[k]) contractEnd[k] = o.contractEnd;
  });

  // Gray / black accounts: OTC may not know about teach-outs or dropped accounts, so OTC roster-chasing cohorts
  // (no cohort code = first booking) are ignored for them; only rebookings of existing cohorts are used.
  const ratingByFull = {};
  base.forEach(function (b) { if (b.fullId && b.rating && !ratingByFull[b.fullId]) ratingByFull[b.fullId] = b.rating; });
  function restrictedAccount(fullId) {
    // rating comes from the Tableau Bookings Data tab only (most recent; brought in from Salesforce there)
    const r = FY27_str_(ratingByFull[fullId]).toLowerCase();
    return r === "gray" || r === "grey" || r === "black";
  }
  const ignoredRoster = { cohorts: 0, value: 0 };
  // OTC rows that land in the forecast year (not flagged DNE)
  otcAll.forEach(function (o) { if (o.dne) o.usage = "Left out: flagged do-not-expect (DNE) in OTC"; });
  const target = otcAll.filter(function (o) { return !o.dne && FY27_yearOf_(o.month) === year; }).filter(function (o) {
    if (cfg.IGNORE_ROSTER_CHASING_GRAY_BLACK && !o.booked && !o.isRebooking && restrictedAccount(o.fullId)) {
      ignoredRoster.cohorts++; ignoredRoster.value += o.total;
      o.usage = "Left out: gray / black account (roster chasing ignored)";
      return false;
    }
    return true;
  });
  const tableauIds = {};
  base.forEach(function (b) { if (b.fullId) tableauIds[b.fullId] = true; });

  // the client's largest baseline line per product group: for flat-fee groups that line is the flat fee, much smaller lines are add-ons
  const flatFeeMax = {};
  base.forEach(function (b) {
    if (!b.fullId || b.isAdj || b.baseAmt <= 0) return;
    const k = b.fullId + "|" + b.group;
    if (!flatFeeMax[k] || b.baseAmt > flatFeeMax[k]) flatFeeMax[k] = b.baseAmt;
  });

  // Which programs (account + product group + family) actually booked in the baseline year?
  // An OTC cohort for a program that did NOT book last year is not forecast (e.g. a PN program
  // that stopped running when two sites merged contracts). Value is kept in "Value If Booked".
  const activeProg = {};
  function markActive(fullId, group, family) {
    const k = fullId + "|" + group;
    (activeProg[k] = activeProg[k] || {})[family] = true;
  }
  base.forEach(function (b) { if (b.fullId && !b.isAdj && b.baseAmt > 0) markActive(b.fullId, b.group, b.family); });
  otcAll.forEach(function (o) {
    if (!o.dne && o.booked && FY27_yearOf_(o.actStart) === year - 1) markActive(o.fullId, o.group, o.family);
  });
  function programActive(fullId, group, family) {
    const fam = activeProg[fullId + "|" + group];
    if (!fam) return false;
    if (family === "Other") return true;
    return !!(fam[family] || fam["Other"]);
  }

  let lines = [];
  const usedOtc = {};         // OTC row -> true once assigned
  const writeback = {};       // tableau row number -> info

  function ratingKind(rating) {
    const r = rating.toLowerCase();
    if (r === "gray" || r === "grey") return "gray";
    if (r === "black") return "black";
    return "";
  }

  /* ---- 1. Baseline rows -> match to OTC cohorts ---- */
  const baseByAcctGroup = {};
  base.forEach(function (b) {
    const k = b.fullId + "|" + b.group;
    (baseByAcctGroup[k] = baseByAcctGroup[k] || []).push(b);
  });

  // assignment: each target OTC row goes to the nearest compatible baseline row (within tolerance)
  const assigned = new Map();   // baseline -> [otc]
  target.forEach(function (o) {
    const cands = (baseByAcctGroup[o.fullId + "|" + o.group] || []).filter(function (b) {
      return !b.isBOS && !b.isAdj && b.fcMonth && FY27_familiesCompatible_(b.family, o.family);
    });
    let best = null, bestD = Infinity;
    cands.forEach(function (b) {
      const d = Math.abs(FY27_monthDiff_(o.month, b.fcMonth));
      // prefer exact family match on ties
      const tie = d === bestD && best && b.family === o.family && best.family !== o.family;
      if (d < bestD || tie) { best = b; bestD = d; }
    });
    if (best && bestD <= cfg.MATCH_TOLERANCE_MONTHS) {
      if (!assigned.has(best)) assigned.set(best, []);
      assigned.get(best).push(o);
      usedOtc[o.row] = true; o.usage = "Matched to a baseline line (baseline month " + best.baseMonth + ")";
    }
  });

  // how many cohorts (booked OTC orders) made up each baseline row last year? (same nearest-row assignment as the upcoming cohorts)
  const lastCount = new Map();
  otcAll.forEach(function (o) {
    if (o.dne || !o.booked || !o.actStart || o.total <= 0 || FY27_yearOf_(o.actStart) !== year - 1) return;
    const cands = (baseByAcctGroup[o.fullId + "|" + o.group] || []).filter(function (b) {
      return !b.isBOS && !b.isAdj && b.baseMonth && FY27_familiesCompatible_(b.family, o.family);
    });
    let best = null, bestD = Infinity;
    cands.forEach(function (b) {
      const d = Math.abs(FY27_monthDiff_(o.actStart, b.baseMonth));
      const tie = d === bestD && best && b.family === o.family && best.family !== o.family;
      if (d < bestD || tie) { best = b; bestD = d; }
    });
    if (best && bestD <= cfg.MATCH_TOLERANCE_MONTHS) lastCount.set(best, (lastCount.get(best) || 0) + 1);
  });

  /**
   * Credit type (New vs Renewal) is decided at the account + PRODUCT GROUP level:
   *  1. If the group already has a Tableau baseline line, the next booking is whatever Tableau
   *     column U ("Next Booking Type") says - normally Renewal.
   *  2. Otherwise (group not in Tableau) apply the 12-month rule from the group's first OTC booking:
   *     within 12 months = New, after = Renewal, never booked = New.
   * The basis is written next to the credit so every New is traceable.
   */
  function creditFor(fullId, group, month, baselineRow) {
    if (baselineRow && baselineRow.nextType) {
      return { credit: FY27_isNewType_(baselineRow.nextType) ? "New" : "Renewal", basis: "Tableau Next Booking Type (col U)" };
    }
    const sibs = (baseByAcctGroup[fullId + "|" + group] || []).filter(function (x) { return x.nextType && !x.isAdj; });
    if (sibs.length) {
      sibs.sort(function (x, y) { return x.baseMonth < y.baseMonth ? 1 : x.baseMonth > y.baseMonth ? -1 : 0; });
      return { credit: FY27_isNewType_(sibs[0].nextType) ? "New" : "Renewal", basis: "Same product group in Tableau (col U)" };
    }
    const first = history.firstByAccountGroup[fullId + "|" + group] || "";
    if (!first) return { credit: "New", basis: "First booking of this product group" };
    const age = FY27_monthDiff_(month, first);
    return { credit: age < cfg.NEW_CREDIT_MONTHS ? "New" : "Renewal", basis: "12-month rule: first booked " + first };
  }

  function sfAttrs(fullId) { return sfById[fullId] || {}; }

  function makeLine(partial) {
    const l = {
      accountNameWithOrg: "", studentOrgId: "", accountName: "", salesRep: "", customerType: "",
      fullId: "", rating: "", clientCategory: "", clientSubCategory: "", billingState: "",
      accountOwner: "", csm: "", parentAccount: "", billingCountry: "", parentAccountId: "",
      accountRecordType: "", productGroup: "", productName: "", rawProductName: "", forecastSource: "",
      priorBookingType: "", nextBookingType: "", adjustment: "", baselineMonth: "", bookingId: "", adjVariance: "",
      contractId: "", contractStart: "", contractEnd: "", forecastMonth: "", forecastQuarter: "",
      baselineAmount: 0, valueIfBooked: 0, forecastAmount: 0, earlyAmount: 0, baseRow: "", otcRow: "", slotMonth: "", baselineParts: null,
      estStudents: "", adjStudents: "", price: "", cohortNames: "", cohortCodes: "", priorCohorts: "",
      productCode: "", productType: "", modality: "", otcProgram: "", termMonths: "", reason: "", stage: "", timing: "", isManual: false, manualRow: "",
      bookingType: "", credit: "", creditBasis: "", status: "", expectation: "", weight: 1, weightedAmount: 0, otcEstimate: "", segment: "", flags: [], key: ""
    };
    for (const k in partial) l[k] = partial[k];
    return l;
  }

  function attrsFromBaseline(b) {
    const r = b.raw;
    return {
      accountNameWithOrg: FY27_str_(r["Account Name with Billing ID"]),
      studentOrgId: b.billingId,
      accountName: FY27_str_(r["Account Name"]),
      salesRep: FY27_str_(r["Sales Rep"]),
      customerType: FY27_str_(r["Customer Type"]),
      fullId: FY27_str_(r["FULL ID"]),
      rating: b.rating,
      clientCategory: FY27_str_(r["Client Category"]),
      clientSubCategory: FY27_str_(r["Client Sub-Category"]),
      billingState: FY27_str_(r["Billing State/Province"]),
      accountOwner: FY27_str_(r["Account Owner"]),
      csm: FY27_str_(r["Client Success Manager"]),
      parentAccount: FY27_str_(r["Parent Account"]),
      billingCountry: FY27_str_(r["Billing Country"]),
      parentAccountId: FY27_str_(r["Parent Account ID"]),
      accountRecordType: FY27_str_(r["Account Record Type"]),
      priorBookingType: b.priorType,
      nextBookingType: b.nextType,
      adjustment: b.isAdj ? "TRUE" : "FALSE",
      baselineMonth: b.baseMonth,
      bookingId: b.bookingId,
      baseRow: b.row,
      slotMonth: b.fcMonth
    };
  }

  function priorCohortsFor(b) {
    if (!b.baseMonth || b.isBOS) return "";
    const names = {};
    (otcByAcct[b.fullId] || []).forEach(function (o) {
      if (o.group === b.group && o.booked && o.actStart === b.baseMonth &&
          FY27_familiesCompatible_(b.family, o.family) && o.cohortName) names[o.cohortName] = true;
    });
    return Object.keys(names).join("; ");
  }

  function applyRatingAndAdj(line, b, otcIsRoster) {
    // returns nothing; mutates line.expectation / flags / forecastAmount
    const kind = ratingKind(b ? b.rating : line.rating);
    line.valueIfBooked = line.forecastAmount;
    if (b && b.isAdj && b.baseAmt > 0) {
      line.expectation = "Not Expected";
      line.forecastAmount = 0;
      line.reason = "Adjustment";
      line.flags.push("Positive adjustment: tagged not expected for this client");
    } else if (b && b.isAdj && b.baseAmt < 0) {
      line.expectation = "Not Expected";
      line.forecastAmount = 0;
      line.reason = "Adjustment";
      line.flags.push("Negative adjustment" + (b.fromAdjTab ? " (Adjustments tab)" : "") + ": in baseline, not forecast" +
        (cfg.ADJUSTMENT_MAX_ABS > 0 && Math.abs(b.baseAmt) > cfg.ADJUSTMENT_MAX_ABS
          ? " - LARGE (over $" + cfg.ADJUSTMENT_MAX_ABS.toLocaleString() + "): probably part of a booking total, review" : ""));
    }
    if (kind === "black" && line.bookingType === "Rebooking (assumed)" && line.status !== "Booked") {
      // teach-out: only cohorts that exist in OTC (rebookings with a cohort code) are expected to finish their term;
      // a baseline repeated "by assumption" is not evidence of one
      line.expectation = "Not Expected";
      line.forecastAmount = 0;
      line.reason = "Lost";
      line.flags.push("Black rating (teach-out): only existing OTC cohorts are forecast, baseline not repeated");
    } else if ((kind === "gray" || kind === "black") && line.bookingType === "Roster Chasing" && line.status !== "Booked") {
      line.expectation = "Not Expected";
      line.forecastAmount = 0;
      line.reason = "No Revenue This Term";
      line.flags.push((kind === "black" ? "Black" : "Gray") + " rating: no new cohorts expected, only rebookings");
    }
  }

  base.forEach(function (b) {
    const attrs = attrsFromBaseline(b);
    let matches = assigned.get(b) || [];
    // predicted additional cohorts: more upcoming cohorts than last year's booked cohorts -> the extras add value on top of the baseline
    let extras = [], extraNote = "", extraAvg = 0;
    const isFlatFee = (cfg.FLAT_FEE_GROUPS || []).some(function (g) { return g.toUpperCase() === b.group.toUpperCase(); });
    if (cfg.EXTRA_COHORTS && !isFlatFee && matches.length && b.baseAmt > 0 && !b.isAdj && !restrictedAccount(b.fullId)) {
      const lastN = lastCount.get(b) || 0;
      const countable = matches.filter(function (o) { return o.total > 0; });     // $0 placeholder rosters are not real cohorts
      if (lastN > 0 && countable.length > lastN) {
        const nExtra = countable.length - lastN;
        extraAvg = FY27_round2_(b.baseAmt / lastN);
        // extras: not-yet-booked first, first-time (roster chasing) cohorts first, latest month first
        const ranked = countable.slice().sort(function (x, y) {
          return (x.booked - y.booked) || (x.isRebooking - y.isRebooking) || (y.month < x.month ? -1 : y.month > x.month ? 1 : 0);
        });
        extras = ranked.slice(0, nExtra);
        matches = matches.filter(function (o) { return extras.indexOf(o) < 0; });
        extraNote = "Additional cohort: OTC expects " + (lastN + nExtra) + " cohorts vs " + lastN + " last year (+" + nExtra + " x $" + Math.round(extraAvg).toLocaleString() + " average cohort value)";
      }
    }
    // fewer upcoming cohorts than last year's booked cohorts (e.g. 4 now vs 5 last year): the baseline is scaled down to that share, so a Green account is not forecast at last year's full amount
    // for classes the contract no longer has. (More cohorts than last year are the "additional predicted cohorts" above.) Fixed fees (Med / Allied) are one fee, not per cohort.
    let target = b.baseAmt, scaleNote = "";
    if (cfg.SCALE_FOR_FEWER_COHORTS && (cfg.AMOUNT_BASIS || "otc") !== "otc" && !isFlatFee && matches.length && b.baseAmt > 0 && !b.isAdj) {
      const lastN = lastCount.get(b) || 0, nowN = matches.filter(function (o) { return o.total > 0; }).length;
      if (lastN > 0 && nowN > 0 && nowN < lastN) {
        target = FY27_round2_(b.baseAmt * nowN / lastN);
        scaleNote = "Fewer cohorts: OTC has " + nowN + " vs " + lastN + " last year, so the forecast is " + Math.round(nowN / lastN * 100) + "% of the baseline ($" + Math.round(target).toLocaleString() + " of $" + Math.round(b.baseAmt).toLocaleString() + ")";
      }
    }
    let otcDiffers = "";
    if (matches.length && b.baseAmt > 0 && cfg.MATCH_AMOUNT_BAND && !matches.some(function (o) { return o.booked; })) {
      const tot = matches.reduce(function (t, o) { return t + o.total; }, 0);
      if (tot < cfg.MATCH_AMOUNT_BAND[0] * target || tot > cfg.MATCH_AMOUNT_BAND[1] * target) {
        otcDiffers = "OTC cohort estimate $" + Math.round(tot).toLocaleString() + " is far from baseline $" + Math.round(b.baseAmt).toLocaleString() +
          " - baseline kept, check cohort / contract";
        matches = [];   // cohorts stay consumed (not re-added as OTC-only lines); baseline carries the forecast
      }
    }
    const prior = priorCohortsFor(b);
    const ceKey = b.fullId + "|" + b.group;
    const cEnd = contractEnd[ceKey] || "";
    const baseFlags = [];

    // baseline month incomplete?
    if (b.baseMonth && FY27_monthDiff_(b.baseMonth, actualsThrough) >= 0) {
      baseFlags.push("Baseline month " + b.baseMonth + " is not complete yet (actuals through " + FY27_addMonths_(actualsThrough, -1) + ")");
    }

    if (matches.length) {
      // one forecast line per OTC cohort order (month-accurate); baseline amount sits on the first line only
      matches.sort(function (x, y) { return x.month < y.month ? -1 : x.month > y.month ? 1 : 0; });
      let hasCode = false, hasNoCode = false;
      matches.forEach(function (o) { if (o.isRebooking) hasCode = true; else hasNoCode = true; });
      const bookingType = hasCode && hasNoCode ? "Mix" : hasCode ? "Rebooking" : "Roster Chasing";
      const otcEstTotal = matches.reduce(function (t, o) { return t + o.total; }, 0);
      // baseline $ lands on the line in the baseline's own forecast month (else the first line)
      let baseIdx = 0;
      matches.forEach(function (o, i) { if (o.month === b.fcMonth && baseIdx === 0 && i > 0) baseIdx = i; });
      if (matches[0].month === b.fcMonth) baseIdx = 0;
      matches.forEach(function (o, i) {
        const L = makeLine(attrs);
        L.productGroup = b.group;
        L.rawProductName = o.productName || b.productName;
        L.productName = FY27_canonProduct_(cfg, b.group, L.rawProductName, o.family);
        L.forecastSource = o.source === cfg.SOURCES.OTC2 ? cfg.SOURCES.TABLEAU + " + " + cfg.SOURCES.OTC2 : cfg.SOURCES.TABLEAU;
        L.contractId = o.contractId;
        L.contractStart = o.contractStart;
        L.contractEnd = o.contractEnd;
        L.forecastMonth = o.month;
        L.baselineAmount = i === baseIdx ? b.baseAmt : 0;
        L.bookingId = FY27_uniqJoin_([b.bookingId, o.bookingId]);
        L.estStudents = o.estStudents;
        L.price = o.price;
        L.cohortNames = o.cohortName;
        L.productCode = o.productCode; L.productType = o.productType; L.modality = o.modality; L.otcProgram = o.otcProgram; L.termMonths = o.termMonths;
        L.cohortCodes = o.cohortCode;
        L.priorCohorts = i === baseIdx ? prior : "";
        L.bookingType = bookingType;
        L.status = o.booked ? "Booked" : "Forecast";
        L.stage = o.booked ? "Submitted" : (o.isRebooking ? "Not needed" : "Not started");
        if (b.fcMonth && o.month) { const dm = FY27_monthDiff_(o.month, b.fcMonth); L.timing = dm < 0 ? "Early" : dm > 0 ? "Late" : "On time"; }
        // amount: actual if booked, else (trend-adjusted) students x price, else OTC total
        let amt = o.total;
        L.otcEstimate = o.total;
        const basis = cfg.AMOUNT_BASIS || "otc";
        if (!o.booked && basis !== "otc" && b.baseAmt > 0 && otcEstTotal > 0) {
          const k = basis === "baseline" ? target / otcEstTotal : Math.min(1, target / otcEstTotal);
          amt = FY27_round2_(o.total * k);
          if (k < 0.999 && i === baseIdx) {
            L.flags.push("Amount held to Tableau baseline: OTC cohorts $" + Math.round(otcEstTotal).toLocaleString() + " vs baseline $" + Math.round(target).toLocaleString());
          }
        } else if (!o.booked && basis === "otc") {
          const tr = history.ratio[o.fullId + "|" + o.group + "|" + o.family];
          if (cfg.USE_TREND && tr && Math.abs(tr.ratio - 1) >= cfg.TREND_MIN_DELTA && o.estStudents > 0 && o.price > 0) {
            const adj = Math.round(o.estStudents * tr.ratio);
            L.adjStudents = adj;
            amt = FY27_round2_(adj * o.price);
            L.flags.push("Cohort size trend-adjusted " + o.estStudents + " -> " + adj + " (history x" + FY27_round2_(tr.ratio) + " over " + tr.n + " cohorts)");
          }
        }
        L.forecastAmount = amt;
        const cr = creditFor(o.fullId, o.group, o.month, b);
        L.credit = cr.credit; L.creditBasis = cr.basis;
        L.expectation = o.booked ? "Captured" : "Expected";
        if (i === baseIdx) {
          baseFlags.forEach(function (f) { L.flags.push(f); });
          // Baseline includes adjustments (extra students, overages) that the OTC contract estimate does not
          if (scaleNote) L.flags.push(scaleNote);
          const delta = FY27_round2_(target - otcEstTotal);
          L.adjVariance = delta;
          if (Math.abs(delta) >= 1) {
            L.flags.push("Adjustment: baseline $" + Math.round(target).toLocaleString() + " vs OTC estimate $" +
              Math.round(otcEstTotal).toLocaleString() + " (" + (delta > 0 ? "+" : "-") + "$" + Math.abs(Math.round(delta)).toLocaleString() +
              (delta > 0 ? " added after the contract estimate" : " below the contract estimate") + ")");
          }
        }
        if (o.contractEnd && o.month && FY27_monthDiff_(o.month, o.contractEnd) > 0) {
          if (L.expectation === "Expected") L.expectation = cfg.PENDING_CATEGORY;   // contract pending, no review flag
        }
        applyRatingAndAdj(L, b, !o.booked);
        L.otcRow = o.row;
        lines.push(L);
      });
      extras.forEach(function (o) {
        const X = makeLine(attrs);
        X.productGroup = b.group; X.rawProductName = o.productName || b.productName; X.productName = FY27_canonProduct_(cfg, b.group, X.rawProductName, o.family);
        X.forecastSource = o.source === cfg.SOURCES.OTC2 ? cfg.SOURCES.OTC2 : cfg.SOURCES.OTC;
        X.contractId = o.contractId; X.contractStart = o.contractStart; X.contractEnd = o.contractEnd;
        X.forecastMonth = o.month;
        X.baselineAmount = 0;
        X.estStudents = o.estStudents; X.price = o.price; X.otcEstimate = o.total;
        X.cohortNames = o.cohortName; X.cohortCodes = o.cohortCode;
        X.productCode = o.productCode; X.productType = o.productType; X.modality = o.modality; X.otcProgram = o.otcProgram; X.termMonths = o.termMonths;
        X.bookingId = o.bookingId;
        X.bookingType = o.isRebooking ? "Rebooking" : "Roster Chasing";
        X.status = o.booked ? "Booked" : "Forecast";
        X.stage = o.booked ? "Submitted" : (o.isRebooking ? "Not needed" : "Not started");
        X.forecastAmount = o.booked ? o.total : Math.min(extraAvg, o.total);
        X.expectation = o.booked ? "Captured" : cfg.EXTRA_COHORT_CATEGORY;
        if (!o.booked) { X.weightOverride = cfg.EXTRA_COHORT_WEIGHT; X.segment = "Additional predicted cohort"; }
        X.flags.push(extraNote);
        applyRatingAndAdj(X, null, !o.booked);
        X.otcRow = o.row; o.usage = "Additional predicted cohort (own line, " + X.expectation + ")";
        lines.push(X);
      });
      writeback[b.row] = {
        contractId: matches.map(function (o) { return o.contractId; }).filter(Boolean).filter(function (v, i, a) { return a.indexOf(v) === i; }).join("; "),
        contractStart: matches[0].contractStart,
        contractEnd: matches[0].contractEnd,
        forecastMonthOtc: matches[0].month,
        price: matches[0].price,
        estStudents: matches.reduce(function (s, o) { return s + o.estStudents; }, 0),
        estAmount: matches.reduce(function (s, o) { return s + o.total; }, 0),
        bookingType: bookingType,
        productType: "",
        cohortNames: matches.map(function (o) { return o.cohortName; }).filter(Boolean).filter(function (v, i, a) { return a.indexOf(v) === i; }).join("; ")
      };
      return;
    }

    // No OTC cohort matched -> baseline-only line (assume rebooking at the same value)
    if (!b.fcMonth || FY27_yearOf_(b.fcMonth) !== year) return;
    const L = makeLine(attrs);
    L.productGroup = b.group;
    L.rawProductName = b.productName;
    let nameFamily = b.family;
    if (nameFamily === "Other") {   // a bare name ("Curriculum Plus"): the account's OTC cohorts in this group say RN or PN, when they all agree
      const fams = {};
      (otcByAcct[b.fullId] || []).forEach(function (o) { if (o.group === b.group && o.family !== "Other") fams[o.family] = true; });
      const ks = Object.keys(fams);
      if (ks.length === 1) nameFamily = ks[0];
    }
    L.productName = FY27_canonProduct_(cfg, b.group, b.productName, nameFamily);
    L.forecastSource = cfg.SOURCES.TABLEAU;
    L.forecastMonth = b.fcMonth;
    L.baselineAmount = b.baseAmt;
    L.forecastAmount = b.baseAmt;
    L.contractEnd = cEnd;
    L.bookingId = b.bookingId;
    L.priorCohorts = prior;
    L.bookingType = FY27_matchesAny_(b.productName, cfg.ROSTER_CHASING_PRODUCTS) ? "Roster Chasing" : "Rebooking (assumed)";
    L.status = "Forecast";
    L.stage = "Not started";
    L.expectation = "Expected";
    const cr0 = creditFor(b.fullId, b.group, b.fcMonth, b);
    L.credit = cr0.credit; L.creditBasis = cr0.basis;
    baseFlags.forEach(function (f) { L.flags.push(f); });
    if (b.adjNote) L.flags.push(b.adjNote);

    // why is there no cohort?
    if (otcDiffers && !b.isBOS && !b.isAdj) {
      L.flags.push(otcDiffers);
    } else if (b.isBOS) {
      L.flags.push("BOS billing ID - not in OTC; forecast from baseline only");
    } else if (b.isAdj) {
      if (b.adjReason) L.flags.push(b.adjReason);
    } else if (!otcByAcct[b.fullId]) {
      L.expectation = cfg.PENDING_CATEGORY;
    } else if (!cEnd) {
      L.expectation = cfg.PENDING_CATEGORY;
    } else if (FY27_monthDiff_(b.fcMonth, cEnd) > 0) {
      L.expectation = cfg.PENDING_CATEGORY;   // contract ended / not renewed yet: pending, not a review flag
    } else {
      L.flags.push("Contract covers " + b.fcMonth + " (ends " + cEnd + ") but no upcoming cohort in OTC - check");
    }
    // repeated by assumption, no OTC cohort behind it: At Risk (pending contracts keep their own status)
    if (cfg.AT_RISK_BASELINE_ONLY && L.expectation === "Expected" && !b.isBOS && !b.isAdj) L.expectation = cfg.AT_RISK_CATEGORY;
    // weight by segment (what share of this kind of line did the team keep in the backtest?)
    if (!b.isBOS && !b.isAdj && (L.expectation === cfg.AT_RISK_CATEGORY || L.expectation === cfg.PENDING_CATEGORY)) {
      const ended = !!(otcByAcct[b.fullId] && cEnd && FY27_monthDiff_(b.fcMonth, cEnd) > 0);
      const noContract = !otcByAcct[b.fullId] || !cEnd;
      const flatFee = (cfg.FLAT_FEE_GROUPS || []).some(function (g) { return g.toUpperCase() === b.group.toUpperCase(); });
      const facts = { group: b.group.toUpperCase(), rating: b.rating.toLowerCase(), ended: ended, noContract: noContract, covers: !ended && !noContract,
        flatFee: flatFee, overage: false, monthsSinceEnd: ended ? FY27_monthDiff_(b.fcMonth, cEnd) : 0 };
      const rules = cfg.AT_RISK_WEIGHT_RULES || [];
      for (let ri = 0; ri < rules.length; ri++) {
        const ru = rules[ri];
        if ((ru.group === undefined || ru.group.toUpperCase() === facts.group) && (ru.rating === undefined || ru.rating === facts.rating) &&
            (ru.ended === undefined || ru.ended === facts.ended) && (ru.noContract === undefined || ru.noContract === facts.noContract) &&
            (ru.covers === undefined || ru.covers === facts.covers) && (ru.flatFee === undefined || ru.flatFee === facts.flatFee) &&
            (ru.overage === undefined || ru.overage === facts.overage) &&
            (ru.endedMaxMonths === undefined || (facts.ended && facts.monthsSinceEnd <= ru.endedMaxMonths))) {
          L.weightOverride = ru.weight; L.segment = ru.name;
          break;
        }
      }
    }
    applyRatingAndAdj(L, b, false);
    // Med / Allied add-on next to the same client's flat fee: a one-time fee, not expected to repeat
    if (!b.isBOS && !b.isAdj && L.expectation !== "Not Expected") {
      const fMax = flatFeeMax[b.fullId + "|" + b.group] || 0;
      const isFlat = (cfg.FLAT_FEE_GROUPS || []).some(function (g) { return g.toUpperCase() === b.group.toUpperCase(); });
      if (isFlat && fMax > b.baseAmt && b.baseAmt < cfg.FLAT_FEE_OVERAGE_FRACTION * fMax) {
        L.expectation = "Not Expected"; L.reason = "Non-Recurring"; L.forecastAmount = 0; L.weightOverride = undefined; L.segment = "Med/Allied one-time add-on";
        L.flags.push("One-time add-on: $" + Math.round(b.baseAmt).toLocaleString() + " next to this client's $" + Math.round(fMax).toLocaleString() + " flat fee (" + b.group + ") - not expected to repeat");
      }
    }
    lines.push(L);
    writeback[b.row] = {
      contractId: "", contractStart: "", contractEnd: cEnd, forecastMonthOtc: "", price: "",
      estStudents: "", estAmount: "", bookingType: FY27_matchesAny_(b.productName, cfg.ROSTER_CHASING_PRODUCTS) ? "Roster Chasing" : "Rebooking (assumed)", productType: "", cohortNames: ""
    };
  });

  /* ---- 2. OTC cohorts with no baseline match -> own lines ---- */
  const excluded = { cohorts: 0, value: 0, accounts: {} };
  target.forEach(function (o) {
    if (usedOtc[o.row]) return;
    const sf = sfAttrs(o.fullId);
    const notInTableau = !tableauIds[o.fullId];
    if (notInTableau && !cfg.INCLUDE_NOT_IN_TABLEAU) {
      excluded.cohorts++; excluded.value += o.total; excluded.accounts[o.fullId] = true;
      o.usage = "Left out: account has no " + (year - 1) + " bookings (not in Tableau)";
      return;
    }
    const L = makeLine({
      accountNameWithOrg: (sf["Account Name"] || o.accountName) + (sf["Student Org Id"] ? " (" + sf["Student Org Id"] + ")" : ""),
      studentOrgId: FY27_str_(sf["Student Org Id"]),
      accountName: FY27_str_(sf["Account Name"] || o.accountName),
      fullId: FY27_str_(sf["FULL ID"] || o.fullId),
      rating: FY27_str_(ratingByFull[o.fullId] || (notInTableau ? sf["Rating"] : "")),
      clientCategory: FY27_str_(sf["Client Category"]),
      clientSubCategory: FY27_str_(sf["Client Sub-Category"]),
      billingState: FY27_str_(sf["Billing State/Province"]),
      accountOwner: FY27_str_(sf["Account Owner"]),
      csm: FY27_str_(sf["Client Success Manager"]),
      parentAccount: FY27_str_(sf["Parent Account"]),
      billingCountry: FY27_str_(sf["Billing Country"]),
      parentAccountId: FY27_str_(sf["Parent Account ID"]),
      accountRecordType: FY27_str_(sf["Account Record Type"]),
      productGroup: o.group, productName: FY27_canonProduct_(cfg, o.group, o.productName, o.family), rawProductName: o.productName,
      forecastSource: o.source === cfg.SOURCES.OTC2 ? cfg.SOURCES.OTC2 : cfg.SOURCES.OTC,
      contractId: o.contractId, contractStart: o.contractStart, contractEnd: o.contractEnd,
      forecastMonth: o.month, estStudents: o.estStudents, price: o.price, bookingId: o.bookingId,
      cohortNames: o.cohortName, cohortCodes: o.cohortCode,
      productCode: o.productCode, productType: o.productType, modality: o.modality, otcProgram: o.otcProgram, termMonths: o.termMonths,
      bookingType: o.isRebooking ? "Rebooking" : "Roster Chasing",
      status: o.booked ? "Booked" : "Forecast",
      stage: o.booked ? "Submitted" : (o.isRebooking ? "Not needed" : "Not started"),
      forecastAmount: o.total, otcEstimate: o.total,
      expectation: o.booked ? "Captured" : "Expected"
    });
    if (!o.booked && (cfg.ENROLLMENT_BASIS || "actual") === "actual" && o.price > 0) {
      // no baseline for this cohort: size it from what the same cohort ACTUALLY enrolled last time (OTC estimates are the rep's
      // expectation at signing); if the cohort is new, fall back to the account's actual-vs-estimate history
      const last = history.cohortLast[o.fullId + "|" + o.cohortName];
      const tr = history.ratio[o.fullId + "|" + o.group + "|" + o.family];
      if (last && last.month < o.month && last.final > 0) {
        L.adjStudents = last.final;
        L.forecastAmount = FY27_round2_(last.final * o.price);
        L.flags.push("Cohort size from last actual enrollment: " + last.final + " students (" + last.month + ") instead of OTC estimate " + o.estStudents);
      } else if (cfg.USE_TREND && tr && Math.abs(tr.ratio - 1) >= cfg.TREND_MIN_DELTA && o.estStudents > 0) {
        const adj = Math.round(o.estStudents * tr.ratio);
        L.adjStudents = adj;
        L.forecastAmount = FY27_round2_(adj * o.price);
        L.flags.push("Cohort size from account's actual-vs-estimate history: " + o.estStudents + " -> " + adj + " (x" + FY27_round2_(tr.ratio) + " over " + tr.n + " cohorts)");
      }
    }
    if (notInTableau) {
      const cr = creditFor(o.fullId, o.group, o.month, null);
      L.credit = cr.credit; L.creditBasis = cr.basis;
    } else {
      // account is in Tableau but this cohort has no baseline line: incremental, so new sales credit
      L.credit = "New"; L.creditBasis = "Cohort not in " + (year - 1) + " baseline: new sales credit";
    }
    L.flags.push(notInTableau
      ? "Not in Tableau (no " + (year - 1) + " actuals): new account or missing bookings - verify"
      : "No matching " + (year - 1) + " baseline for this cohort - new cohort or product");
    applyRatingAndAdj(L, null, !o.booked);
    if (notInTableau && cfg.NOT_IN_TABLEAU_ACTION === "zero" && !o.booked) {
      // a new account with no baseline-year bookings: its signed cohorts are known but unconfirmed, so $0 until the CSM turns them on
      L.valueIfBooked = L.forecastAmount;
      L.expectation = "Not Expected"; L.reason = "No Revenue This Term"; L.segment = "Not in Tableau (new account)";
      L.flags.push("New account (no " + (year - 1) + " bookings): $" + Math.round(L.valueIfBooked).toLocaleString() + " in OTC, forecast $0 until confirmed. If it is coming, type the amount in Forecast $");
      L.forecastAmount = 0;
    }
    // Existing account, but this program did not book last year -> do not add it for next year
    // Only FIRST-TIME cohorts (no cohort code) can be a dormant program: a cohort code exists only once the class has booked, so a coded
    // cohort is an existing class and the program is alive (e.g. Capital Idea PN, booked last week, has codes).
    if (cfg.EXCLUDE_UNBOOKED_PROGRAMS && !o.booked && !o.hasCode && !o.isRebooking && !notInTableau && !programActive(o.fullId, o.group, o.family)) {
      const last = history.lastByFamily[o.fullId + "|" + o.group + "|" + o.family];
      const noteBase = "No " + (year - 1) + " booking for this program (" + o.family + ")" + (last ? ", last booked " + last : "");
      if ((cfg.DORMANT_PROGRAM_ACTION || "weight") === "zero") {
        L.valueIfBooked = L.forecastAmount;
        L.expectation = "Not Expected";
        L.reason = "No Revenue This Term";
        L.segment = "Program not booked in " + (year - 1);
        L.forecastAmount = 0;
        L.flags.push(noteBase + " - first-time cohort: $" + Math.round(L.valueIfBooked).toLocaleString() + " in OTC, forecast $0 until confirmed. If the program is returning, type the amount in Forecast $");
      } else {
        // flag and weight down; a CSM decides
        L.expectation = cfg.AT_RISK_CATEGORY;
        L.weightOverride = cfg.DORMANT_PROGRAM_WEIGHT;
        L.segment = "Program not booked in " + (year - 1);
        L.flags.push(noteBase + " - first-time cohort, weighted down. CSM: confirm the program is running, or set Not Expected");
      }
    }
    L.otcRow = o.row;
    o.usage = "Own line (no baseline): " + (L.expectation === "Not Expected" ? "$0, Not Expected (" + (L.segment || L.reason) + ")" : L.expectation + " $" + Math.round(L.forecastAmount).toLocaleString());
    lines.push(L);
  });

  /* ---- 2-00. Pending Contract lines are weighted by the account's health rating ----
   * A contract that has ended (or is not in the billing system yet) says little about whether the client renews: signing can simply take longer. The
   * health rating is the better guide. Flat-fee groups (Med / Allied) keep their own weights. */
  const pendW = cfg.PENDING_WEIGHT_BY_RATING;
  if (pendW) {
    lines.forEach(function (L) {
      if (L.expectation !== cfg.PENDING_CATEGORY || L.isManual || L.forecastSource === cfg.SOURCES.CARRY || L.status === "Booked") return;
      if ((cfg.FLAT_FEE_GROUPS || []).indexOf(L.productGroup) >= 0 && !cfg.PENDING_RATING_INCLUDES_FLAT_FEE) return;
      const rk = FY27_str_(L.rating).toLowerCase();
      const w = pendW[rk] !== undefined ? pendW[rk] : pendW["default"];
      if (w === undefined) return;
      let seg = "Pending contract, " + (rk ? rk.charAt(0).toUpperCase() + rk.slice(1) : "no") + " rating", ww = w;
      const caps = cfg.PENDING_WEIGHT_CAP_BY_GROUP, cap = caps ? caps[FY27_str_(L.productGroup).toUpperCase()] : undefined;
      if (cap !== undefined && ww > cap) { ww = cap; seg += ", capped at " + Math.round(cap * 100) + "% for " + L.productGroup; }
      const aged = cfg.PENDING_FLAT_FEE_AGED;
      if (aged && (cfg.FLAT_FEE_GROUPS || []).indexOf(L.productGroup) >= 0) {
        const m = FY27_pendingAge_(L).months;
        if (m !== "" && m >= aged.months && ww > aged.weight) { ww = aged.weight; seg += ", flat fee ended " + aged.months + "+ months before"; }
      }
      L.weightOverride = ww;
      L.segment = seg;
    });
  }
  /* ---- 2-00b. Black accounts are gone: nothing that has not booked is expected ---- */
  if (cfg.BLACK_ACCOUNTS_GONE) {
    lines.forEach(function (L) {
      if (FY27_str_(L.rating).toLowerCase() !== "black" || L.isManual || L.status === "Booked" || L.expectation === "Not Expected") return;
      L.expectation = "Not Expected";
      L.forecastAmount = 0;
      L.weightOverride = undefined;
      L.reason = "Lost";
      L.segment = "Black rating: account is gone";
      L.flags.push("Black rating: account is gone, nothing expected (Gray accounts are the teach-outs)");
    });
  }
  /* ---- 2-00b2. Gray (teach-out) accounts: only rebookings of existing cohorts and booked orders; roster chasing is zeroed ---- */
  if (cfg.GRAY_ZERO_ROSTER_CHASING) {
    lines.forEach(function (L) {
      const rk = FY27_str_(L.rating).toLowerCase();
      if ((rk !== "gray" && rk !== "grey") || L.isManual || L.status === "Booked" || L.expectation === "Not Expected" || L.forecastSource === cfg.SOURCES.CARRY) return;
      if (L.bookingType === "Rebooking") return;                                   // backed by an OTC cohort with a cohort code
      if (cfg.GRAY_KEEP_PENDING && L.expectation === cfg.PENDING_CATEGORY) return;
      L.valueIfBooked = L.valueIfBooked || L.forecastAmount;
      L.expectation = "Not Expected";
      L.forecastAmount = 0;
      L.weightOverride = undefined;
      L.reason = "No Revenue This Term";
      L.stage = "";
      L.segment = "Gray teach-out: roster chasing zeroed";
      L.flags.push("Gray (teach-out) account: only rebookings of existing cohorts are forecast; this line has no OTC rebooking behind it, so it is zeroed (roster chasing)");
    });
  }
  /* ---- 2-00c. A line with no product group is in the totals but under no product line on the Dashboard: flag it ---- */
  lines.forEach(function (L) {
    if (FY27_str_(L.productGroup).trim() !== "" || L.expectation === "Not Expected" && !(FY27_num_(L.forecastAmount) > 0)) return;
    L.flags.push("No product group: this line counts in the totals but sits under no product line (Dashboard, product-group cuts). Fill in the Product Group on its OTC / Tableau row, or set it Not Expected if it is not real");
  });
  // OTC estimate per baseline row (for the Baseline Review suggestions)
  const otcEstByRow = {};
  lines.forEach(function (L) { if (L.baseRow !== "" && L.baselineAmount > 0 && L.otcEstimate !== "" && L.otcEstimate !== undefined) otcEstByRow[L.baseRow] = Number(L.otcEstimate) || 0; });

  /* ---- 2-0. Baseline tagged "one-time": stays in the baseline, never forecast ---- */
  if (Object.keys(oneTimeRows).length) {
    lines.forEach(function (L) {
      const b = oneTimeRows[L.baseRow];
      if (!b || L.isManual || L.segment === "Additional predicted cohort") return;
      L.valueIfBooked = L.valueIfBooked || L.forecastAmount;
      L.forecastAmount = 0; L.expectation = "Not Expected"; L.reason = "Non-Recurring"; L.weightOverride = undefined; L.stage = "";
      L.flags.push("Baseline tag: " + b.tag + (b.tagComment ? " - " + b.tagComment : ""));
    });
  }

  /* ---- 2-. Active iHP accounts: the maintained iHP account list is the reference for the iHP product group ----
   * When the "iHP Active Accounts" tab has rows, an iHP line (baseline-driven or OTC-only) whose account is not on that list is dropped entirely:
   * it is not forecast, not shown, and not counted. Manual add-ons and carry-ins are never dropped. No rows = rule off. */
  let ihpPay = { ids: {}, names: {} };
  const ihpIgnored = { active: false, activeAccounts: 0, lines: 0, baseline: 0, forecast: 0, accounts: 0, top: [], notFound: [], items: [] };
  (function () {
    const rowsIn = (input.ihpActive || []).filter(function (r) { return FY27_str_(FY27_pick_(r, ["Business Org Account ID", "Full ID"])) || FY27_str_(FY27_pick_(r, ["Student Org Account ID", "Student Org ID"])) || FY27_str_(r["Account"]); });
    if (!rowsIn.length) return;
    const ids = {}, names = {};
    ihpPay = { ids: {}, names: {} };
    rowsIn.forEach(function (r) {
      const pm = FY27_str_(FY27_pick_(r, ["Payment Method"]));
      if (pm) {
        [FY27_id15_(FY27_pick_(r, ["Business Org Account ID", "Full ID"])), FY27_id15_(FY27_pick_(r, ["Student Org Account ID", "Student Org ID"])), FY27_id15_(FY27_idFromUrl_(r["Account Link"]))]
          .forEach(function (k) { if (k) ihpPay.ids[k] = pm; });
        if (FY27_nameKey_(r["Account"])) ihpPay.names[FY27_nameKey_(r["Account"])] = pm;
      }
      const f = FY27_id15_(FY27_pick_(r, ["Business Org Account ID", "Full ID"])) || FY27_id15_(FY27_idFromUrl_(r["Account Link"]));
      const s = FY27_id15_(FY27_pick_(r, ["Student Org Account ID", "Student Org ID"])), n = FY27_nameKey_(r["Account"]);
      if (f) ids[f] = true; if (s) ids[s] = true; if (n) names[n] = true;
    });
    // which accounts on the list were never found in the data (a name or ID that does not match is the usual reason an active account would be dropped)
    const known = { ids: {}, names: {} };
    const learn = function (full, org, name) { if (full) known.ids[FY27_id15_(full)] = true; if (org) known.ids[FY27_id15_(org)] = true; if (name) known.names[FY27_nameKey_(name)] = true; };
    base.forEach(function (b) { learn(b.fullId, b.billingId, b.raw["Account Name"]); });
    otcAll.forEach(function (o) { learn(o.fullId, "", o.accountName); });
    ihpIgnored.notFound = [];
    rowsIn.forEach(function (r) {
      const nm = FY27_str_(r["Account"]); if (!nm) return;
      const f = FY27_id15_(FY27_pick_(r, ["Business Org Account ID", "Full ID"])) || FY27_id15_(FY27_idFromUrl_(r["Account Link"]));
      const s = FY27_id15_(FY27_pick_(r, ["Student Org Account ID", "Student Org ID"]));
      if (!(f && known.ids[f]) && !(s && known.ids[s]) && !known.names[FY27_nameKey_(nm)]) ihpIgnored.notFound.push(nm);
    });
    const groups = cfg.IHP_ACTIVE_GROUPS || [];
    ihpIgnored.active = true;
    ihpIgnored.activeAccounts = Object.keys(ids).length;
    const byAcct = {};
    const kept = [];
    lines.forEach(function (L) {
      if (groups.indexOf(L.productGroup) < 0 || ids[FY27_id15_(L.fullId)] || ids[FY27_id15_(L.studentOrgId)] || names[FY27_nameKey_(L.accountName)]) { kept.push(L); return; }
      ihpIgnored.lines++; ihpIgnored.baseline += L.baselineAmount; ihpIgnored.forecast += L.forecastAmount;
      if (L.baselineAmount) ihpIgnored.items.push({ slot: L.slotMonth || L.forecastMonth, amount: L.baselineAmount, account: L.accountName, fullId: L.fullId, csm: L.csm, group: L.productGroup, rating: L.rating });
      const k = L.accountName || L.fullId;
      byAcct[k] = (byAcct[k] || 0) + L.baselineAmount;
    });
    lines = kept;
    ihpIgnored.accounts = Object.keys(byAcct).length;
    ihpIgnored.baseline = FY27_round2_(ihpIgnored.baseline); ihpIgnored.forecast = FY27_round2_(ihpIgnored.forecast);
    ihpIgnored.top = Object.keys(byAcct).sort(function (a, b) { return byAcct[b] - byAcct[a]; }).slice(0, 10).map(function (k) { return { account: k, baseline: FY27_round2_(byAcct[k]) }; });
  })();

  lines.forEach(function (L) {
    const b = baseAll.filter(function (x) { return x.row === L.baseRow; })[0];
    if (b && b.tag && b.tagAction === "note") L.flags.push("FYI: baseline tag: " + b.tag + (b.tagComment ? " - " + b.tagComment : ""));
  });

  /* ---- 2a. Booked early: a cohort for the forecast year that was already booked while it is still the year before ----
   * The team credits a booking to the month it is signed, so an order that is already booked in the year before the forecast year is a
   * prior-year booking (it shows as Captured in that year's forecast). It stays on its baseline line - the baseline slot is still in the
   * forecast year - but carries $0 here so it is not counted twice. Only while "now" is before the forecast year: once the year has
   * started, booked orders are real bookings of the year and this rule switches itself off. */
  const earlyBooked = { lines: 0, value: 0, active: false, onlyLines: 0, onlyValue: 0, dropped: [] };
  if (cfg.EARLY_BOOKED_TREATMENT === "prior_year" && now.getFullYear() < year) {
    earlyBooked.active = true;
    const keep = [];
    lines.forEach(function (L) {
      if (L.isManual || L.expectation !== "Captured" || !(L.forecastAmount > 0) || FY27_yearOf_(L.forecastMonth) !== year) { keep.push(L); return; }
      earlyBooked.lines++; earlyBooked.value += L.forecastAmount;
      if (!(L.baselineAmount > 0)) {
        if (L.otcRow && otcByRowKey[L.otcRow]) otcByRowKey[L.otcRow].usage = "Booked early in the prior year (counted there; not a line here)";
        // an OTC cohort with no baseline slot to hold: nothing is forecast, so it is not a line at all. Kept in the totals and the monthly coverage only.
        earlyBooked.onlyLines++; earlyBooked.onlyValue += L.forecastAmount;
        earlyBooked.dropped.push({ month: L.forecastMonth, amount: L.forecastAmount, account: L.accountName, productGroup: L.productGroup, productName: L.productName, cohort: L.cohortNames });
        return;
      }
      L.flags.push("Booked early: $" + Math.round(L.forecastAmount).toLocaleString() + " was signed in " + (year - 1) + " and counts in " + (year - 1) + " bookings, so $0 here (baseline stays)");
      if (L.otcRow && otcByRowKey[L.otcRow]) otcByRowKey[L.otcRow].usage = "Booked early in the prior year ($0 here; the baseline slot stays)";
      L.earlyAmount = L.forecastAmount;
      L.forecastAmount = 0; L.valueIfBooked = L.valueIfBooked || L.earlyAmount;
      L.expectation = "Not Expected"; L.reason = cfg.EARLY_BOOKED_REASON; L.stage = ""; L.weightOverride = undefined;
      keep.push(L);
    });
    lines = keep;
    earlyBooked.value = FY27_round2_(earlyBooked.value); earlyBooked.onlyValue = FY27_round2_(earlyBooked.onlyValue);
  }

  /* ---- 2a2. Student-pay / hybrid iHP accounts: FYI only ----
   * Students buy through the term and the booking follows the month after the purchases, so part of the value can land one month later (as it did last year).
   * Nothing is split ahead of time: the forecast month and amount are untouched; the line just says so. The payment method comes from the "Payment Method"
   * column of the iHP list tab. FYI notes are not added to the Review list. */
  const ihpSplit = { lines: 0, value: 0 };
  lines.forEach(function (L) {
    if (L.isManual || (cfg.IHP_ACTIVE_GROUPS || []).indexOf(L.productGroup) < 0) return;
    const pm = ihpPay.ids[FY27_id15_(L.fullId)] || ihpPay.ids[FY27_id15_(L.studentOrgId)] || ihpPay.names[FY27_nameKey_(L.accountName)] || "";
    if (!pm || !FY27_matchesAny_(pm, cfg.IHP_SPLIT_PAYMENT)) return;
    L.flags.push("FYI: " + pm.split(",")[0] + " - bookings usually split over two months (the month after the purchases), so part of this value can land in the next month");
    ihpSplit.lines++; ihpSplit.value += L.forecastAmount;
  });
  ihpSplit.value = FY27_round2_(ihpSplit.value);

  /* ---- 2b. Manual add-ons (the "Manual Add-Ons" tab): lines the data does not know about ---- */
  const manualResults = [];
  const firstBaseByFull = {}, firstBaseByBilling = {}, sfByOrg = {};
  base.forEach(function (b) {
    if (b.fullId && !firstBaseByFull[b.fullId]) firstBaseByFull[b.fullId] = b;
    if (b.billingId && !firstBaseByBilling[b.billingId]) firstBaseByBilling[b.billingId] = b;
  });
  (input.salesforce || []).forEach(function (r) { const o2 = FY27_str_(r["Student Org Id"]); if (o2 && !sfByOrg[o2]) sfByOrg[o2] = r; });
  (input.manual || []).forEach(function (r) {
    const idRaw = FY27_str_(FY27_pick_(r, ["Full ID", "FULL ID"])) || FY27_str_(r["Student Org ID"]);
    const month = FY27_monthInYear_(r["Forecast Month"], year);
    const amtRaw = FY27_str_(r["Amount"]);
    const group = FY27_str_(r["Product Group"]);
    if (!idRaw && !FY27_str_(r["Account Name"]) && !month && amtRaw === "" && !group) return;       // blank row
    const problems = [];
    if (!idRaw && !FY27_str_(r["Account Name"])) problems.push("Full ID, Student Org ID or Account Name needed");
    if (!month) problems.push("Forecast Month missing");
    else if (FY27_yearOf_(month) !== year) problems.push("Forecast Month must be in " + year);
    if (amtRaw === "" || !/\d/.test(amtRaw)) problems.push("Amount missing");
    if (!group) problems.push("Product Group missing");
    if (problems.length) { manualResults.push({ row: r.__row, status: "NOT ADDED: " + problems.join("; ") }); return; }
    const id15 = FY27_id15_(idRaw);
    const b0 = firstBaseByFull[id15] || firstBaseByBilling[idRaw] || null;
    const sf0 = sfById[id15] || sfByOrg[idRaw] || null;
    let attrs = {};
    if (b0) attrs = attrsFromBaseline(b0);
    else if (sf0) attrs = {
      accountNameWithOrg: FY27_str_(sf0["Account Name"]) + (sf0["Student Org Id"] ? " (" + sf0["Student Org Id"] + ")" : ""), studentOrgId: FY27_str_(sf0["Student Org Id"]),
      accountName: FY27_str_(sf0["Account Name"]), fullId: FY27_str_(sf0["FULL ID"]), rating: FY27_str_(sf0["Rating"]), clientCategory: FY27_str_(sf0["Client Category"]),
      clientSubCategory: FY27_str_(sf0["Client Sub-Category"]), billingState: FY27_str_(sf0["Billing State/Province"]), accountOwner: FY27_str_(sf0["Account Owner"]),
      csm: FY27_str_(sf0["Client Success Manager"]), parentAccount: FY27_str_(sf0["Parent Account"]), billingCountry: FY27_str_(sf0["Billing Country"]),
      parentAccountId: FY27_str_(sf0["Parent Account ID"]), accountRecordType: FY27_str_(sf0["Account Record Type"])
    };
    const M = makeLine(attrs);
    // a manual line is not tied to a baseline row
    M.baselineMonth = ""; M.bookingId = ""; M.priorBookingType = ""; M.nextBookingType = ""; M.adjustment = "FALSE";
    if (!b0 && !sf0) { M.fullId = idRaw; }
    if (FY27_str_(r["Account Name"])) M.accountName = FY27_str_(r["Account Name"]);
    if (FY27_str_(r["CSM"])) M.csm = FY27_str_(r["CSM"]);
    M.productGroup = group; M.productName = FY27_str_(r["Product Name"]);
    M.forecastSource = cfg.SOURCES.MANUAL;
    M.forecastMonth = month;
    M.forecastAmount = FY27_num_(amtRaw);
    M.valueIfBooked = M.forecastAmount;
    const catLc = FY27_str_(r["Forecast Category"]).toLowerCase();
    M.expectation = (cfg.CATEGORIES || []).filter(function (c) { return c.toLowerCase() === catLc; })[0] || "Expected";
    M.status = M.expectation === "Captured" ? "Booked" : "Forecast";
    M.bookingType = FY27_str_(r["Booking Type"]) || "Manual add-on";
    M.reason = M.expectation === "Not Expected" ? FY27_str_(r["Not Expected Reason"]) : "";
    M.stage = M.expectation === "Not Expected" ? "" : (FY27_str_(r["Roster Stage"]) || (M.status === "Booked" ? "Submitted" : "Not started"));
    M.segment = "Manual add-on";
    M.isManual = true; M.manualRow = r.__row;
    M.flags.push("Manual add-on" + (FY27_str_(r["Comment"]) ? ": " + FY27_str_(r["Comment"]) : ""));
    lines.push(M);
    manualResults.push({ row: r.__row, status: (b0 || sf0) ? "Added" : "Added (ID not found in the data - check it)" });
  });

  /* ---- 2c. Link to the current prior-year forecast (the Nov/Dec tab) ----
   * Open lines whose forecast month the CSMs have already pushed into the forecast year are carried in. A pushed line replaces an
   * unconfirmed OTC-only line for the same account and group within the match window (so it is not counted twice); otherwise it is added.
   * Lines still dated in the prior year and not booked are only counted as carry-in at CARRY_OPEN_SLIP_RATE (the share expected to slip). */
  const carryStats = { rows: 0, pushedLines: 0, pushedValue: 0, replaced: 0, added: 0, openLines: 0, openValue: 0, slipLines: 0, slipValue: 0, skipped: 0, duplicateWarnings: 0 };
  (input.carry || []).forEach(function (r) {
    const catRaw = FY27_str_(FY27_pick_(r, ["Forecast Category"]));
    const catLc = catRaw.toLowerCase();
    const amount = FY27_num_(FY27_pick_(r, ["Forecast Amount"]));
    const month = FY27_monthKey_(FY27_pick_(r, ["Forecast Month"]));
    if (!month || !(amount > 0)) return;
    carryStats.rows++;
    if (catLc.indexOf("captured") === 0 || catLc.indexOf("not expected") === 0) return;   // booked in the prior year, or not expected
    const mapped = catLc.indexOf("risk") === 0 ? "At Risk" : catLc.indexOf("pending") === 0 ? "Pending Contract" : "Expected";
    let useMonth = "", useAmount = amount, cat = mapped, why = "";
    if (FY27_yearOf_(month) === year) {
      useMonth = month; why = "Pushed from the " + (year - 1) + " forecast (was " + (FY27_monthKey_(FY27_pick_(r, ["Baseline Month"])) || "Nov/Dec " + (year - 1)) + ")";
      carryStats.pushedLines++; carryStats.pushedValue += amount;
    } else if (FY27_yearOf_(month) === year - 1) {
      carryStats.openLines++; carryStats.openValue += amount;
      if (!(cfg.CARRY_OPEN_SLIP_RATE > 0)) return;
      useMonth = year + "-" + FY27_pad2_(cfg.CARRY_OPEN_SLIP_MONTH || 1); useAmount = FY27_round2_(amount * cfg.CARRY_OPEN_SLIP_RATE); cat = "At Risk";
      why = "Open " + (year - 1) + " line (" + month + ") assumed " + Math.round(cfg.CARRY_OPEN_SLIP_RATE * 100) + "% to slip into " + useMonth;
      carryStats.slipLines++; carryStats.slipValue += useAmount;
    } else return;
    const id15 = FY27_id15_(FY27_pick_(r, ["Account Full ID", "Full ID"]));
    const group = FY27_str_(FY27_pick_(r, ["Product Group"]));
    const note = FY27_str_(FY27_pick_(r, ["Latest Comment"])).replace(/\s+/g, " ").slice(0, 140);
    // an OTC-only, unconfirmed line for the same account and group is the same cohort: upgrade it instead of adding a second line
    let twin = null;
    lines.forEach(function (L) {
      if (twin || L.isManual || L.status !== "Forecast" || L.baselineAmount > 0 || L.carryUsed) return;
      if (FY27_id15_(L.fullId) !== id15 || L.productGroup !== group) return;
      if (Math.abs(FY27_monthDiff_(L.forecastMonth, useMonth)) > cfg.MATCH_TOLERANCE_MONTHS) return;
      twin = L;
    });
    if (twin) {
      twin.carryUsed = true;
      twin.forecastAmount = useAmount; twin.valueIfBooked = useAmount; twin.expectation = cat; twin.weightOverride = undefined;
      twin.segment = "Pushed from " + (year - 1); twin.reason = ""; if (!twin.stage || twin.stage === "") twin.stage = "Not started";
      twin.flags.push(why + (note ? " - " + note : "") + " (replaces the OTC-only estimate)");
      carryStats.replaced++;
      return;
    }
    const b0 = firstBaseByFull[id15] || firstBaseByBilling[FY27_str_(FY27_pick_(r, ["Student Org ID"]))] || null;
    const sf0 = sfById[id15] || sfByOrg[FY27_str_(FY27_pick_(r, ["Student Org ID"]))] || null;
    let attrs = {};
    if (b0) attrs = attrsFromBaseline(b0);
    else if (sf0) attrs = {
      accountNameWithOrg: FY27_str_(sf0["Account Name"]) + (sf0["Student Org Id"] ? " (" + sf0["Student Org Id"] + ")" : ""), studentOrgId: FY27_str_(sf0["Student Org Id"]),
      accountName: FY27_str_(sf0["Account Name"]), fullId: FY27_str_(sf0["FULL ID"]), rating: FY27_str_(sf0["Rating"]), clientCategory: FY27_str_(sf0["Client Category"]),
      csm: FY27_str_(sf0["Client Success Manager"]), parentAccount: FY27_str_(sf0["Parent Account"])
    };
    const C = makeLine(attrs);
    C.baselineMonth = ""; C.bookingId = ""; C.priorBookingType = ""; C.nextBookingType = ""; C.adjustment = "FALSE";
    if (!b0 && !sf0) C.fullId = id15;
    if (!C.studentOrgId) C.studentOrgId = FY27_str_(FY27_pick_(r, ["Student Org ID"]));
    if (!C.accountName) C.accountName = FY27_str_(FY27_pick_(r, ["Account Name"]));
    if (!C.csm) C.csm = FY27_str_(FY27_pick_(r, ["Current CSM"]));
    if (!C.rating) C.rating = FY27_str_(FY27_pick_(r, ["Health Rating"]));
    C.productGroup = group; C.productName = FY27_str_(FY27_pick_(r, ["Product"]));
    C.forecastSource = cfg.SOURCES.CARRY; C.forecastMonth = useMonth;
    C.forecastAmount = useAmount; C.valueIfBooked = useAmount; C.expectation = cat; C.status = "Forecast";
    C.bookingType = FY27_str_(FY27_pick_(r, ["Booking Type"])) || "Renewal"; C.stage = "Not started"; C.segment = "Pushed from " + (year - 1);
    C.flags.push(why + (note ? " - " + note : ""));
    const dup = lines.some(function (L) {
      return !L.isManual && FY27_id15_(L.fullId) === id15 && L.productGroup === group && L.forecastAmount > 0 && Math.abs(FY27_monthDiff_(L.forecastMonth, useMonth)) <= cfg.MATCH_TOLERANCE_MONTHS;
    });
    if (dup) { C.flags.push("CHECK: this account/product group already has a forecast line within " + cfg.MATCH_TOLERANCE_MONTHS + " months - make sure it is not counted twice"); carryStats.duplicateWarnings++; }
    lines.push(C);
    carryStats.added++;
  });
  carryStats.pushedValue = FY27_round2_(carryStats.pushedValue); carryStats.openValue = FY27_round2_(carryStats.openValue); carryStats.slipValue = FY27_round2_(carryStats.slipValue);

  /* ---- 2d. Sales credit (New Logo / Cross Sell / Renewal) ----
   * Lines tied to a baseline row take the credit Tableau says the next booking will get. Everything else (cohorts with no baseline, additional cohorts, carry-ins,
   * manual add-ons) follows the 12 / 18 month policy from the account's booking history (Tableau crosstab + baseline). */
  if (cfg.TAG_CREDIT) {
    const billToFull = {};
    base.forEach(function (b) { if (b.billingId && b.fullId) billToFull[FY27_id15_(b.billingId)] = b.fullId; });
    (input.salesforce || []).forEach(function (r) { const bo = FY27_id15_(r["Student Org Id"]), fu = FY27_id15_(r["FULL ID"]); if (bo && fu && !billToFull[bo]) billToFull[bo] = fu; });
    const creditEvents = FY27_buildCreditEvents_(input.history, baseAll, billToFull, otcAll, cfg);
    const baseByRowC = {};
    baseAll.forEach(function (b) { baseByRowC[b.row] = b; });
    lines.forEach(function (L) {
      const b = L.baseRow !== "" ? baseByRowC[L.baseRow] : null;
      if (L.isManual && (cfg.BOOKING_TYPES || []).indexOf(L.bookingType) >= 0) { L.credit = L.bookingType; L.creditBasis = "Chosen on the Manual Add-Ons tab"; return; }
      if (b && L.segment !== "Additional predicted cohort" && !L.isManual) {
        L.credit = FY27_creditLabel_(b.nextType) || "Renewal"; L.creditBasis = "Tableau Next Booking Type";
        return;
      }
      const acct = FY27_id15_(L.fullId) || ("B:" + FY27_id15_(L.studentOrgId));
      const c = FY27_creditFor_(creditEvents, acct, L.productGroup, L.forecastMonth, cfg);
      L.credit = c.credit; L.creditBasis = c.basis;
    });
  }

  /* ---- 3. Group detail lines: one row per account x billing org x product group x month x credit x status ---- */
  if (!cfg.TAG_CREDIT) lines.forEach(function (d) { d.credit = ""; d.creditBasis = ""; });
  const detail = lines;
  const weightOf = function (L) {
    if (L.expectation === "Not Expected") return 0;
    if (L.weightOverride !== undefined) return L.weightOverride;
    const w = cfg.WEIGHTS && cfg.WEIGHTS[L.expectation];
    return w === undefined ? 1 : w;
  };
  detail.forEach(function (d) { d.weight = weightOf(d); d.weightedAmount = FY27_round2_(d.forecastAmount * d.weight); });
  const groups = {};
  const order = [];
  detail.forEach(function (d) {
    d.forecastQuarter = FY27_quarterOf_(d.forecastMonth);
    // COMBINE_GROUPS (Med, Allied Health, iHP) are booked per product group, not per product: every category of the group in a month is one line
    const flat = !d.isManual && (cfg.COMBINE_GROUPS || cfg.FLAT_FEE_GROUPS || []).indexOf(d.productGroup) >= 0;
    const gk = [FY27_id15_(d.fullId), d.studentOrgId, d.productGroup, d.forecastMonth, d.credit, d.status, flat ? "" : d.expectation, d.isManual ? "M" + d.manualRow : ""].join("|");
    if (!groups[gk]) { groups[gk] = []; order.push(gk); }
    groups[gk].push(d);
  });
  const grouped = order.map(function (gk) {
    const parts = groups[gk];
    const L = FY27_mergeLines_(parts, makeLine);
    const cats = {};
    parts.forEach(function (p) { cats[p.expectation] = (cats[p.expectation] || 0) + (Number(p.forecastAmount) || 0); });
    const names = Object.keys(cats);
    if (names.length > 1) {
      // categories combined into one line: the one carrying the most dollars names the line; the weight stays the blend of the parts
      names.sort(function (a, b) { return cats[b] - cats[a]; });
      L.expectation = names[0];
      L.flags.push("Combined by product group: " + names.map(function (n) { return n + " $" + Math.round(cats[n]).toLocaleString(); }).join(", "));
    }
    return L;
  });

  /* ---- 4. Apply manual overrides (keyed on the grouped line so they survive refreshes) ---- */
  // The key must not change when a data refresh changes a line's category, so it holds account, product group, month and booked-or-not only;
  // rows that share it are numbered in a fixed order (largest first).
  const keyCount = {};
  // numbered by things that do not move when a refresh or a rule changes an amount (product, baseline month, cohort, booking id); amount is the last tie-break only
  const cmp = function (x, y) { return x < y ? -1 : x > y ? 1 : 0; };
  grouped.slice().sort(function (a, b) {
    return cmp(a.rawProductName || a.productName, b.rawProductName || b.productName) || cmp(a.baselineMonth, b.baselineMonth) || cmp(a.cohortNames, b.cohortNames) || cmp(a.cohortCodes, b.cohortCodes) ||
      cmp(a.bookingType, b.bookingType) || cmp(a.bookingId, b.bookingId) || cmp(b.forecastAmount, a.forecastAmount);
  }).forEach(function (L) {
    const base = [FY27_id15_(L.fullId), L.studentOrgId, L.productGroup, L.forecastMonth, L.status, L.isManual ? "M" + L.manualRow : ""].join("|");
    keyCount[base] = (keyCount[base] || 0) + 1;
    L.key = base + "|" + keyCount[base];
  });
  const lineKeys = {};
  grouped.forEach(function (L) { lineKeys[L.key] = true; });
  const ovByKey = {};
  (input.overrides || []).forEach(function (r) {
    const k = FY27_str_(r["Line Key"]);
    if (k) ovByKey[k] = r;
  });
  let overridesApplied = 0;
  const overrideStatus = {};      // key -> "Applied" | "Not found"
  Object.keys(ovByKey).forEach(function (k) {
    const o = ovByKey[k];
    const has = ["Override Amount", "Override Month", "Forecast Category", "Not Expected Reason", "Roster Stage", "CSM Override", "Comment"].some(function (f) { return FY27_str_(o[f]) !== ""; }) || FY27_bool_(o["Exclude"]);
    if (has) overrideStatus[k] = lineKeys[k] ? "Applied" : "Not found";
  });
  grouped.forEach(function (L) {
    L.calc = { csm: L.csm, month: L.forecastMonth, amount: L.forecastAmount, category: L.expectation, reason: L.reason, stage: L.stage };   // what the engine says before any CSM change
    const ov = ovByKey[L.key];
    if (!ov) return;
    const exclude = FY27_bool_(ov["Exclude"]);
    const amt = FY27_str_(ov["Override Amount"]);
    const mo = FY27_monthInYear_(ov["Override Month"], year);
    const catRaw = FY27_str_(ov["Forecast Category"]).toLowerCase();
    const cat = (cfg.CATEGORIES || []).filter(function (c) { return c.toLowerCase() === catRaw; })[0] || "";
    const reasonRaw = FY27_str_(ov["Not Expected Reason"]);
    const stageRaw = FY27_str_(ov["Roster Stage"]);
    const csmRaw = FY27_str_(ov["CSM Override"]);
    if (!exclude && amt === "" && !mo && !cat && !reasonRaw && !stageRaw && !csmRaw) {
      if (FY27_str_(ov["Comment"])) L.flags.push("Note: " + FY27_str_(ov["Comment"]));       // a comment alone is shown, it changes nothing
      return;
    }
    overridesApplied++;
    // a CSM name typed over the CSM cell (e.g. one account with a different CSM per product group)
    if (csmRaw && csmRaw !== L.csm) { L.flags.push("Manual override: CSM " + (L.csm || "(none)") + " -> " + csmRaw); L.csm = csmRaw; }
    // a CSM who sets the category or amount of a line we zeroed as "booked early" is saying it did not book early: take the booked-early credit off it
    if (L.earlyAmount > 0 && (cat || amt !== "" || exclude)) {
      L.flags.push("Booked-early credit ($" + Math.round(L.earlyAmount).toLocaleString() + ") removed by CSM change");
      L.earlyAmount = 0;
    }
    if (cat) {
      L.expectation = cat;
      const w = cfg.WEIGHTS && cfg.WEIGHTS[cat];
      L.weight = w === undefined ? 1 : w;
      L.flags.push("Manual override: category " + cat);
    }
    if (reasonRaw) {
      L.reason = reasonRaw;
      // picking a Not Expected Reason is a CSM saying "this line is not expected": it sets the category too, unless they picked another category themselves
      if (!cat && L.expectation !== "Not Expected") {
        L.expectation = "Not Expected";
        const wNE = cfg.WEIGHTS && cfg.WEIGHTS["Not Expected"];
        L.weight = wNE === undefined ? 0 : wNE;
        L.flags.push("Manual override: reason " + reasonRaw + " sets Not Expected");
      }
    }
    if (stageRaw) L.stage = stageRaw;
    if (exclude) { L.forecastAmount = 0; L.expectation = "Not Expected"; L.flags.push("Manual override: excluded"); }
    if (amt !== "") {
      L.forecastAmount = FY27_num_(amt); L.flags.push("Manual override: amount");
      if (FY27_num_(amt) > 0 && L.expectation === "Not Expected" && !cat && !exclude) {
        // typing an amount on a line that was $0 / not expected means the CSM expects it: count it as Expected (they can pick At Risk instead)
        L.expectation = "Expected"; L.weight = cfg.WEIGHTS && cfg.WEIGHTS.Expected !== undefined ? cfg.WEIGHTS.Expected : 1; L.weightOverride = undefined; L.reason = "";
        L.flags.push("Amount entered on a Not Expected line: counted as Expected");
      }
    }
    // a line the CSM sets to Not Expected (Lost, Adjustment, ...) counts $0, exactly like a line the engine itself marks Not Expected. The amount it was worth
    // stays in "Value If Booked" so nothing is lost for tracing or forecast-accuracy tracking, and the bridge sees a lost / not-expected line, not a price variance.
    if (L.expectation === "Not Expected" && L.forecastAmount !== 0) {
      L.valueIfBooked = L.valueIfBooked || L.forecastAmount;
      L.flags.push("Not Expected: forecast set to $0 (value if booked $" + Math.round(L.valueIfBooked).toLocaleString() + " kept)");
      L.forecastAmount = 0;
    }
    if (mo) { L.forecastMonth = mo; L.flags.push("Manual override: month"); }
    if (FY27_str_(ov["Comment"])) L.flags.push("Note: " + FY27_str_(ov["Comment"]));
  });
  lines = grouped;
  if (earlyBooked.active) {      // overrides may have removed some early credit
    earlyBooked.lines = lines.filter(function (L) { return L.earlyAmount > 0; }).length + earlyBooked.onlyLines;
    earlyBooked.value = FY27_round2_(lines.reduce(function (t, L) { return t + (L.earlyAmount || 0); }, 0) + earlyBooked.onlyValue);
  }
  lines.forEach(function (L) {
    if (L.expectation === "Not Expected") L.stage = L.stage && L.stage !== "Not started" && L.stage !== "Not needed" ? L.stage : "";
    else L.reason = "";
  });
  // a grouped row keeps the blended weight of its parts; overrides (exclude / amount) rescale it
  lines.forEach(function (L) { L.weightedAmount = FY27_round2_(L.forecastAmount * (L.expectation === "Not Expected" ? 0 : L.weight)); });

  lines.forEach(function (L) { L.forecastQuarter = FY27_quarterOf_(L.forecastMonth); });
  lines.sort(function (a, b) {
    return (a.forecastMonth < b.forecastMonth ? -1 : a.forecastMonth > b.forecastMonth ? 1 : 0) ||
      (a.accountName < b.accountName ? -1 : a.accountName > b.accountName ? 1 : 0);
  });

  /* ---- 3b. Q4 overlap: OTC lines early in the year that may already be an order in the prior year's Q4 (flags the line; the list goes to the Q4 Overlap Check tab) ---- */
  const q4Overlap = FY27_q4Overlap_(lines, { beginning: input.q4Beginning, final: input.q4Final, carry: input.carry }, cfg, {
    flag: true, tagOf: function (L) { const x = L.otcRow && otcByRowKey[L.otcRow]; return x && x.tagAction === "note" ? x.tag : ""; }
  });

  /* ---- 4. Review list + coverage ---- */
  const review = [];
  lines.forEach(function (L) {
    L.flags.forEach(function (f) {
      if (f.indexOf("FYI:") === 0) return;      // information for the CSM on the line, not something to review
      review.push({
        severity: FY27_severity_(f), flag: f, account: L.accountName, fullId: L.fullId,
        productGroup: L.productGroup, productName: L.productName, forecastMonth: L.forecastMonth,
        amount: L.forecastAmount, valueIfBooked: L.valueIfBooked || L.forecastAmount,
        csm: L.csm, owner: L.accountOwner, key: L.key
      });
    });
  });
  const sevOrder = { High: 0, Medium: 1, Low: 2 };
  review.sort(function (a, b) { return sevOrder[a.severity] - sevOrder[b.severity] || (b.valueIfBooked - a.valueIfBooked); });

  // monthly coverage: how complete is each month?
  const cov = {};
  for (let m = 1; m <= 12; m++) cov[year + "-" + FY27_pad2_(m)] = { month: year + "-" + FY27_pad2_(m), booked: 0, forecast: 0, bookedLines: 0, forecastLines: 0, baselineIncomplete: false, weighted: 0, early: 0, earlyLines: 0 };
  earlyBooked.dropped.forEach(function (d) { const c = cov[d.month]; if (c) { c.early += d.amount; c.earlyLines++; } });
  lines.forEach(function (L) {
    const c = cov[L.forecastMonth];
    if (!c) return;
    if (L.earlyAmount > 0) { c.early += L.earlyAmount; c.earlyLines++; }
    if (L.status === "Booked") { c.booked += L.forecastAmount; c.bookedLines++; } else { c.forecast += L.forecastAmount; c.forecastLines++; c.weighted += L.weightedAmount; }
    if (L.flags.some(function (f) { return f.indexOf("not complete yet") >= 0; })) c.baselineIncomplete = true;
  });

  // why a baseline row might be a data error (shown as "Looks like" on the Baseline Review tab)
  const baselineSuggest = function (b) {
    const s = [];
    if (b.baseAmt < 0) s.push("Negative adjustment"); else if (b.isAdj) s.push("Adjustment");
    if (b.dupCount > 1) s.push("Possible duplicate: " + b.dupCount + " identical rows");
    const minAmt = cfg.BASELINE_REVIEW_MIN || 5000, mult = cfg.BASELINE_REVIEW_LARGE_MULT || 5;
    if (b.baseAmt >= minAmt) {
      const others = baseAll.filter(function (x) { return x !== b && x.group === b.group && (x.fullId ? x.fullId === b.fullId : x.billingId === b.billingId) && x.baseAmt > 0; })
        .map(function (x) { return x.baseAmt; }).sort(function (p, q) { return p - q; });
      if (others.length >= 2) {
        const med = others[Math.floor(others.length / 2)];
        if (med > 0 && b.baseAmt >= mult * med) s.push("Large: " + Math.round(b.baseAmt / med) + "x the median of this account's other " + b.group + " bookings");
      }
      const est = otcEstByRow[b.row];
      if (est > 0 && b.baseAmt >= mult * est && b.baseAmt - est >= minAmt) s.push("Baseline $" + Math.round(b.baseAmt).toLocaleString() + " vs OTC estimate $" + Math.round(est).toLocaleString());
    }
    return s.join(" | ");
  };

  const bridgeItems = FY27_bridgeItems_(lines, ihpIgnored.items, cfg, FY27_rollupMap_(input.rollups));
  return {
    lines: lines,
    detail: detail,
    review: review,
    bridge: bridgeItems,
    productRollup: FY27_productRollup_(bridgeItems, cfg),
    productClients: FY27_productClients_(bridgeItems),
    q4Overlap: q4Overlap,
    otcRows: otcAllRaw.filter(function (o) { return FY27_yearOf_(o.month) === year; }).map(function (o) {
      return { key: o.key, account: o.accountName || (sfById[o.fullId] && sfById[o.fullId]["Account Name"]) || o.fullId, fullId: o.fullId, group: o.group, productName: o.productName, cohortName: o.cohortName,
        cohortCode: o.cohortCode, month: o.month, status: o.status, booked: o.booked, students: o.estStudents, price: o.price, total: o.total, contractEnd: o.contractEnd, orderId: o.orderId,
        notInTableau: tableauIds[o.fullId] ? "" : "Not in Tableau", tag: o.tag, comment: o.tagComment,
        usage: o.usage || (o.dne ? "Left out: flagged do-not-expect (DNE) in OTC" : "") };
    }),
    baselineRows: baseAll.map(function (b) {
      return { key: b.key, csm: FY27_str_(b.raw["Client Success Manager"]), account: FY27_str_(b.raw["Account Name"]), group: b.group, productName: b.productName, baseMonth: b.baseMonth,
        fcMonth: b.fcMonth, amount: b.baseAmt, priorType: b.priorType, isAdj: b.isAdj, rating: b.rating, billingId: b.billingId, fullId: FY27_str_(b.raw["FULL ID"]), bookingId: b.bookingId,
        suggest: baselineSuggest(b), fromAdjTab: b.fromAdjTab, tag: b.tag, comment: b.tagComment, state: b.tagAction === "remove" ? "Removed from baseline" : b.tagAction === "onetime" ? "Baseline only (not forecast)" : b.tag ? "Tagged" : "" };
    }),
    writeback: writeback,
    coverage: Object.keys(cov).sort().map(function (k) { return cov[k]; }),
    stats: {
      actualsThrough: actualsThrough,
      lines: lines.length,
      detailLines: detail.length,
      composition: (function () {
        const out = { byCategory: {}, bySource: {}, bySegment: {}, byCredit: {} };
        const add = function (table, key, n, full, weighted) {
          const x = out[table][key] || (out[table][key] = { n: 0, full: 0, weighted: 0 });
          x.n += n; x.full += full; x.weighted += weighted;
        };
        lines.forEach(function (L) {
          add("bySource", L.forecastSource || "(none)", 1, L.forecastAmount, L.weightedAmount);
          if (L.credit) add("byCredit", L.credit === "Renewal" ? (String(L.forecastSource).indexOf("Tableau") >= 0 ? "Renewal (tied to a baseline row)" : "Renewal (existing client, no baseline)") : L.credit, 1, L.forecastAmount, L.weightedAmount);
          // a combined line (several products / categories) is split back into its parts, scaled to the line's final amount (a CSM amount change keeps the proportions)
          const k = L.partsFull > 0 ? L.forecastAmount / L.partsFull : 1;
          const unchanged = L.calc && L.calc.category === L.expectation;
          if (L.catParts && L.catParts.length > 1 && unchanged) L.catParts.forEach(function (c) { add("byCategory", c.key, 1, c.full * k, c.weighted * k); });
          else add("byCategory", L.expectation || "(none)", 1, L.forecastAmount, L.weightedAmount);
          if (L.segParts && L.segParts.length > 1) L.segParts.forEach(function (c) { add("bySegment", c.key, 1, c.full * k, c.weighted * k); });
          else add("bySegment", L.segment || "(cohort-backed or Tableau line)", 1, L.forecastAmount, L.weightedAmount);
        });
        return out;
      })(),
      ignoredRosterChasing: ignoredRoster,
      earlyBooked: earlyBooked,
      ihpIgnored: ihpIgnored,
      otcExcluded: otcExcluded,
      sfFilled: { cells: sfFill.filled, rows: sfFill.rows },
      otcTagStatus: otcTagStatus,
      baselineRemoved: baselineRemoved,
      baselineTagStatus: baselineTagStatus,
      ihpSplit: ihpSplit,
      mergeResults: mergeApplied.results,
      logoConsolidations: mergeApplied.consolidated || [],
      carry: carryStats,
      derivedAdjustments: derivedAdj,
      likelyAdjustments: likelyAdj,
      baseline: (function () {
        const r2 = FY27_round2_;
        const tab = base.filter(function (b) { return !b.fromAdjTab; }).reduce(function (t, b) { return t + b.baseAmt; }, 0);
        const adjT = base.filter(function (b) { return b.fromAdjTab; }).reduce(function (t, b) { return t + b.baseAmt; }, 0);
        const inFc = detail.reduce(function (t, d) { return t + d.baselineAmount; }, 0);
        return { tableau: r2(tab), adjustmentsTab: r2(adjT), inForecast: r2(inFc), difference: r2(tab + adjT - inFc - ihpIgnored.baseline) };
      })(),
      baselineByGroup: (function () {
        const m = {};
        base.forEach(function (b) { m[b.group] = FY27_round2_((m[b.group] || 0) + b.baseAmt); });
        return m;
      })(),
      excludedNotInTableau: { accounts: Object.keys(excluded.accounts).length, cohorts: excluded.cohorts, value: excluded.value },
      otcTargetRows: target.length,
      otcMatched: Object.keys(usedOtc).length,
      overridesApplied: overridesApplied,
      overrideStatus: overrideStatus,
      manualResults: manualResults,
      manualAdded: lines.filter(function (L) { return L.isManual; }).length,
      total: lines.reduce(function (s, L) { return s + L.forecastAmount; }, 0),
      totalWeighted: FY27_round2_(lines.reduce(function (s, L) { return s + L.weightedAmount; }, 0))
    }
  };
}

/**
 * Derive adjustments by comparing Tableau baseline-year bookings with OTC baseline-year actuals.
 *
 * Example (Aims RN): OTC Complete cohorts starting 2026-02 total $9,765. Tableau shows $9,585 in Feb and
 * $180 in Mar. 9,585 + 180 = 9,765, so the Mar $180 is an extra student added to the Feb cohort - an
 * adjustment, not a recurring booking.
 *
 * Per account + product group + Tableau family: for every month where OTC cohorts started ("anchor"),
 * if Tableau's amount for that month is short of the OTC total, look for a set of later Tableau rows (in months
 * where no OTC cohort started) that closes the gap exactly. Those rows are marked as adjustments.
 * Exact-sum matching keeps false positives low. Mutates the baseline row objects; returns a count.
 */
function FY27_deriveAdjustments_(base, otcAll, baseYear, maxAbs) {
  let found = 0;
  const cap = maxAbs > 0 ? maxAbs : Infinity;
  const byAcct = {};
  base.forEach(function (b) {
    if (!b.fullId || b.isBOS || b.isAdj || !b.baseMonth || b.baseAmt <= 0 || FY27_yearOf_(b.baseMonth) !== baseYear) return;
    const k = b.fullId + "|" + b.group + "|" + b.family;
    (byAcct[k] = byAcct[k] || []).push(b);
  });
  const otcByGroup = {};
  otcAll.forEach(function (o) {
    if (o.dne || !o.booked || !o.actStart || FY27_yearOf_(o.actStart) !== baseYear) return;
    (otcByGroup[o.fullId + "|" + o.group] = otcByGroup[o.fullId + "|" + o.group] || []).push(o);
  });
  Object.keys(byAcct).forEach(function (k) {
    const rows = byAcct[k];
    const parts = k.split("|");
    const fam = parts[2];
    const orders = (otcByGroup[parts[0] + "|" + parts[1]] || []).filter(function (o) { return FY27_familiesCompatible_(fam, o.family); });
    if (!orders.length) return;
    const otcByMonth = {};
    orders.forEach(function (o) { otcByMonth[o.actStart] = (otcByMonth[o.actStart] || 0) + o.total; });
    const anchors = Object.keys(otcByMonth).sort();
    const claimed = {};
    anchors.forEach(function (m) {
      const S = otcByMonth[m];
      let have = 0;
      rows.forEach(function (b) { if (b.baseMonth === m && !claimed[b.row]) have += b.baseAmt; });
      const gap = FY27_round2_(S - have);
      const tol = Math.max(1, S * 0.002);
      if (have <= 0 || gap <= tol) return;
      const cands = rows.filter(function (b) {
        return !claimed[b.row] && !otcByMonth[b.baseMonth] && b.baseAmt <= cap &&
          FY27_monthDiff_(b.baseMonth, m) > 0 && FY27_monthDiff_(b.baseMonth, m) <= 12;
      }).sort(function (x, y) { return x.baseMonth < y.baseMonth ? -1 : x.baseMonth > y.baseMonth ? 1 : 0; }).slice(0, 12);
      let best = null;
      for (let mask = 1; mask < (1 << cands.length); mask++) {
        let sum = 0, cnt = 0;
        for (let i = 0; i < cands.length; i++) if (mask & (1 << i)) { sum += cands[i].baseAmt; cnt++; }
        if (Math.abs(sum - gap) <= tol && (!best || cnt < best.cnt)) best = { mask: mask, cnt: cnt };
      }
      if (!best) return;
      for (let i = 0; i < cands.length; i++) {
        if (!(best.mask & (1 << i))) continue;
        const b = cands[i];
        claimed[b.row] = true;
        b.isAdj = true;
        b.adjReason = "Adjustment (derived): $" + Math.round(b.baseAmt).toLocaleString() + " booked " + b.baseMonth +
          " is extra students on the cohort that started " + m + " (OTC " + baseYear + " actuals $" + Math.round(S).toLocaleString() +
          " = Tableau " + m + " $" + Math.round(have).toLocaleString() + " + later adjustments). Not recurring, forecast $0";
        found++;
      }
    });
  });
  return found;
}

function FY27_median_(arr) {
  const a = arr.slice().sort(function (x, y) { return x - y; });
  const n = a.length;
  return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
}

/**
 * Flag POSITIVE Tableau lines that look like adjustments but did not reconcile to OTC: much smaller than the
 * same account + product's other bookings, in a month that product does not normally book in.
 * Mutates baseline rows (isAdj, adjReason); returns a count.
 */
function FY27_flagLikelyAdjustments_(base, otcAll, baseYear, cfg) {
  let found = 0;
  const groups = {};
  base.forEach(function (b) {
    if (!b.fullId || b.fromAdjTab || b.isAdj || b.baseAmt <= 0 || !b.baseMonth || FY27_yearOf_(b.baseMonth) !== baseYear) return;
    const k = b.fullId + "|" + b.group + "|" + b.family;
    (groups[k] = groups[k] || []).push(b);
  });
  // booked OTC cohorts by account + group, built once (the lookup below ran over every OTC row for every group: 17k rows x ~1,500 groups)
  const otcIdx = {};
  otcAll.forEach(function (o) {
    if (o.dne || !o.booked || !o.actStart) return;
    const ik = o.fullId + "|" + o.group;
    (otcIdx[ik] = otcIdx[ik] || []).push(o);
  });
  Object.keys(groups).forEach(function (k) {
    const rows = groups[k];
    const parts = k.split("|");
    if ((cfg.FLAT_FEE_GROUPS || []).some(function (g) { return g.toUpperCase() === rows[0].group.toUpperCase(); })) return;   // add-ons handled by the flat-fee rule
    // normal booking months-of-year for this product: OTC cohort starts (any year) ...
    const normal = {};
    (otcIdx[parts[0] + "|" + parts[1]] || []).forEach(function (o) {
      if (FY27_familiesCompatible_(parts[2], o.family)) normal[o.actStart.slice(5, 7)] = true;
    });
    rows.forEach(function (r) {
      const others = rows.filter(function (x) { return x !== r && !x.isAdj; });
      if (others.length < cfg.LIKELY_ADJ_MIN_OTHERS) return;
      const med = FY27_median_(others.map(function (x) { return x.baseAmt; }));
      // ... plus months where normal-sized Tableau bookings land
      const months = Object.assign({}, normal);
      others.forEach(function (x) { if (x.baseAmt >= med * 0.5) months[x.baseMonth.slice(5, 7)] = true; });
      if (r.baseAmt < med * cfg.LIKELY_ADJ_FRACTION && !months[r.baseMonth.slice(5, 7)]) {
        // adjustments (extra students) are small: a big line that merely looks odd is a real booking, kept in the forecast and noted for review
        if (cfg.LIKELY_ADJ_MAX_AMOUNT > 0 && r.baseAmt > cfg.LIKELY_ADJ_MAX_AMOUNT) {
          r.adjNote = "Looks like an adjustment (small next to this product's usual bookings, median $" + Math.round(med).toLocaleString() + ", and not in its normal booking months), but $" +
            Math.round(r.baseAmt).toLocaleString() + " is too large to be one (over $" + cfg.LIKELY_ADJ_MAX_AMOUNT.toLocaleString() + "): kept in the forecast, check it";
          return;
        }
        r.isAdj = true;
        r.adjReason = "Adjustment (likely): $" + Math.round(r.baseAmt).toLocaleString() + " booked " + r.baseMonth +
          " is much smaller than this product's usual bookings (median $" + Math.round(med).toLocaleString() +
          ") and not in its normal booking months. Not recurring, forecast $0";
        found++;
      }
    });
  });
  return found;
}

/** Collapse detail lines that share a group key into one forecast row. */
function FY27_mergeLines_(parts, makeLine) {
  const first = parts[0];
  const L = makeLine(first);
  const join = function (f) { return FY27_uniqJoin_(parts.map(function (p) { return p[f]; })); };
  const sum = function (f) { return FY27_round2_(parts.reduce(function (t, p) { return t + (Number(p[f]) || 0); }, 0)); };
  L.productName = join("productName");
  L.rawProductName = join("rawProductName");
  L.forecastSource = join("forecastSource");
  L.bookingId = join("bookingId");
  L.contractId = join("contractId");
  L.cohortNames = join("cohortNames");
  L.cohortCodes = join("cohortCodes");
  L.productCode = join("productCode"); L.productType = join("productType"); L.modality = join("modality"); L.otcProgram = join("otcProgram");
  L.termMonths = join("termMonths");
  L.priorCohorts = join("priorCohorts");
  L.creditBasis = join("creditBasis");
  L.priorBookingType = join("priorBookingType");
  L.nextBookingType = join("nextBookingType");
  L.baselineAmount = sum("baselineAmount");
  L.reason = join("reason"); L.timing = join("timing");
  // one Roster Stage per line (the dropdown only takes one): the earliest one still to do, so a line made of a rebooking (Not needed) and a cohort to chase reads Not started
  const stages = parts.map(function (p) { return FY27_str_(p.stage); }).filter(function (v) { return v !== ""; });
  const order = ["Not started", "Outreach sent", "In progress", "Received - held", "Submitted", "Not needed"];
  L.stage = order.filter(function (v) { return stages.indexOf(v) >= 0; })[0] || FY27_uniqJoin_(stages);
  L.otcEstimate = parts.some(function (p) { return p.otcEstimate !== ""; }) ? sum("otcEstimate") : "";
  L.segment = FY27_uniqJoin_(parts.map(function (p) { return p.segment; }));
  const wsum = parts.reduce(function (t, p) { return t + (Number(p.weightedAmount) || 0); }, 0);
  const fsum = parts.reduce(function (t, p) { return t + (Number(p.forecastAmount) || 0); }, 0);
  L.weight = fsum ? wsum / fsum : first.weight;
  L.valueIfBooked = sum("valueIfBooked");
  L.forecastAmount = sum("forecastAmount");
  L.earlyAmount = sum("earlyAmount");
  L.estStudents = parts.some(function (p) { return p.estStudents !== ""; }) ? sum("estStudents") : "";
  L.adjStudents = parts.some(function (p) { return p.adjStudents !== ""; })
    ? FY27_round2_(parts.reduce(function (t, p) { return t + (p.adjStudents !== "" ? Number(p.adjStudents) : (Number(p.estStudents) || 0)); }, 0)) : "";
  L.adjVariance = parts.some(function (p) { return p.adjVariance !== ""; }) ? sum("adjVariance") : "";
  const prices = {}; parts.forEach(function (p) { if (p.price !== "") prices[p.price] = true; });
  const pk = Object.keys(prices);
  L.price = pk.length === 1 ? Number(pk[0]) : "";
  const bm = parts.map(function (p) { return p.baselineMonth; }).filter(Boolean).sort();
  L.baselineMonth = bm.length ? bm[0] : "";
  const cs = parts.map(function (p) { return p.contractStart; }).filter(Boolean).sort();
  const ce = parts.map(function (p) { return p.contractEnd; }).filter(Boolean).sort();
  L.contractStart = cs.length ? cs[0] : "";
  L.contractEnd = ce.length ? ce[ce.length - 1] : "";
  L.adjustment = parts.some(function (p) { return p.adjustment === "TRUE"; }) ? "TRUE" : first.adjustment;
  const types = {}; parts.forEach(function (p) { types[p.bookingType] = true; });
  const hasRebook = types["Rebooking"] || types["Rebooking (assumed)"] || types["Mix"];
  const hasRoster = types["Roster Chasing"] || types["Mix"];
  L.bookingType = hasRebook && hasRoster ? "Mix" : Object.keys(types).length === 1 ? first.bookingType
    : types["Rebooking"] ? "Rebooking" : first.bookingType;
  const flags = [];
  parts.forEach(function (p) { p.flags.forEach(function (f) { if (flags.indexOf(f) < 0) flags.push(f); }); });
  L.flags = flags;
  L.forecastQuarter = first.forecastQuarter;
  L.detailCount = parts.length;
  // what each part contributed, so the composition tables (by category / weight basis) can still be exact for a combined line
  const partsBy = function (field, fallback) {
    const m = {};
    parts.forEach(function (p) {
      const k = p[field] || fallback;
      const x = m[k] || (m[k] = { key: k, full: 0, weighted: 0 });
      x.full += Number(p.forecastAmount) || 0; x.weighted += Number(p.weightedAmount) || 0;
    });
    return Object.keys(m).map(function (k) { return m[k]; });
  };
  // baseline by the month it belongs to (for the bridge): a combined line can hold baseline rows from different months
  const bpm = {};
  parts.forEach(function (p) {
    if (!(Number(p.baselineAmount) || 0)) return;
    const sm = p.slotMonth || p.forecastMonth;
    bpm[sm] = (bpm[sm] || 0) + Number(p.baselineAmount);
  });
  L.baselineParts = Object.keys(bpm).map(function (k) { return { slot: k, amount: FY27_round2_(bpm[k]) }; });
  // what each underlying line contributed, so the bridge and the lost-logo count can see a partial loss inside a combined line (e.g. one Med product lost, another kept)
  L.bridgeParts = parts.map(function (p) {
    return { slot: p.slotMonth || p.forecastMonth, base: Number(p.baselineAmount) || 0, F: Number(p.forecastAmount) || 0, W: Number(p.weightedAmount) || 0, category: p.expectation, reason: p.reason,
      credit: p.credit, isManual: !!p.isManual, source: p.forecastSource, baseRow: p.baseRow, segment: p.segment, product: p.productName };
  });
  // each OTC cohort inside the line, for the roster outreach: only a NEW cohort needs a roster request. A rebooking (the cohort has a code in OTC), one already booked / submitted, or one that needs no roster is not asked for.
  L.cohortParts = parts.filter(function (p) { return FY27_str_(p.cohortNames) !== ""; }).map(function (p) {
    return { name: FY27_str_(p.cohortNames), product: FY27_str_(p.productName), students: Number(p.estStudents) || 0, amount: Number(p.forecastAmount) || 0, weighted: Number(p.weightedAmount) || 0,
      chase: p.status !== "Booked" && FY27_str_(p.stage) === "Not started" && FY27_str_(p.cohortCodes) === "" && p.bookingType !== "Rebooking" && p.bookingType !== "Rebooking (assumed)" };
  });
  L.catParts = partsBy("expectation", "(none)");
  L.segParts = partsBy("segment", "(cohort-backed or Tableau line)");
  L.partsFull = FY27_round2_(parts.reduce(function (t, p) { return t + (Number(p.forecastAmount) || 0); }, 0));
  return L;
}

/* ---------------- retention summary ---------------- */

/**
 * Retention for one engine result. Denominator = the Tableau baseline (+ Adjustments tab). "Gross" counts only lines linked to a Tableau
 * baseline row (what happens to last year's bookings); "net" also counts new / additional OTC cohorts.
 */
function FY27_retentionSummary_(result, name, group) {
  const b = result.stats.baseline;
  const baseline = group ? ((result.stats.baselineByGroup || {})[group] || 0) : b.tableau + b.adjustmentsTab;
  const o = { name: name, baseline: baseline, fullGross: 0, weightedGross: 0, fullNet: 0, weightedNet: 0, confirmedGross: 0, newSalesWeighted: 0, newSalesFull: 0 };
  result.lines.forEach(function (L) {
    if (group && L.productGroup !== group) return;
    const linked = String(L.forecastSource).indexOf("Tableau") >= 0;
    o.fullNet += L.forecastAmount; o.weightedNet += L.weightedAmount;
    if (L.credit === "New Logo" || L.credit === "Cross Sell") { o.newSalesWeighted += L.weightedAmount; o.newSalesFull += L.forecastAmount; }
    if (linked) {
      o.fullGross += L.forecastAmount; o.weightedGross += L.weightedAmount;
      if (L.expectation === "Captured" || L.expectation === "Expected") o.confirmedGross += L.forecastAmount;
    }
  });
  const pct = function (v) { return baseline ? v / baseline : 0; };
  o.fullGrossPct = pct(o.fullGross); o.weightedGrossPct = pct(o.weightedGross); o.weightedNetPct = pct(o.weightedNet);
  o.fullNetPct = pct(o.fullNet); o.confirmedGrossPct = pct(o.confirmedGross);
  o.weightedNetExNewPct = pct(o.weightedNet - o.newSalesWeighted);        // net retention without new sales (New Logo / Cross Sell credit)
  return o;
}

/** The engine re-run under each alternative model: [{ name, result }] (result is null for "repeat the baseline"). */
function FY27_retentionModelResults_(input, cfg, defaultResult) {
  const out = [{ name: "Repeat the Tableau baseline (no model)", result: null }];
  [["OTC cohort amounts + trend (AMOUNT_BASIS otc)", { AMOUNT_BASIS: "otc" }],
   ["OTC amounts capped at Tableau (AMOUNT_BASIS min)", { AMOUNT_BASIS: "min" }]].forEach(function (m) {
    out.push({ name: m[0], result: FY27_buildForecast(input, Object.assign({}, cfg, m[1])) });
  });
  out.push({ name: "Tableau baseline anchored (current model: AMOUNT_BASIS " + (cfg.AMOUNT_BASIS || "otc") + ")", result: defaultResult });
  out.push({ name: "Current model without additional predicted cohorts", result: FY27_buildForecast(input, Object.assign({}, cfg, { EXTRA_COHORTS: false })) });
  return out;
}

/** Predicted retention rows for every model, overall (no group) or for one product group. */
function FY27_retentionRows_(modelResults, defaultResult, group) {
  return modelResults.map(function (m) {
    if (m.result) return FY27_retentionSummary_(m.result, m.name, group);
    const base = group ? ((defaultResult.stats.baselineByGroup || {})[group] || 0) : defaultResult.stats.baseline.tableau + defaultResult.stats.baseline.adjustmentsTab;
    return { name: m.name, baseline: base, fullGross: base, weightedGross: base, fullNet: base, weightedNet: base, confirmedGross: base,
      fullGrossPct: 1, weightedGrossPct: 1, weightedNetPct: 1, fullNetPct: 1, confirmedGrossPct: 1, weightedNetExNewPct: 1, newSalesWeighted: 0, newSalesFull: 0 };
  });
}

/**
 * Re-run the engine under the alternative models so their predicted retention can be compared side by side.
 * modelResults (optional): the output of FY27_retentionModelResults_, so the by-group tab can reuse the same runs instead of repeating them.
 */
function FY27_retentionModels_(input, cfg, defaultResult, modelResults) {
  return FY27_retentionRows_(modelResults || FY27_retentionModelResults_(input, cfg, defaultResult), defaultResult, "");
}

/** Everything the "Retention by Group" tab shows, for each product group. */
function FY27_retentionByGroup_(input, cfg, defaultResult, rawRows, lastCompleteMonth, refRows, modelResults) {
  const results = modelResults || FY27_retentionModelResults_(input, cfg, defaultResult);
  const out = {};
  (cfg.PRODUCT_GROUPS || []).forEach(function (g) {
    out[g] = {
      models: FY27_retentionRows_(results, defaultResult, g),
      history: rawRows ? FY27_historicalRetention_(rawRows, lastCompleteMonth, g) : [],
      team2026: refRows ? FY27_team2026Retention_(refRows, g) : null
    };
  });
  return out;
}

/**
 * Historical actual retention from the raw Tableau crosstab (Level 1 "Account (OrgID)", Level 2 product group, Transaction Date Group "Jun-26",
 * Metric value Sales incl. negative adjustments). For each year pair: keys = account x product group booked in the earlier year.
 *   gross $ = sum of min(this year, last year) / last year   (renewals only, no expansion)
 *   net $   = this year's bookings of those same keys / last year
 *   logo    = share of those keys with any booking this year
 * A year that is not complete yet is compared on the same months of both years (Jan..lastCompleteMonth).
 */
function FY27_historicalRetention_(rawRows, lastCompleteMonth, group) {
  const sums = {};     // year -> key -> {m: month-of-year -> $}
  const years = {};
  rawRows.forEach(function (r) {
    const l1 = FY27_str_(r["Crosstab Level 1"] || r["Crosstab Level 1 "]);
    const mo = FY27_crosstabMonth_(r["Transaction Date Group"]);
    if (!l1 || !mo) return;
    if (group && FY27_str_(r["Crosstab Level 2"]).toUpperCase() !== String(group).toUpperCase()) return;
    const m = l1.match(/\(([A-Za-z0-9]{10,18})\)\s*$/);
    const key = (m ? FY27_id15_(m[1]) : l1) + "|" + FY27_str_(r["Crosstab Level 2"]);
    const y = FY27_yearOf_(mo), mm = parseInt(mo.slice(5, 7), 10);
    years[y] = true;
    const ym = sums[y] || (sums[y] = {});
    const k = ym[key] || (ym[key] = {});
    k[mm] = (k[mm] || 0) + FY27_num_(r["Metric value Sales"]);
  });
  const ys = Object.keys(years).map(Number).sort();
  const lastY = FY27_yearOf_(lastCompleteMonth), lastM = parseInt(lastCompleteMonth.slice(5, 7), 10);
  const out = [];
  ys.forEach(function (y) {
    if (!years[y - 1]) return;
    const partial = y > lastY || (y === lastY && lastM < 12);
    const upto = partial ? lastM : 12;
    const tot = function (obj, key) { const k = obj[key]; if (!k) return 0; let s = 0; for (let i = 1; i <= upto; i++) s += k[i] || 0; return s; };
    let base = 0, gross = 0, net = 0, n = 0, kept = 0;
    Object.keys(sums[y - 1]).forEach(function (key) {
      const prev = tot(sums[y - 1], key);
      if (prev <= 0) return;
      const cur = tot(sums[y] || {}, key);
      base += prev; gross += Math.min(Math.max(cur, 0), prev); net += cur; n++; if (cur > 0) kept++;
    });
    if (base > 0) out.push({ label: (y - 1) + " to " + y + (partial ? " (Jan-" + FY27_MONTH_NAMES_[upto - 1] + " of both years)" : ""), baseline: base,
      grossPct: gross / base, netPct: net / base, logoPct: n ? kept / n : 0, accounts: n });
  });
  return out;
}

/** The 2026 team forecast as recorded in the 2026 forecast reference: forecast / baseline over the forecast lines. */
function FY27_team2026Retention_(rows, group) {
  let base = 0, fc = 0, manual = 0;
  rows.forEach(function (r) {
    if (group && FY27_str_(r["Product Group"]).toUpperCase() !== String(group).toUpperCase()) return;
    if (FY27_str_(r["Forecast Line Type"]).toLowerCase().indexOf("adjust") >= 0) return;
    // "Manual Add" lines are new sales and placeholders with no baseline; they are not retention of the baseline
    if (FY27_str_(r["Forecast Source"]).toLowerCase().indexOf("manual") >= 0) { manual += FY27_num_(r["Forecast Amount"]); return; }
    base += FY27_num_(r["Baseline Amount"]); fc += FY27_num_(r["Forecast Amount"]);
  });
  return base > 0 ? { baseline: base, forecast: fc, pct: fc / base, manualAdds: manual, pctWithManual: (fc + manual) / base } : null;
}

/* ---------------- CSM working tab (pure helpers) ---------------- */

/** Columns of the CSM tab: [header, line field, kind]. "SET:" columns and Comment are the CSM's inputs (stored on the Overrides tab). */
// Display order, left to right. The marked columns are EDITABLE IN PLACE: type over them (the cell turns orange when it differs from the calculated value).
const FY27_CSM_COLUMNS = [
  ["CSM", "csm", "", true], ["Account Name", "accountName"], ["Product Group", "productGroup"], ["Product Name", "productName"],
  ["Baseline Month", "baselineMonth", "month"], ["Baseline $", "baselineAmount", "money"], ["Forecast Month", "forecastMonth", "month", true],
  ["Forecast Quarter", "forecastQuarter"],
  ["Forecast $", "forecastAmount", "money", true], ["Weighted $", "weightedAmount", "money"],
  ["Forecast Category", "expectation", "", true], ["Not Expected Reason", "reason", "", true], ["Roster Stage", "stage", "", true]
];
// editable column -> the field it sets on the Overrides tab -> the hidden column holding the calculated value it is compared with
const FY27_CSM_EDITS = [
  ["CSM", "CSM Override", "Calc: CSM"], ["Forecast Month", "Override Month", "Calc: Month"], ["Forecast $", "Override Amount", "Calc: Amount"], ["Forecast Category", "Forecast Category", "Calc: Category"],
  ["Not Expected Reason", "Not Expected Reason", "Calc: Reason"], ["Roster Stage", "Roster Stage", "Calc: Stage"]
];
// every column a CSM may type in (the five above plus Comment)
const FY27_CSM_INPUTS = FY27_CSM_EDITS.map(function (x) { return x[0]; }).concat(["Comment"]);
// right after Comment: whether the change was saved, the explanation, the hidden key and the hidden calculated values
const FY27_CSM_TAIL = ["Saved?", "Why (flags)", "Line Key"].concat(FY27_CSM_EDITS.map(function (x) { return x[2]; }));
// to the right: rating, what kind of line it is, which cohorts it is made of, then the IDs (to copy into Manual Add-Ons / Account Merges) and the source
const FY27_CSM_DETAIL = [
  ["Rating", "rating"], ["Timing vs Baseline", "timing"], ["Credit Type", "credit"],
  ["Booking Type", "bookingType"], ["Cohort Names", "cohortNames"], ["Cohort Codes", "cohortCodes"], ["Est. Students", "estStudents"], ["Price Per Student", "price", "money"],
  ["Prior-Year Cohorts", "priorCohorts"], ["Contract End", "contractEnd"], ["Weight", "weight", "pct"], ["Weight Basis", "segment"], ["Booked Early (counted in prior year) $", "earlyAmount", "money"], ["Credit Basis", "creditBasis"],
  ["Full ID", "fullId"], ["Student Org ID", "studentOrgId"], ["Source", "forecastSource"]
];

function FY27_csmHeaders_() {
  return FY27_CSM_COLUMNS.map(function (c) { return c[0]; }).concat(["Comment"], FY27_CSM_TAIL, FY27_CSM_DETAIL.map(function (c) { return c[0]; }));
}

/** Rows for the CSM tab, sorted CSM > account > month, with each line's saved override (from the Overrides tab) pre-filled. */
function FY27_csmRows_(lines, overrideRows, status) {
  const ovByKey = {};
  (overrideRows || []).forEach(function (r) { const k = FY27_str_(r["Line Key"]); if (k) ovByKey[k] = r; });
  const sorted = lines.slice().sort(function (a, b) {
    return ((a.csm ? 0 : 1) - (b.csm ? 0 : 1)) || (a.csm < b.csm ? -1 : a.csm > b.csm ? 1 : 0) || (a.accountName < b.accountName ? -1 : a.accountName > b.accountName ? 1 : 0) ||
      (a.forecastMonth < b.forecastMonth ? -1 : a.forecastMonth > b.forecastMonth ? 1 : 0);
  });
  const val = function (v) { return v === undefined || v === null ? "" : v; };
  return sorted.map(function (L) {
    const o = ovByKey[L.key] || {};
    const c = L.calc || { csm: L.csm, month: L.forecastMonth, amount: L.forecastAmount, category: L.expectation, reason: L.reason, stage: L.stage };
    const csmLabel = function (v) { return v ? v : (L.rating === "Black" ? "(no CSM - dropped)" : "(no CSM)"); };
    // same clean-up the engine applies to the displayed values, so "unchanged" compares equal
    const isNE = c.category === "Not Expected";
    const calcReason = isNE ? c.reason : "";
    const calcStage = isNE ? (c.stage && c.stage !== "Not started" && c.stage !== "Not needed" ? c.stage : "") : c.stage;
    // an account Salesforce has no CSM for would otherwise show a blank CSM and never appear under anyone's filter: label it, and it sorts after the named CSMs (a Black-rated account has dropped us and normally has its CSM removed, so it gets its own label and the real gaps stand out)
    const row = FY27_CSM_COLUMNS.map(function (col) { return col[1] === "csm" && !L.csm ? (L.rating === "Black" ? "(no CSM - dropped)" : "(no CSM)") : val(L[col[1]]); });
    const when = FY27_stampText_(o["Updated At"]);
    const saved = status && status[L.key] ? (status[L.key] === "Applied" ? "Applied" : "Not applied") + (when ? " (saved " + when + ")" : "") : "";
    return row.concat([FY27_str_(o["Comment"]), saved, (L.flags || []).join(" | "), L.key, csmLabel(c.csm), c.month, c.amount, c.category, calcReason, calcStage],
      FY27_CSM_DETAIL.map(function (col) { return val(L[col[1]]); }));
  });
}

/**
 * Lines the engine itself sets to Not Expected as an ADJUSTMENT (a negative baseline row, a positive row Tableau flags as an adjustment, or one derived from OTC as extra
 * students) are baseline noise: $0 forecast, nothing for a CSM to decide. They stay in the engine result, so the baseline, the Forecast tab, the bridge, the retention
 * and every total still count them; only the CSM tab leaves them out and the "Adjustment Lines" tab lists them. A line stays on the CSM tab when showAll is set,
 * or when someone has already saved a change on it (so a saved change stays visible).
 */
function FY27_splitAdjustmentLines_(lines, overrideRows, showAll) {
  const hasOv = {};
  (overrideRows || []).forEach(function (r) { const k = FY27_str_(r["Line Key"]); if (k) hasOv[k] = true; });
  const out = { csm: [], adj: [] };
  (lines || []).forEach(function (L) {
    const c = L.calc || { category: L.expectation, reason: L.reason };
    const isAdj = !showAll && c.category === "Not Expected" && /Adjustment/.test(FY27_str_(c.reason)) && !hasOv[L.key];
    (isAdj ? out.adj : out.csm).push(L);
  });
  return out;
}

const FY27_ADJ_COLUMNS = [["CSM", "csm"], ["Account Name", "accountName"], ["Product Group", "productGroup"], ["Product Name", "productName"], ["Baseline Month", "baselineMonth", "month"],
  ["Baseline $", "baselineAmount", "money"], ["Type", "type"], ["Why (flags)", "why"], ["Rating", "rating"], ["Full ID", "fullId"], ["Student Org ID", "studentOrgId"], ["Line Key", "key"]];

/** Rows of the Adjustment Lines tab (header first), sorted CSM > account > month like the CSM tab. */
function FY27_adjustmentRows_(lines) {
  const typeOf = function (L) {
    const f = (L.flags || []).join(" | ");
    if (FY27_num_(L.baselineAmount) < 0 || /Negative adjustment/.test(f)) return "Negative adjustment";
    if (/Adjustment \(derived\)/.test(f)) return "Positive - extra students (matched to OTC)";
    if (/Adjustment \(likely\)/.test(f)) return "Positive - likely adjustment (engine guess: small for this product)";
    return "Positive - flagged as an adjustment in Tableau";
  };
  const sorted = (lines || []).slice().sort(function (a, b) {
    return ((a.csm ? 0 : 1) - (b.csm ? 0 : 1)) || (a.csm < b.csm ? -1 : a.csm > b.csm ? 1 : 0) || (a.accountName < b.accountName ? -1 : a.accountName > b.accountName ? 1 : 0) ||
      (a.baselineMonth < b.baselineMonth ? -1 : a.baselineMonth > b.baselineMonth ? 1 : 0) || (a.forecastMonth < b.forecastMonth ? -1 : a.forecastMonth > b.forecastMonth ? 1 : 0);
  });
  const val = function (v) { return v === undefined || v === null ? "" : v; };
  const rows = sorted.map(function (L) {
    const v = Object.assign({}, L, { type: typeOf(L), why: (L.flags || []).join(" | "), csm: L.csm || (L.rating === "Black" ? "(no CSM - dropped)" : "(no CSM)") });
    return FY27_ADJ_COLUMNS.map(function (c) { return val(v[c[1]]); });
  });
  return { header: FY27_ADJ_COLUMNS.map(function (c) { return c[0]; }), rows: rows,
           total: sorted.reduce(function (t, L) { return t + FY27_num_(L.baselineAmount); }, 0) };
}

const FY27_PENDING_COLUMNS = [["CSM", "csm"], ["Account Name", "accountName"], ["Parent Account", "parentAccount"], ["Product Group", "productGroup"], ["Product Name", "productName"], ["Forecast Month", "forecastMonth", "month"],
  ["Contract End", "contractEnd", "month"], ["Rating", "rating"], ["Why pending", "why"], ["Forecast $ (full)", "forecastAmount", "money"], ["Weight", "weight", "pct"],
  ["Weighted $", "weightedAmount", "money"], ["Baseline $", "baselineAmount", "money"], ["Baseline Month", "baselineMonth", "month"], ["Weight Basis", "segment"],
  ["Full ID", "fullId"], ["Line Key", "key"],
  // everything below is for slicing without a separate analysis (the Dashboard and Pending Summary find columns by header, not by letter)
  ["Forecast Quarter", "forecastQuarter"], ["Months Past End", "monthsPast", "num"], ["Age Bucket", "ageBucket"], ["Prior Booking Type", "priorBookingType"],
  ["Client Category", "clientCategory"], ["Client Sub-Category", "clientSubCategory"], ["Billing State", "billingState"], ["Account Owner", "accountOwner"], ["Sales Rep", "salesRep"],
  ["Contract ID", "contractId"], ["Contract Start", "contractStart", "month"], ["Est. Students", "estStudents"], ["Price", "price", "money"], ["Prior Cohorts", "priorCohorts"],
  ["CSM Note", "csmNote"], ["Other Flags", "otherFlags"]];

/** How long a contract had been over at the forecast month, in the buckets the pending summary uses. */
const FY27_PENDING_AGE_BUCKETS = ["1-3 months", "4-6 months", "7-12 months", "13+ months", "No contract end date"];
function FY27_pendingAge_(L) {
  if (!L.contractEnd) return { months: "", bucket: "No contract end date" };
  const n = L.forecastMonth ? FY27_monthDiff_(L.forecastMonth, L.contractEnd) : 0;
  return { months: n, bucket: n <= 3 ? "1-3 months" : n <= 6 ? "4-6 months" : n <= 12 ? "7-12 months" : "13+ months" };
}

/** Gray (teach-out) accounts are not on the Pending Contracts list or in its totals; Black lines are already Not Expected. */
function FY27_pendingCounts_(L) { return L.rating !== "Gray"; }

/** Rows of the Pending Contracts tab (header first): every Pending Contract line (contract ended, or no contract in OTC), sorted CSM > account > month. */
function FY27_pendingRows_(lines) {
  const pend = (lines || []).filter(function (L) { return L.expectation === "Pending Contract" && FY27_pendingCounts_(L); });
  const sorted = pend.slice().sort(function (a, b) {
    return ((a.csm ? 0 : 1) - (b.csm ? 0 : 1)) || (a.csm < b.csm ? -1 : a.csm > b.csm ? 1 : 0) || (a.accountName < b.accountName ? -1 : a.accountName > b.accountName ? 1 : 0) ||
      (a.forecastMonth < b.forecastMonth ? -1 : a.forecastMonth > b.forecastMonth ? 1 : 0);
  });
  const val = function (v) { return v === undefined || v === null ? "" : v; };
  const whyOf = function (L) {
    if (L.contractEnd) {
      const n = L.forecastMonth ? FY27_monthDiff_(L.forecastMonth, L.contractEnd) : 0;
      return "Contract ended " + L.contractEnd + (n > 0 ? " (" + n + " month" + (n === 1 ? "" : "s") + " before the forecast month)" : "");
    }
    return "No contract end date in OTC (or set to Pending by a CSM)";
  };
  const rows = sorted.map(function (L) {
    const age = FY27_pendingAge_(L), fl = L.flags || [];
    const v = Object.assign({}, L, { why: whyOf(L), parentAccount: L.parentAccount || "(no parent)", csm: L.csm || (L.rating === "Black" ? "(no CSM - dropped)" : "(no CSM)"), monthsPast: age.months, ageBucket: age.bucket,
      csmNote: fl.filter(function (f) { return /^Note: /.test(f); }).map(function (f) { return f.slice(6); }).join(" | "),
      otherFlags: fl.filter(function (f) { return !/^Note: /.test(f); }).join(" | ") });
    return FY27_PENDING_COLUMNS.map(function (c) { return val(v[c[1]]); });
  });
  const full = sorted.reduce(function (t, L) { return t + FY27_num_(L.forecastAmount); }, 0);
  const wtd = sorted.reduce(function (t, L) { return t + FY27_num_(L.weightedAmount); }, 0);
  const accts = {}; sorted.forEach(function (L) { accts[L.fullId || L.accountName] = true; });
  return { header: FY27_PENDING_COLUMNS.map(function (c) { return c[0]; }), rows: rows, full: full, weighted: wtd, accounts: Object.keys(accts).length };
}

/** "Dec 6 2:48 PM" for a saved-at value (a Date from the sheet, or text), "" when blank. Dates are read in the script's time zone. */
function FY27_stampText_(v) {
  if (v === undefined || v === null || v === "") return "";
  if (Object.prototype.toString.call(v) === "[object Date]") {
    if (isNaN(v.getTime())) return "";
    const mo = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][v.getMonth()];
    const h = v.getHours(), m = v.getMinutes();
    return mo + " " + v.getDate() + " " + (h % 12 === 0 ? 12 : h % 12) + ":" + (m < 10 ? "0" : "") + m + " " + (h < 12 ? "AM" : "PM");
  }
  return FY27_str_(v);
}

/**
 * What an edit on a CSM-tab row does on the tab itself, straight away, before the next refresh:
 *  - the line is Not Expected (category picked, or a reason picked with no category change): Forecast $ and Weighted $ show $0 and no amount is saved
 *    (the original stays in Calc: Amount); a typed amount is ignored because Not Expected wins
 *  - the category / reason edit takes it back out of Not Expected and Forecast $ is still the $0 shown for it: the original amount is put back and
 *    Weighted $ is blanked until the refresh
 * `touched` = the names of the input columns the edit covered. Returns the record to save plus the cell values to write (undefined = leave as is).
 */
function FY27_csmEditEffects_(headers, row, touched) {
  const g = function (n) { const i = headers.indexOf(n); return i < 0 ? "" : row[i]; };
  const rec = FY27_overrideRecFromCsmRow_(headers, row);
  const cat = FY27_str_(rec["Forecast Category"]), reason = FY27_str_(rec["Not Expected Reason"]);
  const ne = cat === "Not Expected" || (cat === "" && reason !== "");
  const fx = { rec: rec, ne: ne, amount: undefined, weighted: undefined };
  const nonZero = function (v) { return FY27_str_(v) !== "" && Math.abs(FY27_num_(v)) > 0.005; };
  if (ne) {
    rec["Override Amount"] = "";
    if (nonZero(g("Forecast $"))) fx.amount = 0;
    if (nonZero(g("Weighted $"))) fx.weighted = 0;
  } else if (touched.indexOf("Forecast $") < 0 && (touched.indexOf("Forecast Category") >= 0 || touched.indexOf("Not Expected Reason") >= 0) &&
             FY27_str_(g("Forecast $")) !== "" && !nonZero(g("Forecast $")) && nonZero(g("Calc: Amount"))) {
    rec["Override Amount"] = "";
    fx.amount = FY27_num_(g("Calc: Amount"));
    fx.weighted = "";
  }
  rec.empty = ["Override Amount", "Override Month", "Forecast Category", "Not Expected Reason", "Roster Stage", "CSM Override", "Comment"].every(function (f) { return FY27_str_(rec[f]) === ""; });
  return fx;
}

/** One CSM-tab row -> the record kept on the Overrides tab. */
function FY27_overrideRecFromCsmRow_(headers, row) {
  const g = function (n) { const i = headers.indexOf(n); return i < 0 ? "" : row[i]; };
  const same = function (a, b) { return FY27_str_(a) === FY27_str_(b); };
  const rec = {
    "Line Key": FY27_str_(g("Line Key")), "Account": g("Account Name"), "Product": g("Product Group") + " / " + g("Product Name"), "Forecast Month": g("Calc: Month"),
    "Override Amount": "", "Override Month": "", "Forecast Category": "", "Not Expected Reason": "", "Roster Stage": "", "CSM Override": "", "Comment": g("Comment")
  };
  // an override is only recorded where the cell now differs from the calculated value (typing the old value back clears it)
  const vm = FY27_monthKey_(g("Forecast Month")), cm = FY27_monthKey_(g("Calc: Month"));
  if (vm && vm !== cm) rec["Override Month"] = vm;
  const va = g("Forecast $"), ca = g("Calc: Amount");
  if (FY27_str_(va) !== "" && Math.abs(FY27_num_(va) - FY27_num_(ca)) > 0.005) rec["Override Amount"] = FY27_num_(va);
  if (FY27_str_(g("Forecast Category")) !== "" && !same(g("Forecast Category"), g("Calc: Category"))) rec["Forecast Category"] = g("Forecast Category");
  if (FY27_str_(g("Not Expected Reason")) !== "" && !same(g("Not Expected Reason"), g("Calc: Reason"))) rec["Not Expected Reason"] = g("Not Expected Reason");
  if (FY27_str_(g("Roster Stage")) !== "" && !same(g("Roster Stage"), g("Calc: Stage"))) rec["Roster Stage"] = g("Roster Stage");
  if (FY27_str_(g("CSM")) !== "" && !/^\(no CSM/.test(FY27_str_(g("CSM"))) && !same(g("CSM"), g("Calc: CSM"))) rec["CSM Override"] = FY27_str_(g("CSM"));
  rec.empty = ["Override Amount", "Override Month", "Forecast Category", "Not Expected Reason", "Roster Stage", "CSM Override", "Comment"].every(function (f) { return FY27_str_(rec[f]) === ""; });
  return rec;
}

/**
 * Upsert a record into the Overrides store (a 2-D array of values below `header`). A record with every input blank removes the stored row.
 * Returns { values, action: "added" | "updated" | "removed" | "none" }.
 */
function FY27_upsertOverride_(header, values, rec, keyField) {
  keyField = keyField || "Line Key";
  const col = function (n) { return header.indexOf(n); };
  const kc = col(keyField);
  let idx = -1;
  for (let i = 0; i < values.length; i++) if (FY27_str_(values[i][kc]) === rec[keyField]) { idx = i; break; }
  if (rec.empty) {
    if (idx < 0) return { values: values, action: "none" };
    const out = values.slice(); out.splice(idx, 1);
    return { values: out, action: "removed" };
  }
  const row = idx >= 0 ? values[idx].slice() : header.map(function () { return ""; });
  Object.keys(rec).forEach(function (k) { const c = col(k); if (c >= 0) row[c] = rec[k]; });
  const out2 = values.slice();
  if (idx >= 0) { out2[idx] = row; return { values: out2, action: "updated" }; }
  out2.push(row);
  return { values: out2, action: "added" };
}

/** Rows of the Baseline Review tab (one per Tableau / Adjustments baseline row), sorted CSM > account > month, tags pre-filled. */
const FY27_BASELINE_COLUMNS = ["CSM", "Account Name", "Product Group", "Product Name", "Baseline Month", "Baseline $", "Baseline Tag", "Comment", "Saved?", "State", "Looks like", "Rating", "Billing ID", "Full ID", "Booking ID", "Source Tab", "Baseline Key"];
function FY27_baselineReviewRows_(baselineRows, lineReview) {
  const sorted = baselineRows.slice().sort(function (a, b) {
    return (a.csm < b.csm ? -1 : a.csm > b.csm ? 1 : 0) || (a.account < b.account ? -1 : a.account > b.account ? 1 : 0) || (a.baseMonth < b.baseMonth ? -1 : a.baseMonth > b.baseMonth ? 1 : 0);
  });
  return sorted.map(function (r) {
    const looks = r.suggest !== undefined ? r.suggest : (r.amount < 0 ? "Negative adjustment" : r.isAdj ? "Adjustment" : "");
    return [r.csm, r.account, r.group, r.productName, r.baseMonth, r.amount, r.tag, r.comment, "", r.state, looks, r.rating, r.billingId, r.fullId, r.bookingId, r.fromAdjTab ? "Adjustments" : "Tableau", r.key];
  });
}

/**
 * What changed since the previous refresh. prevRows = the previous snapshot block as objects keyed by the Forecast Snapshots headers (Forecast Month already a "yyyy-mm" key);
 * lines = this build's forecast lines. Every line gets ONE reason, in this order: New line, Dropped line, Rating changed, Category changed, Baseline changed (a refreshed actual),
 * Amount changed, Weight changed, Month moved, Unchanged. Each reason's weighted $ change adds up to the total weighted change on the lines.
 * Baseline $ is compared only when the previous snapshot had it (snapshots made before that column existed do not).
 */
function FY27_whatChanged_(prevRows, lines, topN) {
  const REASONS = ["New line", "Dropped line", "Rating changed", "Category changed", "Baseline changed", "Amount changed", "Weight changed", "Month moved"];
  const MOVED = "Baseline moved between lines";
  const money = function (v) { return FY27_num_(v); };
  const near = function (a, b) { return Math.abs(a - b) < 0.5; };
  const prevBy = {};
  (prevRows || []).forEach(function (r) { const k = FY27_str_(r["Line Key"]); if (k) prevBy[k] = r; });
  const hasBase = (prevRows || []).some(function (r) { return r["Baseline $"] !== undefined && r["Baseline $"] !== ""; });
  const rows = [], seen = {};
  (lines || []).forEach(function (L) {
    const p = prevBy[L.key]; seen[L.key] = true;
    const now = { baseline: money(L.baselineAmount), full: money(L.forecastAmount), weighted: money(L.weightedAmount), weight: FY27_num_(L.weight), rating: FY27_str_(L.rating), category: FY27_str_(L.expectation), month: FY27_str_(L.forecastMonth) };
    if (!p) { rows.push({ line: L, reason: "New line", prev: null, now: now, delta: now.weighted, baseDelta: hasBase ? now.baseline : 0 }); return; }
    const prev = { baseline: p["Baseline $"] === undefined || p["Baseline $"] === "" ? null : money(p["Baseline $"]), full: money(p["Forecast $ (full)"]), weighted: money(p["Weighted $"]), weight: FY27_num_(p["Weight"]),
      rating: FY27_str_(p["Rating"]), category: FY27_str_(p["Forecast Category"]), month: FY27_str_(p["Forecast Month"]) };
    let reason = "";
    if (prev.rating !== now.rating) reason = "Rating changed";
    else if (prev.category !== now.category) reason = "Category changed";
    else if (prev.baseline !== null && !near(prev.baseline, now.baseline)) reason = "Baseline changed";
    else if (!near(prev.full, now.full)) reason = "Amount changed";
    else if (Math.abs(prev.weight - now.weight) > 0.0005 || !near(prev.weighted, now.weighted)) reason = "Weight changed";
    else if (prev.month !== now.month) reason = "Month moved";
    rows.push({ line: L, reason: reason, prev: prev, now: now, delta: now.weighted - prev.weighted, baseDelta: prev.baseline === null ? 0 : now.baseline - prev.baseline });
  });
  (prevRows || []).forEach(function (p) {
    const k = FY27_str_(p["Line Key"]);
    if (!k || seen[k]) return; seen[k] = true;
    const prev = { baseline: p["Baseline $"] === undefined || p["Baseline $"] === "" ? null : money(p["Baseline $"]), full: money(p["Forecast $ (full)"]), weighted: money(p["Weighted $"]), weight: FY27_num_(p["Weight"]),
      rating: FY27_str_(p["Rating"]), category: FY27_str_(p["Forecast Category"]), month: FY27_str_(p["Forecast Month"]) };
    rows.push({ line: { key: k, accountName: p["Account Name"], parentAccount: p["Parent Account"], csm: p["CSM"], productGroup: p["Product Group"] }, reason: "Dropped line", prev: prev, now: null, delta: -prev.weighted, baseDelta: prev.baseline === null ? 0 : -prev.baseline });
  });
  // Baseline is last year's bookings: a rating never changes it. When a line is split, re-keyed or replaced, its baseline moves to another line of the same account, product group and month,
  // and the old line would show a baseline drop under whatever reason labels it (often "Rating changed"). The part that cancels out inside such a group is reported on its own row instead.
  const byAcct = {};
  rows.forEach(function (x) {
    x.baseMoved = 0;
    if (!x.baseDelta) return;
    const k = [FY27_str_(x.line.accountName), FY27_str_(x.line.productGroup), x.now ? x.now.month : x.prev.month].join("|");
    (byAcct[k] = byAcct[k] || []).push(x);
  });
  Object.keys(byAcct).forEach(function (k) {
    const g = byAcct[k]; if (g.length < 2) return;
    const pos = g.reduce(function (t, x) { return t + Math.max(x.baseDelta, 0); }, 0), neg = g.reduce(function (t, x) { return t + Math.max(-x.baseDelta, 0); }, 0);
    const cancel = Math.min(pos, neg); if (cancel < 0.5) return;
    g.forEach(function (x) { x.baseMoved = x.baseDelta > 0 ? x.baseDelta * cancel / pos : x.baseDelta * cancel / neg; });
  });
  const reasons = REASONS.map(function (r) {
    const sub = rows.filter(function (x) { return x.reason === r; });
    return { reason: r, lines: sub.length, delta: sub.reduce(function (t, x) { return t + x.delta; }, 0), baseDelta: sub.reduce(function (t, x) { return t + x.baseDelta - x.baseMoved; }, 0) };
  });
  const movedRows = rows.filter(function (x) { return Math.abs(x.baseMoved) >= 0.5; });
  if (movedRows.length) reasons.push({ reason: MOVED, lines: movedRows.length, delta: 0, baseDelta: movedRows.reduce(function (t, x) { return t + x.baseMoved; }, 0) });
  const groups = {};
  rows.forEach(function (x) {
    const g = FY27_str_(x.line.productGroup) || "(none)";
    const o = groups[g] = groups[g] || { group: g, prev: 0, now: 0, basePrev: 0, baseNow: 0 };
    if (x.prev) { o.prev += x.prev.weighted; o.basePrev += x.prev.baseline === null ? 0 : x.prev.baseline; }
    if (x.now) { o.now += x.now.weighted; o.baseNow += x.now.baseline; }
  });
  const byGroup = Object.keys(groups).sort().map(function (g) { const o = groups[g]; return { group: g, prev: o.prev, now: o.now, delta: o.now - o.prev, basePrev: o.basePrev, baseNow: o.baseNow }; });
  const movers = rows.filter(function (x) { return x.reason && (Math.abs(x.delta) >= 0.5 || Math.abs(x.baseDelta) >= 0.5 || x.reason === "Rating changed" || x.reason === "Category changed"); })
    .sort(function (a, b) { return Math.abs(b.delta) - Math.abs(a.delta) || Math.abs(b.baseDelta) - Math.abs(a.baseDelta); }).slice(0, topN === undefined ? 40 : topN);
  return {
    hasBaseline: hasBase, reasons: reasons, byGroup: byGroup, movers: movers,
    changed: rows.filter(function (x) { return x.reason; }).length, unchanged: rows.filter(function (x) { return !x.reason; }).length,
    totalDelta: rows.reduce(function (t, x) { return t + x.delta; }, 0), baseDelta: rows.reduce(function (t, x) { return t + x.baseDelta; }, 0)
  };
}

/* ---------------- what changed over a week, who changed it, snapshot thinning ---------------- */

/** What the What Changed tab can be compared with (the picker on that tab). */
const FY27_WC_MODES = ["Start of this week (Mon)", "Last refresh", "7 days ago", "Start of last week (Mon)", "Start of this month"];

function FY27_addDays_(ymd, n) {
  const p = String(ymd).split("-").map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
  const z = function (v) { return (v < 10 ? "0" : "") + v; };
  return d.getUTCFullYear() + "-" + z(d.getUTCMonth() + 1) + "-" + z(d.getUTCDate());
}

/**
 * Which earlier snapshot to compare with. stamps = the stamps of the EARLIER snapshots, ascending ("yyyy-MM-dd HH:mm:ss", text), nowStamp = this build.
 * "Start of this week (Mon)" = the last snapshot taken before this Monday 00:00 (i.e. how the forecast stood when the prior calendar week ended); "Start of last week (Mon)" the
 * same for the Monday before; "7 days ago" = the last snapshot at or before this time a week ago; "Start of this month"; "Last refresh" = the previous snapshot.
 * When nothing is old enough yet the oldest snapshot is used and fallback is true. Returns { stamp, fallback } or null when there are no earlier snapshots.
 */
function FY27_compareStamp_(stamps, nowStamp, mode) {
  if (!stamps || !stamps.length) return null;
  const now = String(nowStamp), d = now.slice(0, 10), time = now.slice(10);
  if (mode === "Last refresh") return { stamp: stamps[stamps.length - 1], fallback: false };
  const dow = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))).getUTCDay();
  const monday = FY27_addDays_(d, -((dow + 6) % 7));
  let limit, inclusive = false;
  if (mode === "Start of last week (Mon)") limit = FY27_addDays_(monday, -7) + " 00:00:00";
  else if (mode === "7 days ago") { limit = FY27_addDays_(d, -7) + time; inclusive = true; }
  else if (mode === "Start of this month") limit = d.slice(0, 8) + "01 00:00:00";
  else limit = monday + " 00:00:00";
  let pick = null;
  stamps.forEach(function (s) { const t = String(s); if (inclusive ? t <= limit : t < limit) pick = t; });
  return pick === null ? { stamp: String(stamps[0]), fallback: true } : { stamp: pick, fallback: false };
}

/** The input fields a CSM can change on the CSM tab: [Overrides tab field, name shown, Calc column holding what the model said]. */
const FY27_EDIT_FIELDS = [["Override Month", "Forecast Month", "Calc: Month"], ["Override Amount", "Forecast $", "Calc: Amount"], ["Forecast Category", "Forecast Category", "Calc: Category"],
  ["Not Expected Reason", "Not Expected Reason", "Calc: Reason"], ["Roster Stage", "Roster Stage", "Calc: Stage"], ["CSM Override", "CSM", "Calc: CSM"], ["Comment", "Comment", null]];

/**
 * What one edit on the CSM tab changed, as [{ label, from, to }]. prev = the earlier saved override of that line (object by Overrides field, or null), rec = the record now,
 * calc = what the model said (object keyed by the Calc: column names), ne = the line is now Not Expected. "From" is the earlier override, else what the model said; "to" the new
 * override, else back to what the model says. Picking a reason alone sets Not Expected, so the category is shown as changed too.
 */
function FY27_csmEditFields_(prev, rec, calc, ne) {
  prev = prev || {}; calc = calc || {};
  const norm = function (field, v) {
    const t = FY27_str_(v);
    if (t === "") return "";
    if (field === "Override Month") return FY27_monthKey_(v) || t;
    if (field === "Override Amount") return String(Math.round(FY27_num_(v) * 100) / 100);
    return t;
  };
  const out = [];
  FY27_EDIT_FIELDS.forEach(function (f) {
    const had = FY27_str_(prev[f[0]]) !== "";
    const model = f[2] ? norm(f[0], calc[f[2]]) : "";
    const from = had ? norm(f[0], prev[f[0]]) : model;
    let to = FY27_str_(rec[f[0]]) !== "" ? norm(f[0], rec[f[0]]) : model;
    if (f[0] === "Forecast Category" && FY27_str_(rec[f[0]]) === "" && ne) to = "Not Expected";
    if (f[0] === "Comment") { to = FY27_str_(rec[f[0]]); }
    if (from !== to) out.push({ label: f[1], from: from, to: to });
  });
  return out;
}

/** Change Log rows: [When, Who, Tab, Account, Product, Line Key, Field, From, To, Comment], one per changed field. The comment is the one typed with the edit. */
const FY27_CHANGE_LOG_HEADER = ["When", "Who", "Tab", "Account", "Product", "Line Key", "Field", "From", "To", "Comment"];
function FY27_changeEntries_(o) {
  return (o.fields || []).filter(function (f) { return FY27_str_(f.from) !== FY27_str_(f.to); }).map(function (f) {
    return [o.when, o.who || "(unknown)", o.tab, o.account || "", o.product || "", o.key || "", f.label, f.from, f.to, f.label === "Comment" ? "" : (o.comment || "")];
  });
}

/**
 * Attach who changed each mover and what they typed. entries = Change Log rows as objects (by header); only entries after sinceStamp count. Each mover gets
 * edit = { who, when, text, comment, count } for the latest edit on its line key (count = how many edits fell in the window), or null.
 */
function FY27_attachEdits_(movers, entries, sinceStamp) {
  const by = {};
  (entries || []).forEach(function (e) {
    const w = FY27_str_(e["When"]);
    if (!w || w <= String(sinceStamp)) return;
    const k = FY27_str_(e["Line Key"]);
    if (k) (by[k] = by[k] || []).push(e);
  });
  (movers || []).forEach(function (x) {
    const es = (by[FY27_str_(x.line && x.line.key)] || []).slice().sort(function (a, b) { return FY27_str_(a["When"]) < FY27_str_(b["When"]) ? -1 : FY27_str_(a["When"]) > FY27_str_(b["When"]) ? 1 : 0; });
    if (!es.length) { x.edit = null; return; }
    const last = es[es.length - 1];
    const same = es.filter(function (e) { return e["When"] === last["When"] && e["Who"] === last["Who"]; });
    const shown = function (v) { return FY27_str_(v) === "" ? "(blank)" : FY27_str_(v); };
    let comment = "";
    for (let i = es.length - 1; i >= 0 && !comment; i--) comment = FY27_str_(es[i]["Comment"]) || (es[i]["Field"] === "Comment" ? FY27_str_(es[i]["To"]) : "");
    const edited = [];
    es.forEach(function (e) { if (edited.indexOf(e["When"] + "|" + e["Who"]) < 0) edited.push(e["When"] + "|" + e["Who"]); });
    x.edit = { who: last["Who"], when: last["When"], comment: comment, count: edited.length,
      text: same.filter(function (e) { return e["Field"] !== "Comment"; }).map(function (e) { return e["Field"] + ": " + shown(e["From"]) + " -> " + shown(e["To"]); }).join("; ") };
  });
  return movers;
}

/**
 * Which snapshot rows to delete. stamps = the stamp of every data row (ascending, a block is contiguous). With thinDaily, every block of the newest day stays but only the
 * LAST block of each earlier day does; then only the newest `keep` blocks stay. Returns [{ from, count }] (0-based offsets into stamps), last range first so they can be deleted in turn.
 */
function FY27_snapshotDeletePlan_(stamps, keep, thinDaily) {
  const blocks = [];
  (stamps || []).forEach(function (s, i) { const b = blocks[blocks.length - 1]; if (b && b.stamp === String(s)) b.count++; else blocks.push({ stamp: String(s), from: i, count: 1 }); });
  let kept = blocks.slice();
  if (thinDaily && blocks.length) {
    const today = blocks[blocks.length - 1].stamp.slice(0, 10), lastOfDay = {};
    blocks.forEach(function (b, i) { lastOfDay[b.stamp.slice(0, 10)] = i; });
    kept = blocks.filter(function (b, i) { return b.stamp.slice(0, 10) === today || lastOfDay[b.stamp.slice(0, 10)] === i; });
  }
  const n = Math.max(1, Number(keep) || 30);
  if (kept.length > n) kept = kept.slice(kept.length - n);
  const keepFrom = {}; kept.forEach(function (b) { keepFrom[b.from] = true; });
  const merged = [];
  blocks.filter(function (b) { return !keepFrom[b.from]; }).forEach(function (b) {
    const m = merged[merged.length - 1];
    if (m && m.from + m.count === b.from) m.count += b.count; else merged.push({ from: b.from, count: b.count });
  });
  return merged.reverse();
}

/* ---------------- roster outreach: who needs a roster request, held by the CSM, sent, marked ---------------- */

const FY27_HOLD_VALUE = "Hold - I will send it myself";
const FY27_HOLD_HEADER = ["Full ID", "Account", "Hold", "Reason", "Updated By", "Updated At"];
const FY27_OUTREACH_LOG_HEADER = ["When", "Who", "Full ID", "Account", "Contact email", "Cohorts", "Line Keys", "Batch"];
const FY27_CONTACTS_HEADER = ["Full ID", "Account Name", "First Name", "Last Name", "Email", "Title"];
// the Roster Outreach tab: Hold and Hold reason are the CSM's; the last five columns are hidden and feed the Salesloft file
const FY27_OUTREACH_HEADERS = ["Status", "CSM", "Account", "Hold", "Hold reason", "First start", "Cohorts needing a roster", "Students expected", "Forecast $ at stake", "Rating", "Contact", "Contact email",
  "Last emailed", "Check before sending", "First Name", "Last Name", "Title", "Full ID", "Line Keys", "Mailbox"];

/** Whole days from stamp a to stamp b (both start "yyyy-mm-dd"). */
function FY27_daysBetween_(a, b) {
  const p = function (s) { const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; };
  return Math.round((p(b) - p(a)) / 86400000);
}

/** The shared inbox ("Nursing" / "Med") that sends for a product group, from a map {name: [product groups]}; "" when no map or no match. */
function FY27_mailboxOf_(group, map) {
  const g = FY27_str_(group).toUpperCase(), m = map || {};
  const names = Object.keys(m);
  for (let i = 0; i < names.length; i++) if ((m[names[i]] || []).some(function (x) { return FY27_str_(x).toUpperCase() === g; })) return names[i];
  return "";
}

/**
 * The clients that need a roster request, one row per client (one email per client, all its cohorts in it). A line qualifies when its Roster Stage is still "Not started", it is not
 * Not Expected / Captured, it is made of roster-chasing cohorts that OTC already has (a cohort name), and its start month is no later than `today` + windowMonths (a start month that has
 * passed still qualifies and is flagged). o = { today: "yyyy-mm", nowStamp, windowMonths, minDays, highValue, holds: {id15: {hold, reason}}, sent: {id15: stamp}, contacts: {id15: {first,last,email,title}} }.
 * Status: Held by CSM | Renewal first (the contract has ended: a renewal talk, not a roster request) | Sent <date> - waiting | No contact | Ready.
 */
function FY27_rosterOutreach_(lines, o) {
  o = o || {};
  const win = o.windowMonths === undefined ? 3 : o.windowMonths, minDays = o.minDays === undefined ? 14 : o.minDays;
  const holds = o.holds || {}, sent = o.sent || {}, contacts = o.contacts || {};
  const by = {}, order = [];
  (lines || []).forEach(function (L) {
    if (FY27_str_(L.stage).indexOf("Not started") < 0) return;
    if (L.expectation === "Not Expected" || L.expectation === "Captured") return;
    if (L.bookingType !== "Roster Chasing" && L.bookingType !== "Mix") return;
    if (!FY27_str_(L.cohortNames)) return;
    const m = FY27_monthKey_(L.forecastMonth);
    if (!m || FY27_monthDiff_(m, o.today) > win) return;
    // only the NEW cohorts of the line are asked for (a rebooking, an already booked / submitted cohort or one that needs no roster is left out); a line without cohort detail counts as one cohort
    const cps = Array.isArray(L.cohortParts) ? L.cohortParts.filter(function (p) { return p.chase; }) : null;
    if (cps && !cps.length) return;
    const k = Array.isArray(L.cohortParts) && L.partsFull > 0 ? FY27_num_(L.forecastAmount) / L.partsFull : 1;   // a CSM amount change keeps the proportions
    const use = cps || [{ name: FY27_str_(L.cohortNames), product: FY27_str_(L.productName), students: FY27_num_(L.estStudents), amount: FY27_num_(L.forecastAmount) / k, weighted: FY27_num_(L.weightedAmount) / k }];
    const id = FY27_id15_(L.fullId) || "name:" + FY27_str_(L.accountName);
    let c = by[id];
    if (!c) { c = by[id] = { fullId: FY27_id15_(L.fullId), account: FY27_str_(L.accountName), parent: FY27_str_(L.parentAccount), csms: [], rating: FY27_str_(L.rating), firstMonth: m, cohorts: [], students: 0, value: 0, weighted: 0, keys: [], pending: false, categories: {}, boxes: {} }; order.push(id); }
    if (L.csm && c.csms.indexOf(L.csm) < 0) c.csms.push(L.csm);
    if (m < c.firstMonth) c.firstMonth = m;
    let lineStudents = 0, lineValue = 0;
    const byProduct = {}, productOrder = [];
    use.forEach(function (p) {
      const pk = p.product || "";
      if (!byProduct[pk]) { byProduct[pk] = { names: [], students: 0 }; productOrder.push(pk); }
      byProduct[pk].names.push(p.name); byProduct[pk].students += p.students;
      lineStudents += p.students; lineValue += p.amount * k;
      c.weighted += p.weighted * k;
    });
    c.students += lineStudents; c.value += lineValue;
    productOrder.forEach(function (pk) {
      const b = byProduct[pk];
      c.cohorts.push((pk ? pk + ": " : "") + b.names.join("; ") + " (" + (b.students > 0 ? b.students + " students, " : "") + "starts " + m + ")");
    });
    if (L.key) c.keys.push(L.key);
    const box = FY27_mailboxOf_(L.productGroup, o.mailboxes);
    if (box) c.boxes[box] = (c.boxes[box] || 0) + Math.max(lineValue, 1);
    if (L.expectation === "Pending Contract") c.pending = true;
  });
  const rank = { "Ready": 0, "No contact": 1, "Renewal first": 2, "Held by CSM": 3 };
  const rows = order.map(function (id) {
    const c = by[id], h = holds[c.fullId] || null, ct = contacts[c.fullId] || null, last = sent[c.fullId] || "";
    const hasHold = !!(h && FY27_str_(h.hold) !== "");
    const waiting = last && o.nowStamp && FY27_daysBetween_(last, o.nowStamp) < minDays;
    const flags = [];
    if (o.highValue > 0 && c.value >= o.highValue) flags.push("High value: consider sending it yourself");
    if (/^(red|gray|grey)$/i.test(c.rating)) flags.push("Rating is " + c.rating + ": consider a personal note");
    if (FY27_monthDiff_(c.firstMonth, o.today) < 0) flags.push("Start month has passed");
    if (c.csms.length > 1) flags.push("More than one CSM on this client");
    const boxNames = Object.keys(c.boxes).sort(function (a, b) { return c.boxes[b] - c.boxes[a]; });
    if (boxNames.length > 1) flags.push("Has " + boxNames.join(" and ") + " lines: one email from the " + boxNames[0] + " inbox");
    const status = hasHold ? "Held by CSM" : c.pending ? "Renewal first" : waiting ? "Sent " + String(last).slice(0, 10) + " - waiting" : !(ct && FY27_str_(ct.email)) ? "No contact" : "Ready";
    return { fullId: c.fullId, account: c.account, parent: c.parent, csm: c.csms.join(" / "), rating: c.rating, firstMonth: c.firstMonth, cohorts: c.cohorts.join("; "), students: c.students, value: c.value,
      weighted: c.weighted, keys: c.keys, status: status, hold: hasHold ? h.hold : "", holdReason: h ? FY27_str_(h.reason) : "", lastSent: String(last).slice(0, 10),
      mailbox: boxNames[0] || "", contact: ct ? (FY27_str_(ct.first) + " " + FY27_str_(ct.last)).trim() : "", email: ct ? FY27_str_(ct.email) : "", first: ct ? FY27_str_(ct.first) : "", last: ct ? FY27_str_(ct.last) : "", title: ct ? FY27_str_(ct.title) : "", flags: flags };
  });
  rows.sort(function (a, b) {
    const ra = rank[a.status] === undefined ? 4 : rank[a.status], rb = rank[b.status] === undefined ? 4 : rank[b.status];
    return (ra - rb) || (a.csm < b.csm ? -1 : a.csm > b.csm ? 1 : 0) || (a.firstMonth < b.firstMonth ? -1 : a.firstMonth > b.firstMonth ? 1 : 0) || (a.account < b.account ? -1 : a.account > b.account ? 1 : 0);
  });
  return rows;
}

/** One row of the Roster Outreach tab, in FY27_OUTREACH_HEADERS order. */
function FY27_outreachTabRow_(r) {
  return [r.status, r.csm, r.account, r.hold, r.holdReason, r.firstMonth, r.cohorts, r.students || "", r.value, r.rating, r.contact, r.email, r.lastSent, r.flags.join(" | "), r.first, r.last, r.title, r.fullId, r.keys.join(";"), r.mailbox || ""];
}

/** The Salesloft file: one line per Ready client, from the Roster Outreach tab rows (objects by FY27_OUTREACH_HEADERS). The last three columns are for the Mark-as-sent step; leave them unmapped on import. */
const FY27_SALESLOFT_HEADER = ["email", "first_name", "last_name", "title", "account_name", "csm", "first_cohort_start", "student_count", "cohort_list", "Full ID", "Line Keys", "Marked sent", "mailbox"];
function FY27_salesloftRows_(tabRows) {
  return (tabRows || []).filter(function (r) { return FY27_str_(r["Status"]) === "Ready" && FY27_str_(r["Contact email"]) !== "" && FY27_str_(r["Hold"]) === ""; }).map(function (r) {
    return [r["Contact email"], r["First Name"], r["Last Name"], r["Title"], r["Account"], r["CSM"], r["First start"], r["Students expected"], r["Cohorts needing a roster"], r["Full ID"], r["Line Keys"], "", r["Mailbox"] || ""];
  });
}

/**
 * Marking a Salesloft file as sent: for every file row not yet marked, set Roster Stage on each of its lines (Overrides store), keeping the line's own comment and adding one, never moving a line
 * that is already at Received - held / Submitted backwards. file = rows as in FY27_SALESLOFT_HEADER. Returns { overrides (new store values), outreachLog rows, changeLog rows, clients, lines, skipped }.
 */
function FY27_rosterSentPlan_(file, header, store, o) {
  const col = function (n) { return header.indexOf(n); };
  let values = store.map(function (r) { return r.slice(); });
  const logRows = [], changeRows = [];
  let clients = 0, lines = 0, skipped = 0;
  const noteText = "Roster request emailed via " + (o.via || "Salesloft") + " on " + String(o.when).slice(0, 10);
  (file || []).forEach(function (r) {
    if (FY27_str_(r[11]) !== "") { skipped++; return; }
    const keys = FY27_str_(r[10]).split(";").filter(function (k) { return k; });
    if (!keys.length) { skipped++; return; }
    clients++;
    keys.forEach(function (key) {
      const idx = values.findIndex(function (v) { return FY27_str_(v[col("Line Key")]) === key; });
      const prev = idx >= 0 ? values[idx][col("Roster Stage")] : "";
      if (prev === "Received - held" || prev === "Submitted") return;
      const oldComment = idx >= 0 ? FY27_str_(values[idx][col("Comment")]) : "";
      const rec = { "Line Key": key, "Account": r[4], "Roster Stage": o.stage, "Comment": oldComment && oldComment.indexOf(noteText) < 0 ? oldComment + " | " + noteText : (oldComment || noteText),
        "Updated By": o.who, "Updated At": o.whenDate, "Status": "Saved - applies at the next refresh", empty: false };
      values = FY27_upsertOverride_(header, values, rec).values;
      lines++;
      FY27_changeEntries_({ when: o.when, who: o.who, tab: "Roster Outreach", account: r[4], product: "", key: key, comment: noteText, fields: [{ label: "Roster Stage", from: FY27_str_(prev) || "Not started", to: o.stage }] })
        .forEach(function (x) { changeRows.push(x); });
    });
    logRows.push([o.when, o.who || "(unknown)", r[9], r[4], r[0], r[8], keys.join(";"), o.batch || ""]);
  });
  return { overrides: values, outreachLog: logRows, changeLog: changeRows, clients: clients, lines: lines, skipped: skipped };
}


/* ---------------- roster email: the wording, merged per client, ready to send from a shared Gmail inbox ---------------- */

const FY27_ROSTER_TEMPLATE_HEADER = ["Mailbox", "From address", "Subject", "Body", "Roster template link", "BCC (optional)"];
const FY27_ROSTER_TEMPLATE_BODY = [
  "Hello {first_name},", "",
  "We are getting ready for the upcoming cohort(s) at {account}:", "{cohort_list}", "",
  "To have your students set up and ready, please reply with the student roster for each cohort. The first cohort starts {first_start}, so the sooner the better.",
  "Roster template: {roster_link}", "",
  "If a roster is already on its way, or you have questions, just reply to this email.", "",
  "Thank you,", "{mailbox} Customer Success Team"].join("\n");
/** The starter rows of the Roster Email Templates tab: the person fills in the From address (and edits the wording). */
function FY27_rosterTemplateDefaults_() {
  return ["Nursing", "Med"].map(function (m) { return [m, "", "Roster needed for your upcoming " + m + " cohort(s) at {account}", FY27_ROSTER_TEMPLATE_BODY, "", ""]; });
}

/** Fill {placeholders}. A line that holds only an empty optional value ({roster_link}) is dropped. Returns { text, missing: [placeholders with no value] }. */
function FY27_mergeText_(tpl, vars) {
  const missing = [], optional = { roster_link: true };
  const lines = String(tpl === undefined || tpl === null ? "" : tpl).split("\n").filter(function (ln) {
    const names = (ln.match(/\{(\w+)\}/g) || []).map(function (x) { return x.slice(1, -1); });
    return !names.some(function (n) { return optional[n] && FY27_str_(vars[n]) === ""; });
  }).map(function (ln) {
    return ln.replace(/\{(\w+)\}/g, function (all, n) {
      if (!Object.prototype.hasOwnProperty.call(vars, n)) { if (missing.indexOf(all) < 0) missing.push(all); return all; }
      return FY27_str_(vars[n]);
    });
  });
  return { text: lines.join("\n").replace(/\n{3,}/g, "\n\n"), missing: missing };
}

function FY27_htmlEscape_(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
/** Plain wording to a small HTML body: escaped, line breaks kept, web links clickable. */
function FY27_emailHtml_(text) {
  return '<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.4">' +
    FY27_htmlEscape_(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>').replace(/\n/g, "<br>") + "</div>";
}

/**
 * One email per unsent row of the Salesloft file (rows as FY27_SALESLOFT_HEADER), merged with its mailbox's template row (as FY27_ROSTER_TEMPLATE_HEADER).
 * Returns { emails: [{ fileIndex, to, from, bcc, subject, text, html, mailbox }], problems: [{ fileIndex, account, problem }] }. A row with a problem is not in emails.
 */
function FY27_rosterEmails_(file, templates) {
  const tpl = {};
  (templates || []).forEach(function (t) { if (FY27_str_(t[0]) !== "") tpl[FY27_str_(t[0])] = t; });
  const emails = [], problems = [];
  (file || []).forEach(function (r, i) {
    if (FY27_str_(r[11]) !== "") return;                              // already marked
    const bad = function (p) { problems.push({ fileIndex: i, account: FY27_str_(r[4]), problem: p }); };
    const box = FY27_str_(r[12]), t = tpl[box];
    const to = FY27_str_(r[0]);
    if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(to)) return bad("The contact email '" + to + "' is not a single valid address");
    if (!t) return bad("No template row for the mailbox '" + box + "'");
    const from = FY27_str_(t[1]);
    if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(from)) return bad("The " + box + " row of the template tab has no valid From address");
    const first = FY27_str_(r[1]);
    const vars = { first_name: first || "there", account: FY27_str_(r[4]), csm: FY27_str_(r[5]), first_start: FY27_str_(r[6]), student_count: FY27_str_(r[7]), cohort_list: FY27_str_(r[8]).split("; ").join("\n"),
      mailbox: box, roster_link: FY27_str_(t[4]) };
    const sub = FY27_mergeText_(t[2], vars), body = FY27_mergeText_(t[3], vars);
    const miss = sub.missing.concat(body.missing);
    if (miss.length) return bad("The template uses " + miss.join(", ") + ", which is not a known field (known: first_name, account, csm, first_start, student_count, cohort_list, mailbox, roster_link)");
    if (FY27_str_(sub.text) === "" || FY27_str_(body.text) === "") return bad("The " + box + " template has an empty subject or body");
    emails.push({ fileIndex: i, to: to, from: from, bcc: FY27_str_(t[5]), subject: sub.text.replace(/\s*\n\s*/g, " "), text: body.text, html: FY27_emailHtml_(body.text), mailbox: box });
  });
  return { emails: emails, problems: problems };
}

/** The raw RFC 2822 message Gmail's API takes. enc.b64(str) = base64 of the UTF-8 bytes of str. Headers are encoded, so accented names and subjects survive. */
function FY27_mimeMessage_(m, enc) {
  const hdr = function (s) { return /^[\x20-\x7e]*$/.test(s) ? s : "=?UTF-8?B?" + enc.b64(s) + "?="; };
  const wrap = function (b) { return b.replace(/(.{76})/g, "$1\r\n"); };
  const lines = ["From: " + m.from, "To: " + m.to];
  if (FY27_str_(m.bcc) !== "") lines.push("Bcc: " + m.bcc);
  if (FY27_str_(m.replyTo) !== "") lines.push("Reply-To: " + m.replyTo);
  lines.push("Subject: " + hdr(m.subject), "MIME-Version: 1.0", "Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: base64", "", wrap(enc.b64(m.html)));
  return lines.join("\r\n");
}

/** The "Read Me" tab text for CSMs. */
function FY27_readmeLines_(cfg) {
  const w = cfg.WEIGHTS || {};
  const pct = function (k) { return Math.round((w[k] === undefined ? 1 : w[k]) * 100) + "%"; };
  return [
    ["FY" + cfg.FORECAST_YEAR + " FORECAST - HOW TO USE THIS FILE"],
    [""],
    ["WHAT YOU DO"],
    ["1. Open the tab '" + cfg.SHEETS.CSM + "'. Use the filter on the CSM column to show only your accounts."],
    ["2. Each row is one account, product group and month. The columns to the far right (Why, Booking Type, Cohort Names, Est. Students, Price, Prior-Year Cohorts, Weight Basis) show what the row is made of: a renewal, a rebooking, or roster chasing (an extra predicted cohort). One row per cohort is on the '" + cfg.SHEETS.DETAIL + "' tab. 'Baseline Month' and 'Baseline $' are what the client booked in " + (cfg.FORECAST_YEAR - 1) + "; 'Forecast Month' and 'Forecast $' are what we expect (both editable); 'Why' explains any flag."],
    ["3. If a row is wrong, TYPE OVER the YELLOW cells: Forecast Month, Forecast $, Forecast Category, Not Expected Reason, Roster Stage, and add a Comment. Everything else is calculated. A cell you changed turns ORANGE; put the old value back to undo it."],
    ["4. Your change is saved the moment you type it ('Saved?' shows the time) and is applied at the next refresh (until then the cell shows what you typed, in orange, and Weighted $ has not moved yet). You never have to touch any other tab."],
    ["5. Something the data does not know about (a new sale, a one-off)? Add a line on the tab '" + cfg.SHEETS.MANUAL + "'. The Status column tells you if it was accepted."],
    [""],
    ["THE FIVE CATEGORIES (Forecast Category)"],
    ["Captured - already booked."],
    ["Expected - we expect it to book as shown (counts " + pct("Expected") + " in the weighted forecast). The amount is last year's baseline; if OTC has fewer cohorts than the program booked last year (4 now, 5 last year) the amount is scaled to that share (80%), and cohorts beyond last year's count are added as At Risk lines at last year's average cohort value (25%). Check the 'Why' column for 'Fewer cohorts' and type the right amount in Forecast $ if the missing cohort is coming."],
    ["At Risk - could happen but we are not sure (weighted). The 'Why' says what is uncertain."],
    ["Pending Contract - the client's contract has ended or is not in the billing system yet; a renewal is needed first. Weighted by the account's health rating (Green " + Math.round(((cfg.PENDING_WEIGHT_BY_RATING || {}).green || 0) * 100) + "%, Yellow " + Math.round(((cfg.PENDING_WEIGHT_BY_RATING || {}).yellow || 0) * 100) + "%, Red " + Math.round(((cfg.PENDING_WEIGHT_BY_RATING || {}).red || 0) * 100) + "%, Gray " + Math.round(((cfg.PENDING_WEIGHT_BY_RATING || {}).gray || 0) * 100) + "%, Black " + Math.round(((cfg.PENDING_WEIGHT_BY_RATING || {}).black || 0) * 100) + "%), because signing can simply take longer. Every pending line is listed on the '" + cfg.SHEETS.PENDING_CONTRACTS + "' tab and totalled on the '" + cfg.SHEETS.PENDING_SUMMARY + "' tab (both read only). Two history-based limits apply after that: iHuman pending lines count at most " + Math.round((((cfg.PENDING_WEIGHT_CAP_BY_GROUP || {}).IHUMAN) || 1) * 100) + "%, and a Med / Allied flat-fee pending line whose contract ended " + ((cfg.PENDING_FLAT_FEE_AGED || {}).months || "n/a") + "+ months before the forecast month counts at " + Math.round((((cfg.PENDING_FLAT_FEE_AGED || {}).weight) || 0) * 100) + "%."],
    ["Not Expected - we do not expect it (counts $0). Picking a reason below is enough on its own to set Not Expected. Reasons: Lost, No Revenue This Term, Non-Recurring, Adjustment or Data Error. At the next refresh the Forecast $ becomes $0 on its own (you do not need to clear it); the amount it was worth stays in 'Value If Booked' on the Forecast tab."],
    [""],
    ["WEIGHTED $ - the number to use for totals"],
    ["'Forecast $ (full value)' is what the line is worth if it books. 'Weighted $' multiplies it by how likely that kind of line has been to book (Expected 100%, At Risk and Pending Contract lower, Not Expected 0%)."],
    ["Add up Weighted $, not Forecast $, for any total. Full value overstates the year."],
    [""],
    ["ACCOUNT RATING: GRAY AND BLACK"],
    ["Gray = a teach-out: the client is still with us but moving away, so only cohorts that already exist in OTC (rebookings) count; no new cohorts are expected. Black = the client is gone: every line that has not booked yet is Not Expected ($0, reason Lost). Orders already booked stay. If you know a Black or Gray account is really buying, type the amount in Forecast $ and it counts as Expected."],
    [""],
    ["ROSTER STAGE (where you are with the roster)"],
    ["Not started, Outreach sent (we emailed the roster request), In progress (the client is working on it), Received - held, Submitted, Not needed (rebookings and SSO need no new roster)."],
    [""],
    ["TIMING vs BASELINE"],
    ["Early / On time / Late is worked out for you from the forecast month. To move a month, type the new month over Forecast Month."],
    [""],
    ["CHECKING THE BASELINE (before anything is published)"],
    ["The tab '" + cfg.SHEETS.OTC_REVIEW + "' lists every OTC cohort for the forecast year. In the yellow OTC Tag column pick an 'exclude' tag for bad OTC data (duplicate, test order, not a real cohort): the row is removed from the forecast, the matching and the booking history at the next refresh, but stays on the tab with its tag and comment. 'Checked - correct' is a note. Saved as you type; clear the cell to undo."],
    ["The tab '" + cfg.SHEETS.OTC2_CHECK + "' appears when a raw OTC export tab (its name starts with '" + cfg.SHEETS.OTC2_PREFIX + "') is in the workbook. The main OTC tab is never edited or reduced. Orders the raw export has and the main one does not (same booking, product code and start month) are added to the forecast and tagged source 'OTC 2'; starts before " + (cfg.OTC2 && cfg.OTC2.FROM_MONTH) + " are ignored. The raw export has no account ID, so each school is matched by contract ID, booking ID, then account name; a school it cannot place is listed as 'Needs Full ID' (nothing is guessed): paste the account's Full ID in the yellow 'Your Full ID' column and refresh. 'Contract owner differs' lists contracts the two exports give to different accounts; nothing moves until you type Yes in 'Move?'. Note: when a raw export is pasted, Sheets turns a month like 'Sep-14' into the date Sep 14 of this year; the build reads the day as the year."],
    ["The tab '" + cfg.SHEETS.Q4_OVERLAP + "' catches double counts early in the year: an OTC cohort with no baseline in the first " + (cfg.Q4_OVERLAP.LAST_MONTH || 3) + " months of " + cfg.FORECAST_YEAR + " that matches an order in Q4 " + (cfg.FORECAST_YEAR - 1) + " (same account and product group) in the original " + (cfg.FORECAST_YEAR - 1) + " baseline or the Q4 forecast. An order placed in Q4 for a cohort that starts in Q1 is already in " + (cfg.FORECAST_YEAR - 1) + "; OTC shows it again here, so Q1 would count it twice. 'Q4 order still open' = the Q4 forecast line is still waiting on an order. 'Q4 order already booked' = it was booked in Q4. The first two also carry a CHECK flag on the CSM Forecast line. Nothing is removed for you: when it is the same order, tag the cohort 'Duplicate order - exclude' on the OTC Review tab. Needs the '" + cfg.SHEETS.BT_BEGINNING + "' and '" + cfg.SHEETS.BT_FINAL + "' tabs."],
    ["The tab '" + cfg.SHEETS.BASELINE_REVIEW + "' lists every baseline row (Tableau and Adjustments). In the yellow Baseline Tag column pick: a data error / duplicate (removed from the baseline and from retention), a one-time fee (stays in the baseline but is never forecast), or 'Checked - correct' (a note). Saved as you type, applied at the next refresh; clear the cell to undo. Removed rows stay on the list, greyed out."],
    [""],
    ["PRODUCT TABLE (Retention by Group, bottom)"],
    ["Main products with their individual products (lengths, billing versions) under them: click the + to open one. Clients = distinct accounts on the product. A name that rolls up under the wrong main product can be fixed on the '" + cfg.SHEETS.PRODUCT_ROLLUP + "' tab (yellow column)."],
    [""],
    ["SAME ACCOUNT, TWO IDs (e.g. a separate Billing ID created just for one booking)"],
    ["Add a row on the '" + cfg.SHEETS.MERGES + "' tab: From ID = the duplicate, Into ID = the main account (either can be a Full ID or Student Org ID). After the next refresh both count as one account. The Status column confirms."],
    ["Logo counts: the dashboard's 'Retained logos' tile shows the retained count and, in parentheses, how many separate logos were consolidated into those accounts (for example a PN account merged into its RN account). Column E 'Count as separate logo?' on that tab decides it for each row: leave it blank for the automatic rule (an ID in the AXXXXXX form is admissions dollars that stay with the account, so it is not a logo; any other ID counts), or type Yes / No to override. Column F shows what was used."],
    [""],
    ["SALES CREDIT (Credit Type column)"],
    ["Kaplan's 12 / 18 month policy: the first 12 months of a product group earn New Logo or Cross Sell credit, and a client needs 18+ months since its last booking of that group to earn it again. Lines tied to a " + (cfg.FORECAST_YEAR - 1) + " baseline row are Renewal (Tableau's Next Booking Type). Lines with no baseline get the credit the policy gives them. If a billing account is wrong (a second ID for the same client), merge it on the '" + cfg.SHEETS.MERGES + "' tab so the history lands on one account."],
    [""],
    ["NEW OR DORMANT PROGRAMS START AT $0"],
    ["A first-time cohort for a program the client has not booked since last year (or never) shows Not Expected with $0 and the OTC value in the Why column. If it is really coming, type the amount in Forecast $ and it counts as Expected."],
    [""],
    ["NEW ACCOUNTS (no " + (cfg.FORECAST_YEAR - 1) + " bookings)"],
    ["A client with signed cohorts in OTC but no bookings last year still shows up, owned by its Salesforce CSM, at $0 (Not Expected) with the OTC value in the Why column. Type the amount in Forecast $ to turn it on."],
    [""],
    ["ADJUSTMENT LINES"],
    ["Negative baseline rows, positive rows Tableau flags as adjustments, and extra-student adjustments derived from OTC are $0 and need no decision, so they are not on the CSM tab. They are listed on the '" + cfg.SHEETS.ADJUSTMENT_LINES + "' tab (read only) and still count in the baseline, the Forecast tab, the Dashboard bridge and retention. To treat one as a real booking, add it on the '" + cfg.SHEETS.MANUAL + "' tab. A line that already has a saved change stays on the CSM tab. Set CSM_SHOW_ADJUSTMENTS to true in FY27Config.gs to show them on the CSM tab again."],
    [""],
    ["iHP ACCOUNTS"],
    ["iHP lines for accounts that are not on the active iHP list (tab '" + cfg.SHEETS.IHP_ACTIVE + "') are ignored completely - they do not appear here. If a CSM expects one, add it on the '" + cfg.SHEETS.MANUAL + "' tab."],
    [""],
    ["THE 2026 NOV/DEC LINK"],
    ["Booked early: a " + cfg.FORECAST_YEAR + " cohort that is already booked now counts in " + (cfg.FORECAST_YEAR - 1) + " bookings. It stays on its baseline row but shows Not Expected, reason 'Booked in " + (cfg.FORECAST_YEAR - 1) + "', $0."],
    ["Pushed out: an open " + (cfg.FORECAST_YEAR - 1) + " Nov/Dec line moves into " + cfg.FORECAST_YEAR + " when its Forecast Month is changed to " + cfg.FORECAST_YEAR + " on the '" + cfg.SHEETS.CARRY + "' tab (source '" + cfg.SOURCES.CARRY + "')."],
    [""],
    ["REFRESH"],
    ["The file is rebuilt when new Tableau / OTC / Salesforce data is pasted in (menu: FY27 Forecast > Build / refresh forecast). Your yellow-cell changes are re-applied each time."],
    ["If a line changes so much in a refresh that your change cannot be matched, the 'Saved?' column on the CSM tab shows 'Not applied' (and the Overrides tab says NOT FOUND) - re-enter it on that line."],
    [""],
    ["DO NOT edit the non-yellow columns or the other tabs (Excel-style warning appears if you try). Questions: ask the forecast owner."]
  ];
}

/* ---------------- Q4 overlap: OTC lines early in the forecast year that may already be an order in the prior year's Q4 ---------------- */

const FY27_Q4_STATUS_OPEN = "Q4 order still open";
const FY27_Q4_STATUS_BOOKED = "Q4 order already booked";
const FY27_Q4_STATUS_ORIG = "Only in the original Q4 baseline";
const FY27_Q4_STATUS_CHECKED = "Checked - correct (tagged)";
const FY27_Q4_HEADER = ["Check", "Dollars", "CSM", "Account", "Product Group", "Product", "Forecast Month", "Forecast $", "Weighted $", "Forecast Category", "Cohorts",
  "Q4 forecast (current)", "Q4 forecast $", "Q4 original baseline", "Q4 original $", "What to do", "Full ID", "Line Key"];

/** "Dec-26" from "2026-12". */
function FY27_monthLabel_(key) { return key ? FY27_MONTH_NAMES_[parseInt(key.slice(5, 7), 10) - 1] + "-" + key.slice(2, 4) : ""; }

/**
 * The prior year's Q4 rows from the reference tabs, as one list: original = "2026 Beginning Forecast Reference" (what was expected at the start of the year),
 * forecast = "2026 Forecast Reference" plus the carry tab (the Q4 forecast with its category). q4 = { beginning, final, carry } (row objects). Only months FROM_MONTH..12 of the prior year
 * with a dollar amount. kind: orig | open (Expected / Risk / Pending) | booked (Captured). Not-expected rows are dropped. The same line on two tabs is kept once.
 */
function FY27_q4Rows_(q4, cfg) {
  const oc = cfg.Q4_OVERLAP || {}, py = cfg.FORECAST_YEAR - 1;
  const from = py + "-" + FY27_pad2_(oc.FROM_MONTH || 10), to = py + "-12";
  const out = [], seen = {};
  const put = function (r, o) {
    const id = FY27_id15_(FY27_pick_(r, ["Account Full ID", "Full ID"])) || FY27_id15_(FY27_pick_(r, ["Student Org ID"])) || FY27_nameKey_(FY27_pick_(r, ["Account Name"]));
    const k = [id, FY27_str_(FY27_pick_(r, ["Product Group"])), o.month, Math.round(o.amount), o.kind, FY27_nameKey_(o.product)].join("|");
    if (seen[k]) return; seen[k] = true;
    out.push({ kind: o.kind, full: FY27_id15_(FY27_pick_(r, ["Account Full ID", "Full ID"])), org: FY27_id15_(FY27_pick_(r, ["Student Org ID"])), name: FY27_str_(FY27_pick_(r, ["Account Name"])),
      group: FY27_str_(FY27_pick_(r, ["Product Group"])).toUpperCase(), product: o.product, month: o.month, amount: o.amount, category: o.category });
  };
  (q4.beginning || []).forEach(function (r) {
    if (/adjust/i.test(FY27_str_(FY27_pick_(r, ["Forecast Line Type"])))) return;
    const m = FY27_monthKey_(FY27_pick_(r, ["Baseline Month"]));
    if (!m || m < from || m > to) return;
    const amt = FY27_num_(FY27_pick_(r, ["Starting Forecast Amount"])) || FY27_num_(FY27_pick_(r, ["Baseline Amount"]));
    if (amt > 0) put(r, { kind: "orig", month: m, amount: amt, product: "", category: "" });
  });
  [(q4.final || []), (q4.carry || [])].forEach(function (rows) {
    rows.forEach(function (r) {
      const m = FY27_monthKey_(FY27_pick_(r, ["Forecast Month"]));
      if (!m || m < from || m > to) return;
      const amt = FY27_num_(FY27_pick_(r, ["Forecast Amount"]));
      if (!(amt > 0)) return;
      const cat = FY27_str_(FY27_pick_(r, ["Forecast Category"])), lc = cat.toLowerCase();
      const kind = lc.indexOf("captured") === 0 ? "booked" : /^(expected|risk|pending)/.test(lc) ? "open" : "";
      if (kind) put(r, { kind: kind, month: m, amount: amt, product: FY27_str_(FY27_pick_(r, ["Product"])), category: cat });
    });
  });
  return out;
}

/**
 * OTC-only lines (no baseline slot to hold them) in the first LAST_MONTH months of the forecast year, looked up in the prior year's Q4 for the same account and product group. An order placed
 * in Q4 for a cohort that starts in Q1 sits in the prior year's forecast / bookings; OTC then shows the cohort in the forecast year, so it would be counted twice. Returns one row per line that
 * has a Q4 match, worst first (open Q4 order > already booked > original baseline only; then closest dollars). With o.flag the line also gets a "CHECK:" flag (the Review list and the CSM tab show it).
 * o.tagOf(line) returns the OTC tag of the line's cohort: "Checked - correct" ('note') settles it, so no flag; an 'exclude' tag has already removed the line.
 */
function FY27_q4Overlap_(lines, q4, cfg, o) {
  o = o || {};
  const oc = cfg.Q4_OVERLAP || {}, year = cfg.FORECAST_YEAR, py = year - 1;
  const res = { rows: [], lines: 0, value: 0, byStatus: {} };
  if (!oc.ENABLED) return res;
  const q = FY27_q4Rows_(q4 || {}, cfg);
  if (!q.length) return res;
  const byKey = {};
  q.forEach(function (r) {
    [r.full ? "f:" + r.full : "", r.org ? "o:" + r.org : "", r.name ? "n:" + FY27_nameKey_(r.name) : ""].forEach(function (k) { if (k) (byKey[k] = byKey[k] || []).push(r); });
  });
  const lastMonth = year + "-" + FY27_pad2_(oc.LAST_MONTH || 3), firstMonth = year + "-01";
  const same = oc.SAME_PCT === undefined ? 0.10 : oc.SAME_PCT, closeP = oc.CLOSE_PCT === undefined ? 0.35 : oc.CLOSE_PCT;
  const ratio = function (a, b) { return a > 0 && b > 0 ? Math.min(a, b) / Math.max(a, b) : 0; };
  const money = function (n) { return "$" + Math.round(n).toLocaleString("en-US"); };
  const text = function (list) {
    return list.map(function (r) { return FY27_monthLabel_(r.month) + (r.product ? " " + r.product : "") + " " + money(r.amount) + (r.category ? " (" + r.category.replace(/\s*\(.*$/, "") + ")" : ""); }).join("; ");
  };
  (lines || []).forEach(function (L) {
    if (L.isManual || L.status === "Booked" || L.expectation === "Not Expected" || !(L.forecastAmount > 0) || L.baselineAmount > 0) return;
    if (FY27_str_(L.forecastSource).indexOf(cfg.SOURCES.OTC) < 0) return;
    if (!(L.forecastMonth >= firstMonth && L.forecastMonth <= lastMonth)) return;
    const hits = [];
    [L.fullId ? "f:" + FY27_id15_(L.fullId) : "", L.studentOrgId ? "o:" + FY27_id15_(L.studentOrgId) : "", L.accountName ? "n:" + FY27_nameKey_(L.accountName) : ""].forEach(function (k) {
      (byKey[k] || []).forEach(function (r) { if (hits.indexOf(r) < 0) hits.push(r); });
    });
    const grp = FY27_str_(L.productGroup).toUpperCase();
    const m = hits.filter(function (r) { return r.group === grp; });
    const open = m.filter(function (r) { return r.kind === "open"; }), booked = m.filter(function (r) { return r.kind === "booked"; }), orig = m.filter(function (r) { return r.kind === "orig"; });
    const live = open.length ? open : booked;
    if (!live.length && !orig.length) return;
    const sum = function (a) { return a.reduce(function (t, r) { return t + r.amount; }, 0); };
    const pool = live.length ? live : orig;
    const best = Math.max.apply(null, pool.map(function (r) { return ratio(L.forecastAmount, r.amount); }).concat([ratio(L.forecastAmount, sum(pool))]));
    const strength = best >= 1 - same ? "Same dollars" : best >= 1 - closeP ? "Close dollars" : "Different dollars";
    const tag = o.tagOf ? FY27_str_(o.tagOf(L)) : "";
    let status = open.length ? FY27_Q4_STATUS_OPEN : booked.length ? FY27_Q4_STATUS_BOOKED : FY27_Q4_STATUS_ORIG;
    if (tag && status !== FY27_Q4_STATUS_ORIG) status = FY27_Q4_STATUS_CHECKED;
    const what = status === FY27_Q4_STATUS_OPEN ? "If this cohort is the order the open Q4 line is waiting on, it is counted twice: tag the cohort 'Duplicate order - exclude' on the OTC Review tab."
      : status === FY27_Q4_STATUS_BOOKED ? "If this cohort is the order already booked in Q4, it is counted in " + py + " bookings and again here: tag the cohort 'Duplicate order - exclude' on the OTC Review tab."
      : status === FY27_Q4_STATUS_CHECKED ? "Already reviewed (tagged on the OTC Review tab)."
      : "Weak match: the original Q4 baseline had a line, the current Q4 forecast does not. Look only if the dollars are close.";
    const row = { status: status, strength: strength, csm: L.csm, account: L.accountName, productGroup: L.productGroup, productName: L.productName, month: L.forecastMonth, amount: L.forecastAmount,
      weighted: L.weightedAmount, category: L.expectation, cohorts: FY27_str_(L.cohortNames), q4Forecast: live.length ? text(live) : "", q4ForecastAmount: live.length ? sum(live) : 0,
      q4Original: orig.length ? text(orig) : "", q4OriginalAmount: orig.length ? sum(orig) : 0, what: what, fullId: L.fullId, key: L.key };
    res.rows.push(row);
    res.lines++; res.value += L.forecastAmount;
    const b = res.byStatus[status] || (res.byStatus[status] = { n: 0, value: 0 }); b.n++; b.value += L.forecastAmount;
    if (o.flag && (status === FY27_Q4_STATUS_OPEN || status === FY27_Q4_STATUS_BOOKED)) {
      L.flags.push("CHECK: possible duplicate of a Q4 " + py + " order that is " + (status === FY27_Q4_STATUS_OPEN ? "still open" : "already booked") + " (" + text(live) + "; " + strength.toLowerCase() + "). If it is the same order, tag this cohort 'Duplicate order - exclude' on the OTC Review tab.");
    }
  });
  const rank = {}; rank[FY27_Q4_STATUS_OPEN] = 0; rank[FY27_Q4_STATUS_BOOKED] = 1; rank[FY27_Q4_STATUS_ORIG] = 2; rank[FY27_Q4_STATUS_CHECKED] = 3;
  const srank = { "Same dollars": 0, "Close dollars": 1, "Different dollars": 2 };
  res.rows.sort(function (a, b) { return (rank[a.status] - rank[b.status]) || (srank[a.strength] - srank[b.strength]) || (b.amount - a.amount); });
  res.value = FY27_round2_(res.value);
  return res;
}

function FY27_severity_(flag) {
  const f = flag.toLowerCase();
  if (f.indexOf("needs renewal") >= 0 || f.indexOf("no otc data") >= 0 || f.indexOf("not in tableau") >= 0 ||
      f.indexOf("no upcoming cohort") >= 0 || f.indexOf("no otc contract") >= 0 || f.indexOf("no product group") >= 0) return "High";
  if (f.indexOf("not complete yet") >= 0 || f.indexOf("no matching") >= 0 || f.indexOf("after contract end") >= 0 ||
      f.indexOf("positive adjustment") >= 0 || f.indexOf("adjustment (derived)") >= 0 || f.indexOf("far from baseline") >= 0 || f.indexOf("adjustment (likely)") >= 0 || f.indexOf("booking for this program") >= 0 ||
      f.indexOf("adjustment: baseline") >= 0 || f.indexOf("possible duplicate of a q4") >= 0) return "Medium";
  return "Low";
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    FY27_otc2Rows_: FY27_otc2Rows_, FY27_otc2Month_: FY27_otc2Month_, FY27_otc2Share_: FY27_otc2Share_, FY27_otc2Tokens_: FY27_otc2Tokens_,
    FY27_buildForecast: FY27_buildForecast, FY27_gridToRows_: FY27_gridToRows_,
    FY27_monthKey_: FY27_monthKey_, FY27_addMonths_: FY27_addMonths_, FY27_family_: FY27_family_,
    FY27_num_: FY27_num_, FY27_retentionSummary_: FY27_retentionSummary_, FY27_retentionByGroup_: FY27_retentionByGroup_, FY27_retentionModels_: FY27_retentionModels_, FY27_retentionModelResults_: FY27_retentionModelResults_,
    FY27_historicalRetention_: FY27_historicalRetention_, FY27_team2026Retention_: FY27_team2026Retention_,
    FY27_csmHeaders_: FY27_csmHeaders_, FY27_CSM_DETAIL: FY27_CSM_DETAIL, FY27_csmRows_: FY27_csmRows_, FY27_overrideRecFromCsmRow_: FY27_overrideRecFromCsmRow_, FY27_csmEditEffects_: FY27_csmEditEffects_, FY27_splitAdjustmentLines_: FY27_splitAdjustmentLines_, FY27_pendingRows_: FY27_pendingRows_, FY27_monthInYear_: FY27_monthInYear_, FY27_pendingCounts_: FY27_pendingCounts_, FY27_PENDING_COLUMNS: FY27_PENDING_COLUMNS, FY27_PENDING_AGE_BUCKETS: FY27_PENDING_AGE_BUCKETS, FY27_pendingAge_: FY27_pendingAge_, FY27_adjustmentRows_: FY27_adjustmentRows_, FY27_ADJ_COLUMNS: FY27_ADJ_COLUMNS, FY27_stampText_: FY27_stampText_,
    FY27_upsertOverride_: FY27_upsertOverride_, FY27_mainProduct_: FY27_mainProduct_, FY27_stripLength_: FY27_stripLength_, FY27_rollupMap_: FY27_rollupMap_, FY27_productRollup_: FY27_productRollup_, FY27_productClients_: FY27_productClients_, FY27_mergeLogoRule_: FY27_mergeLogoRule_, FY27_mailboxOf_: FY27_mailboxOf_, FY27_ROSTER_TEMPLATE_HEADER: FY27_ROSTER_TEMPLATE_HEADER, FY27_rosterTemplateDefaults_: FY27_rosterTemplateDefaults_, FY27_mergeText_: FY27_mergeText_, FY27_emailHtml_: FY27_emailHtml_, FY27_rosterEmails_: FY27_rosterEmails_, FY27_mimeMessage_: FY27_mimeMessage_, FY27_compareStamp_: FY27_compareStamp_, FY27_csmEditFields_: FY27_csmEditFields_, FY27_changeEntries_: FY27_changeEntries_, FY27_attachEdits_: FY27_attachEdits_, FY27_snapshotDeletePlan_: FY27_snapshotDeletePlan_, FY27_mergeLines_: FY27_mergeLines_, FY27_WC_MODES: FY27_WC_MODES, FY27_rosterOutreach_: FY27_rosterOutreach_, FY27_outreachTabRow_: FY27_outreachTabRow_, FY27_salesloftRows_: FY27_salesloftRows_, FY27_rosterSentPlan_: FY27_rosterSentPlan_, FY27_daysBetween_: FY27_daysBetween_, FY27_OUTREACH_HEADERS: FY27_OUTREACH_HEADERS, FY27_SALESLOFT_HEADER: FY27_SALESLOFT_HEADER, FY27_HOLD_HEADER: FY27_HOLD_HEADER, FY27_HOLD_VALUE: FY27_HOLD_VALUE, FY27_CHANGE_LOG_HEADER: FY27_CHANGE_LOG_HEADER, FY27_baselineReviewRows_: FY27_baselineReviewRows_, FY27_BASELINE_COLUMNS: FY27_BASELINE_COLUMNS, FY27_applyMerges_: FY27_applyMerges_, FY27_crosstabMonth_: FY27_crosstabMonth_, FY27_planBaselineRefresh_: FY27_planBaselineRefresh_, FY27_canonProduct_: FY27_canonProduct_, FY27_priorLossCheck_: FY27_priorLossCheck_, FY27_repairMonthColumn_: FY27_repairMonthColumn_, FY27_fillFromSalesforce_: FY27_fillFromSalesforce_, FY27_bridgeItems_: FY27_bridgeItems_, FY27_BRIDGE_STEPS: FY27_BRIDGE_STEPS, FY27_historyByMonth_: FY27_historyByMonth_, FY27_creditFor_: FY27_creditFor_, FY27_buildCreditEvents_: FY27_buildCreditEvents_, FY27_creditLabel_: FY27_creditLabel_, FY27_nameKey_: FY27_nameKey_, FY27_idFromUrl_: FY27_idFromUrl_, FY27_readmeLines_: FY27_readmeLines_, FY27_whatChanged_: FY27_whatChanged_, FY27_q4Overlap_: FY27_q4Overlap_, FY27_q4Rows_: FY27_q4Rows_, FY27_Q4_HEADER: FY27_Q4_HEADER
  };
}

/* ======================= FY27Build.gs ======================= */
/*******************************************************
 * FY27Build.gs
 * Sheet I/O around the pure engine in FY27Engine.gs.
 *
 *  Reads : Tableau Bookings Data, otc_* tab, Salesforce Data* tab, Forecast Overrides
 *  Writes: Forecast (fully rebuilt), Forecast Review (flags + coverage),
 *          Tableau Bookings Data (only the empty OTC match columns, optional)
 *  Never touches: Forecast Overrides contents (your manual edits), any other tab.
 *
 * Refresh = paste new Tableau / OTC / Salesforce data over the input tabs, then
 * menu: FY27 Forecast > Build / refresh forecast.
 *******************************************************/

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("FY27 Forecast")
    .addItem("Build / refresh forecast (also applies CSM changes)", "FY27_run")
    .addSeparator()
    .addItem("Refresh the baseline from the booking crosstab (preview first)", "FY27_refreshBaseline")
    .addItem("Show the Read Me", "FY27_showReadMe")
    .addItem("Help for this tab (the column hints, in large print)", "FY27_showTabHelp")
    .addSeparator()
    .addItem("Roster email: send a test to myself (checks the shared inboxes)", "FY27_rosterEmailTest")
    .addItem("Roster email: send to the ready clients from the shared inboxes", "FY27_rosterEmailSend")
    .addItem("Roster email: open the wording (Nursing and Med templates)", "FY27_rosterEmailOpenTemplates")
    .addItem("Roster outreach: make the Salesloft file (ready clients only)", "FY27_rosterExport")
    .addItem("Roster outreach: mark the Salesloft file as sent (sets Roster Stage)", "FY27_rosterMarkSent")
    .addSeparator()
    .addItem("Backtest against 2026 forecast", "FY27_runBacktest")
    .addToUi();
}

function FY27_showReadMe() {
  const ss = SpreadsheetApp.getActive();
  FY27_ensureReadMe_();
  ss.setActiveSheet(ss.getSheetByName(FY27_CFG.SHEETS.README));
}

/** The hover hints of a tab, on one readable page: items = [{ label, text }]. */
function FY27_helpHtml_(sheetName, items) {
  const esc = function (t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>"); };
  const body = items.length
    ? items.map(function (x) { return '<div class="h"><div class="l">' + esc(x.label) + '</div><div class="t">' + esc(x.text) + '</div></div>'; }).join("")
    : "<p>This tab has no column hints. The Read Me tab (menu FY27 Forecast > Show the Read Me) explains the whole file.</p>";
  return '<style>body{font:15px/1.5 Arial,sans-serif;color:#202124;margin:16px}h2{margin:0 0 4px;font-size:20px}.s{color:#5f6368;margin-bottom:12px}' +
    '.h{border-left:4px solid #1a73e8;background:#f1f6fd;padding:8px 12px;margin:0 0 10px}.l{font-weight:bold;font-size:16px}.t{margin-top:2px}</style>' +
    "<h2>" + esc(sheetName) + "</h2><div class=\"s\">Every column hint on this tab (the grey pop-ups when you hover over a header).</div>" + body;
}

/** Menu: show every note on the active tab (header hints and the few notes elsewhere) as one large, readable page. */
function FY27_showTabHelp() {
  const sh = SpreadsheetApp.getActiveSheet();
  const rows = Math.max(1, Math.min(sh.getLastRow(), 60)), cols = Math.max(1, sh.getLastColumn());
  const rng = sh.getRange(1, 1, rows, cols), notes = rng.getNotes(), vals = rng.getValues(), items = [];
  notes.forEach(function (r, i) {
    r.forEach(function (n, j) {
      if (!n) return;
      const here = FY27_str_(vals[i][j]), head = FY27_str_(vals[0][j]);
      items.push({ label: i === 0 ? (here || "Column " + (j + 1)) : (here || "Row " + (i + 1)) + (head ? " (" + head + ")" : ""), text: n });
    });
  });
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(FY27_helpHtml_(sh.getName(), items)).setWidth(680).setHeight(520), "Help: " + sh.getName());
}

const FY27_FORECAST_COLUMNS = [
  ["Account Name with Student Org", "accountNameWithOrg"],
  ["Student Org ID", "studentOrgId"],
  ["Account Name", "accountName"],
  ["Sales Rep", "salesRep"],
  ["Customer Type", "customerType"],
  ["FULL ID", "fullId"],
  ["Rating", "rating"],
  ["Client Category", "clientCategory"],
  ["Client Sub-Category", "clientSubCategory"],
  ["Billing State/Province", "billingState"],
  ["Account Owner", "accountOwner"],
  ["Client Success Manager", "csm"],
  ["Parent Account", "parentAccount"],
  ["Billing Country", "billingCountry"],
  ["Parent Account ID", "parentAccountId"],
  ["Account Record Type", "accountRecordType"],
  ["Product Group", "productGroup"],
  ["Product Name", "productName"],
  ["Forecast Source", "forecastSource"],
  ["Prior Booking Type", "priorBookingType"],
  ["Next Booking Type", "nextBookingType"],
  ["Adjustment (true/false)", "adjustment"],
  ["Baseline Booking Month - Tableau", "baselineMonth", "month"],
  ["booking_id", "bookingId"],
  ["Contract ID", "contractId"],
  ["Contract Start Date", "contractStart", "month"],
  ["Contract End Date", "contractEnd", "month"],
  ["Forecast Month", "forecastMonth", "month"],
  ["Forecast Quarter", "forecastQuarter"],
  ["Baseline Amount", "baselineAmount", "money"],
  ["Baseline vs OTC Variance", "adjVariance", "money"],
  ["Value If Booked", "valueIfBooked", "money"],
  ["Booked Early (counted in prior year) $", "earlyAmount", "money"],
  ["Forecast Amount", "forecastAmount", "money"],
  ["Forecast Weight", "weight", "pct"],
  ["Weight Basis", "segment"],
  ["Weighted Forecast Amount", "weightedAmount", "money"],
  ["Est. Students (OTC)", "estStudents"],
  ["Trend-Adjusted Students", "adjStudents"],
  ["Price Per Student", "price", "money"],
  ["Cohort Names", "cohortNames"],
  ["Cohort Codes", "cohortCodes"],
  ["Prior-Year Cohorts", "priorCohorts"],
  ["Product Code (OTC)", "productCode"],
  ["Program (OTC)", "otcProgram"],
  ["Product Type (OTC)", "productType"],
  ["Modality (OTC)", "modality"],
  ["Term (months, OTC)", "termMonths"],
  ["2027 Booking Type", "bookingType"],
  ["Credit Type", "credit"],
  ["Credit Basis", "creditBasis"],
  ["Status", "status"],
  ["Forecast Category", "expectation"],
  ["Not Expected Reason", "reason"],
  ["Roster Stage", "stage"],
  ["Timing vs Baseline", "timing"],
  ["Flags", "flags", "flags"],
  ["Line Key", "key"]
];

/** Entry point. */
/** Menu entry. Google sometimes drops a spreadsheet call while the file is busy recalculating (e.g. right after a big paste); that is retried, anything else is raised as is. */
function FY27_run() {
  const transient = /Service Spreadsheets failed|Service error: Spreadsheets|Service unavailable|Internal error/i;
  for (let attempt = 1; ; attempt++) {
    try { FY27_runOnce_(); return; }
    catch (err) {
      if (attempt >= 3 || !transient.test(String(err && err.message))) throw err;
      try { SpreadsheetApp.getActive().toast("Google dropped a spreadsheet call (the file is busy); retrying " + attempt + " of 2...", "FY27 Forecast", 10); } catch (x) { /* toast is a bonus */ }
      Utilities.sleep(8000 * attempt);
    }
  }
}

function FY27_runOnce_() {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) throw new Error("Another refresh is running. Try again in 30 seconds.");
  try {
    const ss = SpreadsheetApp.getActive();
    const cfg = FY27_CFG;
    const T = FY27_timer_();
    FY27_TIMER_ = T;
    ss.toast("Reading input tabs...", "FY27 Forecast", 5);

    const tabSheet = FY27_mustFind_(ss, cfg.SHEETS.TABLEAU, null, "Tableau");
    const otcSheet = FY27_mustFind_(ss, cfg.SHEETS.OTC, cfg.SHEETS.OTC_PREFIX, "OTC");
    const sfSheet = FY27_mustFind_(ss, cfg.SHEETS.SALESFORCE, cfg.SHEETS.SALESFORCE_PREFIX, "Salesforce");
    const ovSheet = FY27_ensureOverridesSheet_();

    const tableau = FY27_gridToRows_(tabSheet.getDataRange().getValues());
    const otc = FY27_gridToRows_(otcSheet.getDataRange().getValues(), { skipRawHeaderRow: "account_name" });
    const sf = FY27_gridToRows_(sfSheet.getDataRange().getValues());
    // OTC 2: a second, raw OTC export. Orders the main OTC tab is missing are added (tagged "OTC 2"); nothing in the main tab is removed
    let otc2 = null, otc2Sheet = null;
    try {
      const o2 = cfg.OTC2 || {};
      if (o2.ENABLED) {
        const hits = ss.getSheets().filter(function (s) { return s.getName().toLowerCase().indexOf(String(cfg.SHEETS.OTC2_PREFIX).toLowerCase()) === 0 && s.getName() !== cfg.SHEETS.OTC2_CHECK; });
        otc2Sheet = hits.length ? hits[hits.length - 1] : null;       // several raw pulls: the one furthest right
      }
      if (otc2Sheet) {
        const rawRows = FY27_gridToRows_(otc2Sheet.getDataRange().getValues()).rows;
        const checkSh = ss.getSheetByName(cfg.SHEETS.OTC2_CHECK);
        const typedRows = checkSh && checkSh.getLastRow() > 1 ? FY27_gridToRows_(checkSh.getDataRange().getValues()).rows : [];
        otc2 = FY27_otc2Rows_(rawRows, otc.rows, sf.rows, typedRows, cfg, tableau.rows);
        otc.rows = otc2.main.concat(otc2.rows);
        const st = otc2.stats;
        ss.toast("OTC 2 ('" + otc2Sheet.getName() + "'): " + st.added + " orders added ($" + Math.round(st.addedValue).toLocaleString() + ")" + (st.held ? ", " + st.held + " held back (no account match)" : "") + (st.black ? ", " + st.black + " skipped (Black accounts)" : "") + (st.noRating ? ", " + st.noRating + " skipped (account has no colour rating)" : "") + (st.gray ? ", " + st.gray + " new-cohort orders skipped (Gray accounts)" : "") +
          (st.conflicts ? ", " + st.conflicts + " contracts under different accounts" : "") + ". See the '" + cfg.SHEETS.OTC2_CHECK + "' tab.", "FY27 Forecast", 15);
      }
    } catch (o2Err) { otc2 = null; ss.toast("OTC 2 skipped: " + o2Err.message, "FY27 Forecast", 15); }
    const ov = FY27_gridToRows_(ovSheet.getDataRange().getValues());
    const manualSheet = FY27_ensureManualSheet_();
    const manual = FY27_gridToRows_(manualSheet.getDataRange().getValues());
    const otcTagSheet = FY27_ensureOtcTagsSheet_();
    const otcTags = FY27_gridToRows_(otcTagSheet.getDataRange().getValues());
    const tagSheet = FY27_ensureBaselineTagsSheet_();
    const tags = FY27_gridToRows_(tagSheet.getDataRange().getValues());
    const mergeSheet = FY27_ensureMergeSheet_();
    const merges = FY27_gridToRows_(mergeSheet.getDataRange().getValues());
    const rollupSheet = FY27_ensureRollupSheet_();
    const rollups = FY27_gridToRows_(rollupSheet.getDataRange().getValues());
    const ihpSheet = FY27_ensureIhpSheet_();
    const ihp = FY27_gridToRows_(ihpSheet.getDataRange().getValues());
    FY27_addLinkIds_(ihpSheet, ihp.rows);
    const carrySheet = ss.getSheetByName(cfg.SHEETS.CARRY);                                    // optional: current prior-year Nov/Dec forecast
    const carry = carrySheet ? FY27_gridToRows_(carrySheet.getDataRange().getValues()) : { rows: [] };
    const q4BegSheet = ss.getSheetByName(cfg.SHEETS.BT_BEGINNING), q4FinSheet = ss.getSheetByName(cfg.SHEETS.BT_FINAL);   // optional: last year's original and final forecast (Q4 overlap check, backtest, retention)
    const q4Beginning = q4BegSheet ? FY27_gridToRows_(q4BegSheet.getDataRange().getValues()).rows : [];
    const q4Final = q4FinSheet ? FY27_gridToRows_(q4FinSheet.getDataRange().getValues()).rows : [];
    const rawSheet = ss.getSheets().filter(function (s) { return s.getName().indexOf(cfg.SHEETS.RAW_HISTORY_PREFIX) === 0; })[0];
    let rawGrid = null;   // read once; the repair below fixes it in place, so the same grid feeds the build
    if (rawSheet) {   // Sheets turns pasted "Jan-24" into a date; write the text back so the tab itself reads correctly (the build reads either way)
      try {
        rawGrid = rawSheet.getDataRange().getValues();
        const fixed = FY27_repairMonthColumn_(rawGrid);
        if (fixed.changed > 0) {
          const monthRange = rawSheet.getRange(2, fixed.col + 1, rawGrid.length - 1, 1);
          monthRange.setNumberFormat("@");
          monthRange.setValues(rawGrid.slice(1).map(function (row) { return [row[fixed.col]]; }));
          ss.toast("Restored " + fixed.changed + " month labels on '" + rawSheet.getName() + "' that Sheets had turned into dates.", "FY27 Forecast", 8);
        }
      } catch (fixErr) { /* the build still reads dates correctly */ }
    }
    const rawHistory = rawSheet ? FY27_gridToRows_(rawGrid || rawSheet.getDataRange().getValues()).rows : [];       // booking history (credit policy, retention history)
    if (rawHistory.length) {
      const yrs = {};
      rawHistory.forEach(function (r) { const m = FY27_crosstabMonth_(r["Transaction Date Group"]); if (m) yrs[m.slice(0, 4)] = true; });
      if (Object.keys(yrs).length < 2) ss.toast("The booking history covers only " + Object.keys(yrs).join(", ") + ". If you pasted 2024-2026, format the 'Transaction Date Group' column as Plain text before pasting, otherwise Sheets turns Jan-24 into a date.", "FY27 Forecast", 15);
    }
    const lossListSheet = FY27_ensurePriorLossSheet_();
    const lossList = FY27_gridToRows_(lossListSheet.getDataRange().getValues());
    const adjSheet = cfg.USE_ADJUSTMENTS_TAB ? ss.getSheetByName(cfg.SHEETS.ADJUSTMENTS) : null;   // optional: negative adjustments live here
    const adjustments = adjSheet ? FY27_gridToRows_(adjSheet.getDataRange().getValues()) : { rows: [] };
    T.mark("read tabs");

    ss.toast("Building forecast (" + tableau.rows.length + " baseline rows, " + otc.rows.length + " OTC rows)...", "FY27 Forecast", 8);
    const input = {
      tableau: tableau.rows, otc: otc.rows, salesforce: sf.rows, overrides: ov.rows,
      adjustments: adjustments.rows, manual: manual.rows, carry: carry.rows, q4Beginning: q4Beginning, q4Final: q4Final, merges: merges.rows, rollups: rollups.rows, history: rawHistory, baselineTags: tags.rows, otcTags: otcTags.rows, ihpActive: ihp.rows, now: new Date()
    };
    const result = FY27_buildForecast(input, cfg);
    T.mark("forecast engine");

    // summary page: predicted retention by model + actual history (never allowed to break the main build)
    let retention = null;
    try {
      let modelResults = null;     // the alternative-model engine runs, done once and shared by the overall table and the by-group tab
      retention = { models: [], history: [], team2026: null };
      if (cfg.RETENTION_MODELS) {
        ss.toast("Comparing models...", "FY27 Forecast", 8);
        modelResults = FY27_retentionModelResults_(input, cfg, result);
        retention.models = FY27_retentionModels_(input, cfg, result, modelResults);
      }
      if (rawSheet) retention.history = FY27_historicalRetention_(rawHistory, FY27_addMonths_(result.stats.actualsThrough, -1));
      const refRows = q4FinSheet ? q4Final : null;      // read once at the top (also feeds the Q4 overlap check)
      if (refRows) retention.team2026 = FY27_team2026Retention_(refRows);
      // the same comparison for each product group (a group that is doing badly hides inside the overall rate)
      if (cfg.RETENTION_MODELS) {
        const rawRows2 = rawSheet ? rawHistory : null;
        retention.byGroup = FY27_retentionByGroup_(input, cfg, result, rawRows2, FY27_addMonths_(result.stats.actualsThrough, -1), refRows, modelResults);
      }
    } catch (e) {
      ss.toast("Retention comparison skipped: " + e.message, "FY27 Forecast", 8);
    }
    T.mark("retention models");

    FY27_writeForecast_(ss, result.lines, cfg.SHEETS.FORECAST);
    if (cfg.WRITE_DETAIL_TAB) FY27_writeForecast_(ss, result.detail, cfg.SHEETS.DETAIL);
    else {
      const detSh = ss.getSheetByName(cfg.SHEETS.DETAIL);
      if (detSh) { detSh.clear(); detSh.getRange(1, 1).setValue("This tab is not written (WRITE_DETAIL_TAB is false in FY27Config.gs). Set it to true and refresh to get the ungrouped lines back."); }
    }
    T.mark("forecast tabs");
    FY27_writeReview_(ss, result, retention);
    if (retention && retention.byGroup) FY27_writeRetentionGroups_(ss, retention, result);
    T.mark("review tabs");
    FY27_writePendingContracts_(ss, result.lines);
    FY27_writePendingSummary_(ss, result.lines);
    if (otc2Sheet) { try { FY27_writeOtc2Check_(ss, otc2, otc2Sheet.getName()); } catch (o2wErr) { ss.toast("OTC 2 Check tab skipped: " + o2wErr.message, "FY27 Forecast", 10); } }
    try { FY27_writeQ4Overlap_(ss, result.q4Overlap, !!(q4BegSheet || q4FinSheet || carrySheet)); } catch (q4Err) { ss.toast("Q4 Overlap Check skipped: " + q4Err.message, "FY27 Forecast", 10); }
    try { FY27_writeDashboard_(ss, result, rawHistory); } catch (dashErr) { ss.toast("Dashboard skipped: " + dashErr.message, "FY27 Forecast", 10); }
    T.mark("dashboard");
    const split = FY27_splitAdjustmentLines_(result.lines, ov.rows, cfg.CSM_SHOW_ADJUSTMENTS);
    FY27_writeCsmSheet_(ss, split.csm, ov.rows, result.stats.overrideStatus);
    FY27_writeAdjustmentLines_(ss, split.adj);
    T.mark("CSM tab");
    const tableWarn = FY27_tableWarning_();
    FY27_writeOverrideStatus_(ovSheet, result.stats.overrideStatus);
    FY27_writeManualStatus_(manualSheet, result.stats.manualResults);
    FY27_writeMergeStatus_(mergeSheet, result.stats.mergeResults);
    try { FY27_writeProductRollup_(rollupSheet, result.productRollup ? result.productRollup.names : [], rollups.rows); } catch (rlErr) { ss.toast("Product Rollup tab skipped: " + rlErr.message, "FY27 Forecast", 8); }
    FY27_writeBaselineReview_(ss, result);
    FY27_writeOtcReview_(ss, result);
    T.mark("baseline + OTC review");
    try { FY27_writePriorLossCheck_(ss, lossList.rows, result.lines); } catch (lossErr) { ss.toast("Prior Loss Check skipped: " + lossErr.message, "FY27 Forecast", 8); }
    FY27_writeOtcTagStatus_(otcTagSheet, result.stats.otcTagStatus);
    FY27_writeBaselineTagStatus_(tagSheet, result.stats.baselineTagStatus);
    T.mark("loss check + status columns");
    try { FY27_appendRunLog_(ss, result, T.summary()); } catch (logErr) { ss.toast("Run Log skipped: " + logErr.message, "FY27 Forecast", 8); }
    try { FY27_appendSnapshot_(ss, result); } catch (snapErr) { ss.toast("Forecast snapshot skipped: " + snapErr.message, "FY27 Forecast", 8); }
    T.mark("snapshot");
    try { FY27_writeRosterOutreach_(ss, result); } catch (roErr) {
      ss.toast("Roster Outreach skipped: " + roErr.message, "FY27 Forecast", 15);
      try { (ss.getSheetByName(cfg.SHEETS.ROSTER_OUTREACH) || ss.insertSheet(cfg.SHEETS.ROSTER_OUTREACH)).getRange(1, 1).setValue("The Roster Outreach tab could not be built at the last refresh: " + roErr.message); } catch (x) { /* nothing more to do */ }
    }
    T.mark("roster outreach");
    try { FY27_writeWhatChanged_(ss); } catch (wcErr) { ss.toast("What Changed skipped: " + wcErr.message, "FY27 Forecast", 8); }     // after the snapshot: now = the block just written
    T.mark("what changed");
    FY27_ensureReadMe_();
    if (cfg.WRITE_BACK_TO_TABLEAU) FY27_writeBackTableau_(tabSheet, tableau, result.writeback);

    ss.toast(
      result.lines.length + " forecast rows (" + result.detail.length + " detail), " + result.review.length + " flags, total $" +
      Math.round(result.stats.total).toLocaleString() + ". See '" + cfg.SHEETS.REVIEW + "'. Slowest: " + T.top(7) + ".",
      "FY27 Forecast", 25);
    const q4o = result.q4Overlap && result.q4Overlap.byStatus || {};
    const q4n = ((q4o[FY27_Q4_STATUS_OPEN] || {}).n || 0) + ((q4o[FY27_Q4_STATUS_BOOKED] || {}).n || 0);
    if (q4n) ss.toast(q4n + " early-" + cfg.FORECAST_YEAR + " OTC lines may already be an order in the Q4 " + (cfg.FORECAST_YEAR - 1) + " forecast (counted twice). Review them on '" + cfg.SHEETS.Q4_OVERLAP + "'.", "FY27 Forecast", 20);
    if (tableWarn) ss.toast(tableWarn, "FY27 Forecast - action needed", 60);
  } finally {
    FY27_TIMER_ = null;
    lock.releaseLock();
  }
}

/* ---------------- readers ---------------- */

function FY27_mustFind_(ss, exact, prefix, label) {
  let sh = exact ? ss.getSheetByName(exact) : null;
  if (!sh && prefix) {
    const hits = ss.getSheets().filter(function (s) { return s.getName().toLowerCase().indexOf(prefix.toLowerCase()) === 0; });
    // several matches (old + new paste): take the one furthest right (most recently added)
    if (hits.length) sh = hits[hits.length - 1];
  }
  if (!sh) throw new Error("Could not find the " + label + " tab (looked for '" + (exact || prefix) + "'). Update FY27Config.gs.");
  return sh;
}

/* ---------------- writers ---------------- */

/** Belt and braces: wipe formats on the whole grid (stale date / currency formats from older layouts were surviving a rebuild). */
/**
 * clear() leaves data validation rules and cell notes behind, so a column that moved between versions keeps the old dropdown (and rejects the new text).
 * Remove formats, validation rules and notes from the whole grid before a tab is rewritten.
 */
function FY27_resetFormats_(sh) {
  const all = sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns());
  all.clearFormat();
  try { all.setNumberFormat("General"); } catch (e) { /* clearFormat above already resets it */ }
  all.clearDataValidations();
  all.clearNote();
}

/**
 * Empty a tab before it is rewritten. clear() already removes contents and formats; it leaves data-validation dropdowns and cell notes behind, so a tab that has them
 * (hasRules) also gets those cleared, over the area it last used (they only ever sit on cells that had data), not the whole million-cell grid.
 */
function FY27_clearSheet_(sh, hasRules) {
  let r = 0, c = 0;
  if (hasRules) { r = sh.getLastRow(); c = sh.getLastColumn(); }
  sh.clear();
  if (hasRules && r > 0 && c > 0) { const used = sh.getRange(1, 1, r, c); used.clearDataValidations(); used.clearNote(); }
}

/**
 * One warning-only protection over the whole tab with the yellow input cells left unprotected, instead of a separate protection around every calculated block
 * (each protect() call and each removal is a slow round trip). unprotected = A1 ranges (rows 2..n of each input column).
 */
function FY27_protectCalc_(sh, unprotected) {
  [SpreadsheetApp.ProtectionType.RANGE, SpreadsheetApp.ProtectionType.SHEET].forEach(function (t) {
    sh.getProtections(t).forEach(function (p) { if (String(p.getDescription()).indexOf("FY27") === 0) p.remove(); });
  });
  const p = sh.protect();
  p.setDescription("FY27 calculated columns");
  p.setWarningOnly(true);
  if (unprotected.length) p.setUnprotectedRanges(unprotected.map(function (a) { return sh.getRange(a); }));
}

let FY27_TIMER_ = null;                                                                  // set for the length of a refresh so the writers can add their own marks
function FY27_mark_(label) { if (FY27_TIMER_) FY27_TIMER_.mark(label); }

/** Stage timer: each mark() records the seconds since the previous mark. The summary goes in the final toast and the Run Log, so a slow refresh shows where the time went. */
function FY27_timer_() {
  const t0 = Date.now();
  let last = t0;
  const parts = [];
  return {
    mark: function (label) { const n = Date.now(); parts.push([label, Math.round((n - last) / 100) / 10]); last = n; },
    parts: function () { return parts.slice(); },
    total: function () { return Math.round((Date.now() - t0) / 100) / 10; },
    top: function (n) { return parts.slice().sort(function (x, y) { return y[1] - x[1]; }).slice(0, n).map(function (p) { return p[0] + " " + p[1] + "s"; }).join(", ") + " (total " + Math.round((Date.now() - t0) / 100) / 10 + "s)"; },
    summary: function () { return parts.map(function (p) { return p[0] + " " + p[1] + "s"; }).join(", ") + " (total " + Math.round((Date.now() - t0) / 100) / 10 + "s)"; }
  };
}

/** 1-based row / column to A1 notation (column 27 = AA). */
function FY27_a1_(row, col) {
  let s = "";
  for (let c = col; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + ((c - 1) % 26)) + s;
  return s + row;
}

/**
 * Apply number formats with one call per distinct format instead of one call per cell. fmt = [[row, col, format], ...];
 * neighbouring rows of the same column and format are merged into one block, so a long column is a single A1 range.
 */
/** A Google Sheets "Table" (the Table1 chip) makes its columns typed, and a typed column refuses number formats and some dropdowns. Skip that step instead of stopping the refresh, and remember it so the run can say how to fix it. */
var FY27_TABLE_BLOCKED_ = null;
function FY27_tableSafe_(sh, fn) {
  try { fn(); return true; } catch (e) {
    if (/typed column|table/i.test(String(e && e.message))) {
      FY27_TABLE_BLOCKED_ = FY27_TABLE_BLOCKED_ || {};
      FY27_TABLE_BLOCKED_[sh.getName()] = true;
      return false;
    }
    throw e;
  }
}
function FY27_tableWarning_() {
  const names = FY27_TABLE_BLOCKED_ ? Object.keys(FY27_TABLE_BLOCKED_) : [];
  FY27_TABLE_BLOCKED_ = null;
  if (!names.length) return "";
  return "The tab " + names.join(", ") + " has a Google Sheets Table on it (the Table1 chip). Tables block number formats and dropdowns, so some formatting was skipped. Fix: click the Table1 chip > Convert to range (not Delete table), then refresh.";
}

function FY27_applyFormats_(sh, fmt) {
  const by = {};
  fmt.forEach(function (f) { (by[f[2]] = by[f[2]] || []).push([f[1], f[0]]); });      // format -> [col, row]
  Object.keys(by).forEach(function (format) {
    const cells = by[format].sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    const blocks = [];
    cells.forEach(function (c) {
      const lastB = blocks[blocks.length - 1];
      if (lastB && lastB.col === c[0] && c[1] <= lastB.end + 1) lastB.end = Math.max(lastB.end, c[1]);
      else blocks.push({ col: c[0], start: c[1], end: c[1] });
    });
    FY27_tableSafe_(sh, function () { sh.getRangeList(blocks.map(function (b) { return FY27_a1_(b.start, b.col) + (b.end > b.start ? ":" + FY27_a1_(b.end, b.col) : ""); })).setNumberFormat(format); });
  });
}

/** Column widths, one call per run of equal widths (setColumnWidth per column is a separate call each). widths[i] is the width of column i + 1. */
function FY27_setWidths_(sh, widths) {
  let i = 0;
  while (i < widths.length) {
    let j = i;
    while (j + 1 < widths.length && widths[j + 1] === widths[i]) j++;
    sh.setColumnWidths(i + 1, j - i + 1, widths[i]);
    i = j + 1;
  }
}

/** Number formats for whole columns (rows firstRow .. firstRow + nRows - 1): one call per distinct format. colFmts = [[column, format], ...] */
function FY27_formatColumns_(sh, firstRow, nRows, colFmts) {
  const by = {};
  colFmts.forEach(function (cf) { (by[cf[1]] = by[cf[1]] || []).push(FY27_a1_(firstRow, cf[0]) + ":" + FY27_a1_(firstRow + nRows - 1, cf[0])); });
  Object.keys(by).forEach(function (f) { FY27_tableSafe_(sh, function () { sh.getRangeList(by[f]).setNumberFormat(f); }); });
}

/** Header cell (darker yellow) and body cells (light yellow) of the columns people type in, two calls in all. */
function FY27_markInputColumns_(sh, cols, nRows) {
  if (!cols.length) return;
  sh.getRangeList(cols.map(function (c) { return FY27_a1_(1, c); })).setBackground("#FFD966");
  sh.getRangeList(cols.map(function (c) { return FY27_a1_(2, c) + ":" + FY27_a1_(nRows + 1, c); })).setBackground("#FFF2CC");
}

/** Bold + background on whole rows of one width, in a single call. rowsList = [row, ...] */
function FY27_styleRows_(sh, rowsList, width, background) {
  if (!rowsList.length) return;
  const rl = sh.getRangeList(rowsList.map(function (r) { return FY27_a1_(r, 1) + ":" + FY27_a1_(r, width); }));
  rl.setFontWeight("bold");
  if (background) rl.setBackground(background);
}

function FY27_monthToDate_(key) {
  if (!key) return "";
  const p = String(key).split("-");
  return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, 1);
}

function FY27_writeForecast_(ss, lines, name) {
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.clear();
  FY27_mark_(name + ": clear");
  const cols = FY27_FORECAST_COLUMNS.filter(function (c) {
    return FY27_CFG.TAG_CREDIT || (c[1] !== "credit" && c[1] !== "creditBasis");
  });
  const headers = cols.map(function (c) { return c[0]; });
  const out = [headers];
  lines.forEach(function (L) {
    out.push(cols.map(function (c) {
      const v = L[c[1]], kind = c[2];
      if (kind === "month") return FY27_monthToDate_(v);
      if (kind === "flags") return (v || []).join(" | ");
      return v === undefined || v === null ? "" : v;
    }));
  });
  FY27_mark_(name + ": build rows");
  sh.getRange(1, 1, out.length, headers.length).setValues(out);
  FY27_mark_(name + ": write values");
  // formats: every column gets an explicit format (a stale one from an older layout can never show through), one call per format
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, headers.length).setFontWeight("bold").setBackground("#E7EDF6");
  if (out.length > 1) {
    const byFmt = {};
    cols.forEach(function (c, i) {
      const f = c[2] === "month" ? "mmm-yy" : c[2] === "money" ? "$#,##0" : c[2] === "pct" ? "0%" : "General";
      (byFmt[f] = byFmt[f] || []).push(FY27_a1_(2, i + 1) + ":" + FY27_a1_(out.length, i + 1));
    });
    Object.keys(byFmt).forEach(function (f) { sh.getRangeList(byFmt[f]).setNumberFormat(f); });
  }
  // fixed widths (autoResizeColumns reads every cell of the column, which is slow on thousands of rows)
  FY27_mark_(name + ": formats");
  FY27_setWidths_(sh, cols.map(function (c) { return c[2] === "month" ? 80 : c[2] === "money" ? 105 : c[2] === "pct" ? 70 : c[1] === "flags" ? 320 : /name|Name|cohort|Cohort|segment/.test(c[1]) ? 190 : 120; }));
}

function FY27_writeReview_(ss, result, retention) {
  const name = FY27_CFG.SHEETS.REVIEW;
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.clear();
  const s = result.stats;
  const width = 7;
  const rows = [];
  const fmt = [];   // [rowIndex(1-based), colIndex, format]
  const add = function (r) { while (r.length < width) r.push(""); rows.push(r); return rows.length; };

  add(["FY" + FY27_CFG.FORECAST_YEAR + " forecast build - review"]);
  let r = add(["Built", new Date(), "Actuals complete through", FY27_addMonths_(s.actualsThrough, -1)]);
  fmt.push([r, 2, "yyyy-mm-dd hh:mm"]);
  add(["Forecast rows", s.lines, "OTC cohorts in " + FY27_CFG.FORECAST_YEAR, s.otcTargetRows, "...matched to baseline", s.otcMatched]);
  r = add(["Total forecast $ (full value)", s.total, "Weighted total $ (At Risk etc. weighted)", s.totalWeighted]);
  fmt.push([r, 2, "$#,##0"], [r, 4, "$#,##0"]);
  const ovSt = s.overrideStatus || {};
  const ovNotFound = Object.keys(ovSt).filter(function (k) { return ovSt[k] === "Not found"; }).length;
  const manRes = s.manualResults || [];
  const manBad = manRes.filter(function (m) { return String(m.status).indexOf("NOT ADDED") === 0; }).length;
  add(["CSM changes applied", s.overridesApplied, "CSM changes NOT matched to a line (see Overrides tab)", ovNotFound, "Adjustments derived (Tableau vs OTC)", s.derivedAdjustments]);
  const eb = s.earlyBooked || { lines: 0, value: 0 }, cy = s.carry || {};
  r = add(["Booked early in " + (FY27_CFG.FORECAST_YEAR - 1) + " (counted there, $0 here)", eb.active ? eb.lines + " lines (" + (eb.onlyLines || 0) + " with no baseline: not shown as lines)" : "rule off", "Value $", eb.value, "Pushed in from " + (FY27_CFG.FORECAST_YEAR - 1) + " forecast", (cy.replaced || 0) + (cy.added || 0) + " lines"]);
  fmt.push([r, 4, "$#,##0"]);
  r = add(["Open " + (FY27_CFG.FORECAST_YEAR - 1) + " Nov/Dec lines (not booked)", (cy.openLines || 0) + " lines", "Value $", cy.openValue || 0, "Pushed value $", cy.pushedValue || 0, "Slip rate", FY27_CFG.CARRY_OPEN_SLIP_RATE]);
  fmt.push([r, 4, "$#,##0"], [r, 6, "$#,##0"], [r, 8, "0%"]);
  const ih = s.ihpIgnored || {};
  r = add(["iHP active-account list", ih.active ? ih.activeAccounts + " IDs on the list" : "tab empty: no filtering", "iHP lines ignored (account not on the list)", ih.lines || 0, "Baseline $ ignored", ih.baseline || 0]);
  fmt.push([r, 4, "#,##0"], [r, 6, "$#,##0"]);
  if (ih.active && (ih.notFound || []).length) add(["iHP list accounts not found in the data (name/ID mismatch, or no bookings)", ih.notFound.length, ih.notFound.slice(0, 12).join("; ")]);
  if (s.sfFilled && s.sfFilled.cells) { r = add(["Baseline / adjustment cells filled from the Salesforce tab (lookup columns on those tabs were blank)", s.sfFilled.cells + " cells", "Rows", s.sfFilled.rows, "Check the XLOOKUP on the Tableau Bookings Data and Adjustments tabs matches the Salesforce column order"]); }
  const ox = s.otcExcluded || {};
  const otcNF = Object.keys(s.otcTagStatus || {}).filter(function (k) { return s.otcTagStatus[k] === "Not found"; }).length;
  r = add(["OTC cohorts excluded by tag (tab '" + FY27_CFG.SHEETS.OTC_REVIEW + "')", (ox.rows || 0) + " rows", "Value $", ox.value || 0, "OTC tags NOT matched", otcNF]);
  fmt.push([r, 4, "$#,##0"]);
  const br = s.baselineRemoved || {};
  const tagNF = Object.keys(s.baselineTagStatus || {}).filter(function (k) { return s.baselineTagStatus[k] === "Not found"; }).length;
  r = add(["Baseline rows removed as data errors (tab '" + FY27_CFG.SHEETS.BASELINE_REVIEW + "')", (br.rows || 0) + " rows", "Value $", br.value || 0, "Baseline tags NOT matched (re-tag after a data refresh)", tagNF]);
  fmt.push([r, 4, "$#,##0"]);
  const sugg = (result.baselineRows || []).filter(function (x) { return x.suggest && x.suggest !== "Adjustment" && x.suggest !== "Negative adjustment" && !x.tag; }).length;
  add(["Baseline rows with a suggestion to check (filter 'Looks like' on the Baseline Review tab)", sugg + " rows"]);
  const sp = s.ihpSplit || {};
  if (sp.lines) { r = add(["iHP student / bookstore-pay lines with an FYI note (bookings may land a month later)", sp.lines + " lines", "Value $", sp.value]); fmt.push([r, 4, "$#,##0"]); }
  (ih.top || []).forEach(function (t, i) { const tr = add([i === 0 ? "Largest ignored iHP accounts" : "", t.account, "Baseline $", t.baseline]); fmt.push([tr, 4, "$#,##0"]); });
  add(["Manual add-on lines added", s.manualAdded || 0, "Manual add-on rows NOT added (see Status column)", manBad]);
  r = add(["Not in Tableau (excluded)", s.excludedNotInTableau.accounts + " accounts", "OTC cohorts left out", s.excludedNotInTableau.cohorts, "Value left out", s.excludedNotInTableau.value]);
  fmt.push([r, 6, "$#,##0"]);
  r = add(["Gray/black roster chasing ignored", s.ignoredRosterChasing.cohorts + " OTC cohorts", "Value ignored", s.ignoredRosterChasing.value]);
  fmt.push([r, 4, "$#,##0"]);
  add([]);
  // predicted retention under each model, next to what retention actually was
  const retHdrs = [];
  if (retention && retention.models && retention.models.length) {
    retHdrs.push(add(["Predicted retention by model", "Forecast $ (full)", "Weighted $", "Gross retention (full)", "Gross retention (weighted)", "Net retention (weighted)", "Confirmed only (gross)", "Net excl. new sales (weighted)"]));
    retention.models.forEach(function (m) {
      const rr = add([m.name, m.fullNet, m.weightedNet, m.fullGrossPct, m.weightedGrossPct, m.weightedNetPct, m.confirmedGrossPct, m.weightedNetExNewPct]);
      fmt.push([rr, 2, "$#,##0"], [rr, 3, "$#,##0"], [rr, 4, "0.0%"], [rr, 5, "0.0%"], [rr, 6, "0.0%"], [rr, 7, "0.0%"], [rr, 8, "0.0%"]);
    });
    add(["Retention = forecast / Tableau baseline (" + "$" + Math.round(retention.models[0].baseline).toLocaleString() + "). Gross = lines tied to a Tableau baseline row only; net also counts every non-baseline line; 'net excl. new sales' takes out lines with New Logo / Cross Sell credit; confirmed = Captured + Expected only."]);
  }
  if (retention && ((retention.history && retention.history.length) || retention.team2026)) {
    retHdrs.push(add(["Actual retention history (raw Tableau)", "Earlier-year $", "Gross $ retention", "Net $ retention", "Logo retention", "Accounts x group", ""]));
    (retention.history || []).forEach(function (h) {
      const rr = add([h.label, h.baseline, h.grossPct, h.netPct, h.logoPct, h.accounts]);
      fmt.push([rr, 2, "$#,##0"], [rr, 3, "0.0%"], [rr, 4, "0.0%"], [rr, 5, "0.0%"], [rr, 6, "#,##0"]);
    });
    if (retention.team2026) {
      let rr = add(["2026 team forecast, system-forecast lines only (like for like)", retention.team2026.baseline, retention.team2026.pct, "", "", ""]);
      fmt.push([rr, 2, "$#,##0"], [rr, 3, "0.0%"]);
      rr = add(["...including manual adds (new sales and placeholders; not retention)", retention.team2026.baseline, retention.team2026.pctWithManual, "", "", ""]);
      fmt.push([rr, 2, "$#,##0"], [rr, 3, "0.0%"]);
    }
    add(["Gross $ = renewals only (min of this year and last year per account x group); net $ includes expansion; logo = share of accounts x group with any booking."]);
  }
  if (retHdrs.length) add([]);
  // baseline check: forecast baseline column should equal Tableau + Adjustments tab
  const bl = s.baseline;
  r = add(["Baseline check", "Tableau tab $", "Adjustments tab $", "Baseline in forecast $", "Difference $", ""]);
  const blHdr = r;
  r = add(["", bl.tableau, bl.adjustmentsTab, bl.inForecast, bl.difference]);
  fmt.push([r, 2, "$#,##0"], [r, 3, "$#,##0"], [r, 4, "$#,##0"], [r, 5, "$#,##0"]);
  add(["(Difference = baseline whose forecast month falls outside " + FY27_CFG.FORECAST_YEAR + ", or rows with no forecast month)"]);
  add([]);
  // what the forecast is made of
  const compHdrs = [];
  [["Forecast category", "byCategory", true], ["Sales credit (New Logo / Cross Sell = new sales; no baseline)", "byCredit", false], ["Forecast source", "bySource", false], ["Weight basis", "bySegment", false]].forEach(function (sec) {
    const ch = add([sec[0], "Rows", "Full value $", "Weighted $", "Effective weight"]);
    compHdrs.push(ch);
    const data = s.composition[sec[1]] || {};
    Object.keys(data).sort(function (a, b) { return data[b].full - data[a].full; }).forEach(function (k) {
      const x = data[k];
      // effective weight = weighted / full (a category can mix segment weights, e.g. Pending Contract is 60-85% by how long ago the contract ended)
      const rr = add([k, x.n, x.full, x.weighted, x.full ? x.weighted / x.full : ""]);
      fmt.push([rr, 2, "#,##0"], [rr, 3, "$#,##0"], [rr, 4, "$#,##0"], [rr, 5, "0%"]);
    });
    add([]);
  });
  const covHdr = add(["Month coverage", "Booked $ (credited " + FY27_CFG.FORECAST_YEAR + ")", "Forecast $ (full value)", "Weighted forecast $", "Booked lines", "Forecast lines", "Baseline month incomplete?", "Booked early in " + (FY27_CFG.FORECAST_YEAR - 1) + " $", "Booked early lines"]);
  const tot = { booked: 0, forecast: 0, weighted: 0, bookedLines: 0, forecastLines: 0, early: 0, earlyLines: 0 };
  result.coverage.forEach(function (c) {
    Object.keys(tot).forEach(function (k) { tot[k] += c[k] || 0; });
    const rr = add([FY27_monthToDate_(c.month), c.booked, c.forecast, c.weighted, c.bookedLines, c.forecastLines, c.baselineIncomplete ? "YES" : "", c.early || 0, c.earlyLines || 0]);
    fmt.push([rr, 1, "mmm-yy"], [rr, 2, "$#,##0"], [rr, 3, "$#,##0"], [rr, 4, "$#,##0"], [rr, 5, "#,##0"], [rr, 6, "#,##0"], [rr, 8, "$#,##0"], [rr, 9, "#,##0"]);
  });
  const tr = add(["Total", tot.booked, tot.forecast, tot.weighted, tot.bookedLines, tot.forecastLines, "", tot.early, tot.earlyLines]);
  fmt.push([tr, 2, "$#,##0"], [tr, 3, "$#,##0"], [tr, 4, "$#,##0"], [tr, 5, "#,##0"], [tr, 6, "#,##0"], [tr, 8, "$#,##0"], [tr, 9, "#,##0"]);
  add([]);
  const flagHdr = add(["Severity", "Flag", "Account", "Product", "Forecast Month", "Value If Booked", ""]);
  result.review.forEach(function (x) {
    const rr = add([x.severity, x.flag, x.account, x.productGroup + " / " + x.productName, FY27_monthToDate_(x.forecastMonth), x.valueIfBooked]);
    fmt.push([rr, 5, "mmm-yy"], [rr, 6, "$#,##0"]);
  });
  const w = rows.reduce(function (m, r) { return Math.max(m, r.length); }, width);   // never let a row outgrow the range
  rows.forEach(function (r) { while (r.length < w) r.push(""); });
  sh.getRange(1, 1, rows.length, w).setValues(rows);
  try { sh.getRange(1, 1, rows.length, w).setNumberFormat("General"); } catch (e) { /* older Sheets: formats were already cleared above */ }   // nothing inherits a format from an earlier layout
  FY27_applyFormats_(sh, fmt);
  sh.getRange(1, 1).setFontWeight("bold").setFontSize(14);
  FY27_styleRows_(sh, compHdrs.concat(retHdrs), w, "#E7EDF6");
  FY27_styleRows_(sh, [blHdr, covHdr, flagHdr], width, "#E7EDF6");
  sh.setColumnWidths(1, 1, 290);
  sh.setColumnWidth(2, 460);
}

/** Fill the (empty) OTC columns on the Tableau tab. Only these named columns are touched. */
function FY27_writeBackTableau_(sh, tableau, writeback) {
  const map = {
    "Contract ID": "contractId",
    "Contract Start Date": "contractStart",
    "Contract End Date - OTC": "contractEnd",
    "Forecast Month - OTC": "forecastMonthOtc",
    "Price Per Student - OTC": "price",
    "Estimated # of Students - OTC": "estStudents",
    "Estimated Forecast Amount - OTC": "estAmount",
    "2027 Forecast Booking Type (roster chasing, rebooking, mix)": "bookingType",
    "2027 Forecast Booking Cohort Names": "cohortNames"
  };
  const monthCols = { "Contract Start Date": 1, "Contract End Date - OTC": 1, "Forecast Month - OTC": 1 };
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return;
  Object.keys(map).forEach(function (header) {
    const idx = tableau.headers.indexOf(header);
    if (idx < 0) return;
    const col = idx + 1;
    const vals = [];
    for (let r = 2; r <= lastRow; r++) {
      const wb = writeback[r];
      let v = wb ? wb[map[header]] : "";
      if (monthCols[header]) v = FY27_monthToDate_(v);
      vals.push([v === undefined || v === null ? "" : v]);
    }
    const rng = sh.getRange(2, col, vals.length, 1);
    rng.setValues(vals);
    if (monthCols[header]) rng.setNumberFormat("m/d/yyyy");
  });
}

/* ---------------- overrides ---------------- */

const FY27_OVERRIDE_HEADER = ["Line Key", "Account", "Product", "Forecast Month", "Override Amount", "Override Month",
  "Forecast Category", "Not Expected Reason", "Roster Stage", "Comment", "Updated By", "Updated At", "Status", "CSM Override"];

/**
 * The Overrides tab is the store behind the CSM tab's yellow cells (one row per line the CSM changed). CSMs do not need to open it.
 * Existing rows are never discarded: an older 10-column layout just gets the three new columns.
 */
function FY27_ensureOverridesSheet_() {
  const ss = SpreadsheetApp.getActive();
  const name = FY27_CFG.SHEETS.OVERRIDES;
  const header = FY27_OVERRIDE_HEADER;
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  const cur = sh.getRange(1, 1, 1, header.length).getValues()[0];
  const matches = function (n) { return header.slice(0, n).every(function (h, i) { return cur[i] === h; }); };
  if (!matches(header.length)) {
    if (matches(10)) {
      sh.getRange(1, 11, 1, header.length - 10).setValues([header.slice(10)]);    // an older layout: just add the newer columns on the right (existing rows are kept)
    } else {
      // oldest layout had an "Exclude" checkbox in column G and Comment in H: carry rows over (Exclude -> Not Expected)
      let carried = [];
      if (sh.getLastRow() > 1 && cur[6] === "Exclude") {
        carried = sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues().filter(function (r) { return r[0] !== ""; }).map(function (r) {
          return [r[0], r[1], r[2], r[3], r[4], r[5], (r[6] === true || String(r[6]).toLowerCase() === "true") ? "Not Expected" : "", "", "", r[7], "", "", ""];
        });
      }
      sh.clear();
      sh.getRange(1, 1, 1, header.length).setValues([header]);
      if (carried.length) sh.getRange(2, 1, carried.length, header.length).setValues(carried);
    }
  }
  sh.getRange(1, 1, 1, header.length).setFontWeight("bold").setBackground("#E7EDF6");
  sh.setFrozenRows(1);
  const dd = function (col, list) {
    sh.getRange(2, col, 500, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(false).build());
  };
  dd(7, FY27_CFG.CATEGORIES); dd(8, FY27_CFG.NOT_EXPECTED_REASONS); dd(9, FY27_CFG.ROSTER_STAGES);
  return sh;
}

/** After a build: tell each stored override whether it was applied or could not be matched to a line any more. */
function FY27_writeOverrideStatus_(sh, status) {
  const last = sh.getLastRow();
  if (last < 2) return;
  const keys = sh.getRange(2, 1, last - 1, 1).getValues();
  const out = keys.map(function (r) {
    const k = FY27_str_(r[0]);
    if (!k) return [""];
    const st = status[k];
    return [st === "Applied" ? "Applied" : st === "Not found" ? "NOT FOUND - the line changed in a refresh; re-enter it on the CSM tab" : "(no change set)"];
  });
  sh.getRange(2, 13, out.length, 1).setValues(out);
}

/* ---------------- Manual Add-Ons tab ---------------- */

const FY27_MANUAL_HEADER = ["Full ID", "Student Org ID", "Account Name", "Product Group", "Product Name", "Forecast Month", "Amount",
  "Forecast Category", "Not Expected Reason", "Roster Stage", "Booking Type", "CSM", "Comment", "Status"];

/**
 * Lines the data does not know about: a new sale, a one-off, a placeholder. Fill Full ID (or Student Org ID), Product Group, Forecast Month and Amount;
 * the Status column says whether the line was added. Rows are never cleared by a refresh.
 */
function FY27_ensureManualSheet_() {
  const ss = SpreadsheetApp.getActive();
  const header = FY27_MANUAL_HEADER;
  let sh = ss.getSheetByName(FY27_CFG.SHEETS.MANUAL);
  if (!sh) sh = ss.insertSheet(FY27_CFG.SHEETS.MANUAL);
  const cur = sh.getRange(1, 1, 1, header.length).getValues()[0];
  if (!header.every(function (h, i) { return cur[i] === h; })) sh.getRange(1, 1, 1, header.length).setValues([header]);
  sh.getRange(1, 1, 1, header.length).setFontWeight("bold").setBackground("#FFF2CC");
  sh.setFrozenRows(1);
  const dd = function (col, list) {
    sh.getRange(2, col, 500, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(false).build());
  };
  dd(4, FY27_CFG.PRODUCT_GROUPS); dd(8, FY27_CFG.CATEGORIES); dd(9, FY27_CFG.NOT_EXPECTED_REASONS); dd(10, FY27_CFG.ROSTER_STAGES); dd(11, FY27_CFG.BOOKING_TYPES);
  // Forecast Month is a dropdown of the twelve months of the forecast year, kept as text ("January 2027") so Sheets never turns the pick into a date of another year
  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  sh.getRange(2, 6, 500, 1).setNumberFormat("@");
  dd(6, monthNames.map(function (n) { return n + " " + FY27_CFG.FORECAST_YEAR; }));
  sh.getRange(2, 7, 500, 1).setNumberFormat("$#,##0");
  sh.getRange(1, 1).setNote("Full ID or Student Org ID: copy it from the CSM Forecast tab. Pick the Forecast Month from the dropdown (it must be in " + FY27_CFG.FORECAST_YEAR + "). Leave Forecast Category blank for Expected.");
  sh.getRange(1, 14).setNote("Filled in by the refresh: Added, or NOT ADDED with the reason.");
  return sh;
}

function FY27_writeManualStatus_(sh, results) {
  (results || []).forEach(function (r) { if (r.row) sh.getRange(r.row, 14).setValue(r.status); });
}

/**
 * One row per refresh on the 'Run Log' tab: the key totals, so a data refresh (new Tableau / Salesforce / OTC paste) can be checked before and after.
 * Baseline $ by baseline month for the last three months of the prior year shows what a Tableau refresh changed.
 */
function FY27_appendRunLog_(ss, result, timings) {
  const cfg = FY27_CFG, s = result.stats, year = cfg.FORECAST_YEAR - 1;
  const ym = function (m) { return year + "-" + (m < 10 ? "0" : "") + m; };
  const sumMonth = function (key) { return (result.baselineRows || []).filter(function (b) { return b.baseMonth === key && b.state !== "Removed from baseline"; }).reduce(function (t, b) { return t + (Number(b.amount) || 0); }, 0); };
  const count = function (obj) { return Object.keys(obj || {}).filter(function (k) { return obj[k] === "Not found"; }).length; };
  const header = ["Built", "Actuals complete through", "Baseline rows", "Baseline $", "Baseline $ " + ym(10), "Baseline $ " + ym(11), "Baseline $ " + ym(12), "Forecast lines", "Forecast $ (full)", "Weighted $",
    "OTC cohorts matched to baseline", "Cells filled from Salesforce", "CSM changes NOT matched", "Baseline tags NOT matched", "OTC tags NOT matched", "Seconds by stage",
    "Pending contract lines", "Pending contract accounts", "Pending $ (full)", "Pending $ (weighted)"];
  const pend = (result.lines || []).filter(function (L) { return L.expectation === "Pending Contract" && FY27_pendingCounts_(L); }), pendIds = {};
  pend.forEach(function (L) { pendIds[L.fullId || L.accountName] = true; });
  const ovNF = count(s.overrideStatus);
  const row = [new Date(), FY27_addMonths_(s.actualsThrough, -1), (result.baselineRows || []).length, s.baseline.tableau + s.baseline.adjustmentsTab, sumMonth(ym(10)), sumMonth(ym(11)), sumMonth(ym(12)),
    s.lines, s.total, s.totalWeighted, s.otcMatched, (s.sfFilled || {}).cells || 0, ovNF, count(s.baselineTagStatus), count(s.otcTagStatus), timings || "",
    pend.length, Object.keys(pendIds).length, pend.reduce(function (t, L) { return t + FY27_num_(L.forecastAmount); }, 0), pend.reduce(function (t, L) { return t + FY27_num_(L.weightedAmount); }, 0)];
  const sh = ss.getSheetByName(cfg.SHEETS.RUN_LOG) || ss.insertSheet(cfg.SHEETS.RUN_LOG);
  if (sh.getLastRow() < 1) { sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight("bold").setBackground("#E7EDF6").setWrap(true); sh.setFrozenRows(1); }
  else {                                                                                  // a log made before later columns existed: add the missing headers
    const have = sh.getRange(1, 1, 1, header.length).getValues()[0];
    have.forEach(function (h, i) { if (h === "") sh.getRange(1, i + 1).setValue(header[i]).setFontWeight("bold").setBackground("#E7EDF6").setWrap(true); });
  }
  const next = Math.max(sh.getLastRow(), 1) + 1;
  sh.getRange(next, 1, 1, row.length).setValues([row]);
  FY27_applyFormats_(sh, [[next, 1, "yyyy-mm-dd hh:mm"], [next, 2, "mmm-yy"], [next, 4, "$#,##0"], [next, 5, "$#,##0"], [next, 6, "$#,##0"], [next, 7, "$#,##0"], [next, 9, "$#,##0"], [next, 10, "$#,##0"], [next, 19, "$#,##0"], [next, 20, "$#,##0"]]);
}

function FY27_tz_(ss) { return (typeof ss.getSpreadsheetTimeZone === "function" && ss.getSpreadsheetTimeZone()) || Session.getScriptTimeZone(); }

/** The blocks of the Forecast Snapshots tab: [{ stamp, from (0-based data row), count }] in order, plus the header. Blocks are contiguous. */
function FY27_snapBlocks_(snap) {
  if (!snap || snap.getLastRow() < 2) return { hdr: [], blocks: [] };
  const stamps = snap.getRange(2, 1, snap.getLastRow() - 1, 1).getValues(), blocks = [];
  stamps.forEach(function (r, i) { const b = blocks[blocks.length - 1]; if (b && b.stamp === String(r[0])) b.count++; else blocks.push({ stamp: String(r[0]), from: i, count: 1 }); });
  return { hdr: snap.getRange(1, 1, 1, Math.max(snap.getLastColumn(), 1)).getValues()[0], blocks: blocks };
}

/** One snapshot block as objects by header (forecast month as yyyy-mm). */
function FY27_readSnapBlock_(snap, hdr, b) {
  return snap.getRange(b.from + 2, 1, b.count, hdr.length).getValues().map(function (r) {
    const o = {}; hdr.forEach(function (h, i) { const v = r[i]; o[h] = v instanceof Date ? v.getFullYear() + "-" + (v.getMonth() < 9 ? "0" : "") + (v.getMonth() + 1) : v; }); return o;
  });
}

/** A snapshot row as the forecast-line shape the comparison reads. */
function FY27_lineFromSnap_(o) {
  return { key: o["Line Key"], accountName: o["Account Name"], parentAccount: o["Parent Account"], csm: o["CSM"], productGroup: o["Product Group"], productName: o["Product Name"], rating: o["Rating"],
    expectation: o["Forecast Category"], reason: o["Not Expected Reason"], forecastMonth: o["Forecast Month"], forecastAmount: o["Forecast $ (full)"], weight: o["Weight"], weightedAmount: o["Weighted $"], baselineAmount: o["Baseline $"] };
}

/**
 * What Changed tab: the forecast now against an earlier point, picked in B3 (default: how it stood when the prior calendar week ended). Both sides come from the Forecast
 * Snapshots tab (now = its last block, so call this AFTER the snapshot of a build is appended), the totals from the Run Log rows of those two refreshes, and who changed what
 * from the Change Log tab. Nothing needs the engine, so changing B3 redraws the tab at once (see FY27_onEdit_).
 */
function FY27_writeWhatChanged_(ss) {
  const cfg = FY27_CFG;
  const sh = ss.getSheetByName(cfg.SHEETS.WHAT_CHANGED) || ss.insertSheet(cfg.SHEETS.WHAT_CHANGED);
  let mode = cfg.WHAT_CHANGED_DEFAULT || FY27_WC_MODES[0];
  try { const cur = String(sh.getRange(3, 2).getValue() || ""); if (FY27_WC_MODES.indexOf(cur) >= 0) mode = cur; } catch (x) { /* a tab that does not exist yet */ }
  const tz = FY27_tz_(ss);
  const snap = ss.getSheetByName(cfg.SHEETS.SNAPSHOTS), sb = FY27_snapBlocks_(snap);
  const nowB = sb.blocks[sb.blocks.length - 1];
  const cmp = nowB ? FY27_compareStamp_(sb.blocks.slice(0, -1).map(function (b) { return b.stamp; }), nowB.stamp, mode) : null;
  const W = 16, pad = function (r) { const o = r.slice(); while (o.length < W) o.push(""); return o; };
  const out = [], style = { title: [], head: [], money: [], count: [] };
  const add = function (r) { out.push(pad(r)); return out.length; };
  style.title.push(add(["What changed " + (mode === "Last refresh" ? "since the last refresh" : "since " + mode.toLowerCase().replace(/^start of /, "the start of "))]));
  add(["The forecast now against an earlier point you pick in the yellow cell below. Refresh as often as you like: the history stays on the Forecast Snapshots, Run Log and Change Log tabs."]);
  const wc = { totalDelta: 0, movers: [], reasons: [], byGroup: [], changed: 0, unchanged: 0, hasBaseline: false, baseDelta: 0 };
  if (!cmp) {
    add([nowB ? "No earlier snapshot to compare with yet. From the next refresh this tab shows what moved, by reason, product group and account." : "No snapshot yet. A snapshot is saved on every refresh (SNAPSHOT_EACH_REFRESH in FY27Config); from the second refresh this tab shows what moved."]);
    add(["Compare with", mode, "Pick another option and this tab redraws."]);
  } else {
    const hdr = sb.hdr, prevB = sb.blocks.filter(function (b) { return b.stamp === cmp.stamp; })[0];
    const prevRows = FY27_readSnapBlock_(snap, hdr, prevB);
    const lines = FY27_readSnapBlock_(snap, hdr, nowB).map(FY27_lineFromSnap_);
    // Run Log rows of the two refreshes: the last one built at or before each snapshot stamp
    const log = ss.getSheetByName(cfg.SHEETS.RUN_LOG);
    let prevLog = null, nowLog = null;
    if (log && log.getLastRow() >= 2) {
      const nCol = Math.max(log.getLastColumn(), 1), lh = log.getRange(1, 1, 1, nCol).getValues()[0], lv = log.getRange(2, 1, log.getLastRow() - 1, nCol).getValues();
      const obj = function (r) { const o = {}; lh.forEach(function (h, i) { o[h] = r[i]; }); return o; };
      const built = function (r) { return r[0] instanceof Date ? Utilities.formatDate(r[0], tz, "yyyy-MM-dd HH:mm:ss") : String(r[0]); };
      nowLog = obj(lv[lv.length - 1]);
      for (let i = 0; i < lv.length; i++) if (built(lv[i]) <= cmp.stamp) prevLog = obj(lv[i]);
    }
    const num = FY27_num_, has = function (o, k) { return o && o[k] !== undefined && o[k] !== ""; };
    const measures = [["Baseline $ (what clients booked last year)", "Baseline $", true], ["Baseline $, last Oct", "Baseline $ " + (cfg.FORECAST_YEAR - 1) + "-10", true], ["Baseline $, last Nov", "Baseline $ " + (cfg.FORECAST_YEAR - 1) + "-11", true],
      ["Baseline $, last Dec", "Baseline $ " + (cfg.FORECAST_YEAR - 1) + "-12", true], ["Forecast lines", "Forecast lines", false], ["Forecast $ (full value)", "Forecast $ (full)", true],
      ["Weighted forecast $", "Weighted $", true], ["Pending contract $ (weighted)", "Pending $ (weighted)", true]];
    add(["Compare with", mode, cmp.fallback ? "Nothing is old enough for this option yet, so it uses the oldest snapshot kept (" + cmp.stamp + ")." : "Pick another option and this tab redraws. Compared with the forecast as it stood at " + cmp.stamp + "; now = " + nowB.stamp + "."]);
    add([""]);
    style.head.push(add(["Totals", "Then", "Now", "Change"]));
    measures.forEach(function (m) {
      const ok = nowLog && prevLog && has(nowLog, m[1]) && has(prevLog, m[1]);
      const r = add([m[0], has(prevLog, m[1]) ? num(prevLog[m[1]]) : "", has(nowLog, m[1]) ? num(nowLog[m[1]]) : "", ok ? num(nowLog[m[1]]) - num(prevLog[m[1]]) : ""]);
      (m[2] ? style.money : style.count).push(r);
    });
    add([""]);
    const w = FY27_whatChanged_(prevRows, lines, cfg.WHAT_CHANGED_MOVERS);
    Object.keys(w).forEach(function (k) { wc[k] = w[k]; });
    // who changed what: the Change Log rows after the compare point
    const cl = ss.getSheetByName(cfg.SHEETS.CHANGE_LOG);
    let entries = [];
    if (cl && cl.getLastRow() >= 2) {
      const ch = FY27_CHANGE_LOG_HEADER;
      entries = cl.getRange(2, 1, cl.getLastRow() - 1, ch.length).getValues().map(function (r) { const o = {}; ch.forEach(function (h, i) { o[h] = r[i]; }); return o; })
        .filter(function (o) { return FY27_str_(o["When"]) > cmp.stamp; });
    }
    FY27_attachEdits_(wc.movers, entries, cmp.stamp);
    style.head.push(add(["Why the weighted forecast moved", "Lines", "Weighted $ change", "Baseline $ change", "What it means"]));
    const mean = {
      "New line": "A line that was not there at the compare point (new OTC cohort, new account, merge)", "Dropped line": "A line that was there and is gone (merge, removed data)",
      "Rating changed": "The account's health rating changed, so its weight changed", "Category changed": "Expected / At Risk / Pending / Not Expected changed (a CSM change or new data). See 'Edited by' on the movers",
      "Baseline changed": wc.hasBaseline ? "The baseline $ changed, usually a refreshed actual" : "(the compare snapshot has no baseline column)",
      "Amount changed": "The forecast $ changed with the same rating and category", "Weight changed": "Only the weight changed (a rule or rating-based weight)", "Month moved": "Only the forecast month changed; the $ did not",
      "Baseline moved between lines": "Baseline that moved from one line to another of the same account, product group and month (a line was split or re-keyed). Nets to $0: no booking changed, and a rating never changes baseline"
    };
    wc.reasons.forEach(function (x) { const r = add([x.reason, x.lines, x.delta, x.reason === "Baseline changed" && !wc.hasBaseline ? "" : x.baseDelta, mean[x.reason]]); style.count.push([r, 2]); style.money.push([r, 3], [r, 4]); });
    const tot = add(["Total change on the lines", wc.changed + " changed, " + wc.unchanged + " unchanged", wc.totalDelta, wc.hasBaseline ? wc.baseDelta : ""]);
    style.money.push([tot, 3], [tot, 4]);
    add([""]);
    style.head.push(add(["By product group", "Weighted $ then", "Weighted $ now", "Change", "Baseline $ then", "Baseline $ now", "Baseline change"]));
    wc.byGroup.forEach(function (g) { const r = add([g.group, g.prev, g.now, g.delta, wc.hasBaseline ? g.basePrev : "", g.baseNow, wc.hasBaseline ? g.baseNow - g.basePrev : ""]); [2, 3, 4, 5, 6, 7].forEach(function (c) { style.money.push([r, c]); }); });
    add([""]);
    style.head.push(add(["Biggest movers (up to " + cfg.WHAT_CHANGED_MOVERS + ")", "CSM", "Product Group", "Reason", "Rating then", "Rating now", "Category then", "Category now", "Weighted $ then", "Weighted $ now", "Change", "Baseline $ change",
      "Edited by", "What they changed", "Their comment", "Edited at"]));
    wc.movers.forEach(function (x) {
      const e = x.edit, catNow = x.now ? x.now.category + (x.line.reason && x.now.category === "Not Expected" ? " (" + x.line.reason + ")" : "") : "";
      const r = add([x.line.accountName, x.line.csm || "", x.line.productGroup || "", x.reason, x.prev ? x.prev.rating : "", x.now ? x.now.rating : "", x.prev ? x.prev.category : "", catNow,
        x.prev ? x.prev.weighted : 0, x.now ? x.now.weighted : 0, x.delta, x.reason === "Baseline changed" || wc.hasBaseline ? x.baseDelta : "",
        e ? e.who + (e.count > 1 ? " (+" + (e.count - 1) + " more edit" + (e.count > 2 ? "s" : "") + ")" : "") : "", e ? e.text : "", e ? e.comment : "", e ? e.when : ""]);
      [9, 10, 11, 12].forEach(function (c) { style.money.push([r, c]); });
    });
    add([""]);
    const shown = entries.slice().sort(function (a, b) { return FY27_str_(a["When"]) < FY27_str_(b["When"]) ? 1 : FY27_str_(a["When"]) > FY27_str_(b["When"]) ? -1 : 0; }).slice(0, cfg.WHAT_CHANGED_EDITS || 100);
    style.head.push(add(["Edits made by people in this period (newest first, up to " + (cfg.WHAT_CHANGED_EDITS || 100) + ")", "When", "Who", "Tab", "Product", "Field", "From", "To", "Comment"]));
    if (!shown.length) add([cl ? "No edits are recorded on the Change Log tab since the compare point." : "Nobody's edits are recorded yet: the Change Log tab is created with the first edit made after this version is installed."]);
    shown.forEach(function (e) { add([e["Account"], e["When"], e["Who"], e["Tab"], e["Product"], e["Field"], e["From"], e["To"], e["Comment"]]); });
  }
  FY27_clearSheet_(sh, true);
  sh.getRange(1, 1, out.length, W).setValues(out);
  sh.getRange(3, 1).setFontWeight("bold");
  sh.getRange(3, 2).setBackground("#FFF2CC").setFontWeight("bold").setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(FY27_WC_MODES, true).setAllowInvalid(false).build());
  style.title.forEach(function (r) { sh.getRange(r, 1).setFontWeight("bold").setFontSize(14); });
  style.head.forEach(function (r) { sh.getRange(r, 1, 1, W).setFontWeight("bold").setBackground("#E7EDF6"); });
  const fmt = [];
  style.money.forEach(function (m) { if (typeof m === "number") { [2, 3, 4].forEach(function (c) { fmt.push([m, c, "$#,##0;[Red]-$#,##0"]); }); } else fmt.push([m[0], m[1], "$#,##0;[Red]-$#,##0"]); });
  style.count.forEach(function (m) { if (typeof m === "number") { [2, 3, 4].forEach(function (c) { fmt.push([m, c, "#,##0"]); }); } else fmt.push([m[0], m[1], "#,##0"]); });
  if (fmt.length) FY27_applyFormats_(sh, fmt);
  FY27_setWidths_(sh, [300, 190, 130, 130, 130, 130, 130, 150, 130, 130, 130, 130, 190, 300, 300, 150]);
  sh.setFrozenRows(1);
  return wc;
}

/**
 * Forecast Snapshots tab: every refresh appends one block of rows, one per forecast line, stamped with the build time (text, to the second). Nothing on it is
 * recalculated, so it is the record of what the forecast said at each refresh: the What Changed tab compares two of them. With SNAPSHOT_THIN_DAILY the blocks of
 * earlier days are thinned to the last refresh of each day, and only the newest SNAPSHOT_KEEP blocks are kept. Returns the number of rows written.
 */
function FY27_appendSnapshot_(ss, result) {
  const cfg = FY27_CFG;
  if (!cfg.SNAPSHOT_EACH_REFRESH) return 0;
  const lines = result.lines || [];
  if (!lines.length) return 0;
  const header = ["Snapshot", "Line Key", "CSM", "Account Name", "Parent Account", "Product Group", "Product Name", "Rating", "Forecast Category", "Not Expected Reason", "Forecast Month",
    "Forecast $ (full)", "Weight", "Weighted $", "Weight Basis", "Full ID", "Baseline $"];
  const stamp = Utilities.formatDate(new Date(), FY27_tz_(ss), "yyyy-MM-dd HH:mm:ss");
  const val = function (v) { return v === undefined || v === null ? "" : v; };
  const rows = lines.map(function (L) {
    return [stamp, val(L.key), val(L.csm), val(L.accountName), val(L.parentAccount), val(L.productGroup), val(L.productName), val(L.rating), val(L.expectation), val(L.reason),
      L.forecastMonth ? FY27_monthToDate_(L.forecastMonth) : "", FY27_num_(L.forecastAmount), val(L.weight), FY27_num_(L.weightedAmount), val(L.segment), val(L.fullId), FY27_num_(L.baselineAmount)];
  });
  const sh = ss.getSheetByName(cfg.SHEETS.SNAPSHOTS) || ss.insertSheet(cfg.SHEETS.SNAPSHOTS);
  if (sh.getLastRow() < 1) { sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight("bold").setBackground("#E7EDF6").setWrap(true); sh.setFrozenRows(1); }
  else if (sh.getLastColumn() < header.length) sh.getRange(1, header.length).setValue(header[header.length - 1]).setFontWeight("bold").setBackground("#E7EDF6").setWrap(true);   // a snapshot tab made before the Baseline $ column
  const next = Math.max(sh.getLastRow(), 1) + 1, last = next + rows.length - 1;
  if (sh.getMaxRows() < last) sh.insertRowsAfter(sh.getMaxRows(), last - sh.getMaxRows());
  sh.getRange(next, 1, rows.length, 1).setNumberFormat("@");                       // keep the stamp as text: Sheets would turn it into a date
  sh.getRange(next, 1, rows.length, header.length).setValues(rows);
  sh.getRange(next, 11, rows.length, 1).setNumberFormat("mmm-yy");
  sh.getRange(next, 12, rows.length, 1).setNumberFormat("$#,##0");
  sh.getRange(next, 13, rows.length, 1).setNumberFormat("0%");
  sh.getRange(next, 14, rows.length, 1).setNumberFormat("$#,##0");
  sh.getRange(next, 17, rows.length, 1).setNumberFormat("$#,##0");
  // thin earlier days to their last refresh and keep the newest SNAPSHOT_KEEP blocks (blocks are contiguous; delete the last range first so the offsets stay right)
  const stamps = sh.getRange(2, 1, last - 1, 1).getValues().map(function (r) { return r[0]; });
  FY27_snapshotDeletePlan_(stamps, cfg.SNAPSHOT_KEEP, cfg.SNAPSHOT_THIN_DAILY).forEach(function (d) { sh.deleteRows(2 + d.from, d.count); });
  return rows.length;
}

/* ---------------- Change Log: who changed what, when ---------------- */

/** The Change Log tab: append-only, one row per field a person changed on the CSM, Baseline Review or OTC Review tab. Never rebuilt by a refresh. */
function FY27_ensureChangeLogSheet_() {
  const ss = SpreadsheetApp.getActive(), header = FY27_CHANGE_LOG_HEADER;
  let sh = ss.getSheetByName(FY27_CFG.SHEETS.CHANGE_LOG);
  if (!sh) sh = ss.insertSheet(FY27_CFG.SHEETS.CHANGE_LOG);
  if (sh.getLastRow() < 1) {
    sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight("bold").setBackground("#E7EDF6");
    sh.setFrozenRows(1);
    FY27_setWidths_(sh, [150, 220, 130, 220, 200, 260, 160, 160, 160, 320]);
  }
  return sh;
}

/** Append Change Log rows (see FY27_changeEntries_). A logging problem never stops the edit itself from being saved. */
function FY27_logChanges_(rows) {
  if (!rows || !rows.length) return;
  try {
    const sh = FY27_ensureChangeLogSheet_(), header = FY27_CHANGE_LOG_HEADER, next = Math.max(sh.getLastRow(), 1) + 1;
    sh.getRange(next, 1, rows.length, 1).setNumberFormat("@");                     // the When stamp stays text, in the same form as the snapshot stamps
    sh.getRange(next, 1, rows.length, header.length).setValues(rows);
    const total = next - 1 + rows.length - 1, keep = Math.max(100, Number(FY27_CFG.CHANGE_LOG_KEEP) || 20000);
    if (total > keep) sh.deleteRows(2, total - keep);
  } catch (err) { SpreadsheetApp.getActive().toast("Edit saved, but could not write the Change Log: " + err.message, "FY27 Forecast", 8); }
}

/** The "now" stamp and the person, for a Change Log row. */
function FY27_whoWhen_() {
  let who = ""; try { who = Session.getActiveUser().getEmail(); } catch (x) { who = ""; }
  return { who: who, when: Utilities.formatDate(new Date(), FY27_tz_(SpreadsheetApp.getActive()), "yyyy-MM-dd HH:mm:ss") };
}

/** Log a Baseline Review / OTC Review tag or comment edit (Tag and Comment: from the stored row, to what is on the tab now). */
function FY27_logReviewEdit_(tab, prev, rec, key) {
  try {
    const ww = FY27_whoWhen_(), p = prev || {};
    FY27_logChanges_(FY27_changeEntries_({ when: ww.when, who: ww.who, tab: tab, account: rec["Account"], product: rec["Product"] || rec["Cohort"] || "", key: key, comment: rec["Comment"],
      fields: [{ label: "Tag", from: FY27_str_(p["Tag"]), to: FY27_str_(rec["Tag"]) }, { label: "Comment", from: FY27_str_(p["Comment"]), to: FY27_str_(rec["Comment"]) }] }));
  } catch (err) { /* the edit still saves */ }
}

/** The stored override row of a line (object by header), or null. */
function FY27_storedRec_(header, values, keyField, key) {
  const kc = header.indexOf(keyField);
  for (let i = 0; i < values.length; i++) if (FY27_str_(values[i][kc]) === key) { const o = {}; header.forEach(function (h, j) { o[h] = values[i][j]; }); return o; }
  return null;
}

/* ---------------- Roster Outreach: who needs a roster request, the CSM's Hold box, the Salesloft file, marking it sent ---------------- */

/** A small store tab (header row, never rebuilt by a refresh). */
function FY27_ensureStoreSheet_(name, header, widths) {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  const cur = sh.getRange(1, 1, 1, header.length).getValues()[0];
  if (!header.every(function (h, i) { return cur[i] === h; })) sh.getRange(1, 1, 1, header.length).setValues([header]);
  sh.getRange(1, 1, 1, header.length).setFontWeight("bold").setBackground("#E7EDF6");
  sh.setFrozenRows(1);
  if (widths) FY27_setWidths_(sh, widths);
  return sh;
}

function FY27_readStoreValues_(sh, width) {
  const n = sh.getLastRow();
  return n > 1 ? sh.getRange(2, 1, n - 1, width).getValues().filter(function (r) { return FY27_str_(r[0]) !== ""; }) : [];
}

/** Rebuild the Roster Outreach tab from this build's lines, the Hold store, the contacts and the Outreach Log. */
function FY27_writeRosterOutreach_(ss, result) {
  const cfg = FY27_CFG, tz = FY27_tz_(ss), H = FY27_OUTREACH_HEADERS;
  const holdSh = FY27_ensureStoreSheet_(cfg.SHEETS.OUTREACH_HOLDS, FY27_HOLD_HEADER, [150, 240, 200, 320, 200, 150]);
  const conSh = FY27_ensureStoreSheet_(cfg.SHEETS.OUTREACH_CONTACTS, FY27_CONTACTS_HEADER, [150, 260, 120, 140, 260, 200]);
  conSh.getRange(1, 1).setNote("Paste a Salesforce report here: one row per account with the contact who sends rosters. Full ID = the account's 15 or 18 character Salesforce ID (the Full ID on the CSM Forecast tab). If an account has several rows, the first one is used.");
  const logSh = FY27_ensureStoreSheet_(cfg.SHEETS.OUTREACH_LOG, FY27_OUTREACH_LOG_HEADER, [150, 220, 150, 240, 240, 400, 300, 150]);
  const holds = {}; FY27_readStoreValues_(holdSh, FY27_HOLD_HEADER.length).forEach(function (r) { holds[FY27_id15_(r[0])] = { hold: r[2], reason: r[3] }; });
  const contacts = {}; FY27_readStoreValues_(conSh, FY27_CONTACTS_HEADER.length).forEach(function (r) { const id = FY27_id15_(r[0]); if (!contacts[id] && FY27_str_(r[4]) !== "") contacts[id] = { first: r[2], last: r[3], email: r[4], title: r[5] }; });
  const sent = {}; FY27_readStoreValues_(logSh, FY27_OUTREACH_LOG_HEADER.length).forEach(function (r) { const id = FY27_id15_(r[2]), w = FY27_str_(r[0]); if (w > (sent[id] || "")) sent[id] = w; });
  const nowStamp = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd HH:mm:ss");
  const rows = FY27_rosterOutreach_(result.lines || [], { today: nowStamp.slice(0, 7), nowStamp: nowStamp, windowMonths: cfg.ROSTER_OUTREACH_WINDOW_MONTHS, minDays: cfg.ROSTER_OUTREACH_MIN_DAYS,
    highValue: cfg.ROSTER_OUTREACH_HIGH_VALUE, holds: holds, sent: sent, contacts: contacts, mailboxes: cfg.ROSTER_MAILBOXES });
  const sh = ss.getSheetByName(cfg.SHEETS.ROSTER_OUTREACH) || ss.insertSheet(cfg.SHEETS.ROSTER_OUTREACH);
  FY27_clearSheet_(sh, true);
  const grid = [H].concat(rows.map(FY27_outreachTabRow_));
  if (!rows.length) { const empty = H.map(function () { return ""; }); empty[2] = "Nobody needs a roster request right now."; grid.push(empty); }
  sh.getRange(1, 1, grid.length, H.length).setValues(grid);
  const n = Math.max(rows.length, 1), c = function (name) { return H.indexOf(name) + 1; };
  sh.getRange(1, 1, 1, H.length).setFontWeight("bold").setBackground("#E7EDF6").setWrap(true);
  sh.getRange(2, c("Hold"), n, 2).setBackground("#FFF2CC");                      // yellow = the CSM types / picks here
  sh.getRange(2, c("Hold"), n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList([FY27_HOLD_VALUE], true).setAllowInvalid(false).build());
  sh.getRange(2, c("Forecast $ at stake"), n, 1).setNumberFormat("$#,##0");
  sh.getRange(2, c("Cohorts needing a roster"), n, 1).setWrap(true);
  sh.getRange(2, c("Check before sending"), n, 1).setWrap(true);
  sh.getRange(1, c("Hold")).setNote("YELLOW = you can use this. Pick it to keep this client OUT of the automatic roster request, for example a strained relationship or a key account you want to handle yourself. Add the reason in the next column (only people with access to this file see it). Clear it to put the client back. Saved straight away; the Change Log records it.");
  sh.getRange(1, c("Status")).setNote("Ready = will be in the Salesloft file. Held by CSM = you kept it out. No contact = no roster contact on the Outreach Contacts tab. Renewal first = the contract has ended, so this is a renewal conversation, not a roster request. Sent = a request went out in the last " + cfg.ROSTER_OUTREACH_MIN_DAYS + " days.");
  const rules = [];
  const txt = function (text, color) { return SpreadsheetApp.newConditionalFormatRule().whenTextStartsWith(text).setFontColor(color).setBold(true).setRanges([sh.getRange(2, 1, n, 1)]).build(); };
  rules.push(txt("Ready", "#274E13"), txt("Held", "#990000"), txt("No contact", "#B45F06"), txt("Renewal", "#1155CC"), txt("Sent", "#666666"));
  sh.setConditionalFormatRules(rules);
  FY27_setWidths_(sh, [130, 130, 240, 190, 260, 80, 420, 90, 110, 70, 160, 240, 100, 320, 90, 90, 90, 130, 130, 80]);
  sh.hideColumns(c("First Name"), 5);
  sh.setFrozenRows(1);
  try { sh.getRange(1, 1, grid.length, H.length).createFilter(); } catch (x) { /* a filter already there */ }
  FY27_protectCalc_(sh, [FY27_a1_(2, c("Hold")) + ":" + FY27_a1_(n + 1, c("Hold reason"))]);
  return rows;
}

/** A CSM picks or clears Hold (or edits the reason): save it for the client (by Full ID), log it, and show it on the row now. */
function FY27_onEditOutreach_(e, sh) {
  const H = FY27_OUTREACH_HEADERS, c = function (name) { return H.indexOf(name) + 1; };
  const c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
  if (!((c("Hold") >= c1 && c("Hold") <= c2) || (c("Hold reason") >= c1 && c("Hold reason") <= c2))) return;
  const r1 = Math.max(2, e.range.getRow()), r2 = e.range.getLastRow();
  if (r2 < r1) return;
  const vals = sh.getRange(r1, 1, r2 - r1 + 1, H.length).getValues();
  const store = FY27_ensureStoreSheet_(FY27_CFG.SHEETS.OUTREACH_HOLDS, FY27_HOLD_HEADER);
  let data = FY27_readStoreValues_(store, FY27_HOLD_HEADER.length);
  const ww = FY27_whoWhen_(), logRows = [], now = new Date();
  vals.forEach(function (row, i) {
    const id = FY27_id15_(row[c("Full ID") - 1]);
    if (!id) return;
    const hold = FY27_str_(row[c("Hold") - 1]), reason = FY27_str_(row[c("Hold reason") - 1]);
    const prev = FY27_storedRec_(FY27_HOLD_HEADER, data, "Full ID", id);
    const rec = { "Full ID": id, "Account": row[c("Account") - 1], "Hold": hold, "Reason": reason, "Updated By": ww.who, "Updated At": now, empty: hold === "" && reason === "" };
    data = FY27_upsertOverride_(FY27_HOLD_HEADER, data, rec, "Full ID").values;
    const was = prev && FY27_str_(prev["Hold"]) !== "" ? "Held by CSM" : "Auto-send";
    FY27_changeEntries_({ when: ww.when, who: ww.who, tab: "Roster Outreach", account: row[c("Account") - 1], product: "", key: id, comment: reason,
      fields: [{ label: "Roster auto-send", from: was, to: hold ? "Held by CSM" : "Auto-send" }, { label: "Hold reason", from: prev ? FY27_str_(prev["Reason"]) : "", to: reason }] }).forEach(function (x) { logRows.push(x); });
    sh.getRange(r1 + i, c("Status")).setValue(hold ? "Held by CSM" : "Released - status updates at the next refresh");
  });
  const last = store.getLastRow();
  if (last > 1) store.getRange(2, 1, last - 1, FY27_HOLD_HEADER.length).clearContent();
  if (data.length) store.getRange(2, 1, data.length, FY27_HOLD_HEADER.length).setValues(data);
  FY27_logChanges_(logRows);
}

/** The Salesloft file: one line per Ready client on the Roster Outreach tab. Returns the counts. */
function FY27_buildSalesloftFile_(ss) {
  const cfg = FY27_CFG, H = FY27_OUTREACH_HEADERS;
  const ro = ss.getSheetByName(cfg.SHEETS.ROSTER_OUTREACH);
  if (!ro || ro.getLastRow() < 2) throw new Error("The Roster Outreach tab is empty. Run Build / refresh forecast first.");
  const objs = ro.getRange(2, 1, ro.getLastRow() - 1, H.length).getValues().map(function (r) { const o = {}; H.forEach(function (h, i) { o[h] = r[i]; }); return o; });
  const file = FY27_salesloftRows_(objs);
  const sh = ss.getSheetByName(cfg.SHEETS.SALESLOFT_EXPORT) || ss.insertSheet(cfg.SHEETS.SALESLOFT_EXPORT);
  FY27_clearSheet_(sh, false);
  const grid = [FY27_SALESLOFT_HEADER].concat(file.length ? file : []);
  sh.getRange(1, 1, grid.length, FY27_SALESLOFT_HEADER.length).setValues(grid);
  sh.getRange(1, 1, 1, FY27_SALESLOFT_HEADER.length).setFontWeight("bold").setBackground("#E7EDF6");
  sh.getRange(1, FY27_SALESLOFT_HEADER.length - 3).setNote("Full ID, Line Keys and Marked sent are for the 'mark as sent' step. Leave them unmapped when you import into Salesloft.");
  sh.setFrozenRows(1);
  FY27_setWidths_(sh, [240, 110, 120, 160, 240, 130, 90, 90, 500, 130, 200, 160, 80]);
  const count = function (p) { return objs.filter(function (o) { return FY27_str_(o["Status"]).indexOf(p) === 0; }).length; };
  return { ready: file.length, held: count("Held"), noContact: count("No contact"), renewalFirst: count("Renewal"), waiting: count("Sent") };
}

/** Menu: build the Salesloft Export tab. File > Download > CSV, then import it into Salesloft. */
function FY27_rosterExport() {
  const ss = SpreadsheetApp.getActive();
  const r = FY27_buildSalesloftFile_(ss);
  ss.setActiveSheet(ss.getSheetByName(FY27_CFG.SHEETS.SALESLOFT_EXPORT));
  ss.toast(r.ready + " clients in the file. Left out: " + r.held + " held by CSMs, " + r.noContact + " with no contact, " + r.renewalFirst + " renewal first, " + r.waiting + " emailed recently. Download as CSV, import into Salesloft, then use 'mark the Salesloft file as sent'.", "FY27 Forecast", 20);
}

/** Mark the rows of the Salesloft Export tab as sent: Roster Stage on their lines, the Outreach Log, the Change Log, and the Roster Outreach tab's status. Returns the plan's counts. */
function FY27_rosterMarkSentCore_(ss, batch, via) {
  const cfg = FY27_CFG, W = FY27_SALESLOFT_HEADER.length;
  const ex = ss.getSheetByName(cfg.SHEETS.SALESLOFT_EXPORT);
  if (!ex || ex.getLastRow() < 2) throw new Error("There is no Salesloft file. Use 'make the Salesloft file' first.");
  const file = ex.getRange(2, 1, ex.getLastRow() - 1, W).getValues();
  const ov = FY27_ensureOverridesSheet_(), oh = FY27_OVERRIDE_HEADER;
  const lastOv = ov.getLastRow();
  const store = lastOv > 1 ? ov.getRange(2, 1, lastOv - 1, oh.length).getValues() : [];
  const ww = FY27_whoWhen_();
  const plan = FY27_rosterSentPlan_(file, oh, store, { who: ww.who, when: ww.when, whenDate: new Date(), stage: cfg.ROSTER_OUTREACH_STAGE, batch: batch || ww.when, via: via });
  if (lastOv > 1) ov.getRange(2, 1, lastOv - 1, oh.length).clearContent();
  if (plan.overrides.length) ov.getRange(2, 1, plan.overrides.length, oh.length).setValues(plan.overrides);
  if (plan.outreachLog.length) {
    const lg = FY27_ensureStoreSheet_(cfg.SHEETS.OUTREACH_LOG, FY27_OUTREACH_LOG_HEADER, [150, 220, 150, 240, 240, 400, 300, 150]);
    const next = Math.max(lg.getLastRow(), 1) + 1;
    lg.getRange(next, 1, plan.outreachLog.length, 1).setNumberFormat("@");
    lg.getRange(next, 1, plan.outreachLog.length, FY27_OUTREACH_LOG_HEADER.length).setValues(plan.outreachLog);
  }
  FY27_logChanges_(plan.changeLog);
  // show it on the file and on the Roster Outreach tab
  const marks = file.map(function (r) { return [FY27_str_(r[11]) !== "" ? r[11] : (FY27_str_(r[10]) !== "" ? "Marked sent " + ww.when : "")]; });
  ex.getRange(2, W, marks.length, 1).setValues(marks);
  const ro = ss.getSheetByName(cfg.SHEETS.ROSTER_OUTREACH);
  if (ro && ro.getLastRow() >= 2) {
    const H = FY27_OUTREACH_HEADERS, ids = ro.getRange(2, H.indexOf("Full ID") + 1, ro.getLastRow() - 1, 1).getValues();
    const sentIds = {}; plan.outreachLog.forEach(function (r) { sentIds[FY27_id15_(r[2])] = true; });
    const st = ids.map(function (r) { return sentIds[FY27_id15_(r[0])] ? ["Sent " + ww.when.slice(0, 10) + " - waiting"] : null; });
    st.forEach(function (v, i) { if (v) ro.getRange(2 + i, 1).setValue(v[0]); });
  }
  return plan;
}

/** Menu: confirm, then mark the Salesloft file as sent (use it after the file has been imported into Salesloft). */
function FY27_rosterMarkSent() {
  const ss = SpreadsheetApp.getActive(), ui = SpreadsheetApp.getUi();
  const ex = ss.getSheetByName(FY27_CFG.SHEETS.SALESLOFT_EXPORT);
  const todo = ex && ex.getLastRow() >= 2 ? ex.getRange(2, 1, ex.getLastRow() - 1, FY27_SALESLOFT_HEADER.length).getValues().filter(function (r) { return FY27_str_(r[11]) === "" && FY27_str_(r[10]) !== ""; }).length : 0;
  if (!todo) { ui.alert("Nothing to mark", "The Salesloft Export tab has no clients that are not already marked as sent.", ui.ButtonSet.OK); return; }
  const ans = ui.alert("Mark as sent?", todo + " clients on the Salesloft Export tab will be marked as emailed: their lines get Roster Stage '" + FY27_CFG.ROSTER_OUTREACH_STAGE + "' and a comment, and the batch is logged. Only do this after the file has been imported into Salesloft and the cadence started.", ui.ButtonSet.YES_NO);
  if (ans !== ui.Button.YES) return;
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) throw new Error("Another refresh or edit is running. Try again in 30 seconds.");
  try {
    const plan = FY27_rosterMarkSentCore_(ss);
    ss.toast(plan.clients + " clients (" + plan.lines + " lines) marked '" + FY27_CFG.ROSTER_OUTREACH_STAGE + "'. The CSM tab and totals show it after the next refresh.", "FY27 Forecast", 15);
  } finally { lock.releaseLock(); }
}


/* ---------------- roster email: send from the shared Nursing / Med Gmail inboxes ---------------- */

/** The Roster Email Templates tab (made with starter wording the first time). Returns the sheet. */
function FY27_ensureTemplateSheet_() {
  const ss = SpreadsheetApp.getActive(), cfg = FY27_CFG, H = FY27_ROSTER_TEMPLATE_HEADER;
  const isNew = !ss.getSheetByName(cfg.SHEETS.ROSTER_EMAIL_TEMPLATES);
  const sh = FY27_ensureStoreSheet_(cfg.SHEETS.ROSTER_EMAIL_TEMPLATES, H, [90, 230, 330, 620, 260, 220]);
  if (isNew || sh.getLastRow() < 2) {
    const d = FY27_rosterTemplateDefaults_();
    sh.getRange(2, 1, d.length, H.length).setValues(d);
  }
  const n = Math.max(sh.getLastRow() - 1, 2);
  sh.getRange(2, 2, n, 5).setBackground("#FFF2CC").setWrap(true).setVerticalAlignment("top");
  sh.getRange(1, 2).setNote("The shared inbox the email is sent from (you need delegated access to it, or have it as a 'Send mail as' address in your Gmail).");
  sh.getRange(1, 3).setNote("Subject and Body can use: {first_name} {account} {cohort_list} {first_start} {student_count} {csm} {mailbox} {roster_link}. A line holding {roster_link} is left out when the link cell is empty.");
  sh.getRange(1, 5).setNote("Where the client finds the roster template (a Highspot, Drive or web link).");
  sh.getRange(1, 6).setNote("Optional. Put your Salesforce 'Email to Salesforce' address here to log each email on the contact in Salesforce (ask your Salesforce admin for the address).");
  return sh;
}

function FY27_rosterEmailOpenTemplates() {
  const ss = SpreadsheetApp.getActive();
  ss.setActiveSheet(FY27_ensureTemplateSheet_());
  ss.toast("Edit the yellow cells, fill in the From address of each shared inbox, then use 'send a test to myself'.", "FY27 Forecast", 12);
}

/** Send one raw message through Gmail's API as the shared inbox. Tries the inbox itself (delegated access), then your own mailbox when the address is one of your 'Send mail as' addresses. Returns the route used. */
function FY27_gmailSend_(from, mime) {
  const raw = Utilities.base64EncodeWebSafe(Utilities.newBlob(mime).getBytes());
  const aliases = []; try { GmailApp.getAliases().forEach(function (a) { aliases.push(String(a).toLowerCase()); }); } catch (e) { /* no alias list */ }
  const routes = [{ user: from, label: "delegated access to " + from }];
  if (aliases.indexOf(from.toLowerCase()) >= 0) routes.push({ user: "me", label: "your 'Send mail as' address" });
  const errs = [];
  for (let i = 0; i < routes.length; i++) {
    const res = UrlFetchApp.fetch("https://gmail.googleapis.com/gmail/v1/users/" + encodeURIComponent(routes[i].user) + "/messages/send", {
      method: "post", contentType: "application/json", headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() }, payload: JSON.stringify({ raw: raw }), muteHttpExceptions: true });
    const code = res.getResponseCode();
    if (code >= 200 && code < 300) return routes[i].label;
    errs.push(routes[i].label + ": " + code + " " + String(res.getContentText()).replace(/\s+/g, " ").slice(0, 200));
  }
  throw new Error(errs.join(" | "));
}

function FY27_mimeFor_(email) {
  return FY27_mimeMessage_(email, { b64: function (str) { return Utilities.base64Encode(Utilities.newBlob(str).getBytes()); } });
}

function FY27_readTemplates_() {
  const sh = FY27_ensureTemplateSheet_();
  return FY27_readStoreValues_(sh, FY27_ROSTER_TEMPLATE_HEADER.length);
}

/** Menu: send each mailbox's email to yourself, merged with a real ready client when there is one (a sample otherwise), so you can see the wording and prove the sending route works. */
function FY27_rosterEmailTest() {
  const ss = SpreadsheetApp.getActive(), ui = SpreadsheetApp.getUi();
  const me = (Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail() || "").trim();
  if (!me) throw new Error("Could not read your email address from Google.");
  const templates = FY27_readTemplates_();
  const ro = ss.getSheetByName(FY27_CFG.SHEETS.ROSTER_OUTREACH), H = FY27_OUTREACH_HEADERS;
  const readyBy = {};
  if (ro && ro.getLastRow() >= 2) {
    ro.getRange(2, 1, ro.getLastRow() - 1, H.length).getValues().forEach(function (r) {
      const o = {}; H.forEach(function (h, i) { o[h] = r[i]; });
      FY27_salesloftRows_([o]).forEach(function (f) { if (!readyBy[f[12]]) readyBy[f[12]] = f; });
    });
  }
  const report = [];
  templates.forEach(function (t) {
    const box = FY27_str_(t[0]);
    const sample = readyBy[box] ? readyBy[box].slice() : [me, "Pat", "Sample", "", "Sample College", "CSM Name", "2027-02", 24, box + " 101: COHORT-1 (24 students, starts 2027-02)", "", "", "", box];
    sample[0] = me; sample[11] = "";
    const built = FY27_rosterEmails_([sample], [t]);
    if (built.problems.length) { report.push(box + ": not sent. " + built.problems[0].problem); return; }
    const e = built.emails[0]; e.subject = "[TEST] " + e.subject; e.bcc = "";
    try { report.push(box + ": test sent from " + e.from + " to " + me + " (via " + FY27_gmailSend_(e.from, FY27_mimeFor_(e)) + ")."); }
    catch (err) { report.push(box + ": could NOT send as " + e.from + ". " + err.message); }
  });
  ui.alert("Roster email test", (report.join("\n\n") || "No template rows found.") + "\n\nIf a mailbox could not send: check the From address, that you have delegated access to it, or add it as a 'Send mail as' address in your Gmail settings (Accounts and Import), then try again. If Google blocks the script itself, ask Kaplan IT to allow it.", ui.ButtonSet.OK);
}

/** Menu: send the roster request to the Ready clients from their shared inbox, then mark them sent (Roster Stage, Outreach Log, Change Log). */
function FY27_rosterEmailSend() {
  const ss = SpreadsheetApp.getActive(), ui = SpreadsheetApp.getUi(), cfg = FY27_CFG;
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) throw new Error("Another refresh or edit is running. Try again in 30 seconds.");
  const started = new Date().getTime();
  try {
    const counts = FY27_buildSalesloftFile_(ss);
    const ex = ss.getSheetByName(cfg.SHEETS.SALESLOFT_EXPORT), W = FY27_SALESLOFT_HEADER.length;
    const file = counts.ready ? ex.getRange(2, 1, counts.ready, W).getValues() : [];
    const built = FY27_rosterEmails_(file, FY27_readTemplates_());
    const tz = FY27_tz_(ss), today = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
    const logSh = ss.getSheetByName(cfg.SHEETS.OUTREACH_LOG);
    const sentToday = logSh ? FY27_readStoreValues_(logSh, FY27_OUTREACH_LOG_HEADER.length).filter(function (r) { return FY27_str_(r[0]).slice(0, 10) === today; }).length : 0;
    const room = Math.max(cfg.ROSTER_EMAIL_DAILY_CAP - sentToday, 0);
    const probs = built.problems.map(function (p) { return "- " + p.account + ": " + p.problem; });
    if (!built.emails.length) { ui.alert("Nothing to send", "No ready clients with a complete template." + (probs.length ? "\n\n" + probs.slice(0, 8).join("\n") : "") + "\n\nReady clients: " + counts.ready + ". Held by CSMs: " + counts.held + ". No contact: " + counts.noContact + ".", ui.ButtonSet.OK); return; }
    const ask = ui.prompt("How many to send now?", built.emails.length + " clients are ready to email (" + counts.held + " held by CSMs, " + counts.noContact + " with no contact, " + counts.waiting + " emailed recently" + (probs.length ? ", " + probs.length + " with a problem" : "") +
      "). The daily limit is " + cfg.ROSTER_EMAIL_DAILY_CAP + " and " + sentToday + " went out today. For a first run, type 5 to pilot. Leave blank for all " + Math.min(built.emails.length, room) + ".", ui.ButtonSet.OK_CANCEL);
    if (ask.getSelectedButton() !== ui.Button.OK) return;
    const typed = parseInt(String(ask.getResponseText()).trim(), 10);
    const limit = Math.min(isNaN(typed) || typed < 1 ? built.emails.length : typed, built.emails.length, room);
    if (limit < 1) { ui.alert("Daily limit reached", "The daily limit of " + cfg.ROSTER_EMAIL_DAILY_CAP + " has been used.", ui.ButtonSet.OK); return; }
    const todo = built.emails.slice(0, limit);
    const froms = Object.keys(todo.reduce(function (m, e) { m[e.from] = true; return m; }, {})).join(", ");
    if (ui.alert("Send " + limit + " emails?", limit + " roster requests will be emailed from " + froms + ". Each client's lines then get Roster Stage '" + cfg.ROSTER_OUTREACH_STAGE + "'. This cannot be undone.", ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
    const sentIdx = {}, failed = [];
    let consecutive = 0;
    for (let i = 0; i < todo.length; i++) {
      if (new Date().getTime() - started > 300000) { failed.push("Stopped at 5 minutes (the Apps Script limit); run it again for the rest."); break; }
      try { FY27_gmailSend_(todo[i].from, FY27_mimeFor_(todo[i])); sentIdx[todo[i].fileIndex] = true; consecutive = 0; }
      catch (err) { failed.push(FY27_str_(file[todo[i].fileIndex][4]) + ": " + err.message); if (++consecutive >= 3) { failed.push("Stopped after 3 failures in a row."); break; } }
      if (i % 10 === 9) ss.toast((i + 1) + " of " + todo.length + " sent...", "FY27 Forecast", 5);
    }
    // anything not sent is marked so the "mark as sent" step leaves it alone
    const marks = file.map(function (r, i) { return [sentIdx[i] ? "" : "Not sent"]; });
    ex.getRange(2, 12, marks.length, 1).setValues(marks);
    const nSent = Object.keys(sentIdx).length;
    if (nSent) FY27_rosterMarkSentCore_(ss, "Gmail " + Utilities.formatDate(new Date(), tz, "yyyy-MM-dd HH:mm"), "Gmail");
    ui.alert("Roster email", nSent + " sent and marked '" + cfg.ROSTER_OUTREACH_STAGE + "'." + (built.emails.length - nSent ? " " + (built.emails.length - nSent) + " ready clients were not sent this time." : "") +
      (failed.length ? "\n\nProblems:\n" + failed.slice(0, 6).join("\n") : "") + (probs.length ? "\n\nLeft out (fix, then run again):\n" + probs.slice(0, 6).join("\n") : "") +
      "\n\nThe CSM tab shows the new stage after the next refresh. Replies arrive in the shared inbox.", ui.ButtonSet.OK);
  } finally { lock.releaseLock(); }
}

/* ---------------- baseline refresh from the booking crosstab ---------------- */

/** Menu: plan the refresh of 'Tableau Bookings Data' from the crosstab, show it on the 'Baseline Refresh' tab, and apply it only after a Yes. Nothing is deleted. */
function FY27_refreshBaseline() {
  const ss = SpreadsheetApp.getActive(), cfg = FY27_CFG, ui = SpreadsheetApp.getUi();
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) throw new Error("Another refresh is running. Try again in 30 seconds.");
  try {
    const tabSheet = FY27_mustFind_(ss, cfg.SHEETS.TABLEAU, null, "Tableau");
    const rawSheet = ss.getSheets().filter(function (s) { return s.getName().indexOf(cfg.SHEETS.RAW_HISTORY_PREFIX) === 0; })[0];
    if (!rawSheet) throw new Error("No tab starting with '" + cfg.SHEETS.RAW_HISTORY_PREFIX + "' (the booking crosstab) was found.");
    const history = FY27_gridToRows_(rawSheet.getDataRange().getValues()).rows;
    const tab = FY27_gridToRows_(tabSheet.getDataRange().getValues());
    const merges = FY27_gridToRows_(FY27_ensureMergeSheet_().getDataRange().getValues()).rows;
    const plan = FY27_planBaselineRefresh_(history, tab.rows, cfg, merges);
    FY27_writeBaselineRefresh_(ss, plan);
    const msg = plan.updates.length + " existing rows change, " + plan.inserts.length + " new rows are added, baseline $" + Math.round(plan.totals.old).toLocaleString() + " -> $" + Math.round(plan.totals.next).toLocaleString() +
      ". Nothing is deleted; " + plan.notInCrosstab.length + " rows the crosstab does not support are left as they are. The details are on the '" + cfg.SHEETS.BASELINE_REFRESH + "' tab.\n\nApply it to '" + cfg.SHEETS.TABLEAU + "' now? (Duplicate the tab first if you want a copy.)";
    if (!plan.updates.length && !plan.inserts.length) { ui.alert("Baseline refresh", "The baseline already matches the crosstab. Nothing to change.", ui.ButtonSet.OK); return; }
    if (ui.alert("Baseline refresh", msg, ui.ButtonSet.YES_NO) !== ui.Button.YES) { ss.toast("Not applied. The preview stays on the '" + cfg.SHEETS.BASELINE_REFRESH + "' tab.", "FY27 Forecast", 8); return; }
    const done = FY27_applyBaselinePlan_(tabSheet, tab.headers, tabSheet.getDataRange().getLastRow(), plan);
    ss.toast("Baseline updated: " + done.updated + " rows changed, " + done.inserted + " added. Now run Build / refresh forecast.", "FY27 Forecast", 12);
  } finally {
    lock.releaseLock();
  }
}

/** The 'Baseline Refresh' tab: totals by month before / after, then every change. */
function FY27_writeBaselineRefresh_(ss, plan) {
  const cfg = FY27_CFG;
  const sh = ss.getSheetByName(cfg.SHEETS.BASELINE_REFRESH) || ss.insertSheet(cfg.SHEETS.BASELINE_REFRESH);
  sh.clear();
  const rows = [], fmt = [], boldRows = [];
  const add = function (r) { while (r.length < 8) r.push(""); rows.push(r); return rows.length; };
  add(["Baseline refresh preview (" + plan.year + " bookings from the crosstab). Nothing is changed until you answer Yes. Only months from " + (plan.from || "the latest month on the tab") + " onward are refreshed; earlier months are left as they are" + (plan.olderDiff ? " (" + plan.olderDiff + " earlier rows differ from the crosstab)" : "") + "."]);
  add(["Rows changed", plan.updates.length, "Rows added", plan.inserts.length, "Rows left as they are (not in crosstab)", plan.notInCrosstab.length, "Existing rows now zero / negative in crosstab", plan.nowZero.length]);
  add([]);
  add(["Baseline month", "Now on the tab $", "After refresh $", "Change $"]);
  const months = Object.keys(plan.months).sort();
  months.forEach(function (m) { const x = plan.months[m]; const r = add([FY27_monthToDate_(m), FY27_round2_(x.old), FY27_round2_(x.next), FY27_round2_(x.next - x.old)]); fmt.push([r, 1, "mmm-yy"], [r, 2, "$#,##0"], [r, 3, "$#,##0"], [r, 4, "$#,##0;[Red]-$#,##0"]); });
  let r0 = add(["Total", FY27_round2_(plan.totals.old), FY27_round2_(plan.totals.next), FY27_round2_(plan.totals.next - plan.totals.old)]);
  fmt.push([r0, 2, "$#,##0"], [r0, 3, "$#,##0"], [r0, 4, "$#,##0;[Red]-$#,##0"]);
  add([]);
  if (plan.recon) {
    const rc = plan.recon, line = function (label, v, bold) { const r = add([label, "", FY27_round2_(v)]); fmt.push([r, 3, "$#,##0;[Red]-$#,##0"]); if (bold) boldRows.push(r); };
    const hr = add(["Reconciliation: crosstab " + plan.year + " net total to the baseline on the tab"]); boldRows.push(hr);
    line("Crosstab net total (every row, as in the export)", rc.crosstabTotal, true);
    line("   of which credits / reversals (net-negative lines): included in the baseline as negative rows", rc.negativeLines);
    line("- Rows this step adds (new months, plus older negative lines of accounts on the tab)", -rc.inserts);
    line("- Lines left off on purpose (test accounts, remapped billing IDs, skipped accounts)", -rc.leftOff);
    line("+ Rows on the tab that are not in the crosstab (remapped billing IDs, manual)", rc.tabOnly);
    line("+ Rows on the tab that net to zero in the crosstab now", rc.tabNowZero);
    line("+ Tab amount minus crosstab amount on matching rows (rows changed since the tab was pasted)", rc.amountDiffs);
    line("= Baseline on the tab now (this is what the dashboard baseline shows)", rc.tabTotal, true);
    line("Baseline after this step", plan.totals.next, true);
    add([]);
  }
  const section = function (title, header, list, map, money) {
    if (!list.length) return;
    add([title + " (" + list.length + (list.length > 300 ? ", first 300 shown" : "") + ")"]); const h = add(header);
    list.slice(0, 300).forEach(function (x) { const r = add(map(x)); money.forEach(function (c) { fmt.push([r, c, "$#,##0.00;[Red]-$#,##0.00"]); }); });
    add([]);
  };
  section("Existing rows that change", ["Tab row", "Account", "Product group", "Product", "Baseline month", "Amount now", "Amount after", "Booking type (now > after)"],
    plan.updates.slice().sort(function (a, b) { return Math.abs(b.newAmount - b.oldAmount) - Math.abs(a.newAmount - a.oldAmount); }),
    function (u) { return [u.row, u.account, u.group, u.product, u.month, u.oldAmount, u.newAmount, u.oldType + " > " + u.newType]; }, [6, 7]);
  section("New rows added at the bottom (negative amounts are credits / reversals, kept in the baseline and not forecast)", ["", "Account", "Product group", "Product", "Baseline month", "Amount", "Forecast month", "Booking type / sales rep"],
    plan.inserts, function (i) { return ["", i.label, i.group, i.product, i.baseMonth, i.amount, i.forecastMonth, i.priorType + " / " + i.salesRep]; }, [6]);
  section("Accounts skipped: every earlier month of theirs is missing from the tab, so they were left out on purpose (test or remapped accounts). Their rows in the refreshed months are NOT added", ["", "Account", "", "", "", "Amount in crosstab", "Lines"],
    Object.keys(plan.skipped || {}).map(function (k) { return plan.skipped[k]; }), function (x) { return ["", x.label, "", "", "", FY27_round2_(x.amount), x.lines]; }, [6]);
  section("Added rows whose account name looks like a test account (check them; if they are test accounts, leave them off by tagging them after the refresh or adding them to the tab's exclusions)", ["", "Account", "Product group", "Product", "Baseline month", "Amount"],
    plan.testLike || [], function (i) { return ["", i.label, i.group, i.product, i.baseMonth, i.amount]; }, [6]);
  section("Rows on the tab the crosstab does not support (left as they are)", ["Tab row", "Key (billing | group | product | month)", "", "", "", "Amount on tab"],
    plan.notInCrosstab, function (x) { return [x.row, x.key, "", "", "", x.amount]; }, [6]);
  section("Rows on the tab that are now zero or negative in the crosstab (left as they are)", ["Tab row", "Key (billing | group | product | month)", "", "", "", "Amount on tab", "Crosstab amount"],
    plan.nowZero, function (x) { return [x.row, x.key, "", "", "", x.oldAmount, x.newAmount]; }, [6, 7]);
  sh.getRange(1, 1, rows.length, 8).setValues(rows);
  FY27_applyFormats_(sh, fmt);
  FY27_styleRows_(sh, boldRows, 3, null);
  sh.getRange(1, 1).setFontWeight("bold").setFontSize(12);
  sh.getRange(4, 1, 1, 4).setFontWeight("bold").setBackground("#E7EDF6");
  sh.setColumnWidth(1, 90); sh.setColumnWidth(2, 260); sh.setColumnWidth(3, 130); sh.setColumnWidth(4, 220);
  return sh;
}

/** Writes the plan into the Tableau tab: amount / booking type of changed rows, new rows appended. Returns counts. Never deletes. */
function FY27_applyBaselinePlan_(sh, headers, lastRow, plan) {
  const col = function (name) { return headers.indexOf(name) + 1; };
  const amountC = col("Baseline Amount - Tableau"), typeC = col("Prior Booking Type");
  if (amountC < 1) throw new Error("The Tableau tab has no 'Baseline Amount - Tableau' column.");
  plan.updates.forEach(function (u) {
    sh.getRange(u.row, amountC).setValue(u.newAmount);
    if (typeC > 0 && u.newType && u.newType !== u.oldType) sh.getRange(u.row, typeC).setValue(u.newType);
  });
  let inserted = 0;
  if (plan.inserts.length) {
    const start = lastRow + 1, w = headers.length;
    if (sh.getMaxRows && start + plan.inserts.length - 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), start + plan.inserts.length - 1 - sh.getMaxRows());
    const out = plan.inserts.map(function (i) {
      const row = new Array(w).fill("");
      const set = function (name, v) { const c = col(name); if (c > 0) row[c - 1] = v; };
      set("Account Name with Billing ID", i.label); set("Sales Rep", i.salesRep); set("Customer Type", i.customerType); set("Product Group", i.group); set("Product Name", i.product);
      set("Forecast Source", "System Forecast"); set("Prior Booking Type", i.priorType); set("Next Booking Type", "Renewal");
      set("Baseline Booking Month - Tableau", FY27_monthToDate_(i.baseMonth)); set("Forecast Month - Tableau", FY27_monthToDate_(i.forecastMonth)); set("Baseline Amount - Tableau", i.amount);
      return row;
    });
    sh.getRange(start, 1, out.length, w).setValues(out);
    ["Baseline Booking Month - Tableau", "Forecast Month - Tableau"].forEach(function (n) { if (col(n) > 0) sh.getRange(start, col(n), out.length, 1).setNumberFormat("m/d/yyyy"); });
    inserted = out.length;
  }
  return { updated: plan.updates.length, inserted: inserted };
}

/* ---------------- OTC Review / OTC Tags tabs ---------------- */

const FY27_OTC_TAG_HEADER = ["OTC Key", "Account", "Cohort", "Start Month", "Total $", "Tag", "Comment", "Updated By", "Updated At", "Status"];
const FY27_OTC_COLUMNS = ["Account", "Product Group", "Product", "Cohort", "Cohort Code", "Start Month", "OTC Status", "Est. Students", "Price Per Student", "Total $", "OTC Tag", "Comment", "Saved?",
  "How it is used", "Flag", "Full ID", "Order ID", "OTC Key"];

/** The store behind the OTC Review tab: one row per tagged OTC row. Survives refreshes (and re-pastes of the OTC export). */
function FY27_ensureOtcTagsSheet_() {
  const ss = SpreadsheetApp.getActive();
  const header = FY27_OTC_TAG_HEADER;
  let sh = ss.getSheetByName(FY27_CFG.SHEETS.OTC_TAGS);
  if (!sh) sh = ss.insertSheet(FY27_CFG.SHEETS.OTC_TAGS);
  const cur = sh.getRange(1, 1, 1, header.length).getValues()[0];
  if (!header.every(function (h, i) { return cur[i] === h; })) sh.getRange(1, 1, 1, header.length).setValues([header]);
  sh.getRange(1, 1, 1, header.length).setFontWeight("bold").setBackground("#E7EDF6");
  sh.setFrozenRows(1);
  return sh;
}

function FY27_writeOtcTagStatus_(sh, status) {
  const last = sh.getLastRow();
  if (last < 2) return;
  const keys = sh.getRange(2, 1, last - 1, 1).getValues();
  const out = keys.map(function (r) {
    const k = FY27_str_(r[0]);
    return [!k ? "" : status && status[k] === "Applied" ? "Applied" : "NOT FOUND - the OTC row changed or is no longer in the export; re-tag it on the OTC Review tab"];
  });
  sh.getRange(2, 10, out.length, 1).setValues(out);
}

/**
 * Every OTC cohort that starts in the forecast year, with an OTC Tag dropdown. Tagging a row "exclude" removes it from the forecast, the matching and the booking history at the next refresh;
 * the row stays here with its tag and a comment, so what was wrong with it is kept (OTC is being replaced by another billing system).
 */
function FY27_writeOtcReview_(ss, result) {
  const cfg = FY27_CFG;
  const sh = ss.getSheetByName(cfg.SHEETS.OTC_REVIEW) || ss.insertSheet(cfg.SHEETS.OTC_REVIEW);
  const existingFilter = sh.getFilter();
  if (existingFilter) existingFilter.remove();
  FY27_clearSheet_(sh, true);
  const headers = FY27_OTC_COLUMNS;
  const colOf = function (h) { return headers.indexOf(h) + 1; };
  const data = (result.otcRows || []).slice().sort(function (a, b) {
    return (a.account < b.account ? -1 : a.account > b.account ? 1 : 0) || (a.month < b.month ? -1 : a.month > b.month ? 1 : 0);
  });
  const out = [headers];
  data.forEach(function (o) {
    out.push([o.account, o.group, o.productName, o.cohortName, o.cohortCode, FY27_monthToDate_(o.month), o.status, o.students, o.price, o.total, o.tag, o.comment, "", o.usage, o.notInTableau, o.fullId, o.orderId, o.key]);
  });
  FY27_mark_("OTC Review: clear + build");
  sh.getRange(1, 1, out.length, headers.length).setValues(out);
  FY27_mark_("OTC Review: write values");
  sh.setFrozenRows(1); sh.setFrozenColumns(1);
  const n = Math.max(data.length, 1);
  sh.getRange(1, 1, 1, headers.length).setFontWeight("bold").setBackground("#E7EDF6").setWrap(true);
  FY27_markInputColumns_(sh, [colOf("OTC Tag"), colOf("Comment")], n);
  FY27_formatColumns_(sh, 2, n, [[colOf("Start Month"), "mmm-yy"], [colOf("Price Per Student"), "$#,##0"], [colOf("Total $"), "$#,##0"]]);
  const widths = { "Account": 240, "Product Group": 110, "Product": 190, "Cohort": 190, "Cohort Code": 110, "Start Month": 75, "OTC Status": 90, "Est. Students": 70, "Price Per Student": 80, "Total $": 85,
    "OTC Tag": 230, "Comment": 220, "Saved?": 110, "How it is used": 340, "Flag": 110, "Full ID": 140, "Order ID": 100, "OTC Key": 60 };
  FY27_setWidths_(sh, headers.map(function (h) { return widths[h] || 100; }));
  sh.getRange(2, colOf("OTC Tag"), n, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList((cfg.OTC_TAGS || []).map(function (t) { return t.name; }), true).setAllowInvalid(false).build());
  const useCol = String.fromCharCode(64 + colOf("How it is used"));
  sh.setConditionalFormatRules([SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied("=LEFT($" + useCol + "2,8)=\"Excluded\"")
    .setFontColor("#999999").setBackground("#EEEEEE").setRanges([sh.getRange(2, 1, n, headers.length)]).build()]);
  sh.getRange(1, 1, out.length, headers.length).createFilter();
  FY27_mark_("OTC Review: formats, rules, filter");
  FY27_protectCalc_(sh, [FY27_a1_(2, colOf("OTC Tag")) + ":" + FY27_a1_(n + 1, colOf("OTC Tag")), FY27_a1_(2, colOf("Comment")) + ":" + FY27_a1_(n + 1, colOf("Comment"))]);
  sh.hideColumns(colOf("OTC Key"));
  sh.getRange(1, colOf("OTC Tag")).setNote("YELLOW = you can type here. An 'exclude' tag removes the row from the forecast, the matching and the booking history at the next refresh. The row stays on this tab with its tag and comment. 'Checked - correct' is a note only. Clear the cell to undo.");
  sh.getRange(1, colOf("How it is used")).setNote("What the forecast did with this row: matched to a baseline line, its own line (and what category), left out (and why), or excluded by tag.");
  return sh;
}

/** OTC Review edits (OTC Tag / Comment) are written to the OTC Tags store straight away. */
function FY27_onEditOtc_(e, sh) {
  const lastCol = sh.getLastColumn();
  const hdr = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  const tagC = hdr.indexOf("OTC Tag") + 1, comC = hdr.indexOf("Comment") + 1;
  const c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
  if (!((tagC >= c1 && tagC <= c2) || (comC >= c1 && comC <= c2))) return;
  const r1 = Math.max(2, e.range.getRow()), r2 = e.range.getLastRow();
  if (r2 < r1) return;
  const vals = sh.getRange(r1, 1, r2 - r1 + 1, lastCol).getValues();
  const store = FY27_ensureOtcTagsSheet_();
  const th = FY27_OTC_TAG_HEADER;
  const lastS = store.getLastRow();
  let data = lastS > 1 ? store.getRange(2, 1, lastS - 1, th.length).getValues() : [];
  let who = ""; try { who = Session.getActiveUser().getEmail(); } catch (x) { who = ""; }
  const now = new Date();
  const stamp = Utilities.formatDate(now, Session.getScriptTimeZone(), "MMM d h:mm a");
  const g = function (row, name) { return row[hdr.indexOf(name)]; };
  vals.forEach(function (row, i) {
    const key = FY27_str_(g(row, "OTC Key"));
    if (!key) return;
    const rec = { "OTC Key": key, "Account": g(row, "Account"), "Cohort": g(row, "Cohort"), "Start Month": g(row, "Start Month"), "Total $": g(row, "Total $"),
      "Tag": g(row, "OTC Tag"), "Comment": g(row, "Comment"), "Updated By": who, "Updated At": now, "Status": "Saved - applies at the next refresh" };
    rec.empty = FY27_str_(rec["Tag"]) === "" && FY27_str_(rec["Comment"]) === "";
    const prevO = FY27_storedRec_(th, data, "OTC Key", key);
    const res = FY27_upsertOverride_(th, data, rec, "OTC Key");
    data = res.values;
    FY27_logReviewEdit_("OTC Review", prevO, rec, key);
    sh.getRange(r1 + i, hdr.indexOf("Saved?") + 1).setValue(res.action === "removed" ? "Cleared " + stamp : "Saved " + stamp + " (applies at next refresh)");
  });
  if (lastS > 1) store.getRange(2, 1, lastS - 1, th.length).clearContent();
  if (data.length) store.getRange(2, 1, data.length, th.length).setValues(data);
}

/* ---------------- Baseline Review / Baseline Tags tabs ---------------- */

const FY27_BASELINE_TAG_HEADER = ["Baseline Key", "Account", "Product", "Baseline Month", "Baseline $", "Tag", "Comment", "Updated By", "Updated At", "Status"];

/** The store behind the Baseline Review tab: one row per tagged baseline row. Survives refreshes; the Baseline Review tab itself is rebuilt each time. */
function FY27_ensureBaselineTagsSheet_() {
  const ss = SpreadsheetApp.getActive();
  const header = FY27_BASELINE_TAG_HEADER;
  let sh = ss.getSheetByName(FY27_CFG.SHEETS.BASELINE_TAGS);
  if (!sh) sh = ss.insertSheet(FY27_CFG.SHEETS.BASELINE_TAGS);
  const cur = sh.getRange(1, 1, 1, header.length).getValues()[0];
  if (!header.every(function (h, i) { return cur[i] === h; })) sh.getRange(1, 1, 1, header.length).setValues([header]);
  sh.getRange(1, 1, 1, header.length).setFontWeight("bold").setBackground("#E7EDF6");
  sh.setFrozenRows(1);
  return sh;
}

function FY27_writeBaselineTagStatus_(sh, status) {
  const last = sh.getLastRow();
  if (last < 2) return;
  const keys = sh.getRange(2, 1, last - 1, 1).getValues();
  const out = keys.map(function (r) {
    const k = FY27_str_(r[0]);
    return [!k ? "" : status && status[k] === "Applied" ? "Applied" : "NOT FOUND - the Tableau row changed; re-tag it on the Baseline Review tab"];
  });
  sh.getRange(2, 10, out.length, 1).setValues(out);
}

/** One row per baseline row (Tableau + Adjustments), with a Baseline Tag dropdown and a Comment the reviewer can type in. */
function FY27_writeBaselineReview_(ss, result) {
  const cfg = FY27_CFG;
  const sh = ss.getSheetByName(cfg.SHEETS.BASELINE_REVIEW) || ss.insertSheet(cfg.SHEETS.BASELINE_REVIEW);
  const existingFilter = sh.getFilter();
  if (existingFilter) existingFilter.remove();
  FY27_clearSheet_(sh, true);
  const headers = FY27_BASELINE_COLUMNS;
  const rows = FY27_baselineReviewRows_(result.baselineRows || []);
  const colOf = function (h) { return headers.indexOf(h) + 1; };
  const out = [headers];
  rows.forEach(function (r) {
    const x = r.slice();
    const c = colOf("Baseline Month"); x[c - 1] = x[c - 1] ? FY27_monthToDate_(FY27_monthKey_(x[c - 1])) : "";
    out.push(x);
  });
  FY27_mark_("Baseline Review: clear + build");
  sh.getRange(1, 1, out.length, headers.length).setValues(out);
  FY27_mark_("Baseline Review: write values");
  sh.setFrozenRows(1); sh.setFrozenColumns(2);
  const n = Math.max(rows.length, 1);
  sh.getRange(1, 1, 1, headers.length).setFontWeight("bold").setBackground("#E7EDF6").setWrap(true);
  FY27_markInputColumns_(sh, [colOf("Baseline Tag"), colOf("Comment")], n);
  FY27_formatColumns_(sh, 2, n, [[colOf("Baseline Month"), "mmm-yy"], [colOf("Baseline $"), "$#,##0"]]);
  const widths = { "CSM": 110, "Account Name": 230, "Product Group": 110, "Product Name": 190, "Baseline Month": 75, "Baseline $": 85, "Baseline Tag": 250, "Comment": 220, "Saved?": 110,
    "State": 170, "Looks like": 330, "Rating": 60, "Billing ID": 140, "Full ID": 140, "Booking ID": 120, "Source Tab": 80, "Baseline Key": 60 };
  FY27_setWidths_(sh, headers.map(function (h) { return widths[h] || 100; }));
  sh.getRange(2, colOf("Baseline Tag"), n, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList((cfg.BASELINE_TAGS || []).map(function (t) { return t.name; }), true).setAllowInvalid(false).build());
  // removed rows are greyed out but stay on the list so the tag can be undone
  const stateCol = String.fromCharCode(64 + colOf("State"));
  const lookCol = String.fromCharCode(64 + colOf("Looks like"));
  sh.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied("=LEFT($" + stateCol + "2,7)=\"Removed\"")
      .setFontColor("#999999").setBackground("#EEEEEE").setRanges([sh.getRange(2, 1, n, headers.length)]).build(),
    // a suggestion other than a plain adjustment (duplicate / unusually large / far above the OTC estimate) is highlighted
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied("=AND($" + lookCol + "2<>\"\",$" + lookCol + "2<>\"Adjustment\",$" + lookCol + "2<>\"Negative adjustment\")")
      .setBackground("#FCE5CD").setBold(true).setRanges([sh.getRange(2, colOf("Looks like"), n, 1)]).build()]);
  sh.getRange(1, 1, out.length, headers.length).createFilter();
  FY27_mark_("Baseline Review: formats, rules, filter");
  FY27_protectCalc_(sh, [FY27_a1_(2, colOf("Baseline Tag")) + ":" + FY27_a1_(n + 1, colOf("Baseline Tag")), FY27_a1_(2, colOf("Comment")) + ":" + FY27_a1_(n + 1, colOf("Comment"))]);
  sh.hideColumns(colOf("Baseline Key"));
  sh.getRange(1, colOf("Baseline Tag")).setNote("YELLOW = you can type here. Data error / Duplicate: the row is removed from the baseline (and from retention). One-time fee: stays in the baseline but is never forecast. Checked: a note only. Saved as you type; applied at the next refresh.");
  sh.getRange(1, colOf("Looks like")).setNote("Why this row might be a data error: a possible duplicate, an unusually large booking for the account / product, or far above the OTC estimate. Orange = worth a look; filter this column to review them first.");
  sh.getRange(1, colOf("Baseline $")).setNote("What the client booked in " + (cfg.FORECAST_YEAR - 1) + " (Tableau) or the adjustment amount (Adjustments tab). Negative = adjustment.");
  return sh;
}

/* ---------------- Dashboard ---------------- */

const FY27_BD_HEADER = ["Month", "Quarter", "Step", "Amount", "Product Group", "CSM", "Account", "Full ID", "Credit Type", "Forecast Category", "Rating", "Not Expected Reason", "Tied to baseline", "Line Key", "Source", "Account fully lost", "Product", "Main product"];
const FY27_NEGATIVE_STEPS = ["Lost logos", "Booked early (prior year)", "Not expected this term", "Not on active iHP list", "Moved out (timing)", "Risk weighting"];
const FY27_MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Flat data behind the dashboard: one row per bridge amount, plus actual bookings by month and product group. Rewritten on every refresh. */
function FY27_writeBridgeData_(ss, result, rawHistory) {
  const cfg = FY27_CFG;
  const sh = ss.getSheetByName(cfg.SHEETS.BRIDGE_DATA) || ss.insertSheet(cfg.SHEETS.BRIDGE_DATA);
  sh.clear();
  const out = [FY27_BD_HEADER];
  (result.bridge || []).forEach(function (x) {
    out.push([FY27_monthToDate_(x.month), x.quarter, x.step, x.amount, x.group, x.csm, x.account, x.fullId, x.credit, x.category, x.rating, x.reason, x.tied, x.key, x.source, x.acctLost || "No", x.product || "", x.main || ""]);
  });
  FY27_mark_("Bridge Data: clear + build");
  sh.getRange(1, 1, out.length, FY27_BD_HEADER.length).setValues(out);
  FY27_mark_("Bridge Data: write values");
  sh.getRange(1, 1, 1, FY27_BD_HEADER.length).setFontWeight("bold").setBackground("#E7EDF6");
  // beside the data (columns S:T): the logos that consolidated into each main account, from the Account Merges tab. The dashboard's Retained logos tile reads it.
  const cons = (result.stats && result.stats.logoConsolidations) || [];
  const consGrid = [["Main account", "Logos consolidated into it"]].concat(cons.map(function (c) { return [c.account, c.count]; }));
  sh.getRange(1, 19, consGrid.length, 2).setValues(consGrid);
  sh.getRange(1, 19, 1, 2).setFontWeight("bold").setBackground("#E7EDF6");
  // who is on each product (columns V:AB): one row per month, account and individual product that had a baseline or a forecast. The product tables count distinct accounts from it.
  const cli = (result.productClients || []).map(function (c) { return [FY27_monthToDate_(c.month), c.kind, c.account, c.main, c.group, c.csm, c.product || "(no product)"]; });
  const cliGrid = [["Month", "Kind", "Account", "Main product", "Group", "CSM", "Product"]].concat(cli);
  sh.getRange(1, 22, cliGrid.length, 7).setValues(cliGrid);
  sh.getRange(1, 22, 1, 7).setFontWeight("bold").setBackground("#E7EDF6");
  sh.getRange(2, 22, Math.max(cli.length, 1), 1).setNumberFormat("mmm-yy");
  sh.setFrozenRows(1);
  sh.getRange(2, 1, Math.max(out.length - 1, 1), 1).setNumberFormat("mmm-yy");
  sh.getRange(2, 4, Math.max(out.length - 1, 1), 1).setNumberFormat("$#,##0");
  const hs = ss.getSheetByName(cfg.SHEETS.DASH_HISTORY) || ss.insertSheet(cfg.SHEETS.DASH_HISTORY);
  hs.clear();
  const hist = [["Month", "Product Group", "Actual bookings $"]];
  FY27_historyByMonth_(rawHistory).forEach(function (h) { hist.push([FY27_monthToDate_(h.month), h.group, h.amount]); });
  hs.getRange(1, 1, hist.length, 3).setValues(hist);
  hs.getRange(1, 1, 1, 3).setFontWeight("bold").setBackground("#E7EDF6");
  hs.setFrozenRows(1);
  hs.getRange(2, 1, Math.max(hist.length - 1, 1), 1).setNumberFormat("mmm-yy");
  hs.getRange(2, 3, Math.max(hist.length - 1, 1), 1).setNumberFormat("$#,##0");
  return { rows: out.length - 1, history: hist.length - 1 };
}

/** Read-only list of every Pending Contract line (contract ended, or no contract in OTC yet): the data behind the Dashboard's pending block. */
function FY27_writePendingContracts_(ss, lines) {
  const cfg = FY27_CFG;
  const sh = ss.getSheetByName(cfg.SHEETS.PENDING_CONTRACTS) || ss.insertSheet(cfg.SHEETS.PENDING_CONTRACTS);
  const existingFilter = sh.getFilter();
  if (existingFilter) existingFilter.remove();
  FY27_clearSheet_(sh, true);
  const a = FY27_pendingRows_(lines);
  if (!a.rows.length) { sh.getRange(1, 1).setValue("No Pending Contract lines in this refresh."); return sh; }
  const colOf = function (h) { return a.header.indexOf(h) + 1; };
  const monthCols = [colOf("Forecast Month"), colOf("Contract End"), colOf("Baseline Month"), colOf("Contract Start")];
  const out = [a.header];
  a.rows.forEach(function (r) { const x = r.slice(); monthCols.forEach(function (c) { x[c - 1] = x[c - 1] ? FY27_monthToDate_(FY27_monthKey_(x[c - 1])) : ""; }); out.push(x); });
  sh.getRange(1, 1, out.length, a.header.length).setValues(out);
  sh.setFrozenRows(1); sh.setFrozenColumns(2);
  sh.getRange(1, 1, 1, a.header.length).setFontWeight("bold").setBackground("#E7EDF6").setWrap(true);
  FY27_formatColumns_(sh, 2, a.rows.length, [[colOf("Forecast Month"), "mmm-yy"], [colOf("Contract End"), "mmm-yy"], [colOf("Baseline Month"), "mmm-yy"],
    [colOf("Forecast $ (full)"), "$#,##0"], [colOf("Weighted $"), "$#,##0"], [colOf("Baseline $"), "$#,##0"], [colOf("Weight"), "0%"],
    [colOf("Contract Start"), "mmm-yy"], [colOf("Price"), "$#,##0"], [colOf("Months Past End"), "0"]]);
  const widths = { "CSM": 110, "Account Name": 220, "Product Group": 110, "Product Name": 170, "Forecast Month": 70, "Contract End": 70, "Rating": 60, "Why pending": 300,
    "Forecast $ (full)": 90, "Weight": 60, "Weighted $": 85, "Baseline $": 80, "Baseline Month": 70, "Weight Basis": 200, "Full ID": 150, "Line Key": 60,
    "Parent Account": 200, "Forecast Quarter": 75, "Months Past End": 70, "Age Bucket": 120, "Prior Booking Type": 90, "Client Category": 110, "Client Sub-Category": 150, "Billing State": 100,
    "Account Owner": 120, "Sales Rep": 120, "Contract ID": 110, "Contract Start": 70, "Est. Students": 70, "Price": 70, "Prior Cohorts": 200, "CSM Note": 250, "Other Flags": 300 };
  FY27_setWidths_(sh, a.header.map(function (h) { return widths[h] || 90; }));
  sh.getRange(1, 1, out.length, a.header.length).createFilter();
  sh.hideColumns(colOf("Line Key"));
  FY27_protectCalc_(sh, []);
  sh.getRange(1, colOf("Months Past End")).setNote("Months between the contract end and the forecast month (blank when OTC has no contract end date). The age buckets in the Age Bucket column and on the Pending Summary tab use it.");
  sh.getRange(1, colOf("Forecast $ (full)")).setNote("A pending contract has ended, or has no contract in OTC yet, so renewal is likely but unsigned. " + a.rows.length + " lines, " + a.accounts +
    " accounts, $" + Math.round(a.full).toLocaleString() + " at full value, $" + Math.round(a.weighted).toLocaleString() + " weighted (weight by the account's rating). Does not include Black accounts (gone) or Gray accounts (teach-out). To change a line, use the CSM Forecast tab.");
  return sh;
}

/**
 * Q4 Overlap Check (read-only): OTC lines early in the forecast year with no baseline slot that match an order in the prior year's Q4 (the original baseline, or the Q4 forecast, still open or already
 * booked), same account and product group. An order placed in Q4 for a cohort that starts in Q1 is in the prior year's numbers; OTC shows it again in the forecast year, so Q1 would count it twice.
 * Tag the cohort "Duplicate order - exclude" on the OTC Review tab when it is the same order (the line then drops out at the next refresh).
 */
function FY27_writeQ4Overlap_(ss, overlap, haveRefs) {
  const cfg = FY27_CFG;
  const sh = ss.getSheetByName(cfg.SHEETS.Q4_OVERLAP) || ss.insertSheet(cfg.SHEETS.Q4_OVERLAP);
  const existingFilter = sh.getFilter();
  if (existingFilter) existingFilter.remove();
  FY27_clearSheet_(sh, true);
  if (!haveRefs) { sh.getRange(1, 1).setValue("Nothing to compare with: add the '" + cfg.SHEETS.BT_BEGINNING + "' and '" + cfg.SHEETS.BT_FINAL + "' tabs (last year's original and final forecast) and refresh."); return sh; }
  const rows = overlap && overlap.rows || [];
  if (!rows.length) { sh.getRange(1, 1).setValue("No early-" + cfg.FORECAST_YEAR + " OTC line (without a baseline) matches an order in Q4 " + (cfg.FORECAST_YEAR - 1) + " at this refresh."); return sh; }
  const H = FY27_Q4_HEADER, col = function (h) { return H.indexOf(h) + 1; };
  const out = [H];
  rows.forEach(function (r) {
    out.push([r.status, r.strength, r.csm, r.account, r.productGroup, r.productName, r.month ? FY27_monthToDate_(r.month) : "", r.amount, r.weighted, r.category, r.cohorts,
      r.q4Forecast, r.q4ForecastAmount || "", r.q4Original, r.q4OriginalAmount || "", r.what, r.fullId, r.key]);
  });
  sh.getRange(1, 1, out.length, H.length).setValues(out);
  sh.setFrozenRows(1); sh.setFrozenColumns(4);
  sh.getRange(1, 1, 1, H.length).setFontWeight("bold").setBackground("#E7EDF6").setWrap(true);
  FY27_formatColumns_(sh, 2, rows.length, [[col("Forecast Month"), "mmm-yy"], [col("Forecast $"), "$#,##0"], [col("Weighted $"), "$#,##0"], [col("Q4 forecast $"), "$#,##0"], [col("Q4 original $"), "$#,##0"]]);
  const widths = { "Check": 170, "Dollars": 100, "CSM": 110, "Account": 220, "Product Group": 110, "Product": 170, "Forecast Month": 70, "Forecast $": 85, "Weighted $": 85, "Forecast Category": 90,
    "Cohorts": 260, "Q4 forecast (current)": 280, "Q4 forecast $": 85, "Q4 original baseline": 200, "Q4 original $": 85, "What to do": 380, "Full ID": 140, "Line Key": 60 };
  FY27_setWidths_(sh, H.map(function (h) { return widths[h] || 90; }));
  const colour = {}; colour[FY27_Q4_STATUS_OPEN] = "#F4CCCC"; colour[FY27_Q4_STATUS_BOOKED] = "#FCE5CD"; colour[FY27_Q4_STATUS_ORIG] = "#EFEFEF"; colour[FY27_Q4_STATUS_CHECKED] = "#D9EAD3";
  let start = 0;
  for (let i = 1; i <= rows.length; i++) {
    if (i === rows.length || rows[i].status !== rows[start].status) { sh.getRange(2 + start, 1, i - start, 2).setBackground(colour[rows[start].status] || "#FFFFFF"); start = i; }
  }
  sh.getRange(1, 1, out.length, H.length).createFilter();
  sh.hideColumns(col("Line Key"));
  FY27_protectCalc_(sh, []);
  const bs = overlap.byStatus || {};
  const part = function (k) { return bs[k] ? bs[k].n + " lines, $" + Math.round(bs[k].value).toLocaleString() : "none"; };
  sh.getRange(1, col("Check")).setNote("OTC lines in the first " + (cfg.Q4_OVERLAP.LAST_MONTH || 3) + " months of " + cfg.FORECAST_YEAR + " with no baseline, matched to the same account and product group in Q4 " + (cfg.FORECAST_YEAR - 1) +
    ".\n" + FY27_Q4_STATUS_OPEN + ": " + part(FY27_Q4_STATUS_OPEN) + " (the Q4 forecast line is still waiting on an order; this cohort is probably that order).\n" + FY27_Q4_STATUS_BOOKED + ": " + part(FY27_Q4_STATUS_BOOKED) +
    " (the order was booked in Q4, so it is in " + (cfg.FORECAST_YEAR - 1) + " bookings).\n" + FY27_Q4_STATUS_ORIG + ": " + part(FY27_Q4_STATUS_ORIG) + " (weak: only the original baseline had it).\n" +
    "Nothing here changes the forecast. When it is the same order, tag the cohort 'Duplicate order - exclude' on the OTC Review tab. The first two groups also carry a CHECK flag on the CSM Forecast line.");
  sh.getRange(1, col("Dollars")).setNote("Same dollars = this line is within " + Math.round((cfg.Q4_OVERLAP.SAME_PCT || 0.1) * 100) + "% of a Q4 amount (or the sum of the Q4 lines). Close dollars = within " + Math.round((cfg.Q4_OVERLAP.CLOSE_PCT || 0.35) * 100) +
    "%. Different dollars can still be the same order (the amount changes as the cohort size firms up), so look at the product and cohort too.");
  return sh;
}

const FY27_OTC2_HEADER = ["Type", "Status", "School", "Contract ID", "Account used", "Full ID used", "Suggested Full ID", "How matched", "Orders", "Added", "Held back", "Est. students", "Order $", "First start", "Last start", "What to do", "Your Full ID", "Move?"];

/**
 * OTC 2 Check: what the raw OTC export added to the forecast, and what it could not place. One row per school + contract.
 * Two yellow columns are typed by the user and kept on refresh: Your Full ID (for a school the build could not match) and Move? (type Yes when the
 * raw export is right that a contract belongs to a different account). Everything else is rewritten.
 */
function FY27_writeOtc2Check_(ss, otc2, rawTabName) {
  const cfg = FY27_CFG;
  const sh = ss.getSheetByName(cfg.SHEETS.OTC2_CHECK) || ss.insertSheet(cfg.SHEETS.OTC2_CHECK);
  const existingFilter = sh.getFilter();
  if (existingFilter) existingFilter.remove();
  FY27_clearSheet_(sh, true);
  const H = FY27_OTC2_HEADER, col = function (h) { return H.indexOf(h) + 1; };
  const rows = otc2 && otc2.review || [];
  if (!rows.length) { sh.getRange(1, 1).setValue("'" + rawTabName + "' has nothing the main OTC tab is missing at this refresh."); return sh; }
  const st = otc2.stats;
  const out = [H];
  rows.forEach(function (r) {
    const todo = r.type === "Contract owner differs" ? r.why
      : r.status === "Needs Full ID" ? r.why + " (these orders are NOT in the forecast yet)"
      : r.status === "Partly added" || r.status === "Not added (Black)" || r.status === "Not added (Gray)" || r.status === "Not added (no rating)" ? r.why : "Added to the forecast as source 'OTC 2'.";
    out.push([r.type, r.status, r.school, r.contractId, r.account, r.fullId, r.suggested || "", r.how, r.orders, r.added, r.held, r.students || "", r.amount, r.first ? FY27_monthToDate_(r.first) : "", r.last ? FY27_monthToDate_(r.last) : "", todo, r.typedId || "", r.move || ""]);
  });
  ["Contract ID", "Full ID used", "Suggested Full ID", "Your Full ID", "Move?"].forEach(function (h) { sh.getRange(1, col(h), out.length, 1).setNumberFormat("@"); });   // IDs and contract numbers stay text (a typed ID is not turned into a number)
  sh.getRange(1, 1, out.length, H.length).setValues(out);
  FY27_formatColumns_(sh, 2, rows.length, [[col("Orders"), "0"], [col("Added"), "0"], [col("Held back"), "0"], [col("Est. students"), "#,##0"], [col("Order $"), "$#,##0"], [col("First start"), "mmm-yy"], [col("Last start"), "mmm-yy"]]);
  sh.setFrozenRows(1); sh.setFrozenColumns(3);
  sh.getRange(1, 1, 1, H.length).setFontWeight("bold").setBackground("#E7EDF6").setWrap(true);
  FY27_markInputColumns_(sh, [col("Your Full ID"), col("Move?")], rows.length);
  const colour = { "Not added (Black)": "#D9D9D9", "Not added (Gray)": "#D9D9D9", "Keep (Black)": "#D9D9D9", "Keep (no rating)": "#D9D9D9", "Not added (no rating)": "#D9D9D9", "Needs Full ID": "#F4CCCC", "Check": "#FCE5CD", "Moved": "#D9EAD3", "Added": "#FFFFFF", "Partly added": "#FFF2CC" };
  rows.forEach(function (r, i) { sh.getRange(2 + i, 2).setBackground(colour[r.status] || "#FFFFFF"); });
  const widths = { "Type": 140, "Status": 100, "School": 240, "Contract ID": 70, "Account used": 240, "Full ID used": 140, "Suggested Full ID": 140, "How matched": 220, "Orders": 55, "Added": 55, "Held back": 60, "Est. students": 70, "Order $": 85, "First start": 65, "Last start": 65, "What to do": 420, "Your Full ID": 150, "Move?": 60 };
  FY27_setWidths_(sh, H.map(function (h) { return widths[h] || 90; }));
  sh.getRange(1, 1, out.length, H.length).createFilter();
  sh.getRange(1, col("Type")).setNote("Source tab: '" + rawTabName + "' (a raw OTC export).\n" + st.raw + " raw rows; " + st.considered + " start on or after " + (cfg.OTC2 && cfg.OTC2.FROM_MONTH || "the start") + "; " + st.alreadyThere +
    " were already in the main OTC tab (same booking, product code and start month); " + st.added + " added ($" + Math.round(st.addedValue).toLocaleString() + "); " + st.held + " held back for lack of an account.\n" +
    "Contract owner differs = the two exports put the same contract under different accounts. Nothing moves until you type Yes in Move?.\nMissing orders = orders only the raw export has.");
  sh.getRange(1, col("Your Full ID")).setNote("Needs Full ID rows: paste the account's Full ID (15 or 18 characters, from the CSM Forecast or Salesforce tab). The orders are added at the next refresh.\nContract owner differs rows: leave blank to move the contract to the Suggested Full ID, or paste a different Full ID.");
  sh.getRange(1, col("Move?")).setNote("Contract owner differs rows only. Type Yes to give every main-tab row of this contract to the other account (the raw export's school). The main OTC tab itself is never edited; this is applied on each refresh. Clear it to undo.");
  return sh;
}

/**
 * Pending Summary: totals and cuts of the Pending Contracts tab, all formulas, so the numbers follow a refresh and the two pickers (product group, CSM) without any analysis.
 * Left: age, forecast quarter, rating, product group, CSM, client category, account owner, prior booking type. Right: biggest parent accounts, accounts, billing states.
 */
function FY27_writePendingSummary_(ss, lines) {
  const cfg = FY27_CFG, year = cfg.FORECAST_YEAR;
  const sh = ss.getSheetByName(cfg.SHEETS.PENDING_SUMMARY) || ss.insertSheet(cfg.SHEETS.PENDING_SUMMARY);
  const keep = {};
  try { keep.group = sh.getRange("B3").getValue(); keep.csm = sh.getRange("E3").getValue(); keep.parent = sh.getRange("H3").getValue(); keep.period = sh.getRange("J3").getValue(); } catch (e) { /* first build */ }
  FY27_clearSheet_(sh, true);
  const a = FY27_pendingRows_(lines);
  if (!a.rows.length) { sh.getRange(1, 1).setValue("No Pending Contract lines in this refresh."); return sh; }
  const PC = "'" + cfg.SHEETS.PENDING_CONTRACTS + "'!";
  const idx = function (h) { return a.header.indexOf(h); };
  const L = function (h) { return FY27_a1_(1, idx(h) + 1).replace(/\d+$/, ""); };          // column letter of a header on the Pending Contracts tab
  const range = function (h) { return PC + "$" + L(h) + "$2:$" + L(h) + "$" + (a.rows.length + 1); };   // exactly the data rows: no header, and no empty rows below counted as blanks
  const FMON = range("Forecast Month"), GRP = range("Product Group"), CSMR = range("CSM"), PARR = range("Parent Account"), FULLID = range("Full ID"), FULL = range("Forecast $ (full)"), WTD = range("Weighted $");
  const pick = function (v, list, dflt) { return list.indexOf(v) >= 0 ? v : dflt; };
  const csms = []; const seenCsm = {};
  a.rows.forEach(function (r) { const c = r[idx("CSM")]; if (!seenCsm[c]) { seenCsm[c] = true; csms.push(c); } });
  csms.sort();
  const groups = (cfg.PRODUCT_GROUPS || []).slice();
  const parentFull = {};                                                                       // parent account -> full $ (biggest first in the picker)
  a.rows.forEach(function (r) { const p = String(r[idx("Parent Account")]); parentFull[p] = (parentFull[p] || 0) + FY27_num_(r[idx("Forecast $ (full)")]); });
  const parents = Object.keys(parentFull).sort(function (x, y) { return parentFull[y] - parentFull[x] || (x < y ? -1 : 1); });
  const own = function (h) {                                                                  // distinct values of a column, biggest full $ first
    const t = {};
    a.rows.forEach(function (r) { const v = r[idx(h)] === "" ? "(blank)" : String(r[idx(h)]); t[v] = (t[v] || 0) + FY27_num_(r[idx("Forecast $ (full)")]); });
    return Object.keys(t).sort(function (x, y) { return t[y] - t[x] || (x < y ? -1 : 1); });
  };
  const withData = function (fixed, h) { const have = own(h); return fixed.concat(have.filter(function (v) { return fixed.indexOf(v) < 0; })); };
  sh.getRange("A1").setValue("Pending contracts: summary").setFontSize(14).setFontWeight("bold");
  sh.getRange("A2").setValue("Formulas over the '" + cfg.SHEETS.PENDING_CONTRACTS + "' tab (all " + year + " lines whose contract has ended or has no end date in OTC; does not include Black or Gray accounts). Pick a product group, a CSM, a parent account and / or a forecast period (J3). Full $ = if every line renews in full; Weighted $ = what the forecast carries. Age = months between the contract end and the forecast month.");
  sh.getRange("A3").setValue("Product group"); sh.getRange("D3").setValue("CSM"); sh.getRange("G3").setValue("Parent account"); sh.getRange("I3").setValue("Forecast period");
  sh.getRange("B3").setValue(pick(keep.group, ["All"].concat(groups), "All"));
  sh.getRange("E3").setValue(pick(keep.csm, ["All"].concat(csms), "All"));
  sh.getRange("B3").setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["All"].concat(groups), true).setAllowInvalid(false).build());
  sh.getRange("E3").setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["All"].concat(csms), true).setAllowInvalid(false).build());
  // the parent list sits in a helper column (N, hidden): a list this long is kept out of the validation rule itself
  sh.getRange("N2").setValue("Parent accounts (helper for the picker)");
  sh.getRange("N3").setNumberFormat("@"); sh.getRange(3, 14, parents.length + 1, 1).setNumberFormat("@");
  sh.getRange(3, 14, parents.length + 1, 1).setValues([["All"]].concat(parents.map(function (p) { return [p]; })));
  sh.getRange("H3").setValue(pick(keep.parent, ["All"].concat(parents), "All"));
  sh.getRange("H3").setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(sh.getRange(3, 14, parents.length + 1, 1), true).setAllowInvalid(false).build());
  // forecast period (J3): the whole year, a quarter or one month, filtering on the Forecast Month column. The start / end dates sit in hidden helper cells (P..R), the same way the Dashboard does it
  const periods = [["Full year " + year, new Date(year, 0, 1), new Date(year, 11, 1)]];
  for (let q = 0; q < 4; q++) periods.push(["Q" + (q + 1) + " " + year, new Date(year, q * 3, 1), new Date(year, q * 3 + 2, 1)]);
  for (let m = 0; m < 12; m++) periods.push(["Month: " + FY27_MONTH_LABELS[m] + " " + year, new Date(year, m, 1), new Date(year, m, 1)]);
  sh.getRange("P2").setValue("Period helper (do not edit)");
  sh.getRange("P3:P4").setValues([["Start"], ["End"]]);
  sh.getRange("Q3").setFormula("=VLOOKUP($J$3,$P$9:$R$" + (8 + periods.length) + ",2,FALSE)");
  sh.getRange("Q4").setFormula("=VLOOKUP($J$3,$P$9:$R$" + (8 + periods.length) + ",3,FALSE)");
  sh.getRange("P8:R8").setValues([["Period", "Start", "End"]]);
  sh.getRange(9, 16, periods.length, 1).setNumberFormat("@");
  sh.getRange(9, 16, periods.length, 3).setValues(periods);
  sh.getRange(9, 17, periods.length, 2).setNumberFormat("mmm-yy");
  sh.getRange("Q3:Q4").setNumberFormat("mmm-yy");
  sh.getRange("J3").setNumberFormat("@");
  sh.getRange("J3").setValue(pick(keep.period, periods.map(function (p) { return p[0]; }), periods[0][0]));
  sh.getRange("J3").setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(sh.getRange(9, 16, periods.length, 1), true).setAllowInvalid(false).build());
  ["B3", "E3", "H3", "J3"].forEach(function (x) { sh.getRange(x).setBackground("#FFF2CC").setFontWeight("bold"); });
  ["A3", "D3", "G3", "I3"].forEach(function (x) { sh.getRange(x).setFontWeight("bold"); });
  sh.hideColumns(14);
  sh.hideColumns(16, 3);
  const pickCrit = "(($B$3=\"All\")+(" + GRP + "=$B$3))>0," + "(($E$3=\"All\")+(" + CSMR + "=$E$3))>0," + "(($H$3=\"All\")+(" + PARR + "=$H$3))>0," + "(" + FMON + ">=$Q$3)," + "(" + FMON + "<=$Q$4)";
  const sumCrit = GRP + ",IF($B$3=\"All\",\"*\"," + "$B$3)," + CSMR + ",IF($E$3=\"All\",\"*\",$E$3)," + PARR + ",IF($H$3=\"All\",\"*\",$H$3)," + FMON + ",\">=\"&$Q$3," + FMON + ",\"<=\"&$Q$4";
  const accountsOf = function (extra) { return "=IFERROR(ROWS(UNIQUE(FILTER(" + FULLID + "," + (extra ? extra + "," : "") + pickCrit + "))),0)"; };
  // headline numbers
  sh.getRange("A5:E5").setValues([["Pending lines", "Accounts", "Full $", "Weighted $", "Weighted / full"]]).setFontWeight("bold").setBackground("#E7EDF6");
  sh.getRange("A6").setFormula("=COUNTIFS(" + sumCrit + ")");
  sh.getRange("B6").setFormula(accountsOf(""));
  sh.getRange("C6").setFormula("=SUMIFS(" + FULL + "," + sumCrit + ")");
  sh.getRange("D6").setFormula("=SUMIFS(" + WTD + "," + sumCrit + ")");
  sh.getRange("E6").setFormula("=IFERROR($D$6/$C$6,0)");
  sh.getRange("A6:E6").setFontWeight("bold").setFontSize(12);
  sh.getRange("A6:B6").setNumberFormat("#,##0"); sh.getRange("C6:D6").setNumberFormat("$#,##0"); sh.getRange("E6").setNumberFormat("0%");
  // the cuts, stacked on the left
  const cuts = [
    ["By age (how long the contract had been over at the forecast month)", "Age Bucket", FY27_PENDING_AGE_BUCKETS.slice()],
    ["By forecast quarter", "Forecast Quarter", ["Q1 " + year, "Q2 " + year, "Q3 " + year, "Q4 " + year]],
    ["By account rating", "Rating", withData(["Green", "Yellow", "Red", "Gray", "Black"], "Rating")],
    ["By product group", "Product Group", withData(groups, "Product Group")],
    ["By CSM", "CSM", own("CSM")],
    ["By client category", "Client Category", own("Client Category")],
    ["By account owner", "Account Owner", own("Account Owner")],
    ["By prior booking type", "Prior Booking Type", own("Prior Booking Type")]
  ];
  let r = 8; const bold = [], head = [], money = [], whole = [];
  cuts.forEach(function (c) {
    sh.getRange(r, 1).setValue(c[0]).setFontWeight("bold"); r++;
    sh.getRange(r, 1, 1, 5).setValues([[c[1], "Lines", "Accounts", "Full $", "Weighted $"]]).setFontWeight("bold").setBackground("#E7EDF6"); r++;
    const first = r, n = c[2].length, col = range(c[1]);
    const out = c[2].map(function (label, i) {
      const row = first + i, crit = "IF($A" + row + "=\"(blank)\",\"\",$A" + row + ")";
      return ["=COUNTIFS(" + col + "," + crit + "," + sumCrit + ")", accountsOf(col + "=" + crit),
              "=SUMIFS(" + FULL + "," + col + "," + crit + "," + sumCrit + ")", "=SUMIFS(" + WTD + "," + col + "," + crit + "," + sumCrit + ")"];
    });
    const tot = first + n;
    sh.getRange(first, 1, n + 1, 1).setNumberFormat("@");                                      // labels are text (setFormulas would read "1-3 months" or "Q1 2027" as a formula)
    sh.getRange(first, 1, n + 1, 1).setValues(c[2].map(function (l) { return [l]; }).concat([["Total"]]));
    sh.getRange(first, 2, n, 4).setFormulas(out);
    sh.getRange(tot, 2, 1, 4).setFormulas([["=SUM(B" + first + ":B" + (tot - 1) + ")", "=$B$6", "=SUM(D" + first + ":D" + (tot - 1) + ")", "=SUM(E" + first + ":E" + (tot - 1) + ")"]]);
    sh.getRange(tot, 1, 1, 5).setFontWeight("bold");
    sh.getRange(tot, 3).setNote("Distinct accounts overall. An account with several product groups or CSMs is counted in each row, so the rows can add to more than this.");
    whole.push(FY27_a1_(first, 2) + ":" + FY27_a1_(tot, 3)); money.push(FY27_a1_(first, 4) + ":" + FY27_a1_(tot, 5));
    r = tot + 2;
  });
  sh.getRangeList(whole).setNumberFormat("#,##0"); sh.getRangeList(money).setNumberFormat("$#,##0");
  // biggest parents / accounts / states on the right, as QUERY lists that follow the pickers
  const qcrit = "IF($B$3=\"All\",\"\",\" and " + L("Product Group") + " = '\"&$B$3&\"'\")&IF($E$3=\"All\",\"\",\" and " + L("CSM") + " = '\"&SUBSTITUTE($E$3,\"'\",\"''\")&\"'\")&IF($H$3=\"All\",\"\",\" and " + L("Parent Account") + " = '\"&SUBSTITUTE($H$3,\"'\",\"''\")&\"'\")&\" and " + L("Forecast Month") + " >= date '\"&TEXT($Q$3,\"yyyy-mm-dd\")&\"' and " + L("Forecast Month") + " <= date '\"&TEXT($Q$4,\"yyyy-mm-dd\")&\"'\"";
  const topList = function (row, title, select, where, groupBy, label, limit, fmtCols) {
    sh.getRange(row, 7).setValue(title).setFontWeight("bold");
    const f = "=IFERROR(QUERY(" + PC + "$A:$Z,\"select " + select + " where " + where + "\"&" + qcrit + "&\" group by " + groupBy + " order by sum(" + L("Forecast $ (full)") + ") desc limit " + limit + " label " + label + "\",1),\"None\")";
    sh.getRange(row + 1, 7).setFormula(f);
    return fmtCols;
  };
  const FC = L("Forecast $ (full)"), WC = L("Weighted $"), AC = L("CSM"), BC = L("Account Name"), QC = L("Parent Account"), SC = L("Billing State");
  topList(8, "Largest parent accounts (top 25)", QC + ", count(" + AC + "), sum(" + FC + "), sum(" + WC + ")", QC + " is not null", QC, QC + " 'Parent account', count(" + AC + ") 'Lines', sum(" + FC + ") 'Full $', sum(" + WC + ") 'Weighted $'", 25);
  topList(36, "Largest accounts (top 25; follows the product group, CSM and parent pickers)", BC + ", " + AC + ", " + QC + ", count(" + L("Full ID") + "), sum(" + FC + "), sum(" + WC + ")", BC + " is not null", BC + ", " + AC + ", " + QC, BC + " 'Account', " + AC + " 'CSM', " + QC + " 'Parent account', count(" + L("Full ID") + ") 'Lines', sum(" + FC + ") 'Full $', sum(" + WC + ") 'Weighted $'", 25);
  topList(64, "Billing states (top 15)", SC + ", count(" + AC + "), sum(" + FC + "), sum(" + WC + ")", SC + " is not null", SC, SC + " 'State', count(" + AC + ") 'Lines', sum(" + FC + ") 'Full $', sum(" + WC + ") 'Weighted $'", 15);
  sh.getRangeList(["H10:H34", "J38:J62", "H66:H80"]).setNumberFormat("#,##0");
  sh.getRangeList(["I10:J34", "K38:L62", "I66:J80"]).setNumberFormat("$#,##0");
  sh.getRange("G9:J9").setFontWeight("bold").setBackground("#E7EDF6"); sh.getRange("G37:L37").setFontWeight("bold").setBackground("#E7EDF6"); sh.getRange("G65:J65").setFontWeight("bold").setBackground("#E7EDF6");
  FY27_setWidths_(sh, [260, 80, 90, 110, 110, 30, 280, 130, 200, 130, 110, 110]);
  sh.setFrozenRows(3);
  FY27_protectCalc_(sh, ["B3", "E3", "H3", "J3"]);
  return sh;
}

/**
 * The leadership dashboard. Pick a period, product group and CSM and everything recalculates (formulas over the Bridge Data tab):
 * KPIs, the baseline-to-forecast waterfall, lost logos (count and list), a drill-down into any bridge step, monthly trends against actuals, and tables by product group and CSM.
 */
function FY27_writeDashboard_(ss, result, rawHistory) {
  const cfg = FY27_CFG;
  FY27_writeBridgeData_(ss, result, rawHistory);
  const sh = ss.getSheetByName(cfg.SHEETS.DASHBOARD) || ss.insertSheet(cfg.SHEETS.DASHBOARD);
  const year = cfg.FORECAST_YEAR;
  // remember what the viewer picked
  const keep = {};
  try { keep.period = sh.getRange("B3").getValue(); keep.group = sh.getRange("E3").getValue(); keep.csm = sh.getRange("H3").getValue(); keep.step = sh.getRange("H29").getValue(); keep.basis = sh.getRange("J3").getValue(); } catch (e) { /* first build */ }
  sh.getCharts().forEach(function (c) { sh.removeChart(c); });
  FY27_clearSheet_(sh, true);
  const BD = "'" + cfg.SHEETS.BRIDGE_DATA + "'!", HS = "'" + cfg.SHEETS.DASH_HISTORY + "'!", PC = "'" + cfg.SHEETS.PENDING_CONTRACTS + "'!";
  // the Pending Contracts tab columns the dashboard reads, found by header so a column can be added or moved there (keys: old letters A CSM, B account, C group, E forecast month, G rating, I full $, K weighted $, O full ID)
  const pcHeaders = FY27_PENDING_COLUMNS.map(function (c) { return c[0]; });
  const pcLetter = function (h) { return FY27_a1_(1, pcHeaders.indexOf(h) + 1).replace(/\d+$/, ""); };
  const pcl = { A: pcLetter("CSM"), B: pcLetter("Account Name"), C: pcLetter("Product Group"), E: pcLetter("Forecast Month"), G: pcLetter("Rating"), I: pcLetter("Forecast $ (full)"), K: pcLetter("Weighted $"), O: pcLetter("Full ID") };
  const pcCrit = PC + "$" + pcl.E + ":$" + pcl.E + ",\">=\"&$S$3," + PC + "$" + pcl.E + ":$" + pcl.E + ",\"<=\"&$S$4," + PC + "$" + pcl.C + ":$" + pcl.C + ",$S$5," + PC + "$" + pcl.A + ":$" + pcl.A + ",$S$6";
  const periods = [["Full year " + year, new Date(year, 0, 1), new Date(year, 11, 1)]];
  for (let q = 0; q < 4; q++) periods.push(["Q" + (q + 1) + " " + year, new Date(year, q * 3, 1), new Date(year, q * 3 + 2, 1)]);
  for (let m = 0; m < 12; m++) periods.push(["Month: " + FY27_MONTH_LABELS[m] + " " + year, new Date(year, m, 1), new Date(year, m, 1)]);
  const groups = (cfg.PRODUCT_GROUPS || []).slice();
  const csms = Object.keys((result.bridge || []).reduce(function (m, x) { m[x.csm] = true; return m; }, {})).sort();
  const steps = FY27_BRIDGE_STEPS;
  // lists + helper cells (columns R..X, kept out of the way)
  sh.getRange("R2").setValue("Helper cells (do not edit)");
  sh.getRange("R3:S7").setValues([["Start", ""], ["End", ""], ["Group criterion", ""], ["CSM criterion", ""], ["Left out of the sums", ""]]);
  sh.getRange("S7").setFormula("=IF($J$3=\"Unweighted\",\"Risk weighting\",\"(none)\")");   // Unweighted: the risk-weighting step is left out of every sum, so each figure is the full value
  sh.getRange("S3").setFormula("=VLOOKUP($B$3,$R$9:$T$" + (8 + periods.length) + ",2,FALSE)");
  sh.getRange("S4").setFormula("=VLOOKUP($B$3,$R$9:$T$" + (8 + periods.length) + ",3,FALSE)");
  sh.getRange("S5").setFormula("=IF($E$3=\"All\",\"*\",$E$3)");
  sh.getRange("S6").setFormula("=IF($H$3=\"All\",\"*\",$H$3)");
  sh.getRange(8, 18, 1, 3).setValues([["Period", "Start", "End"]]);
  sh.getRange(9, 18, periods.length, 1).setNumberFormat("@");
  sh.getRange(9, 18, periods.length, 3).setValues(periods);
  sh.getRange(9, 19, periods.length, 2).setNumberFormat("mmm-yy");
  sh.getRange(2, 22, 1, 1).setValue("Groups");
  sh.getRange(3, 22, groups.length + 1, 1).setValues([["All"]].concat(groups.map(function (g) { return [g]; })));
  sh.getRange(2, 23, 1, 1).setValue("CSMs");
  sh.getRange(3, 23, csms.length + 1, 1).setValues([["All"]].concat(csms.map(function (c) { return [c]; })));
  sh.getRange(2, 24, 1, 1).setValue("Steps");
  sh.getRange(3, 24, steps.length, 1).setValues(steps.map(function (s) { return [s]; }));
  const pick = function (v, list, dflt) { return list.indexOf(v) >= 0 ? v : dflt; };
  // title + selectors
  sh.getRange("A1").setValue("FY" + year + " forecast dashboard").setFontSize(16).setFontWeight("bold");
  sh.getRange("A2").setValue("Pick a period, product group, CSM and Amounts (Weighted or Unweighted) in the yellow cells; everything below recalculates. Weighted = what the forecast carries; Unweighted = the full value if every line books, with Not Expected / lost lines at $0. Built " + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "MMM d, yyyy h:mm a") + ".");
  sh.getRange("A3").setValue("Period"); sh.getRange("D3").setValue("Product group"); sh.getRange("G3").setValue("CSM"); sh.getRange("I3").setValue("Amounts");
  sh.getRange("B3").setNumberFormat("@");
  sh.getRange("B3").setValue(pick(keep.period, periods.map(function (p) { return p[0]; }), periods[0][0]));
  sh.getRange("E3").setValue(pick(keep.group, ["All"].concat(groups), "All"));
  sh.getRange("H3").setValue(pick(keep.csm, ["All"].concat(csms), "All"));
  sh.getRange("J3").setValue(pick(keep.basis, ["Weighted", "Unweighted"], "Weighted"));
  const dv = function (rng, list, isRange) {
    const b = SpreadsheetApp.newDataValidation();
    (isRange ? b.requireValueInRange(list, true) : b.requireValueInList(list, true)).setAllowInvalid(false);
    rng.setDataValidation(b.build());
  };
  dv(sh.getRange("B3"), sh.getRange(9, 18, periods.length, 1), true);
  dv(sh.getRange("E3"), sh.getRange(3, 22, groups.length + 1, 1), true);
  dv(sh.getRange("H3"), sh.getRange(3, 23, csms.length + 1, 1), true);
  dv(sh.getRange("J3"), ["Weighted", "Unweighted"], false);
  ["B3", "E3", "H3", "J3"].forEach(function (a) { sh.getRange(a).setBackground("#FFF2CC").setFontWeight("bold"); });
  ["A3", "D3", "G3", "I3"].forEach(function (a) { sh.getRange(a).setFontWeight("bold"); });

  // sum helpers
  // Amounts picker (J3): "Unweighted" leaves the risk-weighting step out of every sum (S7), so every figure is the full value; "Weighted" leaves nothing out
  const basisCrit = BD + "$C:$C,\"<>\"&$S$7";
  const critRaw = function () { return BD + "$A:$A,\">=\"&$S$3," + BD + "$A:$A,\"<=\"&$S$4," + BD + "$E:$E,$S$5," + BD + "$F:$F,$S$6"; };
  const crit = function (extra) { return critRaw() + "," + basisCrit + (extra ? "," + extra : ""); };
  const sumStep = function (stepRef) { return "=SUMIFS(" + BD + "$D:$D," + BD + "$C:$C," + stepRef + "," + crit() + ")"; };
  const sumAll = function (extra) { return "SUMIFS(" + BD + "$D:$D," + crit(extra) + ")"; };
  const newSales = function () { return sumAll(BD + "$I:$I,\"New Logo\"") + "+" + sumAll(BD + "$I:$I,\"Cross Sell\""); };

  // retained logos: accounts with a baseline in the period (and product group / CSM picked) that are not fully lost
  const retainedList = "UNIQUE(FILTER(" + BD + "$G$2:$G," + BD + "$C$2:$C=\"Baseline\"," + BD + "$D$2:$D>0," + BD + "$P$2:$P<>\"Yes\"," + BD + "$A$2:$A>=$S$3," + BD + "$A$2:$A<=$S$4,(($E$3=\"All\")+(" + BD + "$E$2:$E=$E$3))>0,(($H$3=\"All\")+(" + BD + "$F$2:$F=$H$3))>0))";
  // KPIs (row 5 labels, row 6 values, row 7 notes)
  const kpi = [["A", "Baseline", "=B11", "$#,##0", "2026 bookings that renew in the period"],
    ["C", "Weighted forecast", "=B" + (11 + steps.length - 1) + "+SUMIFS(" + BD + "$D:$D," + BD + "$C:$C,\"Risk weighting\"," + critRaw() + ")", "$#,##0", "after risk weighting (always)"],
    ["D", "Full value (unweighted)", "=B" + (11 + steps.length - 1), "$#,##0", "before risk weighting (always)"],
    ["E", "Gross retention", "=IFERROR(" + sumAll(BD + "$M:$M,\"Yes\"") + "/B11,\"\")", "0.0%", "baseline-tied lines / baseline"],
    ["G", "Net retention excl. new sales", "=IFERROR((B25-(" + newSales() + "))/B11,\"\")", "0.0%", "adds existing clients' extra cohorts"],
    ["I", "=IF($J$3=\"Unweighted\",\"New sales (unweighted)\",\"New sales (weighted)\")", "=" + newSales(), "$#,##0", "New Logo + Cross Sell credit"],
    ["K", "Lost logos (whole accounts)", "=IFERROR(ROWS(UNIQUE(FILTER(" + BD + "$G$2:$G,"+ BD + "$C$2:$C=\"Lost logos\"," + BD + "$P$2:$P=\"Yes\"," + BD + "$A$2:$A>=$S$3," + BD + "$A$2:$A<=$S$4,(($E$3=\"All\")+(" + BD + "$E$2:$E=$E$3))>0,(($H$3=\"All\")+(" + BD + "$F$2:$F=$H$3))>0))),0)", "#,##0", "nothing left to forecast for the account"],
    ["O", "Pending contract accounts", "=IFERROR(ROWS(UNIQUE(FILTER(" + PC + "$" + pcl.O + "$2:$" + pcl.O + "," + PC + "$" + pcl.E + "$2:$" + pcl.E + ">=$S$3," + PC + "$" + pcl.E + "$2:$" + pcl.E + "<=$S$4,(($E$3=\"All\")+(" + PC + "$" + pcl.C + "$2:$" + pcl.C + "=$E$3))>0,(($H$3=\"All\")+(" + PC + "$" + pcl.A + "$2:$" + pcl.A + "=$H$3))>0))),0)", "#,##0", ""],
    ["Q", "Pending contracts, full value", "=SUMIFS(" + PC + "$" + pcl.I + ":$" + pcl.I + "," + pcCrit + ")", "$#,##0", ""],
    ["L", "Unique logos retained", "=IFERROR(ROWS(" + retainedList + ")+SUMPRODUCT(SUMIF(" + BD + "$S$2:$S," + retainedList + "," + BD + "$T$2:$T)),0)", "#,##0",
      "=IFERROR(ROWS(" + retainedList + ")&\" consolidated accounts\"&CHAR(10)&\"+ \"&SUMPRODUCT(SUMIF(" + BD + "$S$2:$S," + retainedList + "," + BD + "$T$2:$T))&\" account merges\",\"\")"],
    ["M", "Accounts with a lost product line", "=IFERROR(ROWS(UNIQUE(FILTER(" + BD + "$G$2:$G,"+ BD + "$C$2:$C=\"Lost logos\"," + BD + "$A$2:$A>=$S$3," + BD + "$A$2:$A<=$S$4,(($E$3=\"All\")+(" + BD + "$E$2:$E=$E$3))>0,(($H$3=\"All\")+(" + BD + "$F$2:$F=$H$3))>0))),0)", "#,##0", ""]];
  // rows 5 (label), 6 (value), 7 (note) of columns A..M, written as one block each instead of cell by cell
  const kRow5 = [], kRow6 = [], kRow7 = [];
  for (let i = 0; i < 17; i++) { kRow5.push(""); kRow6.push(""); kRow7.push(""); }
  const kFmt = [];
  kpi.forEach(function (k) {
    const ci = k[0].charCodeAt(0) - 65;
    kRow5[ci] = k[1]; kRow6[ci] = k[2]; if (k[4]) kRow7[ci] = k[4];
    kFmt.push([6, ci + 1, k[3]]);
  });
  kRow7[12] = "=\"$\"&TEXT(-B12,\"#,##0\")&\" of baseline on lost lines\"";
  kRow7[14] = "=COUNTIFS(" + pcCrit + ")&\" lines\"";
  kRow7[16] = "=\"$\"&TEXT(SUMIFS(" + PC + "$" + pcl.K + ":$" + pcl.K + "," + pcCrit + "),\"#,##0\")&\" weighted\"";
  sh.getRange("A5:Q7").setValues([kRow5, kRow6, kRow7]);
  sh.getRange("A5:Q5").setFontColor("#666666").setFontSize(9);
  sh.getRange("A6:Q6").setFontSize(16).setFontWeight("bold");
  sh.getRange("A7:Q7").setFontColor("#888888").setFontSize(8).setWrap(true).setVerticalAlignment("top");
  try { sh.setRowHeight(7, 34); } catch (e) { /* default height */ }                       // two lines of notes (Unique logos retained: "421 consolidated accounts / + 28 account merges")
  FY27_applyFormats_(sh, kFmt);

  // bridge table
  sh.getRange("A4").setFormula("=IF($J$3=\"Unweighted\",\"Showing UNWEIGHTED amounts (full value): the bridge, retention, new sales, trends and tables below leave out the risk-weighting step. The two forecast tiles above always show both.\",\"Showing WEIGHTED amounts. Pick Unweighted in J3 to see the full value instead.\")").setFontColor("#888888").setFontSize(9);
  sh.getRange("A9").setFormula("=IF($J$3=\"Unweighted\",\"Baseline to unweighted forecast: \",\"Baseline to weighted forecast: \")&$B$3&\" | \"&$E$3&\" | \"&$H$3").setFontWeight("bold").setFontSize(12);
  sh.getRange("A10:G10").setValues([["Step", "Amount", "Running total", "Base", "Total", "Increase", "Decrease"]]).setFontWeight("bold").setBackground("#E7EDF6");
  const rows = [["Baseline", "total"]].concat(steps.slice(1, steps.length - 1).map(function (s) { return [s, "delta"]; }))
    .concat([["Forecast (full value)", "sub"], ["Risk weighting", "delta"], ["=IF($J$3=\"Unweighted\",\"Forecast, full value (unweighted)\",\"Weighted forecast\")", "sub"]]);
  const bridgeGrid = [], boldBridge = [];
  rows.forEach(function (r, i) {
    const row = 11 + i;
    if (r[1] === "sub") {
      bridgeGrid.push([r[0], "=C" + (row - 1), "=C" + (row - 1), 0, "=C" + row, 0, 0]);
      boldBridge.push(row);
    } else if (r[1] === "total") {
      bridgeGrid.push([r[0], sumStep("$A" + row), "=B" + row, 0, "=C" + row, 0, 0]);
      boldBridge.push(row);
    } else {
      bridgeGrid.push([r[0], sumStep("$A" + row), "=C" + (row - 1) + "+B" + row, "=MIN(C" + (row - 1) + ",C" + row + ")", 0, "=MAX(B" + row + ",0)", "=MAX(-B" + row + ",0)"]);
    }
  });
  sh.getRange(11, 1, bridgeGrid.length, 7).setValues(bridgeGrid);
  FY27_styleRows_(sh, boldBridge, 7, "#F3F6FB");
  const last = 10 + rows.length;               // 25
  sh.getRange(11, 2, rows.length, 6).setNumberFormat("$#,##0;[Red]-$#,##0");
  sh.getRange("A26").setValue("Steps: lost logos = baseline of clients we expect to lose; booked early = signed in the prior year; not expected this term = adjustments, one-time fees, active clients with nothing this term; moved out / in = same booking, different month; new sales = no baseline, New Logo / Cross Sell credit.").setFontColor("#888888").setFontSize(8);
  const chart = sh.newChart().setChartType(Charts.ChartType.COLUMN)
    .addRange(sh.getRange(10, 1, rows.length + 1, 1)).addRange(sh.getRange(10, 4, rows.length + 1, 4)).setNumHeaders(1)
    .setPosition(9, 9, 0, 0)
    .setOption("title", "Baseline to forecast (selected period; weighted or unweighted per the Amounts picker)")
    .setOption("isStacked", true).setOption("legend", { position: "none" }).setOption("width", 820).setOption("height", 380)
    .setOption("series", { 0: { color: "#FFFFFF", visibleInLegend: false }, 1: { color: "#1F4E79" }, 2: { color: "#2E7D32" }, 3: { color: "#C62828" } })
    .setOption("vAxis", { format: "short" }).setOption("hAxis", { slantedText: true, slantedTextAngle: 40 }).build();
  sh.insertChart(chart);

  // lost logos
  sh.getRange("A28").setFormula("=\"Lost logos: \"&K6&\" whole accounts; \"&M6&\" accounts with a lost product line (\"&TEXT(-B12,\"$#,##0\")&\" of baseline)\"").setFontWeight("bold").setFontSize(12);
  const gClause = "IF($E$3=\"All\",\"\",\" and E='\"&$E$3&\"'\")", cClause = "IF($H$3=\"All\",\"\",\" and F like '\"&SUBSTITUTE($H$3,\"'\",\"%\")&\"'\")";
  const dClause = "\" and A>=date '\"&TEXT($S$3,\"yyyy-mm-dd\")&\"' and A<=date '\"&TEXT($S$4,\"yyyy-mm-dd\")&\"'\"";
  sh.getRange("A29").setValue("By account and product group (largest first); 'Whole account lost' = nothing left to forecast for the account. Period / group / CSM pickers apply.").setFontColor("#888888").setFontSize(8);
  sh.getRange("A30").setFormula("=IFERROR(QUERY(" + BD + "$A:$P,\"select G, E, F, P, sum(D) where C='Lost logos'\"&" + dClause + "&" + gClause + "&" + cClause + "&\" group by G, E, F, P order by sum(D) limit 40 label G 'Account', E 'Product group', F 'CSM', P 'Whole account lost?', sum(D) 'Baseline lost $'\",1),\"No lost logos for this selection\")");
  sh.getRange("E31:E70").setNumberFormat("$#,##0;[Red]-$#,##0");
  // drill-down
  sh.getRange("G28").setValue("Drill into a bridge step").setFontWeight("bold").setFontSize(12);
  sh.getRange("G29").setValue("Step:").setFontWeight("bold");
  sh.getRange("H29").setValue(pick(keep.step, steps, "Moved out (timing)")).setBackground("#FFF2CC").setFontWeight("bold");
  dv(sh.getRange("H29"), sh.getRange(3, 24, steps.length, 1), true);
  const orderDir = "IF(ISNUMBER(MATCH($H$29,{\"" + FY27_NEGATIVE_STEPS.join("\",\"") + "\"},0)),\"asc\",\"desc\")";
  sh.getRange("G30").setFormula("=IFERROR(QUERY(" + BD + "$A:$P,\"select G, E, F, D, I, J where C='\"&$H$29&\"'\"&" + dClause + "&" + gClause + "&" + cClause + "&\" order by D \"&" + orderDir + "&\" limit 40 label G 'Account', E 'Product group', F 'CSM', D 'Amount', I 'Credit', J 'Category'\",1),\"Nothing in this step for this selection\")");
  sh.getRange("J31:J70").setNumberFormat("$#,##0;[Red]-$#,##0");

  // pending contracts (columns M..Q, beside the drill-down, which fills G..L; the period / group / CSM pickers apply)
  sh.getRange("M28").setFormula("=\"Pending contracts: \"&O6&\" accounts, \"&TEXT(Q6,\"$#,##0\")&\" at full value\"").setFontWeight("bold").setFontSize(12);
  sh.getRange("M29").setValue("Contract ended or not in OTC yet, so renewal is likely but unsigned. Weighted by the account's rating. Does not include Black or Gray (teach-out) accounts. The full list is on the Pending Contracts tab.").setFontColor("#888888").setFontSize(8);
  sh.getRange("M30:Q30").setValues([["Rating", "Lines", "Accounts", "Full value", "Weighted"]]).setFontWeight("bold").setBackground("#E7EDF6");
  const ratingRows = ["Green", "Yellow", "Red", "Gray", "Black"];
  const pcBase = function (rate) { return PC + "$" + pcl.E + ":$" + pcl.E + ",\">=\"&$S$3," + PC + "$" + pcl.E + ":$" + pcl.E + ",\"<=\"&$S$4," + PC + "$" + pcl.C + ":$" + pcl.C + ",$S$5," + PC + "$" + pcl.A + ":$" + pcl.A + ",$S$6" + (rate ? "," + PC + "$" + pcl.G + ":$" + pcl.G + ",$M" + rate : ""); };
  const pcGrid = [];
  ratingRows.forEach(function (r, i) {
    const row = 31 + i;
    pcGrid.push([r, "=COUNTIFS(" + pcBase(row) + ")",
      "=IFERROR(ROWS(UNIQUE(FILTER(" + PC + "$" + pcl.O + "$2:$" + pcl.O + "," + PC + "$" + pcl.E + "$2:$" + pcl.E + ">=$S$3," + PC + "$" + pcl.E + "$2:$" + pcl.E + "<=$S$4,(($E$3=\"All\")+(" + PC + "$" + pcl.C + "$2:$" + pcl.C + "=$E$3))>0,(($H$3=\"All\")+(" + PC + "$" + pcl.A + "$2:$" + pcl.A + "=$H$3))>0," + PC + "$" + pcl.G + "$2:$" + pcl.G + "=$M" + row + "))),0)",
      "=SUMIFS(" + PC + "$" + pcl.I + ":$" + pcl.I + "," + pcBase(row) + ")", "=SUMIFS(" + PC + "$" + pcl.K + ":$" + pcl.K + "," + pcBase(row) + ")"]);
  });
  pcGrid.push(["Other / no rating", "=N37-SUM(N31:N35)", "=O37-SUM(O31:O35)", "=P37-SUM(P31:P35)", "=Q37-SUM(Q31:Q35)"]);
  pcGrid.push(["Total", "=COUNTIFS(" + pcBase() + ")", "=O6", "=SUMIFS(" + PC + "$" + pcl.I + ":$" + pcl.I + "," + pcBase() + ")", "=SUMIFS(" + PC + "$" + pcl.K + ":$" + pcl.K + "," + pcBase() + ")"]);
  sh.getRange(31, 13, pcGrid.length, 5).setValues(pcGrid);
  sh.getRange("M37:Q37").setFontWeight("bold").setBackground("#F3F6FB");
  sh.getRange("N31:O37").setNumberFormat("#,##0"); sh.getRange("P31:Q37").setNumberFormat("$#,##0");
  sh.getRange("M39").setValue("Largest pending accounts (full value)").setFontWeight("bold");
  const pcG = "IF($E$3=\"All\",\"\",\" and " + pcl.C + "='\"&$E$3&\"'\")", pcC = "IF($H$3=\"All\",\"\",\" and " + pcl.A + " like '\"&SUBSTITUTE($H$3,\"'\",\"%\")&\"'\")";
  const pcD = "\" where " + pcl.E + ">=date '\"&TEXT($S$3,\"yyyy-mm-dd\")&\"' and " + pcl.E + "<=date '\"&TEXT($S$4,\"yyyy-mm-dd\")&\"'\"";
  sh.getRange("M40").setFormula("=IFERROR(QUERY(" + PC + "$A:$Z,\"select " + pcl.B + ", " + pcl.A + ", count(" + pcl.B + "), sum(" + pcl.I + "), sum(" + pcl.K + ")\"&" + pcD + "&" + pcG + "&" + pcC + "&\" group by " + pcl.B + ", " + pcl.A + " order by sum(" + pcl.I + ") desc limit 25 label " + pcl.B + " 'Account', " + pcl.A + " 'CSM', count(" + pcl.B + ") 'Lines', sum(" + pcl.I + ") 'Full value', sum(" + pcl.K + ") 'Weighted'\",1),\"No pending contracts for this selection\")");
  sh.getRange("P41:Q65").setNumberFormat("$#,##0");

  // trends by month
  sh.getRange("A72").setValue("Monthly trend (group and CSM pickers apply; actual bookings have no CSM, so they follow the group only)").setFontWeight("bold").setFontSize(12);
  sh.getRange("A73:M73").setValues([["Month", "Baseline", "=IF($J$3=\"Unweighted\",\"Forecast (unweighted)\",\"Weighted forecast\")", "Gross retention", "Net excl. new sales", "New sales", year - 2 + " actual", year - 1 + " actual", "Lost logos $", "Booked early $",
    "Forecast, full value (not weighted)", year + " actual (booked)", "Actual less weighted forecast"]]).setFontWeight("bold").setBackground("#E7EDF6").setWrap(true);
  const gcrit = BD + "$E:$E,$S$5," + BD + "$F:$F,$S$6," + basisCrit;
  const trendGrid = [];
  for (let m = 0; m < 12; m++) {
    const r = 74 + m;
    const mc = BD + "$A:$A,$A" + r + "," + gcrit;
    trendGrid.push([new Date(year, m, 1),
      "=SUMIFS(" + BD + "$D:$D," + BD + "$C:$C,\"Baseline\"," + mc + ")",
      "=SUMIFS(" + BD + "$D:$D," + mc + ")",
      "=IFERROR(SUMIFS(" + BD + "$D:$D," + BD + "$M:$M,\"Yes\"," + mc + ")/B" + r + ",\"\")",
      "=IFERROR((C" + r + "-F" + r + ")/B" + r + ",\"\")",
      "=SUMIFS(" + BD + "$D:$D," + BD + "$I:$I,\"New Logo\"," + mc + ")+SUMIFS(" + BD + "$D:$D," + BD + "$I:$I,\"Cross Sell\"," + mc + ")",
      "=SUMIFS(" + HS + "$C:$C," + HS + "$A:$A,EDATE($A" + r + ",-24)," + HS + "$B:$B,$S$5)",
      "=SUMIFS(" + HS + "$C:$C," + HS + "$A:$A,EDATE($A" + r + ",-12)," + HS + "$B:$B,$S$5)",
      "=SUMIFS(" + BD + "$D:$D," + BD + "$C:$C,\"Lost logos\"," + mc + ")",
      "=SUMIFS(" + BD + "$D:$D," + BD + "$C:$C,\"Booked early (prior year)\"," + mc + ")",
      "=SUMIFS(" + BD + "$D:$D," + mc + ")-SUMIFS(" + BD + "$D:$D," + BD + "$C:$C,\"Risk weighting\"," + mc + ")",                // full value = everything before the risk-weighting step
      "=IF($A" + r + ">MAX(" + HS + "$A:$A),\"\",SUMIFS(" + HS + "$C:$C," + HS + "$A:$A,$A" + r + "," + HS + "$B:$B,$S$5))",               // blank until the month has booked
      "=IF(L" + r + "=\"\",\"\",L" + r + "-C" + r + ")"]);
  }
  sh.getRange(74, 1, 12, 13).setValues(trendGrid);
  sh.getRange("A74:A85").setNumberFormat("mmm-yy");
  const sumCol = function (col) { return "=SUM(" + col + "74:" + col + "85)"; };
  sh.getRange("A86:M86").setValues([["Total", sumCol("B"), sumCol("C"),
    "=IFERROR(SUMIFS(" + BD + "$D:$D," + BD + "$M:$M,\"Yes\"," + BD + "$A:$A,\">=\"&DATE(" + year + ",1,1)," + BD + "$A:$A,\"<=\"&DATE(" + year + ",12,1)," + gcrit + ")/B86,\"\")",
    "=IFERROR((C86-F86)/B86,\"\")", sumCol("F"), sumCol("G"), sumCol("H"), sumCol("I"), sumCol("J"), sumCol("K"), sumCol("L"),
    "=IF(COUNT(L74:L85)=0,\"\",SUM(L74:L85)-SUMPRODUCT(--ISNUMBER(L74:L85),C74:C85))"]]).setFontWeight("bold");
  sh.getRange("B74:C86").setNumberFormat("$#,##0"); sh.getRange("F74:M86").setNumberFormat("$#,##0;[Red]-$#,##0");
  sh.getRange("A87").setValue("Forecast, full value = the forecast before risk weighting (the 'Forecast (full value)' row of the bridge). " + year + " actual fills in as each month books (refresh the booking crosstab); 'Actual less weighted forecast' compares only months that have booked.").setFontColor("#888888").setFontSize(8); sh.getRange("D74:E86").setNumberFormat("0.0%");
  const trend = sh.newChart().setChartType(Charts.ChartType.LINE)
    .addRange(sh.getRange(73, 1, 13, 1)).addRange(sh.getRange(73, 3, 13, 1)).addRange(sh.getRange(73, 11, 13, 2)).addRange(sh.getRange(73, 8, 13, 1)).setNumHeaders(1)
    .setPosition(72, 15, 0, 0).setOption("title", "Weighted and full-value forecast vs actual bookings (by month)")
    .setOption("width", 640).setOption("height", 320).setOption("legend", { position: "bottom" })
    .setOption("series", { 0: { color: "#1F4E79" }, 1: { color: "#8FB4D9", lineDashStyle: [4, 3] }, 2: { color: "#2E7D32" }, 3: { color: "#9E9E9E" } }).build();
  sh.insertChart(trend);

  // by product group and by CSM (period applies; the other picker is ignored so the table shows the whole picture)
  const dim = function (startRow, title, labelCol, labels, otherCrit) {
    sh.getRange("A" + startRow).setValue(title).setFontWeight("bold").setFontSize(12);
    sh.getRange("A" + (startRow + 1) + ":I" + (startRow + 1)).setValues([[labelCol, "Baseline", "=IF($J$3=\"Unweighted\",\"Forecast (unweighted)\",\"Weighted forecast\")", "Gross retention", "Net excl. new sales", "Lost logos (whole accounts)", "Accounts with a lost line", "Lost $ (baseline)", "Forecast, full value (not weighted)"]]).setFontWeight("bold").setBackground("#E7EDF6");
    const grid = [];
    labels.forEach(function (lab, i) {
      const r = startRow + 2 + i;
      const col = labelCol === "Product group" ? "$E:$E" : "$F:$F";
      const colRef = BD + col;
      const base = BD + "$A:$A,\">=\"&$S$3," + BD + "$A:$A,\"<=\"&$S$4," + colRef + ",$A" + r + (otherCrit ? "," + otherCrit : "") + "," + basisCrit;
      const otherPick = labelCol === "Product group" ? "((($H$3=\"All\")+(" + BD + "$F$2:$F=$H$3))>0)" : "((($E$3=\"All\")+(" + BD + "$E$2:$E=$E$3))>0)";
      const filt = function (whole) {
        return "=IFERROR(ROWS(UNIQUE(FILTER(" + BD + "$G$2:$G," + BD + "$C$2:$C=\"Lost logos\"," + (whole ? BD + "$P$2:$P=\"Yes\"," : "") + BD + "$A$2:$A>=$S$3," + BD + "$A$2:$A<=$S$4," +
          BD + (labelCol === "Product group" ? "$E$2:$E" : "$F$2:$F") + "=$A" + r + "," + otherPick + "))),0)";
      };
      grid.push([lab,
        "=SUMIFS(" + BD + "$D:$D," + BD + "$C:$C,\"Baseline\"," + base + ")",
        "=SUMIFS(" + BD + "$D:$D," + base + ")",
        "=IFERROR(SUMIFS(" + BD + "$D:$D," + BD + "$M:$M,\"Yes\"," + base + ")/B" + r + ",\"\")",
        "=IFERROR((C" + r + "-SUMIFS(" + BD + "$D:$D," + BD + "$I:$I,\"New Logo\"," + base + ")-SUMIFS(" + BD + "$D:$D," + BD + "$I:$I,\"Cross Sell\"," + base + "))/B" + r + ",\"\")",
        filt(true), filt(false),
        "=-SUMIFS(" + BD + "$D:$D," + BD + "$C:$C,\"Lost logos\"," + base + ")",
        "=SUMIFS(" + BD + "$D:$D," + base + ")-SUMIFS(" + BD + "$D:$D," + BD + "$C:$C,\"Risk weighting\"," + base + ")"]);
    });
    if (grid.length) sh.getRange(startRow + 2, 1, grid.length, 9).setValues(grid);
    sh.getRange("B" + (startRow + 2) + ":C" + (startRow + 1 + labels.length)).setNumberFormat("$#,##0");
    sh.getRange("D" + (startRow + 2) + ":E" + (startRow + 1 + labels.length)).setNumberFormat("0.0%");
    sh.getRange("H" + (startRow + 2) + ":I" + (startRow + 1 + labels.length)).setNumberFormat("$#,##0");
  };
  dim(89, "By product group (period and CSM pickers apply)", "Product group", groups, BD + "$F:$F,$S$6");
  dim(89 + groups.length + 4, "By CSM (period and group pickers apply)", "CSM", csms, BD + "$E:$E,$S$5");
  // column widths
  const widths = { A: 300, B: 110, C: 150, D: 150, E: 120, F: 110, G: 150, H: 150, I: 110, J: 110, K: 90, L: 110, M: 230, N: 80, O: 110, P: 110, Q: 110 };
  Object.keys(widths).forEach(function (k) { sh.setColumnWidth(k.charCodeAt(0) - 64, widths[k]); });
  sh.setFrozenRows(3);
  sh.getRange("R2:X80").setFontColor("#999999").setFontSize(8);
  ss.toast("Dashboard rebuilt (" + (result.bridge || []).length + " bridge rows).", "FY27 Forecast", 5);
  return sh;
}

/* ---------------- Retention by Group tab ---------------- */

/** Predicted retention (every model) next to actual history and the 2026 team forecast, one block per product group, with a one-line summary per group on top. */
/**
 * The rows of the product table on Retention by Group, top to bottom: for every product group a title, then each main product with its individual products under it, then a total.
 * A main product with one product of its own name stays a single line. rollup = result.productRollup ({ groups: { group: [{ main, children: [{ product }] }] } }).
 * Row types: title, main (kids = how many child lines follow), leaf (a main product that is one product), child, total (mainIdx = the plan positions of its main lines).
 */
function FY27_pivotPlan_(rollup, groupOrder) {
  const plan = [];
  const groups = (rollup && rollup.groups) || {};
  (groupOrder || []).forEach(function (g) {
    const list = groups[g];
    if (!list || !list.length) return;
    plan.push({ type: "title", label: g, group: g });
    const mainIdx = [];
    list.forEach(function (m) {
      const single = m.children.length === 1 && m.children[0].product === m.main;
      const at = plan.length;
      if (single) { plan.push({ type: "leaf", label: m.main, group: g, main: m.main, product: m.main, child: true }); mainIdx.push(at); }
      else {
        plan.push({ type: "main", label: m.main, group: g, main: m.main, kids: m.children.length });
        mainIdx.push(at);
        m.children.forEach(function (c) { plan.push({ type: "child", label: c.product, group: g, main: m.main, product: c.product, child: true }); });
      }
    });
    plan.push({ type: "total", label: "All products in " + g, group: g, mainIdx: mainIdx });
  });
  return plan;
}

function FY27_writeRetentionGroups_(ss, retention, result) {
  const cfg = FY27_CFG;
  const sh = ss.getSheetByName(cfg.SHEETS.RETENTION_GROUP) || ss.insertSheet(cfg.SHEETS.RETENTION_GROUP);
  let keepPeriod = "";
  let keepDrill = "";
  try {
    if (sh.getRange("A3").getValue() === "Forecast period") keepPeriod = sh.getRange("B3").getValue();
  } catch (e) { /* first build */ }
  try { sh.getRange(1, 1, sh.getMaxRows(), 1).shiftRowGroupDepth(-5); } catch (e) {      // the product table's row groups are rebuilt every time: remove the old ones first
    try { for (let r = 1; r <= sh.getLastRow(); r++) { const d = sh.getRowGroupDepth(r); if (d > 0) sh.getRange(r, 1, 1, 1).shiftRowGroupDepth(-d); } } catch (e2) { /* no groups */ }
  }
  FY27_clearSheet_(sh, true);
  const rows = [], fmt = [], heads = [];
  const add = function (r) { rows.push(r); return rows.length; };
  const groups = Object.keys(retention.byGroup);
  const ncol = 11;
  add(["Retention by product group"]);
  add(["Predicted retention (this forecast) next to what retention actually was. Gross = renewals only; the 2026 team figure is system-forecast lines only (like for like)."]);
  // reserved rows for the period block and the by-quarter grids (formulas over the Bridge Data tab, written below)
  const nG = groups.length, periodRows = nG + 5, gridRows = nG + 4, gridCount = 4, drillRows = FY27_pivotPlan_(result && result.productRollup, groups).length + 4;
  const reserveStart = rows.length + 1;
  for (let i = 0; i < periodRows + gridCount * gridRows + drillRows; i++) add([]);
  heads.push(add(["Product group", "Baseline $ (" + (cfg.FORECAST_YEAR - 1) + ")", "Predicted: gross (weighted)", "Predicted: net excl. new sales (weighted)", "Predicted: confirmed only", "Actual gross: 2 years ago", "Actual gross: last year / YTD", "2026 team forecast (like for like)", "Forecast $ (full)", "Weighted $", "New sales (weighted $)"]));
  const sumRow = function (label, d) {
    const cur = d.models[3];
    const h = d.history || [];
    const a1 = h.length > 1 ? h[h.length - 2] : null, a2 = h.length ? h[h.length - 1] : null;
    const r = add([label, cur.baseline, cur.weightedGrossPct, cur.weightedNetExNewPct, cur.confirmedGrossPct, a1 ? a1.grossPct : "", a2 ? a2.grossPct : "", d.team2026 ? d.team2026.pct : "", cur.fullNet, cur.weightedNet, cur.newSalesWeighted || 0]);
    fmt.push([r, 2, "$#,##0"], [r, 3, "0.0%"], [r, 4, "0.0%"], [r, 5, "0.0%"], [r, 6, "0.0%"], [r, 7, "0.0%"], [r, 8, "0.0%"], [r, 9, "$#,##0"], [r, 10, "$#,##0"], [r, 11, "$#,##0"]);
  };
  groups.forEach(function (g) { sumRow(g, retention.byGroup[g]); });
  if (retention.models && retention.models.length) sumRow("All groups", { models: retention.models, history: retention.history, team2026: retention.team2026 });
  add([]);
  groups.forEach(function (g) {
    const d = retention.byGroup[g];
    heads.push(add([g, "Forecast $ (full)", "Weighted $", "Gross retention (full)", "Gross retention (weighted)", "Net retention (weighted)", "Confirmed only (gross)"]));
    d.models.forEach(function (m) {
      const r = add([m.name, m.fullNet, m.weightedNet, m.fullGrossPct, m.weightedGrossPct, m.weightedNetPct, m.confirmedGrossPct]);
      fmt.push([r, 2, "$#,##0"], [r, 3, "$#,##0"], [r, 4, "0.0%"], [r, 5, "0.0%"], [r, 6, "0.0%"], [r, 7, "0.0%"]);
    });
    add(["Baseline $ " + Math.round(d.models[0].baseline).toLocaleString()]);
    if ((d.history || []).length || d.team2026) {
      heads.push(add(["Actual retention (raw Tableau)", "Earlier-year $", "Gross $ retention", "Net $ retention", "Logo retention", "Accounts"]));
      (d.history || []).forEach(function (h) {
        const r = add([h.label, h.baseline, h.grossPct, h.netPct, h.logoPct, h.accounts]);
        fmt.push([r, 2, "$#,##0"], [r, 3, "0.0%"], [r, 4, "0.0%"], [r, 5, "0.0%"], [r, 6, "#,##0"]);
      });
      if (d.team2026) {
        const r = add(["2026 team forecast, system-forecast lines only", d.team2026.baseline, d.team2026.pct]);
        fmt.push([r, 2, "$#,##0"], [r, 3, "0.0%"]);
      }
    }
    add([]);
  });
  const w = rows.reduce(function (m, r) { return Math.max(m, r.length); }, ncol);
  rows.forEach(function (r) { while (r.length < w) r.push(""); });
  sh.getRange(1, 1, rows.length, w).setValues(rows);
  try { sh.getRange(1, 1, rows.length, w).setNumberFormat("General"); } catch (e) { /* formats already cleared */ }
  // ---- the period picker and the by-quarter grids: the same method as the Dashboard (Bridge Data: baseline sits in its own month, forecast in its forecast month), current model only ----
  const year = cfg.FORECAST_YEAR, BD = "'" + cfg.SHEETS.BRIDGE_DATA + "'!";
  const periods = [["Full year " + year, new Date(year, 0, 1), new Date(year, 11, 1)]];
  for (let q = 0; q < 4; q++) periods.push(["Q" + (q + 1) + " " + year, new Date(year, q * 3, 1), new Date(year, q * 3 + 2, 1)]);
  for (let m = 0; m < 12; m++) periods.push(["Month: " + FY27_MONTH_LABELS[m] + " " + year, new Date(year, m, 1), new Date(year, m, 1)]);
  sh.getRange("M2").setValue("Period helper (do not edit)");
  sh.getRange("M3:M4").setValues([["Start"], ["End"]]);
  sh.getRange("N3").setFormula("=VLOOKUP($B$3,$M$9:$O$" + (8 + periods.length) + ",2,FALSE)");
  sh.getRange("N4").setFormula("=VLOOKUP($B$3,$M$9:$O$" + (8 + periods.length) + ",3,FALSE)");
  sh.getRange("M8:O8").setValues([["Period", "Start", "End"]]);
  sh.getRange(9, 13, periods.length, 1).setNumberFormat("@");
  sh.getRange(9, 13, periods.length, 3).setValues(periods);
  sh.getRange(9, 14, periods.length, 2).setNumberFormat("mmm-yy");
  sh.getRange("N3:N4").setNumberFormat("mmm-yy");
  sh.hideColumns(13, 3);
  const r0 = reserveStart;
  sh.getRange(r0, 1).setValue("Forecast period").setFontWeight("bold");
  sh.getRange(r0, 2).setNumberFormat("@");
  sh.getRange(r0, 2).setValue(periods.some(function (x) { return x[0] === keepPeriod; }) ? keepPeriod : periods[0][0]).setBackground("#FFF2CC").setFontWeight("bold");
  sh.getRange(r0, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(sh.getRange(9, 13, periods.length, 1), true).setAllowInvalid(false).build());
  sh.getRange(r0, 3).setValue("<- pick a quarter or a month: the table below follows it; the grids under it show every quarter at once.").setFontColor("#888888").setFontSize(9);
  sh.getRange(r0 + 1, 1).setValue("Same method as the Dashboard. Baseline = what renewed in the period (in its baseline month); amounts = the forecast in its forecast month. Current model only; the model comparison and the actual history further down are for the full year.").setFontColor("#888888").setFontSize(9);
  // dim = the extra criteria that pick the rows (a group, a group + product, or nothing for "all")
  const fx = function (dim, lo, hi, kind) {
    const per = BD + "$A:$A,\">=\"&" + lo + "," + BD + "$A:$A,\"<=\"&" + hi + (dim ? "," + dim : "");
    const S = function (extra) { return "SUMIFS(" + BD + "$D:$D," + (extra ? extra + "," : "") + per + ")"; };
    const base = S(BD + "$C:$C,\"Baseline\""), wtd = S(""), rw = S(BD + "$C:$C,\"Risk weighting\"");
    const tied = S(BD + "$M:$M,\"Yes\""), tiedRw = S(BD + "$M:$M,\"Yes\"," + BD + "$C:$C,\"Risk weighting\"");
    const newS = S(BD + "$I:$I,\"New Logo\"") + "+" + S(BD + "$I:$I,\"Cross Sell\"");
    if (kind === "base") return "=" + base;
    if (kind === "full") return "=" + wtd + "-" + rw;
    if (kind === "wtd") return "=" + wtd;
    if (kind === "grossFull") return "=IFERROR((" + tied + "-" + tiedRw + ")/" + base + ",\"\")";
    if (kind === "grossWtd") return "=IFERROR(" + tied + "/" + base + ",\"\")";
    if (kind === "net") return "=IFERROR((" + wtd + "-(" + newS + "))/" + base + ",\"\")";
    return "=" + newS;                                                   // "new"
  };
  const grpDim = function (row, wg) { return wg ? BD + "$E:$E,$A" + row : ""; };
  const labels = groups.concat(["All groups"]);
  const pHdr = r0 + 2;
  sh.getRange(pHdr, 1, 1, 8).setValues([["Product group", "Baseline $", "Forecast $ (full value)", "Weighted $", "Gross retention (full value)", "Gross retention (weighted)", "Net retention excl. new sales (weighted)", "New sales (weighted $)"]]);
  sh.getRange(pHdr + 1, 1, labels.length, 1).setValues(labels.map(function (l) { return [l]; }));
  sh.getRange(pHdr + 1, 2, labels.length, 7).setFormulas(labels.map(function (l, i) {
    const row = pHdr + 1 + i, wg = i < groups.length;
    return ["base", "full", "wtd", "grossFull", "grossWtd", "net", "new"].map(function (k) { return fx(grpDim(row, wg), "$N$3", "$N$4", k); });
  }));
  sh.getRange(pHdr + 1, 2, labels.length, 1).setNumberFormat("$#,##0"); sh.getRange(pHdr + 1, 3, labels.length, 2).setNumberFormat("$#,##0");
  sh.getRange(pHdr + 1, 5, labels.length, 3).setNumberFormat("0.0%"); sh.getRange(pHdr + 1, 8, labels.length, 1).setNumberFormat("$#,##0");
  sh.getRange(pHdr + labels.length, 1, 1, 8).setFontWeight("bold").setBackground("#F3F6FB");
  const gridHeads = [pHdr];
  const qCols = [["Q1 " + year, 1, 3], ["Q2 " + year, 4, 6], ["Q3 " + year, 7, 9], ["Q4 " + year, 10, 12], ["Full year " + year, 1, 12]];
  [["By quarter: baseline $", "base", "$#,##0"], ["By quarter: gross retention (weighted)", "grossWtd", "0.0%"], ["By quarter: gross retention (full value)", "grossFull", "0.0%"], ["By quarter: net retention excl. new sales (weighted)", "net", "0.0%"]].forEach(function (g, gi) {
    const t = pHdr + labels.length + 2 + gi * gridRows;
    sh.getRange(t, 1).setValue(g[0]).setFontWeight("bold");
    sh.getRange(t + 1, 1, 1, 6).setValues([["Product group"].concat(qCols.map(function (c) { return c[0]; }))]);
    gridHeads.push(t + 1);
    sh.getRange(t + 2, 1, labels.length, 1).setValues(labels.map(function (l) { return [l]; }));
    sh.getRange(t + 2, 2, labels.length, 5).setFormulas(labels.map(function (l, i) {
      const row = t + 2 + i, wg = i < groups.length;
      return qCols.map(function (c) { return fx(grpDim(row, wg), "DATE(" + year + "," + c[1] + ",1)", "DATE(" + year + "," + c[2] + ",1)", g[1]); });
    }));
    sh.getRange(t + 2, 2, labels.length, 5).setNumberFormat(g[2]);
    sh.getRange(t + 1 + labels.length, 1, 1, 6).setFontWeight("bold").setBackground("#F3F6FB");
  });
  // ---- the product table: main products with their individual products under them (a pivot table that follows the Forecast period above) ----
  const dr = pHdr + labels.length + 2 + gridCount * gridRows;
  const dHdr = dr + 2, dFirst = dr + 3;
  sh.getRange(dr, 1).setValue("Products, rolled up under their main product (follows the Forecast period above)").setFontWeight("bold");
  sh.getRange(dr + 1, 1).setValue("Click the + beside a main product to open its individual products (lengths, billing versions); the main line is the total of what is under it. Clients = distinct accounts with a baseline last year / a forecast in the period. Which main product a name rolls up under is on the 'Product Rollup' tab: type there to change it.").setFontColor("#888888").setFontSize(9);
  const PH = ["Product", "Clients (forecast)", "Clients (last year)", "Baseline $", "Forecast $ (full value)", "Weighted $", "Gross retention (weighted)", "Net retention excl. new sales (weighted)", "New sales (weighted $)"];
  sh.getRange(dHdr, 1, 1, PH.length).setValues([PH]);
  const per = BD + "$A:$A,\">=\"&$N$3," + BD + "$A:$A,\"<=\"&$N$4";
  const cl = function (kind, r, p) {
    return "=IFERROR(ROWS(UNIQUE(FILTER(" + BD + "$X$2:$X," + BD + "$W$2:$W=\"" + kind + "\"," + BD + "$Z$2:$Z=$P" + r + (p.main ? "," + BD + "$Y$2:$Y=$Q" + r : "") + (p.child ? "," + BD + "$AB$2:$AB=$R" + r : "") + "," + BD + "$V$2:$V>=$N$3," + BD + "$V$2:$V<=$N$4))),0)";
  };
  const dim = function (r, p) { return BD + "$E:$E,$P" + r + (p.main ? "," + BD + "$R:$R,$Q" + r : "") + (p.child ? "," + BD + "$Q:$Q,$R" + r : ""); };
  const sumIf = function (r, p, extra) { return "SUMIFS(" + BD + "$D:$D," + dim(r, p) + "," + per + (extra ? "," + extra : "") + ")"; };
  const pvBlock = [], helpBlock = [], pvFmt = [], pvBold = [], pvGroupRows = [];
  const plan = FY27_pivotPlan_(result && result.productRollup, groups);
  plan.forEach(function (x, i) {
    const r = dFirst + i;
    const row = ["", "", "", "", "", "", "", "", ""], help = ["", "", "", "", "", ""];
    row[0] = x.label;
    if (x.type === "title") { pvBold.push([r, 9, "#E7EDF6"]); }
    else {
      help[0] = x.group; help[1] = x.main || ""; help[2] = x.child ? x.product : "";
      const p = { main: x.type !== "total", child: x.type === "child" || x.type === "leaf" };
      if (x.type === "main" && x.kids > 0) {                       // a main line with products under it: the total of those lines
        const k1 = r + 1, k2 = r + x.kids;
        row[3] = "=SUM(D" + k1 + ":D" + k2 + ")"; row[5] = "=SUM(F" + k1 + ":F" + k2 + ")";
        help[3] = "=SUM(S" + k1 + ":S" + k2 + ")"; help[4] = "=SUM(T" + k1 + ":T" + k2 + ")"; help[5] = "=SUM(U" + k1 + ":U" + k2 + ")";
        pvGroupRows.push([k1, x.kids]);
        pvBold.push([r, 9, "#F3F6FB"]);
      } else if (x.type === "total") {
        const lines = x.mainIdx.map(function (ix) { return dFirst + ix; });
        row[3] = "=" + lines.map(function (m) { return "D" + m; }).join("+"); row[5] = "=" + lines.map(function (m) { return "F" + m; }).join("+");
        help[3] = "=" + lines.map(function (m) { return "S" + m; }).join("+"); help[4] = "=" + lines.map(function (m) { return "T" + m; }).join("+"); help[5] = "=" + lines.map(function (m) { return "U" + m; }).join("+");
        pvBold.push([r, 9, "#E7EDF6"]);
      } else {                                                      // one individual product (or a main product that is just one product)
        row[3] = "=" + sumIf(r, p, BD + "$C:$C,\"Baseline\""); row[5] = "=" + sumIf(r, p, "");
        help[3] = "=" + sumIf(r, p, BD + "$M:$M,\"Yes\""); help[4] = "=" + sumIf(r, p, BD + "$C:$C,\"Risk weighting\"");
        help[5] = "=" + sumIf(r, p, BD + "$I:$I,\"New Logo\"") + "+" + sumIf(r, p, BD + "$I:$I,\"Cross Sell\"");
        if (x.type === "leaf") pvBold.push([r, 9, "#F3F6FB"]);
      }
      const cp = x.type === "total" ? { main: false, child: false } : { main: true, child: x.type === "child" || x.type === "leaf" };
      row[1] = cl("Forecast", r, cp); row[2] = cl("Baseline", r, cp);
      row[4] = "=F" + r + "-T" + r; row[6] = "=IFERROR(S" + r + "/D" + r + ",\"\")"; row[7] = "=IFERROR((F" + r + "-U" + r + ")/D" + r + ",\"\")"; row[8] = "=U" + r;
      pvFmt.push([r, 2, "#,##0"], [r, 3, "#,##0"], [r, 4, "$#,##0"], [r, 5, "$#,##0"], [r, 6, "$#,##0"], [r, 7, "0.0%"], [r, 8, "0.0%"], [r, 9, "$#,##0"]);
      if (x.type === "child") pvFmt.push([r, 1, "\"      \"@"]);
    }
    pvBlock.push(row); helpBlock.push(help);
  });
  if (plan.length) {
    // names and the helper text go in as values (setFormulas would read "NCLEX RN - Prep Select" as a formula); only the "=..." cells are formulas
    sh.getRange(dFirst, 1, plan.length, 1).setValues(pvBlock.map(function (r) { return [r[0]]; }));
    sh.getRange(dFirst, 2, plan.length, 8).setFormulas(pvBlock.map(function (r) { return r.slice(1); }));
    sh.getRange(dFirst, 16, plan.length, 3).setValues(helpBlock.map(function (r) { return r.slice(0, 3); }));
    sh.getRange(dFirst, 19, plan.length, 3).setFormulas(helpBlock.map(function (r) { return r.slice(3); }));
    sh.hideColumns(16, 6);
    pvBold.forEach(function (b) { sh.getRange(b[0], 1, 1, b[1]).setFontWeight("bold").setBackground(b[2]); });
    pvGroupRows.forEach(function (g) { try { sh.getRange(g[0], 1, g[1], 1).shiftRowGroupDepth(1); } catch (e) { /* groups are a convenience */ } });
    pvFmt.forEach(function (f) { fmt.push(f); });
    try { sh.setRowGroupControlPosition(SpreadsheetApp.GroupControlTogglePosition.BEFORE); sh.collapseAllRowGroups(); } catch (e) { /* older Sheets */ }
  }
  gridHeads.push(dHdr);
  FY27_applyFormats_(sh, fmt);
  sh.getRange(1, 1).setFontWeight("bold").setFontSize(14);
  FY27_styleRows_(sh, heads, w, "#E7EDF6");
  gridHeads.forEach(function (r) { sh.getRange(r, 1, 1, r === dHdr ? 9 : (r === pHdr ? 8 : 6)).setFontWeight("bold").setBackground("#E7EDF6").setWrap(true); });
  sh.setColumnWidth(1, 430);
  if (w > 1) sh.setColumnWidths(2, w - 1, 125);
  sh.setFrozenRows(0);
}

/* ---------------- iHP Active Accounts tab ---------------- */

/**
 * Paste the maintained iHP account list here (the main tab of the iHP Account Database: keep its header row; it needs "Account", "Student Org Account ID"
 * and "Business Org Account ID"). Once it has rows, iHP lines for accounts that are not on it are ignored completely. Empty = no filtering.
 */
function FY27_ensureIhpSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(FY27_CFG.SHEETS.IHP_ACTIVE);
  if (!sh) {
    sh = ss.insertSheet(FY27_CFG.SHEETS.IHP_ACTIVE);
    sh.getRange(1, 1, 1, 3).setValues([["Account", "Student Org Account ID", "Business Org Account ID"]]);
    sh.getRange(1, 1, 1, 3).setFontWeight("bold").setBackground("#FFF2CC");
    sh.setFrozenRows(1);
    sh.getRange(1, 1).setNote("Paste the active iHP account list here (the main tab of the iHP Account Database, header row included). Empty tab = no filtering. iHP lines for accounts not on this list are ignored.");
  }
  return sh;
}

/**
 * The iHP list's account name is a link to the Salesforce record. Read the link behind each name and keep its account ID on the row
 * ("Account Link"), so a name that is not spelled like the data still matches by ID. Never fails the build.
 */
function FY27_addLinkIds_(sh, rows) {
  try {
    const lastRow = sh.getLastRow(), lastCol = sh.getLastColumn();
    if (lastRow < 2 || lastCol < 1) return;
    const hdr = sh.getRange(1, 1, 1, lastCol).getValues()[0];
    let c = -1; hdr.forEach(function (h, i) { if (c < 0 && String(h).trim() === "Account") c = i + 1; });
    if (c < 0) return;
    const rich = sh.getRange(2, c, lastRow - 1, 1).getRichTextValues();
    rows.forEach(function (r) {
      const rt = rich[r.__row - 2] && rich[r.__row - 2][0];
      if (!rt) return;
      let url = rt.getLinkUrl() || "";
      if (!url && rt.getRuns) rt.getRuns().forEach(function (run) { if (!url && run.getLinkUrl()) url = run.getLinkUrl(); });
      if (url) r["Account Link"] = url;
    });
  } catch (err) { /* links are a bonus; names and IDs still match */ }
}

/* ---------------- Prior Loss List / Prior Loss Check ---------------- */

/** Paste last year's lost-accounts list here (header row included; needs "Account Name", and uses Baseline Amount, Latest Comment, Outreach Status, Q3 First Loss, Current CSM when present). */
function FY27_ensurePriorLossSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(FY27_CFG.SHEETS.PRIOR_LOSS_LIST);
  if (!sh) {
    sh = ss.insertSheet(FY27_CFG.SHEETS.PRIOR_LOSS_LIST);
    const hdr = ["Account Name", "Baseline Amount", "Outreach Status", "Latest Comment", "Q3 First Loss", "Current CSM"];
    sh.getRange(1, 1, 1, hdr.length).setValues([hdr]);
    sh.getRange(1, 1, 1, hdr.length).setFontWeight("bold").setBackground("#FFF2CC");
    sh.setFrozenRows(1);
    sh.getRange(1, 1).setNote("Paste last year's lost-accounts list here (your Detail5 tab, header row included). One row per lost line is fine. The 'Prior Loss Check' tab then shows which of these accounts still carry forecast. Nothing here changes the forecast.");
  }
  return sh;
}

/**
 * Callout tab: accounts from the prior-year lost list that the forecast still carries (check them), the ones it agrees on, and the ones with no baseline.
 * Type a Review note on a row to mark it checked; notes are kept across rebuilds (matched on the account name) and move the row to "Reviewed". Changes no forecast number.
 */
function FY27_writePriorLossCheck_(ss, lossRows, lines) {
  const cfg = FY27_CFG;
  const sh = ss.getSheetByName(cfg.SHEETS.PRIOR_LOSS_CHECK) || ss.insertSheet(cfg.SHEETS.PRIOR_LOSS_CHECK);
  const HEADERS = ["Status", "Account", "Your lost lines", "Your lost baseline $", "Your outreach status", "Q3 first loss", "Your comment",
    "FY" + cfg.FORECAST_YEAR + " baseline $", "FY" + cfg.FORECAST_YEAR + " forecast $", "FY" + cfg.FORECAST_YEAR + " weighted $", "Rating", "CSM", "Review note"];
  const HEADER_ROW = 5;
  // keep the notes typed on the last build
  const notes = {};
  try {
    const old = sh.getDataRange().getValues();
    let hr = -1;
    for (let i = 0; i < old.length && hr < 0; i++) if (String(old[i][0]).trim() === "Status" && String(old[i][1]).trim() === "Account") hr = i;
    if (hr >= 0) {
      const nc = old[hr].map(function (h) { return String(h).trim(); }).indexOf("Review note");
      if (nc >= 0) for (let i = hr + 1; i < old.length; i++) { const k = FY27_nameKey_(old[i][1]), n = FY27_str_(old[i][nc]); if (k && n) notes[k] = n; }
    }
  } catch (e) { /* first build: no notes yet */ }

  const listHasRows = (lossRows || []).some(function (r) { return FY27_str_(FY27_pick_(r, ["Account Name", "Account"])); });
  const res = FY27_priorLossCheck_(lossRows, lines, notes);
  const t = res.totals;
  const existingFilter = sh.getFilter && sh.getFilter();
  if (existingFilter) existingFilter.remove();
  sh.clear();
  const money = function (n) { return "$" + Math.round(n).toLocaleString("en-US"); };
  const width = HEADERS.length;
  const pad = function (r) { while (r.length < width) r.push(""); return r; };
  const top = [
    pad(["Prior-year loss check"]),
    pad(["Accounts on your '" + cfg.SHEETS.PRIOR_LOSS_LIST + "' tab (last year's lost list) set against the FY" + cfg.FORECAST_YEAR + " forecast, matched on account name. A callout list only: no forecast number changes. Rating is the Salesforce health color (Red / Yellow / Gray / Green); a Red rating usually means the account is at risk but still here. Type a Review note on a row to mark it checked (kept across refreshes). To take an account out of the forecast, tag it on Baseline Tags or the CSM tab."]),
    pad(listHasRows
      ? [t.check + " accounts still forecasting (" + money(t.checkWeighted) + " weighted, " + money(t.checkForecast) + " full value) | " + t.reviewed + " reviewed (" + money(t.reviewedWeighted) + " weighted) | " + t.zeroed + " zeroed in the forecast (" + money(t.zeroedBaseline) + " of FY" + cfg.FORECAST_YEAR + " baseline) | " + t.notIn + " not in the FY" + cfg.FORECAST_YEAR + " baseline (no " + (cfg.FORECAST_YEAR - 1) + " bookings)"]
      : ["Paste last year's lost-accounts list on the '" + cfg.SHEETS.PRIOR_LOSS_LIST + "' tab (header row included), then refresh."]),
    pad([])
  ];
  const body = res.rows.map(function (r) {
    return [r.status, r.account, r.lossLines, r.lossBaseline, r.outreach, r.q3 ? "Yes" : "", r.comment, r.fyBaseline, r.fyForecast, r.fyWeighted, r.rating, r.csm, r.note];
  });
  const out = top.concat([HEADERS], body);
  sh.getRange(1, 1, out.length, width).setValues(out);
  sh.setFrozenRows(HEADER_ROW);
  sh.getRange(1, 1).setFontWeight("bold").setFontSize(14);
  sh.getRange(HEADER_ROW, 1, 1, width).setFontWeight("bold").setBackground("#E7EDF6");
  if (body.length) {
    const first = HEADER_ROW + 1, n = body.length;
    [4, 8, 9, 10].forEach(function (c) { sh.getRange(first, c, n, 1).setNumberFormat("$#,##0"); });
    sh.getRange(first, 7, n, 1).setWrap(true);
    sh.getRange(first, width, n, 1).setBackground("#FFF2CC");
    sh.getRange(HEADER_ROW, 1, n + 1, width).createFilter();
  }
  sh.setColumnWidth(1, 160); sh.setColumnWidth(2, 260); sh.setColumnWidth(7, 380); sh.setColumnWidth(width, 260);
}

/* ---------------- Account Merges tab ---------------- */

const FY27_MERGE_HEADER = ["From ID", "Into ID", "Comment", "Status", "Count as separate logo?", "Logo count used"];

/**
 * "Count this ID as that account": one row per duplicate. From ID / Into ID can each be a Full ID or a Student Org (Billing) ID.
 * Applied at the start of every refresh, to every input tab, so the two IDs become one account everywhere (baseline, OTC, overrides, manual lines).
 */
function FY27_ensureMergeSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(FY27_CFG.SHEETS.MERGES);
  if (!sh) sh = ss.insertSheet(FY27_CFG.SHEETS.MERGES);
  const cur = sh.getRange(1, 1, 1, FY27_MERGE_HEADER.length).getValues()[0];
  if (!FY27_MERGE_HEADER.every(function (h, i) { return cur[i] === h; })) sh.getRange(1, 1, 1, FY27_MERGE_HEADER.length).setValues([FY27_MERGE_HEADER]);
  sh.getRange(1, 1, 1, FY27_MERGE_HEADER.length).setFontWeight("bold").setBackground("#FFF2CC");
  sh.setFrozenRows(1);
  sh.setColumnWidth(1, 190); sh.setColumnWidth(2, 190); sh.setColumnWidth(3, 300); sh.setColumnWidth(4, 360); sh.setColumnWidth(5, 150); sh.setColumnWidth(6, 420);
  sh.getRange(1, 5).setBackground("#FFD966");
  sh.getRange(1, 6).setBackground("#E7EDF6");
  sh.getRange(2, 5, 1000, 1).setBackground("#FFF2CC").setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["Yes", "No"], true).setAllowInvalid(false).build());
  sh.getRange(1, 5).setNote("Does the merged-away ID count as a logo that consolidated into the main account (shown in parentheses on the dashboard's Retained logos tile)? Leave blank for the automatic rule: an ID in the AXXXXXX form is admissions dollars that stay with the account (No), any other ID was its own account (Yes). Pick Yes or No to override. Only the tab owner should change this: it affects logo counts used for compensation.");
  sh.getRange(1, 6).setNote("What the last refresh used for this row, and why. Calculated; do not type here.");
  sh.getRange(1, 1).setNote("The duplicate ID (the extra Billing ID / Full ID). Copy it from the Tableau or CSM Forecast tab.");
  sh.getRange(1, 2).setNote("The account it should be counted as (the main one). Its name, CSM and rating are used for every row of the From ID.");
  return sh;
}

function FY27_writeMergeStatus_(sh, results) {
  (results || []).forEach(function (r) { if (r.row) { sh.getRange(r.row, 4).setValue(r.status); sh.getRange(r.row, 6).setValue(r.logo || ""); } });
}


/* ---------------- Product Rollup tab: which main product each individual product sits under ---------------- */

const FY27_ROLLUP_HEADER = ["Product Group", "Product (as in the data)", "Rolls up to (automatic)", "Your roll-up (type to override)", "Used"];

/** Every product name in the forecast, the main product it rolls up under, and a yellow column to type a different one. The product tables on Retention by Group follow it at the next refresh. */
function FY27_ensureRollupSheet_() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(FY27_CFG.SHEETS.PRODUCT_ROLLUP) || ss.insertSheet(FY27_CFG.SHEETS.PRODUCT_ROLLUP);
  const cur = sh.getRange(1, 1, 1, FY27_ROLLUP_HEADER.length).getValues()[0];
  if (!FY27_ROLLUP_HEADER.every(function (h, i) { return cur[i] === h; })) sh.getRange(1, 1, 1, FY27_ROLLUP_HEADER.length).setValues([FY27_ROLLUP_HEADER]);
  sh.getRange(1, 1, 1, FY27_ROLLUP_HEADER.length).setFontWeight("bold").setBackground("#E7EDF6");
  sh.getRange(1, 4).setBackground("#FFD966");
  sh.setFrozenRows(1);
  FY27_setWidths_(sh, [170, 420, 300, 300, 300]);
  sh.getRange(1, 4).setNote("Type the main product this product should roll up under (for example the product name on the Product Description Repository). Blank = the automatic one. Applied at the next refresh. Type the same text on every product that belongs together.");
  return sh;
}

/** Rewrite the tab from the names in the data, keeping every override typed in column D (one whose product is no longer in the data stays at the bottom). */
function FY27_writeProductRollup_(sh, names, existingRows) {
  const keep = {};
  (existingRows || []).forEach(function (r) {
    const to = FY27_str_(r["Your roll-up (type to override)"]);
    if (to !== "") keep[FY27_str_(r["Product Group"]).toLowerCase() + "|" + FY27_str_(r["Product (as in the data)"]).toLowerCase()] = { group: r["Product Group"], product: r["Product (as in the data)"], to: to };
  });
  const out = [], used = {};
  (names || []).forEach(function (n) {
    const k = n.group.toLowerCase() + "|" + n.product.toLowerCase(), o = keep[k];
    used[k] = true;
    out.push([n.group, n.product, n.auto, o ? o.to : "", o ? o.to : n.auto]);
  });
  Object.keys(keep).forEach(function (k) { if (!used[k]) out.push([keep[k].group, keep[k].product, "(not in the current data)", keep[k].to, keep[k].to]); });
  const last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, FY27_ROLLUP_HEADER.length).clearContent();
  if (out.length) {
    sh.getRange(2, 1, out.length, FY27_ROLLUP_HEADER.length).setValues(out);
    sh.getRange(2, 4, out.length, 1).setBackground("#FFF2CC");
  }
  return out.length;
}

/* ---------------- Read Me tab ---------------- */

function FY27_ensureReadMe_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(FY27_CFG.SHEETS.README);
  const fresh = !sh;
  if (!sh) sh = ss.insertSheet(FY27_CFG.SHEETS.README);
  sh.clear();
  const lines = FY27_readmeLines_(FY27_CFG);
  sh.getRange(1, 1, lines.length, 1).setValues(lines);
  sh.setColumnWidth(1, 900);
  sh.getRange(1, 1, lines.length, 1).setWrap(true);
  lines.forEach(function (l, i) {
    if (l[0] && l[0] === l[0].toUpperCase() && /[A-Z]/.test(l[0])) sh.getRange(i + 1, 1).setFontWeight("bold").setBackground("#E7EDF6");
  });
  sh.getRange(1, 1).setFontSize(14);
  if (fresh) { ss.setActiveSheet(sh); ss.moveActiveSheet(1); }
  return sh;
}

/* ---------------- CSM Forecast tab ---------------- */

/** The tab CSMs work in: filter to your accounts, change the yellow cells. Everything else is calculated and protected with a warning. */
/** The twelve months of the forecast year as real dates (shown mmm-yy) on a hidden helper tab; returns that range for a dropdown rule (null if the tab cannot be made). */
function FY27_ensureMonthList_(ss) {
  const cfg = FY27_CFG, year = cfg.FORECAST_YEAR;
  const sh = ss.getSheetByName(cfg.SHEETS.LISTS) || ss.insertSheet(cfg.SHEETS.LISTS);
  const vals = []; for (let m = 1; m <= 12; m++) vals.push([FY27_monthToDate_(year + "-" + (m < 10 ? "0" : "") + m)]);
  sh.getRange(1, 1).setValue("Forecast months (helper for the Override Month dropdown on the CSM tab; do not edit)");
  sh.getRange(2, 1, 12, 1).setValues(vals).setNumberFormat("mmm-yy");
  try { if (sh.hideSheet) sh.hideSheet(); } catch (e) { /* stays visible */ }
  return sh.getRange(2, 1, 12, 1);
}

function FY27_writeCsmSheet_(ss, lines, overrideRows, status) {
  const cfg = FY27_CFG;
  const sh = ss.getSheetByName(cfg.SHEETS.CSM) || ss.insertSheet(cfg.SHEETS.CSM);
  const existingFilter = sh.getFilter();
  if (existingFilter) existingFilter.remove();
  FY27_clearSheet_(sh, true);
  const headers = FY27_csmHeaders_();
  const rows = FY27_csmRows_(lines, overrideRows, status);
  const colOf = function (h) { return headers.indexOf(h) + 1; };
  const L = function (c) { return String.fromCharCode(64 + c); };       // column letter (the tab stays well under 26 columns of formulas)
  const editable = FY27_CSM_INPUTS;
  const monthCols = [colOf("Baseline Month"), colOf("Forecast Month"), colOf("Calc: Month")];
  const out = [headers];
  rows.forEach(function (r) {
    const x = r.slice();
    monthCols.forEach(function (c) { x[c - 1] = x[c - 1] ? FY27_monthToDate_(FY27_monthKey_(x[c - 1])) : ""; });
    out.push(x);
  });
  FY27_mark_("CSM tab: clear + build");
  sh.getRange(1, 1, out.length, headers.length).setValues(out);
  FY27_mark_("CSM tab: write values");
  sh.setFrozenRows(1); sh.setFrozenColumns(2);
  const n = Math.max(rows.length, 1);
  // Forecast Quarter follows the Forecast Month cell, so it moves when a CSM types a different month (and works in a copy of the tab without the script)
  if (rows.length) {
    const mc = L(colOf("Forecast Month"));
    const qf = [];
    for (let i = 0; i < rows.length; i++) qf.push(["=IF(" + mc + (i + 2) + "=\"\",\"\",\"Q\"&ROUNDUP(MONTH(" + mc + (i + 2) + ")/3,0)&\" \"&YEAR(" + mc + (i + 2) + "))"]);
    sh.getRange(2, colOf("Forecast Quarter"), rows.length, 1).setFormulas(qf);
  }
  // header: calculated = blue-grey, editable = yellow. Body: editable cells are the same light yellow everywhere.
  sh.getRange(1, 1, 1, headers.length).setFontWeight("bold").setBackground("#E7EDF6").setWrap(true);
  FY27_markInputColumns_(sh, editable.map(colOf), n);
  FY27_formatColumns_(sh, 2, n, [["Baseline Month", "mmm-yy"], ["Forecast Month", "mmm-yy"], ["Calc: Month", "mmm-yy"], ["Baseline $", "$#,##0"], ["Forecast $", "$#,##0"], ["Weighted $", "$#,##0"],
    ["Calc: Amount", "$#,##0"], ["Price Per Student", "$#,##0"], ["Weight", "0%"]].map(function (p) { return [colOf(p[0]), p[1]]; }));
  // widths sized so everything a CSM reads or edits fits a laptop screen at 100%
  const widths = { "CSM": 90, "Account Name": 190, "Product Group": 105, "Product Name": 150, "Baseline Month": 66, "Baseline $": 72, "Forecast Month": 70, "Forecast Quarter": 66, "Forecast $": 78,
    "Weighted $": 75, "Forecast Category": 108, "Not Expected Reason": 112, "Roster Stage": 98, "Comment": 170, "Saved?": 110, "Why (flags)": 340, "Line Key": 60,
    "Rating": 60, "Timing vs Baseline": 90, "Full ID": 150, "Student Org ID": 150, "Source": 100, "Booking Type": 110, "Cohort Names": 220, "Cohort Codes": 140, "Est. Students": 80,
    "Price Per Student": 90, "Prior-Year Cohorts": 200, "Contract End": 90, "Weight": 60, "Weight Basis": 200 };
  FY27_setWidths_(sh, headers.map(function (h) { return widths[h] || 90; }));
  // dropdowns on the editable text columns
  const dd = function (h, list) {
    FY27_tableSafe_(sh, function () { sh.getRange(2, colOf(h), n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(false).build()); });
  };
  dd("Forecast Category", cfg.CATEGORIES); dd("Not Expected Reason", cfg.NOT_EXPECTED_REASONS); dd("Roster Stage", cfg.ROSTER_STAGES);
  // Forecast Month: a dropdown of the twelve months of the forecast year. The list is real dates in a hidden helper tab, so the cells (dates shown as mmm-yy) match it by value
  const monthList = FY27_ensureMonthList_(ss);
  if (monthList) FY27_tableSafe_(sh, function () {
    sh.getRange(2, colOf("Forecast Month"), n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(monthList, true).setAllowInvalid(false)
      .setHelpText("Pick the month from the list (" + cfg.FORECAST_YEAR + ").").build());
  });
  // CSM: a dropdown of the CSMs on the tab, but any name can be typed (a name not on the list is accepted with a warning)
  const csmNames = Object.keys(lines.reduce(function (m, x) { if (x.csm) m[x.csm] = true; return m; }, {})).sort();
  if (csmNames.length) FY27_tableSafe_(sh, function () { sh.getRange(2, colOf("CSM"), n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(csmNames, true).setAllowInvalid(true).build()); });
  // formatting rules: a cell the CSM changed turns orange; the category is shown by font colour (never fill - fill means "editable")
  const rules = [];
  FY27_CSM_EDITS.forEach(function (x) {
    const vis = colOf(x[0]), calc = colOf(x[2]);
    rules.push(SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied("=AND(" + L(vis) + "2<>\"\"," + L(vis) + "2<>" + L(calc) + "2)").setBackground("#F6B26B").setRanges([sh.getRange(2, vis, n, 1)]).build());
  });
  const catRange = sh.getRange(2, colOf("Forecast Category"), n, 1);
  const txt = function (text, color) { return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(text).setFontColor(color).setBold(true).setRanges([catRange]).build(); };
  rules.push(txt("Captured", "#274E13"), txt("At Risk", "#990000"), txt("Pending Contract", "#1155CC"), txt("Not Expected", "#666666"));
  sh.setConditionalFormatRules(rules);
  // filter on the header row so a CSM can pick their own name
  sh.getRange(1, 1, out.length, headers.length).createFilter();
  // everything that is not editable warns before it is changed
  FY27_mark_("CSM tab: formats, dropdowns, rules, filter");
  FY27_protectCalc_(sh, editable.map(function (h) { return FY27_a1_(2, colOf(h)) + ":" + FY27_a1_(n + 1, colOf(h)); }));
  sh.hideColumns(colOf("Line Key")); [colOf("Calc: CSM"), colOf("Calc: Month"), colOf("Calc: Amount"), colOf("Calc: Category"), colOf("Calc: Reason"), colOf("Calc: Stage")].forEach(function (c) { sh.hideColumns(c); });
  sh.getRange(2, colOf("Why (flags)"), n, 1).setWrap(true);
  // short notes on the headers
  const note = function (h, t) { sh.getRange(1, colOf(h)).setNote(t); };
  note("CSM", "YELLOW = you can type here. Type over the name when this line belongs to a different CSM than the account's (for example one account, a different CSM per product group). Applies to this line only, at the next refresh; the line then shows under the new CSM everywhere (Dashboard, Pending Contracts, filters). Type the old name back to undo.");
  note("Forecast Month", "YELLOW = pick from the dropdown. Only if it will book in a different month than shown. Saved as you pick, applied at the next refresh.");
  note("Forecast $", "YELLOW = you can type here. Only if the amount is wrong: this is the full value if it books (Weighted $ is the likelihood-adjusted number).");
  note("Forecast Category", "YELLOW = you can type here (dropdown). Change what the forecast says about this line.");
  note("Not Expected Reason", "YELLOW = you can type here (dropdown). Picking a reason sets the line to Not Expected ($0) at the next refresh, so you do not also need to change the category.");
  note("Roster Stage", "YELLOW = you can type here (dropdown).");
  note("Comment", "YELLOW = you can type here. Free text, saved with the line.");
  note("Forecast Quarter", "Calculated from Forecast Month (it changes if you type a different month).");
  note("Baseline Month", "The month of the booking this line is based on (last year's booking, from Tableau). Blank = no baseline (a new or extra cohort).");
  note("Weighted $", "Forecast $ x how likely this kind of line is to book. Add this column up for any total.");
  note("Full ID", "Copy this into the Manual Add-Ons or Account Merges tab.");
  note("Booking Type", "What kind of line this is: Renewal (baseline-backed), Rebooking (cohort code present), Roster Chasing (extra predicted cohort), New sale...");
  note("Saved?", "Shows when your last change was saved. Orange cells are the ones you changed.");
  return sh;
}

/** Read-only list of the adjustment lines that are left off the CSM tab (they are $0 and still counted in the baseline, Forecast tab, bridge and retention). */
function FY27_writeAdjustmentLines_(ss, lines) {
  const cfg = FY27_CFG;
  const sh = ss.getSheetByName(cfg.SHEETS.ADJUSTMENT_LINES) || ss.insertSheet(cfg.SHEETS.ADJUSTMENT_LINES);
  const existingFilter = sh.getFilter();
  if (existingFilter) existingFilter.remove();
  FY27_clearSheet_(sh, true);
  const a = FY27_adjustmentRows_(lines);
  if (!lines.length) {
    sh.getRange(1, 1).setValue(cfg.CSM_SHOW_ADJUSTMENTS ? "Adjustment lines are shown on the CSM tab (CSM_SHOW_ADJUSTMENTS is true in FY27Config.gs)." : "No adjustment lines in this refresh.");
    return sh;
  }
  const colOf = function (h) { return a.header.indexOf(h) + 1; };
  const out = [a.header];
  a.rows.forEach(function (r) { const x = r.slice(); const mc = colOf("Baseline Month") - 1; x[mc] = x[mc] ? FY27_monthToDate_(FY27_monthKey_(x[mc])) : ""; out.push(x); });
  sh.getRange(1, 1, out.length, a.header.length).setValues(out);
  sh.setFrozenRows(1); sh.setFrozenColumns(2);
  sh.getRange(1, 1, 1, a.header.length).setFontWeight("bold").setBackground("#E7EDF6").setWrap(true);
  FY27_formatColumns_(sh, 2, a.rows.length, [[colOf("Baseline Month"), "mmm-yy"], [colOf("Baseline $"), "$#,##0"]]);
  const widths = { "CSM": 110, "Account Name": 220, "Product Group": 110, "Product Name": 160, "Baseline Month": 70, "Baseline $": 80, "Type": 230, "Why (flags)": 420, "Rating": 60, "Full ID": 150, "Student Org ID": 150, "Line Key": 60 };
  FY27_setWidths_(sh, a.header.map(function (h) { return widths[h] || 90; }));
  sh.getRange(1, 1, out.length, a.header.length).createFilter();
  sh.hideColumns(colOf("Line Key"));
  FY27_protectCalc_(sh, []);
  sh.getRange(1, colOf("Baseline $")).setNote("These " + a.rows.length + " lines total $" + Math.round(a.total).toLocaleString() + " of baseline. They are counted in the baseline, the Forecast tab, the Dashboard bridge and retention, and forecast at $0. This tab is a list only; to treat one as a real booking, add it on Manual Add-Ons.");
  return sh;
}

/**
 * Runs when anyone edits the sheet (a simple trigger). When a CSM changes a yellow cell on the CSM tab, the change is written to the Overrides tab
 * straight away, so it survives refreshes and rebuilds.
 */
function onEdit(e) {
  try { FY27_onEdit_(e); }
  catch (err) { SpreadsheetApp.getActive().toast("Could not save that change: " + err.message, "FY27 Forecast", 8); }
}

/** Baseline Review edits (Baseline Tag / Comment) are written to the Baseline Tags store straight away. */
function FY27_onEditBaseline_(e, sh) {
  const lastCol = sh.getLastColumn();
  const hdr = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  const tagC = hdr.indexOf("Baseline Tag") + 1, comC = hdr.indexOf("Comment") + 1;
  const c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
  if (!((tagC >= c1 && tagC <= c2) || (comC >= c1 && comC <= c2))) return;
  const r1 = Math.max(2, e.range.getRow()), r2 = e.range.getLastRow();
  if (r2 < r1) return;
  const vals = sh.getRange(r1, 1, r2 - r1 + 1, lastCol).getValues();
  const store = FY27_ensureBaselineTagsSheet_();
  const th = FY27_BASELINE_TAG_HEADER;
  const lastS = store.getLastRow();
  let data = lastS > 1 ? store.getRange(2, 1, lastS - 1, th.length).getValues() : [];
  let who = ""; try { who = Session.getActiveUser().getEmail(); } catch (x) { who = ""; }
  const now = new Date();
  const stamp = Utilities.formatDate(now, Session.getScriptTimeZone(), "MMM d h:mm a");
  const g = function (row, name) { return row[hdr.indexOf(name)]; };
  vals.forEach(function (row, i) {
    const key = FY27_str_(g(row, "Baseline Key"));
    if (!key) return;
    const rec = { "Baseline Key": key, "Account": g(row, "Account Name"), "Product": g(row, "Product Group") + " / " + g(row, "Product Name"), "Baseline Month": g(row, "Baseline Month"),
      "Baseline $": g(row, "Baseline $"), "Tag": g(row, "Baseline Tag"), "Comment": g(row, "Comment"), "Updated By": who, "Updated At": now, "Status": "Saved - applies at the next refresh" };
    rec.empty = FY27_str_(rec["Tag"]) === "" && FY27_str_(rec["Comment"]) === "";
    const prevB = FY27_storedRec_(th, data, "Baseline Key", key);
    const res = FY27_upsertOverride_(th, data, rec, "Baseline Key");
    data = res.values;
    FY27_logReviewEdit_("Baseline Review", prevB, rec, key);
    sh.getRange(r1 + i, hdr.indexOf("Saved?") + 1).setValue(res.action === "removed" ? "Cleared " + stamp : "Saved " + stamp + " (applies at next refresh)");
  });
  if (lastS > 1) store.getRange(2, 1, lastS - 1, th.length).clearContent();
  if (data.length) store.getRange(2, 1, data.length, th.length).setValues(data);
}

function FY27_onEdit_(e) {
  const cfg = FY27_CFG;
  if (!e || !e.range) return;
  const sh = e.range.getSheet();
  if (sh.getName() === cfg.SHEETS.BASELINE_REVIEW) { FY27_onEditBaseline_(e, sh); return; }
  if (sh.getName() === cfg.SHEETS.OTC_REVIEW) { FY27_onEditOtc_(e, sh); return; }
  if (sh.getName() === cfg.SHEETS.ROSTER_OUTREACH) { FY27_onEditOutreach_(e, sh); return; }
  if (sh.getName() === cfg.SHEETS.WHAT_CHANGED) {                                    // the "Compare with" picker: redraw the tab from the snapshots
    if (e.range.getRow() <= 3 && e.range.getLastRow() >= 3 && e.range.getColumn() <= 2 && e.range.getLastColumn() >= 2) FY27_writeWhatChanged_(SpreadsheetApp.getActive());
    return;
  }
  if (sh.getName() !== cfg.SHEETS.CSM) return;
  const lastCol = sh.getLastColumn();
  const hdr = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  const inCols = FY27_CSM_INPUTS.map(function (h) { return hdr.indexOf(h) + 1; });
  const c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
  if (!inCols.some(function (c) { return c >= c1 && c <= c2; })) return;       // not an input cell
  const r1 = Math.max(2, e.range.getRow()), r2 = e.range.getLastRow();
  if (r2 < r1) return;
  const rowsVals = sh.getRange(r1, 1, r2 - r1 + 1, lastCol).getValues();
  const ov = FY27_ensureOverridesSheet_();
  const oh = FY27_OVERRIDE_HEADER;
  const lastOv = ov.getLastRow();
  let store = lastOv > 1 ? ov.getRange(2, 1, lastOv - 1, oh.length).getValues() : [];
  let who = ""; try { who = Session.getActiveUser().getEmail(); } catch (x) { who = ""; }
  const now = new Date();
  const stamp = Utilities.formatDate(now, Session.getScriptTimeZone(), "MMM d h:mm a");
  const savedCol = hdr.indexOf("Saved?") + 1;
  const amtCol = hdr.indexOf("Forecast $") + 1, wtdCol = hdr.indexOf("Weighted $") + 1;
  const touched = FY27_CSM_INPUTS.filter(function (h) { const c = hdr.indexOf(h) + 1; return c >= c1 && c <= c2; });
  const logRows = [], ww = FY27_whoWhen_();
  rowsVals.forEach(function (row, i) {
    const fx = FY27_csmEditEffects_(hdr, row, touched);
    const rec = fx.rec;
    if (!rec["Line Key"]) return;
    rec["Updated By"] = who; rec["Updated At"] = now; rec["Status"] = "Saved - applies at the next refresh";
    const prev = FY27_storedRec_(oh, store, "Line Key", rec["Line Key"]);
    const res = FY27_upsertOverride_(oh, store, rec);
    store = res.values;
    try {
      const calc = {}; hdr.forEach(function (h, j) { calc[h] = row[j]; });
      FY27_changeEntries_({ when: ww.when, who: ww.who, tab: "CSM", account: rec["Account"], product: rec["Product"], key: rec["Line Key"], comment: rec["Comment"], fields: FY27_csmEditFields_(prev, rec, calc, fx.ne) })
        .forEach(function (x) { logRows.push(x); });
    } catch (logErr) { /* the edit still saves */ }
    // show the effect on this row now: a Not Expected line reads $0 straight away; taking it back out puts its original amount back
    if (fx.amount !== undefined && amtCol > 0) sh.getRange(r1 + i, amtCol).setValue(fx.amount);
    if (fx.weighted !== undefined && wtdCol > 0) sh.getRange(r1 + i, wtdCol).setValue(fx.weighted);
    const note = fx.ne ? " (line shows $0 now; totals update at next refresh)" : fx.weighted === "" ? " (amount restored; weighted $ updates at next refresh)" : " (applies at next refresh)";
    sh.getRange(r1 + i, savedCol).setValue(res.action === "removed" ? "Cleared " + stamp : "Saved " + stamp + note);
  });
  if (lastOv > 1) ov.getRange(2, 1, lastOv - 1, oh.length).clearContent();
  if (store.length) ov.getRange(2, 1, store.length, oh.length).setValues(store);
  FY27_logChanges_(logRows);
}

/* ---------------- backtest vs the 2026 forecast ---------------- */

function FY27_runBacktest() {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) throw new Error("Another run is in progress. Try again in 30 seconds.");
  try {
    const ss = SpreadsheetApp.getActive();
    const cfg = FY27_CFG;
    ss.toast("Reading reference tabs...", "FY27 Backtest", 5);
    const readRows = function (sh, opts) { return FY27_gridToRows_(sh.getDataRange().getValues(), opts).rows; };
    const beginning = readRows(FY27_mustFind_(ss, cfg.SHEETS.BT_BEGINNING, null, "2026 Beginning Forecast Reference"));
    const final = readRows(FY27_mustFind_(ss, cfg.SHEETS.BT_FINAL, null, "2026 Forecast Reference"));
    const otc = readRows(FY27_mustFind_(ss, cfg.SHEETS.OTC, cfg.SHEETS.OTC_PREFIX, "OTC"), { skipRawHeaderRow: "account_name" });
    const sf = readRows(FY27_mustFind_(ss, cfg.SHEETS.SALESFORCE, cfg.SHEETS.SALESFORCE_PREFIX, "Salesforce"));
    const a24 = ss.getSheetByName(cfg.SHEETS.BT_ACTUALS_2024);
    const actuals = a24 ? readRows(a24) : [];
    ss.toast("Running the engine on the 2025 baseline...", "FY27 Backtest", 8);
    const bt = FY27_backtest_({ beginning: beginning, final: final, salesforce: sf, otc: otc, actuals: actuals }, cfg);
    FY27_writeBacktest_(ss, bt);
    ss.toast(bt.compared + " baseline lines compared. See '" + cfg.SHEETS.BT_SUMMARY + "'.", "FY27 Backtest", 10);
  } finally {
    lock.releaseLock();
  }
}

function FY27_writeBacktest_(ss, bt) {
  const cfg = FY27_CFG;
  const sum = ss.getSheetByName(cfg.SHEETS.BT_SUMMARY) || ss.insertSheet(cfg.SHEETS.BT_SUMMARY);
  const det = ss.getSheetByName(cfg.SHEETS.BT_DETAIL) || ss.insertSheet(cfg.SHEETS.BT_DETAIL);
  sum.clear(); sum.clearFormats(); FY27_resetFormats_(sum); det.clear(); det.clearFormats(); FY27_resetFormats_(det);
  const rows = [], fmt = [];
  const add = function (r) { while (r.length < 7) r.push(""); rows.push(r); return rows.length; };
  add(["Backtest: engine logic on the 2025 baseline vs the final 2026 forecast"]);
  add(["Compared baseline lines", bt.compared, "Engine only", bt.engineOnly, "Team forecast only", bt.teamOnly]);
  add(["Bands: Full = forecast >= 90% of baseline, Zero = <= 5%, Partial = in between. OTC is the Nov 2026 export, so read this as a logic check."]);
  add([]);
  let hdr = add(["Engine says", "Team 2026 final says", "Lines", "Baseline $", "", "", ""]);
  const hdrs = [hdr];
  ["Zero", "Partial", "Full"].forEach(function (eb) {
    ["Zero", "Partial", "Full"].forEach(function (tb) {
      const c = bt.cross[eb + "|" + tb] || { n: 0, base: 0 };
      const r = add([eb, tb, c.n, c.base]);
      fmt.push([r, 3, "#,##0"], [r, 4, "$#,##0"]);
    });
  });
  add([]);
  hdr = add(["Why the engine zeroed it", "Lines", "Baseline $", "Team also zero", "Team zero $", "Team kept (full)", "Team kept $"]);
  hdrs.push(hdr);
  Object.keys(bt.reasons).sort(function (a, b) { return bt.reasons[b].base - bt.reasons[a].base; }).forEach(function (k) {
    const x = bt.reasons[k];
    const r = add([k, x.n, x.base, x.teamZero, x.teamZeroBase, x.teamFull, x.teamFullBase]);
    fmt.push([r, 2, "#,##0"], [r, 3, "$#,##0"], [r, 4, "#,##0"], [r, 5, "$#,##0"], [r, 6, "#,##0"], [r, 7, "$#,##0"]);
  });
  add([]);
  hdr = add(["Signal on the engine side", "Lines", "Baseline $", "Team zero (lines)", "Team zero (% of lines)", "Team zero $", "Team zero (% of $)"]);
  hdrs.push(hdr);
  Object.keys(bt.signals).sort().forEach(function (k) {
    const x = bt.signals[k];
    const r = add([k, x.n, x.base, x.zero, x.n ? x.zero / x.n : 0, x.zeroBase, x.base ? x.zeroBase / x.base : 0]);
    fmt.push([r, 2, "#,##0"], [r, 3, "$#,##0"], [r, 4, "#,##0"], [r, 5, "0%"], [r, 6, "$#,##0"], [r, 7, "0%"]);
  });
  add([]);
  hdr = add(["Year level (account x product group)", "Team says", "Accounts", "Baseline $", "Engine forecast $", "Team final $", ""]);
  hdrs.push(hdr);
  ["Zero", "Partial", "Full"].forEach(function (eb) {
    ["Zero", "Partial", "Full"].forEach(function (tb) {
      const c = bt.yearCross[eb + "|" + tb] || { n: 0, base: 0, engine: 0, team: 0 };
      const r = add(["Engine " + eb, tb, c.n, c.base, c.engine, c.team]);
      fmt.push([r, 3, "#,##0"], [r, 4, "$#,##0"], [r, 5, "$#,##0"], [r, 6, "$#,##0"]);
    });
  });
  add([]);
  hdr = add(["2026 month", "Baseline $", "Engine forecast $ (full)", "Engine weighted $", "Team final forecast $", "", ""]);
  hdrs.push(hdr);
  Object.keys(bt.monthly).sort().forEach(function (m) {
    const x = bt.monthly[m];
    const r = add([FY27_monthToDate_(m), x.baseline, x.engine, x.engineWeighted, x.team]);
    fmt.push([r, 1, "mmm-yy"], [r, 2, "$#,##0"], [r, 3, "$#,##0"], [r, 4, "$#,##0"], [r, 5, "$#,##0"]);
  });
  const bw = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 7);
  rows.forEach(function (r) { while (r.length < bw) r.push(""); });
  sum.getRange(1, 1, rows.length, bw).setValues(rows);
  fmt.forEach(function (f) { sum.getRange(f[0], f[1]).setNumberFormat(f[2]); });
  sum.getRange(1, 1).setFontWeight("bold").setFontSize(14);
  hdrs.forEach(function (h) { sum.getRange(h, 1, 1, 7).setFontWeight("bold").setBackground("#E7EDF6"); });
  sum.autoResizeColumns(1, 7);

  const head = ["Account", "Product Group", "2026 Month", "Baseline $", "Engine forecast $", "Team final $", "Engine band", "Team band",
    "Engine reason", "Team category", "Team roll-up", "Team outreach status", "Team comment", "Engine flags"];
  const out = [head];
  bt.detail.slice(0, 2000).forEach(function (d) {
    out.push([d.account, d.group, FY27_monthToDate_(d.month), d.baseline, d.engine, d.team, d.engineBand, d.teamBand,
      d.engineReason, d.teamCategory, d.teamRollup, d.outreach, d.teamComment, d.engineFlags]);
  });
  det.getRange(1, 1, out.length, head.length).setValues(out);
  det.setFrozenRows(1);
  det.getRange(1, 1, 1, head.length).setFontWeight("bold").setBackground("#E7EDF6");
  if (out.length > 1) {
    det.getRange(2, 3, out.length - 1, 1).setNumberFormat("mmm-yy");
    det.getRange(2, 4, out.length - 1, 3).setNumberFormat("$#,##0");
  }
  det.autoResizeColumns(1, 11);

  // every compared line with its features, so the signals can be mined offline
  const allSh = ss.getSheetByName(cfg.SHEETS.BT_ALL) || ss.insertSheet(cfg.SHEETS.BT_ALL);
  allSh.clear(); allSh.clearFormats(); FY27_resetFormats_(allSh);
  const ah = ["Account", "Org ID", "Product Group", "2026 Month", "Baseline $", "Engine $", "Team $", "Engine band", "Team band", "Team category",
    "Team outreach", "Rating", "CSM", "Source", "Cohort total $", "Engine/baseline", "Contract end", "Months to contract end",
    "Booked same month in 2024", "2024 total (group)", "Engine flags", "OTC estimate $", "Segment", "Engine weighted $"];
  const ao = [ah];
  bt.all.slice(0, 5000).forEach(function (a) {
    ao.push([a.account, a.org, a.group, FY27_monthToDate_(a.month), a.baseline, a.engine, a.team, a.engineBand, a.teamBand, a.teamCategory,
      a.outreach, a.rating, a.csm, a.source, a.cohortTotal, a.ratio, FY27_monthToDate_(a.contractEnd), a.monthsToEnd,
      a.booked2024SameMonth, a.total2024, a.flags, a.otcEst, a.segment, a.engineWeighted]);
  });
  allSh.getRange(1, 1, ao.length, ah.length).setValues(ao);
  allSh.setFrozenRows(1);
  allSh.getRange(1, 1, 1, ah.length).setFontWeight("bold").setBackground("#E7EDF6");
  if (ao.length > 1) {
    allSh.getRange(2, 4, ao.length - 1, 1).setNumberFormat("mmm-yy");
    allSh.getRange(2, 5, ao.length - 1, 3).setNumberFormat("$#,##0");
    allSh.getRange(2, 17, ao.length - 1, 1).setNumberFormat("mmm-yy");
  }
}

/* ======================= FY27Backtest.gs ======================= */
/*******************************************************
 * FY27Backtest.gs
 * Run the FY27 engine as if it were a year earlier (2025 baseline -> 2026 forecast) and compare its
 * decisions with what the team actually ended up forecasting / booking in 2026.
 *
 *   Inputs (tabs in this workbook):
 *     "2026 Beginning Forecast Reference"  the starting point of the 2026 forecast (2025 baseline)
 *     "2026 Forecast Reference"            the final 2026 working forecast (categories, comments)
 *     otc_* and Salesforce Data* tabs      same as the FY27 build
 *   Output: "Backtest Summary" and "Backtest Detail".
 *
 *   Caveat: the OTC export is from Nov 2026, so cohort dates/amounts already reflect 2026. Read this as a check on the
 *   LOGIC (what gets zeroed and why), not as a forecast-accuracy score.
 *
 * The comparison key is Student Org ID + Product Group + the 2026 month of the baseline line, because the
 * 2026 file puts the 2025 baseline amount on the 2026 month it was expected to repeat in.
 *******************************************************/

/** Same roll-up the 2026 dashboards use (ForecastDashboardData.gs). */
function FY27_rollup_(cat) {
  const c = FY27_str_(cat).toLowerCase();
  if (!c) return "Expected";
  if (c.indexOf("adjustment (booked)") >= 0) return "Captured";
  if (c.indexOf("captured") >= 0) return "Captured";
  if (c.indexOf("not expected") >= 0) return "Not Expected";
  if (c.indexOf("expected") >= 0) return "Expected";
  if (c.indexOf("pending") >= 0) return "Expected";
  if (c.indexOf("risk") >= 0) return "At Risk";
  if (c.indexOf("data error") >= 0 || c.indexOf("non-recurring") >= 0 || c.indexOf("lost") >= 0) return "Not Expected";
  if (c.indexOf("adjustment") >= 0) return "Not Expected";
  return "Expected";
}

function FY27_band_(forecast, baseline) {
  if (!(baseline > 0)) return "n/a";
  const r = forecast / baseline;
  if (r <= 0.05) return "Zero";
  if (r >= 0.9) return "Full";
  return "Partial";
}

/** Why did the engine zero / reduce this baseline line? First matching flag family. */
function FY27_reasonOf_(flags) {
  const f = (flags || []).join(" | ").toLowerCase();
  if (f.indexOf("adjustment (derived)") >= 0) return "Adjustment (derived from OTC)";
  if (f.indexOf("adjustment (likely)") >= 0) return "Adjustment (likely, small line)";
  if (f.indexOf("negative adjustment") >= 0) return "Negative adjustment";
  if (f.indexOf("positive adjustment") >= 0) return "Positive adjustment (Tableau flag)";
  if (f.indexOf("black rating") >= 0) return "Black rating";
  if (f.indexOf("gray rating") >= 0) return "Gray rating";
  if (f.indexOf("booking for this program") >= 0) return "Dormant program";
  return "";
}

/**
 * @param {Object} input { beginning:[row], final:[row], salesforce:[row], otc:[row] }  (rows keyed by trimmed header)
 * @param {Object} cfg   FY27_CFG
 */
function FY27_backtest_(input, cfg) {
  const year = cfg.FORECAST_YEAR - 1;                       // the year being "forecast" in the backtest (2026)
  const bcfg = Object.assign({}, cfg, {
    FORECAST_YEAR: year, ACTUALS_THROUGH: year + "-01", INCLUDE_NOT_IN_TABLEAU: false, TAG_CREDIT: false
  });
  // Beginning forecast has Student Org ID only; OTC is keyed by Full ID, so map through Salesforce.
  const orgToFull = {};
  (input.salesforce || []).forEach(function (r) {
    const o = FY27_id15_(r["Student Org Id"]), f = FY27_str_(r["FULL ID"]);
    if (o && f && !orgToFull[o]) orgToFull[o] = f;
  });
  const tableau = [];
  input.beginning.forEach(function (r) {
    const type = FY27_str_(r["Forecast Line Type"]).toLowerCase();
    const src = FY27_str_(r["Forecast Source"]).toLowerCase();
    if (type.indexOf("adjust") >= 0 || src.indexOf("manual") >= 0) return;
    // the 2026 file puts the 2025 baseline on the 2026 month it should repeat in
    const fcm = FY27_monthKey_(FY27_pick_(r, ["Starting Forecast Month", "Baseline Month", "2025 Baseline Month"]));
    if (!fcm || FY27_yearOf_(fcm) !== year) return;
    const org = FY27_str_(r["Student Org ID"]);
    tableau.push({
      "Account Name with Billing ID": FY27_str_(r["Account Name"]) + " (" + org + ")", "Billing ID": org,
      "FULL ID": orgToFull[FY27_id15_(org)] || org, "Account Name": r["Account Name"], "Rating": r["Health Rating"],
      "Billing State/Province": r["Billing State/Province"], "Billing Country": r["Billing Country"],
      "Product Group": r["Product Group"], "Product Name": "",
      "Baseline Booking Month - Tableau": FY27_addMonths_(fcm, -12), "Forecast Month - Tableau": fcm,
      "Baseline Amount - Tableau": r["Baseline Amount"], "Adjustment (true/false)": "", __row: r.__row
    });
  });
  // 2024 actuals (optional): what each account + product group booked, and in which months, the year before the baseline
  const hist = {};
  (input.actuals || []).forEach(function (r) {
    const m = FY27_str_(r["Account Name with Student Org"]).match(/\(([A-Za-z0-9]{10,18})\)\s*$/);
    const mk = FY27_monthKey_(r["Booking Month"]);
    if (!m || !mk) return;
    const k = FY27_id15_(m[1]) + "|" + FY27_str_(r["Product Group"]);
    const h = hist[k] || (hist[k] = { total: 0, months: {} });
    const v = FY27_num_(r["Metric value Sales"]);
    h.total += v; h.months[mk.slice(5, 7)] = (h.months[mk.slice(5, 7)] || 0) + v;
  });
  // As-of view: remove what only became known during the backtest year
  let otcRows = input.otc;
  if (cfg.BT_AS_OF && cfg.BT_AS_OF_DROP_CREATED_AFTER) {
    const asOfStart = year + "-01";
    otcRows = otcRows.filter(function (r) {
      const c = FY27_monthKey_(r["order_created_date"]);
      return !c || c < asOfStart;
    });
  }
  if (cfg.BT_AS_OF) {
    const codeOf = function (r) { return FY27_str_(FY27_pick_(r, ["Cohort Code (if present, then this is a rebooking)", "Cohort Code", "cohort_code"])); };
    const bookedStatuses = cfg.OTC_BOOKED_STATUSES || [];
    const doneBefore = {};
    otcRows.forEach(function (r) {
      const act = FY27_monthKey_(r["order_actual_start_date"]);
      if (act && FY27_yearOf_(act) < year && bookedStatuses.indexOf(FY27_str_(r["order_status"]).toLowerCase()) >= 0 && codeOf(r)) {
        doneBefore[FY27_id15_(FY27_pick_(r, ["Full ID", "account_business_org_id"])) + "|" + codeOf(r)] = true;
      }
    });
    otcRows = otcRows.map(function (r) {
      const act = FY27_monthKey_(r["order_actual_start_date"]);
      if (!act || FY27_yearOf_(act) < year) return r;
      const o = Object.assign({}, r);
      o["order_status"] = "Roster"; o["order_actual_start_date"] = ""; o["order_enrollment_final"] = "";
      const est = FY27_num_(o["Estimated # of Students"]), price = FY27_num_(FY27_pick_(o, ["Price Per Student", "order_price"]));
      if (est > 0 && price > 0) { o["Estimated or Actual Order Total"] = String(est * price); o["order_total"] = String(est * price); }
      if (!doneBefore[FY27_id15_(FY27_pick_(o, ["Full ID", "account_business_org_id"])) + "|" + codeOf(r)]) {
        o["Cohort Code (if present, then this is a rebooking)"] = ""; o["Cohort Code"] = ""; o["cohort_code"] = "";
      }
      return o;
    });
  }
  const res = FY27_buildForecast({
    tableau: tableau, otc: otcRows, salesforce: input.salesforce || [], overrides: [], now: new Date(year, 0, 1)
  }, bcfg);

  // ---- engine side: per baseline line (org | group | 2026 month of the baseline) ----
  const eng = {};
  res.detail.forEach(function (d) {
    if (!d.baselineMonth) return;
    const k = [FY27_id15_(d.studentOrgId), d.productGroup, FY27_addMonths_(d.baselineMonth, 12)].join("|");
    const e = eng[k] || (eng[k] = { account: d.accountName, baseline: 0, forecast: 0, flags: [], expectations: {}, rating: d.rating, cohort: false, bos: false,
      hasCode: false, cohortTotal: 0, contractEnd: "", lines: 0, products: {} });
    e.lines++;
    if (d.cohortCodes) e.hasCode = true;
    if (d.cohortNames || d.cohortCodes) e.cohortTotal += d.forecastAmount;
    e.otcEst = (e.otcEst || 0) + (Number(d.otcEstimate) || 0);
    if (d.segment) e.segment = d.segment;
    if (d.contractEnd && d.contractEnd > e.contractEnd) e.contractEnd = d.contractEnd;
    e.baseline += d.baselineAmount; e.forecast += d.forecastAmount; e.weighted = (e.weighted || 0) + d.weightedAmount;
    if (d.cohortNames || d.cohortCodes) e.cohort = true;
    if (/^A\d+$/.test(FY27_str_(d.studentOrgId))) e.bos = true;
    d.flags.forEach(function (f) { if (e.flags.indexOf(f) < 0) e.flags.push(f); });
    e.expectations[d.expectation] = true;
  });

  // ---- team side: final 2026 forecast per baseline line ----
  const fin = {};
  input.final.forEach(function (r) {
    const type = FY27_str_(r["Forecast Line Type"]).toLowerCase();
    if (type.indexOf("adjust") >= 0) return;
    const org = FY27_id15_(r["Student Org ID"]);
    const bm = FY27_monthKey_(r["Baseline Month"]);
    const base = FY27_num_(r["Baseline Amount"]);
    if (!org || !bm || FY27_yearOf_(bm) !== year || !(base > 0)) return;     // only lines that carried a baseline
    const k = [org, FY27_str_(r["Product Group"]), bm].join("|");
    const t = fin[k] || (fin[k] = { account: FY27_str_(r["Account Name"]), baseline: 0, forecast: 0, cats: {}, comment: "", outreach: "", rows: 0 });
    const fa = FY27_num_(r["Forecast Amount"]);
    t.baseline += base; t.forecast += fa; t.rows++;
    const roll = FY27_rollup_(r["Forecast Category"]);
    t.cats[roll] = (t.cats[roll] || 0) + Math.max(Math.abs(fa), 0.01);
    if (!t.comment && FY27_str_(r["Latest Comment"])) t.comment = FY27_str_(r["Latest Comment"]);
    if (!t.outreach) t.outreach = FY27_str_(r["Outreach Status"]);
    if (!t.csm) t.csm = FY27_str_(r["Current CSM"]);
    if (!t.product) t.product = FY27_str_(r["Product"]);
    t.catRaw = t.catRaw || FY27_str_(r["Forecast Category"]);
  });

  // ---- compare ----
  const keys = {};
  Object.keys(eng).forEach(function (k) { keys[k] = true; });
  Object.keys(fin).forEach(function (k) { keys[k] = true; });
  const cross = {};            // "engineBand|teamBand" -> {n, base}
  const signals = {};          // signal -> {n, base, zero, zeroBase, partial, full}
  const yearAcc = {};          // org|group -> {baseline, engine, team}
  function signalsOf(e) {
    const s = [];
    const f = e.flags.join(" | ").toLowerCase();
    s.push("Rating: " + (e.rating || "(blank)"));
    s.push(e.cohort ? "OTC cohort matched" : "Baseline only (no OTC cohort)");
    if (e.bos) s.push("BOS billing (not in OTC)");
    if (e.expectations["Pending Contract"] || e.expectations["Renewal Pending"]) s.push("Contract pending");
    if (f.indexOf("no upcoming cohort") >= 0) s.push("Contract covers year, no upcoming cohort");
    if (f.indexOf("far from baseline") >= 0) s.push("OTC estimate far from baseline");
    if (f.indexOf("adjustment: baseline") >= 0) s.push("Baseline above/below OTC estimate");
    if (f.indexOf("trend-adjusted") >= 0) s.push("Cohort size trend-adjusted");
    return s;
  }
  const reasons = {};          // reason -> {n, base, teamFull, teamZero}
  const detail = [];
  const all = [];
  const monthly = {};
  Object.keys(keys).forEach(function (k) {
    const e = eng[k], t = fin[k];
    if (!e || !t) return;                                  // need both sides for a like-for-like comparison
    const base = Math.max(e.baseline, t.baseline);
    const eb = FY27_band_(e.forecast, e.baseline), tb = FY27_band_(t.forecast, t.baseline);
    if (eb === "n/a" || tb === "n/a") return;
    const ya = yearAcc[k.split("|")[0] + "|" + k.split("|")[1]] || (yearAcc[k.split("|")[0] + "|" + k.split("|")[1]] = { baseline: 0, engine: 0, team: 0 });
    ya.baseline += base; ya.engine += e.forecast; ya.team += t.forecast;
    signalsOf(e).forEach(function (sg) {
      const x = signals[sg] || (signals[sg] = { n: 0, base: 0, zero: 0, zeroBase: 0, partial: 0, full: 0 });
      x.n++; x.base += base;
      if (tb === "Zero") { x.zero++; x.zeroBase += base; } else if (tb === "Partial") x.partial++; else x.full++;
    });
    const ck = eb + "|" + tb;
    const c = cross[ck] || (cross[ck] = { n: 0, base: 0 });
    c.n++; c.base += base;
    const reason = FY27_reasonOf_(e.flags);
    if (reason) {
      const rr = reasons[reason] || (reasons[reason] = { n: 0, base: 0, teamFull: 0, teamFullBase: 0, teamZero: 0, teamZeroBase: 0 });
      rr.n++; rr.base += base;
      if (tb === "Full") { rr.teamFull++; rr.teamFullBase += base; }
      if (tb === "Zero") { rr.teamZero++; rr.teamZeroBase += base; }
    }
    const mo = k.split("|")[2];
    const hh = hist[k.split("|")[0] + "|" + k.split("|")[1]];
    all.push({
      account: e.account || t.account, org: k.split("|")[0], group: k.split("|")[1], month: mo, baseline: base,
      engine: e.forecast, team: t.forecast, engineBand: eb, teamBand: tb, teamCategory: t.catRaw || "", outreach: t.outreach,
      rating: e.rating, csm: t.csm || "", teamProduct: t.product || "",
      source: e.cohort ? (e.hasCode ? "OTC rebooking cohort" : "OTC roster cohort") : (e.bos ? "BOS baseline" : "Baseline only"),
      cohortTotal: e.cohortTotal, otcEst: e.otcEst || 0, segment: e.segment || "", engineWeighted: e.weighted || 0,
      ratio: e.baseline ? e.forecast / e.baseline : "", contractEnd: e.contractEnd,
      monthsToEnd: e.contractEnd ? FY27_monthDiff_(e.contractEnd, mo) : "",
      booked2024SameMonth: hh ? (hh.months[mo.slice(5, 7)] ? "Y" : "N") : "(no 2024 data)",
      total2024: hh ? hh.total : "", flags: e.flags.join(" | ")
    });
    const m = monthly[mo] || (monthly[mo] = { baseline: 0, engine: 0, engineWeighted: 0, team: 0 });
    m.baseline += base; m.engine += e.forecast; m.engineWeighted += e.weighted || 0; m.team += t.forecast;
    if (eb !== tb) {
      const cats = Object.keys(t.cats).sort(function (a, b) { return t.cats[b] - t.cats[a]; });
      detail.push({
        key: k, account: e.account || t.account, group: k.split("|")[1], month: mo, baseline: base,
        engine: e.forecast, team: t.forecast, engineBand: eb, teamBand: tb, engineReason: reason || "(no flag)",
        engineFlags: e.flags.join(" | "), teamCategory: t.catRaw || cats[0] || "", teamRollup: cats[0] || "",
        teamComment: t.comment, outreach: t.outreach
      });
    }
  });
  detail.sort(function (a, b) { return b.baseline - a.baseline; });
  const yearCross = {};
  Object.keys(yearAcc).forEach(function (k) {
    const y = yearAcc[k];
    const eb = FY27_band_(y.engine, y.baseline), tb = FY27_band_(y.team, y.baseline);
    if (eb === "n/a") return;
    const c = yearCross[eb + "|" + tb] || (yearCross[eb + "|" + tb] = { n: 0, base: 0, engine: 0, team: 0 });
    c.n++; c.base += y.baseline; c.engine += y.engine; c.team += y.team;
  });
  return { all: all, cross: cross, yearCross: yearCross, signals: signals, reasons: reasons, detail: detail, monthly: monthly, compared: Object.keys(keys).filter(function (k) { return eng[k] && fin[k]; }).length,
           engineOnly: Object.keys(eng).filter(function (k) { return !fin[k]; }).length, teamOnly: Object.keys(fin).filter(function (k) { return !eng[k]; }).length,
           engineStats: res.stats };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { FY27_backtest_: FY27_backtest_, FY27_rollup_: FY27_rollup_ };
}
