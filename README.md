# ResumeAI — ATS Resume Analyzer & Job Fit Scoring Platform

[![CI](https://github.com/longnguyen005/SS2_Project_Resume-Analyzer-Job-Fit-Scoring/actions/workflows/ci.yml/badge.svg)](https://github.com/longnguyen005/SS2_Project_Resume-Analyzer-Job-Fit-Scoring/actions/workflows/ci.yml)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-2.0_Async-D71F00?logo=sqlalchemy&logoColor=white)
![React](https://img.shields.io/badge/React-18.3-20232A?logo=react&logoColor=61DAFB)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

**ResumeAI** is a fullstack ATS-oriented resume evaluation and job-fit optimization platform. It extracts text from **PDF/DOCX** uploads (with automatic **Tesseract English/Vietnamese OCR** fallback for scanned documents), verifies **Keyword Gap Matrices** against target **Job Descriptions** without LLM hallucination, inspects parser readability diagnostics, and tracks score progression across resume revisions.

---

## Architecture & Dual Execution Modes

ResumeAI supports two interchangeable backend pipeline modes sharing the same domain services (`claim -> extract -> validate -> analyze -> save`), plus a zero-signup **Hybrid Instant Demo**:

1. **Distributed Worker Mode (`PIPELINE_MODE=n8n` — `docker-compose.yml`):** Orchestrates 3 isolated FastAPI worker services (`file-worker`, `ai-worker`, `persistence-worker`) via `n8n` staged HTTP webhooks with shared-secret authentication, exponential backoff, and TTL-based stuck-job recovery.
2. **Lightweight Inline Mode (`PIPELINE_MODE=inline` — `docker-compose.inline.yml`):** Executes the full async pipeline directly inside FastAPI background tasks using **3 containers** (`db + backend + frontend`) — zero manual `n8n` setup required, with optional deterministic scoring fallback when running without an LLM API key.
3. **Hybrid Instant Demo (`POST /api/v1/auth/demo` + Browser `demoStore.js`):** Clicking **Try Instant Demo** provisions an isolated ephemeral PostgreSQL workspace (auto-purged after 24 hours) pre-seeded with 2 Job Descriptions and 3 progressive resume versions (`CV v1: 71 -> CV v2: 89`), or seamlessly falls back within `<3.5s` to a `sessionStorage` browser sandbox when previewed statically.

```mermaid
flowchart TB
  UI["React + Vite SPA<br/>(Instant Demo · Inline JD · Version Comparison · Print/PDF)"] --> API["FastAPI Public API<br/>JWT + OAuth2 + Alembic + PostgreSQL 16"]
  API -->|"PIPELINE_MODE=inline"| Inline["In-Process Async Pipeline<br/>(Cached Text Reuse + OCR + LLM / Deterministic Fallback)"]
  API -->|"PIPELINE_MODE=n8n"| N8N["n8n Staged Webhook Orchestrator"]
  N8N --> FW["file-worker (:8010)<br/>PDF/DOCX + Tesseract OCR + Validation"]
  N8N --> AW["ai-worker (:8020)<br/>Primary/Fallback LLM + Keyword Matcher"]
  N8N --> PW["persistence-worker (:8030)<br/>Idempotent JSONB + PostgreSQL Write"]
  Inline --> DB[("PostgreSQL 16<br/>SELECT ... FOR UPDATE Locks")]
  PW --> DB
```

---

## Flagship Features & Engineering Highlights

- **Server-Verified Keyword Gap Matrix (`backend/app/services/keyword_matcher.py`):** Cross-checks canonical tech stack terms, aliases (`Postgres` → `PostgreSQL`, `K8s` → `Kubernetes`, `React.js` → `React`), and LLM-proposed keywords against `resume_text` so hallucinated keywords are never reported as matched; computes exact `jd_match_rate%` (`Matched Keywords` vs `Missing Keywords`).
- **"What the ATS Sees" Parser Diagnostics & Cached Re-Scoring (`ResultPageConnected.jsx`, `cv_extraction.py`):** Surfaces 4 structural ATS checks (`Contact Information`, `Standard Section Headings`, `Quantified Impact`, `Parser Readability`) alongside raw extracted plain text, and reuses cached `extracted_text` on `POST /api/v1/cv/{cv_id}/reanalyze` to re-score any CV against a new JD instantaneously without re-running OCR.
- **Side-by-Side 2-Version Comparison & Print/PDF Reports (`HistoryPage.jsx`, `styles.css`):** Compares baseline vs revised CVs (`overall_score` delta, `jd_match_rate%` delta with safe `N/A` handling, category score deltas, and `Keywords Gained`), and exports clean multi-chart PDF reports via `print-color-adjust: exact`.
- **Deterministic AI Score Verification & Row-Locked Concurrency (`ai_response_normalizer.py`, `cv_state.py`):** Recomputes `overall_score` server-side from weighted categories, acquires PostgreSQL `SELECT ... FOR UPDATE` locks in `claim_cv_processing` and lifecycle endpoints (`409 Conflict` guard while `processing`), and confines local file cleanup strictly inside `settings.upload_dir`.
- **API & OAuth Security Hardening (`schemas/cv_public.py`, `routes/auth.py`, `OAuthCallbackPage.jsx`):** Redacts internal filesystem paths (`storage_path`, `stored_filename`) from public schemas, delivers OAuth tokens via `#access_token` URL hash fragments, and runs live **PostgreSQL 16 + Alembic** worker integration suites in GitHub Actions CI.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend & Workers** | Python 3.11+, FastAPI, SQLAlchemy 2.0 (`AsyncSession` + `asyncpg`), Alembic, Pydantic v2, Authlib (Google/GitHub OAuth), JWT (`python-jose` + `passlib[bcrypt]`) |
| **Document & AI Pipeline** | PyMuPDF, `pypdf`, `python-docx`, Pillow + `pytesseract` (`eng+vie`), `httpx` OpenAI-compatible multi-provider client (Gemini / OpenAI), Deterministic Keyword & ATS Verifier |
| **Frontend** | React 18, Vite 5, React Router 6, Lucide Icons, Hybrid `demoStore.js` Sandbox, Print-Ready CSS Custom Properties |
| **Infrastructure & QA** | PostgreSQL 16, Docker Compose, `n8n` (`1.84`), Python `unittest` (`IsolatedAsyncioTestCase`), Vitest + React Testing Library, GitHub Actions CI (`postgres:16-alpine`) |

---

## Quickstart

### Option A: 1-Command Lightweight Stack (Recommended for Local Evaluation)

Starts PostgreSQL 16, FastAPI (`PIPELINE_MODE=inline`), and React Frontend in 3 containers — works immediately with or without a live `AI_API_KEY`:

```bash
cp .env.example .env
docker compose -f docker-compose.inline.yml up --build
```

- **Frontend App:** `http://localhost:5173` — click **Try Instant Demo** for a pre-seeded workspace, **See Example Report** for `/result?demo=sample`, or upload any PDF/DOCX resume with inline JD paste
- **Swagger OpenAPI Docs:** `http://localhost:8000/docs`
- **Healthcheck:** `http://localhost:8000/health`

### Option B: Full 7-Container Distributed `n8n` Worker Stack

```bash
cp .env.example .env
# Set AI_API_KEY in .env
docker compose up --build
```

Then open `http://localhost:5678`, import `n8n/workflows/cv-analysis-http-pipeline-staged.json`, and toggle the workflow **Active**.

---

## Running Automated Tests Locally

### Backend Unit, Security & Integration Tests

```bash
cd backend
python -m venv .venv
# Linux/macOS: source .venv/bin/activate | Windows: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m unittest discover -s tests -p "test_*.py" -v
```

### Frontend Unit & Production Build Verification

```bash
cd frontend
npm ci
npm test
npm run build
```

---

## Core API Endpoints (`/api/v1`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/auth/register` · `/auth/login` | Email/password registration & OAuth2 password-flow JWT login |
| `POST` | `/api/v1/auth/demo` | Provision an isolated 24h ephemeral demo user pre-seeded with 2 JDs & 3 progressive CVs |
| `GET` / `PATCH` | `/auth/me` | Retrieve or update authenticated user profile (`full_name` & password change) |
| `GET` | `/auth/oauth/{provider}/login` | Initiate Google or GitHub OAuth2 flow (`#access_token` hash fragment callback) |
| `GET` / `POST` / `PUT` / `DELETE` | `/jd` · `/jd/{jd_id}` | Manage saved target Job Descriptions |
| `POST` | `/cv/upload` | Upload PDF/DOCX (`<= 10MB`), persist metadata, and trigger `inline` or `n8n` analysis |
| `POST` | `/cv/{cv_id}/reanalyze` | Re-score an existing CV against a new/updated JD reusing cached `extracted_text` (`202 Accepted`) |
| `DELETE` | `/cv/{cv_id}` | Delete a CV upload, cascade analysis records, and safely unlink confined local upload files |
| `GET` | `/cv` · `/cv/{cv_id}/status` | List upload history (with JD title & match rate) & poll real-time processing stage |
| `GET` | `/cv/{cv_id}/result` | Retrieve overall score, Keyword Gap Matrix, ATS parser checks, charts, and suggestions |
