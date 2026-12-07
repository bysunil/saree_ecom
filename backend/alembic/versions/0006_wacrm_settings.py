"""Add wacrm_settings table

Revision ID: 0006_wacrm_settings
Revises: 0005_product_reviews
Create Date: 2026-12-05

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0006_wacrm_settings"
down_revision: Union[str, None] = "0005_product_reviews"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "wacrm_settings",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("base_url", sa.String(255), nullable=False, server_default="http://localhost:3001"),
        sa.Column("api_key", sa.Text(), nullable=True),
        sa.Column("webhook_secret", sa.Text(), nullable=True),
        sa.Column("whatsapp_phone_number", sa.String(30), nullable=True),
        sa.Column("admin_email", sa.String(255), nullable=True),
        sa.Column("is_connected", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("last_tested_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_status_message", sa.String(255), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("wacrm_settings")
