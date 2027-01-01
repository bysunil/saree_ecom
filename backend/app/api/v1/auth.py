import hashlib
import hmac
import json
import secrets
from datetime import datetime, timezone
from urllib.parse import quote
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import enforce_rate_limit
from app.core.redis_client import get_redis
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    revoke_token_jti,
    verify_password,
)
from app.models import (
    Address,
    BespokeRequest,
    DataPrivacyRequest,
    ParentOrder,
    ProductReview,
    User,
    UserRole,
    WacrmSettings,
    WishlistItem,
)
from app.schemas import (
    AddressCreate,
    AddressOut,
    DataDeletionRequestIn,
    LoginRequest,
    OtpLoginRequest,
    PrivacyPreferencesUpdate,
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


def _cookie_secure() -> bool:
    return bool(settings.COOKIE_SECURE or settings.ENVIRONMENT != "development")


def make_unsubscribe_token(email: str) -> str:
    msg = f"unsubscribe:{email.strip().lower()}".encode("utf-8")
    return hmac.new(settings.JWT_SECRET_KEY.encode("utf-8"), msg, hashlib.sha256).hexdigest()


async def _verify_turnstile_if_enabled(token: str | None, request: Request) -> None:
    if not settings.TURNSTILE_SECRET_KEY:
        return
    if not token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bot verification challenge is required.",
        )
    client_ip = request.client.host if request.client else None
    data = {"secret": settings.TURNSTILE_SECRET_KEY, "response": token}
    if client_ip:
        data["remoteip"] = client_ip
    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.post(
                "https://challenges.cloudflare.com/turnstile/v0/siteverify",
                data=data,
            )
            result = resp.json()
            if not result.get("success"):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Bot verification failed. Please retry.",
                )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Verification service temporarily unavailable.",
        )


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


async def _verify_and_consume_reverse_otp(
    purpose: str, challenge_id: str, expected_phone: str | None = None
) -> str:
    redis = await get_redis()
    key = f"reverse_otp:challenge:{challenge_id}"
    raw = await redis.get(key)
    if not raw:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="WhatsApp verification expired or not found. Please try again.",
        )
    data = json.loads(raw)
    if data.get("purpose") != purpose:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="WhatsApp verification session does not match this action.",
        )
    if not data.get("verified"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="WhatsApp message not received yet. Please send the verification message on WhatsApp.",
        )
    verified_phone = (data.get("phone") or "").strip()
    if not verified_phone:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No verified WhatsApp number found for this session.",
        )
    if expected_phone and not _phones_match(expected_phone, verified_phone):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="WhatsApp verification does not match this phone number.",
        )
    code = data.get("code")
    await redis.delete(key)
    if code:
        await redis.delete(f"reverse_otp:code:{code}")
    return verified_phone


@router.post("/auth/reverse-otp/init")
async def init_reverse_otp(
    payload: ReverseOtpInitRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    await enforce_rate_limit("reverse_otp_init", limit=10, window_seconds=300, request=request)
    phone = (payload.phone or "").strip() or None
    if phone:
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
        "phone_digits": _digits_only(phone) if phone else "",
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
        "phone": data.get("phone") if data.get("verified") else None,
        "expires_in_seconds": max(0, ttl if ttl is not None else 0),
    }


@router.post("/auth/reverse-otp/dev-verify")
async def dev_verify_reverse_otp(
    challenge_id: str = Query(min_length=8, max_length=64),
    phone: str | None = Query(default=None, max_length=15),
):
    if settings.ENVIRONMENT != "development":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    redis = await get_redis()
    key = f"reverse_otp:challenge:{challenge_id}"
    raw = await redis.get(key)
    if not raw:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Verification session expired")
    data = json.loads(raw)
    if not data.get("phone"):
        fallback_phone = (phone or "+919820011223").strip()
        data["phone"] = fallback_phone
        data["phone_digits"] = _digits_only(fallback_phone)
    data["verified"] = True
    ttl = await redis.ttl(key)
    await redis.set(key, json.dumps(data), ex=max(30, ttl if ttl and ttl > 0 else 300))
    return {"verified": True, "phone": data.get("phone")}


@router.post("/auth/login-reverse-otp", response_model=TokenResponse)
async def login_with_reverse_otp(
    payload: ReverseOtpLoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    await enforce_rate_limit("login_reverse_otp", limit=15, window_seconds=300, request=request)
    verified_phone = await _verify_and_consume_reverse_otp(
        "login",
        payload.challenge_id,
        expected_phone=(payload.phone.strip() if payload.phone else None),
    )
    verified_digits = _digits_only(verified_phone)
    user = (
        await db.execute(select(User).where(User.phone == verified_phone))
    ).scalar_one_or_none()
    if not user and len(verified_digits) >= 10:
        suffix = verified_digits[-10:]
        user = (
            await db.execute(select(User).where(User.phone.like(f"%{suffix}")))
        ).scalar_one_or_none()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account found for this WhatsApp number. Please create an account.",
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")

    token = create_access_token(
        str(user.id), user.role.value, token_version=getattr(user, "token_version", 1)
    )
    response.set_cookie(
        key=settings.COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=_cookie_secure(),
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/auth/send-otp")
async def send_signup_otp(
    payload: SendOtpRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    await enforce_rate_limit("send_otp", limit=8, window_seconds=300, request=request)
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
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    await enforce_rate_limit("register", limit=10, window_seconds=600, request=request)
    await _verify_turnstile_if_enabled(payload.turnstile_token, request)

    if not payload.age_confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You must confirm that you are at least 13 years old to create an account.",
        )
    if not payload.terms_accepted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You must accept the Privacy Policy and Terms of Service to register.",
        )

    if payload.challenge_id:
        phone = await _verify_and_consume_reverse_otp("signup", payload.challenge_id)
    elif payload.otp:
        phone = (payload.phone or "").strip()
        if not phone:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Phone number is required for OTP verification.",
            )
        await _verify_and_consume_otp(phone, "signup", payload.otp)
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please complete WhatsApp verification or enter OTP.",
        )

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

    now = datetime.now(timezone.utc)
    user = User(
        full_name=payload.full_name,
        phone=phone,
        email=payload.email,
        password_hash=hash_password(payload.password),
        role=UserRole.CUSTOMER,
        gstin=payload.gstin,
        age_verified=True,
        terms_accepted_at=now,
        privacy_policy_version=settings.POLICY_VERSION,
        marketing_opt_in=bool(payload.marketing_opt_in),
        marketing_opt_in_at=now if payload.marketing_opt_in else None,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    # Best-effort sync of verified contact into wacrm
    try:
        wacrm = await _configured_wacrm_client(db)
        await wacrm.upsert_contact(
            full_name=user.full_name, phone=user.phone, email=user.email
        )
    except Exception:
        pass

    token = create_access_token(
        str(user.id), user.role.value, token_version=getattr(user, "token_version", 1)
    )
    response.set_cookie(
        key=settings.COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=_cookie_secure(),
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

    token = create_access_token(
        str(user.id), user.role.value, token_version=getattr(user, "token_version", 1)
    )
    response.set_cookie(
        key=settings.COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=_cookie_secure(),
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

    token = create_access_token(
        str(user.id), user.role.value, token_version=getattr(user, "token_version", 1)
    )
    response.set_cookie(
        key=settings.COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=_cookie_secure(),
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/auth/logout")
async def logout(request: Request, response: Response):
    auth_header = request.headers.get("authorization", "")
    raw_token = (
        auth_header.split(" ", 1)[1].strip()
        if auth_header.lower().startswith("bearer ")
        else request.cookies.get(settings.COOKIE_NAME)
    )
    if raw_token:
        payload = decode_access_token(raw_token)
        if payload and payload.get("jti"):
            await revoke_token_jti(str(payload["jti"]), payload.get("exp"))
    response.delete_cookie(settings.COOKIE_NAME)
    return {"message": "Logged out and token revoked"}


@router.post("/auth/logout-all")
async def logout_all_devices(
    response: Response,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user.token_version = int(getattr(user, "token_version", 1)) + 1
    await db.commit()
    response.delete_cookie(settings.COOKIE_NAME)
    return {"message": "Signed out from all devices. All previous tokens have been revoked."}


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


# --- Privacy, Data Rights & CAN-SPAM Unsubscribe ---
@router.patch("/auth/privacy/preferences", response_model=UserOut)
async def update_privacy_preferences(
    payload: PrivacyPreferencesUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    user.marketing_opt_in = payload.marketing_opt_in
    if payload.marketing_opt_in:
        user.marketing_opt_in_at = now
        user.unsubscribed_at = None
    else:
        user.unsubscribed_at = now
    await db.commit()
    await db.refresh(user)
    return user


@router.get("/auth/privacy/export")
async def export_my_data(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    addresses = (
        await db.execute(select(Address).where(Address.user_id == user.id))
    ).scalars().all()
    orders = (
        await db.execute(select(ParentOrder).where(ParentOrder.user_id == user.id))
    ).scalars().all()
    bespoke = (
        await db.execute(select(BespokeRequest).where(BespokeRequest.user_id == user.id))
    ).scalars().all()
    reviews = (
        await db.execute(select(ProductReview).where(ProductReview.user_id == user.id))
    ).scalars().all()
    wishlist = (
        await db.execute(select(WishlistItem).where(WishlistItem.user_id == user.id))
    ).scalars().all()
    requests_log = (
        await db.execute(select(DataPrivacyRequest).where(DataPrivacyRequest.user_id == user.id))
    ).scalars().all()

    db.add(
        DataPrivacyRequest(
            user_id=user.id,
            request_type="EXPORT",
            status="COMPLETED",
            notes="Self-service JSON data export",
            completed_at=datetime.now(timezone.utc),
        )
    )
    await db.commit()

    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "policy_version": settings.POLICY_VERSION,
        "profile": {
            "id": str(user.id),
            "full_name": user.full_name,
            "email": user.email,
            "phone": user.phone,
            "role": user.role.value,
            "gstin": user.gstin,
            "age_verified": user.age_verified,
            "terms_accepted_at": user.terms_accepted_at.isoformat() if user.terms_accepted_at else None,
            "privacy_policy_version": user.privacy_policy_version,
            "marketing_opt_in": user.marketing_opt_in,
            "unsubscribed_at": user.unsubscribed_at.isoformat() if user.unsubscribed_at else None,
            "deletion_requested_at": user.deletion_requested_at.isoformat() if user.deletion_requested_at else None,
            "created_at": user.created_at.isoformat(),
        },
        "addresses": [
            {
                "full_name": a.full_name,
                "phone": a.phone,
                "line1": a.line1,
                "line2": a.line2,
                "city": a.city,
                "state_code": a.state_code,
                "pincode": a.pincode,
            }
            for a in addresses
        ],
        "orders": [
            {
                "order_number": o.order_number,
                "grand_total": float(o.grand_total),
                "payment_mode": o.payment_mode,
                "payment_status": o.payment_status.value,
                "created_at": o.created_at.isoformat(),
            }
            for o in orders
        ],
        "bespoke_requests": [
            {
                "request_number": b.request_number,
                "occasion": b.occasion,
                "status": b.status.value,
                "notes": b.notes,
                "created_at": b.created_at.isoformat(),
            }
            for b in bespoke
        ],
        "reviews": [
            {
                "rating": r.rating,
                "title": r.title,
                "comment": r.comment,
                "created_at": r.created_at.isoformat(),
            }
            for r in reviews
        ],
        "wishlist_count": len(wishlist),
        "privacy_requests": [
            {
                "id": str(pr.id),
                "request_type": pr.request_type,
                "status": pr.status,
                "created_at": pr.created_at.isoformat(),
            }
            for pr in requests_log
        ],
    }


@router.post("/auth/privacy/delete-request", status_code=status.HTTP_202_ACCEPTED)
async def request_account_deletion(
    payload: DataDeletionRequestIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    user.deletion_requested_at = now
    user.marketing_opt_in = False
    user.unsubscribed_at = now
    req_row = DataPrivacyRequest(
        user_id=user.id,
        request_type="DELETE",
        status="PENDING",
        notes=payload.reason or "User-initiated deletion request via account portal",
    )
    db.add(req_row)
    await db.commit()
    return {
        "status": "PENDING",
        "message": (
            "Your account deletion request has been recorded. Non-retained personal data will be "
            "purged within 30 days. Statutory GST tax invoices are retained strictly as required by Indian tax law."
        ),
        "requested_at": now.isoformat(),
    }


@router.delete("/auth/privacy/delete-request")
async def cancel_account_deletion(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user.deletion_requested_at = None
    pending = (
        await db.execute(
            select(DataPrivacyRequest).where(
                DataPrivacyRequest.user_id == user.id,
                DataPrivacyRequest.request_type == "DELETE",
                DataPrivacyRequest.status == "PENDING",
            )
        )
    ).scalars().all()
    for p in pending:
        p.status = "CANCELLED"
    await db.commit()
    return {"status": "CANCELLED", "message": "Account deletion request withdrawn."}


@router.get("/auth/unsubscribe")
async def one_click_unsubscribe(
    email: str = Query(..., min_length=3, max_length=255),
    token: str = Query(..., min_length=16, max_length=128),
    db: AsyncSession = Depends(get_db),
):
    norm_email = email.strip().lower()
    expected = make_unsubscribe_token(norm_email)
    if not hmac.compare_digest(expected, token):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired unsubscribe link.",
        )

    user = (
        await db.execute(select(User).where(User.email == norm_email))
    ).scalar_one_or_none()
    if user:
        user.marketing_opt_in = False
        user.unsubscribed_at = datetime.now(timezone.utc)
        await db.commit()

    return {
        "status": "unsubscribed",
        "message": "You have been unsubscribed from all promotional emails from Kalyani Heritage Handlooms.",
    }
