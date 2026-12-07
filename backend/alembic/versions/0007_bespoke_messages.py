"""Add bespoke_messages table

Revision ID: 0007_bespoke_messages
Revises: 0006_wacrm_settings
Create Date: 2026-12-06

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0007_bespoke_messages"
down_revision: Union[str, None] = "0006_wacrm_settings"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "bespoke_messages",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "bespoke_request_id",
            sa.Uuid(),
            sa.ForeignKey("bespoke_requests.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("sender_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("sender_name", sa.String(150), nullable=False),
        sa.Column("sender_role", sa.String(30), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_bespoke_messages_bespoke_request_id", "bespoke_messages", ["bespoke_request_id"])


def downgrade() -> None:
    op.drop_index("ix_bespoke_messages_bespoke_request_id", table_name="bespoke_messages")
    op.drop_table("bespoke_messages")
