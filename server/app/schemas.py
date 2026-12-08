from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class SpeakerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    label: str
    short: str
    color: str


class AudioAssetOut(BaseModel):
    url: str
    duration_ms: int
    retention_expired: bool
    deleted_at: datetime | None


class ProjectOut(BaseModel):
    id: str
    org_id: str
    site_id: str
    title: str
    duration_ms: int
    recorded_at: datetime
    transcript_version: int
    audio: AudioAssetOut


class SegmentOut(BaseModel):
    id: str
    index: int
    start_ms: int
    end_ms: int
    text: str
    speaker_id: str
    confidence: float
    auto_modified: bool
    original_text: str | None
    updated_at: datetime


class TranscriptDocOut(BaseModel):
    project: ProjectOut
    speakers: list[SpeakerOut]
    segments: list[SegmentOut]
    version: int


class SaveSegmentIn(BaseModel):
    id: str
    index: int
    start_ms: int
    end_ms: int
    text: str
    speaker_id: str


class SaveIn(BaseModel):
    # 客户端最后一次读到的版本号；服务端用它做乐观锁
    base_version: int = Field(ge=1)
    segments: list[SaveSegmentIn]


class SaveResultOut(BaseModel):
    version: int
    updated_at: datetime
    segments: list[SegmentOut]


class SpeakerChangeIn(BaseModel):
    speaker_id: str


class SpeakerChangeOut(BaseModel):
    version: int
    segment: SegmentOut
