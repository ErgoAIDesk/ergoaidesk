import uuid
from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Index, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base

JsonType = JSON().with_variant(JSONB(), "postgresql")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(300))
    language: Mapped[str] = mapped_column(String(5), default="id")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    sessions: Mapped[list["AnalysisSession"]] = relationship(back_populates="user", cascade="all, delete-orphan", passive_deletes=True)


class AnalysisSession(Base):
    """Satu sesi analisis. TIDAK ada kolom untuk gambar/video: hanya angka hasil dan titik kerangka."""
    __tablename__ = "analysis_sessions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    client_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    source: Mapped[str] = mapped_column(String(10))          # camera | upload | demo
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    model_name: Mapped[str] = mapped_column(String(80))
    model_version: Mapped[str] = mapped_column(String(80))
    thresholds_version: Mapped[str] = mapped_column(String(40))
    overall: Mapped[dict] = mapped_column(JsonType)
    quality: Mapped[list] = mapped_column(JsonType)
    metrics: Mapped[list] = mapped_column(JsonType)
    inputs: Mapped[dict] = mapped_column(JsonType)
    keypoints: Mapped[list] = mapped_column(JsonType)
    view: Mapped[str] = mapped_column(String(10), default="lateral", server_default="lateral")   # lateral | superior
    coverage: Mapped[dict | None] = mapped_column(JsonType, nullable=True)                         # peta keterlihatan bagian tubuh
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    user: Mapped[User] = relationship(back_populates="sessions")

    __table_args__ = (Index("ix_sessions_user_created", "user_id", "created_at"),)
