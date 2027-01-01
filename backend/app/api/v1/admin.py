from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import require_roles
from app.core.audit import log_admin_action
from app.core.database import get_db
from app.models import (
    AdminAuditLog,
    BespokeRequest,
    BespokeStatus,
    Category,
    Coupon,
    DataPrivacyRequest,
    OrderItem,
    ParentOrder,
    PaymentStatus,
    PolicyRule,
    PolicyScope,
    Product,
    ProductMedia,
    ProductStatus,
    SubOrder,
    SubOrderStatus,
    User,
    UserRole,
    Weaver,
)
from app.schemas import (
    CouponCreate,
    PolicyUpsertRequest,
    ProductCreate,
    SubOrderAdminUpdate,
    WeaverCreate,
    WeaverSettleRequest,
)
from app.services.delhivery_client import (
    DelhiveryService,
    apply_delhivery_status_update,
    ensure_delhivery_shipment_mapped,
    schedule_delhivery_pickup_for_sub_order,
)
from app.services.weaver_ledger_service import (
    get_weaver_ledger_summary,
    record_credit_payable,
    record_debit_payout,
)

router = APIRouter(tags=["admin"])
OPS_ROLES = (UserRole.OPS_ADMIN, UserRole.SUPER_ADMIN)


# --- Policies ---
@router.get("/admin/policies")
async def list_policies(
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    rules = (await db.execute(select(PolicyRule))).scalars().all()
    return [
        {
            "id": str(r.id),
            "scope_type": r.scope_type.value,
            "scope_id": str(r.scope_id) if r.scope_id else None,
            "allow_cod": r.allow_cod,
            "cod_max_amount": float(r.cod_max_amount) if r.cod_max_amount is not None else None,
            "cod_advance_percent": float(r.cod_advance_percent) if r.cod_advance_percent is not None else None,
            "courier_partner": r.courier_partner.value if r.courier_partner else None,
            "return_type": r.return_type.value if r.return_type else None,
            "return_window_days": r.return_window_days,
            "unboxing_video_mandatory": r.unboxing_video_mandatory,
            "refund_delivery_fee_on_cancel": r.refund_delivery_fee_on_cancel,
            "delivery_fee_amount": float(r.delivery_fee_amount) if r.delivery_fee_amount is not None else None,
        }
        for r in rules
    ]


@router.put("/admin/policies")
async def upsert_policy(
    payload: PolicyUpsertRequest,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    if payload.scope_type == PolicyScope.GLOBAL:
        stmt = select(PolicyRule).where(PolicyRule.scope_type == PolicyScope.GLOBAL)
        scope_id = None
    else:
        if not payload.scope_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="scope_id is required for non-GLOBAL policy scopes",
            )
        scope_id = payload.scope_id
        stmt = select(PolicyRule).where(
            PolicyRule.scope_type == payload.scope_type, PolicyRule.scope_id == scope_id
        )

    rule = (await db.execute(stmt)).scalar_one_or_none()
    if rule is None:
        rule = PolicyRule(scope_type=payload.scope_type, scope_id=scope_id)
        db.add(rule)

    rule.allow_cod = payload.allow_cod
    rule.cod_max_amount = payload.cod_max_amount
    rule.cod_advance_percent = payload.cod_advance_percent
    rule.courier_partner = payload.courier_partner
    rule.return_type = payload.return_type
    rule.return_window_days = payload.return_window_days
    rule.unboxing_video_mandatory = payload.unboxing_video_mandatory
    rule.refund_delivery_fee_on_cancel = payload.refund_delivery_fee_on_cancel
    rule.delivery_fee_amount = payload.delivery_fee_amount

    await log_admin_action(
        db,
        admin_id=admin.id,
        action="POLICY_UPSERT",
        target_type="PolicyRule",
        target_id=str(rule.id),
        details={"scope_type": rule.scope_type.value, "scope_id": str(rule.scope_id) if rule.scope_id else None},
    )
    await db.commit()
    await db.refresh(rule)
    return {"id": str(rule.id), "scope_type": rule.scope_type.value, "status": "saved"}


# --- Weavers & Ledger ---
@router.get("/admin/weavers")
async def list_weavers(
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    weavers = (await db.execute(select(Weaver).order_by(Weaver.created_at.desc()))).scalars().all()
    return [
        {
            "id": str(w.id),
            "code": w.code,
            "name": w.name,
            "cluster_region": w.cluster_region,
            "contact_phone": w.contact_phone,
            "is_active": w.is_active,
        }
        for w in weavers
    ]


@router.post("/admin/weavers", status_code=status.HTTP_201_CREATED)
async def create_weaver(
    payload: WeaverCreate,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    weaver = Weaver(**payload.model_dump())
    db.add(weaver)
    await db.commit()
    await db.refresh(weaver)
    return {"id": str(weaver.id), "code": weaver.code, "name": weaver.name}


@router.get("/admin/weavers/{weaver_id}/ledger")
async def get_weaver_ledger(
    weaver_id: UUID,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    weaver = (await db.execute(select(Weaver).where(Weaver.id == weaver_id))).scalar_one_or_none()
    if not weaver:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Weaver not found")

    summary = await get_weaver_ledger_summary(db, weaver_id)
    return {
        "weaver": {"id": str(weaver.id), "code": weaver.code, "name": weaver.name},
        "total_payable": summary["total_payable"],
        "settled_payouts": summary["settled_payouts"],
        "pending_balance": summary["pending_balance"],
        "entries": [
            {
                "id": str(e.id),
                "entry_type": e.entry_type.value,
                "amount": float(e.amount),
                "status": e.status,
                "utr_reference": e.utr_reference,
                "notes": e.notes,
                "created_at": e.created_at.isoformat(),
            }
            for e in summary["entries"]
        ],
    }


@router.post("/admin/weavers/{weaver_id}/settle")
async def settle_weaver_payout(
    weaver_id: UUID,
    payload: WeaverSettleRequest,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    weaver = (await db.execute(select(Weaver).where(Weaver.id == weaver_id))).scalar_one_or_none()
    if not weaver:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Weaver not found")

    entry = await record_debit_payout(
        db=db,
        weaver_id=weaver_id,
        amount=payload.amount,
        utr_reference=payload.utr_reference,
        admin_id=admin.id,
        notes=payload.notes,
    )
    await log_admin_action(
        db,
        admin_id=admin.id,
        action="WEAVER_SETTLE_PAYOUT",
        target_type="Weaver",
        target_id=str(weaver_id),
        details={"amount": str(payload.amount), "utr_reference": payload.utr_reference},
    )
    await db.commit()
    return {"id": str(entry.id), "status": "SETTLED", "utr_reference": entry.utr_reference}


# --- Catalog & Coupons ---
@router.get("/admin/catalog/categories")
async def admin_list_categories(
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    cats = (await db.execute(select(Category))).scalars().all()
    return [{"id": str(c.id), "name": c.name, "slug": c.slug, "hsn_code": c.hsn_code, "gst_rate": float(c.gst_rate)} for c in cats]


@router.post("/admin/catalog/products", status_code=status.HTTP_201_CREATED)
async def admin_create_product(
    payload: ProductCreate,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    data = payload.model_dump(exclude={"media_urls"})
    product = Product(**data)
    db.add(product)
    await db.flush()

    for idx, m in enumerate(payload.media_urls):
        db.add(
            ProductMedia(
                product_id=product.id,
                url=m["url"],
                media_type=m.get("media_type", "IMAGE"),
                display_order=m.get("display_order", idx),
            )
        )
    await log_admin_action(
        db,
        admin_id=admin.id,
        action="PRODUCT_CREATE",
        target_type="Product",
        target_id=str(product.id),
        details={"sku": product.sku, "slug": product.slug},
    )
    await db.commit()
    return {"id": str(product.id), "slug": product.slug, "status": product.status.value}


@router.get("/admin/catalog/products/{product_id}")
async def admin_get_product(
    product_id: UUID,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Product)
        .options(selectinload(Product.media))
        .where(Product.id == product_id)
    )
    p = (await db.execute(stmt)).scalar_one_or_none()
    if not p:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    return {
        "id": str(p.id),
        "sku": p.sku,
        "weaver_id": str(p.weaver_id),
        "category_id": str(p.category_id),
        "title": p.title,
        "slug": p.slug,
        "weave_type": p.weave_type,
        "fabric": p.fabric,
        "zari_grade": p.zari_grade,
        "loom_hours": p.loom_hours,
        "weaver_story": p.weaver_story,
        "description": p.description,
        "color_primary": p.color_primary,
        "border_type": p.border_type,
        "pallu_details": p.pallu_details,
        "length_meters": float(p.length_meters) if p.length_meters is not None else 6.2,
        "width_inches": float(p.width_inches) if p.width_inches is not None else 46.0,
        "blouse_included": p.blouse_included,
        "blouse_details": p.blouse_details,
        "care_instructions": p.care_instructions,
        "silk_mark_certified": p.silk_mark_certified,
        "base_price": float(p.base_price),
        "weaver_cost_price": float(p.weaver_cost_price),
        "stock_qty": p.stock_qty,
        "status": p.status.value,
        "media": [
            {
                "id": str(m.id),
                "url": m.url,
                "media_type": m.media_type,
                "display_order": m.display_order,
            }
            for m in sorted(p.media, key=lambda x: x.display_order)
        ],
    }


@router.patch("/admin/catalog/products/{product_id}")
async def admin_update_product(
    product_id: UUID,
    payload: ProductCreate,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Product)
        .options(selectinload(Product.media))
        .where(Product.id == product_id)
    )
    product = (await db.execute(stmt)).scalar_one_or_none()
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")

    data = payload.model_dump(exclude={"media_urls"})
    for field, value in data.items():
        setattr(product, field, value)

    product.media.clear()
    await db.flush()
    for idx, m in enumerate(payload.media_urls):
        product.media.append(
            ProductMedia(
                product_id=product.id,
                url=m["url"],
                media_type=m.get("media_type", "IMAGE"),
                display_order=m.get("display_order", idx),
            )
        )

    await log_admin_action(
        db,
        admin_id=admin.id,
        action="PRODUCT_CREATE",
        target_type="Product",
        target_id=str(product.id),
        details={"sku": product.sku, "slug": product.slug},
    )
    await db.commit()
    return {"id": str(product.id), "slug": product.slug, "status": product.status.value}


@router.patch("/admin/catalog/products/{product_id}/status")
async def admin_update_product_status(
    product_id: UUID,
    new_status: ProductStatus,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    product = (await db.execute(select(Product).where(Product.id == product_id))).scalar_one_or_none()
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    product.status = new_status
    await db.commit()
    return {"id": str(product.id), "status": product.status.value}


@router.delete("/admin/catalog/products/{product_id}")
async def admin_delete_product(
    product_id: UUID,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    product = (await db.execute(select(Product).where(Product.id == product_id))).scalar_one_or_none()
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")

    in_orders = (
        await db.execute(select(OrderItem.id).where(OrderItem.product_id == product_id).limit(1))
    ).scalar_one_or_none()
    if in_orders:
        product.status = ProductStatus.DRAFT
        await db.commit()
        return {
            "status": "archived_draft",
            "detail": "Product is linked to existing orders and was hidden (moved to DRAFT).",
        }

    await log_admin_action(
        db,
        admin_id=admin.id,
        action="PRODUCT_DELETE",
        target_type="Product",
        target_id=str(product_id),
    )
    await db.delete(product)
    await db.commit()
    return {"status": "deleted"}


@router.get("/admin/catalog/coupons")
async def admin_list_coupons(
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    coupons = (await db.execute(select(Coupon))).scalars().all()
    return [
        {
            "id": str(c.id),
            "code": c.code,
            "discount_type": c.discount_type,
            "discount_value": float(c.discount_value),
            "max_discount_cap": float(c.max_discount_cap) if c.max_discount_cap is not None else None,
            "is_threshold_coupon": c.is_threshold_coupon,
            "min_order_value": float(c.min_order_value),
            "usage_limit": c.usage_limit,
            "used_count": c.used_count,
            "exclude_discounted_items": c.exclude_discounted_items,
            "custom_note": c.custom_note,
            "valid_from": c.valid_from.isoformat(),
            "valid_until": c.valid_until.isoformat(),
            "is_active": c.is_active,
        }
        for c in coupons
    ]


@router.post("/admin/catalog/coupons", status_code=status.HTTP_201_CREATED)
async def admin_create_coupon(
    payload: CouponCreate,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    clean_code = payload.code.strip().upper()
    exists = (
        await db.execute(select(Coupon.id).where(Coupon.code == clean_code))
    ).scalar_one_or_none()
    if exists:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Coupon code '{clean_code}' already exists.",
        )
    coupon = Coupon(**payload.model_dump())
    coupon.code = clean_code
    db.add(coupon)
    await db.commit()
    return {"id": str(coupon.id), "code": coupon.code}


@router.patch("/admin/catalog/coupons/{coupon_id}")
async def admin_update_coupon(
    coupon_id: UUID,
    payload: CouponCreate,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    coupon = (await db.execute(select(Coupon).where(Coupon.id == coupon_id))).scalar_one_or_none()
    if not coupon:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Coupon not found")
    clean_code = payload.code.strip().upper()
    duplicate = (
        await db.execute(
            select(Coupon.id).where(Coupon.code == clean_code, Coupon.id != coupon_id)
        )
    ).scalar_one_or_none()
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Coupon code '{clean_code}' is already used by another coupon.",
        )
    for field, val in payload.model_dump().items():
        setattr(coupon, field, val)
    coupon.code = clean_code
    await db.commit()
    return {"id": str(coupon.id), "code": coupon.code}


@router.patch("/admin/catalog/coupons/{coupon_id}/toggle")
async def admin_toggle_coupon(
    coupon_id: UUID,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    coupon = (await db.execute(select(Coupon).where(Coupon.id == coupon_id))).scalar_one_or_none()
    if not coupon:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Coupon not found")
    coupon.is_active = not coupon.is_active
    await db.commit()
    return {"id": str(coupon.id), "is_active": coupon.is_active}


@router.delete("/admin/catalog/coupons/{coupon_id}")
async def admin_delete_coupon(
    coupon_id: UUID,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    coupon = (await db.execute(select(Coupon).where(Coupon.id == coupon_id))).scalar_one_or_none()
    if not coupon:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Coupon not found")

    in_use = (
        await db.execute(select(ParentOrder.id).where(ParentOrder.coupon_id == coupon_id).limit(1))
    ).scalar_one_or_none()
    if in_use:
        coupon.is_active = False
        await db.commit()
        return {"status": "deactivated", "detail": "Coupon is linked to existing orders and was deactivated."}

    await db.delete(coupon)
    await db.commit()
    return {"status": "deleted"}


# --- Orders Management ---
def _serialize_admin_order(o: ParentOrder) -> dict:
    return {
        "id": str(o.id),
        "order_number": o.order_number,
        "billing_invoice_number": o.billing_invoice_number,
        "customer_name": o.user.full_name if o.user else "",
        "customer_email": o.user.email if o.user else "",
        "customer_phone": o.user.phone if o.user else "",
        "subtotal": float(o.subtotal),
        "coupon_discount_amount": float(o.coupon_discount_amount),
        "tax_total": float(o.tax_total),
        "grand_total": float(o.grand_total),
        "payment_mode": o.payment_mode,
        "payment_status": o.payment_status.value,
        "razorpay_order_id": o.razorpay_order_id,
        "razorpay_payment_id": o.razorpay_payment_id,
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
                "cancellation_reason": so.cancellation_reason,
                "cancelled_at": so.cancelled_at.isoformat() if so.cancelled_at else None,
                "updated_at": so.updated_at.isoformat() if so.updated_at else None,
                "items": [
                    {
                        "id": str(it.id),
                        "product_title": it.product.title if it.product else "",
                        "sku": it.product.sku if it.product else "",
                        "weave_type": it.product.weave_type if it.product else "",
                        "quantity": it.quantity,
                        "unit_price": float(it.unit_price),
                        "weaver_cost": float(it.weaver_cost_snapshot),
                    }
                    for it in so.items
                ],
            }
            for so in o.sub_orders
        ],
    }


@router.get("/admin/orders")
async def admin_list_orders(
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(ParentOrder)
        .options(
            selectinload(ParentOrder.user),
            selectinload(ParentOrder.sub_orders).selectinload(SubOrder.weaver),
            selectinload(ParentOrder.sub_orders).selectinload(SubOrder.items).selectinload(OrderItem.product),
        )
        .order_by(ParentOrder.created_at.desc())
    )
    orders = (await db.execute(stmt)).scalars().all()
    return [_serialize_admin_order(o) for o in orders]


@router.get("/admin/orders/{order_id}")
async def admin_get_order(
    order_id: UUID,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(ParentOrder)
        .where(ParentOrder.id == order_id)
        .options(
            selectinload(ParentOrder.user),
            selectinload(ParentOrder.sub_orders).selectinload(SubOrder.weaver),
            selectinload(ParentOrder.sub_orders).selectinload(SubOrder.items).selectinload(OrderItem.product),
        )
    )
    order = (await db.execute(stmt)).scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return _serialize_admin_order(order)


@router.patch("/admin/orders/sub-orders/{sub_order_id}")
async def admin_update_sub_order(
    sub_order_id: UUID,
    payload: SubOrderAdminUpdate,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(SubOrder)
        .options(
            selectinload(SubOrder.parent_order),
            selectinload(SubOrder.items).selectinload(OrderItem.product),
        )
        .where(SubOrder.id == sub_order_id)
    )
    so = (await db.execute(stmt)).scalar_one_or_none()
    if not so:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sub-order not found")

    prev_status = so.status
    if payload.status is not None:
        so.status = payload.status
    if payload.courier_name is not None:
        so.courier_name = payload.courier_name
    if payload.awb_tracking_number is not None:
        so.awb_tracking_number = payload.awb_tracking_number

    if payload.status == SubOrderStatus.READY_FOR_PICKUP and (
        prev_status != SubOrderStatus.READY_FOR_PICKUP or not so.delhivery_pickup_id
    ):
        await schedule_delhivery_pickup_for_sub_order(so, so.parent_order)
    elif payload.status == SubOrderStatus.SHIPPED and prev_status != SubOrderStatus.SHIPPED:
        await ensure_delhivery_shipment_mapped(so, so.parent_order)
        apply_delhivery_status_update(
            so,
            status_label="In Transit",
            instructions="Shipment handed over to Delhivery courier",
        )
    elif payload.status == SubOrderStatus.DELIVERED and prev_status != SubOrderStatus.DELIVERED:
        if so.awb_tracking_number:
            apply_delhivery_status_update(
                so,
                status_label="Delivered",
                instructions="Delivered to customer",
            )

    # Auto-credit weaver_ledger upon first transition to DELIVERED
    if payload.status == SubOrderStatus.DELIVERED and prev_status != SubOrderStatus.DELIVERED:
        weaver_total = sum(it.weaver_cost_snapshot * it.quantity for it in so.items)
        if weaver_total > 0:
            await record_credit_payable(
                db=db,
                weaver_id=so.weaver_id,
                amount=weaver_total,
                sub_order_id=so.id,
                notes=f"Auto-credit on delivery of {so.sub_order_number}",
            )

    await db.commit()
    return {
        "id": str(so.id),
        "status": so.status.value,
        "courier_name": so.courier_name,
        "awb_tracking_number": so.awb_tracking_number,
        "delhivery_pickup_id": so.delhivery_pickup_id,
        "pickup_scheduled_at": so.pickup_scheduled_at.isoformat() if so.pickup_scheduled_at else None,
        "tracking_details": so.tracking_details,
    }


@router.get("/admin/dashboard/insights")
async def admin_dashboard_insights(
    date_from: Optional[str] = Query(default=None),
    date_to: Optional[str] = Query(default=None),
    payment_mode: Optional[str] = Query(default=None),
    payment_status: Optional[str] = Query(default=None),
    sub_status: Optional[str] = Query(default=None),
    weaver_id: Optional[UUID] = Query(default=None),
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(ParentOrder)
        .options(
            selectinload(ParentOrder.sub_orders).selectinload(SubOrder.weaver),
            selectinload(ParentOrder.sub_orders)
            .selectinload(SubOrder.items)
            .selectinload(OrderItem.product),
        )
        .order_by(ParentOrder.created_at.asc())
    )

    if date_from:
        try:
            dt_from = datetime.fromisoformat(date_from).replace(
                hour=0, minute=0, second=0, microsecond=0, tzinfo=timezone.utc
            )
            stmt = stmt.where(ParentOrder.created_at >= dt_from)
        except ValueError:
            pass
    if date_to:
        try:
            dt_to = datetime.fromisoformat(date_to).replace(
                hour=23, minute=59, second=59, microsecond=999999, tzinfo=timezone.utc
            )
            stmt = stmt.where(ParentOrder.created_at <= dt_to)
        except ValueError:
            pass
    if payment_mode and payment_mode != "ALL":
        stmt = stmt.where(ParentOrder.payment_mode == payment_mode)
    if payment_status and payment_status != "ALL":
        try:
            stmt = stmt.where(ParentOrder.payment_status == PaymentStatus(payment_status))
        except ValueError:
            pass

    orders = (await db.execute(stmt)).scalars().all()

    matched_orders: list[ParentOrder] = []
    matched_subs: list[tuple[ParentOrder, SubOrder]] = []
    for o in orders:
        order_subs = []
        for so in o.sub_orders:
            if sub_status and sub_status != "ALL" and so.status.value != sub_status:
                continue
            if weaver_id and so.weaver_id != weaver_id:
                continue
            order_subs.append(so)
        if order_subs:
            matched_orders.append(o)
            for so in order_subs:
                matched_subs.append((o, so))

    gross_revenue = Decimal("0.00")
    net_revenue = Decimal("0.00")
    tax_total = Decimal("0.00")
    discount_total = Decimal("0.00")
    units_sold = 0
    cancelled_subs = 0

    status_breakdown: dict[str, dict] = {
        s.value: {"status": s.value, "count": 0, "amount": 0.0} for s in SubOrderStatus
    }
    payment_mode_breakdown: dict[str, dict] = {}
    payment_status_breakdown: dict[str, dict] = {}
    daily_trend_map: dict[str, dict] = {}
    weaver_perf: dict[str, dict] = {}
    product_perf: dict[str, dict] = {}

    seen_orders_for_summary: set[UUID] = set()
    for o, so in matched_subs:
        sub_amt = Decimal(str(so.net_payable))
        sub_tax = Decimal(str(so.cgst + so.sgst + so.igst))
        sub_disc = Decimal(str(so.allocated_discount))
        gross_revenue += sub_amt
        discount_total += sub_disc
        is_cancelled = so.status in {SubOrderStatus.CANCELLED, SubOrderStatus.REFUNDED}
        if is_cancelled:
            cancelled_subs += 1
        else:
            net_revenue += sub_amt
            tax_total += sub_tax

        st_entry = status_breakdown[so.status.value]
        st_entry["count"] += 1
        st_entry["amount"] += float(sub_amt)

        day_key = o.created_at.strftime("%Y-%m-%d")
        if day_key not in daily_trend_map:
            daily_trend_map[day_key] = {
                "date": day_key,
                "gross_revenue": 0.0,
                "net_revenue": 0.0,
                "orders": 0,
                "sub_orders": 0,
            }
        daily_trend_map[day_key]["gross_revenue"] += float(sub_amt)
        if not is_cancelled:
            daily_trend_map[day_key]["net_revenue"] += float(sub_amt)
        daily_trend_map[day_key]["sub_orders"] += 1

        w_key = str(so.weaver_id)
        if w_key not in weaver_perf:
            weaver_perf[w_key] = {
                "weaver_id": w_key,
                "weaver_name": so.weaver.name if so.weaver else "Unknown Guild",
                "sub_orders": 0,
                "delivered": 0,
                "cancelled": 0,
                "units": 0,
                "net_sales": 0.0,
            }
        wp = weaver_perf[w_key]
        wp["sub_orders"] += 1
        if so.status == SubOrderStatus.DELIVERED:
            wp["delivered"] += 1
        if is_cancelled:
            wp["cancelled"] += 1
        else:
            wp["net_sales"] += float(sub_amt)

        for it in so.items:
            qty = int(it.quantity or 0)
            units_sold += qty
            wp["units"] += qty
            p_key = str(it.product_id)
            if p_key not in product_perf:
                product_perf[p_key] = {
                    "product_id": p_key,
                    "title": it.product.title if it.product else "Handwoven Saree",
                    "weave_type": it.product.weave_type if it.product else "",
                    "units": 0,
                    "revenue": 0.0,
                }
            if not is_cancelled:
                product_perf[p_key]["units"] += qty
                product_perf[p_key]["revenue"] += float(Decimal(str(it.unit_price)) * qty)

        if o.id not in seen_orders_for_summary:
            seen_orders_for_summary.add(o.id)
            daily_trend_map[day_key]["orders"] += 1

            pm_key = o.payment_mode or "PREPAID"
            pm_entry = payment_mode_breakdown.setdefault(
                pm_key, {"mode": pm_key, "orders": 0, "amount": 0.0}
            )
            pm_entry["orders"] += 1
            pm_entry["amount"] += float(o.grand_total)

            ps_key = o.payment_status.value
            ps_entry = payment_status_breakdown.setdefault(
                ps_key, {"status": ps_key, "orders": 0, "amount": 0.0}
            )
            ps_entry["orders"] += 1
            ps_entry["amount"] += float(o.grand_total)

    total_orders = len(matched_orders)
    total_sub_orders = len(matched_subs)
    aov = float(net_revenue / total_orders) if total_orders > 0 else 0.0
    cancellation_rate = (
        round((cancelled_subs / total_sub_orders) * 100, 1) if total_sub_orders > 0 else 0.0
    )

    all_weavers = (
        await db.execute(select(Weaver).order_by(Weaver.name.asc()))
    ).scalars().all()
    all_products = (await db.execute(select(Product))).scalars().all()
    active_products = sum(
        1 for p in all_products if p.status == ProductStatus.ACTIVE and p.stock_qty > 0
    )
    sold_out_products = sum(
        1 for p in all_products if p.status == ProductStatus.SOLD_ARCHIVE or p.stock_qty <= 0
    )
    bespoke_rows = (await db.execute(select(BespokeRequest))).scalars().all()
    active_bespoke = sum(
        1
        for b in bespoke_rows
        if b.status not in {BespokeStatus.DELIVERED, BespokeStatus.CANCELLED}
    )

    return {
        "kpis": {
            "total_orders": total_orders,
            "total_sub_orders": total_sub_orders,
            "units_sold": units_sold,
            "gross_revenue": float(gross_revenue),
            "net_revenue": float(net_revenue),
            "aov": round(aov, 2),
            "tax_total": float(tax_total),
            "discount_total": float(discount_total),
            "cancelled_sub_orders": cancelled_subs,
            "cancellation_rate": cancellation_rate,
            "active_products": active_products,
            "sold_out_products": sold_out_products,
            "total_bespoke": len(bespoke_rows),
            "active_bespoke": active_bespoke,
        },
        "status_breakdown": [v for v in status_breakdown.values() if v["count"] > 0],
        "payment_mode_breakdown": list(payment_mode_breakdown.values()),
        "payment_status_breakdown": list(payment_status_breakdown.values()),
        "daily_trend": [daily_trend_map[k] for k in sorted(daily_trend_map.keys())],
        "top_weavers": sorted(
            weaver_perf.values(), key=lambda x: x["net_sales"], reverse=True
        )[:8],
        "top_products": sorted(
            product_perf.values(), key=lambda x: x["revenue"], reverse=True
        )[:8],
        "weavers": [{"id": str(w.id), "name": w.name} for w in all_weavers],
    }


@router.post("/admin/orders/sub-orders/{sub_order_id}/sync-tracking")
async def admin_sync_delhivery_tracking(
    sub_order_id: UUID,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(SubOrder)
        .options(
            selectinload(SubOrder.parent_order),
            selectinload(SubOrder.items).selectinload(OrderItem.product),
        )
        .where(SubOrder.id == sub_order_id)
    )
    so = (await db.execute(stmt)).scalar_one_or_none()
    if not so:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sub-order not found")

    await ensure_delhivery_shipment_mapped(so, so.parent_order)
    svc = DelhiveryService()
    if so.awb_tracking_number and svc.is_live:
        live = await svc.track_shipment(so.awb_tracking_number)
        if live.get("success") and live.get("current_status"):
            mapped = apply_delhivery_status_update(
                so,
                status_label=live["current_status"],
                location=live.get("status_location") or "",
                expected_delivery_date=live.get("expected_delivery_date"),
                scans=live.get("scans") or None,
            )
            if mapped and so.status not in {SubOrderStatus.CANCELLED, SubOrderStatus.REFUNDED}:
                so.status = mapped

    await db.commit()
    return {
        "id": str(so.id),
        "status": so.status.value,
        "courier_name": so.courier_name,
        "awb_tracking_number": so.awb_tracking_number,
        "delhivery_pickup_id": so.delhivery_pickup_id,
        "pickup_scheduled_at": so.pickup_scheduled_at.isoformat() if so.pickup_scheduled_at else None,
        "tracking_details": so.tracking_details,
    }


@router.get("/admin/dashboard/insights")
async def admin_dashboard_insights(
    date_from: Optional[str] = Query(default=None),
    date_to: Optional[str] = Query(default=None),
    payment_mode: Optional[str] = Query(default=None),
    payment_status: Optional[str] = Query(default=None),
    sub_status: Optional[str] = Query(default=None),
    weaver_id: Optional[UUID] = Query(default=None),
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(ParentOrder)
        .options(
            selectinload(ParentOrder.sub_orders).selectinload(SubOrder.weaver),
            selectinload(ParentOrder.sub_orders)
            .selectinload(SubOrder.items)
            .selectinload(OrderItem.product),
        )
        .order_by(ParentOrder.created_at.asc())
    )

    if date_from:
        try:
            dt_from = datetime.fromisoformat(date_from).replace(
                hour=0, minute=0, second=0, microsecond=0, tzinfo=timezone.utc
            )
            stmt = stmt.where(ParentOrder.created_at >= dt_from)
        except ValueError:
            pass
    if date_to:
        try:
            dt_to = datetime.fromisoformat(date_to).replace(
                hour=23, minute=59, second=59, microsecond=999999, tzinfo=timezone.utc
            )
            stmt = stmt.where(ParentOrder.created_at <= dt_to)
        except ValueError:
            pass
    if payment_mode and payment_mode != "ALL":
        stmt = stmt.where(ParentOrder.payment_mode == payment_mode)
    if payment_status and payment_status != "ALL":
        try:
            stmt = stmt.where(ParentOrder.payment_status == PaymentStatus(payment_status))
        except ValueError:
            pass

    orders = (await db.execute(stmt)).scalars().all()

    matched_orders: list[ParentOrder] = []
    matched_subs: list[tuple[ParentOrder, SubOrder]] = []
    for o in orders:
        order_subs = []
        for so in o.sub_orders:
            if sub_status and sub_status != "ALL" and so.status.value != sub_status:
                continue
            if weaver_id and so.weaver_id != weaver_id:
                continue
            order_subs.append(so)
        if order_subs:
            matched_orders.append(o)
            for so in order_subs:
                matched_subs.append((o, so))

    gross_revenue = Decimal("0.00")
    net_revenue = Decimal("0.00")
    tax_total = Decimal("0.00")
    discount_total = Decimal("0.00")
    units_sold = 0
    cancelled_subs = 0

    status_breakdown: dict[str, dict] = {
        s.value: {"status": s.value, "count": 0, "amount": 0.0} for s in SubOrderStatus
    }
    payment_mode_breakdown: dict[str, dict] = {}
    payment_status_breakdown: dict[str, dict] = {}
    daily_trend_map: dict[str, dict] = {}
    weaver_perf: dict[str, dict] = {}
    product_perf: dict[str, dict] = {}

    seen_orders_for_summary: set[UUID] = set()
    for o, so in matched_subs:
        sub_amt = Decimal(str(so.net_payable))
        sub_tax = Decimal(str(so.cgst + so.sgst + so.igst))
        sub_disc = Decimal(str(so.allocated_discount))
        gross_revenue += sub_amt
        discount_total += sub_disc
        is_cancelled = so.status in {SubOrderStatus.CANCELLED, SubOrderStatus.REFUNDED}
        if is_cancelled:
            cancelled_subs += 1
        else:
            net_revenue += sub_amt
            tax_total += sub_tax

        st_entry = status_breakdown[so.status.value]
        st_entry["count"] += 1
        st_entry["amount"] += float(sub_amt)

        day_key = o.created_at.strftime("%Y-%m-%d")
        if day_key not in daily_trend_map:
            daily_trend_map[day_key] = {
                "date": day_key,
                "gross_revenue": 0.0,
                "net_revenue": 0.0,
                "orders": 0,
                "sub_orders": 0,
            }
        daily_trend_map[day_key]["gross_revenue"] += float(sub_amt)
        if not is_cancelled:
            daily_trend_map[day_key]["net_revenue"] += float(sub_amt)
        daily_trend_map[day_key]["sub_orders"] += 1

        w_key = str(so.weaver_id)
        if w_key not in weaver_perf:
            weaver_perf[w_key] = {
                "weaver_id": w_key,
                "weaver_name": so.weaver.name if so.weaver else "Unknown Guild",
                "sub_orders": 0,
                "delivered": 0,
                "cancelled": 0,
                "units": 0,
                "net_sales": 0.0,
            }
        wp = weaver_perf[w_key]
        wp["sub_orders"] += 1
        if so.status == SubOrderStatus.DELIVERED:
            wp["delivered"] += 1
        if is_cancelled:
            wp["cancelled"] += 1
        else:
            wp["net_sales"] += float(sub_amt)

        for it in so.items:
            qty = int(it.quantity or 0)
            units_sold += qty
            wp["units"] += qty
            p_key = str(it.product_id)
            if p_key not in product_perf:
                product_perf[p_key] = {
                    "product_id": p_key,
                    "title": it.product.title if it.product else "Handwoven Saree",
                    "weave_type": it.product.weave_type if it.product else "",
                    "units": 0,
                    "revenue": 0.0,
                }
            if not is_cancelled:
                product_perf[p_key]["units"] += qty
                product_perf[p_key]["revenue"] += float(Decimal(str(it.unit_price)) * qty)

        if o.id not in seen_orders_for_summary:
            seen_orders_for_summary.add(o.id)
            daily_trend_map[day_key]["orders"] += 1

            pm_key = o.payment_mode or "PREPAID"
            pm_entry = payment_mode_breakdown.setdefault(
                pm_key, {"mode": pm_key, "orders": 0, "amount": 0.0}
            )
            pm_entry["orders"] += 1
            pm_entry["amount"] += float(o.grand_total)

            ps_key = o.payment_status.value
            ps_entry = payment_status_breakdown.setdefault(
                ps_key, {"status": ps_key, "orders": 0, "amount": 0.0}
            )
            ps_entry["orders"] += 1
            ps_entry["amount"] += float(o.grand_total)

    total_orders = len(matched_orders)
    total_sub_orders = len(matched_subs)
    aov = float(net_revenue / total_orders) if total_orders > 0 else 0.0
    cancellation_rate = (
        round((cancelled_subs / total_sub_orders) * 100, 1) if total_sub_orders > 0 else 0.0
    )

    all_weavers = (
        await db.execute(select(Weaver).order_by(Weaver.name.asc()))
    ).scalars().all()
    all_products = (await db.execute(select(Product))).scalars().all()
    active_products = sum(
        1 for p in all_products if p.status == ProductStatus.ACTIVE and p.stock_qty > 0
    )
    sold_out_products = sum(
        1 for p in all_products if p.status == ProductStatus.SOLD_ARCHIVE or p.stock_qty <= 0
    )
    bespoke_rows = (await db.execute(select(BespokeRequest))).scalars().all()
    active_bespoke = sum(
        1
        for b in bespoke_rows
        if b.status not in {BespokeStatus.DELIVERED, BespokeStatus.CANCELLED}
    )

    return {
        "kpis": {
            "total_orders": total_orders,
            "total_sub_orders": total_sub_orders,
            "units_sold": units_sold,
            "gross_revenue": float(gross_revenue),
            "net_revenue": float(net_revenue),
            "aov": round(aov, 2),
            "tax_total": float(tax_total),
            "discount_total": float(discount_total),
            "cancelled_sub_orders": cancelled_subs,
            "cancellation_rate": cancellation_rate,
            "active_products": active_products,
            "sold_out_products": sold_out_products,
            "total_bespoke": len(bespoke_rows),
            "active_bespoke": active_bespoke,
        },
        "status_breakdown": [v for v in status_breakdown.values() if v["count"] > 0],
        "payment_mode_breakdown": list(payment_mode_breakdown.values()),
        "payment_status_breakdown": list(payment_status_breakdown.values()),
        "daily_trend": [daily_trend_map[k] for k in sorted(daily_trend_map.keys())],
        "top_weavers": sorted(
            weaver_perf.values(), key=lambda x: x["net_sales"], reverse=True
        )[:8],
        "top_products": sorted(
            product_perf.values(), key=lambda x: x["revenue"], reverse=True
        )[:8],
        "weavers": [{"id": str(w.id), "name": w.name} for w in all_weavers],
    }


@router.get("/admin/audit-logs")
async def list_admin_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(AdminAuditLog).order_by(AdminAuditLog.created_at.desc()).limit(limit)
        )
    ).scalars().all()
    return [
        {
            "id": str(r.id),
            "admin_id": str(r.admin_id),
            "action": r.action,
            "target_type": r.target_type,
            "target_id": r.target_id,
            "details": r.details,
            "ip_address": r.ip_address,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.get("/admin/privacy-requests")
async def list_privacy_requests(
    limit: int = Query(default=100, ge=1, le=500),
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(DataPrivacyRequest).order_by(DataPrivacyRequest.created_at.desc()).limit(limit)
        )
    ).scalars().all()
    return [
        {
            "id": str(r.id),
            "user_id": str(r.user_id),
            "request_type": r.request_type,
            "status": r.status,
            "notes": r.notes,
            "created_at": r.created_at.isoformat(),
            "completed_at": r.completed_at.isoformat() if r.completed_at else None,
        }
        for r in rows
    ]
