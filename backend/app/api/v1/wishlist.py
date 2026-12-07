from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import Product, User, WishlistItem

router = APIRouter(tags=["wishlist"])


@router.get("/wishlist")
async def list_wishlist(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(WishlistItem)
        .options(
            selectinload(WishlistItem.product).selectinload(Product.media),
            selectinload(WishlistItem.product).selectinload(Product.weaver),
            selectinload(WishlistItem.product).selectinload(Product.category),
        )
        .where(WishlistItem.user_id == user.id)
        .order_by(WishlistItem.created_at.desc())
    )
    rows = (await db.execute(stmt)).scalars().all()
    items = []
    for row in rows:
        p = row.product
        if not p:
            continue
        items.append(
            {
                "wishlist_id": str(row.id),
                "id": str(p.id),
                "sku": p.sku,
                "title": p.title,
                "slug": p.slug,
                "weave_type": p.weave_type,
                "fabric": p.fabric,
                "base_price": float(p.base_price),
                "stock_qty": p.stock_qty,
                "status": p.status.value,
                "weaver": {"name": p.weaver.name, "cluster_region": p.weaver.cluster_region}
                if p.weaver
                else None,
                "category": {"name": p.category.name} if p.category else None,
                "media": [
                    {"id": str(m.id), "url": m.url, "media_type": m.media_type}
                    for m in p.media
                ],
                "added_at": row.created_at.isoformat(),
            }
        )
    return items


@router.get("/wishlist/ids")
async def list_wishlist_ids(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(WishlistItem.product_id).where(WishlistItem.user_id == user.id)
        )
    ).scalars().all()
    return [str(pid) for pid in rows]


@router.post("/wishlist/{product_id}")
async def add_to_wishlist(
    product_id: UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    prod = (
        await db.execute(select(Product).where(Product.id == product_id))
    ).scalar_one_or_none()
    if not prod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")

    existing = (
        await db.execute(
            select(WishlistItem).where(
                WishlistItem.user_id == user.id, WishlistItem.product_id == product_id
            )
        )
    ).scalar_one_or_none()
    if existing:
        return {"wishlisted": True, "product_id": str(product_id)}

    item = WishlistItem(user_id=user.id, product_id=product_id)
    db.add(item)
    await db.commit()
    return {"wishlisted": True, "product_id": str(product_id)}


@router.delete("/wishlist/{product_id}")
async def remove_from_wishlist(
    product_id: UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    existing = (
        await db.execute(
            select(WishlistItem).where(
                WishlistItem.user_id == user.id, WishlistItem.product_id == product_id
            )
        )
    ).scalar_one_or_none()
    if existing:
        await db.delete(existing)
        await db.commit()
    return {"wishlisted": False, "product_id": str(product_id)}
