from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class TTSGenerateRequest(BaseModel):
    script_id: int
    voice_name: Optional[str] = "vi-VN-Standard-A"
    voice_gender: Optional[str] = "female"
    speed_rate: Optional[float] = 1.0


class TTSAudioResponse(BaseModel):
    id: int
    script_id: int
    voice_name: str
    voice_gender: str
    speed_rate: float
    file_path: str
    duration_sec: float
    is_selected: bool
    status: Optional[str] = "pending"
    celery_task_id: Optional[str] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class TTSAudioListResponse(BaseModel):
    audios: List[TTSAudioResponse]
    total: int
