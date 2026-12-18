"""Pydantic schemas for the BriefReady FastAPI backend and Gemini structured outputs."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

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


class MLPrediction(BaseModel):
    """Independent prediction produced by the local Stage 2 ML pipeline."""

    predicted_label: RequirementCategory
    predicted_name: str
    classifier: str
    probabilities_available: bool = False
    calibration_note: str


class GapIssue(BaseModel):
    """Missing info, ambiguity, contradiction, or unspecified constraint."""

    id: str = Field(..., min_length=1, max_length=32)
    kind: GapKind
    severity: GapSeverity
    description: str = Field(..., min_length=1, max_length=1000)
    source_excerpt: str = Field(default="", max_length=600)
    related_requirement_ids: list[str] = Field(default_factory=list)


class ClarificationQuestion(BaseModel):
    """Contextual clarification question linked to requirements or gaps."""

    id: str = Field(..., min_length=1, max_length=32)
    question: str = Field(..., min_length=1, max_length=600)
    reason: str = Field(default="", max_length=600)
    related_requirement_ids: list[str] = Field(default_factory=list)
    related_gap_ids: list[str] = Field(default_factory=list)
    status: QuestionStatus = "open"
    user_answer: str | None = None


class ConfirmedAnswer(BaseModel):
    """Explicit user answer attached to a clarification question."""

    question_id: str = Field(..., min_length=1, max_length=32)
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

    requirement_id: str = Field(..., min_length=1, max_length=32)
    corrected_category: RequirementCategory
    reason: str | None = Field(default=None, max_length=500)


# --- Internal Gemini Structured JSON Schemas ---


class GeminiExtractedRequirement(BaseModel):
    """Atomic requirement returned by Gemini structured extraction."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(..., min_length=1, max_length=32)
    text: str = Field(..., min_length=1, max_length=1000)
    source_excerpt: str = Field(..., min_length=1, max_length=600)
    suggested_category: RequirementCategory
    extraction_rationale: str = Field(default="", max_length=500)
    status: RequirementStatus = "tentative"


class GeminiGapItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(..., min_length=1, max_length=32)
    kind: GapKind
    severity: GapSeverity
    description: str = Field(..., min_length=1, max_length=1000)
    source_excerpt: str = Field(default="", max_length=600)
    related_requirement_ids: list[str] = Field(default_factory=list)


class GeminiQuestionItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(..., min_length=1, max_length=32)
    question: str = Field(..., min_length=1, max_length=600)
    reason: str = Field(default="", max_length=600)
    related_requirement_ids: list[str] = Field(default_factory=list)
    related_gap_ids: list[str] = Field(default_factory=list)


class GeminiExtractionPayload(BaseModel):
    """Validated JSON structure expected from Gemini on /api/analyze."""

    model_config = ConfigDict(extra="forbid")

    requirements: list[GeminiExtractedRequirement] = Field(default_factory=list)
    gaps: list[GeminiGapItem] = Field(default_factory=list)
    clarification_questions: list[GeminiQuestionItem] = Field(default_factory=list)


class GeminiClarifyPayload(BaseModel):
    """Validated JSON structure expected from Gemini on /api/clarify."""

    model_config = ConfigDict(extra="forbid")

    updated_requirements: list[GeminiExtractedRequirement] = Field(default_factory=list)
    remaining_gaps: list[GeminiGapItem] = Field(default_factory=list)
    follow_up_questions: list[GeminiQuestionItem] = Field(default_factory=list)


# --- Public API Request / Response Schemas ---


class VerifiedRequirement(BaseModel):
    """Hybrid requirement preserving independent ML, Gemini, and user labels."""

    id: str
    text: str
    source_excerpt: str
    ml_prediction: MLPrediction
    gemini_suggested_category: RequirementCategory | None = None
    gemini_suggested_category_name: str | None = None
    user_corrected_category: RequirementCategory | None = None
    user_correction_reason: str | None = None
    effective_category: RequirementCategory
    effective_category_name: str
    agreement_status: AgreementStatus
    needs_review: bool
    review_reason: str | None = None
    status: RequirementStatus = "tentative"
    extraction_rationale: str = ""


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


class ClarifyRequest(BaseModel):
    """Input payload for POST /api/clarify preserving original state & IDs."""

    brief_id: str | None = Field(default=None, max_length=64)
    project_description: str = Field(..., min_length=10, max_length=12000)
    requirements: list[VerifiedRequirement] = Field(..., min_length=1)
    gaps: list[GapIssue] = Field(default_factory=list)
    clarification_questions: list[ClarificationQuestion] = Field(default_factory=list)
    answers: list[ConfirmedAnswer] = Field(default_factory=list)
    corrections: list[CategoryCorrection] = Field(default_factory=list)
    confirmed_answers_history: list[ConfirmedAnswer] = Field(default_factory=list)
    mode: RequestMode | None = None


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
