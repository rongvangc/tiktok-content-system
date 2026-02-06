from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from datetime import datetime


class RenderRequest(BaseModel):
    idea_id: Optional[int] = None
    script_id: Optional[int] = None
    tts_audio_id: Optional[int] = None
    source_clips: Optional[List[str]] = []
    overlay_config: Optional[Dict[str, Any]] = {}


class RenderResponse(BaseModel):
    project_id: int
    task_id: str
    status: str
    message: str


class VideoProjectResponse(BaseModel):
    id: int
    idea_id: Optional[int] = None
    script_id: Optional[int] = None
    tts_audio_id: Optional[int] = None
    source_clips: Optional[List[str]] = []
    overlay_config: Optional[Dict[str, Any]] = {}
    output_file_path: Optional[str] = None
    output_resolution: str
    output_bitrate: str
    status: str
    celery_task_id: Optional[str] = None
    transformative_score: float
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class VideoProjectListResponse(BaseModel):
    projects: List[VideoProjectResponse]
    total: int
