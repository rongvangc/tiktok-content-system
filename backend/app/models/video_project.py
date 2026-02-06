from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import relationship
from app.db.database import Base


class VideoProject(Base):
    __tablename__ = "video_projects"

    id = Column(Integer, primary_key=True, index=True)
    idea_id = Column(Integer, ForeignKey("ideas.id"), nullable=True)
    script_id = Column(Integer, ForeignKey("scripts.id"), nullable=True)
    tts_audio_id = Column(Integer, ForeignKey("tts_audio.id"), nullable=True)
    source_clips = Column(JSONB, default=[])  # Array of file paths
    overlay_config = Column(JSONB, default={})  # Captions, emojis, CTA config
    output_file_path = Column(String(500), nullable=True)
    output_resolution = Column(String(20), default="1080x1920")
    output_bitrate = Column(String(10), default="8M")
    status = Column(String(50), default="draft", index=True)  # draft, rendering, ready, published
    celery_task_id = Column(String(255), nullable=True)
    transformative_score = Column(Float, default=0.0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    idea = relationship("Idea", backref="video_projects")
    script = relationship("Script", backref="video_projects")
    tts_audio = relationship("TTSAudio", backref="video_projects")
