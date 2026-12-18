"""Generate and execute reproducible Stage 2 academic Jupyter notebooks.

Both notebooks import and reuse the tested `briefready` package modules rather
than duplicating parsing, preprocessing, splitting, or modeling logic.
"""

from __future__ import annotations

from pathlib import Path

from nbclient import NotebookClient
import nbformat
from nbformat.v4 import new_code_cell, new_markdown_cell, new_notebook

ROOT = Path(__file__).resolve().parent.parent
NOTEBOOKS_DIR = ROOT / "notebooks"


def _build_nb01() -> nbformat.NotebookNode:
    cells = [
        new_markdown_cell(
            "# 01 — Dataset Inspection and Preprocessing (Promise+)\n\n"
            "This reproducible notebook reuses `briefready.arff_parser` and "
            "`briefready.preprocess` to inspect the unmodified raw Promise+ ARFF dataset, "
            "verify integrity and formatting anomalies, document duplicates and label conflicts, "
            "and build the clean processed dataset (`data/processed/promise_plus_clean.csv`).\n\n"
            "**Policy:** `data/raw/Promise+.arff` is never modified."
        ),
        new_code_cell(
            "from pathlib import Path\n"
            "import json\n"
            "import sys\n"
            "import pandas as pd\n\n"
            "ROOT = Path.cwd().resolve()\n"
            "if not (ROOT / 'src').exists():\n"
            "    ROOT = ROOT.parent\n"
            "sys.path.insert(0, str(ROOT / 'src'))\n\n"
            "from briefready.arff_parser import parse_arff_file\n"
            "from briefready.preprocess import CLASS_LABELS, CLASS_NAMES, load_processed_dataset\n\n"
            "RAW_PATH = ROOT / 'data' / 'raw' / 'Promise+.arff'\n"
            "PREP_REPORT_PATH = ROOT / 'data' / 'processed' / 'preprocessing_report.json'\n"
            "CLEAN_CSV = ROOT / 'data' / 'processed' / 'promise_plus_clean.csv'\n"
            "EXCLUDED_CSV = ROOT / 'data' / 'processed' / 'excluded_rows.csv'\n"
            "print('Workspace root:', ROOT)"
        ),
        new_markdown_cell("## 1. Read-Only Raw ARFF Integrity & Parser Verification"),
        new_code_cell(
            "doc = parse_arff_file(RAW_PATH, allow_missing_label_separator=True, strict=True)\n"
            "meta = doc.file_metadata\n"
            "print(f'Path: {meta.path}')\n"
            "print(f'Size: {meta.size_bytes:,} bytes | MD5: {meta.md5}')\n"
            "print(f'SHA-256: {meta.sha256}')\n"
            "print(f'Records parsed: {len(doc.records):,} | Errors: {len(doc.errors)} | Warnings: {len(doc.warnings):,}')\n"
            "print(f'Missing label separator rows: {sum(r.missing_label_separator for r in doc.records):,}')"
        ),
        new_markdown_cell("## 2. Preprocessing Summary & Documented Exclusions"),
        new_code_cell(
            "prep = json.loads(PREP_REPORT_PATH.read_text(encoding='utf-8'))\n"
            "print('Raw records:', prep['raw_dataset']['record_count'])\n"
            "print('Conflicting-label groups excluded:', prep['exclusions']['conflicting_label_groups'])\n"
            "print('Conflicting-label rows excluded:', prep['exclusions']['conflicting_label_rows_excluded'])\n"
            "print('Same-label duplicate groups:', prep['exclusions']['same_label_duplicate_groups'])\n"
            "print('Cross-project same-label duplicate groups:', prep['exclusions']['cross_project_same_label_duplicate_groups'])\n"
            "print('Same-label duplicate rows removed:', prep['exclusions']['same_label_duplicate_rows_removed'])\n"
            "print('Processed clean records:', prep['processed_dataset']['record_count'])\n"
            "print('Processed CSV SHA-256:', prep['processed_dataset']['sha256'])"
        ),
        new_markdown_cell("## 3. Excluded Conflict Groups"),
        new_code_cell(
            "excluded_df = pd.read_csv(EXCLUDED_CSV)\n"
            "print('Exclusion breakdown by reason:')\n"
            "display(excluded_df['reason'].value_counts().to_frame('count'))\n\n"
            "conflicts_df = excluded_df[excluded_df['reason'] == 'conflicting_labels']\n"
            "display(conflicts_df[['line_number', 'project_id', 'source_group', 'label', 'conflicting_labels', 'requirement_text']])"
        ),
        new_markdown_cell("## 4. Class Distribution & Project Coverage (Raw vs. Processed)"),
        new_code_cell(
            "clean_rows = load_processed_dataset(CLEAN_CSV)\n"
            "clean_df = pd.DataFrame(clean_rows)\n"
            "summary_rows = []\n"
            "for lbl in CLASS_LABELS:\n"
            "    summary_rows.append({\n"
            "        'Label': lbl,\n"
            "        'Category': CLASS_NAMES[lbl],\n"
            "        'Raw Count': prep['raw_dataset']['class_counts'][lbl],\n"
            "        'Processed Count': prep['processed_dataset']['class_counts'][lbl],\n"
            "        'Distinct Projects (Processed)': prep['processed_dataset']['distinct_projects_per_class'][lbl],\n"
            "    })\n"
            "summary_df = pd.DataFrame(summary_rows)\n"
            "display(summary_df)\n"
            "print('Minimum distinct projects per class:', summary_df['Distinct Projects (Processed)'].min())"
        ),
        new_markdown_cell("## 5. Source Provenance Breakdown (`ProjectID` Retained Only for Splitting)"),
        new_code_cell(
            "prov = clean_df.groupby('source_group').agg(\n"
            "    projects=('project_id', 'nunique'),\n"
            "    records=('record_id', 'count'),\n"
            ").reset_index()\n"
            "display(prov)\n"
            "print('Feature policy:', prep['feature_policy'])"
        ),
    ]
    return new_notebook(cells=cells, metadata={"language_info": {"name": "python"}})


def _build_nb02() -> nbformat.NotebookNode:
    cells = [
        new_markdown_cell(
            "# 02 — Model Training, Evaluation, and Verification (Stage 2)\n\n"
            "This reproducible notebook inspects the outputs produced by `briefready.modeling`: "
            "the project-disjoint train/test split, nested group-aware 5-fold cross-validation "
            "comparison across the majority baseline and three supervised classifiers, "
            "held-out test evaluation of the selected model, confusion matrix, and live "
            "reload verification of the saved `joblib` pipeline.\n\n"
            "**No raw or processed logic is duplicated here** — all helpers come from `src/briefready/`."
        ),
        new_code_cell(
            "from pathlib import Path\n"
            "import json\n"
            "import sys\n"
            "import joblib\n"
            "import pandas as pd\n"
            "from IPython.display import Image, display\n\n"
            "ROOT = Path.cwd().resolve()\n"
            "if not (ROOT / 'src').exists():\n"
            "    ROOT = ROOT.parent\n"
            "sys.path.insert(0, str(ROOT / 'src'))\n\n"
            "from briefready.modeling import MODEL_DISPLAY_NAMES, predict_requirement\n"
            "from briefready.preprocess import CLASS_LABELS, CLASS_NAMES\n\n"
            "EVAL_PATH = ROOT / 'reports' / 'model_evaluation.json'\n"
            "META_PATH = ROOT / 'models' / 'model_metadata.json'\n"
            "MODEL_PATH = ROOT / 'models' / 'briefready_pipeline.joblib'\n"
            "FIG_DIR = ROOT / 'reports' / 'figures'\n\n"
            "eval_report = json.loads(EVAL_PATH.read_text(encoding='utf-8'))\n"
            "model_meta = json.loads(META_PATH.read_text(encoding='utf-8'))\n"
            "print('Loaded evaluation report and metadata successfully.')"
        ),
        new_markdown_cell("## 1. Project-Disjoint Split & Zero-Leakage Checks"),
        new_code_cell(
            "split = eval_report['split_summary']\n"
            "print(f\"Strategy: {split['strategy']}\")\n"
            "print(f\"Selected test fold: {split['selected_fold_as_test']}\")\n"
            "print(f\"Train: {split['train_rows']:,} rows ({split['train_ratio']*100:.2f}%), {split['train_projects']} projects\")\n"
            "print(f\"Test : {split['test_rows']:,} rows ({split['test_ratio']*100:.2f}%), {split['test_projects']} projects\")\n"
            "print(f\"Shared ProjectIDs: {split['shared_project_ids']} | Shared normalized texts: {split['shared_normalized_texts']}\")\n"
            "print(f\"All 12 classes in train: {split['all_classes_in_train']} | in test: {split['all_classes_in_test']}\")\n\n"
            "split_table = pd.DataFrame([\n"
            "    {\n"
            "        'Label': lbl,\n"
            "        'Category': CLASS_NAMES[lbl],\n"
            "        'Train': split['train_class_counts'][lbl],\n"
            "        'Test': split['test_class_counts'][lbl],\n"
            "    }\n"
            "    for lbl in CLASS_LABELS\n"
            "])\n"
            "display(split_table)"
        ),
        new_markdown_cell("## 2. Class Distribution Chart"),
        new_code_cell("display(Image(filename=str(FIG_DIR / 'class_distribution.png')))"),
        new_markdown_cell("## 3. Nested Group-Aware Cross-Validation Model Comparison"),
        new_code_cell(
            "cv = eval_report['cross_validation_results']\n"
            "rows = []\n"
            "for key in ['majority_baseline', 'multinomial_nb', 'logistic_regression', 'linear_svc']:\n"
            "    s = cv[key]['outer_cv_summary']\n"
            "    rows.append({\n"
            "        'Model': MODEL_DISPLAY_NAMES[key],\n"
            "        'Accuracy': f\"{s['accuracy']['mean']:.4f} ± {s['accuracy']['std']:.4f}\",\n"
            "        'Macro Precision': f\"{s['macro_precision']['mean']:.4f} ± {s['macro_precision']['std']:.4f}\",\n"
            "        'Macro Recall': f\"{s['macro_recall']['mean']:.4f} ± {s['macro_recall']['std']:.4f}\",\n"
            "        'Macro F1 (selection)': f\"{s['macro_f1']['mean']:.4f} ± {s['macro_f1']['std']:.4f}\",\n"
            "        'Weighted F1': f\"{s['weighted_f1']['mean']:.4f} ± {s['weighted_f1']['std']:.4f}\",\n"
            "    })\n"
            "display(pd.DataFrame(rows))\n"
            "print('Selected model:', eval_report['selected_model']['display_name'])\n"
            "print('Final inner-CV hyperparameters:', eval_report['selected_model']['best_params'])\n"
            "display(Image(filename=str(FIG_DIR / 'model_comparison.png')))"
        ),
        new_markdown_cell("## 4. Held-Out Test Set Evaluation (Untouched During Selection & Tuning)"),
        new_code_cell(
            "test_m = eval_report['held_out_test_evaluation']['metrics']\n"
            "print('Held-out test summary metrics:')\n"
            "for k, v in test_m.items():\n"
            "    print(f'  {k}: {v:.4f}')\n\n"
            "per_cls = eval_report['held_out_test_evaluation']['per_class']\n"
            "pc_df = pd.DataFrame([\n"
            "    {\n"
            "        'Label': lbl,\n"
            "        'Category': per_cls[lbl]['category_name'],\n"
            "        'Precision': round(per_cls[lbl]['precision'], 4),\n"
            "        'Recall': round(per_cls[lbl]['recall'], 4),\n"
            "        'F1-score': round(per_cls[lbl]['f1-score'], 4),\n"
            "        'Support': per_cls[lbl]['support'],\n"
            "    }\n"
            "    for lbl in CLASS_LABELS\n"
            "])\n"
            "display(pc_df)\n"
            "display(Image(filename=str(FIG_DIR / 'confusion_matrix.png')))"
        ),
        new_markdown_cell("## 5. Saved Joblib Pipeline Reload & Unseen Requirement Smoke Check"),
        new_code_cell(
            "pipeline = joblib.load(MODEL_PATH)\n"
            "print('Pipeline steps:', list(pipeline.named_steps.keys()))\n"
            "print('Score note:', model_meta['methodology']['probability_warning'])\n\n"
            "unseen_examples = [\n"
            "    'The system shall encrypt all customer passwords and restrict access to authenticated administrators.',\n"
            "    'The web interface shall respond to search queries within 2 seconds under normal load.',\n"
            "    'The product shall comply with GDPR data retention and deletion regulations.',\n"
            "    'The application shall allow managers to export monthly sales reports as CSV files.',\n"
            "]\n"
            "preds = [predict_requirement(pipeline, txt) | {'requirement': txt} for txt in unseen_examples]\n"
            "display(pd.DataFrame(preds)[['predicted_label', 'predicted_name', 'classifier', 'probabilities_available', 'requirement']])"
        ),
    ]
    return new_notebook(cells=cells, metadata={"language_info": {"name": "python"}})


def _write_and_execute(nb: nbformat.NotebookNode, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    client = NotebookClient(nb, timeout=120, kernel_name="python3", resources={"metadata": {"path": str(ROOT)}})
    client.execute()
    nbformat.write(nb, path)
    print(f"Executed and saved: {path}")


def main() -> None:
    _write_and_execute(_build_nb01(), NOTEBOOKS_DIR / "01_dataset_inspection_and_preprocessing.ipynb")
    _write_and_execute(_build_nb02(), NOTEBOOKS_DIR / "02_model_training_and_evaluation.ipynb")


if __name__ == "__main__":
    main()
