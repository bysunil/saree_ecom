import time
from collections import defaultdict, deque
from typing import Optional

from fastapi import HTTPException, Request, status

from app.core.redis_client import get_redis

# In-memory fallback window tracker if Redis is unavailable (e.g., local unit tests)
_fallback_buckets: dict[str, deque[float]] = defaultdict(deque)


def _client_identifier(request: Optional[Request], scope_key: Optional[str] = None) -> str:
    if scope_key:
        return scope_key
    if request is None:
        return "anonymous"
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


async def enforce_rate_limit(
    bucket: str,
    limit: int,
    window_seconds: int,
    request: Optional[Request] = None,
    scope_key: Optional[str] = None,
    error_message: str = "Too many requests. Please slow down and try again shortly.",
) -> None:
    ident = _client_identifier(request, scope_key)
    key = f"rl:{bucket}:{ident}"

    try:
        redis = await get_redis()
        current = await redis.incr(key)
        if current == 1:
            await redis.expire(key, window_seconds)
        if current > limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=error_message,
            )
        return
    except HTTPException:
        raise
    except Exception:
        # Fallback in-memory sliding window
        now = time.monotonic()
        q = _fallback_buckets[key]
        cutoff = now - window_seconds
        while q and q[0] < cutoff:
            q.popleft()
        if len(q) >= limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=error_message,
            )
        q.append(now)
