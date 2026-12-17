# CaseMatch — Feature 1 synthetic Chennai prototype

This updates the existing React, Express, Node.js and MongoDB application. **Feature 1 only:** AI-assisted judge recommendation and explicitly authorized case allocation. Fictional judges, rules, workloads and cases are labelled **SYNTHETIC**. This is an e-Courts extension prototype, not an official service or a real allocation system.

Workflow: direct citizen submission or optional lawyer request and draft → **submit → registry scrutiny → defects/correction if needed → verified registration → individual conflict clearance → recommendation → competent authority approval → allocated judge → manual hearings → final order / disposed**. Registration and recommendation never assign a judge. Appeals are new linked proceedings.

## Requirements and first setup (Windows PowerShell)

Use Node.js 22+, Python 3.11 and MongoDB with replica-set transactions. Existing application data are not erased or automatically migrated. Back up your database before using any migration command. This checkout does not contain Git metadata, so a feature branch could not be created.

```powershell
Set-Location D:\casematch-v2
npm --prefix backend ci
npm --prefix frontend ci --legacy-peer-deps
python -m venv casematch_feature1/.venv
.\casematch_feature1\.venv\Scripts\python.exe -m pip install -r casematch_feature1/requirements.lock.txt
.\casematch_feature1\.venv\Scripts\python.exe casematch_feature1/dataset.py
.\casematch_feature1\.venv\Scripts\python.exe casematch_feature1/train.py
```

The full pinned Python environment is in `requirements.lock.txt`; direct dependencies are in `requirements.txt`. Models must be retrained locally before the service will load them. The checksum marker is written after training. `models/evaluation_supplied.json` preserves the supplied evaluation; `models/evaluation.json` is the locally reproduced result. Synthetic accuracy is not real-world validation. Do **not** run `build_data.py` as a migration: supplied CSVs and provenance are retained unchanged.

## MongoDB

Use your existing Atlas replica set with a least-privilege database user, or a local replica set. Standalone MongoDB is deliberately refused; there is no partial-write fallback. For a **new local demonstration database**, with MongoDB Community Server and mongosh installed:

```powershell
New-Item -ItemType Directory -Force .local/mongo | Out-Null
mongod --dbpath D:\casematch-v2\.local\mongo --replSet rs0 --bind_ip 127.0.0.1 --port 27017
```

In another PowerShell terminal, initialize this new instance **once**:

```powershell
mongosh --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"127.0.0.1:27017"}]})'
```

Do not initialize or reconfigure an existing managed database with this command. The local example is loopback-only; production deployment is out of scope.

## Configuration and controlled accounts

Copy `backend/.env.example` to `backend/.env` only if you do not already have one. Preserve the existing database URI and other configuration. Set `JWT_SECRET` to a fresh random value of at least 32 characters, and set the same `ML_SERVICE_SECRET` in Express and the Python terminal. For example, generate a value locally with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Never commit secrets.

Set a private, environment-supplied `DEMO_ACCOUNT_PASSWORD` (minimum 12 characters), then import and seed:

```powershell
Set-Location D:\casematch-v2\backend
$env:DEMO_ACCOUNT_PASSWORD = Read-Host 'Choose a private synthetic account password'
npm run seed:feature1
Remove-Item Env:DEMO_ACCOUNT_PASSWORD
```

The importer validates all 21 CSVs via the preceding Python step, uses typed values, unique compound keys, foreign-key checks and a checksum report, and inserts dataset records idempotently. Template placeholder rows create no actions. Public reference records are read-only in the application and never used by the engine. MongoDB is the runtime source of truth; `validated_data.json` is an import artifact, not a live source. A changed import checksum requires a reviewed migration instead of overwriting existing data.

Accounts use the password supplied during the first seed; rerunning does not reset existing accounts or passwords:

| Email | Role / authority |
|---|---|
| `citizen@demo.casematch.invalid` | Synthetic citizen |
| `lawyer@demo.casematch.invalid` | Synthetic advocate; can file only for accepted client requests |
| `registry@demo.casematch.invalid` | Court Registry / Scrutiny, explicit demo court scopes |
| `authority@demo.casematch.invalid` | Competent Judicial Authority; allocation and individual conflict review permissions |
| `authorized_filer@demo.casematch.invalid` | Controlled synthetic authorized-filer pathway; not a police system |
| `demo-j001@demo.casematch.invalid` … `demo-j030@demo.casematch.invalid` | Fictional judges, each mapped to its own synthetic posting |

Only citizens and lawyers can register publicly. No title, old PDJ role, or old Court Manager role automatically receives new permissions. Registry and authority are separate accounts. Existing accounts and real-looking names are never mapped automatically to fictional judges.

## Run the three services

Python terminal (the variable must match the backend configuration):

```powershell
Set-Location D:\casematch-v2\casematch_feature1
$env:ML_SERVICE_SECRET = Read-Host 'Enter the ML service secret configured in backend/.env'
.\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8001
```

API terminal:

```powershell
Set-Location D:\casematch-v2\backend
npm run dev
```

Frontend terminal:

```powershell
Set-Location D:\casematch-v2\frontend
npm start
```

Open `http://localhost:3000`. React calls Express only. Python has authenticated service-only POST endpoints, no permissive CORS, and no public interactive docs. `/health` is a minimal health check. Do not expose the prototype or send real personal/legal data.

## Demo walkthrough / UI smoke check

Use the local Quick Login directory. Each sample button prepares editable inputs for the current role. Keep the API, MongoDB replica set and Python service running.

1. **Citizen / File a case** — Choose **Use Sample Data**, then **Submit Case**. Record the filing reference. The property dispute and fictional exhibit index appear in the registry queue.
2. **Court Registry / Registry & Scrutiny** — Open the submitted case, inspect the exhibit, choose **Use Sample Data**, then **Verify & Forward**. The status becomes UNDER_SCRUTINY and the classifier supplies an advisory category.
3. **Same registry account / same case** — Review the proposed category, choose **Use Sample Data**, inspect the jurisdiction notes and complexity counts, then **Verify & Recommend**. The service generates a case number and checks eligibility. A newly created case has no individual conflict clearances and appears in the authority queue for review.
4. **Competent Judicial Authority / Allocation Review** — Open the case. Use the sample button to prepare an individual clearance, review the decision and click **Save conflict review and refresh recommendation**. For a comparison, review another candidate from the same court. Every saved clearance recalculates the recommendation.
5. **Same authority / same page** — Inspect the recommended judge, workload, calendar availability and complexity. Expand the comparison for alternative candidates and component scores. Choose an eligible judge or use the sample button, review the reason, then **Approve Allocation** and confirm.
6. **Selected judge / My cases** — Open **View Assigned Case**. The case should be ALLOCATED. The citizen can also see the assigned judge and status timeline in My cases.

Optional lawyer requests retain the draft and acceptance workflow. Fixed-roster cases require the designated eligible judge. Exceptions, corrections and recommendation retries remain available.


The frozen simulation is **2026-12-07 through 2027-01-03**, with roster dates retained as supplied. It is displayed in the UI and is never silently advanced. At an untouched baseline, fixtures NEW-001…NEW-006 recommend J003, J007, J015, J017, J024, J028 respectively. New allocations change workload, so later rankings can change. Fixtures 005/006 receive explicit **synthetic** disposed original-order records in the controlled seed; fixture 003 receives a **synthetic** committal reference. No real record was invented or imported for allocation.

## Algorithms, persistence and compatibility

- TF-IDF + Logistic Regression suggests a broad category. Verified taxonomy values remain authoritative. Model score is not calibrated certainty.
- DecisionTreeClassifier uses the eight bounded integer features and returns the actual threshold path. Assumed LOW/MEDIUM/HIGH/VERY_HIGH effort is 1/3/5/8 hours.
- Exact synthetic district/category/subcategory/proceeding/court rules, effective roster, active mapped account and explicit clearance gate candidates before scoring. Appeals require a matching disposed original order and cannot review the judge's own decision. Sessions trials require a verified committal reference. Unsupported special modes, missing rules and unmatched stations fail closed.
- RANK uses C=clamp(1-W/H), A=(H-booked)/H, B=relative post-allocation utilization variance, S=.50C+.30A+.20B. Booked hours are not double-subtracted from workload. Equal variance gives B=.5; six-decimal ties require human resolution. Overloaded legal candidates remain visible with a manual-capacity warning, never silently replaced by a different court.
- MongoDB snapshots derive W from active synthetic cases plus one active allocation reservation, and H from the 28-day calendar. Disposed new cases no longer reserve effort. Seeded aggregate workload is retained for validation, not added a second time. Fixed mode bypasses ranking.
- The approval transaction rechecks role/scope, version, all snapshot inputs and current ML results. It commits allocation, case state, reservation, append-only audit and notifications together. Notifications become visible only after commit. Idempotency and unique indexes prevent duplicates. Every workflow write uses a shared transaction revision lock for this small demonstration; this prioritizes correctness over throughput.
- Existing Case/User/Notification collections are extended. Feature 1 collections use `FEATURE1_COLLECTION_PREFIX` (default `feature1_`). Reference, training and operational CSV rows share a typed import envelope with unique `(kind,key)` indexes; engine queries explicitly select synthetic operational kinds.
- Old status values are mapped at the API boundary without rewriting old documents. Existing assigned cases remain accessible to their own parties/judge. Unverified legacy filings are never implicitly converted to synthetic verified allocations. Use newly created synthetic filings for the new workflow; no bulk case migration is run.
- Old PDJ dashboard, automatic court acceptance/allocation, arbitrary reassignment, judge directory/efficiency, conviction/Aadhaar search, similar-judgment assistant, and PDJ leave/chat routes are not mounted in this Feature 1 workflow. Their modules/data remain on disk. Existing manual proceedings, tracking, authentication, notifications, lawyer directory, theme and layout are retained.

## Explicit, reversible legacy account migration

Default is preview only. Name a specific legacy account and specific synthetic courts; this is an administrator's explicit authorization, not an inference from title:

```powershell
Set-Location D:\casematch-v2\backend
node feature1/migrate-account.js --user-id <existingObjectId> --role registry --courts SIM-CIVIL_TRIAL --reason 'Explicit prototype registry authorization'
# After reviewing that exact preview, add --apply to execute.
```

For a specifically authorized legacy Principal Judge account use `--role authority`; this grants only allocation/clearance review within named courts, not global supervision or leave management. Every applied change stores its prior role/permissions/scope in an audit event. Restore that exact configuration with `--user-id <id> --restore-event <eventId> --reason 'Rollback reason' --apply`. No migrations were applied to your existing database during implementation.

## Tests

```powershell
Set-Location D:\casematch-v2
.\casematch_feature1\.venv\Scripts\python.exe -m unittest discover -s casematch_feature1 -p 'test_*.py' -v
npm --prefix backend test
npm --prefix frontend test -- --runInBand
npm --prefix frontend run build
```

Backend tests create an isolated disposable MongoDB replica set and a separate authenticated Python process. The first run may download a MongoDB 7.0.14 test binary. They never use the configured application database. See `docs/FEATURE1_IMPLEMENTATION.md` for execution results and changed modules.

## Limits and pilot prerequisites

This is a synthetic, single-process demonstration. File access is authenticated and owner-scoped (PDF/plain text, 2 MB, generated storage names, download-only); no real document ingestion or malware-scanning service is provided. Use encrypted local storage and authorized TLS MongoDB connections for any protected deployment; no claim of field-level encryption or production security certification is made. Do not expose it publicly.

Before any pilot obtain current official Chennai jurisdiction/pecuniary rules, CIS codes, postings/rosters, court authorization, actual authorized workload/calendar/conflict data and expert-labelled complexity. Use shadow mode first. Public posting rows are positions, not necessarily unique judges; provisional person keys are not official IDs. The historical 2024 station dataset and legal reference register are not executable authority. No public references were refreshed, scraped, or used for allocation. Other research features and production deployment are not implemented.

## Local demo login

Open `http://localhost:3000/quick-login` or choose **Demo login — choose a role** on the sign-in page. The current roles are Citizen, Lawyer, Court Registry/Scrutiny, Competent Judicial Authority, Judge (30 fictional accounts), and Authorized Demo Filer. Click a role to sign in without typing a password.

This is enabled only when `DEMO_LOGIN_ENABLED=true` in `backend/.env`, for local requests, and never in production. Only the explicitly named, active synthetic seed accounts are offered. Normal authentication, existing passwords and role/court permissions remain unchanged. Restart the backend after changing this flag. Tokens issued by demo login stop working when the flag is disabled.

To provision missing demo accounts without resetting existing ones:

```powershell
cd D:\casematch-v2\backend
npm run demo:setup
```

This command imports the validated synthetic data idempotently and provisions the 35 synthetic accounts. It generates a private random seed password if no environment password is supplied; the quick-login page does not need that password. Registry and Authority replace the old Court Manager and PDJ demo choices.
