from sqlalchemy import Column, Integer, String, DateTime, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from app.db.database import Base


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    action = Column(String(100), nullable=False)  # e.g., "idea_approved", "video_published"
    entity_type = Column(String(100), nullable=True)  # e.g., "idea", "video_project"
    entity_id = Column(Integer, nullable=True)
    details = Column(JSONB, default={})
    source_references = Column(JSONB, default=[])  # Douyin source URLs used
    transformations_applied = Column(JSONB, default=[])  # List of transformations
    created_at = Column(DateTime(timezone=True), server_default=func.now())
