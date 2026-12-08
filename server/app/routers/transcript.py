"""转写稿读写：PUT 使用 base_version 乐观锁，冲突返回 409 与当前版本。"""
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_session
from ..models import IpProject, IpSpeaker, IpTranscriptSegment
from ..schemas import (
    AudioAssetOut,
    ProjectOut,
    SaveIn,
    SaveResultOut,
    SegmentOut,
    SpeakerChangeIn,
    SpeakerChangeOut,
    SpeakerOut,
    TranscriptDocOut,
)

router = APIRouter(prefix="/api/v1/ip/projects", tags=["transcript"])


def _project_or_404(session: Session, project_id: str) -> IpProject:
    project = session.get(IpProject, project_id)
    if project is None or project.deleted_at is not None:
        raise HTTPException(status_code=404, detail={"code": "project_not_found"})
    return project


def _segment_out(segment: IpTranscriptSegment) -> SegmentOut:
    return SegmentOut(
        id=segment.id,
        index=segment.index,
        start_ms=segment.start_ms,
        end_ms=segment.end_ms,
        text=segment.text,
        speaker_id=segment.speaker_id,
        confidence=float(segment.confidence),
        auto_modified=segment.auto_modified,
        original_text=segment.original_text,
        updated_at=segment.updated_at,
    )


def _doc(session: Session, project: IpProject) -> TranscriptDocOut:
    speakers = session.scalars(
        select(IpSpeaker).where(IpSpeaker.project_id == project.id).order_by(IpSpeaker.id)
    ).all()
    segments = session.scalars(
        select(IpTranscriptSegment)
        .where(IpTranscriptSegment.project_id == project.id, IpTranscriptSegment.deleted_at.is_(None))
        .order_by(IpTranscriptSegment.index)
    ).all()
    return TranscriptDocOut(
        project=ProjectOut(
            id=project.id,
            org_id=project.org_id,
            site_id=project.site_id,
            title=project.title,
            duration_ms=project.duration_ms,
            recorded_at=project.recorded_at,
            transcript_version=project.transcript_version,
            audio=AudioAssetOut(
                url=project.audio_url,
                duration_ms=project.duration_ms,
                retention_expired=project.audio_retention_expired,
                deleted_at=project.audio_deleted_at,
            ),
        ),
        speakers=[SpeakerOut.model_validate(s) for s in speakers],
        segments=[_segment_out(s) for s in segments],
        version=project.transcript_version,
    )


@router.get("/{project_id}/transcript", response_model=TranscriptDocOut)
def read_transcript(project_id: str, session: Session = Depends(get_session)) -> TranscriptDocOut:
    project = _project_or_404(session, project_id)
    return _doc(session, project)


@router.put("/{project_id}/transcript", response_model=SaveResultOut)
def save_transcript(
    project_id: str,
    payload: SaveIn,
    response: Response,
    session: Session = Depends(get_session),
) -> SaveResultOut:
    # 行锁避免两个校对员同时通过版本校验后互相覆盖
    project = session.execute(
        select(IpProject).where(IpProject.id == project_id).with_for_update()
    ).scalar_one_or_none()
    if project is None:
        raise HTTPException(status_code=404, detail={"code": "project_not_found"})
    if payload.base_version != project.transcript_version:
        response.status_code = 409
        raise HTTPException(
            status_code=409,
            detail={
                "code": "transcript_version_conflict",
                "current_version": project.transcript_version,
                "message": "转写稿已被他人修改，请重新加载后再编辑",
            },
        )

    existing = {
        s.id: s
        for s in session.scalars(
            select(IpTranscriptSegment).where(IpTranscriptSegment.project_id == project_id)
        )
    }
    now = datetime.now(timezone.utc)
    for item in payload.segments:
        row = existing.get(item.id)
        if row is None:
            raise HTTPException(status_code=422, detail={"code": "segment_not_found", "id": item.id})
        row.text = item.text
        row.start_ms = item.start_ms
        row.end_ms = item.end_ms
        row.speaker_id = item.speaker_id
        row.updated_at = now

    project.transcript_version += 1
    project.updated_at = now
    session.commit()
    session.refresh(project)

    segments = session.scalars(
        select(IpTranscriptSegment)
        .where(IpTranscriptSegment.project_id == project_id, IpTranscriptSegment.deleted_at.is_(None))
        .order_by(IpTranscriptSegment.index)
    ).all()
    return SaveResultOut(
        version=project.transcript_version,
        updated_at=project.updated_at,
        segments=[_segment_out(s) for s in segments],
    )


@router.patch(
    "/{project_id}/segments/{segment_id}/speaker", response_model=SpeakerChangeOut
)
def change_speaker(
    project_id: str,
    segment_id: str,
    payload: SpeakerChangeIn,
    session: Session = Depends(get_session),
) -> SpeakerChangeOut:
    project = _project_or_404(session, project_id)
    speaker = session.get(IpSpeaker, {"project_id": project_id, "id": payload.speaker_id})
    if speaker is None:
        raise HTTPException(status_code=422, detail={"code": "speaker_not_found"})
    segment = session.get(IpTranscriptSegment, {"project_id": project_id, "id": segment_id})
    if segment is None:
        raise HTTPException(status_code=404, detail={"code": "segment_not_found"})

    segment.speaker_id = payload.speaker_id
    segment.updated_at = datetime.now(timezone.utc)
    project.transcript_version += 1
    project.updated_at = segment.updated_at
    session.commit()
    session.refresh(segment)
    return SpeakerChangeOut(version=project.transcript_version, segment=_segment_out(segment))