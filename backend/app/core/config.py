from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    PROJECT_NAME: str = "Kalyani Heritage Handlooms API"
    API_V1_PREFIX: str = "/api/v1"
    ENVIRONMENT: str = "development"

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://saree_user:saree_pass@localhost:5432/saree_ecom"

    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"
    CART_LOCK_TTL_SECONDS: int = 300
    CART_LOCK_EXTEND_SECONDS: int = 180

    # Auth
    JWT_SECRET_KEY: str = "change-this-in-production-super-secret-key"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 10080  # 7 days
    COOKIE_NAME: str = "saree_access_token"
    COOKIE_SECURE: bool = False

    # CORS
    CORS_ORIGINS: List[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]

    # Seller / GST
    SELLER_LEGAL_NAME: str = "Kalyani Heritage Handlooms Pvt. Ltd."
    SELLER_GSTIN: str = "29AABCK1234F1Z5"
    SELLER_STATE_CODE: str = "KA"
    SELLER_ADDRESS: str = "14, Weaver's Guild Lane, Indiranagar, Bengaluru, Karnataka - 560038"
    SUPPORT_EMAIL: str = "concierge@kalyaniheritage.in"
    SUPPORT_PHONE: str = "+91-80-4123-4567"
    POLICY_VERSION: str = "2026-12-20"
    APP_PUBLIC_URL: str = "http://localhost:3000"
    INVOICE_STORAGE_DIR: str = "generated_invoices"

    # Data Retention Policy (days)
    RETENTION_DAYS_INACTIVE_ACCOUNTS: int = 730
    RETENTION_DAYS_AUDIT_LOGS: int = 365
    RETENTION_DAYS_TEMP_UPLOADS: int = 30

    # Bot Protection (optional Cloudflare Turnstile)
    TURNSTILE_SECRET_KEY: str = ""

    # Error-Spike Alerting (optional Slack/Discord webhook URL)
    ALERT_WEBHOOK_URL: str = ""
    ALERT_5XX_THRESHOLD: int = 5

    # Razorpay
    RAZORPAY_KEY_ID: str = "rzp_test_placeholder"
    RAZORPAY_KEY_SECRET: str = "rzp_test_secret_placeholder"
    RAZORPAY_WEBHOOK_SECRET: str = "rzp_webhook_secret_placeholder"

    # wacrm
    WACRM_BASE_URL: str = "http://localhost:3001"
    WACRM_API_KEY: str = "dev-wacrm-secret"
    WACRM_WEBHOOK_SECRET: str = "dev-wacrm-webhook-secret"
    WHATSAPP_BUSINESS_NUMBER: str = "919820011223"

    # OpenWA (dev self-hosted WhatsApp gateway — https://openwa.dev)
    OPENWA_ENABLED: bool = False
    OPENWA_BASE_URL: str = "http://localhost:2785"
    OPENWA_API_KEY: str = ""
    OPENWA_SESSION_ID: str = "default"
    OPENWA_WEBHOOK_SECRET: str = "dev-openwa-webhook-secret"

    # Cloudflare R2
    R2_ACCOUNT_ID: str = ""
    R2_ACCESS_KEY_ID: str = ""
    R2_SECRET_ACCESS_KEY: str = ""
    R2_BUCKET_NAME: str = "saree-heritage-media"
    R2_PUBLIC_BASE_URL: str = "https://cdn.example.com"

    # Email
    EMAIL_PROVIDER: str = "resend"
    RESEND_API_KEY: str = ""
    EMAIL_FROM: str = "concierge@kalyaniheritage.in"

    # Delhivery Logistics
    DELHIVERY_API_TOKEN: str = ""
    DELHIVERY_BASE_URL: str = "https://track.delhivery.com"
    DELHIVERY_PICKUP_LOCATION: str = "Kalyani Heritage Hub"
    DELHIVERY_SELLER_PINCODE: str = "560038"
    DELHIVERY_WEBHOOK_SECRET: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
