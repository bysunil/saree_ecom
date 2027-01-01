"""Add token_version column to users for immediate JWT logout-all revocation.

Revision ID: 0015_user_token_version
Revises: 0014_performance_indexes
Create Date: 2027-01-01
"""
from alembic import op
import sqlalchemy as sa

revision = "0015_user_token_version"
down_revision = "0014_performance_indexes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("token_version", sa.Integer(), nullable=False, server_default="1"),
    )


def downgrade() -> None:
    op.drop_column("users", "token_version")
