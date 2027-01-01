import asyncio
import logging
import time
from collections import deque

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_error_timestamps: deque[float] = deque()
_last_alert_sent_at: float = 0.0
_WINDOW_SECONDS = 60.0
_ALERT_COOLDOWN_SECONDS = 300.0


async def _send_alert_webhook(url: str, message: str) -> None:
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            await client.post(url, json={"text": message, "content": message})
    except Exception as exc:
        logger.warning("Failed to deliver error-spike alert webhook: %s", exc)


def record_server_error(status_code: int, path: str) -> None:
    """Track 5xx responses in a 60s window and emit a critical alert if errors spike."""
    global _last_alert_sent_at
    if status_code < 500:
        return

    settings = get_settings()
    now = time.monotonic()
    _error_timestamps.append(now)
    cutoff = now - _WINDOW_SECONDS
    while _error_timestamps and _error_timestamps[0] < cutoff:
        _error_timestamps.popleft()

    count = len(_error_timestamps)
    threshold = max(1, int(getattr(settings, "ALERT_5XX_THRESHOLD", 5)))
    if count >= threshold and (now - _last_alert_sent_at) >= _ALERT_COOLDOWN_SECONDS:
        _last_alert_sent_at = now
        msg = (
            f"ERROR_SPIKE_ALERT: {count} server (5xx) errors in the last 60s "
            f"(latest path: {path}, status: {status_code})."
        )
        logger.critical(msg)
        webhook_url = getattr(settings, "ALERT_WEBHOOK_URL", "")
        if webhook_url:
            try:
                asyncio.create_task(_send_alert_webhook(webhook_url, msg))
            except RuntimeError:
                pass
