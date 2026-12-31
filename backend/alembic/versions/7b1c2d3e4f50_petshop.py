"""petshop: wystrój pokoi, stylizacje

Revision ID: 7b1c2d3e4f50
Revises: 6a9ad8564ecf
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "7b1c2d3e4f50"
down_revision: Union[str, Sequence[str], None] = "6a9ad8564ecf"
branch_labels = None
depends_on = None

J = postgresql.JSONB(astext_type=sa.Text()).with_variant(sa.JSON(), "sqlite")


def upgrade() -> None:
    op.add_column("pets", sa.Column("decor", J, server_default="{}", nullable=False))
    op.add_column("pets", sa.Column("looks", J, server_default="[]", nullable=False))
    op.add_column("pets", sa.Column("decor_version", sa.Integer(), server_default="0", nullable=False))


def downgrade() -> None:
    op.drop_column("pets", "decor_version")
    op.drop_column("pets", "looks")
    op.drop_column("pets", "decor")
