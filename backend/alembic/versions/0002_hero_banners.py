"""Add hero_banners table

Revision ID: 0002_hero_banners
Revises: 0001_initial_schema
Create Date: 2026-12-05

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_hero_banners"
down_revision: Union[str, None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "hero_banners",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("badge_text", sa.String(100), nullable=True),
        sa.Column("headline", sa.String(255), nullable=False),
        sa.Column("highlight_text", sa.String(255), nullable=True),
        sa.Column("subheadline", sa.Text(), nullable=False),
        sa.Column("cta_label", sa.String(80), nullable=False, server_default="Explore Limited Weaves"),
        sa.Column("cta_href", sa.String(255), nullable=False, server_default="/collections"),
        sa.Column("secondary_cta_label", sa.String(80), nullable=True),
        sa.Column("secondary_cta_href", sa.String(255), nullable=True),
        sa.Column("media_url", sa.Text(), nullable=False),
        sa.Column("media_type", sa.String(20), nullable=False, server_default="IMAGE"),
        sa.Column("callout_title", sa.String(120), nullable=True),
        sa.Column("callout_subtitle", sa.String(255), nullable=True),
        sa.Column("bg_variant", sa.String(30), nullable=False, server_default="MAROON"),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("hero_banners")
