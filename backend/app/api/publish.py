from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import Optional
from datetime import date

from app.db.database import get_db
from app.schemas.publish import (
    PublishPrepareRequest,
    PublishPrepareResponse,
    CalendarEntryCreate,
    CalendarEntryUpdate,
    CalendarEntryResponse,
    CalendarListResponse,
    PerformanceUpdate,
    PublishRecordResponse,
    PublishRecordListResponse,
)
from app.models.publish_record import PublishRecord
from app.models.posting_calendar import PostingCalendar
from app.models.video_project import VideoProject
from app.services.analytics import suggest_caption_and_hashtags

router = APIRouter()


@router.post("/prepare", response_model=PublishPrepareResponse)
async def prepare_publish(
    request: PublishPrepareRequest,
    db: Session = Depends(get_db),
):
    """Generate caption and hashtag suggestions for a video project."""
    project = db.query(VideoProject).filter(VideoProject.id == request.video_project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Video project not found")

    suggestions = suggest_caption_and_hashtags(db, project)

    # Create or update publish record
    record = db.query(PublishRecord).filter(
        PublishRecord.video_project_id == project.id
    ).first()

    if not record:
        record = PublishRecord(
            video_project_id=project.id,
            platform="tiktok",
            suggested_caption=suggestions["caption"],
            suggested_hashtags=suggestions["hashtags"],
        )
        db.add(record)
    else:
        record.suggested_caption = suggestions["caption"]
        record.suggested_hashtags = suggestions["hashtags"]

    db.commit()
    db.refresh(record)

    return PublishPrepareResponse(
        record_id=record.id,
        suggested_caption=suggestions["caption"],
        suggested_hashtags=suggestions["hashtags"],
        video_file_path=project.output_file_path or "",
    )


@router.get("/records", response_model=PublishRecordListResponse)
async def list_publish_records(
    db: Session = Depends(get_db),
):
    """List all publish records."""
    records = db.query(PublishRecord).order_by(PublishRecord.created_at.desc()).all()
    return PublishRecordListResponse(records=records, total=len(records))


@router.patch("/records/{record_id}/stats", response_model=PublishRecordResponse)
async def update_performance(
    record_id: int,
    stats: PerformanceUpdate,
    db: Session = Depends(get_db),
):
    """Update TikTok performance stats for a published video."""
    record = db.query(PublishRecord).filter(PublishRecord.id == record_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Publish record not found")

    update_data = stats.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(record, key, value)

    db.commit()
    db.refresh(record)
    return record


# --- Posting Calendar ---

@router.post("/calendar", response_model=CalendarEntryResponse)
async def create_calendar_entry(
    entry_data: CalendarEntryCreate,
    db: Session = Depends(get_db),
):
    """Add a video to the posting calendar."""
    entry = PostingCalendar(
        video_project_id=entry_data.video_project_id,
        scheduled_date=entry_data.scheduled_date,
        scheduled_time=entry_data.scheduled_time,
        status="scheduled",
        notes=entry_data.notes or "",
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


@router.get("/calendar", response_model=CalendarListResponse)
async def list_calendar(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    status: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """List posting calendar entries."""
    query = db.query(PostingCalendar)

    if start_date:
        query = query.filter(PostingCalendar.scheduled_date >= start_date)
    if end_date:
        query = query.filter(PostingCalendar.scheduled_date <= end_date)
    if status:
        query = query.filter(PostingCalendar.status == status)

    entries = query.order_by(PostingCalendar.scheduled_date.asc(), PostingCalendar.scheduled_time.asc()).all()
    return CalendarListResponse(entries=entries, total=len(entries))


@router.patch("/calendar/{entry_id}", response_model=CalendarEntryResponse)
async def update_calendar_entry(
    entry_id: int,
    entry_data: CalendarEntryUpdate,
    db: Session = Depends(get_db),
):
    """Update a calendar entry."""
    entry = db.query(PostingCalendar).filter(PostingCalendar.id == entry_id).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Calendar entry not found")

    update_data = entry_data.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(entry, key, value)

    db.commit()
    db.refresh(entry)
    return entry


@router.delete("/calendar/{entry_id}")
async def delete_calendar_entry(
    entry_id: int,
    db: Session = Depends(get_db),
):
    """Delete a calendar entry."""
    entry = db.query(PostingCalendar).filter(PostingCalendar.id == entry_id).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Calendar entry not found")
    db.delete(entry)
    db.commit()
    return {"message": "Calendar entry deleted"}
