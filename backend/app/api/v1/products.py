from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user, get_optional_user
from app.core.database import get_db
from app.core.redis_client import get_redis
from app.models import (
    Category,
    OrderItem,
    ParentOrder,
    PaymentStatus,
    Product,
    ProductReview,
    ProductStatus,
    SubOrder,
    SubOrderStatus,
    User,
)
from app.schemas import ProductCardOut, ProductDetailOut
from app.services.inventory_lock import get_in_cart_counts
from app.services.policy_resolver import resolve_effective_policy

router = APIRouter(tags=["products"])


def _multi_ilike(column, csv_value: Optional[str]):
    if not csv_value:
        return None
    parts = [p.strip() for p in csv_value.split(",") if p.strip()]
    if not parts:
        return None
    return or_(*[column.ilike(f"%{p}%") for p in parts])


@router.get("/products", response_model=list[ProductCardOut])
async def list_products(
    q: Optional[str] = Query(default=None),
    weave_type: Optional[str] = Query(default=None),
    fabric: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    color: Optional[str] = Query(default=None),
    zari: Optional[str] = Query(default=None),
    border: Optional[str] = Query(default=None),
    silk_mark: Optional[bool] = Query(default=None),
    availability: Optional[str] = Query(default=None),
    price_min: Optional[Decimal] = Query(default=None),
    price_max: Optional[Decimal] = Query(default=None),
    sort: str = Query(default="newest"),
    limit: int = Query(default=24, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    include_archive: bool = Query(default=True),
    db: AsyncSession = Depends(get_db),
):
    if availability == "active":
        allowed_statuses = [ProductStatus.ACTIVE]
    elif availability == "archive":
        allowed_statuses = [ProductStatus.SOLD_ARCHIVE]
    else:
        allowed_statuses = [ProductStatus.ACTIVE]
        if include_archive:
            allowed_statuses.append(ProductStatus.SOLD_ARCHIVE)

    order_clause = Product.created_at.desc()
    if sort == "price-asc":
        order_clause = Product.base_price.asc()
    elif sort == "price-desc":
        order_clause = Product.base_price.desc()
    elif sort == "loom-desc":
        order_clause = Product.loom_hours.desc().nullslast()

    stmt = (
        select(Product)
        .options(
            selectinload(Product.weaver),
            selectinload(Product.category),
            selectinload(Product.media),
        )
        .where(Product.status.in_(allowed_statuses))
        .order_by(order_clause)
    )

    if q and q.strip():
        term = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Product.title.ilike(term),
                Product.description.ilike(term),
                Product.weave_type.ilike(term),
                Product.fabric.ilike(term),
                Product.zari_grade.ilike(term),
                Product.color_primary.ilike(term),
                Product.border_type.ilike(term),
                Product.pallu_details.ilike(term),
                Product.weaver_story.ilike(term),
            )
        )
    if (cond := _multi_ilike(Product.weave_type, weave_type)) is not None:
        stmt = stmt.where(cond)
    if (cond := _multi_ilike(Product.fabric, fabric)) is not None:
        stmt = stmt.where(cond)
    if color:
        parts = [p.strip() for p in color.split(",") if p.strip()]
        if parts:
            stmt = stmt.where(
                or_(
                    *[or_(Product.color_primary.ilike(f"%{p}%"), Product.title.ilike(f"%{p}%")) for p in parts]
                )
            )
    if (cond := _multi_ilike(Product.zari_grade, zari)) is not None:
        stmt = stmt.where(cond)
    if border:
        parts = [p.strip() for p in border.split(",") if p.strip()]
        if parts:
            stmt = stmt.where(
                or_(
                    *[or_(Product.border_type.ilike(f"%{p}%"), Product.weave_type.ilike(f"%{p}%")) for p in parts]
                )
            )
    if silk_mark is True:
        stmt = stmt.where(Product.silk_mark_certified.is_(True))
    if category:
        stmt = stmt.join(Category).where(Category.slug == category)
    if price_min is not None:
        stmt = stmt.where(Product.base_price >= price_min)
    if price_max is not None:
        stmt = stmt.where(Product.base_price <= price_max)

    stmt = stmt.offset(offset).limit(limit)
    products = (await db.execute(stmt)).scalars().all()
    counts: dict[str, int] = {}
    try:
        redis = await get_redis()
        counts = await get_in_cart_counts(redis, [str(p.id) for p in products])
    except Exception:
        counts = {}
    result = []
    for p in products:
        card = ProductCardOut.model_validate(p)
        card.in_cart_count = counts.get(str(p.id), 0)
        result.append(card)
    return result


@router.get("/products/{slug}", response_model=ProductDetailOut)
async def get_product_detail(
    slug: str,
    user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Product)
        .options(
            selectinload(Product.weaver),
            selectinload(Product.category),
            selectinload(Product.media),
        )
        .where(Product.slug == slug, Product.status != ProductStatus.DRAFT)
    )
    product = (await db.execute(stmt)).scalar_one_or_none()
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saree not found")

    resolved_policy = await resolve_effective_policy(
        db=db,
        product_id=product.id,
        category_id=product.category_id,
        weaver_id=product.weaver_id,
    )

    in_cart_count = 0
    try:
        redis = await get_redis()
        counts = await get_in_cart_counts(redis, [str(product.id)])
        in_cart_count = counts.get(str(product.id), 0)
    except Exception:
        in_cart_count = 0

    lock_status = {
        "is_reserved": False,
        "reserved_by_current_user": False,
        "available_units": product.stock_qty,
        "expires_at": None,
        "ttl_seconds": None,
    }

    card_data = ProductCardOut.model_validate(product).model_dump()
    card_data["in_cart_count"] = in_cart_count

    return ProductDetailOut(
        **card_data,
        weaver_story=product.weaver_story,
        pallu_details=product.pallu_details,
        length_meters=product.length_meters,
        width_inches=product.width_inches,
        blouse_included=product.blouse_included,
        blouse_details=product.blouse_details,
        care_instructions=product.care_instructions,
        silk_mark_certified=product.silk_mark_certified,
        resolved_policy=resolved_policy,
        lock_status=lock_status,
    )


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    title: Optional[str] = Field(default=None, max_length=150)
    comment: Optional[str] = None


async def _has_verified_purchase(db: AsyncSession, user_id, product_id) -> bool:
    stmt = (
        select(OrderItem.id)
        .join(SubOrder, OrderItem.sub_order_id == SubOrder.id)
        .join(ParentOrder, SubOrder.parent_order_id == ParentOrder.id)
        .where(
            ParentOrder.user_id == user_id,
            OrderItem.product_id == product_id,
            SubOrder.status.notin_([SubOrderStatus.CANCELLED, SubOrderStatus.REFUNDED]),
            or_(
                ParentOrder.payment_status == PaymentStatus.PAID,
                SubOrder.status == SubOrderStatus.DELIVERED,
            ),
        )
        .limit(1)
    )
    return (await db.execute(stmt)).scalar_one_or_none() is not None


@router.get("/products/{slug}/reviews")
async def list_product_reviews(
    slug: str,
    user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    product = (
        await db.execute(select(Product).where(Product.slug == slug, Product.status != ProductStatus.DRAFT))
    ).scalar_one_or_none()
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saree not found")

    stmt = (
        select(ProductReview)
        .options(selectinload(ProductReview.user))
        .where(ProductReview.product_id == product.id)
        .order_by(ProductReview.created_at.desc())
    )
    reviews = (await db.execute(stmt)).scalars().all()
    avg = round(sum(r.rating for r in reviews) / len(reviews), 1) if reviews else 0.0
    can_review = await _has_verified_purchase(db, user.id, product.id) if user else False

    return {
        "average_rating": avg,
        "review_count": len(reviews),
        "can_review": can_review,
        "reviews": [
            {
                "id": str(r.id),
                "rating": r.rating,
                "title": r.title,
                "comment": r.comment,
                "reviewer_name": r.user.full_name if r.user else "Collector",
                "created_at": r.created_at.isoformat(),
            }
            for r in reviews
        ],
    }


@router.post("/products/{slug}/reviews", status_code=status.HTTP_201_CREATED)
async def upsert_product_review(
    slug: str,
    payload: ReviewIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    product = (
        await db.execute(select(Product).where(Product.slug == slug, Product.status != ProductStatus.DRAFT))
    ).scalar_one_or_none()
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saree not found")

    if not await _has_verified_purchase(db, user.id, product.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only collectors who have purchased this saree can leave a review",
        )

    existing = (
        await db.execute(
            select(ProductReview).where(
                ProductReview.product_id == product.id, ProductReview.user_id == user.id
            )
        )
    ).scalar_one_or_none()

    if existing:
        existing.rating = payload.rating
        existing.title = payload.title
        existing.comment = payload.comment
        review = existing
    else:
        review = ProductReview(
            product_id=product.id,
            user_id=user.id,
            rating=payload.rating,
            title=payload.title,
            comment=payload.comment,
        )
        db.add(review)

    await db.commit()
    await db.refresh(review)
    return {
        "id": str(review.id),
        "rating": review.rating,
        "title": review.title,
        "comment": review.comment,
        "reviewer_name": user.full_name,
        "created_at": review.created_at.isoformat(),
    }
