import enum
import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Optional

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

JSONB_VARIANT = JSONB().with_variant(JSON(), "sqlite")


class UserRole(str, enum.Enum):
    CUSTOMER = "CUSTOMER"
    DESIGNER = "DESIGNER"
    OPS_ADMIN = "OPS_ADMIN"
    SUPER_ADMIN = "SUPER_ADMIN"


class ProductStatus(str, enum.Enum):
    DRAFT = "DRAFT"
    ACTIVE = "ACTIVE"
    SOLD_ARCHIVE = "SOLD_ARCHIVE"


class PolicyScope(str, enum.Enum):
    GLOBAL = "GLOBAL"
    WEAVER = "WEAVER"
    CATEGORY = "CATEGORY"
    PRODUCT = "PRODUCT"


class CourierType(str, enum.Enum):
    DELHIVERY = "DELHIVERY"
    BLUEDART = "BLUEDART"
    DTDC = "DTDC"
    MANUAL = "MANUAL"


class ReturnPolicyType(str, enum.Enum):
    NO_RETURN = "NO_RETURN"
    EXCHANGE_ONLY = "EXCHANGE_ONLY"
    REFUND_ALLOWED = "REFUND_ALLOWED"


class PaymentStatus(str, enum.Enum):
    PENDING = "PENDING"
    PAID = "PAID"
    PARTIALLY_REFUNDED = "PARTIALLY_REFUNDED"
    REFUNDED = "REFUNDED"
    FAILED = "FAILED"


class SubOrderStatus(str, enum.Enum):
    PENDING_PROCUREMENT = "PENDING_PROCUREMENT"
    QC_AT_HUB = "QC_AT_HUB"
    PACKED = "PACKED"
    READY_FOR_PICKUP = "READY_FOR_PICKUP"
    SHIPPED = "SHIPPED"
    DELIVERED = "DELIVERED"
    CANCELLED = "CANCELLED"
    RETURN_REQUESTED = "RETURN_REQUESTED"
    REFUNDED = "REFUNDED"


class BespokeStatus(str, enum.Enum):
    NEW_INQUIRY = "NEW_INQUIRY"
    IN_CONSULTATION = "IN_CONSULTATION"
    QUOTE_SENT = "QUOTE_SENT"
    ADVANCE_PAID = "ADVANCE_PAID"
    IN_WEAVING = "IN_WEAVING"
    QC_HUB = "QC_HUB"
    BALANCE_PENDING = "BALANCE_PENDING"
    DISPATCHED = "DISPATCHED"
    DELIVERED = "DELIVERED"
    CANCELLED = "CANCELLED"


class LedgerEntryType(str, enum.Enum):
    CREDIT_PAYABLE = "CREDIT_PAYABLE"
    DEBIT_PAYOUT = "DEBIT_PAYOUT"
    ADJUSTMENT = "ADJUSTMENT"


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    phone: Mapped[str] = mapped_column(String(15), unique=True, nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[UserRole] = mapped_column(
        SAEnum(UserRole, name="user_role"), nullable=False, default=UserRole.CUSTOMER
    )
    gstin: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    token_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    # Consent & Privacy Compliance
    age_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    terms_accepted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    privacy_policy_version: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    marketing_opt_in: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    marketing_opt_in_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    unsubscribed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    deletion_requested_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    addresses: Mapped[list["Address"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    orders: Mapped[list["ParentOrder"]] = relationship(back_populates="user")
    bespoke_requests: Mapped[list["BespokeRequest"]] = relationship(back_populates="user")


class Address(Base):
    __tablename__ = "addresses"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    phone: Mapped[str] = mapped_column(String(15), nullable=False)
    line1: Mapped[str] = mapped_column(Text, nullable=False)
    line2: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    city: Mapped[str] = mapped_column(String(100), nullable=False)
    state_code: Mapped[str] = mapped_column(String(5), nullable=False)
    pincode: Mapped[str] = mapped_column(String(10), nullable=False)
    is_default: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    user: Mapped["User"] = relationship(back_populates="addresses")


class Weaver(Base):
    __tablename__ = "weavers"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    cluster_region: Mapped[str] = mapped_column(String(100), nullable=False)
    contact_phone: Mapped[str] = mapped_column(String(15), nullable=False)
    bank_details: Mapped[dict[str, Any]] = mapped_column(JSONB_VARIANT, nullable=False, default=dict)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    products: Mapped[list["Product"]] = relationship(back_populates="weaver")
    ledger_entries: Mapped[list["WeaverLedger"]] = relationship(back_populates="weaver")


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    parent_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("categories.id"), nullable=True
    )
    hsn_code: Mapped[str] = mapped_column(String(15), nullable=False, default="5007")
    gst_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False, default=Decimal("5.00"))

    products: Mapped[list["Product"]] = relationship(back_populates="category")


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (CheckConstraint("stock_qty >= 0", name="ck_products_stock_qty_non_negative"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    sku: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    weaver_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("weavers.id"), index=True, nullable=False
    )
    category_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("categories.id"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    slug: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    weave_type: Mapped[str] = mapped_column(String(100), nullable=False)
    fabric: Mapped[str] = mapped_column(String(100), nullable=False)
    zari_grade: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    loom_hours: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    weaver_story: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    color_primary: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    border_type: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    pallu_details: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    length_meters: Mapped[Optional[Decimal]] = mapped_column(Numeric(4, 2), nullable=True)
    width_inches: Mapped[Optional[Decimal]] = mapped_column(Numeric(4, 1), nullable=True)
    blouse_included: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    blouse_details: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    care_instructions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    silk_mark_certified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    base_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    weaver_cost_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    stock_qty: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    status: Mapped[ProductStatus] = mapped_column(
        SAEnum(ProductStatus, name="product_status"), index=True, nullable=False, default=ProductStatus.DRAFT
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), index=True, nullable=False, server_default=func.now()
    )

    weaver: Mapped["Weaver"] = relationship(back_populates="products")
    category: Mapped["Category"] = relationship(back_populates="products")
    media: Mapped[list["ProductMedia"]] = relationship(
        back_populates="product", cascade="all, delete-orphan", order_by="ProductMedia.display_order"
    )


class ProductMedia(Base):
    __tablename__ = "product_media"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    product_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("products.id", ondelete="CASCADE"), nullable=False
    )
    url: Mapped[str] = mapped_column(Text, nullable=False)
    media_type: Mapped[str] = mapped_column(String(20), nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    product: Mapped["Product"] = relationship(back_populates="media")


class ProductReview(Base):
    __tablename__ = "product_reviews"
    __table_args__ = (
        CheckConstraint("rating >= 1 AND rating <= 5", name="ck_product_reviews_rating_range"),
        UniqueConstraint("product_id", "user_id", name="uq_product_review_user"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    product_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("products.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    comment: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    product: Mapped["Product"] = relationship()
    user: Mapped["User"] = relationship()


class PolicyRule(Base):
    __tablename__ = "policy_rules"
    __table_args__ = (UniqueConstraint("scope_type", "scope_id", name="uq_policy_scope_id"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    scope_type: Mapped[PolicyScope] = mapped_column(
        SAEnum(PolicyScope, name="policy_scope"), nullable=False
    )
    scope_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), nullable=True)
    allow_cod: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    cod_max_amount: Mapped[Optional[Decimal]] = mapped_column(Numeric(12, 2), nullable=True)
    cod_advance_percent: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2), nullable=True)
    courier_partner: Mapped[Optional[CourierType]] = mapped_column(
        SAEnum(CourierType, name="courier_type"), nullable=True
    )
    return_type: Mapped[Optional[ReturnPolicyType]] = mapped_column(
        SAEnum(ReturnPolicyType, name="return_policy_type"), nullable=True
    )
    return_window_days: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    unboxing_video_mandatory: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    refund_delivery_fee_on_cancel: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    delivery_fee_amount: Mapped[Optional[Decimal]] = mapped_column(Numeric(12, 2), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class Coupon(Base):
    __tablename__ = "coupons"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    discount_type: Mapped[str] = mapped_column(String(15), nullable=False)  # FLAT or PERCENT
    discount_value: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    max_discount_cap: Mapped[Optional[Decimal]] = mapped_column(Numeric(12, 2), nullable=True)
    is_threshold_coupon: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    min_order_value: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    usage_limit: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    used_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    exclude_discounted_items: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    custom_note: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    valid_from: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    valid_until: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class ParentOrder(Base):
    __tablename__ = "parent_orders"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    order_number: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)
    idempotency_key: Mapped[Optional[str]] = mapped_column(String(100), unique=True, index=True, nullable=True)
    billing_invoice_number: Mapped[Optional[str]] = mapped_column(String(40), unique=True, nullable=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), index=True, nullable=False
    )
    shipping_address_snapshot: Mapped[dict[str, Any]] = mapped_column(JSONB_VARIANT, nullable=False)
    subtotal: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    coupon_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("coupons.id"), nullable=True
    )
    coupon_discount_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, default=Decimal("0.00")
    )
    is_threshold_coupon: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    coupon_min_order_value: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, default=Decimal("0.00")
    )
    tax_total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    grand_total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    payment_mode: Mapped[str] = mapped_column(String(20), nullable=False)  # PREPAID or COD
    payment_status: Mapped[PaymentStatus] = mapped_column(
        SAEnum(PaymentStatus, name="payment_status"), nullable=False, default=PaymentStatus.PENDING
    )
    razorpay_order_id: Mapped[Optional[str]] = mapped_column(String(100), index=True, nullable=True)
    razorpay_payment_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    invoice_pdf_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    user: Mapped["User"] = relationship(back_populates="orders")
    sub_orders: Mapped[list["SubOrder"]] = relationship(
        back_populates="parent_order", cascade="all, delete-orphan"
    )


class SubOrder(Base):
    __tablename__ = "sub_orders"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    parent_order_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("parent_orders.id", ondelete="CASCADE"), index=True, nullable=False
    )
    weaver_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("weavers.id"), nullable=False
    )
    sub_order_number: Mapped[str] = mapped_column(String(35), unique=True, nullable=False)
    status: Mapped[SubOrderStatus] = mapped_column(
        SAEnum(SubOrderStatus, name="sub_order_status"),
        nullable=False,
        default=SubOrderStatus.PENDING_PROCUREMENT,
    )
    item_subtotal: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    allocated_discount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, default=Decimal("0.00")
    )
    cgst: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    sgst: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    igst: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    net_payable: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    courier_name: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    awb_tracking_number: Mapped[Optional[str]] = mapped_column(String(100), index=True, nullable=True)
    delhivery_pickup_id: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    pickup_scheduled_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    tracking_details: Mapped[Optional[dict[str, Any]]] = mapped_column(
        JSONB_VARIANT, nullable=True
    )
    applied_policy_snapshot: Mapped[dict[str, Any]] = mapped_column(JSONB_VARIANT, nullable=False)
    cancellation_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    cancelled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    parent_order: Mapped["ParentOrder"] = relationship(back_populates="sub_orders")
    weaver: Mapped["Weaver"] = relationship()
    items: Mapped[list["OrderItem"]] = relationship(
        back_populates="sub_order", cascade="all, delete-orphan"
    )


class OrderItem(Base):
    __tablename__ = "order_items"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    sub_order_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("sub_orders.id", ondelete="CASCADE"), index=True, nullable=False
    )
    product_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("products.id"), index=True, nullable=False
    )
    quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    weaver_cost_snapshot: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)

    sub_order: Mapped["SubOrder"] = relationship(back_populates="items")
    product: Mapped["Product"] = relationship()


class BespokeRequest(Base):
    __tablename__ = "bespoke_requests"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    request_number: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), index=True, nullable=False
    )
    source_product_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("products.id"), nullable=True
    )
    occasion: Mapped[str] = mapped_column(String(100), nullable=False)
    preferred_fabric: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    color_palette: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    budget_range: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    target_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    scheduled_call_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    call_slot_label: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    call_status: Mapped[str] = mapped_column(String(30), nullable=False, default="REQUESTED")
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reference_images: Mapped[list[str]] = mapped_column(JSONB_VARIANT, nullable=False, default=list)
    wacrm_contact_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    wacrm_deal_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    status: Mapped[BespokeStatus] = mapped_column(
        SAEnum(BespokeStatus, name="bespoke_status"),
        nullable=False,
        default=BespokeStatus.NEW_INQUIRY,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    user: Mapped["User"] = relationship(back_populates="bespoke_requests")
    quote: Mapped[Optional["BespokeQuote"]] = relationship(
        back_populates="bespoke_request", uselist=False, cascade="all, delete-orphan"
    )


class BespokeQuote(Base):
    __tablename__ = "bespoke_quotes"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    bespoke_request_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("bespoke_requests.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    assigned_weaver_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("weavers.id"), nullable=False
    )
    final_specs_text: Mapped[str] = mapped_column(Text, nullable=False)
    addons_included: Mapped[list[str]] = mapped_column(JSONB_VARIANT, nullable=False, default=list)
    total_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    weaver_cost_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    custom_advance_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    balance_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    advance_payment_link_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    advance_paid_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    balance_payment_link_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    balance_paid_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    estimated_dispatch_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    invoice_pdf_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    bespoke_request: Mapped["BespokeRequest"] = relationship(back_populates="quote")
    assigned_weaver: Mapped["Weaver"] = relationship()


class WeaverLedger(Base):
    __tablename__ = "weaver_ledger"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    weaver_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("weavers.id"), nullable=False
    )
    sub_order_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("sub_orders.id"), nullable=True
    )
    bespoke_request_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("bespoke_requests.id"), nullable=True
    )
    entry_type: Mapped[LedgerEntryType] = mapped_column(
        SAEnum(LedgerEntryType, name="ledger_entry_type"), nullable=False
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="UNSETTLED")
    utr_reference: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    settled_by_admin_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    weaver: Mapped["Weaver"] = relationship(back_populates="ledger_entries")


class HeroBanner(Base):
    __tablename__ = "hero_banners"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    badge_text: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    headline: Mapped[str] = mapped_column(String(255), nullable=False)
    highlight_text: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    subheadline: Mapped[str] = mapped_column(Text, nullable=False)
    cta_label: Mapped[str] = mapped_column(String(80), nullable=False, default="Explore Limited Weaves")
    cta_href: Mapped[str] = mapped_column(String(255), nullable=False, default="/collections")
    secondary_cta_label: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    secondary_cta_href: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    media_url: Mapped[str] = mapped_column(Text, nullable=False)
    media_type: Mapped[str] = mapped_column(String(20), nullable=False, default="IMAGE")
    callout_title: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    callout_subtitle: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    bg_variant: Mapped[str] = mapped_column(String(30), nullable=False, default="MAROON")
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, index=True, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class WacrmSettings(Base):
    __tablename__ = "wacrm_settings"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    base_url: Mapped[str] = mapped_column(String(255), nullable=False, default="http://localhost:3001")
    api_key: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    webhook_secret: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    whatsapp_phone_number: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    admin_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    is_connected: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    last_tested_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_status_message: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class BespokeMessage(Base):
    __tablename__ = "bespoke_messages"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    bespoke_request_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("bespoke_requests.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    sender_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    sender_name: Mapped[str] = mapped_column(String(150), nullable=False)
    sender_role: Mapped[str] = mapped_column(String(30), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class WishlistItem(Base):
    __tablename__ = "wishlist_items"
    __table_args__ = (UniqueConstraint("user_id", "product_id", name="uq_wishlist_user_product"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    product_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("products.id", ondelete="CASCADE"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    product: Mapped["Product"] = relationship()


class SiteSetting(Base):
    __tablename__ = "site_settings"

    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    value: Mapped[dict[str, Any]] = mapped_column(JSONB_VARIANT, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class AdminAuditLog(Base):
    __tablename__ = "admin_audit_logs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    admin_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id"), index=True, nullable=False
    )
    action: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    target_type: Mapped[str] = mapped_column(String(60), nullable=False)
    target_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    details: Mapped[dict[str, Any]] = mapped_column(JSONB_VARIANT, nullable=False, default=dict)
    ip_address: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class DataPrivacyRequest(Base):
    __tablename__ = "data_privacy_requests"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    request_type: Mapped[str] = mapped_column(String(20), nullable=False)  # EXPORT | DELETE
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING")  # PENDING | COMPLETED | CANCELLED
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
