import json
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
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
)
from app.services.email_service import send_order_confirmation_email
from app.services.inventory_lock import publish_inventory_event, release_product_lock
from app.services.invoice_service import generate_gst_invoice_pdf
from app.services.razorpay_client import RazorpayService
from app.services.wacrm_client import WacrmClient
from app.services.weaver_ledger_service import record_credit_payable
from app.workers.tasks import generate_invoice_and_notify

router = APIRouter(tags=["webhooks"])


@router.post("/webhooks/razorpay")
async def razorpay_webhook(
    request: Request,
    x_razorpay_signature: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
):
    raw_body = await request.body()
    rzp = RazorpayService()
    if not rzp.verify_webhook_signature(raw_body, x_razorpay_signature):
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


@router.post("/webhooks/wacrm-inbound")
async def wacrm_inbound_webhook(
    request: Request,
    x_wacrm_signature: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
):
    raw_body = await request.body()
    wacrm = WacrmClient()
    if not wacrm.verify_inbound_signature(raw_body, x_wacrm_signature):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid wacrm signature")

    payload = json.loads(raw_body.decode("utf-8"))
    deal_id = payload.get("deal_id")
    stage = payload.get("stage")
    message_text = payload.get("message")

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
