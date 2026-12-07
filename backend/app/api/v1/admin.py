from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import require_roles
from app.core.database import get_db
from app.models import (
    Category,
    Coupon,
    OrderItem,
    ParentOrder,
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
    coupon = Coupon(**payload.model_dump())
    coupon.code = coupon.code.strip().upper()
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
    for field, val in payload.model_dump().items():
        setattr(coupon, field, val)
    coupon.code = coupon.code.strip().upper()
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
    return [
        {
            "id": str(o.id),
            "order_number": o.order_number,
            "customer_name": o.user.full_name if o.user else "",
            "grand_total": float(o.grand_total),
            "payment_status": o.payment_status.value,
            "created_at": o.created_at.isoformat(),
            "sub_orders": [
                {
                    "id": str(so.id),
                    "sub_order_number": so.sub_order_number,
                    "weaver_name": so.weaver.name if so.weaver else "",
                    "status": so.status.value,
                    "net_payable": float(so.net_payable),
                    "courier_name": so.courier_name,
                    "awb_tracking_number": so.awb_tracking_number,
                }
                for so in o.sub_orders
            ],
        }
        for o in orders
    ]


@router.patch("/admin/orders/sub-orders/{sub_order_id}")
async def admin_update_sub_order(
    sub_order_id: UUID,
    payload: SubOrderAdminUpdate,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(SubOrder)
        .options(selectinload(SubOrder.items))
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
    return {"id": str(so.id), "status": so.status.value, "awb_tracking_number": so.awb_tracking_number}
