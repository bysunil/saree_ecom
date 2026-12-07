"""Add scheduled call fields to bespoke_requests

Revision ID: 0003_scheduled_calls
Revises: 0002_hero_banners
Create Date: 2026-12-05

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0003_scheduled_calls"
down_revision: Union[str, None] = "0002_hero_banners"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("bespoke_requests", sa.Column("scheduled_call_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("bespoke_requests", sa.Column("call_slot_label", sa.String(50), nullable=True))
    op.add_column(
        "bespoke_requests",
        sa.Column("call_status", sa.String(30), nullable=False, server_default="REQUESTED"),
    )


def downgrade() -> None:
    op.drop_column("bespoke_requests", "call_status")
    op.drop_column("bespoke_requests", "call_slot_label")
    op.drop_column("bespoke_requests", "scheduled_call_at")
