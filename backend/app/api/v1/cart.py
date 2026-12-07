import asyncio
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.database import get_db
from app.core.redis_client import get_redis
from app.models import Product, ProductStatus, User
from app.schemas import CartExtendRequest, CartReserveRequest
from app.services.inventory_lock import (
    INVENTORY_EVENTS_CHANNEL,
    extend_user_product_locks,
    get_user_active_locks,
    release_product_lock,
    reserve_product_unit,
)

router = APIRouter(tags=["cart"])
settings = get_settings()


@router.get("/cart")
async def get_reserved_cart(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    redis = await get_redis()
    locks = await get_user_active_locks(redis, str(user.id))
    if not locks:
        return []

    product_uuids: list[UUID] = []
    for pid in locks:
        try:
            product_uuids.append(UUID(pid))
        except ValueError:
            continue
    if not product_uuids:
        return []

    products = (
        await db.execute(
            select(Product)
            .where(
                Product.id.in_(product_uuids),
                Product.status == ProductStatus.ACTIVE,
                Product.stock_qty > 0,
            )
            .options(selectinload(Product.weaver), selectinload(Product.media))
        )
    ).scalars().all()

    items = []
    for p in products:
        pid_str = str(p.id)
        items.append(
            {
                "productId": pid_str,
                "slug": p.slug,
                "title": p.title,
                "weaveType": p.weave_type,
                "weaverName": p.weaver.name if p.weaver else "",
                "price": float(p.base_price),
                "imageUrl": p.media[0].url if p.media else "",
                "expiresAt": locks[pid_str],
            }
        )
    return items


@router.post("/cart/reserve")
async def reserve_cart_item(
    payload: CartReserveRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    product = (
        await db.execute(select(Product).where(Product.id == payload.product_id))
    ).scalar_one_or_none()
    if not product or product.status != ProductStatus.ACTIVE or product.stock_qty <= 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This heirloom saree is no longer available",
        )

    redis = await get_redis()
    reservation = await reserve_product_unit(
        redis=redis,
        product_id=str(product.id),
        user_id=str(user.id),
        stock_qty=product.stock_qty,
        ttl_seconds=settings.CART_LOCK_TTL_SECONDS,
    )
    if reservation is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Currently reserved by another customer. Please check back in a few minutes.",
        )

    return reservation


@router.post("/cart/extend-lock")
async def extend_cart_locks(
    payload: CartExtendRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not payload.product_ids:
        return {"extended": 0}

    products = (
        await db.execute(select(Product).where(Product.id.in_(payload.product_ids)))
    ).scalars().all()
    product_stocks = [(str(p.id), p.stock_qty) for p in products]

    redis = await get_redis()
    extended = await extend_user_product_locks(
        redis=redis,
        user_id=str(user.id),
        product_stocks=product_stocks,
        extra_seconds=settings.CART_LOCK_EXTEND_SECONDS,
    )
    return {"extended": extended, "added_seconds": settings.CART_LOCK_EXTEND_SECONDS}


@router.delete("/cart/release/{product_id}")
async def release_cart_item(
    product_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    product = (
        await db.execute(select(Product).where(Product.id == product_id))
    ).scalar_one_or_none()
    stock_qty = product.stock_qty if product else 1

    redis = await get_redis()
    released = await release_product_lock(
        redis=redis,
        product_id=product_id,
        user_id=str(user.id),
        stock_qty=max(stock_qty, 1),
    )
    return {"released": released}


@router.get("/events/inventory-stream")
async def inventory_stream(request: Request):
    redis = await get_redis()
    pubsub = redis.pubsub()
    await pubsub.subscribe(INVENTORY_EVENTS_CHANNEL)

    async def event_generator():
        try:
            yield "event: connected\ndata: {\"status\":\"listening\"}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                message = await pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
                if message and message.get("data"):
                    yield f"event: inventory\ndata: {message['data']}\n\n"
                else:
                    await asyncio.sleep(0.5)
        finally:
            await pubsub.unsubscribe(INVENTORY_EVENTS_CHANNEL)
            await pubsub.aclose()

    return StreamingResponse(event_generator(), media_type="text/event-stream")
