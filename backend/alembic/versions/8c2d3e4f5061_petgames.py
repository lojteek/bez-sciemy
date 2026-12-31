"""petgames: rozgrywki minigier (rekordy, nagrody, gry wspólne)

Revision ID: 8c2d3e4f5061
Revises: 7b1c2d3e4f50
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "8c2d3e4f5061"
down_revision: Union[str, Sequence[str], None] = "7b1c2d3e4f50"
branch_labels = None
depends_on = None

U = postgresql.UUID(as_uuid=True)


def upgrade() -> None:
    op.create_table(
        "pet_game_runs",
        sa.Column("id", U, primary_key=True),
        sa.Column("couple_id", U, sa.ForeignKey("couples.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", U, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("game", sa.String(16), nullable=False),
        sa.Column("seed", sa.Integer(), nullable=False),
        sa.Column("coop", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("joined_by", U, sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("score", sa.Integer(), nullable=True),
        sa.Column("coins", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(12), nullable=False, server_default="open"),
    )
    op.create_index("ix_pet_game_runs_couple_id", "pet_game_runs", ["couple_id"])
    op.create_index("ix_pet_game_runs_user_id", "pet_game_runs", ["user_id"])
    op.create_index("ix_pet_game_runs_joined_by", "pet_game_runs", ["joined_by"])
    op.create_index("ix_pet_game_runs_best", "pet_game_runs", ["couple_id", "game", "status"])


def downgrade() -> None:
    op.drop_table("pet_game_runs")
