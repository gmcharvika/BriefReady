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
    for path in ("/api/analyze", "/api/clarify"):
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
