from sqlalchemy import Column, Integer, String, Float, DateTime, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from app.db.database import Base


class DouyinVideo(Base):
    __tablename__ = "douyin_videos"

    id = Column(Integer, primary_key=True, index=True)
    douyin_url = Column(String(500), nullable=True)
    title = Column(String(500), nullable=False)
    description = Column(Text, nullable=True)
    hashtags = Column(JSONB, default=[])
    views = Column(Integer, default=0)
    likes = Column(Integer, default=0)
    comments = Column(Integer, default=0)
    shares = Column(Integer, default=0)
    duration_sec = Column(Integer, default=0)
    category = Column(String(100), nullable=True, index=True)
    format_type = Column(String(100), nullable=True)  # review, educational, story, challenge
    hook_style = Column(String(200), nullable=True)
    thumbnail_url = Column(String(500), nullable=True)
    video_url = Column(String(1000), nullable=True)
    engagement_score = Column(Float, default=0.0, index=True)
    scraped_at = Column(DateTime(timezone=True), server_default=func.now())
