"""Offline direct prediction, input limits and hosted access for Stage 9C."""
from unittest.mock import Mock

import joblib
import pytest
from fastapi.testclient import TestClient

from briefready.api.app import create_app
from briefready.config import Settings
from briefready.preprocess import CLASS_NAMES


@pytest.fixture(scope="module")
def client():
    with TestClient(create_app(Settings())) as c:
        yield c


def test_saved_model_parity(client, monkeypatch):
    engine = client.app.state.engine
    forbidden = Mock(side_effect=AssertionError("No project analysis or refinement expected"))
    monkeypatch.setattr(engine, "analyze", forbidden)
    monkeypatch.setattr(engine, "clarify", forbidden)
    texts = [
        "Students can reserve books.",
        "Search results must appear within two seconds.",
        "Only registered staff can view personal records.",
        "The application must comply with the privacy law.",
        "The service must remain available during maintenance.",
        "The system shall support 1,000 concurrent users.",
        "Members can download their café receipts.",
        "Students can reserve books.",
    ]
    expected = joblib.load(Settings().model_path).predict(texts).tolist()
    for batch in [texts[:1], texts]:
        response = client.post("/api/classify", json={"statements": batch})
        assert response.status_code == 200
        predictions = response.json()
        assert [p["predicted_label"] for p in predictions] == expected[:len(batch)]
        for p in predictions:
            assert p["predicted_name"] == CLASS_NAMES[p["predicted_label"]]
            assert p["classifier"] == "LinearSVC"
            assert p["probabilities_available"] is False
            assert set(p) == {"predicted_label", "predicted_name", "classifier",
                              "probabilities_available", "calibration_note"}
    forbidden.assert_not_called()


@pytest.mark.parametrize("statements", [
    [], [" "], ["one", ""], [23], [None], "not a list", ["bad\nline"], ["a\tb"],
    ["\x00"], ["x" * 1001], ["x"] * 51, ["x" * 1000] * 12 + ["y"],
])
def test_reject_whole_batch(client, statements, monkeypatch):
    predict = Mock(side_effect=AssertionError("Batch should be rejected before inference"))
    monkeypatch.setattr(client.app.state.classifier, "predict", predict)
    response = client.post("/api/classify", json={"statements": statements})
    assert response.status_code == 422
    assert response.json()["error_code"] == "VALIDATION_ERROR"
    predict.assert_not_called()


def test_exact_limits_and_no_live_option(client):
    for items in [["x"] * 50, ["y" * 1000] * 12]:
        response = client.post("/api/classify", json={"statements": items})
        assert response.status_code == 200 and len(response.json()) == len(items)
    for key in ["mode", "project_description", "brief_id"]:
        response = client.post("/api/classify", json={"statements": ["Example"], key: "live"})
        assert response.status_code == 422
    assert client.post("/api/classify", json={"statements": ["x" * 524288]}).status_code == 413


def test_unavailable_before_startup():
    response = TestClient(create_app(Settings())).post("/api/classify", json={"statements": ["Example"]})
    assert response.status_code == 503
    assert response.json()["error_code"] == "MODEL_NOT_LOADED"
