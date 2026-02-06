from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey, func
from sqlalchemy.orm import relationship
from app.db.database import Base


class TTSAudio(Base):
    __tablename__ = "tts_audio"

    id = Column(Integer, primary_key=True, index=True)
    script_id = Column(Integer, ForeignKey("scripts.id"), nullable=False)
    voice_name = Column(String(100), default="vi-VN-Standard-A")
    voice_gender = Column(String(20), default="female")
    speed_rate = Column(Float, default=1.0)
    file_path = Column(String(500), default="")
    duration_sec = Column(Float, default=0)
    is_selected = Column(Boolean, default=False)
    status = Column(String(50), default="pending")  # pending, processing, completed, failed
    celery_task_id = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    script = relationship("Script", backref="tts_audios")
