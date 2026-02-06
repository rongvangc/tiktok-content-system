from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import relationship
from app.db.database import Base


class PublishRecord(Base):
    __tablename__ = "publish_records"

    id = Column(Integer, primary_key=True, index=True)
    video_project_id = Column(Integer, ForeignKey("video_projects.id"), nullable=False)
    platform = Column(String(50), default="tiktok")
    suggested_caption = Column(Text, default="")
    suggested_hashtags = Column(JSONB, default=[])
    scheduled_at = Column(DateTime(timezone=True), nullable=True)
    published_at = Column(DateTime(timezone=True), nullable=True)
    tiktok_views = Column(Integer, default=0)
    tiktok_likes = Column(Integer, default=0)
    tiktok_comments = Column(Integer, default=0)
    tiktok_shares = Column(Integer, default=0)
    tiktok_watch_time_avg = Column(Integer, default=0)  # average watch time in seconds
    performance_notes = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    video_project = relationship("VideoProject", backref="publish_records")
