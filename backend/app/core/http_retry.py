import asyncio
import logging
import random
from typing import Any, Optional

import httpx

logger = logging.getLogger(__name__)


async def request_with_retry(
    method: str,
    url: str,
    *,
    timeout: float = 8.0,
    max_retries: int = 3,
    base_delay: float = 0.4,
    max_delay: float = 4.0,
    headers: Optional[dict[str, str]] = None,
    json: Optional[Any] = None,
    data: Optional[Any] = None,
) -> httpx.Response:
    """HTTP call with explicit timeout, exponential backoff + jitter, and bounded retries.

    Retries only on transient network errors, timeouts, 429, and 5xx responses.
    Stops immediately on other 4xx client errors.
    """
    last_exc: Optional[Exception] = None
    for attempt in range(max_retries + 1):
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                resp = await client.request(method, url, headers=headers, json=json, data=data)
            if resp.status_code < 500 and resp.status_code != 429:
                return resp
            if attempt == max_retries:
                return resp
            delay = min(max_delay, base_delay * (2 ** attempt)) + random.uniform(0, 0.2)
            logger.warning(
                "HTTP %s %s returned %s; retrying attempt %s/%s in %.2fs",
                method,
                url,
                resp.status_code,
                attempt + 1,
                max_retries,
                delay,
            )
            await asyncio.sleep(delay)
        except (httpx.TimeoutException, httpx.TransportError) as exc:
            last_exc = exc
            if attempt == max_retries:
                raise
            delay = min(max_delay, base_delay * (2 ** attempt)) + random.uniform(0, 0.2)
            logger.warning(
                "HTTP %s %s failed (%s); retrying attempt %s/%s in %.2fs",
                method,
                url,
                type(exc).__name__,
                attempt + 1,
                max_retries,
                delay,
            )
            await asyncio.sleep(delay)

    assert last_exc is not None
    raise last_exc
