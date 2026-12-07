"""Add delivery fee refund policy and sub_order cancellation reason

Revision ID: 0008_cancel_fee_policy
Revises: 0007_bespoke_messages
Create Date: 2026-12-06

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0008_cancel_fee_policy"
down_revision: Union[str, None] = "0007_bespoke_messages"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "policy_rules",
        sa.Column("refund_delivery_fee_on_cancel", sa.Boolean(), nullable=True),
    )
    op.add_column(
        "policy_rules",
        sa.Column("delivery_fee_amount", sa.Numeric(12, 2), nullable=True),
    )
    op.add_column(
        "sub_orders",
        sa.Column("cancellation_reason", sa.Text(), nullable=True),
    )
    op.add_column(
        "sub_orders",
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("sub_orders", "cancelled_at")
    op.drop_column("sub_orders", "cancellation_reason")
    op.drop_column("policy_rules", "delivery_fee_amount")
    op.drop_column("policy_rules", "refund_delivery_fee_on_cancel")
