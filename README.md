# BriefReady

Converts unstructured software project descriptions into structured, reviewable 12-class software requirements by combining **Gemini structured extraction** with an **independent Promise+ ML classifier** inside a modular FastAPI backend.

> **Scope:** Stages 1 (dataset audit), 2 (ML training/evaluation), 3A (Gemini API verification), and 3B (FastAPI backend & hybrid engine) are complete. React frontend (Stage 4) is not yet implemented.

## Repository Layout

```text
data/
  ATTRIBUTION.md                # CC BY 4.0 attribution & checksums for Promise+
  raw/Promise+.arff             # Unmodified raw dataset (Zenodo record 12805484)
  processed/                    # Clean CSV, excluded rows, split assignments
models/
  briefready_pipeline.joblib    # Fitted TF-IDF + LinearSVC pipeline (unmodified)
  model_metadata.json           # Labels, deps, checksums, methodology, metrics
notebooks/
  01_dataset_inspection_and_preprocessing.ipynb
  02_model_training_and_evaluation.ipynb
reports/
  dataset_audit.{md,json}       # Stage 1 audit & Table 2 comparison
  model_evaluation.{md,json}    # Stage 2 nested CV & held-out test metrics
  figures/                      # Class distribution, CV comparison, confusion matrix
scripts/
  test_offline.py               # Isolated full test suite
  run_stage1_audit.py           # Stage 1 read-only audit runner
  run_stage2.py                 # Stage 2 training/evaluation runner
  build_notebooks.py            # Generates & executes Stage 2 notebooks
  verify_gemini_api.py          # Stage 3A single minimal Gemini connectivity check
src/briefready/
  arff_parser.py                # Strict stdlib ARFF parser
  audit.py                      # Stage 1 dataset audit logic
  preprocess.py                 # Stage 2 deduplication & conflict exclusion
  modeling.py                   # Project-disjoint split, nested CV, predict helper
  config.py                     # Server-side .env settings (secrets masked)
  schemas.py                    # Pydantic request, response & Gemini schemas
  services/
    classifier.py               # Singleton joblib pipeline loader
    gemini_service.py           # Single-attempt Gemini client + labeled demo mode
    hybrid_engine.py            # Option B hybrid workflow orchestrator
  api/
    app.py                      # FastAPI app factory & endpoints
tests/
  test_arff_parser.py           # Stage 1 parser tests
  test_stage2_pipeline.py       # Stage 2 preprocessing, leakage & reload tests
  test_api_backend.py           # Stage 3B mocked Gemini & FastAPI tests
.env.example                    # Secret-free configuration template
requirements-runtime.txt        # Minimal backend deployment dependencies
requirements-train.txt          # Training, plotting & notebook dependencies
requirements-dev.txt            # Testing dependencies (pytest, httpx)
requirements.txt                # Combined dev environment
```

## Setup

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

For deployment of the FastAPI backend only, install `requirements-runtime.txt`.

## Start the FastAPI Backend Locally

```powershell
.\.venv\Scripts\python.exe -m uvicorn briefready.api.app:create_app --factory --app-dir src --host 127.0.0.1 --port 8000
```

Run from the repository root using the existing Python 3.13 virtual environment. The factory loads settings at startup. Importing the API module does not load credentials. Offline use requires no key.

Interactive documentation
- Swagger UI: `http://127.0.0.1:8000/docs`
- ReDoc: `http://127.0.0.1:8000/redoc`

## API Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Server, ML model, and Gemini configuration status (no secrets) |
| `GET` | `/api/model-info` | Metadata, 12 Promise+ categories, metrics, calibration disclaimer |
| `POST` | `/api/analyze` | Extract atomic requirements, classify with ML, verify, identify gaps & questions (`mode`: `live`, `demo`, `ml_only`) |
| `POST` | `/api/clarify` | Apply user answers and category corrections, preserving IDs & unresolved questions |

## Modes and limits

- `LIVE_GEMINI_ENABLED=false` is the server default. Both POST endpoints reject explicit live requests with HTTP 403 even if a key is present. Omitted mode selects demo while live access is disabled. With live enabled, `DEMO_MODE=true` keeps demo as the default.
- `demo` uses local rules for simulated questions and suggestions. `ml_only` uses local segmentation and classification. Both run the saved TF-IDF + LinearSVC model. Only live responses can supply new Gemini predictions.
- Keep the server on loopback. **Do not enable public live access** until server-side authentication, authorization, rate limiting and quota controls are in place. CORS only controls browser access. Keep credentials server-side and out of Git. The separate Stage 3A verification script makes a real request and is outside the backend switch.
- Requests are limited to 512 KiB and descriptions to 12,000 characters. The API accepts up to 100 requirements, gaps, questions and historical answers each, 50 new answers by default and 100 corrections. Requirement text is limited to 1,000 characters. Local segmentation splits longer sentences into chunks.
- AI instructions plus prompt are capped at 64 KiB of UTF-8 text. This is a byte budget, not an exact input token count. The output budget defaults to 4,096 tokens with an 8,192 maximum. Large briefs may require smaller batches.
- The API is stateless. For clarification send back `brief_id`, `requirements`, `gaps` and `clarification_questions`. Map `original_description` to `project_description` and `confirmed_answers` to `confirmed_answers_history`. Specify the request mode and supply only new `answers` and `corrections`. Revisions remain in the answer history. The latest answer per question drives refinement. Clients must preserve the original state. The server cannot authenticate its provenance.

## Offline verification

```powershell
.\.venv\Scripts\python.exe -B scripts/test_offline.py
```

The runner removes inherited Google and Gemini settings, disables dotenv and third-party pytest plugin discovery, and blocks external Python socket connections. Windows asyncio needs local socket pairs. Tests use in-process HTTP clients, mocked provider responses and the saved model. No training or live API call is required.

Recovery baseline at `40c7098` passed 52 tests. The corrected suite passed **70 tests** on 64-bit Python 3.13.17, comprising 30 Stage 1, 7 Stage 2 and 33 backend cases. All four endpoints passed offline, including mocked analysis, disagreement review, answers, category corrections and refinement.

Held-out project-disjoint accuracy was 60.68% and macro F1 was 36.25%. Review classifications manually, especially for minority classes. LinearSVC margins are uncalibrated and are never reported as probabilities. Offline tests do not verify live provider availability, quotas or structured-output compatibility.

## Dataset License & Attribution

`data/raw/Promise+.arff` is sourced from [Zenodo record 12805484](https://zenodo.org/records/12805484) (`10.5281/zenodo.12805484`) under **CC BY 4.0**. See [`data/ATTRIBUTION.md`](data/ATTRIBUTION.md).
