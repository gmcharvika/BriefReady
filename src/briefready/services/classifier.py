"""Singleton loader and inference wrapper for the Stage 2 joblib pipeline."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import joblib
from sklearn.pipeline import Pipeline

from ..modeling import predict_requirement
from ..preprocess import CLASS_LABELS, CLASS_NAMES
from ..schemas import MLPrediction, ModelInfoResponse


class MLClassifierService:
    """Loads the trained Promise+ pipeline once and serves independent predictions.

    Reuses `briefready.modeling.predict_requirement` verbatim and never exposes
    uncalibrated LinearSVC decision margins as probabilities or percentages.
    """

    def __init__(self, model_path: Path, metadata_path: Path) -> None:
        self._model_path = model_path
        self._metadata_path = metadata_path
        self._pipeline: Pipeline | None = None
        self._metadata: dict[str, Any] | None = None

    def load(self) -> None:
        if not self._model_path.exists():
            raise FileNotFoundError(f"Trained model pipeline not found: {self._model_path}")
        if not self._metadata_path.exists():
            raise FileNotFoundError(f"Model metadata not found: {self._metadata_path}")
        self._pipeline = joblib.load(self._model_path)
        self._metadata = json.loads(self._metadata_path.read_text(encoding="utf-8"))

    @property
    def is_loaded(self) -> bool:
        return self._pipeline is not None and self._metadata is not None

    @property
    def metadata(self) -> dict[str, Any]:
        if self._metadata is None:
            raise RuntimeError("MLClassifierService has not been loaded yet.")
        return self._metadata

    def predict(self, requirement_text: str) -> MLPrediction:
        if self._pipeline is None:
            raise RuntimeError("MLClassifierService has not been loaded yet.")
        raw = predict_requirement(self._pipeline, requirement_text)
        return MLPrediction(
            predicted_label=raw["predicted_label"],
            predicted_name=raw["predicted_name"],
            classifier=raw["classifier"],
            probabilities_available=False,
            calibration_note=raw["calibration_note"],
        )

    def get_model_info(self) -> ModelInfoResponse:
        meta = self.metadata
        return ModelInfoResponse(
            selected_algorithm=meta["selected_algorithm"],
            selected_algorithm_display_name=meta["selected_algorithm_display_name"],
            classifier_class=meta["classifier_class"],
            class_labels=meta.get("class_labels", list(CLASS_LABELS)),
            class_names=meta.get("class_names", CLASS_NAMES),
            best_hyperparameters=meta["best_hyperparameters"],
            tfidf_parameters=meta["tfidf_parameters"],
            dataset={**meta["dataset"], "processed_csv": "data/processed/promise_plus_clean.csv"},
            methodology=meta["methodology"],
            evaluation_results=meta["evaluation_results"],
            dependency_versions=meta["dependency_versions"],
            probability_disclaimer=meta["methodology"]["probability_warning"],
        )
