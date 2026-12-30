"""Shared API quotas for private demos and opt-in anonymous Vercel production."""
import hashlib
import hmac
import ipaddress
import os
import re
import secrets
from threading import Lock
from time import monotonic

import requests
from fastapi import Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

from ..schemas import ErrorResponse

# One atomic decision across workers. Windows start with the first accepted call.
QUOTA = """
for i,key in ipairs(KEYS) do
  if tonumber(redis.call('GET',key) or '0') >= tonumber(ARGV[i]) then
    return 0
  end
end
for i,key in ipairs(KEYS) do
  if redis.call('INCR',key) == 1 then
    redis.call('EXPIRE',key,tonumber(ARGV[i+3]))
  end
end
return 1
"""


def _positive_int_env(name: str, default: str) -> str:
    raw = os.getenv(name, default).strip()
    return raw if re.fullmatch(r"[1-9][0-9]{0,5}", raw) else default


V2_PROJECT = "prj_0m4Tx5lOXDTVWmokIVhS8psn6Kdk"
_worker_salt = secrets.token_hex(32)
_windows = {}
_lock = Lock()


def _local_reserve(identity: str, *, live: bool) -> bool:
    """Best effort only. Each warm V2 process has its own fixed windows."""
    limits = (
        [int(_positive_int_env(key, default)) for key, default in (
            ("LIVE_LIMIT_PER_MIN", "1"), ("LIVE_GLOBAL_PER_MIN", "2"),
            ("LIVE_GLOBAL_PER_DAY", "10"),
        )] if live else [20, 60, 500]
    )
    with _lock:
        now = monotonic()
        for key in [k for k, (end, _) in _windows.items() if end <= now]:
            del _windows[key]
        keys = [(live, identity), (live, "minute"), (live, "day")]
        if any(_windows.get(k, (0, 0))[1] >= limit for k, limit in zip(keys, limits)):
            return False
        for key, duration in zip(keys, (60, 60, 86400)):
            end, count = _windows.get(key, (now + duration, 0))
            _windows[key] = (end, count + 1)
        return True


def reserve(identity: str, *, live: bool = False) -> bool:
    url = os.getenv("UPSTASH_REDIS_REST_URL", "").rstrip("/")
    token = os.getenv("UPSTASH_REDIS_REST_TOKEN", "")
    if not re.fullmatch(r"https://[a-z0-9-]+[.]upstash[.]io", url) or not token:
        raise ValueError("Quota service unavailable")
    prefix = "{briefready}:live:" if live else "{briefready}:"
    limits = (
        [
            _positive_int_env("LIVE_LIMIT_PER_MIN", "2"),
            _positive_int_env("LIVE_GLOBAL_PER_MIN", "5"),
            _positive_int_env("LIVE_GLOBAL_PER_DAY", "30"),
        ]
        if live
        else ["20", "60", "500"]
    )
    command = [
        "EVAL", QUOTA, "3", prefix + "user:" + identity,
        prefix + "minute", prefix + "day",
        *limits, "60", "60", "86400",
    ]
    with requests.Session() as session:
        session.trust_env = False
        response = session.post(
            url, json=command, headers={"Authorization": "Bearer " + token},
            timeout=(2, 3), allow_redirects=False,
        )
        if response.status_code != 200:
            raise ValueError("Quota service unavailable")
        result = response.json()
        if type(result) is not dict or "error" in result or type(result.get("result")) is not int:
            raise ValueError("Invalid quota decision")
        if result["result"] not in (0, 1):
            raise ValueError("Invalid quota decision")
        return result["result"] == 1


def deny(status, code, message, *, ml_only_available: bool = False):
    error = ErrorResponse(error_code=code, message=message, retryable=status in (429, 503),
                          ml_only_available=ml_only_available, details={})
    return JSONResponse(error.model_dump(), status_code=status, headers={"Cache-Control": "no-store"})


def check_live_quota(request: Request) -> JSONResponse | None:
    """Called in the sync endpoint worker after validation and the general quota."""
    try:
        limiter = _local_reserve if request.state.local_quota else reserve
        allowed = limiter(request.state.quota_identity, live=True)
    except (requests.RequestException, ValueError, OSError):
        return deny(
            503, "LIVE_QUOTA_UNAVAILABLE",
            "Live AI quota check unavailable. Switch to Offline Demo or ML Only.",
            ml_only_available=True,
        )
    if not allowed:
        return deny(
            429, "LIVE_QUOTA_EXCEEDED",
            "Live AI quota reached. Switch to Offline Demo or ML Only.",
            ml_only_available=True,
        )
    return None


async def demo_access(request: Request, call_next):
    path = request.scope["path"]
    if path in ("/", "/mark.svg", "/favicon.ico") or path.startswith("/assets/"):
        return await call_next(request)
    public = (
        os.getenv("VERCEL") == "1" and os.getenv("VERCEL_ENV") == "production"
        and os.getenv("BRIEFREADY_PUBLIC") == "1"
    )
    local = (
        public and os.getenv("VERCEL_PROJECT_ID") == V2_PROJECT
        and os.getenv("BRIEFREADY_REDIS_FREE") == "1"
    )
    request.state.local_quota = local
    if public:
        # Trust only Vercel's edge header. Group IPv6 privacy addresses by /64.
        addresses = request.headers.getlist("x-vercel-forwarded-for")
        token = _worker_salt if local else os.getenv("UPSTASH_REDIS_REST_TOKEN")
        if not token or len(addresses) != 1 or "%" in addresses[0]:
            return deny(503, "DEMO_UNAVAILABLE", "Quota check unavailable.")
        try:
            address = ipaddress.ip_address(addresses[0].strip())
        except ValueError:
            return deny(503, "DEMO_UNAVAILABLE", "Quota check unavailable.")
        if isinstance(address, ipaddress.IPv6Address):
            address = address.ipv4_mapped or address
        prefix = address.packed[:8]
        identity = hmac.new(token.encode(), b"briefready:ip:" + prefix, "sha256").hexdigest()
    else:
        digests = os.getenv("DEMO_ACCESS_SHA256", "").split(",")
        if not all(re.fullmatch("[a-f0-9]{64}", d) for d in digests):
            return deny(503, "DEMO_UNAVAILABLE", "Demo access is unavailable.")
        match = re.fullmatch(r"Bearer ([A-Za-z0-9_-]{43})", request.headers.get("authorization", ""))
        digest = hashlib.sha256(match[1].encode()).hexdigest() if match else ""
        if not any(hmac.compare_digest(digest, d) for d in digests):
            return deny(401, "DEMO_ACCESS_REQUIRED", "Enter a valid demo code.")
        identity = hashlib.sha256(digest.encode()).hexdigest()
    if request.headers.get("sec-fetch-site") == "cross-site":
        return deny(403, "ORIGIN_DENIED", "Use the demo site directly.")
    if request.method == "POST":
        if request.headers.get("content-type", "").split(";")[0].lower() != "application/json":
            return deny(415, "JSON_REQUIRED", "Send JSON only.")
        length = request.headers.get("content-length", "0")
        if not re.fullmatch("[0-9]{1,8}", length) or int(length) > 512 * 1024:
            return deny(413, "INPUT_TOO_LARGE", "Request exceeds 512 KiB.")
    try:
        allowed = _local_reserve(identity, live=False) if local else await run_in_threadpool(reserve, identity)
    except (requests.RequestException, ValueError, OSError):
        return deny(503, "DEMO_UNAVAILABLE", "Demo quota check unavailable.")
    if not allowed:
        return deny(429, "DEMO_LIMIT", "Demo quota reached. Please try later.")
    request.state.quota_identity = identity
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response
