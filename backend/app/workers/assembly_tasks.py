from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Dict

from app.workers.celery_app import celery_app
from app.config import settings
from app.db.database import SessionLocal
from app.models.video_project import VideoProject
from app.models.tts_audio import TTSAudio

logger = logging.getLogger(__name__)


@celery_app.task(
    name="app.workers.assembly_tasks.render_video_task",
    bind=True,
    max_retries=1,
    default_retry_delay=60,
    acks_late=True,
)
def render_video_task(self, project_id: int) -> Dict[str, Any]:
    """Assemble and render the final video for a :class:`VideoProject`.

    Steps
    -----
    1. Look up the ``VideoProject`` and its linked ``TTSAudio`` record.
    2. Call :pyclass:`VideoAssembler` to produce the output MP4.
    3. Run :pyclass:`ComplianceService` to calculate a transformative score.
    4. Persist the output path, score, and ``status="ready"`` to the DB.

    Parameters
    ----------
    project_id:
        Primary key of the ``VideoProject`` to render.

    Returns
    -------
    dict  {"project_id": int, "status": str, "output_path": str}
    """
    from app.services.video_assembler import VideoAssembler
    from app.services.compliance_service import ComplianceService

    db = SessionLocal()

    try:
        # ------------------------------------------------------------------
        # 1. Fetch project and validate
        # ------------------------------------------------------------------
        project: VideoProject | None = (
            db.query(VideoProject).filter(VideoProject.id == project_id).first()
        )
        if project is None:
            logger.error("VideoProject %d not found", project_id)
            return {
                "project_id": project_id,
                "status": "failed",
                "output_path": "",
            }

        # Mark as rendering
        project.status = "rendering"
        db.commit()

        # ------------------------------------------------------------------
        # 2. Resolve TTS audio file
        # ------------------------------------------------------------------
        tts_audio_path: str | None = None
        if project.tts_audio_id:
            tts_record: TTSAudio | None = (
                db.query(TTSAudio).filter(TTSAudio.id == project.tts_audio_id).first()
            )
            if tts_record and tts_record.file_path:
                tts_audio_path = tts_record.file_path
            else:
                logger.warning(
                    "TTSAudio record %d missing or has no file_path for project %d",
                    project.tts_audio_id,
                    project_id,
                )

        # ------------------------------------------------------------------
        # 3. Prepare output path and assemble video
        # ------------------------------------------------------------------
        video_dir = Path(settings.media_root) / "video"
        video_dir.mkdir(parents=True, exist_ok=True)
        output_path = video_dir / f"project_{project_id}.mp4"

        assembler = VideoAssembler()
        assembler.assemble_video(
            source_clips=project.source_clips or [],
            overlay_config=project.overlay_config or {},
            tts_audio_path=tts_audio_path,
            output_path=str(output_path),
            resolution=project.output_resolution,
            bitrate=project.output_bitrate,
        )

        # ------------------------------------------------------------------
        # 4. Calculate transformative score
        # ------------------------------------------------------------------
        compliance = ComplianceService()
        transformative_score = compliance.calculate_transformative_score(
            project_id=project_id,
            output_path=str(output_path),
            source_clips=project.source_clips or [],
            overlay_config=project.overlay_config or {},
        )

        # ------------------------------------------------------------------
        # 5. Persist results
        # ------------------------------------------------------------------
        project.output_file_path = str(output_path)
        project.transformative_score = transformative_score
        project.status = "ready"
        db.commit()

        logger.info(
            "Video rendered: project_id=%d, output=%s, score=%.2f",
            project_id,
            output_path,
            transformative_score,
        )
        return {
            "project_id": project_id,
            "status": "ready",
            "output_path": str(output_path),
        }

    except Exception as exc:
        db.rollback()
        logger.error(
            "Video render failed for project_id=%d: %s",
            project_id,
            exc,
            exc_info=True,
        )

        # Best-effort status update to "failed"
        try:
            project = db.query(VideoProject).filter(VideoProject.id == project_id).first()
            if project is not None:
                project.status = "failed"
                db.commit()
        except Exception:
            db.rollback()
            logger.exception("Failed to mark VideoProject %d as failed", project_id)

        raise self.retry(exc=exc)

    finally:
        db.close()
