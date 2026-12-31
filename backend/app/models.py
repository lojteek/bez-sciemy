"""Model danych. Każdy zasób pary ma couple_id — kontrola dostępu w deps.require_member.

Zasada: nowa para nigdy nie dziedziczy danych starej (nowy couple_id, dane po couple_id).
"""
import uuid
from datetime import date, datetime

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base

J = JSONB().with_variant(JSON(), "sqlite")


def uid() -> uuid.UUID:
    return uuid.uuid4()


def pk() -> Mapped[uuid.UUID]:
    return mapped_column(UUID(as_uuid=True), primary_key=True, default=uid)


def fk(target: str, nullable: bool = False, ondelete: str = "CASCADE") -> Mapped:
    return mapped_column(UUID(as_uuid=True), ForeignKey(target, ondelete=ondelete), nullable=nullable, index=True)


def ts(nullable: bool = False, default: bool = True) -> Mapped:
    if default:
        return mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=nullable)
    return mapped_column(DateTime(timezone=True), nullable=nullable)


# ---------- Konta ----------
class User(Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = pk()
    email: Mapped[str | None] = mapped_column(String(320), unique=True)
    apple_sub: Mapped[str | None] = mapped_column(String(255), unique=True)
    google_sub: Mapped[str | None] = mapped_column(String(255), unique=True)
    name: Mapped[str] = mapped_column(String(40), default="")
    photo_key: Mapped[str | None] = mapped_column(String(255))
    locale: Mapped[str] = mapped_column(String(8), default="pl")
    tz: Mapped[str] = mapped_column(String(64), default="Europe/Warsaw")
    birthday: Mapped[date | None] = mapped_column(Date)
    eyes: Mapped[dict] = mapped_column(J, default=dict)
    notif: Mapped[dict] = mapped_column(J, default=dict)  # quiet_from, quiet_to, muted: [kategorie]
    theme: Mapped[str] = mapped_column(String(24), default="classic", server_default="classic")  # app/seasons.py THEMES
    push_token: Mapped[str | None] = mapped_column(String(255))
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    adult_consent_at: Mapped[datetime | None] = ts(nullable=True, default=False)
    created_at: Mapped[datetime] = ts()
    deleted_at: Mapped[datetime | None] = ts(nullable=True, default=False)


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = ts(default=False)
    revoked_at: Mapped[datetime | None] = ts(nullable=True, default=False)
    created_at: Mapped[datetime] = ts()


class EmailCode(Base):
    __tablename__ = "email_codes"
    id: Mapped[uuid.UUID] = pk()
    email: Mapped[str] = mapped_column(String(320), index=True)
    code_hash: Mapped[str] = mapped_column(String(64))
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    expires_at: Mapped[datetime] = ts(default=False)
    used_at: Mapped[datetime | None] = ts(nullable=True, default=False)


# ---------- Para ----------
class Couple(Base):
    __tablename__ = "couples"
    id: Mapped[uuid.UUID] = pk()
    status: Mapped[str] = mapped_column(String(16), default="active")  # active | ended
    relationship_start: Mapped[date | None] = mapped_column(Date)
    counter_mode: Mapped[str] = mapped_column(String(8), default="days")  # days | ymd
    tz: Mapped[str] = mapped_column(String(64), default="Europe/Warsaw")
    adult_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    settings: Mapped[dict] = mapped_column(J, default=dict)
    created_at: Mapped[datetime] = ts()
    ended_at: Mapped[datetime | None] = ts(nullable=True, default=False)


class CoupleMember(Base):
    __tablename__ = "couple_members"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    joined_at: Mapped[datetime] = ts()
    left_at: Mapped[datetime | None] = ts(nullable=True, default=False)
    __table_args__ = (
        # jedna aktywna para na osobę
        Index("uq_active_member", "user_id", unique=True, postgresql_where=text("left_at IS NULL")),
    )


class PairInvite(Base):
    __tablename__ = "pair_invites"
    id: Mapped[uuid.UUID] = pk()
    inviter_id: Mapped[uuid.UUID] = fk("users.id")
    code: Mapped[str] = mapped_column(String(8), index=True)
    link_token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = ts(default=False)
    used_at: Mapped[datetime | None] = ts(nullable=True, default=False)
    used_by: Mapped[uuid.UUID | None] = fk("users.id", nullable=True, ondelete="SET NULL")
    revoked_at: Mapped[datetime | None] = ts(nullable=True, default=False)
    pending_confirm: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = ts()


class Block(Base):
    __tablename__ = "blocks"
    id: Mapped[uuid.UUID] = pk()
    blocker_id: Mapped[uuid.UUID] = fk("users.id")
    blocked_id: Mapped[uuid.UUID] = fk("users.id")
    created_at: Mapped[datetime] = ts()
    __table_args__ = (UniqueConstraint("blocker_id", "blocked_id"),)


class Report(Base):
    __tablename__ = "reports"
    id: Mapped[uuid.UUID] = pk()
    reporter_id: Mapped[uuid.UUID] = fk("users.id")
    target_user_id: Mapped[uuid.UUID | None] = fk("users.id", nullable=True, ondelete="SET NULL")
    reason: Mapped[str] = mapped_column(String(32))
    note: Mapped[str] = mapped_column(String(500), default="")
    created_at: Mapped[datetime] = ts()


# ---------- Gry ----------
class GameSession(Base):
    __tablename__ = "game_sessions"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    mode: Mapped[str] = mapped_column(String(32))
    status: Mapped[str] = mapped_column(String(16), default="lobby")  # lobby|active|finished|cancelled
    sync: Mapped[str] = mapped_column(String(8), default="live")  # live | async
    length: Mapped[int] = mapped_column(Integer, default=10)
    locale: Mapped[str] = mapped_column(String(8), default="pl")
    created_by: Mapped[uuid.UUID] = fk("users.id")
    joined: Mapped[list] = mapped_column(J, default=list)  # user ids obecnych w lobby
    seq: Mapped[int] = mapped_column(Integer, default=0)
    current: Mapped[int] = mapped_column(Integer, default=0)
    settings: Mapped[dict] = mapped_column(J, default=dict)
    summary: Mapped[dict] = mapped_column(J, default=dict)
    rematch_of: Mapped[uuid.UUID | None] = fk("game_sessions.id", nullable=True, ondelete="SET NULL")
    created_at: Mapped[datetime] = ts()
    updated_at: Mapped[datetime] = ts()
    finished_at: Mapped[datetime | None] = ts(nullable=True, default=False)


class GameRound(Base):
    __tablename__ = "game_rounds"
    id: Mapped[uuid.UUID] = pk()
    session_id: Mapped[uuid.UUID] = fk("game_sessions.id")
    idx: Mapped[int] = mapped_column(Integer)
    card_id: Mapped[str] = mapped_column(String(64))
    public: Mapped[dict] = mapped_column(J, default=dict)  # treść widoczna dla obu
    private: Mapped[dict] = mapped_column(J, default=dict)  # {user_id: {...}} — tylko dla właściciela
    status: Mapped[str] = mapped_column(String(16), default="pending")  # pending|answering|revealed|skipped|timed_out
    deadline: Mapped[datetime | None] = ts(nullable=True, default=False)
    result: Mapped[dict] = mapped_column(J, default=dict)
    revealed_at: Mapped[datetime | None] = ts(nullable=True, default=False)
    __table_args__ = (UniqueConstraint("session_id", "idx"),)


class GameAnswer(Base):
    __tablename__ = "game_answers"
    id: Mapped[uuid.UUID] = pk()
    round_id: Mapped[uuid.UUID] = fk("game_rounds.id")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    answer: Mapped[dict] = mapped_column(J, default=dict)
    idem_key: Mapped[str] = mapped_column(String(64))
    resolved: Mapped[bool | None] = mapped_column(Boolean)  # ręczne rozstrzygnięcie trafności typu (tekst)
    created_at: Mapped[datetime] = ts()
    __table_args__ = (UniqueConstraint("round_id", "user_id"),)


class GameEvent(Base):
    """Publiczne zdarzenia (bez cudzych odpowiedzi) — do odtwarzania i reconnectu."""

    __tablename__ = "game_events"
    id: Mapped[uuid.UUID] = pk()
    session_id: Mapped[uuid.UUID] = fk("game_sessions.id")
    seq: Mapped[int] = mapped_column(Integer)
    type: Mapped[str] = mapped_column(String(32))
    payload: Mapped[dict] = mapped_column(J, default=dict)
    created_at: Mapped[datetime] = ts()
    __table_args__ = (UniqueConstraint("session_id", "seq"),)


class CardHistory(Base):
    __tablename__ = "card_history"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    card_id: Mapped[str] = mapped_column(String(64))
    used_at: Mapped[datetime] = ts()
    __table_args__ = (Index("ix_card_hist", "couple_id", "card_id"),)


class CustomCard(Base):
    """Własne propozycje pary (np. do wspólnego wyboru jedzenia)."""

    __tablename__ = "custom_cards"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    deck: Mapped[str] = mapped_column(String(32))
    text: Mapped[str] = mapped_column(String(200))
    tags: Mapped[list] = mapped_column(J, default=list)
    created_by: Mapped[uuid.UUID] = fk("users.id")
    created_at: Mapped[datetime] = ts()


class Favorite(Base):
    __tablename__ = "favorites"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    mode: Mapped[str] = mapped_column(String(32))
    __table_args__ = (UniqueConstraint("user_id", "mode"),)


# ---------- Bliskość ----------
class Mood(Base):
    __tablename__ = "moods"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    expression: Mapped[str] = mapped_column(String(24))
    message: Mapped[str] = mapped_column(String(140), default="")
    need: Mapped[str | None] = mapped_column(String(24))
    set_at: Mapped[datetime] = ts()
    expires_at: Mapped[datetime] = ts(default=False)
    cleared_at: Mapped[datetime | None] = ts(nullable=True, default=False)


class Reaction(Base):
    __tablename__ = "reactions"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    from_id: Mapped[uuid.UUID] = fk("users.id")
    to_id: Mapped[uuid.UUID] = fk("users.id")
    kind: Mapped[str] = mapped_column(String(16))  # kiss|hug|heart|miss
    idem_key: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = ts()


class DailyItem(Base):
    __tablename__ = "daily_items"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    day: Mapped[date] = mapped_column(Date)
    kind: Mapped[str] = mapped_column(String(16))  # question|challenge|mission|forbidden|duet
    card_id: Mapped[str] = mapped_column(String(64))
    data: Mapped[dict] = mapped_column(J, default=dict)
    __table_args__ = (UniqueConstraint("couple_id", "day", "kind"),)


class DailyAnswer(Base):
    __tablename__ = "daily_answers"
    id: Mapped[uuid.UUID] = pk()
    item_id: Mapped[uuid.UUID] = fk("daily_items.id")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    answer: Mapped[dict] = mapped_column(J, default=dict)
    created_at: Mapped[datetime] = ts()
    __table_args__ = (UniqueConstraint("item_id", "user_id"),)


class XpLedger(Base):
    """Idempotentne naliczanie: (couple_id, source, source_id) unikalne."""

    __tablename__ = "xp_ledger"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    source: Mapped[str] = mapped_column(String(32))
    source_id: Mapped[str] = mapped_column(String(80))
    amount: Mapped[int] = mapped_column(Integer)
    coins: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = ts()
    __table_args__ = (UniqueConstraint("couple_id", "source", "source_id"),)


class ActivityDay(Base):
    """Dzień aktywności pary (do serii). Seria liczona z dni, w których oboje coś zrobili."""

    __tablename__ = "activity_days"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    day: Mapped[date] = mapped_column(Date)
    __table_args__ = (UniqueConstraint("couple_id", "user_id", "day"),)


class Badge(Base):
    __tablename__ = "badges"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    badge: Mapped[str] = mapped_column(String(32))
    created_at: Mapped[datetime] = ts()
    __table_args__ = (UniqueConstraint("couple_id", "badge"),)


class Challenge30(Base):
    __tablename__ = "challenge30"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    started_on: Mapped[date] = mapped_column(Date)
    paused_at: Mapped[date | None] = mapped_column(Date)
    paused_days: Mapped[int] = mapped_column(Integer, default=0)
    done_days: Mapped[list] = mapped_column(J, default=list)
    status: Mapped[str] = mapped_column(String(16), default="active")  # active|paused|done|stopped


class Pet(Base):
    __tablename__ = "pets"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    name: Mapped[str] = mapped_column(String(24), default="Pestka")
    species: Mapped[str] = mapped_column(String(16), default="chmurka")
    xp: Mapped[int] = mapped_column(Integer, default=0)
    fullness: Mapped[int] = mapped_column(Integer, default=70)  # 0-100, bez kar za nieobecność
    joy: Mapped[int] = mapped_column(Integer, default=70)
    outfit: Mapped[dict] = mapped_column(J, default=dict)
    home: Mapped[dict] = mapped_column(J, default=dict)
    version: Mapped[int] = mapped_column(Integer, default=0)
    # --- gra zwierzaka (petgame): potrzeby liczone leniwie od needs_at; joy = „zabawa” ---
    energy: Mapped[int] = mapped_column(Integer, default=80, server_default="80")
    hygiene: Mapped[int] = mapped_column(Integer, default=80, server_default="80")
    closeness: Mapped[int] = mapped_column(Integer, default=70, server_default="70")
    needs_at: Mapped[datetime | None] = ts(nullable=True, default=False)
    sleep_since: Mapped[datetime | None] = ts(nullable=True, default=False)
    care_xp: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    personality: Mapped[str] = mapped_column(String(16), default="curious", server_default="curious")
    look: Mapped[dict] = mapped_column(J, default=dict, server_default="{}")
    pantry: Mapped[dict] = mapped_column(J, default=dict, server_default="{}")  # {food_id: liczba}; podstawowe jedzenie bez limitu
    tricks: Mapped[dict] = mapped_column(J, default=dict, server_default="{}")  # {trick_id: 0-100}
    adopt: Mapped[dict] = mapped_column(J, default=dict, server_default="{}")  # propozycje adopcji obu osób
    adopted_at: Mapped[datetime | None] = ts(nullable=True, default=False)
    # sklep E4: wystrój pokoi {room: {wall, floor, bed, items: [{id, x, y}]}}, zapisane stylizacje [{name, outfit, fav}]
    decor: Mapped[dict] = mapped_column(J, default=dict, server_default="{}")
    looks: Mapped[list] = mapped_column(J, default=list, server_default="[]")
    decor_version: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    # E9: pula „wypoczęty” — XP opieki x2 po przerwie (rzadziej grające pary nie zostają w tyle); rested_on = dzień pary
    rested: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    rested_on: Mapped[date | None] = mapped_column(Date, nullable=True)
    __table_args__ = (UniqueConstraint("couple_id"),)


class PetEvent(Base):
    """Krótka historia wspólnej opieki („Ola przygotowała śniadanie”). Bez rankingów opiekunów."""

    __tablename__ = "pet_events"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    user_id: Mapped[uuid.UUID | None] = fk("users.id", nullable=True, ondelete="SET NULL")
    kind: Mapped[str] = mapped_column(String(24))
    data: Mapped[dict] = mapped_column(J, default=dict)
    created_at: Mapped[datetime] = ts()


class InventoryItem(Base):
    __tablename__ = "inventory"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    item_id: Mapped[str] = mapped_column(String(48))
    source: Mapped[str] = mapped_column(String(16))  # reward | purchase | starter
    created_at: Mapped[datetime] = ts()
    __table_args__ = (UniqueConstraint("couple_id", "item_id"),)


class PetGameRun(Base):
    """Jedna rozgrywka minigry: ziarno i czas startu od serwera, wynik zapisany raz (rekordy i nagrody)."""

    __tablename__ = "pet_game_runs"
    __table_args__ = (Index("ix_pet_game_runs_best", "couple_id", "game", "status"),)
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    game: Mapped[str] = mapped_column(String(16))
    seed: Mapped[int] = mapped_column(Integer)
    coop: Mapped[bool] = mapped_column(Boolean, default=False)
    joined_by: Mapped[uuid.UUID | None] = fk("users.id", nullable=True, ondelete="SET NULL")
    started_at: Mapped[datetime] = ts()
    finished_at: Mapped[datetime | None] = ts(nullable=True, default=False)
    score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    coins: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(12), default="open")  # open | done | rejected | expired


class PetAction(Base):
    __tablename__ = "pet_actions"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    action: Mapped[str] = mapped_column(String(16))
    idem_key: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = ts()


class DesireChoice(Base):
    """Match pragnień — nigdy nie wysyłane partnerowi; ujawniane tylko wzajemne tak."""

    __tablename__ = "desire_choices"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    item_id: Mapped[str] = mapped_column(String(64))
    choice: Mapped[str] = mapped_column(String(8))  # yes|maybe|no
    updated_at: Mapped[datetime] = ts()
    __table_args__ = (UniqueConstraint("couple_id", "user_id", "item_id"),)


class LoveTouchConsent(Base):
    __tablename__ = "love_touch_consents"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    expires_at: Mapped[datetime] = ts(default=False)


class LocationShare(Base):
    """Bez historii: jeden wiersz na osobę, nadpisywany, przybliżony (siatka ~1 km), wygasa."""

    __tablename__ = "location_shares"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    consent: Mapped[bool] = mapped_column(Boolean, default=False)
    lat: Mapped[float | None] = mapped_column(Float)
    lng: Mapped[float | None] = mapped_column(Float)
    updated_at: Mapped[datetime | None] = ts(nullable=True, default=False)
    expires_at: Mapped[datetime | None] = ts(nullable=True, default=False)
    __table_args__ = (UniqueConstraint("couple_id", "user_id"),)


# ---------- Widżety ----------
class WidgetDesign(Base):
    __tablename__ = "widget_designs"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    kind: Mapped[str] = mapped_column(String(24))
    name: Mapped[str] = mapped_column(String(40), default="")
    config: Mapped[dict] = mapped_column(J, default=dict)
    version: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[datetime] = ts()
    updated_at: Mapped[datetime] = ts()


# ---------- My ----------
class Media(Base):
    __tablename__ = "media"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID | None] = fk("couples.id", nullable=True)
    owner_id: Mapped[uuid.UUID] = fk("users.id")
    key: Mapped[str] = mapped_column(String(255))
    mime: Mapped[str] = mapped_column(String(64))
    size: Mapped[int] = mapped_column(Integer)
    kind: Mapped[str] = mapped_column(String(16), default="photo")  # photo|audio|avatar|blur
    created_at: Mapped[datetime] = ts()


class Memory(Base):
    __tablename__ = "memories"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    author_id: Mapped[uuid.UUID] = fk("users.id")
    title: Mapped[str] = mapped_column(String(120))
    body: Mapped[str] = mapped_column(Text, default="")
    day: Mapped[date] = mapped_column(Date)
    album: Mapped[str] = mapped_column(String(60), default="")
    media_id: Mapped[uuid.UUID | None] = fk("media.id", nullable=True, ondelete="SET NULL")
    milestone: Mapped[bool] = mapped_column(Boolean, default=False)
    place_label: Mapped[str] = mapped_column(String(120), default="")
    lat: Mapped[float | None] = mapped_column(Float)
    lng: Mapped[float | None] = mapped_column(Float)
    in_quiz: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = ts()


class CalendarEvent(Base):
    __tablename__ = "calendar_events"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    created_by: Mapped[uuid.UUID] = fk("users.id")
    kind: Mapped[str] = mapped_column(String(16))  # anniversary|birthday|trip|date|plan
    title: Mapped[str] = mapped_column(String(120))
    day: Mapped[date] = mapped_column(Date)
    time: Mapped[str | None] = mapped_column(String(5))
    repeat: Mapped[str] = mapped_column(String(8), default="none")  # none|yearly|monthly|weekly
    remind_days: Mapped[int | None] = mapped_column(Integer)
    note: Mapped[str] = mapped_column(String(500), default="")
    created_at: Mapped[datetime] = ts()


class ListItem(Base):
    __tablename__ = "list_items"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    owner_id: Mapped[uuid.UUID] = fk("users.id")
    list: Mapped[str] = mapped_column(String(16))  # dream|gift|coupon|later
    title: Mapped[str] = mapped_column(String(160))
    note: Mapped[str] = mapped_column(String(500), default="")
    progress: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(16), default="open")  # open|given|redeemed|done
    bought_by: Mapped[uuid.UUID | None] = fk("users.id", nullable=True, ondelete="SET NULL")  # prywatne
    to_id: Mapped[uuid.UUID | None] = fk("users.id", nullable=True, ondelete="SET NULL")
    created_at: Mapped[datetime] = ts()
    updated_at: Mapped[datetime] = ts()


class PiggyGoal(Base):
    __tablename__ = "piggy_goals"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    title: Mapped[str] = mapped_column(String(80))
    target_minor: Mapped[int] = mapped_column(Integer)
    currency: Mapped[str] = mapped_column(String(3), default="PLN")
    created_at: Mapped[datetime] = ts()


class MoneyEntry(Base):
    __tablename__ = "money_entries"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    goal_id: Mapped[uuid.UUID | None] = fk("piggy_goals.id", nullable=True)
    kind: Mapped[str] = mapped_column(String(12))  # deposit|expense
    amount_minor: Mapped[int] = mapped_column(Integer)
    currency: Mapped[str] = mapped_column(String(3), default="PLN")
    split: Mapped[dict] = mapped_column(J, default=dict)  # {user_id: udział 0-100}
    title: Mapped[str] = mapped_column(String(120), default="")
    idem_key: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = ts()


class Manual(Base):
    __tablename__ = "manuals"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    fields: Mapped[dict] = mapped_column(J, default=dict)
    updated_at: Mapped[datetime] = ts()
    __table_args__ = (UniqueConstraint("user_id", "couple_id"),)


class Letter(Base):
    """Prywatne radio (voice), Otwórz kiedy… (open_when), Kapsuła czasu (capsule)."""

    __tablename__ = "letters"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    from_id: Mapped[uuid.UUID] = fk("users.id")
    kind: Mapped[str] = mapped_column(String(12))  # voice|open_when|capsule|note
    occasion: Mapped[str] = mapped_column(String(80), default="")
    body: Mapped[str] = mapped_column(Text, default="")
    media_id: Mapped[uuid.UUID | None] = fk("media.id", nullable=True, ondelete="SET NULL")
    deliver_at: Mapped[datetime | None] = ts(nullable=True, default=False)
    opened_at: Mapped[datetime | None] = ts(nullable=True, default=False)
    created_at: Mapped[datetime] = ts()


class CanvasStroke(Base):
    __tablename__ = "canvas_strokes"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    canvas: Mapped[str] = mapped_column(String(40), default="main")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    seq: Mapped[int] = mapped_column(Integer)
    stroke: Mapped[dict] = mapped_column(J)
    undone: Mapped[bool] = mapped_column(Boolean, default=False)
    idem_key: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = ts()


class Makeup(Base):
    """Pogódźmy się: odpowiedzi ukryte, odkrycie po potwierdzeniu obojga."""

    __tablename__ = "makeups"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    started_by: Mapped[uuid.UUID] = fk("users.id")
    status: Mapped[str] = mapped_column(String(12), default="open")  # open|revealed|aborted
    answers: Mapped[dict] = mapped_column(J, default=dict)  # {user_id: {hurt, need, better}}
    confirmed: Mapped[list] = mapped_column(J, default=list)
    created_at: Mapped[datetime] = ts()


class PhotoDuet(Base):
    __tablename__ = "photo_duets"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    day: Mapped[date] = mapped_column(Date)
    moment_at: Mapped[datetime] = ts(default=False)
    photos: Mapped[dict] = mapped_column(J, default=dict)  # {user_id: media_id}
    collage_consent: Mapped[list] = mapped_column(J, default=list)
    __table_args__ = (UniqueConstraint("couple_id", "day"),)


class SecretPhoto(Base):
    __tablename__ = "secret_photos"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    from_id: Mapped[uuid.UUID] = fk("users.id")
    original_id: Mapped[uuid.UUID | None] = fk("media.id", nullable=True, ondelete="SET NULL")
    blur_id: Mapped[uuid.UUID | None] = fk("media.id", nullable=True, ondelete="SET NULL")
    task: Mapped[str] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(12), default="locked")  # locked|claimed|unlocked|declined|deleted
    created_at: Mapped[datetime] = ts()


class Entitlement(Base):
    __tablename__ = "entitlements"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")  # uprawnienie zostaje przy kupującym
    product: Mapped[str] = mapped_column(String(32))  # premium_month|premium_year|premium_life|cosmetic:*
    platform: Mapped[str] = mapped_column(String(12))
    original_tx: Mapped[str] = mapped_column(String(128), unique=True)
    status: Mapped[str] = mapped_column(String(12), default="active")  # active|cancelled|refunded|expired
    expires_at: Mapped[datetime | None] = ts(nullable=True, default=False)
    auto_renew: Mapped[bool] = mapped_column(Boolean, default=True)
    updated_at: Mapped[datetime] = ts()


class UsageCounter(Base):
    __tablename__ = "usage_counters"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    key: Mapped[str] = mapped_column(String(32))  # rounds:2027-02-14, dates:2027-02
    value: Mapped[int] = mapped_column(Integer, default=0)
    __table_args__ = (UniqueConstraint("couple_id", "key"),)


class Job(Base):
    """Kolejka zadań w Postgres (FOR UPDATE SKIP LOCKED) — kapsuły, przypomnienia, wygasanie."""

    __tablename__ = "jobs"
    id: Mapped[uuid.UUID] = pk()
    kind: Mapped[str] = mapped_column(String(32))
    run_at: Mapped[datetime] = ts(default=False)
    payload: Mapped[dict] = mapped_column(J, default=dict)
    couple_id: Mapped[uuid.UUID | None] = fk("couples.id", nullable=True)
    status: Mapped[str] = mapped_column(String(12), default="queued")  # queued|done|failed|cancelled
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = ts()
    __table_args__ = (Index("ix_jobs_due", "status", "run_at"),)


class Notification(Base):
    """Skrzynka powiadomień (in-app + push). Treść push zawsze ogólna."""

    __tablename__ = "notifications"
    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    couple_id: Mapped[uuid.UUID | None] = fk("couples.id", nullable=True)
    category: Mapped[str] = mapped_column(String(16))
    title_key: Mapped[str] = mapped_column(String(48))
    link: Mapped[str] = mapped_column(String(120))
    pushed: Mapped[bool] = mapped_column(Boolean, default=False)
    read_at: Mapped[datetime | None] = ts(nullable=True, default=False)
    created_at: Mapped[datetime] = ts()


# ---------- Myślę o Tobie ----------
class ThoughtPing(Base):
    """Kliknięcie „Myślę o Tobie”. Czas wyznacza serwer. Jedno kliknięcie = najwyżej jedno dopasowanie."""

    __tablename__ = "thought_pings"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    status: Mapped[str] = mapped_column(String(12), default="pending")  # pending|matched|expired|cancelled
    idem_key: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = ts(default=False)
    match_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    notified: Mapped[bool] = mapped_column(Boolean, default=False)  # delikatne powiadomienie po oknie (tylko raz)
    __table_args__ = (
        # jedna aktywna próba na osobę
        Index("uq_thought_pending", "user_id", unique=True, postgresql_where=text("status = 'pending'")),
        Index("ix_thought_couple_time", "couple_id", "created_at"),
    )


class ThoughtMatch(Base):
    __tablename__ = "thought_matches"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    first_ping: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), unique=True)
    second_ping: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), unique=True)
    delta_ms: Mapped[int] = mapped_column(Integer)
    tier: Mapped[str] = mapped_column(String(12))
    local_day: Mapped[date] = mapped_column(Date)
    local_hour: Mapped[int] = mapped_column(Integer)
    saved: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = ts(default=False)


# ---------- Monety: wydatki (saldo = monety z xp_ledger − wydatki) ----------
class CoinSpend(Base):
    __tablename__ = "coin_spends"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    source: Mapped[str] = mapped_column(String(24))  # garden_seed|garden_item
    source_id: Mapped[str] = mapped_column(String(80))
    coins: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = ts()
    __table_args__ = (UniqueConstraint("couple_id", "source", "source_id"),)


# ---------- Wspólny ogródek ----------
class Garden(Base):
    __tablename__ = "gardens"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    water: Mapped[int] = mapped_column(Integer, default=50)
    water_cap: Mapped[int] = mapped_column(Integer, default=200)
    seeds: Mapped[dict] = mapped_column(J, default=dict)  # {species_id: liczba}
    background: Mapped[str] = mapped_column(String(24), default="meadow")
    version: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = ts()
    __table_args__ = (UniqueConstraint("couple_id"),)


class WaterLedger(Base):
    """Idempotentne nagrody wody; dzienny limit liczony po local_day pary."""

    __tablename__ = "water_ledger"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    source: Mapped[str] = mapped_column(String(24))
    source_id: Mapped[str] = mapped_column(String(80))
    amount: Mapped[int] = mapped_column(Integer)
    local_day: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime] = ts()
    __table_args__ = (UniqueConstraint("couple_id", "source", "source_id"), Index("ix_water_day", "couple_id", "local_day"))


class Plant(Base):
    __tablename__ = "plants"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    species: Mapped[str] = mapped_column(String(32))
    name: Mapped[str] = mapped_column(String(24), default="")
    area: Mapped[int] = mapped_column(Integer, default=1)
    x: Mapped[int | None] = mapped_column(Integer)
    y: Mapped[int | None] = mapped_column(Integer)
    pot: Mapped[str] = mapped_column(String(24), default="pot_clay")
    planted_by: Mapped[uuid.UUID] = fk("users.id")
    planted_at: Mapped[datetime] = ts(default=False)
    water_given: Mapped[int] = mapped_column(Integer, default=0)
    bloomed_at: Mapped[datetime | None] = ts(nullable=True, default=False)
    archived: Mapped[bool] = mapped_column(Boolean, default=False)  # przeniesiona do kolekcji (zwalnia miejsce)
    memory_id: Mapped[uuid.UUID | None] = fk("memories.id", nullable=True, ondelete="SET NULL")


class GardenItem(Base):
    """Dekoracja (każdy egzemplarz osobno). x/y = None → w schowku."""

    __tablename__ = "garden_items"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    item_id: Mapped[str] = mapped_column(String(32))
    area: Mapped[int] = mapped_column(Integer, default=1)
    x: Mapped[int | None] = mapped_column(Integer)
    y: Mapped[int | None] = mapped_column(Integer)
    source: Mapped[str] = mapped_column(String(16), default="coins")  # coins|starter|reward|premium
    created_at: Mapped[datetime] = ts()


class GardenAction(Base):
    """Idempotencja i limity akcji ogródka (podlewanie, zakupy, wizyty)."""

    __tablename__ = "garden_actions"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    action: Mapped[str] = mapped_column(String(16))
    target: Mapped[str] = mapped_column(String(64), default="")
    idem_key: Mapped[str] = mapped_column(String(64), unique=True)
    local_day: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime] = ts()
    __table_args__ = (Index("ix_garden_actions_day", "couple_id", "local_day", "action"),)


class TreeOrnament(Base):
    """Zawieszka na drzewie związku: wspomnienie, ważna data lub krótka wiadomość."""

    __tablename__ = "tree_ornaments"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    author_id: Mapped[uuid.UUID] = fk("users.id")
    kind: Mapped[str] = mapped_column(String(12))  # memory|date|note
    memory_id: Mapped[uuid.UUID | None] = fk("memories.id", nullable=True, ondelete="CASCADE")
    event_id: Mapped[uuid.UUID | None] = fk("calendar_events.id", nullable=True, ondelete="CASCADE")
    text: Mapped[str] = mapped_column(String(80), default="")
    slot: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = ts()
    __table_args__ = (UniqueConstraint("couple_id", "slot"),)


# ---------- Gdzie jemy? (Restaurant Match) ----------
class EatSession(Base):
    """Sesja wyboru restauracji. Pula miejsc wspólna; dane lokali trzymane tylko do wygaśnięcia sesji."""

    __tablename__ = "eat_sessions"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    created_by: Mapped[uuid.UUID] = fk("users.id")
    status: Mapped[str] = mapped_column(String(12), default="invited")  # invited|active|done|cancelled|expired
    provider: Mapped[str] = mapped_column(String(16))
    center: Mapped[dict] = mapped_column(J, default=dict)  # {lat,lng,label,source}
    filters: Mapped[dict] = mapped_column(J, default=dict)
    size: Mapped[int] = mapped_column(Integer, default=20)
    pool: Mapped[list] = mapped_column(J, default=list)  # [{id, ...pola karty}] — wygasa razem z sesją
    pool_state: Mapped[dict] = mapped_column(J, default=dict)  # kolejne partie / tokeny stron
    winner: Mapped[str | None] = mapped_column(String(160))
    created_at: Mapped[datetime] = ts()
    accepted_at: Mapped[datetime | None] = ts(nullable=True, default=False)
    expires_at: Mapped[datetime] = ts(default=False)
    __table_args__ = (Index("ix_eat_couple", "couple_id", "created_at"),)


class EatChoice(Base):
    __tablename__ = "eat_choices"
    id: Mapped[uuid.UUID] = pk()
    session_id: Mapped[uuid.UUID] = fk("eat_sessions.id")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    place_id: Mapped[str] = mapped_column(String(160))
    choice: Mapped[str] = mapped_column(String(8))  # yes|no|super
    created_at: Mapped[datetime] = ts()
    __table_args__ = (UniqueConstraint("session_id", "user_id", "place_id"),)


class EatMatch(Base):
    __tablename__ = "eat_matches"
    id: Mapped[uuid.UUID] = pk()
    session_id: Mapped[uuid.UUID] = fk("eat_sessions.id")
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    place_id: Mapped[str] = mapped_column(String(160))
    super_both: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = ts()
    __table_args__ = (UniqueConstraint("session_id", "place_id"),)


class EatPrefs(Base):
    """Wykluczenia jednej osoby (kuchnie, konkretne lokale) — łączone dla pary przy budowie puli."""

    __tablename__ = "eat_prefs"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    exclude_cuisines: Mapped[list] = mapped_column(J, default=list)
    exclude_places: Mapped[list] = mapped_column(J, default=list)
    __table_args__ = (UniqueConstraint("couple_id", "user_id"),)


class EatVisit(Base):
    """Potwierdzona wizyta (dopiero po „Jak było?” — samo polubienie nie oznacza odwiedzin)."""

    __tablename__ = "eat_visits"
    id: Mapped[uuid.UUID] = pk()
    couple_id: Mapped[uuid.UUID] = fk("couples.id")
    session_id: Mapped[uuid.UUID | None] = fk("eat_sessions.id", nullable=True, ondelete="SET NULL")
    place_id: Mapped[str] = mapped_column(String(160))
    name: Mapped[str] = mapped_column(String(120))  # etykieta zapisana przez parę (ich historia)
    city: Mapped[str] = mapped_column(String(80), default="")
    cuisine: Mapped[str] = mapped_column(String(24), default="")
    status: Mapped[str] = mapped_column(String(12), default="planned")  # planned|saved|visited|skipped
    source: Mapped[str] = mapped_column(String(16), default="")  # dostawca danych (google|fixture)
    lat: Mapped[float | None] = mapped_column(Float)
    lng: Mapped[float | None] = mapped_column(Float)
    geo_at: Mapped[datetime | None] = ts(nullable=True, default=False)  # Google: współrzędne najwyżej 30 dni
    planned_for: Mapped[date | None] = mapped_column(Date)
    visited_on: Mapped[date | None] = mapped_column(Date)
    memory_id: Mapped[uuid.UUID | None] = fk("memories.id", nullable=True, ondelete="SET NULL")
    created_at: Mapped[datetime] = ts()


class EatReview(Base):
    """Prywatna ocena jednej osoby. Partner widzi tylko zbiorcze statystyki, nie cudzą notatkę."""

    __tablename__ = "eat_reviews"
    id: Mapped[uuid.UUID] = pk()
    visit_id: Mapped[uuid.UUID] = fk("eat_visits.id")
    user_id: Mapped[uuid.UUID] = fk("users.id")
    rating: Mapped[int] = mapped_column(Integer)
    comment: Mapped[str] = mapped_column(String(280), default="")
    dish: Mapped[str] = mapped_column(String(80), default="")
    cost_minor: Mapped[int | None] = mapped_column(Integer)
    currency: Mapped[str] = mapped_column(String(3), default="")
    media_id: Mapped[uuid.UUID | None] = fk("media.id", nullable=True, ondelete="SET NULL")
    want_back: Mapped[bool | None] = mapped_column(Boolean)
    created_at: Mapped[datetime] = ts()
    __table_args__ = (UniqueConstraint("visit_id", "user_id"),)


class ApiUsage(Base):
    """Monitoring kosztów zewnętrznych API: liczba wywołań na dzień i SKU."""

    __tablename__ = "api_usage"
    id: Mapped[uuid.UUID] = pk()
    day: Mapped[date] = mapped_column(Date)
    provider: Mapped[str] = mapped_column(String(16))
    sku: Mapped[str] = mapped_column(String(32))
    calls: Mapped[int] = mapped_column(Integer, default=0)
    __table_args__ = (UniqueConstraint("day", "provider", "sku"),)
