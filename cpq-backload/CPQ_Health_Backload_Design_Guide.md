---
title: "Health Business: CPQ Backload and Go-Forward Design"
subtitle: "Nursing, iHuman, Med and Allied Health. How to replace the manual CV with Salesforce CPQ"
date: "December 13, 2026"
---

# 1. Bottom line

**The recommendation.** Keep every existing Closed/Won opportunity as the **Master** contract. Give it one CPQ quote that spells out every billing period of the contract. Then create **one child "Billing-Period" opportunity for each scheduled billing month**, each with its own quote and one line per cohort. Sales reporting counts Masters (bookings). Forecast reporting counts Billing-Period opps (what bills when). The two are never added together.

This is the same thing your CV does by hand, just stored where the forecast can read it. A CV row is "cohort x billing month x students x price". In this design, that row is a quote line on a Billing-Period opp.

**What is proven and what is not.** I built a generator (`build_cpq_load.py`) that turns the opp report, the OTC data and any CVs into Data Loader files. I tested it on two real accounts. It is not yet a full load.

| | Status |
|---|---|
| CSU Pueblo (CV + FY27 OTC Review + opp report) | Ties out to the dollar. Master quote $237,500 = CV total. FY27 scheduled $52,250 = OTC Review = CV. |
| Colorado Mountain College (FY27 OTC Review only) | Works, but only FY27 lines were available, so the quote is partial and flagged. |
| Full load for all ~425 live accounts | **Not produced.** I could read the OTC data only a sample at a time through the Drive connector; the 10 MB export cannot be moved through it. I need CSV exports (see section 9). |
| Salesforce field API names | **Not verified.** Standard `SBQQ__` names come from the CPQ managed package. Custom names are inferred from your report labels. Everything is in one spec table so a CPQ admin can correct it once. |

# 2. What the data looks like today

Three sources describe one contract, and none of them is complete.

| Source | What it has | What it lacks |
|---|---|---|
| **Opp report** (2,563 Closed/Won opps) | Contract dates, one Annual Amount, deal type, customer type, health rating | No Account Id, no cohorts, no billing months, no price per learner. Amount is a single number per opp. |
| **OTC** (order-to-cash) | Every cohort, billing month, learner count, price, status (Roster, Controller, Invoicing, Complete) | Not linked to the opp except by the opp *name*. Mixes real orders with forecast-engine guesses. |
| **CV** (manual spreadsheet) | Cohort x billing-month grid for the whole contract, including years not yet in OTC | One random file per account. Typos and formula slips. Someone keys it into OTC by hand. |

## The CSU Pueblo example

The CV shows two programs on one contract: BSN (60 students x $475, billed each September) and ABSN (50 x $475, billed each February), for five years. The total is $237,500.

- The FY27 forecast has two lines: February 2027 ABSN $23,750 and September 2027 BSN $28,500 = **$52,250**. This matches the CV exactly.
- The opp "Colorado State University - Pueblo - NCLEX Only - 9/23-9/27" has an Annual Amount of **$28,500**. That is the BSN only. The ABSN's $23,750 a year is missing from the opp. This is the kind of gap CPQ lines are meant to close.
- The CV itself has problems: two typo years (2424 and 2727), a formula that points at the wrong row, and a prior-contract tab showing $0 for a year only because cells are blank. None of these is visible unless someone audits the file.

## Opp report data quality (live in FY27)

Of 481 opps with access ending in 2027 or later: 71 have no Annual Amount, 26 have $0, 61 have no Deal Type, 66 have no Customer Type. Across all years, 32 opps end before they start. Four "Retention" opps are reporting records, not contracts, and the generator never treats them as Masters. The full list is in the workbook tab `OppReport_DQ`.

# 3. The nuances that make health different

The person building CPQ will know quote-to-order. These are the parts that are specific to this business. Each one changed a design decision below.

1. **A cohort is a graduating class, not a deal.** "May 2028 BSN" is a group of learners. A contract has many cohorts on different calendars.
2. **Revenue is learners x price x billing event, and learners are unknown at signing.** Order forms say "up to" or leave quantity to the roster. OTC holds an estimate (status Roster) until the roster lands, then an actual.
3. **Two billing models.** Curriculum Plus and i-Human bill every academic term a learner is enrolled, so one cohort appears in many billing months. Prep Select, Complete, Single Test and Enrichment bill once per cohort for an access window of 2 to 18 months.
4. **Access length is an attribute, not a product.** OTC has separate product names for 3, 4, 6, 7, 10, 12 month versions of one offering. Model one CPQ product with an *Access Months* attribute and keep the OTC name on the line for integration.
5. **Access outlives the contract.** Final-term learners get three more months after graduation (Nursing form), and cohorts that graduate after the contract ends can still bill under it. Line end dates may exceed the quote end date. That is correct.
6. **Price varies inside one contract** (by program, by year). One contracted price per account and product is usually enough, but not always. The generator flags `PRICE_VARIES` instead of choosing.
7. **OTC rows are not all contract data.** The FY27 OTC Review tab includes "Additional predicted cohort" rows (the forecast engine's guess) and "Booked early in the prior year" rows. Only real OTC orders belong on a billing-period opp. The pilot excluded $8,432.10 of predicted Colorado Mountain College cohorts for this reason.
8. **Flat fee, PAYGO and per-learner renew differently.** The FY27 guide counts lapsed Med/Allied flat fees at 40%, Nursing at about 85%, iHuman at 70% or less. The billing model must be a field, or the forecast cannot be reproduced in Salesforce.
9. **Health rating changes the forecast weight, not the contract.** Green 100, Yellow 80, Red 25, Gray 45 (teach-out), Black 0.
10. **Names are not keys.** One school appears under several account names and IDs. The opp report has no Account Id, so matching is by name and carries risk until an Account Id column is added.
11. **Typos break dates.** "May 2209 Steamboat Springs" is a real OTC cohort. The generator flags any graduation year far outside the contract.
12. **Adjustments are not bookings.** Credits and extra-student charges must be a separate line type so they never create billing-period opps.
13. **Fee payer matters.** Institution Pay bills the school from a roster. Student Pay and Book Store sell to individuals. Hybrid is both.
14. **Contract end dates are fuzzy.** Opp names say "5/2024-5/2025" while dates say 5/2027. Pueblo's dates span about 4 years but its billing months span 5. The generator counts years in 12-month blocks from the first billing month and flags disagreements (`TERM_YEARS_AMBIGUOUS`) rather than picking silently.
15. **Roster timing is part of the contract.** The NCLEX form says final roster is due the 14th of the first month of each academic term, and access starts within 14 days. The roster, not the signature, creates revenue.

# 4. Recommended CPQ design

## 4.1 Master + Billing-Period opportunities

| | Master opp | Billing-Period opp |
|---|---|---|
| What it is | The existing Closed/Won contract | One scheduled billing month of that contract (and one product family) |
| Created by | Existing record, updated | Load / go-forward term generator |
| Quote | One primary quote. One line per billing period, product and price. Total = contract value (TCV). | One primary quote. One line per cohort with learners and price. |
| Counts toward | Bookings, contract value | Forecast of billings by month |
| Record link | none | Lookup to Master |
| Role field | `Opportunity_Role__c = Master` | `Opportunity_Role__c = Billing Period` |
| Classification | unchanged | "Scheduled Billing" (new picklist value) |
| Name | unchanged | `<Account> - <Family> - <Mon YYYY> (Y4 of 5, T2 of 2)` |

Why two levels and not one: if the Master carried the forecast, the CV's cohort grid would have nowhere to live. If only Billing-Period opps existed, the contract total and the sales story would disappear. Two levels keep both, and one rule (filter on Role) prevents double counting.

**No custom cohort object.** The cohort grid is the set of quote lines on a Billing-Period quote. That keeps the build small. If you later need cohort-level reporting across contracts, a custom object can be added without redoing the load.

## 4.2 Four order-form templates, one per billing model

| Order form | Billing model | Quote lines | Notes |
|---|---|---|---|
| Nursing Integrated Curriculum | Per learner per academic term | Product, learners, fee, cohort, program | Admin licences are $0 lines (up to 10) so renewals keep the entitlement. Final-term access tail is 3 months. |
| NCLEX Institution Pay (v8.1.25) | Per student per academic term | Same, plus roster due day (14) | Sits under an MSA; the quote needs a Master Agreement lookup. |
| MED PAYGO | Per learner, invoiced as licences are requested | Up to # learners, additional-learner fee | No fixed commitment, so forecast is an estimate. |
| MED FLAT FEE | Flat fee at signing | Flat fee line + minimum amount due | Flat fee is invoiced at signature, not at roster. |

Allied Health has no order form among the four and no product mapping rule yet. It will fall into the closest template until it gets its own.

The complete clause-by-clause map (every field on every form, where it lands in CPQ, and what the backload can fill) is in the workbook tab `OrderForm_Map`.

## 4.3 Product catalog

- One product per offering family and level (for example NCLEX RN Curriculum Plus, NCLEX RN Prep Select, i-Human UNE Cases, USMLE Step 1 Institutional).
- *Access Months* is an attribute on the line, not a separate product.
- A `ProductCode` such as `NUR-RN-CPLUS` ties each CPQ product to the OTC product name. The rules and the 18 OTC names I saw are in the workbook tab `Product_Rules`. Any name the rules cannot place is written as `UNMAPPED` and flagged, never guessed.
- Two classifications are medium confidence: *iHP Traditional Cases* (default rule) and the Med products (flat fee vs PAYGO is not in OTC at all).

## 4.4 Contracted prices

Each account and product gets a Contracted Price record (`SBQQ__ContractedPrice__c`) equal to its per-learner price, so renewal quotes start from what the customer pays. If one account has several prices for one product, it is flagged `PRICE_VARIES` for a person to decide.

## 4.5 Stage and forecast category

Billing-Period opps use a new stage, "Scheduled - Awaiting Roster" (confirm the name with your admin), and move to Closed Won when OTC shows the order as billed. The FY27 forecast's five categories map to a field on the child opp, with the weight applied to the OTC amount:

| FY27 category | How it lands in CPQ |
|---|---|
| Captured | Child opp whose OTC order is billed or in controller review |
| Expected | Child opp whose OTC order is still at Roster or Invoicing |
| At Risk | Same child opp, flagged by the CSM; the forecast weight comes from the account rating |
| Pending Contract | Child opp whose billing month falls after the Master ends; needs a renewal quote |
| Not Expected | Child opp kept for history, weight 0 |

Weights follow the FY27 guide: rating Green 100, Yellow 80, Red 25, Gray 45 (teach-out), Black 0; and for Pending Contract renewals, iHuman up to 70%, Med/Allied lapsed flat fee 40%, Nursing about 80-85%. The exact way the FY27 workbook combines category, rating and product treatment into one number needs to be confirmed against its formulas before it is rebuilt as a Salesforce formula. The generator only carries the category, roster stage and weight from the CSM Forecast tab onto each child opp; it does not recompute them.

## 4.6 Reporting rule

- **Bookings and contract value:** `Opportunity_Role__c = Master`.
- **Forecast by month:** `Opportunity_Role__c = Billing Period`.
- Never total both on the same report.

# 5. How the load works

Five Data Loader files, loaded in order. They link to each other with external IDs, so no Salesforce IDs are needed for new records.

| Order | File | Purpose |
|---|---|---|
| 1 | `01_Opportunity_MasterUpdate.csv` | Update existing opps: tag as Master, term in years, contract value (TCV), billing model, academic terms text, fee payer |
| 2 | `02_Opportunity_BillingPeriod_Insert.csv` | Insert one child opp per scheduled billing month |
| 3 | `03_Quote_Insert.csv` | Insert the master quote and each child quote (primary) |
| 4 | `04_QuoteLine_Insert.csv` | Insert quote lines (master: one per billing period / product / price; child: one per cohort) |
| 5 | `05_ContractedPrice_Insert.csv` | Insert contracted prices per account and product |

Supporting outputs: `99_Exceptions.csv` (everything the generator could not place), `98_Reconciliation.csv` (totals per master), `98_Reconciliation_CV_vs_OTC.csv`, `97_OppReport_DataQuality_LiveInFY27.csv`, `product_mapping.csv`, `load_spec.json`.

**Matching an OTC order to its Master opp.** In order: (1) OTC `opportunity_name` equals the opp name exactly; (2) same account, same product family, and the billing month falls inside the opp's access dates; (3) the latest-ending opp, tagged Pending Contract; (4) otherwise the line goes to `NO_MASTER_OPP`. Retention opps are never candidates.

**Safeguards built in.**

- Predicted cohorts, booked-early rows and $0 lines are not loaded; each is logged.
- Master quote lines always sum to the TCV stored on the opp. A child opp's Amount always equals the sum of its lines. External IDs must be unique. These are checked on every run.
- CV events that are also in OTC are not duplicated. CV-only history is labelled "CV (unverified)".
- Opp Description text is not carried (it contains contact names).

**Running it.**

```bash
python3 build_cpq_load.py \
  --opp-report "CPQ_Opp_Load_Report.csv" \
  --otc-rerun otc_rerun_dec_7_2026.csv \
  --otc-review "FY27 OTC Review.csv" \
  --csm-forecast "FY27 CSM Forecast.csv" \
  --cv "CSU_Pueblo_CV_2023_2027.xlsx::Sheet2::Colorado State University - Pueblo" \
  --out full_output --as-of 2026-12-13
```

`--cv` can be repeated, one per account. `--account` limits a run to one account name for testing.

# 6. Pilot results

| | CSU Pueblo | Colorado Mountain College |
|---|---|---|
| Master opp | 0064u00001FtBZc | 0064u00001IuYGy |
| Coverage | Full history + out-years (CV) | FY27 forecast lines only |
| Master quote total (TCV) | $237,500 (= CV) | $22,672.70 (partial) |
| Billed history | $185,250 | not available |
| FY27 scheduled | $52,250 (= OTC Review = CV) | $22,672.70 |
| Billing-period opps | 2: Feb 2027 "Y4 of 5, T2 of 2", Sep 2027 "Y5 of 5, T1 of 1" | 2: Jan 2027 $15,365.00; Aug 2027 $7,307.70 |
| Contracted price | $475 | $187.38 |
| Predicted cohorts excluded | none | $8,432.10 (3 cohorts) |
| Opp Annual Amount vs OTC | $28,500 vs $47,500 per year: ABSN missing | $17,426 vs $22,673 FY27: check second program |

Nine exceptions are logged for the pilot: three predicted cohorts excluded, two CV typo repairs (Sheet2 A6 and E21), the Colorado Mountain College partial-schedule warning, one term-length ambiguity at Pueblo, and two Annual Amount mismatches. All are listed in the workbook tab `Exceptions`.

Three automated tests pass: the two-account pilot, reading three real rows of the full OTC export, and the CSM forecast join. **The CSM join was tested only on invented values.** Do not trust it until it runs on the real tab.

# 7. Going forward: how CPQ replaces the CV

1. **New sale.** The rep builds a quote from the right order-form template. Terms (start, years, academic terms, fee payer, billing model) go on the quote.
2. **Term generator.** On Closed Won, a Flow or Apex job creates the Billing-Period opps from the quote: one per billing month and family, one line per cohort. **The backload script is the specification for this job.** Same naming, same keys, same rules.
3. **Roster updates.** When a roster arrives, the CSM edits learner counts on the child quote lines. The forecast changes immediately. No CV, no re-keying into OTC.
4. **Order creation.** OTC creates the order from the child opp. When billing completes, the opp moves to Closed Won and carries the actual amount.
5. **Renewal.** At contract end, CPQ creates the renewal from the Master quote, using Contracted Prices. In Phase 2 the Master quote also becomes a CPQ Contract with Subscriptions, so native renewal quoting and amendments work.
6. **Forecast.** Reports filter on Role = Billing Period, group by month and category, and apply the rating weights.

# 8. Decisions needed

| # | Decision | My recommendation |
|---|---|---|
| 1 | What does Opp Amount mean on the Master and on the child? | Master = TCV. Child = that month's billing. Add a separate Annual Amount field if the report needs it. |
| 2 | New stage, record type and picklist values (Scheduled - Awaiting Roster, Scheduled Billing) | Add them; the names in the files are placeholders. |
| 3 | Master quote line granularity | One per billing period / product / price. Cohorts live on the child. |
| 4 | When do Contracts and Subscriptions come in? | Phase 2, after the opps load is stable. |
| 5 | Load billed history as master lines only? | Yes. History as child opps would inflate pipeline. |
| 6 | How should predicted or roster-chasing cohorts be forecast? | Keep them out of the load. Show them as unquoted pipeline, or add them when the client confirms. |
| 7 | Add Account Id to the opp report | Yes. Matching by name is the largest source of risk. |
| 8 | Flat fee vs PAYGO for Med/Allied | Add a field; OTC does not say. |
| 9 | Academic-term calendars per customer | Capture on the quote (text). OTC does not hold them. |
| 10 | Student Pay and Book Store handling | Separate quote template or a Fee Payer flag; confirm whether they should be forecast from roster at all. |
| 11 | Is "Up to # learners" on MED PAYGO a cap? | Ask Legal. It changes whether over-roster learners are billable at the additional-learner fee. |
| 12 | Opps whose amount is blank or $0 (97 live in FY27) | Fix before or during the load; the DQ list is in the workbook. |

# 9. What I need to produce the full load

Only a sample of OTC could be read, so I could not produce the all-accounts files. Please export these as CSV:

1. FY27 forecast workbook, tab **OTC Review** (about 2,455 rows).
2. Same workbook, tab **CSM Forecast** (about 2,800 rows).
3. **otc_rerun_dec_7_2026** (about 23,000 rows; this gives the billed history and every out-year).
4. Optional: any CVs beyond CSU Pueblo.

Then the full run, the exceptions list, and the per-account reconciliation can be produced in one pass.

# 10. Known limits

- Only 14 FY27 OTC Review rows and 3 OTC rerun rows were processed. Behaviour at full scale (volume, rare product names, merged accounts) is untested.
- Allied Health has no product rule and no sample.
- The CSM forecast join is tested on synthetic data only.
- Quote-line calculation and Opp Amount rollup behaviour during Data Loader inserts must be confirmed by the CPQ admin. If CPQ recalculates on insert, the loaded line prices may be overwritten.
- Stage names, record types and picklist values are placeholders.
- OTC product and cohort names carry typos; the generator flags what it detects, not everything.
- Nothing here has been run in your org. Test in a sandbox first.

# Appendix A. Files delivered

| File | What it is |
|---|---|
| `CPQ_Backload_Pilot_Load.xlsx` | All five load files plus Exceptions, Reconciliation, CV vs OTC, opp-report data quality, Field Dictionary (83 fields), Product Rules, Order Form Map and Nuances. Open this first. |
| `CPQ_Health_Backload_Design_Guide.docx` | This document. |
| `build_cpq_load.py` | The generator. Its SPEC block is the field dictionary. |
| `cpq_reference.py`, `make_workbook.py` | Reference tables and the workbook builder. |
| `pilot_output/` | The CSVs that Data Loader would take for the two pilot accounts. |
| `tests/test_pilot.py` | Automated checks. |

# Appendix B. Field status key

In the Field Dictionary and the workbook headers: **navy** = standard Salesforce field, **blue** = CPQ managed-package field (`SBQQ__`), **gold** = existing custom field inferred from report labels (confirm), **red** = new field to create.
