import re
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, model_validator

from app.models import (
    BespokeStatus,
    CourierType,
    LedgerEntryType,
    PaymentStatus,
    PolicyScope,
    ProductStatus,
    ReturnPolicyType,
    SubOrderStatus,
    UserRole,
)


# --- Auth & Users ---
class SendOtpRequest(BaseModel):
    phone: str = Field(min_length=8, max_length=15)
    purpose: Literal["signup", "login"] = "signup"


class OtpLoginRequest(BaseModel):
    phone: str = Field(min_length=8, max_length=15)
    otp: str = Field(min_length=4, max_length=8)


class ReverseOtpInitRequest(BaseModel):
    phone: Optional[str] = Field(default=None, max_length=15)
    purpose: Literal["signup", "login"] = "signup"


class ReverseOtpLoginRequest(BaseModel):
    phone: Optional[str] = Field(default=None, max_length=15)
    challenge_id: str = Field(min_length=8, max_length=64)


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    phone: Optional[str] = Field(default=None, max_length=15)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    otp: Optional[str] = Field(default=None, min_length=4, max_length=8)
    challenge_id: Optional[str] = Field(default=None, min_length=8, max_length=64)
    gstin: Optional[str] = None
    age_confirmed: bool = False
    terms_accepted: bool = False
    marketing_opt_in: bool = False
    turnstile_token: Optional[str] = None


class PrivacyPreferencesUpdate(BaseModel):
    marketing_opt_in: bool


class DataDeletionRequestIn(BaseModel):
    reason: Optional[str] = Field(default=None, max_length=500)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: UUID
    full_name: str
    phone: str
    email: EmailStr
    role: UserRole
    gstin: Optional[str] = None
    is_active: bool
    age_verified: bool = False
    terms_accepted_at: Optional[datetime] = None
    privacy_policy_version: Optional[str] = None
    marketing_opt_in: bool = False
    deletion_requested_at: Optional[datetime] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class AddressCreate(BaseModel):
    full_name: str
    phone: str
    line1: str
    line2: Optional[str] = None
    city: str
    state_code: str = Field(min_length=2, max_length=5)
    pincode: str = Field(min_length=6, max_length=10)
    is_default: bool = False


class AddressOut(AddressCreate):
    id: UUID
    user_id: UUID

    model_config = {"from_attributes": True}


# --- Catalog ---
class ProductMediaOut(BaseModel):
    id: UUID
    url: str
    media_type: str
    display_order: int

    model_config = {"from_attributes": True}


class WeaverSummaryOut(BaseModel):
    id: UUID
    code: str
    name: str
    cluster_region: str

    model_config = {"from_attributes": True}


class CategoryOut(BaseModel):
    id: UUID
    name: str
    slug: str
    hsn_code: str
    gst_rate: Decimal

    model_config = {"from_attributes": True}


class ProductCardOut(BaseModel):
    id: UUID
    sku: str
    title: str
    slug: str
    weave_type: str
    fabric: str
    zari_grade: Optional[str] = None
    loom_hours: Optional[int] = None
    color_primary: Optional[str] = None
    border_type: Optional[str] = None
    description: Optional[str] = None
    base_price: Decimal
    stock_qty: int
    in_cart_count: int = 0
    status: ProductStatus
    weaver: WeaverSummaryOut
    category: CategoryOut
    media: list[ProductMediaOut] = []

    model_config = {"from_attributes": True}


class ProductDetailOut(ProductCardOut):
    weaver_story: Optional[str] = None
    pallu_details: Optional[str] = None
    length_meters: Optional[Decimal] = None
    width_inches: Optional[Decimal] = None
    blouse_included: bool = True
    blouse_details: Optional[str] = None
    care_instructions: Optional[str] = None
    silk_mark_certified: bool = True
    resolved_policy: dict[str, Any]
    lock_status: dict[str, Any]


# --- Cart Lock ---
class CartReserveRequest(BaseModel):
    product_id: UUID


class CartExtendRequest(BaseModel):
    product_ids: list[UUID]


# --- Checkout & Orders ---
class CheckoutItemIn(BaseModel):
    product_id: UUID
    quantity: int = Field(default=1, ge=1)


class CheckoutPreviewRequest(BaseModel):
    items: list[CheckoutItemIn]
    address_id: Optional[UUID] = None
    shipping_state_code: Optional[str] = None
    coupon_code: Optional[str] = None


class CheckoutCreateOrderRequest(BaseModel):
    items: list[CheckoutItemIn]
    address_id: UUID
    coupon_code: Optional[str] = None
    payment_mode: str = Field(default="PREPAID", pattern="^(PREPAID|COD)$")


class CancelExecuteRequest(BaseModel):
    option_code: str = Field(pattern="^(NORMAL_PARTIAL|CANCEL_ALL|PARTIAL_CLAWBACK)$")
    reason: Optional[str] = Field(default=None, max_length=500)


# --- Bespoke ---
class BespokeRequestCreate(BaseModel):
    source_product_id: Optional[UUID] = None
    occasion: str
    preferred_fabric: Optional[str] = None
    color_palette: Optional[str] = None
    budget_range: Optional[str] = None
    target_date: Optional[date] = None
    scheduled_call_at: Optional[datetime] = None
    call_slot_label: Optional[str] = None
    notes: Optional[str] = None
    reference_images: list[str] = []


class BespokeQuoteCreate(BaseModel):
    assigned_weaver_id: UUID
    final_specs_text: str
    addons_included: list[str] = []
    total_price: Decimal = Field(gt=0)
    weaver_cost_price: Decimal = Field(gt=0)
    custom_advance_amount: Decimal = Field(gt=0)
    estimated_dispatch_date: Optional[date] = None


# --- Admin Policies & Weavers & Catalog ---
class PolicyUpsertRequest(BaseModel):
    scope_type: PolicyScope
    scope_id: Optional[UUID] = None
    allow_cod: Optional[bool] = None
    cod_max_amount: Optional[Decimal] = None
    cod_advance_percent: Optional[Decimal] = None
    courier_partner: Optional[CourierType] = None
    return_type: Optional[ReturnPolicyType] = None
    return_window_days: Optional[int] = None
    unboxing_video_mandatory: Optional[bool] = None
    refund_delivery_fee_on_cancel: Optional[bool] = None
    delivery_fee_amount: Optional[Decimal] = None


class WeaverCreate(BaseModel):
    code: str
    name: str
    cluster_region: str
    contact_phone: str
    bank_details: dict[str, Any] = {}
    notes: Optional[str] = None


class WeaverSettleRequest(BaseModel):
    amount: Decimal = Field(gt=0)
    utr_reference: str = Field(min_length=4)
    notes: Optional[str] = None


class ProductCreate(BaseModel):
    sku: str
    weaver_id: UUID
    category_id: UUID
    title: str
    slug: str
    weave_type: str
    fabric: str
    zari_grade: Optional[str] = None
    loom_hours: Optional[int] = None
    weaver_story: Optional[str] = None
    description: Optional[str] = None
    color_primary: Optional[str] = None
    border_type: Optional[str] = None
    pallu_details: Optional[str] = None
    length_meters: Optional[Decimal] = Decimal("6.20")
    width_inches: Optional[Decimal] = Decimal("46.0")
    blouse_included: bool = True
    blouse_details: Optional[str] = None
    care_instructions: Optional[str] = None
    silk_mark_certified: bool = True
    base_price: Decimal = Field(gt=0)
    weaver_cost_price: Decimal = Field(gt=0)
    stock_qty: int = Field(default=1, ge=0)
    status: ProductStatus = ProductStatus.ACTIVE
    media_urls: list[dict[str, Any]] = Field(default=[], max_length=12)


class CouponCreate(BaseModel):
    code: str = Field(min_length=1, max_length=40)
    discount_type: str = Field(pattern="^(FLAT|PERCENT)$")
    discount_value: Decimal = Field(gt=0)
    max_discount_cap: Optional[Decimal] = Field(default=None, ge=0)
    is_threshold_coupon: bool = False
    min_order_value: Decimal = Field(default=Decimal("0.00"), ge=0)
    usage_limit: Optional[int] = Field(default=None, ge=1)
    exclude_discounted_items: bool = False
    custom_note: Optional[str] = Field(default=None, max_length=255)
    valid_from: datetime
    valid_until: datetime

    @model_validator(mode="after")
    def validate_coupon_rules(self) -> "CouponCreate":
        clean_code = self.code.strip().upper()
        if not clean_code:
            raise ValueError("Coupon code cannot be empty")
        if re.search(r"[,+;|/\s]", clean_code):
            raise ValueError("Coupon code cannot contain spaces or separator characters")
        self.code = clean_code
        if self.discount_type == "PERCENT" and self.discount_value > Decimal("100"):
            raise ValueError("Percentage discount cannot exceed 100%")
        if self.valid_until <= self.valid_from:
            raise ValueError("Valid Until must be after Valid From")
        return self


class SubOrderAdminUpdate(BaseModel):
    status: Optional[SubOrderStatus] = None
    courier_name: Optional[str] = None
    awb_tracking_number: Optional[str] = None
