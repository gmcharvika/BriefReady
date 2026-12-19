"""Stage 5F tests using the real SDK serializer and an intercepted HTTP response."""
import json

import httpx2
import pytest
from fastapi.testclient import TestClient

from briefready.api.app import create_app
from briefready.config import Settings
from briefready.schemas import BriefResponse
from stage5f_fixture import CORRECTION, NEW, OLD, isolated_request, refinement


@pytest.mark.parametrize("omit_gap", [False, True])
def test_isolated_clarification(monkeypatch, omit_gap):
    app = create_app(Settings(gemini_api_key="offline-placeholder", live_gemini_enabled=True))
    with TestClient(app) as client:
        req = isolated_request(app.state.engine)
        sdk = app.state.gemini_service._get_client()
        sent = []

        def intercept(request):
            sent.append(json.loads(request.content))
            reply = refinement(NEW)
            if omit_gap:
                reply["remaining_gaps"] = []
                reply["updated_requirements"][1]["source_excerpt"] = NEW
                reply["updated_requirements"].reverse()
            return httpx2.Response(200, request=request, json={
                "candidates": [{"content": {"role": "model", "parts": [{"text": json.dumps(reply)}]}}]
            })

        monkeypatch.setattr(sdk._api_client._httpx_client, "_send_single_request", intercept)
        try:
            response = client.post("/api/clarify", json=req.model_dump())
        finally:
            sdk.close()
    assert len(sent) == 1
    assert "updated_requirements" in sent[0]["generationConfig"]["responseJsonSchema"]["properties"]
    assert NEW in json.dumps(sent[0]["contents"])
    assert response.status_code == 200
    brief = BriefResponse.model_validate(response.json())
    assert brief.brief_id == req.brief_id and brief.original_description == req.project_description
    assert [a.answer for a in brief.confirmed_answers] == [OLD, NEW]
    assert brief.clarification_questions[0].user_answer == NEW
    assert brief.clarification_questions[1].status == "open"
    assert brief.unresolved_questions_count == 1 and brief.gaps == req.gaps
    assert brief.user_corrections[0].model_dump() == CORRECTION
    rows = {r.id: r for r in brief.requirements}
    assert rows["REQ-001"].effective_category == "F"
    assert rows["REQ-001"].agreement_status == "user_override"
    assert rows["REQ-002"].text == NEW
    assert {r.id: r.source_excerpt for r in brief.requirements} == {
        r.id: r.source_excerpt for r in req.requirements
    }
