import time
from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_roles
from app.core.database import get_db
from app.models import HeroBanner, SiteSetting, User, UserRole

router = APIRouter(tags=["banners"])
OPS_ROLES = (UserRole.OPS_ADMIN, UserRole.SUPER_ADMIN)
_BANNER_CACHE_TTL = 60.0
_banner_cache: dict[str, tuple[float, Any]] = {}


def _cache_get(key: str) -> Any:
    entry = _banner_cache.get(key)
    if entry and (time.monotonic() - entry[0]) < _BANNER_CACHE_TTL:
        return entry[1]
    return None


def _cache_set(key: str, value: Any) -> None:
    _banner_cache[key] = (time.monotonic(), value)


def _cache_invalidate(*keys: str) -> None:
    for k in keys:
        _banner_cache.pop(k, None)
DEFAULT_MARQUEE_ITEMS = [
    "Handwoven in India",
    "Direct from Invite-Only Master Weavers",
    "Complimentary Insured Dispatch",
]


class MarqueeUpdateIn(BaseModel):
    items: list[str]


class DefaultBannerToggleIn(BaseModel):
    enabled: bool


class HeroBannerIn(BaseModel):
    badge_text: Optional[str] = None
    headline: str = ""
    highlight_text: Optional[str] = None
    subheadline: str = ""
    cta_label: str = "Explore Limited Weaves"
    cta_href: str = "/collections"
    secondary_cta_label: Optional[str] = None
    secondary_cta_href: Optional[str] = None
    media_url: str
    media_type: str = "IMAGE"
    callout_title: Optional[str] = None
    callout_subtitle: Optional[str] = None
    bg_variant: str = "MAROON"
    display_order: int = 0
    is_active: bool = True


class HeroBannerUpdate(BaseModel):
    badge_text: Optional[str] = None
    headline: Optional[str] = None
    highlight_text: Optional[str] = None
    subheadline: Optional[str] = None
    cta_label: Optional[str] = None
    cta_href: Optional[str] = None
    secondary_cta_label: Optional[str] = None
    secondary_cta_href: Optional[str] = None
    media_url: Optional[str] = None
    media_type: Optional[str] = None
    callout_title: Optional[str] = None
    callout_subtitle: Optional[str] = None
    bg_variant: Optional[str] = None
    display_order: Optional[int] = None
    is_active: Optional[bool] = None


def _serialize(b: HeroBanner) -> dict:
    return {
        "id": str(b.id),
        "badge_text": b.badge_text,
        "headline": b.headline,
        "highlight_text": b.highlight_text,
        "subheadline": b.subheadline,
        "cta_label": b.cta_label,
        "cta_href": b.cta_href,
        "secondary_cta_label": b.secondary_cta_label,
        "secondary_cta_href": b.secondary_cta_href,
        "media_url": b.media_url,
        "media_type": b.media_type,
        "callout_title": b.callout_title,
        "callout_subtitle": b.callout_subtitle,
        "bg_variant": b.bg_variant,
        "display_order": b.display_order,
        "is_active": b.is_active,
    }


@router.get("/banners")
async def list_public_banners(db: AsyncSession = Depends(get_db)):
    cached = _cache_get("public_banners")
    if cached is not None:
        return cached
    stmt = (
        select(HeroBanner)
        .where(HeroBanner.is_active.is_(True))
        .order_by(HeroBanner.display_order.asc(), HeroBanner.created_at.asc())
    )
    banners = (await db.execute(stmt)).scalars().all()
    data = [_serialize(b) for b in banners]
    _cache_set("public_banners", data)
    return data


@router.get("/admin/banners")
async def admin_list_banners(
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(HeroBanner).order_by(HeroBanner.display_order.asc(), HeroBanner.created_at.asc())
    banners = (await db.execute(stmt)).scalars().all()
    return [_serialize(b) for b in banners]


@router.post("/admin/banners", status_code=status.HTTP_201_CREATED)
async def admin_create_banner(
    payload: HeroBannerIn,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    banner = HeroBanner(**payload.model_dump())
    db.add(banner)
    await db.commit()
    await db.refresh(banner)
    _cache_invalidate("public_banners")
    return _serialize(banner)


@router.patch("/admin/banners/{banner_id}")
async def admin_update_banner(
    banner_id: UUID,
    payload: HeroBannerUpdate,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    banner = (await db.execute(select(HeroBanner).where(HeroBanner.id == banner_id))).scalar_one_or_none()
    if not banner:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Banner not found")

    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(banner, k, v)

    await db.commit()
    await db.refresh(banner)
    _cache_invalidate("public_banners")
    return _serialize(banner)


@router.delete("/admin/banners/{banner_id}", status_code=status.HTTP_204_NO_CONTENT)
async def admin_delete_banner(
    banner_id: UUID,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    banner = (await db.execute(select(HeroBanner).where(HeroBanner.id == banner_id))).scalar_one_or_none()
    if not banner:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Banner not found")
    await db.delete(banner)
    await db.commit()
    _cache_invalidate("public_banners")


@router.get("/banners/marquee")
async def get_hero_marquee(db: AsyncSession = Depends(get_db)):
    cached = _cache_get("hero_marquee")
    if cached is not None:
        return cached
    row = (
        await db.execute(select(SiteSetting).where(SiteSetting.key == "hero_marquee"))
    ).scalar_one_or_none()
    if row and isinstance(row.value, dict):
        items = row.value.get("items")
    elif row and isinstance(row.value, list):
        items = row.value
    else:
        items = None
    clean = [str(x).strip() for x in (items or DEFAULT_MARQUEE_ITEMS) if str(x).strip()]
    data = {"items": clean or DEFAULT_MARQUEE_ITEMS}
    _cache_set("hero_marquee", data)
    return data


@router.get("/banners/default-status")
async def get_default_banner_status(db: AsyncSession = Depends(get_db)):
    cached = _cache_get("default_banner_status")
    if cached is not None:
        return cached
    row = (
        await db.execute(
            select(SiteSetting).where(SiteSetting.key == "default_hero_banner_enabled")
        )
    ).scalar_one_or_none()
    enabled = True
    if row and isinstance(row.value, dict) and "enabled" in row.value:
        enabled = bool(row.value["enabled"])
    data = {"enabled": enabled}
    _cache_set("default_banner_status", data)
    return data


@router.put("/admin/banners/default-status")
async def update_default_banner_status(
    payload: DefaultBannerToggleIn,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    row = (
        await db.execute(
            select(SiteSetting).where(SiteSetting.key == "default_hero_banner_enabled")
        )
    ).scalar_one_or_none()
    if row is None:
        row = SiteSetting(
            key="default_hero_banner_enabled",
            value={"enabled": payload.enabled},
        )
        db.add(row)
    else:
        row.value = {"enabled": payload.enabled}
    await db.commit()
    _cache_invalidate("default_banner_status")
    return {"enabled": payload.enabled}


@router.put("/admin/banners/marquee")
async def update_hero_marquee(
    payload: MarqueeUpdateIn,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    clean = [x.strip() for x in payload.items if x.strip()]
    if not clean:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least one scrolling text item is required",
        )
    row = (
        await db.execute(select(SiteSetting).where(SiteSetting.key == "hero_marquee"))
    ).scalar_one_or_none()
    if row is None:
        row = SiteSetting(key="hero_marquee", value={"items": clean})
        db.add(row)
    else:
        row.value = {"items": clean}
    await db.commit()
    _cache_invalidate("hero_marquee")
    return {"items": clean}
