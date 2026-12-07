import logging
from typing import Optional

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class EmailService:
    def __init__(self) -> None:
        settings = get_settings()
        self.provider = settings.EMAIL_PROVIDER.lower()
        self.api_key = settings.RESEND_API_KEY
        self.sender = settings.EMAIL_FROM

    async def send_email(
        self,
        to_email: str,
        subject: str,
        html_body: str,
    ) -> bool:
        if not self.api_key:
            logger.info(
                "[Email Dev Mode] To=%s | Subject=%s (RESEND_API_KEY not set)",
                to_email,
                subject,
            )
            return False

        if self.provider == "resend":
            return await self._send_via_resend(to_email, subject, html_body)
        if self.provider == "brevo":
            return await self._send_via_brevo(to_email, subject, html_body)

        logger.warning("Unsupported EMAIL_PROVIDER: %s", self.provider)
        return False

    async def _send_via_resend(self, to_email: str, subject: str, html_body: str) -> bool:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    "https://api.resend.com/emails",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "from": self.sender,
                        "to": [to_email],
                        "subject": subject,
                        "html": html_body,
                    },
                )
                return resp.status_code in (200, 201)
        except Exception as exc:
            logger.warning("Resend email failed: %s", exc)
            return False

    async def _send_via_brevo(self, to_email: str, subject: str, html_body: str) -> bool:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    "https://api.brevo.com/v3/smtp/email",
                    headers={
                        "api-key": self.api_key,
                        "Content-Type": "application/json",
                    },
                    json={
                        "sender": {"email": self.sender},
                        "to": [{"email": to_email}],
                        "subject": subject,
                        "htmlContent": html_body,
                    },
                )
                return resp.status_code in (200, 201)
        except Exception as exc:
            logger.warning("Brevo email failed: %s", exc)
            return False


async def send_order_confirmation_email(
    to_email: str, customer_name: str, order_number: str, grand_total: str
) -> bool:
    html = (
        f"<h2>Namaste {customer_name},</h2>"
        f"<p>Thank you for your order <strong>{order_number}</strong> with Kalyani Heritage Handlooms.</p>"
        f"<p>Total Paid: <strong>₹{grand_total}</strong> (incl. 5% Handloom GST).</p>"
        "<p>Your GST Tax Invoice is available in your account under My Orders.</p>"
    )
    return await EmailService().send_email(
        to_email, f"Order Confirmed: {order_number} | Kalyani Heritage", html
    )


async def send_order_cancellation_email(
    to_email: str,
    customer_name: str,
    order_number: str,
    refund_amount: str,
    refund_reference: Optional[str] = None,
    reason: Optional[str] = None,
) -> bool:
    refund_line = (
        f"<p>Refund Initiated: <strong>₹{refund_amount}</strong>"
        + (f" (Ref: <code>{refund_reference}</code>)" if refund_reference else "")
        + "</p>"
        if float(refund_amount or 0) > 0
        else "<p>No online refund was required for this cancellation.</p>"
    )
    reason_line = f"<p>Reason: {reason}</p>" if reason else ""
    html = (
        f"<h2>Namaste {customer_name},</h2>"
        f"<p>Your cancellation for order <strong>{order_number}</strong> has been processed.</p>"
        f"{refund_line}"
        f"{reason_line}"
        "<p>You can view the updated order status anytime under My Orders.</p>"
    )
    return await EmailService().send_email(
        to_email, f"Order Cancelled: {order_number} | Kalyani Heritage", html
    )


async def send_bespoke_link_email(
    to_email: str,
    customer_name: str,
    request_number: str,
    stage_label: str,
    amount: str,
    payment_url: Optional[str],
) -> bool:
    html = (
        f"<h2>Namaste {customer_name},</h2>"
        f"<p>Update on your Bespoke Commission <strong>{request_number}</strong> ({stage_label}):</p>"
        f"<p>Amount Due: <strong>₹{amount}</strong></p>"
        + (f'<p><a href="{payment_url}">Complete Payment via Razorpay</a></p>' if payment_url else "")
    )
    return await EmailService().send_email(
        to_email, f"Bespoke {stage_label}: {request_number} | Kalyani Heritage", html
    )
