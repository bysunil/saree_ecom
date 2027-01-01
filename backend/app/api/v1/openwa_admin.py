from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.api.deps import require_roles
from app.core.config import get_settings
from app.models import User, UserRole
from app.services.openwa_client import OpenWAClient

router = APIRouter(prefix="/admin/openwa", tags=["openwa"])
settings = get_settings()
OPS_ROLES = (UserRole.OPS_ADMIN, UserRole.SUPER_ADMIN)


def _ensure_dev_or_enabled() -> None:
    if settings.ENVIRONMENT != "development" and not settings.OPENWA_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="OpenWA gateway is disabled outside development.",
        )


class OpenWASessionCreate(BaseModel):
    session_id: str = Field(min_length=1, max_length=64)
    config: Optional[dict[str, Any]] = None


class OpenWAWebhookRegister(BaseModel):
    url: str = Field(min_length=8, max_length=500)
    events: Optional[list[str]] = None


class OpenWASendText(BaseModel):
    to_phone: str = Field(min_length=8, max_length=32)
    message: str = Field(min_length=1, max_length=4000)
    session_id: Optional[str] = None


class OpenWASendMedia(BaseModel):
    to_phone: str = Field(min_length=8, max_length=32)
    media_url: str = Field(min_length=8, max_length=1000)
    caption: str = Field(default="", max_length=1000)
    media_type: str = Field(default="image", pattern="^(image|video|audio|document)$")
    session_id: Optional[str] = None


@router.get("/status")
async def openwa_status(admin: User = Depends(require_roles(OPS_ROLES))):
    _ensure_dev_or_enabled()
    client = OpenWAClient()
    return await client.health()


@router.get("/sessions")
async def openwa_list_sessions(admin: User = Depends(require_roles(OPS_ROLES))):
    _ensure_dev_or_enabled()
    return await OpenWAClient().list_sessions()


@router.post("/sessions", status_code=status.HTTP_201_CREATED)
async def openwa_create_session(
    payload: OpenWASessionCreate,
    admin: User = Depends(require_roles(OPS_ROLES)),
):
    _ensure_dev_or_enabled()
    res = await OpenWAClient().create_session(payload.session_id, payload.config)
    if not res["ok"]:
        raise HTTPException(
            status_code=res.get("status_code") or status.HTTP_502_BAD_GATEWAY,
            detail=res.get("error") or "Failed to create OpenWA session",
        )
    return res["data"]


@router.get("/sessions/{session_id}")
async def openwa_get_session(
    session_id: str,
    admin: User = Depends(require_roles(OPS_ROLES)),
):
    _ensure_dev_or_enabled()
    res = await OpenWAClient().get_session(session_id)
    if not res["ok"]:
        raise HTTPException(
            status_code=res.get("status_code") or status.HTTP_502_BAD_GATEWAY,
            detail=res.get("error") or "Failed to fetch OpenWA session",
        )
    return res["data"]


@router.get("/sessions/{session_id}/qr")
async def openwa_get_qr(
    session_id: str,
    admin: User = Depends(require_roles(OPS_ROLES)),
):
    _ensure_dev_or_enabled()
    res = await OpenWAClient().get_qr_code(session_id)
    if not res["ok"]:
        raise HTTPException(
            status_code=res.get("status_code") or status.HTTP_502_BAD_GATEWAY,
            detail=res.get("error") or "QR code unavailable for this session",
        )
    return res["data"]


@router.post("/sessions/{session_id}/start")
async def openwa_start_session(
    session_id: str,
    admin: User = Depends(require_roles(OPS_ROLES)),
):
    _ensure_dev_or_enabled()
    return await OpenWAClient().start_session(session_id)


@router.post("/sessions/{session_id}/stop")
async def openwa_stop_session(
    session_id: str,
    admin: User = Depends(require_roles(OPS_ROLES)),
):
    _ensure_dev_or_enabled()
    return await OpenWAClient().stop_session(session_id)


@router.delete("/sessions/{session_id}")
async def openwa_delete_session(
    session_id: str,
    admin: User = Depends(require_roles(OPS_ROLES)),
):
    _ensure_dev_or_enabled()
    return await OpenWAClient().delete_session(session_id)


@router.post("/sessions/{session_id}/webhook")
async def openwa_register_webhook(
    session_id: str,
    payload: OpenWAWebhookRegister,
    admin: User = Depends(require_roles(OPS_ROLES)),
):
    _ensure_dev_or_enabled()
    res = await OpenWAClient().register_webhook(
        webhook_url=payload.url,
        events=payload.events,
        session_id=session_id,
    )
    if not res["ok"]:
        raise HTTPException(
            status_code=res.get("status_code") or status.HTTP_502_BAD_GATEWAY,
            detail=res.get("error") or "Failed to register OpenWA webhook",
        )
    return res["data"]


@router.post("/send-text")
async def openwa_send_text(
    payload: OpenWASendText,
    admin: User = Depends(require_roles(OPS_ROLES)),
):
    _ensure_dev_or_enabled()
    res = await OpenWAClient().send_text(
        to_phone=payload.to_phone,
        message=payload.message,
        session_id=payload.session_id,
    )
    if not res["ok"]:
        raise HTTPException(
            status_code=res.get("status_code") or status.HTTP_502_BAD_GATEWAY,
            detail=res.get("error") or "Failed to send WhatsApp text via OpenWA",
        )
    return res["data"]


@router.post("/send-media")
async def openwa_send_media(
    payload: OpenWASendMedia,
    admin: User = Depends(require_roles(OPS_ROLES)),
):
    _ensure_dev_or_enabled()
    res = await OpenWAClient().send_media(
        to_phone=payload.to_phone,
        media_url=payload.media_url,
        caption=payload.caption,
        media_type=payload.media_type,
        session_id=payload.session_id,
    )
    if not res["ok"]:
        raise HTTPException(
            status_code=res.get("status_code") or status.HTTP_502_BAD_GATEWAY,
            detail=res.get("error") or "Failed to send WhatsApp media via OpenWA",
        )
    return res["data"]
