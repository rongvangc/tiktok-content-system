from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, date, time


class PublishPrepareRequest(BaseModel):
    video_project_id: int


class PublishPrepareResponse(BaseModel):
    record_id: int
    suggested_caption: str
    suggested_hashtags: List[str]
    video_file_path: str


class PerformanceUpdate(BaseModel):
    tiktok_views: Optional[int] = None
    tiktok_likes: Optional[int] = None
    tiktok_comments: Optional[int] = None
    tiktok_shares: Optional[int] = None
    tiktok_watch_time_avg: Optional[int] = None
    performance_notes: Optional[str] = None
    published_at: Optional[datetime] = None


class PublishRecordResponse(BaseModel):
    id: int
    video_project_id: int
    platform: str
    suggested_caption: str
    suggested_hashtags: Optional[List[str]] = []
    scheduled_at: Optional[datetime] = None
    published_at: Optional[datetime] = None
    tiktok_views: int
    tiktok_likes: int
    tiktok_comments: int
    tiktok_shares: int
    tiktok_watch_time_avg: int
    performance_notes: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class PublishRecordListResponse(BaseModel):
    records: List[PublishRecordResponse]
    total: int


class CalendarEntryCreate(BaseModel):
    video_project_id: int
    scheduled_date: date
    scheduled_time: Optional[time] = None
    notes: Optional[str] = ""


class CalendarEntryUpdate(BaseModel):
    scheduled_date: Optional[date] = None
    scheduled_time: Optional[time] = None
    status: Optional[str] = None
    notes: Optional[str] = None


class CalendarEntryResponse(BaseModel):
    id: int
    video_project_id: int
    scheduled_date: date
    scheduled_time: Optional[time] = None
    status: str
    notes: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class CalendarListResponse(BaseModel):
    entries: List[CalendarEntryResponse]
    total: int
