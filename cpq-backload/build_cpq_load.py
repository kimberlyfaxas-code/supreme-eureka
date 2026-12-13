#!/usr/bin/env python3
"""
build_cpq_load.py  -  Salesforce CPQ back-load generator for the Health business (Nursing / iHuman / Med / Allied).

WHAT IT DOES
  Turns three things you already have into Data-Loader-ready CPQ load files:
    1. The Salesforce opp report            (existing Closed/Won opps = the "master" contracts)
    2. OTC order data                       (the FY27 forecast 'OTC Review' tab, and/or the full 'otc_rerun' export)
    3. (optional) a manual CV spreadsheet   (cohort x billing-month grid someone keeps by hand)
  and produces, per master contract:
    - the MASTER quote: one primary CPQ quote on the existing Closed/Won opp whose lines reproduce every billing
      period (billed history + scheduled), i.e. it "reflects the terms" of the order form
    - one BILLING-PERIOD opportunity per scheduled billing month (the out-years / terms), each with its own
      primary quote and one line per cohort, so Salesforce can be forecast from directly (no CV needed)

  It never guesses silently: anything it cannot place goes to 99_Exceptions.csv with a reason.

USAGE (pilot)
  python3 build_cpq_load.py \
      --opp-report  <CPQ_Opp_Load_Report.csv> \
      --otc-review  <export of FY27 'OTC Review' tab>.csv \
      --cv "<CV.xlsx>::Sheet2::Colorado State University - Pueblo" \
      --out pilot_output --as-of 2026-12-13

  Full run: add --otc-rerun <otc_rerun_*.csv> (all contracts, history + out-years) and --csm-forecast <CSM Forecast tab>.csv

ALL SALESFORCE API NAMES live in the FIELDS / SPEC blocks below. Standard CPQ (SBQQ__) names are the managed-package
names; fields marked NEW must be created, fields marked EXISTING are inferred from the opp-report column labels and
must be confirmed by the CPQ admin. Nothing here has been run against your org.
"""
import argparse, csv, hashlib, math, os, re, sys, json
from collections import defaultdict, Counter
from datetime import date, datetime
import calendar

# ----------------------------------------------------------------------------------------------
# CONFIG  (admin: change here, not in the logic)
# ----------------------------------------------------------------------------------------------
CFG = dict(
    record_type="Kaplan Opportunity",
    stage_scheduled="Scheduled - Awaiting Roster",   # NEW picklist value - confirm / rename
    stage_won="Closed/Won",
    classification_billing="Scheduled Billing",       # NEW picklist value on Classification - keeps these out of New/Renewal stats
    quote_status="Approved",                          # confirm against your quote-status picklist
    payment_terms="Net 30",
    include_predicted=False,   # 'Additional predicted cohort' rows are forecast-engine guesses, not contract data
    include_not_expected=True, # load OTC-backed lines the forecast marks Not Expected (weight 0) so nothing is lost
    access_tail_months=3,      # order forms: final-term learners keep access 3 months beyond graduation month
    roster_due_day=14,         # NCLEX order form: roster due the 14th of the first month of each academic term
    opp_name_max=120,
)

# opp Classification values that are NOT contracts (e.g. "Marian University All Campuses April 2026 Reporting Opp")
NOT_A_MASTER = {"Retention"}

# rating -> forecast weight, taken from the FY27 forecast guide (Dec 8 / Dec 9)
RATING_WEIGHT = {"Green": 100, "Yellow": 80, "Red": 25, "Gray": 45, "Black": 0}

# ----------------------------------------------------------------------------------------------
# Output column specs:  (column header, status, description)
#   status: STD = Salesforce standard, CPQ = Salesforce CPQ (SBQQ__) managed field,
#           EXISTING = custom field seen on the opp report (API name inferred - CONFIRM),
#           NEW = custom field to create
# ----------------------------------------------------------------------------------------------
SPEC = {
 "01_Opportunity_MasterUpdate": [   # UPDATE existing Closed/Won opps (by Id). Never overwrites a populated value.
  ("Id","STD","Existing opp Id from the opp report"),
  ("External_Id__c","NEW","Text(40) External ID, unique. 'OPP-'+15-char Id. Lets later loads reference the opp without Ids"),
  ("Opportunity_Role__c","NEW","Picklist: Master | Billing Period.  Forecast reports filter Role = Billing Period; bookings reports use Master"),
  ("Billing_Model__c","NEW","Picklist: Per Learner Per Term | Per Student Per Cohort | Flat Fee | PAYGO  (see design guide s.3)"),
  ("Order_Form_Template__c","NEW","Picklist: Nursing Integrated Curriculum | NCLEX Institution Pay | Med Flat Fee | Med PAYGO"),
  ("Contract_Years_Total__c","NEW","Number: years in the order-form term (month arithmetic, see guide)"),
  ("Contract_Value_TCV__c","NEW","Currency: sum of every billing-period line on the master quote (billed + scheduled)"),
  ("OTC_Booking_Id__c","NEW","Text: OTC booking_id (PO-yymm-nnnnnnn) when the OTC rerun export is supplied"),
  ("OTC_Contract_Id__c","NEW","Text: OTC contract_id when the OTC rerun export is supplied"),
  ("Schedule_Coverage__c","NEW","Picklist: Full history + out-years | FY27 forecast lines only | None"),
  ("Match_Method__c","NEW","Text: how the OTC lines were tied to this opp (exact name / account+date window) - audit only"),
 ],
 "02_Opportunity_BillingPeriod_Insert": [
  ("External_Id__c","NEW","BP-<master ext id>-<YYYYMM>-<family>. Deterministic so the load can be re-run as an upsert"),
  ("RecordType.Name","STD","Kaplan Opportunity"),
  ("AccountId","STD","From OTC 'Full ID' (15/18 char). The opp report has no Account Id column - see exceptions"),
  ("Name","STD","<Account> - <family> - <Mon YYYY> billing (Y# of N, T# of K)"),
  ("StageName","STD","CFG stage_scheduled (confirm picklist)"),
  ("CloseDate","STD","First day of the billing month (= OTC order_estimated_start_date, the month the forecast uses)"),
  ("Amount","STD","Sum of cohort lines; CPQ re-syncs it from the primary quote once the quote calculates"),
  ("Type","STD","Copied from master"),
  ("Classification__c","EXISTING","'Scheduled Billing' (new value) so these never inflate New / Renewal counts"),
  ("Opportunity_Role__c","NEW","Billing Period"),
  ("Parent_Opportunity__r.External_Id__c","NEW","Lookup(Opportunity) to the master. Blank + exception when no master can be matched"),
  ("Access_Start_Date__c","EXISTING","Earliest line access start in the period"),
  ("Access_End_Date__c","EXISTING","Latest line access end (graduation month + 3 months where derivable)"),
  ("Customer_Type__c","EXISTING","Copied from master ('Institution Pay' normalised to 'Institutional Pay')"),
  ("Deal_Type__c","EXISTING","Copied from master"),
  ("Payment_Terms__c","EXISTING","Copied from master (all NET 30 today)"),
  ("Rating__c","EXISTING","Account health rating copied from master"),
  ("Billing_Model__c","NEW","See master"),
  ("Billing_Month__c","NEW","Date (1st of month)"),
  ("Contract_Year__c","NEW","Number: which contract year this period falls in"),
  ("Term_In_Year__c","NEW","Number: 1..K, rank of this billing month within its contract year"),
  ("Terms_In_Year__c","NEW","Number: K, billing months in that contract year"),
  ("Forecast_Category_FY__c","NEW","Captured | Expected | At Risk | Pending Contract | Not Expected (same five as the FY27 forecast)"),
  ("Forecast_Weight_Pct__c","NEW","Percent: 100 Expected/Captured; rating-based for Pending Contract; 0 Not Expected"),
  ("Roster_Stage__c","NEW","Not started | Outreach sent | In progress | Received - held | Submitted | Not needed"),
  ("Forecast_Source__c","NEW","OTC Review | OTC rerun | CV"),
  ("OTC_Order_Ids__c","NEW","Long text: OTC order ids behind the period (rerun export only)"),
 ],
 "03_Quote_Insert": [
  ("External_Id__c","NEW","Q-<opp external id>"),
  ("SBQQ__Opportunity2__r.External_Id__c","CPQ","Parent opp (master or billing period)"),
  ("SBQQ__Account__c","CPQ","Account Id when known; CPQ defaults it from the opp when blank"),
  ("SBQQ__Primary__c","CPQ","TRUE"),
  ("SBQQ__Type__c","CPQ","Quote"),
  ("SBQQ__Status__c","CPQ","CFG quote_status"),
  ("SBQQ__StartDate__c","CPQ","Master: order-form start. Period: first line access start"),
  ("SBQQ__EndDate__c","CPQ","Master: order-form end. Period: last line access end"),
  ("SBQQ__SubscriptionTerm__c","CPQ","Months between start and end (inclusive, rounded up)"),
  ("SBQQ__PaymentTerms__c","CPQ","Net 30"),
  ("Billing_Model__c","NEW","See master opp"),
  ("Order_Form_Template__c","NEW","Which of the four order forms this quote prints on"),
  ("Fee_Payer__c","NEW","Customer | Student | Hybrid (from Customer Type: Institutional Pay / Student Pay / Hybrid)"),
  ("Final_Roster_Due_Day__c","NEW","14 on the NCLEX order form (roster due the 14th of the first month of each academic term)"),
  ("Final_Term_Access_Tail_Months__c","NEW","3 (access continues 3 months past graduation month)"),
  ("Academic_Terms_Text__c","NEW","Text from the order form, e.g. 'Fall Aug-Dec; Spring Jan-May; Summer Jun-Jul'. NOT derivable from OTC - collect per customer"),
 ],
 "04_QuoteLine_Insert": [
  ("External_Id__c","NEW","QL-<hash of quote + month + product + cohort + price>; stable across re-runs"),
  ("SBQQ__Quote__r.External_Id__c","CPQ","Parent quote"),
  ("SBQQ__Product__r.ProductCode","CPQ","Proposed ProductCode from product_mapping.csv - admin aligns to the real catalog"),
  ("SBQQ__Quantity__c","CPQ","Learners (est. until the roster is final)"),
  ("SBQQ__SpecialPrice__c","CPQ","Per-learner price from OTC (derived from the exact OTC amount / learners)"),
  ("SBQQ__SpecialPriceType__c","CPQ","Custom"),
  ("SBQQ__StartDate__c","CPQ","Access start (billing month)"),
  ("SBQQ__EndDate__c","CPQ","Access end (graduation + tail, or billing month + access months)"),
  ("Cohort_Name__c","NEW","OTC cohort_name, e.g. 'May 2028 BSN'"),
  ("Cohort_Code__c","NEW","OTC cohort_code, e.g. ODFA28038"),
  ("Program__c","NEW","Parsed token: BSN, ABSN, ADN, LPN to RN, PN ..."),
  ("Graduation_Month__c","NEW","Date parsed from the cohort name (suspect years are flagged)"),
  ("Academic_Term_Label__c","NEW","Spring/Summer/Fall derived from billing month on a default calendar - overwrite with the customer's terms"),
  ("Billing_Month__c","NEW","Date"),
  ("Line_Status__c","NEW","Billed | Scheduled | Pending Contract | Not Expected"),
  ("Line_Source__c","NEW","OTC Review | OTC rerun | CV (CV-only lines are unverified)"),
  ("OTC_Order_Id__c","NEW","OTC order_id (rerun export only)"),
  ("OTC_Product_Name__c","NEW","Original OTC product_name (keeps access-length variant, e.g. 'Enrichment/Inst 10 Month')"),
  ("Access_Months__c","NEW","Number parsed from OTC product name (the 4/5/6/7/8/10/12-month variants are ONE CPQ product)"),
  ("Billing_Period_Opportunity__r.External_Id__c","NEW","Master-quote lines only: the billing-period opp that carries this period"),
  ("Cohort_Names_Rollup__c","NEW","Master-quote lines only: cohorts included in this period line"),
  ("OTC_Amount__c","NEW","Currency: exact OTC amount, kept for reconciliation (price x qty can differ by cents)"),
 ],
 "05_ContractedPrice_Insert": [
  ("SBQQ__Account__c","CPQ","Account Id"),
  ("SBQQ__Product__r.ProductCode","CPQ","Proposed ProductCode"),
  ("SBQQ__Price__c","CPQ","Per-learner price (emitted only when one price applies; otherwise see exceptions)"),
  ("SBQQ__EffectiveDate__c","CPQ","First billing month on the master"),
  ("SBQQ__ExpirationDate__c","CPQ","Master access end"),
  ("Source_Opportunity__r.External_Id__c","NEW","Master opp (audit)"),
 ],
}

MON = {m.lower(): i for i, m in enumerate(calendar.month_abbr) if m}
MON.update({m.lower(): i for i, m in enumerate(calendar.month_name) if m})
MON["sept"] = 9

# ----------------------------------------------------------------------------------------------
# small helpers
# ----------------------------------------------------------------------------------------------
def first_of(d):  return date(d.year, d.month, 1)
def eom(d):       return date(d.year, d.month, calendar.monthrange(d.year, d.month)[1])
def add_months(d, n):
    m = d.month - 1 + n
    return date(d.year + m // 12, m % 12 + 1, 1)
def months_between(a, b):  # whole-month difference b - a (month granularity)
    return (b.year - a.year) * 12 + (b.month - a.month)
def iso(d):       return d.isoformat() if d else ""
def money(x):
    if x is None: return None
    if isinstance(x, (int, float)): return float(x)
    s = str(x).replace("$", "").replace(",", "").strip()
    if s in ("", "-"): return None
    try: return float(s)
    except ValueError: return None
def norm_name(s):
    s = (s or "").lower().replace("&", " and ")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()
def parse_date(x):
    """m/d/Y, Y-m-d, Y-m, 'Feb-27', datetime -> date or None"""
    if x is None or x == "": return None
    if isinstance(x, datetime): return x.date()
    if isinstance(x, date): return x
    s = str(x).strip()
    for fmt in ("%m/%d/%Y", "%Y-%m-%d", "%Y-%m", "%m/%d/%y", "%b-%y", "%B-%y", "%b %Y", "%B %Y"):
        try: return datetime.strptime(s, fmt).date()
        except ValueError: pass
    return None
def sha(*parts): return hashlib.sha1("|".join(str(p) for p in parts).encode()).hexdigest()[:12]
def fix_year(d):
    """CV typos like 2424 / 2727 -> 2024 / 2027. Returns (date, repaired?)"""
    if d.year > 2100: return d.replace(year=2000 + d.year % 100), True
    return d, False

# ----------------------------------------------------------------------------------------------
# product / cohort classification
# ----------------------------------------------------------------------------------------------
FAMILY_CODE = {"NURSING COURSE": "NUR", "IHUMAN": "IHP", "MED COURSE": "MED", "ALLIED HEALTH": "ALH"}
FAMILY_SHORT = {"NUR": "NCLEX / Nursing", "IHP": "i-Human", "MED": "Med", "ALH": "Allied Health"}

def classify_product(raw, group):
    """-> dict(family, cpq_name, code, access_months, billing_model, confidence, rule)"""
    r = (raw or "").strip(); g = (group or "").upper()
    rn_pn = "PN" if re.search(r"\bPN\b", r, re.I) else "RN"
    am = None
    m = re.search(r"(\d+)\s*Month", r, re.I)
    if m: am = int(m.group(1))
    def out(fam, name, code, bm, conf, rule): return dict(family=fam, cpq_name=name, code=code, access_months=am,
                                                          billing_model=bm, confidence=conf, rule=rule)
    if g == "IHUMAN" or re.match(r"i-?hp|ihuman|i-human", r, re.I):
        if re.search(r"une", r, re.I):  return out("IHP", "i-Human Patients - UNE Cases", "IHP-UNE", "Per Learner Per Term", "high", "iHP UNE")
        if re.search(r"grad", r, re.I): return out("IHP", "i-Human Patients - Grad Cases", "IHP-GRAD", "Per Learner Per Term", "high", "iHP Grad")
        return out("IHP", "i-Human Patients - Traditional Cases", "IHP-TRAD", "Per Learner Per Term", "medium", "iHP default")
    if g == "MED COURSE" or re.search(r"usmle|step\s?[123]|inbde", r, re.I):
        s = re.search(r"step\s?([123])", r, re.I)
        step = s.group(1) if s else "X"
        return out("MED", f"USMLE Step {step} - Institutional", f"MED-USMLE{step}-INST", "Flat Fee or PAYGO (decide per order form)", "medium", "USMLE")
    if re.search(r"curriculum plus", r, re.I):
        return out("NUR", f"NCLEX {rn_pn} Curriculum Plus", f"NUR-{rn_pn}-CPLUS", "Per Learner Per Term", "high", "Curriculum Plus")
    if re.search(r"total prep", r, re.I):
        return out("NUR", f"NCLEX {rn_pn} Total Prep", f"NUR-{rn_pn}-TOTALPREP", "Per Student Per Cohort", "high", "Total Prep")
    if re.search(r"single test", r, re.I):
        return out("NUR", f"NCLEX {rn_pn} Single Test (CAT)", f"NUR-{rn_pn}-SINGLETEST", "Per Student Per Cohort", "high", "Single Test")
    if re.search(r"prep ?select|enrichment/inst", r, re.I):
        return out("NUR", f"NCLEX {rn_pn} Prep Select", f"NUR-{rn_pn}-PREPSELECT", "Per Student Per Cohort", "high", "Prep Select / Enrichment-Inst")
    if re.search(r"deluxe|\bcomplete\b|\bit\b", r, re.I):
        return out("NUR", f"NCLEX {rn_pn} Complete", f"NUR-{rn_pn}-COMPLETE", "Per Student Per Cohort", "high", "Complete / IT Deluxe")
    if re.search(r"essentials", r, re.I):
        return out("NUR", f"NCLEX {rn_pn} Essentials", f"NUR-{rn_pn}-ESSENTIALS", "Per Student Per Cohort", "medium", "Essentials")
    fam = FAMILY_CODE.get(g, "NUR")
    return out(fam, f"UNMAPPED: {r}", "UNMAPPED", "Unknown", "none", "no rule")

PROGRAM_RE = re.compile(r"\b(ABSN|OBSN|BSN|ADN|ASN|LPN to (?:RN|BSN)|MSN|DNP|PN|RN|MUAC|Trad(?:itional)?|Accelerated)\b", re.I)
def parse_program(cohort_name):
    m = PROGRAM_RE.search(cohort_name or "")
    return m.group(1).upper() if m else ""
GRAD_RE = re.compile(r"(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{4})", re.I)
def parse_grad(cohort_name):
    m = GRAD_RE.search(cohort_name or "")
    if not m: return None
    return date(int(m.group(2)), MON[m.group(1).lower()], 1)
def term_label(d):
    if d.month <= 5: return f"Spring {d.year}"
    if d.month <= 7: return f"Summer {d.year}"
    return f"Fall {d.year}"

def family_from_opp_name(name):
    n = (name or "").lower()
    if re.search(r"ihp|ihuman|i-human", n): return "IHP"
    if re.search(r"usmle|step ?[123]|inbde|\bmed\b", n): return "MED"
    return "NUR"

def order_form_template(model, family, customer_type):
    if family == "MED":  return "Med Flat Fee" if "flat" in (model or "").lower() else "Med PAYGO"
    if model == "Per Learner Per Term": return "Nursing Integrated Curriculum"
    return "NCLEX Institution Pay"
def fee_payer(ct):
    ct = (ct or "").lower()
    if "student" in ct: return "Student"
    if "hybrid" in ct:  return "Hybrid"
    if ct: return "Customer"
    return ""

# ----------------------------------------------------------------------------------------------
# readers
# ----------------------------------------------------------------------------------------------
def read_csv_any(path):
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            with open(path, newline="", encoding=enc) as f:
                return list(csv.DictReader(f))
        except UnicodeDecodeError:
            continue
    raise SystemExit(f"cannot decode {path}")

def read_opps(path):
    rows = read_csv_any(path); out = []
    for r in rows:
        ct = r["Customer Type"].strip()
        if ct == "Institution Pay": ct = "Institutional Pay"
        out.append(dict(
            id=r["Opportunity ID"].strip(), account=r["Account Name"].strip(), name=r["Opportunity Name"].strip(),
            close=parse_date(r["Close Date"]), cls=r["Classification"].strip(), start=parse_date(r["Access Start Date"]),
            end=parse_date(r["Access End Date"]), stage=r["Stage"].strip(), type=r["Type"].strip(),
            annual=money(r["Annual Amount"]), customer_type=ct, deal_type=r["Deal Type"].strip(),
            payment_terms=r["Payment Terms"].strip(), rating=r["Rating"].strip(), family=family_from_opp_name(r["Opportunity Name"])))
    return out

def mk_line(**k):
    base = dict(src="", account_id="", account_name="", group="", product_raw="", cohort="", cohort_code="", billing_month=None,
                students=None, price=None, amount=None, status="", booking_id="", contract_id="", contract_start=None,
                contract_end=None, order_id="", access_end=None, how="", opp_name="", predicted=False, booked_early=False,
                not_expected=False, program_hint="", ref="")
    base.update(k); return base

def read_otc_review(path):
    """FY27 forecast workbook, tab 'OTC Review'."""
    lines = []
    for i, r in enumerate(read_csv_any(path), start=2):
        key = r.get("OTC Key", "") or ""
        kp = key.split("|")
        bm = None; exact = None
        if len(kp) >= 4:
            bm = parse_date(kp[2]); exact = money(kp[3])
        if not bm: bm = parse_date(r.get("Start Month"))
        if bm: bm = first_of(bm)
        stu = money(r.get("Est. Students"))
        amt = exact if exact is not None else money(r.get("Total $"))
        how = (r.get("How it is used") or "").strip()
        lines.append(mk_line(
            src="OTC Review", account_id=(r.get("Full ID") or "").strip(), account_name=r["Account"].strip(), group=r["Product Group"].strip(),
            product_raw=r["Product"].strip(), cohort=r["Cohort"].strip(), cohort_code=(r.get("Cohort Code") or "").strip(),
            billing_month=bm, students=stu, price=money(r.get("Price Per Student")), amount=amt, status=(r.get("OTC Status") or "").strip(),
            order_id=(r.get("Order ID") or "").strip(), how=how,
            predicted=how.lower().startswith("additional predicted cohort"),
            booked_early=("booked early" in how.lower()),
            not_expected=("not expected" in how.lower()), ref=f"OTC Review row {i}"))
    return lines

def read_otc_rerun(path):
    """Full OTC export (43 columns, one row per order x enrollment line)."""
    lines = []
    for i, r in enumerate(read_csv_any(path), start=2):
        est = parse_date(r.get("order_estimated_start_date")); act = parse_date(r.get("order_actual_start_date"))
        bm = first_of(act or est) if (act or est) else None
        status = (r.get("order_status") or "").strip()
        stu = money(r.get("order_enrollment_final")) if status == "Complete" else None
        if stu is None: stu = money(r.get("order_enrollment_billable")) or money(r.get("order_enrollment_estimate"))
        price = money(r.get("order_price")); amt = money(r.get("order_total"))
        if amt is None and stu is not None and price is not None: amt = stu * price
        lines.append(mk_line(
            src="OTC rerun", account_id=(r.get("account_business_org_id") or "").strip(), account_name=(r.get("account_name") or "").strip(),
            group=(r.get("reporting_group") or "").strip(), product_raw=(r.get("product_name") or "").strip(),
            cohort=(r.get("cohort_name") or "").strip(), cohort_code=(r.get("cohort_code") or "").strip(), billing_month=bm,
            students=stu, price=price, amount=amt, status=status, booking_id=(r.get("booking_id") or "").strip(),
            contract_id=(r.get("contract_id") or "").strip(), contract_start=parse_date(r.get("contract_start_date")),
            contract_end=parse_date(r.get("contract_end_date")), order_id=(r.get("order_id") or "").strip(),
            access_end=parse_date(r.get("order_estimated_end_date")), opp_name=(r.get("opportunity_name") or "").strip(),
            ref=f"OTC rerun row {i}"))
    return lines

def read_cv(spec, exceptions):
    """spec = 'file.xlsx::Sheet::Account Name'. Parses the 'cohort columns x billing-month rows' layout used by the sample CV."""
    import openpyxl, warnings
    warnings.filterwarnings("ignore")
    path, sheet, account = spec.split("::")
    ws = openpyxl.load_workbook(path, data_only=True)[sheet]
    events = []
    maxr = ws.max_row
    def A(r): return ws.cell(r, 1).value
    r = 1
    while r <= maxr:
        a = A(r)
        if isinstance(a, str) and re.search(r"students", a, re.I) and not re.search(r"total|per student|billing", a, re.I):
            block = a.strip(); program = "ABSN" if re.search(r"accelerated", block, re.I) else "BSN"
            start_r = grad_r = bill_r = price_r = None
            rr = r + 1
            while rr <= maxr and not (isinstance(A(rr), str) and re.search(r"students", A(rr), re.I) and not re.search(r"total|per student|billing", A(rr), re.I)):
                t = A(rr)
                if isinstance(t, str):
                    if re.search(r"program start", t, re.I): start_r = rr
                    elif re.search(r"graduation", t, re.I): grad_r = rr
                    elif re.search(r"billing month", t, re.I): bill_r = rr
                    elif re.search(r"price per semester", t, re.I): price_r = rr
                rr += 1
            end_r = rr - 1
            if start_r and grad_r and bill_r and price_r:
                cols = [c for c in range(2, ws.max_column + 1) if isinstance(ws.cell(start_r, c).value, datetime)]
                for br in range(bill_r + 1, price_r):
                    bd = A(br)
                    if not isinstance(bd, datetime): continue
                    bdate, rep = fix_year(bd.date())
                    if rep: exceptions.append(("CV_DATA_REPAIR", "info", account, f"{sheet}!A{br}", f"billing date typo {bd.date()} read as {bdate:%Y-%m}", "confirm"))
                    for c in cols:
                        n = ws.cell(br, c).value
                        if isinstance(n, (int, float)) and n > 0:
                            g = ws.cell(grad_r, c).value; gd = None
                            if isinstance(g, datetime):
                                gd, rep = fix_year(g.date())
                                if rep: exceptions.append(("CV_DATA_REPAIR", "info", account, f"{sheet}!{ws.cell(grad_r,c).coordinate}", f"graduation date typo {g.date()} read as {gd:%Y-%m}", "confirm"))
                            pr = ws.cell(price_r, c).value
                            price = float(pr) if isinstance(pr, (int, float)) else None
                            if price is None: exceptions.append(("CV_NO_PRICE", "warn", account, f"{sheet}!{ws.cell(br,c).coordinate}", f"{n} students but no price in the price row", "enter price"))
                            cname = f"{calendar.month_name[gd.month]} {gd.year} {program}" if gd else f"{program} cohort col {c}"
                            events.append(mk_line(src="CV", account_name=account, cohort=cname, program_hint=program,
                                                  billing_month=first_of(bdate), students=float(n), price=price,
                                                  amount=(n * price if price is not None else None), status="CV",
                                                  ref=f"{os.path.basename(path)}:{sheet}!{ws.cell(br,c).coordinate}"))
            r = end_r + 1
        else:
            r += 1
    return events

# ----------------------------------------------------------------------------------------------
# core build
# ----------------------------------------------------------------------------------------------
def build(args):
    exceptions = []   # (type, severity, account, key, detail, action)
    opps = read_opps(args.opp_report)
    by_acct = defaultdict(list)
    for o in opps: by_acct[norm_name(o["account"])].append(o)
    by_name = {norm_name(o["name"]): o for o in opps}
    as_of = datetime.strptime(args.as_of, "%Y-%m-%d").date()

    lines = []
    if args.otc_rerun: lines += read_otc_rerun(args.otc_rerun)
    if args.otc_review:
        rv = read_otc_review(args.otc_review)
        if args.otc_rerun:   # rerun is richer; Review only adds lines the rerun lacks (same acct+cohort+month+product)
            seen = {(l["account_id"][:15], l["cohort"].lower(), l["billing_month"], l["product_raw"].lower()) for l in lines}
            rv = [l for l in rv if (l["account_id"][:15], l["cohort"].lower(), l["billing_month"], l["product_raw"].lower()) not in seen]
        lines += rv
    if args.account:
        lines = [l for l in lines if args.account.lower() in l["account_name"].lower()]

    # ---- classify lines, drop what must not be loaded as contract data
    kept = []; dropped_predicted = []
    for l in lines:
        if l["billing_month"] is None:
            exceptions.append(("NO_BILLING_MONTH", "error", l["account_name"], l["ref"], f"cohort {l['cohort']}", "fix source")); continue
        if l["booked_early"]:
            exceptions.append(("BOOKED_EARLY_SKIPPED", "info", l["account_name"], l["ref"], f"{l['cohort']} {l['billing_month']:%b %Y}: counted in the prior year", "none")); continue
        if l["predicted"] and not CFG["include_predicted"]:
            dropped_predicted.append(l)
            exceptions.append(("PREDICTED_COHORT_EXCLUDED", "info", l["account_name"], l["ref"],
                               f"{l['cohort']} {l['billing_month']:%b %Y} ${l['amount'] or 0:,.2f} - forecast-engine guess, not in OTC", "roster-chase; add via a real quote when the client confirms")); continue
        if not l["amount"] or not l["students"]:
            exceptions.append(("ZERO_AMOUNT_SKIPPED", "info", l["account_name"], l["ref"], f"{l['cohort']} {l['billing_month']:%b %Y}: qty={l['students']} amt={l['amount']}", "none unless real")); continue
        p = classify_product(l["product_raw"], l["group"]); l["p"] = p
        if p["confidence"] == "none":
            exceptions.append(("UNMAPPED_PRODUCT", "error", l["account_name"], l["ref"], l["product_raw"], "add a rule in classify_product / product map"))
        l["program"] = parse_program(l["cohort"]); l["grad"] = parse_grad(l["cohort"])
        if l["grad"] and not (l["billing_month"].year - 1 <= l["grad"].year <= l["billing_month"].year + 6):
            exceptions.append(("COHORT_NAME_YEAR_SUSPECT", "warn", l["account_name"], l["ref"], f"cohort '{l['cohort']}' billed {l['billing_month']:%b %Y}", "fix cohort name in OTC")); l["grad_suspect"] = True
        kept.append(l)

    # ---- CV events become lines (history) or cross-checks (when OTC already has the month)
    recon_cv = []
    for spec in args.cv or []:
        acct = spec.split("::")[2]
        ev = read_cv(spec, exceptions)
        acct_lines = [l for l in kept if l["account_name"].lower() == acct.lower()]
        for e in ev:
            e["account_name"] = acct
            match = [l for l in acct_lines if l["billing_month"] == e["billing_month"] and l["program"] == e["program_hint"] and l["src"] != "CV"]
            if match:
                l = match[0]
                recon_cv.append((acct, f"{e['billing_month']:%b %Y}", e["cohort"], e["amount"], l["amount"], round((l["amount"] or 0) - (e["amount"] or 0), 2), e["ref"]))
                if abs((l["amount"] or 0) - (e["amount"] or 0)) > 1:
                    exceptions.append(("CV_VS_OTC_MISMATCH", "warn", acct, e["ref"], f"{e['billing_month']:%b %Y} {e['cohort']}: CV ${e['amount']:,.2f} vs OTC ${l['amount']:,.2f}", "decide which is right"))
                continue
            same_prog = [l for l in acct_lines if l["program"] == e["program_hint"]] or acct_lines
            if not same_prog:
                exceptions.append(("CV_NO_PRODUCT", "error", acct, e["ref"], "no OTC line to inherit a product from", "supply product")); continue
            pr = Counter(l["product_raw"] for l in same_prog).most_common(1)[0][0]
            e.update(account_id=same_prog[0]["account_id"], group=same_prog[0]["group"], product_raw=pr,
                     p=classify_product(pr, same_prog[0]["group"]), program=e["program_hint"], grad=parse_grad(e["cohort"]),
                     status="CV-Billed" if e["billing_month"] <= first_of(as_of) else "CV-Scheduled")
            if e["billing_month"] > first_of(as_of):
                exceptions.append(("CV_ONLY_FUTURE_LINE", "warn", acct, e["ref"], f"{e['billing_month']:%b %Y} {e['cohort']} ${e['amount']:,.2f} is in the CV but not in OTC", "confirm with client / OTC"))
            kept.append(e)

    # ---- tie lines to master opps
    def pick_master(l):
        """-> (opp, method, pending_contract)"""
        if l["opp_name"] and norm_name(l["opp_name"]) in by_name:
            return by_name[norm_name(l["opp_name"])], "exact opp name (OTC opportunity_name)", False
        cands = [o for o in by_acct.get(norm_name(l["account_name"]), []) if o["family"] == l["p"]["family"] and o["cls"] not in NOT_A_MASTER]
        if not cands: return None, "no opp for this account/family", False
        bm = l["billing_month"]
        covering = [o for o in cands if o["start"] and o["end"] and first_of(o["start"]) <= bm <= first_of(o["end"])]
        if covering:
            covering.sort(key=lambda o: (o["close"] or date.min), reverse=True)
            return covering[0], ("account + date window (1 candidate)" if len(covering) == 1 else f"account + date window (latest close of {len(covering)})"), False
        dated = [o for o in cands if o["end"]]
        if dated and bm > first_of(max(o["end"] for o in dated)):
            o = max(dated, key=lambda o: o["end"])
            return o, "account; billing month is AFTER the opp's access end", True
        return None, "no opp whose access window covers the billing month", False

    masters = {}   # opp id -> dict
    unmatched = defaultdict(list)
    for l in kept:
        o, method, pending = pick_master(l)
        l["master"], l["match_method"], l["pending"] = o, method, pending
        if o is None:
            unmatched[(l["account_name"], l["p"]["family"])].append(l); continue
        masters.setdefault(o["id"], dict(opp=o, lines=[], methods=Counter()))
        masters[o["id"]]["lines"].append(l); masters[o["id"]]["methods"][method] += 1
    for (acct, fam), ls in unmatched.items():
        exceptions.append(("NO_MASTER_OPP", "error", acct, fam, f"{len(ls)} line(s), ${sum(x['amount'] for x in ls):,.2f}, months {min(x['billing_month'] for x in ls):%b %Y}-{max(x['billing_month'] for x in ls):%b %Y}: {ls[0]['match_method']}", "create/identify the master opp, then re-run"))

    # ---- build outputs
    out = {k: [] for k in SPEC}
    prod_map = {}
    cp_candidates = defaultdict(lambda: defaultdict(list))   # (acct_id, code) -> price -> lines
    recon = []
    child_meta = {}   # child external id -> (account id15, product group, billing month, amount)

    def status_of(l, master_end):
        if l["src"] == "CV" or l["status"] in ("Complete",):
            return "Billed" if l["billing_month"] <= first_of(as_of) else "Scheduled"
        if l.get("pending"): return "Pending Contract"
        if l["not_expected"]: return "Not Expected"
        return "Scheduled"
    def category(l, rating):
        s = l["_status"]
        if s == "Billed": return "Captured", 100
        if s == "Pending Contract": return "Pending Contract", RATING_WEIGHT.get(rating, 80)
        if s == "Not Expected": return "Not Expected", 0
        if l["status"] in ("Invoicing", "Controller"): return "Captured", 100
        return "Expected", 100

    for mid, m in sorted(masters.items(), key=lambda kv: kv[1]["opp"]["account"]):
        o = m["opp"]; ls = m["lines"]
        mext = "OPP-" + o["id"]
        fam = o["family"]
        # contract window
        cstart = o["start"] or next((l["contract_start"] for l in ls if l["contract_start"]), None)
        cend = o["end"] or next((l["contract_end"] for l in ls if l["contract_end"]), None)
        for l in ls:
            l["_status"] = status_of(l, cend)
            if l["src"] != "CV" and l["status"] not in ("Complete",) and l["billing_month"] < first_of(as_of):
                exceptions.append(("STALE_ROSTER_PAST_MONTH", "warn", o["account"], l["ref"], f"{l['cohort']} {l['billing_month']:%b %Y} still '{l['status']}' but the month has passed", "bill or move the cohort"))
            l["unit"] = round(l["amount"] / l["students"], 2) if l["students"] else (l["price"] or 0)
            pm = l["p"]; prod_map[(l["product_raw"], pm["cpq_name"])] = pm
        model = Counter(l["p"]["billing_model"] for l in ls).most_common(1)[0][0]
        if fam == "MED":
            model = "Flat Fee" if all(l["students"] <= 1 for l in ls) else "PAYGO"
        tmpl = order_form_template(model, fam, o["customer_type"])
        # contract "billing years" = 12-month blocks counted from the contract START MONTH (month arithmetic, not anniversaries).
        # An end date on the 1st of a month is treated as exclusive (8/1/2028 = through July 2028).
        years_total = None
        def year_of(bm): return (months_between(first_of(cstart), bm) // 12 + 1) if cstart else None
        if cstart and cend:
            eff_end = add_months(first_of(cend), -1) if cend.day == 1 else first_of(cend)
            years_total = max([year_of(eff_end)] + [year_of(l["billing_month"]) for l in ls])
            by_days = max(1, round(((cend - cstart).days + 1) / 365.25))
            if by_days != years_total:
                exceptions.append(("TERM_YEARS_AMBIGUOUS", "info", o["account"], o["id"],
                                   f"dates {iso(cstart)}..{iso(cend)} are ~{by_days} year(s) but billing months span {years_total} contract-year block(s) from the start month; names use {years_total}", "confirm order-form term"))
        months_in_year = defaultdict(set)
        for l in ls: months_in_year[year_of(l["billing_month"])].add(l["billing_month"])
        # coverage
        coverage = "Full history + out-years" if (args.otc_rerun or any(l["src"] == "CV" for l in ls)) else "FY27 forecast lines only"
        tcv = sum(l["amount"] for l in ls)
        otc_ids = {l["booking_id"] for l in ls if l["booking_id"]}; ctr_ids = {l["contract_id"] for l in ls if l["contract_id"]}
        out["01_Opportunity_MasterUpdate"].append({
            "Id": o["id"], "External_Id__c": mext, "Opportunity_Role__c": "Master", "Billing_Model__c": model,
            "Order_Form_Template__c": tmpl, "Contract_Years_Total__c": years_total or "", "Contract_Value_TCV__c": f"{tcv:.2f}",
            "OTC_Booking_Id__c": ";".join(sorted(otc_ids)), "OTC_Contract_Id__c": ";".join(sorted(ctr_ids)),
            "Schedule_Coverage__c": coverage, "Match_Method__c": "; ".join(f"{k} x{v}" for k, v in m["methods"].items())})
        # master quote
        qext = "Q-" + mext
        qterm = (months_between(first_of(cstart), first_of(cend)) + 1) if (cstart and cend) else ""
        def quote_row(ext, opp_ext, start, end, term):
            return {"External_Id__c": ext, "SBQQ__Opportunity2__r.External_Id__c": opp_ext, "SBQQ__Account__c": ls[0]["account_id"],
                    "SBQQ__Primary__c": "TRUE", "SBQQ__Type__c": "Quote", "SBQQ__Status__c": CFG["quote_status"],
                    "SBQQ__StartDate__c": iso(start), "SBQQ__EndDate__c": iso(end), "SBQQ__SubscriptionTerm__c": term,
                    "SBQQ__PaymentTerms__c": CFG["payment_terms"], "Billing_Model__c": model, "Order_Form_Template__c": tmpl,
                    "Fee_Payer__c": fee_payer(o["customer_type"]),
                    "Final_Roster_Due_Day__c": CFG["roster_due_day"] if tmpl == "NCLEX Institution Pay" else "",
                    "Final_Term_Access_Tail_Months__c": CFG["access_tail_months"] if fam == "NUR" else "",
                    "Academic_Terms_Text__c": ""}
        out["03_Quote_Insert"].append(quote_row(qext, mext, cstart, cend, qterm))

        def line_dates(l):
            s = l["billing_month"]
            if l.get("access_end"): e = l["access_end"]
            elif l.get("grad") and l["grad"] >= s and not l.get("grad_suspect") and fam == "NUR": e = eom(add_months(l["grad"], CFG["access_tail_months"]))
            elif l["p"]["access_months"]: e = eom(add_months(s, l["p"]["access_months"] - 1))
            else: e = None
            return s, e
        def line_row(qext_, l, master_line=False, cohorts="", child_ext="", qty=None, unit=None, amount=None, status=None):
            s, e = line_dates(l)
            row = {"External_Id__c": "QL-" + sha(qext_, l["billing_month"], l["p"]["code"], cohorts or l["cohort"], l["cohort_code"], unit if unit is not None else l["unit"]),
                   "SBQQ__Quote__r.External_Id__c": qext_, "SBQQ__Product__r.ProductCode": l["p"]["code"],
                   "SBQQ__Quantity__c": qty if qty is not None else l["students"], "SBQQ__SpecialPrice__c": f"{(unit if unit is not None else l['unit']):.2f}",
                   "SBQQ__SpecialPriceType__c": "Custom", "SBQQ__StartDate__c": iso(s), "SBQQ__EndDate__c": iso(e),
                   "Cohort_Name__c": "" if master_line else l["cohort"], "Cohort_Code__c": "" if master_line else l["cohort_code"],
                   "Program__c": "" if master_line else l["program"], "Graduation_Month__c": "" if master_line else iso(l.get("grad")),
                   "Academic_Term_Label__c": term_label(l["billing_month"]), "Billing_Month__c": iso(l["billing_month"]),
                   "Line_Status__c": status or l["_status"], "Line_Source__c": l["src"] if l["src"] != "CV" else "CV (unverified)",
                   "OTC_Order_Id__c": "" if master_line else l["order_id"], "OTC_Product_Name__c": l["product_raw"],
                   "Access_Months__c": l["p"]["access_months"] or "", "Billing_Period_Opportunity__r.External_Id__c": child_ext,
                   "Cohort_Names_Rollup__c": cohorts, "OTC_Amount__c": f"{(amount if amount is not None else l['amount']):.2f}"}
            return row

        # ---- billing-period opps (scheduled / pending / not-expected months only) + their quotes and lines
        groups = defaultdict(list)
        for l in ls: groups[l["billing_month"]].append(l)
        child_ext_by_month = {}
        for bm in sorted(groups):
            gl = groups[bm]
            sched = [l for l in gl if l["_status"] != "Billed"]
            if sched:
                child_ext_by_month[bm] = f"BP-{mext}-{bm:%Y%m}-{FAMILY_CODE_BY_FAM[fam]}"
        for bm, gl in sorted(groups.items()):
            sched = [l for l in gl if l["_status"] != "Billed"]
            if not sched: continue
            cext = child_ext_by_month[bm]
            yr = year_of(bm); kk = sorted(months_in_year[yr]); t = kk.index(bm) + 1
            full = coverage == "Full history + out-years"
            cats = [category(l, o["rating"]) for l in sched]
            # period category = the least certain category present (Pending < Not Expected handled by line-level weight)
            order = ["Captured", "Expected", "Pending Contract", "At Risk", "Not Expected"]
            pcat = max((c for c, _ in cats), key=order.index)
            amt = sum(l["amount"] for l in sched)
            weight = round(sum(l["amount"] * w for l, (_, w) in zip(sched, cats)) / amt) if amt else 0
            s_all = [line_dates(l) for l in sched]
            lab = ""
            if yr and years_total: lab = f" (Y{yr} of {years_total}" + (f", T{t} of {len(kk)})" if full else ")")
            name = f"{o['account']} - {FAMILY_SHORT[fam]} - {bm:%b %Y} billing{lab}"
            if len(name) > CFG["opp_name_max"]: name = name[:CFG["opp_name_max"] - 1] + "…"
            if CFG["include_not_expected"] is False and pcat == "Not Expected": continue
            out["02_Opportunity_BillingPeriod_Insert"].append({
                "External_Id__c": cext, "RecordType.Name": CFG["record_type"], "AccountId": sched[0]["account_id"], "Name": name,
                "StageName": CFG["stage_scheduled"], "CloseDate": iso(bm), "Amount": f"{amt:.2f}", "Type": o["type"],
                "Classification__c": CFG["classification_billing"], "Opportunity_Role__c": "Billing Period",
                "Parent_Opportunity__r.External_Id__c": mext, "Access_Start_Date__c": iso(min(s for s, _ in s_all)),
                "Access_End_Date__c": iso(max(e for _, e in s_all if e) if any(e for _, e in s_all) else None),
                "Customer_Type__c": o["customer_type"], "Deal_Type__c": o["deal_type"], "Payment_Terms__c": o["payment_terms"], "Rating__c": o["rating"],
                "Billing_Model__c": model, "Billing_Month__c": iso(bm), "Contract_Year__c": yr or "", "Term_In_Year__c": t if full else "", "Terms_In_Year__c": len(kk) if full else "",
                "Forecast_Category_FY__c": pcat, "Forecast_Weight_Pct__c": weight, "Roster_Stage__c": "Not started" if model != "Flat Fee" else "Not needed",
                "Forecast_Source__c": ";".join(sorted({l["src"] for l in sched})), "OTC_Order_Ids__c": ";".join(sorted({l["order_id"] for l in sched if l["order_id"]}))})
            child_meta[cext] = (sched[0]["account_id"][:15], sched[0]["group"], bm, amt)
            cq = "Q-" + cext
            q_s = min(s for s, _ in s_all); q_e = max((e for _, e in s_all if e), default=None)
            out["03_Quote_Insert"].append(quote_row(cq, cext, q_s, q_e, (months_between(q_s, q_e) + 1) if q_e else ""))
            for l in sorted(sched, key=lambda x: (x["cohort"], x["p"]["code"])):
                out["04_QuoteLine_Insert"].append(line_row(cq, l))

        # ---- master quote lines: one per billing month x product x price cluster (prices within $0.10 = one price;
        #      the Review tab shows rounded totals, so cent noise must not split a period into several lines)
        agg = defaultdict(list)
        for l in ls: agg[(l["billing_month"], l["p"]["code"])].append(l)
        for (bm, code), gl in sorted(agg.items()):
            gl = sorted(gl, key=lambda x: x["unit"]); clusters = [[gl[0]]]
            for l in gl[1:]:
                (clusters[-1].append(l) if l["unit"] - clusters[-1][0]["unit"] <= 0.10 else clusters.append([l]))
            for cl in clusters:
                qty = sum(l["students"] for l in cl); amt = sum(l["amount"] for l in cl); unit = round(amt / qty, 2)
                sts = {l["_status"] for l in cl}
                st = "Billed" if sts == {"Billed"} else (next(iter(sts)) if len(sts) == 1 else "Scheduled")
                out["04_QuoteLine_Insert"].append(line_row(qext, cl[0], master_line=True, cohorts="; ".join(sorted({l["cohort"] for l in cl}))[:1000],
                                                           child_ext=child_ext_by_month.get(bm, "") if st != "Billed" else "", qty=qty, unit=unit, amount=amt, status=st))
        # ---- contracted-price candidates (scheduled/billed lines of this master)
        for l in ls:
            if l["account_id"]: cp_candidates[(l["account_id"], l["p"]["code"], mext)][l["unit"]].append(l)

        # ---- reconciliation vs opp report
        fy = [l for l in ls if l["billing_month"].year == 2027 and l["_status"] != "Billed"]
        fy_tot = sum(l["amount"] for l in fy)
        recon.append(dict(master_opp=o["id"], account=o["account"], opp_name=o["name"], opp_annual_amount=o["annual"], contract_start=iso(cstart), contract_end=iso(cend),
                          master_quote_tcv=round(tcv, 2), billed_history=round(sum(l["amount"] for l in ls if l["_status"] == "Billed"), 2),
                          scheduled_total=round(sum(l["amount"] for l in ls if l["_status"] != "Billed"), 2), fy27_scheduled=round(fy_tot, 2),
                          billing_period_opps=len([1 for b in groups if any(x["_status"] != "Billed" for x in groups[b])]),
                          coverage=coverage, predicted_excluded=round(sum(x["amount"] or 0 for x in dropped_predicted if norm_name(x["account_name"]) == norm_name(o["account"])), 2)))
        if coverage == "FY27 forecast lines only":
            exceptions.append(("PARTIAL_SCHEDULE", "warn", o["account"], o["id"], "master quote contains only FY27 forecast lines - billed history and 2028+ cohorts need the OTC rerun export", "re-run with --otc-rerun"))
        # opp 'Annual Amount' sanity check: against TCV / contract years when the schedule is complete,
        # otherwise against FY27 only if the contract spans the whole of FY27
        if o["annual"] and years_total:
            if coverage == "Full history + out-years": basis, label = tcv / years_total, f"TCV ${tcv:,.0f} / {years_total} contract years"
            elif cstart and cend and first_of(cstart) <= date(2027, 1, 1) and cend >= date(2027, 12, 1): basis, label = fy_tot, f"FY27 scheduled ${fy_tot:,.0f}"
            else: basis = None
            if basis and abs(basis - o["annual"]) / o["annual"] > 0.10:
                exceptions.append(("OPP_ANNUAL_AMOUNT_VS_OTC", "warn", o["account"], o["id"], f"opp Annual Amount ${o['annual']:,.0f} vs {label} = ${basis:,.0f} ({(basis-o['annual'])/o['annual']:+.0%})", "check order form: second program / cohort not on the opp?"))
        if any(l["pending"] for l in ls):
            exceptions.append(("PENDING_CONTRACT", "warn", o["account"], o["id"], f"{sum(1 for l in ls if l['pending'])} line(s) bill after access end {iso(cend)} - renewal needed", "route to renewal opp, not the expired contract"))
        if cstart and cend and cend < cstart:
            exceptions.append(("MASTER_END_BEFORE_START", "error", o["account"], o["id"], f"{iso(cstart)} -> {iso(cend)}", "fix dates on opp"))

    # ---- contracted prices  (prices within $0.10 are one price: totals shown rounded in the Review tab cause cent noise)
    for (acct_id, code, mext), pr in sorted(cp_candidates.items()):
        mo = next(m["opp"] for m in masters.values() if "OPP-" + m["opp"]["id"] == mext)
        prices = sorted(pr); clusters = [[prices[0]]]
        for p_ in prices[1:]:
            (clusters[-1].append(p_) if p_ - clusters[-1][0] <= 0.10 else clusters.append([p_]))
        if len(clusters) == 1:
            allp = [(p_, len(pr[p_])) for p_ in prices]
            price = max(allp, key=lambda t_: t_[1])[0] if len(prices) > 1 else prices[0]
            ls_ = [l for p_ in prices for l in pr[p_]]
            out["05_ContractedPrice_Insert"].append({"SBQQ__Account__c": acct_id, "SBQQ__Product__r.ProductCode": code, "SBQQ__Price__c": f"{price:.2f}",
                    "SBQQ__EffectiveDate__c": iso(min(l["billing_month"] for l in ls_)), "SBQQ__ExpirationDate__c": iso(mo["end"]), "Source_Opportunity__r.External_Id__c": mext})
        else:
            exceptions.append(("PRICE_VARIES", "warn", mo["account"], f"{code}", "prices " + ", ".join(f"${p_:.2f} (x{len(pr[p_])})" for p_ in prices), "decide: program-level price list, effective-dated contracted prices, or discount tiers"))

    if args.csm_forecast:
        apply_csm_forecast(args.csm_forecast, out, child_meta, exceptions)

    # opp-report data quality for masters live in/after 2027 (whether or not OTC lines matched)
    dq = []
    for o in opps:
        if (o["end"] and o["end"] >= date(2027, 1, 1)) or (not o["end"] and o["close"] and o["close"] >= date(2025, 1, 1)):
            issues = []
            if not o["start"]: issues.append("blank Access Start")
            if not o["end"]: issues.append("blank Access End")
            if o["start"] and o["end"] and o["end"] < o["start"]: issues.append("Access End before Start")
            if o["annual"] is None: issues.append("blank Annual Amount")
            elif o["annual"] == 0: issues.append("zero Annual Amount")
            if not o["customer_type"]: issues.append("blank Customer Type")
            if not o["deal_type"]: issues.append("blank Deal Type")
            if not o["rating"]: issues.append("blank Rating")
            if o["id"] not in masters: issues.append("no OTC lines matched in this run")
            dq.append(dict(opp_id=o["id"], account=o["account"], opp_name=o["name"], close=iso(o["close"]), access_start=iso(o["start"]), access_end=iso(o["end"]),
                           annual=o["annual"], issues="; ".join(issues)))
    return out, exceptions, recon, recon_cv, prod_map, dq

def apply_csm_forecast(path, out, child_meta, exceptions):
    """Carry the CSM's FY27 forecast decisions onto the billing-period opps.
    Key = (Full ID first 15 chars, Product Group, forecast month). Uses Forecast Category, Roster Stage, Weight.
    The CSM tab's Forecast $ can legitimately differ from the OTC cohort sum (scaled for fewer cohorts etc.): any
    difference > $1 is reported, never silently applied to the quote lines (those stay OTC-exact)."""
    rows = defaultdict(list)
    for r in read_csv_any(path):
        bm = parse_date(r.get("Forecast Month"))
        if not bm: continue
        rows[((r.get("Full ID") or "")[:15], (r.get("Product Group") or "").strip(), first_of(bm))].append(r)
    idx = {r["External_Id__c"]: r for r in out["02_Opportunity_BillingPeriod_Insert"]}
    for cext, (id15, grp, bm, amt) in child_meta.items():
        rs = rows.get((id15, grp, bm))
        row = idx.get(cext)
        if not rs or not row:
            exceptions.append(("NO_CSM_FORECAST_ROW", "info", row["Name"] if row else cext, cext, "no CSM Forecast row for this account/group/month", "check Not Expected / merged accounts")); continue
        tot = sum(money(r.get("Forecast $")) or 0 for r in rs)
        big = max(rs, key=lambda r: money(r.get("Forecast $")) or 0)
        cats = {r.get("Forecast Category", "").strip() for r in rs}
        if len(cats) > 1: exceptions.append(("CSM_FORECAST_MIXED_CATEGORIES", "info", row["Name"], cext, "; ".join(sorted(cats)) + " - used the largest line", "review"))
        reason = (big.get("Not Expected Reason") or "").strip()
        row["Forecast_Category_FY__c"] = "Not Expected" if reason else (big.get("Forecast Category") or row["Forecast_Category_FY__c"]).strip()
        if (big.get("Roster Stage") or "").strip(): row["Roster_Stage__c"] = big["Roster Stage"].strip()
        ws_ = [(money(r.get("Forecast $")) or 0, money((r.get("Weight") or "").replace("%", "")) ) for r in rs]
        if ws_ and all(w is not None for _, w in ws_) and sum(a for a, _ in ws_):
            row["Forecast_Weight_Pct__c"] = round(sum(a * w for a, w in ws_) / sum(a for a, _ in ws_))
        elif row["Forecast_Category_FY__c"] == "Not Expected": row["Forecast_Weight_Pct__c"] = 0
        if abs(tot - amt) > 1:
            exceptions.append(("CSM_FORECAST_AMOUNT_DIFFERS", "warn", row["Name"], cext, f"CSM Forecast ${tot:,.2f} vs OTC cohort lines ${amt:,.2f}", "decide which amount the opp should carry (quote lines stay OTC-exact)"))

FAMILY_CODE_BY_FAM = {"NUR": "NUR", "IHP": "IHP", "MED": "MED", "ALH": "ALH"}

# ----------------------------------------------------------------------------------------------
def write_all(args, out, exceptions, recon, recon_cv, prod_map, dq):
    os.makedirs(args.out, exist_ok=True)
    def wcsv(name, header, rows):
        with open(os.path.join(args.out, name), "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f); w.writerow(header)
            for r in rows: w.writerow(r)
    for k, spec in SPEC.items():
        hdr = [c for c, _, _ in spec]
        wcsv(k + ".csv", hdr, [[r.get(c, "") for c in hdr] for r in out[k]])
    wcsv("99_Exceptions.csv", ["Type", "Severity", "Account", "Key", "Detail", "Action"], exceptions)
    if recon:
        wcsv("98_Reconciliation.csv", list(recon[0].keys()), [list(r.values()) for r in recon])
    wcsv("98_Reconciliation_CV_vs_OTC.csv", ["Account", "Billing month", "CV cohort", "CV $", "OTC $", "Diff", "CV cell"], recon_cv)
    wcsv("97_OppReport_DataQuality_LiveInFY27.csv", ["opp_id", "account", "opp_name", "close", "access_start", "access_end", "annual", "issues"], [list(d.values()) for d in dq])
    wcsv("product_mapping.csv", ["OTC product name (raw)", "Proposed CPQ product", "Proposed ProductCode", "Access months", "Billing model", "Confidence", "Rule"],
         [[raw, p["cpq_name"], p["code"], p["access_months"] or "", p["billing_model"], p["confidence"], p["rule"]] for (raw, _), p in sorted(prod_map.items())])
    json.dump(dict(spec={k: v for k, v in SPEC.items()}, cfg=CFG), open(os.path.join(args.out, "load_spec.json"), "w"), indent=1, default=str)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--opp-report", required=True)
    ap.add_argument("--otc-review"); ap.add_argument("--otc-rerun"); ap.add_argument("--csm-forecast")
    ap.add_argument("--cv", action="append", help="file.xlsx::Sheet::Account Name (repeatable)")
    ap.add_argument("--account", help="substring filter on account name (pilot runs)")
    ap.add_argument("--as-of", default=date.today().isoformat())
    ap.add_argument("--out", default="out")
    args = ap.parse_args()
    if not (args.otc_review or args.otc_rerun): ap.error("supply --otc-review and/or --otc-rerun")
    res = build(args)
    write_all(args, *res)
    out, exc, recon = res[0], res[1], res[2]
    print({k: len(v) for k, v in out.items()}, "exceptions:", len(exc))
    return res

if __name__ == "__main__":
    main()
