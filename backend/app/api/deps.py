import logging
from typing import Iterable, Optional
from uuid import UUID

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import decode_access_token, is_token_jti_revoked
from app.models import User, UserRole

logger = logging.getLogger(__name__)
bearer_scheme = HTTPBearer(auto_error=False)
settings = get_settings()


def _extract_token(
    request: Request, credentials: Optional[HTTPAuthorizationCredentials]
) -> Optional[str]:
    if credentials and credentials.credentials:
        return credentials.credentials
    return request.cookies.get(settings.COOKIE_NAME)


async def get_optional_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> Optional[User]:
    token = _extract_token(request, credentials)
    if not token:
        return None
    payload = decode_access_token(token)
    if not payload or "sub" not in payload:
        return None
    if await is_token_jti_revoked(payload.get("jti")):
        logger.warning("SECURITY_EVENT revoked_jwt_rejected sub=%s", payload.get("sub"))
        return None
    try:
        user_id = UUID(payload["sub"])
    except ValueError:
        return None
    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not user or not user.is_active:
        return None
    token_tv = payload.get("tv")
    if token_tv is not None and int(token_tv) != int(getattr(user, "token_version", 1)):
        logger.warning("SECURITY_EVENT stale_token_version_rejected user=%s", user.id)
        return None
    return user


async def get_current_user(
    user: Optional[User] = Depends(get_optional_user),
) -> User:
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    return user


def require_roles(allowed_roles: Iterable[UserRole]):
    allowed = set(allowed_roles)

    async def _role_checker(request: Request, user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed:
            logger.warning(
                "SECURITY_EVENT forbidden_role user=%s role=%s path=%s",
                user.id,
                user.role.value,
                request.url.path,
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions",
            )
        return user

    return _role_checker
