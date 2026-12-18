"""Stage 2 leakage-aware splitting, model training, evaluation, and export.

Reuses the processed Promise+ dataset created by `briefready.preprocess`.
Enforces project-disjoint and normalized-text-disjoint splits, trains all
models inside scikit-learn Pipelines with TF-IDF fitted strictly inside
training folds, selects the best model by validation Macro F1-score, and
evaluates the untouched held-out test set exactly once.
"""

from __future__ import annotations

from collections import Counter, defaultdict
import csv
import importlib.metadata
import json
from pathlib import Path
import platform
import sys
from typing import Any

import joblib
import numpy as np
from sklearn.dummy import DummyClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import GridSearchCV, StratifiedGroupKFold
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

from .preprocess import CLASS_LABELS, CLASS_NAMES, load_processed_dataset

RANDOM_STATE = 42
OUTER_SPLITS = 5
CV_SPLITS = 5
INNER_CV_SPLITS = 3
TARGET_TEST_RATIO = 0.20

TFIDF_PARAMS: dict[str, Any] = {
    "lowercase": True,
    "ngram_range": (1, 2),
    "sublinear_tf": True,
    "min_df": 1,
    "strip_accents": None,
}

MODEL_DISPLAY_NAMES: dict[str, str] = {
    "majority_baseline": "Majority Baseline (DummyClassifier)",
    "multinomial_nb": "Multinomial Naive Bayes",
    "logistic_regression": "Logistic Regression (balanced)",
    "linear_svc": "Linear SVM (LinearSVC, balanced)",
}


def _make_tfidf() -> TfidfVectorizer:
    return TfidfVectorizer(**TFIDF_PARAMS)


def create_project_disjoint_split(
    rows: list[dict[str, str]],
    *,
    n_splits: int = OUTER_SPLITS,
    random_state: int = RANDOM_STATE,
    target_test_ratio: float = TARGET_TEST_RATIO,
    output_dir: Path | None = None,
) -> tuple[np.ndarray, np.ndarray, dict[str, Any]]:
    """Create a deterministic project-disjoint train/test split (~80/20).

    Uses StratifiedGroupKFold grouped by `project_id`. Requires ALL 12 classes
    to be present in both the training and held-out test partitions; raises a
    ValueError instead of silently falling back to a row-level random split.
    """
    y = np.array([r["label"] for r in rows])
    groups = np.array([r["project_id"] for r in rows])
    norm_texts = np.array([r["normalized_text"] for r in rows])
    expected_classes = set(CLASS_LABELS)

    # Pre-check per-class distinct project counts.
    projects_by_class: dict[str, set[str]] = defaultdict(set)
    for lbl, gid in zip(y, groups):
        projects_by_class[lbl].add(str(gid))
    insufficient = {
        lbl: len(projects_by_class[lbl])
        for lbl in CLASS_LABELS
        if len(projects_by_class[lbl]) < 2
    }
    if insufficient:
        raise ValueError(
            "Cannot construct a project-disjoint split with full class coverage. "
            f"Classes present in fewer than 2 distinct projects: {insufficient}"
        )

    splitter = StratifiedGroupKFold(
        n_splits=n_splits, shuffle=True, random_state=random_state
    )

    candidates: list[tuple[float, int, np.ndarray, np.ndarray]] = []
    fold_diagnostics: list[dict[str, Any]] = []

    for fold_idx, (train_idx, test_idx) in enumerate(splitter.split(rows, y, groups)):
        train_classes = set(y[train_idx])
        test_classes = set(y[test_idx])
        missing_train = sorted(expected_classes - train_classes)
        missing_test = sorted(expected_classes - test_classes)
        test_ratio = len(test_idx) / len(rows)

        fold_diagnostics.append(
            {
                "fold": fold_idx,
                "train_rows": int(len(train_idx)),
                "test_rows": int(len(test_idx)),
                "test_ratio": round(test_ratio, 4),
                "train_projects": int(len(set(groups[train_idx]))),
                "test_projects": int(len(set(groups[test_idx]))),
                "missing_classes_in_train": missing_train,
                "missing_classes_in_test": missing_test,
                "valid_full_coverage": not missing_train and not missing_test,
            }
        )
        if not missing_train and not missing_test:
            candidates.append(
                (abs(test_ratio - target_test_ratio), fold_idx, train_idx, test_idx)
            )

    if not candidates:
        raise ValueError(
            "StratifiedGroupKFold produced no fold with all 12 classes present in both "
            f"train and test partitions. Fold diagnostics: {fold_diagnostics}"
        )

    candidates.sort(key=lambda item: (item[0], item[1]))
    _, selected_fold, train_idx, test_idx = candidates[0]

    # Strict leakage assertions
    train_projects = set(groups[train_idx])
    test_projects = set(groups[test_idx])
    shared_projects = train_projects & test_projects
    if shared_projects:
        raise AssertionError(f"Project leakage detected: {sorted(shared_projects)}")

    train_texts = set(norm_texts[train_idx])
    test_texts = set(norm_texts[test_idx])
    shared_texts = train_texts & test_texts
    if shared_texts:
        raise AssertionError(
            f"Normalized duplicate text leakage detected: {len(shared_texts)} shared texts"
        )

    train_counts = Counter(y[train_idx])
    test_counts = Counter(y[test_idx])

    split_summary: dict[str, Any] = {
        "strategy": f"StratifiedGroupKFold(n_splits={n_splits}, shuffle=True, random_state={random_state})",
        "group_column": "project_id",
        "selected_fold_as_test": int(selected_fold),
        "target_test_ratio": target_test_ratio,
        "train_rows": int(len(train_idx)),
        "train_ratio": round(len(train_idx) / len(rows), 4),
        "test_rows": int(len(test_idx)),
        "test_ratio": round(len(test_idx) / len(rows), 4),
        "train_projects": int(len(train_projects)),
        "test_projects": int(len(test_projects)),
        "shared_project_ids": 0,
        "shared_normalized_texts": 0,
        "all_classes_in_train": True,
        "all_classes_in_test": True,
        "train_class_counts": {lbl: int(train_counts[lbl]) for lbl in CLASS_LABELS},
        "test_class_counts": {lbl: int(test_counts[lbl]) for lbl in CLASS_LABELS},
        "distinct_projects_per_class_total": {
            lbl: len(projects_by_class[lbl]) for lbl in CLASS_LABELS
        },
        "candidate_fold_diagnostics": fold_diagnostics,
    }

    if output_dir is not None:
        output_dir.mkdir(parents=True, exist_ok=True)
        train_set = set(int(i) for i in train_idx)
        split_csv = output_dir / "split_assignments.csv"
        with split_csv.open("w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(
                f, fieldnames=("record_id", "line_number", "project_id", "label", "split")
            )
            writer.writeheader()
            for idx, r in enumerate(rows):
                writer.writerow(
                    {
                        "record_id": r["record_id"],
                        "line_number": r["line_number"],
                        "project_id": r["project_id"],
                        "label": r["label"],
                        "split": "train" if idx in train_set else "test",
                    }
                )
        (output_dir / "split_summary.json").write_text(
            json.dumps(split_summary, indent=2) + "\n", encoding="utf-8"
        )

    return train_idx, test_idx, split_summary


def _compute_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    return {
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "macro_precision": float(
            precision_score(
                y_true, y_pred, labels=list(CLASS_LABELS), average="macro", zero_division=0
            )
        ),
        "macro_recall": float(
            recall_score(
                y_true, y_pred, labels=list(CLASS_LABELS), average="macro", zero_division=0
            )
        ),
        "macro_f1": float(
            f1_score(
                y_true, y_pred, labels=list(CLASS_LABELS), average="macro", zero_division=0
            )
        ),
        "weighted_f1": float(
            f1_score(
                y_true, y_pred, labels=list(CLASS_LABELS), average="weighted", zero_division=0
            )
        ),
    }


def _build_candidates(random_state: int) -> dict[str, tuple[Pipeline, dict[str, list[Any]]]]:
    """Define the baseline and three supervised ML pipelines with compact grids."""
    return {
        "majority_baseline": (
            Pipeline(
                [
                    ("tfidf", _make_tfidf()),
                    ("clf", DummyClassifier(strategy="most_frequent")),
                ]
            ),
            {},
        ),
        "multinomial_nb": (
            Pipeline(
                [
                    ("tfidf", _make_tfidf()),
                    ("clf", MultinomialNB()),
                ]
            ),
            {
                "clf__alpha": [0.1, 0.25, 0.5, 1.0],
                "clf__fit_prior": [True, False],
            },
        ),
        "logistic_regression": (
            Pipeline(
                [
                    ("tfidf", _make_tfidf()),
                    (
                        "clf",
                        LogisticRegression(
                            class_weight="balanced",
                            max_iter=2000,
                            random_state=random_state,
                        ),
                    ),
                ]
            ),
            {
                "clf__C": [0.5, 1.0, 2.0, 5.0, 10.0],
            },
        ),
        "linear_svc": (
            Pipeline(
                [
                    ("tfidf", _make_tfidf()),
                    (
                        "clf",
                        LinearSVC(
                            class_weight="balanced",
                            max_iter=3000,
                            random_state=random_state,
                        ),
                    ),
                ]
            ),
            {
                "clf__C": [0.25, 0.5, 1.0, 2.0],
            },
        ),
    }


def _format_params(params: dict[str, Any]) -> dict[str, Any]:
    return {k.replace("clf__", ""): v for k, v in params.items()}


def _plot_class_distribution(
    raw_counts: dict[str, int],
    clean_counts: dict[str, int],
    train_counts: dict[str, int],
    test_counts: dict[str, int],
    output_path: Path,
) -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    labels = list(CLASS_LABELS)
    x = np.arange(len(labels))
    width = 0.38

    fig, axes = plt.subplots(1, 2, figsize=(14, 5.5), sharey=False)

    ax1 = axes[0]
    ax1.bar(x - width / 2, [raw_counts[l] for l in labels], width, label="Raw ARFF (n=3,677)", color="#4C78A8")
    ax1.bar(x + width / 2, [clean_counts[l] for l in labels], width, label="Processed (n=3,560)", color="#54A24B")
    ax1.set_title("Raw vs. Processed Class Distribution")
    ax1.set_xticks(x)
    ax1.set_xticklabels(labels)
    ax1.set_ylabel("Requirement Count")
    ax1.set_xlabel("Requirement Category")
    ax1.legend(frameon=False)
    ax1.grid(axis="y", alpha=0.25)

    ax2 = axes[1]
    n_train = sum(train_counts.values())
    n_test = sum(test_counts.values())
    ax2.bar(x - width / 2, [train_counts[l] for l in labels], width, label=f"Train (n={n_train:,})", color="#F58518")
    ax2.bar(x + width / 2, [test_counts[l] for l in labels], width, label=f"Held-out Test (n={n_test:,})", color="#E45756")
    ax2.set_title("Project-Disjoint Train vs. Test Split")
    ax2.set_xticks(x)
    ax2.set_xticklabels(labels)
    ax2.set_xlabel("Requirement Category")
    ax2.legend(frameon=False)
    ax2.grid(axis="y", alpha=0.25)

    fig.suptitle("Promise+ 12-Class Requirement Distribution", fontsize=13, fontweight="bold")
    fig.tight_layout()
    output_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(output_path, dpi=200)
    plt.close(fig)


def _plot_model_comparison(cv_results: dict[str, Any], selected_key: str, output_path: Path) -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    keys = ["majority_baseline", "multinomial_nb", "logistic_regression", "linear_svc"]
    short_names = [
        "Majority\nBaseline",
        "Multinomial\nNaive Bayes",
        "Logistic\nRegression",
        "LinearSVC",
    ]
    x = np.arange(len(keys))
    width = 0.2

    metrics_spec = [
        ("macro_f1", "Macro F1 (selection metric)", "#2A6F97"),
        ("accuracy", "Accuracy", "#4C956C"),
        ("macro_precision", "Macro Precision", "#F4A261"),
        ("macro_recall", "Macro Recall", "#E76F51"),
    ]

    fig, ax = plt.subplots(figsize=(11, 5.8))
    for i, (metric, label, color) in enumerate(metrics_spec):
        means = [cv_results[k]["outer_cv_summary"][metric]["mean"] for k in keys]
        stds = [cv_results[k]["outer_cv_summary"][metric]["std"] for k in keys]
        offset = (i - 1.5) * width
        bars = ax.bar(
            x + offset,
            means,
            width,
            yerr=stds,
            capsize=3,
            label=label,
            color=color,
            edgecolor="white",
            linewidth=0.6,
        )
        if metric == "macro_f1":
            for idx, bar in enumerate(bars):
                val = means[idx]
                ax.text(
                    bar.get_x() + bar.get_width() / 2,
                    val + stds[idx] + 0.015,
                    f"{val:.3f}",
                    ha="center",
                    va="bottom",
                    fontsize=8.5,
                    fontweight="bold" if keys[idx] == selected_key else "normal",
                )

    ax.set_ylim(0, 1.0)
    ax.set_xticks(x)
    ax.set_xticklabels(short_names)
    ax.set_ylabel("Score (mean ± std across 5 project-disjoint CV folds)")
    ax.set_title(
        f"Training-Set Nested Group-Aware CV Comparison (Selected: {MODEL_DISPLAY_NAMES[selected_key]})",
        fontsize=12,
        fontweight="bold",
    )
    ax.legend(loc="upper left", ncol=2, frameon=False)
    ax.grid(axis="y", alpha=0.25)
    fig.tight_layout()
    output_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(output_path, dpi=200)
    plt.close(fig)


def _plot_confusion_matrix(
    cm: np.ndarray, selected_name: str, output_path: Path
) -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    row_sums = cm.sum(axis=1, keepdims=True)
    cm_norm = np.divide(cm, row_sums, out=np.zeros_like(cm, dtype=float), where=row_sums != 0)

    fig, ax = plt.subplots(figsize=(9.8, 8.4))
    im = ax.imshow(cm_norm, interpolation="nearest", cmap="Blues", vmin=0.0, vmax=1.0)
    cbar = fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04)
    cbar.set_label("Row-normalized proportion (Recall)")

    ticks = np.arange(len(CLASS_LABELS))
    ax.set_xticks(ticks)
    ax.set_yticks(ticks)
    ax.set_xticklabels(CLASS_LABELS)
    ax.set_yticklabels(CLASS_LABELS)
    ax.set_xlabel("Predicted Category")
    ax.set_ylabel("True Category")
    ax.set_title(
        f"Held-Out Test Confusion Matrix — {selected_name}\n(Values = raw counts; color = row-normalized recall)",
        fontsize=11.5,
        fontweight="bold",
    )

    thresh = 0.5
    for i in range(cm.shape[0]):
        for j in range(cm.shape[1]):
            count = cm[i, j]
            if count > 0 or i == j:
                color = "white" if cm_norm[i, j] > thresh else "#1f2937"
                ax.text(j, i, str(count), ha="center", va="center", color=color, fontsize=8.5)

    fig.tight_layout()
    output_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(output_path, dpi=200)
    plt.close(fig)


def _collect_dependency_versions() -> dict[str, str]:
    pkgs = ["scikit-learn", "joblib", "numpy", "scipy", "pandas", "matplotlib"]
    versions: dict[str, str] = {"python": platform.python_version(), "architecture": platform.architecture()[0]}
    for pkg in pkgs:
        try:
            versions[pkg] = importlib.metadata.version(pkg)
        except importlib.metadata.PackageNotFoundError:
            versions[pkg] = "not-installed"
    return versions


def predict_requirement(pipeline: Pipeline, text: str) -> dict[str, Any]:
    """Predict a requirement category from a raw text string.

    Explicitly avoids representing uncalibrated LinearSVC decision scores as
    probabilities or confidence percentages.
    """
    pred_label = str(pipeline.predict([text])[0])
    clf = pipeline.named_steps.get("clf")
    clf_name = type(clf).__name__ if clf is not None else type(pipeline).__name__
    result: dict[str, Any] = {
        "predicted_label": pred_label,
        "predicted_name": CLASS_NAMES.get(pred_label, pred_label),
        "classifier": clf_name,
    }
    if clf is not None and hasattr(clf, "predict_proba"):
        probs = clf.predict_proba([text])[0]
        classes = list(clf.classes_)
        result["probabilities_available"] = True
        result["predicted_class_probability"] = round(float(probs[classes.index(pred_label)]), 4)
        result["calibration_note"] = "Classifier raw predict_proba output (not post-hoc calibrated)."
    else:
        result["probabilities_available"] = False
        result["calibration_note"] = (
            f"{clf_name} produces uncalibrated decision margins, which are intentionally "
            "NOT reported as probabilities or confidence percentages."
        )
    return result


def _render_evaluation_markdown(eval_report: dict[str, Any]) -> str:
    split = eval_report["split_summary"]
    cv = eval_report["cross_validation_results"]
    sel_key = eval_report["selected_model"]["key"]
    sel_name = eval_report["selected_model"]["display_name"]
    test_metrics = eval_report["held_out_test_evaluation"]["metrics"]
    per_class = eval_report["held_out_test_evaluation"]["per_class"]

    lines: list[str] = []
    lines.append("# Stage 2 Model Evaluation Report")
    lines.append("")
    lines.append("All metrics below come directly from deterministic, project-disjoint, leakage-free execution on the processed Promise+ dataset (`n = 3,560`).")
    lines.append("")
    lines.append("## 1. Data Split & Leakage Verification")
    lines.append("")
    lines.append(f"- **Strategy:** `{split['strategy']}` grouped by `project_id`")
    lines.append(f"- **Selected Test Fold:** Fold `{split['selected_fold_as_test']}`")
    lines.append(
        f"- **Train Partition:** {split['train_rows']:,} rows ({split['train_ratio']*100:.2f}%), "
        f"{split['train_projects']} distinct projects, all 12 classes present"
    )
    lines.append(
        f"- **Held-Out Test Partition:** {split['test_rows']:,} rows ({split['test_ratio']*100:.2f}%), "
        f"{split['test_projects']} distinct projects, all 12 classes present"
    )
    lines.append(f"- **Shared `ProjectID`s between train and test:** **{split['shared_project_ids']}**")
    lines.append(f"- **Shared normalized texts between train and test:** **{split['shared_normalized_texts']}**")
    lines.append("- **Predictive features:** `requirement_text` ONLY via `TfidfVectorizer` fitted strictly inside each training fold. `ProjectID`, `source_group`, and `line_number` are never passed as features.")
    lines.append("")
    lines.append("## 2. Training-Set Nested Group-Aware Cross-Validation")
    lines.append("")
    lines.append(
        f"Outer CV: `StratifiedGroupKFold(n_splits={CV_SPLITS}, shuffle=True, random_state={RANDOM_STATE})` "
        f"inside the training partition ONLY (identical folds for every model). "
        f"Inner CV for hyperparameter selection: `StratifiedGroupKFold(n_splits={INNER_CV_SPLITS})` optimizing Macro F1. "
        "The held-out test set was **not** touched during model comparison or hyperparameter tuning."
    )
    lines.append("")
    lines.append("| Model | Accuracy (mean ± std) | Macro Precision | Macro Recall | Macro F1 (mean ± std) | Weighted F1 |")
    lines.append("| --- | ---: | ---: | ---: | ---: | ---: |")
    for key in ["majority_baseline", "multinomial_nb", "logistic_regression", "linear_svc"]:
        s = cv[key]["outer_cv_summary"]
        marker = " ⭐" if key == sel_key else ""
        lines.append(
            f"| {MODEL_DISPLAY_NAMES[key]}{marker} "
            f"| {s['accuracy']['mean']:.4f} ± {s['accuracy']['std']:.4f} "
            f"| {s['macro_precision']['mean']:.4f} ± {s['macro_precision']['std']:.4f} "
            f"| {s['macro_recall']['mean']:.4f} ± {s['macro_recall']['std']:.4f} "
            f"| **{s['macro_f1']['mean']:.4f} ± {s['macro_f1']['std']:.4f}** "
            f"| {s['weighted_f1']['mean']:.4f} ± {s['weighted_f1']['std']:.4f} |"
        )
    lines.append("")
    lines.append(f"**Selected model (highest outer-CV Macro F1):** **{sel_name}** (`{sel_key}`)  ")
    lines.append(f"**Refit hyperparameters (chosen on full training set via inner `StratifiedGroupKFold`):** `{eval_report['selected_model']['best_params']}`")
    lines.append("")
    lines.append("### Per-Model Fold Macro F1 Scores & Chosen Inner-CV Params")
    lines.append("")
    for key in ["majority_baseline", "multinomial_nb", "logistic_regression", "linear_svc"]:
        folds = [f"{v:.4f}" for v in cv[key]["fold_macro_f1"]]
        lines.append(
            f"- **{MODEL_DISPLAY_NAMES[key]}:** fold Macro F1 = `[{', '.join(folds)}]`; "
            f"per-fold selected params = `{cv[key]['fold_best_params']}`"
        )
    lines.append("")
    lines.append("## 3. Held-Out Test Set Evaluation (Untouched Until Selection)")
    lines.append("")
    lines.append("| Metric | Score |")
    lines.append("| --- | ---: |")
    lines.append(f"| Accuracy | {test_metrics['accuracy']:.4f} |")
    lines.append(f"| Macro Precision | {test_metrics['macro_precision']:.4f} |")
    lines.append(f"| Macro Recall | {test_metrics['macro_recall']:.4f} |")
    lines.append(f"| **Macro F1-score** | **{test_metrics['macro_f1']:.4f}** |")
    lines.append(f"| Weighted F1-score | {test_metrics['weighted_f1']:.4f} |")
    lines.append("")
    lines.append("### Per-Class Performance on Held-Out Test Set")
    lines.append("")
    lines.append("| Label | Category | Precision | Recall | F1-score | Support |")
    lines.append("| --- | --- | ---: | ---: | ---: | ---: |")
    for lbl in CLASS_LABELS:
        m = per_class[lbl]
        lines.append(
            f"| `{lbl}` | {CLASS_NAMES[lbl]} | {m['precision']:.4f} | {m['recall']:.4f} | {m['f1-score']:.4f} | {int(m['support'])} |"
        )
    lines.append("")
    lines.append("## 4. Figures & Artifacts")
    lines.append("")
    lines.append("- Class distribution chart: [`reports/figures/class_distribution.png`](figures/class_distribution.png)")
    lines.append("- Model CV comparison chart: [`reports/figures/model_comparison.png`](figures/model_comparison.png)")
    lines.append("- Held-out test confusion matrix: [`reports/figures/confusion_matrix.png`](figures/confusion_matrix.png)")
    lines.append("- Saved joblib pipeline: `models/briefready_pipeline.joblib`")
    lines.append("- Model metadata: `models/model_metadata.json`")
    lines.append("")
    lines.append("## 5. Interpretation & Score Calibration Note")
    lines.append("")
    if sel_key == "linear_svc":
        lines.append(
            "- `LinearSVC` outputs uncalibrated signed decision margins (`decision_function`), **not** probabilities or confidence percentages. Downstream code must not present raw SVM scores as probability percentages."
        )
    else:
        lines.append(
            f"- Selected model `{sel_name}` provides raw `predict_proba` outputs; formal calibration (e.g., Platt/isotonic) is not applied in Stage 2."
        )
    lines.append(
        "- Class imbalance is severe (`F` is >61% of processed rows, while `FT` has only 35 rows across 12 projects). Minority classes evaluated across unseen projects exhibit lower recall/F1 than `F`."
    )
    lines.append("")
    return "\n".join(lines)


def run_stage2_training_and_evaluation(
    *,
    processed_csv: Path = Path("data/processed/promise_plus_clean.csv"),
    preprocessing_report_path: Path = Path("data/processed/preprocessing_report.json"),
    processed_dir: Path = Path("data/processed"),
    models_dir: Path = Path("models"),
    reports_dir: Path = Path("reports"),
) -> dict[str, Any]:
    """Execute end-to-end Stage 2 splitting, nested CV comparison, test eval, and export."""
    rows = load_processed_dataset(processed_csv)
    prep_report = json.loads(preprocessing_report_path.read_text(encoding="utf-8"))

    train_idx, test_idx, split_summary = create_project_disjoint_split(
        rows,
        n_splits=OUTER_SPLITS,
        random_state=RANDOM_STATE,
        target_test_ratio=TARGET_TEST_RATIO,
        output_dir=processed_dir,
    )

    X_train = np.array([rows[i]["requirement_text"] for i in train_idx], dtype=object)
    y_train = np.array([rows[i]["label"] for i in train_idx], dtype=object)
    groups_train = np.array([rows[i]["project_id"] for i in train_idx], dtype=object)

    X_test = np.array([rows[i]["requirement_text"] for i in test_idx], dtype=object)
    y_test = np.array([rows[i]["label"] for i in test_idx], dtype=object)

    # Identical outer CV folds inside the training partition for all 4 models.
    outer_cv = StratifiedGroupKFold(
        n_splits=CV_SPLITS, shuffle=True, random_state=RANDOM_STATE
    )
    outer_splits = list(outer_cv.split(X_train, y_train, groups_train))

    candidates = _build_candidates(RANDOM_STATE)
    cv_results: dict[str, Any] = {}

    for model_key, (pipeline, param_grid) in candidates.items():
        fold_metrics: list[dict[str, float]] = []
        fold_best_params: list[dict[str, Any]] = []

        for tr_i, val_i in outer_splits:
            if param_grid:
                inner_cv = StratifiedGroupKFold(
                    n_splits=INNER_CV_SPLITS, shuffle=True, random_state=RANDOM_STATE
                )
                search = GridSearchCV(
                    estimator=pipeline,
                    param_grid=param_grid,
                    scoring="f1_macro",
                    cv=inner_cv,
                    refit=True,
                    n_jobs=1,
                )
                search.fit(X_train[tr_i], y_train[tr_i], groups=groups_train[tr_i])
                fitted = search.best_estimator_
                fold_best_params.append(_format_params(search.best_params_))
            else:
                fitted = pipeline
                fitted.fit(X_train[tr_i], y_train[tr_i])
                fold_best_params.append({"strategy": "most_frequent"})

            y_val_pred = fitted.predict(X_train[val_i])
            fold_metrics.append(_compute_metrics(y_train[val_i], y_val_pred))

        metric_names = ["accuracy", "macro_precision", "macro_recall", "macro_f1", "weighted_f1"]
        summary = {
            m: {
                "mean": float(np.mean([fm[m] for fm in fold_metrics])),
                "std": float(np.std([fm[m] for fm in fold_metrics])),
            }
            for m in metric_names
        }
        cv_results[model_key] = {
            "display_name": MODEL_DISPLAY_NAMES[model_key],
            "param_grid": _format_params(param_grid),
            "fold_best_params": fold_best_params,
            "fold_metrics": fold_metrics,
            "fold_macro_f1": [round(fm["macro_f1"], 6) for fm in fold_metrics],
            "outer_cv_summary": summary,
        }

    # Select best model strictly by validation Macro F1-score (never test score!).
    supervised_keys = ["multinomial_nb", "logistic_regression", "linear_svc"]
    selected_key = max(
        supervised_keys,
        key=lambda k: cv_results[k]["outer_cv_summary"]["macro_f1"]["mean"],
    )
    selected_pipeline_proto, selected_param_grid = _build_candidates(RANDOM_STATE)[selected_key]

    # Refit selected model on FULL training partition using inner group-aware CV
    # for its final hyperparameter selection (still zero access to held-out test).
    final_cv = StratifiedGroupKFold(
        n_splits=CV_SPLITS, shuffle=True, random_state=RANDOM_STATE
    )
    final_search = GridSearchCV(
        estimator=selected_pipeline_proto,
        param_grid=selected_param_grid,
        scoring="f1_macro",
        cv=final_cv,
        refit=True,
        n_jobs=1,
    )
    final_search.fit(X_train, y_train, groups=groups_train)
    best_pipeline: Pipeline = final_search.best_estimator_
    best_params = _format_params(final_search.best_params_)

    # Evaluate selected pipeline ONCE on untouched held-out test set.
    y_test_pred = best_pipeline.predict(X_test)
    test_metrics = _compute_metrics(y_test, y_test_pred)
    per_class_report = classification_report(
        y_test,
        y_test_pred,
        labels=list(CLASS_LABELS),
        output_dict=True,
        zero_division=0,
    )
    per_class = {
        lbl: {
            "category_name": CLASS_NAMES[lbl],
            "precision": float(per_class_report[lbl]["precision"]),
            "recall": float(per_class_report[lbl]["recall"]),
            "f1-score": float(per_class_report[lbl]["f1-score"]),
            "support": int(per_class_report[lbl]["support"]),
        }
        for lbl in CLASS_LABELS
    }
    cm = confusion_matrix(y_test, y_test_pred, labels=list(CLASS_LABELS))

    # Save figures
    figures_dir = reports_dir / "figures"
    _plot_class_distribution(
        prep_report["raw_dataset"]["class_counts"],
        prep_report["processed_dataset"]["class_counts"],
        split_summary["train_class_counts"],
        split_summary["test_class_counts"],
        figures_dir / "class_distribution.png",
    )
    _plot_model_comparison(cv_results, selected_key, figures_dir / "model_comparison.png")
    _plot_confusion_matrix(
        cm, MODEL_DISPLAY_NAMES[selected_key], figures_dir / "confusion_matrix.png"
    )

    # Save fitted joblib pipeline
    models_dir.mkdir(parents=True, exist_ok=True)
    pipeline_path = models_dir / "briefready_pipeline.joblib"
    joblib.dump(best_pipeline, pipeline_path)

    dep_versions = _collect_dependency_versions()
    eval_report: dict[str, Any] = {
        "random_state": RANDOM_STATE,
        "tfidf_params": {
            k: list(v) if isinstance(v, tuple) else v for k, v in TFIDF_PARAMS.items()
        },
        "dataset_checksums": {
            "raw_arff_md5": prep_report["raw_dataset"]["md5"],
            "raw_arff_sha256": prep_report["raw_dataset"]["sha256"],
            "processed_csv_sha256": prep_report["processed_dataset"]["sha256"],
        },
        "split_summary": split_summary,
        "cross_validation_results": cv_results,
        "selected_model": {
            "key": selected_key,
            "display_name": MODEL_DISPLAY_NAMES[selected_key],
            "selection_criterion": "highest outer 5-fold StratifiedGroupKFold Macro F1 on training set",
            "best_params": best_params,
            "full_train_cv_best_macro_f1": float(final_search.best_score_),
            "outer_cv_macro_f1_mean": cv_results[selected_key]["outer_cv_summary"]["macro_f1"]["mean"],
            "outer_cv_macro_f1_std": cv_results[selected_key]["outer_cv_summary"]["macro_f1"]["std"],
            "probabilities_are_calibrated": False,
            "score_note": (
                "LinearSVC decision scores are uncalibrated margins and must NOT be displayed "
                "as probabilities or confidence percentages."
                if selected_key == "linear_svc"
                else "Classifier predict_proba outputs are uncalibrated raw scores."
            ),
        },
        "held_out_test_evaluation": {
            "metrics": test_metrics,
            "per_class": per_class,
            "confusion_matrix_labels": list(CLASS_LABELS),
            "confusion_matrix": cm.tolist(),
        },
        "dependency_versions": dep_versions,
    }

    metadata = {
        "model_artifact": pipeline_path.as_posix(),
        "selected_algorithm": selected_key,
        "selected_algorithm_display_name": MODEL_DISPLAY_NAMES[selected_key],
        "classifier_class": type(best_pipeline.named_steps["clf"]).__name__,
        "best_hyperparameters": best_params,
        "tfidf_parameters": eval_report["tfidf_params"],
        "class_labels": list(CLASS_LABELS),
        "class_names": CLASS_NAMES,
        "dependency_versions": dep_versions,
        "dataset": {
            "source": "Promise+ (Zenodo 12805484, CC BY 4.0)",
            "raw_arff_md5": prep_report["raw_dataset"]["md5"],
            "raw_arff_sha256": prep_report["raw_dataset"]["sha256"],
            "processed_csv": processed_csv.as_posix(),
            "processed_csv_sha256": prep_report["processed_dataset"]["sha256"],
            "raw_record_count": prep_report["raw_dataset"]["record_count"],
            "processed_record_count": prep_report["processed_dataset"]["record_count"],
        },
        "methodology": {
            "split_strategy": split_summary["strategy"],
            "group_column": "project_id",
            "features": "requirement_text only (TF-IDF fitted strictly inside training folds)",
            "model_comparison_cv": f"Nested StratifiedGroupKFold (outer={CV_SPLITS}, inner={INNER_CV_SPLITS}) on training partition only",
            "selection_metric": "Macro F1-score",
            "random_state": RANDOM_STATE,
            "probability_warning": eval_report["selected_model"]["score_note"],
        },
        "evaluation_results": {
            "validation_outer_cv_macro_f1_mean": eval_report["selected_model"]["outer_cv_macro_f1_mean"],
            "validation_outer_cv_macro_f1_std": eval_report["selected_model"]["outer_cv_macro_f1_std"],
            "held_out_test_metrics": test_metrics,
            "held_out_test_per_class": per_class,
        },
    }

    (models_dir / "model_metadata.json").write_text(
        json.dumps(metadata, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    (reports_dir / "model_evaluation.json").write_text(
        json.dumps(eval_report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    (reports_dir / "model_evaluation.md").write_text(
        _render_evaluation_markdown(eval_report), encoding="utf-8"
    )
    return eval_report
