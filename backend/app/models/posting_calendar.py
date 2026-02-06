from sqlalchemy import Column, Integer, String, Date, Time, DateTime, Text, ForeignKey, func
from sqlalchemy.orm import relationship
from app.db.database import Base


class PostingCalendar(Base):
    __tablename__ = "posting_calendar"

    id = Column(Integer, primary_key=True, index=True)
    video_project_id = Column(Integer, ForeignKey("video_projects.id"), nullable=False)
    scheduled_date = Column(Date, nullable=False, index=True)
    scheduled_time = Column(Time, nullable=True)
    status = Column(String(50), default="scheduled")  # scheduled, published, skipped
    notes = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    video_project = relationship("VideoProject", backref="calendar_entries")
