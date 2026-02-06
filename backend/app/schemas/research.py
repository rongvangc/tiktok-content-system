from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class ScrapeRequest(BaseModel):
    keyword: str
    category: Optional[str] = None
    max_results: int = 20


class CategoryScrapeRequest(BaseModel):
    category: str
    max_results_per_keyword: int = 20
    keywords: Optional[List[str]] = None


class ScrapeResponse(BaseModel):
    task_id: str
    status: str
    message: str


class ManualVideoCreate(BaseModel):
    douyin_url: Optional[str] = None
    title: str
    description: Optional[str] = None
    hashtags: Optional[List[str]] = []
    views: Optional[int] = 0
    likes: Optional[int] = 0
    comments: Optional[int] = 0
    shares: Optional[int] = 0
    duration_sec: Optional[int] = 0
    category: Optional[str] = None
    format_type: Optional[str] = None
    hook_style: Optional[str] = None
    thumbnail_url: Optional[str] = None
    video_url: Optional[str] = None


class DouyinVideoResponse(BaseModel):
    id: int
    douyin_url: Optional[str] = None
    title: str
    description: Optional[str] = None
    hashtags: Optional[List[str]] = []
    views: int
    likes: int
    comments: int
    shares: int
    duration_sec: int
    category: Optional[str] = None
    format_type: Optional[str] = None
    hook_style: Optional[str] = None
    thumbnail_url: Optional[str] = None
    video_url: Optional[str] = None
    engagement_score: float
    scraped_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class DouyinVideoListResponse(BaseModel):
    videos: List[DouyinVideoResponse]
    total: int
    page: int = 1
    page_size: int = 20
