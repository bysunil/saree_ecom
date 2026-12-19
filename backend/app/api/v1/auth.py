import hashlib
import json
import secrets
from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.database import get_db
from app.core.redis_client import get_redis
from app.core.security import create_access_token, hash_password, verify_password
from app.models import Address, User, UserRole, WacrmSettings
from app.schemas import (
    AddressCreate,
    AddressOut,
    LoginRequest,
    OtpLoginRequest,
    RegisterRequest,
    ReverseOtpInitRequest,
    ReverseOtpLoginRequest,
    SendOtpRequest,
    TokenResponse,
    UserOut,
)
from app.services.wacrm_client import WacrmClient

router = APIRouter(tags=["auth"])
settings = get_settings()


def _otp_hash(phone: str, otp: str) -> str:
    return hashlib.sha256(f"{phone}:{otp}".encode("utf-8")).hexdigest()


async def _configured_wacrm_client(db: AsyncSession) -> WacrmClient:
    client = WacrmClient()
    row = (await db.execute(select(WacrmSettings).limit(1))).scalar_one_or_none()
    if row is not None:
        client.base_url = row.base_url.rstrip("/")
        if row.api_key:
            client.api_key = row.api_key
    return client


async def _verify_and_consume_otp(phone: str, purpose: str, otp: str) -> None:
    redis = await get_redis()
    otp_key = f"otp:{purpose}:{phone}"
    attempts_key = f"otp:{purpose}:attempts:{phone}"
    stored_hash = await redis.get(otp_key)
    if not stored_hash:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP expired or not requested. Please request a new OTP.",
        )

    attempts = await redis.incr(attempts_key)
    if attempts > 5:
        await redis.delete(otp_key, attempts_key)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many invalid OTP attempts. Please request a new OTP.",
        )

    if not secrets.compare_digest(stored_hash, _otp_hash(phone, otp.strip())):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid WhatsApp OTP",
        )

    await redis.delete(otp_key, attempts_key, f"otp:{purpose}:cooldown:{phone}")


def _digits_only(phone: str) -> str:
    return "".join(ch for ch in phone if ch.isdigit())


def _phones_match(a: str, b: str) -> bool:
    da, db = _digits_only(a), _digits_only(b)
    if not da or not db:
        return False
    if da == db:
        return True
    if len(da) >= 10 and len(db) >= 10:
        return da[-10:] == db[-10:]
    return False


async def _verify_and_consume_reverse_otp(phone: str, purpose: str, challenge_id: str) -> None:
    redis = await get_redis()
    key = f"reverse_otp:challenge:{challenge_id}"
    raw = await redis.get(key)
    if not raw:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="WhatsApp verification expired or not found. Please try again.",
        )
    data = json.loads(raw)
    if data.get("purpose") != purpose or not _phones_match(phone, data.get("phone", "")):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="WhatsApp verification does not match this phone number.",
        )
    if not data.get("verified"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="WhatsApp message not received yet. Please send the verification message on WhatsApp.",
        )
    code = data.get("code")
    await redis.delete(key)
    if code:
        await redis.delete(f"reverse_otp:code:{code}")


@router.post("/auth/reverse-otp/init")
async def init_reverse_otp(
    payload: ReverseOtpInitRequest,
    db: AsyncSession = Depends(get_db),
):
    phone = payload.phone.strip()
    if payload.purpose == "login":
        user = (
            await db.execute(select(User).where(User.phone == phone))
        ).scalar_one_or_none()
        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No account found with this phone number",
            )
        if not user.is_active:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")
    else:
        existing = (
            await db.execute(select(User).where(User.phone == phone))
        ).scalar_one_or_none()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this phone number already exists",
            )

    redis = await get_redis()
    challenge_id = secrets.token_urlsafe(16)
    verify_code = f"KLY-{secrets.token_hex(3).upper()}"
    ttl = 300

    record = {
        "phone": phone,
        "phone_digits": _digits_only(phone),
        "purpose": payload.purpose,
        "code": verify_code,
        "verified": False,
    }
    await redis.set(f"reverse_otp:challenge:{challenge_id}", json.dumps(record), ex=ttl)
    await redis.set(f"reverse_otp:code:{verify_code}", challenge_id, ex=ttl)

    wa_number = _digits_only(settings.WHATSAPP_BUSINESS_NUMBER)
    prefill = f"Verify Kalyani Heritage {payload.purpose}: {verify_code}"
    whatsapp_url = f"https://wa.me/{wa_number}?text={quote(prefill)}"

    return {
        "challenge_id": challenge_id,
        "verify_code": verify_code,
        "whatsapp_url": whatsapp_url,
        "business_number": wa_number,
        "expires_in_seconds": ttl,
    }


@router.get("/auth/reverse-otp/status")
async def get_reverse_otp_status(challenge_id: str = Query(min_length=8, max_length=64)):
    redis = await get_redis()
    key = f"reverse_otp:challenge:{challenge_id}"
    raw = await redis.get(key)
    if not raw:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Verification session expired")
    data = json.loads(raw)
    ttl = await redis.ttl(key)
    return {
        "verified": bool(data.get("verified")),
        "expires_in_seconds": max(0, ttl if ttl is not None else 0),
    }


@router.post("/auth/reverse-otp/dev-verify")
async def dev_verify_reverse_otp(challenge_id: str = Query(min_length=8, max_length=64)):
    if settings.ENVIRONMENT != "development":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    redis = await get_redis()
    key = f"reverse_otp:challenge:{challenge_id}"
    raw = await redis.get(key)
    if not raw:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Verification session expired")
    data = json.loads(raw)
    data["verified"] = True
    ttl = await redis.ttl(key)
    await redis.set(key, json.dumps(data), ex=max(30, ttl if ttl and ttl > 0 else 300))
    return {"verified": True}


@router.post("/auth/login-reverse-otp", response_model=TokenResponse)
async def login_with_reverse_otp(
    payload: ReverseOtpLoginRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    phone = payload.phone.strip()
    user = (
        await db.execute(select(User).where(User.phone == phone))
    ).scalar_one_or_none()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account found with this phone number",
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")

    await _verify_and_consume_reverse_otp(phone, "login", payload.challenge_id)

    token = create_access_token(str(user.id), user.role.value)
    response.set_cookie(
        key=settings.COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=settings.COOKIE_SECURE,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/auth/send-otp")
async def send_signup_otp(
    payload: SendOtpRequest,
    db: AsyncSession = Depends(get_db),
):
    phone = payload.phone.strip()
    existing = (
        await db.execute(select(User).where(User.phone == phone))
    ).scalar_one_or_none()
    if payload.purpose == "signup" and existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this phone number already exists",
        )
    if payload.purpose == "login":
        if not existing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No account found with this phone number",
            )
        if not existing.is_active:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")

    redis = await get_redis()
    cooldown_key = f"otp:{payload.purpose}:cooldown:{phone}"
    if await redis.get(cooldown_key):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Please wait 60 seconds before requesting another OTP",
        )

    otp = f"{secrets.randbelow(900000) + 100000}"
    await redis.set(f"otp:{payload.purpose}:{phone}", _otp_hash(phone, otp), ex=300)
    await redis.set(f"otp:{payload.purpose}:attempts:{phone}", "0", ex=300)
    await redis.set(cooldown_key, "1", ex=60)

    template_name = "signup_otp" if payload.purpose == "signup" else "login_otp"
    wacrm = await _configured_wacrm_client(db)
    sent = await wacrm.send_template(
        phone=phone,
        template_name=template_name,
        variables={"otp": otp, "ttl_minutes": 5},
    )
    if not sent:
        await redis.delete(cooldown_key)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not deliver WhatsApp OTP via wacrm",
        )

    return {"message": "OTP sent to WhatsApp", "expires_in_seconds": 300}


@router.post("/auth/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    phone = payload.phone.strip()
    existing = (
        await db.execute(
            select(User).where(or_(User.email == payload.email, User.phone == phone))
        )
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email or phone already exists",
        )

    if payload.challenge_id:
        await _verify_and_consume_reverse_otp(phone, "signup", payload.challenge_id)
    elif payload.otp:
        await _verify_and_consume_otp(phone, "signup", payload.otp)
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please complete WhatsApp verification or enter OTP.",
        )

    user = User(
        full_name=payload.full_name,
        phone=phone,
        email=payload.email,
        password_hash=hash_password(payload.password),
        role=UserRole.CUSTOMER,
        gstin=payload.gstin,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    # Best-effort sync of verified contact into wacrm
    try:
        wacrm = await _configured_wacrm_client(db)
        contact_id = await wacrm.upsert_contact(
            full_name=user.full_name, phone=user.phone, email=user.email
        )
        if contact_id:
            user.wacrm_contact_id = contact_id
            await db.commit()
    except Exception:
        pass

    token = create_access_token(str(user.id), user.role.value)
    response.set_cookie(
        key=settings.COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=settings.COOKIE_SECURE,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/auth/login-otp", response_model=TokenResponse)
async def login_with_otp(
    payload: OtpLoginRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    phone = payload.phone.strip()
    user = (
        await db.execute(select(User).where(User.phone == phone))
    ).scalar_one_or_none()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account found with this phone number",
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")

    await _verify_and_consume_otp(phone, "login", payload.otp)

    token = create_access_token(str(user.id), user.role.value)
    response.set_cookie(
        key=settings.COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=settings.COOKIE_SECURE,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/auth/login", response_model=TokenResponse)
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    email_norm = payload.email.strip().lower()
    client_ip = request.client.host if request.client else "unknown"
    fail_email_key = f"login:fail:email:{email_norm}"
    fail_ip_key = f"login:fail:ip:{client_ip}"

    redis = None
    try:
        redis = await get_redis()
        email_fails = int(await redis.get(fail_email_key) or 0)
        ip_fails = int(await redis.get(fail_ip_key) or 0)
        if email_fails >= 10 or ip_fails >= 25:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many failed login attempts. Please wait 5 minutes and try again.",
            )
    except HTTPException:
        raise
    except Exception:
        redis = None

    user = (
        await db.execute(select(User).where(User.email == payload.email))
    ).scalar_one_or_none()
    if not user or not verify_password(payload.password, user.password_hash):
        if redis:
            try:
                e_cnt = await redis.incr(fail_email_key)
                if e_cnt == 1:
                    await redis.expire(fail_email_key, 300)
                i_cnt = await redis.incr(fail_ip_key)
                if i_cnt == 1:
                    await redis.expire(fail_ip_key, 300)
            except Exception:
                pass
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")

    if redis:
        try:
            await redis.delete(fail_email_key)
        except Exception:
            pass

    token = create_access_token(str(user.id), user.role.value)
    response.set_cookie(
        key=settings.COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=settings.COOKIE_SECURE,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie(settings.COOKIE_NAME)
    return {"message": "Logged out"}


@router.get("/auth/me", response_model=UserOut)
async def get_me(user: User = Depends(get_current_user)):
    return user


@router.get("/addresses", response_model=list[AddressOut])
async def list_addresses(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Address).where(Address.user_id == user.id)
    return (await db.execute(stmt)).scalars().all()


@router.post("/addresses", response_model=AddressOut, status_code=status.HTTP_201_CREATED)
async def create_address(
    payload: AddressCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if payload.is_default:
        existing_defaults = (
            await db.execute(
                select(Address).where(Address.user_id == user.id, Address.is_default.is_(True))
            )
        ).scalars().all()
        for addr in existing_defaults:
            addr.is_default = False

    address = Address(user_id=user.id, **payload.model_dump())
    db.add(address)
    await db.commit()
    await db.refresh(address)
    return address


@router.put("/addresses/{address_id}", response_model=AddressOut)
async def update_address(
    address_id: UUID,
    payload: AddressCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    address = (
        await db.execute(
            select(Address).where(Address.id == address_id, Address.user_id == user.id)
        )
    ).scalar_one_or_none()
    if not address:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Address not found")

    if payload.is_default:
        existing_defaults = (
            await db.execute(
                select(Address).where(
                    Address.user_id == user.id,
                    Address.is_default.is_(True),
                    Address.id != address_id,
                )
            )
        ).scalars().all()
        for addr in existing_defaults:
            addr.is_default = False

    for field, val in payload.model_dump().items():
        setattr(address, field, val)

    await db.commit()
    await db.refresh(address)
    return address


@router.delete("/addresses/{address_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_address(
    address_id: UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    address = (
        await db.execute(
            select(Address).where(Address.id == address_id, Address.user_id == user.id)
        )
    ).scalar_one_or_none()
    if not address:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Address not found")
    await db.delete(address)
    await db.commit()
