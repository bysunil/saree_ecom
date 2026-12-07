import asyncio
import logging
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.database import AsyncSessionLocal
from app.models import BespokeRequest, ParentOrder, SubOrder
from app.services.email_service import send_order_confirmation_email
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
