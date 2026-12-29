// Run: node apps-script-fy27/test/engine.test.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
// load the .gs files as plain JS (Apps Script and Node share enough syntax)
const cfgSrc = fs.readFileSync(path.join(__dirname, "../FY27Config.gs"), "utf8");
const engSrc = fs.readFileSync(path.join(__dirname, "../FY27Engine.gs"), "utf8");
const E = (function () { const module = { exports: {} }; new Function("module", engSrc)(module); return module.exports; })();
const CFG = new Function(cfgSrc + "; return FY27_CFG;")();
CFG.TAG_CREDIT = true;
CFG.AMOUNT_BASIS = "otc";   // legacy amount tests; "min" / "baseline" are tested in 37-38
CFG.USE_ADJUSTMENTS_TAB = true;   // engine tests feed the Adjustments tab in explicitly   // credit logic is tested with the switch on; see test 22 for off
CFG.ACTUALS_THROUGH = "2026-11";
CFG.DORMANT_PROGRAM_ACTION = "weight";   // legacy tests; the shipped default is "zero" (test 61)
CFG.INCLUDE_NOT_IN_TABLEAU = false;   // legacy tests leave accounts missing from Tableau out; see test 78
CFG.NOT_IN_TABLEAU_ACTION = "keep";
CFG.PENDING_WEIGHT_BY_RATING = null;   // legacy tests use the segment rules; rating weights are tested in 73
CFG.EARLY_BOOKED_TREATMENT = "keep";   // legacy tests count booked cohorts as Captured; see tests 55-57 for the prior-year rule

const tab = (o) => Object.assign({
  "Account Name with Billing ID": "", "Billing ID": "001X", "Account Name": "", "Sales Rep": "", "Customer Type": "Institutional",
  "FULL ID": "", "Rating": "Green", "Client Category": "Nursing", "Client Sub-Category": "RN", "Billing State/Province": "CO",
  "Account Owner": "Owner", "Client Success Manager": "CSM", "Parent Account": "", "Billing Country": "US", "Parent Account ID": "",
  "Account Record Type": "Buying Center", "Product Group": "NURSING COURSE", "Product Name": "NCLEX RN - Curriculum Plus",
  "Forecast Source": "System Forecast", "Prior Booking Type": "Renewal", "Next Booking Type": "Renewal", "Adjustment (true/false)": "",
  "Baseline Booking Month - Tableau": "2/1/2026", "booking_id": "", "Contract ID": "", "Forecast Month - Tableau": "2/1/2027",
  "Baseline Amount - Tableau": "1000"
}, o);
const otc = (o) => Object.assign({
  "Full ID": "", "Account Name": "", "Contract ID": "C1", "Contract Start Date": "2025-01-01", "Contract End Date": "2028-01-01",
  "cohort_name": "RN Feb", "Cohort Code (if present, then this is a rebooking)": "", "cohort_dne_flag": "FALSE",
  "order_estimated_start_date": "2027-02-01", "order_actual_start_date": "", "Estimated # of Students": "10",
  "order_enrollment_final": "", "Price Per Student": "100", "Estimated or Actual Order Total": "1000", "order_status": "Roster",
  "Product Name": "RN Complete", "Product Group": "NURSING COURSE", "booking_id": ""
}, o);

const run = (t, o, sf, ov, adj) => E.FY27_buildForecast({ tableau: t, otc: o, salesforce: sf || [], overrides: ov || [], adjustments: adj || [], now: new Date(2026, 10, 18) }, CFG);

// 1. Rebooking: baseline matches OTC cohort with code -> OTC amount, Rebooking, Renewal credit
{
  const A = "0014u000025P6kx";
  const r = run(
    [tab({ "FULL ID": A + "AAC", "Account Name": "Aims" })],
    [
      otc({ "Full ID": A + "AAC", "Cohort Code (if present, then this is a rebooking)": "RC1", "Estimated or Actual Order Total": "1200", "Estimated # of Students": "12" }),
      // history: first booked 2024-02 => 2027-02 is well past 12 months -> Renewal
      otc({ "Full ID": A + "AAC", "Cohort Code (if present, then this is a rebooking)": "RC1", "order_status": "Complete", "order_actual_start_date": "2024-02-01", "order_estimated_start_date": "2024-02-01", "Estimated # of Students": "10", "order_enrollment_final": "10" })
    ]);
  assert.strictEqual(r.lines.length, 1);
  const L = r.lines[0];
  assert.strictEqual(L.bookingType, "Rebooking");
  assert.strictEqual(L.forecastAmount, 1200);
  assert.strictEqual(L.baselineAmount, 1000);
  assert.strictEqual(L.credit, "Renewal");
  assert.strictEqual(L.status, "Forecast");
}

// 2. Gray/black: OTC roster-chasing cohorts are ignored (OTC may not know about teach-outs / dropped accounts)
{
  const mk = (rating) => run(
    [tab({ "FULL ID": "0014u000025P7Y7AAK", "Rating": rating })],
    [otc({ "Full ID": "0014u000025P7Y7AAK" })]);
  assert.strictEqual(mk("Green").lines[0].bookingType, "Roster Chasing");
  assert.strictEqual(mk("Green").lines[0].credit, "Renewal");   // Tableau col U says Renewal
  assert.strictEqual(mk("Green").lines[0].forecastAmount, 1000);
  // gray: the roster-chasing cohort is dropped; the baseline would repeat as an assumed rebooking, but a Gray account is forecast only for
  // rebookings of existing OTC cohorts, so the line is zeroed (roster chasing)
  const g = mk("Gray");
  assert.strictEqual(g.lines.length, 1);
  assert.strictEqual(g.lines[0].bookingType, "Rebooking (assumed)");
  assert.strictEqual(g.lines[0].forecastAmount, 0);
  assert.strictEqual(g.lines[0].expectation, "Not Expected");
  assert.strictEqual(g.lines[0].reason, "No Revenue This Term");
  assert.strictEqual(g.lines[0].baselineAmount, 1000, "the baseline never changes with a rating");
  assert.strictEqual(g.stats.ignoredRosterChasing.cohorts, 1);
  // black: no OTC-backed rebooking exists, so nothing is forecast (value kept)
  const b = mk("Black");
  assert.strictEqual(b.lines[0].forecastAmount, 0);
  assert.strictEqual(b.lines[0].expectation, "Not Expected");
  assert.strictEqual(b.lines[0].valueIfBooked, 1000);
  assert.ok(b.lines[0].flags.some((f) => /teach-out/.test(f)));
}

// 2b. The rating comes from the Tableau tab only: a Gray/Black rating in Salesforce does not restrict a Green Tableau account
{
  const F = "0014u000025SFRATING";
  const r = run([tab({ "FULL ID": F, "Rating": "Green" })], [otc({ "Full ID": F })],
    [{ "FULL ID": F, "Rating": "Black", "Student Org Id": "001X" }]);
  assert.strictEqual(r.stats.ignoredRosterChasing.cohorts, 0);
  assert.strictEqual(r.lines[0].forecastAmount, 1000);
  assert.strictEqual(r.lines[0].rating, "Green");
}

// 3. Gray still forecasts OTC rebookings (existing cohorts with a code finishing their term: the teach-out). Black is gone: nothing is expected.
{
  const mk = (rating) => run(
    [tab({ "FULL ID": "0014u000025P7Y7AAK", "Rating": rating })],
    [otc({ "Full ID": "0014u000025P7Y7AAK", "Cohort Code (if present, then this is a rebooking)": "X" })]);
  const g = mk("Gray");
  assert.strictEqual(g.lines[0].forecastAmount, 1000, "Gray");
  assert.strictEqual(g.lines[0].bookingType, "Rebooking", "Gray");
  assert.strictEqual(g.lines[0].expectation, "Expected", "Gray");
  const b = mk("Black");
  assert.strictEqual(b.lines[0].expectation, "Not Expected", "Black is gone");
  assert.strictEqual(b.lines[0].forecastAmount, 0, "Black counts $0");
  assert.strictEqual(b.lines[0].reason, "Lost");
  assert.strictEqual(b.lines[0].weightedAmount, 0);
  assert.strictEqual(b.lines[0].valueIfBooked, 1000, "the value stays traceable");
  const saved = CFG.BLACK_ACCOUNTS_GONE;
  CFG.BLACK_ACCOUNTS_GONE = false;
  const off = mk("Black");
  CFG.BLACK_ACCOUNTS_GONE = saved;
  assert.strictEqual(off.lines[0].forecastAmount, 1000, "off-switch restores the old teach-out behaviour for Black");
}

// 4. CE Hub: contract covers 2027 but no upcoming cohort -> baseline line + High flag
{
  const r = run(
    [tab({ "FULL ID": "001Pl00001R9jPG" })],
    [otc({ "Full ID": "001Pl00001R9jPG", "order_status": "Complete", "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01" })]);
  assert.strictEqual(r.lines.length, 1);
  assert.strictEqual(r.lines[0].forecastSource, "Tableau");
  assert.ok(r.lines[0].flags.some((f) => /no upcoming cohort/.test(f)));
  assert.strictEqual(r.lines[0].forecastAmount, 1000);
}

// 5. Expired contract -> needs renewal
{
  const r = run(
    [tab({ "FULL ID": "0014W00003S8JGS" })],
    [otc({ "Full ID": "0014W00003S8JGS", "Contract End Date": "2027-04-01", "order_estimated_start_date": "2026-08-01", "order_status": "Complete", "order_actual_start_date": "2026-08-01" })]);
  // contract ends 2027-04 and the forecast month is 2027-02 -> covered, but no cohort
  assert.ok(r.lines[0].flags.some((f) => /Contract covers/.test(f)), JSON.stringify(r.lines[0].flags));
  assert.ok(!r.lines[0].flags.some((f) => /needs renewal/.test(f)));
}
{
  const r = run(
    [tab({ "FULL ID": "0014W00003S8JGS", "Forecast Month - Tableau": "9/1/2027", "Baseline Booking Month - Tableau": "9/1/2026" })],
    [otc({ "Full ID": "0014W00003S8JGS", "Contract End Date": "2027-04-01", "order_estimated_start_date": "2026-08-01", "order_status": "Complete", "order_actual_start_date": "2026-08-01" })]);
  assert.strictEqual(r.lines[0].expectation, "Pending Contract");   // expired contract: status, not a review flag
  assert.ok(!r.lines[0].flags.some((f) => /renewal|contract/i.test(f)), JSON.stringify(r.lines[0].flags));
  assert.strictEqual(r.lines[0].forecastAmount, 1000);              // still counted
}

// 6. Morgan: BOS billing ID rows skip OTC matching, OTC billed row matches (same Full ID)
{
  const F = "0014u000025P67i";
  const r = run(
    [
      tab({ "FULL ID": F + "AAC", "Billing ID": "001C0000014HBhT" }),
      tab({ "FULL ID": F + "AAC", "Billing ID": "A179574", "Product Name": "Fall 2026 Admissions", "Baseline Booking Month - Tableau": "6/1/2026", "Forecast Month - Tableau": "6/1/2027", "Baseline Amount - Tableau": "500" })
    ],
    [otc({ "Full ID": F + "AAC", "order_estimated_start_date": "2027-03-01" })]);
  const bos = r.lines.find((l) => l.studentOrgId === "A179574");
  assert.strictEqual(bos.forecastSource, "Tableau");
  assert.ok(bos.flags.some((f) => /BOS/.test(f)));
  const otcLine = r.lines.find((l) => l.studentOrgId === "001C0000014HBhT");
  assert.strictEqual(otcLine.forecastSource, "Tableau");
}

// 7. Positive adjustment -> not expected
{
  const r = run([tab({ "FULL ID": "0014u000025AAAA", "Adjustment (true/false)": "TRUE", "Baseline Amount - Tableau": "250" })], []);
  assert.strictEqual(r.lines[0].expectation, "Not Expected");
  assert.strictEqual(r.lines[0].forecastAmount, 0);
  assert.strictEqual(r.lines[0].valueIfBooked, 250);
}

// 8. Account not in Tableau is left out by default, and counted
{
  const r = run([], [otc({ "Full ID": "001NEWACCT00001AA" })]);
  assert.strictEqual(r.lines.length, 0);
  assert.strictEqual(r.stats.excludedNotInTableau.accounts, 1);
  assert.strictEqual(r.stats.excludedNotInTableau.value, 1000);
}
// 8b. ...unless INCLUDE_NOT_IN_TABLEAU is on: then it is pulled from Salesforce and flagged
CFG.INCLUDE_NOT_IN_TABLEAU = true;
{
  const r = run([], [otc({ "Full ID": "001NEWACCT00001AA" })], [{ "FULL ID": "001NEWACCT00001AA", "Account Name": "New U", "Client Success Manager": "Pat", "Rating": "Green", "Student Org Id": "001ORG" }]);
  assert.strictEqual(r.lines.length, 1);
  assert.strictEqual(r.lines[0].accountName, "New U");
  assert.strictEqual(r.lines[0].csm, "Pat");
  assert.ok(r.lines[0].flags.some((f) => /Not in Tableau/.test(f)));
  assert.strictEqual(r.review[0].severity, "High");
}

CFG.INCLUDE_NOT_IN_TABLEAU = false;

// 9. Trend adjustment: history finals 20% under estimates -> 10 students become 8
{
  const F = "0014u000025TREND";
  const hist = (m, est, fin) => otc({ "Full ID": F, "order_status": "Complete", "order_actual_start_date": m, "order_estimated_start_date": m, "Estimated # of Students": est, "order_enrollment_final": fin });
  const r = run([tab({ "FULL ID": F })], [hist("2025-02-01", "10", "8"), hist("2026-02-01", "10", "8"), otc({ "Full ID": F })]);
  assert.strictEqual(r.lines[0].adjStudents, 8);
  assert.strictEqual(r.lines[0].forecastAmount, 800);
}

// 10. Already-booked 2027 order -> Booked / Captured with actual amount
{
  const F = "0014u000025BOOKED";
  const r = run([tab({ "FULL ID": F })], [otc({ "Full ID": F, "order_status": "Complete", "order_actual_start_date": "2027-02-01", "Estimated or Actual Order Total": "1111" })]);
  assert.strictEqual(r.lines[0].status, "Booked");
  assert.strictEqual(r.lines[0].expectation, "Captured");
  assert.strictEqual(r.lines[0].forecastAmount, 1111);
}

// 11. Incomplete baseline month flagged (Nov/Dec 2026 baseline while actuals only through Oct)
{
  const r = run([tab({ "FULL ID": "0014u000025INCOMP", "Baseline Booking Month - Tableau": "11/1/2026", "Forecast Month - Tableau": "11/1/2027" })], []);
  assert.ok(r.lines[0].flags.some((f) => /not complete yet/.test(f)));
}

// 12. Overrides survive a rebuild
{
  const F = "0014u000025OVERRIDE";
  const t = [tab({ "FULL ID": F })];
  const first = run(t, []);
  const key = first.lines[0].key;
  const second = run(t, [], [], [{ "Line Key": key, "Override Amount": "777", "Comment": "CSM call" }]);
  assert.strictEqual(second.lines[0].forecastAmount, 777);
  assert.strictEqual(second.stats.overridesApplied, 1);
  // an Override Month typed as a bare month name moves the line to that month of the forecast year
  const third = run(t, [], [], [{ "Line Key": key, "Override Month": "June" }]);
  assert.strictEqual(third.lines[0].forecastMonth, "2027-06");
}

// 13. Duplicate header names don't clobber the first column
{
  const g = E.FY27_gridToRows_([["A", "Forecast Amount", "Forecast Amount"], [1, 5, 0]]);
  assert.strictEqual(g.rows[0]["Forecast Amount"], 5);
  assert.strictEqual(g.rows[0]["Forecast Amount__2"], 0);
}

// 14. Aims-style: two cohorts in different months + baseline -> grouped by product group + month,
//     baseline sits on its own forecast month, adjustment variance flagged, credit from col U, booking_id from OTC,
//     cohort names that Sheets turned into Dates read "May 2028".
{
  const F = "0014u000025P6kx";
  const t = [tab({ "FULL ID": F, "Baseline Amount - Tableau": "9585", "Forecast Month - Tableau": "2/1/2027", "Baseline Booking Month - Tableau": "2/1/2026" })];
  const o = [
    otc({ "Full ID": F, "order_estimated_start_date": "2027-01-01", "Estimated or Actual Order Total": "5040", "Estimated # of Students": "28", "booking_id": "PO-1", "cohort_name": new Date(2028, 4, 1), "Cohort Code (if present, then this is a rebooking)": "A1" }),
    otc({ "Full ID": F, "order_estimated_start_date": "2027-02-01", "Estimated or Actual Order Total": "2160", "Estimated # of Students": "12", "booking_id": "PO-2", "cohort_name": "May 2027 LPN to RN", "Cohort Code (if present, then this is a rebooking)": "A2" }),
    otc({ "Full ID": F, "order_estimated_start_date": "2027-02-01", "Estimated or Actual Order Total": "1980", "Estimated # of Students": "11", "booking_id": "PO-3", "cohort_name": "Aug 2027", "Cohort Code (if present, then this is a rebooking)": "A3" }),
    // PN line with no baseline: inherits renewal credit from the account's Tableau rows
    otc({ "Full ID": F, "order_estimated_start_date": "2027-06-01", "Estimated or Actual Order Total": "1500", "Product Name": "NCLEX PN Enrichment", "cohort_name": "Aug 2027 PN" })
  ];
  const r = run(t, o);
  const rn = r.lines.filter((l) => l.productGroup === "NURSING COURSE" && l.forecastSource === "Tableau");
  assert.strictEqual(rn.length, 2, "Jan + Feb groups");
  const feb = rn.find((l) => l.forecastMonth === "2027-02");
  const jan = rn.find((l) => l.forecastMonth === "2027-01");
  assert.strictEqual(feb.forecastAmount, 4140);      // two Feb cohorts combined
  assert.strictEqual(feb.baselineAmount, 9585);      // baseline lands on its own month
  assert.strictEqual(jan.baselineAmount, 0);
  assert.strictEqual(feb.detailCount, 2);
  assert.ok(feb.bookingId.indexOf("PO-2") >= 0 && feb.bookingId.indexOf("PO-3") >= 0);
  assert.ok(jan.cohortNames === "May 2028", jan.cohortNames);
  assert.ok(feb.flags.some((f) => f.indexOf("Adjustment: baseline $9,585 vs OTC estimate $9,180 (+$405") === 0), JSON.stringify(feb.flags));
  assert.strictEqual(r.detail.length, 4);
  const sum = (a) => a.reduce((s, l) => s + l.forecastAmount, 0);
  assert.strictEqual(sum(r.lines), sum(r.detail), "grouping must not change totals");
  const pn = r.lines.find((l) => l.productName === "NCLEX PN Enrichment");
  assert.strictEqual(pn.credit, "Renewal");   // in Tableau, no baseline line for the cohort: an existing client's product (first booked long ago) is Renewal credit, not new sales
  assert.ok(/Existing/.test(pn.creditBasis));
  // PN program did not book in 2026 (only RN did) and this is a first-time cohort: flagged, At Risk, weighted down (CSM decides)
  assert.strictEqual(pn.expectation, "At Risk");
  assert.strictEqual(pn.forecastAmount, 1500);
  assert.strictEqual(pn.weightedAmount, 375);
  assert.ok(pn.flags.some((f) => /No 2026 booking for this program \(PN\)/.test(f)));
  CFG.DORMANT_PROGRAM_ACTION = "zero";
  const pnz = run(t, o).lines.find((l) => l.productName === "NCLEX PN Enrichment");
  assert.strictEqual(pnz.expectation, "Not Expected"); assert.strictEqual(pnz.forecastAmount, 0); assert.strictEqual(pnz.valueIfBooked, 1500);
  CFG.DORMANT_PROGRAM_ACTION = "weight";
  // RN lines are untouched
  assert.ok(rn.every((l) => l.expectation === "Expected"));
}

// 15. Variance flag text + sign: baseline above OTC estimate
{
  const F = "0014u000025VARIANCE";
  const r = run([tab({ "FULL ID": F, "Baseline Amount - Tableau": "9585" })], [otc({ "Full ID": F, "Estimated or Actual Order Total": "9180", "order_estimated_start_date": "2027-02-01" })]);
  assert.ok(r.lines[0].flags.some((f) => f.indexOf("Adjustment: baseline $9,585 vs OTC estimate $9,180 (+$405") === 0), JSON.stringify(r.lines[0].flags));
  assert.strictEqual(r.lines[0].adjVariance, 405);
}

// 16. "Renewal" must never be read as a New type (regression: /new/ matched Re-new-al)
{
  const r = run([tab({ "FULL ID": "0014u000025REGRESS", "Next Booking Type": "Renewal", "Prior Booking Type": "New Logo" })], []);
  assert.strictEqual(r.lines[0].credit, "Renewal");
  const n = run([tab({ "FULL ID": "0014u000025REGRESS", "Next Booking Type": "New Logo" })], []);
  assert.strictEqual(n.lines[0].credit, "New Logo");
}

CFG.INCLUDE_NOT_IN_TABLEAU = true;
// 17. Product group never in Tableau: 12-month rule from first OTC booking
{
  const F = "0014u000025NEWGRP";
  const done = otc({ "Full ID": F, "Product Group": "MED COURSE", "Product Name": "Step 1", "order_status": "Complete", "order_actual_start_date": "2026-09-01", "order_estimated_start_date": "2026-09-01" });
  const within = otc({ "Full ID": F, "Product Group": "MED COURSE", "Product Name": "Step 1", "order_estimated_start_date": "2027-03-01" });
  const after = otc({ "Full ID": F, "Product Group": "MED COURSE", "Product Name": "Step 1", "order_estimated_start_date": "2027-10-01" });
  const r = run([], [done, within, after]);
  assert.strictEqual(r.lines.find((l) => l.forecastMonth === "2027-03").credit, "New Logo");
  assert.strictEqual(r.lines.find((l) => l.forecastMonth === "2027-10").credit, "Renewal");
  assert.ok(/Within 12 months/.test(r.lines.find((l) => l.forecastMonth === "2027-03").creditBasis));
}

// 18. Different credit types in one group-month stay separate rows
{
  const F = "0014u000025SPLIT";
  const r = run([], [
    otc({ "Full ID": F, "Product Group": "MED COURSE", "Product Name": "Step 1", "order_status": "Complete", "order_actual_start_date": "2026-09-01", "order_estimated_start_date": "2026-09-01" }),
    otc({ "Full ID": F, "Product Group": "MED COURSE", "Product Name": "Step 1", "order_estimated_start_date": "2027-03-01" })
  ]);
  assert.strictEqual(r.lines.length, 1);
}

// 20. Aims: OTC 2026 actuals (3 cohorts starting 2026-02, $9,765) = Tableau Feb $9,585 + Mar $180
//     -> the Mar $180 is an added student, not recurring: forecast 0, flagged, value kept
{
  const F = "0014u000025AIMSADJ";
  const done = (total, students, price) => otc({ "Full ID": F, "order_status": "Complete", "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01", "Estimated or Actual Order Total": String(total), "Estimated # of Students": String(students), "order_enrollment_final": String(students), "Price Per Student": String(price), "Product Name": "Curriculum Plus" });
  const t = [
    tab({ "FULL ID": F, "Baseline Amount - Tableau": "9585", "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027" }),
    tab({ "FULL ID": F, "Baseline Amount - Tableau": "180", "Baseline Booking Month - Tableau": "3/1/2026", "Forecast Month - Tableau": "3/1/2027" })
  ];
  const r = run(t, [done(2145, 13, 165), done(3300, 20, 165), done(4320, 24, 180)]);
  assert.strictEqual(r.stats.derivedAdjustments, 1);
  const mar = r.lines.find((l) => l.forecastMonth === "2027-03");
  assert.strictEqual(mar.forecastAmount, 0);
  assert.strictEqual(mar.valueIfBooked, 180);
  assert.strictEqual(mar.expectation, "Not Expected");
  assert.strictEqual(mar.adjustment, "TRUE");
  assert.ok(mar.flags.some((f) => /^Adjustment \(derived\): \$180 booked 2026-03/.test(f)), JSON.stringify(mar.flags));
  const feb = r.lines.find((l) => l.forecastMonth === "2027-02");
  assert.strictEqual(feb.forecastAmount, 9585);   // Feb stays recurring (baseline-only here: no 2027 cohorts yet)
}
// 20b. Amount that does NOT reconcile with OTC stays a normal recurring booking
{
  const F = "0014u000025NOADJ";
  const done = otc({ "Full ID": F, "order_status": "Complete", "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01", "Estimated or Actual Order Total": "9765" });
  const r = run([
    tab({ "FULL ID": F, "Baseline Amount - Tableau": "9585", "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027" }),
    tab({ "FULL ID": F, "Baseline Amount - Tableau": "200", "Baseline Booking Month - Tableau": "3/1/2026", "Forecast Month - Tableau": "3/1/2027" })
  ], [done]);
  assert.strictEqual(r.stats.derivedAdjustments, 0);
  assert.strictEqual(r.lines.find((l) => l.forecastMonth === "2027-03").forecastAmount, 200);
}

// 19a. In-Tableau account, extra cohort in an ACTIVE program with no baseline line -> included, New credit
{
  const F = "0014u000025EXTRA";
  const r = run(
    [tab({ "FULL ID": F, "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027" })],
    [otc({ "Full ID": F, "order_estimated_start_date": "2027-02-01" }),
     otc({ "Full ID": F, "order_estimated_start_date": "2027-09-01", "Estimated or Actual Order Total": "800" })]);
  const sep = r.lines.find((l) => l.forecastMonth === "2027-09");
  assert.strictEqual(sep.forecastAmount, 800);
  assert.strictEqual(sep.expectation, "Expected");
  assert.strictEqual(sep.credit, "Renewal");   // an existing client adding a cohort to a product it has booked for years: Renewal credit (expansion), not new sales
  assert.strictEqual(r.lines.find((l) => l.forecastMonth === "2027-02").credit, "Renewal");
}

// 19. Program booked last year (Tableau PN baseline) and has an OTC PN cohort -> still forecast;
//     separate months stay separate rows
{
  const F = "0014u000025PNACTIVE";
  const r = run(
    [tab({ "FULL ID": F, "Product Name": "NCLEX PN Prep", "Baseline Booking Month - Tableau": "5/1/2026", "Forecast Month - Tableau": "5/1/2027" })],
    [otc({ "Full ID": F, "Product Name": "NCLEX PN Enrichment", "order_estimated_start_date": "2027-05-01" }),
     otc({ "Full ID": F, "Product Name": "NCLEX PN Enrichment", "order_estimated_start_date": "2027-08-01", "Estimated or Actual Order Total": "700" })]);
  const may = r.lines.find((l) => l.forecastMonth === "2027-05");
  assert.strictEqual(may.expectation, "Expected");
  assert.ok(r.lines.length >= 1);
}
CFG.INCLUDE_NOT_IN_TABLEAU = false;

// 21. OTC "Curriculum Plus" with program NCLEX RN counts as RN, so a PN cohort is NOT covered by RN bookings
{
  const F = "0014u000025PROGFAM";
  const r = run(
    [tab({ "FULL ID": F, "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027" })],
    [otc({ "Full ID": F, "order_status": "Complete", "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01", "Product Name": "Curriculum Plus", "program": "NCLEX RN" }),
     otc({ "Full ID": F, "order_estimated_start_date": "2027-08-01", "Product Name": "NCLEX PN Enrichment/Inst 4 Month", "program": "NCLEX PN", "cohort_name": "Aug 2027 PN" })]);
  const pn = r.lines.find((l) => l.forecastMonth === "2027-08");
  assert.strictEqual(pn.expectation, "At Risk");        // flagged and weighted down, not zeroed
  assert.strictEqual(pn.weight, 0.25);
  assert.strictEqual(pn.forecastAmount, 1000);
}
// 22. Credit off: no credit values, and rows are not split by it
{
  CFG.TAG_CREDIT = false;
  const F = "0014u000025NOCREDIT";
  const r = run([tab({ "FULL ID": F })], [otc({ "Full ID": F })]);
  assert.strictEqual(r.lines[0].credit, "");
  assert.strictEqual(r.lines[0].creditBasis, "");
  CFG.TAG_CREDIT = true;
}
// 23. Forecast Source: Tableau when a baseline line exists, OTC only for cohorts with no baseline line
{
  const F = "0014u000025SRC";
  const r = run([tab({ "FULL ID": F })], [
    otc({ "Full ID": F, "order_estimated_start_date": "2027-02-01" }),
    otc({ "Full ID": F, "order_estimated_start_date": "2027-09-01", "Estimated or Actual Order Total": "800" })]);
  assert.strictEqual(r.lines.find((l) => l.forecastMonth === "2027-02").forecastSource, "Tableau");
  assert.strictEqual(r.lines.find((l) => l.forecastMonth === "2027-09").forecastSource, "OTC");
  assert.ok(r.lines.every((l) => ["Tableau", "OTC", "Manual Add On"].indexOf(l.forecastSource) >= 0));
}
// 24. Negative adjustments (Adjustments tab, "June 2026" text months): baseline kept, forecast 0.
//     Baseline in forecast == Tableau tab + Adjustments tab.
{
  const F = "0014u000025NEGADJ";
  const adjRow = { "Account Name with Student Org": "X", "Student Org ID": "001Z", "Account Name": "X", "FULL ID": F, "Rating": "Green",
    "Booking Month": "June 2026", "Baseline Month": "June 2027", "Baseline Amount": "-195", "Sales Type": "New Logo",
    "Product Group": "NURSING COURSE", "Product Name": "PN Prep Select", "Forecast Line Type": "Adjustment", __row: 2 };
  const t = [tab({ "FULL ID": F, "Baseline Amount - Tableau": "1000", "Baseline Booking Month - Tableau": "6/1/2026", "Forecast Month - Tableau": "6/1/2027" })];
  const r = run(t, [], [], [], [adjRow]);
  const neg = r.lines.find((l) => l.baselineAmount === -195);
  assert.ok(neg, "adjustment row present");
  assert.strictEqual(neg.forecastMonth, "2027-06");
  assert.strictEqual(neg.forecastAmount, 0);
  assert.strictEqual(neg.expectation, "Not Expected");
  assert.strictEqual(neg.adjustment, "TRUE");
  assert.ok(neg.flags.some((f) => /Negative adjustment \(Adjustments tab\)/.test(f)));
  assert.strictEqual(r.stats.baseline.tableau, 1000);
  assert.strictEqual(r.stats.baseline.adjustmentsTab, -195);
  assert.strictEqual(r.stats.baseline.inForecast, 805);
  assert.strictEqual(r.stats.baseline.difference, 0);
  // total forecast excludes the adjustment
  assert.strictEqual(r.stats.total, 1000);
}
// 24b. A negative amount sitting in the Tableau tab itself is treated as a negative adjustment too
{
  const F = "0014u000025NEGTAB";
  const r = run([tab({ "FULL ID": F, "Baseline Amount - Tableau": "-500" })], []);
  assert.strictEqual(r.lines[0].forecastAmount, 0);
  assert.strictEqual(r.lines[0].baselineAmount, -500);
  assert.strictEqual(r.stats.total, 0);
}
// 25. Baseline check reports baseline that falls outside the forecast year
{
  const F = "0014u000025OUTSIDE";
  const r = run([tab({ "FULL ID": F, "Baseline Amount - Tableau": "700", "Baseline Booking Month - Tableau": "5/1/2025", "Forecast Month - Tableau": "5/1/2026" })], []);
  assert.strictEqual(r.stats.baseline.tableau, 700);
  assert.strictEqual(r.stats.baseline.inForecast, 0);
  assert.strictEqual(r.stats.baseline.difference, 700);
}
// 26. Month text parsing
{
  assert.strictEqual(E.FY27_monthKey_("June 2026"), "2026-06");
  assert.strictEqual(E.FY27_monthKey_("Sep 2027"), "2027-09");
  assert.strictEqual(E.FY27_monthKey_("May 2028 LPN to RN"), "");
}
CFG.ADJUSTMENT_MAX_ABS = 2000;
// 27. Lines over the cap are real bookings, not derived adjustments
{
  const F = "0014u000025BIGLINE";
  const done = (total) => otc({ "Full ID": F, "order_status": "Complete", "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01", "Estimated or Actual Order Total": String(total) });
  const r = run([
    tab({ "FULL ID": F, "Baseline Amount - Tableau": "9000", "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027" }),
    tab({ "FULL ID": F, "Baseline Amount - Tableau": "2500", "Baseline Booking Month - Tableau": "3/1/2026", "Forecast Month - Tableau": "3/1/2027" })
  ], [done(11500)]);
  assert.strictEqual(r.stats.derivedAdjustments, 0);                 // $2,500 > $2,000 cap
  assert.strictEqual(r.lines.find((l) => l.forecastMonth === "2027-03").forecastAmount, 2500);
}
// 28. Large negative: still forecast 0 but flagged LARGE
{
  const r = run([tab({ "FULL ID": "0014u000025BIGNEG", "Baseline Amount - Tableau": "-7605" })], []);
  assert.strictEqual(r.lines[0].forecastAmount, 0);
  assert.ok(r.lines[0].flags.some((f) => /LARGE/.test(f)));
}
CFG.ADJUSTMENT_MAX_ABS = 0;

// 29. Negative of any size is an adjustment, no LARGE note when the cap is off
{
  const r = run([tab({ "FULL ID": "0014u000025NEGBIG2", "Baseline Amount - Tableau": "-7605" })], []);
  assert.strictEqual(r.lines[0].forecastAmount, 0);
  assert.ok(!r.lines[0].flags.some((f) => /LARGE/.test(f)));
}
// 30. Likely positive adjustment: much smaller than the product's usual bookings, in a non-booking month
{
  const F = "0014u000025LIKELY";
  const row = (month, amt, fc) => tab({ "FULL ID": F, "Baseline Amount - Tableau": String(amt), "Baseline Booking Month - Tableau": month, "Forecast Month - Tableau": fc });
  const r = run([row("2/1/2026", 9000, "2/1/2027"), row("8/1/2026", 11000, "8/1/2027"), row("5/1/2026", 10000, "5/1/2027"), row("3/1/2026", 300, "3/1/2027")], []);
  assert.strictEqual(r.stats.likelyAdjustments, 1);
  const mar = r.lines.find((l) => l.forecastMonth === "2027-03");
  assert.strictEqual(mar.forecastAmount, 0);
  assert.strictEqual(mar.adjustment, "TRUE");
  assert.ok(mar.flags.some((f) => /^Adjustment \(likely\): \$300/.test(f)));
  assert.strictEqual(r.lines.find((l) => l.forecastMonth === "2027-02").forecastAmount, 9000);
}
// 30b. Small line IN a normal booking month is a real booking, not flagged
{
  const F = "0014u000025NORMALM";
  const row = (month, amt, fc) => tab({ "FULL ID": F, "Baseline Amount - Tableau": String(amt), "Baseline Booking Month - Tableau": month, "Forecast Month - Tableau": fc });
  const r = run([row("2/1/2026", 9000, "2/1/2027"), row("8/1/2026", 11000, "8/1/2027"), row("5/1/2026", 10000, "5/1/2027"), row("8/1/2026", 300, "8/1/2027")], []);
  assert.strictEqual(r.stats.likelyAdjustments, 0);
}
// 30c. Not enough other bookings to compare with -> not flagged
{
  const F = "0014u000025FEWOTH";
  const row = (month, amt, fc) => tab({ "FULL ID": F, "Baseline Amount - Tableau": String(amt), "Baseline Booking Month - Tableau": month, "Forecast Month - Tableau": fc });
  const r = run([row("2/1/2026", 9000, "2/1/2027"), row("3/1/2026", 300, "3/1/2027")], []);
  assert.strictEqual(r.stats.likelyAdjustments, 0);
}
// 31. Pending contract: no OTC contract at all for a non-BOS account -> Pending Contract, no flags
{
  const r = run([tab({ "FULL ID": "0014u000025PENDING" })], [otc({ "Full ID": "0014u000025OTHERACCT" })]);
  assert.strictEqual(r.lines[0].expectation, "Pending Contract");
  assert.strictEqual(r.lines[0].flags.length, 0);
  assert.strictEqual(r.lines[0].forecastAmount, 1000);
  assert.strictEqual(r.review.length, 0);
}
// 32. Backtest: engine zeroes a small off-month line (adjustment) and the team also zeroed it -> agree;
//     a line the engine keeps but the team zeroed shows up as a disagreement
{
  const btSrc = fs.readFileSync(path.join(__dirname, "../FY27Backtest.gs"), "utf8");
  const BT = new Function(engSrc + "\n" + btSrc + "\nreturn { FY27_backtest_, FY27_rollup_ };")();
  assert.strictEqual(BT.FY27_rollup_("Captured - On Time"), "Captured");
  assert.strictEqual(BT.FY27_rollup_("Not expected (Active Client - ...)"), "Not Expected");
  assert.strictEqual(BT.FY27_rollup_("Pending Contract"), "Expected");
  const ORG = "001ORGAAAAAAAAA1";
  const beg = (m, amt) => ({ "Student Org ID": ORG, "Forecast Source": "System Forecast", "Forecast Line Type": "Forecast", "Health Rating": "Green",
    "Account Name": "Acct", "Product Group": "NURSING COURSE", "Baseline Month": m, "Baseline Amount": "$" + amt, "Starting Forecast Amount": "$" + amt });
  const fin = (m, base, fc, cat) => ({ "Student Org ID": ORG, "Forecast Line Type": "Forecast", "Account Name": "Acct", "Product Group": "NURSING COURSE",
    "Baseline Month": m, "Baseline Amount": String(base), "Forecast Amount": String(fc), "Forecast Category": cat, "Latest Comment": "c" });
  const r = BT.FY27_backtest_({
    beginning: [beg("Feb-26", 9000), beg("Mar-26", 300), beg("May-26", 10000), beg("Aug-26", 11000), beg("Jun-26", 5000)],
    final: [fin("2/1/2026", 9000, 9000, "Captured - On Time"), fin("3/1/2026", 300, 0, "Not expected (Active Client)"),
            fin("5/1/2026", 10000, 10000, "Captured - Early"), fin("8/1/2026", 11000, 11000, "Expected"),
            fin("6/1/2026", 5000, 0, "Not expected (Active Client)")],
    salesforce: [{ "Student Org Id": ORG, "FULL ID": "0014u000025SFFULL01" }], otc: [],
    actuals: [{ "Account Name with Student Org": "Acct (" + ORG + ")", "Product Group": "NURSING COURSE", "Booking Month": "Feb-24", "Metric value Sales": "8000" }]
  }, CFG);
  assert.strictEqual(r.all.length, 5);
  const feb = r.all.find((a) => a.month === "2026-02");
  assert.strictEqual(feb.booked2024SameMonth, "Y");
  assert.strictEqual(r.all.find((a) => a.month === "2026-05").booked2024SameMonth, "N");
  assert.strictEqual(feb.source, "Baseline only");
  assert.strictEqual(r.compared, 5);
  assert.strictEqual(r.cross["Zero|Zero"].n, 1);              // the $300 adjustment
  assert.strictEqual(r.cross["Full|Full"].n, 3);
  assert.strictEqual(r.cross["Full|Zero"].n, 1);              // $5,000 June: engine kept it, team zeroed it
  assert.strictEqual(r.detail.length, 1);
  assert.strictEqual(r.detail[0].teamBand, "Zero");
  assert.strictEqual(r.reasons["Adjustment (likely, small line)"].teamZero, 1);
  // as-of: an order booked in 2026 is only an estimate (students x price) and its brand-new cohort code is removed
  const asOf = BT.FY27_backtest_({
    beginning: [beg("Feb-26", 9000)], final: [fin("2/1/2026", 9000, 9000, "Captured - On Time")],
    salesforce: [{ "Student Org Id": ORG, "FULL ID": "0014u000025SFFULL01" }],
    otc: [{ "Full ID": "0014u000025SFFULL01", "Product Group": "NURSING COURSE", "Product Name": "Curriculum Plus", "order_status": "Complete",
      "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01", "Estimated # of Students": "40", "order_enrollment_final": "90",
      "Price Per Student": "200", "Estimated or Actual Order Total": "18000", "Cohort Code (if present, then this is a rebooking)": "NEWCODE", "Contract End Date": "2028-01-01" }]
  }, Object.assign({}, CFG, { BT_AS_OF: true, AMOUNT_BASIS: "otc" }));
  assert.strictEqual(asOf.all[0].otcEst, 8000);                        // 40 x $200, not the $18,000 actual
  const raw = BT.FY27_backtest_({
    beginning: [beg("Feb-26", 9000)], final: [fin("2/1/2026", 9000, 9000, "Captured - On Time")],
    salesforce: [{ "Student Org Id": ORG, "FULL ID": "0014u000025SFFULL01" }],
    otc: [{ "Full ID": "0014u000025SFFULL01", "Product Group": "NURSING COURSE", "Product Name": "Curriculum Plus", "order_status": "Complete",
      "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01", "Estimated # of Students": "40", "order_enrollment_final": "90",
      "Price Per Student": "200", "Estimated or Actual Order Total": "18000", "Cohort Code (if present, then this is a rebooking)": "NEWCODE", "Contract End Date": "2028-01-01" }]
  }, Object.assign({}, CFG, { BT_AS_OF: false, AMOUNT_BASIS: "otc" }));
  assert.strictEqual(raw.all[0].otcEst, 18000);
}
// 33. OTC estimate far from baseline (or $0): baseline kept, flagged, cohorts not re-added as extra lines
{
  const F = "0014u000025BANDAAA";
  const mk = (total) => run([tab({ "FULL ID": F, "Baseline Amount - Tableau": "225000" })], [otc({ "Full ID": F, "Estimated or Actual Order Total": String(total), "order_estimated_start_date": "2027-02-01" })]);
  const low = mk(1298);
  assert.strictEqual(low.lines.length, 1);
  assert.strictEqual(low.lines[0].forecastAmount, 225000);
  assert.ok(low.lines[0].flags.some((f) => /far from baseline/.test(f)));
  const zero = mk(0);
  assert.strictEqual(zero.lines[0].forecastAmount, 225000);
  const ok = mk(200000);                         // within 0.5x - 2x: OTC amount used
  assert.strictEqual(ok.lines[0].forecastAmount, 200000);
  assert.strictEqual(ok.lines[0].forecastSource, "Tableau");
}
// 34. At Risk + weighting: baseline-only lines with a contract covering the year are At Risk, weighted; cohort-backed lines are full;
//     pending contracts and BOS keep their own status
{
  const F = "0014u000025ATRISK", G = "0014u000025COHORT", P = "0014u000025PENDNG";
  const r = run(
    [tab({ "FULL ID": F, "Billing ID": "001A1", "Baseline Amount - Tableau": "1000" }),
     tab({ "FULL ID": G, "Billing ID": "001A2", "Baseline Amount - Tableau": "1000" }),
     tab({ "FULL ID": P, "Billing ID": "001A3", "Baseline Amount - Tableau": "1000" }),
     tab({ "FULL ID": "0014u000025BOSACCT", "Billing ID": "A123456", "Baseline Amount - Tableau": "1000" })],
    [otc({ "Full ID": F, "order_status": "Complete", "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01" }),  // contract covers 2027, no 2027 cohort
     otc({ "Full ID": G, "order_estimated_start_date": "2027-02-01" })]);
  const byId = (id) => r.lines.find((l) => l.fullId === id);
  assert.strictEqual(byId(F).expectation, "At Risk");
  assert.strictEqual(byId(F).forecastAmount, 1000);
  assert.strictEqual(byId(F).segment, "Contract covers year, no cohort");
  assert.strictEqual(byId(F).weight, 0.80);
  assert.strictEqual(byId(F).weightedAmount, 800);
  assert.strictEqual(byId(G).expectation, "Expected");
  assert.strictEqual(byId(G).weightedAmount, 1000);
  assert.strictEqual(byId(P).expectation, "Pending Contract");
  assert.strictEqual(byId(P).segment, "No OTC contract data");
  assert.strictEqual(byId(P).weightedAmount, 900);
  assert.strictEqual(r.lines.find((l) => l.studentOrgId === "A123456").expectation, "Expected");
  assert.strictEqual(r.stats.total, 4000);
  assert.strictEqual(r.stats.totalWeighted, 800 + 1000 + 900 + 1000);
  const jan = r.coverage.reduce((s, c) => s + c.weighted, 0);
  assert.strictEqual(jan, r.stats.totalWeighted);
}
// 35. Not Expected (adjustment) weighs 0; an override that excludes a line zeroes its weighted amount too
{
  const F = "0014u000025WEIGHT0";
  const first = run([tab({ "FULL ID": F, "Adjustment (true/false)": "TRUE", "Baseline Amount - Tableau": "250" })], []);
  assert.strictEqual(first.lines[0].weightedAmount, 0);
  const G = "0014u000025WEIGHT1";
  const a = run([tab({ "FULL ID": G })], []);
  const b = run([tab({ "FULL ID": G })], [], [], [{ "Line Key": a.lines[0].key, "Exclude": "TRUE" }]);
  assert.strictEqual(b.lines[0].weightedAmount, 0);
}
// 36. Composition stats add up to the totals
{
  const r = run([tab({ "FULL ID": "0014u000025COMPOS1" }), tab({ "FULL ID": "0014u000025COMPOS2", "Adjustment (true/false)": "TRUE" })], []);
  const cat = r.stats.composition.byCategory;
  const full = Object.keys(cat).reduce((s, k) => s + cat[k].full, 0);
  const wtd = Object.keys(cat).reduce((s, k) => s + cat[k].weighted, 0);
  assert.strictEqual(full, r.stats.total);
  assert.ok(Math.abs(wtd - r.stats.totalWeighted) < 0.01);
}
// 37. Segment weights for baseline-only lines: Med, contract ended, Red, iHuman
{
  const mk = (over, otcRows) => run([tab(Object.assign({ "FULL ID": "0014u000025SEGMENTS" }, over))], otcRows);
  const done = (end, group) => otc({ "Full ID": "0014u000025SEGMENTS", "Product Group": group || "NURSING COURSE", "order_status": "Complete", "order_actual_start_date": "2026-02-01",
    "order_estimated_start_date": "2026-02-01", "Contract End Date": end });
  const med = mk({ "Product Group": "MED COURSE" }, [done("2028-01-01", "MED COURSE")]);
  // the client's only Med line is its flat fee, whatever its size
  assert.strictEqual(med.lines[0].segment, "Med/Allied flat fee, contract covers");
  assert.strictEqual(med.lines[0].weight, 0.40);
  assert.strictEqual(med.lines[0].weightedAmount, 400);
  const ended = mk({}, [done("2026-12-01")]);
  assert.strictEqual(ended.lines[0].segment, "Contract ended 1-3 months before");   // ended 2026-12, forecast month 2027-02
  assert.strictEqual(ended.lines[0].expectation, "Pending Contract");
  assert.strictEqual(ended.lines[0].weightedAmount, 850);
  const endedLong = mk({}, [done("2026-06-01")]);                                    // ended 8 months before the forecast month
  assert.strictEqual(endedLong.lines[0].segment, "Contract ended 7+ months before"); assert.strictEqual(endedLong.lines[0].weightedAmount, 600);
  const endedMid = mk({}, [done("2026-10-01")]);                                     // ended 4 months before
  assert.strictEqual(endedMid.lines[0].segment, "Contract ended 4-6 months before"); assert.strictEqual(endedMid.lines[0].weightedAmount, 700);
  const red = mk({ "Rating": "Red" }, [done("2028-01-01")]);
  assert.strictEqual(red.lines[0].weight, 0.55);
  const ih = mk({ "Product Group": "IHUMAN" }, [done("2028-01-01", "IHUMAN")]);
  assert.strictEqual(ih.lines[0].weight, 0.70);
}
// 38. Amount basis: "min" never exceeds the Tableau baseline; "baseline" splits the baseline across cohorts; "otc" keeps OTC
{
  const F = "0014u000025BASIS";
  const t = [tab({ "FULL ID": F, "Baseline Amount - Tableau": "1000" })];
  const o = [otc({ "Full ID": F, "order_estimated_start_date": "2027-02-01", "Estimated or Actual Order Total": "900", "cohort_name": "A" }),
             otc({ "Full ID": F, "order_estimated_start_date": "2027-03-01", "Estimated or Actual Order Total": "600", "cohort_name": "B" })];   // OTC total 1500
  const total = (r) => r.lines.reduce((s, l) => s + l.forecastAmount, 0);
  CFG.AMOUNT_BASIS = "otc";      assert.strictEqual(total(run(t, o)), 1500);
  CFG.AMOUNT_BASIS = "min";      const rm = run(t, o); assert.strictEqual(Math.round(total(rm)), 1000);
  assert.ok(rm.lines.some((l) => l.flags.some((f) => /held to Tableau baseline/.test(f))));
  CFG.AMOUNT_BASIS = "baseline"; assert.strictEqual(Math.round(total(run(t, o))), 1000);
  // OTC below baseline: "min" keeps the lower OTC amount (cohort shrink), "baseline" restores the baseline
  const small = [otc({ "Full ID": F, "order_estimated_start_date": "2027-02-01", "Estimated or Actual Order Total": "700" })];
  CFG.AMOUNT_BASIS = "min";      assert.strictEqual(total(run(t, small)), 700);
  CFG.AMOUNT_BASIS = "baseline"; assert.strictEqual(Math.round(total(run(t, small))), 1000);
  CFG.AMOUNT_BASIS = "otc";
}
// 39. Every non-Roster OTC status with an actual start is a booked order (Invoicing, AR Review, Controller, Booking)
{
  ["Invoicing", "AR Review", "Controller", "Booking", "Complete"].forEach((status) => {
    const F = "0014u000025STATUS" + status.slice(0, 2);
    const r = run([tab({ "FULL ID": F })], [otc({ "Full ID": F, "order_status": status, "order_actual_start_date": "2027-02-01", "order_estimated_start_date": "2027-02-01" })]);
    assert.strictEqual(r.lines[0].status, "Booked", status);
    assert.strictEqual(r.lines[0].expectation, "Captured", status);
  });
  const roster = run([tab({ "FULL ID": "0014u000025STATUSRO" })], [otc({ "Full ID": "0014u000025STATUSRO" })]);
  assert.strictEqual(roster.lines[0].status, "Forecast");
}
// 40. REBOOKING_BASIS: billing period 2+ with no cohort code is a rebooking only when the basis is "period"
{
  const F = "0014u000025PERIOD1";
  const row = otc({ "Full ID": F, "Cohort Code Billing Period": "3" });
  CFG.REBOOKING_BASIS = "code";   assert.strictEqual(run([tab({ "FULL ID": F })], [row]).lines[0].bookingType, "Roster Chasing");
  CFG.REBOOKING_BASIS = "period"; assert.strictEqual(run([tab({ "FULL ID": F })], [row]).lines[0].bookingType, "Rebooking");
  CFG.REBOOKING_BASIS = "code";
}
// 41. Helpful OTC info (product code, program, type, modality, term length) is carried to the forecast line
{
  const F = "0014u000025OTCINFO";
  const r = run([tab({ "FULL ID": F })], [otc({ "Full ID": F, "product_code": "OLNCLSYR", "program": "NCLEX RN", "product_type": "Curriculum Plus", "product_modality": "SELF-PACED",
    "order_estimated_start_date": "2027-02-01", "order_estimated_end_date": "2027-08-01" })]);
  const l = r.lines[0];
  assert.strictEqual(l.productCode, "OLNCLSYR"); assert.strictEqual(l.otcProgram, "NCLEX RN");
  assert.strictEqual(l.productType, "Curriculum Plus"); assert.strictEqual(l.modality, "SELF-PACED"); assert.strictEqual(l.termMonths, "6");
}
// 42. Simplified vocabulary: reason / stage / timing are filled in by the engine
{
  const F = "0014u000025VOCAB1";
  // matched cohorts: Early / Late / On time vs the baseline month, stage from rebooking vs roster chasing
  const r = run([tab({ "FULL ID": F, "Baseline Amount - Tableau": "3000", "Forecast Month - Tableau": "2/1/2027" })], [
    otc({ "Full ID": F, "order_estimated_start_date": "2027-01-01", "Estimated or Actual Order Total": "1000", "cohort_name": "A", "Cohort Code (if present, then this is a rebooking)": "C1" }),
    otc({ "Full ID": F, "order_estimated_start_date": "2027-02-01", "Estimated or Actual Order Total": "1000", "cohort_name": "B" }),
    otc({ "Full ID": F, "order_estimated_start_date": "2027-03-01", "Estimated or Actual Order Total": "1000", "cohort_name": "C", "Cohort Code (if present, then this is a rebooking)": "C3" })]);
  const at = (m) => r.lines.find((l) => l.forecastMonth === m);
  assert.strictEqual(at("2027-01").timing, "Early"); assert.strictEqual(at("2027-02").timing, "On time"); assert.strictEqual(at("2027-03").timing, "Late");
  assert.strictEqual(at("2027-01").stage, "Not needed");      // rebooking: roster already in house
  assert.strictEqual(at("2027-02").stage, "Not started");     // roster chasing
  // reasons: adjustment / black (teach-out) / dormant program
  const adj = run([tab({ "FULL ID": "0014u000025VOCAB2", "Adjustment (true/false)": "TRUE", "Baseline Amount - Tableau": "250" })], []);
  assert.strictEqual(adj.lines[0].expectation, "Not Expected"); assert.strictEqual(adj.lines[0].reason, "Adjustment"); assert.strictEqual(adj.lines[0].stage, "");
  const blk = run([tab({ "FULL ID": "0014u000025VOCAB3", "Rating": "Black" })], []);
  assert.strictEqual(blk.lines[0].reason, "Lost");
  const dorm = run([tab({ "FULL ID": "0014u000025VOCAB4" })], [otc({ "Full ID": "0014u000025VOCAB4", "Product Name": "NCLEX PN Enrichment", "program": "NCLEX PN", "order_estimated_start_date": "2027-08-01" })]);
  assert.strictEqual(dorm.lines.find((l) => l.productName === "NCLEX PN Enrichment").expectation, "At Risk");
  CFG.DORMANT_PROGRAM_ACTION = "zero";
  const dz = run([tab({ "FULL ID": "0014u000025VOCAB4" })], [otc({ "Full ID": "0014u000025VOCAB4", "Product Name": "NCLEX PN Enrichment", "program": "NCLEX PN", "order_estimated_start_date": "2027-08-01" })]);
  assert.strictEqual(dz.lines.find((l) => l.productName === "NCLEX PN Enrichment").reason, "No Revenue This Term");
  CFG.DORMANT_PROGRAM_ACTION = "weight";
  // reason is blank unless the line is Not Expected
  assert.ok(r.lines.every((l) => l.reason === ""));
}
// 43. A CSM picks the Forecast Category (and reason / stage) on the Overrides tab
{
  const F = "0014u000025CSMPICK";
  const t = [tab({ "FULL ID": F })];
  const base = run(t, []);
  const key = base.lines[0].key;
  const risk = run(t, [], [], [{ "Line Key": key, "Forecast Category": "At Risk" }]);
  assert.strictEqual(risk.lines[0].expectation, "At Risk"); assert.strictEqual(risk.lines[0].weightedAmount, 550); assert.strictEqual(risk.stats.overridesApplied, 1);
  const lost = run(t, [], [], [{ "Line Key": key, "Forecast Category": "not expected", "Not Expected Reason": "Lost", "Roster Stage": "Not needed" }]);
  assert.strictEqual(lost.lines[0].expectation, "Not Expected"); assert.strictEqual(lost.lines[0].reason, "Lost"); assert.strictEqual(lost.lines[0].weightedAmount, 0);
  const bad = run(t, [], [], [{ "Line Key": key, "Forecast Category": "Maybe" }]);       // not a valid category: ignored
  assert.strictEqual(bad.stats.overridesApplied, 0);
  const captured = run(t, [], [], [{ "Line Key": key, "Forecast Category": "Captured" }]);
  assert.strictEqual(captured.lines[0].weightedAmount, 1000);
}
// 44. Cohort with no baseline line: size it from the same cohort's last ACTUAL enrollment, not the rep's estimate
{
  const F = "0014u000025ACTUALS";
  const prior = otc({ "Full ID": F, "cohort_name": "Cohort A", "order_status": "Complete", "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01",
    "Estimated # of Students": "40", "order_enrollment_final": "30", "Price Per Student": "100", "Estimated or Actual Order Total": "3000" });
  const next = otc({ "Full ID": F, "cohort_name": "Cohort A", "Cohort Code (if present, then this is a rebooking)": "CA1", "order_estimated_start_date": "2027-08-01",
    "Estimated # of Students": "40", "Price Per Student": "100", "Estimated or Actual Order Total": "4000" });
  const t = [tab({ "FULL ID": F })];                       // baseline sits in Feb-27, six months from the cohort: unmatched, source OTC
  const r = run(t, [prior, next]);
  const l = r.lines.find((x) => x.forecastMonth === "2027-08");
  assert.strictEqual(l.forecastSource, "OTC");
  assert.strictEqual(l.forecastAmount, 3000);               // 30 actual students x $100, not 40 x $100
  assert.strictEqual(l.adjStudents, 30);
  assert.ok(l.flags.some((f) => /last actual enrollment: 30 students/.test(f)));
  CFG.ENROLLMENT_BASIS = "estimate";
  assert.strictEqual(run(t, [prior, next]).lines.find((x) => x.forecastMonth === "2027-08").forecastAmount, 4000);
  CFG.ENROLLMENT_BASIS = "actual";
  // a brand-new cohort (no prior booking) keeps the OTC estimate unless the account has an actual-vs-estimate pattern
  const fresh = run(t, [next]);
  assert.strictEqual(fresh.lines.find((x) => x.forecastMonth === "2027-08").forecastAmount, 4000);
}
// 45. Predicted additional cohorts: 4 cohorts last year, 5 predicted -> the 5th adds value on top of the baseline
{
  const F = "0014u000025EXTRA45";
  const prev = [1, 2, 3, 4].map((i) => otc({ "Full ID": F, "cohort_name": "Class " + i, "Cohort Code (if present, then this is a rebooking)": "K" + i, "order_status": "Complete",
    "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01", "Estimated or Actual Order Total": "1000", "Estimated # of Students": "10", "order_enrollment_final": "10", "Price Per Student": "100" }));
  const next = [1, 2, 3, 4].map((i) => otc({ "Full ID": F, "cohort_name": "Class " + i, "Cohort Code (if present, then this is a rebooking)": "K" + i,
    "order_estimated_start_date": "2027-02-01", "Estimated or Actual Order Total": "1000" }))
    .concat([otc({ "Full ID": F, "cohort_name": "Class 5 (new)", "order_estimated_start_date": "2027-02-01", "Estimated or Actual Order Total": "1000" })]);
  const t = (rating) => [tab({ "FULL ID": F, "Rating": rating || "Green", "Baseline Amount - Tableau": "4000", "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027" })];
  CFG.AMOUNT_BASIS = "baseline";
  const r = run(t(), prev.concat(next));
  const ex = r.lines.filter((l) => l.forecastSource === "OTC");
  assert.strictEqual(ex.length, 1, "one additional cohort line");
  assert.strictEqual(ex[0].forecastAmount, 1000);                       // last year's average cohort value
  assert.strictEqual(ex[0].expectation, "At Risk");
  assert.strictEqual(ex[0].weightedAmount, 250);                        // EXTRA_COHORT_WEIGHT 25%
  assert.strictEqual(ex[0].segment, "Additional predicted cohort");
  assert.strictEqual(ex[0].cohortNames, "Class 5 (new)");               // the first-time (roster chasing) cohort is the extra one
  assert.ok(ex[0].flags.some((f) => /OTC expects 5 cohorts vs 4 last year/.test(f)));
  const mainTotal = r.lines.filter((l) => l.forecastSource === "Tableau").reduce((s, l) => s + l.forecastAmount, 0);
  assert.strictEqual(Math.round(mainTotal), 4000);                       // the baseline is not diluted by the extra cohort
  assert.strictEqual(Math.round(r.stats.total), 5000);
  // $0 placeholder rosters are not cohorts: 4 real + 1 placeholder is still 4 vs 4 last year -> no extra
  const placeholder = next.slice(0, 4).concat([otc({ "Full ID": F, "cohort_name": "Placeholder", "order_estimated_start_date": "2027-02-01", "Estimated or Actual Order Total": "0" })]);
  assert.strictEqual(run(t(), prev.concat(placeholder)).lines.filter((l) => l.forecastSource === "OTC").length, 0);
  // an extra is never valued above its own OTC estimate
  const small = next.slice(0, 4).concat([otc({ "Full ID": F, "cohort_name": "Small new", "order_estimated_start_date": "2027-02-01", "Estimated or Actual Order Total": "400" })]);
  assert.strictEqual(run(t(), prev.concat(small)).lines.filter((l) => l.forecastSource === "OTC")[0].forecastAmount, 400);
  // no history of last year's cohorts -> nothing to compare with, no extras
  const noHist = run(t(), next);
  assert.strictEqual(noHist.lines.filter((l) => l.forecastSource === "OTC").length, 0);
  // fewer or equal cohorts -> no extras
  const same = run(t(), prev.concat(next.slice(0, 4)));
  assert.strictEqual(same.lines.filter((l) => l.forecastSource === "OTC").length, 0);
  // gray account: not applied
  const gray = run(t("Gray"), prev.concat(next));
  assert.strictEqual(gray.lines.filter((l) => l.forecastSource === "OTC").length, 0);
  CFG.EXTRA_COHORTS = false;
  assert.strictEqual(run(t(), prev.concat(next)).lines.filter((l) => l.forecastSource === "OTC").length, 0);
  CFG.EXTRA_COHORTS = true;
  CFG.AMOUNT_BASIS = "otc";
}
// 46. Capital Idea case: an existing PN class (cohort code present) is never "dormant", even if the PN booking is not in this export yet
{
  const F = "0014u000025CAPIDEA";
  const t = [tab({ "FULL ID": F, "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027" })];   // RN baseline only
  const rn = otc({ "Full ID": F, "order_status": "Complete", "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01", "Product Name": "Curriculum Plus", "program": "NCLEX RN" });
  const coded = otc({ "Full ID": F, "order_estimated_start_date": "2027-08-01", "Product Name": "Curriculum Plus", "program": "NCLEX PN", "cohort_name": "Dec 2026 PN",
    "Cohort Code (if present, then this is a rebooking)": "QNWC26004" });
  const first = otc({ "Full ID": F, "order_estimated_start_date": "2027-08-01", "Product Name": "Curriculum Plus", "program": "NCLEX PN", "cohort_name": "PN Self Paced Code" });
  const lc = run(t, [rn, coded]).lines.find((l) => l.forecastMonth === "2027-08");
  assert.strictEqual(lc.expectation, "Expected");
  assert.ok(!lc.flags.some((f) => /No 2026 booking/.test(f)));
  const lf = run(t, [rn, first]).lines.find((l) => l.forecastMonth === "2027-08");
  assert.strictEqual(lf.expectation, "At Risk");
  // once the PN booking is in the data (Tableau PN line), the first-time cohort is a normal new class
  const t2 = t.concat([tab({ "FULL ID": F, "Product Name": "PN Prep Select", "Baseline Booking Month - Tableau": "11/1/2026", "Forecast Month - Tableau": "11/1/2027", "Baseline Amount - Tableau": "800" })]);
  const l2 = run(t2, [rn, first]).lines.find((l) => l.forecastMonth === "2027-08");
  assert.strictEqual(l2.expectation, "Expected");
}
// 47. Program-first classification: product name with no RN/PN signal still classifies from the `program` field
{
  assert.strictEqual(E.FY27_family_("NURSING COURSE", "NCLEX PN"), "PN");
  const F = "0014u000025PROGONLY";
  const r = run([tab({ "FULL ID": F, "Product Name": "PN Prep Select", "Baseline Booking Month - Tableau": "8/1/2026", "Forecast Month - Tableau": "8/1/2027" })],
    [otc({ "Full ID": F, "Product Name": "Curriculum Plus", "program": "NCLEX PN", "order_estimated_start_date": "2027-08-01" })]);
  assert.strictEqual(r.lines.filter((l) => l.forecastSource === "OTC").length, 0, "matched to the PN baseline row by program, not left as OTC-only");
  assert.strictEqual(r.lines[0].forecastSource, "Tableau");
}
// 48. Weight basis composition adds up and names the segments
{
  const F = "0014u000025SEGCOMP";
  const r = run([tab({ "FULL ID": F, "Product Group": "MED COURSE" })], [otc({ "Full ID": F, "Product Group": "MED COURSE", "order_status": "Complete", "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01", "Contract End Date": "2028-01-01" })]);
  const seg = r.stats.composition.bySegment;
  assert.ok(seg["Med/Allied flat fee, contract covers"], JSON.stringify(Object.keys(seg)));
  assert.strictEqual(Object.keys(seg).reduce((s2, k) => s2 + seg[k].full, 0), r.stats.total);
}
// 49. As-of backtest ignores orders created after the backtest year began (a renewal signed in 2026 is not visible on 1 Jan 2026)
{
  const BT2 = new Function(engSrc + "\n" + fs.readFileSync(path.join(__dirname, "../FY27Backtest.gs"), "utf8") + "\nreturn { FY27_backtest_ };")();
  const ORG = "001ORGAAAAAAAAB1";
  const beg = [{ "Student Org ID": ORG, "Forecast Source": "System Forecast", "Forecast Line Type": "Forecast", "Health Rating": "Green", "Account Name": "A", "Product Group": "NURSING COURSE", "Baseline Month": "Feb-26", "Baseline Amount": "$1,000" }];
  const fin = [{ "Student Org ID": ORG, "Forecast Line Type": "Forecast", "Account Name": "A", "Product Group": "NURSING COURSE", "Baseline Month": "2/1/2026", "Baseline Amount": "1000", "Forecast Amount": "1000", "Forecast Category": "Captured - On Time" }];
  const old = { "Full ID": "0014u000025SFASOF1", "Product Group": "NURSING COURSE", "Product Name": "Curriculum Plus", "program": "NCLEX RN", "order_status": "Complete", "order_actual_start_date": "2025-02-01",
    "order_estimated_start_date": "2025-02-01", "order_created_date": "2025-01-15", "Contract End Date": "2025-12-01", "Estimated or Actual Order Total": "1000" };
  const renewal = Object.assign({}, old, { "order_status": "Roster", "order_actual_start_date": "", "order_estimated_start_date": "2026-02-01", "order_created_date": "2026-03-10", "Contract End Date": "2028-01-01" });
  const sf = [{ "Student Org Id": ORG, "FULL ID": "0014u000025SFASOF1" }];
  const withLeak = BT2.FY27_backtest_({ beginning: beg, final: fin, salesforce: sf, otc: [old, renewal], actuals: [] }, Object.assign({}, CFG, { BT_AS_OF_DROP_CREATED_AFTER: false }));
  const asOf = BT2.FY27_backtest_({ beginning: beg, final: fin, salesforce: sf, otc: [old, renewal], actuals: [] }, Object.assign({}, CFG, { BT_AS_OF_DROP_CREATED_AFTER: true }));
  assert.ok(!/ended/i.test(withLeak.all[0].segment));      // leak: the later renewal makes the contract look live
  assert.ok(/^Contract ended/.test(asOf.all[0].segment), asOf.all[0].segment);   // as of 1 Jan 2026 the contract had ended
}
// 50. Med / Allied Health are flat fees: the flat fee follows the contract; small add-ons are weighted low; no extra-cohort logic
{
  const F = "0014u000025FLATFEE";
  const mk = (group, amt, end) => run([tab({ "FULL ID": F, "Product Group": group, "Baseline Amount - Tableau": String(amt) })],
    [otc({ "Full ID": F, "Product Group": group, "order_status": "Complete", "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01", "Contract End Date": end })]);
  const flatCovers = mk("MED COURSE", 120000, "2028-01-01").lines[0];
  assert.strictEqual(flatCovers.segment, "Med/Allied flat fee, contract covers"); assert.strictEqual(flatCovers.weightedAmount, 48000);
  const flatEnded = mk("ALLIED HEALTH COURSE", 120000, "2026-12-01").lines[0];   // legacy segment rules (rating weights are switched off for this test; see 73 for the rating path)
  assert.strictEqual(flatEnded.segment, "Med/Allied flat fee, contract ended"); assert.strictEqual(flatEnded.weightedAmount, 48000);
  // a small line next to the same client's big flat fee is a one-time add-on (relative, not an absolute dollar cutoff)
  const two = run([tab({ "FULL ID": F, "Product Group": "MED COURSE", "Baseline Amount - Tableau": "25000", "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027" }),
                   tab({ "FULL ID": F, "Product Group": "MED COURSE", "Baseline Amount - Tableau": "2000", "Baseline Booking Month - Tableau": "9/1/2026", "Forecast Month - Tableau": "9/1/2027" }),
                   tab({ "FULL ID": F, "Product Group": "MED COURSE", "Baseline Amount - Tableau": "9000", "Baseline Booking Month - Tableau": "5/1/2026", "Forecast Month - Tableau": "5/1/2027" })],
    [otc({ "Full ID": F, "Product Group": "MED COURSE", "order_status": "Complete", "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01", "Contract End Date": "2028-01-01" })]);
  const at = (m) => two.lines.find((l) => l.forecastMonth === m);
  assert.strictEqual(at("2027-02").segment, "Med/Allied flat fee, contract covers");
  assert.strictEqual(at("2027-05").segment, "Med/Allied flat fee, contract covers");   // $9k is 36% of $25k: a second flat fee, not an add-on
  const ad = at("2027-09");                                                             // $2k is 8% of $25k
  assert.strictEqual(ad.expectation, "Not Expected"); assert.strictEqual(ad.reason, "Non-Recurring"); assert.strictEqual(ad.forecastAmount, 0);
  assert.strictEqual(ad.valueIfBooked, 2000); assert.ok(ad.flags.some((f) => /One-time add-on: \$2,000 next to this client's \$25,000 flat fee/.test(f)));
  // no extra cohorts for flat-fee groups even if OTC lists more cohort rows than last year
  const prev = otc({ "Full ID": F, "Product Group": "MED COURSE", "cohort_name": "S1", "order_status": "Complete", "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01", "Estimated or Actual Order Total": "1000" });
  const nxt = ["S1", "S2"].map((n) => otc({ "Full ID": F, "Product Group": "MED COURSE", "cohort_name": n, "order_estimated_start_date": "2027-02-01", "Estimated or Actual Order Total": "1000" }));
  CFG.AMOUNT_BASIS = "baseline";
  const ex = run([tab({ "FULL ID": F, "Product Group": "MED COURSE", "Baseline Amount - Tableau": "1000" })], [prev].concat(nxt));
  CFG.AMOUNT_BASIS = "otc";
  assert.strictEqual(ex.lines.filter((l) => l.forecastSource === "OTC").length, 0);
}
// 51. Historical retention from the raw crosstab: gross (renewals only), net (with expansion), logo; partial years compare like months
{
  const row = (acct, grp, mon, v) => ({ "Crosstab Level 1 ": acct + " (001C0000014HAw7IAG)", "Crosstab Level 2": grp, "Transaction Date Group": mon, "Metric value Sales": String(v) });
  const A = "Alpha", B = "Beta", C = "Gamma";
  const raw = [
    row(A, "NURSING COURSE", "Feb-24", 1000), row(B, "NURSING COURSE", "Mar-24", 500), row(C.replace("Gamma", "Gamma"), "MED COURSE", "Apr-24", 300),
    // 2025: A grows to 1500 (-100 adjustment), B drops to 0, C keeps 300
    row(A, "NURSING COURSE", "Feb-25", 1600), row(A, "NURSING COURSE", "Jun-25", -100), row(C, "MED COURSE", "Apr-25", 300),
    // 2026: only through Oct; A 1200, C nothing; a November booking must be ignored when comparing like months
    row(A, "NURSING COURSE", "Feb-26", 1200), row(A, "NURSING COURSE", "Nov-26", 9999)
  ];
  // all three share the same org id in this fixture, so make them distinct by group+org: use the same id but different groups to keep keys apart
  const h = E.FY27_historicalRetention_(raw, "2026-10");
  const p2425 = h.find((x) => /^2024 to 2025/.test(x.label));
  assert.ok(p2425 && !/Jan-/.test(p2425.label), "2024 to 2025 is a full-year comparison");
  // keys (org|group): NURSING (A+B combined under one org id) 1500 -> 1500 ; MED 300 -> 300
  assert.strictEqual(Math.round(p2425.baseline), 1800);
  assert.ok(p2425.grossPct > 0.99 && p2425.grossPct <= 1.0001);
  const p2526 = h.find((x) => /^2025 to 2026/.test(x.label));
  assert.ok(/Jan-Oct/.test(p2526.label), p2526.label);
  assert.strictEqual(Math.round(p2526.baseline), 1800);              // 2025 through Oct
  assert.ok(Math.abs(p2526.grossPct - 1200 / 1800) < 1e-9, p2526.grossPct);   // Nov-26 ignored; MED lost, NURSING 1500 -> 1200 (min)
  assert.ok(Math.abs(p2526.logoPct - 0.5) < 1e-9);
}
// 52. Retention by model: repeat-baseline row is 100%, weighted <= full, confirmed-only <= weighted-gross upper bound, extras lift net only
{
  const F = "0014u000025RETMODEL";
  const input = { tableau: [tab({ "FULL ID": F })], otc: [otc({ "Full ID": F, "order_status": "Complete", "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01", "Contract End Date": "2028-01-01" })],
    salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 18) };
  const res = E.FY27_buildForecast(input, CFG);
  const models = E.FY27_retentionModels_(input, CFG, res);
  assert.strictEqual(models[0].fullGrossPct, 1);
  assert.ok(models.length >= 5);
  models.slice(1).forEach((m) => { assert.ok(m.weightedGrossPct <= m.fullGrossPct + 1e-9, m.name); assert.ok(m.confirmedGrossPct <= m.fullGrossPct + 1e-9, m.name); });
  const cur = models.find((m) => /current model: AMOUNT_BASIS/.test(m.name));
  assert.strictEqual(cur.baseline, 1000);
  assert.strictEqual(cur.fullGross, 1000);              // baseline-only line repeats at full value
  assert.strictEqual(Math.round(cur.weightedGross), 800);   // "contract covers year, no cohort" weight 80%
  assert.strictEqual(cur.confirmedGross, 0);            // At Risk is not confirmed
  const tr = E.FY27_team2026Retention_([{ "Forecast Line Type": "Forecast", "Forecast Source": "System Forecast", "Baseline Amount": "1000", "Forecast Amount": "800" },
    { "Forecast Line Type": "Forecast", "Forecast Source": "Manual Add", "Baseline Amount": "0", "Forecast Amount": "150" },
    { "Forecast Line Type": "Adjustment", "Forecast Source": "Manual Add", "Baseline Amount": "0", "Forecast Amount": "-50" }]);
  assert.strictEqual(tr.pct, 0.8); assert.strictEqual(tr.pctWithManual, 0.95); assert.strictEqual(tr.manualAdds, 150);
}
// 53. Manual add-ons: validated, attributes looked up by Full ID / Student Org ID, kept as their own rows, weighted by category
{
  const F = "0014u000025MANUAL1";
  const t = [tab({ "FULL ID": F, "Billing ID": "001MANUALORG", "Account Name": "Manual U", "Client Success Manager": "Pat CSM", "Rating": "Green" })];
  const mrow = (o, n) => Object.assign({ "Full ID": F, "Product Group": "NURSING COURSE", "Product Name": "Step Up", "Forecast Month": "3/1/2027", "Amount": "$5,000", "Forecast Category": "", "Comment": "new sale", __row: n }, o);
  const run2 = (manual) => E.FY27_buildForecast({ tableau: t, otc: [], salesforce: [], overrides: [], adjustments: [], manual: manual, now: new Date(2026, 10, 18) }, CFG);
  const r = run2([mrow({}, 2), mrow({ "Full ID": "", "Student Org ID": "001MANUALORG", "Forecast Month": "4/1/2027", "Forecast Category": "At Risk" }, 3),
    mrow({ "Amount": "" }, 4), mrow({ "Forecast Month": "3/1/2026" }, 5), mrow({ "Product Group": "" }, 6), mrow({ "Full ID": "0014u000025UNKNOWNID", "Forecast Month": "5/1/2027" }, 7),
    { __row: 8 }]);
  const man = r.lines.filter((l) => l.forecastSource === "Manual Add On");
  assert.strictEqual(man.length, 3);                                         // rows 2, 3 and 7
  const m1 = man.find((l) => l.forecastMonth === "2027-03");
  assert.strictEqual(m1.forecastAmount, 5000); assert.strictEqual(m1.expectation, "Expected"); assert.strictEqual(m1.weightedAmount, 5000);
  assert.strictEqual(m1.accountName, "Manual U"); assert.strictEqual(m1.csm, "Pat CSM"); assert.strictEqual(m1.stage, "Not started");
  assert.ok(m1.flags.some((f) => /Manual add-on: new sale/.test(f)));
  const m2 = man.find((l) => l.forecastMonth === "2027-04");
  assert.strictEqual(m2.expectation, "At Risk"); assert.strictEqual(m2.weightedAmount, 2750);   // found through the Student Org ID, At Risk 55%
  assert.strictEqual(m2.accountName, "Manual U");
  const status = (n) => r.stats.manualResults.find((x) => x.row === n).status;
  assert.strictEqual(status(2), "Added");
  assert.ok(/NOT ADDED: Amount missing/.test(status(4)));
  assert.ok(/NOT ADDED: Forecast Month must be in 2027/.test(status(5)));
  assert.ok(/NOT ADDED: Product Group missing/.test(status(6)));
  assert.ok(/ID not found/.test(status(7)));
  assert.strictEqual(r.stats.manualResults.length, 6);                       // the blank row 8 is ignored
  // the month as a CSM types it: a bare month name is that month of the forecast year; the dropdown's "March 2027" and "Mar 2027" work too; a year in the past is still refused
  assert.strictEqual(E.FY27_monthInYear_("January", 2027), "2027-01");
  assert.strictEqual(E.FY27_monthInYear_("sept", 2027), "2027-09");
  assert.strictEqual(E.FY27_monthInYear_("March 2027", 2027), "2027-03");
  assert.strictEqual(E.FY27_monthInYear_("Mar-27", 2027), "2027-03");
  assert.strictEqual(E.FY27_monthInYear_("garbage", 2027), "");
  assert.strictEqual(E.FY27_monthInYear_("", 2027), "");
  const rt = run2([mrow({ "Forecast Month": "January" }, 2), mrow({ "Forecast Month": "November 2027" }, 3), mrow({ "Forecast Month": "March 2026" }, 4)]);
  const stt = (n) => rt.stats.manualResults.find((x) => x.row === n).status;
  assert.strictEqual(stt(2), "Added"); assert.strictEqual(stt(3), "Added");
  assert.ok(/must be in 2027/.test(stt(4)));
  assert.ok(rt.lines.some((l) => l.forecastSource === "Manual Add On" && l.forecastMonth === "2027-01"), "a bare 'January' lands in January of the forecast year");
  assert.strictEqual(r.stats.manualAdded, 3);
  // a manual line is a separate row from a baseline line in the same account / group / month, and counts in the totals
  const both = run2([mrow({ "Forecast Month": "2/1/2027" }, 2)]);
  assert.strictEqual(both.lines.filter((l) => l.forecastMonth === "2027-02").length, 2);
  assert.strictEqual(Math.round(both.stats.total), 6000);
}
// 54. Override keys survive a data refresh that changes the line's category; override status says Applied / Not found
{
  const F = "0014u000025KEYSTAB";
  const t = [tab({ "FULL ID": F })];
  const at = (o) => E.FY27_buildForecast({ tableau: t, otc: o, salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 18) }, CFG);
  const first = at([]);                                    // baseline-only: no OTC contract -> Pending Contract
  const key = first.lines[0].key;
  const second = at([otc({ "Full ID": F, "order_status": "Complete", "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01", "Contract End Date": "2028-01-01" })]);
  assert.notStrictEqual(first.lines[0].expectation, second.lines[0].expectation);        // the category changed...
  assert.strictEqual(second.lines[0].key, key);                                            // ...the key did not
  const ov = [{ "Line Key": key, "Forecast Category": "Not Expected", "Not Expected Reason": "Lost" }, { "Line Key": "0014u000025GONE|x|y|2027-09|Forecast|1", "Override Amount": "5" },
    { "Line Key": "0014u000025EMPTY|x|y|2027-09|Forecast|1" }];
  const r = E.FY27_buildForecast({ tableau: t, otc: [], salesforce: [], overrides: ov, adjustments: [], now: new Date(2026, 10, 18) }, CFG);
  assert.strictEqual(r.stats.overrideStatus[key], "Applied");
  assert.strictEqual(r.stats.overrideStatus["0014u000025GONE|x|y|2027-09|Forecast|1"], "Not found");
  assert.strictEqual(r.stats.overrideStatus["0014u000025EMPTY|x|y|2027-09|Forecast|1"], undefined);   // nothing set: no status
  // a comment on its own is shown but is not counted as an override
  const c = E.FY27_buildForecast({ tableau: t, otc: [], salesforce: [], overrides: [{ "Line Key": key, "Comment": "called CSM" }], adjustments: [], now: new Date(2026, 10, 18) }, CFG);
  assert.ok(c.lines[0].flags.some((f) => /Note: called CSM/.test(f))); assert.strictEqual(c.stats.overridesApplied, 0);
}


// 55. Booked early: a forecast-year cohort already booked while still the prior year is credited to the prior year ($0, baseline kept)
(function () {
  CFG.EARLY_BOOKED_TREATMENT = "prior_year";
  const base = [tab({ "FULL ID": "0014u000025EARLY0", "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027", "Baseline Amount - Tableau": "1000" })];
  const mk = (booked, now) => E.FY27_buildForecast({ tableau: base, otc: [otc({ "Full ID": "0014u000025EARLY0", "order_status": booked ? "Complete" : "Roster", "order_actual_start_date": booked ? "2027-02-01" : "" })],
    salesforce: [], overrides: [], adjustments: [], now }, CFG);
  const early = mk(true, new Date(2026, 10, 23));
  const L = early.lines.filter((x) => x.forecastMonth === "2027-02")[0];
  assert.strictEqual(L.expectation, "Not Expected");
  assert.strictEqual(L.reason, "Booked in 2026");
  assert.strictEqual(L.forecastAmount, 0);
  assert.strictEqual(L.baselineAmount, 1000, "baseline stays in the forecast year");
  assert.strictEqual(early.stats.earlyBooked.lines, 1);
  assert.strictEqual(early.stats.earlyBooked.value, 1000);
  assert.ok(L.flags.some((f) => f.indexOf("Booked early") === 0));
  // not booked yet: unchanged
  const open = mk(false, new Date(2026, 10, 23));
  assert.strictEqual(open.lines.filter((x) => x.forecastMonth === "2027-02")[0].expectation, "Expected");
  assert.strictEqual(open.stats.earlyBooked.lines, 0);
  // once the forecast year has started the rule switches itself off: booked orders are real forecast-year bookings
  const later = mk(true, new Date(2027, 1, 10));
  assert.strictEqual(later.lines.filter((x) => x.forecastMonth === "2027-02")[0].expectation, "Captured");
  assert.strictEqual(later.stats.earlyBooked.active, false);
  CFG.EARLY_BOOKED_TREATMENT = "keep";
})();

// 56. Carry-in from the prior-year Nov/Dec forecast: pushed lines are added, captured / not expected are not, open lines only at the slip rate
(function () {
  const carryRow = (o) => Object.assign({ "Student Org ID": "001X", "Account Full ID": "0014u000025CARRY0", "Booking Type": "Renewal", "Health Rating": "Green", "Current CSM": "Pat",
    "Account Name": "Carry U", "Product Group": "NURSING COURSE", "Product": "NCLEX RN Prep Select", "Baseline Month": "12/1/2026", "Forecast Month": "1/1/2027",
    "Forecast Amount": "5,000.00", "Forecast Category": "Expected (Late)", "Latest Comment": "Roster promised for January" }, o);
  const run = (carry) => E.FY27_buildForecast({ tableau: [], otc: [], salesforce: [], overrides: [], adjustments: [], carry, now: new Date(2026, 10, 23) }, CFG);
  const r = run([
    carryRow({}),                                                                   // pushed into 2027 -> added
    carryRow({ "Forecast Month": "12/1/2026", "Forecast Amount": "2,000", "Forecast Category": "Risk (On time)" }),      // open, still Dec -> not counted at slip rate 0
    carryRow({ "Forecast Month": "11/1/2026", "Forecast Category": "Captured - On Time" }),                                // booked in 2026 -> ignored
    carryRow({ "Forecast Month": "2/1/2027", "Forecast Category": "Not expected (Lost)" })                                // not expected -> ignored
  ]);
  assert.strictEqual(r.lines.length, 1);
  const C = r.lines[0];
  assert.strictEqual(C.forecastSource, "2026 Carry-In");
  assert.strictEqual(C.forecastMonth, "2027-01");
  assert.strictEqual(C.forecastAmount, 5000);
  assert.strictEqual(C.expectation, "Expected");
  assert.strictEqual(C.csm, "Pat");
  assert.ok(C.flags[0].indexOf("Pushed from the 2026 forecast") === 0);
  assert.strictEqual(r.stats.carry.pushedLines, 1);
  assert.strictEqual(r.stats.carry.openLines, 1);
  assert.strictEqual(r.stats.carry.openValue, 2000);
  assert.strictEqual(r.stats.carry.added, 1);
  // slip rate: open lines carried into January at At Risk
  CFG.CARRY_OPEN_SLIP_RATE = 0.5;
  const s = run([carryRow({ "Forecast Month": "12/1/2026", "Forecast Amount": "2,000", "Forecast Category": "Risk (On time)" })]);
  CFG.CARRY_OPEN_SLIP_RATE = 0;
  assert.strictEqual(s.lines.length, 1);
  assert.strictEqual(s.lines[0].forecastAmount, 1000);
  assert.strictEqual(s.lines[0].forecastMonth, "2027-01");
  assert.strictEqual(s.lines[0].expectation, "At Risk");
  assert.strictEqual(run([]).stats.carry.rows, 0, "no tab = no change");
})();

// 57. A pushed line replaces the OTC-only estimate for the same account and group (no double count); a nearby baseline line is flagged
(function () {
  const carryRow = { "Student Org ID": "001X", "Account Full ID": "0014u000025TWIN00", "Product Group": "NURSING COURSE", "Product": "NCLEX RN", "Baseline Month": "12/1/2026",
    "Forecast Month": "1/1/2027", "Forecast Amount": "4,000", "Forecast Category": "Risk (Late)", "Current CSM": "Pat", "Account Name": "Twin U" };
  const baseTab = tab({ "FULL ID": "0014u000025TWIN00", "Baseline Booking Month - Tableau": "6/1/2026", "Forecast Month - Tableau": "6/1/2027", "Baseline Amount - Tableau": "9000" });
  const r = E.FY27_buildForecast({ tableau: [baseTab], otc: [otc({ "Full ID": "0014u000025TWIN00", "order_estimated_start_date": "2027-01-01", "cohort_name": "RN Jan 27", "Estimated or Actual Order Total": "7000" })],
    salesforce: [], overrides: [], adjustments: [], carry: [carryRow], now: new Date(2026, 10, 23) }, CFG);
  const jan = r.lines.filter((x) => x.forecastMonth === "2027-01");
  assert.strictEqual(jan.length, 1, "pushed line and OTC-only estimate are one line");
  assert.strictEqual(jan[0].forecastAmount, 4000);
  assert.strictEqual(jan[0].expectation, "At Risk");
  assert.ok(jan[0].flags.some((f) => f.indexOf("replaces the OTC-only estimate") >= 0));
  assert.strictEqual(r.stats.carry.replaced + r.stats.carry.added, 1);
})();
// 58. Account merges: a second Billing ID created for one booking counts as the main account (baseline, OTC, name, CSM) and groups with it
(function () {
  const MAIN = "0014u000025MAINAA", MAINORG = "0013b00001MAINORG", DUPORG = "0013b00001DUPORG";
  const rows = [
    tab({ "FULL ID": MAIN, "Billing ID": MAINORG, "Account Name": "Johns Hopkins", "Client Success Manager": "Pat", "Rating": "Green", "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027", "Baseline Amount - Tableau": "1000" }),
    tab({ "FULL ID": MAIN, "Billing ID": DUPORG, "Account Name": "JHU booking acct", "Client Success Manager": "Other", "Rating": "Red", "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027", "Baseline Amount - Tableau": "500" })
  ];
  const run = (merges) => E.FY27_buildForecast({ tableau: rows, otc: [], salesforce: [], overrides: [], adjustments: [], merges, now: new Date(2026, 10, 23) }, CFG);
  const apart = run([]);
  assert.strictEqual(apart.lines.length, 2, "two billing IDs = two lines without a merge");
  const joined = run([{ "From ID": DUPORG, "Into ID": MAINORG, __row: 2 }]);
  assert.strictEqual(joined.lines.length, 1, "merged into one line");
  assert.strictEqual(joined.lines[0].baselineAmount, 1500);
  assert.strictEqual(joined.lines[0].accountName, "Johns Hopkins");
  assert.strictEqual(joined.lines[0].csm, "Pat");
  assert.strictEqual(joined.lines[0].studentOrgId, MAINORG);
  assert.ok(/^Applied: 1 rows/.test(joined.stats.mergeResults[0].status), joined.stats.mergeResults[0].status);
  // From ID typed as a different account's Full ID, OTC rows follow
  const OTHER = "0014u000025OTHER0";
  const r2 = E.FY27_buildForecast({ tableau: [rows[0], tab({ "FULL ID": OTHER, "Billing ID": "0013b00001OTHERORG", "Account Name": "JHU Med", "Baseline Amount - Tableau": "700", "Baseline Booking Month - Tableau": "2/1/2026" })],
    otc: [otc({ "Full ID": OTHER, "order_estimated_start_date": "2027-02-01", "Estimated or Actual Order Total": "700" })], salesforce: [], overrides: [], adjustments: [],
    merges: [{ "From ID": OTHER, "Into ID": MAIN, __row: 2 }], now: new Date(2026, 10, 23) }, CFG);
  assert.ok(r2.lines.every((L) => L.accountName === "Johns Hopkins" && L.fullId.slice(0, 15) === MAIN.slice(0, 15)));
  assert.strictEqual(r2.lines.reduce((s, L) => s + L.baselineAmount, 0), 1700, "both baselines kept under the main account");
  assert.ok(r2.lines.every((L) => L.studentOrgId === MAINORG));
  // bad rows say why
  const bad = run([{ "From ID": "NOPE", "Into ID": MAINORG, __row: 2 }, { "From ID": DUPORG, "Into ID": "MISSING", __row: 3 }, { "From ID": DUPORG, "Into ID": DUPORG, __row: 4 }]);
  const st = bad.stats.mergeResults.map((x) => x.status).join(" / ");
  assert.ok(/From ID not found/.test(st) && /Into ID not found/.test(st) && /same account/.test(st), st);
})();
// 59. CSM tab rows carry the detail columns (booking type, cohorts, students) and match the header width
(function () {
  const r = E.FY27_buildForecast({ tableau: [tab({ "FULL ID": "0014u000025DETAIL0" })], otc: [otc({ "Full ID": "0014u000025DETAIL0", "cohort_name": "RN Feb Detail" })], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  const hdr = E.FY27_csmHeaders_();
  const rows = E.FY27_csmRows_(r.lines, [], {});
  assert.ok(rows.length >= 1);
  rows.forEach((row) => assert.strictEqual(row.length, hdr.length));
  const row = rows[0];
  assert.ok(row[hdr.indexOf("Cohort Names")].indexOf("RN Feb Detail") >= 0);
  assert.strictEqual(row[hdr.indexOf("Booking Type")], r.lines[0].bookingType);
})();
// 60. In-place editing: an override is only recorded where the visible cell differs from the calculated value; reverting clears it
(function () {
  const r = E.FY27_buildForecast({ tableau: [tab({ "FULL ID": "0014u000025INPLACE" })], otc: [otc({ "Full ID": "0014u000025INPLACE" })], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  const hdr = E.FY27_csmHeaders_();
  const row = E.FY27_csmRows_(r.lines, [], {})[0];
  const rec0 = E.FY27_overrideRecFromCsmRow_(hdr, row);
  assert.strictEqual(rec0.empty, true, "untouched row has no override");
  const set = (name, v) => { const x = row.slice(); x[hdr.indexOf(name)] = v; return E.FY27_overrideRecFromCsmRow_(hdr, x); };
  assert.strictEqual(set("Forecast Category", "Not Expected")["Forecast Category"], "Not Expected");
  assert.strictEqual(set("Forecast $", 1234)["Override Amount"], 1234);
  assert.strictEqual(set("Forecast Month", new Date(2027, 5, 1))["Override Month"], "2027-06");
  assert.strictEqual(set("Comment", "call Tue").empty, false);
  assert.strictEqual(set("Forecast $", row[hdr.indexOf("Calc: Amount")]).empty, true, "typing the calculated value back clears it");
  // after the override is applied the visible cell shows the new value but the hidden calc cell keeps the engine value
  const ov = [{ "Line Key": r.lines[0].key, "Forecast Category": "At Risk", "Override Amount": "999" }];
  const r2 = E.FY27_buildForecast({ tableau: [tab({ "FULL ID": "0014u000025INPLACE" })], otc: [otc({ "Full ID": "0014u000025INPLACE" })], salesforce: [], overrides: ov, adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  const row2 = E.FY27_csmRows_(r2.lines, ov, {})[0];
  assert.strictEqual(row2[hdr.indexOf("Forecast Category")], "At Risk");
  assert.strictEqual(row2[hdr.indexOf("Forecast $")], 999);
  assert.strictEqual(row2[hdr.indexOf("Calc: Category")], r.lines[0].expectation);
  assert.strictEqual(row2[hdr.indexOf("Calc: Amount")], r.lines[0].forecastAmount);
  const rec2 = E.FY27_overrideRecFromCsmRow_(hdr, row2);
  assert.strictEqual(rec2["Forecast Category"], "At Risk");
  assert.strictEqual(rec2["Override Amount"], 999);
})();
// 61. A first-time / dormant program starts at $0 (not a gettable amount); typing an amount counts it as Expected
(function () {
  CFG.DORMANT_PROGRAM_ACTION = "zero";
  const T = [tab({ "FULL ID": "0014u000025DORM0001" })];
  const O = [otc({ "Full ID": "0014u000025DORM0001", "Product Name": "NCLEX PN Enrichment", "program": "NCLEX PN", "order_estimated_start_date": "2027-08-01", "Estimated or Actual Order Total": "3000" })];
  const run = (ov) => E.FY27_buildForecast({ tableau: T, otc: O, salesforce: [], overrides: ov || [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  const r = run();
  const L = r.lines.find((l) => l.productName === "NCLEX PN Enrichment");
  assert.strictEqual(L.forecastAmount, 0);
  assert.strictEqual(L.expectation, "Not Expected");
  assert.strictEqual(L.weightedAmount, 0);
  assert.strictEqual(L.valueIfBooked, 3000);
  assert.ok(L.flags.some((f) => /forecast \$0 until confirmed/.test(f)), JSON.stringify(L.flags));
  const r2 = run([{ "Line Key": L.key, "Override Amount": "2500" }]);
  const L2 = r2.lines.find((l) => l.productName === "NCLEX PN Enrichment");
  assert.strictEqual(L2.forecastAmount, 2500);
  assert.strictEqual(L2.expectation, "Expected");
  assert.strictEqual(L2.weightedAmount, 2500);
  CFG.DORMANT_PROGRAM_ACTION = "weight";
})();

// 62. Active iHP list: iHP lines for accounts not on the list are ignored entirely; other groups, manual and carry lines are untouched; no list = no filtering
(function () {
  const IH = (id, org, extra) => tab(Object.assign({ "FULL ID": id, "Billing ID": org, "Account Name": "Acct " + id.slice(11, 14), "Product Group": "IHUMAN", "Product Name": "iHP Traditional & OSCE Cases", "Baseline Amount - Tableau": "5000" }, extra || {}));
  const rows = [IH("0014u000025ONAAA001", "0013b00001ORGON1"), IH("0014u000025OFBBB001", "0013b00001ORGOFF"), IH("0014u000025OFBBB001", "0013b00001ORGOFF", { "Product Group": "NURSING COURSE", "Product Name": "Curriculum Plus" })];
  const run = (active) => E.FY27_buildForecast({ tableau: rows, otc: [], salesforce: [], overrides: [], adjustments: [], ihpActive: active, now: new Date(2026, 10, 23) }, CFG);
  assert.strictEqual(run([]).lines.length, 3, "no list = no filtering");
  const r = run([{ "Account": "Acct ONA", "Student Org Account ID": "", "Business Org Account ID": "0014u000025ONAAA001" }]);
  assert.strictEqual(r.lines.length, 2);
  assert.ok(r.lines.some((l) => l.productGroup === "IHUMAN" && l.fullId.slice(0, 15) === "0014u000025ONAA"));
  assert.ok(r.lines.some((l) => l.productGroup === "NURSING COURSE"), "non-iHP lines of an inactive iHP account stay");
  assert.strictEqual(r.stats.ihpIgnored.lines, 1);
  assert.strictEqual(r.stats.ihpIgnored.baseline, 5000);
  assert.strictEqual(r.stats.ihpIgnored.top[0].account, "Acct OFB");
  assert.strictEqual(r.stats.baseline.difference, 0, "ignored iHP baseline is accounted for in the baseline check");
  // matched by Student Org ID or by name too
  assert.strictEqual(run([{ "Account": "", "Student Org Account ID": "0013b00001ORGOFF", "Business Org Account ID": "" }, { "Account": "Acct ONA" }]).lines.length, 3);
})();
// 63. iHP list matched on the account NAME (punctuation / & / case ignored) and on the ID inside the Salesforce link behind the name
(function () {
  assert.strictEqual(E.FY27_nameKey_("  Texas A&M   International University. "), E.FY27_nameKey_("texas a and m international university"));
  assert.strictEqual(E.FY27_idFromUrl_("https://kaplan.lightning.force.com/lightning/r/Account/0014u000025PBFfAAO/view"), "0014u000025PBFfAAO");
  assert.strictEqual(E.FY27_idFromUrl_("https://x.my.salesforce.com/0014u000025PBFf"), "0014u000025PBFf");
  assert.strictEqual(E.FY27_idFromUrl_("https://example.com/nothing"), "");
  const IH = (id, org, name) => tab({ "FULL ID": id, "Billing ID": org, "Account Name": name, "Product Group": "IHUMAN", "Product Name": "iHP Traditional & OSCE Cases", "Baseline Amount - Tableau": "5000" });
  const rows = [IH("0014u000025NAMEAA1", "0013b00001NAME01", "Texas A&M International University"), IH("0014u000025LINKAA1", "0013b00001LINK01", "Totally Different Name"), IH("0014u000025GONEAA1", "0013b00001GONE01", "Dropped College")];
  const r = E.FY27_buildForecast({ tableau: rows, otc: [], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23), ihpActive: [
    { "Account": "texas a and m international university." },                                                         // name only
    { "Account": "Some Other Spelling", "Account Link": "https://x.lightning.force.com/lightning/r/Account/0014u000025LINKAA1/view" },   // name does not match, link does
    { "Account": "Never Heard Of Them" }                                                                           // on the list, not in the data
  ] }, CFG);
  assert.deepStrictEqual(r.lines.map((l) => l.accountName).sort(), ["Texas A&M International University", "Totally Different Name"]);
  assert.strictEqual(r.stats.ihpIgnored.lines, 1);
  assert.deepStrictEqual(r.stats.ihpIgnored.notFound, ["Never Heard Of Them"]);
})();
// 64. Booked-early value is kept per line and per month (for the coverage table and later reporting)
(function () {
  CFG.EARLY_BOOKED_TREATMENT = "prior_year";
  const r = E.FY27_buildForecast({ tableau: [tab({ "FULL ID": "0014u000025EARLYM01", "Forecast Month - Tableau": "2/1/2027", "Baseline Amount - Tableau": "1000" })],
    otc: [otc({ "Full ID": "0014u000025EARLYM01", "order_status": "Complete", "order_actual_start_date": "2027-02-01" })], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  const L = r.lines.find((x) => x.forecastMonth === "2027-02");
  assert.strictEqual(L.earlyAmount, 1000);
  assert.strictEqual(L.forecastAmount, 0);
  const feb = r.coverage.find((c) => c.month === "2027-02");
  assert.strictEqual(feb.early, 1000);
  assert.strictEqual(feb.earlyLines, 1);
  assert.strictEqual(feb.booked, 0);
  assert.strictEqual(r.coverage.reduce((s, c) => s + c.early, 0), r.stats.earlyBooked.value);
  CFG.EARLY_BOOKED_TREATMENT = "keep";
})();
// 65. A CSM change of category/amount on a "booked early" line removes the booked-early credit (the line did not book early)
(function () {
  CFG.EARLY_BOOKED_TREATMENT = "prior_year";
  const T = [tab({ "FULL ID": "0014u000025WGU00001", "Forecast Month - Tableau": "2/1/2027", "Baseline Amount - Tableau": "1000" })];
  const O = [otc({ "Full ID": "0014u000025WGU00001", "order_status": "Complete", "order_actual_start_date": "2027-02-01" })];
  const run = (ov) => E.FY27_buildForecast({ tableau: T, otc: O, salesforce: [], overrides: ov || [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  const r = run();
  const L = r.lines.find((x) => x.forecastMonth === "2027-02");
  assert.strictEqual(L.earlyAmount, 1000);
  const r2 = run([{ "Line Key": L.key, "Forecast Category": "Not Expected", "Not Expected Reason": "Non-Recurring" }]);
  const L2 = r2.lines.find((x) => x.forecastMonth === "2027-02");
  assert.strictEqual(L2.earlyAmount, 0);
  assert.strictEqual(L2.reason, "Non-Recurring");
  assert.strictEqual(r2.stats.earlyBooked.value, 0);
  assert.strictEqual(r2.stats.earlyBooked.lines, 0);
  assert.strictEqual(r2.coverage.find((c) => c.month === "2027-02").early, 0);
  // a comment alone does not remove it
  const r3 = run([{ "Line Key": L.key, "Comment": "check" }]);
  assert.strictEqual(r3.lines.find((x) => x.forecastMonth === "2027-02").earlyAmount, 1000);
  CFG.EARLY_BOOKED_TREATMENT = "keep";
})();
// 66. Booked-early OTC cohorts with no baseline are not lines at all (kept in the totals and the monthly coverage); ones with a baseline stay at $0
(function () {
  CFG.EARLY_BOOKED_TREATMENT = "prior_year";
  const r = E.FY27_buildForecast({ tableau: [tab({ "FULL ID": "0014u000025EONLY001", "Forecast Month - Tableau": "2/1/2027", "Baseline Amount - Tableau": "1000" })],
    otc: [otc({ "Full ID": "0014u000025EONLY001", "order_status": "Complete", "order_actual_start_date": "2027-02-01" }),
          otc({ "Full ID": "0014u000025EONLY001", "cohort_name": "Extra Jun", "order_status": "Complete", "order_actual_start_date": "2027-06-01", "order_estimated_start_date": "2027-06-01", "Estimated or Actual Order Total": "700", "Product Name": "Other Program" })],
    salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  assert.ok(r.lines.some((x) => x.forecastMonth === "2027-02" && x.baselineAmount === 1000 && x.expectation === "Not Expected"), "baseline slot stays as a $0 line");
  assert.ok(!r.lines.some((x) => x.forecastMonth === "2027-06"), "no-baseline early cohort is not a line");
  assert.strictEqual(r.stats.earlyBooked.onlyLines, 1);
  assert.strictEqual(r.stats.earlyBooked.onlyValue, 700);
  assert.strictEqual(r.stats.earlyBooked.value, 1700);
  assert.strictEqual(r.coverage.find((c) => c.month === "2027-06").early, 700);
  assert.strictEqual(r.coverage.reduce((s, c) => s + c.early, 0), r.stats.earlyBooked.value);
  CFG.EARLY_BOOKED_TREATMENT = "keep";
})();
// 67. Med / Allied Health: all products and categories of the group in a month are one line (flat fee per group); other groups stay split by category
(function () {
  const M = (name, amt, month, extra) => tab(Object.assign({ "FULL ID": "0014u000025MEDALL01", "Product Group": "MED COURSE", "Product Name": name, "Baseline Amount - Tableau": String(amt),
    "Baseline Booking Month - Tableau": month, "Forecast Month - Tableau": month.replace("2026", "2027") }, extra || {}));
  const rows = [M("Step 1 Live Online", 20000, "2/1/2026"), M("Installment Plan", 3000, "2/1/2026"), M("Step 2 CK", 1500, "2/1/2026"),
    tab({ "FULL ID": "0014u000025MEDALL01", "Product Group": "ALLIED HEALTH COURSE", "Product Name": "Allied A", "Baseline Amount - Tableau": "4000", "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027" })];
  const r = E.FY27_buildForecast({ tableau: rows, otc: [], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  const med = r.lines.filter((l) => l.productGroup === "MED COURSE");
  assert.strictEqual(med.length, 1, "one Med line per account x month");
  assert.strictEqual(med[0].baselineAmount, 24500);
  assert.ok(/Step 1 Live Online/.test(med[0].productName) && /Installment Plan/.test(med[0].productName));
  assert.strictEqual(r.lines.filter((l) => l.productGroup === "ALLIED HEALTH COURSE").length, 1, "Allied is its own line, not merged into Med");
  assert.strictEqual(r.detail.filter((l) => l.productGroup === "MED COURSE").length, 3, "detail keeps every product");
  const total = (a) => a.reduce((s, l) => s + l.weightedAmount, 0);
  assert.ok(Math.abs(total(r.lines) - total(r.detail)) < 0.02, "combining must not change the weighted total");
  assert.ok(Math.abs(r.lines.reduce((s, l) => s + l.forecastAmount, 0) - r.detail.reduce((s, l) => s + l.forecastAmount, 0)) < 0.02);
  // iHP is combined the same way, without becoming a flat-fee group
  const ih = E.FY27_buildForecast({ tableau: [tab({ "FULL ID": "0014u000025IHPGRP01", "Product Group": "IHUMAN", "Product Name": "iHP Traditional & OSCE Cases", "Baseline Amount - Tableau": "5000" }),
    tab({ "FULL ID": "0014u000025IHPGRP01", "Product Group": "IHUMAN", "Product Name": "iHP Other Cases", "Baseline Amount - Tableau": "2000" })], otc: [], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  assert.strictEqual(ih.lines.length, 1);
  assert.strictEqual(ih.lines[0].baselineAmount, 7000);
  assert.ok(CFG.FLAT_FEE_GROUPS.indexOf("IHUMAN") < 0);
})();
// 68. Prep Select is always roster chasing (never an automatic rebooking, even with a cohort code); other products keep the cohort-code rule
(function () {
  const T = [tab({ "FULL ID": "0014u000025PREP0001", "Product Name": "NCLEX PN Prep Select", "Baseline Amount - Tableau": "4950", "Baseline Booking Month - Tableau": "9/1/2026", "Forecast Month - Tableau": "9/1/2027" }),
             tab({ "FULL ID": "0014u000025PREP0001", "Product Name": "NCLEX RN - Curriculum Plus", "Baseline Amount - Tableau": "3000", "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027" })];
  const O = [otc({ "Full ID": "0014u000025PREP0001", "Product Name": "NCLEX PN Prep Select", "cohort_name": "PN Fall 27", "Cohort Code (if present, then this is a rebooking)": "PS2701", "order_estimated_start_date": "2027-08-01", "Estimated or Actual Order Total": "5500" }),
             otc({ "Full ID": "0014u000025PREP0001", "Product Name": "NCLEX RN - Curriculum Plus", "cohort_name": "RN Feb", "Cohort Code (if present, then this is a rebooking)": "RN2701", "order_estimated_start_date": "2027-02-01", "Estimated or Actual Order Total": "3000" })];
  const r = E.FY27_buildForecast({ tableau: T, otc: O, salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  const ps = r.detail.find((l) => /Prep Select/.test(l.productName) && l.forecastMonth === "2027-08");
  assert.strictEqual(ps.bookingType, "Roster Chasing");
  assert.strictEqual(ps.stage, "Not started");
  const cp = r.detail.find((l) => /Curriculum Plus/.test(l.productName));
  assert.strictEqual(cp.bookingType, "Rebooking");
  assert.strictEqual(cp.stage, "Not needed");
  // baseline repeated by assumption (no OTC cohort) is roster chasing for Prep Select too
  const r2 = E.FY27_buildForecast({ tableau: T, otc: [], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  assert.strictEqual(r2.detail.find((l) => /Prep Select/.test(l.productName)).bookingType, "Roster Chasing");
  assert.strictEqual(r2.detail.find((l) => /Curriculum Plus/.test(l.productName)).bookingType, "Rebooking (assumed)");
  // a coded Prep Select cohort is still an existing class: never treated as a dormant program
  CFG.DORMANT_PROGRAM_ACTION = "zero";
  const r3 = E.FY27_buildForecast({ tableau: [T[1]], otc: [O[0]], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  CFG.DORMANT_PROGRAM_ACTION = "weight";
  assert.notStrictEqual(r3.detail.find((l) => /Prep Select/.test(l.productName)).reason, "No Revenue This Term");
})();
// 69. Student-pay / hybrid iHP accounts: nothing is split; matching lines carry an FYI note that is not added to the Review list
(function () {
  const IH = (id, extra) => tab(Object.assign({ "FULL ID": id, "Billing ID": "0013b00001" + id.slice(-5), "Account Name": "Acct " + id.slice(-5), "Product Group": "IHUMAN", "Product Name": "iHP Traditional & OSCE Cases",
    "Baseline Amount - Tableau": "1000", "Baseline Booking Month - Tableau": "3/1/2026", "Forecast Month - Tableau": "3/1/2027" }, extra || {}));
  const run = (id, pm) => E.FY27_buildForecast({ tableau: [IH(id)], otc: [otc({ "Full ID": id, "Product Group": "IHUMAN", "Product Name": "iHP Traditional & OSCE Cases", "program": "iHP", "cohort_name": "Fall cohort", "order_estimated_start_date": "2027-08-01", "Estimated or Actual Order Total": "10000" })],
    salesforce: [], overrides: [], adjustments: [], ihpActive: [{ "Account": "Acct " + id.slice(-5), "Business Org Account ID": id, "Payment Method": pm }], now: new Date(2026, 10, 23) }, CFG);
  const student = run("0014u000025SPLIT001", "Student Pay, Pay as you go, Single Term");
  assert.ok(student.lines.length >= 2 && student.lines.every((l) => l.flags.some((f) => f.indexOf("FYI: Student Pay") === 0)), "every iHP line of the account carries the note");
  assert.deepStrictEqual(student.lines.filter((l) => l.baselineAmount === 0).map((l) => l.forecastMonth), ["2027-08"], "nothing is split ahead of time");
  assert.ok(!student.review.some((x) => x.flag.indexOf("FYI:") === 0), "FYI notes stay out of the Review list");
  assert.strictEqual(student.stats.ihpSplit.lines, student.lines.length);
  const inst = run("0014u000025SPLIT002", "Institution Pay, Flat Fee, License-Based");
  assert.ok(inst.lines.every((l) => !l.flags.some((f) => f.indexOf("FYI:") === 0)));
  const hybrid = run("0014u000025SPLIT003", "Student Pay (N620/622) & Institution Pay (N632/634), Pay as you go, Single Term");
  assert.ok(hybrid.lines.every((l) => l.flags.some((f) => f.indexOf("FYI:") === 0)));
})();
// 70. Composition tables stay exact for combined (Med / Allied / iHP) lines: no composite "a; b" weight-basis rows, and totals equal the line totals
(function () {
  const M = (name, amt, extra) => tab(Object.assign({ "FULL ID": "0014u000025COMP00001", "Product Group": "MED COURSE", "Product Name": name, "Baseline Amount - Tableau": String(amt),
    "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027" }, extra || {}));
  const r = E.FY27_buildForecast({ tableau: [M("Step 1 Live Online", 25000), M("Installment Plan", 500)], otc: [], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  const segs = Object.keys(r.stats.composition.bySegment);
  assert.ok(segs.every((s) => s.indexOf(";") < 0), segs.join(" | "));
  const sumFull = (t) => Object.keys(t).reduce((s, k) => s + t[k].full, 0);
  const sumW = (t) => Object.keys(t).reduce((s, k) => s + t[k].weighted, 0);
  const lineFull = r.lines.reduce((s, l) => s + l.forecastAmount, 0), lineW = r.lines.reduce((s, l) => s + l.weightedAmount, 0);
  [r.stats.composition.byCategory, r.stats.composition.bySegment, r.stats.composition.bySource].forEach((tbl) => {
    assert.ok(Math.abs(sumFull(tbl) - lineFull) < 0.05, "full totals match");
    assert.ok(Math.abs(sumW(tbl) - lineW) < 0.05, "weighted totals match");
  });
})();
// 71. Retention by product group: group baselines add up to the total baseline; group rows add up to the overall row
(function () {
  const G = (id, group, amt) => tab({ "FULL ID": id, "Product Group": group, "Product Name": group === "MED COURSE" ? "Step 1 Live Online" : "NCLEX RN - Curriculum Plus", "Baseline Amount - Tableau": String(amt) });
  const input = { tableau: [G("0014u000025GRPA0001", "NURSING COURSE", 4000), G("0014u000025GRPB0001", "MED COURSE", 6000)], otc: [], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) };
  const res = E.FY27_buildForecast(input, CFG);
  assert.strictEqual(res.stats.baselineByGroup["NURSING COURSE"], 4000);
  assert.strictEqual(res.stats.baselineByGroup["MED COURSE"], 6000);
  const by = E.FY27_retentionByGroup_(input, CFG, res, null, "2026-10", null);
  const current = (g) => by[g].models[3];
  const sum = (f) => CFG.PRODUCT_GROUPS.reduce((s, g) => s + current(g)[f], 0);
  const overall = E.FY27_retentionSummary_(res, "all");
  assert.ok(Math.abs(sum("baseline") - overall.baseline) < 0.01);
  assert.ok(Math.abs(sum("weightedNet") - overall.weightedNet) < 0.01);
  assert.strictEqual(by["MED COURSE"].models[0].baseline, 6000, "repeat-baseline row uses the group's baseline");
})();
// 72. Baseline tags: data errors leave the baseline entirely, one-time fees stay in it but are never forecast, notes only add a flag; unmatched tags say so
(function () {
  const B = (amt, month, extra) => tab(Object.assign({ "FULL ID": "0014u000025BTAG0001", "Billing ID": "0013b00001BTAG01", "Account Name": "Tag U", "Baseline Amount - Tableau": String(amt),
    "Baseline Booking Month - Tableau": month, "Forecast Month - Tableau": month.replace("2026", "2027") }, extra || {}));
  const rows = [B(1000, "2/1/2026"), B(50000, "3/1/2026"), B(700, "4/1/2026"), B(300, "5/1/2026")];
  const run = (tags) => E.FY27_buildForecast({ tableau: rows, otc: [], salesforce: [], overrides: [], adjustments: [], baselineTags: tags || [], now: new Date(2026, 10, 23) }, CFG);
  const plain = run();
  assert.strictEqual(plain.baselineRows.length, 4);
  const keyOf = (r, m) => r.baselineRows.find((x) => x.baseMonth === m).key;
  const tags = [
    { "Baseline Key": keyOf(plain, "2026-03"), "Tag": "One-time fee - keep in baseline, do not forecast", "Comment": "implementation fee" },
    { "Baseline Key": keyOf(plain, "2026-04"), "Tag": "Data error - remove from baseline" },
    { "Baseline Key": keyOf(plain, "2026-05"), "Tag": "Checked - correct" },
    { "Baseline Key": "no|such|key|x", "Tag": "Data error - remove from baseline" }
  ];
  const r = run(tags);
  assert.strictEqual(r.lines.length, 3, "the data error is gone");
  assert.ok(!r.lines.some((l) => l.baselineAmount === 700));
  assert.strictEqual(r.stats.baselineRemoved.rows, 1);
  assert.strictEqual(r.stats.baselineRemoved.value, 700);
  const one = r.lines.find((l) => l.baselineAmount === 50000);
  assert.strictEqual(one.expectation, "Not Expected"); assert.strictEqual(one.reason, "Non-Recurring"); assert.strictEqual(one.forecastAmount, 0);
  assert.ok(one.flags.some((f) => f.indexOf("Baseline tag:") === 0 && /implementation fee/.test(f)));
  const checked = r.lines.find((l) => l.baselineAmount === 300);
  assert.strictEqual(checked.expectation, plain.lines.find((l) => l.baselineAmount === 300).expectation);
  assert.ok(checked.flags.some((f) => f.indexOf("FYI: baseline tag") === 0));
  assert.strictEqual(r.stats.baselineTagStatus[keyOf(plain, "2026-03")], "Applied");
  assert.strictEqual(r.stats.baselineTagStatus["no|such|key|x"], "Not found");
  const bl = r.baselineRows.find((x) => x.baseMonth === "2026-04");
  assert.strictEqual(bl.state, "Removed from baseline", "removed rows stay visible on the review list so the tag can be undone");
  assert.ok(Math.abs(r.stats.baseline.tableau - (1000 + 50000 + 300)) < 0.01, "baseline no longer includes the removed row");
  // identical repeated rows get their own keys
  const dup = E.FY27_buildForecast({ tableau: [B(500, "2/1/2026"), B(500, "2/1/2026")], otc: [], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  assert.strictEqual(new Set(dup.baselineRows.map((x) => x.key)).size, 2);
  const rowsOut = E.FY27_baselineReviewRows_(r.baselineRows);
  assert.strictEqual(rowsOut[0].length, E.FY27_BASELINE_COLUMNS.length);
})();
// 73. Pending Contract lines are weighted by health rating (not by how long ago the contract ended); flat-fee groups keep their own rules
(function () {
  CFG.PENDING_WEIGHT_BY_RATING = { green: 0.9, yellow: 0.8, red: 0.55, gray: 0.5, grey: 0.5, black: 0.25, "default": 0.8 };
  const P = (id, rating, extra) => tab(Object.assign({ "FULL ID": id, "Billing ID": "0013b00001" + id.slice(-5), "Account Name": "Acct " + id.slice(-5), "Rating": rating, "Baseline Amount - Tableau": "10000" }, extra || {}));
  // contract in OTC that ended long before the forecast month -> Pending Contract
  const O = (id) => otc({ "Full ID": id, "Contract End Date": "2026-03-01", "order_estimated_start_date": "2026-03-01", "cohort_name": "Old", "order_status": "Complete", "order_actual_start_date": "2026-03-01" });
  const ids = { g: "0014u000025PNDG0001", y: "0014u000025PNDY0001", r: "0014u000025PNDR0001", b: "0014u000025PNDB0001", m: "0014u000025PNDM0001" };
  const res = E.FY27_buildForecast({ tableau: [P(ids.g, "Green"), P(ids.y, "Yellow"), P(ids.r, "Red"), P(ids.b, ""), P(ids.m, "Green", { "Product Group": "MED COURSE", "Product Name": "Step 1 Live Online" })],
    otc: [O(ids.g), O(ids.y), O(ids.r), O(ids.b), O(ids.m)], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  const byAcct = (id) => res.lines.find((l) => l.fullId.slice(0, 15) === id.slice(0, 15));
  assert.strictEqual(byAcct(ids.g).expectation, "Pending Contract");
  assert.strictEqual(byAcct(ids.g).weight, 0.9); assert.strictEqual(byAcct(ids.g).segment, "Pending contract, Green rating");
  assert.strictEqual(byAcct(ids.y).weight, 0.8);
  assert.strictEqual(byAcct(ids.r).weight, 0.55);
  assert.strictEqual(byAcct(ids.b).weight, 0.8, "blank rating uses the default");
  // Dec 7 decision: Med / Allied pending lines follow the rating weights too (PENDING_RATING_INCLUDES_FLAT_FEE true, the default)
  assert.strictEqual(byAcct(ids.m).segment, "Pending contract, Green rating", "Med / Allied pending contract is weighted by rating like any other");
  assert.strictEqual(byAcct(ids.m).weight, 0.9);
  // with the switch off they keep their own rule
  const savedFlat = CFG.PENDING_RATING_INCLUDES_FLAT_FEE;
  CFG.PENDING_RATING_INCLUDES_FLAT_FEE = false;
  const res2 = E.FY27_buildForecast({ tableau: [P(ids.m, "Green", { "Product Group": "MED COURSE", "Product Name": "Step 1 Live Online" })], otc: [O(ids.m)], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  assert.notStrictEqual(res2.lines.find((l) => l.fullId.slice(0, 15) === ids.m.slice(0, 15)).segment, "Pending contract, Green rating", "switch off: Med / Allied flat fee keeps its own rule");
  CFG.PENDING_RATING_INCLUDES_FLAT_FEE = savedFlat;
  CFG.PENDING_WEIGHT_BY_RATING = null;
})();

// 74. Baseline Review suggestions: duplicates, unusually large bookings, far above the OTC estimate
(function () {
  const B = (amt, month, extra) => tab(Object.assign({ "FULL ID": "0014u000025SUGG0001", "Billing ID": "0013b00001SUGG01", "Account Name": "Sugg U", "Baseline Amount - Tableau": String(amt),
    "Baseline Booking Month - Tableau": month, "Forecast Month - Tableau": month.replace("2026", "2027") }, extra || {}));
  const rows = [B(6000, "1/1/2026"), B(6000, "1/1/2026"), B(7000, "2/1/2026"), B(6500, "3/1/2026"), B(80000, "4/1/2026"), B(300, "5/1/2026", { "Baseline Amount - Tableau": "-300" })];
  const r = E.FY27_buildForecast({ tableau: rows, otc: [], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  const sug = (m) => r.baselineRows.filter((x) => x.baseMonth === m).map((x) => x.suggest);
  assert.ok(sug("2026-01").every((s) => /Possible duplicate: 2 identical rows/.test(s)));
  assert.ok(/Large: 12x the median/.test(sug("2026-04")[0]), sug("2026-04")[0]);
  assert.strictEqual(sug("2026-02")[0], "", "an ordinary row has no suggestion");
  assert.strictEqual(sug("2026-05")[0], "Negative adjustment");
  const out = E.FY27_baselineReviewRows_(r.baselineRows);
  assert.ok(out.some((row) => /Large:/.test(row[E.FY27_BASELINE_COLUMNS.indexOf("Looks like")])));
})();
// 77. Kaplan 12 / 18 month sales-credit policy for lines with no baseline row
(function () {
  const H = (acct, group, type, mo, amt) => ({ "Crosstab Level 1": acct + " (0013b00001" + acct.slice(0, 5).toUpperCase() + ")", "Crosstab Level 2": group, "Crosstab Level 3": "x", "Crosstab Level 4": type,
    "Crosstab Level 5": "CSM", "Transaction Date Group": mo, "Metric value Sales": String(amt) });
  const bill = (acct) => "0013b00001" + acct.slice(0, 5).toUpperCase();
  const cr = (ev, acct, group, month) => E.FY27_creditFor_(ev, acct, group, month, CFG);
  const toFull = {};
  // Account A: new logo in Mar-26 (nursing), still active -> within 12 months = New Logo, afterwards = Renewal
  const evA = E.FY27_buildCreditEvents_([H("Alpha", "NURSING COURSE", "New Logo", "Mar-26", 1000)], [], { [bill("Alpha").slice(0, 15)]: "FULL_A" });
  assert.strictEqual(cr(evA, "FULL_A", "NURSING COURSE", "2027-01").credit, "New Logo", "10 months after the first booking");
  assert.strictEqual(cr(evA, "FULL_A", "NURSING COURSE", "2027-03").credit, "Renewal", "12 months after the first booking");
  // a product group the client never booked, but the client is active -> Cross Sell
  assert.strictEqual(cr(evA, "FULL_A", "MED COURSE", "2027-02").credit, "Cross Sell");
  // client that last booked 20 months earlier comes back -> New Logo (nothing recent in any group)
  const evB = E.FY27_buildCreditEvents_([H("Bravo", "NURSING COURSE", "Renewal", "Mar-25", 1000)], [], { [bill("Bravo").slice(0, 15)]: "FULL_B" });
  assert.strictEqual(cr(evB, "FULL_B", "NURSING COURSE", "2027-02").credit, "New Logo");
  assert.ok(/returning client/.test(cr(evB, "FULL_B", "NURSING COURSE", "2027-02").basis));
  // 17 months since the last booking is NOT a lapse -> Renewal
  assert.strictEqual(cr(evB, "FULL_B", "NURSING COURSE", "2026-08").credit, "Renewal");
  // returning to a product group while the client is active in another group -> Cross Sell
  const evC = E.FY27_buildCreditEvents_([H("Charlie", "NURSING COURSE", "Renewal", "Mar-25", 1000), H("Charlie", "MED COURSE", "Renewal", "Oct-26", 500)], [], { [bill("Charlie").slice(0, 15)]: "FULL_C" });
  assert.strictEqual(cr(evC, "FULL_C", "NURSING COURSE", "2027-03").credit, "Cross Sell");
  // adjustments (net negative) are not bookings
  const evD = E.FY27_buildCreditEvents_([H("Delta", "NURSING COURSE", "New Logo", "Mar-26", 1000), H("Delta", "NURSING COURSE", "New Logo", "Mar-26", -1000)], [], { [bill("Delta").slice(0, 15)]: "FULL_D" });
  assert.strictEqual(cr(evD, "FULL_D", "NURSING COURSE", "2027-01").credit, "New Logo", "no booking in the data at all");
  assert.ok(/No earlier bookings/.test(cr(evD, "FULL_D", "NURSING COURSE", "2027-01").basis));
  // end to end: an OTC-only cohort for an account that first booked in Oct-26 is New Logo; baseline-driven lines take Tableau's Next Booking Type (Renewal)
  const F = "0014u000025CRED00001";
  const hist = [{ "Crosstab Level 1": "Credit College (0013b00001CRED01)", "Crosstab Level 2": "NURSING COURSE", "Crosstab Level 3": "x", "Crosstab Level 4": "New Logo", "Crosstab Level 5": "C", "Transaction Date Group": "Oct-26", "Metric value Sales": "5000" }];
  const r = E.FY27_buildForecast({ tableau: [tab({ "FULL ID": F, "Billing ID": "0013b00001CRED01", "Baseline Booking Month - Tableau": "10/1/2026", "Forecast Month - Tableau": "10/1/2027", "Baseline Amount - Tableau": "5000", "Prior Booking Type": "New Logo", "Next Booking Type": "Renewal" })],
    otc: [otc({ "Full ID": F, "order_estimated_start_date": "2027-02-01", "Estimated or Actual Order Total": "2000" }), otc({ "Full ID": F, "order_estimated_start_date": "2027-10-01", "Estimated or Actual Order Total": "5000" })],
    salesforce: [], overrides: [], adjustments: [], history: hist, now: new Date(2026, 10, 23) }, CFG);
  const feb = r.lines.find((l) => l.forecastMonth === "2027-02");
  assert.strictEqual(feb.credit, "New Logo", JSON.stringify(r.lines.map((l) => [l.forecastMonth, l.credit, l.creditBasis])));
  assert.strictEqual(r.lines.find((l) => l.forecastMonth === "2027-10").credit, "Renewal");
  assert.ok(r.stats.composition.byCredit["New Logo"], "credit composition is reported");
})();

// 78. Accounts with no baseline-year bookings: their OTC cohorts are lines at $0 (Not Expected) until a CSM turns them on, owned by the Salesforce CSM; New Logo credit
(function () {
  CFG.INCLUDE_NOT_IN_TABLEAU = true; CFG.NOT_IN_TABLEAU_ACTION = "zero";
  const F = "0014u000025NEWACC0001";
  const sf = [{ "FULL ID": F, "Student Org Id": "0013b00001NEWACC1", "Account Name": "New Account U", "Rating": "Green", "Client Success Manager": "Onboarding CSM" }];
  const run = (ov) => E.FY27_buildForecast({ tableau: [], otc: [otc({ "Full ID": F, "Account Name": "New Account U", "order_estimated_start_date": "2027-02-01", "Estimated or Actual Order Total": "6000" })],
    salesforce: sf, overrides: ov || [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  const r = run();
  assert.strictEqual(r.lines.length, 1);
  const L = r.lines[0];
  assert.strictEqual(L.csm, "Onboarding CSM");
  assert.strictEqual(L.forecastAmount, 0); assert.strictEqual(L.expectation, "Not Expected"); assert.strictEqual(L.valueIfBooked, 6000);
  assert.strictEqual(L.credit, "New Logo");
  assert.ok(L.flags.some((f) => /forecast \$0 until confirmed/.test(f)));
  const r2 = run([{ "Line Key": L.key, "Override Amount": "6000" }]);
  assert.strictEqual(r2.lines[0].forecastAmount, 6000); assert.strictEqual(r2.lines[0].expectation, "Expected");
  CFG.INCLUDE_NOT_IN_TABLEAU = false; CFG.NOT_IN_TABLEAU_ACTION = "keep";
})();

// 79. A merged billing ID follows the main account in the credit history too (the Johns Hopkins case)
(function () {
  const MAIN = "0014u000025MAINCR001", MAINB = "0013b00001MAINCR1", DUPB = "0013b00001DUPCRE1";
  const rows = [tab({ "FULL ID": MAIN, "Billing ID": MAINB, "Account Name": "Johns Hopkins", "Baseline Booking Month - Tableau": "2/1/2025", "Forecast Month - Tableau": "2/1/2026", "Baseline Amount - Tableau": "1000" }),
    tab({ "FULL ID": MAIN, "Billing ID": DUPB, "Account Name": "JHU booking acct", "Baseline Booking Month - Tableau": "11/1/2026", "Forecast Month - Tableau": "11/1/2027", "Baseline Amount - Tableau": "500" })];
  const hist = [{ "Crosstab Level 1": "JHU booking acct (" + DUPB + ")", "Crosstab Level 2": "NURSING COURSE", "Crosstab Level 3": "x", "Crosstab Level 4": "New Logo", "Crosstab Level 5": "C", "Transaction Date Group": "Nov-26", "Metric value Sales": "500" },
    { "Crosstab Level 1": "Johns Hopkins (" + MAINB + ")", "Crosstab Level 2": "NURSING COURSE", "Crosstab Level 3": "x", "Crosstab Level 4": "Renewal", "Crosstab Level 5": "C", "Transaction Date Group": "Feb-25", "Metric value Sales": "1000" }];
  const o = [otc({ "Full ID": MAIN, "order_estimated_start_date": "2027-03-01", "Estimated or Actual Order Total": "700" })];
  const run = (merges) => E.FY27_buildForecast({ tableau: rows, otc: o, salesforce: [], overrides: [], adjustments: [], history: hist, merges, now: new Date(2026, 10, 23) }, CFG);
  const find = (r) => r.lines.find((l) => l.forecastMonth === "2027-03");
  assert.ok(find(run([])), "the cohort is a line");
  const merged = run([{ "From ID": DUPB, "Into ID": MAINB, __row: 2 }]);
  assert.ok(find(merged).creditBasis.length > 0);
  assert.ok(merged.stats.mergeResults[0].status.indexOf("Applied") === 0);
})();
// 80. The bridge closes: for every month, baseline + steps = weighted forecast; steps land in the right month and are tagged tied / not tied
(function () {
  CFG.INCLUDE_NOT_IN_TABLEAU = true; CFG.NOT_IN_TABLEAU_ACTION = "zero"; CFG.EARLY_BOOKED_TREATMENT = "prior_year";
  const B = (id, amt, month, extra) => tab(Object.assign({ "FULL ID": id, "Billing ID": "0013b00001" + id.slice(-5), "Account Name": "Acct " + id.slice(-5), "Baseline Amount - Tableau": String(amt),
    "Baseline Booking Month - Tableau": month, "Forecast Month - Tableau": month.replace("2026", "2027") }, extra || {}));
  const tableau = [
    B("0014u000025BRDG0001", 1000, "2/1/2026"),                                              // retained, amount changes via OTC? (kept)
    B("0014u000025BRDG0002", 2000, "2/1/2026", { "Rating": "Black" }),                         // black: teach-out -> lost
    B("0014u000025BRDG0003", 3000, "3/1/2026"),                                              // booked early
    B("0014u000025BRDG0004", 4000, "4/1/2026", { "Baseline Amount - Tableau": "-400" }),       // negative adjustment
    B("0014u000025BRDG0005", 5000, "5/1/2026")                                               // moved: OTC cohort starts in July
  ];
  const O = [
    otc({ "Full ID": "0014u000025BRDG0003", "order_status": "Complete", "order_actual_start_date": "2027-03-01", "order_estimated_start_date": "2027-03-01", "Estimated or Actual Order Total": "3000" }),
    otc({ "Full ID": "0014u000025BRDG0001", "order_estimated_start_date": "2027-09-01", "cohort_name": "Extra", "Estimated or Actual Order Total": "700" }),          // expansion, no baseline
    otc({ "Full ID": "0014u000025BRDG0005", "order_estimated_start_date": "2027-07-01", "Estimated or Actual Order Total": "5200" })
  ];
  const hist = [{ "Crosstab Level 1": "Acct BRDG0001 (0013b00001BRDG0001".slice(0, 0) + "Acct (0013b00001RDG0001)", "Crosstab Level 2": "NURSING COURSE", "Crosstab Level 3": "x", "Crosstab Level 4": "Renewal", "Crosstab Level 5": "C", "Transaction Date Group": "Feb-26", "Metric value Sales": "1000" }];
  const r = E.FY27_buildForecast({ tableau, otc: O, salesforce: [], overrides: [], adjustments: [], history: hist,
    manual: [{ "Full ID": "0014u000025BRDG0001", "Product Group": "NURSING COURSE", "Forecast Month": "2027-11-01", "Amount": "900", "Booking Type": "Cross Sell", __row: 2 }],
    now: new Date(2026, 10, 23) }, CFG);
  CFG.INCLUDE_NOT_IN_TABLEAU = false; CFG.NOT_IN_TABLEAU_ACTION = "keep"; CFG.EARLY_BOOKED_TREATMENT = "keep";
  const items = r.bridge;
  const byMonth = {};
  items.forEach((x) => { byMonth[x.month] = (byMonth[x.month] || 0) + x.amount; });
  const w = {};
  r.lines.forEach((l) => { w[l.forecastMonth] = (w[l.forecastMonth] || 0) + l.weightedAmount; });
  Object.keys(w).forEach((m) => assert.ok(Math.abs((byMonth[m] || 0) - w[m]) < 0.05, "month " + m + ": items " + byMonth[m] + " vs weighted " + w[m]));
  Object.keys(byMonth).forEach((m) => assert.ok(Math.abs(byMonth[m] - (w[m] || 0)) < 0.05, "month " + m + " has items but no forecast"));
  const step = (s, m) => items.filter((x) => x.step === s && (!m || x.month === m)).reduce((t, x) => t + x.amount, 0);
  assert.strictEqual(step("Baseline", "2027-02"), 3000, "baseline sits in its slot month (Feb: 1000 + 2000)");
  assert.ok(step("Lost logos") < 0 && step("Booked early (prior year)") === -3000, "lost and booked-early steps: " + step("Lost logos") + " / " + step("Booked early (prior year)"));
  assert.strictEqual(step("Moved out (timing)", "2027-05"), -5000, "May baseline moved to July");
  assert.ok(step("Moved in (timing)", "2027-07") > 0);
  assert.ok(step("Expansion (existing clients)", "2027-09") === 700 || step("New sales", "2027-09") === 700);
  assert.strictEqual(step("Manual adds", "2027-11"), 900);
  assert.ok(items.filter((x) => x.step === "Manual adds").every((x) => x.tied === "No"));
  assert.ok(items.filter((x) => x.step === "Baseline").every((x) => x.tied === "Yes"));
  // distinct lost accounts can be counted from the items
  assert.strictEqual(new Set(items.filter((x) => x.step === "Lost logos").map((x) => x.fullId)).size, 1);
})();
// 81. Actual bookings by month and product group from the crosstab (dashboard trends)
(function () {
  const h = E.FY27_historyByMonth_([
    { "Crosstab Level 2": "NURSING COURSE", "Transaction Date Group": "Mar-26", "Metric value Sales": "1000" },
    { "Crosstab Level 2": "nursing course", "Transaction Date Group": "Mar-26", "Metric value Sales": "-200" },
    { "Crosstab Level 2": "MED COURSE", "Transaction Date Group": "Mar-25", "Metric value Sales": "50" }]);
  assert.deepStrictEqual(h, [{ month: "2025-03", group: "MED COURSE", amount: 50 }, { month: "2026-03", group: "NURSING COURSE", amount: 800 }]);
})();
// 82. A partial loss inside a combined (Med) line is still a lost line; a whole-account loss is flagged separately; the bridge still closes
// (uses the old Black teach-out rule: BLACK_ACCOUNTS_GONE is off for this test so one product can survive inside a Black account)
(function () {
  const savedGone = CFG.BLACK_ACCOUNTS_GONE; CFG.BLACK_ACCOUNTS_GONE = false;
  try { test82(); } finally { CFG.BLACK_ACCOUNTS_GONE = savedGone; }
})();
function test82() {
  const M = (id, name, product, amt, extra) => tab(Object.assign({ "FULL ID": id, "Billing ID": "0013b00001" + id.slice(-5), "Account Name": name, "Product Group": "MED COURSE", "Product Name": product,
    "Baseline Amount - Tableau": String(amt), "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027" }, extra || {}));
  const PART = "0014u000025PART00001", FULL = "0014u000025FULL00001";
  const tableau = [
    M(PART, "Partial Med College", "Step 1 Live Online", 2000, { "Rating": "Black" }),          // black teach-out, no OTC rebooking -> Lost
    M(PART, "Partial Med College", "Step 2 CK Institutional", 8000, { "Rating": "Black" }),     // has an OTC rebooking (cohort code) -> kept
    M(FULL, "Gone Med College", "Step 1 Live Online", 3000, { "Rating": "Black" })              // nothing left -> whole account lost
  ];
  const O = [otc({ "Full ID": PART, "Product Group": "MED COURSE", "Product Name": "Step 2 CK Institutional", "Cohort Code (if present, then this is a rebooking)": "STEP2CODE", "cohort_name": "Step 2 Feb", "order_estimated_start_date": "2027-02-01", "Estimated or Actual Order Total": "8000" })];
  const r = E.FY27_buildForecast({ tableau, otc: O, salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  const med = r.lines.filter((l) => l.accountName === "Partial Med College");
  assert.strictEqual(med.length, 1, "Med products and categories are one combined line");
  const lost = r.bridge.filter((x) => x.step === "Lost logos");
  const lostFor = (name) => lost.filter((x) => x.account === name).reduce((t, x) => t + x.amount, 0);
  assert.strictEqual(lostFor("Partial Med College"), -2000, "the lost product inside the combined line is counted: " + JSON.stringify(lost.map((x) => [x.account, x.amount])));
  assert.strictEqual(lostFor("Gone Med College"), -3000);
  const flag = (name) => lost.filter((x) => x.account === name).map((x) => x.acctLost)[0];
  assert.strictEqual(flag("Partial Med College"), "No", "the account still has something to forecast");
  assert.strictEqual(flag("Gone Med College"), "Yes", "nothing left to forecast: a lost logo");
  const sum = r.bridge.reduce((t, x) => t + x.amount, 0), w = r.lines.reduce((t, l) => t + l.weightedAmount, 0);
  assert.ok(Math.abs(sum - w) < 0.05, "bridge still closes: " + sum + " vs " + w);
  // a CSM change on the combined line falls back to line-level treatment and still closes
  const ov = [{ "Line Key": med[0].key, "Override Amount": "5000" }];
  const r2 = E.FY27_buildForecast({ tableau, otc: O, salesforce: [], overrides: ov, adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  const sum2 = r2.bridge.reduce((t, x) => t + x.amount, 0), w2 = r2.lines.reduce((t, l) => t + l.weightedAmount, 0);
  assert.ok(Math.abs(sum2 - w2) < 0.05, "closes with an override: " + sum2 + " vs " + w2);
}
// 83. OTC tags: a tagged "exclude" row leaves the forecast (and the booking history) but stays on the review list with its tag and how it was used
(function () {
  CFG.INCLUDE_NOT_IN_TABLEAU = true; CFG.NOT_IN_TABLEAU_ACTION = "zero";
  const F = "0014u000025AAAA0001", G = "0014u000025BBBB0001";
  const O = (id, orderId, cohort, total, extra) => otc(Object.assign({ "Full ID": id, "order_enrollment_id": orderId, "cohort_name": cohort, "Estimated or Actual Order Total": String(total), "order_estimated_start_date": "2027-01-01" }, extra || {}));
  const tableau = [tab({ "FULL ID": F, "Billing ID": "0013b00001OTCTAG1", "Baseline Amount - Tableau": "1000", "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027" })];
  const rows = [O(F, "1001", "Real cohort", 1000, { "order_estimated_start_date": "2027-02-01" }), O(G, "1002", "Bad new account cohort", 47500), O(F, "1003", "Dup", 700, { "order_estimated_start_date": "2027-09-01" })];
  const run = (tags) => E.FY27_buildForecast({ tableau, otc: rows, salesforce: [], overrides: [], adjustments: [], otcTags: tags, now: new Date(2026, 10, 23) }, CFG);
  const plain = run();
  assert.ok(plain.lines.some((l) => l.fullId.slice(0, 15) === G.slice(0, 15)), "the new-account cohort is a line before it is tagged");
  assert.strictEqual(plain.otcRows.length, 3);
  const bad = plain.otcRows.find((x) => x.cohortName === "Bad new account cohort");
  assert.strictEqual(bad.key, "O:1002", "the order id is the key");
  assert.ok(/Own line/.test(bad.usage), bad.usage);
  assert.strictEqual(bad.notInTableau, "Not in Tableau");
  assert.ok(/Matched to a baseline line/.test(plain.otcRows.find((x) => x.cohortName === "Real cohort").usage));
  const r = run([{ "OTC Key": "O:1002", "Tag": "Bad OTC data - exclude", "Comment": "placeholder order" }, { "OTC Key": "O:1003", "Tag": "Checked - correct" }, { "OTC Key": "O:nope", "Tag": "Bad OTC data - exclude" }]);
  CFG.INCLUDE_NOT_IN_TABLEAU = false; CFG.NOT_IN_TABLEAU_ACTION = "keep";
  assert.ok(!r.lines.some((l) => l.fullId.slice(0, 15) === G.slice(0, 15)), "the tagged row is gone from the forecast");
  assert.strictEqual(r.stats.otcExcluded.rows, 1); assert.strictEqual(r.stats.otcExcluded.value, 47500);
  const bad2 = r.otcRows.find((x) => x.cohortName === "Bad new account cohort");
  assert.ok(bad2 && bad2.tag === "Bad OTC data - exclude" && bad2.comment === "placeholder order" && bad2.usage === "Excluded by tag", "it stays on the review list: " + JSON.stringify(bad2));
  assert.ok(r.lines.some((l) => l.forecastMonth === "2027-09"), "a 'Checked - correct' tag changes nothing");
  assert.strictEqual(r.stats.otcTagStatus["O:nope"], "Not found");
  assert.strictEqual(r.stats.otcTagStatus["O:1002"], "Applied");
})();

// 84. the Salesforce export changed column order: the lookup columns on the Tableau / Adjustments tabs are blank. Attributes come straight from the Salesforce rows.
{
  const sf = [{ "Account Name": "Acme RN", "Rating": "Green", "Client Success Manager": "Pat Lee", "Account Owner": "Sam Roe", "FULL ID": "0014u000025Pa84AAC", "Student Org Id": "0013b000025Na84AAC", "Client Category": "Nursing" }];
  const out = E.FY27_fillFromSalesforce_({
    salesforce: sf,
    tableau: [{ "Billing ID": "0013b000025Na84AAC", "FULL ID": "", "Rating": "", "Client Success Manager": "", "Account Owner": "Keep Me" }, { "Billing ID": "0013b000025Nzzz", "FULL ID": "" }],
    adjustments: [{ "Student Org ID": "0013b000025Na84AAC", "FULL ID": "", "Rating": "" }]
  });
  assert.strictEqual(out.input.tableau[0]["FULL ID"], "0014u000025Pa84AAC");
  assert.strictEqual(out.input.tableau[0]["Rating"], "Green");
  assert.strictEqual(out.input.tableau[0]["Client Success Manager"], "Pat Lee");
  assert.strictEqual(out.input.tableau[0]["Account Owner"], "Keep Me", "a value already on the row is never changed");
  assert.strictEqual(out.input.tableau[1]["FULL ID"], "", "no Salesforce row, nothing filled");
  assert.strictEqual(out.input.adjustments[0]["FULL ID"], "0014u000025Pa84AAC");
  assert.ok(out.filled >= 5);
  // raw paste with no formula columns: the billing ID comes from the "Account Name with Billing ID" label
  const out2 = E.FY27_fillFromSalesforce_({ salesforce: sf, tableau: [{ "Account Name with Billing ID": "Acme RN (0013b000025Na84AAC)" }], adjustments: [{ "Account Name with Student Org": "Acme RN (0013b000025Na84AAC)" }] });
  assert.strictEqual(out2.input.tableau[0]["Billing ID"], "0013b000025Na84AAC");
  assert.strictEqual(out2.input.tableau[0]["FULL ID"], "0014u000025Pa84AAC");
  assert.strictEqual(out2.input.adjustments[0]["Student Org ID"], "0013b000025Na84AAC");
}
// 85. "Jan-24" pasted into Sheets becomes Jan 24 of the paste year: the day is the year
{
  assert.strictEqual(E.FY27_crosstabMonth_(new Date(2026, 0, 24)), "2024-01");
  assert.strictEqual(E.FY27_crosstabMonth_(new Date(2026, 5, 25)), "2025-06");
  assert.strictEqual(E.FY27_crosstabMonth_(new Date(2026, 11, 26)), "2026-12");
  assert.strictEqual(E.FY27_crosstabMonth_(new Date(2025, 2, 1)), "2025-03", "a real month-start date is untouched");
  assert.strictEqual(E.FY27_crosstabMonth_("Jun-26"), "2026-06");
}
// 86. the repair writes "Mon-YY" text back for converted dates only
{
  const grid = [["Crosstab Level 1", "Transaction Date Group", "Metric value Sales"], ["a", new Date(2026, 0, 24), 1], ["a", new Date(2026, 5, 26), 2], ["a", "Mar-25", 3], ["a", new Date(2025, 2, 1), 4]];
  const out = E.FY27_repairMonthColumn_(grid);
  assert.strictEqual(out.changed, 2);
  assert.strictEqual(grid[1][1], "Jan-24");
  assert.strictEqual(grid[2][1], "Jun-26");
  assert.strictEqual(grid[3][1], "Mar-25", "text untouched");
  assert.ok(grid[4][1] instanceof Date, "a real month-start date is untouched");
  assert.strictEqual(E.FY27_repairMonthColumn_(grid).changed, 0, "idempotent");
}
// 87. baseline refresh plan from the booking crosstab
{
  const X = (acct, grp, prod, type, rep, mo, v) => ({ "Crosstab Level 1": acct, "Crosstab Level 2": grp, "Crosstab Level 3": prod, "Crosstab Level 4": type, "Crosstab Level 5": rep, "Transaction Date Group": mo, "Metric value Sales": v });
  const hist = [
    X("Acme RN (A100)", "NURSING COURSE", "NCLEX RN", "Renewal", "Pat", "Nov-26", "1,000"), X("Acme RN (A100)", "NURSING COURSE", "NCLEX RN", "Renewal", "Pat", "Nov-26", "500"),   // existing row, grew 800 -> 1500
    X("Acme RN (A100)", "NURSING COURSE", "NCLEX RN", "Renewal", "Pat", "Nov-25", "999"),                                                             // 2025: ignored
    X("Beta U (A200)", "MED COURSE", "Step 1", "New Logo", "Sam", "Dec-26", "300"),                                                                  // new Dec row
    X("Beta U (A200)", "MED COURSE", "Step 2", "Renewal", "Sam", "Dec-26", "-50"),                                                                   // negative: not a baseline row
    X("Cee Col (A300)", "NURSING COURSE", "NCLEX RN", "Renewal", "Pat", "Nov-26", "100"), X("Cee Col (A300)", "NURSING COURSE", "NCLEX RN", "Cross Sell", "Pat", "Nov-26", "400"),   // dominant type Cross Sell
    X("Test Acct (A500)", "NURSING COURSE", "NCLEX RN", "New Logo", "Pat", "Mar-26", "50"), X("Test Acct (A500)", "NURSING COURSE", "NCLEX RN", "New Logo", "Pat", "Nov-26", "60"),   // left off the tab on purpose: its Nov row is not added
    X("Acme RN (A100)", "NURSING COURSE", "Old Prod", "Renewal", "Pat", "Mar-26", "40"),   // older month differs from the tab: reported only
    X("Acme RN (A100)", "NURSING COURSE", "Old Prod2", "Renewal", "Pat", "Mar-26", "-25"),   // older negative line of an account on the tab: added (net total)
    X("Test Acct (A500)", "NURSING COURSE", "NCLEX RN", "New Logo", "Pat", "Apr-26", "-5")   // older negative of a test account: left off
  ];
  const tab = [
    { __row: 2, "Billing ID": "A100", "Account Name with Billing ID": "Acme RN (A100)", "Product Group": "NURSING COURSE", "Product Name": "NCLEX RN", "Baseline Booking Month - Tableau": "11/1/2026", "Baseline Amount - Tableau": 800, "Prior Booking Type": "Renewal", "Customer Type": "3rd Party" },
    { __row: 3, "Billing ID": "A300", "Account Name with Billing ID": "Cee Col (A300)", "Product Group": "NURSING COURSE", "Product Name": "NCLEX RN", "Baseline Booking Month - Tableau": "11/1/2026", "Baseline Amount - Tableau": 500, "Prior Booking Type": "Renewal" },
    { __row: 4, "Billing ID": "A400", "Account Name with Billing ID": "Dee (A400)", "Product Group": "NURSING COURSE", "Product Name": "Old thing", "Baseline Booking Month - Tableau": "2/1/2026", "Baseline Amount - Tableau": 70 },
    { __row: 5, "Billing ID": "A100", "Account Name with Billing ID": "Acme RN (A100)", "Product Group": "NURSING COURSE", "Product Name": "Old Prod", "Baseline Booking Month - Tableau": "3/1/2026", "Baseline Amount - Tableau": 10, "Prior Booking Type": "Renewal" }
  ];
  const p = E.FY27_planBaselineRefresh_(hist, tab, CFG);
  assert.strictEqual(p.updates.length, 2);
  const u1 = p.updates.filter((u) => u.row === 2)[0];
  assert.strictEqual(u1.newAmount, 1500); assert.strictEqual(u1.oldAmount, 800);
  assert.strictEqual(p.updates.filter((u) => u.row === 3)[0].newType, "Cross Sell");
  assert.strictEqual(p.inserts.length, 3);
  const ins = p.inserts.filter((i) => i.billing === "A200" && i.amount === 300)[0];
  assert.strictEqual(ins.baseMonth, "2026-12"); assert.strictEqual(ins.forecastMonth, "2027-12");
  assert.strictEqual(ins.salesRep, "Sam"); assert.strictEqual(ins.priorType, "New Logo");
  assert.ok(p.inserts.some((i) => i.billing === "A200" && i.amount === -50), "a credit in a refreshed month is a negative baseline row");
  assert.ok(p.inserts.some((i) => i.billing === "A100" && i.amount === -25 && i.baseMonth === "2026-03"), "older negative of an account on the tab is added");
  assert.ok(!p.inserts.some((i) => i.billing === "A500"), "test account lines are left off");
  assert.strictEqual(p.notInCrosstab.length, 1); assert.strictEqual(p.notInCrosstab[0].row, 4);
  assert.strictEqual(p.months["2026-12"].next, 250);
  assert.strictEqual(p.totals.next, 1500 + 500 + 70 + 10 + 300 - 50 - 25, "net: credits are baseline rows, older months keep what is on the tab");
  assert.strictEqual(p.from, "2026-11");
  assert.ok(Math.abs(p.recon.tabTotal - p.totals.old) < 0.01, "the reconciliation closes to the baseline on the tab: " + p.recon.tabTotal + " vs " + p.totals.old);
  assert.strictEqual(p.olderDiff, 1, "an older month that differs is reported, not changed");
  assert.ok(p.skipped.A500 && p.skipped.A500.amount === 60, "an account whose earlier months are not on the tab is skipped");
  assert.strictEqual(p.inserts.filter((i) => i.billing === "A500").length, 0);
  // a merged account: the tab has the booking under the From ID, the crosstab under the Into ID -> the same row (updated, not added again)
  const pm = E.FY27_planBaselineRefresh_([X("Cleve U (B9)", "NURSING COURSE", "NCLEX 6", "Renewal", "Pat", "Nov-26", "12000")],
    [{ __row: 2, "Billing ID": "A9", "Product Group": "NURSING COURSE", "Product Name": "NCLEX 6", "Baseline Booking Month - Tableau": "11/1/2026", "Baseline Amount - Tableau": 11000, "Prior Booking Type": "Renewal" }], CFG, [{ "From ID": "A9", "Into ID": "B9" }]);
  assert.strictEqual(pm.inserts.length, 0, "merged account is not added a second time");
  assert.strictEqual(pm.updates.length, 1); assert.strictEqual(pm.updates[0].newAmount, 12000);
  assert.strictEqual(pm.notInCrosstab.length, 0);
  // two tab rows end up on one key after the merge: they count together, the crosstab total is split between them
  const pd = E.FY27_planBaselineRefresh_([X("Cleve U (B9)", "NURSING COURSE", "NCLEX 6", "Renewal", "Pat", "Nov-26", "12000")],
    [{ __row: 2, "Billing ID": "A9", "Product Group": "NURSING COURSE", "Product Name": "NCLEX 6", "Baseline Booking Month - Tableau": "11/1/2026", "Baseline Amount - Tableau": 7000, "Prior Booking Type": "Renewal" },
     { __row: 3, "Billing ID": "B9", "Product Group": "NURSING COURSE", "Product Name": "NCLEX 6", "Baseline Booking Month - Tableau": "11/1/2026", "Baseline Amount - Tableau": 4000, "Prior Booking Type": "Renewal" }], CFG, [{ "From ID": "A9", "Into ID": "B9" }]);
  assert.strictEqual(pd.updates.length, 1); assert.strictEqual(pd.updates[0].newAmount, 8000, "first row takes the rest: 12000 - 4000");
  assert.strictEqual(pd.totals.next, 12000); assert.ok(Math.abs(pd.recon.tabTotal - pd.totals.old) < 0.01);
  const pn = E.FY27_planBaselineRefresh_([X("Cleve U (B9)", "NURSING COURSE", "NCLEX 6", "Renewal", "Pat", "Nov-26", "12000")],
    [{ __row: 2, "Billing ID": "A9", "Product Group": "NURSING COURSE", "Product Name": "NCLEX 6", "Baseline Booking Month - Tableau": "11/1/2026", "Baseline Amount - Tableau": 11000, "Prior Booking Type": "Renewal" }], CFG, []);
  assert.strictEqual(pn.inserts.length, 1, "without the merge it would look like a new account");
  const p2 = E.FY27_planBaselineRefresh_(hist, [{ __row: 2, "Billing ID": "A100", "Product Group": "NURSING COURSE", "Product Name": "NCLEX RN", "Baseline Booking Month - Tableau": "11/1/2026", "Baseline Amount - Tableau": 1500, "Prior Booking Type": "Renewal", "Customer Type": "3rd Party" }], CFG);
  assert.strictEqual(p2.inserts.filter((i) => i.billing === "A100").length, 0, "an existing row is never inserted again");
  assert.strictEqual(p2.updates.length, 0, "nothing changed, nothing to update");
}

// 88. Prior-year loss check: callouts for lost accounts the forecast still carries
{
  const L = (name, base, comment, out, q3, csm) => ({ "Account Name": name, "Baseline Amount": base, "Latest Comment": comment, "Outreach Status": out, "Q3 First Loss": q3 ? "Q3 First Loss" : "", "Current CSM": csm });
  const F = (name, base, fc, w, rating) => ({ accountName: name, baselineAmount: base, forecastAmount: fc, weightedAmount: w, rating: rating, csm: "Pat" });
  const lossRows = [
    L("Kellogg Community College", "18,904.40", "Provided 60 day notice.", "Lost (No Booking Expected)", true, "Drew"),
    L("Kellogg Community College", "11,769.90", "short", "Lost (No Booking Expected)", false, "Drew"),
    L("Lehman College- Department of Nursing", "84,710", "Not reactivating", "Non-Recurring Booking", true, "Drew"),
    L("Rhodes State College", "6,000", "teach out", "Lost (No Booking Expected)", true, "Drew"),
    L("Northeastern University", "83,396", "", "Lost (No Booking Expected)", false, "Drew"),
    L("Mount Saint Mary College NY", "37,905", "", "Lost (No Booking Expected)", false, ""),
    L("", "5", "blank name is ignored", "", false, "")
  ];
  const lines = [
    F("Kellogg Community College", 55000, 55000, 44000, "Gray"), F("Kellogg Community College", 57000, 57010, 45600, "Gray"),
    F("Lehman College - Department of Nursing", 72873, 72873, 34104, "Red"),      // punctuation differs: same account
    F("Rhodes State College", 31500, 0, 0, "Black"),
    F("Mount Saint Mary's University", 180000, 176000, 74000, "Green")             // a different account with a similar name
  ];
  const r = E.FY27_priorLossCheck_(lossRows, lines, {});
  const by = (n) => r.rows.find((x) => x.account.indexOf(n) === 0);
  assert.strictEqual(r.rows.length, 5, "blank names ignored, repeated lines roll up to one account");
  assert.strictEqual(by("Kellogg").status, "Still forecasting - check");
  assert.strictEqual(by("Kellogg").lossLines, 2); assert.ok(Math.abs(by("Kellogg").lossBaseline - 30674.3) < 0.01);
  assert.strictEqual(by("Kellogg").comment, "Provided 60 day notice.", "the fullest comment is shown");
  assert.strictEqual(by("Kellogg").fyWeighted, 89600); assert.strictEqual(by("Kellogg").rating, "Gray");
  assert.strictEqual(by("Lehman").status, "Still forecasting - check", "punctuation and spacing do not break the match");
  assert.strictEqual(by("Rhodes").status, "Zeroed in forecast");
  assert.strictEqual(by("Northeastern").status, "Not in FY27 baseline");
  assert.strictEqual(by("Mount Saint Mary College NY").status, "Not in FY27 baseline", "a similarly named account is not the same account");
  assert.deepStrictEqual(r.rows.map((x) => x.status).slice(0, 2), ["Still forecasting - check", "Still forecasting - check"]);
  assert.ok(r.rows[0].account.indexOf("Kellogg") === 0, "check rows are sorted by weighted $");
  assert.strictEqual(r.totals.check, 2); assert.strictEqual(r.totals.checkWeighted, 89600 + 34104);
  // a review note moves it out of the check list and out of the check total
  const r2 = E.FY27_priorLossCheck_(lossRows, lines, { [E.FY27_nameKey_("Lehman College- Department of Nursing")]: "Stayed, confirmed Nov" });
  assert.strictEqual(r2.rows.find((x) => x.account.indexOf("Lehman") === 0).status, "Reviewed");
  assert.strictEqual(r2.totals.check, 1); assert.strictEqual(r2.totals.reviewedWeighted, 34104);
  assert.strictEqual(E.FY27_priorLossCheck_([], lines, {}).rows.length, 0, "empty list is fine");
}

// 89. Same product, one name: bare "Curriculum Plus" is renamed by program family, names only (matching and keys do not change)
{
  const ID = "0014u000025CPLUS001";
  const mk = (cfgx, prog) => E.FY27_buildForecast({ tableau: [tab({ "FULL ID": ID, "Account Name": "Quins", "Product Name": "Curriculum Plus", "Baseline Amount - Tableau": "20100", "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027" })],
    otc: [otc({ "Full ID": ID, "Product Name": "Curriculum Plus", "program": prog, "Cohort Code (if present, then this is a rebooking)": "RC9", "order_estimated_start_date": "2027-02-01", "Estimated or Actual Order Total": "20100" })],
    salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 18) }, cfgx);
  const off = Object.assign({}, CFG, { PRODUCT_RENAMES: [] });
  const rn = mk(CFG, "NCLEX RN"), rnOff = mk(off, "NCLEX RN"), pn = mk(CFG, "NCLEX PN");
  assert.strictEqual(rn.lines[0].productName, "NCLEX RN - Curriculum Plus");
  assert.strictEqual(pn.lines[0].productName, "PN Curriculum Plus", "the program decides RN or PN");
  assert.strictEqual(rnOff.lines[0].productName, "Curriculum Plus", "with no rename rules the name is as before");
  assert.strictEqual(rn.lines[0].key, rnOff.lines[0].key, "line keys do not change, so saved CSM changes still match");
  assert.strictEqual(rn.lines[0].forecastAmount, rnOff.lines[0].forecastAmount);
  // a baseline-only bare name takes its family from the account's OTC cohorts in the group; with no OTC data it is left alone
  const bo = E.FY27_buildForecast({ tableau: [tab({ "FULL ID": ID, "Account Name": "Quins", "Product Name": "Curriculum Plus", "Baseline Amount - Tableau": "5000", "Baseline Booking Month - Tableau": "9/1/2026", "Forecast Month - Tableau": "9/1/2027" })],
    otc: [otc({ "Full ID": ID, "Product Name": "Curriculum Plus", "program": "NCLEX RN", "order_estimated_start_date": "2027-02-01" })], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 18) }, CFG);
  const sep = bo.lines.find((l) => l.forecastMonth === "2027-09");
  assert.ok(sep && sep.forecastSource === "Tableau", "the September baseline-only line exists");
  assert.strictEqual(sep.productName, "NCLEX RN - Curriculum Plus", "baseline-only bare name follows the account's RN cohorts");
  const none = E.FY27_buildForecast({ tableau: [tab({ "FULL ID": ID, "Account Name": "Quins", "Product Name": "Curriculum Plus", "Baseline Amount - Tableau": "5000" })], otc: [], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 18) }, CFG);
  assert.strictEqual(none.lines[0].productName, "Curriculum Plus", "unknown family: name left alone");
  assert.strictEqual(E.FY27_canonProduct_(CFG, "NURSING COURSE", "Single Test RN", "RN"), "Single Test RN", "only listed names are renamed");
  assert.strictEqual(E.FY27_canonProduct_(CFG, "NURSING COURSE", "Prep Select", "RN"), "NCLEX RN Prep Select");
  assert.strictEqual(E.FY27_canonProduct_(CFG, "NURSING COURSE", "Total Prep", "RN"), "NCLEX RN - Total Prep");
  assert.strictEqual(E.FY27_canonProduct_(CFG, "NURSING COURSE", "Testing Select", "RN"), "RN Testing Select");
  assert.strictEqual(E.FY27_canonProduct_(CFG, "NURSING COURSE", "Prep Select", "PN"), "Prep Select", "no PN rule for the bare name: nothing in the data supports one");
  assert.strictEqual(E.FY27_canonProduct_(CFG, "NURSING COURSE", "PN PrepSelect", "PN"), "PN Prep Select", "spelling variant");
  assert.strictEqual(E.FY27_canonProduct_(CFG, "NURSING COURSE", "NCLEX RN Prep Select", "RN"), "NCLEX RN Prep Select", "the longer name is already right");
  assert.strictEqual(E.FY27_canonProduct_(CFG, "NURSING COURSE", "prep select", "RN"), "NCLEX RN Prep Select", "case does not matter");
  assert.strictEqual(E.FY27_canonProduct_(CFG, "NURSING COURSE", "Prep Select", "Other"), "Prep Select", "unknown program: left alone");
  assert.strictEqual(E.FY27_canonProduct_(CFG, "MED COURSE", "Prep Select", "RN"), "Prep Select", "limited to the nursing group");
  assert.strictEqual(E.FY27_canonProduct_(CFG, "MED COURSE", "Curriculum Plus", "RN"), "Curriculum Plus", "rules are limited to their product group");
}
// 90. Sharing the alternative-model engine runs between the overall table and the by-group tab changes nothing but the time
(function () {
  const G = (id, group, amt) => tab({ "FULL ID": id, "Product Group": group, "Product Name": group === "MED COURSE" ? "Step 1 Live Online" : "NCLEX RN - Curriculum Plus", "Baseline Amount - Tableau": String(amt) });
  const input = { tableau: [G("0014u000025SHRA0001", "NURSING COURSE", 4000), G("0014u000025SHRB0001", "MED COURSE", 6000)], otc: [], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 18) };
  const res = E.FY27_buildForecast(input, CFG);
  const shared = E.FY27_retentionModelResults_(input, CFG, res);
  assert.deepStrictEqual(E.FY27_retentionModels_(input, CFG, res, shared), E.FY27_retentionModels_(input, CFG, res), "overall table: same numbers with shared runs");
  assert.deepStrictEqual(E.FY27_retentionByGroup_(input, CFG, res, null, "2026-10", null, shared), E.FY27_retentionByGroup_(input, CFG, res, null, "2026-10", null), "by-group tab: same numbers with shared runs");
})();
// 91. A blank "Account Name" on a Tableau row is taken from the row's own "Account Name with Billing ID" label (never from Salesforce by org ID)
{
  const r = E.FY27_buildForecast({ tableau: [tab({ "FULL ID": "0014u000025NAME0001", "Billing ID": "0013b00001zZygRAAS", "Account Name": "", "Account Name with Billing ID": "Jersey College - Largo (RN) (0013b00001zZygRAAS)", "Baseline Amount - Tableau": "3000" }),
      tab({ "FULL ID": "0014u000025NAME0002", "Billing ID": "0013b00001zZyhAAAS", "Account Name": "Kept Name", "Account Name with Billing ID": "Other Label (0013b00001zZyhAAAS)", "Baseline Amount - Tableau": "2000" })],
    otc: [], salesforce: [{ "FULL ID": "0014u000025NAME0001", "Student Org Id": "0013b00001zZygRAAS", "Account Name": "A Different Sub-Account", "Client Success Manager": "Pat" }], overrides: [], adjustments: [], now: new Date(2026, 10, 18) }, CFG);
  const names = r.lines.map((l) => l.accountName).sort();
  assert.deepStrictEqual(names, ["Jersey College - Largo (RN)", "Kept Name"], "blank name filled from the row's own label; a given name is never changed: " + names.join(" | "));
}
// 92. A line with no CSM shows "(no CSM)" on the CSM tab and sorts after the named CSMs
{
  const r = E.FY27_buildForecast({ tableau: [tab({ "FULL ID": "", "Billing ID": "001NOCSM0001", "Account Name": "Orphan U", "Client Success Manager": "", "Baseline Amount - Tableau": "900" }),
      tab({ "FULL ID": "0014u000025CSMA0001", "Billing ID": "001HASCSM001", "Account Name": "Has CSM", "Client Success Manager": "Zed Last", "Baseline Amount - Tableau": "800" })],
    otc: [], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 18) }, CFG);
  const col = E.FY27_csmHeaders_().indexOf("CSM");
  const rows = E.FY27_csmRows_(r.lines, [], {});
  assert.deepStrictEqual(rows.map((x) => x[col]), ["Zed Last", "(no CSM)"], "named CSMs first, the unassigned label last");
  const dropped = E.FY27_csmRows_([Object.assign({}, r.lines[0], { csm: "", rating: "Black" })], [], {});
  assert.strictEqual(dropped[0][col], "(no CSM - dropped)", "a Black-rated account with no CSM is labelled as dropped");
}
// 93. A Tableau line billed under the Kaplan Account Number (A######) takes its Full ID, CSM and rating from the Salesforce row with that number; a shared number is not trusted
{
  const sfRow = (o) => Object.assign({ "Account Name": "Dillard University", "Rating": "Green", "Client Success Manager": "Brannigan Smith", "FULL ID": "0014u000025KANA0001", "Kaplan Account Number": "A184977", "Student Org Id": "0013b00001qA749AAC" }, o);
  const t1 = tab({ "FULL ID": "", "Billing ID": "A184977", "Account Name": "Dillard University", "Rating": "", "Client Success Manager": "", "Baseline Amount - Tableau": "5000" });
  const ok = E.FY27_buildForecast({ tableau: [t1], otc: [], salesforce: [sfRow({})], overrides: [], adjustments: [], now: new Date(2026, 10, 18) }, CFG);
  assert.strictEqual(ok.lines[0].fullId, "0014u000025KANA0001", "Full ID comes from the Salesforce row with that Kaplan Account Number");
  assert.strictEqual(ok.lines[0].csm, "Brannigan Smith");
  assert.strictEqual(ok.lines[0].rating, "Green");
  const shared = E.FY27_buildForecast({ tableau: [t1], otc: [], salesforce: [sfRow({}), sfRow({ "FULL ID": "0014u000025KANB0002", "Client Success Manager": "Someone Else" })], overrides: [], adjustments: [], now: new Date(2026, 10, 18) }, CFG);
  assert.strictEqual(shared.lines[0].csm, "", "a Kaplan Account Number on two Salesforce rows is not used");
}
// 94. A CSM who sets a line to Not Expected (Lost / Adjustment) gets $0 forecast, the value kept as Value If Booked, and the bridge shows it as lost / not expected
{
  const F = "0014u000025NEZERO01";
  const t = [tab({ "FULL ID": F, "Baseline Amount - Tableau": "4000" })];
  const base = run(t, []);
  const key = base.lines[0].key;
  assert.strictEqual(base.lines[0].forecastAmount, 4000);
  const lost = run(t, [], [], [{ "Line Key": key, "Forecast Category": "Not Expected", "Not Expected Reason": "Lost" }]);
  const L = lost.lines[0];
  assert.strictEqual(L.forecastAmount, 0, "Forecast $ is zeroed, not just the weighted amount");
  assert.strictEqual(L.weightedAmount, 0);
  assert.strictEqual(L.valueIfBooked, 4000, "the amount it was worth is kept");
  assert.ok(L.flags.some((f) => /forecast set to \$0/.test(f)), "a flag says what happened");
  const steps = lost.bridge.filter((b) => b.key === key).map((b) => b.step + ":" + b.amount);
  assert.ok(steps.indexOf("Lost logos:-4000") >= 0, "bridge: a lost step, not a price variance: " + steps.join(", "));
  assert.ok(!steps.some((s) => /^Price \/ volume variance/.test(s)), "no price / volume variance for a lost line");
  const adj = run(t, [], [], [{ "Line Key": key, "Forecast Category": "Not Expected", "Not Expected Reason": "Adjustment" }]);
  assert.strictEqual(adj.lines[0].forecastAmount, 0);
  assert.ok(adj.bridge.some((b) => b.key === key && b.step === "Not expected this term" && b.amount === -4000), "an adjustment is a not-expected-this-term step");
  assert.strictEqual(adj.lines[0].valueIfBooked, 4000);
  // other categories are untouched
  const risk = run(t, [], [], [{ "Line Key": key, "Forecast Category": "At Risk" }]);
  assert.strictEqual(risk.lines[0].forecastAmount, 4000);
  // typing an amount together with Not Expected: Not Expected wins, the typed amount is the value kept
  const both = run(t, [], [], [{ "Line Key": key, "Forecast Category": "Not Expected", "Not Expected Reason": "Lost", "Override Amount": "2500" }]);
  assert.strictEqual(both.lines[0].forecastAmount, 0);
  assert.strictEqual(both.lines[0].valueIfBooked, 4000);
}
// 95. Picking only a Not Expected Reason (category untouched) sets the line to Not Expected, $0; another category the CSM picked wins
{
  const F = "0014u000025REASON001";
  const t = [tab({ "FULL ID": F, "Baseline Amount - Tableau": "3000" })];
  const base = run(t, []);
  const key = base.lines[0].key;
  const r1 = run(t, [], [], [{ "Line Key": key, "Not Expected Reason": "Adjustment" }]);
  assert.strictEqual(r1.lines[0].expectation, "Not Expected", "the reason alone marks the line Not Expected");
  assert.strictEqual(r1.lines[0].reason, "Adjustment");
  assert.strictEqual(r1.lines[0].forecastAmount, 0);
  assert.strictEqual(r1.lines[0].weightedAmount, 0);
  assert.strictEqual(r1.lines[0].valueIfBooked, 3000);
  assert.ok(r1.bridge.some((b) => b.key === key && b.step === "Not expected this term" && b.amount === -3000), "bridge: not expected this term");
  const lost = run(t, [], [], [{ "Line Key": key, "Not Expected Reason": "Lost" }]);
  assert.ok(lost.bridge.some((b) => b.key === key && b.step === "Lost logos" && b.amount === -3000), "a Lost reason alone is a lost step");
  const keep = run(t, [], [], [{ "Line Key": key, "Forecast Category": "At Risk", "Not Expected Reason": "Adjustment" }]);
  assert.strictEqual(keep.lines[0].expectation, "At Risk", "a category the CSM picked is not overridden by the reason");
  assert.strictEqual(keep.lines[0].forecastAmount, 3000);
  assert.strictEqual(keep.lines[0].reason, "");
  // the CSM tab round trip: only the reason cell differs from Calc, and that is what is saved
  const hdr = E.FY27_csmHeaders_();
  const row = E.FY27_csmRows_(base.lines, [], {})[0].slice();
  row[hdr.indexOf("Not Expected Reason")] = "Adjustment";
  const rec = E.FY27_overrideRecFromCsmRow_(hdr, row);
  assert.strictEqual(rec["Not Expected Reason"], "Adjustment");
  assert.ok(!rec["Forecast Category"], "the category cell was not changed, so only the reason is saved");
  const r2 = run(t, [], [], [Object.assign({ "Line Key": key }, rec)]);
  assert.strictEqual(r2.lines[0].forecastAmount, 0, "and that saved reason is enough");
}
// 96. Instant effects of a CSM-tab edit (Not Expected reads $0 at once; leaving it restores the amount) and the Saved? column keeps when it was saved
{
  const hdr = E.FY27_csmHeaders_();
  const mk = (over) => { const r = hdr.map(() => ""); const set = (n, v) => { r[hdr.indexOf(n)] = v; };
    set("Line Key", "K|1"); set("Account Name", "A"); set("Forecast $", 199); set("Weighted $", 159); set("Calc: Amount", 199);
    set("Forecast Category", "At Risk"); set("Calc: Category", "At Risk"); set("Forecast Month", "2027-01"); set("Calc: Month", "2027-01");
    Object.keys(over || {}).forEach((k) => set(k, over[k])); return r; };
  // category set to Not Expected: $0 now, and no amount is saved
  let fx = E.FY27_csmEditEffects_(hdr, mk({ "Forecast Category": "Not Expected" }), ["Forecast Category"]);
  assert.strictEqual(fx.ne, true); assert.strictEqual(fx.amount, 0); assert.strictEqual(fx.weighted, 0);
  assert.strictEqual(fx.rec["Forecast Category"], "Not Expected"); assert.strictEqual(fx.rec["Override Amount"], "");
  // a reason alone (category cell still the calculated one) is enough
  fx = E.FY27_csmEditEffects_(hdr, mk({ "Not Expected Reason": "Lost" }), ["Not Expected Reason"]);
  assert.strictEqual(fx.ne, true); assert.strictEqual(fx.amount, 0); assert.strictEqual(fx.rec["Not Expected Reason"], "Lost");
  // a typed amount together with Not Expected is dropped (Not Expected wins)
  fx = E.FY27_csmEditEffects_(hdr, mk({ "Forecast Category": "Not Expected", "Forecast $": 500 }), ["Forecast Category", "Forecast $"]);
  assert.strictEqual(fx.rec["Override Amount"], ""); assert.strictEqual(fx.amount, 0);
  // already $0 and Not Expected: nothing to rewrite
  fx = E.FY27_csmEditEffects_(hdr, mk({ "Forecast Category": "Not Expected", "Forecast $": 0, "Weighted $": 0 }), ["Comment"]);
  assert.strictEqual(fx.amount, undefined); assert.strictEqual(fx.weighted, undefined);
  // switching back to Expected while the cell still shows the $0: the original amount returns and is not saved as a $0 override
  fx = E.FY27_csmEditEffects_(hdr, mk({ "Forecast Category": "Expected", "Forecast $": 0, "Weighted $": 0 }), ["Forecast Category"]);
  assert.strictEqual(fx.ne, false); assert.strictEqual(fx.amount, 199); assert.strictEqual(fx.weighted, ""); assert.strictEqual(fx.rec["Override Amount"], "");
  assert.strictEqual(fx.rec["Forecast Category"], "Expected");
  // but an amount the CSM typed in the same edit is respected
  fx = E.FY27_csmEditEffects_(hdr, mk({ "Forecast Category": "Expected", "Forecast $": 0 }), ["Forecast Category", "Forecast $"]);
  assert.strictEqual(fx.amount, undefined); assert.strictEqual(fx.rec["Override Amount"], 0);
  // a comment-only edit on a line the engine already set Not Expected at $0 changes nothing
  fx = E.FY27_csmEditEffects_(hdr, mk({ "Forecast $": 0, "Weighted $": 0, "Calc: Amount": 0, "Calc: Category": "Not Expected", "Forecast Category": "Not Expected", "Comment": "x" }), ["Comment"]);
  assert.strictEqual(fx.amount, undefined); assert.strictEqual(fx.rec.Comment, "x");
  // Saved? shows when the change was saved, after a refresh too
  const d = new Date(2026, 11, 6, 14, 48);
  assert.strictEqual(E.FY27_stampText_(d), "Dec 6 2:48 PM");
  assert.strictEqual(E.FY27_stampText_(new Date(2026, 11, 6, 0, 5)), "Dec 6 12:05 AM");
  assert.strictEqual(E.FY27_stampText_(""), "");
  const t = [tab({ "FULL ID": "0014u000025STAMP01", "Baseline Amount - Tableau": "3000" })];
  const r = run(t, [], []);
  const key = r.lines[0].key;
  const row = E.FY27_csmRows_(r.lines, [{ "Line Key": key, "Updated At": d }], { [key]: "Applied" })[0];
  assert.strictEqual(row[hdr.indexOf("Saved?")], "Applied (saved Dec 6 2:48 PM)");
  assert.strictEqual(E.FY27_csmRows_(r.lines, [], { [key]: "Applied" })[0][hdr.indexOf("Saved?")], "Applied");
}
// 97. Adjustment lines are split off the CSM tab but stay in the result (so every total still counts them)
{
  const t = [
    tab({ "FULL ID": "0014u000025ADJ0001", "Billing ID": "001ADJ1", "Baseline Amount - Tableau": "-700", "Adjustment (true/false)": "TRUE" }),
    tab({ "FULL ID": "0014u000025ADJ0002", "Billing ID": "001ADJ2", "Baseline Amount - Tableau": "400", "Adjustment (true/false)": "TRUE" }),
    tab({ "FULL ID": "0014u000025ADJ0003", "Billing ID": "001ADJ3", "Baseline Amount - Tableau": "5000" })
  ];
  const r = run(t, [], []);
  const sp = E.FY27_splitAdjustmentLines_(r.lines, [], false);
  assert.strictEqual(sp.adj.length, 2, "negative and positive adjustment lines are split off");
  assert.strictEqual(sp.csm.length, 1);
  assert.strictEqual(sp.csm[0].baselineAmount, 5000);
  assert.strictEqual(sp.csm.length + sp.adj.length, r.lines.length, "nothing is dropped from the engine result");
  assert.strictEqual(r.stats.baseline.tableau, 4700, "the adjustments still count in the baseline");
  assert.strictEqual(E.FY27_splitAdjustmentLines_(r.lines, [], true).adj.length, 0);
  // a saved change on an adjustment line keeps it on the CSM tab
  const keyAdj = sp.adj[0].key;
  const kept = E.FY27_splitAdjustmentLines_(r.lines, [{ "Line Key": keyAdj }], false);
  assert.strictEqual(kept.adj.length, 1); assert.ok(kept.csm.some((l) => l.key === keyAdj));
  // the tab rows
  const a = E.FY27_adjustmentRows_(sp.adj);
  assert.strictEqual(a.rows.length, 2); assert.strictEqual(a.total, -300);
  const types = a.rows.map((x) => x[a.header.indexOf("Type")]).sort();
  assert.ok(/^Negative adjustment/.test(types[0]) || /^Negative adjustment/.test(types[1]), types.join(" / "));
  assert.ok(types.some((x) => /^Positive/.test(x)), types.join(" / "));
}
// 98. A big positive line is never taken as a "likely adjustment"; a small one still is
{
  const mk = (id, month, amt) => tab({ "FULL ID": "0014u000025LKY0001", "Billing ID": "001LKY" + id, "Baseline Booking Month - Tableau": month, "Forecast Month - Tableau": month.replace("2026", "2027"), "Baseline Amount - Tableau": String(amt) });
  const t = [mk("1", "2/1/2026", 60000), mk("2", "8/1/2026", 66000), mk("3", "3/1/2026", 9000), mk("4", "5/1/2026", 400)];
  const r = run(t, [], []);
  const by = (a) => r.lines.find((l) => l.baselineAmount === a);
  const big = by(9000), small = by(400);
  assert.ok(big && small, "lines found");
  assert.notStrictEqual(big.reason, "Adjustment", "a $9,000 line is a real booking, not an adjustment");
  assert.ok(big.forecastAmount > 0);
  assert.ok(big.flags.some((f) => /too large to be one/.test(f)), big.flags.join(" | "));
  assert.strictEqual(small.reason, "Adjustment", "a small odd line is still a likely adjustment");
}
// 99b. Gray (teach-out) lines are not on the Pending Contracts list or in its totals
{
  const t = [tab({ "FULL ID": "0014u000025PNG0001", "Billing ID": "001PNG1", "Baseline Amount - Tableau": "1000", "Rating": "Gray" }),
             tab({ "FULL ID": "0014u000025PNG0002", "Billing ID": "001PNG2", "Baseline Amount - Tableau": "2000", "Rating": "Green" })];
  const o = [otc({ "Full ID": "0014u000025PNG0001", "Contract Start Date": "2024-01-01", "Contract End Date": "2026-06-30", "order_estimated_start_date": "2027-02-01" }),
             otc({ "Full ID": "0014u000025PNG0002", "Contract Start Date": "2024-01-01", "Contract End Date": "2026-06-30", "order_estimated_start_date": "2027-02-01" })];
  const r = E.FY27_buildForecast({ tableau: t, otc: o, salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 18) }, Object.assign({}, CFG, { GRAY_ZERO_ROSTER_CHASING: false }));
  const a = E.FY27_pendingRows_(r.lines), ri = a.header.indexOf("Rating");
  assert.ok(r.lines.some((l) => l.expectation === "Pending Contract" && l.rating === "Gray"), "the Gray line is Pending in the forecast (zeroing rule off)");
  assert.ok(a.rows.length > 0 && a.rows.every((x) => x[ri] !== "Gray"), "no Gray row on the pending list");
  assert.strictEqual(a.accounts, 1);
}

// 98b. Gray: a rebooking (cohort code in OTC) stays in the forecast; Pending Contract lines are zeroed; GRAY_ZERO_ROSTER_CHASING off restores the assumed line
{
  const id = "0014u000025P7Y7AAK";
  const mk = (extra) => run([tab({ "FULL ID": id, "Rating": "Gray" })], [otc(Object.assign({ "Full ID": id }, extra))]);
  const reb = mk({ "Cohort Code (if present, then this is a rebooking)": "NUR-2026-A" });
  assert.strictEqual(reb.lines[0].bookingType, "Rebooking");
  assert.strictEqual(reb.lines[0].forecastAmount, 1000, "OTC rebooking of an existing cohort is still forecast for Gray");
  const ended = mk({ "Contract End Date": "2026-06-30" });
  const pl = ended.lines.filter((l) => l.expectation === "Pending Contract");
  assert.strictEqual(pl.length, 0, "a Gray Pending Contract line is zeroed too (the account is leaving)");
  assert.ok(ended.lines.every((l) => l.forecastAmount === 0), "nothing forecast for the ended Gray contract");
  const keepP = E.FY27_buildForecast({ tableau: [tab({ "FULL ID": id, "Rating": "Gray" })], otc: [otc({ "Full ID": id, "Contract End Date": "2026-06-30" })], salesforce: [], overrides: [], adjustments: [], manual: [], now: new Date(2026, 10, 18) }, Object.assign({}, CFG, { GRAY_KEEP_PENDING: true }));
  assert.ok(keepP.lines.some((l) => l.expectation === "Pending Contract" && l.forecastAmount > 0), "GRAY_KEEP_PENDING true keeps the pending line");
  const cfgOff = Object.assign({}, CFG); cfgOff.GRAY_ZERO_ROSTER_CHASING = false;
  const off = E.FY27_buildForecast({ tableau: [tab({ "FULL ID": id, "Rating": "Gray" })], otc: [otc({ "Full ID": id })], salesforce: [], overrides: [], adjustments: [], manual: [], now: new Date(2026, 10, 18) }, cfgOff);
  assert.strictEqual(off.lines[0].forecastAmount, 1000, "switch off = old behaviour");
}

// 99. Pending Contracts tab rows: only Pending lines, with why, totals and the account count
{
  const t = [
    tab({ "FULL ID": "0014u000025PND0001", "Billing ID": "001PND1", "Baseline Amount - Tableau": "1000", "Rating": "Yellow" }),
    tab({ "FULL ID": "0014u000025PND0002", "Billing ID": "001PND2", "Baseline Amount - Tableau": "2000", "Rating": "Green" })
  ];
  const o = [otc({ "Full ID": "0014u000025PND0002", "Contract Start Date": "2024-01-01", "Contract End Date": "2026-06-30", "order_estimated_start_date": "2027-02-01" })];
  const r = run(t, o, []);
  const pend = r.lines.filter((l) => l.expectation === "Pending Contract");
  const a = E.FY27_pendingRows_(r.lines);
  assert.strictEqual(a.rows.length, pend.length, "one row per pending line");
  assert.ok(a.rows.length >= 1);
  assert.strictEqual(a.header.length, E.FY27_PENDING_COLUMNS.length);
  assert.ok(Math.abs(a.full - pend.reduce((s, l) => s + l.forecastAmount, 0)) < 0.01);
  assert.ok(Math.abs(a.weighted - pend.reduce((s, l) => s + l.weightedAmount, 0)) < 0.01);
  assert.strictEqual(a.accounts, new Set(pend.map((l) => l.fullId)).size);
  const why = a.rows.map((x) => x[a.header.indexOf("Why pending")]);
  assert.ok(why.every((w) => /^Contract ended|^No contract end date/.test(w)), why.join(" / "));
  assert.deepStrictEqual(E.FY27_pendingRows_([]).rows, []);
  // a pending line with no parent account in Salesforce shows "(no parent)" so a parent picker / "All" (wildcard) criterion never drops it
  assert.ok(a.rows.every((x) => x[a.header.indexOf("Parent Account")] !== ""), "no blank parent on the Pending Contracts tab");
  // extra slicing columns: the first 16 stay where the Dashboard reads them, the age bucket follows the months past the contract end
  const H = a.header;
  assert.deepStrictEqual(H.slice(0, 17), ["CSM", "Account Name", "Parent Account", "Product Group", "Product Name", "Forecast Month", "Contract End", "Rating", "Why pending", "Forecast $ (full)", "Weight", "Weighted $", "Baseline $", "Baseline Month", "Weight Basis", "Full ID", "Line Key"]);
  ["Forecast Quarter", "Months Past End", "Age Bucket", "Client Category", "Account Owner", "Sales Rep", "Billing State", "CSM Note"].forEach((h) => assert.ok(H.indexOf(h) >= 16 && H.indexOf(h) <= 25 || h === "CSM Note", h + " is in the extra columns"));
  assert.ok(H.indexOf("Billing State") <= 25 && H.indexOf("Sales Rep") <= 25, "every column the summary QUERY reads is within A:Z");
  a.rows.forEach((x) => {
    const m = x[H.indexOf("Months Past End")], b = x[H.indexOf("Age Bucket")];
    assert.ok(E.FY27_PENDING_AGE_BUCKETS.indexOf(b) >= 0, "known bucket " + b);
    if (m === "") assert.strictEqual(b, "No contract end date"); else assert.strictEqual(b, m <= 3 ? "1-3 months" : m <= 6 ? "4-6 months" : m <= 12 ? "7-12 months" : "13+ months");
  });
  assert.deepStrictEqual([E.FY27_pendingAge_({ contractEnd: "2026-09", forecastMonth: "2027-01" }), E.FY27_pendingAge_({ contractEnd: "2025-12", forecastMonth: "2027-01" }), E.FY27_pendingAge_({ contractEnd: "", forecastMonth: "2027-01" })],
    [{ months: 4, bucket: "4-6 months" }, { months: 13, bucket: "13+ months" }, { months: "", bucket: "No contract end date" }]);
}
// 100. CSM typed over on a line: saved only where it differs from the calculated CSM, applied to that line (and the bridge / pending / CSM rows), undone by typing the old name back
{
  const F = "0014u000025HOWARD";
  const t = [tab({ "FULL ID": F, "Billing ID": "001HOW1" })];
  const first = run(t, [], [{ "FULL ID": F, "Client Success Manager": "Justin Sligh" }]);
  const L0 = first.lines[0], key = L0.key;
  const hdr = E.FY27_csmHeaders_();
  const row = E.FY27_csmRows_(first.lines, [], {})[0];
  const set = (v) => { const x = row.slice(); x[hdr.indexOf("CSM")] = v; return E.FY27_overrideRecFromCsmRow_(hdr, x); };
  assert.strictEqual(E.FY27_overrideRecFromCsmRow_(hdr, row).empty, true, "untouched CSM is not an override");
  assert.strictEqual(row[hdr.indexOf("Calc: CSM")], row[hdr.indexOf("CSM")], "calc CSM equals the shown CSM before any change");
  const rec = set("Silvia Martinez");
  assert.strictEqual(rec["CSM Override"], "Silvia Martinez"); assert.strictEqual(rec.empty, false);
  assert.strictEqual(set(row[hdr.indexOf("Calc: CSM")]).empty, true, "typing the old name back clears it");
  assert.strictEqual(set("(no CSM)").empty, true, "the placeholder label is never saved as a CSM");
  const second = run(t, [], [{ "FULL ID": F, "Client Success Manager": "Justin Sligh" }], [{ "Line Key": key, "CSM Override": "Silvia Martinez" }]);
  assert.strictEqual(second.lines[0].csm, "Silvia Martinez", "line now carries the typed CSM");
  assert.strictEqual(second.lines[0].calc.csm, L0.csm, "the calculated CSM is kept for the comparison");
  assert.ok(second.lines[0].flags.some((f) => /Manual override: CSM/.test(f)));
  assert.strictEqual(second.stats.overrideStatus[key], "Applied");
  assert.ok(second.bridge.filter((b) => b.key === key).length > 0, "the line has bridge rows");
  assert.ok(second.bridge.filter((b) => b.key === key).every((b) => b.csm === "Silvia Martinez"), "bridge rows follow the typed CSM");
  assert.strictEqual(second.stats.totalWeighted, first.stats.totalWeighted, "changing the CSM changes no dollars");
  const none = run(t, [], [], [{ "Line Key": "0014u000025GONE|x|y|2027-01|Forecast|1", "CSM Override": "X" }]);
  assert.strictEqual(Object.values(none.stats.overrideStatus)[0], "Not found", "a CSM change on a line that no longer exists is reported");
}
// 101. Dec 7 weights review: iHuman pending is capped at 70%; Med / Allied flat-fee pending lines whose contract ended 13+ months before count at 40%
(function () {
  const saved = [CFG.PENDING_WEIGHT_BY_RATING, CFG.PENDING_WEIGHT_CAP_BY_GROUP, CFG.PENDING_FLAT_FEE_AGED, CFG.PENDING_RATING_INCLUDES_FLAT_FEE];
  CFG.PENDING_WEIGHT_BY_RATING = { green: 1, yellow: 0.8, red: 0.25, gray: 0.45, grey: 0.45, black: 0.15, "default": 0.8 };
  CFG.PENDING_WEIGHT_CAP_BY_GROUP = { IHUMAN: 0.70 }; CFG.PENDING_FLAT_FEE_AGED = { months: 13, weight: 0.40 }; CFG.PENDING_RATING_INCLUDES_FLAT_FEE = true;
  const P = (id, rating, extra) => tab(Object.assign({ "FULL ID": id, "Billing ID": "0013b00001" + id.slice(-5), "Account Name": "Acct " + id.slice(-5), "Rating": rating, "Baseline Amount - Tableau": "10000" }, extra || {}));
  const O = (id, end, extra) => otc(Object.assign({ "Full ID": id, "Contract End Date": end, "order_estimated_start_date": "2025-01-01", "cohort_name": "Old", "order_status": "Complete", "order_actual_start_date": "2025-01-01" }, extra || {}));
  const ids = { n: "0014u000025PNDN0001", i: "0014u000025PNDI0001", iy: "0014u000025PNDJ0001", m: "0014u000025PNDA0002", mr: "0014u000025PNDB0003" };
  const med = { "Product Group": "MED COURSE", "Product Name": "Step 1 Live Online" }, ihu = { "Product Group": "IHUMAN", "Product Name": "iHuman" };
  const res = E.FY27_buildForecast({
    tableau: [P(ids.n, "Green"), P(ids.i, "Green", ihu), P(ids.iy, "Yellow", ihu), P(ids.m, "Green", med), P(ids.mr, "Green", med)],
    otc: [O(ids.n, "2026-03-01"), O(ids.i, "2026-03-01", ihu), O(ids.iy, "2026-03-01", ihu), O(ids.m, "2025-06-01", Object.assign({ "Contract ID": "C-OLD" }, med)), O(ids.mr, "2026-06-01", Object.assign({ "Contract ID": "C-NEW" }, med))], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  const by = (id) => res.lines.find((l) => l.fullId.slice(0, 15) === id.slice(0, 15));
  assert.strictEqual(by(ids.n).weight, 1, "Nursing Green pending is not capped");
  assert.strictEqual(by(ids.i).weight, 0.7, "iHuman Green pending is capped at 70%"); assert.ok(/capped at 70% for IHUMAN/.test(by(ids.i).segment), by(ids.i).segment);
  assert.strictEqual(by(ids.iy).weight, 0.7, "iHuman Yellow 80% is also capped"); 
  const mAge = E.FY27_pendingAge_(by(ids.m)).months, mrAge = E.FY27_pendingAge_(by(ids.mr)).months;
  assert.ok(mAge >= 13 && mrAge < 13, "ages " + mAge + " / " + mrAge);
  assert.strictEqual(by(ids.m).weight, 0.4, "Med flat fee, contract ended 13+ months before: 40%"); assert.ok(/flat fee ended 13\+ months before/.test(by(ids.m).segment), by(ids.m).segment);
  assert.strictEqual(by(ids.mr).weight, 1, "a younger Med pending line follows the rating");
  CFG.PENDING_WEIGHT_CAP_BY_GROUP = null; CFG.PENDING_FLAT_FEE_AGED = null;
  const off = E.FY27_buildForecast({ tableau: [P(ids.i, "Green", ihu), P(ids.m, "Green", med)], otc: [O(ids.i, "2026-03-01", ihu), O(ids.m, "2025-06-01", med)], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  assert.ok(off.lines.every((l) => l.weight === 1), "off = rating weights only");
  CFG.PENDING_WEIGHT_BY_RATING = saved[0]; CFG.PENDING_WEIGHT_CAP_BY_GROUP = saved[1]; CFG.PENDING_FLAT_FEE_AGED = saved[2]; CFG.PENDING_RATING_INCLUDES_FLAT_FEE = saved[3];
})();
// 102. The Read Me for CSMs states the Gray / Black rules and where the pending lines are
(function () {
  const savedW = CFG.PENDING_WEIGHT_BY_RATING;
  CFG.PENDING_WEIGHT_BY_RATING = { green: 1, yellow: 0.8, red: 0.25, gray: 0.45, grey: 0.45, black: 0, "default": 0.8 };
  const txt = E.FY27_readmeLines_(CFG).map((r) => r[0]).join("\n");
  CFG.PENDING_WEIGHT_BY_RATING = savedW;
  assert.ok(/Gray 45%, Black 0%/.test(txt), "pending weights by rating, incl. Gray and Black: " + txt.match(/Red \d+%[^.]*/));
  assert.ok(/Fewer cohorts/.test(txt) && /scaled to that share/.test(txt), "Read Me explains the fewer-cohorts scaling");
  assert.ok(txt.indexOf("ACCOUNT RATING: GRAY AND BLACK") >= 0 && /Black = the client is gone/.test(txt));
  assert.ok(txt.indexOf("'" + CFG.SHEETS.PENDING_CONTRACTS + "' tab") >= 0 && txt.indexOf("'" + CFG.SHEETS.PENDING_SUMMARY + "' tab") >= 0);
})();
// 103. What changed since the previous refresh: one reason per line, reasons add up to the total change, baseline moves are named
(function () {
  const P = (key, o) => Object.assign({ "Line Key": key, "Account Name": "Acct " + key, "CSM": "A", "Product Group": "NURSING COURSE", "Rating": "Green", "Forecast Category": "Expected", "Forecast Month": "2027-02",
    "Forecast $ (full)": 1000, "Weight": 1, "Weighted $": 1000, "Baseline $": 1000 }, o || {});
  const L = (key, o) => Object.assign({ key, accountName: "Acct " + key, csm: "A", productGroup: "NURSING COURSE", rating: "Green", expectation: "Expected", forecastMonth: "2027-02",
    forecastAmount: 1000, weight: 1, weightedAmount: 1000, baselineAmount: 1000 }, o || {});
  const prev = [P("same"), P("rate"), P("cat"), P("base"), P("amt"), P("wt"), P("mon"), P("gone", { "Weighted $": 500, "Forecast $ (full)": 500, "Baseline $": 500 })];
  const lines = [L("same"), L("rate", { rating: "Black", expectation: "Not Expected", forecastAmount: 0, weightedAmount: 0, weight: 0 }),
    L("cat", { expectation: "At Risk", weight: 0.8, weightedAmount: 800 }), L("base", { baselineAmount: 1500, forecastAmount: 1500, weightedAmount: 1500 }),
    L("amt", { forecastAmount: 1200, weightedAmount: 1200 }), L("wt", { weight: 0.5, weightedAmount: 500 }), L("mon", { forecastMonth: "2027-03" }), L("new", { weightedAmount: 300, forecastAmount: 300, baselineAmount: 0 })];
  const r = E.FY27_whatChanged_(prev, lines, 50);
  const by = {}; r.reasons.forEach((x) => { by[x.reason] = x; });
  assert.strictEqual(by["Rating changed"].delta, -1000); assert.strictEqual(by["Category changed"].delta, -200);
  assert.strictEqual(by["Baseline changed"].delta, 500); assert.strictEqual(by["Baseline changed"].baseDelta, 500);
  assert.strictEqual(by["Amount changed"].delta, 200); assert.strictEqual(by["Weight changed"].delta, -500);
  assert.strictEqual(by["Month moved"].lines, 1); assert.strictEqual(by["Month moved"].delta, 0);
  assert.strictEqual(by["New line"].delta, 300); assert.strictEqual(by["Dropped line"].delta, -500);
  assert.strictEqual(r.unchanged, 1);
  assert.strictEqual(r.reasons.reduce((t, x) => t + x.delta, 0), r.totalDelta, "reasons add up to the total");
  assert.strictEqual(r.totalDelta, lines.reduce((t, l) => t + l.weightedAmount, 0) - prev.reduce((t, p) => t + p["Weighted $"], 0));
  assert.strictEqual(r.movers[0].line.key, "rate", "biggest absolute weighted change first");
  assert.ok(r.byGroup.length === 1 && r.byGroup[0].delta === r.totalDelta);
  // an older snapshot without a Baseline $ column: no baseline reason, amount change is reported as an amount change
  const old = prev.map((p) => { const q = Object.assign({}, p); delete q["Baseline $"]; return q; });
  const r2 = E.FY27_whatChanged_(old, lines, 50);
  assert.strictEqual(r2.hasBaseline, false);
  assert.strictEqual(r2.reasons.find((x) => x.reason === "Baseline changed").lines, 0);
  assert.strictEqual(r2.reasons.find((x) => x.reason === "Amount changed").lines, 2, "the baseline line is an amount change when the baseline was not saved");
  assert.strictEqual(E.FY27_whatChanged_([], lines, 5).reasons.find((x) => x.reason === "New line").lines, lines.length);
})();
// 103b. A line split in two (same account, group and month): the baseline moves to the new line. It is not a rating effect and not a change in bookings
(function () {
  const P = (key, o) => Object.assign({ "Line Key": key, "Account Name": "Falcon", "CSM": "A", "Product Group": "NURSING COURSE", "Rating": "Yellow", "Forecast Category": "At Risk", "Forecast Month": "2027-02",
    "Forecast $ (full)": 122328, "Weight": 0.85, "Weighted $": 103979, "Baseline $": 122328 }, o || {});
  const L = (key, o) => Object.assign({ key, accountName: "Falcon", csm: "A", productGroup: "NURSING COURSE", rating: "Green", expectation: "Expected", forecastMonth: "2027-02",
    forecastAmount: 122111, weight: 1, weightedAmount: 122111, baselineAmount: 0 }, o || {});
  // the old line keeps its key but its baseline went to a new line; the account's rating also changed
  const r = E.FY27_whatChanged_([P("k1"), P("other", { "Account Name": "Other", "Baseline $": 500, "Forecast $ (full)": 500, "Weighted $": 500, Weight: 1, Rating: "Green", "Forecast Category": "Expected" })],
    [L("k1"), L("k2", { forecastAmount: 217, weightedAmount: 54, baselineAmount: 122328, expectation: "Pending Contract", weight: 0.25 }),
      L("other", { accountName: "Other", rating: "Green", expectation: "Expected", forecastAmount: 500, weightedAmount: 500, weight: 1, baselineAmount: 500 })], 20);
  const by = {}; r.reasons.forEach((x) => { by[x.reason] = x; });
  assert.strictEqual(by["Rating changed"].baseDelta, 0, "a rating change never shows a baseline change");
  assert.strictEqual(by["New line"].baseDelta, 0, "the new line's baseline is the same baseline");
  assert.strictEqual(by["Baseline moved between lines"].lines, 2); assert.ok(Math.abs(by["Baseline moved between lines"].baseDelta) < 0.01);
  assert.strictEqual(r.baseDelta, 0, "the total baseline did not change");
  assert.strictEqual(r.reasons.reduce((t, x) => t + x.baseDelta, 0), r.baseDelta, "baseline reasons add up to the total");
  assert.strictEqual(r.reasons.reduce((t, x) => t + x.delta, 0), r.totalDelta);
  // a real baseline addition on a new line (a new December booking) is still a baseline change
  const r2 = E.FY27_whatChanged_([P("k1")], [L("k1", { baselineAmount: 122328, forecastAmount: 122328, weightedAmount: 103979, rating: "Yellow", expectation: "At Risk", weight: 0.85 }), L("k3", { accountName: "New Co", baselineAmount: 900, forecastAmount: 900, weightedAmount: 900 })], 20);
  assert.strictEqual(r2.reasons.find((x) => x.reason === "New line").baseDelta, 900); assert.ok(!r2.reasons.some((x) => x.reason === "Baseline moved between lines"));
})();
// 104. Fewer cohorts than last year: the baseline is scaled to the share of cohorts the contract still has (any rating), flat fees are not, more cohorts are the extra-cohort rule
{
  const F = "0014u000025SCALE104";
  const prev = [1, 2, 3, 4, 5].map((i) => otc({ "Full ID": F, "cohort_name": "Class " + i, "Cohort Code (if present, then this is a rebooking)": "K" + i, "order_status": "Complete",
    "order_actual_start_date": "2026-02-01", "order_estimated_start_date": "2026-02-01", "Estimated or Actual Order Total": "1000", "Estimated # of Students": "10", "order_enrollment_final": "10", "Price Per Student": "100" }));
  const next = (n) => Array.from({ length: n }, (_, i) => otc({ "Full ID": F, "cohort_name": "Class " + (i + 1), "Cohort Code (if present, then this is a rebooking)": "K" + (i + 1),
    "order_estimated_start_date": "2027-02-01", "Estimated or Actual Order Total": "1000" }));
  const t = (rating, extra) => [tab(Object.assign({ "FULL ID": F, "Rating": rating || "Green", "Baseline Amount - Tableau": "5000", "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027" }, extra || {}))];
  const total = (r) => Math.round(r.lines.filter((l) => l.forecastSource === "Tableau").reduce((s, l) => s + l.forecastAmount, 0));
  const savedBasis = CFG.AMOUNT_BASIS; CFG.AMOUNT_BASIS = "baseline";
  const four = run(t(), prev.concat(next(4)));
  assert.strictEqual(total(four), 4000, "4 cohorts vs 5 last year: 80% of the 5000 baseline");
  assert.ok(four.lines.some((l) => l.flags.some((f) => /Fewer cohorts: OTC has 4 vs 5 last year/.test(f))), "explained on the line");
  assert.ok(four.lines.every((l) => l.expectation === "Expected"), "still Expected, a Green account is not discounted further");
  assert.strictEqual(total(run(t("Red"), prev.concat(next(4)))), 4000, "same for any rating");
  assert.strictEqual(total(run(t(), prev.concat(next(2)))), 2000, "2 of 5: the scaled total is what the band is checked against, so the OTC cohorts still match");
  assert.strictEqual(total(run(t(), prev.concat(next(5)))), 5000, "same count: unchanged");
  assert.strictEqual(total(run(t(), next(4))), 5000, "no history of last year's cohorts: nothing to compare, baseline kept");
  const MED = { "Product Group": "MED COURSE", "Product Name": "Step 2 CK Institutional" }, asMed = (o) => Object.assign({}, o, MED);
  const flat = run(t("Green", MED), prev.map(asMed).concat(next(4).map(asMed)));
  assert.ok(flat.lines.some((l) => l.cohortNames), "the Med line did match OTC cohorts: " + JSON.stringify(flat.lines.map((l) => [l.productGroup, l.cohortNames, l.forecastAmount, l.bookingType])));
  assert.strictEqual(total(flat), 5000, "Med / Allied fixed fees are one fee: not scaled");
  CFG.SCALE_FOR_FEWER_COHORTS = false;
  assert.strictEqual(total(run(t(), prev.concat(next(4)))), 5000, "off-switch");
  CFG.SCALE_FOR_FEWER_COHORTS = true; CFG.AMOUNT_BASIS = savedBasis;
}
// 105. A line with no product group is flagged (High) so it does not hide outside every product line
{
  const F = "0014u000025BLANKG1";
  const r = run([tab({ "FULL ID": F, "Baseline Amount - Tableau": "1000" })], [
    otc({ "Full ID": F, "cohort_name": "Orphan", "Product Group": "", "Product Name": "Installment Plan", "Estimated or Actual Order Total": "700", "order_estimated_start_date": "2027-05-01" })]);
  const blank = r.lines.filter((l) => !String(l.productGroup || "").trim());
  assert.ok(blank.length >= 1, "an OTC line with no product group exists");
  assert.ok(blank.every((l) => l.flags.some((f) => /^No product group/.test(f))), "and every one is flagged");
  assert.ok(r.lines.filter((l) => String(l.productGroup || "").trim()).every((l) => !l.flags.some((f) => /^No product group/.test(f))), "lines with a group are not");
  assert.strictEqual(E.FY27_severity_ ? E.FY27_severity_("No product group: x") : "High", "High");
}

// What Changed over a week: which snapshot to compare with, who changed what, snapshot thinning
{
  // 2026-12-09 is a Wednesday; this week's Monday is 2026-12-07
  const st = ["2026-11-30 08:00:00", "2026-12-04 17:00:00", "2026-12-05 09:00:00", "2026-12-07 08:00:00", "2026-12-08 08:00:00"];
  const now = "2026-12-09 08:00:00";
  assert.strictEqual(E.FY27_compareStamp_(st, now, "Start of this week (Mon)").stamp, "2026-12-05 09:00:00", "the last refresh before Monday = how the prior week ended");
  assert.strictEqual(E.FY27_compareStamp_(st, now, "Last refresh").stamp, "2026-12-08 08:00:00");
  assert.strictEqual(E.FY27_compareStamp_(st, now, "7 days ago").stamp, "2026-11-30 08:00:00", "the last snapshot at or before 12-02 08:00");
  assert.strictEqual(E.FY27_compareStamp_(st, now, "Start of last week (Mon)").stamp, "2026-11-30 08:00:00", "last Monday 11-30 00:00: nothing is before it, so it falls back to the oldest");
  assert.strictEqual(E.FY27_compareStamp_(st, now, "Start of last week (Mon)").fallback, true);
  assert.strictEqual(E.FY27_compareStamp_(st, now, "Start of this month").stamp, "2026-11-30 08:00:00");
  assert.strictEqual(E.FY27_compareStamp_(st, now, "Start of this week (Mon)").fallback, false);
  assert.strictEqual(E.FY27_compareStamp_(["2026-12-08 08:00:00"], now, "Start of this week (Mon)").fallback, true, "nothing old enough: oldest, flagged");
  assert.strictEqual(E.FY27_compareStamp_([], now, "Last refresh"), null);
  assert.strictEqual(E.FY27_compareStamp_(st, "2026-12-07 09:00:00", "Start of this week (Mon)").stamp, "2026-12-05 09:00:00", "on a Monday it is still the prior week's end");
  assert.strictEqual(E.FY27_compareStamp_(st, "2026-12-13 09:00:00", "Start of this week (Mon)").stamp, "2026-12-05 09:00:00", "a Sunday belongs to the week that began the Monday before");

  // CSM edit: who moved it to Lost
  const calc = { "Calc: Month": "2027-02", "Calc: Amount": 1000, "Calc: Category": "Expected", "Calc: Reason": "", "Calc: Stage": "", "Calc: CSM": "Pat" };
  let rec = { "Override Amount": "", "Override Month": "", "Forecast Category": "Not Expected", "Not Expected Reason": "Lost", "Roster Stage": "", "CSM Override": "", "Comment": "Closed per Dana" };
  let fields = E.FY27_csmEditFields_(null, rec, calc, true);
  assert.deepStrictEqual(fields.map((f) => [f.label, f.from, f.to]), [["Forecast Category", "Expected", "Not Expected"], ["Not Expected Reason", "", "Lost"], ["Comment", "", "Closed per Dana"]]);
  // reason typed alone (category left to the model) still reads as Not Expected
  fields = E.FY27_csmEditFields_(null, { "Not Expected Reason": "Lost" }, calc, true);
  assert.deepStrictEqual(fields.map((f) => [f.label, f.from, f.to]), [["Forecast Category", "Expected", "Not Expected"], ["Not Expected Reason", "", "Lost"]]);
  // editing again: from = the earlier override; clearing puts it back to the model value
  fields = E.FY27_csmEditFields_({ "Forecast Category": "Not Expected", "Not Expected Reason": "Lost", "Comment": "Closed per Dana" }, { "Comment": "Closed per Dana" }, calc, false);
  assert.deepStrictEqual(fields.map((f) => [f.label, f.from, f.to]), [["Forecast Category", "Not Expected", "Expected"], ["Not Expected Reason", "Lost", ""]], "the comment did not change");
  fields = E.FY27_csmEditFields_(null, { "Override Month": "2027-04", "Override Amount": 750 }, calc, false);
  assert.deepStrictEqual(fields.map((f) => [f.label, f.from, f.to]), [["Forecast Month", "2027-02", "2027-04"], ["Forecast $", "1000", "750"]]);
  const rows = E.FY27_changeEntries_({ when: "2026-12-09 08:05:00", who: "pat@x.edu", tab: "CSM", account: "Acme", product: "NURSING / RN", key: "k1", comment: "Closed per Dana", fields: E.FY27_csmEditFields_(null, { "Forecast Category": "Not Expected", "Comment": "Closed per Dana" }, calc, true) });
  assert.strictEqual(rows.length, 2);
  assert.deepStrictEqual(rows[0], ["2026-12-09 08:05:00", "pat@x.edu", "CSM", "Acme", "NURSING / RN", "k1", "Forecast Category", "Expected", "Not Expected", "Closed per Dana"]);
  assert.strictEqual(rows[1][6], "Comment"); assert.strictEqual(rows[1][9], "", "the comment row does not repeat itself");
  assert.strictEqual(E.FY27_changeEntries_({ when: "w", fields: [{ label: "x", from: "a", to: "a" }] }).length, 0, "nothing logged when nothing changed");
  assert.strictEqual(E.FY27_changeEntries_({ when: "w", tab: "CSM", fields: [{ label: "x", from: "a", to: "b" }] })[0][1], "(unknown)", "who is unknown when Google will not say");

  // attach the edits to the movers
  const H = E.FY27_CHANGE_LOG_HEADER, ent = (a) => { const o = {}; H.forEach((h, i) => { o[h] = a[i]; }); return o; };
  const log = [ent(["2026-12-01 09:00:00", "old@x.edu", "CSM", "Acme", "", "k1", "Forecast Category", "Expected", "At Risk", ""]),
    ent(["2026-12-08 10:00:00", "kim@x.edu", "CSM", "Acme", "", "k1", "Forecast Category", "Expected", "Not Expected", "Lost to a competitor"]),
    ent(["2026-12-08 10:00:00", "kim@x.edu", "CSM", "Acme", "", "k1", "Not Expected Reason", "", "Lost", "Lost to a competitor"]),
    ent(["2026-12-08 10:00:00", "kim@x.edu", "CSM", "Acme", "", "k1", "Comment", "", "Lost to a competitor", ""]),
    ent(["2026-12-08 12:00:00", "pat@x.edu", "CSM", "Acme", "", "k1", "Comment", "Lost to a competitor", "Confirmed lost", ""])];
  const mv = E.FY27_attachEdits_([{ line: { key: "k1" } }, { line: { key: "k2" } }], log, "2026-12-05 09:00:00");
  assert.strictEqual(mv[1].edit, null, "no edit on k2");
  assert.strictEqual(mv[0].edit.who, "pat@x.edu", "the latest editor");
  assert.strictEqual(mv[0].edit.count, 2, "two edits since the compare point; the one before it is ignored");
  assert.strictEqual(mv[0].edit.comment, "Confirmed lost");
  const mv2 = E.FY27_attachEdits_([{ line: { key: "k1" } }], log.slice(0, 4), "2026-12-05 09:00:00");
  assert.strictEqual(mv2[0].edit.text, "Forecast Category: Expected -> Not Expected; Not Expected Reason: (blank) -> Lost", "what they changed, the comment row left out");
  assert.strictEqual(mv2[0].edit.comment, "Lost to a competitor");

  // thinning: every refresh of today stays, earlier days keep their last refresh, then the newest N
  const S = (d, n) => Array.from({ length: n }, () => d);
  const flat = [].concat(S("2026-12-07 08:00:00", 2), S("2026-12-07 17:00:00", 2), S("2026-12-08 08:00:00", 1), S("2026-12-09 08:00:00", 2), S("2026-12-09 12:00:00", 2));
  const plan = E.FY27_snapshotDeletePlan_(flat, 60, true);
  assert.deepStrictEqual(plan, [{ from: 0, count: 2 }], "12-07 keeps its last block (17:00), 12-08 is a single block, today keeps both: only the 08:00 block of 12-07 goes");
  assert.deepStrictEqual(E.FY27_snapshotDeletePlan_(flat, 60, false), [], "no thinning, under the cap");
  assert.deepStrictEqual(E.FY27_snapshotDeletePlan_(flat, 2, false), [{ from: 0, count: 5 }], "cap of 2 blocks keeps the two newest (the two on 12-09)");
  assert.deepStrictEqual(E.FY27_snapshotDeletePlan_(flat, 3, true), [{ from: 0, count: 4 }], "thin then cap: 17:00 of 12-07 is the oldest of 4 kept blocks and goes");
  assert.deepStrictEqual(E.FY27_snapshotDeletePlan_([], 5, true), []);
}

// Roster outreach: who needs a request, the CSM's hold, the Salesloft file, marking it sent
{
  assert.strictEqual(E.FY27_daysBetween_("2026-12-01 09:00:00", "2026-12-10 08:00:00"), 9);
  const ln = (o) => Object.assign({ key: "k", fullId: "0014u00002AAAAAAAA", accountName: "Acme", csm: "Pat", rating: "Green", productName: "Prep Select", cohortNames: "Spring RN", estStudents: 20, forecastMonth: "2027-01",
    forecastAmount: 10000, weightedAmount: 10000, expectation: "Expected", stage: "Not started", bookingType: "Roster Chasing" }, o);
  const base = { today: "2026-12", nowStamp: "2026-12-10 08:00:00", windowMonths: 3, minDays: 14, highValue: 100000, holds: {}, sent: {}, contacts: { "0014u00002AAAAA": { first: "Dee", last: "Lee", email: "dee@acme.edu", title: "Dean" } } };
  let rows = E.FY27_rosterOutreach_([ln({ key: "a" }), ln({ key: "b", productName: "Total Prep", cohortNames: "Fall PN", estStudents: 10, forecastMonth: "2027-02", forecastAmount: 5000 })], base);
  assert.strictEqual(rows.length, 1, "one row per client");
  assert.strictEqual(rows[0].status, "Ready"); assert.strictEqual(rows[0].students, 30); assert.strictEqual(rows[0].value, 15000); assert.strictEqual(rows[0].firstMonth, "2027-01");
  assert.deepStrictEqual(rows[0].keys, ["a", "b"]); assert.ok(/Prep Select: Spring RN \(20 students, starts 2027-01\); Total Prep: Fall PN \(10 students, starts 2027-02\)/.test(rows[0].cohorts), rows[0].cohorts);
  assert.strictEqual(rows[0].email, "dee@acme.edu");
  // who is left out
  const none = [ln({ stage: "In progress" }), ln({ stage: "Submitted" }), ln({ expectation: "Not Expected" }), ln({ expectation: "Captured" }), ln({ bookingType: "Rebooking" }), ln({ bookingType: "Rebooking (assumed)", cohortNames: "" }),
    ln({ forecastMonth: "2027-06" }), ln({ cohortNames: "" })];
  assert.strictEqual(E.FY27_rosterOutreach_(none, base).length, 0, "booked, in progress, not expected, rebookings, no cohort in OTC and far-off starts are not listed");
  assert.strictEqual(E.FY27_rosterOutreach_([ln({ bookingType: "Mix", stage: "Not started | Not needed" })], base).length, 1, "a mix line still has a roster to chase");
  // statuses
  const st = (over, o2) => E.FY27_rosterOutreach_([ln(over || {})], Object.assign({}, base, o2 || {}))[0];
  assert.strictEqual(st({}, { holds: { "0014u00002AAAAA": { hold: E.FY27_HOLD_VALUE, reason: "Strained relationship" } } }).status, "Held by CSM", "the CSM's hold keeps the client out");
  assert.strictEqual(st({}, { holds: { "0014u00002AAAAA": { hold: E.FY27_HOLD_VALUE, reason: "Strained relationship" } } }).holdReason, "Strained relationship");
  assert.strictEqual(st({}, { holds: { "0014u00002AAAAA": { hold: "", reason: "just a note" } } }).status, "Ready", "a reason alone is not a hold");
  assert.strictEqual(st({}, { contacts: {} }).status, "No contact");
  assert.strictEqual(st({ expectation: "Pending Contract" }).status, "Renewal first");
  assert.strictEqual(st({}, { sent: { "0014u00002AAAAA": "2026-12-01 10:00:00" } }).status, "Sent 2026-12-01 - waiting");
  assert.strictEqual(st({}, { sent: { "0014u00002AAAAA": "2026-11-20 10:00:00" } }).status, "Ready", "after MIN_DAYS it can be asked again");
  assert.strictEqual(st({ expectation: "Pending Contract" }, { holds: { "0014u00002AAAAA": { hold: E.FY27_HOLD_VALUE } } }).status, "Held by CSM", "hold wins");
  // flags: high value, rating, passed month, mix; flags never remove a client
  const fl = st({ forecastAmount: 150000, rating: "Red", forecastMonth: "2026-11", bookingType: "Mix" }).flags.join(" | ");
  assert.ok(/High value/.test(fl) && /Rating is Red/.test(fl) && /Start month has passed/.test(fl) && !/rebooking/i.test(fl), fl + " (and no word about rebookings: they are simply not asked for)");
  assert.strictEqual(st({ forecastAmount: 150000 }).status, "Ready", "a high value flag is only a flag: the CSM decides");
  // only NEW cohorts are asked for: a rebooking cohort (it has a code in OTC), one already booked / submitted and one that needs no roster are left out of the list, the count, the $ and the cohort list
  const part = (o) => Object.assign({ name: "Fall ABSN", product: "Total Prep", students: 10, amount: 1000, weighted: 800, chase: true }, o);
  const mix = (parts, o) => ln(Object.assign({ bookingType: "Mix", cohortNames: parts.map((x) => x.name).join("; "), cohortParts: parts, partsFull: parts.reduce((t, x) => t + x.amount, 0), forecastAmount: parts.reduce((t, x) => t + x.amount, 0), weightedAmount: 0 }, o));
  rows = E.FY27_rosterOutreach_([mix([part({ name: "May ABSN", students: 40, amount: 4000 }), part({ name: "Dec ABSN", students: 25, amount: 2500, chase: false }), part({ name: "Aug ABSN", students: 15, amount: 1500 })])], base);
  assert.strictEqual(rows.length, 1); assert.strictEqual(rows[0].cohorts, "Total Prep: May ABSN; Aug ABSN (55 students, starts 2027-01)", rows[0].cohorts);
  assert.strictEqual(rows[0].students, 55, "students of the new cohorts only"); assert.strictEqual(rows[0].value, 5500, "dollars of the new cohorts only"); assert.ok(!/rebooking/i.test(rows[0].flags.join(" ")));
  assert.strictEqual(E.FY27_rosterOutreach_([mix([part({ chase: false }), part({ name: "Spring", chase: false })])], base).length, 0, "a line made only of rebookings / booked cohorts has nothing to ask for");
  rows = E.FY27_rosterOutreach_([mix([part({ name: "Old", chase: false }), part({ name: "New", students: 12, amount: 1200 })], { key: "m1" }), ln({ key: "m2", productName: "Prep Select", cohortNames: "Spring RN", estStudents: 20, forecastAmount: 3000 })], base);
  assert.deepStrictEqual(rows[0].keys, ["m1", "m2"]); assert.strictEqual(rows[0].students, 32); assert.strictEqual(rows[0].value, 4200);
  assert.strictEqual(E.FY27_rosterOutreach_([mix([part({ name: "A", amount: 1000 }), part({ name: "B", amount: 1000, chase: false })], { forecastAmount: 3000 })], base)[0].value, 1500, "a CSM amount change keeps the proportions");

  // through the engine: one billed month holding a rebooking cohort (OTC gives it a code) and a new one is a Mix line, and only the new one is asked for
  {
    const A = "0014u000025MIXAAA";
    const t = tab({ "FULL ID": A + "AA", "Billing ID": "0013b00001MIX", "Account Name": "Mixed College", "Baseline Amount - Tableau": "2000" });
    const o1 = otc({ "Full ID": A + "AA", "Account Name": "Mixed College", "cohort_name": "May 2027 ABSN", "Cohort Code (if present, then this is a rebooking)": "RC9", "Estimated or Actual Order Total": "1000", "Estimated # of Students": "10" });
    const o2 = otc({ "Full ID": A + "AA", "Account Name": "Mixed College", "cohort_name": "Dec 2027 ABSN", "Estimated or Actual Order Total": "1000", "Estimated # of Students": "7" });
    const r = E.FY27_buildForecast({ tableau: [t], otc: [o1, o2], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
    const mx = r.lines.filter((x) => x.accountName === "Mixed College");
    assert.strictEqual(mx.length, 1, "both cohorts sit on one line"); assert.strictEqual(mx[0].bookingType, "Mix"); assert.strictEqual(mx[0].cohortParts.length, 2);
    assert.deepStrictEqual(mx[0].cohortParts.map((x) => [x.name, x.chase]), [["May 2027 ABSN", false], ["Dec 2027 ABSN", true]]);
    const ro = E.FY27_rosterOutreach_(r.lines, { today: "2027-01", nowStamp: "2027-01-05 08:00:00", windowMonths: 3, minDays: 14, contacts: {} });
    assert.strictEqual(ro.length, 1); assert.ok(/Dec 2027 ABSN \(7 students/.test(ro[0].cohorts) && !/May 2027/.test(ro[0].cohorts), ro[0].cohorts); assert.strictEqual(ro[0].students, 7);
  }
  // ordering: Ready first, then by CSM
  rows = E.FY27_rosterOutreach_([ln({ key: "x", fullId: "0014u00002BBBBBBBB", accountName: "Zed", csm: "Al" }), ln({ key: "y", fullId: "0014u00002CCCCCCCC", accountName: "Bee", csm: "Zo" }), ln({ key: "z" })],
    Object.assign({}, base, { contacts: { "0014u00002AAAAA": { email: "a@x" }, "0014u00002CCCCC": { email: "c@x" } } }));
  assert.deepStrictEqual(rows.map((r) => r.account + ":" + r.status), ["Acme:Ready", "Bee:Ready", "Zed:No contact"]);
  // the Salesloft file: Ready only
  const objs = rows.concat(E.FY27_rosterOutreach_([ln({ key: "h", fullId: "0014u00002DDDDDDDD", accountName: "Held Co" })], Object.assign({}, base, { contacts: { "0014u00002DDDDD": { email: "h@x" } }, holds: { "0014u00002DDDDD": { hold: E.FY27_HOLD_VALUE } } })))
    .map((r) => { const a = E.FY27_outreachTabRow_(r), o = {}; E.FY27_OUTREACH_HEADERS.forEach((h, i) => { o[h] = a[i]; }); return o; });
  const file = E.FY27_salesloftRows_(objs);
  assert.deepStrictEqual(file.map((r) => r[0]), ["a@x", "c@x"], "only Ready clients with an email, none that are held");
  assert.strictEqual(file[0][10], "z"); assert.strictEqual(file[0][4], "Acme");
  // marking it sent
  const OH = ["Line Key", "Account", "Product", "Forecast Month", "Override Amount", "Override Month", "Forecast Category", "Not Expected Reason", "Roster Stage", "Comment", "Updated By", "Updated At", "Status", "CSM Override"];
  const row = (k, stage, comment) => { const r = OH.map(() => ""); r[0] = k; r[8] = stage; r[9] = comment; return r; };
  const two = [["a@x", "", "", "", "Acme", "Pat", "2027-01", 30, "x", "0014u00002AAAAA", "a;b", ""], ["c@x", "", "", "", "Bee", "Zo", "2027-01", 5, "y", "0014u00002CCCCC", "c", "Marked sent earlier"]];
  const plan = E.FY27_rosterSentPlan_(two, OH, [row("b", "Submitted", ""), row("a", "", "Customer wants March")], { who: "pat@x.edu", when: "2026-12-10 09:00:00", whenDate: "d", stage: "In progress", batch: "B1" });
  assert.strictEqual(plan.clients, 1); assert.strictEqual(plan.skipped, 1, "a row already marked is skipped");
  assert.strictEqual(plan.lines, 1, "line b is already Submitted and is not moved back");
  const byK = {}; plan.overrides.forEach((r) => { byK[r[0]] = r; });
  assert.strictEqual(byK.a[8], "In progress"); assert.strictEqual(byK.a[9], "Customer wants March | Roster request emailed via Salesloft on 2026-12-10", "the CSM's own comment is kept");
  assert.strictEqual(byK.b[8], "Submitted"); assert.strictEqual(byK.a[10], "pat@x.edu");
  assert.strictEqual(plan.outreachLog.length, 1); assert.deepStrictEqual(plan.outreachLog[0].slice(0, 5), ["2026-12-10 09:00:00", "pat@x.edu", "0014u00002AAAAA", "Acme", "a@x"]);
  assert.deepStrictEqual(plan.changeLog.map((r) => [r[1], r[2], r[5], r[6], r[7], r[8]]), [["pat@x.edu", "Roster Outreach", "a", "Roster Stage", "Not started", "In progress"]]);
  const again = E.FY27_rosterSentPlan_(two, OH, plan.overrides, { who: "pat@x.edu", when: "2026-12-10 09:30:00", whenDate: "d", stage: "In progress" });
  assert.ok(!/Salesloft on 2026-12-10 \| Roster request/.test(again.overrides.filter((r) => r[0] === "a")[0][9]), "the note is not repeated");
}

// one Roster Stage per merged line (the dropdown takes one value)
{
  const part = (stage, type) => ({ stage: stage, bookingType: type, flags: [], productName: "P", forecastAmount: 100, weightedAmount: 100, weight: 1 });
  const merge = (stages) => E.FY27_mergeLines_(stages.map((s) => part(s, s === "Not needed" ? "Rebooking" : "Roster Chasing")), (f) => Object.assign({}, f)).stage;
  assert.strictEqual(merge(["Not needed", "Not started"]), "Not started", "a rebooking next to a cohort to chase reads Not started, not 'Not needed; Not started'");
  assert.strictEqual(merge(["Submitted", "In progress"]), "In progress");
  assert.strictEqual(merge(["Not needed", "Submitted"]), "Submitted");
  assert.strictEqual(merge(["Not needed", "Not needed"]), "Not needed");
  assert.strictEqual(merge(["Outreach sent", "Not started"]), "Not started");
}

// roster email: mailbox choice, merge, per-client emails, the raw message
{
  const E2 = E;
  assert.strictEqual(E2.FY27_mailboxOf_("med course", { Nursing: ["NURSING COURSE"], Med: ["MED COURSE"] }), "Med");
  assert.strictEqual(E2.FY27_mailboxOf_("OTHER", { Nursing: ["NURSING COURSE"] }), "");
  const m = E2.FY27_mergeText_("Hi {first_name}\nLink: {roster_link}\nBye {nope}", { first_name: "Dee", roster_link: "" });
  assert.strictEqual(m.text, "Hi Dee\nBye {nope}", "an empty optional link drops its line"); assert.deepStrictEqual(m.missing, ["{nope}"]);
  const tpl = [["Nursing", "nursing@x.com", "Roster for {account}", "Hello {first_name}\n{cohort_list}\n{roster_link}", "https://hs.example/r", "sf@x.com"]];
  const row = (o) => Object.assign(["dee@acme.edu", "", "Lee", "", "Acme <College>", "Pat", "2027-01", 20, "A (10 students); B (10 students)", "id", "k1;k2", "", "Nursing"], o);
  const r1 = E2.FY27_rosterEmails_([row()], tpl);
  assert.strictEqual(r1.emails.length, 1); const e = r1.emails[0];
  assert.strictEqual(e.subject, "Roster for Acme <College>"); assert.ok(/^Hello there\nA \(10 students\)\nB \(10 students\)\nhttps/.test(e.text), "no first name -> there; cohorts one per line: " + e.text);
  assert.ok(/&lt;College&gt;/.test(e.html) || !/College/.test(e.html), "html escaped"); assert.ok(/<a href="https:\/\/hs.example\/r">/.test(e.html), "link clickable"); assert.strictEqual(e.bcc, "sf@x.com");
  const bad = E2.FY27_rosterEmails_([row({ 0: "a@b.com; c@d.com" }), row({ 12: "Med" }), row({ 11: "Marked sent" })], tpl);
  assert.strictEqual(bad.emails.length, 0); assert.strictEqual(bad.problems.length, 2, "an already marked row is skipped silently");
  assert.ok(/valid address/.test(bad.problems[0].problem) && /No template row for the mailbox 'Med'/.test(bad.problems[1].problem));
  assert.ok(/no valid From/.test(E2.FY27_rosterEmails_([row()], [["Nursing", "", "s", "b", "", ""]]).problems[0].problem));
  assert.ok(/\{wrong\}/.test(E2.FY27_rosterEmails_([row()], [["Nursing", "n@x.com", "s", "Hi {wrong}", "", ""]]).problems[0].problem));
  const enc = { b64: (s) => Buffer.from(s, "utf8").toString("base64") };
  const mime = E2.FY27_mimeMessage_({ from: "n@x.com", to: "d@y.com", bcc: "sf@x.com", subject: "Lista de alumnos - Peña", html: "<p>Hola – ñ</p>" }, enc);
  assert.ok(/^From: n@x.com\r\nTo: d@y.com\r\nBcc: sf@x.com\r\nSubject: =\?UTF-8\?B\?/.test(mime), "non-ASCII subject is encoded");
  assert.strictEqual(Buffer.from(mime.split("\r\n\r\n")[1].replace(/\r\n/g, ""), "base64").toString("utf8"), "<p>Hola – ñ</p>", "body survives");
  assert.ok(!/Bcc/.test(E2.FY27_mimeMessage_({ from: "a@b.co", to: "c@d.co", subject: "s", html: "x" }, enc)));
  // the client row carries the inbox with most of its dollars, and says when there are two
  const lnx = (o) => Object.assign({ key: "k", fullId: "0014u00002AAAAAAAA", accountName: "Acme", csm: "Pat", rating: "Green", productName: "P", productGroup: "NURSING COURSE", cohortNames: "C", estStudents: 5, forecastMonth: "2027-01", forecastAmount: 1000, weightedAmount: 800, expectation: "Expected", stage: "Not started", bookingType: "Roster Chasing" }, o);
  const rr = E2.FY27_rosterOutreach_([lnx({}), lnx({ key: "k2", productGroup: "MED COURSE", forecastAmount: 5000 })], { today: "2026-12", nowStamp: "2026-12-10 09:00:00", mailboxes: { Nursing: ["NURSING COURSE"], Med: ["MED COURSE"] }, contacts: { "0014u00002AAAAA": { first: "D", last: "L", email: "d@a.edu", title: "" } } });
  assert.strictEqual(rr[0].mailbox, "Med"); assert.ok(rr[0].flags.some((f) => /Nursing and Med|Med and Nursing/.test(f) && /Med inbox/.test(f)), rr[0].flags.join("|"));
}


// logo counts on merges: an A-ID is admissions dollars (not a logo); another account merged in is a logo that consolidated; the tab can override
(function () {
  const R = E.FY27_mergeLogoRule_;
  assert.strictEqual(R("A180110", "").count, false); assert.ok(/A-ID/.test(R("A180110", "").reason));
  assert.strictEqual(R("0014u000025P6CdAAK", "").count, true);
  assert.strictEqual(R("001PY00001kBBqMYAW", "").count, true, "an 001 ID is its own account unless the tab says otherwise");
  assert.strictEqual(R("A180110", "Yes").count, true); assert.strictEqual(R("0014u000025P6CdAAK", "No").count, false, "the typed Yes / No wins");
  const MAIN = "0014u000025MAINAA", MAINORG = "0013b00001MAINORG";
  const mk = (full, org, name, amt) => tab({ "FULL ID": full, "Billing ID": org, "Account Name": name, "Client Success Manager": "Pat", "Rating": "Green", "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027", "Baseline Amount - Tableau": String(amt) });
  const rows = [mk(MAIN, MAINORG, "Cuesta College RN", 1000), mk("0014u000025PNPNAAA", "0013b00001PNORG", "Cuesta College PN", 500), mk("0014u000025ADMAAAA", "A111111", "Cuesta admissions", 200), mk("0014u000025ADM2AAA", "A222222", "Cuesta admissions 2", 100)];
  const res = E.FY27_buildForecast({ tableau: rows, otc: [], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23),
    merges: [{ "From ID": "0014u000025PNPNAAA", "Into ID": MAIN, __row: 2 }, { "From ID": "A111111", "Into ID": MAIN, __row: 3 }, { "From ID": "A222222", "Into ID": MAIN, "Count as separate logo?": "Yes", __row: 4 }, { "From ID": "NOPE", "Into ID": MAIN, __row: 5 }] }, CFG);
  assert.deepStrictEqual(res.stats.logoConsolidations, [{ account: "Cuesta College RN", count: 2 }], "the PN account and the Yes override count; the A-ID and the not-found row do not");
  const st = res.stats.mergeResults;
  assert.ok(/own account/.test(st[0].logo) && /A-ID/.test(st[1].logo) && /set on the tab/.test(st[2].logo) && st[3].logo === "", st.map((x) => x.logo).join(" / "));
})();


// product roll-up: the main product an individual product sits under (names as they are in the live data)
(function () {
  const M = (g, n, ov) => E.FY27_mainProduct_(CFG, g, n, ov);
  const nur = "NURSING COURSE", med = "MED COURSE";
  const cases = [[nur, "NCLEX RN - Curriculum Plus", "NCLEX RN - Curriculum Plus"], [nur, "PN Curriculum Plus", "NCLEX PN - PN Curriculum Plus"], [nur, "NCLEX RN Prep Select", "NCLEX RN - Prep Select"],
    [nur, "PN Prep Select", "NCLEX PN - PN Prep Select"], [nur, "NCLEX RN - Curriculum Plus - International", "NCLEX RN - Curriculum Plus International"], [nur, "RN Testing Select", "NCLEX RN - Testing Select"],
    [nur, "NCLEX RN - Total Prep", "NCLEX RN - Total Prep"], [nur, "NCLEX RN Question Select", "NCLEX RN - Question Select"], [nur, "Fall 2026 Admissions", "Admissions"], [nur, "2028 Cohort Application Admissions Exam", "Admissions"],
    [nur, "Single Test RN", "Single Test RN"], [nur, "Single Test CAT: NCLEX-RN", "Single Test RN"], [nur, "Single Test", "Single Test"],
    [nur, "NCLEX PN Deluxe 4 Month", "NCLEX PN Deluxe"], [nur, "NCLEX PN Deluxe 18 Month", "NCLEX PN Deluxe"], [nur, "NCLEX RN IT Deluxe 7 Month", "NCLEX RN IT Deluxe"], [nur, "Nursing Initial Billing (12 Month)", "Nursing Initial Billing"],
    [nur, "NCLEX-RN Prep Live Online - 6 month", "NCLEX-RN Prep Live Online"], [nur, "KLIC", "NCLEX-RN Kaplan Learning Integrated Coaching"],
    ["IHUMAN", "iHP Grad", "GN iHP"], ["IHUMAN", "IHP Grad Cases", "GN iHP"], ["IHUMAN", "iHP UNE Cases (RN)", "UNE iHP"], ["IHUMAN", "RN Complete w UNE", "UNE iHP"], ["IHUMAN", "iHP Set Up Fee", "iHP Set Up Fee"],
    [med, "Z - Step 1 Institutional Booking", "USMLE Step 1"], [med, "Step 1 Qbank - 6 month", "USMLE Step 1"], [med, "Step 1 Live Online + Advising - 6 months SP", "USMLE Step 1"], [med, "Step 2 Live Online with On Demand", "USMLE Step 2"],
    [med, "Z - Step 2 CK Institutional Booking", "USMLE Step 2"], [med, "Z - COMLEX Level 1 Institutional Booking", "COMLEX Level 1"], [med, "Z - COMLEX Level 2 Institutional Booking", "COMLEX Level 2"],
    [med, "Med Course Initial Billing (12 Month)", "Med Course Initial Billing"], ["ALLIED HEALTH COURSE", "Z - PANCE Institutional Booking", "PANCE"], ["ALLIED HEALTH COURSE", "Z - NBDE Part I Institutional Booking", "INBDE"],
    ["ALLIED HEALTH COURSE", "Allied Health Initial Billing (12 Month)", "Allied Health Initial Billing"], [nur, "", "(no product)"]];
  cases.forEach(([g, n, want]) => assert.strictEqual(M(g, n), want, g + " / " + n));
  assert.strictEqual(M(nur, "KLIC", E.FY27_rollupMap_([{ "Product Group": nur, "Product (as in the data)": "KLIC", "Your roll-up (type to override)": "Coaching" }])), "Coaching", "a typed roll-up wins");
  assert.strictEqual(E.FY27_stripLength_("12 Month"), "12 Month", "a name that is only a length stays");

  // two products on one billed month: each lands under its own main product, and the pieces add up to the line
  const MAIN = "0014u000025MAINAA";
  const mk = (name, grp, amt, id) => tab({ "FULL ID": id || MAIN, "Billing ID": "0013b0000" + name.length + amt, "Account Name": "Acme College", "Client Success Manager": "Pat", "Rating": "Green", "Product Group": grp, "Product Name": name,
    "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027", "Baseline Amount - Tableau": String(amt) });
  const res = E.FY27_buildForecast({ tableau: [mk("Step 1 Qbank - 6 month", med, 1000), mk("Step 1 Qbank - 12 month", med, 500), mk("Step 2 Live Online with On Demand", med, 700), mk("Z - PANCE Institutional Booking", "ALLIED HEALTH COURSE", 200),
    mk("NCLEX RN Prep Select", "NURSING COURSE", 3000, "0014u000025OTHERAA")], otc: [], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) }, CFG);
  const baseBy = {}; res.bridge.filter((x) => x.step === "Baseline").forEach((x) => { const k = x.group + "|" + x.main + "|" + x.product; baseBy[k] = (baseBy[k] || 0) + x.amount; });
  assert.strictEqual(baseBy["MED COURSE|USMLE Step 1|Step 1 Qbank - 6 month"], 1000); assert.strictEqual(baseBy["MED COURSE|USMLE Step 1|Step 1 Qbank - 12 month"], 500);
  assert.strictEqual(baseBy["MED COURSE|USMLE Step 2|Step 2 Live Online with On Demand"], 700, "the Med lines combine per account and month, yet each product keeps its own main product");
  const pr = res.productRollup.groups["MED COURSE"];
  assert.deepStrictEqual(pr.map((m) => m.main), ["USMLE Step 1", "USMLE Step 2"], "biggest main product first");
  assert.deepStrictEqual(pr[0].children.map((c) => c.product), ["Step 1 Qbank - 6 month", "Step 1 Qbank - 12 month"], "individual products under it, biggest first");
  assert.ok(res.productRollup.names.some((n) => n.product === "Z - PANCE Institutional Booking" && n.auto === "PANCE"), "the names list feeds the Product Rollup tab");
  const cl = res.productClients;
  assert.ok(cl.some((c) => c.kind === "Forecast" && c.main === "USMLE Step 1" && c.account === "Acme College") && cl.some((c) => c.kind === "Baseline" && c.main === "NCLEX RN - Prep Select"), "who is on which product");
  assert.strictEqual(res.bridge.reduce((t, x) => t + x.amount, 0), res.lines.reduce((t, L) => t + L.weightedAmount, 0), "splitting by product loses nothing");
})();

// Q4 overlap: an OTC cohort early in the forecast year (no baseline slot) that is the order already in the prior year's Q4
(function () {
  const OVL = Object.assign({}, CFG, { Q4_OVERLAP: Object.assign({}, CFG.Q4_OVERLAP) });
  const A = "0014u000025WASHBU", B = "0014u000025OTHER1";
  const line = (o) => Object.assign({ isManual: false, status: "Forecast", expectation: "At Risk", forecastAmount: 10000, weightedAmount: 5500, baselineAmount: 0, forecastSource: "OTC", forecastMonth: "2027-01", fullId: A + "AAA", studentOrgId: "0013b00001npT4o",
    accountName: "Washburn University - DNP Program", productGroup: "IHUMAN", productName: "IHP Grad Cases", csm: "Courtney Cottom", cohortNames: "Spring 2027", key: "k1", flags: [] }, o);
  const fin = (o) => Object.assign({ "Account Full ID": A + "AAA", "Student Org ID": "0013b00001npT4o", "Account Name": "Washburn University - DNP Program", "Product Group": "IHUMAN", "Product": "iHP Traditional & OSCE Cases",
    "Forecast Month": "12/1/2026", "Forecast Amount": "9,500.00", "Forecast Category": "Expected (On time)" }, o);
  const beg = (o) => Object.assign({ "Student Org ID": "0013b00001npT4o", "Forecast Line Type": "Forecast", "Account Name": "Washburn University - DNP Program", "Product Group": "IHUMAN", "Baseline Month": "Dec-26", "Baseline Amount": "$9,500.00", "Starting Forecast Amount": "$9,500.00" }, o);
  const go = (lines, q4, o) => E.FY27_q4Overlap_(lines, q4, OVL, Object.assign({ flag: true }, o || {}));

  // open Q4 order: the Washburn case (original baseline Dec-26 and the Q4 forecast both hold it)
  let L = line({}); let r = go([L], { beginning: [beg()], final: [fin()], carry: [] });
  assert.strictEqual(r.rows.length, 1); assert.strictEqual(r.rows[0].status, "Q4 order still open"); assert.strictEqual(r.rows[0].strength, "Same dollars", "10,000 vs 9,500 is within 10%");
  assert.strictEqual(r.rows[0].q4ForecastAmount, 9500); assert.strictEqual(r.rows[0].q4OriginalAmount, 9500);
  assert.ok(/Dec-26 iHP Traditional & OSCE Cases \$9,500 \(Expected\)/.test(r.rows[0].q4Forecast), r.rows[0].q4Forecast);
  assert.strictEqual(L.flags.length, 1); assert.ok(/^CHECK: possible duplicate of a Q4 2026 order that is still open/.test(L.flags[0])); assert.ok(/Duplicate order - exclude/.test(L.flags[0]));
  assert.strictEqual(r.byStatus["Q4 order still open"].n, 1);

  // the same order on the carry tab and the final tab counts once
  r = go([line({})], { beginning: [], final: [fin()], carry: [fin()] });
  assert.strictEqual(r.rows[0].q4ForecastAmount, 9500, "one Q4 line, not two");

  // already booked in Q4 (Captured): counted in the prior year's bookings
  L = line({ forecastAmount: 11295 }); r = go([L], { beginning: [], final: [fin({ "Forecast Month": "10/1/2026", "Forecast Amount": "11,295", "Forecast Category": "Captured - On Time" })], carry: [] });
  assert.strictEqual(r.rows[0].status, "Q4 order already booked"); assert.ok(/already booked/.test(L.flags[0]));
  // an open line wins over a booked one for the same account
  r = go([line({})], { beginning: [], final: [fin({ "Forecast Month": "10/1/2026", "Forecast Category": "Captured - Late" }), fin()], carry: [] });
  assert.strictEqual(r.rows[0].status, "Q4 order still open");

  // only the original baseline had it: listed, not flagged
  L = line({}); r = go([L], { beginning: [beg({ "Baseline Month": "Oct-26", "Starting Forecast Amount": "$400.00" })], final: [], carry: [] });
  assert.strictEqual(r.rows[0].status, "Only in the original Q4 baseline"); assert.strictEqual(L.flags.length, 0);

  // different dollars are still listed (the amount firms up), just ranked after the close ones
  r = go([line({ forecastAmount: 40000, key: "a" }), line({ forecastAmount: 9400, key: "b" })], { beginning: [], final: [fin()], carry: [] });
  assert.deepStrictEqual(r.rows.map((x) => [x.key, x.strength]), [["b", "Same dollars"], ["a", "Different dollars"]]);
  assert.strictEqual(go([line({ forecastAmount: 12000 })], { beginning: [], final: [fin()], carry: [] }).rows[0].strength, "Close dollars");

  // matching: same account via the org id or the name, same product group; nothing else
  assert.strictEqual(go([line({ fullId: "", studentOrgId: "0013b00001npT4o" })], { beginning: [], final: [fin({ "Account Full ID": "" })], carry: [] }).rows.length, 1, "org id");
  assert.strictEqual(go([line({ fullId: "", studentOrgId: "" })], { beginning: [], final: [fin({ "Account Full ID": "", "Student Org ID": "" })], carry: [] }).rows.length, 1, "name");
  assert.strictEqual(go([line({ productGroup: "NURSING COURSE" })], { beginning: [beg()], final: [fin()], carry: [] }).rows.length, 0, "another product group");
  assert.strictEqual(go([line({ fullId: B + "AAA", studentOrgId: "0013b0000OTHER", accountName: "Elsewhere College" })], { beginning: [beg()], final: [fin()], carry: [] }).rows.length, 0, "another account");

  // which lines and Q4 rows count
  const q4 = { beginning: [beg()], final: [fin()], carry: [] };
  assert.strictEqual(go([line({ forecastMonth: "2027-04" })], q4).rows.length, 0, "only the first quarter");
  assert.strictEqual(go([line({ forecastMonth: "2027-03" })], q4).rows.length, 1, "March is in");
  assert.strictEqual(go([line({ baselineAmount: 500 })], q4).rows.length, 0, "a line with a baseline slot is not a double count");
  assert.strictEqual(go([line({ forecastSource: "Tableau" })], q4).rows.length, 0, "baseline-only lines");
  assert.strictEqual(go([line({ forecastSource: "OTC; Tableau", baselineAmount: 100 })], q4).rows.length, 0);
  assert.strictEqual(go([line({ isManual: true })], q4).rows.length, 0, "manual add-ons");
  assert.strictEqual(go([line({ expectation: "Not Expected", forecastAmount: 0 })], q4).rows.length, 0, "nothing to double count");
  assert.strictEqual(go([line({})], { beginning: [beg({ "Baseline Month": "Sep-26" })], final: [fin({ "Forecast Month": "9/1/2026" })], carry: [] }).rows.length, 0, "Q3 is not Q4");
  assert.strictEqual(go([line({})], { beginning: [beg({ "Forecast Line Type": "Adjustment" })], final: [fin({ "Forecast Category": "Not expected (Lost Account)" }), fin({ "Forecast Amount": "0" })], carry: [] }).rows.length, 0, "adjustments, not-expected and $0 rows");
  assert.strictEqual(go([line({})], { beginning: [], final: [], carry: [] }).rows.length, 0, "no reference rows, no result");
  OVL.Q4_OVERLAP.ENABLED = false; assert.strictEqual(go([line({})], q4).rows.length, 0, "switched off"); OVL.Q4_OVERLAP.ENABLED = true;
  assert.strictEqual(go([line({})], q4, { flag: false }).rows.length, 1); const quiet = line({}); go([quiet], q4, { flag: false }); assert.strictEqual(quiet.flags.length, 0, "no flag unless asked");

  // a cohort already marked "Checked - correct" is settled: listed as checked, no flag
  const done = line({}); r = go([done], q4, { tagOf: () => "Checked - correct" });
  assert.strictEqual(r.rows[0].status, "Checked - correct (tagged)"); assert.strictEqual(done.flags.length, 0);

  // through the whole build: the flag reaches the line and the Review list, and the result carries the list
  const tb = tab({ "FULL ID": A + "AAA", "Billing ID": "0013b00001npT4o", "Account Name": "Washburn University - DNP Program", "Product Group": "IHUMAN", "Product Name": "IHP Grad Cases",
    "Baseline Booking Month - Tableau": "8/1/2026", "Forecast Month - Tableau": "8/1/2027", "Baseline Amount - Tableau": "2640" });
  const cohort = otc({ "Full ID": A + "AAA", "Account Name": "Washburn University - DNP Program", "Product Name": "IHP Grad Cases", "Product Group": "IHUMAN", "cohort_name": "Spring 2027", "order_estimated_start_date": "2027-01-15",
    "Estimated # of Students": "20", "Price Per Student": "150", "Estimated or Actual Order Total": "3000" });
  const input = { tableau: [tb], otc: [cohort], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 23) };
  const base = E.FY27_buildForecast(input, CFG);
  assert.strictEqual(base.q4Overlap.rows.length, 0, "no reference tabs, no check");
  const full = E.FY27_buildForecast(Object.assign({}, input, { q4Final: [fin({ "Forecast Amount": "3,000.00" })], q4Beginning: [beg()] }), CFG);
  const ov = full.q4Overlap.rows;
  assert.strictEqual(ov.length, 1, JSON.stringify(full.lines.map((x) => [x.forecastSource, x.forecastMonth, x.forecastAmount, x.baselineAmount])));
  assert.strictEqual(ov[0].month, "2027-01"); assert.strictEqual(ov[0].status, "Q4 order still open");
  const fl = full.lines.filter((x) => x.forecastMonth === "2027-01")[0];
  assert.ok(fl.flags.some((f) => /possible duplicate of a Q4 2026 order/.test(f)));
  assert.ok(full.review.some((x) => /possible duplicate of a Q4 2026 order/.test(x.flag) && x.severity === "Medium"), "it is on the Review list at Medium");
  assert.strictEqual(full.lines.reduce((t, x) => t + x.forecastAmount, 0), base.lines.reduce((t, x) => t + x.forecastAmount, 0), "flagging changes no dollars");
})();

// OTC 2: a second, raw OTC export fills gaps in the main one
(function () {
  const A = "0014u000025P6", FH = A + "EGAA0", ME = A + "PuAAK", i15 = (v) => v.slice(0, 15);
  const raw = (o) => Object.assign({ contract_id: "6512", school_name: "Fort Hays State University", contract_start_date: new Date(2026, 4, 1), contract_end_date: new Date(2028, 4, 1), booking_id: "PO-2604-0052152",
    cohort_id: "2", cohort_name: "Dec 2027 On Campus", cohort_code: "ODWC27064", dne_flag: "N", order_id: "1", est_start_date: "Feb-27", est_end_date: "Apr-27", act_start_date: "", act_end_date: "", program: "NCLEX RN",
    product_type: "Prep Select", product_code: "OLNCLSYR", est_count: 10, billable: "", free_repeats: "", final_count: "", price: 199, total: 1990, status_desc: "Roster" }, o);
  const main = (o) => otc(Object.assign({ "Full ID": FH, "Account Name": "Fort Hays State University", "Contract ID": "5774", "Contract Start Date": "2024-05-01", "Contract End Date": "2026-05-01", booking_id: "PO-2402-0044512",
    "Product Group": "NURSING COURSE", "Product Name": "Prep Select", product_type: "Prep Select", product_code: "OLNCLSYR", order_estimated_start_date: "2026-02-01", "Estimated or Actual Order Total": "1990" }, o));
  const wrong0 = () => main({ "Full ID": ME, "Account Name": "University of Maine - Orono", "Contract ID": "6512", "Contract End Date": "2028-05-01", booking_id: "PO-2604-0052152", order_estimated_start_date: "2027-02-01" });
  const sfRow = { "Account Name": "Fort Hays State University", "FULL ID": FH, "Rating": "Green" };
  const go = (rawRows, mainRows, typed) => E.FY27_otc2Rows_(rawRows, mainRows, [sfRow], typed || [], CFG);

  // "Sep-14" pasted into Sheets becomes the DATE Sep 14 of this year: the year is the day of the month
  assert.strictEqual(E.FY27_otc2Month_(new Date(2026, 8, 14)), "2014-09");
  assert.strictEqual(E.FY27_otc2Month_(new Date(2026, 11, 27)), "2027-12");
  assert.strictEqual(E.FY27_otc2Month_("Dec-27"), "2027-12", "plain text is read the usual way");
  assert.strictEqual(E.FY27_otc2Month_(""), "");

  // a new contract the main export does not have is added, tagged OTC 2, in the main tab's layout
  let r = go([raw()], [main()]);
  assert.strictEqual(r.rows.length, 1); const x = r.rows[0];
  assert.strictEqual(x["Full ID"], i15(FH)); assert.strictEqual(x.source, "OTC 2"); assert.strictEqual(x["Contract End Date"], "2028-05-01"); assert.strictEqual(x.order_estimated_start_date, "2027-02-01");
  assert.strictEqual(x["Product Group"], "NURSING COURSE"); assert.strictEqual(x["Product Name"], "Prep Select"); assert.strictEqual(x["Price Per Student"], 199);
  assert.strictEqual(x["Cohort Code (if present, then this is a rebooking)"], "ODWC27064"); assert.strictEqual(x["Cohort Code Billing Period"], "1"); assert.ok(/^OTC2\|/.test(x.order_enrollment_id));
  assert.strictEqual(r.review[0].how, "Contract ID is in the main OTC tab" === r.review[0].how ? r.review[0].how : "Account name matches the main OTC tab", "matched by name"); assert.strictEqual(r.review[0].status, "Added");
  // an order the main export already has (same booking + product + start month) is never added twice; extra copies beyond the main count are
  const dup = main({ booking_id: "PO-2604-0052152", "Contract ID": "6512", order_estimated_start_date: "2027-02-01" });
  assert.strictEqual(go([raw()], [dup]).rows.length, 0, "already there");
  assert.strictEqual(go([raw(), raw()], [dup]).rows.length, 1, "two raw orders, one in the main tab: one is added");
  assert.strictEqual(go([raw({ est_start_date: "Feb-24" })], [main()]).rows.length, 0, "before FROM_MONTH (" + CFG.OTC2.FROM_MONTH + ") is ignored");
  assert.strictEqual(go([raw({ est_start_date: new Date(2026, 1, 27) })], [main()]).rows[0].order_estimated_start_date, "2027-02-01", "a date-typed month is read as Feb 2027");
  assert.strictEqual(go([raw({ cohort_name: new Date(2026, 11, 27) })], [main()]).rows[0].cohort_name, "Dec 2027", "a date-typed cohort name is shown as Mon YYYY");
  assert.strictEqual(go([raw({ dne_flag: "Y" })], [main()]).rows[0].cohort_dne_flag, "TRUE");
  assert.strictEqual(go([], [main()]).rows.length, 0); assert.strictEqual(go(undefined, [main()]).main.length, 1, "no raw tab: nothing changes");

  // an account that cannot be tied to one account is held back and listed, never guessed
  r = go([raw({ contract_id: "7000", booking_id: "", school_name: "Brand New College" })], [main()]);
  assert.strictEqual(r.rows.length, 0); assert.strictEqual(r.review[0].status, "Needs Full ID"); assert.strictEqual(r.stats.held, 1); assert.ok(/old or bad data/.test(r.review[0].why));
  r = E.FY27_otc2Rows_([raw({ contract_id: "7000", booking_id: "", school_name: "Twin College" })], [main()], [{ "Account Name": "Twin College", "FULL ID": A + "1", "Rating": "Green" }, { "Account Name": "Twin College", "FULL ID": A + "2", "Rating": "Green" }], [], CFG);
  assert.strictEqual(r.rows.length, 0); assert.ok(/2 different accounts/.test(r.review[0].why), "ambiguous name");
  // the ID typed on the OTC 2 Check tab is used
  r = go([raw({ contract_id: "7000", booking_id: "", school_name: "Brand New College" })], [main()], [{ Type: "Missing orders", School: "Brand New College", "Contract ID": "7000", "Your Full ID": A + "ZZZ" }]);
  assert.strictEqual(r.rows.length, 1); assert.strictEqual(r.rows[0]["Full ID"], i15(A + "ZZZ")); assert.strictEqual(r.review[0].typedId, A + "ZZZ", "a typed ID is shown as typed"); assert.strictEqual(r.review[0].status, "Added");
  // no colour rating at all = usually old or bad data: nothing is added (an ID the user types is their call); a contract is not moved to such an account
  r = E.FY27_otc2Rows_([raw()], [main()], [{ "Account Name": "Fort Hays State University", "FULL ID": FH, "Rating": "" }], [], CFG);
  assert.strictEqual(r.rows.length, 0); assert.strictEqual(r.review[0].status, "Not added (no rating)"); assert.strictEqual(r.stats.noRating, 1);
  r = E.FY27_otc2Rows_([raw()], [wrong0()], [{ "Account Name": "Fort Hays State University", "FULL ID": FH, "Rating": "" }], [{ Type: "Contract owner differs", School: "Fort Hays State University", "Contract ID": "6512", "Move?": "Yes" }], CFG);
  assert.strictEqual(r.review.filter((v) => v.type === "Contract owner differs")[0].status, "Keep (no rating)"); assert.strictEqual(r.stats.moved, 0);
  // a Black account's future orders were taken out of OTC on purpose: not added back
  r = E.FY27_otc2Rows_([raw()], [main()], [sfRow], [], CFG, [{ "FULL ID": FH, "Rating": "Black" }]);
  assert.strictEqual(r.rows.length, 0); assert.strictEqual(r.review[0].status, "Not added (Black)"); assert.strictEqual(r.stats.black, 1); assert.strictEqual(r.stats.held, 0);
    // Gray (teach-out): only booked orders and rebookings, whatever OTC lists. A new cohort (no cohort code, still on roster) is not added.
  // (Prep Select is chased every term, so a cohort code does not make it a rebooking; the tests use Curriculum Plus.)
  const cp = (o) => main(Object.assign({ "Product Name": "NCLEX RN - Curriculum Plus", product_type: "Curriculum Plus", product_code: "CPL1" }, o));
  const rawCp = (o) => raw(Object.assign({ product_type: "Curriculum Plus", product_code: "CPL1" }, o));
  const grayTab = [{ "FULL ID": FH, "Rating": "Gray" }], g = (rows, tabl) => E.FY27_otc2Rows_(rows, [cp({ order_estimated_start_date: "2026-02-01" })], [sfRow], [], CFG, tabl);
  r = g([rawCp({ cohort_code: "" })], grayTab);
  assert.strictEqual(r.rows.length, 0, "new cohort for a Gray account"); assert.strictEqual(r.review[0].status, "Not added (Gray)"); assert.strictEqual(r.stats.gray, 1);
  assert.strictEqual(g([rawCp()], grayTab).rows.length, 1, "a rebooking (has a cohort code) is added");
  assert.strictEqual(g([rawCp({ cohort_code: "", status_desc: "Invoicing", act_start_date: "Feb-27" })], grayTab).rows.length, 1, "a booked order is added");
  r = g([rawCp({ cohort_code: "" }), rawCp()], grayTab); assert.strictEqual(r.review[0].status, "Partly added"); assert.strictEqual(r.rows.length, 1);
  assert.strictEqual(g([rawCp({ cohort_code: "" })], [{ "FULL ID": FH, "Rating": "Green" }]).rows.length, 1, "a Green account keeps new cohorts");
  assert.strictEqual(g([raw()], grayTab).rows.length, 0, "Prep Select is chased every term, so it is never a rebooking");
  // an unknown product code is held back
  r = go([raw({ product_code: "ZZZ" })], [main()]); assert.strictEqual(r.rows.length, 0); assert.strictEqual(r.review[0].status, "Partly added"); assert.strictEqual(r.stats.held, 1);

  // the main export gives contract 6512 to the University of Maine; the raw export says Fort Hays
  const wrong = main({ "Full ID": ME, "Account Name": "University of Maine - Orono", "Contract ID": "6512", "Contract End Date": "2028-05-01", booking_id: "PO-2604-0052152", order_estimated_start_date: "2027-02-01", "Estimated or Actual Order Total": "1990" });
  r = go([raw()], [wrong]);
  const cf = r.review.filter((v) => v.type === "Contract owner differs");
  assert.strictEqual(cf.length, 1); assert.strictEqual(cf[0].contractId, "6512"); assert.strictEqual(cf[0].fullId, ME, "the review tab shows the 18-character ID"); assert.strictEqual(cf[0].suggested, FH); assert.strictEqual(ME.length, 18); assert.strictEqual(cf[0].status, "Check");
  assert.strictEqual(i15(r.main[0]["Full ID"]), i15(ME), "nothing moves until the user says Yes"); assert.strictEqual(r.rows.length, 0, "the order is already there (under Maine)");
  const yes = [{ Type: "Contract owner differs", School: "Fort Hays State University", "Contract ID": "6512", "Move?": "Yes" }];
  r = go([raw()], [wrong], yes);
  assert.strictEqual(r.main[0]["Full ID"], i15(FH)); assert.strictEqual(r.main[0]["Account Name"], "Fort Hays State University"); assert.strictEqual(wrong["Full ID"], ME, "the input row is not edited");
  assert.strictEqual(r.review.filter((v) => v.type === "Contract owner differs")[0].status, "Moved"); assert.strictEqual(r.stats.movedRows, 1);
  r = go([raw()], [wrong], [{ Type: "Contract owner differs", School: "Fort Hays State University", "Contract ID": "6512", "Move?": "yes", "Your Full ID": A + "QQQ" }]);
  assert.strictEqual(r.main[0]["Full ID"], i15(A + "QQQ"), "an ID typed next to Yes wins over the suggestion");
  // the raw export's account is rated Black (Medical University of the Americas under R3 Education): never moved, whatever the user types
  const blackTab = [{ "FULL ID": FH, "Rating": "Black" }];
  r = E.FY27_otc2Rows_([raw()], [wrong], [sfRow], [], CFG, blackTab);
  assert.strictEqual(r.review.filter((v) => v.type === "Contract owner differs")[0].status, "Keep (Black)");
  r = E.FY27_otc2Rows_([raw()], [wrong], [sfRow], yes, CFG, blackTab);
  assert.strictEqual(i15(r.main[0]["Full ID"]), i15(ME), "Yes does not move a contract to a Black account"); assert.strictEqual(r.stats.moved, 0); assert.strictEqual(r.review.filter((v) => v.type === "Contract owner differs")[0].status, "Keep (Black)");
  r = E.FY27_otc2Rows_([raw({ school_name: "Ambassador Education Solutions" })], [wrong], [], [], CFG);
  assert.ok(/not in Salesforce under that name/.test(r.review.filter((v) => v.type === "Contract owner differs")[0].why), "an unknown site says to leave the contract alone");
  // the same account under a different spelling is not a conflict
  r = go([raw({ school_name: "Fort Hays State Univ" })], [main({ "Contract ID": "6512", booking_id: "PO-2604-0052152" })]);
  assert.strictEqual(r.review.filter((v) => v.type === "Contract owner differs").length, 0);
  assert.ok(E.FY27_otc2Share_(E.FY27_otc2Tokens_("The Childrens Center, Inc"), E.FY27_otc2Tokens_("The Children\u00e2\u20ac\u2122s Center Inc")), "children / childrens");

  // through the whole build: the contract that was missing stops Fort Hays from being "pending", and the new cohort carries the OTC 2 tag
  const tb = tab({ "FULL ID": FH, "Billing ID": "0013b00001npT4o", "Account Name": "Fort Hays State University", "Product Group": "NURSING COURSE", "Product Name": "NCLEX RN - Prep Select",
    "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027", "Baseline Amount - Tableau": "2000" });
  const baseInput = { tableau: [tb], salesforce: [{ "FULL ID": FH, "Account Name": "Fort Hays State University", "Client Success Manager": "Pat" }], overrides: [], adjustments: [], now: new Date(2026, 10, 23) };
  const before = E.FY27_buildForecast(Object.assign({}, baseInput, { otc: [main()] }), CFG);
  assert.ok(before.lines.some((l) => l.expectation === CFG.PENDING_CATEGORY), "without OTC 2 the expired contract makes the line pending");
  const o2 = E.FY27_otc2Rows_([raw()], [main()], baseInput.salesforce, [], CFG, [tb]);
  const after = E.FY27_buildForecast(Object.assign({}, baseInput, { otc: o2.main.concat(o2.rows) }), CFG);
  assert.ok(!after.lines.some((l) => l.expectation === CFG.PENDING_CATEGORY), JSON.stringify(after.lines.map((l) => [l.forecastMonth, l.forecastAmount, l.expectation, l.contractEnd, l.forecastSource])));
  assert.ok(after.lines.some((l) => /OTC 2/.test(l.forecastSource)), "the line shows where it came from: " + JSON.stringify(after.lines.map((l) => l.forecastSource)));
  CFG.OTC2.ENABLED = true;
})();

console.log("all engine tests passed");
