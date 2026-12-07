import hashlib
import hmac
import logging
import uuid
from decimal import Decimal
from typing import Any, Optional

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class RazorpayService:
    def __init__(self) -> None:
        settings = get_settings()
        self.key_id = settings.RAZORPAY_KEY_ID
        self.key_secret = settings.RAZORPAY_KEY_SECRET
        self.webhook_secret = settings.RAZORPAY_WEBHOOK_SECRET
        self.is_mock = self.key_id.startswith("rzp_test_placeholder") or not self.key_secret
        if self.is_mock:
            self.client = None
        else:
            import razorpay  # lazy import

            self.client = razorpay.Client(auth=(self.key_id, self.key_secret))

    def create_order(
        self, amount_inr: Decimal, receipt: str, notes: Optional[dict[str, Any]] = None
    ) -> dict[str, Any]:
        amount_paise = int((amount_inr * 100).to_integral_value())
        if self.is_mock or self.client is None:
            return {
                "id": f"order_mock_{uuid.uuid4().hex[:12]}",
                "amount": amount_paise,
                "currency": "INR",
                "receipt": receipt,
                "status": "created",
            }
        return self.client.order.create(
            {
                "amount": amount_paise,
                "currency": "INR",
                "receipt": receipt,
                "notes": notes or {},
            }
        )

    def create_payment_link(
        self,
        amount_inr: Decimal,
        description: str,
        customer_name: str,
        customer_phone: str,
        customer_email: str,
        reference_id: str,
        notes: Optional[dict[str, Any]] = None,
    ) -> dict[str, Any]:
        amount_paise = int((amount_inr * 100).to_integral_value())
        if self.is_mock or self.client is None:
            link_id = f"plink_mock_{uuid.uuid4().hex[:12]}"
            return {
                "id": link_id,
                "short_url": f"https://rzp.io/i/{link_id}",
                "amount": amount_paise,
                "currency": "INR",
                "reference_id": reference_id,
                "status": "created",
            }
        return self.client.payment_link.create(
            {
                "amount": amount_paise,
                "currency": "INR",
                "description": description,
                "reference_id": reference_id,
                "customer": {
                    "name": customer_name,
                    "contact": customer_phone,
                    "email": customer_email,
                },
                "notify": {"sms": True, "email": True},
                "notes": notes or {},
            }
        )

    def initiate_refund(self, payment_id: str, amount_inr: Decimal, notes: Optional[dict[str, Any]] = None) -> dict[str, Any]:
        amount_paise = int((amount_inr * 100).to_integral_value())
        if self.is_mock or self.client is None or not payment_id:
            return {
                "id": f"rfnd_mock_{uuid.uuid4().hex[:12]}",
                "payment_id": payment_id or "pay_mock",
                "amount": amount_paise,
                "status": "processed",
            }
        return self.client.payment.refund(
            payment_id,
            {"amount": amount_paise, "notes": notes or {}},
        )

    def verify_webhook_signature(self, raw_body: bytes, signature: Optional[str]) -> bool:
        settings = get_settings()
        if self.is_mock and settings.ENVIRONMENT == "development" and not signature:
            return True
        if not signature:
            return False
        expected = hmac.new(
            self.webhook_secret.encode("utf-8"), raw_body, hashlib.sha256
        ).hexdigest()
        return hmac.compare_digest(expected, signature)
