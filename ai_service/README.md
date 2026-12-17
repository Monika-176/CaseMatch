> **Integration update (8 December 2026):** This folder is now integrated into the existing MERN app. Follow [the project setup guide](../README.md), not the original standalone commands below. Operational recommendations use authenticated POST `/recommend` with MongoDB-generated snapshots. Seeded GET `/recommend/{case_id}` is no longer mounted. Local model retraining is mandatory. The original package documentation below is retained for provenance; `scrape_public.py` and `build_data.py` were not run.

# CaseMatch Feature 1 | Chennai District Judiciary

Prototype package, 7 December 2026. Existing React + Express + MongoDB stays unchanged. Python FastAPI supplies classification, complexity and synthetic recommendations. **Not a production judicial decision system; never use fictional rules to assign real cases.**

## Quick start (Windows PowerShell, Python 3.11+)

From the extracted folder:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python build_data.py
python train.py
python test_engine.py
python -m uvicorn app:app --host 127.0.0.1 --port 8001
```

Open http://127.0.0.1:8001/docs and try GET /recommend/NEW-001 (civil), NEW-002 (fixed magistrate), NEW-003 (sessions), NEW-004 (family), NEW-005 (civil appeal), NEW-006 (criminal appeal). GET /health, POST /classify {"description":"The case concerns money recovery"}, POST /complexity with eight numeric fields below. Models are included but retraining locally is recommended. Only load trusted joblib files. This API is a loopback demo and has no auth; do not expose it to the internet or send real filings. Recommendation endpoint accepts only seeded demo case IDs; dynamic real workflow integration is not implemented.

## Data catalog and provenance

`data/reference` contains public information extracted through web retrieval, normalized manually. No invented facts attached to actual judges. Public directory is a posting list, not allocation authority; repeated names may represent full additional charge (FAC). Person keys are provisional name groupings, not official identifiers. The subset omits administrative officers, ad hoc recording-evidence posts, certain tribunals and out-of-scope special establishments. Court groups are aggregated from the selected posting records, not a complete official court inventory.

| CSV | Purpose |
|---|---|
| public_judge_postings | 104 published posting rows, 80 provisional name groupings; designations shortened |
| public_court_groups | Group/location summary of the above |
| police_station_jurisdiction_2024 | 77 selected ordinary IPC-class station mappings, historical, pages 1-based; excludes most special, traffic, railway, agency and women-station mappings |
| legal_rule_register | Statutory reference checklist, not executable legal rules |

Sources: https://chennai.dcourts.gov.in/list-of-judges/ (page updated 2026-12-07); https://chennai.dcourts.gov.in/contact-us/; https://chennai.dcourts.gov.in/police-station-wise-magistrate/ (linked 2024 territorial document); https://cdnbbsr.s3waas.gov.in/s3ec029bd5ee6fe55aaeb673025dbcb8f9/uploads/2024/11/2024111571.pdf ; https://www.ncrb.mha.gov.in/uploads/SankalanPortal/ChaptersBNSS.html ; https://www.casemine.com/act/in/5ed4fb59894ef23297d8c896 ; https://www.indiacode.nic.in/ ; https://ecommitteesci.gov.in/service/national-judicial-data-grid/ . The public posting source and jurisdiction PDF were viewed via web retrieval; direct HTTP from the execution environment failed DNS. `scrape_public.py` is an optional, untested refresh script for the judge HTML page, not a complete scraper of court records. It writes a separate reference file; review website terms before running. No CAPTCHA or protected data access attempted.

`data/demo` is reproducible synthetic data (seed 42). All judges fictional. Demo rules dated Dec 2026–Jan 2027, not valid legal orders. All reference records are disabled for allocation. No real court workload or calendar imported.

| CSV | Description |
|---|---|
| case_categories | Proposed 18 categories and 41 subcategories; official CIS codes intentionally blank |
| courts / jurisdiction_rules | 8 synthetic court pools/establishments and rules; not territorial/pecuniary legal validation |
| judges / judicial_roster | 30 fictional judges; fixed magistrate assignments; other pools rank only in demo |
| complexity_training | 3,000 synthetic examples labelled by heuristic |
| classification_training | 246 synthetic descriptions from 41 subject labels and six wording templates |
| active_cases | 2,722 fictional pending matters, estimated in-horizon effort |
| judge_availability | 840 daily calendar rows over 28-day horizon (assumed weekends/leave; not official holidays) |
| judge_workload | 30 aggregates from active cases and calendars |
| new_cases | six verified fictional sample filings |
| conflict_records / conflict_clearances | fictional known block and explicit per-case clearance; unknown fails closed |
| effort_mapping | LOW=1 MEDIUM=3 HIGH=5 VERY_HIGH=8; assumed new-case in-horizon hours, not real measurements |
| recommendations_template / allocations_template / audit_logs_template | empty output schema templates, not real actions |

## Model and ranking

TF-IDF + Logistic Regression suggests broad category; does not override official category. DecisionTreeClassifier max_depth=8, min_samples_leaf=8, balanced weights; outputs class, assumed hours, and actual feature threshold decision path. Input fields: parties, witnesses, documents, issues, charges, expert_evidence (0/1), related_cases, stage_code (0=filing, 1=evidence, 2=arguments, 3=other/later stage; ordinal demo coding only). No names, protected characteristics, past verdicts, or conviction rates. Train labels are synthetic rules (see build_data.py); 80/20 stratified split, synthetic validation only. Text classification split holds out wording templates but reuses subject terms. See models/evaluation.json. No actual judge effort ground truth. Model does not determine jurisdiction or substantive outcomes.

The demo first requires verified registry route and category, district, roster effective date, active judge and explicit conflict clearance. Appeals require original case link and Sessions trials require verified committal/exception. Only one designated court per request. Fixed assignments bypass scoring. Unknown, missing, unsupported routes go to manual review. Real legal route and pecuniary checks are not implemented: the verified flag is pre-seeded and cannot be accepted from a citizen. Special courts and High Court remain reference/manual review only. No auto-allocation endpoint.

W=sum estimated case effort in the same 28-day horizon, H=working hours minus leave and administrative commitments. C=clamp(1-W/H,0,1), A=(H-booked hearing hours)/H. B is normalized relative post-allocation workload variance (1 for lowest variance, 0 for highest; .5 on tie). Before/after variance is also reported; relative B is not proof that overall variance improves. S=.5C+.3A+.2B. Assumptions: booked hearings overlap with W; C and A remain correlated and weights need sensitivity analysis. In-horizon active case hours are synthetic fractions of full effort. Capacity is not a legal eligibility criterion; impossible scheduling and excess workload require authority review. Ranking only within the same pre-authorized interchangeable group. Tie requires authority review, judge ID only display ordering. No randomization implementation because no approved procedure supplied.

## Integration into your existing MERN application

1. Keep existing citizen filing, case registry and judge workflow. Registry verifies category, statutory route, court, proceeding, original case linkage and procedural orders. Add structured complexity fields to the verified case form; unknown values must be reviewed, not converted to zero.
2. Create separate demo collections (or use bundled CSV files as this standalone service does). Map your existing user IDs, case IDs and judge IDs only after review. Keep reference collections read-only, never merge real and fictional IDs.
3. From Express (Node 18+), call loopback Python. Example: `const response = await fetch('http://127.0.0.1:8001/recommend/NEW-001'); if (!response.ok) throw new Error('ML service error'); const result = await response.json();` Return result only to authenticated registry/authorized authority. For integration, implement a server-only route adapter using your actual schemas; do not expose internal score/leave details to citizens or advocates.
4. React renders recommended judge, component scores, eligibility explanations and status AUTHORITY_REVIEW. Do not display an official allocation or send a judge notification from a recommendation alone.
5. Implement authority approval separately in Express, enforce RBAC and verify rules, current roster, conflicts and case version again transactionally at approval. Save authority ID, reasons, rule version, model version, timestamp and audit log. Notify the judge only after actual authorized assignment. Build no citizen or judge choice control. This package intentionally does not make or simulate an official approval.

## Before pilot

Obtain registry-approved current CIS case types/codes, complete territorial + police/agency + pecuniary rules, roster and make-over orders and their effective dates, exception and appeal rules, current postings, authorized conflict clearance, aggregate caseload and remaining hearing effort, calendars and court holidays. Validate against legal experts and actual data. Do not scrape case parties or private calendars; use authorized access. First run in shadow mode without making assignments; evaluate eligibility violations, classification macro F1, expert complexity agreement, workload balance and review usability. Compare only legally permitted baselines. Use audit logs, access controls, encryption and retention policies. All synthetic weights, effort assumptions, court pools and data sizes require calibration.
