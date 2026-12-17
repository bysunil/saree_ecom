import asyncio
import json
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, WebSocket, WebSocketDisconnect, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user, require_roles
from app.core.config import get_settings
from app.core.database import AsyncSessionLocal, get_db
from app.core.security import decode_access_token
from app.models import (
    BespokeMessage,
    BespokeQuote,
    BespokeRequest,
    BespokeStatus,
    User,
    UserRole,
    Weaver,
)
from app.schemas import BespokeQuoteCreate, BespokeRequestCreate
from app.services.email_service import send_bespoke_link_email
from app.services.razorpay_client import RazorpayService
from app.services.wacrm_client import WacrmClient
from app.workers.tasks import sync_bespoke_to_wacrm

router = APIRouter(tags=["bespoke"])
ADMIN_ROLES = (UserRole.DESIGNER, UserRole.OPS_ADMIN, UserRole.SUPER_ADMIN)


class CallRescheduleIn(BaseModel):
    scheduled_call_at: datetime
    call_slot_label: str


class AdminCallUpdateIn(BaseModel):
    call_status: str  # REQUESTED | CONFIRMED | COMPLETED | RESCHEDULED
    scheduled_call_at: Optional[datetime] = None
    call_slot_label: Optional[str] = None


@router.post("/bespoke/requests", status_code=status.HTTP_201_CREATED)
async def create_bespoke_request(
    payload: BespokeRequestCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    req_num = f"BSP-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:5].upper()}"
    req = BespokeRequest(
        request_number=req_num,
        user_id=user.id,
        source_product_id=payload.source_product_id,
        occasion=payload.occasion,
        preferred_fabric=payload.preferred_fabric,
        color_palette=payload.color_palette,
        budget_range=payload.budget_range,
        target_date=payload.target_date,
        scheduled_call_at=payload.scheduled_call_at,
        call_slot_label=payload.call_slot_label,
        call_status="REQUESTED" if payload.scheduled_call_at else "UNSCHEDULED",
        notes=payload.notes,
        reference_images=payload.reference_images,
        status=BespokeStatus.NEW_INQUIRY,
    )
    db.add(req)
    await db.commit()
    await db.refresh(req)

    # Queue Celery task to sync Contact + Deal in wacrm; fall back inline if broker unavailable
    try:
        sync_bespoke_to_wacrm.delay(str(req.id))
    except Exception:
        wacrm = WacrmClient()
        contact_id = await wacrm.upsert_contact(user.full_name, user.phone, user.email)
        if contact_id:
            req.wacrm_contact_id = contact_id
            deal_id = await wacrm.create_deal(
                contact_id=contact_id,
                title=f"Bespoke {req_num} - {payload.occasion}",
                stage=BespokeStatus.NEW_INQUIRY.value,
            )
            if deal_id:
                req.wacrm_deal_id = deal_id
            await db.commit()

    return {
        "id": str(req.id),
        "request_number": req.request_number,
        "status": req.status.value,
        "scheduled_call_at": req.scheduled_call_at.isoformat() if req.scheduled_call_at else None,
        "call_slot_label": req.call_slot_label,
        "call_status": req.call_status,
        "wacrm_deal_id": req.wacrm_deal_id,
    }


@router.patch("/bespoke/requests/{request_id}/reschedule")
async def reschedule_my_call(
    request_id: UUID,
    payload: CallRescheduleIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    req = (
        await db.execute(
            select(BespokeRequest).where(
                BespokeRequest.id == request_id, BespokeRequest.user_id == user.id
            )
        )
    ).scalar_one_or_none()
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Consultation not found")

    req.scheduled_call_at = payload.scheduled_call_at
    req.call_slot_label = payload.call_slot_label
    req.call_status = "RESCHEDULED"
    await db.commit()
    return {
        "id": str(req.id),
        "scheduled_call_at": req.scheduled_call_at.isoformat(),
        "call_slot_label": req.call_slot_label,
        "call_status": req.call_status,
    }


@router.get("/bespoke/requests")
async def list_my_bespoke_requests(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(BespokeRequest)
        .options(selectinload(BespokeRequest.quote))
        .where(BespokeRequest.user_id == user.id)
        .order_by(BespokeRequest.created_at.desc())
    )
    reqs = (await db.execute(stmt)).scalars().all()
    return [_serialize_bespoke(r) for r in reqs]


@router.get("/admin/bespoke")
async def admin_list_bespoke(
    admin: User = Depends(require_roles(ADMIN_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(BespokeRequest)
        .options(selectinload(BespokeRequest.user), selectinload(BespokeRequest.quote))
        .order_by(BespokeRequest.created_at.desc())
    )
    reqs = (await db.execute(stmt)).scalars().all()
    return [_serialize_bespoke(r, include_user=True) for r in reqs]


@router.post("/admin/bespoke/{request_id}/quote")
async def admin_create_bespoke_quote(
    request_id: UUID,
    payload: BespokeQuoteCreate,
    admin: User = Depends(require_roles(ADMIN_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(BespokeRequest)
        .options(selectinload(BespokeRequest.user), selectinload(BespokeRequest.quote))
        .where(BespokeRequest.id == request_id)
    )
    req = (await db.execute(stmt)).scalar_one_or_none()
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bespoke request not found")

    weaver = (await db.execute(select(Weaver).where(Weaver.id == payload.assigned_weaver_id))).scalar_one_or_none()
    if not weaver:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Weaver not found")

    if payload.custom_advance_amount >= payload.total_price:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Custom advance amount must be less than total price",
        )

    balance_amount = Decimal(str(payload.total_price)) - Decimal(str(payload.custom_advance_amount))

    rzp = RazorpayService()
    plink = rzp.create_payment_link(
        amount_inr=payload.custom_advance_amount,
        description=f"Bespoke Advance for {req.request_number}",
        customer_name=req.user.full_name,
        customer_phone=req.user.phone,
        customer_email=req.user.email,
        reference_id=f"{req.request_number}-ADV",
    )

    if req.quote:
        quote = req.quote
        quote.assigned_weaver_id = payload.assigned_weaver_id
        quote.final_specs_text = payload.final_specs_text
        quote.addons_included = payload.addons_included
        quote.total_price = payload.total_price
        quote.weaver_cost_price = payload.weaver_cost_price
        quote.custom_advance_amount = payload.custom_advance_amount
        quote.balance_amount = balance_amount
        quote.advance_payment_link_id = plink["id"]
        quote.estimated_dispatch_date = payload.estimated_dispatch_date
    else:
        quote = BespokeQuote(
            bespoke_request_id=req.id,
            assigned_weaver_id=payload.assigned_weaver_id,
            final_specs_text=payload.final_specs_text,
            addons_included=payload.addons_included,
            total_price=payload.total_price,
            weaver_cost_price=payload.weaver_cost_price,
            custom_advance_amount=payload.custom_advance_amount,
            balance_amount=balance_amount,
            advance_payment_link_id=plink["id"],
            estimated_dispatch_date=payload.estimated_dispatch_date,
        )
        db.add(quote)

    req.status = BespokeStatus.QUOTE_SENT
    await db.commit()

    wacrm = WacrmClient()
    await wacrm.send_template(
        phone=req.user.phone,
        template_name="bespoke_quote_ready",
        variables={
            "request_number": req.request_number,
            "total_price": str(payload.total_price),
            "advance_amount": str(payload.custom_advance_amount),
            "payment_url": plink.get("short_url", ""),
        },
    )
    await send_bespoke_link_email(
        to_email=req.user.email,
        customer_name=req.user.full_name,
        request_number=req.request_number,
        stage_label="Quote Ready (Advance)",
        amount=str(payload.custom_advance_amount),
        payment_url=plink.get("short_url"),
    )

    return {
        "request_number": req.request_number,
        "status": req.status.value,
        "advance_payment_link_id": plink["id"],
        "advance_payment_url": plink.get("short_url"),
        "balance_amount": float(balance_amount),
    }


@router.post("/admin/bespoke/{request_id}/request-balance")
async def admin_request_bespoke_balance(
    request_id: UUID,
    admin: User = Depends(require_roles(ADMIN_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(BespokeRequest)
        .options(selectinload(BespokeRequest.user), selectinload(BespokeRequest.quote))
        .where(BespokeRequest.id == request_id)
    )
    req = (await db.execute(stmt)).scalar_one_or_none()
    if not req or not req.quote:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bespoke quote not found")

    rzp = RazorpayService()
    plink = rzp.create_payment_link(
        amount_inr=req.quote.balance_amount,
        description=f"Bespoke Balance Payment for {req.request_number}",
        customer_name=req.user.full_name,
        customer_phone=req.user.phone,
        customer_email=req.user.email,
        reference_id=f"{req.request_number}-BAL",
    )
    req.quote.balance_payment_link_id = plink["id"]
    req.status = BespokeStatus.BALANCE_PENDING
    await db.commit()

    wacrm = WacrmClient()
    await wacrm.send_template(
        phone=req.user.phone,
        template_name="bespoke_balance_due",
        variables={
            "request_number": req.request_number,
            "balance_amount": str(req.quote.balance_amount),
            "payment_url": plink.get("short_url", ""),
        },
    )
    await send_bespoke_link_email(
        to_email=req.user.email,
        customer_name=req.user.full_name,
        request_number=req.request_number,
        stage_label="Balance Due",
        amount=str(req.quote.balance_amount),
        payment_url=plink.get("short_url"),
    )

    return {
        "request_number": req.request_number,
        "status": req.status.value,
        "balance_payment_link_id": plink["id"],
        "balance_payment_url": plink.get("short_url"),
    }


@router.patch("/admin/bespoke/{request_id}/status")
async def admin_update_bespoke_status(
    request_id: UUID,
    status_value: BespokeStatus,
    admin: User = Depends(require_roles(ADMIN_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    req = (await db.execute(select(BespokeRequest).where(BespokeRequest.id == request_id))).scalar_one_or_none()
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bespoke request not found")
    req.status = status_value
    await db.commit()
    return {"id": str(req.id), "status": req.status.value}


@router.patch("/admin/bespoke/{request_id}/call")
async def admin_update_call_schedule(
    request_id: UUID,
    payload: AdminCallUpdateIn,
    admin: User = Depends(require_roles(ADMIN_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    req = (await db.execute(select(BespokeRequest).where(BespokeRequest.id == request_id))).scalar_one_or_none()
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bespoke request not found")

    req.call_status = payload.call_status.upper()
    if payload.scheduled_call_at is not None:
        req.scheduled_call_at = payload.scheduled_call_at
    if payload.call_slot_label is not None:
        req.call_slot_label = payload.call_slot_label
    await db.commit()
    return {
        "id": str(req.id),
        "call_status": req.call_status,
        "scheduled_call_at": req.scheduled_call_at.isoformat() if req.scheduled_call_at else None,
        "call_slot_label": req.call_slot_label,
    }


def _serialize_bespoke(r: BespokeRequest, include_user: bool = False) -> dict:
    data = {
        "id": str(r.id),
        "request_number": r.request_number,
        "occasion": r.occasion,
        "preferred_fabric": r.preferred_fabric,
        "color_palette": r.color_palette,
        "budget_range": r.budget_range,
        "target_date": r.target_date.isoformat() if r.target_date else None,
        "scheduled_call_at": r.scheduled_call_at.isoformat() if r.scheduled_call_at else None,
        "call_slot_label": r.call_slot_label,
        "call_status": r.call_status,
        "notes": r.notes,
        "reference_images": r.reference_images,
        "wacrm_contact_id": r.wacrm_contact_id,
        "wacrm_deal_id": r.wacrm_deal_id,
        "status": r.status.value,
        "created_at": r.created_at.isoformat(),
        "quote": (
            {
                "id": str(r.quote.id),
                "assigned_weaver_id": str(r.quote.assigned_weaver_id),
                "final_specs_text": r.quote.final_specs_text,
                "addons_included": r.quote.addons_included,
                "total_price": float(r.quote.total_price),
                "custom_advance_amount": float(r.quote.custom_advance_amount),
                "balance_amount": float(r.quote.balance_amount),
                "advance_paid_at": r.quote.advance_paid_at.isoformat() if r.quote.advance_paid_at else None,
                "balance_paid_at": r.quote.balance_paid_at.isoformat() if r.quote.balance_paid_at else None,
            }
            if r.quote
            else None
        ),
    }
    if include_user and r.user:
        data["customer"] = {
            "id": str(r.user.id),
            "full_name": r.user.full_name,
            "phone": r.user.phone,
            "email": r.user.email,
        }
    return data


# --- In-App Atelier Chat & WebRTC Video Call Room ---
_call_rooms: dict[str, list[tuple[WebSocket, str, str, str]]] = {}
_sse_rooms: dict[str, list[tuple[asyncio.Queue[str], str, str, str]]] = {}


def _room_peer_count(room_id: str) -> int:
    return len(_call_rooms.get(room_id, [])) + len(_sse_rooms.get(room_id, []))


MAX_BESPOKE_REFERENCE_MEDIA = 6


class BespokeMessageIn(BaseModel):
    content: str = Field(min_length=1, max_length=2000)


class BespokeNotesIn(BaseModel):
    notes: str = Field(max_length=5000)
    reference_images: Optional[list[str]] = Field(
        default=None, max_length=MAX_BESPOKE_REFERENCE_MEDIA
    )


def _serialize_message(m: BespokeMessage) -> dict:
    return {
        "id": str(m.id),
        "bespoke_request_id": str(m.bespoke_request_id),
        "sender_id": str(m.sender_id),
        "sender_name": m.sender_name,
        "sender_role": m.sender_role,
        "content": m.content,
        "created_at": m.created_at.isoformat(),
    }


async def _load_authorized_bespoke(
    request_id: UUID, user: User, db: AsyncSession
) -> BespokeRequest:
    req = (
        await db.execute(
            select(BespokeRequest)
            .where(BespokeRequest.id == request_id)
            .options(selectinload(BespokeRequest.quote), selectinload(BespokeRequest.user))
        )
    ).scalar_one_or_none()
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bespoke request not found")
    if req.user_id != user.id and user.role not in ADMIN_ROLES:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this consultation")
    return req


class BespokeSignalIn(BaseModel):
    model_config = ConfigDict(extra="allow")

    type: str = Field(min_length=1, max_length=64)
    client_id: Optional[str] = Field(default=None, max_length=128)


_SIGNAL_TYPES = {
    "video_join",
    "video_leave",
    "video_offer",
    "video_answer",
    "ice_candidate",
}


async def _broadcast_room(
    room_id: str,
    payload: dict,
    exclude: Optional[WebSocket] = None,
    exclude_queue: Optional[asyncio.Queue[str]] = None,
) -> None:
    peers = list(_call_rooms.get(room_id, []))
    dead: list[WebSocket] = []
    text = json.dumps(payload)
    for ws, _, _, _ in peers:
        if exclude is not None and ws is exclude:
            continue
        try:
            await ws.send_text(text)
        except Exception:
            dead.append(ws)
    if dead and room_id in _call_rooms:
        _call_rooms[room_id] = [item for item in _call_rooms[room_id] if item[0] not in dead]

    sse_peers = list(_sse_rooms.get(room_id, []))
    dead_queues: list[asyncio.Queue[str]] = []
    for queue, _, _, _ in sse_peers:
        if exclude_queue is not None and queue is exclude_queue:
            continue
        try:
            queue.put_nowait(text)
        except Exception:
            dead_queues.append(queue)
    if dead_queues and room_id in _sse_rooms:
        _sse_rooms[room_id] = [item for item in _sse_rooms[room_id] if item[0] not in dead_queues]


@router.get("/bespoke/requests/{request_id}")
async def get_bespoke_request_detail(
    request_id: UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    req = await _load_authorized_bespoke(request_id, user, db)
    return _serialize_bespoke(req, include_user=True)


@router.patch("/bespoke/requests/{request_id}/notes")
async def update_bespoke_notes(
    request_id: UUID,
    payload: BespokeNotesIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    req = await _load_authorized_bespoke(request_id, user, db)
    req.notes = payload.notes
    if payload.reference_images is not None:
        if len(payload.reference_images) > MAX_BESPOKE_REFERENCE_MEDIA:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Maximum {MAX_BESPOKE_REFERENCE_MEDIA} reference photos/videos allowed",
            )
        req.reference_images = payload.reference_images
    await db.commit()
    await _broadcast_room(
        str(request_id),
        {
            "type": "notes_updated",
            "notes": req.notes,
            "reference_images": req.reference_images,
            "updated_by": user.full_name,
        },
    )
    return {
        "id": str(req.id),
        "notes": req.notes,
        "reference_images": req.reference_images,
    }


@router.get("/bespoke/requests/{request_id}/messages")
async def list_bespoke_messages(
    request_id: UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _load_authorized_bespoke(request_id, user, db)
    rows = (
        await db.execute(
            select(BespokeMessage)
            .where(BespokeMessage.bespoke_request_id == request_id)
            .order_by(BespokeMessage.created_at.asc())
        )
    ).scalars().all()
    return [_serialize_message(m) for m in rows]


@router.post("/bespoke/requests/{request_id}/messages", status_code=status.HTTP_201_CREATED)
async def post_bespoke_message(
    request_id: UUID,
    payload: BespokeMessageIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _load_authorized_bespoke(request_id, user, db)
    msg = BespokeMessage(
        bespoke_request_id=request_id,
        sender_id=user.id,
        sender_name=user.full_name,
        sender_role=user.role.value,
        content=payload.content.strip(),
    )
    db.add(msg)
    await db.commit()
    await db.refresh(msg)
    serialized = _serialize_message(msg)
    await _broadcast_room(str(request_id), {"type": "chat", "message": serialized})
    return serialized


@router.post("/bespoke/requests/{request_id}/signal")
async def post_bespoke_signal(
    request_id: UUID,
    payload: BespokeSignalIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if payload.type not in _SIGNAL_TYPES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported signal type")
    await _load_authorized_bespoke(request_id, user, db)
    data: dict[str, Any] = payload.model_dump(exclude_none=True)
    data["sender_id"] = str(user.id)
    data["sender_name"] = user.full_name
    data["sender_role"] = user.role.value
    await _broadcast_room(str(request_id), data)
    return {"ok": True}


@router.get("/bespoke/requests/{request_id}/events")
async def bespoke_call_events_sse(
    request_id: UUID,
    request: Request,
    token: Optional[str] = Query(default=None),
):
    cfg = get_settings()
    raw_token = token or request.cookies.get(cfg.COOKIE_NAME)
    payload = decode_access_token(raw_token) if raw_token else None
    if not payload or "sub" not in payload:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")

    try:
        user_id = UUID(str(payload["sub"]))
    except ValueError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")

    async with AsyncSessionLocal() as db:
        user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        if not user or not user.is_active:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Inactive user")
        req = (
            await db.execute(select(BespokeRequest).where(BespokeRequest.id == request_id))
        ).scalar_one_or_none()
        if not req or (req.user_id != user.id and user.role not in ADMIN_ROLES):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    room_id = str(request_id)
    queue: asyncio.Queue[str] = asyncio.Queue(maxsize=256)
    sse_room = _sse_rooms.setdefault(room_id, [])
    sse_room.append((queue, str(user.id), user.full_name, user.role.value))

    await _broadcast_room(
        room_id,
        {
            "type": "presence",
            "event": "joined",
            "user_id": str(user.id),
            "user_name": user.full_name,
            "user_role": user.role.value,
            "peers": _room_peer_count(room_id),
        },
    )

    async def event_stream():
        try:
            yield f"data: {json.dumps({'type': 'presence', 'event': 'connected', 'peers': _room_peer_count(room_id)})}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    msg_text = await asyncio.wait_for(queue.get(), timeout=15.0)
                    yield f"data: {msg_text}\n\n"
                except asyncio.TimeoutError:
                    yield ": ping\n\n"
        finally:
            if room_id in _sse_rooms:
                _sse_rooms[room_id] = [item for item in _sse_rooms[room_id] if item[0] is not queue]
                if len(_sse_rooms[room_id]) == 0:
                    _sse_rooms.pop(room_id, None)
            if _room_peer_count(room_id) > 0:
                await _broadcast_room(
                    room_id,
                    {
                        "type": "presence",
                        "event": "left",
                        "user_id": str(user.id),
                        "user_name": user.full_name,
                        "peers": _room_peer_count(room_id),
                    },
                )

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.websocket("/ws/calls/{request_id}")
async def bespoke_call_websocket(websocket: WebSocket, request_id: UUID):
    cfg = get_settings()
    token = websocket.query_params.get("token") or websocket.cookies.get(cfg.COOKIE_NAME)
    payload = decode_access_token(token) if token else None
    if not payload or "sub" not in payload:
        await websocket.close(code=4401)
        return

    try:
        user_id = UUID(str(payload["sub"]))
    except ValueError:
        await websocket.close(code=4401)
        return

    async with AsyncSessionLocal() as db:
        user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        if not user or not user.is_active:
            await websocket.close(code=4401)
            return
        req = (
            await db.execute(select(BespokeRequest).where(BespokeRequest.id == request_id))
        ).scalar_one_or_none()
        if not req or (req.user_id != user.id and user.role not in ADMIN_ROLES):
            await websocket.close(code=4403)
            return

    await websocket.accept()
    room_id = str(request_id)
    room = _call_rooms.setdefault(room_id, [])
    room.append((websocket, str(user.id), user.full_name, user.role.value))

    await _broadcast_room(
        room_id,
        {
            "type": "presence",
            "event": "joined",
            "user_id": str(user.id),
            "user_name": user.full_name,
            "user_role": user.role.value,
            "peers": _room_peer_count(room_id),
        },
    )

    try:
        while True:
            raw = await websocket.receive_text()
            data = json.loads(raw)
            msg_type = data.get("type")

            if msg_type == "chat":
                content = str(data.get("content", "")).strip()
                if not content:
                    continue
                async with AsyncSessionLocal() as db:
                    msg = BespokeMessage(
                        bespoke_request_id=request_id,
                        sender_id=user.id,
                        sender_name=user.full_name,
                        sender_role=user.role.value,
                        content=content[:2000],
                    )
                    db.add(msg)
                    await db.commit()
                    await db.refresh(msg)
                    serialized = _serialize_message(msg)
                await _broadcast_room(room_id, {"type": "chat", "message": serialized})
            elif msg_type in (
                "video_join",
                "video_leave",
                "video_offer",
                "video_answer",
                "ice_candidate",
            ):
                data["sender_id"] = str(user.id)
                data["sender_name"] = user.full_name
                data["sender_role"] = user.role.value
                await _broadcast_room(room_id, data, exclude=websocket)
    except WebSocketDisconnect:
        pass
    finally:
        if room_id in _call_rooms:
            _call_rooms[room_id] = [item for item in _call_rooms[room_id] if item[0] is not websocket]
            remaining = len(_call_rooms[room_id])
            if remaining == 0:
                _call_rooms.pop(room_id, None)
            if _room_peer_count(room_id) > 0:
                await _broadcast_room(
                    room_id,
                    {
                        "type": "presence",
                        "event": "left",
                        "user_id": str(user.id),
                        "user_name": user.full_name,
                        "peers": _room_peer_count(room_id),
                    },
                )
