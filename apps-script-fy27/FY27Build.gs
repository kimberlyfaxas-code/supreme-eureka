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
