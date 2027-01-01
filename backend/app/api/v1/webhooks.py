import json
import logging
import re
import secrets
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

logger = logging.getLogger(__name__)

from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import enforce_rate_limit
from app.core.redis_client import get_redis
from app.models import (
    BespokeQuote,
    BespokeRequest,
    BespokeStatus,
    OrderItem,
    ParentOrder,
    PaymentStatus,
    ProductStatus,
    SubOrder,
    SubOrderStatus,
)
from app.services.delhivery_client import apply_delhivery_status_update
from app.services.email_service import send_order_confirmation_email
from app.services.inventory_lock import publish_inventory_event, release_product_lock
from app.services.openwa_client import OpenWAClient, strip_chat_id_to_digits
from app.services.invoice_service import generate_gst_invoice_pdf
from app.services.razorpay_client import RazorpayService
from app.services.wacrm_client import WacrmClient
from app.services.weaver_ledger_service import record_credit_payable
from app.workers.tasks import (
    create_delhivery_shipments_for_order,
    dispatch_delhivery_shipments,
    generate_invoice_and_notify,
)

router = APIRouter(tags=["webhooks"])


@router.post("/webhooks/razorpay")
async def razorpay_webhook(
    request: Request,
    x_razorpay_signature: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
):
    await enforce_rate_limit("webhook_razorpay", limit=120, window_seconds=60, request=request)
    raw_body = await request.body()
    rzp = RazorpayService()
    if not rzp.verify_webhook_signature(raw_body, x_razorpay_signature):
        logger.warning("SECURITY_EVENT invalid_webhook_signature provider=razorpay")
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid signature")

    payload = json.loads(raw_body.decode("utf-8"))
    event = payload.get("event", "")

    # 1. Standard Order Payment Captured / Paid
    if event in {"payment.captured", "order.paid"}:
        payment_entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
        rzp_order_id = payment_entity.get("order_id") or payload.get("payload", {}).get("order", {}).get("entity", {}).get("id")
        rzp_payment_id = payment_entity.get("id")

        if rzp_order_id:
            stmt = (
                select(ParentOrder)
                .options(
                    selectinload(ParentOrder.user),
                    selectinload(ParentOrder.sub_orders)
                    .selectinload(SubOrder.items)
                    .selectinload(OrderItem.product),
                )
                .where(ParentOrder.razorpay_order_id == rzp_order_id)
            )
            order = (await db.execute(stmt)).scalar_one_or_none()
            if order and order.payment_status != PaymentStatus.PAID:
                order.payment_status = PaymentStatus.PAID
                order.razorpay_payment_id = rzp_payment_id

                redis = None
                try:
                    redis = await get_redis()
                except Exception:
                    pass

                for so in order.sub_orders:
                    for item in so.items:
                        if item.product:
                            item.product.stock_qty = max(0, item.product.stock_qty - item.quantity)
                            if item.product.stock_qty == 0:
                                item.product.status = ProductStatus.SOLD_ARCHIVE
                            if redis:
                                await release_product_lock(redis, str(item.product.id), str(order.user_id), 1)
                                if item.product.stock_qty == 0:
                                    await publish_inventory_event(redis, "SOLD", str(item.product.id))

                order.invoice_pdf_url = generate_gst_invoice_pdf(order)
                await db.commit()

                try:
                    generate_invoice_and_notify.delay(str(order.id))
                except Exception:
                    if order.user:
                        wacrm = WacrmClient()
                        await wacrm.send_template(
                            phone=order.user.phone,
                            template_name="order_confirmed",
                            variables={
                                "customer_name": order.user.full_name,
                                "order_number": order.order_number,
                                "grand_total": str(order.grand_total),
                            },
                        )
                        await send_order_confirmation_email(
                            to_email=order.user.email,
                            customer_name=order.user.full_name,
                            order_number=order.order_number,
                            grand_total=str(order.grand_total),
                        )

                try:
                    create_delhivery_shipments_for_order.delay(str(order.id))
                except Exception:
                    await dispatch_delhivery_shipments(db, order)

                return {"status": "order_paid", "order_number": order.order_number}

    # 2. Bespoke Payment Link Paid (Advance or Balance)
    if event == "payment_link.paid":
        plink_entity = payload.get("payload", {}).get("payment_link", {}).get("entity", {})
        plink_id = plink_entity.get("id")
        if plink_id:
            # Check advance link
            adv_quote = (
                await db.execute(
                    select(BespokeQuote)
                    .options(selectinload(BespokeQuote.bespoke_request))
                    .where(BespokeQuote.advance_payment_link_id == plink_id)
                )
            ).scalar_one_or_none()
            if adv_quote:
                adv_quote.advance_paid_at = datetime.now(timezone.utc)
                adv_quote.bespoke_request.status = BespokeStatus.IN_WEAVING
                await db.commit()
                return {"status": "bespoke_advance_paid", "request_number": adv_quote.bespoke_request.request_number}

            # Check balance link
            bal_quote = (
                await db.execute(
                    select(BespokeQuote)
                    .options(selectinload(BespokeQuote.bespoke_request))
                    .where(BespokeQuote.balance_payment_link_id == plink_id)
                )
            ).scalar_one_or_none()
            if bal_quote:
                bal_quote.balance_paid_at = datetime.now(timezone.utc)
                bal_quote.bespoke_request.status = BespokeStatus.DISPATCHED
                await record_credit_payable(
                    db=db,
                    weaver_id=bal_quote.assigned_weaver_id,
                    amount=bal_quote.weaver_cost_price,
                    bespoke_request_id=bal_quote.bespoke_request_id,
                    notes=f"Bespoke dispatch credit for {bal_quote.bespoke_request.request_number}",
                )
                await db.commit()
                return {"status": "bespoke_balance_paid", "request_number": bal_quote.bespoke_request.request_number}

    return {"status": "ignored", "event": event}


async def _try_verify_reverse_otp(sender_phone: str, message_text: str) -> dict | None:
    """Shared Reverse OTP verifier used by both wacrm and OpenWA inbound webhooks."""
    if not message_text:
        return None
    code_match = re.search(r"\b(KLY-[A-F0-9]{6})\b", str(message_text).upper())
    if not code_match:
        return None
    code = code_match.group(1)
    redis = await get_redis()
    challenge_id = await redis.get(f"reverse_otp:code:{code}")
    if not challenge_id:
        return None
    ch_key = f"reverse_otp:challenge:{challenge_id}"
    raw_ch = await redis.get(ch_key)
    if not raw_ch:
        return None

    ch_data = json.loads(raw_ch)
    expected_digits = ch_data.get("phone_digits", "")
    sender_digits = strip_chat_id_to_digits(sender_phone)
    if not expected_digits:
        # Zero-input Reverse OTP: capture verified sender phone directly from WhatsApp
        if not sender_digits or len(sender_digits) < 8:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Missing sender phone for WhatsApp verification",
            )
        ch_data["phone"] = f"+{sender_digits}"
        ch_data["phone_digits"] = sender_digits
        phone_ok = True
    else:
        phone_ok = bool(sender_digits) and (
            sender_digits == expected_digits
            or (
                len(sender_digits) >= 10
                and len(expected_digits) >= 10
                and sender_digits[-10:] == expected_digits[-10:]
            )
        )
    if not phone_ok:
        return None

    ch_data["verified"] = True
    ttl = await redis.ttl(ch_key)
    await redis.set(
        ch_key,
        json.dumps(ch_data),
        ex=max(30, ttl if ttl and ttl > 0 else 300),
    )
    await redis.delete(f"reverse_otp:code:{code}")
    return {
        "status": "reverse_otp_verified",
        "challenge_id": challenge_id,
        "phone": ch_data.get("phone"),
    }


@router.post("/webhooks/openwa")
async def openwa_webhook(
    request: Request,
    x_openwa_signature: str | None = Header(default=None),
    x_webhook_signature: str | None = Header(default=None),
    x_hub_signature_256: str | None = Header(default=None),
):
    """
    Inbound webhook receiver for self-hosted OpenWA (https://openwa.dev) dev gateway.
    Verifies HMAC-SHA256 signature and processes Reverse WhatsApp OTP codes (KLY-XXXXXX).
    """
    await enforce_rate_limit("webhook_openwa", limit=180, window_seconds=60, request=request)
    raw_body = await request.body()
    sig = x_openwa_signature or x_webhook_signature or x_hub_signature_256
    client = OpenWAClient()
    if not client.verify_inbound_signature(raw_body, sig):
        logger.warning("SECURITY_EVENT invalid_webhook_signature provider=openwa")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid OpenWA signature"
        )

    payload = json.loads(raw_body.decode("utf-8"))
    event = str(payload.get("event") or payload.get("type") or "").lower()
    data = payload.get("data") if isinstance(payload.get("data"), dict) else payload

    # Extract sender and text across OpenWA / whatsapp-web.js / Baileys event shapes
    sender_phone = str(
        data.get("from")
        or data.get("sender")
        or data.get("chatId")
        or data.get("phone")
        or payload.get("from")
        or ""
    ).strip()
    message_text = str(
        data.get("body")
        or data.get("text")
        or data.get("message")
        or payload.get("body")
        or payload.get("text")
        or ""
    )

    if event in ("", "message", "message.received", "message_received"):
        verified = await _try_verify_reverse_otp(sender_phone, message_text)
        if verified:
            return verified

    return {"status": "received", "provider": "openwa", "event": event or "unknown"}


@router.post("/webhooks/wacrm-inbound")
async def wacrm_inbound_webhook(
    request: Request,
    x_wacrm_signature: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
):
    await enforce_rate_limit("webhook_wacrm", limit=120, window_seconds=60, request=request)
    raw_body = await request.body()
    wacrm = WacrmClient()
    if not wacrm.verify_inbound_signature(raw_body, x_wacrm_signature):
        logger.warning("SECURITY_EVENT invalid_webhook_signature provider=wacrm")
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid wacrm signature")

    payload = json.loads(raw_body.decode("utf-8"))
    deal_id = payload.get("deal_id")
    stage = payload.get("stage")
    message_text = payload.get("message") or payload.get("text") or ""
    sender_phone = str(payload.get("phone") or payload.get("from") or "").strip()

    # Reverse OTP inbound WhatsApp verification: match KLY-XXXXXX code
    verified = await _try_verify_reverse_otp(sender_phone, message_text)
    if verified:
        return verified

    if deal_id:
        req = (
            await db.execute(select(BespokeRequest).where(BespokeRequest.wacrm_deal_id == str(deal_id)))
        ).scalar_one_or_none()
        if req:
            if stage and stage in BespokeStatus.__members__:
                req.status = BespokeStatus[stage]
            if message_text:
                existing_notes = req.notes or ""
                req.notes = f"{existing_notes}\n[WhatsApp] {message_text}".strip()
            await db.commit()
            return {"status": "updated", "request_number": req.request_number}

    return {"status": "received"}


@router.post("/webhooks/delhivery")
async def delhivery_webhook(
    request: Request,
    x_delhivery_secret: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
):
    await enforce_rate_limit("webhook_delhivery", limit=120, window_seconds=60, request=request)
    settings = get_settings()
    if settings.ENVIRONMENT != "development" and not settings.DELHIVERY_WEBHOOK_SECRET:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Delhivery webhook secret is not configured",
        )
    if settings.DELHIVERY_WEBHOOK_SECRET and not secrets.compare_digest(
        x_delhivery_secret or "", settings.DELHIVERY_WEBHOOK_SECRET
    ):
        logger.warning("SECURITY_EVENT invalid_webhook_signature provider=delhivery")
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid Delhivery secret")

    payload = await request.json()
    shipment = payload.get("Shipment") or payload
    waybill = shipment.get("AWB") or shipment.get("Waybill") or payload.get("waybill")
    if not waybill:
        return {"status": "ignored", "reason": "missing_waybill"}

    stmt = (
        select(SubOrder)
        .options(selectinload(SubOrder.items))
        .where(SubOrder.awb_tracking_number == str(waybill))
    )
    so = (await db.execute(stmt)).scalar_one_or_none()
    if not so:
        return {"status": "ignored", "waybill": waybill, "reason": "sub_order_not_found"}

    status_obj = shipment.get("Status") or {}
    status_label = (
        status_obj.get("Status")
        or payload.get("status")
        or "In Transit"
    )
    location = status_obj.get("StatusLocation") or payload.get("location") or ""
    instructions = status_obj.get("Instructions") or payload.get("instructions") or ""
    timestamp = status_obj.get("StatusDateTime") or payload.get("timestamp")
    expected_delivery = shipment.get("ExpectedDeliveryDate") or payload.get("expected_delivery_date")

    prev_status = so.status
    mapped_status = apply_delhivery_status_update(
        so,
        status_label=status_label,
        location=location,
        instructions=instructions,
        timestamp=timestamp,
        expected_delivery_date=expected_delivery,
    )
    if mapped_status and so.status not in {SubOrderStatus.CANCELLED, SubOrderStatus.REFUNDED}:
        so.status = mapped_status
        if mapped_status == SubOrderStatus.DELIVERED and prev_status != SubOrderStatus.DELIVERED:
            weaver_total = sum(it.weaver_cost_snapshot * it.quantity for it in so.items)
            if weaver_total > 0:
                await record_credit_payable(
                    db=db,
                    weaver_id=so.weaver_id,
                    amount=weaver_total,
                    sub_order_id=so.id,
                    notes=f"Auto-credit on Delhivery delivery of {so.sub_order_number}",
                )

    await db.commit()
    return {
        "status": "updated",
        "sub_order_number": so.sub_order_number,
        "waybill": waybill,
        "sub_order_status": so.status.value,
    }
