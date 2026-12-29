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
