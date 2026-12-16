# Feature 1 implementation record

Implemented in the existing `D:\casematch-v2` application on 8 December 2026. No new website, production deployment, automatic live database migration or public-data scraping was performed. The directory has no `.git`, so no feature branch or commit was created.

## Existing application analysis

The original application is React 18 / React Router 6 with a shared Sidebar/Layout, dark/gold CSS, Axios/JWT authentication and role-aware pages. Express/Mongoose owns Users, Cases, Hearings, Notifications and older crime/leave/chat records. The previous case flow mixed lawyer request outcomes with court statuses, permitted public registration of judges/managers/PDJ, used efficiency/pending-count heuristics for immediate assignment at court acceptance, and exposed broad PDJ reassignment. Direct case lookup, hearing listing and notification read updates needed ownership checks. The old seed script deleted all records before inserting demonstrations.

The supplied Python package had TF-IDF/LogisticRegression and a DecisionTreeClassifier, but loaded serialized models repeatedly, served unauthenticated endpoints and read only six static CSV case IDs. Its public posting/station references were not authoritative allocation inputs. The dataset templates contain empty placeholder rows rather than actions. The two appeal fixtures had IDs but no durable original judgments; the sessions fixture lacked an order reference.

`source_inventory.json` inventories 38 existing/updated model, route and UI modules and their API routes/calls. Supplied source, schemas, training/build scripts, model evaluation, decision rules, tests, sample outputs and all 21 CSV files were inspected. The complete requested implementation prompt is retained in `CaseMatch_Feature1_Codex_Prompt.md`.

## What changed

| Files / area | Implemented behavior |
|---|---|
| `backend/app.js`, `server.js` | Testable Express app; loopback ML adapter; request limits and throttling; real allocation disabled; replica-set startup check; old unsafe modules unmounted |
| `backend/feature1/models.js` | Namespaced datasets, recommendation runs, allocations, individual clearances, append-only application audit and simulation revision state |
| `backend/feature1/service.js` | Ownership/scope filters; safe party projections; status compatibility; version checks; transaction lock; Mongo-derived workload/snapshots; ML timeouts and response validation |
| `backend/feature1/routes.js` | Draft/edit/submit, separate lawyer requests, private attachments, scrutiny/defects, classification, verified registration, dynamic recommendations, explicit conflict review, transactional approval/return and disposal |
| `backend/feature1/import.js` | Idempotent import, protected public reference rows, controlled environment-password accounts and optional six fixtures; original-order and committal fixture adapters |
| `backend/feature1/migrate-account.js` | Explicit named-account/court preview, apply and audited rollback; never infer permissions from a role title |
| `backend/models/User.js`, `Case.js`, `index.js` | Additive role, permission, court scope, verified route, recommendation metadata, case history, version and unique notification-event fields |
| `backend/middleware/auth.js`, `routes/auth.js` | Inactive-account rejection; public citizen/lawyer registration only; server-controlled staff scopes; existing login retained |
| `backend/routes/hearings.js`, `notifications.js` | Own-case hearing access; assigned judge only; disposed-case guards; own notification read updates |
| `backend/config/seed.js` | Original destructive script disabled with an actionable message; code retained and package commands point to safe importer |
| `frontend/src/pages/Feature1Pages.js`, `.css` | Existing-theme overview, synthetic banner, optional lawyer/direct filing, private attachments, correction/status timeline, registry queues, verified inputs and explainable authority review |
| `frontend/src/App.js`, `components/Sidebar.js`, `Layout.js` | Revised role/permission guards and navigation; remove active PDJ dashboard and conflicting features |
| `frontend/src/pages/LoginPage.js`, `ProfilePage.js` | Restrict public role choices; remove hardcoded quick-login credentials; revised staff labels and demo identity |
| `frontend/src/pages/JudgePages.js`, `CaseDetailsPage.js` | Preserve manual assigned-case proceedings; recognize DISPOSED; remove active crime-search promotion |
| `casematch_feature1/engine.py`, `app.py` | Authenticated dynamic snapshot API; local model cache/checksum; strict integer bounds; exact synthetic eligibility; fixed/ranked modes; conflict and appeal protections; explained scoring and capacity exceptions |
| `casematch_feature1/dataset.py` | All-row typed conversion, unique keys/FK validation, source isolation, aggregate check and SHA-256 validation report |
| `casematch_feature1/train.py`, models | Local retraining; checksum marker; preserve original evaluation; reproduce synthetic metrics |
| Tests, package manifests/locks, `.env.example`, README | Executable isolated tests; setup, demo walkthrough, migration/rollback and limits |

Unrelated module files and stored data remain intact. Manual hearings and final orders continue through existing pages with tightened access checks. New allocation never uses efficiency, verdicts, party identity, public postings or historical station data. No future research feature was added.

## Verified behavior

A new API-created case (not NEW-001…006) was drafted, submitted, returned for defects, corrected, resubmitted, classified, verified and registered. With no clearances it produced manual review. An authority individually cleared a fictional candidate; registry regenerated; authority approved. The assigned judge could then see the case, received one allocation notification, scheduled a manual hearing and recorded a final order. Parties saw safe status/order data. Another citizen/judge could not read the case/document. Actual API processes were stopped and restarted against the test database, and allocation persisted.

Registration and recommendation do not populate `judge_id`. Approval recomputes a current server snapshot and Python result inside a MongoDB transaction. A shared write revision serializes competing workflow mutations in this prototype. An allocation record doubles as the durable effort reservation, so no separate mutable workload counter can drift or double-count imported active cases. Disposed new cases cease contributing reserved effort. Notifications are inserted transactionally with a unique event key and are visible only after commit.

Old role titles grant no new authority. Clearance changes explicitly stale ready runs. Workload/rule/model/account changes invalidate approval by snapshot/result comparison and return a fresh-recommendation error. Non-top/tied choices need a reason. Fixed mode cannot choose another judge. Known blocks override any clearance; missing clearance remains UNKNOWN. Legally eligible but capacity-infeasible ranked candidates remain visible, with approval refused pending manual handling. No cross-court fallback occurs.

## Executed checks

| Check | Final result |
|---|---|
| CSV validator | All 21 supplied CSVs validated; original source files preserved; empty template actions skipped |
| Local training | TF-IDF + Logistic Regression and DecisionTreeClassifier trained with scikit-learn 1.8.0 |
| Python unit/service tests | **15 passed** |
| Express/MongoDB/Python integration tests | **13 passed**, using disposable MongoDB 7.0.14 replica set |
| React DOM UI smoke tests | **3 passed** |
| React production build | **Compiled successfully** |
| JavaScript syntax checks | Authored backend routes/service/migration parsed successfully |

Frozen baseline recommendation checks passed both offline and through Mongo-backed Express calls: NEW-001→DEMO-J003; NEW-002→DEMO-J007; NEW-003→DEMO-J015; NEW-004→DEMO-J017; NEW-005→DEMO-J024; NEW-006→DEMO-J028. These expectations apply before new allocations alter workload.

Coverage includes route/category/territory/source mismatch, missing appeal/committal references, self-review, blocked candidate, unknown clearance, inactive/expired/ambiguous roster, unsupported allocation mode, inconsistent horizon, zero capacity, ties, strict numeric inputs, ML authentication/failure, privilege injection, disabled legacy assignment, court/owner scopes, stale workloads/clearances, fixed/non-top selection, concurrent/idempotent approval, private document access, migration preview/rollback and API process restart persistence.

One attachment test initially found that downloads used the generated filename's generic content type. The route now sets the validated stored MIME type and that test passes. Test binary cache location was made explicit inside `backend/node_modules/.cache` to avoid sandbox-dependent global paths. Initial package downloads required network access; dependencies were then installed successfully. No existing database was used for tests.

Non-failing tooling notices: the build reports an old Browserslist dataset; Starlette's test client emits a dependency deprecation warning; the disposable Mongo replica-set teardown can emit `ECONNRESET` after tests finish. Final test exit codes are zero. No browser-based visual inspection or live-database acceptance test is claimed; React DOM smoke tests were run, and the README provides the full browser/manual checklist.

Synthetic training results reproduced the supplied evaluation: complexity accuracy 0.78833 / macro-F1 0.74426; classification accuracy 0.87805 / macro-F1 0.92404. These are synthetic template/heuristic agreement, **not** evidence of real judicial validity.

## Deployment boundary and remaining operator setup

No service was deployed and no existing account was upgraded automatically. Before running the application, configure private secrets and a replica-set Mongo URI, run the validated import/controlled account seed, and start Python, Express and React as documented in the root README. The checked-in environment examples contain no passwords/secrets.

All legal/roster groups and allocation decisions are simulations fixed to 2026-12-07…2027-01-03. The public references remain unchanged and non-allocatable. No official CIS codes, current legal rules, real workload/calendar/clearance data or real judicial permissions are claimed. File storage is private by authorization and download rules, not an implemented malware-scanning or field-encryption platform. Official data, court authorization, expert validation and shadow-mode assessment remain prerequisites for any pilot.
