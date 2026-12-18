"""Tests for Stage 2 preprocessing, leakage-free splitting, and saved model pipeline."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import joblib
import numpy as np
import pytest

from briefready.modeling import (
    create_project_disjoint_split,
    predict_requirement,
)
from briefready.preprocess import (
    CLASS_LABELS,
    CLASS_NAMES,
    load_processed_dataset,
    normalize_text,
    preprocess_promise_plus,
)

ROOT = Path(__file__).resolve().parent.parent
RAW_ARFF = ROOT / "data" / "raw" / "Promise+.arff"
PROCESSED_CSV = ROOT / "data" / "processed" / "promise_plus_clean.csv"
PREP_REPORT = ROOT / "data" / "processed" / "preprocessing_report.json"
MODEL_PATH = ROOT / "models" / "briefready_pipeline.joblib"
METADATA_PATH = ROOT / "models" / "model_metadata.json"


class TestPreprocessing:
    def test_normalize_text_case_and_whitespace(self) -> None:
        assert normalize_text("  The  System\tShall\nLog. ") == "the system shall log."

    def test_dedup_and_conflict_exclusion_on_synthetic_arff(self, tmp_path: Path) -> None:
        arff = """\
@RELATION nfr
@ATTRIBUTE ProjectID {1,2,3}
@ATTRIBUTE RequirementText string
@ATTRIBUTE _class_ {F,A,L,LF,MN,O,PE,SC,SE,US,FT,PO}

%University={1}
%Industry={2}

@DATA
1,'The system shall log events.',SE
2,'  the   system shall log events. ',SE
1,'Conflicting requirement.',F
3,'conflicting   requirement.',SE
3,'Unique valid requirement.',PE
"""
        raw_file = tmp_path / "sample.arff"
        raw_file.write_text(arff, encoding="utf-8")
        out_dir = tmp_path / "processed"
        report = preprocess_promise_plus(raw_file, out_dir)

        assert report["raw_dataset"]["record_count"] == 5
        assert report["exclusions"]["same_label_duplicate_rows_removed"] == 1
        assert report["exclusions"]["cross_project_same_label_duplicate_groups"] == 1
        assert report["exclusions"]["conflicting_label_groups"] == 1
        assert report["exclusions"]["conflicting_label_rows_excluded"] == 2
        assert report["processed_dataset"]["record_count"] == 2

        cleaned = load_processed_dataset(out_dir / "promise_plus_clean.csv")
        assert [r["requirement_text"] for r in cleaned] == [
            "The system shall log events.",
            "Unique valid requirement.",
        ]
        # Original text preserved verbatim (not lowercased in requirement_text)
        assert cleaned[0]["project_id"] == "1"

    def test_raw_promise_plus_unchanged_and_clean_csv_leak_free(self) -> None:
        assert RAW_ARFF.exists()
        raw_md5 = hashlib.md5(RAW_ARFF.read_bytes()).hexdigest()
        assert raw_md5 == "f9227908ff871ccf9a30f53aa61c921a"

        assert PROCESSED_CSV.exists()
        assert PREP_REPORT.exists()
        rows = load_processed_dataset(PROCESSED_CSV)
        report = json.loads(PREP_REPORT.read_text(encoding="utf-8"))

        assert len(rows) == 3560
        assert report["raw_dataset"]["record_count"] == 3677
        assert report["exclusions"]["conflicting_label_rows_excluded"] == 8
        assert report["exclusions"]["same_label_duplicate_rows_removed"] == 109
        assert len({r["normalized_text"] for r in rows}) == len(rows)


class TestLeakageAwareSplit:
    def test_split_has_zero_project_or_text_overlap_and_full_class_coverage(self) -> None:
        rows = load_processed_dataset(PROCESSED_CSV)
        train_idx, test_idx, summary = create_project_disjoint_split(rows)

        train_projects = {rows[i]["project_id"] for i in train_idx}
        test_projects = {rows[i]["project_id"] for i in test_idx}
        assert train_projects.isdisjoint(test_projects)

        train_texts = {rows[i]["normalized_text"] for i in train_idx}
        test_texts = {rows[i]["normalized_text"] for i in test_idx}
        assert train_texts.isdisjoint(test_texts)

        assert {rows[i]["label"] for i in train_idx} == set(CLASS_LABELS)
        assert {rows[i]["label"] for i in test_idx} == set(CLASS_LABELS)
        assert summary["shared_project_ids"] == 0
        assert summary["shared_normalized_texts"] == 0
        assert 0.15 <= summary["test_ratio"] <= 0.25

    def test_split_raises_instead_of_silent_random_fallback(self) -> None:
        # Only 1 distinct project for FT -> impossible to split project-disjointly
        synthetic_rows = []
        for idx, lbl in enumerate(CLASS_LABELS):
            n_projects = 1 if lbl == "FT" else 3
            for p in range(n_projects):
                synthetic_rows.append(
                    {
                        "record_id": str(idx * 10 + p),
                        "line_number": str(idx * 10 + p),
                        "project_id": f"{lbl}_{p}",
                        "label": lbl,
                        "requirement_text": f"Sample requirement {lbl} {p}",
                        "normalized_text": f"sample requirement {lbl.lower()} {p}",
                    }
                )
        with pytest.raises(ValueError, match="fewer than 2 distinct projects"):
            create_project_disjoint_split(synthetic_rows)


class TestSavedPipelineAndMetadata:
    @pytest.mark.skipif(not MODEL_PATH.exists(), reason="Trained pipeline not yet exported")
    def test_saved_pipeline_reloads_and_predicts_new_requirements(self) -> None:
        pipeline = joblib.load(MODEL_PATH)
        assert "tfidf" in pipeline.named_steps
        assert "clf" in pipeline.named_steps

        samples = [
            "The system shall encrypt all user passwords using bcrypt before storing them in the database.",
            "The web portal shall load the dashboard page within 2 seconds for 95% of requests.",
            "The application shall allow registered users to create, edit, and delete project tasks.",
        ]
        for text in samples:
            result = predict_requirement(pipeline, text)
            assert result["predicted_label"] in CLASS_LABELS
            assert result["predicted_name"] == CLASS_NAMES[result["predicted_label"]]
            if result["classifier"] == "LinearSVC":
                assert result["probabilities_available"] is False
                assert "NOT reported as probabilities" in result["calibration_note"]

    @pytest.mark.skipif(not METADATA_PATH.exists(), reason="Model metadata not yet exported")
    def test_model_metadata_completeness(self) -> None:
        meta = json.loads(METADATA_PATH.read_text(encoding="utf-8"))
        assert meta["class_labels"] == list(CLASS_LABELS)
        assert meta["class_names"] == CLASS_NAMES
        assert meta["dataset"]["raw_arff_md5"] == "f9227908ff871ccf9a30f53aa61c921a"
        assert "scikit-learn" in meta["dependency_versions"]
        assert "joblib" in meta["dependency_versions"]
        assert meta["methodology"]["group_column"] == "project_id"
        assert meta["methodology"]["selection_metric"] == "Macro F1-score"
        assert "held_out_test_metrics" in meta["evaluation_results"]
        assert "held_out_test_per_class" in meta["evaluation_results"]
        assert "probability_warning" in meta["methodology"]
