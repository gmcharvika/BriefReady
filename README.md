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
Copy-Item .env.example .env
# Add your GEMINI_API_KEY in .env (never commit .env)
```

For deployment of the FastAPI backend only, install `requirements-runtime.txt`.

## Start the FastAPI Backend Locally

```powershell
.\.venv\Scripts\python.exe -m uvicorn briefready.api.app:app --app-dir src --host 127.0.0.1 --port 8000 --reload
```

Interactive API documentation is available at:
- Swagger UI: `http://127.0.0.1:8000/docs`
- ReDoc: `http://127.0.0.1:8000/redoc`

## API Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Server, ML model, and Gemini configuration status (no secrets) |
| `GET` | `/api/model-info` | Metadata, 12 Promise+ categories, metrics, calibration disclaimer |
| `POST` | `/api/analyze` | Extract atomic requirements, classify with ML, verify, identify gaps & questions (`mode`: `live`, `demo`, `ml_only`) |
| `POST` | `/api/clarify` | Apply user answers and category corrections, preserving IDs & unresolved questions |

## Verification Commands

```powershell
# Full test suite (Stage 1 + Stage 2 + mocked Stage 3B — zero live Gemini calls)
.\.venv\Scripts\pytest.exe
```

## Dataset License & Attribution

`data/raw/Promise+.arff` is sourced from [Zenodo record 12805484](https://zenodo.org/records/12805484) (`10.5281/zenodo.12805484`) under **CC BY 4.0**. See [`data/ATTRIBUTION.md`](data/ATTRIBUTION.md).
