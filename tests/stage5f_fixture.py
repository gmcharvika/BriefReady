"""Synthetic Stage 5F fixture. The injected provider has no network client or key."""
import json
from types import SimpleNamespace

from google.genai import errors
import httpx2

from briefready.api.app import create_app
from briefready.config import Settings
from briefready.schemas import ClarifyRequest
from briefready.services.gemini_service import GeminiRequirementService

DESCRIPTION = "Students can reserve library books. Search should be fast."
OLD = "Search results must appear within 3 seconds."
NEW = "Search results must appear within 2 seconds."
CORRECTION = {"requirement_id": "REQ-001", "corrected_category": "F",
              "reason": "Reserving a book is a feature."}


def extraction():
    requirements = [
        dict(id="REQ-001", text="Students must be able to reserve library books.",
             source_excerpt="Students can reserve library books.", suggested_category="F"),
        dict(id="REQ-002", text="The book search functionality must be fast.",
             source_excerpt="Search should be fast.", suggested_category="PE"),
    ]
    gaps, questions = [], []
    for index, requirement, reason, question in [
        ("001", requirements[1], "Missing search response time.", "How fast should search be?"),
        ("002", requirements[0], "Missing student identification.", "How are students identified?"),
    ]:
        ids = [requirement["id"]]
        gaps.append(dict(id="GAP-" + index, kind="missing_info", severity="medium",
                         description=reason, source_excerpt=requirement["source_excerpt"],
                         related_requirement_ids=ids))
        questions.append(dict(id="Q-" + index, question=question, reason=reason,
                              related_requirement_ids=ids, related_gap_ids=["GAP-" + index]))
    return dict(requirements=requirements, gaps=gaps, clarification_questions=questions)


def isolated_request(engine):
    """Construct a prior round locally without invoking analysis or a provider."""
    data = extraction()
    data["requirements"][1].update(text=OLD, status="confirmed")
    requirements = [
        engine._build_verified_requirement(
            req_id=r["id"], text=r["text"], source_excerpt=r["source_excerpt"],
            gemini_category=r["suggested_category"], status=r.get("status", "tentative"),
            rationale="Synthetic fixture",
        ) for r in data["requirements"]
    ]
    data["clarification_questions"][0].update(status="answered", user_answer=OLD)
    return ClarifyRequest(
        mode="live", project_description=DESCRIPTION, brief_id="synthetic-library-5f",
        requirements=requirements, gaps=data["gaps"][1:],
        clarification_questions=data["clarification_questions"],
        confirmed_answers_history=[dict(question_id="Q-001", answer=OLD)],
        answers=[dict(question_id="Q-001", answer=NEW)], corrections=[CORRECTION],
    )


def refinement(answer):
    data = extraction()
    if answer:
        data["requirements"][1].update(text=answer, status="confirmed")
    return dict(updated_requirements=data["requirements"],
                remaining_gaps=data["gaps"][1:] if answer else data["gaps"],
                follow_up_questions=[])


def mock_app():
    cfg = Settings(live_gemini_enabled=True, cors_origins=("http://127.0.0.1:18752",))

    def generate_content(*, contents, config, model):
        assert model == cfg.gemini_model
        if "updated_requirements" in config.response_json_schema["properties"]:
            payload = json.loads(contents.split("<untrusted_input_json>")[1].split("</untrusted_input_json>")[0])
            assert payload["original_description"] == DESCRIPTION
            answers = payload["confirmed_answers"]
            assert len(answers) <= 1
            result = refinement(answers[0]["answer"] if answers else None)
        else:
            if "Simulate provider unavailability" in contents:
                raise errors.ServerError(503, {"error": {"status": "UNAVAILABLE"}})
            if "Simulate transport timeout" in contents:
                raise httpx2.ReadTimeout("Synthetic read timeout")
            if "Simulate quota exhaustion" in contents:
                raise errors.ClientError(429, {"error": {"status": "RESOURCE_EXHAUSTED"}})
            assert DESCRIPTION in contents
            result = extraction()
        return SimpleNamespace(text=json.dumps(result))

    fake = SimpleNamespace(models=SimpleNamespace(generate_content=generate_content))
    return create_app(cfg, gemini_service=GeminiRequirementService(cfg, client=fake))
