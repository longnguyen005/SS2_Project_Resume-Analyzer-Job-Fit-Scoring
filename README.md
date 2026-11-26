# ResumeAI — ATS Resume Analyzer & Job Fit Scoring Platform

[![CI](https://github.com/longnguyen005/SS2_Project_Resume-Analyzer-Job-Fit-Scoring/actions/workflows/ci.yml/badge.svg)](https://github.com/longnguyen005/SS2_Project_Resume-Analyzer-Job-Fit-Scoring/actions/workflows/ci.yml)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-2.0_Async-D71F00?logo=sqlalchemy&logoColor=white)
![React](https://img.shields.io/badge/React-18.3-20232A?logo=react&logoColor=61DAFB)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

**ResumeAI** is a fullstack ATS-oriented resume evaluation platform that extracts text from **PDF/DOCX** uploads (with automatic **Tesseract English/Vietnamese OCR** fallback for scanned documents), validates document structure before spending LLM tokens, and scores candidate fit against custom **Job Descriptions** using server-verified weighted rubrics.

---

## Architecture & Dual Execution Modes

ResumeAI supports two interchangeable pipeline modes sharing the exact same domain services (`claim -> extract -> validate -> analyze -> save`):

1. **Distributed Worker Mode (`PIPELINE_MODE=n8n` — `docker-compose.yml`):** Orchestrates 3 isolated FastAPI worker services (`file-worker`, `ai-worker`, `persistence-worker`) via `n8n` staged HTTP webhooks with shared-secret authentication, exponential backoff, and TTL-based stuck-job recovery.
2. **Lightweight Inline Mode (`PIPELINE_MODE=inline` — `docker-compose.inline.yml`):** Executes the full async pipeline directly inside FastAPI background workers using just **3 containers** (`db + backend + frontend`) — zero manual `n8n` import required, with optional deterministic scoring fallback when running offline without an LLM API key.

```mermaid
flowchart TB
  UI["React + Vite SPA<br/>(/upload · /processing · /result?demo=sample)"] --> API["FastAPI Public API<br/>JWT + OAuth2 + Alembic + PostgreSQL 16"]
  API -->|"PIPELINE_MODE=inline"| Inline["In-Process Async Pipeline<br/>(asyncio.to_thread OCR + LLM / Deterministic Fallback)"]
  API -->|"PIPELINE_MODE=n8n"| N8N["n8n Staged Webhook Orchestrator"]
  N8N --> FW["file-worker (:8010)<br/>PDF/DOCX + Tesseract OCR + Validation"]
  N8N --> AW["ai-worker (:8020)<br/>Primary/Fallback LLM + Score Normalizer"]
  N8N --> PW["persistence-worker (:8030)<br/>Idempotent PostgreSQL Write"]
  Inline --> DB[("PostgreSQL 16<br/>Row-Locked Claims")]
  PW --> DB
```

---

## Key Engineering & Security Highlights

- **Deterministic AI Score Verification (`backend/app/services/ai_response_normalizer.py`):** Validates strict JSON keys, clamps category bounds (`0–100`), and **recomputes `overall_score` server-side** from weighted category scores (`Skills`, `Experience`, `Education`, `Resume Format`) rather than trusting raw LLM arithmetic, logging score-drift telemetry and token usage.
- **Non-Blocking Multi-Format Extraction & Pre-LLM Gatekeeper (`cv_extraction.py`, `resume_parser.py`, `resume_validation.py`):** Extracts text via `PyMuPDF`/`pypdf` and `python-docx`, falls back to rendered page OCR (`eng+vie`) via `asyncio.to_thread(...)` so CPU-bound OCR never stalls FastAPI's event loop, and rejects non-resume documents with `422` before invoking external AI APIs.
- **Row-Locked Concurrency & Stuck-Job Reaper (`cv_state.py`, `main.py`):** Acquires PostgreSQL `SELECT ... FOR UPDATE` row locks in `claim_cv_processing` to prevent duplicate concurrent worker runs, refuses to overwrite `completed` analyses on late retry failures, and runs a periodic lifespan reaper that marks stale `processing` jobs as `failed` past their TTL.
- **API & OAuth Security Hardening (`schemas/cv_public.py`, `routes/auth.py`, `OAuthCallbackPage.jsx`):** Redacts server filesystem paths (`storage_path`, `stored_filename`) from public API schemas and delivers OAuth tokens via URL hash fragments (`#access_token=...`) rather than query strings, scrubbing browser history immediately upon receipt.
- **Interactive Sample Showcase (`/result?demo=sample`):** Visitors can explore and compare 3 realistic candidate-vs-JD reports (*Fullstack Web Engineer 88/100*, *Backend Python/FastAPI 91/100*, *Junior Frontend 68/100*) in one click from the landing or sign-in page, complete with dynamic `conic-gradient` charts and expandable rewrite formulas.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend & Workers** | Python 3.11+, FastAPI, SQLAlchemy 2.0 (`AsyncSession` + `asyncpg`), Alembic, Pydantic v2, Authlib (Google/GitHub OAuth), JWT (`python-jose` + `passlib[bcrypt]`) |
| **Document & AI Pipeline** | PyMuPDF, `pypdf`, `python-docx`, Pillow + `pytesseract` (`eng+vie`), `httpx` OpenAI-compatible multi-provider client (Gemini / OpenAI) |
| **Frontend** | React 18, Vite 5, React Router 6, Lucide Icons, CSS Custom Properties |
| **Infrastructure & QA** | PostgreSQL 16, Docker Compose, `n8n` (`1.84`), Python `unittest` (`IsolatedAsyncioTestCase`), Vitest + React Testing Library, GitHub Actions CI |

---

## Quickstart

### Option A: 1-Command Lightweight Stack (Recommended for Local Evaluation)

Starts PostgreSQL, FastAPI (`PIPELINE_MODE=inline`), and React Frontend in 3 containers — works immediately with or without a live `AI_API_KEY`:

```bash
cp .env.example .env
docker compose -f docker-compose.inline.yml up --build
```

- **Frontend App:** `http://localhost:5173` (click **See Example Report** for instant `/result?demo=sample`, or register & upload any PDF/DOCX resume)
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

### Backend Unit & Security Tests

```bash
cd backend
python -m venv .venv
# Linux/macOS: source .venv/bin/activate | Windows: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m unittest discover -s tests -p "test_*.py" -v
```

*(Database-backed worker integration tests automatically execute when PostgreSQL is reachable and skip cleanly otherwise).*

### Frontend Unit & Build Verification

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
| `GET` | `/auth/me` | Retrieve authenticated user profile |
| `GET` | `/auth/oauth/{provider}/login` | Initiate Google or GitHub OAuth2 flow (delivers `#access_token` fragment on callback) |
| `GET` / `POST` | `/jd` · `/jd/{jd_id}` | Create, list, update, and delete target Job Descriptions |
| `POST` | `/cv/upload` | Upload PDF/DOCX (`<= 10MB`), persist metadata, and trigger `inline` or `n8n` analysis |
| `GET` | `/cv` · `/cv/{cv_id}/status` | List upload history & poll real-time processing stage |
| `GET` | `/cv/{cv_id}/result` | Retrieve normalized overall score, category breakdown, charts, and rewrite suggestions |
