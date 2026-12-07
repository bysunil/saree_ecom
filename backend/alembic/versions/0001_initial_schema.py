"""Initial schema matching Section 4 DDL

Revision ID: 0001_initial_schema
Revises: 
Create Date: 2026-12-05

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    user_role = postgresql.ENUM("CUSTOMER", "DESIGNER", "OPS_ADMIN", "SUPER_ADMIN", name="user_role")
    product_status = postgresql.ENUM("DRAFT", "ACTIVE", "SOLD_ARCHIVE", name="product_status")
    policy_scope = postgresql.ENUM("GLOBAL", "WEAVER", "CATEGORY", "PRODUCT", name="policy_scope")
    courier_type = postgresql.ENUM("DELHIVERY", "BLUEDART", "DTDC", "MANUAL", name="courier_type")
    return_policy_type = postgresql.ENUM("NO_RETURN", "EXCHANGE_ONLY", "REFUND_ALLOWED", name="return_policy_type")
    payment_status = postgresql.ENUM("PENDING", "PAID", "PARTIALLY_REFUNDED", "REFUNDED", "FAILED", name="payment_status")
    sub_order_status = postgresql.ENUM(
        "PENDING_PROCUREMENT", "QC_AT_HUB", "PACKED", "SHIPPED",
        "DELIVERED", "CANCELLED", "RETURN_REQUESTED", "REFUNDED",
        name="sub_order_status",
    )
    bespoke_status = postgresql.ENUM(
        "NEW_INQUIRY", "IN_CONSULTATION", "QUOTE_SENT", "ADVANCE_PAID",
        "IN_WEAVING", "QC_HUB", "BALANCE_PENDING", "DISPATCHED", "DELIVERED", "CANCELLED",
        name="bespoke_status",
    )
    ledger_entry_type = postgresql.ENUM("CREDIT_PAYABLE", "DEBIT_PAYOUT", "ADJUSTMENT", name="ledger_entry_type")

    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("full_name", sa.String(150), nullable=False),
        sa.Column("phone", sa.String(15), unique=True, nullable=False),
        sa.Column("email", sa.String(255), unique=True, nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("role", user_role, nullable=False, server_default="CUSTOMER"),
        sa.Column("gstin", sa.String(20), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "addresses",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("full_name", sa.String(150), nullable=False),
        sa.Column("phone", sa.String(15), nullable=False),
        sa.Column("line1", sa.Text(), nullable=False),
        sa.Column("line2", sa.Text(), nullable=True),
        sa.Column("city", sa.String(100), nullable=False),
        sa.Column("state_code", sa.String(5), nullable=False),
        sa.Column("pincode", sa.String(10), nullable=False),
        sa.Column("is_default", sa.Boolean(), nullable=False, server_default=sa.text("false")),
    )

    op.create_table(
        "weavers",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("code", sa.String(30), unique=True, nullable=False),
        sa.Column("name", sa.String(150), nullable=False),
        sa.Column("cluster_region", sa.String(100), nullable=False),
        sa.Column("contact_phone", sa.String(15), nullable=False),
        sa.Column("bank_details", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "categories",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("slug", sa.String(120), unique=True, nullable=False),
        sa.Column("parent_id", sa.Uuid(), sa.ForeignKey("categories.id"), nullable=True),
        sa.Column("hsn_code", sa.String(15), nullable=False, server_default="5007"),
        sa.Column("gst_rate", sa.Numeric(5, 2), nullable=False, server_default="5.00"),
    )

    op.create_table(
        "products",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("sku", sa.String(50), unique=True, nullable=False),
        sa.Column("weaver_id", sa.Uuid(), sa.ForeignKey("weavers.id"), nullable=False),
        sa.Column("category_id", sa.Uuid(), sa.ForeignKey("categories.id"), nullable=False),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("slug", sa.String(255), unique=True, nullable=False),
        sa.Column("weave_type", sa.String(100), nullable=False),
        sa.Column("fabric", sa.String(100), nullable=False),
        sa.Column("zari_grade", sa.String(100), nullable=True),
        sa.Column("loom_hours", sa.Integer(), nullable=True),
        sa.Column("weaver_story", sa.Text(), nullable=True),
        sa.Column("base_price", sa.Numeric(12, 2), nullable=False),
        sa.Column("weaver_cost_price", sa.Numeric(12, 2), nullable=False),
        sa.Column("stock_qty", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("status", product_status, nullable=False, server_default="DRAFT"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("stock_qty >= 0", name="ck_products_stock_qty_non_negative"),
    )

    op.create_table(
        "product_media",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("product_id", sa.Uuid(), sa.ForeignKey("products.id", ondelete="CASCADE"), nullable=False),
        sa.Column("url", sa.Text(), nullable=False),
        sa.Column("media_type", sa.String(20), nullable=False),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
    )

    op.create_table(
        "policy_rules",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("scope_type", policy_scope, nullable=False),
        sa.Column("scope_id", sa.Uuid(), nullable=True),
        sa.Column("allow_cod", sa.Boolean(), nullable=True),
        sa.Column("cod_max_amount", sa.Numeric(12, 2), nullable=True),
        sa.Column("cod_advance_percent", sa.Numeric(5, 2), nullable=True),
        sa.Column("courier_partner", courier_type, nullable=True),
        sa.Column("return_type", return_policy_type, nullable=True),
        sa.Column("return_window_days", sa.Integer(), nullable=True),
        sa.Column("unboxing_video_mandatory", sa.Boolean(), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("scope_type", "scope_id", name="uq_policy_scope_id"),
    )

    op.create_table(
        "coupons",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("code", sa.String(40), unique=True, nullable=False),
        sa.Column("discount_type", sa.String(15), nullable=False),
        sa.Column("discount_value", sa.Numeric(12, 2), nullable=False),
        sa.Column("max_discount_cap", sa.Numeric(12, 2), nullable=True),
        sa.Column("is_threshold_coupon", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("min_order_value", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
        sa.Column("usage_limit", sa.Integer(), nullable=True),
        sa.Column("used_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("valid_from", sa.DateTime(timezone=True), nullable=False),
        sa.Column("valid_until", sa.DateTime(timezone=True), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
    )

    op.create_table(
        "parent_orders",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("order_number", sa.String(30), unique=True, nullable=False),
        sa.Column("billing_invoice_number", sa.String(40), unique=True, nullable=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("shipping_address_snapshot", postgresql.JSONB(), nullable=False),
        sa.Column("subtotal", sa.Numeric(12, 2), nullable=False),
        sa.Column("coupon_id", sa.Uuid(), sa.ForeignKey("coupons.id"), nullable=True),
        sa.Column("coupon_discount_amount", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
        sa.Column("is_threshold_coupon", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("coupon_min_order_value", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
        sa.Column("tax_total", sa.Numeric(12, 2), nullable=False),
        sa.Column("grand_total", sa.Numeric(12, 2), nullable=False),
        sa.Column("payment_mode", sa.String(20), nullable=False),
        sa.Column("payment_status", payment_status, nullable=False, server_default="PENDING"),
        sa.Column("razorpay_order_id", sa.String(100), nullable=True),
        sa.Column("razorpay_payment_id", sa.String(100), nullable=True),
        sa.Column("invoice_pdf_url", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "sub_orders",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("parent_order_id", sa.Uuid(), sa.ForeignKey("parent_orders.id", ondelete="CASCADE"), nullable=False),
        sa.Column("weaver_id", sa.Uuid(), sa.ForeignKey("weavers.id"), nullable=False),
        sa.Column("sub_order_number", sa.String(35), unique=True, nullable=False),
        sa.Column("status", sub_order_status, nullable=False, server_default="PENDING_PROCUREMENT"),
        sa.Column("item_subtotal", sa.Numeric(12, 2), nullable=False),
        sa.Column("allocated_discount", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
        sa.Column("cgst", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
        sa.Column("sgst", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
        sa.Column("igst", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
        sa.Column("net_payable", sa.Numeric(12, 2), nullable=False),
        sa.Column("courier_name", sa.String(50), nullable=True),
        sa.Column("awb_tracking_number", sa.String(100), nullable=True),
        sa.Column("applied_policy_snapshot", postgresql.JSONB(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "order_items",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("sub_order_id", sa.Uuid(), sa.ForeignKey("sub_orders.id", ondelete="CASCADE"), nullable=False),
        sa.Column("product_id", sa.Uuid(), sa.ForeignKey("products.id"), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("unit_price", sa.Numeric(12, 2), nullable=False),
        sa.Column("weaver_cost_snapshot", sa.Numeric(12, 2), nullable=False),
    )

    op.create_table(
        "bespoke_requests",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("request_number", sa.String(30), unique=True, nullable=False),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("source_product_id", sa.Uuid(), sa.ForeignKey("products.id"), nullable=True),
        sa.Column("occasion", sa.String(100), nullable=False),
        sa.Column("preferred_fabric", sa.String(100), nullable=True),
        sa.Column("color_palette", sa.String(100), nullable=True),
        sa.Column("budget_range", sa.String(50), nullable=True),
        sa.Column("target_date", sa.Date(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("reference_images", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("wacrm_contact_id", sa.String(100), nullable=True),
        sa.Column("wacrm_deal_id", sa.String(100), nullable=True),
        sa.Column("status", bespoke_status, nullable=False, server_default="NEW_INQUIRY"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "bespoke_quotes",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("bespoke_request_id", sa.Uuid(), sa.ForeignKey("bespoke_requests.id", ondelete="CASCADE"), unique=True, nullable=False),
        sa.Column("assigned_weaver_id", sa.Uuid(), sa.ForeignKey("weavers.id"), nullable=False),
        sa.Column("final_specs_text", sa.Text(), nullable=False),
        sa.Column("addons_included", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("total_price", sa.Numeric(12, 2), nullable=False),
        sa.Column("weaver_cost_price", sa.Numeric(12, 2), nullable=False),
        sa.Column("custom_advance_amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("balance_amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("advance_payment_link_id", sa.String(100), nullable=True),
        sa.Column("advance_paid_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("balance_payment_link_id", sa.String(100), nullable=True),
        sa.Column("balance_paid_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("estimated_dispatch_date", sa.Date(), nullable=True),
        sa.Column("invoice_pdf_url", sa.Text(), nullable=True),
    )

    op.create_table(
        "weaver_ledger",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("weaver_id", sa.Uuid(), sa.ForeignKey("weavers.id"), nullable=False),
        sa.Column("sub_order_id", sa.Uuid(), sa.ForeignKey("sub_orders.id"), nullable=True),
        sa.Column("bespoke_request_id", sa.Uuid(), sa.ForeignKey("bespoke_requests.id"), nullable=True),
        sa.Column("entry_type", ledger_entry_type, nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="UNSETTLED"),
        sa.Column("utr_reference", sa.String(100), nullable=True),
        sa.Column("settled_by_admin_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    for table in [
        "weaver_ledger", "bespoke_quotes", "bespoke_requests", "order_items",
        "sub_orders", "parent_orders", "coupons", "policy_rules",
        "product_media", "products", "categories", "weavers", "addresses", "users",
    ]:
        op.drop_table(table)

    for enum_name in [
        "ledger_entry_type", "bespoke_status", "sub_order_status", "payment_status",
        "return_policy_type", "courier_type", "policy_scope", "product_status", "user_role",
    ]:
        postgresql.ENUM(name=enum_name).drop(op.get_bind(), checkfirst=True)
