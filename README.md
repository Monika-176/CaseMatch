# CaseMatch — AI Judicial Case Management Platform

CaseMatch is a full-stack judicial extension built with **React**, **Express (Node.js)**, **MongoDB (Mongoose)**, and **Python FastAPI** (`ai_service/`) implementing six integrated judicial workflow modules:

1. **Feature 1 — Judge Recommendation & Authorized Case Allocation** (`backend/feature1`, `ai_service/engine.py`): Citizen/advocate filing, registry scrutiny & classification, individual conflict clearance, ML complexity & judge ranking (`0.50 capacity + 0.30 availability + 0.20 relative balance`), and competent authority approval.
2. **Feature 2 — Intelligent Automatic Hearing Scheduling** (`backend/feature2`, `ai_service/scheduler.py`): Google OR-Tools CP-SAT constraint solver (`5D + 3P + 2W + 4R`), daily/monthly judge calendar, preferences, direct leave recording, intelligent rescheduling, full judge editing of proposed/confirmed hearings, schedule history, and notifications.
3. **Feature 3 — Criminal History & Legal Document Retrieval** (`backend/feature3`, `ai_service/retrieval.py`): Aadhaar-based chronological previous conviction retrieval, separate tracking of FIRs/pending trials/acquittals, and TF-IDF legal document search, viewing, and download.
4. **Feature 4 — Similar Case & Judgment Retrieval** (`backend/feature4`, `ai_service/precedents.py`): Hybrid legal search engine combining BM25, dense contextual vector similarity (TF-IDF + SVD), and legal metadata filters with viewable/downloadable judgments.
5. **Feature 5 — Policy-Based Priority Scheduling** (`backend/feature5`, `ai_service/priority.py`): Configurable weighted priority scoring (`P = w1U + w2A + w3V + w4C`), aging mechanism for long-pending cases, and CP-SAT integration.
6. **Feature 6 — Automatic Daily Case Summarization** (`backend/feature6`, `ai_service/summarizer.py`): PyMuPDF PDF/text extraction, document-grounded LLM / extractive summarization with human verification, consolidated daily court reports, and searchable verified archive.

---

## How to Run This Project (Windows PowerShell)

Open **3 separate PowerShell terminals** and run these commands in order:

**Terminal 1 — Python AI & Optimization Service (`http://127.0.0.1:8001`)**
- Directory: `D:\casematch-v2\backend`
```powershell
Set-Location D:\casematch-v2\backend
npm run dev:ml
```

**Terminal 2 — Express Backend API (`http://localhost:5000`)**
- Directory: `D:\casematch-v2\backend`
```powershell
Set-Location D:\casematch-v2\backend
npm run dev
```

**Terminal 3 — React Frontend (`http://localhost:3000`)**
- Directory: `D:\casematch-v2\frontend`
```powershell
Set-Location D:\casematch-v2\frontend
npm start
```

Open **`http://localhost:3000`** (or **`http://localhost:3000/quick-login`** for local role-based sign-in).

---

## First-Time Setup (Fresh Machine)

Prerequisites: **Node.js 22+**, **Python 3.11+**, and a reachable **MongoDB replica set** (Atlas or local `rs0`).

```powershell
Set-Location D:\casematch-v2
npm --prefix backend ci
npm --prefix frontend ci --legacy-peer-deps
python -m venv ai_service/.venv
.\ai_service\.venv\Scripts\python.exe -m pip install -r ai_service/requirements.txt
.\ai_service\.venv\Scripts\python.exe ai_service/dataset.py
.\ai_service\.venv\Scripts\python.exe ai_service/train.py
```

### Configuration & Seeding
Copy `backend/.env.example` to `backend/.env` if missing, configure `MONGODB_URI`, `JWT_SECRET`, `ML_SERVICE_SECRET`, and (optionally) `OPENROUTER_API_KEY`. Then seed the synthetic dataset and accounts:

```powershell
Set-Location D:\casematch-v2\backend
npm run demo:setup
```

If using a local MongoDB Community Server instead of Atlas:
```powershell
New-Item -ItemType Directory -Force D:\casematch-v2\.local\mongo | Out-Null
mongod --dbpath D:\casematch-v2\.local\mongo --replSet rs0 --bind_ip 127.0.0.1 --port 27017
```
Initialize the replica set once in another terminal:
```powershell
mongosh --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"127.0.0.1:27017"}]})'
```

---

## Running Automated Tests & Production Build

Run from **`D:\casematch-v2`** in PowerShell:

```powershell
Set-Location D:\casematch-v2
.\ai_service\.venv\Scripts\python.exe -m unittest discover -s ai_service -p 'test_*.py' -v
npm --prefix backend test
npm --prefix frontend test -- --runInBand
npm --prefix frontend run build
```

Backend tests spin up an isolated disposable MongoDB replica set and dedicated Python service process without touching your application database.

---

## Project Structure

- `frontend/` — React UI (Judicial Navy & Gold design system, light/dark themes)
- `backend/` — Express API, Mongoose models, and per-feature modules (`feature1/`–`feature6/`)
- `ai_service/` — FastAPI AI, OR-Tools CP-SAT scheduling, BM25/LSA search, priority scoring, and PyMuPDF summarization service
- `docs/` — Architecture and Feature 1 implementation notes

## Governance & Scope Notes
- CaseMatch assists judicial staff and judges; it never autonomously assigns judges without authority approval, never treats pending/acquitted matters as convictions, and never fabricates facts outside source records.
- For production deployment, replace demonstration records and keys with official court datasets, TLS MongoDB connections, and institutional authentication.
