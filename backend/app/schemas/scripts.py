from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class ScriptCreate(BaseModel):
    idea_id: Optional[int] = None
    content_text: str


class ScriptUpdate(BaseModel):
    content_text: Optional[str] = None
    status: Optional[str] = None


class ScriptResponse(BaseModel):
    id: int
    idea_id: Optional[int] = None
    content_text: str
    word_count: int
    estimated_duration_sec: int
    status: str
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class ScriptListResponse(BaseModel):
    scripts: List[ScriptResponse]
    total: int
