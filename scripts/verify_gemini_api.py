"""Stage 3A: Single minimal Gemini API connectivity check.

Loads GEMINI_API_KEY programmatically from the root `.env` file, disables
automatic retries (`attempts=1`), sends exactly one minimal request to a
free-tier Gemini model (`gemini-3.5-flash-lite`), and never displays or logs
the API key (including inside error messages).
"""

from __future__ import annotations

import os
from pathlib import Path
import sys

from dotenv import load_dotenv
from google import genai
from google.genai import errors, types

DEFAULT_MODEL = "gemini-3.5-flash-lite"


def _redact(text: str, secret: str) -> str:
    if secret and secret in text:
        return text.replace(secret, "[REDACTED]")
    return text


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    env_path = root / ".env"
    if not env_path.exists():
        print("STATUS: ERROR — root .env file not found.")
        return 1

    load_dotenv(dotenv_path=env_path, override=False)
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        print("STATUS: ERROR — GEMINI_API_KEY is missing or empty in .env.")
        return 1

    model = os.getenv("GEMINI_MODEL", DEFAULT_MODEL).strip() or DEFAULT_MODEL
    print(f"MODEL: {model}")
    print("RETRY_POLICY: attempts=1 (automatic retries disabled)")
    print("API_KEY_PRESENT: True (value never printed)")

    try:
        client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(
                retry_options=types.HttpRetryOptions(attempts=1),
                timeout=30_000,
            ),
        )
        response = client.models.generate_content(
            model=model,
            contents="Reply with exactly READY and nothing else.",
            config=types.GenerateContentConfig(
                max_output_tokens=16,
            ),
        )
        reply = (response.text or "").strip()
        usage = getattr(response, "usage_metadata", None)
        print("STATUS: SUCCESS")
        print(f"RESPONSE_TEXT: {reply!r}")
        print(f"EXACT_MATCH_READY: {reply == 'READY'}")
        if usage is not None:
            print(
                "TOKEN_USAGE: "
                f"prompt={getattr(usage, 'prompt_token_count', None)}, "
                f"candidates={getattr(usage, 'candidates_token_count', None)}, "
                f"total={getattr(usage, 'total_token_count', None)}"
            )
        return 0
    except errors.APIError as exc:
        code = getattr(exc, "code", None)
        status = getattr(exc, "status", None)
        msg = _redact(str(getattr(exc, "message", exc)), api_key)
        print(f"STATUS: API_ERROR (code={code}, status={status})")
        print(f"ERROR_DETAIL: {msg}")
        return 2
    except Exception as exc:
        msg = _redact(str(exc), api_key)
        print(f"STATUS: ERROR ({type(exc).__name__})")
        print(f"ERROR_DETAIL: {msg}")
        return 3


if __name__ == "__main__":
    raise SystemExit(main())
