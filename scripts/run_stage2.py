"""Run Stage 2 preprocessing, project-disjoint training, evaluation, and model export."""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

from briefready.modeling import run_stage2_training_and_evaluation  # noqa: E402
from briefready.preprocess import preprocess_promise_plus  # noqa: E402


def main() -> None:
    print("1/2 Preprocessing Promise+ dataset (read-only raw input)...")
    prep = preprocess_promise_plus(
        input_path=ROOT / "data" / "raw" / "Promise+.arff",
        output_dir=ROOT / "data" / "processed",
    )
    print(
        f"    Raw: {prep['raw_dataset']['record_count']} | "
        f"Conflicts excluded: {prep['exclusions']['conflicting_label_rows_excluded']} | "
        f"Duplicates removed: {prep['exclusions']['same_label_duplicate_rows_removed']} | "
        f"Processed: {prep['processed_dataset']['record_count']}"
    )

    print("2/2 Running project-disjoint split, nested CV comparison, test eval & export...")
    eval_report = run_stage2_training_and_evaluation(
        processed_csv=ROOT / "data" / "processed" / "promise_plus_clean.csv",
        preprocessing_report_path=ROOT / "data" / "processed" / "preprocessing_report.json",
        processed_dir=ROOT / "data" / "processed",
        models_dir=ROOT / "models",
        reports_dir=ROOT / "reports",
    )
    sel = eval_report["selected_model"]
    test = eval_report["held_out_test_evaluation"]["metrics"]
    print(
        f"    Selected model (CV Macro F1): {sel['display_name']} "
        f"({sel['outer_cv_macro_f1_mean']:.4f} +/- {sel['outer_cv_macro_f1_std']:.4f})"
    )
    print(
        f"    Held-out Test -> Accuracy: {test['accuracy']:.4f} | "
        f"Macro P: {test['macro_precision']:.4f} | "
        f"Macro R: {test['macro_recall']:.4f} | "
        f"Macro F1: {test['macro_f1']:.4f}"
    )


if __name__ == "__main__":
    main()
