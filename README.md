# BriefReady

Stage 1 foundation: reproducible Python 3.13.17 (64-bit) environment, strict ARFF parser preserving original requirement text verbatim, automated parser tests, and a read-only audit of the Promise+ dataset.

> **Scope:** Stage 1 only. No model training or application UI has been implemented yet.

## Repository Layout

```text
data/
  ATTRIBUTION.md          # CC BY 4.0 attribution and checksums for Promise+
  raw/Promise+.arff       # Unmodified raw dataset (Zenodo record 12805484)
reports/
  dataset_audit.md        # Human-readable Stage 1 audit report & Table 2 comparison
  dataset_audit.json      # Machine-readable audit output
scripts/
  run_stage1_audit.py     # Convenience runner for the read-only audit
src/briefready/
  __init__.py
  arff_parser.py          # Strict stdlib ARFF parser preserving original text
  audit.py                # Dataset inspection, duplicates/conflicts, Table 2 diff
tests/
  test_arff_parser.py     # Unit and integration tests for ARFF parser
.env.example              # Safe environment variable template (no secrets)
pyproject.toml            # Project metadata & pytest configuration
requirements.txt          # Exact pinned Stage 1 minimal dependencies
```

## Reproducible Setup (Windows PowerShell)

```powershell
C:\Users\charv\AppData\Local\Programs\Python\Python313\python.exe -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Runtime modules (`src/briefready/`) use the Python 3.13 standard library only. `pytest` (and its transitive dependencies) is the only installed package.

## Run Tests

```powershell
.\.venv\Scripts\pytest.exe
```

## Run Dataset Audit (Read-Only)

```powershell
.\.venv\Scripts\python.exe scripts\run_stage1_audit.py
```

This regenerates `reports/dataset_audit.json` and `reports/dataset_audit.md` without modifying `data/raw/Promise+.arff`.

## Dataset License & Attribution

`data/raw/Promise+.arff` is sourced from [Zenodo record 12805484](https://zenodo.org/records/12805484) (`10.5281/zenodo.12805484`) under **CC BY 4.0**. Full attribution and checksums are documented in [`data/ATTRIBUTION.md`](data/ATTRIBUTION.md).
