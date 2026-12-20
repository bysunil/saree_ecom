"""Add performance indexes on frequently filtered and joined columns.

Revision ID: 0014_performance_indexes
Revises: 0013_compliance_consent_audit
Create Date: 2026-12-20
"""
from alembic import op

revision = "0014_performance_indexes"
down_revision = "0013_compliance_consent_audit"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index("ix_products_weaver_id", "products", ["weaver_id"])
    op.create_index("ix_products_category_id", "products", ["category_id"])
    op.create_index("ix_products_status", "products", ["status"])
    op.create_index("ix_products_created_at", "products", ["created_at"])
    op.create_index("ix_parent_orders_user_id", "parent_orders", ["user_id"])
    op.create_index("ix_parent_orders_razorpay_order_id", "parent_orders", ["razorpay_order_id"])
    op.create_index("ix_sub_orders_parent_order_id", "sub_orders", ["parent_order_id"])
    op.create_index("ix_sub_orders_awb_tracking_number", "sub_orders", ["awb_tracking_number"])
    op.create_index("ix_order_items_sub_order_id", "order_items", ["sub_order_id"])
    op.create_index("ix_order_items_product_id", "order_items", ["product_id"])
    op.create_index("ix_hero_banners_is_active", "hero_banners", ["is_active"])


def downgrade() -> None:
    op.drop_index("ix_hero_banners_is_active", table_name="hero_banners")
    op.drop_index("ix_order_items_product_id", table_name="order_items")
    op.drop_index("ix_order_items_sub_order_id", table_name="order_items")
    op.drop_index("ix_sub_orders_awb_tracking_number", table_name="sub_orders")
    op.drop_index("ix_sub_orders_parent_order_id", table_name="sub_orders")
    op.drop_index("ix_parent_orders_razorpay_order_id", table_name="parent_orders")
    op.drop_index("ix_parent_orders_user_id", table_name="parent_orders")
    op.drop_index("ix_products_created_at", table_name="products")
    op.drop_index("ix_products_status", table_name="products")
    op.drop_index("ix_products_category_id", table_name="products")
    op.drop_index("ix_products_weaver_id", table_name="products")
