import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse

from app.api.v1 import admin, auth, banners, bespoke, cart, checkout, media, openwa_admin, products, wacrm_admin, webhooks, wishlist
from app.core.config import get_settings
from app.core.error_monitor import record_server_error
from app.core.redis_client import close_redis

logger = logging.getLogger(__name__)
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    if (
        settings.ENVIRONMENT == "production"
        and settings.JWT_SECRET_KEY == "change-this-in-production-super-secret-key"
    ):
        raise RuntimeError(
            "FATAL: Default JWT_SECRET_KEY cannot be used when ENVIRONMENT=production. "
            "Set a strong random JWT_SECRET_KEY in your environment."
        )
    elif (
        settings.ENVIRONMENT != "development"
        and settings.JWT_SECRET_KEY == "change-this-in-production-super-secret-key"
    ):
        logger.critical("SECURITY WARNING: Default JWT_SECRET_KEY is active in non-development environment!")
    yield
    await close_redis()


is_prod = settings.ENVIRONMENT != "development"

app = FastAPI(
    title=settings.PROJECT_NAME,
    version="1.0.0",
    lifespan=lifespan,
    docs_url=None if is_prod else "/docs",
    redoc_url=None if is_prod else "/redoc",
    openapi_url=None if is_prod else "/openapi.json",
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    record_server_error(500, request.url.path)
    if is_prod:
        return JSONResponse(
            status_code=500,
            content={"detail": "An internal error occurred. Please try again later."},
        )
    return JSONResponse(
        status_code=500,
        content={"detail": f"Internal error: {type(exc).__name__}"},
    )


from urllib.parse import urlparse


def _is_trusted_origin(origin_or_referer: str) -> bool:
    parsed = urlparse(origin_or_referer)
    if not parsed.scheme or not parsed.netloc:
        return False
    candidate = f"{parsed.scheme}://{parsed.netloc}".lower()
    allowed = {o.rstrip("/").lower() for o in settings.CORS_ORIGINS}
    return candidate in allowed


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    if is_prod and request.headers.get("x-forwarded-proto") == "http":
        https_url = request.url.replace(scheme="https")
        return RedirectResponse(url=str(https_url), status_code=301)

    # CSRF protection: for cookie-authenticated state-changing requests (when no Bearer token
    # header is present and not an HMAC-signed external webhook), require Origin/Referer to match
    # an explicitly allowed origin.
    if (
        request.method in {"POST", "PUT", "PATCH", "DELETE"}
        and not request.url.path.startswith(f"{settings.API_V1_PREFIX}/webhooks/")
        and not request.headers.get("authorization")
        and request.cookies.get(settings.COOKIE_NAME)
    ):
        origin = request.headers.get("origin")
        referer = request.headers.get("referer")
        source = origin or referer
        if source and not _is_trusted_origin(source):
            logger.warning(
                "SECURITY_EVENT csrf_origin_blocked method=%s path=%s origin=%s",
                request.method,
                request.url.path,
                source,
            )
            return JSONResponse(
                status_code=403,
                content={"detail": "CSRF protection: untrusted request origin."},
            )

    response = await call_next(request)
    if response.status_code >= 500:
        record_server_error(response.status_code, request.url.path)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()")
    response.headers.setdefault(
        "Content-Security-Policy",
        "default-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    )
    if is_prod:
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload")
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Requested-With"],
)

app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
app.include_router(products.router, prefix=settings.API_V1_PREFIX)
app.include_router(cart.router, prefix=settings.API_V1_PREFIX)
app.include_router(checkout.router, prefix=settings.API_V1_PREFIX)
app.include_router(webhooks.router, prefix=settings.API_V1_PREFIX)
app.include_router(bespoke.router, prefix=settings.API_V1_PREFIX)
app.include_router(admin.router, prefix=settings.API_V1_PREFIX)
app.include_router(media.router, prefix=settings.API_V1_PREFIX)
app.include_router(banners.router, prefix=settings.API_V1_PREFIX)
app.include_router(wacrm_admin.router, prefix=settings.API_V1_PREFIX)
app.include_router(openwa_admin.router, prefix=settings.API_V1_PREFIX)
app.include_router(wishlist.router, prefix=settings.API_V1_PREFIX)


@app.get("/health")
async def health():
    return {"status": "ok", "service": settings.PROJECT_NAME}
