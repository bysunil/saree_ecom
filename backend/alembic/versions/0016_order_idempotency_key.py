"""Add idempotency_key to parent_orders for double-tap payment protection.

Revision ID: 0016_order_idempotency_key
Revises: 0015_user_token_version
Create Date: 2027-01-01
"""
from alembic import op
import sqlalchemy as sa

revision = "0016_order_idempotency_key"
down_revision = "0015_user_token_version"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("parent_orders", sa.Column("idempotency_key", sa.String(100), nullable=True))
    op.create_index(
        "ix_parent_orders_idempotency_key",
        "parent_orders",
        ["idempotency_key"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index("ix_parent_orders_idempotency_key", table_name="parent_orders")
    op.drop_column("parent_orders", "idempotency_key")
