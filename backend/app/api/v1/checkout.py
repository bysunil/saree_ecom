import re
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from fastapi.responses import FileResponse, HTMLResponse
from sqlalchemy import or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.database import get_db
from app.core.redis_client import get_redis
from app.models import (
    Address,
    Coupon,
    OrderItem,
    ParentOrder,
    PaymentStatus,
    Product,
    ProductStatus,
    SubOrder,
    SubOrderStatus,
    User,
    UserRole,
)
from app.schemas import (
    CancelExecuteRequest,
    CheckoutCreateOrderRequest,
    CheckoutPreviewRequest,
)
from app.services.delhivery_client import DelhiveryService
from app.services.inventory_lock import clear_user_cart_items, publish_inventory_event
from app.services.invoice_service import generate_gst_invoice_pdf
from app.services.order_engine import (
    CheckoutLineInput,
    build_checkout_preview,
    evaluate_cancellation_preview,
)
from app.services.policy_resolver import resolve_effective_policies_batch, resolve_effective_policy
from app.services.razorpay_client import RazorpayService
from app.workers.tasks import (
    create_delhivery_shipments_for_order,
    dispatch_delhivery_shipments,
    dispatch_order_cancellation_notifications,
    notify_order_cancellation,
)

router = APIRouter(tags=["checkout"])
settings = get_settings()


@router.get("/delivery/check")
async def check_delivery_pincode(pincode: str = Query(..., min_length=1, max_length=12)):
    """Public endpoint to check whether an Indian pincode is deliverable."""
    svc = DelhiveryService()
    return await svc.check_serviceability(pincode)


async def _resolve_coupon_for_checkout(
    db: AsyncSession, raw_code: str | None, for_update: bool = False
) -> Coupon | None:
    if raw_code is None:
        return None
    trimmed = raw_code.strip()
    if not trimmed:
        return None
    if re.search(r"[,+;|/]", trimmed) or len(trimmed.split()) > 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only 1 coupon can be applied per order. Coupons cannot be clubbed together.",
        )
    stmt = select(Coupon).where(Coupon.code == trimmed.upper())
    if for_update:
        stmt = stmt.with_for_update()
    coupon = (await db.execute(stmt)).scalar_one_or_none()
    if not coupon:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Invalid coupon code '{trimmed.upper()}'. Please check the code and try again.",
        )
    return coupon


async def _load_checkout_lines(
    db: AsyncSession, items: list, for_update: bool = False
) -> list[CheckoutLineInput]:
    if not items:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cart is empty")

    # Aggregate quantities per product_id so duplicate lines cannot bypass stock limits
    qty_by_product: dict[UUID, int] = {}
    for item in items:
        qty_by_product[item.product_id] = qty_by_product.get(item.product_id, 0) + item.quantity

    product_ids = list(qty_by_product.keys())
    stmt = (
        select(Product)
        .options(selectinload(Product.weaver), selectinload(Product.category))
        .where(Product.id.in_(product_ids))
    )
    if for_update:
        stmt = stmt.with_for_update()
    products_list = list((await db.execute(stmt)).scalars().all())
    products = {p.id: p for p in products_list}
    policies_by_product = await resolve_effective_policies_batch(db, products_list)

    lines: list[CheckoutLineInput] = []
    for product_id, total_qty in qty_by_product.items():
        product = products.get(product_id)
        if not product or product.status != ProductStatus.ACTIVE or product.stock_qty <= 0:
            name = product.title if product else "Selected saree"
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Product not available: '{name}' is sold out or archived.",
            )
        if product.stock_qty < total_qty:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Product not available: only {product.stock_qty} left for '{product.title}'.",
            )
        policy = policies_by_product[product.id]
        gst_rate = Decimal(str(product.category.gst_rate if product.category else "5.00"))
        lines.append(
            CheckoutLineInput(
                product=product,
                quantity=total_qty,
                gst_rate=gst_rate,
                resolved_policy=policy,
            )
        )
    return lines


@router.get("/checkout/coupons")
async def list_available_coupons(
    subtotal: float = Query(default=0.0, ge=0.0),
    has_discounted_items: bool = Query(default=False),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    coupons = (
        await db.execute(
            select(Coupon)
            .where(
                Coupon.is_active.is_(True),
                Coupon.valid_from <= now,
                Coupon.valid_until >= now,
            )
            .order_by(Coupon.min_order_value.asc())
        )
    ).scalars().all()

    sub_dec = Decimal(str(subtotal))
    applicable = []
    not_applicable = []

    for c in coupons:
        if c.usage_limit is not None and c.used_count >= c.usage_limit:
            continue

        min_val = Decimal(str(c.min_order_value or 0))
        disc_val = Decimal(str(c.discount_value))
        if c.discount_type == "PERCENT":
            est = (sub_dec * disc_val) / Decimal("100")
            if c.max_discount_cap is not None:
                est = min(est, Decimal(str(c.max_discount_cap)))
        else:
            est = min(disc_val, sub_dec) if sub_dec > 0 else disc_val

        shortfall = max(Decimal("0.00"), min_val - sub_dec)
        excluded_for_sale = c.exclude_discounted_items and has_discounted_items
        is_ok = sub_dec >= min_val and sub_dec > 0 and not excluded_for_sale

        if sub_dec <= 0:
            reason = "Add items to your bag to apply this coupon"
        elif excluded_for_sale:
            reason = "Applicable only on non-discounted items (items not on sale)"
        elif shortfall > 0:
            reason = f"Add items worth ₹{float(shortfall):,.0f} more to apply (Min order ₹{float(min_val):,.0f})"
        else:
            reason = f"Save ₹{float(est):,.0f} on this order"

        if c.custom_note and is_ok:
            reason = f"{reason} • {c.custom_note}"

        entry = {
            "id": str(c.id),
            "code": c.code,
            "discount_type": c.discount_type,
            "discount_value": float(disc_val),
            "min_order_value": float(min_val),
            "is_threshold_coupon": c.is_threshold_coupon,
            "exclude_discounted_items": c.exclude_discounted_items,
            "custom_note": c.custom_note,
            "estimated_savings": float(est),
            "applicable": is_ok,
            "shortfall": float(shortfall),
            "reason": reason,
        }
        if is_ok:
            applicable.append(entry)
        else:
            not_applicable.append(entry)

    return {"applicable": applicable, "not_applicable": not_applicable}


@router.post("/checkout/preview")
async def checkout_preview(
    payload: CheckoutPreviewRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    state_code = payload.shipping_state_code
    if payload.address_id:
        addr = (
            await db.execute(
                select(Address).where(Address.id == payload.address_id, Address.user_id == user.id)
            )
        ).scalar_one_or_none()
        if not addr:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Address not found")
        state_code = addr.state_code

    if not state_code:
        state_code = settings.SELLER_STATE_CODE

    coupon = await _resolve_coupon_for_checkout(db, payload.coupon_code, for_update=False)

    lines = await _load_checkout_lines(db, payload.items, for_update=False)
    try:
        preview = build_checkout_preview(lines=lines, shipping_state_code=state_code, coupon=coupon)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    return {
        "subtotal": float(preview.subtotal),
        "coupon_code": preview.coupon_code,
        "coupon_discount_amount": float(preview.coupon_discount_amount),
        "is_threshold_coupon": preview.is_threshold_coupon,
        "coupon_min_order_value": float(preview.coupon_min_order_value),
        "tax_total": float(preview.tax_total),
        "grand_total": float(preview.grand_total),
        "cod_eligible": preview.cod_eligible,
        "cod_advance_amount": float(preview.cod_advance_amount),
        "cod_balance_due": float(preview.cod_balance_due),
        "sub_orders": [
            {
                "weaver_id": str(so.weaver_id),
                "weaver_name": so.weaver_name,
                "item_subtotal": float(so.item_subtotal),
                "allocated_discount": float(so.allocated_discount),
                "cgst": float(so.cgst),
                "sgst": float(so.sgst),
                "igst": float(so.igst),
                "net_payable": float(so.net_payable),
                "applied_policy_snapshot": so.applied_policy_snapshot,
                "items": [
                    {
                        "product_id": str(i.product.id),
                        "title": i.product.title,
                        "quantity": i.quantity,
                        "unit_price": float(i.product.base_price),
                    }
                    for i in so.items
                ],
            }
            for so in preview.sub_orders
        ],
    }


@router.post("/checkout/create-order", status_code=status.HTTP_201_CREATED)
async def create_order(
    payload: CheckoutCreateOrderRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    clean_idem_key = idempotency_key.strip()[:100] if idempotency_key and idempotency_key.strip() else None
    if clean_idem_key:
        scoped_key = f"{user.id}:{clean_idem_key}"[:100]
        existing_order = (
            await db.execute(
                select(ParentOrder).where(
                    ParentOrder.user_id == user.id,
                    ParentOrder.idempotency_key == scoped_key,
                )
            )
        ).scalar_one_or_none()
        if existing_order:
            charge_existing = (
                Decimal("0.00")
                if existing_order.payment_mode == "COD" and not existing_order.razorpay_order_id
                else existing_order.grand_total
            )
            return {
                "parent_order_id": str(existing_order.id),
                "order_number": existing_order.order_number,
                "grand_total": float(existing_order.grand_total),
                "amount_due_now": float(charge_existing),
                "razorpay_order_id": existing_order.razorpay_order_id,
                "razorpay_key_id": settings.RAZORPAY_KEY_ID,
                "idempotent_replay": True,
            }
    else:
        scoped_key = None
    addr = (
        await db.execute(
            select(Address).where(Address.id == payload.address_id, Address.user_id == user.id)
        )
    ).scalar_one_or_none()
    if not addr:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shipping address not found")

    coupon = await _resolve_coupon_for_checkout(db, payload.coupon_code, for_update=True)

    lines = await _load_checkout_lines(db, payload.items, for_update=True)
    try:
        preview = build_checkout_preview(
            lines=lines, shipping_state_code=addr.state_code, coupon=coupon
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    if payload.payment_mode == "COD" and not preview.cod_eligible:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cash on Delivery is not eligible for one or more items in your bag",
        )

    order_number = f"KLY-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
    invoice_number = f"INV-{order_number}"

    charge_amount = (
        preview.cod_advance_amount
        if (payload.payment_mode == "COD" and preview.cod_advance_amount > Decimal("0.00"))
        else (Decimal("0.00") if payload.payment_mode == "COD" else preview.grand_total)
    )

    rzp = RazorpayService()
    rzp_order = (
        rzp.create_order(
            amount_inr=charge_amount,
            receipt=order_number,
            notes={"user_id": str(user.id), "order_number": order_number, "payment_mode": payload.payment_mode},
        )
        if charge_amount > Decimal("0.00")
        else {"id": None}
    )

    parent_order = ParentOrder(
        order_number=order_number,
        idempotency_key=scoped_key,
        billing_invoice_number=invoice_number,
        user_id=user.id,
        shipping_address_snapshot={
            "full_name": addr.full_name,
            "phone": addr.phone,
            "line1": addr.line1,
            "line2": addr.line2,
            "city": addr.city,
            "state_code": addr.state_code,
            "pincode": addr.pincode,
        },
        subtotal=preview.subtotal,
        coupon_id=preview.coupon_id,
        coupon_discount_amount=preview.coupon_discount_amount,
        is_threshold_coupon=preview.is_threshold_coupon,
        coupon_min_order_value=preview.coupon_min_order_value,
        tax_total=preview.tax_total,
        grand_total=preview.grand_total,
        payment_mode=payload.payment_mode,
        payment_status=PaymentStatus.PENDING,
        razorpay_order_id=rzp_order["id"],
    )
    db.add(parent_order)
    await db.flush()

    for idx, so_prev in enumerate(preview.sub_orders, start=1):
        sub_order = SubOrder(
            parent_order_id=parent_order.id,
            weaver_id=so_prev.weaver_id,
            sub_order_number=f"{order_number}-S{idx}",
            status=SubOrderStatus.PENDING_PROCUREMENT,
            item_subtotal=so_prev.item_subtotal,
            allocated_discount=so_prev.allocated_discount,
            cgst=so_prev.cgst,
            sgst=so_prev.sgst,
            igst=so_prev.igst,
            net_payable=so_prev.net_payable,
            courier_name=so_prev.applied_policy_snapshot.get("courier_partner"),
            applied_policy_snapshot=so_prev.applied_policy_snapshot,
        )
        db.add(sub_order)
        await db.flush()

        for item in so_prev.items:
            db.add(
                OrderItem(
                    sub_order_id=sub_order.id,
                    product_id=item.product.id,
                    quantity=item.quantity,
                    unit_price=item.product.base_price,
                    weaver_cost_snapshot=item.product.weaver_cost_price,
                )
            )

    if coupon:
        usage_update = await db.execute(
            update(Coupon)
            .where(
                Coupon.id == coupon.id,
                or_(Coupon.usage_limit.is_(None), Coupon.used_count < Coupon.usage_limit),
            )
            .values(used_count=Coupon.used_count + 1)
        )
        if usage_update.rowcount == 0:
            await db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Coupon {coupon.code} usage limit has been reached. Please remove it and try again.",
            )

    await db.commit()

    try:
        redis = await get_redis()
        await clear_user_cart_items(
            redis, str(user.id), [str(line.product.id) for line in lines]
        )
    except Exception:
        pass

    # For zero-advance COD orders, no Razorpay capture webhook will fire; map Delhivery immediately.
    if charge_amount == Decimal("0.00"):
        try:
            create_delhivery_shipments_for_order.delay(str(parent_order.id))
        except Exception:
            loaded = (
                await db.execute(
                    select(ParentOrder)
                    .options(
                        selectinload(ParentOrder.sub_orders)
                        .selectinload(SubOrder.items)
                        .selectinload(OrderItem.product)
                    )
                    .where(ParentOrder.id == parent_order.id)
                )
            ).scalar_one_or_none()
            if loaded:
                await dispatch_delhivery_shipments(db, loaded)

    return {
        "parent_order_id": str(parent_order.id),
        "order_number": parent_order.order_number,
        "grand_total": float(parent_order.grand_total),
        "amount_due_now": float(charge_amount),
        "razorpay_order_id": parent_order.razorpay_order_id,
        "razorpay_key_id": settings.RAZORPAY_KEY_ID,
    }


def _serialize_parent_order(o: ParentOrder) -> dict:
    return {
        "id": str(o.id),
        "order_number": o.order_number,
        "billing_invoice_number": o.billing_invoice_number,
        "subtotal": float(o.subtotal),
        "coupon_discount_amount": float(o.coupon_discount_amount),
        "is_threshold_coupon": o.is_threshold_coupon,
        "coupon_min_order_value": float(o.coupon_min_order_value),
        "tax_total": float(o.tax_total),
        "grand_total": float(o.grand_total),
        "payment_mode": o.payment_mode,
        "payment_status": o.payment_status.value,
        "invoice_pdf_url": o.invoice_pdf_url,
        "shipping_address": o.shipping_address_snapshot,
        "created_at": o.created_at.isoformat(),
        "sub_orders": [
            {
                "id": str(so.id),
                "sub_order_number": so.sub_order_number,
                "weaver_name": so.weaver.name if so.weaver else "",
                "status": so.status.value,
                "item_subtotal": float(so.item_subtotal),
                "allocated_discount": float(so.allocated_discount),
                "cgst": float(so.cgst),
                "sgst": float(so.sgst),
                "igst": float(so.igst),
                "net_payable": float(so.net_payable),
                "courier_name": so.courier_name,
                "awb_tracking_number": so.awb_tracking_number,
                "delhivery_pickup_id": so.delhivery_pickup_id,
                "pickup_scheduled_at": so.pickup_scheduled_at.isoformat() if so.pickup_scheduled_at else None,
                "tracking_details": so.tracking_details,
                "applied_policy_snapshot": so.applied_policy_snapshot,
                "items": [
                    {
                        "id": str(it.id),
                        "product_id": str(it.product_id),
                        "title": it.product.title if it.product else "Handwoven Saree",
                        "slug": it.product.slug if it.product else "",
                        "image_url": (
                            it.product.media[0].url
                            if it.product and it.product.media
                            else None
                        ),
                        "quantity": it.quantity,
                        "unit_price": float(it.unit_price),
                    }
                    for it in so.items
                ],
            }
            for so in o.sub_orders
        ],
    }


def _parent_order_options():
    return (
        selectinload(ParentOrder.sub_orders)
        .selectinload(SubOrder.items)
        .selectinload(OrderItem.product)
        .selectinload(Product.media),
        selectinload(ParentOrder.sub_orders).selectinload(SubOrder.weaver),
    )


@router.get("/orders")
async def list_my_orders(
    limit: int = Query(default=10, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(ParentOrder)
        .options(*_parent_order_options())
        .where(ParentOrder.user_id == user.id)
        .order_by(ParentOrder.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    orders = (await db.execute(stmt)).scalars().all()
    return [_serialize_parent_order(o) for o in orders]


@router.get("/orders/{parent_id}")
async def get_my_order_detail(
    parent_id: UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(ParentOrder)
        .options(*_parent_order_options())
        .where(ParentOrder.id == parent_id, ParentOrder.user_id == user.id)
    )
    order = (await db.execute(stmt)).scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return _serialize_parent_order(order)


@router.get("/orders/{parent_id}/invoice")
async def download_invoice(
    parent_id: UUID,
    download: bool = False,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(ParentOrder)
        .options(selectinload(ParentOrder.sub_orders).selectinload(SubOrder.items))
        .where(ParentOrder.id == parent_id)
    )
    order = (await db.execute(stmt)).scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    if order.user_id != user.id and user.role == UserRole.CUSTOMER:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    invoice_num = Path(order.billing_invoice_number or f"INV-{order.order_number}").name
    out_dir = Path(settings.INVOICE_STORAGE_DIR).resolve()
    pdf_path = (out_dir / f"{invoice_num}.pdf").resolve()
    html_path = (out_dir / f"{invoice_num}.html").resolve()
    if not pdf_path.is_relative_to(out_dir) or not html_path.is_relative_to(out_dir):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid invoice path")

    generate_gst_invoice_pdf(order)

    if pdf_path.exists():
        disposition = "attachment" if download else "inline"
        return FileResponse(
            str(pdf_path),
            media_type="application/pdf",
            headers={"Content-Disposition": f'{disposition}; filename="{invoice_num}.pdf"'},
        )
    if html_path.exists():
        return HTMLResponse(html_path.read_text(encoding="utf-8"))
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice unavailable")


async def _resolve_cancel_delivery_fee(
    db: AsyncSession, parent_order: ParentOrder, sub_id: UUID
) -> tuple[bool, Decimal]:
    target_sub = next((so for so in parent_order.sub_orders if so.id == sub_id), None)
    refund_fee = True
    fee_amt = Decimal("0.00")
    if target_sub:
        snap = target_sub.applied_policy_snapshot or {}
        if "refund_delivery_fee_on_cancel" in snap:
            refund_fee = bool(snap["refund_delivery_fee_on_cancel"])
        if snap.get("delivery_fee_amount") is not None:
            fee_amt = Decimal(str(snap["delivery_fee_amount"]))
        if target_sub.items and target_sub.items[0].product:
            prod = target_sub.items[0].product
            live_pol = await resolve_effective_policy(
                db=db,
                product_id=prod.id,
                category_id=prod.category_id,
                weaver_id=prod.weaver_id,
            )
            refund_fee = bool(live_pol.get("refund_delivery_fee_on_cancel", True))
            fee_amt = Decimal(str(live_pol.get("delivery_fee_amount") or 0))
    return refund_fee, fee_amt


@router.post("/orders/{parent_id}/sub-orders/{sub_id}/cancel-preview")
async def cancel_sub_order_preview(
    parent_id: UUID,
    sub_id: UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(ParentOrder)
        .options(
            selectinload(ParentOrder.sub_orders)
            .selectinload(SubOrder.items)
            .selectinload(OrderItem.product)
            .selectinload(Product.media),
            selectinload(ParentOrder.sub_orders).selectinload(SubOrder.weaver),
        )
        .where(ParentOrder.id == parent_id, ParentOrder.user_id == user.id)
    )
    parent_order = (await db.execute(stmt)).scalar_one_or_none()
    if not parent_order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")

    refund_fee, fee_amt = await _resolve_cancel_delivery_fee(db, parent_order, sub_id)

    try:
        preview = evaluate_cancellation_preview(
            parent_order,
            sub_id,
            refund_delivery_fee=refund_fee,
            delivery_fee_amount=fee_amt,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    target_sub = next(so for so in parent_order.sub_orders if so.id == sub_id)
    tax_total = float(target_sub.cgst + target_sub.sgst + target_sub.igst)
    fee_deducted = float(fee_amt) if (not refund_fee and fee_amt > 0) else 0.0

    return {
        "parent_order_id": str(preview.parent_order_id),
        "target_sub_order_id": str(preview.target_sub_order_id),
        "order_number": parent_order.order_number,
        "sub_order_number": target_sub.sub_order_number,
        "weaver_name": target_sub.weaver.name if target_sub.weaver else "",
        "requires_clawback_choice": preview.requires_clawback_choice,
        "remaining_active_subtotal": float(preview.remaining_active_subtotal),
        "coupon_min_order_value": float(preview.coupon_min_order_value),
        "refund_breakup": {
            "item_subtotal": float(target_sub.item_subtotal),
            "allocated_discount": float(target_sub.allocated_discount),
            "cgst": float(target_sub.cgst),
            "sgst": float(target_sub.sgst),
            "igst": float(target_sub.igst),
            "tax_total": tax_total,
            "gross_paid": float(target_sub.net_payable),
            "delivery_fee": float(fee_amt),
            "refund_delivery_fee": refund_fee,
            "delivery_fee_deducted": fee_deducted,
            "items": [
                {
                    "title": it.product.title if it.product else "Handwoven Saree",
                    "slug": it.product.slug if it.product else "",
                    "image_url": (
                        it.product.media[0].url
                        if it.product and it.product.media
                        else None
                    ),
                    "quantity": it.quantity,
                    "unit_price": float(it.unit_price),
                }
                for it in target_sub.items
            ],
        },
        "options": [
            {
                "option_code": opt.option_code,
                "label": opt.label,
                "description": opt.description,
                "refund_amount": float(opt.refund_amount),
                "clawback_amount": float(opt.clawback_amount),
                "cancelled_sub_order_ids": [str(sid) for sid in opt.cancelled_sub_order_ids],
            }
            for opt in preview.options
        ],
    }


@router.post("/orders/{parent_id}/sub-orders/{sub_id}/cancel")
async def cancel_sub_order_execute(
    parent_id: UUID,
    sub_id: UUID,
    payload: CancelExecuteRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(ParentOrder)
        .options(
            selectinload(ParentOrder.sub_orders)
            .selectinload(SubOrder.items)
            .selectinload(OrderItem.product)
        )
        .where(ParentOrder.id == parent_id, ParentOrder.user_id == user.id)
    )
    parent_order = (await db.execute(stmt)).scalar_one_or_none()
    if not parent_order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")

    refund_fee, fee_amt = await _resolve_cancel_delivery_fee(db, parent_order, sub_id)

    try:
        preview = evaluate_cancellation_preview(
            parent_order,
            sub_id,
            refund_delivery_fee=refund_fee,
            delivery_fee_amount=fee_amt,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    chosen = next((o for o in preview.options if o.option_code == payload.option_code), None)
    if not chosen:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Option {payload.option_code} is not valid for this cancellation",
        )

    cancelled_ids = set(chosen.cancelled_sub_order_ids)
    now = datetime.now(timezone.utc)
    restored_products: dict[str, int] = {}
    for so in parent_order.sub_orders:
        if so.id in cancelled_ids:
            so.status = SubOrderStatus.CANCELLED
            so.cancellation_reason = payload.reason
            so.cancelled_at = now
            for item in so.items:
                if item.product:
                    item.product.stock_qty += item.quantity
                    if item.product.status == ProductStatus.SOLD_ARCHIVE:
                        item.product.status = ProductStatus.ACTIVE
                    restored_products[str(item.product.id)] = item.product.stock_qty

    # If partial clawback revoked the threshold coupon, clear flag on parent_order
    if payload.option_code == "PARTIAL_CLAWBACK":
        parent_order.is_threshold_coupon = False
        parent_order.coupon_discount_amount = Decimal("0.00")

    refund_resp = None
    if parent_order.payment_status == PaymentStatus.PAID and chosen.refund_amount > Decimal("0.00"):
        rzp = RazorpayService()
        refund_resp = rzp.initiate_refund(
            payment_id=parent_order.razorpay_payment_id or "",
            amount_inr=chosen.refund_amount,
            notes={"order_number": parent_order.order_number, "option": payload.option_code},
        )
        all_cancelled = all(
            so.status in {SubOrderStatus.CANCELLED, SubOrderStatus.REFUNDED}
            for so in parent_order.sub_orders
        )
        parent_order.payment_status = (
            PaymentStatus.REFUNDED if all_cancelled else PaymentStatus.PARTIALLY_REFUNDED
        )

    await db.commit()

    if restored_products:
        try:
            redis = await get_redis()
            for product_id, stock_qty in restored_products.items():
                await publish_inventory_event(
                    redis,
                    "RELEASED",
                    product_id,
                    {"reason": "ORDER_CANCELLED", "stock_qty": stock_qty},
                )
        except Exception:
            pass

    refund_ref = refund_resp.get("id") if refund_resp else None
    refund_str = f"{float(chosen.refund_amount):.2f}"
    try:
        notify_order_cancellation.delay(
            str(parent_order.id),
            refund_str,
            refund_ref,
            payload.reason,
        )
    except Exception:
        await dispatch_order_cancellation_notifications(
            user=user,
            order_number=parent_order.order_number,
            refund_amount=refund_str,
            refund_reference=refund_ref,
            reason=payload.reason,
        )

    return {
        "status": "cancelled",
        "option_code": chosen.option_code,
        "refund_amount": float(chosen.refund_amount),
        "clawback_amount": float(chosen.clawback_amount),
        "refund_reference": refund_ref,
    }


@router.get("/orders/{parent_id}/sub-orders/{sub_id}/tracking")
async def get_sub_order_tracking(
    parent_id: UUID,
    sub_id: UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(SubOrder)
        .join(ParentOrder, SubOrder.parent_order_id == ParentOrder.id)
        .options(selectinload(SubOrder.parent_order))
        .where(
            SubOrder.id == sub_id,
            SubOrder.parent_order_id == parent_id,
            ParentOrder.user_id == user.id,
        )
    )
    so = (await db.execute(stmt)).scalar_one_or_none()
    if not so:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sub-order not found")

    if so.awb_tracking_number:
        svc = DelhiveryService()
        if svc.is_live:
            live = await svc.track_shipment(so.awb_tracking_number)
            if live.get("success") and live.get("current_status"):
                from app.services.delhivery_client import apply_delhivery_status_update

                apply_delhivery_status_update(
                    so,
                    status_label=live["current_status"],
                    location=live.get("status_location") or "",
                    expected_delivery_date=live.get("expected_delivery_date"),
                    scans=live.get("scans") or None,
                )
                await db.commit()

    return {
        "sub_order_id": str(so.id),
        "sub_order_number": so.sub_order_number,
        "status": so.status.value,
        "courier_name": so.courier_name,
        "awb_tracking_number": so.awb_tracking_number,
        "delhivery_pickup_id": so.delhivery_pickup_id,
        "pickup_scheduled_at": so.pickup_scheduled_at.isoformat() if so.pickup_scheduled_at else None,
        "tracking_details": so.tracking_details,
    }
