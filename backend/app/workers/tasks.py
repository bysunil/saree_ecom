import asyncio
import logging
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.database import AsyncSessionLocal
from app.models import (
    BespokeRequest,
    OrderItem,
    ParentOrder,
    SubOrder,
    SubOrderStatus,
)
from app.services.delhivery_client import ensure_delhivery_shipment_mapped
from app.services.email_service import (
    send_order_cancellation_email,
    send_order_confirmation_email,
)
from app.services.invoice_service import generate_gst_invoice_pdf
from app.services.wacrm_client import WacrmClient
from app.workers.celery_app import celery_app

logger = logging.getLogger(__name__)


def _run_async(coro):
    return asyncio.run(coro)


@celery_app.task(name="tasks.generate_invoice_and_notify")
def generate_invoice_and_notify(parent_order_id: str) -> None:
    async def _run() -> None:
        async with AsyncSessionLocal() as db:
            stmt = (
                select(ParentOrder)
                .options(
                    selectinload(ParentOrder.user),
                    selectinload(ParentOrder.sub_orders).selectinload(SubOrder.items),
                )
                .where(ParentOrder.id == UUID(parent_order_id))
            )
            order = (await db.execute(stmt)).scalar_one_or_none()
            if not order:
                return
            invoice_url = generate_gst_invoice_pdf(order)
            order.invoice_pdf_url = invoice_url
            await db.commit()

            wacrm = WacrmClient()
            if order.user:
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

    _run_async(_run())


@celery_app.task(name="tasks.sync_bespoke_to_wacrm")
def sync_bespoke_to_wacrm(bespoke_request_id: str) -> None:
    async def _run() -> None:
        async with AsyncSessionLocal() as db:
            stmt = (
                select(BespokeRequest)
                .options(selectinload(BespokeRequest.user))
                .where(BespokeRequest.id == UUID(bespoke_request_id))
            )
            req = (await db.execute(stmt)).scalar_one_or_none()
            if not req or not req.user:
                return

            wacrm = WacrmClient()
            contact_id = await wacrm.upsert_contact(
                full_name=req.user.full_name,
                phone=req.user.phone,
                email=req.user.email,
            )
            if contact_id:
                req.wacrm_contact_id = contact_id
                deal_id = await wacrm.create_deal(
                    contact_id=contact_id,
                    title=f"Bespoke {req.request_number} - {req.occasion}",
                    stage=req.status.value,
                    metadata={"request_number": req.request_number, "fabric": req.preferred_fabric},
                )
                if deal_id:
                    req.wacrm_deal_id = deal_id
            await db.commit()

    _run_async(_run())


async def dispatch_order_cancellation_notifications(
    user,
    order_number: str,
    refund_amount: str,
    refund_reference: str | None = None,
    reason: str | None = None,
) -> None:
    """Send WhatsApp and email notifications for a cancelled order/sub-order."""
    if not user:
        return
    wacrm = WacrmClient()
    await wacrm.send_template(
        phone=user.phone,
        template_name="order_cancelled",
        variables={
            "customer_name": user.full_name,
            "order_number": order_number,
            "refund_amount": refund_amount,
            "refund_reference": refund_reference or "",
        },
    )
    await send_order_cancellation_email(
        to_email=user.email,
        customer_name=user.full_name,
        order_number=order_number,
        refund_amount=refund_amount,
        refund_reference=refund_reference,
        reason=reason,
    )


@celery_app.task(name="tasks.notify_order_cancellation")
def notify_order_cancellation(
    parent_order_id: str,
    refund_amount: str,
    refund_reference: str | None = None,
    reason: str | None = None,
) -> None:
    async def _run() -> None:
        async with AsyncSessionLocal() as db:
            stmt = (
                select(ParentOrder)
                .options(selectinload(ParentOrder.user))
                .where(ParentOrder.id == UUID(parent_order_id))
            )
            order = (await db.execute(stmt)).scalar_one_or_none()
            if not order or not order.user:
                return
            await dispatch_order_cancellation_notifications(
                user=order.user,
                order_number=order.order_number,
                refund_amount=refund_amount,
                refund_reference=refund_reference,
                reason=reason,
            )

    _run_async(_run())


async def dispatch_delhivery_shipments(db, order: ParentOrder) -> None:
    """Create and map Delhivery shipments for all eligible sub-orders of a ParentOrder."""
    changed = False
    for so in order.sub_orders or []:
        if so.status == SubOrderStatus.CANCELLED:
            continue
        if so.courier_name and so.courier_name.upper() != "DELHIVERY":
            continue
        await ensure_delhivery_shipment_mapped(so, order)
        changed = True
    if changed:
        await db.commit()


@celery_app.task(name="tasks.create_delhivery_shipments_for_order")
def create_delhivery_shipments_for_order(parent_order_id: str) -> None:
    async def _run() -> None:
        async with AsyncSessionLocal() as db:
            stmt = (
                select(ParentOrder)
                .options(
                    selectinload(ParentOrder.sub_orders)
                    .selectinload(SubOrder.items)
                    .selectinload(OrderItem.product),
                )
                .where(ParentOrder.id == UUID(parent_order_id))
            )
            order = (await db.execute(stmt)).scalar_one_or_none()
            if not order:
                return
            await dispatch_delhivery_shipments(db, order)

    _run_async(_run())
