"""Modular FastAPI application for BriefReady Stage 3B."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, HTTPException, Request
from starlette.types import ASGIApp, Message, Receive, Scope, Send
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from ..config import Settings, load_settings
from ..schemas import (
    AnalyzeRequest,
    BriefResponse,
    ClarifyRequest,
    RecordDecisionsRequest,
    ClassifyRequest,
    MLPrediction,
    ErrorResponse,
    HealthResponse,
    ModelInfoResponse,
)
from ..services.classifier import MLClassifierService
from ..services.gemini_service import GeminiProviderError, GeminiRequirementService
from ..services.hybrid_engine import HybridRequirementsEngine


def _error_json(
    *,
    status_code: int,
    error_code: str,
    message: str,
    retryable: bool = False,
    ml_only_available: bool = True,
    details: dict | None = None,
) -> JSONResponse:
    payload = ErrorResponse(
        error_code=error_code,
        message=message,
        retryable=retryable,
        ml_only_available=ml_only_available,
        details=details or {},
    )
    return JSONResponse(status_code=status_code, content=payload.model_dump())


class RequestSizeLimit:
    """Count actual bytes before JSON parsing, including chunked requests."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        remaining = 512 * 1024

        async def bounded_receive() -> Message:
            nonlocal remaining
            message = await receive()
            remaining -= len(message.get("body", b""))
            if remaining < 0:
                raise HTTPException(413, "Request exceeds 512 KiB.")
            return message

        await self.app(scope, bounded_receive if scope["type"] == "http" else receive, send)


def create_app(
    settings: Settings | None = None,
    classifier: MLClassifierService | None = None,
    gemini_service: GeminiRequirementService | None = None,
    *, hosted: bool = False,
) -> FastAPI:
    """Create and configure the BriefReady FastAPI application."""
    hosted = hosted or "VERCEL" in os.environ or "RENDER" in os.environ
    if hosted:
        from ..config import DEFAULT_GEMINI_MODEL, _parse_bool

        live_enabled = _parse_bool(os.getenv("LIVE_GEMINI_ENABLED"))
        api_key = os.getenv("GEMINI_API_KEY", "").strip()
        cfg = Settings(
            cors_origins=(),
            gemini_api_key=api_key if live_enabled else "",
            gemini_model=os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL,
            live_gemini_enabled=live_enabled and bool(api_key),
            # A missing or malformed setting must not silently opt into generation.
            demo_mode=os.getenv("DEMO_MODE", "").strip().lower() not in {"0", "false", "no", "off"},
        )
        gemini_service = None
    else:
        cfg = settings if settings is not None else load_settings()
    clf = classifier if classifier is not None else MLClassifierService(
        model_path=cfg.model_path,
        metadata_path=cfg.model_metadata_path,
    )
    gemini = gemini_service if gemini_service is not None else GeminiRequirementService(cfg)
    engine = HybridRequirementsEngine(
        classifier=clf,
        gemini=gemini,
        default_demo_mode=cfg.demo_mode,
        live_enabled=cfg.live_gemini_enabled,
    )

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        if not clf.is_loaded:
            clf.load()
        yield

    application = FastAPI(
        openapi_url=None if hosted else "/openapi.json",
        title=cfg.app_name,
        version=cfg.app_version,
        description=(
            "Converts unstructured software project descriptions into structured, "
            "reviewable requirements by combining Gemini structured extraction with "
            "independent 12-class Promise+ ML classification."
        ),
        lifespan=lifespan,
    )

    # Store references for introspection/testing without exposing secrets.
    application.state.settings = cfg
    application.state.classifier = clf
    application.state.gemini_service = gemini
    application.state.engine = engine

    application.add_middleware(RequestSizeLimit)
    if hosted:
        from .access import check_live_quota, demo_access

        application.middleware("http")(demo_access)
    else:
        application.add_middleware(
            CORSMiddleware,
            allow_origins=list(cfg.cors_origins),
            allow_credentials=False,
            allow_methods=["GET", "POST", "OPTIONS"],
            allow_headers=["Content-Type", "Accept"],
        )

    @application.exception_handler(GeminiProviderError)
    async def _handle_gemini_error(_request: Request, exc: GeminiProviderError) -> JSONResponse:
        return _error_json(
            status_code=exc.http_status,
            error_code=exc.error_code,
            message=str(exc),
            retryable=exc.retryable,
            ml_only_available=clf.is_loaded,
            details=exc.details,
        )

    @application.exception_handler(RequestValidationError)
    async def _handle_validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
        sanitized = [
            {"loc": [str(part) for part in err.get("loc", ())], "msg": err.get("msg", "")}
            for err in exc.errors()
        ]
        return _error_json(
            status_code=422,
            error_code="VALIDATION_ERROR",
            message="Request payload failed schema validation.",
            retryable=False,
            ml_only_available=clf.is_loaded,
            details={"errors": sanitized},
        )

    @application.exception_handler(Exception)
    async def _handle_unexpected_error(_request: Request, _exc: Exception) -> JSONResponse:
        return _error_json(
            status_code=500,
            error_code="INTERNAL_SERVER_ERROR",
            message="An unexpected server error occurred.",
            retryable=False,
            ml_only_available=clf.is_loaded,
        )

    @application.get("/health", response_model=HealthResponse, tags=["System"])
    def health() -> HealthResponse:
        """Report server, ML model, and Gemini configuration status (never exposes secrets)."""
        status = "ok" if clf.is_loaded else "degraded"
        return HealthResponse(
            status=status,
            model_loaded=clf.is_loaded,
            gemini_configured=gemini.is_configured,
            gemini_model=cfg.gemini_model,
            demo_mode_default=cfg.demo_mode or not cfg.live_gemini_enabled,
            live_gemini_enabled=cfg.live_gemini_enabled,
            version=cfg.app_version,
        )

    @application.get(
        "/api/model-info",
        response_model=ModelInfoResponse,
        responses={503: {"model": ErrorResponse}},
        tags=["Model"],
    )
    def model_info() -> ModelInfoResponse | JSONResponse:
        """Return metadata, class taxonomy, and actual Stage 2 evaluation results."""
        if not clf.is_loaded:
            return _error_json(
                status_code=503,
                error_code="MODEL_NOT_LOADED",
                message="The local ML classification pipeline is not loaded.",
                ml_only_available=False,
            )
        return clf.get_model_info()

    @application.post(
        "/api/classify",
        response_model=list[MLPrediction],
        responses={status: {"model": ErrorResponse} for status in (401, 403, 413, 415, 422, 429, 503)},
        tags=["Model"],
    )
    def classify(payload: ClassifyRequest) -> list[MLPrediction] | JSONResponse:
        """Predict in input order with the saved classifier, including duplicate statements."""
        if not clf.is_loaded:
            return _error_json(
                status_code=503,
                error_code="MODEL_NOT_LOADED",
                message="The saved classifier is unavailable. Try again later.",
                ml_only_available=False,
            )
        return [clf.predict(statement) for statement in payload.statements]

    def generation_guard(request: Request, payload: AnalyzeRequest) -> JSONResponse | None:
        # Use the engine's startup settings and validated mode, including null/omitted.
        if hosted and engine.resolve_mode(payload.mode) == "live":
            return check_live_quota(request)
        return None

    @application.post(
        "/api/analyze",
        response_model=BriefResponse,
        responses={
            403: {"model": ErrorResponse},
            401: {"model": ErrorResponse},
            413: {"model": ErrorResponse},
            422: {"model": ErrorResponse},
            429: {"model": ErrorResponse},
            502: {"model": ErrorResponse},
            503: {"model": ErrorResponse},
            504: {"model": ErrorResponse},
        },
        tags=["Requirements"],
    )
    def analyze(payload: AnalyzeRequest, request: Request) -> BriefResponse | JSONResponse:
        """Extract atomic requirements, classify independently with ML, verify, and surface gaps."""
        if len(payload.project_description) > cfg.max_input_chars:
            return _error_json(
                status_code=413,
                error_code="INPUT_TOO_LARGE",
                message=f"project_description exceeds maximum allowed length of {cfg.max_input_chars} characters.",
                ml_only_available=clf.is_loaded,
            )
        if not clf.is_loaded:
            return _error_json(
                status_code=503,
                error_code="MODEL_NOT_LOADED",
                message="The local ML classification pipeline is not loaded.",
                ml_only_available=False,
            )
        denied = generation_guard(request, payload)
        if denied is not None:
            return denied
        return engine.analyze(
            project_description=payload.project_description,
            requested_mode=payload.mode,
        )

    @application.post(
        "/api/clarify",
        response_model=BriefResponse,
        responses={
            403: {"model": ErrorResponse},
            401: {"model": ErrorResponse},
            413: {"model": ErrorResponse},
            422: {"model": ErrorResponse},
            429: {"model": ErrorResponse},
            502: {"model": ErrorResponse},
            503: {"model": ErrorResponse},
            504: {"model": ErrorResponse},
        },
        tags=["Requirements"],
    )
    def clarify(payload: ClarifyRequest, request: Request) -> BriefResponse | JSONResponse:
        """Apply user answers and explicit category corrections, updating the brief."""
        denied = generation_guard(request, payload)
        if denied is not None:
            return denied
        return apply_update(payload)

    @application.post("/api/clarify/record", response_model=BriefResponse, tags=["Requirements"])
    def record_decisions(payload: RecordDecisionsRequest) -> BriefResponse | JSONResponse:
        """Record human decisions without regenerating the original live brief."""
        return apply_update(payload)

    def apply_update(payload: ClarifyRequest) -> BriefResponse | JSONResponse:
        if len(payload.project_description) > cfg.max_input_chars:
            return _error_json(
                status_code=413,
                error_code="INPUT_TOO_LARGE",
                message=f"project_description exceeds maximum allowed length of {cfg.max_input_chars} characters.",
                ml_only_available=clf.is_loaded,
            )
        if len(payload.answers) > cfg.max_clarify_answers:
            return _error_json(
                status_code=413,
                error_code="TOO_MANY_ANSWERS",
                message=f"Maximum {cfg.max_clarify_answers} answers allowed per clarification request.",
                ml_only_available=clf.is_loaded,
            )
        if len(payload.corrections) > cfg.max_corrections:
            return _error_json(
                status_code=413,
                error_code="TOO_MANY_CORRECTIONS",
                message=f"Maximum {cfg.max_corrections} corrections allowed per clarification request.",
                ml_only_available=clf.is_loaded,
            )
        if not clf.is_loaded:
            return _error_json(
                status_code=503,
                error_code="MODEL_NOT_LOADED",
                message="The local ML classification pipeline is not loaded.",
                ml_only_available=False,
            )
        return engine.clarify(payload)

    return application
