"""把前端 mock 数据写入 PostgreSQL，供真实接口与 E2E 联调使用。"""
from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

from sqlalchemy import delete
from sqlalchemy.orm import Session

from .db import SessionLocal
from .models import IpProject, IpSpeaker, IpTranscriptSegment

DEFAULT_MOCK = Path(__file__).resolve().parents[2] / "src" / "mocks" / "transcript-800.json"


def _dt(value: str | None) -> datetime | None:
    if not value:
        return None
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def seed_projects(session: Session, mock_path: Path | str | None = None) -> list[str]:
    data = json.loads(Path(mock_path or DEFAULT_MOCK).read_text(encoding="utf-8"))
    base = data["project"]
    variants = [
        {
            "id": "p-1001",
            "title": base["title"],
            "retention_expired": False,
            "audio_deleted_at": None,
        },
        {
            "id": "p-1002",
            "title": base["title"] + "（音频已过保留期）",
            "retention_expired": True,
            "audio_deleted_at": _dt("2026-12-02T00:00:00Z"),
        },
    ]

    for variant in variants:
        project_id = variant["id"]
        session.execute(delete(IpTranscriptSegment).where(IpTranscriptSegment.project_id == project_id))
        session.execute(delete(IpSpeaker).where(IpSpeaker.project_id == project_id))
        session.execute(delete(IpProject).where(IpProject.id == project_id))

        session.add(
            IpProject(
                id=project_id,
                org_id=base["org_id"],
                site_id=base["site_id"],
                title=variant["title"],
                recorded_at=_dt(base["recorded_at"]),
                duration_ms=base["duration_ms"],
                transcript_version=base["transcript_version"],
                audio_url=base["audio"]["url"],
                audio_retention_expired=variant["retention_expired"],
                audio_deleted_at=variant["audio_deleted_at"],
                created_by="seed",
            )
        )
        session.flush()

        for speaker in data["speakers"]:
            session.add(
                IpSpeaker(
                    id=speaker["id"],
                    org_id=base["org_id"],
                    site_id=base["site_id"],
                    project_id=project_id,
                    label=speaker["label"],
                    short=speaker["short"],
                    color=speaker["color"],
                    created_by="seed",
                )
            )

        for segment in data["segments"]:
            session.add(
                IpTranscriptSegment(
                    id=segment["id"],
                    org_id=base["org_id"],
                    site_id=base["site_id"],
                    project_id=project_id,
                    index=segment["index"],
                    start_ms=segment["start_ms"],
                    end_ms=segment["end_ms"],
                    speaker_id=segment["speaker_id"],
                    text=segment["text"],
                    confidence=segment["confidence"],
                    auto_modified=segment["auto_modified"],
                    original_text=segment["original_text"],
                    created_by="seed",
                )
            )
    session.commit()
    return [v["id"] for v in variants]


if __name__ == "__main__":
    with SessionLocal() as session:
        ids = seed_projects(session)
    print("seeded projects:", ", ".join(ids))
