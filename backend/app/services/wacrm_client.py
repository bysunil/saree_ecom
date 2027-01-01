import hmac
import hashlib
import logging
from typing import Any, Optional

import httpx

from app.core.config import get_settings
from app.core.http_retry import request_with_retry

logger = logging.getLogger(__name__)


class WacrmClient:
    def __init__(self) -> None:
        settings = get_settings()
        self.base_url = settings.WACRM_BASE_URL.rstrip("/")
        self.api_key = settings.WACRM_API_KEY
        self.webhook_secret = settings.WACRM_WEBHOOK_SECRET

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

    async def upsert_contact(
        self, full_name: str, phone: str, email: Optional[str] = None
    ) -> Optional[str]:
        payload = {"name": full_name, "phone": phone, "email": email}
        try:
            resp = await request_with_retry(
                "POST",
                f"{self.base_url}/api/contacts",
                timeout=8.0,
                max_retries=2,
                json=payload,
                headers=self._headers(),
            )
            if resp.status_code in (200, 201):
                data = resp.json()
                return str(data.get("id") or data.get("contact_id") or "")
            logger.warning("wacrm upsert_contact non-2xx: %s %s", resp.status_code, resp.text)
        except Exception as exc:
            logger.warning("wacrm upsert_contact failed (offline/dev): %s", exc)
        return None

    async def create_deal(
        self,
        contact_id: str,
        title: str,
        stage: str = "NEW_INQUIRY",
        metadata: Optional[dict[str, Any]] = None,
    ) -> Optional[str]:
        payload = {
            "contact_id": contact_id,
            "title": title,
            "stage": stage,
            "metadata": metadata or {},
        }
        try:
            resp = await request_with_retry(
                "POST",
                f"{self.base_url}/api/deals",
                timeout=8.0,
                max_retries=2,
                json=payload,
                headers=self._headers(),
            )
            if resp.status_code in (200, 201):
                data = resp.json()
                return str(data.get("id") or data.get("deal_id") or "")
            logger.warning("wacrm create_deal non-2xx: %s %s", resp.status_code, resp.text)
        except Exception as exc:
            logger.warning("wacrm create_deal failed (offline/dev): %s", exc)
        return None

    async def send_template(
        self,
        phone: str,
        template_name: str,
        variables: dict[str, Any],
    ) -> bool:
        payload = {
            "phone": phone,
            "template": template_name,
            "variables": variables,
        }
        try:
            resp = await request_with_retry(
                "POST",
                f"{self.base_url}/api/webhooks/send-template",
                timeout=8.0,
                max_retries=2,
                json=payload,
                headers=self._headers(),
            )
            return resp.status_code in (200, 201, 202)
        except Exception as exc:
            logger.warning("wacrm send_template failed (offline/dev): %s", exc)
            return False

    def verify_inbound_signature(self, raw_body: bytes, signature: Optional[str]) -> bool:
        settings = get_settings()
        if not self.webhook_secret:
            return settings.ENVIRONMENT == "development"
        if not signature:
            return False
        expected = hmac.new(
            self.webhook_secret.encode("utf-8"), raw_body, hashlib.sha256
        ).hexdigest()
        return hmac.compare_digest(expected, signature)
