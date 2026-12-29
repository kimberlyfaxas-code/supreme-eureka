// Run: node apps-script-fy27/test/writers.test.js
// Drives the sheet-writing functions against a fake SpreadsheetApp that enforces setValues(range) dimensions,
// the class of error the pure-engine tests cannot see ("data has 8 but the range has 7").
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const src = ["FY27Config.gs", "FY27Engine.gs", "FY27Build.gs", "FY27Backtest.gs"]
  .map((f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8")).join("\n");

function makeSheet(name) {
  const sh = { name, cells: {}, writes: [], filterCreated: false, protections: [], cfRules: null, frozenCols: 0, hidden: [] };
  const chain = new Proxy(function () {}, { get: () => chain, apply: () => chain });
  const colNum = (L) => L.split("").reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  const a1 = (str) => { const m = String(str).match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/); const c1 = colNum(m[1]), r1 = +m[2]; return m[3] ? [r1, c1, +m[4] - r1 + 1, colNum(m[3]) - c1 + 1] : [r1, c1, 1, 1]; };
  const rawGetRange = (r, c, nr, nc) => ({
    setValues(vals) {
      assert.ok(Array.isArray(vals) && vals.length === (nr || 1), `${name}: ${vals.length} rows vs range ${nr}`);
      vals.forEach((row, i) => assert.strictEqual(row.length, nc || 1, `${name} row ${i + 1}: data has ${row.length} but the range has ${nc || 1}`));
      sh.writes.push([r, c, vals.length, vals[0] ? vals[0].length : 0]);
      sh.grids = (sh.grids || []).concat([{ r, c, vals }]);
      vals.forEach((row, i) => row.forEach((v, j) => { if (typeof v === "string" && v[0] === "=") (sh.formulaLog = sh.formulaLog || []).push([r + i, c + j, v]); }));
      return this;
    },
    setNumberFormat() { return this; }, shiftRowGroupDepth(d) { (sh.rowGroups = sh.rowGroups || []).push([r, nr, d]); return this; }, setVerticalAlignment() { return this; }, setFontWeight() { return this; }, setFontSize() { return this; }, setWrap() { return this; }, setNote() { return this; },
    setBackground() { return this; }, clearDataValidations() { sh.validationsCleared = (sh.validationsCleared || 0) + 1; return this; }, clearNote() { sh.notesCleared = (sh.notesCleared || 0) + 1; return this; }, insertCheckboxes() { return this; }, setDataValidation() { return this; }, clearFormat() { return this; },
    setValue(v) { sh.cells[r + "," + c] = v; return this; }, setFormula(f) { (sh.formulaLog = sh.formulaLog || []).push([r, c, f]); return this; }, setFontColor() { return this; }, getValue() { return ""; }, setFormulas(f) { sh.formulas = (sh.formulas || []).concat(f); f.forEach((row, i) => row.forEach((v, j) => { (sh.fgrid = sh.fgrid || {})[(r + i) + "," + (c + j)] = v; })); return this; }, clearContent() { return this; },
    createFilter() { sh.filterCreated = true; return this; },
    protect() { const p = { setDescription() { return p; }, setWarningOnly() { return p; } }; sh.protections.push(p); return p; },
    getSheet() { return sh; }, getRow() { return r; }, getColumn() { return c; }, getLastRow() { return r + (nr || 1) - 1; }, getLastColumn() { return c + (nc || 1) - 1; },
    getValues() { return sh.readValues ? sh.readValues(r, c, nr || 1, nc || 1) : Array.from({ length: nr || 1 }, () => Array(nc || 1).fill("")); }
  });
  sh.getRange = (r, c, nr, nc) => (sh.rangeCalls = (sh.rangeCalls || 0) + 1, typeof r === "string" ? rawGetRange.apply(null, a1(r)) : rawGetRange(r, c, nr, nc));
  sh.newChart = () => builder(); sh.insertChart = () => { sh.charts = (sh.charts || 0) + 1; }; sh.removeChart = () => {}; sh.getCharts = () => []; sh.getName = () => name; sh.getFilter = () => null; sh.getProtections = () => []; sh.setConditionalFormatRules = (r) => { sh.cfRules = r; }; sh.setFrozenColumns = (n) => { sh.frozenCols = n; };
  sh.hideColumns = (c) => { sh.hidden.push(c); }; sh.getDataRange = () => sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn());
  sh.getMaxRows = () => 1000; sh.getMaxColumns = () => 26; sh.clear = () => sh; sh.clearFormats = () => sh; sh.setFrozenRows = () => sh; sh.autoResizeColumns = () => sh; sh.setColumnWidth = () => sh; sh.setColumnWidths = (c, n, w) => { sh.widthCalls = (sh.widthCalls || 0) + 1; return sh; }; sh.protect = () => { const p = { setDescription() { return p; }, setWarningOnly() { return p; }, setUnprotectedRanges(r) { p.unprotected = r; return p; } }; sh.protections.push(p); return p; }; sh.getRangeList = (l) => { sh.rangeLists = (sh.rangeLists || []).concat([l]); return chain; };
  sh.getLastRow = () => 1; sh.getLastColumn = () => 1;
  return sh;
}
const sheets = {};
const builder = () => new Proxy({}, { get: (_, k) => (k === "build" ? () => ({}) : () => builder()) });
const Charts = { ChartType: { COLUMN: "COLUMN", LINE: "LINE" } };
const SpreadsheetApp = { getActive: () => ss, newDataValidation: () => builder(), newConditionalFormatRule: () => builder(), ProtectionType: { RANGE: "RANGE", SHEET: "SHEET" } };
const Session = { getActiveUser: () => ({ getEmail: () => "csm@example.com" }), getScriptTimeZone: () => "America/New_York" };
const Utilities = { formatDate: () => "Nov 23 9:00 AM" };
const ss = {
  getSheetByName: (n) => sheets[n] || null,
  insertSheet: (n) => (sheets[n] = makeSheet(n)),
  setActiveSheet() {}, moveActiveSheet() {},
  toast() {}
};
const sent = [], fetchPlan = { fail: {} };
const UrlFetchApp = { fetch: (url, o) => { const user = decodeURIComponent(url.split("/users/")[1].split("/")[0]); sent.push({ user, payload: JSON.parse(o.payload) }); const fail = fetchPlan.fail[user]; return { getResponseCode: () => (fail ? 403 : 200), getContentText: () => (fail ? "Delegation denied for csm@example.com" : "{\"id\":\"m1\"}") }; } };
const ScriptApp = { getOAuthToken: () => "tok" };
const GmailApp = { getAliases: () => ["med@example.com"] };
Utilities.base64EncodeWebSafe = (b) => Buffer.from(b).toString("base64url"); Utilities.base64Encode = (b) => Buffer.from(b).toString("base64"); Utilities.newBlob = (str) => ({ getBytes: () => Buffer.from(str, "utf8") });
const api = new Function("SpreadsheetApp", "LockService", "Session", "Utilities", "Charts", "UrlFetchApp", "ScriptApp", "GmailApp", src +
  "\nreturn { FY27_CFG, FY27_buildForecast, FY27_backtest_, FY27_writeForecast_, FY27_writeReview_, FY27_writeBacktest_, FY27_ensureOverridesSheet_, FY27_ensureManualSheet_, FY27_ensureMergeSheet_, FY27_writeDashboard_, FY27_writeBaselineReview_, FY27_writeOtcReview_, FY27_appendRunLog_, FY27_appendSnapshot_, FY27_writeWhatChanged_, FY27_writeBaselineRefresh_, FY27_applyBaselinePlan_, FY27_ensurePriorLossSheet_, FY27_writePriorLossCheck_, FY27_ensureOtcTagsSheet_, FY27_writeOtcTagStatus_, FY27_OTC_COLUMNS, FY27_ensureBaselineTagsSheet_, FY27_writeBaselineTagStatus_, FY27_onEditBaseline_, FY27_BASELINE_COLUMNS, FY27_writeRetentionGroups_, FY27_retentionByGroup_, FY27_ensureIhpSheet_, FY27_addLinkIds_, FY27_writeMergeStatus_, FY27_ensureReadMe_, FY27_writeCsmSheet_, FY27_tableWarning_, FY27_writeAdjustmentLines_, FY27_writePendingContracts_, FY27_writeQ4Overlap_, FY27_writeOtc2Check_, FY27_OTC2_HEADER, FY27_writePendingSummary_, FY27_pendingRows_, FY27_adjustmentRows_, FY27_splitAdjustmentLines_, FY27_writeOverrideStatus_, FY27_writeManualStatus_, FY27_onEdit_, FY27_logChanges_, FY27_CHANGE_LOG_HEADER, FY27_helpHtml_, FY27_writeRosterOutreach_, FY27_buildSalesloftFile_, FY27_rosterMarkSentCore_, FY27_ensureRollupSheet_, FY27_writeProductRollup_, FY27_pivotPlan_, FY27_rosterEmailSend, FY27_rosterEmailTest, FY27_ensureTemplateSheet_, FY27_ROSTER_TEMPLATE_HEADER, FY27_OUTREACH_HEADERS, FY27_SALESLOFT_HEADER, FY27_HOLD_VALUE, FY27_csmHeaders_, FY27_retentionModels_, FY27_historicalRetention_, FY27_team2026Retention_ };")(SpreadsheetApp, { getDocumentLock: () => ({ tryLock: () => true, releaseLock() {} }) }, Session, Utilities, Charts, UrlFetchApp, ScriptApp, GmailApp);
const CFG = api.FY27_CFG;
CFG.USE_ADJUSTMENTS_TAB = true;

const tab = (o) => Object.assign({ "Billing ID": "001X", "Account Name": "A", "FULL ID": "", "Rating": "Green", "Product Group": "NURSING COURSE",
  "Product Name": "NCLEX RN - Curriculum Plus", "Prior Booking Type": "Renewal", "Next Booking Type": "Renewal",
  "Baseline Booking Month - Tableau": "2/1/2026", "Forecast Month - Tableau": "2/1/2027", "Baseline Amount - Tableau": "1000" }, o);
const res = api.FY27_buildForecast({ tableau: [tab({ "FULL ID": "0014u000025WRITERS" }), tab({ "FULL ID": "0014u000025WRITERS", "Baseline Amount - Tableau": "-50" })],
  otc: [], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 18) }, CFG);

api.FY27_ensureOverridesSheet_();
api.FY27_writeForecast_(ss, res.lines, CFG.SHEETS.FORECAST);
api.FY27_writeForecast_(ss, res.detail, CFG.SHEETS.DETAIL);
const E = api.FY27_retentionModels_ ? api : null;
const input = { tableau: [tab({ "FULL ID": "0014u000025WRITERS" })], otc: [], salesforce: [], overrides: [], adjustments: [], now: new Date(2026, 10, 18) };
const retention = { models: api.FY27_retentionModels_(input, CFG, res), history: api.FY27_historicalRetention_([
  { "Crosstab Level 1 ": "Acct (001C0000014HAw7IAG)", "Crosstab Level 2": "NURSING COURSE", "Transaction Date Group": "Mar-25", "Metric value Sales": "1000" },
  { "Crosstab Level 1 ": "Acct (001C0000014HAw7IAG)", "Crosstab Level 2": "NURSING COURSE", "Transaction Date Group": "Mar-26", "Metric value Sales": "900" }], "2026-10"),
  team2026: api.FY27_team2026Retention_([{ "Forecast Line Type": "Forecast", "Baseline Amount": "1000", "Forecast Amount": "800" }]) };
api.FY27_writeReview_(ss, res, retention);
{
  const rawRows = [
    { "Crosstab Level 1 ": "Acct (001C0000014HAw7IAG)", "Crosstab Level 2": "NURSING COURSE", "Transaction Date Group": "Mar-25", "Metric value Sales": "1000" },
    { "Crosstab Level 1 ": "Acct (001C0000014HAw7IAG)", "Crosstab Level 2": "NURSING COURSE", "Transaction Date Group": "Mar-26", "Metric value Sales": "900" },
    { "Crosstab Level 1 ": "Acct (001C0000014HBBBBIAG)", "Crosstab Level 2": "MED COURSE", "Transaction Date Group": "Mar-25", "Metric value Sales": "5000" },
    { "Crosstab Level 1 ": "Acct (001C0000014HBBBBIAG)", "Crosstab Level 2": "MED COURSE", "Transaction Date Group": "Mar-26", "Metric value Sales": "2000" }];
  const byGroup = api.FY27_retentionByGroup_(input, CFG, res, rawRows, "2026-10", [{ "Forecast Line Type": "Forecast", "Product Group": "NURSING COURSE", "Baseline Amount": "1000", "Forecast Amount": "800" }]);
  assert.deepStrictEqual(Object.keys(byGroup), CFG.PRODUCT_GROUPS);
  assert.strictEqual(byGroup["NURSING COURSE"].models.length, 5);
  assert.strictEqual(byGroup["MED COURSE"].history.length, 1, "history is filtered to the group");
  assert.ok(byGroup["NURSING COURSE"].team2026 && byGroup["MED COURSE"].team2026 === null);
  api.FY27_writeRetentionGroups_(ss, { models: retention.models, history: retention.history, team2026: retention.team2026, byGroup }, res);
  assert.ok(sheets[CFG.SHEETS.RETENTION_GROUP].writes.length >= 1, "Retention by Group tab written");
  // forecast period picker (B3) and the by-quarter grids, all formulas over Bridge Data
  const rg = sheets[CFG.SHEETS.RETENTION_GROUP];
  assert.strictEqual(rg.cells["3,1"], "Forecast period", "period picker label");
  assert.strictEqual(rg.cells["3,2"], "Full year " + CFG.FORECAST_YEAR, "period picker starts on the full year");
  const rgf = ((rg.formulas || []).reduce((a, r) => a.concat(r), [])).concat((rg.formulaLog || []).map((x) => x[2])).filter((f) => typeof f === "string" && f[0] === "=");
  assert.ok(rg.hidden.indexOf(13) >= 0, "period helper columns are hidden");
  assert.ok(rgf.some((f) => /^=VLOOKUP\(\$B\$3,\$M\$9:\$O\$\d+,2,FALSE\)$/.test(f)) && rgf.some((f) => /^=VLOOKUP\(\$B\$3,\$M\$9:\$O\$\d+,3,FALSE\)$/.test(f)), "period start / end come from the period table");
  assert.ok(rgf.filter((f) => /\$N\$3/.test(f) && /\$N\$4/.test(f)).length >= 7 * (CFG.PRODUCT_GROUPS.length + 1), "every cell of the period table follows the picker");
  assert.ok(rgf.filter((f) => /DATE\(\d{4},4,1\)/.test(f) && /DATE\(\d{4},6,1\)/.test(f)).length >= 4 * (CFG.PRODUCT_GROUPS.length + 1), "the grids have a Q2 column (Apr..Jun)");
  assert.ok(rgf.every((f) => !/#REF|undefined|NaN/.test(f)), "no broken pieces in the retention formulas");
  // product table: main products with their individual products under them, formulas over Bridge Data that follow the period
  const flat = (x) => (rg.grids || []).reduce((a, g) => a.concat(g.vals.reduce((b, r) => b.concat(r), [])), []).concat(Object.keys(rg.cells).map((k) => rg.cells[k]));
  assert.ok(flat().indexOf("Products, rolled up under their main product (follows the Forecast period above)") >= 0, "the roll-up table heading");
  assert.ok(rgf.some((f) => /^=IFERROR\(ROWS\(UNIQUE\(FILTER\('Bridge Data'!\$X\$2:\$X,'Bridge Data'!\$W\$2:\$W="Forecast",'Bridge Data'!\$Z\$2:\$Z=\$P\d+,'Bridge Data'!\$Y\$2:\$Y=\$Q\d+,'Bridge Data'!\$AB\$2:\$AB=\$R\d+,'Bridge Data'!\$V\$2:\$V>=\$N\$3/.test(f)), "client counts: distinct accounts on the product from the Bridge Data client list, following the period");
  assert.ok(rgf.some((f) => /SUMIFS\('Bridge Data'!\$D:\$D,'Bridge Data'!\$E:\$E,\$P\d+,'Bridge Data'!\$R:\$R,\$Q\d+,'Bridge Data'!\$Q:\$Q,\$R\d+/.test(f) && /\$N\$3/.test(f)), "one product's $ filter on group + main product + product and follow the period");
  assert.ok(rg.hidden.indexOf(16) >= 0, "the helper columns of the product table are hidden");
  // a main product with several individual products: the main line adds the lines under it, which sit in a collapsible row group; the group total adds the main lines
  {
    const synth = Object.assign({}, res, { productRollup: { groups: { "MED COURSE": [
      { main: "USMLE Step 1", size: 3, children: [{ product: "Step 1 Qbank - 6 month", size: 2 }, { product: "Step 1 Qbank - 12 month", size: 1 }] },
      { main: "PANCE", size: 1, children: [{ product: "PANCE", size: 1 }] }] }, names: [] } });
    delete sheets[CFG.SHEETS.RETENTION_GROUP];
    api.FY27_writeRetentionGroups_(ss, { models: retention.models, history: retention.history, team2026: retention.team2026, byGroup }, synth);
    const r2 = sheets[CFG.SHEETS.RETENTION_GROUP], fl = r2.fgrid || {};
    const titleRow = Object.keys(r2.cells).map((k) => k.split(",").map(Number)).filter(([r, c]) => c === 1 && /^Products, rolled up/.test(r2.cells[r + ",1"])).map(([r]) => r)[0];
    const first = titleRow + 3;                       // group title row; then main (first + 1), its 2 products, the PANCE line, the total
    const g = (row, col) => fl[row + "," + col];
    assert.ok(Object.keys(fl).every((k) => fl[k] === "" || String(fl[k])[0] === "="), "setFormulas only gets formulas: a product name written there would be read as a formula (#ERROR!)");
    assert.strictEqual(r2.cells[(first + 1) + ",1"], undefined, "(names are written as values, in a block)");
    assert.ok(r2.grids.some((x) => x.c === 1 && x.vals.some((v) => v[0] === "USMLE Step 1") && x.vals.some((v) => v[0] === "Step 1 Qbank - 6 month")), "the product names are written as plain values");
    assert.ok(r2.grids.some((x) => x.c === 16 && x.vals.some((v) => v[0] === "MED COURSE" && v[1] === "USMLE Step 1" && v[2] === "Step 1 Qbank - 6 month")), "the helper text (group, main, product) is plain values");
    assert.strictEqual(g(first + 1, 4), "=SUM(D" + (first + 2) + ":D" + (first + 3) + ")", "the main product adds its products");
    assert.ok(/SUMIFS\('Bridge Data'!\$D:\$D,.*\$C:\$C,"Baseline"/.test(g(first + 2, 4)), "a product line reads Bridge Data");
    assert.ok(/\$R:\$R,\$Q\d+,'Bridge Data'!\$Q:\$Q,\$R\d+/.test(g(first + 4, 4)), "a main product that is a single product reads its own lines");
    assert.strictEqual(g(first + 5, 4), "=D" + (first + 1) + "+D" + (first + 4), "the group total adds the main lines, never the products under them as well");
    assert.strictEqual(g(first + 5, 7), "=IFERROR(S" + (first + 5) + "/D" + (first + 5) + ",\"\")", "retention is the total's tied $ over its baseline");
    assert.deepStrictEqual((r2.rowGroups || []).filter((x) => x[2] > 0).map((x) => [x[0], x[1], x[2]]), [[first + 2, 2, 1]], "the products sit in one row group under their main line");
  }
  // the bridge items carry the product, and the products of a group add up to the group (what the drill-down sums)
  assert.ok(res.bridge.length && res.bridge.every((x) => typeof x.product === "string"), "every bridge item has a product");
  assert.ok(res.bridge.some((x) => x.product), "products are filled in on the bridge items");
  assert.ok(rgf.filter((f) => /'Bridge Data'!\$E:\$E,\$A\d+/.test(f)).length > 40 && rgf.some((f) => !/\$E:\$E/.test(f)), "group rows filter on the group label; the All groups row has no group filter");
}

// Product Rollup tab: every name with its automatic main product; typed overrides survive, and one for a product no longer in the data stays
{
  const rs = api.FY27_ensureRollupSheet_();
  assert.ok(rs.grids.some((g) => g.vals[0] && g.vals[0][3] === "Your roll-up (type to override)"), "the header is written");
  const n = api.FY27_writeProductRollup_(rs, [{ group: "MED COURSE", product: "Step 1 Qbank - 6 month", auto: "USMLE Step 1" }, { group: "NURSING COURSE", product: "KLIC", auto: "NCLEX-RN Kaplan Learning Integrated Coaching" }],
    [{ "Product Group": "NURSING COURSE", "Product (as in the data)": "KLIC", "Your roll-up (type to override)": "Coaching" }, { "Product Group": "MED COURSE", "Product (as in the data)": "Old Product", "Your roll-up (type to override)": "USMLE Step 1" }]);
  assert.strictEqual(n, 3);
  const g = rs.grids[rs.grids.length - 1].vals;
  assert.deepStrictEqual(g[0], ["MED COURSE", "Step 1 Qbank - 6 month", "USMLE Step 1", "", "USMLE Step 1"]);
  assert.deepStrictEqual(g[1], ["NURSING COURSE", "KLIC", "NCLEX-RN Kaplan Learning Integrated Coaching", "Coaching", "Coaching"], "the typed roll-up is kept and is the one used");
  assert.deepStrictEqual(g[2], ["MED COURSE", "Old Product", "(not in the current data)", "USMLE Step 1", "USMLE Step 1"], "an override for a product that left the data is not lost");
  const pl = api.FY27_pivotPlan_({ groups: { "MED COURSE": [{ main: "A", children: [{ product: "A" }] }, { main: "B", children: [{ product: "B 6" }, { product: "B 12" }] }] } }, ["NURSING COURSE", "MED COURSE"]);
  assert.deepStrictEqual(pl.map((x) => x.type), ["title", "leaf", "main", "child", "child", "total"], "groups with no products are skipped; a main product with only its own name is one line");
  assert.deepStrictEqual(pl[5].mainIdx, [1, 2]);
}

const ORG = "001ORGAAAAAAAAA1";
const bt = api.FY27_backtest_({
  beginning: [{ "Student Org ID": ORG, "Forecast Source": "System Forecast", "Forecast Line Type": "Forecast", "Health Rating": "Green", "Account Name": "A",
    "Product Group": "NURSING COURSE", "Baseline Month": "Feb-26", "Baseline Amount": "$1,000", "Starting Forecast Amount": "$1,000" }],
  final: [{ "Student Org ID": ORG, "Forecast Line Type": "Forecast", "Account Name": "A", "Product Group": "NURSING COURSE", "Baseline Month": "2/1/2026",
    "Baseline Amount": "1000", "Forecast Amount": "1000", "Forecast Category": "Captured - On Time" }],
  salesforce: [], otc: [], actuals: []
}, CFG);
api.FY27_writeBacktest_(ss, bt);

// ---- CSM tab, manual tab, read me, overrides status, edit sync
const msheet = api.FY27_ensureManualSheet_();
const ihpSh = api.FY27_ensureIhpSheet_();
assert.ok(ihpSh.writes.length >= 1, "iHP tab header written on first creation");
// the account name on the iHP list is a link to the Salesforce record: its ID is kept on the row
{
  const fake = { getLastRow: () => 3, getLastColumn: () => 2, getRange: (r, c, nr, nc) => ({
    getValues: () => [["Account", "Customer Type"]],
    getRichTextValues: () => [[{ getLinkUrl: () => "https://x.lightning.force.com/lightning/r/Account/0014u000025LINKAA1/view" }], [{ getLinkUrl: () => null, getRuns: () => [] }]] }) };
  const rowsIn = [{ __row: 2, Account: "A" }, { __row: 3, Account: "B" }];
  api.FY27_addLinkIds_(fake, rowsIn);
  assert.ok(/0014u000025LINKAA1/.test(rowsIn[0]["Account Link"]));
  assert.strictEqual(rowsIn[1]["Account Link"], undefined);
}
const mg = api.FY27_ensureMergeSheet_();
api.FY27_writeMergeStatus_(mg, [{ row: 2, status: "Applied: 3 rows now count as X", logo: "Not a separate logo (an A-ID: admissions dollars that stay with the account)" }]);
assert.strictEqual(mg.cells["2,4"], "Applied: 3 rows now count as X");
assert.ok(/A-ID/.test(mg.cells["2,6"]), "what the logo count used is shown beside the status");
assert.ok(mg.grids.some((g) => g.vals[0] && g.vals[0][4] === "Count as separate logo?" && g.vals[0][5] === "Logo count used"), "the Account Merges tab has the logo columns");
api.FY27_ensureReadMe_();
api.FY27_writeCsmSheet_(ss, res.lines, [], res.stats.overrideStatus);
// adjustment lines are split off the CSM tab and listed on their own read-only tab
{
  const sp = api.FY27_splitAdjustmentLines_(res.lines, [], false);
  assert.strictEqual(sp.csm.length + sp.adj.length, res.lines.length, "every line is on one tab or the other");
  assert.strictEqual(api.FY27_splitAdjustmentLines_(res.lines, [], true).adj.length, 0, "CSM_SHOW_ADJUSTMENTS keeps them on the CSM tab");
  const ash = api.FY27_writeAdjustmentLines_(ss, sp.adj);
  assert.ok(ash, "adjustment tab written");
  api.FY27_writeAdjustmentLines_(ss, []);   // nothing to list: a one-line note, no error
  // pending contracts tab
  const pr = api.FY27_pendingRows_(res.lines);
  assert.ok(pr.rows.length > 0 || res.lines.every((l) => l.expectation !== "Pending Contract"));
  assert.ok(api.FY27_writePendingContracts_(ss, res.lines), "pending tab written");
  api.FY27_writePendingContracts_(ss, []);   // none: a one-line note, no error
  assert.ok(api.FY27_writePendingSummary_(ss, res.lines), "pending summary written");
  const psName = CFG.SHEETS.PENDING_SUMMARY, ps = sheets[psName];
  api.FY27_writePendingSummary_(ss, res.lines);
  const psf = ((ps && ps.formulas) || []).reduce((a, r) => a.concat(r), []).concat(((ps && ps.formulaLog) || []).map((x) => x[2])).filter((f) => typeof f === "string" && f[0] === "=");
  if (process.env.DUMP_PS) console.log(pr.rows.length, psf.length, psf.slice(0, 3).concat(psf.filter((f) => /UNIQUE/.test(f)).slice(1, 3), psf.filter((f) => /COUNTIFS/.test(f)).slice(2, 4), psf.filter((f) => /QUERY/.test(f))).join("\n"));
  if (pr.rows.length) {
    assert.ok(((ps && ps.formulas) || []).every((row) => row.every((f) => typeof f === "string" && f[0] === "=")), "setFormulas gets only formulas (a text label there becomes #ERROR! / #NAME?)");
    assert.ok(psf.length > 40, "summary is formulas (" + psf.length + ")");
    assert.ok(psf.every((f) => !/#REF|undefined|NaN/.test(f)), "no broken pieces in the summary formulas");
    assert.ok(psf.some((f) => /UNIQUE\(FILTER/.test(f)), "accounts are counted distinct");
    assert.ok(psf.filter((f) => /\$H\$3/.test(f)).length > 40, "the parent-account picker (H3) is part of every slice");
    assert.ok(psf.filter((f) => /QUERY\(/.test(f)).every((f) => /\$H\$3/.test(f)), "the top lists follow the parent picker");
    assert.strictEqual(ps.cells["3,7"], "Parent account", "picker label");
    assert.strictEqual(ps.cells["3,8"], "All", "picker starts on All");
    assert.ok(ps.hidden.indexOf(14) >= 0, "the helper column holding the parent list is hidden");
    // forecast period picker (J3): every slice, headline number and top list filters on the Forecast Month between the period's start and end
    assert.strictEqual(ps.cells["3,9"], "Forecast period", "period picker label");
    assert.strictEqual(ps.cells["3,10"], "Full year " + CFG.FORECAST_YEAR, "period picker starts on the full year");
    assert.ok(psf.filter((f) => /\$Q\$3/.test(f) && /\$Q\$4/.test(f)).length > 40, "the period (Q3 start / Q4 end) is part of every slice");
    assert.ok(psf.filter((f) => /QUERY\(/.test(f)).every((f) => /\$Q\$3/.test(f) && /\$Q\$4/.test(f)), "the top lists follow the period");
    assert.ok(psf.some((f) => /^=VLOOKUP\(\$J\$3,\$P\$9:\$R\$\d+,2,FALSE\)$/.test(f)) && psf.some((f) => /^=VLOOKUP\(\$J\$3,\$P\$9:\$R\$\d+,3,FALSE\)$/.test(f)), "period start / end come from the period table");
    assert.ok((ps.grids || []).some((g) => g.c === 16 && g.vals.length === 17 && /^Q1 /.test(g.vals[1][0])), "period table written to the helper columns (full year, 4 quarters, 12 months)");
    assert.ok((ps.grids || []).some((g) => g.c === 14 && g.vals[0][0] === "All" && g.vals.length > 1), "parent list written to the helper column, All first");
    assert.ok(psf.some((f) => /'Pending Contracts'!\$T\$2:\$T\$\d+/.test(f)), "age bucket is read from its column on the Pending Contracts tab");
    psf.filter((f) => /QUERY\(/.test(f)).forEach((f) => {
      const rng = /'Pending Contracts'!\$A:\$([A-Z]+)/.exec(f);
      const cols = (/"select ([^"]*?) where/.exec(f) || [, ""])[1].match(/\b[A-Z]\b/g) || [];
      assert.ok(rng && rng[1].length === 1 && cols.every((c) => c <= rng[1]), "summary QUERY covers the columns it selects: " + f.slice(0, 70));
    });
  }
  api.FY27_writePendingSummary_(ss, []);     // none: a one-line note, no error
}
const csm = sheets[CFG.SHEETS.CSM];
assert.ok(csm.validationsCleared >= 1 && csm.notesCleared >= 1, "stale dropdowns and notes from an older layout are cleared before writing");
assert.ok(csm.filterCreated, "CSM tab has a filter");
{ // the Override Month dropdown reads twelve real month dates of the forecast year from a hidden helper tab
  const lists = sheets[CFG.SHEETS.LISTS];
  assert.ok(lists, "month list helper tab exists");
  const g = lists.grids.find((x) => x.r === 2 && x.c === 1);
  assert.strictEqual(g.vals.length, 12);
  assert.ok(g.vals.every((v, i) => v[0] instanceof Date && v[0].getFullYear() === CFG.FORECAST_YEAR && v[0].getMonth() === i && v[0].getDate() === 1));
}
assert.ok(csm.formulas && /ROUNDUP\(MONTH\(/.test(csm.formulas[0][0]), "Forecast Quarter is a formula on the Forecast Month cell");
assert.strictEqual(csm.frozenCols, 2);
assert.ok(csm.cfRules && csm.cfRules.length === 10, "6 changed-cell rules (CSM + month, amount, category, reason, stage) + 4 category colour rules");
assert.strictEqual(csm.protections.length, 1, "one warning-only protection over the tab (not one per calculated block)");
assert.ok(csm.protections[0].unprotected && csm.protections[0].unprotected.length >= 5, "the yellow input columns are left unprotected");
assert.ok((csm.rangeLists || []).length >= 3, "backgrounds and number formats go through range lists, one call per format");
assert.ok(sheets[CFG.SHEETS.README].writes.length >= 1, "read me written");
api.FY27_writeOverrideStatus_(sheets[CFG.SHEETS.OVERRIDES], {});
api.FY27_writeManualStatus_(msheet, [{ row: 2, status: "Added" }]);
assert.strictEqual(msheet.cells["2,14"], "Added");
// empty-state CSM tab (no lines) still writes cleanly
api.FY27_writeCsmSheet_(ss, [], [], {});

// a Google Sheets Table (Table1) on the CSM tab makes number formats throw "typed column": the tab is still written and the fix is named
{
  const csmSh = sheets[CFG.SHEETS.CSM];
  const origList = csmSh.getRangeList, origRange = csmSh.getRange;
  const typed = () => { throw new Error("Exception: You can't set the number format of cells in a typed column."); };
  csmSh.getRangeList = (l) => { const r = origList(l); return new Proxy(r, { get: (t, k) => (k === "setNumberFormat" ? typed : t[k]) }); };
  const before = csmSh.writes.length;
  api.FY27_writeCsmSheet_(ss, res.lines, [], res.stats.overrideStatus);
  assert.ok(csmSh.writes.length > before, "the CSM tab values are still written when a table blocks the formats");
  const warn = api.FY27_tableWarning_();
  assert.ok(/Convert to range/.test(warn) && warn.indexOf(CFG.SHEETS.CSM) >= 0, "the warning names the tab and the fix");
  assert.strictEqual(api.FY27_tableWarning_(), "", "the warning is cleared once read");
  csmSh.getRangeList = (l) => { const r = origList(l); return new Proxy(r, { get: (t, k) => (k === "setNumberFormat" ? () => { throw new Error("some other failure"); } : t[k]) }); };
  assert.throws(() => api.FY27_writeCsmSheet_(ss, res.lines, [], res.stats.overrideStatus), /some other failure/, "other errors still stop the build");
  csmSh.getRangeList = origList; csmSh.getRange = origRange;
  api.FY27_tableWarning_();
}

// onEdit: edit a yellow cell on the CSM tab -> row lands on the Overrides tab
const hdr = api.FY27_csmHeaders_();
const rowVals = hdr.map(() => "");
rowVals[hdr.indexOf("Line Key")] = "KEY|1"; rowVals[hdr.indexOf("Account Name")] = "A"; rowVals[hdr.indexOf("Forecast Category")] = "Not Expected"; rowVals[hdr.indexOf("Calc: Category")] = "Expected";
rowVals[hdr.indexOf("Not Expected Reason")] = "Lost"; rowVals[hdr.indexOf("Calc: Reason")] = "";
rowVals[hdr.indexOf("Forecast Month")] = new Date(2027, 2, 1); rowVals[hdr.indexOf("Calc: Month")] = new Date(2027, 2, 1);
rowVals[hdr.indexOf("Forecast $")] = 500; rowVals[hdr.indexOf("Calc: Amount")] = 500;
const csm2 = sheets[CFG.SHEETS.CSM];
csm2.getLastColumn = () => hdr.length;
csm2.readValues = (r, c, nr, nc) => (r === 1 ? [hdr] : [rowVals]);
const ovSh = sheets[CFG.SHEETS.OVERRIDES];
ovSh.getLastRow = () => 1; ovSh.getLastColumn = () => 13;
const catCol = hdr.indexOf("Forecast Category") + 1;
const ovWrites = [];
const origGetRange = ovSh.getRange;
ovSh.getRange = (r, c, nr, nc) => { const g = origGetRange(r, c, nr, nc); const sv = g.setValues; g.setValues = function (v) { if (r === 2) ovWrites.push(v); return sv.call(this, v); }; return g; };
const editRange = csm2.getRange(2, catCol, 1, 1);
api.FY27_onEdit_({ range: editRange });
assert.strictEqual(ovWrites.length, 1, "override row written");
assert.strictEqual(ovWrites[0][0][0], "KEY|1");
assert.strictEqual(ovWrites[0][0][6], "Not Expected");
assert.strictEqual(ovWrites[0][0][7], "Lost");
assert.strictEqual(ovWrites[0][0][4], "", "unchanged amount is not an override");
assert.strictEqual(ovWrites[0][0][5], "", "unchanged month is not an override");
assert.strictEqual(ovWrites[0][0][10], "csm@example.com");
{
  const cl = sheets[CFG.SHEETS.CHANGE_LOG];
  assert.ok(cl, "the Change Log tab is created by the first edit");
  const logged = [].concat(...cl.grids.filter((g) => g.r === 2 && g.vals[0].length === 10).map((g) => g.vals));
  const byField = {}; logged.forEach((r) => { byField[r[6]] = r; });
  assert.deepStrictEqual([byField["Forecast Category"][1], byField["Forecast Category"][7], byField["Forecast Category"][8]], ["csm@example.com", "Expected", "Not Expected"], "who moved it, from and to");
  assert.deepStrictEqual([byField["Not Expected Reason"][7], byField["Not Expected Reason"][8], byField["Not Expected Reason"][2]], ["", "Lost", "CSM"]);
  assert.strictEqual(byField["Forecast Category"][5], "KEY|1");
  assert.ok(!byField["Forecast Month"] && !byField["Forecast $"], "unchanged fields are not logged");
}
assert.strictEqual(csm2.cells["2," + (hdr.indexOf("Forecast $") + 1)], 0, "a Not Expected line reads $0 on the tab straight away");
assert.ok(/line shows \$0 now/.test(String(csm2.cells["2," + (hdr.indexOf("Saved?") + 1)])), "Saved? says so: " + csm2.cells["2," + (hdr.indexOf("Saved?") + 1)]);
// typing over the CSM cell: saved in the new "CSM Override" column of the Overrides tab
{
  ovWrites.length = 0;
  const v2 = hdr.map(() => ""); v2[hdr.indexOf("Line Key")] = "KEY|2"; v2[hdr.indexOf("Account Name")] = "Howard"; v2[hdr.indexOf("CSM")] = "Silvia Martinez"; v2[hdr.indexOf("Calc: CSM")] = "Justin Sligh";
  v2[hdr.indexOf("Forecast Month")] = new Date(2027, 2, 1); v2[hdr.indexOf("Calc: Month")] = new Date(2027, 2, 1); v2[hdr.indexOf("Forecast $")] = 500; v2[hdr.indexOf("Calc: Amount")] = 500; v2[hdr.indexOf("Calc: Category")] = "Expected";
  csm2.readValues = (r, c, nr, nc) => (r === 1 ? [hdr] : [v2]);
  api.FY27_onEdit_({ range: csm2.getRange(2, hdr.indexOf("CSM") + 1, 1, 1) });
  assert.strictEqual(ovWrites.length, 1, "a CSM edit writes an override row");
  assert.strictEqual(ovWrites[0][0][0], "KEY|2");
  assert.strictEqual(ovWrites[0][0][13], "Silvia Martinez", "CSM Override is the last column of the Overrides tab");
  csm2.readValues = (r, c, nr, nc) => (r === 1 ? [hdr] : [rowVals]);
}
// editing a calculated column does nothing
ovWrites.length = 0;
api.FY27_onEdit_({ range: csm2.getRange(2, 2, 1, 1) });   // Account Name column
assert.strictEqual(ovWrites.length, 0, "calculated columns do not write overrides");
// editing another sheet does nothing
api.FY27_onEdit_({ range: sheets[CFG.SHEETS.FORECAST].getRange(2, 2, 1, 1) });
assert.strictEqual(ovWrites.length, 0);

// OTC Review tab, its store, and the edit sync
{
  api.FY27_writeOtcReview_(ss, { otcRows: [{ key: "O:1", account: "A", group: "NURSING COURSE", productName: "P", cohortName: "C", cohortCode: "", month: "2027-02", status: "Roster", booked: false, students: 10, price: 100, total: 1000, contractEnd: "", orderId: "1", notInTableau: "", tag: "", comment: "", usage: "Own line" }] });
  const orv = sheets[CFG.SHEETS.OTC_REVIEW];
  assert.ok(orv.writes.length >= 1 && orv.filterCreated, "OTC Review written with a filter");
  const ostore = api.FY27_ensureOtcTagsSheet_();
  api.FY27_writeOtcTagStatus_(ostore, {});
  const oh = api.FY27_OTC_COLUMNS;
  const orow = oh.map(() => "");
  orow[oh.indexOf("OTC Key")] = "O:1"; orow[oh.indexOf("Account")] = "A"; orow[oh.indexOf("OTC Tag")] = "Bad OTC data - exclude";
  orv.getLastColumn = () => oh.length;
  orv.readValues = (r) => (r === 1 ? [oh] : [orow]);
  ostore.getLastRow = () => 1; ostore.getLastColumn = () => 10;
  const ow = [];
  const og2 = ostore.getRange;
  ostore.getRange = (r, c, nr, nc) => { const g = og2(r, c, nr, nc); const sv = g.setValues; g.setValues = function (v) { if (r === 2) ow.push(v); return sv.call(this, v); }; return g; };
  api.FY27_onEdit_({ range: orv.getRange(2, oh.indexOf("OTC Tag") + 1, 1, 1) });
  assert.strictEqual(ow.length, 1, "OTC tag written to the OTC Tags store");
  assert.strictEqual(ow[0][0][0], "O:1");
  assert.strictEqual(ow[0][0][5], "Bad OTC data - exclude");
  const otcLog = [].concat(...sheets[CFG.SHEETS.CHANGE_LOG].grids.filter((g) => g.vals[0].length === 10 && g.vals[0][2] === "OTC Review").map((g) => g.vals));
  assert.deepStrictEqual([otcLog[0][1], otcLog[0][5], otcLog[0][6], otcLog[0][8]], ["csm@example.com", "O:1", "Tag", "Bad OTC data - exclude"], "an OTC tag edit is logged with who");
}

// Baseline Review tab, its store, and the edit sync
{
  api.FY27_writeBaselineReview_(ss, res);
  const br = sheets[CFG.SHEETS.BASELINE_REVIEW];
  assert.ok(br.writes.length >= 1 && br.filterCreated, "Baseline Review written with a filter");
  const store = api.FY27_ensureBaselineTagsSheet_();
  api.FY27_writeBaselineTagStatus_(store, {});
  const bh = api.FY27_BASELINE_COLUMNS;
  const brow = bh.map(() => "");
  brow[bh.indexOf("Baseline Key")] = "k|1"; brow[bh.indexOf("Account Name")] = "A"; brow[bh.indexOf("Baseline Tag")] = "Data error - remove from baseline"; brow[bh.indexOf("Baseline $")] = 500;
  br.getLastColumn = () => bh.length;
  br.readValues = (r, c, nr, nc) => (r === 1 ? [bh] : [brow]);
  store.getLastRow = () => 1; store.getLastColumn = () => 10;
  const tw = [];
  const og = store.getRange;
  store.getRange = (r, c, nr, nc) => { const g = og(r, c, nr, nc); const sv = g.setValues; g.setValues = function (v) { if (r === 2) tw.push(v); return sv.call(this, v); }; return g; };
  api.FY27_onEdit_({ range: br.getRange(2, bh.indexOf("Baseline Tag") + 1, 1, 1) });
  assert.strictEqual(tw.length, 1, "tag written to the Baseline Tags store");
  assert.strictEqual(tw[0][0][0], "k|1");
  assert.strictEqual(tw[0][0][5], "Data error - remove from baseline");
  const baseLog = [].concat(...sheets[CFG.SHEETS.CHANGE_LOG].grids.filter((g) => g.vals[0].length === 10 && g.vals[0][2] === "Baseline Review").map((g) => g.vals));
  assert.deepStrictEqual([baseLog[0][1], baseLog[0][5], baseLog[0][6], baseLog[0][7], baseLog[0][8]], ["csm@example.com", "k|1", "Tag", "", "Data error - remove from baseline"], "a baseline tag edit is logged: from blank to the tag");
}

// Baseline refresh from the crosstab: preview tab and apply
{
  const plan = { year: "2026", updates: [{ row: 3, key: "k", account: "A (1)", group: "G", product: "P", month: "2026-11", oldAmount: 5, newAmount: 9, oldType: "Renewal", newType: "Cross Sell" }],
    inserts: [{ key: "k2", label: "B (2)", billing: "2", salesRep: "Sam", customerType: "Institutional", group: "G", product: "P2", baseMonth: "2026-12", forecastMonth: "2027-12", amount: 7, priorType: "New Logo" }],
    notInCrosstab: [{ row: 4, key: "k3", amount: 1, month: "2026-01" }], nowZero: [], from: "2026-11", olderDiff: 0, skipped: { A9: { billing: "A9", label: "Test (A9)", amount: 3, lines: 1 } }, months: { "2026-11": { old: 5, next: 9 }, "2026-12": { old: 0, next: 7 } }, totals: { old: 5, next: 16 },
    recon: { crosstabTotal: 100, negativeLines: -10, inserts: 7, insertsNegative: -2, leftOff: 5, tabOnly: 1, tabNowZero: 0, amountDiffs: -1, tabTotal: 88 } };
  api.FY27_writeBaselineRefresh_(ss, plan);
  assert.ok(sheets[CFG.SHEETS.BASELINE_REFRESH].writes.length >= 1, "preview tab written");
  const tsh = sheets[CFG.SHEETS.TABLEAU] || (sheets[CFG.SHEETS.TABLEAU] = makeSheet(CFG.SHEETS.TABLEAU));
  const hdr = ["Account Name with Billing ID", "Billing ID", "Sales Rep", "Customer Type", "Product Group", "Product Name", "Forecast Source", "Prior Booking Type", "Next Booking Type", "Baseline Booking Month - Tableau", "Forecast Month - Tableau", "Baseline Amount - Tableau"];
  tsh.insertRowsAfter = () => {};
  const res = api.FY27_applyBaselinePlan_(tsh, hdr, 10, plan);
  assert.strictEqual(res.updated, 1); assert.strictEqual(res.inserted, 1);
  assert.strictEqual(tsh.cells["3," + (hdr.indexOf("Baseline Amount - Tableau") + 1)], 9);
  assert.strictEqual(tsh.cells["3," + (hdr.indexOf("Prior Booking Type") + 1)], "Cross Sell");
  assert.ok(tsh.writes.some((w) => w[0] === 11 && w[2] === 1 && w[3] === hdr.length), "the new row is written below the last row, full width");
}

// Run Log: one row per refresh
{
  const fake = { stats: { actualsThrough: "2026-12", baseline: { tableau: 100, adjustmentsTab: 0 }, lines: 3, total: 90, totalWeighted: 80, otcMatched: 2, overrideStatus: {}, baselineTagStatus: { a: "Not found" }, otcTagStatus: {} },
    baselineRows: [{ baseMonth: "2026-11", amount: 60, state: "" }, { baseMonth: "2026-12", amount: 40, state: "" }, { baseMonth: "2026-11", amount: 5, state: "Removed from baseline" }] };
  api.FY27_appendRunLog_(ss, fake); api.FY27_appendRunLog_(ss, fake);
  const lg = sheets[CFG.SHEETS.RUN_LOG];
  assert.ok(lg.writes.length >= 2, "a log row is written on each refresh");
}

// Forecast Snapshots: one block of rows per refresh, append-only, oldest blocks pruned, stamp kept as text
{
  const lines = [
    { key: "k1", csm: "A", accountName: "Acme", parentAccount: "Acme Sys", productGroup: "NURSING COURSE", productName: "RN", rating: "Green", expectation: "Expected", reason: "", forecastMonth: "2027-02", forecastAmount: 1000, weight: 1, weightedAmount: 1000, segment: "", fullId: "0014u000025AAAA" },
    { key: "k2", csm: "", accountName: "Gone U", productGroup: "MED COURSE", rating: "Black", expectation: "Not Expected", reason: "Lost", forecastMonth: "", forecastAmount: 0, weight: 0, weightedAmount: 0 }];
  const store = []; let maxRows = 5, deleted = 0, numFmt = [];
  const snap = { writes: [], getLastRow: () => 1 + store.length, getLastColumn: () => 17, getMaxRows: () => maxRows, insertRowsAfter: (_, n) => { maxRows += n; }, setFrozenRows() { return snap; },
    deleteRows: (start, n) => { store.splice(start - 2, n); deleted += n; },
    getRange: (r, c, nr, nc) => ({
      setValues(vals) { if (r === 1) return this; assert.strictEqual(r, 2 + store.length, "appends below the last row"); vals.forEach((v) => { assert.strictEqual(v.length, 17); store.push(v); }); return this; },
      setNumberFormat(f) { numFmt.push([c, f]); return this; }, setValue() { return this; }, setFontWeight() { return this; }, setBackground() { return this; }, setWrap() { return this; },
      getValues() { assert.strictEqual(c, 1); return store.slice(r - 2, r - 2 + nr).map((v) => [v[0]]); } }) };
  const sst = { getSheetByName: () => snap, insertSheet: () => snap };
  const saved = Utilities.formatDate, savedKeep = CFG.SNAPSHOT_KEEP;
  CFG.SNAPSHOT_KEEP = 2;
  let n = 0;
  Utilities.formatDate = () => "2026-12-07 17:3" + (n++) + ":00";
  assert.strictEqual(api.FY27_appendSnapshot_(sst, { lines }), 2);
  assert.strictEqual(api.FY27_appendSnapshot_(sst, { lines }), 2);
  assert.strictEqual(store.length, 4, "two snapshots kept");
  assert.ok(maxRows >= 5, "grid grows when needed");
  assert.strictEqual(api.FY27_appendSnapshot_(sst, { lines }), 2);
  assert.strictEqual(store.length, 4, "the oldest snapshot is pruned once there are more than SNAPSHOT_KEEP");
  assert.deepStrictEqual([...new Set(store.map((v) => v[0]))], ["2026-12-07 17:31:00", "2026-12-07 17:32:00"]);
  assert.strictEqual(deleted, 2);
  // thinning: refreshing daily keeps every refresh of today, but only the last of each earlier day
  store.length = 0; deleted = 0; CFG.SNAPSHOT_KEEP = 60;
  const stampsSeq = ["2026-12-07 08:00:00", "2026-12-07 17:00:00", "2026-12-08 08:00:00", "2026-12-08 09:00:00", "2026-12-09 08:00:00"]; let q = 0;
  Utilities.formatDate = () => stampsSeq[q++];
  stampsSeq.forEach(() => api.FY27_appendSnapshot_(sst, { lines }));
  assert.deepStrictEqual([...new Set(store.map((v) => v[0]))], ["2026-12-07 17:00:00", "2026-12-08 09:00:00", "2026-12-09 08:00:00"], "the last refresh of each earlier day, plus today");
  CFG.SNAPSHOT_THIN_DAILY = false; store.length = 0; q = 0;
  stampsSeq.forEach(() => api.FY27_appendSnapshot_(sst, { lines }));
  assert.strictEqual(new Set(store.map((v) => v[0])).size, 5, "thinning can be switched off");
  CFG.SNAPSHOT_THIN_DAILY = true; CFG.SNAPSHOT_KEEP = 2; q = 0; Utilities.formatDate = () => "2026-12-07 17:3" + (q++) + ":00";
  assert.strictEqual(store[0][8], "Expected"); assert.strictEqual(store[1][7], "Black"); assert.strictEqual(store[1][8], "Not Expected");
  assert.ok(store[0][10] instanceof Date && store[1][10] === "", "forecast month is a date, blank when there is none");
  assert.ok(numFmt.some((x) => x[0] === 1 && x[1] === "@"), "stamp column is text");
  CFG.SNAPSHOT_EACH_REFRESH = false;
  assert.strictEqual(api.FY27_appendSnapshot_(sst, { lines }), 0, "off-switch");
  CFG.SNAPSHOT_EACH_REFRESH = true; CFG.SNAPSHOT_KEEP = savedKeep; Utilities.formatDate = saved;
}

// What Changed: the last snapshot against the one picked in B3 (default: the end of the prior calendar week), totals from the Run Log, who changed what from the Change Log
{
  const mk = (name, header, rows) => { const sh = makeSheet(name); sh.getLastRow = () => 1 + rows.length; sh.getLastColumn = () => header.length;
    sh.readValues = (r, c, nr, nc) => { const all = [header].concat(rows); return all.slice(r - 1, r - 1 + nr).map((x) => x.slice(c - 1, c - 1 + nc)); }; sheets[name] = sh; return sh; };
  const pad2 = (n) => (n < 10 ? "0" : "") + n;
  const savedFmt = Utilities.formatDate;
  Utilities.formatDate = (d) => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
  const snapHdr = ["Snapshot", "Line Key", "CSM", "Account Name", "Parent Account", "Product Group", "Product Name", "Rating", "Forecast Category", "Not Expected Reason", "Forecast Month", "Forecast $ (full)", "Weight", "Weighted $", "Weight Basis", "Full ID", "Baseline $"];
  const sRow = (stamp, key, rating, cat, full, wt, base, reason) => [stamp, key, "A", "Acct " + key, "", "NURSING COURSE", "", rating, cat, reason || "", new Date(2027, 1, 1), full, 1, wt, "", "", base];
  // 12-04 = the end of the prior week; 12-07 = Monday; 12-09 (Wednesday) = now
  mk(CFG.SHEETS.SNAPSHOTS, snapHdr, [sRow("2026-12-04 17:00:05", "a", "Green", "Expected", 1000, 1000, 800), sRow("2026-12-04 17:00:05", "b", "Green", "Expected", 1000, 1000, 1000),
    sRow("2026-12-07 17:00:05", "a", "Green", "Expected", 1100, 1100, 1100), sRow("2026-12-07 17:00:05", "b", "Green", "Expected", 1000, 1000, 1000),
    sRow("2026-12-09 08:00:05", "a", "Green", "Expected", 1200, 1200, 1200), sRow("2026-12-09 08:00:05", "b", "Black", "Not Expected", 0, 0, 1000, "Lost")]);
  mk(CFG.SHEETS.RUN_LOG, ["Built", "Baseline $", "Forecast lines", "Forecast $ (full)", "Weighted $", "Pending $ (weighted)"],
    [[new Date(2026, 11, 4, 17, 0, 0), 1800, 2, 2000, 2000, 0], [new Date(2026, 11, 7, 17, 0, 0), 2100, 2, 2100, 2100, 0], [new Date(2026, 11, 9, 8, 0, 0), 2200, 2, 1200, 1200, 0]]);
  mk(CFG.SHEETS.CHANGE_LOG, api.FY27_CHANGE_LOG_HEADER || ["When", "Who", "Tab", "Account", "Product", "Line Key", "Field", "From", "To", "Comment"], [
    ["2026-12-01 09:00:00", "old@x.edu", "CSM", "Acct b", "", "b", "Comment", "", "before the window", ""],
    ["2026-12-08 10:00:00", "kim@x.edu", "CSM", "Acct b", "NURSING COURSE / RN", "b", "Forecast Category", "Expected", "Not Expected", "Lost to a competitor"],
    ["2026-12-08 10:00:00", "kim@x.edu", "CSM", "Acct b", "NURSING COURSE / RN", "b", "Not Expected Reason", "", "Lost", "Lost to a competitor"]]);
  delete sheets[CFG.SHEETS.WHAT_CHANGED];
  const wc = api.FY27_writeWhatChanged_(ss);
  const sh = sheets[CFG.SHEETS.WHAT_CHANGED];
  assert.ok(sh && sh.writes.length >= 1, "the tab is written");
  const flatOf = (g) => g.vals.map((r) => r.join("|")).join("\n");
  let grid = sh.grids[sh.grids.length - 1], flat = flatOf(grid);
  assert.ok(/^What changed since the start of this week \(mon\)/i.test(grid.vals[0][0]), "title says what it compares with: " + grid.vals[0][0]);
  assert.strictEqual(grid.vals[2][0], "Compare with"); assert.strictEqual(grid.vals[2][1], "Start of this week (Mon)", "the picker sits in B3 and defaults to the prior week's end");
  assert.ok(/as it stood at 2026-12-04 17:00:05; now = 2026-12-09 08:00:05/.test(grid.vals[2][2]), grid.vals[2][2]);
  assert.ok(/Baseline \$ \(what clients booked last year\)\|1800\|2200\|400/.test(flat), "totals: the Run Log row of the compare refresh against the latest: " + flat.slice(0, 500));
  assert.ok(/Rating changed\|1\|-1000/.test(flat), "the Green to Black line is a rating change");
  assert.ok(/Baseline changed\|1\|200\|400/.test(flat), "a line whose baseline grew is named as a baseline change");
  assert.strictEqual(wc.totalDelta, 200 - 1000);
  assert.ok(grid.vals.some((r) => r[12] === "Edited by" && r[13] === "What they changed" && r[14] === "Their comment"), "the movers table has who / what / comment columns");
  const bRow = grid.vals.find((r) => r[0] === "Acct b" && r[3] === "Rating changed");
  assert.strictEqual(bRow[12], "kim@x.edu"); assert.strictEqual(bRow[13], "Forecast Category: Expected -> Not Expected; Not Expected Reason: (blank) -> Lost");
  assert.strictEqual(bRow[14], "Lost to a competitor"); assert.strictEqual(bRow[15], "2026-12-08 10:00:00"); assert.strictEqual(bRow[7], "Not Expected (Lost)", "category now names the reason");
  assert.ok(/Edits made by people in this period/.test(flat) && /Acct b\|2026-12-08 10:00:00\|kim@x.edu\|CSM/.test(flat), "the edit list shows when and who");
  assert.ok(!/before the window/.test(flat), "an edit made before the compare point is left out");
  // the picker: B3 = "Last refresh" compares with the 12-07 snapshot and the Run Log row of that refresh; typing in B3 redraws the tab
  const rg = sh.getRange; sh.getRange = (r, c, nr, nc) => { const g = rg(r, c, nr, nc); if (r === 3 && c === 2) g.getValue = () => "Last refresh"; return g; };
  const before = sh.grids.length;
  api.FY27_onEdit_({ range: sh.getRange(3, 2, 1, 1) });
  assert.ok(sh.grids.length > before, "editing B3 redraws the tab");
  grid = sh.grids[sh.grids.length - 1]; flat = flatOf(grid);
  assert.strictEqual(grid.vals[2][1], "Last refresh"); assert.ok(/^What changed since the last refresh/.test(grid.vals[0][0]));
  assert.ok(/Baseline \$ \(what clients booked last year\)\|2100\|2200\|100/.test(flat), "totals now against the 12-07 refresh: " + flat.slice(0, 500));
  const n2 = sh.grids.length; api.FY27_onEdit_({ range: sh.getRange(5, 1, 1, 1) });
  assert.strictEqual(sh.grids.length, n2, "editing elsewhere on the tab does nothing");
  // a pick with nothing old enough falls back to the oldest snapshot and says so
  sh.getRange = (r, c, nr, nc) => { const g = rg(r, c, nr, nc); if (r === 3 && c === 2) g.getValue = () => "Start of last week (Mon)"; return g; };
  api.FY27_writeWhatChanged_(ss);
  assert.ok(/oldest snapshot kept \(2026-12-04 17:00:05\)/.test(sh.grids[sh.grids.length - 1].vals[2][2]), "fallback is flagged");
  // no earlier snapshot at all: still writes, with a note, and keeps the picker
  delete sheets[CFG.SHEETS.WHAT_CHANGED]; delete sheets[CFG.SHEETS.SNAPSHOTS]; delete sheets[CFG.SHEETS.RUN_LOG];
  api.FY27_writeWhatChanged_(ss);
  assert.ok(/No snapshot yet/.test(flatOf(sheets[CFG.SHEETS.WHAT_CHANGED].grids[0])));
  mk(CFG.SHEETS.SNAPSHOTS, snapHdr, [sRow("2026-12-09 08:00:05", "a", "Green", "Expected", 1200, 1200, 1200)]);
  delete sheets[CFG.SHEETS.WHAT_CHANGED];
  api.FY27_writeWhatChanged_(ss);
  assert.ok(/No earlier snapshot to compare with yet/.test(flatOf(sheets[CFG.SHEETS.WHAT_CHANGED].grids[0])));
  Utilities.formatDate = savedFmt;
}

// Help for this tab: the hover hints as one readable page
{
  const h = api.FY27_helpHtml_("Adjustment Lines", [{ label: "Baseline $", text: "These 663 lines total $-794,433 <b>of</b> baseline.\nTreat one as real: add it on Manual Add-Ons." }]);
  assert.ok(/Adjustment Lines/.test(h) && /Baseline \$/.test(h) && /&lt;b&gt;of&lt;\/b&gt;/.test(h) && /<br>/.test(h), "title, label, escaped text, line breaks");
  assert.ok(/no column hints/.test(api.FY27_helpHtml_("X", [])), "a tab without hints says so");
}

// Roster Outreach: the list, the CSM's Hold box, the Salesloft file, marking it sent
{
  const mk = (name, header, rows) => { const sh = makeSheet(name); sh.getLastRow = () => 1 + rows.length; sh.getLastColumn = () => header.length;
    sh.readValues = (r, c, nr, nc) => { const all = [header].concat(rows); return all.slice(r - 1, r - 1 + nr).map((x) => { const y = x.slice(c - 1, c - 1 + nc); while (y.length < nc) y.push(""); return y; }); }; sheets[name] = sh; return sh; };
  const pad2 = (n) => (n < 10 ? "0" : "") + n, savedFmt = Utilities.formatDate;
  Utilities.formatDate = (d, tz, f) => { const y = d.getFullYear() + "-" + pad2(d.getMonth() + 1); return f === "yyyy-MM" ? y : y + "-" + pad2(d.getDate()) + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds()); };
  const now = new Date(), nextM = new Date(now.getFullYear(), now.getMonth() + 1, 1), mKey = nextM.getFullYear() + "-" + pad2(nextM.getMonth() + 1);
  const ln = (o) => Object.assign({ key: "k1", fullId: "0014u00002AAAAAAAA", accountName: "Acme College", csm: "Pat", rating: "Green", productName: "Prep Select", cohortNames: "Spring RN", estStudents: 20, forecastMonth: mKey,
    forecastAmount: 10000, weightedAmount: 10000, expectation: "Expected", stage: "Not started", bookingType: "Roster Chasing" }, o);
  mk(CFG.SHEETS.OUTREACH_CONTACTS, ["Full ID", "Account Name", "First Name", "Last Name", "Email", "Title"], [["0014u00002AAAAAAAA", "Acme College", "Dee", "Lee", "dee@acme.edu", "Dean"], ["0014u00002BBBBBBBB", "Held U", "Hal", "Hu", "hal@held.edu", ""]]);
  api.FY27_writeRosterOutreach_(ss, { lines: [ln({}), ln({ key: "k2", fullId: "0014u00002BBBBBBBB", accountName: "Held U", forecastAmount: 250000 }), ln({ key: "k3", stage: "In progress", fullId: "0014u00002CCCCCCCC", accountName: "Already" })] });
  const ro = sheets[CFG.SHEETS.ROSTER_OUTREACH], H = api.FY27_OUTREACH_HEADERS;
  assert.ok(ro && ro.grids.length >= 1, "the tab is written");
  const g = ro.grids[ro.grids.length - 1].vals;
  assert.deepStrictEqual(g[0], H); assert.strictEqual(g.length, 3, "header + two clients (the one already in progress is not listed)");
  const acme = g.find((r) => r[2] === "Acme College");
  assert.strictEqual(acme[0], "Ready"); assert.strictEqual(acme[H.indexOf("Contact email")], "dee@acme.edu"); assert.strictEqual(acme[H.indexOf("Line Keys")], "k1");
  assert.ok(/High value/.test(g.find((r) => r[2] === "Held U")[H.indexOf("Check before sending")]), "a big client is flagged, not removed");
  assert.ok(sheets[CFG.SHEETS.OUTREACH_HOLDS] && sheets[CFG.SHEETS.OUTREACH_LOG], "the store tabs exist");
  assert.ok(ro.hidden.length >= 1, "helper columns are hidden");

  // the CSM picks Hold on a row: saved to the Outreach Holds store, logged, shown at once
  const holdCol = H.indexOf("Hold") + 1, reasonCol = H.indexOf("Hold reason") + 1;
  const row = acme.slice(); row[holdCol - 1] = api.FY27_HOLD_VALUE; row[reasonCol - 1] = "Strained relationship";
  ro.getLastRow = () => 2; ro.getLastColumn = () => H.length; ro.readValues = (r) => (r === 1 ? [H] : [row]);
  const holds = sheets[CFG.SHEETS.OUTREACH_HOLDS], hw = [], hg = holds.getRange; holds.getLastRow = () => 1;
  holds.getRange = (r, c, nr, nc) => { const x = hg(r, c, nr, nc); const sv = x.setValues; x.setValues = function (v) { if (r === 2) hw.push(v); return sv.call(this, v); }; return x; };
  const clBefore = (sheets[CFG.SHEETS.CHANGE_LOG].grids || []).length;
  api.FY27_onEdit_({ range: ro.getRange(2, holdCol, 1, 1) });
  assert.strictEqual(hw.length, 1, "the hold is saved"); assert.deepStrictEqual([hw[0][0][0], hw[0][0][2], hw[0][0][3]], ["0014u00002AAAAA", api.FY27_HOLD_VALUE, "Strained relationship"], "by client (Full ID)");
  assert.strictEqual(ro.cells["2,1"], "Held by CSM", "the row shows it straight away");
  const logged = (sheets[CFG.SHEETS.CHANGE_LOG].grids || []).slice(clBefore).map((x) => x.vals).reduce((a, b) => a.concat(b), []);
  assert.ok(logged.some((r) => r[6] === "Roster auto-send" && r[7] === "Auto-send" && r[8] === "Held by CSM" && r[9] === "Strained relationship"), "the hold is in the Change Log with its reason");
  const n0 = hw.length; api.FY27_onEdit_({ range: ro.getRange(2, 1, 1, 1) }); assert.strictEqual(hw.length, n0, "editing a calculated column saves nothing");

  // the Salesloft file: Ready clients only
  row[holdCol - 1] = ""; row[reasonCol - 1] = ""; row[0] = "Ready";
  const row2 = g.find((r) => r[2] === "Held U").slice();
  ro.getLastRow = () => 3; ro.readValues = (r, c, nr, nc) => (r === 1 ? [H] : [row, row2]).map((x) => x.slice(c - 1, c - 1 + nc));
  const info = api.FY27_buildSalesloftFile_(ss);
  const ex = sheets[CFG.SHEETS.SALESLOFT_EXPORT], eg = ex.grids[ex.grids.length - 1].vals;
  assert.deepStrictEqual(eg[0], api.FY27_SALESLOFT_HEADER); assert.strictEqual(eg.length, 3, "header + the two Ready clients");
  assert.strictEqual(eg[1][0], "dee@acme.edu"); assert.strictEqual(eg[1][4], "Acme College"); assert.strictEqual(eg[1][10], "k1");
  assert.strictEqual(info.ready, 2);

  // marking it sent: stage on the lines, the Outreach Log, the Change Log, the status on the tab
  const fileRows = [eg[1].slice(), eg[2].slice()];
  ex.getLastRow = () => 3; ex.readValues = (r, c, nr) => (r === 1 ? [api.FY27_SALESLOFT_HEADER] : fileRows);
  const ovW = [], ovG = sheets[CFG.SHEETS.OVERRIDES].getRange; sheets[CFG.SHEETS.OVERRIDES].getRange = (r, c, nr, nc) => { const x = ovG(r, c, nr, nc); const sv = x.setValues; x.setValues = function (v) { if (r === 2) ovW.push(v); return sv.call(this, v); }; return x; };
  const lg = sheets[CFG.SHEETS.OUTREACH_LOG], lgW = [], lgG = lg.getRange; lg.getLastRow = () => 1; lg.getRange = (r, c, nr, nc) => { const x = lgG(r, c, nr, nc); const sv = x.setValues; x.setValues = function (v) { if (r === 2) lgW.push(v); return sv.call(this, v); }; return x; };
  const plan = api.FY27_rosterMarkSentCore_(ss, "B1");
  assert.strictEqual(plan.clients, 2); assert.strictEqual(plan.lines, 2);
  const ovRows = ovW[ovW.length - 1];
  assert.deepStrictEqual(ovRows.map((r) => [r[0], r[8]]), [["k1", CFG.ROSTER_OUTREACH_STAGE], ["k2", CFG.ROSTER_OUTREACH_STAGE]], "Roster Stage is set on each line");
  assert.ok(/Roster request emailed via Salesloft on/.test(ovRows[0][9]) && ovRows[0][10] === "csm@example.com");
  assert.strictEqual(lgW.length, 1); assert.strictEqual(lgW[0].length, 2); assert.strictEqual(lgW[0][0][4], "dee@acme.edu");
  assert.ok(ro.cells["2,1"] && /^Sent .* - waiting$/.test(ro.cells["2,1"]), "the tab shows Sent right away: " + ro.cells["2,1"]);
  fileRows.forEach((r, i) => { r[11] = "Marked sent"; });
  assert.strictEqual(api.FY27_rosterMarkSentCore_(ss).clients, 0, "marking twice does nothing");

  // roster email: the templates tab, the test send, the real send through the shared inboxes
  {
    const tp = api.FY27_ensureTemplateSheet_();
    assert.ok(tp.grids.some((x) => x.vals.length === 2 && x.vals[0][0] === "Nursing"), "starter wording for Nursing and Med is written");
    const tv = [["Nursing", "nursing@example.com", "Roster for {account}", "Hello {first_name},\n{cohort_list}\nLink: {roster_link}", "https://hs.example/roster", "sf@example.com"], ["Med", "med@example.com", "Roster for {account}", "Hello {first_name}", "", ""]];
    tp.getLastRow = () => 3; tp.getLastColumn = () => 6; tp.readValues = (r, c, nr, nc) => [api.FY27_ROSTER_TEMPLATE_HEADER].concat(tv).slice(r - 1, r - 1 + nr).map((x) => x.slice(c - 1, c - 1 + nc));
    const uiLog = []; const ui = { Button: { OK: "OK", YES: "YES", NO: "NO", CANCEL: "CANCEL" }, ButtonSet: { OK: 1, OK_CANCEL: 2, YES_NO: 3 }, alert: (t, m) => { uiLog.push(t + " | " + m); return "YES"; },
      prompt: () => ({ getSelectedButton: () => "OK", getResponseText: () => "" }) };
    SpreadsheetApp.getUi = () => ui; ss.setActiveSheet = () => {};
    const exRows = [["dee@acme.edu", "Dee", "Lee", "Dean", "Acme College", "Pat", "2027-01", 20, "Prep: Spring RN (20 students, starts 2027-01)", "0014u00002AAAAAAAA", "k1", "", "Nursing"],
      ["hal@held.edu", "Hal", "Hu", "", "Held U", "Pat", "2027-01", 10, "Med: Cohort A (10 students, starts 2027-01)", "0014u00002BBBBBBBB", "k2", "", "Med"]];
    const roRows = exRows.map((f, i) => { const o = {}; api.FY27_OUTREACH_HEADERS.forEach((h) => { o[h] = ""; }); Object.assign(o, { "Status": "Ready", "Contact email": f[0], "First Name": f[1], "Last Name": f[2], "Title": f[3], "Account": f[4], "CSM": f[5], "First start": f[6], "Students expected": f[7], "Cohorts needing a roster": f[8], "Full ID": f[9], "Line Keys": f[10], "Mailbox": f[12] }); return api.FY27_OUTREACH_HEADERS.map((h) => o[h]); });
    const roS = sheets[CFG.SHEETS.ROSTER_OUTREACH]; roS.getLastRow = () => 3; roS.readValues = (r, c, nr, nc) => [api.FY27_OUTREACH_HEADERS].concat(roRows).slice(r - 1, r - 1 + nr).map((x) => x.slice(c - 1, c - 1 + nc));
    sent.length = 0;
    api.FY27_rosterEmailTest();
    assert.strictEqual(sent.length, 2, "a test goes out for each mailbox");
    assert.deepStrictEqual(sent.map((x) => x.user), ["nursing@example.com", "med@example.com"], "sent through the shared inbox itself (delegated access)");
    const raw = Buffer.from(sent[0].payload.raw, "base64url").toString("utf8");
    assert.ok(/^From: nursing@example.com\r\nTo: csm@example.com\r\n/.test(raw) && /Subject: \[TEST\] Roster for Acme College/.test(raw) && !/Bcc:/.test(raw), "test goes to me, marked TEST, without the Salesforce BCC: " + raw.slice(0, 160));
    // delegation refused for med, but med is one of my Send-As addresses: falls back to my own mailbox
    sent.length = 0; fetchPlan.fail["med@example.com"] = true;
    api.FY27_rosterEmailTest();
    assert.deepStrictEqual(sent.map((x) => x.user), ["nursing@example.com", "med@example.com", "me"], "tries the alias route when delegation is refused");
    // refused everywhere: says why, sends nothing it claims
    sent.length = 0; fetchPlan.fail["nursing@example.com"] = true; uiLog.length = 0;
    api.FY27_rosterEmailTest();
    assert.ok(/could NOT send as nursing@example.com.*Delegation denied/.test(uiLog[0]), "the failure and its reason are shown");
    fetchPlan.fail = {};

    // the real send: both clients, marked sent, logged
    const exS = sheets[CFG.SHEETS.SALESLOFT_EXPORT];
    const origBuild = api.FY27_buildSalesloftFile_; // the real builder runs: it reads the Roster Outreach rows above
    sent.length = 0; uiLog.length = 0;
    const lg2 = sheets[CFG.SHEETS.OUTREACH_LOG], lg2W = [], lg2G = lg2.getRange; lg2.getLastRow = () => 1; lg2.getRange = (r, c, nr, nc) => { const x = lg2G(r, c, nr, nc); const sv = x.setValues; x.setValues = function (v) { if (r === 2) lg2W.push(v); return sv.call(this, v); }; return x; };
    const exG = exS.getRange; exS.getRange = (r, c, nr, nc) => { const x = exG(r, c, nr, nc); const sv = x.setValues; x.setValues = function (v) { if (r === 2 && c === 12 && nc === 1) v.forEach((m, i) => { exRows[i][11] = m[0]; }); return sv.call(this, v); }; return x; };
    exS.getLastRow = () => 3; exS.readValues = (r, c, nr, nc) => [api.FY27_SALESLOFT_HEADER].concat(exRows).slice(r - 1, r - 1 + nr).map((x) => x.slice(c - 1, c - 1 + nc));
    api.FY27_rosterEmailSend();
    assert.deepStrictEqual(sent.map((x) => x.user), ["nursing@example.com", "med@example.com"], "each client is emailed from its own inbox");
    assert.ok(/^To: dee@acme.edu/m.test(Buffer.from(sent[0].payload.raw, "base64url").toString("utf8")) && /Bcc: sf@example.com/.test(Buffer.from(sent[0].payload.raw, "base64url").toString("utf8")), "client is the recipient, Salesforce address is BCC'd");
    assert.ok(/2 sent and marked 'Outreach sent'/.test(uiLog[uiLog.length - 1]), "reported: " + uiLog[uiLog.length - 1]);
    assert.strictEqual(lg2W.length, 1, "the Outreach Log got the batch"); assert.strictEqual(lg2W[0].length, 2);
    assert.ok(/Gmail/.test(lg2W[0][0][7]), "batch says Gmail");
    // a failed send is not marked as sent
    exRows.forEach((r) => { r[11] = ""; });
    sent.length = 0; uiLog.length = 0; lg2W.length = 0; fetchPlan.fail["med@example.com"] = true; fetchPlan.fail["me"] = true;
    api.FY27_rosterEmailSend();
    assert.ok(/1 sent and marked/.test(uiLog[uiLog.length - 1]) && /Delegation denied/.test(uiLog[uiLog.length - 1]), "one sent, one failure reported");
    assert.strictEqual(lg2W[0].length, 1, "only the client that went out is logged");
    fetchPlan.fail = {};
  }
  Utilities.formatDate = savedFmt;
}

// dashboard: data tabs + formulas + charts
{
  api.FY27_writeDashboard_(ss, res, [{ "Crosstab Level 2": "NURSING COURSE", "Transaction Date Group": "Mar-26", "Metric value Sales": "1000" }]);
  assert.ok(sheets[CFG.SHEETS.BRIDGE_DATA].writes.length >= 1 && sheets[CFG.SHEETS.DASH_HISTORY].writes.length >= 1, "bridge data and history tabs written");
  assert.ok(sheets[CFG.SHEETS.BRIDGE_DATA].grids.some((g) => g.vals[0] && g.vals[0].indexOf("Product") === 16), "Bridge Data has a Product column (Q), where the Retention by Group drill-down reads it");
  const d = sheets[CFG.SHEETS.DASHBOARD];
  const bdS = sheets[CFG.SHEETS.BRIDGE_DATA];
  assert.ok(bdS.grids.some((g) => g.c === 19 && g.vals[0][0] === "Main account" && g.vals[0][1] === "Logos consolidated into it"), "the consolidated-logo table sits beside the Bridge Data");
  const resL = Object.assign({}, res, { stats: Object.assign({}, res.stats, { logoConsolidations: [{ account: "Cuesta College RN", count: 2 }] }) });
  const ch0 = d.charts, rc0 = d.rangeCalls, fl0 = (d.formulaLog || []).length;
  api.FY27_writeDashboard_(ss, resL, [{ "Crosstab Level 2": "NURSING COURSE", "Transaction Date Group": "Mar-26", "Metric value Sales": "1000" }]);
  assert.ok(sheets[CFG.SHEETS.BRIDGE_DATA].grids.some((g) => g.c === 19 && g.vals.length === 2 && g.vals[1][0] === "Cuesta College RN" && g.vals[1][1] === 2), "its rows come from the merges");
  d.charts = ch0; d.rangeCalls = rc0; d.formulaLog.length = fl0;
  const kv = (d.grids.find((g) => g.r === 5) || { vals: [[]] }).vals;
  assert.strictEqual(kv[0][11], "Unique logos retained", "tile label in L5");
  assert.ok(/consolidated accounts/.test(kv[2][11]) && /account merges/.test(kv[2][11]) && /SUMIF\(/.test(kv[2][11]), "L7 says: N consolidated accounts + M account merges");
  assert.ok(/ROWS\(UNIQUE\(FILTER\('Bridge Data'!\$G\$2:\$G,'Bridge Data'!\$C\$2:\$C="Baseline"/.test(kv[1][11]) && /SUMIF\('Bridge Data'!\$S\$2:\$S,/.test(kv[1][11]) && /P\$2:\$P<>"Yes"/.test(kv[1][11]), "tile counts baseline accounts that are not fully lost, plus the consolidated logos: " + kv[1][11]);
  assert.strictEqual(d.charts, 2, "waterfall and trend charts inserted");
  const fx = (d.formulaLog || []).map((x) => x[2]).join("\n");
  assert.ok(/SUMIFS\('Bridge Data'!\$D:\$D/.test(fx), "bridge amounts are SUMIFS over Bridge Data");
  assert.ok(/QUERY\(/.test(fx) && /Lost logos/.test(fx), "lost logos list is a QUERY");
  const pcH = api.FY27_pendingRows_([]).header, pcLet = (h) => String.fromCharCode(65 + pcH.indexOf(h));
  assert.strictEqual(pcH.indexOf("Parent Account"), 2, "Parent Account sits right after Account Name on the Pending Contracts tab");
  const pcRe = (h) => new RegExp("'Pending Contracts'!\\$" + pcLet(h) + ":\\$" + pcLet(h));
  assert.ok(pcRe("Forecast Month").test(fx) && pcRe("Forecast $ (full)").test(fx) && pcRe("Weighted $").test(fx) && pcRe("Product Group").test(fx) && pcRe("CSM").test(fx) && pcRe("Rating").test(fx),
    "the pending block and KPIs read the Pending Contracts columns by header (month " + pcLet("Forecast Month") + ", full " + pcLet("Forecast $ (full)") + ")");
  assert.ok(/'Pending Contracts'!\$([A-Z])\$2:\$\1/.test(fx) && new RegExp("'Pending Contracts'!\\$" + pcLet("Full ID") + "\\$2:").test(fx), "pending accounts are counted from the Full ID column");
  (d.formulaLog || []).map((x) => x[2]).filter((f) => /QUERY\(/.test(f)).forEach((f) => {
    const rng = /(?:Bridge Data|Pending Contracts)'!\$A:\$([A-Z])/.exec(f);
    const cols = (/\\?"select ([^"]*?) where/.exec(f) || [, ""])[1].match(/\b[A-Z]\b/g) || [];
    assert.ok(rng && cols.every((c) => c <= rng[1]), "QUERY range covers every column it selects: " + f.slice(0, 60));
  });
  const pv = d.writes.filter((w) => w.r === 9 && w.c === 18);
  assert.ok(!d.periodLabels || d.periodLabels.every((l) => !/^[A-Z][a-z]{2} \d{4}$/.test(l)), "month labels are not date-like");
  assert.ok(/UNIQUE\(FILTER/.test(fx), "lost logo count is distinct accounts");
  assert.ok(/\$S\$3/.test(fx) && /VLOOKUP/.test(fx), "period start / end come from the period table");
  // blocks, not cells: the dashboard used to make several hundred separate range calls (each one a round trip to Sheets)
  assert.ok(d.rangeCalls < 110, "dashboard writes in blocks (range calls: " + d.rangeCalls + ")");
  // the drill-down list (G30, six columns wide: G..L) must not run into the pending block, or Sheets shows #REF! ("array result was not expanded")
  const drill = (d.formulaLog || []).filter((f) => f[0] === 30 && f[1] === 7).pop();
  assert.ok(drill, "drill-down formula at G30");
  const drillCols = (/"select ([^"]*?) where/.exec(drill[2]) || [, ""])[1].split(",").length;
  const pendCells = (d.formulaLog || []).filter((f) => f[0] >= 28 && /Pending contracts: |Pending Contracts'!\$A:\$Z/.test(f[2]));
  assert.ok(pendCells.length >= 2 && pendCells.every((f) => f[1] >= 7 + drillCols), "pending block starts right of the drill-down (" + drillCols + " columns): " + pendCells.map((f) => f[1]).join(","));
  // weighted and full-value (not weighted) views, with the actuals: monthly trend columns K..M and a full-value column on the group / CSM tables
  const atTrend = (r, c) => ((d.formulaLog || []).filter((f) => f[0] === r && f[1] === c).pop() || [])[2];
  assert.ok(/Risk weighting/.test(atTrend(74, 11) || ""), "K74: full value = everything except the risk-weighting step");
  assert.ok(/MAX\('Dashboard History'!\$A:\$A\)/.test(atTrend(74, 12) || "") && /SUMIFS\('Dashboard History'!\$C:\$C/.test(atTrend(74, 12) || ""), "L74: this year's actual, blank until the month has booked");
  assert.ok(/^=IF\(L74=""/.test(atTrend(74, 13) || ""), "M74: actual less weighted forecast, only for booked months");
  assert.ok(/Risk weighting/.test(atTrend(91, 9) || atTrend(92, 9) || atTrend(93, 9) || ""), "group table has a full-value column (I)");
  // the block-written formulas still land in the right cells
  const at = (r, c) => { const hit = (d.formulaLog || []).filter((f) => f[0] === r && f[1] === c).pop(); return hit ? hit[2] : undefined; };
  assert.ok(/^=SUMIFS\('Bridge Data'!\$D:\$D,'Bridge Data'!\$C:\$C,\$A11,/.test(at(11, 2)), "B11: baseline step sums its own label");
  // the KPI tiles show the weighted and the full-value (unweighted) forecast side by side, each reading its own bridge row
  const kpiRow = (c) => { const hit = (d.formulaLog || []).filter((f) => f[0] === 6 && f[1] === c).pop(); const w = d.writes.filter((x) => x.r === 6 && x.c === c).pop(); return hit ? hit[2] : (w && w.v); };
  const dRef = /^=B(\d+)$/.exec(String(kpiRow(4) || "")), cF = String(kpiRow(3) || "");
  assert.ok(dRef, "D6 full value reads one bridge row");
  assert.ok(new RegExp("^=B" + dRef[1] + "\\+SUMIFS\\('Bridge Data'!\\$D:\\$D,'Bridge Data'!\\$C:\\$C,\"Risk weighting\",").test(cF) && !/\$S\$7/.test(cF), "C6 weighted = the full-value row + the risk-weighting step, whatever the Amounts picker says");
  // Amounts picker (J3): Unweighted leaves the risk-weighting step out of every bridge sum via the helper S7
  assert.strictEqual(d.cells["3,9"], "Amounts", "Amounts picker label");
  assert.strictEqual(d.cells["3,10"], "Weighted", "Amounts picker starts on Weighted");
  assert.ok(/^=IF\(\$J\$3="Unweighted","Risk weighting","\(none\)"\)$/.test(at(7, 19) || ""), "S7 = the step to leave out");
  assert.ok(/'Bridge Data'!\$C:\$C,"<>"&\$S\$7/.test(at(11, 2) || ""), "bridge sums follow the Amounts picker");
  assert.ok(/<>"&\$S\$7/.test(atTrend(74, 3) || "") && /<>"&\$S\$7/.test(atTrend(92, 3) || atTrend(93, 3) || atTrend(94, 3) || ""), "trend and group tables follow the Amounts picker");
  assert.strictEqual(at(11, 3), "=B11", "C11: running total starts at the baseline");
  assert.strictEqual(at(12, 3), "=C11+B12", "C12: running total adds the step");
  assert.strictEqual(at(12, 4), "=MIN(C11,C12)", "D12: waterfall base");
  assert.strictEqual(at(12, 6), "=MAX(B12,0)", "F12: increase");
  assert.strictEqual(at(12, 7), "=MAX(-B12,0)", "G12: decrease");
  assert.ok(/^=C\d+$/.test(at(24, 2)) || /^=C\d+$/.test(at(23, 2)), "a subtotal row repeats the running total");
  assert.ok(/^=SUMIFS\('Bridge Data'!\$D:\$D,'Bridge Data'!\$C:\$C,"Baseline",'Bridge Data'!\$A:\$A,\$A74,/.test(at(74, 2)), "B74: month baseline");
  assert.strictEqual(at(74, 5), '=IFERROR((C74-F74)/B74,"")', "E74: net retention");
  assert.strictEqual(at(85, 6).indexOf("=SUMIFS("), 0, "F85: last month new sales");
  assert.strictEqual(at(86, 2), "=SUM(B74:B85)", "B86: total row");
  assert.strictEqual(at(86, 10), "=SUM(J74:J85)", "J86: total row");
  assert.ok(/^=IFERROR\(\(C86-F86\)\/B86/.test(at(86, 5)), "E86: net retention of the year");
  assert.ok(/UNIQUE\(FILTER/.test(at(91, 6)) && /\$A91/.test(at(91, 6)), "F91: first product group row counts its lost accounts");
  assert.ok(/-SUMIFS\(/.test(at(91, 8)), "H91: lost $ is negated baseline");
  assert.strictEqual(at(6, 1), "=B11", "A6: baseline KPI");
  assert.ok(/^=B23\+SUMIFS\('Bridge Data'!\$D:\$D,'Bridge Data'!\$C:\$C,"Risk weighting",/.test(at(6, 3)), "C6: weighted forecast KPI (full-value row + risk weighting, independent of the Amounts picker)");
  assert.strictEqual(at(6, 4), "=B23", "D6: full-value KPI");
  assert.ok(/of baseline on lost lines/.test(at(7, 13)), "M7: lost-lines note");
}


// prior-year loss check: list tab created, check tab written, notes survive a rebuild
{
  const listSh = api.FY27_ensurePriorLossSheet_();
  assert.ok(listSh.writes.length >= 1 && sheets[CFG.SHEETS.PRIOR_LOSS_LIST], "the Prior Loss List tab is created with a header row");
  const lossRows = [{ "Account Name": "Kellogg Community College", "Baseline Amount": "1,000", "Latest Comment": "Notice given", "Outreach Status": "Lost", "Q3 First Loss": "Q3 First Loss" },
    { "Account Name": "Gone Inc", "Baseline Amount": "500", "Latest Comment": "", "Outreach Status": "Lost", "Q3 First Loss": "" }];
  const lines = [{ accountName: "Kellogg Community College", baselineAmount: 5000, forecastAmount: 5000, weightedAmount: 4000, rating: "Gray", csm: "Pat" }];
  api.FY27_writePriorLossCheck_(ss, lossRows, lines);
  const ck = sheets[CFG.SHEETS.PRIOR_LOSS_CHECK];
  assert.ok(ck.writes.length >= 1, "check tab written (setValues dimensions are enforced by the fake sheet)");
  // second build: the user typed a note on the Kellogg row; it is read back and the row becomes Reviewed (the summary row says so)
  ck.getLastRow = () => 7; ck.getLastColumn = () => 13;
  ck.readValues = () => [["Prior-year loss check"], [], [], [],
    ["Status", "Account", "", "", "", "", "", "", "", "", "", "", "Review note"],
    ["Still forecasting - check", "Kellogg Community College", "", "", "", "", "", "", "", "", "", "", "Renewed, CSM confirmed"],
    ["Not in FY27 baseline", "Gone Inc", "", "", "", "", "", "", "", "", "", "", ""]];
  const captured = [];
  const origGet = ck.getRange;
  ck.getRange = (...a) => { const g = origGet(...a); const sv = g.setValues; g.setValues = function (v) { captured.push(v); return sv.call(g, v); }; return g; };
  api.FY27_writePriorLossCheck_(ss, lossRows, lines);
  const grid = captured.find((v) => v.length >= 6);
  assert.ok(grid, "the grid was written");
  const hdr = grid[4], kel = grid.find((r) => r[1] === "Kellogg Community College"), gone = grid.find((r) => r[1] === "Gone Inc");
  assert.strictEqual(hdr[0], "Status"); assert.strictEqual(hdr[12], "Review note");
  assert.strictEqual(kel[0], "Reviewed", "a typed note survives the rebuild and marks the row reviewed");
  assert.strictEqual(kel[12], "Renewed, CSM confirmed");
  assert.strictEqual(gone[0], "Not in FY27 baseline");
  assert.ok(/1 reviewed/.test(grid[2][0]), "summary line counts it: " + grid[2][0]);
  ck.readValues = () => [[""]];
  captured.length = 0;
  api.FY27_writePriorLossCheck_(ss, [], lines);   // empty list: a pointer to the paste tab, no throw
  assert.ok(/Paste last year/.test(captured.find((v) => v.length >= 5)[2][0]));
}

// Q4 Overlap Check tab
{
  const row = (o) => Object.assign({ status: "Q4 order still open", strength: "Same dollars", csm: "Pat", account: "Washburn University - DNP Program", productGroup: "IHUMAN", productName: "IHP Grad Cases", month: "2027-01", amount: 3000, weighted: 1650,
    category: "At Risk", cohorts: "Spring 2027", q4Forecast: "Dec-26 iHP Traditional & OSCE Cases $3,135 (Expected)", q4ForecastAmount: 3135, q4Original: "Dec-26 $3,135", q4OriginalAmount: 3135, what: "Tag it.", fullId: "0014u000025P8YnAAK", key: "k1" }, o);
  const overlap = { rows: [row({}), row({ key: "k2", status: "Q4 order already booked" }), row({ key: "k3", status: "Only in the original Q4 baseline", q4Forecast: "", q4ForecastAmount: 0 })],
    byStatus: { "Q4 order still open": { n: 1, value: 3000 }, "Q4 order already booked": { n: 1, value: 3000 }, "Only in the original Q4 baseline": { n: 1, value: 3000 } } };
  const sh = api.FY27_writeQ4Overlap_(ss, overlap, true);
  const g = sheets[CFG.SHEETS.Q4_OVERLAP].grids[0];
  assert.strictEqual(g.vals.length, 4, "header + 3 lines"); assert.deepStrictEqual(g.vals[0].slice(0, 2), ["Check", "Dollars"]); assert.strictEqual(g.vals[1][3], "Washburn University - DNP Program");
  assert.ok(g.vals.slice(1).every((r) => r.length === g.vals[0].length), "every row as wide as the header");
  assert.ok(g.vals.slice(1).every((r) => r.every((v) => typeof v !== "string" || v[0] !== "=")), "plain values only: no cell can be read as a formula");
  assert.ok(sheets[CFG.SHEETS.Q4_OVERLAP].filterCreated && sheets[CFG.SHEETS.Q4_OVERLAP].protections.length >= 1, "filter and protection");
  api.FY27_writeQ4Overlap_(ss, { rows: [], byStatus: {} }, true);
  assert.ok(/No early-2027 OTC line/.test(sheets[CFG.SHEETS.Q4_OVERLAP].cells["1,1"]), "nothing found: one line");
  api.FY27_writeQ4Overlap_(ss, { rows: [], byStatus: {} }, false);
  assert.ok(/Nothing to compare with/.test(sheets[CFG.SHEETS.Q4_OVERLAP].cells["1,1"]), "no reference tabs: says what to add");
  api.FY27_writeQ4Overlap_(ss, undefined, true);   // never throws on a missing result
}

// OTC 2 Check tab
{
  const rv = (o) => Object.assign({ type: "Missing orders", school: "Fort Hays State University", contractId: "6512", bookingId: "PO-2604-0052152", account: "Fort Hays State University", fullId: "0014u000025P6EG", suggested: "", how: "Contract ID is in the main OTC tab",
    orders: 12, added: 12, held: 0, students: 240, amount: 47760, first: "2026-09", last: "2028-04", status: "Added", why: "", typedId: "", move: "" }, o);
  const o2 = { stats: { raw: 18660, considered: 10368, alreadyThere: 9813, added: 12, addedValue: 47760, held: 3, heldValue: 900, conflicts: 1, moved: 0, movedRows: 0 },
    review: [rv({ type: "Contract owner differs", school: "Fort Hays State University", account: "University of Maine - Orono", fullId: "0014u000025P6Pu", suggested: "0014u000025P6EG", status: "Check", why: "The raw export puts this contract under Fort Hays.", move: "Yes", orders: 26, added: 0 }),
      rv({ status: "Needs Full ID", school: "TCAT - Dickson", contractId: "6717", fullId: "", added: 0, held: 45, typedId: "0014u000025PZZZ", why: "No account with this name: type the Full ID" }), rv({})] };
  api.FY27_writeOtc2Check_(ss, o2, "OTC Raw Export - 12.23.26");
  const sh = sheets[CFG.SHEETS.OTC2_CHECK], g = sh.grids[0];
  assert.deepStrictEqual(g.vals[0], api.FY27_OTC2_HEADER); assert.strictEqual(g.vals.length, 4);
  assert.ok(g.vals.every((r) => r.length === api.FY27_OTC2_HEADER.length), "every row as wide as the header");
  const H = api.FY27_OTC2_HEADER, yourId = H.indexOf("Your Full ID"), moveC = H.indexOf("Move?");
  assert.strictEqual(g.vals[1][moveC], "Yes", "a typed Yes is written back"); assert.strictEqual(g.vals[2][yourId], "0014u000025PZZZ", "a typed Full ID is written back");
  assert.ok(g.vals.slice(1).every((r) => r.every((v) => typeof v !== "string" || v[0] !== "=")), "plain values only");
  assert.ok(sh.filterCreated, "filter");
  api.FY27_writeOtc2Check_(ss, { stats: o2.stats, review: [] }, "OTC Raw Export - 12.23.26");
  assert.ok(/has nothing the main OTC tab is missing/.test(sheets[CFG.SHEETS.OTC2_CHECK].cells["1,1"]));
  api.FY27_writeOtc2Check_(ss, undefined, "x");   // never throws on a missing result
}

assert.ok(sheets[CFG.SHEETS.OVERRIDES].writes.length >= 1, "overrides header written");
assert.ok(sheets[CFG.SHEETS.FORECAST].writes.length >= 1);
assert.ok(sheets[CFG.SHEETS.REVIEW].writes.length >= 1);
assert.ok(sheets[CFG.SHEETS.BT_SUMMARY].writes.length >= 1);
assert.ok(sheets[CFG.SHEETS.BT_ALL].writes.length >= 1);
console.log("all writer tests passed");
