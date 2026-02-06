from sqlalchemy import Column, Integer, String, Float, DateTime, Text, ForeignKey, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import relationship
from app.db.database import Base


class Idea(Base):
    __tablename__ = "ideas"

    id = Column(Integer, primary_key=True, index=True)
    douyin_video_id = Column(Integer, ForeignKey("douyin_videos.id"), nullable=True)
    title = Column(String(500), nullable=False)
    concept_brief = Column(Text, default="")
    hook_description = Column(Text, default="")
    structure_notes = Column(Text, default="")
    visual_style_notes = Column(Text, default="")
    transformative_checklist = Column(JSONB, default={})
    status = Column(String(50), default="draft", index=True)  # draft, approved, produced
    engagement_score = Column(Float, default=0.0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    douyin_video = relationship("DouyinVideo", backref="ideas")
