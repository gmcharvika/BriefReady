"""Comprehensive Stage 3B tests using mocked Gemini responses only (0 live API calls)."""

from __future__ import annotations

import json
from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient
from google.genai import errors
import httpx2
import pytest

from briefready.api.app import create_app
from briefready.config import Settings
from briefready.preprocess import CLASS_LABELS
from briefready.services.classifier import MLClassifierService
from briefready.services.gemini_service import (
    GeminiRequirementService,
)

FAKE_SECRET = "AIzaSyTEST_SECRET_NEVER_EXPOSE_987654321"


class _FakeModels:
    def __init__(self, handler: Any) -> None:
        self._handler = handler
        self.calls: list[dict[str, Any]] = []

    def generate_content(self, **kwargs: Any) -> Any:
        self.calls.append(kwargs)
        return self._handler(**kwargs)


class _FakeGenAIClient:
    def __init__(self, handler: Any) -> None:
        self.models = _FakeModels(handler)


@pytest.fixture(scope="module")
def shared_classifier() -> MLClassifierService:
    svc = MLClassifierService(
        model_path=Settings().model_path,
        metadata_path=Settings().model_metadata_path,
    )
    svc.load()
    return svc


def _make_settings(**overrides: Any) -> Settings:
    defaults: dict[str, Any] = {
        "gemini_api_key": FAKE_SECRET,
        "gemini_model": "gemini-3.5-flash-lite",
        "gemini_timeout_seconds": 15.0,
        "gemini_max_output_tokens": 2048,
        "max_input_chars": 1000,
        "max_clarify_answers": 10,
        "max_corrections": 20,
        "demo_mode": False,
        "live_gemini_enabled": True,
        "cors_origins": ("http://localhost:5173",),
    }
    defaults.update(overrides)
    return Settings(**defaults)


def _make_client(
    classifier: MLClassifierService,
    handler: Any = None,
    **settings_overrides: Any,
) -> tuple[TestClient, _FakeGenAIClient | None]:
    cfg = _make_settings(**settings_overrides)
    fake_genai = _FakeGenAIClient(handler) if handler is not None else None
    gemini_svc = GeminiRequirementService(cfg, client=fake_genai)
    app = create_app(settings=cfg, classifier=classifier, gemini_service=gemini_svc)
    return TestClient(app), fake_genai


class TestHealthAndModelInfo:
    def test_health_never_exposes_api_key(self, shared_classifier: MLClassifierService) -> None:
        client, _ = _make_client(shared_classifier)
        assert FAKE_SECRET not in repr(client.app.state.settings)
        res = client.get("/health")
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"
        assert body["model_loaded"] is True
        assert body["gemini_configured"] is True
        assert body["gemini_model"] == "gemini-3.5-flash-lite"
        assert FAKE_SECRET not in res.text

    def test_model_info_returns_all_12_classes_and_disclaimer(
        self, shared_classifier: MLClassifierService
    ) -> None:
        client, _ = _make_client(shared_classifier)
        res = client.get("/api/model-info")
        assert res.status_code == 200
        body = res.json()
        assert body["class_labels"] == list(CLASS_LABELS)
        assert body["classifier_class"] == "LinearSVC"
        assert "uncalibrated" in body["probability_disclaimer"].lower()
        assert "held_out_test_metrics" in body["evaluation_results"]

    def test_cors_allows_configured_origin_and_blocks_other(
        self, shared_classifier: MLClassifierService
    ) -> None:
        client, _ = _make_client(shared_classifier, cors_origins=("http://localhost:5173",))
        ok = client.options(
            "/api/analyze",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "POST",
            },
        )
        assert ok.headers.get("access-control-allow-origin") == "http://localhost:5173"

        blocked = client.options(
            "/api/analyze",
            headers={
                "Origin": "https://evil.example.com",
                "Access-Control-Request-Method": "POST",
            },
        )
        assert blocked.headers.get("access-control-allow-origin") is None

    def test_wildcard_cors_rejected(self) -> None:
        from briefready.config import _parse_origins

        with pytest.raises(ValueError, match="Wildcard"):
            _parse_origins("*")


class TestAnalyzeValidationAndModes:
    def test_validation_errors_on_short_and_blank_input(
        self, shared_classifier: MLClassifierService
    ) -> None:
        client, _ = _make_client(shared_classifier)
        res_short = client.post("/api/analyze", json={"project_description": "too short"})
        assert res_short.status_code == 422
        assert res_short.json()["error_code"] == "VALIDATION_ERROR"

        res_blank = client.post("/api/analyze", json={"project_description": "            "})
        assert res_blank.status_code == 422

    def test_oversized_input_returns_413(self, shared_classifier: MLClassifierService) -> None:
        client, _ = _make_client(shared_classifier, max_input_chars=50)
        res = client.post("/api/analyze", json={"project_description": "A" * 60})
        assert res.status_code == 413
        assert res.json()["error_code"] == "INPUT_TOO_LARGE"

    def test_demo_mode_clearly_labeled_as_simulated(
        self, shared_classifier: MLClassifierService
    ) -> None:
        client, _ = _make_client(shared_classifier, gemini_api_key="")
        text = (
            "The system shall encrypt all user passwords using bcrypt. "
            "The portal must be fast and scalable for growing traffic."
        )
        res = client.post("/api/analyze", json={"project_description": text, "mode": "demo"})
        assert res.status_code == 200
        body = res.json()
        assert body["mode"] == "offline_demo"
        assert body["is_simulated"] is True
        assert "SIMULATED OFFLINE DEMO" in body["simulation_notice"]
        assert body["ai_provider_model"] is None
        assert len(body["requirements"]) == 2
        assert body["summary"]["gap_count"] >= 2
        for req in body["requirements"]:
            assert req["ml_prediction"]["probabilities_available"] is False

    def test_ml_only_mode_works_without_gemini(
        self, shared_classifier: MLClassifierService
    ) -> None:
        client, _ = _make_client(shared_classifier, gemini_api_key="")
        text = (
            "The system shall encrypt stored passwords with bcrypt. "
            "Users shall create and delete project tasks."
        )
        res = client.post("/api/analyze", json={"project_description": text, "mode": "ml_only"})
        assert res.status_code == 200
        body = res.json()
        assert body["mode"] == "ml_only"
        assert body["is_simulated"] is False
        assert len(body["requirements"]) == 2
        assert body["requirements"][0]["gemini_suggested_category"] is None
        assert body["requirements"][0]["agreement_status"] == "ml_only"
        assert body["requirements"][0]["needs_review"] is True


class TestHybridVerificationAndGeminiMocking:
    def test_live_analyze_detects_agreement_and_disagreement(
        self, shared_classifier: MLClassifierService
    ) -> None:
        # First req: ML predicts SE, Gemini suggests SE -> agree
        # Second req: ML predicts PE (2-second load), Gemini intentionally suggests US -> disagree!
        mock_payload = {
            "requirements": [
                {
                    "id": "REQ-001",
                    "text": "The system shall encrypt all user passwords using bcrypt.",
                    "source_excerpt": "encrypt all user passwords using bcrypt",
                    "suggested_category": "SE",
                    "extraction_rationale": "Explicit encryption requirement.",
                    "status": "confirmed",
                },
                {
                    "id": "REQ-002",
                    "text": "The web portal shall load the dashboard page within 2 seconds for 95% of requests.",
                    "source_excerpt": "load the dashboard page within 2 seconds",
                    "suggested_category": "US",
                    "extraction_rationale": "Affects user experience.",
                    "status": "confirmed",
                },
            ],
            "gaps": [
                {
                    "id": "GAP-001",
                    "kind": "missing_info",
                    "severity": "medium",
                    "description": "Data retention period is not specified.",
                    "source_excerpt": "",
                    "related_requirement_ids": ["REQ-001"],
                }
            ],
            "clarification_questions": [
                {
                    "id": "Q-001",
                    "question": "What is the required data retention and deletion period?",
                    "reason": "Needed for security/compliance completeness.",
                    "related_requirement_ids": ["REQ-001"],
                    "related_gap_ids": ["GAP-001"],
                }
            ],
        }

        def handler(**_kwargs: Any) -> Any:
            return SimpleNamespace(text=json.dumps(mock_payload))

        client, fake = _make_client(shared_classifier, handler=handler)
        desc = (
            "The system shall encrypt all user passwords using bcrypt. "
            "The web portal shall load the dashboard page within 2 seconds for 95% of requests."
        )
        res = client.post("/api/analyze", json={"project_description": desc, "mode": "live"})
        assert res.status_code == 200
        body = res.json()

        # Verify exactly one call and untrusted-data XML wrapping
        assert fake is not None and len(fake.models.calls) == 1
        sent_prompt = fake.models.calls[0]["contents"]
        assert "<untrusted_project_description>" in sent_prompt
        assert "</untrusted_project_description>" in sent_prompt
        assert fake.models.calls[0]["model"] == "gemini-3.5-flash-lite"

        assert body["mode"] == "live_gemini"
        assert body["is_simulated"] is False
        assert body["ai_provider_model"] == "gemini-3.5-flash-lite"
        assert body["original_description"] == desc

        r1, r2 = body["requirements"]
        assert r1["ml_prediction"]["predicted_label"] == "SE"
        assert r1["gemini_suggested_category"] == "SE"
        assert r1["agreement_status"] == "agree"
        assert r1["needs_review"] is False
        assert r1["ml_prediction"]["probabilities_available"] is False

        assert r2["ml_prediction"]["predicted_label"] == "PE"
        assert r2["gemini_suggested_category"] == "US"
        assert r2["agreement_status"] == "disagree"
        assert r2["needs_review"] is True
        assert "Needs Review" in r2["review_reason"]
        assert body["summary"]["disagreement_count"] == 1
        assert body["summary"]["needs_review_count"] == 1
        assert body["unresolved_questions_count"] == 1

    @pytest.mark.parametrize(
        "bad_text",
        [
            "",
            "{not valid json",
            json.dumps(
                {
                    "requirements": [
                        {
                            "id": "REQ-001",
                            "text": "Valid text.",
                            "source_excerpt": "Valid",
                            "suggested_category": "UNKNOWN_CAT",
                        }
                    ]
                }
            ),
        ],
    )
    def test_invalid_gemini_structured_output_returns_502(
        self, shared_classifier: MLClassifierService, bad_text: str
    ) -> None:
        client, _ = _make_client(
            shared_classifier, handler=lambda **_kw: SimpleNamespace(text=bad_text)
        )
        res = client.post(
            "/api/analyze",
            json={"project_description": "The system shall allow user login.", "mode": "live"},
        )
        assert res.status_code == 502
        assert res.json()["error_code"] == "GEMINI_INVALID_OUTPUT"

    def test_missing_api_key_returns_503(self, shared_classifier: MLClassifierService) -> None:
        client, _ = _make_client(shared_classifier, handler=None, gemini_api_key="")
        res = client.post(
            "/api/analyze",
            json={"project_description": "The system shall allow user login.", "mode": "live"},
        )
        assert res.status_code == 503
        assert res.json()["error_code"] == "GEMINI_NOT_CONFIGURED"
        assert res.json()["ml_only_available"] is True

    def test_auth_quota_and_network_errors_scrub_secrets(
        self, shared_classifier: MLClassifierService
    ) -> None:
        def raise_auth(**_kw: Any) -> Any:
            raise errors.APIError(
                401,
                {"error": {"status": "UNAUTHENTICATED", "message": f"Invalid key {FAKE_SECRET}"}},
            )

        client, fake = _make_client(shared_classifier, handler=raise_auth)
        res = client.post(
            "/api/analyze",
            json={"project_description": "The system shall allow user login.", "mode": "live"},
        )
        assert res.status_code == 401
        assert res.json()["error_code"] == "GEMINI_AUTH_ERROR"
        assert FAKE_SECRET not in res.text
        assert fake is not None and len(fake.models.calls) == 1

        def raise_quota(**_kw: Any) -> Any:
            raise errors.APIError(
                429,
                {"error": {"status": "RESOURCE_EXHAUSTED", "message": "Quota hit"}},
            )

        client_q, fake_q = _make_client(shared_classifier, handler=raise_quota)
        res_q = client_q.post(
            "/api/analyze",
            json={"project_description": "The system shall allow user login.", "mode": "live"},
        )
        assert res_q.status_code == 429
        assert res_q.json()["error_code"] == "GEMINI_QUOTA_EXCEEDED"
        assert res_q.json()["retryable"] is True
        assert fake_q is not None and len(fake_q.models.calls) == 1

        def raise_net(**_kw: Any) -> Any:
            raise TimeoutError(f"Timed out with {FAKE_SECRET}")

        client_n, _ = _make_client(shared_classifier, handler=raise_net)
        res_n = client_n.post(
            "/api/analyze",
            json={"project_description": "The system shall allow user login.", "mode": "live"},
        )
        assert res_n.status_code == 504
        assert res_n.json()["error_code"] == "GEMINI_TIMEOUT"
        assert FAKE_SECRET not in res_n.text


class TestClarificationWorkflow:
    def test_clarify_preserves_ids_answers_overrides_and_unresolved_questions(
        self, shared_classifier: MLClassifierService
    ) -> None:
        # Step 1: initial demo analyze
        client, _ = _make_client(shared_classifier, gemini_api_key="")
        desc = (
            "The system shall encrypt all user passwords using bcrypt. "
            "The portal shall be fast and reliable."
        )
        initial = client.post(
            "/api/analyze", json={"project_description": desc, "mode": "demo"}
        ).json()
        assert len(initial["clarification_questions"]) >= 2
        q_first = initial["clarification_questions"][0]["id"]
        q_second = initial["clarification_questions"][1]["id"]

        # Step 2: clarify with mocked Gemini omitting REQ-001 (verify preservation!)
        def clarify_handler(**_kw: Any) -> Any:
            return SimpleNamespace(
                text=json.dumps(
                    {
                        "updated_requirements": [
                            {
                                "id": "REQ-002",
                                "text": "The portal shall respond within 2 seconds for 95% of requests.",
                                "source_excerpt": "portal shall be fast",
                                "suggested_category": "PE",
                                "extraction_rationale": "Updated from confirmed answer.",
                                "status": "confirmed",
                            }
                        ],
                        "remaining_gaps": [
                            {
                                "id": "GAP-002",
                                "kind": "unspecified_constraint",
                                "severity": "medium",
                                "description": "Uptime target for reliable operation is still open.",
                                "source_excerpt": "reliable",
                                "related_requirement_ids": ["REQ-002"],
                            }
                        ],
                        "follow_up_questions": [
                            {
                                "id": "Q-FOLLOWUP-1",
                                "question": "What monthly uptime percentage is required?",
                                "reason": "Still unspecified.",
                                "related_requirement_ids": ["REQ-002"],
                                "related_gap_ids": ["GAP-002"],
                            }
                        ],
                    }
                )
            )

        client_live, fake = _make_client(shared_classifier, handler=clarify_handler)
        res = client_live.post(
            "/api/clarify",
            json={
                "brief_id": initial["brief_id"],
                "project_description": desc,
                "requirements": initial["requirements"],
                "gaps": initial["gaps"],
                "clarification_questions": initial["clarification_questions"],
                "answers": [
                    {"question_id": q_first, "answer": "Response time must be under 2 seconds for p95."}
                ],
                "corrections": [
                    {
                        "requirement_id": "REQ-002",
                        "corrected_category": "A",
                        "reason": "Team tracks availability SLA alongside latency.",
                    }
                ],
                "mode": "live",
            },
        )
        assert res.status_code == 200
        updated = res.json()
        assert fake is not None and len(fake.models.calls) == 1
        assert "<untrusted_input_json>" in fake.models.calls[0]["contents"]

        assert updated["brief_id"] == initial["brief_id"]
        assert updated["original_description"] == desc
        ids = {r["id"] for r in updated["requirements"]}
        assert ids == {"REQ-001", "REQ-002"}

        req2 = next(r for r in updated["requirements"] if r["id"] == "REQ-002")
        assert req2["user_corrected_category"] == "A"
        assert req2["effective_category"] == "A"
        assert req2["effective_category_name"] == "Availability"
        assert req2["agreement_status"] == "user_override"
        # Independent ML and Gemini predictions remain preserved!
        assert req2["ml_prediction"]["predicted_label"] == "PE"
        assert req2["gemini_suggested_category"] == "PE"

        q_map = {q["id"]: q for q in updated["clarification_questions"]}
        assert q_map[q_first]["status"] == "answered"
        assert q_map[q_second]["status"] == "open"
        assert q_map["Q-FOLLOWUP-1"]["status"] == "open"
        assert updated["unresolved_questions_count"] >= 2
        assert len(updated["confirmed_answers"]) == 1
        assert len(updated["user_corrections"]) == 1


DESCRIPTION = "The portal must be fast and secure."


def _round_trip(brief):
    return {
        "brief_id": brief["brief_id"],
        "project_description": brief["original_description"],
        "requirements": brief["requirements"],
        "gaps": brief["gaps"],
        "clarification_questions": brief["clarification_questions"],
        "confirmed_answers_history": brief["confirmed_answers"],
        "mode": "demo",
    }


def test_default_server_is_offline_and_loads_saved_pipeline():
    with TestClient(create_app(Settings())) as client:
        health = client.get("/health").json()
        assert health["model_loaded"] and not health["live_gemini_enabled"]
        assert len(client.get("/api/model-info").json()["class_labels"]) == 12
        brief = client.post("/api/analyze", json={"project_description": DESCRIPTION}).json()
        assert brief["mode"] == "offline_demo"
        assert brief["requirements"][0]["gemini_suggested_category"] is None
        assert brief["requirements"][0]["demo_suggested_category"]
        assert client.post("/api/clarify", json=_round_trip(brief)).status_code == 200


def test_live_blocked_even_with_key_and_client(shared_classifier):
    client, fake = _make_client(shared_classifier, lambda **kw: None, live_gemini_enabled=False)
    base = {"project_description": DESCRIPTION}
    brief = client.post("/api/analyze", json=base).json()
    assert brief["mode"] == "offline_demo"
    for path, payload in [("analyze", base), ("clarify", _round_trip(brief))]:
        result = client.post("/api/" + path, json={**payload, "mode": "live", "live_gemini_enabled": True})
        assert result.status_code == 403
        assert result.json()["error_code"] == "LIVE_GEMINI_DISABLED"
    assert client.post("/api/analyze", json={**base, "mode": "ml_only"}).status_code == 200
    assert fake.models.calls == []


def test_long_sentence_and_request_limits(shared_classifier):
    client, _ = _make_client(shared_classifier, max_input_chars=12000)
    text = "x" * 12000
    brief = client.post("/api/analyze", json={"project_description": text, "mode": "demo"}).json()
    assert brief["original_description"] == text
    assert "".join(r["text"] for r in brief["requirements"]) == text
    assert client.post("/api/clarify", json=_round_trip(brief)).status_code == 200
    assert client.post("/api/analyze", json={"project_description": "x" * 530000}).status_code == 413
    assert client.post("/api/analyze", json={
        "project_description": "Send mail. " * 101, "mode": "demo"
    }).status_code == 413
    with pytest.raises(ValueError):
        Settings(gemini_max_output_tokens=8193)


@pytest.mark.parametrize("case", ["duplicate", "answer", "correction", "history", "count", "text"])
def test_invalid_clarification_state(shared_classifier, case):
    client, _ = _make_client(shared_classifier)
    payload = _round_trip(client.post("/api/analyze", json={
        "project_description": DESCRIPTION, "mode": "demo"
    }).json())
    if case == "duplicate":
        payload["requirements"] *= 2
    elif case in ("answer", "history"):
        key = "answers" if case == "answer" else "confirmed_answers_history"
        payload[key] = [{"question_id": "unknown", "answer": "yes"}]
    elif case == "correction":
        payload["corrections"] = [{"requirement_id": "unknown", "corrected_category": "F"}]
    elif case == "count":
        payload["clarification_questions"] *= 101
    else:
        payload["requirements"][0]["text"] = "X" * 1001
    assert client.post("/api/clarify", json=payload).status_code == 422


def test_multi_round_history_and_override(shared_classifier):
    client, _ = _make_client(shared_classifier)
    brief = client.post("/api/analyze", json={"project_description": DESCRIPTION, "mode": "demo"}).json()
    initial = brief["requirements"][0]
    for index, (qid, answer) in enumerate([("Q-001", "2 seconds"), ("Q-001", "1 second"), ("Q-002", "MFA")]):
        payload = _round_trip(brief)
        payload["answers"] = [{"question_id": qid, "answer": answer}]
        if index == 0:
            payload["corrections"] = [{"requirement_id": initial["id"], "corrected_category": "SE"}]
        brief = client.post("/api/clarify", json=payload).json()
        assert brief["original_description"] == DESCRIPTION
        assert brief["requirements"][0]["effective_category"] == "SE"
        assert brief["requirements"][0]["ml_prediction"] == initial["ml_prediction"]
        if index < 2:
            assert brief["requirements"][0]["status"] == "needs_clarification"
    assert brief["unresolved_questions_count"] == 0
    assert [a["answer"] for a in brief["confirmed_answers"]] == ["2 seconds", "1 second", "MFA"]
    assert brief["clarification_questions"][0]["user_answer"] == "1 second"


@pytest.mark.parametrize("case", ["empty", "duplicate", "dangling", "blank", "refine", "exception"])
def test_bad_provider_responses(shared_classifier, case):
    def handler(**kwargs):
        if case == "exception":
            raise RuntimeError("private diagnostic " + FAKE_SECRET)
        item = {"id": "R1", "text": DESCRIPTION, "source_excerpt": DESCRIPTION, "suggested_category": "F"}
        data = {"requirements": [item]}
        if case == "duplicate":
            data["requirements"].append(item)
        elif case == "dangling":
            data["clarification_questions"] = [{"id": "Q1", "question": "Why?", "related_requirement_ids": ["R2"]}]
        elif case == "blank":
            item["text"] = "   "
        else:
            data = {}
        return SimpleNamespace(text=json.dumps(data))

    client, fake = _make_client(shared_classifier, handler)
    payload = {"project_description": DESCRIPTION}
    path = "/api/analyze"
    if case == "refine":
        brief = client.post(path, json={**payload, "mode": "demo"}).json()
        payload = _round_trip(brief)
        path = "/api/clarify"
    response = client.post(path, json={**payload, "mode": "live"})
    assert response.status_code == 502
    assert "private diagnostic" not in response.text and FAKE_SECRET not in response.text
    assert fake.models.calls[0]["config"].max_output_tokens == 2048


def test_mocked_analysis_through_refinement(shared_classifier):
    text = "The web portal shall load the dashboard page within 2 seconds for 95% of requests."
    item = {"id": "R1", "text": text, "source_excerpt": text, "suggested_category": "US"}
    responses = iter([
        {"requirements": [item], "gaps": [], "clarification_questions": [
            {"id": "Q1", "question": "Which users?", "related_requirement_ids": ["R1"]}
        ]},
        {"updated_requirements": [{**item, "status": "confirmed", "suggested_category": "PE"}],
         "remaining_gaps": [], "follow_up_questions": []},
    ])
    client, fake = _make_client(shared_classifier, lambda **kw: SimpleNamespace(text=json.dumps(next(responses))))
    first = client.post("/api/analyze", json={"mode": "live", "project_description": text}).json()
    assert first["requirements"][0]["agreement_status"] == "disagree"
    payload = _round_trip(first)
    payload.update(mode="live", answers=[{"question_id": "Q1", "answer": "Registered users"}],
                   corrections=[{"requirement_id": "R1", "corrected_category": "A"}])
    result = client.post("/api/clarify", json=payload).json()
    assert result["original_description"] == text and result["brief_id"] == first["brief_id"]
    assert result["confirmed_answers"] == payload["answers"]
    assert result["unresolved_questions_count"] == 0
    requirement = result["requirements"][0]
    assert requirement["ml_prediction"]["predicted_label"] == "PE"
    assert requirement["gemini_suggested_category"] == "PE"
    assert requirement["effective_category"] == "A"
    assert len(fake.models.calls) == 2


def test_prompt_limit_precedes_provider_call(shared_classifier):
    client, fake = _make_client(shared_classifier, lambda **kw: None)
    brief = client.post("/api/analyze", json={"mode": "demo", "project_description": DESCRIPTION}).json()
    payload = _round_trip(brief)
    payload["mode"] = "live"
    payload["requirements"] = [
        {**brief["requirements"][0], "id": f"REQ-{i:03d}", "text": "x" * 1000}
        for i in range(1, 71)
    ]
    assert client.post("/api/clarify", json=payload).status_code == 413
    assert not fake.models.calls


@pytest.mark.parametrize("status", [200, 307, 400, 408, 429, 503, 504])
def test_serialized_gemini_analysis(shared_classifier, monkeypatch, status):
    """Exercise the installed SDK down to HTTP serialization with a synthetic response."""
    client, _ = _make_client(shared_classifier)
    service = client.app.state.gemini_service
    sdk = service._get_client()
    transport = sdk._api_client._httpx_client
    requests = []
    text = "Students can reserve library books. Search should be fast."
    result = {"requirements": [{
        "id": "R1", "text": text, "source_excerpt": text, "suggested_category": "F"
    }]}
    error = {"error": {
        "code": status, "status": {
            408: "DEADLINE_EXCEEDED", 429: "RESOURCE_EXHAUSTED",
            503: "UNAVAILABLE", 504: "DEADLINE_EXCEEDED",
        }.get(status, "INVALID_ARGUMENT"),
        "message": f"Unknown name 'additional_properties': {FAKE_SECRET} {text}",
        "details": [{"fieldViolations": [{
            "field": "generation_config.response_schema.properties[0]",
            "description": "private project content",
        }]}, {"reason": FAKE_SECRET}],
    }}

    def intercept(request):
        requests.append(request)
        body = error if status != 200 else {
            "candidates": [{"content": {"role": "model", "parts": [{"text": json.dumps(result)}]}}]
        }
        return httpx2.Response(
            status, request=request,
            headers={"location": "https://example.invalid/redirect"} if status == 307 else {},
            stream=httpx2.ByteStream(json.dumps(body).encode()),
        )

    monkeypatch.setattr(transport, "_send_single_request", intercept)
    try:
        response = client.post("/api/analyze", json={"mode": "live", "project_description": text})
    finally:
        sdk.close()
    assert len(requests) == 1
    request = requests[0]
    assert request.method == "POST"
    assert request.url.host == "generativelanguage.googleapis.com"
    assert request.url.path == "/v1/models/gemini-3.5-flash-lite:generateContent"
    body = json.loads(request.content)
    assert set(body) == {"contents", "systemInstruction", "generationConfig"}
    config = body["generationConfig"]
    schema = config.pop("responseJsonSchema")
    assert config == {"responseMimeType": "application/json", "maxOutputTokens": 2048}
    _assert_structural_schema(schema)
    assert "additional_properties" not in json.dumps(schema)
    assert "additionalProperties" not in json.dumps(schema)
    req = schema["properties"]["requirements"]["items"]
    assert "suggested_category" in req["required"]
    assert set(req["properties"]["suggested_category"]["enum"]) == set(CLASS_LABELS)
    assert FAKE_SECRET not in response.text
    if status == 200:
        assert response.status_code == 200
        assert response.json()["requirements"][0]["gemini_suggested_category"] == "F"
    else:
        assert response.status_code == {408: 504, 429: 429, 503: 503, 504: 504}.get(status, 502)
        assert text not in response.text and "private project" not in response.text
    if status in {408, 429, 503, 504}:
        data = response.json()
        assert data["error_code"] == {
            429: "GEMINI_QUOTA_EXCEEDED", 503: "GEMINI_UNAVAILABLE",
        }.get(status, "GEMINI_TIMEOUT")
        assert data["retryable"] is True
        assert data["details"]["provider_http_status"] == status
        assert data["details"]["provider_status"] == error["error"]["status"]
        assert "free-tier" not in data["message"]
        assert ("timed out" in data["message"]) == (status in {408, 504})
    if status == 400:
        assert response.json()["error_code"] == "GEMINI_ERROR"
        assert response.json()["details"] == {
            "provider_http_status": 400, "provider_status": "INVALID_ARGUMENT",
            "referenced_fields": ["additionalProperties", "responseSchema"],
            "diagnostic_signals": ["UNKNOWN_FIELD"],
        }


@pytest.mark.parametrize("failure", [
    httpx2.ReadTimeout, httpx2.ConnectTimeout, httpx2.WriteTimeout, httpx2.PoolTimeout,
    httpx2.ConnectError,
])
def test_sdk_transport_failure_and_offline_recovery(shared_classifier, monkeypatch, failure):
    client, _ = _make_client(shared_classifier)
    sdk = client.app.state.gemini_service._get_client()
    attempts = []

    def intercept(request):
        attempts.append(request)
        raise failure(FAKE_SECRET, request=request)

    monkeypatch.setattr(sdk._api_client._httpx_client, "_send_single_request", intercept)
    try:
        response = client.post("/api/analyze", json={"mode": "live", "project_description": DESCRIPTION})
        offline = client.post("/api/analyze", json={"mode": "demo", "project_description": DESCRIPTION})
    finally:
        sdk.close()
    assert len(attempts) == 1
    timeout = issubclass(failure, httpx2.TimeoutException)
    assert response.status_code == (504 if timeout else 502)
    assert response.json()["error_code"] == ("GEMINI_TIMEOUT" if timeout else "GEMINI_NETWORK_ERROR")
    assert response.json()["retryable"] is True
    assert FAKE_SECRET not in response.text
    assert offline.status_code == 200 and offline.json()["is_simulated"]


def test_unknown_provider_fields_are_not_forwarded(shared_classifier):
    def handler(**kwargs):
        raise errors.ClientError(400, {"error": {
            "status": FAKE_SECRET, "message": "private unrecognized error",
            "details": [{"reason": "API_KEY_INVALID", "metadata": {"key": FAKE_SECRET}}],
        }})

    client, _ = _make_client(shared_classifier, handler)
    r = client.post("/api/analyze", json={"mode": "live", "project_description": DESCRIPTION})
    assert r.status_code == 502
    assert r.json()["details"] == {"provider_http_status": 400, "provider_reason": "API_KEY_INVALID"}
    assert FAKE_SECRET not in r.text and "private" not in r.text


def test_clarification_schema_keeps_strict_validation_local(shared_classifier):
    configs = []

    def handler(**kwargs):
        configs.append(kwargs["config"])
        return SimpleNamespace(text=json.dumps({"updated_requirements": [{
            "id": "REQ-001", "text": DESCRIPTION, "source_excerpt": DESCRIPTION,
            "suggested_category": "F", "unexpected": True,
        }]}))

    client, _ = _make_client(shared_classifier, handler)
    brief = client.post("/api/analyze", json={"mode": "demo", "project_description": DESCRIPTION}).json()
    r = client.post("/api/clarify", json={**_round_trip(brief), "mode": "live"})
    assert r.status_code == 502 and r.json()["error_code"] == "GEMINI_INVALID_OUTPUT"
    assert len(configs) == 1
    schema = configs[0].response_json_schema
    _assert_structural_schema(schema)
    assert configs[0].response_schema is None
    assert configs[0].temperature is None
    assert "additionalProperties" not in json.dumps(schema)
    assert "updated_requirements" in schema["required"]


def _assert_structural_schema(node):
    assert set(node) <= {"properties", "type", "items", "required", "enum"}
    if node["type"] == "object":
        assert set(node["required"]) == set(node["properties"])
        for child in node["properties"].values():
            _assert_structural_schema(child)
    elif node["type"] == "array":
        _assert_structural_schema(node["items"])
    else:
        assert node["type"] == "string"


@pytest.mark.parametrize(("message", "signal", "field"), [
    ("The specified schema produces a constraint that has too many states for serving.",
     "SCHEMA_COMPLEXITY", "response_json_schema"),
    ("Parameter is not supported for this model", "UNSUPPORTED_PARAMETER", "temperature"),
    ("Unknown name in field", "UNKNOWN_FIELD", "top_k"),
    ("Required field is missing", "MISSING_REQUIRED", "related_requirement_ids"),
])
def test_sanitized_rejection_signals(shared_classifier, message, signal, field):
    def reject(**kwargs):
        raise errors.ClientError(400, {"error": {
            "status": "INVALID_ARGUMENT",
            "message": "Private project text " + FAKE_SECRET,
            "details": [{"field_violations": [{
                "field": "generation_config." + field,
                "description": message + " https://example.invalid/?key=" + FAKE_SECRET,
            }]}],
        }})

    client, fake = _make_client(shared_classifier, reject)
    response = client.post("/api/analyze", json={"mode": "live", "project_description": DESCRIPTION})
    assert response.status_code == 502 and len(fake.models.calls) == 1
    details = response.json()["details"]
    assert details["diagnostic_signals"] == [signal]
    assert field.replace("_", "").lower() in {
        name.replace("_", "").lower() for name in details["referenced_fields"]
    }
    for private in (message, "Private project text", FAKE_SECRET, "example.invalid"):
        assert private not in response.text


@pytest.mark.parametrize("case", ["list", "nested_list", "length", "blank", "category"])
def test_local_validation_after_schema_projection(shared_classifier, case):
    item = {"id": "R1", "text": DESCRIPTION, "source_excerpt": DESCRIPTION,
            "suggested_category": "F"}
    payload = {"requirements": [item]}
    if case == "list":
        payload["requirements"] = [dict(item, id=f"R{i}") for i in range(101)]
    elif case == "nested_list":
        payload["clarification_questions"] = [
            {"id": "Q1", "question": "When?", "related_requirement_ids": ["R1"] * 101}
        ]
    elif case == "length":
        item["text"] = "a" * 1001
    elif case == "blank":
        item["text"] = "  "
    else:
        item["suggested_category"] = "UNKNOWN"
    client, fake = _make_client(shared_classifier, lambda **kw: SimpleNamespace(text=json.dumps(payload)))
    response = client.post("/api/analyze", json={"mode": "live", "project_description": DESCRIPTION})
    assert response.status_code == 502 and len(fake.models.calls) == 1
    assert response.json()["error_code"] == "GEMINI_INVALID_OUTPUT"
