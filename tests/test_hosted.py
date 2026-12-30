"""Run through scripts/test_offline.py. No network or deployment secrets."""
import hashlib
import json
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from google.genai import errors

from briefready.api import access
from briefready.api.app import create_app
from briefready.config import Settings

CODE = "x" * 43
DIGEST = hashlib.sha256(CODE.encode()).hexdigest()
AUTH = {"Authorization": "Bearer " + CODE}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("DEMO_ACCESS_SHA256", DIGEST)
    monkeypatch.setenv("UPSTASH_REDIS_REST_URL", "https://offline.upstash.io")
    monkeypatch.setenv("UPSTASH_REDIS_REST_TOKEN", "dummy")
    monkeypatch.setenv("VERCEL", "1")
    with TestClient(create_app(Settings(live_gemini_enabled=True, gemini_api_key="fake"))) as c:
        yield c


def test_private_routes(client, monkeypatch):
    monkeypatch.setattr(access, "reserve", lambda _: pytest.fail("unauthorized quota call"))
    for path in ("/health", "/api/model-info", "/api/backend", "/docs"):
        assert client.get(path).status_code == 401
    for path in ("/api/analyze", "/api/clarify", "/api/classify"):
        assert client.post(path, json={}, headers={"Authorization": "Bearer invalid"}).status_code == 401
    assert client.post("/api/analyze", content="x", headers=AUTH).status_code == 415
    assert client.post("/api/analyze", json="a" * 524288, headers=AUTH).status_code == 413
    monkeypatch.delenv("DEMO_ACCESS_SHA256")
    assert client.get("/health", headers=AUTH).status_code == 503


def test_offline_only(client, monkeypatch):
    monkeypatch.setattr(access, "reserve", lambda _: True)
    client.headers.update(AUTH)
    health = client.get("/health", headers={"Origin": "http://localhost:5173"})
    assert "access-control-allow-origin" not in health.headers
    assert health.headers["cache-control"] == "no-store"
    assert not health.json()["live_gemini_enabled"] and not health.json()["gemini_configured"]
    assert client.get("/openapi.json").status_code == 404
    info = client.get("/api/model-info")
    assert info.json()["dataset"]["processed_csv"] == "data/processed/promise_plus_clean.csv"
    assert ":/" not in info.text and "Users" not in info.text
    payload = {"project_description": "Students must be able to register online for events."}
    assert client.post("/api/analyze", json=dict(payload, mode="live")).status_code == 403
    for mode in ("demo", "ml_only"):
        brief = client.post("/api/analyze", json=dict(payload, mode=mode)).json()
        update = dict(payload, requirements=brief["requirements"], brief_id=brief["brief_id"])
        assert client.post("/api/clarify", json=dict(update, mode="live")).status_code == 403
        assert client.post("/api/clarify", json=dict(update, mode=mode)).status_code == 200


def test_public_production_quota(client, monkeypatch):
    calls = []
    monkeypatch.setattr(access, "reserve", lambda key: calls.append(key) or len(calls) <= 5)
    monkeypatch.setenv("BRIEFREADY_PUBLIC", "1")
    monkeypatch.setenv("VERCEL_ENV", "preview")
    assert client.get("/health").status_code == 401
    monkeypatch.setenv("VERCEL_ENV", "production")
    monkeypatch.delenv("DEMO_ACCESS_SHA256")
    edge = "x-vercel-forwarded-for"
    for headers in ({"x-forwarded-for": "192.0.2.2"}, {edge: "invalid"}, {edge: "1.1.1.1, 1.2.3.4"}):
        assert client.get("/health", headers=headers).status_code == 503
    assert not calls
    for ip in ("192.0.2.2", "::ffff:c000:202", "192.0.2.3", "2001:db8::1", "2001:db8::2"):
        response = client.get("/health", headers={edge: ip, "x-forwarded-for": "203.0.113.1"})
        assert response.status_code == 200 and not response.json()["live_gemini_enabled"]
        assert ip not in calls[-1] and len(calls[-1]) == 64
    assert calls[0] == calls[1] != calls[2] and calls[3] == calls[4]
    assert client.get("/health", headers={edge: "192.0.2.2"}).status_code == 429
    monkeypatch.delenv("UPSTASH_REDIS_REST_TOKEN")
    assert client.get("/health", headers={edge: "192.0.2.2"}).status_code == 503


def test_shared_quota(client, monkeypatch):
    commands = []

    def post(session, url, **kwargs):
        assert not session.trust_env and not kwargs["allow_redirects"] and kwargs["timeout"]
        command = kwargs["json"]
        assert command[0] == "EVAL" and CODE not in str(command) and DIGEST not in str(command)
        commands.append(command)
        return SimpleNamespace(status_code=200, json=lambda: {"result": int(len(commands) == 1)})

    monkeypatch.setattr(access.requests.Session, "post", post)
    assert client.get("/health", headers=AUTH).status_code == 200
    with TestClient(create_app(hosted=True)) as second:
        assert second.get("/health", headers=AUTH).status_code == 429
    assert len(commands) == 2 and commands[0] == commands[1]


def test_fail_closed(client, monkeypatch):
    def fail(*args, **kwargs):
        raise access.requests.Timeout("sensitive diagnostic")

    monkeypatch.setattr(access.requests.Session, "post", fail)
    response = client.get("/health", headers=AUTH)
    assert response.status_code == 503 and "sensitive" not in response.text
    monkeypatch.setattr(access.requests.Session, "post", lambda *a, **kw:
                        SimpleNamespace(status_code=200, json=lambda: {"result": True}))
    assert client.get("/health", headers=AUTH).status_code == 503
    monkeypatch.delenv("UPSTASH_REDIS_REST_TOKEN")
    assert client.get("/health", headers=AUTH).status_code == 503


def test_classifier_access_and_quota(client, monkeypatch):
    payload = {"statements": ["Students can reserve books."] * 50}
    calls = []
    monkeypatch.setattr(access, "reserve", lambda key: calls.append(key) or len(calls) == 1)
    url = "/api/classify"
    assert client.post(url, json=payload).status_code == 401
    assert client.post(url, json=payload, headers={**AUTH, "sec-fetch-site": "cross-site"}).status_code == 403
    assert client.post(url, content="data", headers=AUTH).status_code == 415
    assert client.post(url, json="x" * 524288, headers=AUTH).status_code == 413
    assert not calls
    response = client.post(url, json=payload, headers=AUTH)
    assert response.status_code == 200 and len(response.json()) == 50
    assert response.headers["cache-control"] == "no-store"
    denied = client.post(url, json=payload, headers=AUTH)
    assert denied.status_code == 429 and denied.json()["error_code"] == "DEMO_LIMIT"
    assert len(calls) == 2 and calls[0] == calls[1]
    monkeypatch.setattr(access, "reserve", lambda _: (_ for _ in ()).throw(ValueError()))
    assert client.post(url, json=payload, headers=AUTH).status_code == 503


def test_hosted_live_ai_opt_in_and_dedicated_quota(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("VERCEL_ENV", "production")
    monkeypatch.setenv("BRIEFREADY_PUBLIC", "1")
    monkeypatch.setenv("UPSTASH_REDIS_REST_URL", "https://offline.upstash.io")
    monkeypatch.setenv("UPSTASH_REDIS_REST_TOKEN", "dummy")
    monkeypatch.setenv("LIVE_GEMINI_ENABLED", "true")
    monkeypatch.setenv("GEMINI_API_KEY", "AIzaSyFAKE_TEST_KEY_0000")

    monkeypatch.setenv("DEMO_MODE", "invalid")  # malformed defaults stay offline
    live_calls = []

    def fake_reserve(identity, *, live=False):
        if live:
            live_calls.append(identity)
            return len(live_calls) <= 1
        return True

    monkeypatch.setattr(access, "reserve", fake_reserve)
    headers = {"x-vercel-forwarded-for": "192.0.2.10"}

    with TestClient(create_app(hosted=True)) as hosted_client:
        health = hosted_client.get("/health", headers=headers)
        assert health.status_code == 200
        h = health.json()
        assert h["live_gemini_enabled"] is True
        assert h["gemini_configured"] is True
        assert h["demo_mode_default"] is True
        assert "AIzaSyFAKE" not in health.text

        mock_json = json.dumps({
            "requirements": [{
                "id": "REQ-001",
                "text": "Students can register online.",
                "source_excerpt": "Students can register online.",
                "suggested_category": "F",
                "extraction_rationale": "Core registration feature.",
                "status": "confirmed",
            }],
            "gaps": [],
            "clarification_questions": [],
        })
        monkeypatch.setattr(
            hosted_client.app.state.gemini_service,
            "_get_client",
            lambda: SimpleNamespace(
                models=SimpleNamespace(
                    generate_content=lambda **kw: SimpleNamespace(text=mock_json)
                )
            ),
        )

        payload = {"project_description": "Students can register online for the hackathon."}
        ok_live = hosted_client.post("/api/analyze", json=dict(payload, mode="live"), headers=headers)
        assert ok_live.status_code == 200
        assert ok_live.json()["mode"] == "live_gemini"
        assert ok_live.json()["is_simulated"] is False

        # Recording a human correction preserves provenance without generating.
        update = dict(payload, requirements=ok_live.json()["requirements"],
                      brief_id=ok_live.json()["brief_id"], mode="live")
        record = dict(update, source_model=h["gemini_model"], corrections=[
            {"requirement_id": "REQ-001", "corrected_category": "F"}
        ])
        assert hosted_client.post("/api/clarify/record", json=record, headers=headers).status_code == 200
        assert len(live_calls) == 1

        # Second live call hits dedicated Live AI quota (429), while demo & ml_only remain available.
        capped = hosted_client.post("/api/analyze", json=dict(payload, mode="live"), headers=headers)
        assert capped.status_code == 429
        assert capped.json()["error_code"] == "LIVE_QUOTA_EXCEEDED"
        assert capped.json()["ml_only_available"] is True

        blocked = hosted_client.post("/api/clarify", json=update, headers=headers)
        assert blocked.status_code == 429 and blocked.json()["error_code"] == "LIVE_QUOTA_EXCEEDED"
        assert len(live_calls) == 3
        assert hosted_client.post("/api/analyze", json=payload, headers=headers).json()["mode"] == "offline_demo"
        assert len(live_calls) == 3

        demo_ok = hosted_client.post("/api/analyze", json=dict(payload, mode="demo"), headers=headers)
        assert demo_ok.status_code == 200
        ml_ok = hosted_client.post("/api/analyze", json=dict(payload, mode="ml_only"), headers=headers)
        assert ml_ok.status_code == 200

        # Dedicated quota failure in live mode fails closed with graceful fallback metadata.
        def broken_reserve(identity, *, live=False):
            if live:
                raise ValueError("redis down")
            return True

        monkeypatch.setattr(access, "reserve", broken_reserve)
        unavailable = hosted_client.post("/api/analyze", json=dict(payload, mode="live"), headers=headers)
        assert unavailable.status_code == 503
        assert unavailable.json()["error_code"] == "LIVE_QUOTA_UNAVAILABLE"
        assert unavailable.json()["ml_only_available"] is True


def test_hosted_generation_limits_use_validated_mode(monkeypatch):
    for name, value in {
        "VERCEL": "1", "VERCEL_ENV": "production", "BRIEFREADY_PUBLIC": "1",
        "UPSTASH_REDIS_REST_URL": "https://offline.upstash.io",
        "UPSTASH_REDIS_REST_TOKEN": "dummy", "LIVE_GEMINI_ENABLED": "true",
        "GEMINI_API_KEY": "mock-provider-secret", "DEMO_MODE": "false",
    }.items():
        monkeypatch.setenv(name, value)
    for name in ("LIVE_LIMIT_PER_MIN", "LIVE_GLOBAL_PER_MIN", "LIVE_GLOBAL_PER_DAY"):
        monkeypatch.delenv(name, raising=False)
    commands = []
    decisions = {"general": 1, "live": 0}

    def redis(session, url, **kwargs):
        command = kwargs["json"]
        live = command[3].startswith("{briefready}:live:user:")
        assert command[6:] == (["2", "5", "30"] if live else ["20", "60", "500"]) + ["60", "60", "86400"]
        assert "mock-provider-secret" not in str(command)
        commands.append("live" if live else "general")
        return SimpleNamespace(status_code=200, json=lambda: {"result": decisions[commands[-1]]})

    attempts = []

    def exhausted(**kwargs):
        attempts.append(1)
        raise errors.APIError(429, {"error": {"status": "RESOURCE_EXHAUSTED",
                                              "message": "mock-provider-secret"}})

    monkeypatch.setattr(access.requests.Session, "post", redis)
    with TestClient(create_app(hosted=True)) as client:
        client.headers.update({"x-vercel-forwarded-for": "192.0.2.1"})
        monkeypatch.setattr(client.app.state.gemini_service, "_get_client",
                            lambda: SimpleNamespace(models=SimpleNamespace(generate_content=exhausted)))
        # Changing process variables cannot desynchronize quota and inference.
        monkeypatch.setenv("DEMO_MODE", "true")
        monkeypatch.delenv("GEMINI_API_KEY")
        data = {"project_description": "Students can register for the hackathon."}
        brief = client.post("/api/analyze", json=dict(data, mode="demo")).json()
        update = dict(data, requirements=brief["requirements"], brief_id=brief["brief_id"])
        for path, body in (("/api/analyze", data), ("/api/clarify", update)):
            for mode in ({}, {"mode": None}, {"mode": "live"}):
                commands.clear()
                result = client.post(path, json={**body, **mode})
                assert result.status_code == 429 and commands == ["general", "live"]
            for mode in ("demo", "ml_only"):
                commands.clear()
                assert client.post(path, json=dict(body, mode=mode)).status_code == 200
                assert commands == ["general"]
        commands.clear()
        assert client.post("/api/analyze", json=dict(data, mode="invalid")).status_code == 422
        assert commands == ["general"]
        oversized = client.post("/api/analyze", content=iter([b" " * 524289]),
                                headers={"content-type": "application/json"})
        assert oversized.status_code == 413 and "live" not in commands
        decisions["general"] = 0
        assert client.post("/api/analyze", json=data).json()["error_code"] == "DEMO_LIMIT"
        assert "live" not in commands
        decisions.update(general=1, live=True)
        assert client.post("/api/clarify", json=update).status_code == 503
        assert not attempts
        decisions["live"] = 1
        response = client.post("/api/clarify", json=update)
        assert response.status_code == 429 and response.json()["error_code"] == "GEMINI_QUOTA_EXCEEDED"
        assert response.json()["ml_only_available"] and "mock-provider-secret" not in response.text
        assert attempts == [1]
        assert client.post("/api/analyze", json=dict(data, mode="ml_only")).status_code == 200
        assert attempts == [1]


def test_v2_local_limits_require_explicit_project_and_flag(monkeypatch):
    monkeypatch.setattr(access, "_windows", {})
    monkeypatch.setattr(access, "reserve", lambda *a, **kw: pytest.fail("unexpected Redis use"))
    for key in ("UPSTASH_REDIS_REST_TOKEN", "UPSTASH_REDIS_REST_URL", "BRIEFREADY_REDIS_FREE",
                "LIVE_LIMIT_PER_MIN", "LIVE_GLOBAL_PER_MIN", "LIVE_GLOBAL_PER_DAY"):
        monkeypatch.delenv(key, raising=False)
    for key, value in {"VERCEL": "1", "VERCEL_ENV": "production", "BRIEFREADY_PUBLIC": "1",
                       "VERCEL_PROJECT_ID": access.V2_PROJECT, "LIVE_GEMINI_ENABLED": "true",
                       "GEMINI_API_KEY": "mock-only", "DEMO_MODE": "true"}.items():
        monkeypatch.setenv(key, value)
    with TestClient(create_app(hosted=True)) as client:
        edge = "x-vercel-forwarded-for"
        client.headers.update({edge: "192.0.2.1"})
        assert client.get("/health").status_code == 503
        monkeypatch.setenv("BRIEFREADY_REDIS_FREE", "1")
        monkeypatch.setenv("VERCEL_PROJECT_ID", "another-project")
        assert client.get("/health").status_code == 503
        monkeypatch.setenv("VERCEL_PROJECT_ID", access.V2_PROJECT)
        assert client.get("/health").json()["live_gemini_enabled"]
        data = {"project_description": "Students can submit their final projects."}
        assert client.post("/api/analyze", json=data).json()["mode"] == "offline_demo"
        assert client.post("/api/analyze", json=data, headers={"sec-fetch-site": "cross-site"}).status_code == 403
        assert client.post("/api/analyze", json="x" * 524289).status_code == 413
        def exhausted(**kwargs):
            raise errors.APIError(429, {"error": {"status": "RESOURCE_EXHAUSTED"}})
        monkeypatch.setattr(client.app.state.gemini_service, "_get_client",
                            lambda: SimpleNamespace(models=SimpleNamespace(generate_content=exhausted)))
        for ip, expected in [(1, "GEMINI"), (1, "LIVE"), (2, "GEMINI"), (3, "LIVE")]:
            result = client.post("/api/analyze", json=dict(data, mode="live"),
                                 headers={edge: f"192.0.2.{ip}"})
            assert result.status_code == 429
            assert result.json()["error_code"] == expected + "_QUOTA_EXCEEDED"
        assert client.post("/api/analyze", json=dict(data, mode="ml_only")).status_code == 200
        monkeypatch.setenv("VERCEL_ENV", "preview")
        monkeypatch.delenv("DEMO_ACCESS_SHA256", raising=False)
        assert client.get("/health").status_code == 503


def test_local_daily_limit_and_expiry(monkeypatch):
    monkeypatch.setattr(access, "_windows", {})
    monkeypatch.setenv("LIVE_GLOBAL_PER_DAY", "10")
    for n in range(11):
        monkeypatch.setattr(access, "monotonic", lambda: n * 61)
        assert access._local_reserve("abc", live=True) == (n < 10)
    monkeypatch.setattr(access, "monotonic", lambda: 86401)
    assert access._local_reserve("abc", live=True)
