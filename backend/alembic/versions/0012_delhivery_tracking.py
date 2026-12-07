"""Add Delhivery tracking fields and READY_FOR_PICKUP status

Revision ID: 0012_delhivery_tracking
Revises: 0011_site_settings
Create Date: 2026-12-07

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0012_delhivery_tracking"
down_revision: Union[str, None] = "0011_site_settings"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("ALTER TYPE sub_order_status ADD VALUE IF NOT EXISTS 'READY_FOR_PICKUP'")

    op.add_column(
        "sub_orders",
        sa.Column("delhivery_pickup_id", sa.String(80), nullable=True),
    )
    op.add_column(
        "sub_orders",
        sa.Column("pickup_scheduled_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "sub_orders",
        sa.Column("tracking_details", sa.JSON(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("sub_orders", "tracking_details")
    op.drop_column("sub_orders", "pickup_scheduled_at")
    op.drop_column("sub_orders", "delhivery_pickup_id")
