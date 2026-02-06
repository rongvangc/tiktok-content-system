from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey, func
from sqlalchemy.orm import relationship
from app.db.database import Base


class Script(Base):
    __tablename__ = "scripts"

    id = Column(Integer, primary_key=True, index=True)
    idea_id = Column(Integer, ForeignKey("ideas.id"), nullable=True)
    content_text = Column(Text, nullable=False)
    word_count = Column(Integer, default=0)
    estimated_duration_sec = Column(Integer, default=0)
    status = Column(String(50), default="draft")  # draft, approved
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    idea = relationship("Idea", backref="scripts")
