from datetime import datetime, timezone
from typing import Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_roles
from app.core.config import get_settings
from app.core.database import get_db
from app.models import User, UserRole, WacrmSettings

router = APIRouter(tags=["admin-wacrm"])
OPS_ROLES = (UserRole.OPS_ADMIN, UserRole.SUPER_ADMIN)


class WacrmSetupIn(BaseModel):
    base_url: str = "http://localhost:3001"
    api_key: Optional[str] = None
    webhook_secret: Optional[str] = None
    whatsapp_phone_number: Optional[str] = None
    admin_email: Optional[str] = None


class WacrmLoginIn(BaseModel):
    base_url: Optional[str] = None
    email: EmailStr
    password: str


async def _get_or_create_settings(db: AsyncSession) -> WacrmSettings:
    cfg = get_settings()
    row = (await db.execute(select(WacrmSettings).limit(1))).scalar_one_or_none()
    if row is None:
        row = WacrmSettings(
            base_url=cfg.WACRM_BASE_URL,
            api_key=cfg.WACRM_API_KEY,
            webhook_secret=cfg.WACRM_WEBHOOK_SECRET,
            is_connected=False,
            last_status_message="Not yet tested",
        )
        db.add(row)
        await db.commit()
        await db.refresh(row)
    elif (
        row.base_url == "http://localhost:3001"
        and cfg.WACRM_BASE_URL != "http://localhost:3001"
    ):
        # Auto-migrate container-unreachable localhost default to Docker service URL
        row.base_url = cfg.WACRM_BASE_URL
        await db.commit()
        await db.refresh(row)
    return row


def _mask(secret: Optional[str]) -> Optional[str]:
    if not secret:
        return None
    if len(secret) <= 6:
        return "***"
    return f"{secret[:3]}...{secret[-3:]}"


def _serialize(row: WacrmSettings) -> dict:
    return {
        "id": str(row.id),
        "base_url": row.base_url,
        "has_api_key": bool(row.api_key),
        "api_key_preview": _mask(row.api_key),
        "has_webhook_secret": bool(row.webhook_secret),
        "webhook_secret_preview": _mask(row.webhook_secret),
        "whatsapp_phone_number": row.whatsapp_phone_number,
        "admin_email": row.admin_email,
        "is_connected": row.is_connected,
        "last_tested_at": row.last_tested_at.isoformat() if row.last_tested_at else None,
        "last_status_message": row.last_status_message,
        "inbound_webhook_path": "/api/v1/webhooks/wacrm-inbound",
    }


@router.get("/admin/wacrm")
async def get_wacrm_setup(
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    row = await _get_or_create_settings(db)
    return _serialize(row)


@router.put("/admin/wacrm")
async def save_wacrm_setup(
    payload: WacrmSetupIn,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    row = await _get_or_create_settings(db)
    row.base_url = payload.base_url.strip().rstrip("/")
    if payload.api_key is not None and payload.api_key.strip():
        row.api_key = payload.api_key.strip()
    if payload.webhook_secret is not None and payload.webhook_secret.strip():
        row.webhook_secret = payload.webhook_secret.strip()
    row.whatsapp_phone_number = payload.whatsapp_phone_number
    row.admin_email = payload.admin_email
    row.last_status_message = "Configuration saved"
    await db.commit()
    await db.refresh(row)
    return _serialize(row)


@router.get("/admin/wacrm/activity")
async def get_wacrm_activity(
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    row = await _get_or_create_settings(db)
    headers = {"Authorization": f"Bearer {row.api_key}"} if row.api_key else {}
    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            contacts_resp = await client.get(f"{row.base_url}/api/contacts", headers=headers)
            deals_resp = await client.get(f"{row.base_url}/api/deals", headers=headers)
            messages_resp = await client.get(f"{row.base_url}/api/messages", headers=headers)
            return {
                "reachable": True,
                "contacts": contacts_resp.json() if contacts_resp.status_code == 200 else [],
                "deals": deals_resp.json() if deals_resp.status_code == 200 else [],
                "messages": messages_resp.json() if messages_resp.status_code == 200 else [],
            }
    except Exception:
        return {
            "reachable": False,
            "contacts": [],
            "deals": [],
            "messages": [],
        }


@router.post("/admin/wacrm/login")
async def login_wacrm(
    payload: WacrmLoginIn,
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    row = await _get_or_create_settings(db)
    target_url = (payload.base_url or row.base_url).strip().rstrip("/")
    row.base_url = target_url
    row.admin_email = payload.email

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(
                f"{target_url}/api/auth/login",
                json={"email": payload.email, "password": payload.password},
            )
            if resp.status_code in (200, 201):
                data = resp.json()
                token = data.get("token") or data.get("access_token") or data.get("api_key")
                if token:
                    row.api_key = str(token)
                row.is_connected = True
                row.last_tested_at = datetime.now(timezone.utc)
                row.last_status_message = f"Authenticated as {payload.email}"
                await db.commit()
                await db.refresh(row)
                return _serialize(row)

            row.is_connected = False
            row.last_tested_at = datetime.now(timezone.utc)
            row.last_status_message = f"wacrm login rejected ({resp.status_code})"
            await db.commit()
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"wacrm returned {resp.status_code}: {resp.text[:200]}",
            )
    except HTTPException:
        raise
    except Exception as exc:
        row.is_connected = False
        row.last_tested_at = datetime.now(timezone.utc)
        row.last_status_message = f"Unreachable at {target_url}"
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not reach wacrm at {target_url}: {exc}",
        )


@router.post("/admin/wacrm/test")
async def test_wacrm_connection(
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    row = await _get_or_create_settings(db)
    headers = {"Authorization": f"Bearer {row.api_key}"} if row.api_key else {}
    now = datetime.now(timezone.utc)
    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get(f"{row.base_url}/health", headers=headers)
            if resp.status_code < 400:
                row.is_connected = True
                row.last_tested_at = now
                row.last_status_message = f"Connected (HTTP {resp.status_code})"
            else:
                row.is_connected = False
                row.last_tested_at = now
                row.last_status_message = f"Health check failed (HTTP {resp.status_code})"
    except Exception:
        row.is_connected = False
        row.last_tested_at = now
        row.last_status_message = f"Offline / Unreachable at {row.base_url}"

    await db.commit()
    await db.refresh(row)
    return _serialize(row)


@router.get("/admin/wacrm/activity")
async def get_wacrm_activity(
    admin: User = Depends(require_roles(OPS_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    row = await _get_or_create_settings(db)
    headers = {"Authorization": f"Bearer {row.api_key}"} if row.api_key else {}
    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            contacts_resp = await client.get(f"{row.base_url}/api/contacts", headers=headers)
            deals_resp = await client.get(f"{row.base_url}/api/deals", headers=headers)
            messages_resp = await client.get(f"{row.base_url}/api/messages", headers=headers)
            return {
                "reachable": True,
                "contacts": contacts_resp.json() if contacts_resp.status_code == 200 else [],
                "deals": deals_resp.json() if deals_resp.status_code == 200 else [],
                "messages": messages_resp.json() if messages_resp.status_code == 200 else [],
            }
    except Exception:
        return {
            "reachable": False,
            "contacts": [],
            "deals": [],
            "messages": [],
        }
