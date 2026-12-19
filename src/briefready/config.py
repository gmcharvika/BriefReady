"""Server-side configuration loader for the BriefReady FastAPI backend.

Loads values from environment variables and the repository root `.env` file
without ever logging, printing, or exposing secret API keys.
"""

from __future__ import annotations

from dataclasses import dataclass, field
import os
from pathlib import Path

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _parse_origins(raw: str | None) -> tuple[str, ...]:
    if not raw or not raw.strip():
        return (
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        )
    origins = tuple(item.strip().rstrip("/") for item in raw.split(",") if item.strip())
    # Never silently permit wildcard CORS origins.
    if any(origin == "*" for origin in origins):
        raise ValueError("Wildcard '*' CORS_ORIGINS is not permitted; specify explicit origins.")
    return origins


@dataclass(frozen=True)
class Settings:
    """Immutable backend settings with secret masking."""

    app_name: str = "BriefReady API"
    app_version: str = "0.3.0"
    gemini_api_key: str = field(default="", repr=False)
    gemini_model: str = DEFAULT_GEMINI_MODEL
    gemini_timeout_seconds: float = 30.0
    gemini_max_output_tokens: int = 4096
    max_input_chars: int = 12000
    max_clarify_answers: int = 50
    max_corrections: int = 100
    live_gemini_enabled: bool = False
    demo_mode: bool = True
    cors_origins: tuple[str, ...] = (
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    )
    model_path: Path = PROJECT_ROOT / "models" / "briefready_pipeline.joblib"
    model_metadata_path: Path = PROJECT_ROOT / "models" / "model_metadata.json"

    def __post_init__(self) -> None:
        if not 1 <= self.gemini_max_output_tokens <= 8192:
            raise ValueError("GEMINI_MAX_OUTPUT_TOKENS must be between 1 and 8192.")
        if not 0 < self.gemini_timeout_seconds <= 120:
            raise ValueError("GEMINI_TIMEOUT_SECONDS must be positive and at most 120.")

    @property
    def gemini_configured(self) -> bool:
        return bool(self.gemini_api_key.strip())


def _resolve_repo_path(raw: str | None, default: Path) -> Path:
    if not raw or not raw.strip():
        return default
    candidate = Path(raw.strip())
    return candidate if candidate.is_absolute() else PROJECT_ROOT / candidate


def load_settings(env_path: Path | None = None) -> Settings:
    """Load settings from `.env` (if present) and process environment variables."""
    dotenv_target = env_path if env_path is not None else PROJECT_ROOT / ".env"
    if dotenv_target.exists():
        load_dotenv(dotenv_path=dotenv_target, override=False)

    return Settings(
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_model=os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip()
        or DEFAULT_GEMINI_MODEL,
        gemini_timeout_seconds=float(os.getenv("GEMINI_TIMEOUT_SECONDS", "30")),
        gemini_max_output_tokens=int(os.getenv("GEMINI_MAX_OUTPUT_TOKENS", "4096")),
        max_input_chars=int(os.getenv("MAX_INPUT_CHARS", "12000")),
        max_clarify_answers=int(os.getenv("MAX_CLARIFY_ANSWERS", "50")),
        max_corrections=int(os.getenv("MAX_CORRECTIONS", "100")),
        live_gemini_enabled=_parse_bool(os.getenv("LIVE_GEMINI_ENABLED")),
        demo_mode=_parse_bool(os.getenv("DEMO_MODE"), default=True),
        cors_origins=_parse_origins(os.getenv("CORS_ORIGINS")),
        model_path=_resolve_repo_path(
            os.getenv("MODEL_PATH"),
            PROJECT_ROOT / "models" / "briefready_pipeline.joblib",
        ),
        model_metadata_path=_resolve_repo_path(
            os.getenv("MODEL_METADATA_PATH"),
            PROJECT_ROOT / "models" / "model_metadata.json",
        ),
    )
