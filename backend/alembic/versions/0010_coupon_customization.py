"""Add coupon customization fields

Revision ID: 0010_coupon_customization
Revises: 0009_wishlist_items
Create Date: 2026-12-06

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0010_coupon_customization"
down_revision: Union[str, None] = "0009_wishlist_items"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "coupons",
        sa.Column(
            "exclude_discounted_items",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column(
        "coupons",
        sa.Column("custom_note", sa.String(255), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("coupons", "custom_note")
    op.drop_column("coupons", "exclude_discounted_items")
