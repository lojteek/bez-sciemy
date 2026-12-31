"""pet: nowa krzywa poziomów (E9) — przeliczenie care_xp bez utraty poziomu i postępu; pula „wypoczęty”

Revision ID: 9d3e4f506172
Revises: 8c2d3e4f5061
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "9d3e4f506172"
down_revision: Union[str, None] = "8c2d3e4f5061"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

MAX = 50
# progi zamrożone w migracji (kod aplikacji może się później zmienić)
OLD = [0] + [round(12 * (n ** 1.55)) for n in range(1, MAX)]
NEW = [0] + [round(7.5 * (n ** 2.1)) for n in range(1, MAX)]


def convert(xp: int, src: list[int], dst: list[int]) -> int:
    """Ten sam poziom i ten sam ułamek postępu do następnego poziomu w nowej krzywej."""
    lvl = max(i + 1 for i, t in enumerate(src) if xp >= t)
    if lvl >= MAX:
        return dst[-1] + max(0, xp - src[-1])
    frac = (xp - src[lvl - 1]) / max(1, src[lvl] - src[lvl - 1])
    return dst[lvl - 1] + int(frac * (dst[lvl] - dst[lvl - 1]))


def _run(src: list[int], dst: list[int]) -> None:
    bind = op.get_bind()
    rows = bind.execute(sa.text("SELECT id, care_xp FROM pets WHERE care_xp > 0")).all()
    for pid, xp in rows:
        bind.execute(sa.text("UPDATE pets SET care_xp = :x WHERE id = :i"), {"x": convert(int(xp), src, dst), "i": pid})


def upgrade() -> None:
    op.add_column("pets", sa.Column("rested", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("pets", sa.Column("rested_on", sa.Date(), nullable=True))
    _run(OLD, NEW)


def downgrade() -> None:
    _run(NEW, OLD)
    op.drop_column("pets", "rested_on")
    op.drop_column("pets", "rested")
