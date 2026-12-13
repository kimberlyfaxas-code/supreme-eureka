"""Reference tables shared by the workbook builder and the design guide (single source of truth)."""

# What each of the four order forms is, and where every field lands in CPQ.
# (form, form field / clause, CPQ object.field, source for backload, nuance)
ORDER_FORM_MAP = [
 ("ALL FOUR","Customer legal name, billing address, contact, tax-exempt, tax ID, P.O.","Account / Quote.SBQQ__Account__c; Quote billing fields","Account record (not in OTC export)","Billing address 'if different' = Bill-To on the quote, not a new Account."),
 ("ALL FOUR","Order # (merge field CONTRACT_CONTRACTNUMBER)","Quote.External_Id__c / Opportunity.OTC_Booking_Id__c","OTC booking_id (PO-yymm-nnnnnnn) - rerun export only","Order # in OTC is the PO-style booking_id; contract_id is a separate OTC number."),
 ("ALL FOUR","Term: 'initially valid through CONTRACT_ENDDATE' / 'Spring 2025 through Spring 2027'","Quote.SBQQ__StartDate__c / EndDate__c / SubscriptionTerm__c","opp Access Start/End; OTC contract_start/end","Terms are expressed in academic terms, dates are months - keep both (Quote start/end + Academic_Terms_Text__c)."),
 ("ALL FOUR","Payment due Net 30","Quote.SBQQ__PaymentTerms__c; Opp.Payment_Terms__c","opp report (100% NET 30)","Constant today."),
 ("ALL FOUR","STCs / Integrated Curriculum License Terms (links), Bespoke Agreement","Quote template legal block (static) + Quote.Bespoke_Agreement__c checkbox","order form","If a Bespoke Agreement exists the standard terms do not apply - needs a flag, not free text."),
 ("Nursing Integrated Curriculum","Product(s) table: Product | Cohort(s) | Program | PER LEARNER FEE PER ACADEMIC TERM","Quote lines: Product, Quantity=learners, SBQQ__SpecialPrice__c=fee, Cohort_Name__c, Program__c","OTC product/cohort/price per learner","Billed every academic term the learner is enrolled, so one cohort appears in many billing months (see Colorado Mountain College pilot)."),
 ("Nursing Integrated Curriculum","i-Human Patients for Undergraduate Nursing ($100) ; Curriculum Plus for NCLEX-RN, Learner ($250)","Two products on the same quote","OTC product_code","Two products, two prices, same cohort roster; each is its own line."),
 ("Nursing Integrated Curriculum","Curriculum Plus for Administrators: $0, up to 10 licenses","$0 quote line, Quantity 10 (cap), no revenue","order form only (OTC has no admin lines)","Zero-dollar line must exist so renewals keep the entitlement; excluded from forecast amounts."),
 ("Nursing Integrated Curriculum","Onsite NCLEX review course for cohorts of 20+ upon approval","Service line (optional) + approval flag","order form only","Not in OTC product data seen; confirm whether it is billed."),
 ("Nursing Integrated Curriculum","Final-term learners get access 3 months beyond graduation month","Quote.Final_Term_Access_Tail_Months__c = 3; line SBQQ__EndDate__c = graduation + 3 months","derived from cohort name","This is why access end dates run past the contract end date."),
 ("Nursing Integrated Curriculum","Hard-copy books included Y/N; extra books $20 each","Books product $20, quote checkbox Books_Included__c","order form only","Two books: Nursing School Basics and Content Review Guide."),
 ("Nursing Integrated Curriculum","Academic Terms: Fall/Spring/Summer (MONTH through MONTH)","Quote.Academic_Terms_Text__c (text) - drives billing months","order form only; NOT in OTC","Differs per school. Pilot uses a default calendar label and says so."),
 ("Nursing Integrated Curriculum","Fees shall be paid by: [ ]","Quote.Fee_Payer__c  (Customer / Student / Hybrid)","opp Customer Type (Institutional Pay / Student Pay / Hybrid / Book Store)","Student-pay is consumer revenue billed per student, not per roster to the school."),
 ("NCLEX Institution Pay","Master Services Agreement # and effective date","Parent contract lookup (Quote.Master_Agreement__c)","order form (CONTRACT_PARENT_CONTRACT_LINK)","Order form sits under an MSA; renewal language says it auto-renews the Agreement."),
 ("NCLEX Institution Pay","Product: Curriculum Plus for NCLEX-RN / Prep Select; Fee per student per academic term","Quote line + SBQQ__SpecialPrice__c","OTC product + price","Prep Select / 'Enrichment-Inst n Month' bills once per cohort (a single access window), Curriculum Plus bills per term."),
 ("NCLEX Institution Pay","Final Roster Due: 14th day of first month of each Academic Term; access starts within 14 days of roster","Quote.Final_Roster_Due_Day__c = 14; child opp Roster_Stage__c","constant on form","The roster, not the signature, creates revenue. Quantity is an estimate until the roster lands."),
 ("NCLEX Institution Pay","Promise of Confidence (6 months OnDemand or a Live Online course if student fails; redeem within 20 days)","Entitlement text on the quote template; no price","form","Service obligation with cost, no revenue line."),
 ("NCLEX Institution Pay","On-site NCLEX prep: min 20 students/class, request >= 90 days ahead, else Live Online","Quote note / optional service line","form","Conditional delivery term."),
 ("MED PAYGO","Product | Product Access Duration | Up to # of Learners | Each Additional Learner Fee","Quote line: Quantity=Up to # learners, price=fee; Additional_Learner_Fee__c","OTC product (e.g. Step 1 Institutional Booking)","'Invoice as Learner licenses are requested' = no fixed commitment, forecast is an estimate."),
 ("MED FLAT FEE","Flat Fee ; Up to # of Learners ; Each Additional Learner Fee ; MINIMUM AMOUNT DUE","Quote line Quantity 1 x Flat Fee; Up_To_Learners__c; Additional_Learner_Fee__c; Minimum_Amount_Due__c","OTC order with 1 unit and a large price (heuristic - must be confirmed)","Flat fee is invoiced at signature, not at roster. Forecast guide counts renewals of lapsed flat fees at 40%."),
]

# Plain-language glossary the CPQ builder needs (the "nuances").
NUANCES = [
 ("A cohort is a graduating class, not a deal.","OTC cohort_name = graduation month + program, e.g. 'May 2028 BSN', 'August 2027 ABSN', 'June 2027 LPN to BSN'. One contract has many cohorts; cohorts start and finish on different calendars."),
 ("Revenue is learners x price x billing event, and learners are unknown at signing.","Order forms say 'up to' or leave quantity to the roster. OTC carries an estimate (status Roster) until the roster is final, then an actual (Invoicing -> Complete)."),
 ("Billing month = first month of the term/access window.","OTC order_estimated_start_date drives the FY27 forecast month. The manual CV labels the same thing 'billing month (month after semester starts)'."),
 ("Per-term vs per-cohort billing are different models.","Curriculum Plus / i-Human bill every term a learner is enrolled (same cohort, several billing months). Prep Select / Complete / Single Test / Enrichment bill once per cohort for an access window of 2-18 months."),
 ("Access length is an attribute, not a product.","OTC has separate codes for 2/3/4/5/6/7/8/10/12/18-month versions of the same offering. Model one CPQ product + an Access Months attribute; keep the OTC product name on the line for integration."),
 ("Access outlives the contract.","Final-term learners keep access 3 months past graduation, and cohorts that graduate after the contract ends still bill under it. Line dates can exceed quote dates; do not 'fix' them."),
 ("Price varies inside one contract.","e.g. $180 vs $120 per learner by program, or price steps by cohort year. A single contracted price per account x product is not always enough."),
 ("OTC rows are not all contract data.","The FY27 'OTC Review' tab mixes real OTC orders with 'Additional predicted cohort' rows the forecast engine invented and rows 'Booked early in the prior year'. Only the first kind belongs on a contracted billing opp."),
 ("Flat fee vs PAYGO vs per-learner changes how it renews.","FY27 guide: lapsed Med/Allied flat fees count at 40%, Nursing at ~85%, iHuman at <=70%. The billing model must be a first-class field or the forecast weights cannot be reproduced in Salesforce."),
 ("Health rating changes the forecast weight, not the contract.","Green 100 / Yellow 80 / Red 25 / Gray 45 (teach-out: existing cohorts only) / Black 0 (gone). The rating lives on the account and is read at each refresh."),
 ("Names are not keys.","One school appears under several account names/IDs (RN vs PN billing IDs, 'AXXXXXX' admissions-dollar IDs). The FY27 file has an Account Merges tab for this; the opp report has no Account Id at all."),
 ("Cohort names carry typos that break dates.","Seen in the pilot: 'May 2209 Steamboat Springs' (should be 2029). The generator flags any graduation year outside billing year -1..+6."),
 ("Adjustments are not bookings.","Credits, extra-student charges and similar corrections are $0 in the FY27 forecast and sit on their own tab. They must be a distinct line type so they never create billing-period opps."),
 ("Fee payer matters.","Institution Pay bills the school from the roster; Student Pay / Book Store sells to individuals; Hybrid is both. Same product, different billing and different renewal behaviour."),
 ("Contract ends are fuzzy.","Opp names say '5/2024-5/2025' while the dates say 5/2027; dates on the 1st vs end of month; 32 opps end before they start. Term arithmetic is therefore by billing-year block from the start month and is flagged where it disagrees with the dates."),
]

# Rule table shown in the workbook (the same function the generator uses is run over these names).
OBSERVED_OTC_PRODUCTS = [
 ("Curriculum Plus","NURSING COURSE"),("PN Curriculum Plus","NURSING COURSE"),("Total Prep","NURSING COURSE"),("Single Test","NURSING COURSE"),
 ("Prep Select","NURSING COURSE"),("PN PrepSelect","NURSING COURSE"),("NCLEX RN Enrichment/Inst 4 Month","NURSING COURSE"),
 ("NCLEX RN Enrichment/Inst 10 Month","NURSING COURSE"),("NCLEX RN Enrichment/Inst 12 Month","NURSING COURSE"),("NCLEX PN Enrichment/Inst 6 Month","NURSING COURSE"),
 ("NCLEX RN IT Deluxe 7 Month","NURSING COURSE"),("NCLEX PN Deluxe 4 Month","NURSING COURSE"),("NCLEX RN IT Deluxe 3 Month","NURSING COURSE"),
 ("iHP Traditional Cases","IHUMAN"),("iHP UNE Cases RN","IHUMAN"),("IHP Grad Cases","IHUMAN"),
 ("Z - Step 1 Institutional Booking","MED COURSE"),("Step 1 Inst Booking","MED COURSE"),
]
