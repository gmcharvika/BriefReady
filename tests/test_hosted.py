"""Run through scripts/test_offline.py. No network or deployment secrets."""
import hashlib
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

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
