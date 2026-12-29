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
