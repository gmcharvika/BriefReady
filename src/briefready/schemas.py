"""Pydantic schemas for the BriefReady FastAPI backend and Gemini structured outputs."""

from __future__ import annotations

from typing import Annotated, Any, Literal
from unicodedata import category

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

RequirementCategory = Literal[
    "F", "A", "L", "LF", "MN", "O", "PE", "SC", "SE", "US", "FT", "PO"
]
GapKind = Literal[
    "missing_info", "ambiguity", "contradiction", "unspecified_constraint"
]
GapSeverity = Literal["low", "medium", "high"]
RequirementStatus = Literal["confirmed", "tentative", "needs_clarification"]
AgreementStatus = Literal["agree", "disagree", "user_override", "ml_only"]
QuestionStatus = Literal["open", "answered"]
RequestMode = Literal["live", "demo", "ml_only"]
ResponseMode = Literal["live_gemini", "offline_demo", "ml_only"]


ItemId = Annotated[str, Field(min_length=1, max_length=32, pattern=r"^\S+$")]


def unique_ids(items, field="id") -> set[str]:
    ids = {getattr(item, field) for item in items}
    if len(ids) != len(items):
        raise ValueError(f"Duplicate {field}.")
    return ids


def check_links(requirements, gaps, questions, *, previous_ids=(), historical=False):
    req_ids = unique_ids(requirements).union(previous_ids)
    gap_ids = unique_ids(gaps)
    unique_ids(questions)
    for item in [*gaps, *questions]:
        if not req_ids.issuperset(item.related_requirement_ids):
            raise ValueError("Unknown linked requirement.")
    # Prior questions can refer to gaps removed in an earlier clarification.
    if not historical and any(not gap_ids.issuperset(q.related_gap_ids) for q in questions):
        raise ValueError("Unknown linked gap.")


class ClassifyRequest(BaseModel):
    """One complete requirement per item, with no project or provider options."""

    model_config = ConfigDict(extra="forbid", strict=True)
    statements: list[Annotated[str, Field(min_length=1, max_length=1000)]] = Field(
        min_length=1, max_length=50
    )

    @field_validator("statements")
    @classmethod
    def validate_statements(cls, items: list[str]) -> list[str]:
        if sum(map(len, items)) > 12000:
            raise ValueError("Use up to 12,000 characters per batch.")
        for text in items:
            if not text.strip() or any(category(ch) in {"Cc", "Cs", "Zl", "Zp"} for ch in text):
                raise ValueError("Use one nonempty line per statement without control characters.")
        return [text.strip() for text in items]


class MLPrediction(BaseModel):
    """Independent prediction produced by the local Stage 2 ML pipeline."""

    predicted_label: RequirementCategory
    predicted_name: str = Field(min_length=1, max_length=100, pattern=r"\S")
    classifier: str = Field(min_length=1, max_length=100, pattern=r"\S")
    probabilities_available: Literal[False] = False
    calibration_note: str = Field(min_length=1, max_length=1000, pattern=r"\S")


class GapIssue(BaseModel):
    """Missing info, ambiguity, contradiction, or unspecified constraint."""

    id: ItemId
    kind: GapKind
    severity: GapSeverity
    description: str = Field(..., min_length=1, max_length=1000, pattern=r"\S")
    source_excerpt: str = Field(default="", max_length=600)
    related_requirement_ids: list[ItemId] = Field(default_factory=list, max_length=100)


class ClarificationQuestion(BaseModel):
    """Contextual clarification question linked to requirements or gaps."""

    id: ItemId
    question: str = Field(..., min_length=1, max_length=600, pattern=r"\S")
    reason: str = Field(default="", max_length=600)
    related_requirement_ids: list[ItemId] = Field(default_factory=list, max_length=100)
    related_gap_ids: list[ItemId] = Field(default_factory=list, max_length=100)
    status: QuestionStatus = "open"
    user_answer: str | None = Field(default=None, min_length=1, max_length=2000, pattern=r"\S")


class ConfirmedAnswer(BaseModel):
    """Explicit user answer attached to a clarification question."""

    question_id: ItemId
    answer: str = Field(..., min_length=1, max_length=2000)

    @field_validator("answer")
    @classmethod
    def _strip_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Answer must not be blank.")
        return cleaned


class CategoryCorrection(BaseModel):
    """Explicit user override for a requirement's category."""

    requirement_id: ItemId
    corrected_category: RequirementCategory
    reason: str | None = Field(default=None, max_length=500)


# --- Internal Gemini Structured JSON Schemas ---


class GeminiExtractedRequirement(BaseModel):
    """Atomic requirement returned by Gemini structured extraction."""

    model_config = ConfigDict(extra="forbid")

    id: ItemId
    text: str = Field(..., min_length=1, max_length=1000, pattern=r"\S")
    source_excerpt: str = Field(..., min_length=1, max_length=600, pattern=r"\S")
    suggested_category: RequirementCategory
    extraction_rationale: str = Field(default="", max_length=500)
    status: RequirementStatus = "tentative"


class GeminiGapItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: ItemId
    kind: GapKind
    severity: GapSeverity
    description: str = Field(..., min_length=1, max_length=1000, pattern=r"\S")
    source_excerpt: str = Field(default="", max_length=600)
    related_requirement_ids: list[ItemId] = Field(default_factory=list, max_length=100)


class GeminiQuestionItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: ItemId
    question: str = Field(..., min_length=1, max_length=600, pattern=r"\S")
    reason: str = Field(default="", max_length=600)
    related_requirement_ids: list[ItemId] = Field(default_factory=list, max_length=100)
    related_gap_ids: list[ItemId] = Field(default_factory=list, max_length=100)


class GeminiExtractionPayload(BaseModel):
    """Validated JSON structure expected from Gemini on /api/analyze."""

    model_config = ConfigDict(extra="forbid")

    requirements: list[GeminiExtractedRequirement] = Field(min_length=1, max_length=100)
    gaps: list[GeminiGapItem] = Field(default_factory=list, max_length=100)
    clarification_questions: list[GeminiQuestionItem] = Field(default_factory=list, max_length=100)


class GeminiClarifyPayload(BaseModel):
    """Validated JSON structure expected from Gemini on /api/clarify."""

    model_config = ConfigDict(extra="forbid")

    updated_requirements: list[GeminiExtractedRequirement] = Field(min_length=1, max_length=100)
    remaining_gaps: list[GeminiGapItem] = Field(default_factory=list, max_length=100)
    follow_up_questions: list[GeminiQuestionItem] = Field(default_factory=list, max_length=100)


# --- Public API Request / Response Schemas ---


class VerifiedRequirement(BaseModel):
    """Hybrid requirement preserving independent ML, Gemini, and user labels."""

    id: ItemId
    text: str = Field(min_length=1, max_length=1000, pattern=r"\S")
    source_excerpt: str = Field(min_length=1, max_length=600, pattern=r"\S")
    ml_prediction: MLPrediction
    demo_suggested_category: RequirementCategory | None = None
    gemini_suggested_category: RequirementCategory | None = None
    gemini_suggested_category_name: str | None = Field(default=None, max_length=100)
    user_corrected_category: RequirementCategory | None = None
    user_correction_reason: str | None = Field(default=None, max_length=500)
    effective_category: RequirementCategory
    effective_category_name: str = Field(min_length=1, max_length=100, pattern=r"\S")
    agreement_status: AgreementStatus
    needs_review: bool
    review_reason: str | None = Field(default=None, max_length=1000)
    status: RequirementStatus = "tentative"
    extraction_rationale: str = Field(default="", max_length=500)


class AnalyzeRequest(BaseModel):
    """Input payload for POST /api/analyze."""

    project_description: str = Field(..., min_length=10, max_length=12000)
    mode: RequestMode | None = Field(
        default=None,
        description=(
            "Execution mode: 'live' (Gemini + ML), 'demo' (clearly labeled offline simulation + ML), "
            "or 'ml_only' (local ML classification only). Defaults to server DEMO_MODE setting."
        ),
    )

    @field_validator("project_description")
    @classmethod
    def _validate_non_blank(cls, value: str) -> str:
        if not value.strip() or len(value.strip()) < 10:
            raise ValueError("project_description must contain at least 10 non-whitespace characters.")
        return value


class ClarifyRequest(AnalyzeRequest):
    """Input payload for POST /api/clarify preserving original state & IDs."""

    brief_id: str | None = Field(default=None, min_length=1, max_length=64)
    requirements: list[VerifiedRequirement] = Field(..., min_length=1, max_length=100)
    gaps: list[GapIssue] = Field(default_factory=list, max_length=100)
    clarification_questions: list[ClarificationQuestion] = Field(default_factory=list, max_length=100)
    answers: list[ConfirmedAnswer] = Field(default_factory=list, max_length=100)
    corrections: list[CategoryCorrection] = Field(default_factory=list, max_length=100)
    confirmed_answers_history: list[ConfirmedAnswer] = Field(default_factory=list, max_length=100)

    @model_validator(mode="after")
    def validate_references(self):
        check_links(self.requirements, self.gaps, self.clarification_questions, historical=True)
        questions = {q.id for q in self.clarification_questions}
        requirements = {r.id for r in self.requirements}
        if not questions.issuperset(unique_ids(self.answers, "question_id")) or any(
            a.question_id not in questions for a in self.confirmed_answers_history
        ):
            raise ValueError("Answer references an unknown question.")
        recorded = {a.question_id for a in self.confirmed_answers_history}
        recovered = sum(
            q.status == "answered" and q.user_answer is not None and q.id not in recorded
            for q in self.clarification_questions
        )
        if len(self.confirmed_answers_history) + recovered + len(self.answers) > 100:
            raise ValueError("Answer history exceeds 100 entries.")
        if not requirements.issuperset(unique_ids(self.corrections, "requirement_id")):
            raise ValueError("Correction references an unknown requirement.")
        return self


class RecordDecisionsRequest(ClarifyRequest):
    """Existing live brief plus human decisions. Never requests provider work."""

    source_model: str = Field(min_length=1, max_length=200, pattern=r"\S")

    @model_validator(mode="after")
    def validate_live_source(self):
        if self.mode != "live" or not self.brief_id or not (self.answers or self.corrections):
            raise ValueError("Supply a live brief and at least one decision.")
        if any(not r.gemini_suggested_category or r.demo_suggested_category for r in self.requirements):
            raise ValueError("Live requirements must retain their original AI suggestions.")
        if any(set("\u27e6\u27e7").intersection(a.answer) for a in self.answers):
            raise ValueError("Replace all marked parts before submitting an answer.")
        return self


class BriefSummary(BaseModel):
    total_requirements: int
    by_effective_category: dict[str, int]
    needs_review_count: int
    disagreement_count: int
    user_override_count: int
    gap_count: int
    open_questions_count: int
    answered_questions_count: int


class BriefResponse(BaseModel):
    """Unified structured requirements brief returned by /api/analyze and /api/clarify."""

    brief_id: str
    mode: ResponseMode
    is_simulated: bool
    simulation_notice: str | None = None
    ai_provider_model: str | None = None
    original_description: str
    requirements: list[VerifiedRequirement]
    gaps: list[GapIssue]
    clarification_questions: list[ClarificationQuestion]
    confirmed_answers: list[ConfirmedAnswer]
    user_corrections: list[CategoryCorrection]
    unresolved_questions_count: int
    summary: BriefSummary
    model_disclaimer: str
    traceability_note: str


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    model_loaded: bool
    gemini_configured: bool
    gemini_model: str
    live_gemini_enabled: bool
    demo_mode_default: bool
    version: str


class ModelInfoResponse(BaseModel):
    selected_algorithm: str
    selected_algorithm_display_name: str
    classifier_class: str
    class_labels: list[RequirementCategory]
    class_names: dict[str, str]
    best_hyperparameters: dict[str, Any]
    tfidf_parameters: dict[str, Any]
    dataset: dict[str, Any]
    methodology: dict[str, Any]
    evaluation_results: dict[str, Any]
    dependency_versions: dict[str, str]
    probability_disclaimer: str


class ErrorResponse(BaseModel):
    error_code: str
    message: str
    retryable: bool = False
    ml_only_available: bool = True
    details: dict[str, Any] = Field(default_factory=dict)
