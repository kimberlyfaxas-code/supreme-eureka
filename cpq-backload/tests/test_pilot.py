"""Run:  python3 -I tests/test_pilot.py   (from cpq-backload/).  Pins the generator to numbers verified independently."""
import csv, os, sys, tempfile, argparse
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import build_cpq_load as B

OPP = os.environ.get("OPP_REPORT", "/root/.claude/uploads/0f905218-ce97-564a-9cac-35c78c19cbbc/9a8dd784-CPQ_Opp_Load_Report-2026-12-13-10-31-17.csv")
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)

def run(**kw):
    a = argparse.Namespace(opp_report=OPP, otc_review=None, otc_rerun=None, csm_forecast=None, cv=None, account=None, as_of="2026-12-13", out=tempfile.mkdtemp())
    a.__dict__.update(kw); res = B.build(a); return res

def near(a, b, tol=0.011): return abs(float(a) - float(b)) <= tol

def test_pilot():
    out, exc, recon, reccv, pm, dq = run(otc_review=f"{ROOT}/pilot_inputs/pilot_otc_review.csv",
        cv=[f"{ROOT}/pilot_inputs/CSU_Pueblo_CV_2023_2027.xlsx::Sheet2::Colorado State University - Pueblo"])
    r = {x["account"]: x for x in recon}
    p = r["Colorado State University - Pueblo"]
    # CV Sheet2 M13 = 237,500 (5-year total); FY27 = 52,250 (= G9 28,500 + I27 23,750); OTC Review Feb-27 23,750 + Sep-27 28,500
    assert near(p["master_quote_tcv"], 237500) and near(p["fy27_scheduled"], 52250) and near(p["billed_history"], 185250), p
    assert p["billing_period_opps"] == 2
    assert all(abs(float(x[5])) < 0.01 for x in reccv) and len(reccv) == 2, reccv
    c = r["Colorado Mountain College"]
    assert near(c["fy27_scheduled"], 15365 + 3560 + 937 + 2810.70), c      # 3 predicted cohorts excluded
    assert near(c["predicted_excluded"], 3560.22 + 1499.04 + 3372.84), c
    bp = {x["Name"]: x for x in out["02_Opportunity_BillingPeriod_Insert"]}
    assert len(bp) == 4
    # every child opp amount == sum of its quote lines' OTC amounts
    ql = out["04_QuoteLine_Insert"]
    for o in out["02_Opportunity_BillingPeriod_Insert"]:
        s = sum(float(l["OTC_Amount__c"]) for l in ql if l["SBQQ__Quote__r.External_Id__c"] == "Q-" + o["External_Id__c"])
        assert near(s, o["Amount"]), (o["Name"], s, o["Amount"])
    # master quote lines total == TCV, one master line per billing month for CMC (price noise must not split periods)
    for m in out["01_Opportunity_MasterUpdate"]:
        s = sum(float(l["OTC_Amount__c"]) for l in ql if l["SBQQ__Quote__r.External_Id__c"] == "Q-" + m["External_Id__c"])
        assert near(s, m["Contract_Value_TCV__c"]), (m["Id"], s)
    cmc_master = [l for l in ql if l["SBQQ__Quote__r.External_Id__c"] == "Q-OPP-0064u00001IuYGy"]
    assert len(cmc_master) == 2, len(cmc_master)
    # unique external ids
    for k in ("01_Opportunity_MasterUpdate", "02_Opportunity_BillingPeriod_Insert", "03_Quote_Insert", "04_QuoteLine_Insert"):
        ids = [x["External_Id__c"] for x in out[k]]; assert len(ids) == len(set(ids)), k
    types = {e[0] for e in exc}
    assert {"CV_DATA_REPAIR", "PREDICTED_COHORT_EXCLUDED", "PARTIAL_SCHEDULE", "OPP_ANNUAL_AMOUNT_VS_OTC"} <= types, types
    assert len(out["05_ContractedPrice_Insert"]) == 2     # $475 Pueblo, ~$187.38 CMC (cent noise tolerated)

def test_rerun_reader_real_rows():
    out, exc, recon, *_ = run(otc_rerun=f"{HERE}/otc_rerun_real_sample.csv")
    names = {e[0] for e in exc}
    ea = [r for r in recon if r["account"].startswith("EA St")]
    # EA St Paul's Queens matches its opp by exact OTC opportunity_name even though that opp has blank access dates
    assert ea and near(ea[0]["billed_history"], 1592 + 1194) and ea[0]["billing_period_opps"] == 0, recon
    sal = [r for r in recon if r["account"].startswith("Salish")]
    assert sal and sal[0]["master_opp"] == "0064u00001FtRHi" and near(sal[0]["scheduled_total"], 622.16), recon   # exact opp-name match
    # an account with no opp in the report must become an exception, never a guess
    import csv as _c
    rows = list(_c.reader(open(f"{HERE}/otc_rerun_real_sample.csv")))
    for r in rows[1:]: r[0] = "SYNTHETIC Nonexistent College"; r[3] = "no such opp"
    tmp = tempfile.mktemp(suffix=".csv"); _c.writer(open(tmp, "w", newline="")).writerows(rows)
    out2, exc2, recon2, *_ = run(otc_rerun=tmp)
    assert recon2 == [] and any(e[0] == "NO_MASTER_OPP" for e in exc2), exc2

def test_csm_join_synthetic():
    out, exc, *_ = run(otc_review=f"{ROOT}/pilot_inputs/pilot_otc_review.csv", account="Pueblo", csm_forecast=f"{HERE}/csm_forecast_SYNTHETIC.csv")
    bp = {x["CloseDate"]: x for x in out["02_Opportunity_BillingPeriod_Insert"]}
    assert bp["2027-02-01"]["Roster_Stage__c"] == "In progress" and bp["2027-09-01"]["Forecast_Category_FY__c"] == "At Risk"
    assert bp["2027-09-01"]["Forecast_Weight_Pct__c"] == 60
    assert any(e[0] == "CSM_FORECAST_AMOUNT_DIFFERS" for e in exc)

if __name__ == "__main__":
    for t in (test_pilot, test_rerun_reader_real_rows, test_csm_join_synthetic):
        t(); print("PASS", t.__name__)
