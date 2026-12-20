import logging
from typing import Any, Optional
from uuid import UUID

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AdminAuditLog

logger = logging.getLogger(__name__)


async def log_admin_action(
    db: AsyncSession,
    *,
    admin_id: UUID,
    action: str,
    target_type: str,
    target_id: Optional[str] = None,
    details: Optional[dict[str, Any]] = None,
    request: Optional[Request] = None,
) -> None:
    ip_address: Optional[str] = None
    if request is not None:
        forwarded = request.headers.get("x-forwarded-for")
        ip_address = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else None)

    entry = AdminAuditLog(
        admin_id=admin_id,
        action=action,
        target_type=target_type,
        target_id=target_id,
        details=details or {},
        ip_address=ip_address,
    )
    db.add(entry)
    logger.info(
        "ADMIN_AUDIT action=%s admin=%s target=%s:%s ip=%s",
        action,
        admin_id,
        target_type,
        target_id or "-",
        ip_address or "-",
    )
