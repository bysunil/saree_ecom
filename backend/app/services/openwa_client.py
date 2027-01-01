import hashlib
import hmac
import logging
from typing import Any, Optional

from app.core.config import get_settings
from app.core.http_retry import request_with_retry

logger = logging.getLogger(__name__)


def normalize_phone_to_chat_id(phone: str) -> str:
    """Convert any phone format (e.g. '+91 98200-11223') to OpenWA/WhatsApp chatId ('919820011223@c.us')."""
    raw = (phone or "").strip()
    if "@" in raw:
        return raw
    digits = "".join(ch for ch in raw if ch.isdigit())
    return f"{digits}@c.us" if digits else raw


def strip_chat_id_to_digits(chat_id: str) -> str:
    """Extract numeric phone digits from '919820011223@c.us' or '919820011223@s.whatsapp.net'."""
    local = (chat_id or "").split("@", 1)[0]
    return "".join(ch for ch in local if ch.isdigit())


class OpenWAClient:
    """
    Async client for self-hosted OpenWA (https://openwa.dev) dev WhatsApp gateway.

    Supports multi-session management, QR code pairing, real-time HMAC-SHA256 webhooks,
    and outbound text/media messaging without per-message API fees.
    """

    def __init__(
        self,
        base_url: Optional[str] = None,
        api_key: Optional[str] = None,
        session_id: Optional[str] = None,
        webhook_secret: Optional[str] = None,
    ) -> None:
        settings = get_settings()
        self.enabled = bool(settings.OPENWA_ENABLED)
        self.base_url = (base_url or settings.OPENWA_BASE_URL).rstrip("/")
        self.api_key = api_key if api_key is not None else settings.OPENWA_API_KEY
        self.session_id = (session_id or settings.OPENWA_SESSION_ID or "default").strip()
        self.webhook_secret = (
            webhook_secret if webhook_secret is not None else settings.OPENWA_WEBHOOK_SECRET
        )

    def _headers(self) -> dict[str, str]:
        headers = {"Content-Type": "application/json", "Accept": "application/json"}
        if self.api_key:
            headers["X-API-Key"] = self.api_key
        return headers

    async def _request(
        self,
        method: str,
        path: str,
        *,
        json_body: Optional[dict[str, Any]] = None,
        params: Optional[dict[str, Any]] = None,
        timeout: float = 12.0,
        max_retries: int = 1,
    ) -> dict[str, Any]:
        url = f"{self.base_url}{path}"
        try:
            resp = await request_with_retry(
                method,
                url,
                timeout=timeout,
                max_retries=max_retries,
                headers=self._headers(),
                json=json_body,
                params=params,
            )
            try:
                data = resp.json()
            except Exception:
                data = {"raw": resp.text}
            if 200 <= resp.status_code < 300:
                return {"ok": True, "status_code": resp.status_code, "data": data}
            return {
                "ok": False,
                "status_code": resp.status_code,
                "error": data if isinstance(data, str) else data.get("message") or data,
                "data": data,
            }
        except Exception as exc:
            logger.warning("OpenWA %s %s failed: %s", method, path, exc)
            return {"ok": False, "status_code": 0, "error": str(exc)}

    async def health(self) -> dict[str, Any]:
        res = await self._request("GET", "/api/health", timeout=5.0, max_retries=0)
        if not res["ok"]:
            # Fallback to sessions endpoint for OpenWA versions without /api/health
            res = await self._request("GET", "/api/sessions", timeout=5.0, max_retries=0)
        return {
            "enabled": self.enabled,
            "base_url": self.base_url,
            "default_session": self.session_id,
            "reachable": bool(res["ok"]),
            "status_code": res.get("status_code"),
            "details": res.get("data") if res["ok"] else res.get("error"),
        }

    # --- Multi-session management ---
    async def list_sessions(self) -> dict[str, Any]:
        return await self._request("GET", "/api/sessions")

    async def create_session(
        self, session_id: Optional[str] = None, config: Optional[dict[str, Any]] = None
    ) -> dict[str, Any]:
        sid = (session_id or self.session_id).strip()
        payload: dict[str, Any] = {"name": sid, "id": sid}
        if config:
            payload.update(config)
        return await self._request("POST", "/api/sessions", json_body=payload)

    async def get_session(self, session_id: Optional[str] = None) -> dict[str, Any]:
        sid = (session_id or self.session_id).strip()
        return await self._request("GET", f"/api/sessions/{sid}")

    async def get_qr_code(self, session_id: Optional[str] = None) -> dict[str, Any]:
        sid = (session_id or self.session_id).strip()
        return await self._request("GET", f"/api/sessions/{sid}/qr")

    async def start_session(self, session_id: Optional[str] = None) -> dict[str, Any]:
        sid = (session_id or self.session_id).strip()
        return await self._request("POST", f"/api/sessions/{sid}/start")

    async def stop_session(self, session_id: Optional[str] = None) -> dict[str, Any]:
        sid = (session_id or self.session_id).strip()
        return await self._request("POST", f"/api/sessions/{sid}/stop")

    async def delete_session(self, session_id: Optional[str] = None) -> dict[str, Any]:
        sid = (session_id or self.session_id).strip()
        return await self._request("DELETE", f"/api/sessions/{sid}")

    # --- Webhooks ---
    async def register_webhook(
        self,
        webhook_url: str,
        events: Optional[list[str]] = None,
        session_id: Optional[str] = None,
        secret: Optional[str] = None,
    ) -> dict[str, Any]:
        sid = (session_id or self.session_id).strip()
        payload = {
            "url": webhook_url,
            "events": events or ["message.received", "session.status"],
            "secret": secret if secret is not None else self.webhook_secret,
        }
        return await self._request(
            "POST", f"/api/sessions/{sid}/webhooks", json_body=payload
        )

    # --- Messaging ---
    async def send_text(
        self,
        to_phone: str,
        message: str,
        session_id: Optional[str] = None,
    ) -> dict[str, Any]:
        sid = (session_id or self.session_id).strip()
        chat_id = normalize_phone_to_chat_id(to_phone)
        return await self._request(
            "POST",
            f"/api/sessions/{sid}/messages/send-text",
            json_body={"to": chat_id, "chatId": chat_id, "text": message},
            max_retries=2,
        )

    async def send_media(
        self,
        to_phone: str,
        media_url: str,
        caption: str = "",
        media_type: str = "image",
        session_id: Optional[str] = None,
    ) -> dict[str, Any]:
        sid = (session_id or self.session_id).strip()
        chat_id = normalize_phone_to_chat_id(to_phone)
        return await self._request(
            "POST",
            f"/api/sessions/{sid}/messages/send-media",
            json_body={
                "to": chat_id,
                "chatId": chat_id,
                "mediaUrl": media_url,
                "url": media_url,
                "caption": caption,
                "type": media_type,
            },
            max_retries=2,
        )

    # --- Inbound webhook signature verification ---
    def verify_inbound_signature(self, raw_body: bytes, signature: Optional[str]) -> bool:
        settings = get_settings()
        if not self.webhook_secret:
            return settings.ENVIRONMENT == "development"
        if not signature:
            return False
        sig = signature.strip()
        if sig.lower().startswith("sha256="):
            sig = sig[7:]
        expected = hmac.new(
            self.webhook_secret.encode("utf-8"), raw_body, hashlib.sha256
        ).hexdigest()
        return hmac.compare_digest(expected, sig)
