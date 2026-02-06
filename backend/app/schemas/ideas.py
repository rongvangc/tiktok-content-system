from pydantic import BaseModel
from typing import Optional, Dict, Any, List
from datetime import datetime


class IdeaCreate(BaseModel):
    douyin_video_id: Optional[int] = None
    title: str
    concept_brief: Optional[str] = ""
    hook_description: Optional[str] = ""
    structure_notes: Optional[str] = ""
    visual_style_notes: Optional[str] = ""
    transformative_checklist: Optional[Dict[str, bool]] = {}
    engagement_score: Optional[float] = 0.0


class IdeaUpdate(BaseModel):
    title: Optional[str] = None
    concept_brief: Optional[str] = None
    hook_description: Optional[str] = None
    structure_notes: Optional[str] = None
    visual_style_notes: Optional[str] = None
    transformative_checklist: Optional[Dict[str, bool]] = None
    status: Optional[str] = None
    engagement_score: Optional[float] = None


class IdeaResponse(BaseModel):
    id: int
    douyin_video_id: Optional[int] = None
    title: str
    concept_brief: str
    hook_description: str
    structure_notes: str
    visual_style_notes: str
    transformative_checklist: Optional[Dict[str, Any]] = {}
    status: str
    engagement_score: float
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class IdeaListResponse(BaseModel):
    ideas: List[IdeaResponse]
    total: int
