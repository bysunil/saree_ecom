import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from jose import JWTError, jwt
from passlib.context import CryptContext

from app.core.config import get_settings
from app.core.redis_client import get_redis

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
settings = get_settings()

# In-memory fallback denylist if Redis is unreachable (e.g., local unit tests)
_fallback_revoked_jtis: dict[str, float] = {}


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def create_access_token(
    subject: str,
    role: str,
    expires_delta: Optional[timedelta] = None,
    token_version: int = 1,
) -> str:
    now = datetime.now(timezone.utc)
    expire = now + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode: dict[str, Any] = {
        "sub": subject,
        "role": role,
        "jti": str(uuid.uuid4()),
        "tv": token_version,
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    return jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> Optional[dict[str, Any]]:
    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        return payload
    except JWTError:
        return None


async def revoke_token_jti(jti: str, exp_timestamp: Optional[int]) -> None:
    """Add a JWT ID (jti) to the denylist until its natural expiry timestamp."""
    if not jti:
        return
    now_ts = int(time.time())
    ttl = max(1, (int(exp_timestamp) - now_ts) if exp_timestamp else settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60)
    try:
        redis = await get_redis()
        await redis.set(f"jwt:denylist:{jti}", "1", ex=ttl)
    except Exception:
        _fallback_revoked_jtis[jti] = time.time() + ttl


async def is_token_jti_revoked(jti: Optional[str]) -> bool:
    """Return True if this JWT ID has been explicitly revoked on logout."""
    if not jti:
        return False
    try:
        redis = await get_redis()
        return bool(await redis.get(f"jwt:denylist:{jti}"))
    except Exception:
        exp = _fallback_revoked_jtis.get(jti)
        if exp is None:
            return False
        if time.time() >= exp:
            _fallback_revoked_jtis.pop(jti, None)
            return False
        return True
