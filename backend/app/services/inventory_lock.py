import json
import time
from typing import Any, Optional
import redis.asyncio as aioredis

# Atomic Lua script to reserve a unit of a product for a user.
# KEYS[1..N]: lock:product:{product_id}:{0..stock_qty-1}
# ARGV[1]: user_id
# ARGV[2]: ttl_seconds
# Returns: {unit_index (0-based), ttl} or nil if all units are locked by others.
RESERVE_UNIT_LUA = """
local user_id = ARGV[1]
local ttl = tonumber(ARGV[2])

-- First pass: check if user already holds a lock on any unit of this product
for i, key in ipairs(KEYS) do
    local holder = redis.call('GET', key)
    if holder == user_id then
        redis.call('EXPIRE', key, ttl)
        return {i - 1, ttl}
    end
end

-- Second pass: find first available unit
for i, key in ipairs(KEYS) do
    local holder = redis.call('GET', key)
    if not holder then
        redis.call('SET', key, user_id, 'EX', ttl)
        return {i - 1, ttl}
    end
end

return nil
"""

# Atomic Lua script to extend lock TTL only if held by user_id
EXTEND_LOCK_LUA = """
local user_id = ARGV[1]
local extra_ttl = tonumber(ARGV[2])
local extended = 0

for _, key in ipairs(KEYS) do
    local holder = redis.call('GET', key)
    if holder == user_id then
        local current_ttl = redis.call('TTL', key)
        if current_ttl > 0 then
            redis.call('EXPIRE', key, current_ttl + extra_ttl)
            extended = extended + 1
        end
    end
end

return extended
"""

# Atomic Lua script to release a lock only if held by user_id
RELEASE_LOCK_LUA = """
local user_id = ARGV[1]
local released = 0

for _, key in ipairs(KEYS) do
    local holder = redis.call('GET', key)
    if holder == user_id then
        redis.call('DEL', key)
        released = released + 1
    end
end

return released
"""

INVENTORY_EVENTS_CHANNEL = "inventory:events"


def _unit_keys(product_id: str, stock_qty: int) -> list[str]:
    return [f"lock:product:{product_id}:{idx}" for idx in range(max(stock_qty, 0))]


async def reserve_product_unit(
    redis: aioredis.Redis,
    product_id: str,
    user_id: str,
    stock_qty: int,
    ttl_seconds: int = 300,
) -> Optional[dict[str, Any]]:
    if stock_qty <= 0:
        return None

    keys = _unit_keys(product_id, stock_qty)
    result = await redis.eval(RESERVE_UNIT_LUA, len(keys), *keys, user_id, ttl_seconds)
    if result is None:
        return None

    unit_index, ttl = int(result[0]), int(result[1])
    expires_at = int(time.time()) + ttl
    await publish_inventory_event(
        redis,
        "RESERVED",
        product_id,
        {"user_id": user_id, "unit_index": unit_index, "expires_at": expires_at},
    )
    return {
        "product_id": product_id,
        "unit_index": unit_index,
        "ttl_seconds": ttl,
        "expires_at": expires_at,
    }


async def extend_user_product_locks(
    redis: aioredis.Redis,
    user_id: str,
    product_stocks: list[tuple[str, int]],
    extra_seconds: int = 180,
) -> int:
    keys: list[str] = []
    for product_id, stock_qty in product_stocks:
        keys.extend(_unit_keys(product_id, max(stock_qty, 1)))
    if not keys:
        return 0
    extended = await redis.eval(EXTEND_LOCK_LUA, len(keys), *keys, user_id, extra_seconds)
    return int(extended or 0)


async def release_product_lock(
    redis: aioredis.Redis,
    product_id: str,
    user_id: str,
    stock_qty: int = 1,
) -> int:
    keys = _unit_keys(product_id, max(stock_qty, 1))
    released = await redis.eval(RELEASE_LOCK_LUA, len(keys), *keys, user_id)
    if released and int(released) > 0:
        await publish_inventory_event(
            redis,
            "RELEASED",
            product_id,
            {"user_id": user_id},
        )
    return int(released or 0)


async def get_product_lock_status(
    redis: aioredis.Redis,
    product_id: str,
    stock_qty: int,
    current_user_id: Optional[str] = None,
) -> dict[str, Any]:
    if stock_qty <= 0:
        return {
            "is_reserved": False,
            "reserved_by_current_user": False,
            "available_units": 0,
            "expires_at": None,
            "ttl_seconds": None,
        }

    keys = _unit_keys(product_id, stock_qty)
    available_units = 0
    reserved_by_current_user = False
    max_ttl: Optional[int] = None

    for key in keys:
        holder = await redis.get(key)
        if holder is None:
            available_units += 1
        else:
            ttl = await redis.ttl(key)
            if current_user_id and holder == current_user_id:
                reserved_by_current_user = True
                if ttl > 0:
                    max_ttl = ttl if max_ttl is None else max(max_ttl, ttl)
            elif ttl > 0 and max_ttl is None:
                max_ttl = ttl

    is_reserved = available_units == 0
    expires_at = (int(time.time()) + max_ttl) if max_ttl is not None else None
    return {
        "is_reserved": is_reserved,
        "reserved_by_current_user": reserved_by_current_user,
        "available_units": available_units,
        "expires_at": expires_at,
        "ttl_seconds": max_ttl,
    }


async def publish_inventory_event(
    redis: aioredis.Redis,
    event_type: str,
    product_id: str,
    payload: Optional[dict[str, Any]] = None,
) -> None:
    message = json.dumps(
        {
            "event": event_type,
            "product_id": product_id,
            "timestamp": int(time.time()),
            **(payload or {}),
        }
    )
    await redis.publish(INVENTORY_EVENTS_CHANNEL, message)


async def get_user_active_locks(
    redis: aioredis.Redis, user_id: str
) -> dict[str, int]:
    """Return {product_id: expires_at_epoch} for all active Redis locks held by user_id."""
    active: dict[str, int] = {}
    now = int(time.time())
    async for key in redis.scan_iter(match="lock:product:*"):
        holder = await redis.get(key)
        if holder != user_id:
            continue
        ttl = await redis.ttl(key)
        if ttl <= 0:
            continue
        parts = key.split(":")
        if len(parts) < 3:
            continue
        product_id = parts[2]
        expires_at = now + ttl
        if product_id not in active or expires_at > active[product_id]:
            active[product_id] = expires_at
    return active


CART_TTL_SECONDS = 30 * 24 * 3600  # 30 days


async def add_to_user_cart(
    redis: aioredis.Redis,
    product_id: str,
    user_id: str,
) -> dict[str, Any]:
    """Add product to user's open cart & track how many members currently hold it in cart."""
    user_key = f"cart:user:{user_id}"
    holders_key = f"cart:holders:{product_id}"
    now_ts = int(time.time())
    pipe = redis.pipeline()
    pipe.hset(user_key, product_id, str(now_ts))
    pipe.expire(user_key, CART_TTL_SECONDS)
    pipe.sadd(holders_key, user_id)
    pipe.expire(holders_key, CART_TTL_SECONDS)
    pipe.scard(holders_key)
    results = await pipe.execute()
    in_cart_count = int(results[-1] or 0)
    await publish_inventory_event(
        redis,
        "CART_DEMAND",
        product_id,
        {"in_cart_count": in_cart_count},
    )
    return {
        "product_id": product_id,
        "in_cart_count": in_cart_count,
        "expires_at": None,
    }


async def remove_from_user_cart(
    redis: aioredis.Redis,
    product_id: str,
    user_id: str,
) -> int:
    user_key = f"cart:user:{user_id}"
    holders_key = f"cart:holders:{product_id}"
    pipe = redis.pipeline()
    pipe.hdel(user_key, product_id)
    pipe.srem(holders_key, user_id)
    pipe.scard(holders_key)
    results = await pipe.execute()
    in_cart_count = int(results[-1] or 0)
    await publish_inventory_event(
        redis,
        "CART_DEMAND",
        product_id,
        {"in_cart_count": in_cart_count},
    )
    return in_cart_count


async def get_user_cart_product_ids(
    redis: aioredis.Redis, user_id: str
) -> list[str]:
    user_key = f"cart:user:{user_id}"
    raw = await redis.hkeys(user_key)
    return list(raw or [])


async def clear_user_cart_items(
    redis: aioredis.Redis, user_id: str, product_ids: list[str]
) -> None:
    if not product_ids:
        return
    user_key = f"cart:user:{user_id}"
    pipe = redis.pipeline()
    pipe.hdel(user_key, *product_ids)
    for pid in product_ids:
        pipe.srem(f"cart:holders:{pid}", user_id)
    await pipe.execute()


async def get_in_cart_counts(
    redis: aioredis.Redis, product_ids: list[str]
) -> dict[str, int]:
    if not product_ids:
        return {}
    pipe = redis.pipeline()
    for pid in product_ids:
        pipe.scard(f"cart:holders:{pid}")
    counts = await pipe.execute()
    return {pid: int(cnt or 0) for pid, cnt in zip(product_ids, counts)}
