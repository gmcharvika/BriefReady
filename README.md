# BriefReady

Stage 1 (strict ARFF parsing & dataset audit) and Stage 2 (leakage-aware ML training, evaluation, and pipeline export) for 12-class software requirement classification on Promise+.

> **Scope:** Stages 1 and 2 complete. No React frontend or FastAPI backend has been built yet.

## Repository Layout

```text
data/
  ATTRIBUTION.md                # CC BY 4.0 attribution and checksums for Promise+
  raw/Promise+.arff             # Unmodified raw dataset (Zenodo record 12805484)
  processed/
    promise_plus_clean.csv      # Deduplicated, conflict-free dataset (n=3,560)
    excluded_rows.csv           # Every removed duplicate/conflict row with reason
    preprocessing_report.json   # Preprocessing counts, checksums, and policy
    split_assignments.csv       # Deterministic project-disjoint train/test split
    split_summary.json          # Leakage checks & fold coverage diagnostics
models/
  briefready_pipeline.joblib    # Fitted TF-IDF + classifier pipeline
  model_metadata.json           # Labels, deps, checksums, methodology, metrics
notebooks/
  01_dataset_inspection_and_preprocessing.ipynb
  02_model_training_and_evaluation.ipynb
reports/
  dataset_audit.md              # Stage 1 audit & SBES 2024 Table 2 comparison
  dataset_audit.json
  model_evaluation.md           # Stage 2 CV comparison & held-out test report
  model_evaluation.json
  figures/
    class_distribution.png
    model_comparison.png
    confusion_matrix.png
scripts/
  run_stage1_audit.py           # Stage 1 read-only audit runner
  run_stage2.py                 # Stage 2 preprocessing, CV, eval & export runner
  build_notebooks.py            # Generates & executes both Jupyter notebooks
src/briefready/
  __init__.py
  arff_parser.py                # Strict stdlib ARFF parser preserving original text
  audit.py                      # Stage 1 dataset audit logic
  preprocess.py                 # Stage 2 deduplication & conflict exclusion
  modeling.py                   # Project-disjoint split, nested CV, eval, export
tests/
  test_arff_parser.py           # Stage 1 parser tests (30 tests)
  test_stage2_pipeline.py       # Stage 2 preprocessing, leakage & reload tests
.env.example                    # Safe environment variable template
pyproject.toml                  # Project metadata & optional dependency groups
requirements-runtime.txt        # Minimal pinned deps for future backend inference
requirements-train.txt          # Training, visualization & notebook deps
requirements-dev.txt            # Test/dev deps (pytest)
requirements.txt                # Full Stage 2 environment (-r train + -r dev)
```

## Reproducible Setup (Windows PowerShell)

```powershell
C:\Users\charv\AppData\Local\Programs\Python\Python313\python.exe -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

For future backend deployment (inference only), install only `requirements-runtime.txt`.

## Run Pipeline & Verification

```powershell
# Stage 1 read-only dataset audit
.\.venv\Scripts\python.exe scripts\run_stage1_audit.py

# Stage 2 preprocessing, project-disjoint CV, held-out eval, charts & model export
.\.venv\Scripts\python.exe scripts\run_stage2.py

# Regenerate & execute both reproducible Jupyter notebooks
.\.venv\Scripts\python.exe scripts\build_notebooks.py

# Run full Stage 1 + Stage 2 test suite
.\.venv\Scripts\pytest.exe
```

## Dataset License & Attribution

`data/raw/Promise+.arff` is sourced from [Zenodo record 12805484](https://zenodo.org/records/12805484) (`10.5281/zenodo.12805484`) under **CC BY 4.0**. Full attribution and checksums are documented in [`data/ATTRIBUTION.md`](data/ATTRIBUTION.md).
