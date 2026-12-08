from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, Numeric, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


class TimestampMixin:
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    org_id: Mapped[str] = mapped_column(String(64), index=True)
    site_id: Mapped[str] = mapped_column(String(64), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    created_by: Mapped[str] = mapped_column(String(64), default="system")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class IpProject(TimestampMixin, Base):
    __tablename__ = "ip_project"

    title: Mapped[str] = mapped_column(String(200))
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    duration_ms: Mapped[int] = mapped_column(Integer)
    transcript_version: Mapped[int] = mapped_column(Integer, default=1)
    audio_url: Mapped[str] = mapped_column(String(500))
    audio_retention_expired: Mapped[bool] = mapped_column(Boolean, default=False)
    audio_deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    speakers: Mapped[list["IpSpeaker"]] = relationship(back_populates="project")
    segments: Mapped[list["IpTranscriptSegment"]] = relationship(back_populates="project")


class IpSpeaker(TimestampMixin, Base):
    """说话人按项目隔离：同一 id 在不同项目里可以复用。"""

    __tablename__ = "ip_speaker"

    project_id: Mapped[str] = mapped_column(
        ForeignKey("ip_project.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    label: Mapped[str] = mapped_column(String(64))
    short: Mapped[str] = mapped_column(String(8))
    color: Mapped[str] = mapped_column(String(16))

    project: Mapped[IpProject] = relationship(back_populates="speakers")


class IpTranscriptSegment(TimestampMixin, Base):
    """分段 id 只在项目内唯一，所以主键是 (project_id, id)。"""

    __tablename__ = "ip_transcript_segment"

    project_id: Mapped[str] = mapped_column(
        ForeignKey("ip_project.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    index: Mapped[int] = mapped_column("idx", Integer)
    start_ms: Mapped[int] = mapped_column(Integer)
    end_ms: Mapped[int] = mapped_column(Integer)
    speaker_id: Mapped[str] = mapped_column(String(64))
    text: Mapped[str] = mapped_column(Text)
    confidence: Mapped[Decimal] = mapped_column(Numeric(4, 3))
    auto_modified: Mapped[bool] = mapped_column(Boolean, default=False)
    original_text: Mapped[str | None] = mapped_column(Text, nullable=True)

    project: Mapped[IpProject] = relationship(back_populates="segments")