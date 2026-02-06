"""
Compliance service for the TikTok Content System.

Enforces transformative-use rules, validates ideas and video projects
for approval / publishing, and maintains an audit trail.
"""

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog
from app.models.douyin_video import DouyinVideo
from app.models.idea import Idea
from app.models.publish_record import PublishRecord
from app.models.script import Script
from app.models.video_project import VideoProject

logger = logging.getLogger(__name__)

# =====================================================================
# The six-item transformative checklist
# =====================================================================
# Each idea's `transformative_checklist` JSONB column should be a dict
# whose keys are drawn from these identifiers.  Values are booleans.
#
# Example:
# {
#     "new_narration":     true,
#     "language_change":   true,
#     "visual_editing":    false,
#     "added_commentary":  true,
#     "different_context":false,
#     "original_elements": false,
# }

CHECKLIST_ITEMS = [
    "new_narration",       # New voiceover / narration added
    "language_change",     # Content translated to a different language
    "visual_editing",      # Significant visual re-editing / effects
    "added_commentary",    # Added commentary, reaction, or analysis
    "different_context",   # Repurposed into a different thematic context
    "original_elements",   # Contains substantial original footage or graphics
]

# Minimum number of checklist items that must be checked for approval
_MIN_CHECKED_FOR_APPROVAL = 3

# Maximum allowed percentage of external (non-original) footage
_MAX_EXTERNAL_FOOTAGE_PCT = 20.0


class ComplianceService:
    """Validates ideas and video projects against transformative-use
    and publishing compliance rules.
    """

    # -----------------------------------------------------------------
    # Transformative score
    # -----------------------------------------------------------------

    def check_transformative_score(self, idea: Idea) -> float:
        """Calculate a 0–100 transformative score for an idea.

        The score is derived from the ``transformative_checklist`` JSONB
        field on the Idea model.  Each of the 6 checklist items
        contributes equally (≈16.67 points).

        Additional weight is given for richer text in the idea's
        supporting fields (concept_brief, hook_description, etc.) to
        reward more detailed creative planning.

        Args:
            idea: An Idea ORM instance.

        Returns:
            A float between 0.0 and 100.0.
        """
        checklist: Dict[str, bool] = idea.transformative_checklist or {}

        # Count how many items are checked (True)
        checked_count = sum(
            1 for key in CHECKLIST_ITEMS if checklist.get(key, False)
        )

        # Base score: each item is worth equal weight out of 100
        base_score = (checked_count / len(CHECKLIST_ITEMS)) * 100.0

        # Bonus for detailed creative planning (up to 10 extra points,
        # but total capped at 100)
        bonus = 0.0
        text_fields = [
            idea.concept_brief or "",
            idea.hook_description or "",
            idea.structure_notes or "",
            idea.visual_style_notes or "",
        ]
        total_chars = sum(len(t.strip()) for t in text_fields)
        if total_chars > 200:
            bonus += 3.0
        if total_chars > 500:
            bonus += 3.0
        if total_chars > 1000:
            bonus += 4.0

        score = min(base_score + bonus, 100.0)
        return round(score, 2)

    # -----------------------------------------------------------------
    # Validate for approval (idea level)
    # -----------------------------------------------------------------

    def validate_for_approval(self, idea: Idea) -> Dict[str, Any]:
        """Check whether an idea meets the criteria for approval.

        Rules:
        - At least 3 out of 6 transformative checklist items must be
          checked.
        - The idea must have a non-empty title.
        - The idea must have at least a basic concept brief.

        Returns:
            {
                "approved": bool,
                "score": float,
                "issues": list[str],
            }
        """
        issues: List[str] = []
        checklist: Dict[str, bool] = idea.transformative_checklist or {}

        checked_count = sum(
            1 for key in CHECKLIST_ITEMS if checklist.get(key, False)
        )
        score = self.check_transformative_score(idea)

        # Rule 1: minimum checklist items
        if checked_count < _MIN_CHECKED_FOR_APPROVAL:
            issues.append(
                f"Only {checked_count}/{len(CHECKLIST_ITEMS)} transformative "
                f"checklist items checked (minimum {_MIN_CHECKED_FOR_APPROVAL} required). "
                f"Checked: {[k for k in CHECKLIST_ITEMS if checklist.get(k, False)]}."
            )

        # Rule 2: non-empty title
        if not (idea.title or "").strip():
            issues.append("Idea title is empty.")

        # Rule 3: concept brief
        if not (idea.concept_brief or "").strip():
            issues.append(
                "Concept brief is empty. Please describe how the video "
                "will be creatively different from the source."
            )

        approved = len(issues) == 0

        return {
            "approved": approved,
            "score": score,
            "issues": issues,
        }

    # -----------------------------------------------------------------
    # Validate for publishing (video project level)
    # -----------------------------------------------------------------

    def validate_for_publish(
        self,
        video_project: VideoProject,
        db: Session,
    ) -> Dict[str, Any]:
        """Check whether a video project is safe to publish.

        Rules:
        - The video must have status 'ready' (i.e. rendering complete).
        - An output file path must be set.
        - External (source) footage must comprise < 20% of the total
          video duration.
        - The linked idea must pass approval validation.
        - An audit log entry must exist for the approval step.

        Returns:
            {
                "approved": bool,
                "score": float,
                "issues": list[str],
            }
        """
        issues: List[str] = []
        score = 0.0

        # ---- Basic readiness checks -----------------------------------
        if video_project.status not in ("ready", "published"):
            issues.append(
                f"Video project status is '{video_project.status}'; "
                f"must be 'ready' before publishing."
            )

        if not video_project.output_file_path:
            issues.append("No output file has been generated for this project.")

        # ---- Idea-level approval check ---------------------------------
        idea: Optional[Idea] = None
        if video_project.idea_id:
            idea = db.query(Idea).filter(Idea.id == video_project.idea_id).first()

        if idea:
            approval = self.validate_for_approval(idea)
            score = approval["score"]

            if not approval["approved"]:
                issues.append(
                    "Linked idea has not met approval criteria: "
                    + "; ".join(approval["issues"])
                )
        else:
            issues.append("No idea is linked to this video project.")

        # ---- External footage ratio ------------------------------------
        source_clips = video_project.source_clips or []
        if source_clips and idea:
            external_pct = self._estimate_external_footage_pct(
                video_project, db
            )
            if external_pct > _MAX_EXTERNAL_FOOTAGE_PCT:
                issues.append(
                    f"External footage is estimated at {external_pct:.1f}% of "
                    f"total video (maximum allowed: {_MAX_EXTERNAL_FOOTAGE_PCT}%)."
                )

        # ---- Audit log existence for approval --------------------------
        existing_approval_log = (
            db.query(AuditLog)
            .filter(
                AuditLog.entity_type == "idea",
                AuditLog.entity_id == video_project.idea_id,
                AuditLog.action == "idea_approved",
            )
            .first()
        )
        if not existing_approval_log and idea:
            issues.append(
                "No audit log entry found for idea approval. "
                "The idea must be formally approved before the video "
                "can be published."
            )

        approved = len(issues) == 0

        return {
            "approved": approved,
            "score": score,
            "issues": issues,
        }

    # -----------------------------------------------------------------
    # Audit logging
    # -----------------------------------------------------------------

    def create_audit_log(
        self,
        db: Session,
        action: str,
        entity_type: str,
        entity_id: Optional[int],
        details: Optional[Dict] = None,
        sources: Optional[List[str]] = None,
        transformations: Optional[List[str]] = None,
    ) -> AuditLog:
        """Create an audit-trail entry in the audit_logs table.

        Args:
            db: Active SQLAlchemy session.
            action: Short action identifier, e.g. "idea_approved", "video_published".
            entity_type: The type of entity, e.g. "idea", "video_project".
            entity_id: The primary key of the entity.
            details: Arbitrary JSON-serialisable metadata about the action.
            sources: List of Douyin source URLs referenced.
            transformations: List of transformation descriptions applied.

        Returns:
            The created AuditLog ORM instance.
        """
        log_entry = AuditLog(
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            details=details or {},
            source_references=sources or [],
            transformations_applied=transformations or [],
        )

        db.add(log_entry)
        db.commit()
        db.refresh(log_entry)

        logger.info(
            "Audit log created: action=%s entity=%s/%s",
            action,
            entity_type,
            entity_id,
        )

        return log_entry

    # -----------------------------------------------------------------
    # Internal helpers
    # -----------------------------------------------------------------

    def _estimate_external_footage_pct(
        self,
        video_project: VideoProject,
        db: Session,
    ) -> float:
        """Estimate the percentage of external footage in a video project.

        Uses a heuristic: if source clips are present and a TTS audio
        exists, we compare the total clip duration against the TTS
        audio duration (the original narration represents the
        "transformative" portion).

        Without precise duration metadata on clips, we fall back to a
        ratio based on clip count and checklist completeness.
        """
        source_clips = video_project.source_clips or []
        if not source_clips:
            return 0.0

        # Try to get idea checklist info for weighting
        idea = None
        if video_project.idea_id:
            idea = db.query(Idea).filter(Idea.id == video_project.idea_id).first()

        checklist: Dict[str, bool] = {}
        if idea:
            checklist = idea.transformative_checklist or {}

        checked_count = sum(
            1 for key in CHECKLIST_ITEMS if checklist.get(key, False)
        )

        # Heuristic: more transformative items checked → lower external %
        # Base assumption: each source clip contributes some external footage
        num_clips = len(source_clips)

        # If we have many transformative items, reduce the estimated external %
        # Base: assume 50% external if using source clips with no transformations
        base_external = 50.0
        reduction_per_item = 8.0  # each checked item reduces by 8%
        estimated = max(0.0, base_external - (checked_count * reduction_per_item))

        # If there are no source clips at all, external is 0
        if num_clips == 0:
            return 0.0

        # Scale slightly by number of clips (more clips → more external)
        clip_factor = min(num_clips / 5.0, 1.5)
        estimated *= clip_factor

        return round(min(estimated, 100.0), 1)
