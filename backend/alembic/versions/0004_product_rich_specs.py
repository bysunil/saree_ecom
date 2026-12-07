"""Add rich saree specifications to products

Revision ID: 0004_product_rich_specs
Revises: 0003_scheduled_calls
Create Date: 2026-12-05

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0004_product_rich_specs"
down_revision: Union[str, None] = "0003_scheduled_calls"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("products", sa.Column("description", sa.Text(), nullable=True))
    op.add_column("products", sa.Column("color_primary", sa.String(80), nullable=True))
    op.add_column("products", sa.Column("border_type", sa.String(120), nullable=True))
    op.add_column("products", sa.Column("pallu_details", sa.String(255), nullable=True))
    op.add_column("products", sa.Column("length_meters", sa.Numeric(4, 2), nullable=True))
    op.add_column("products", sa.Column("width_inches", sa.Numeric(4, 1), nullable=True))
    op.add_column(
        "products",
        sa.Column("blouse_included", sa.Boolean(), nullable=False, server_default=sa.text("true")),
    )
    op.add_column("products", sa.Column("blouse_details", sa.String(255), nullable=True))
    op.add_column("products", sa.Column("care_instructions", sa.Text(), nullable=True))
    op.add_column(
        "products",
        sa.Column("silk_mark_certified", sa.Boolean(), nullable=False, server_default=sa.text("true")),
    )


def downgrade() -> None:
    for col in [
        "silk_mark_certified",
        "care_instructions",
        "blouse_details",
        "blouse_included",
        "width_inches",
        "length_meters",
        "pallu_details",
        "border_type",
        "color_primary",
        "description",
    ]:
        op.drop_column("products", col)
