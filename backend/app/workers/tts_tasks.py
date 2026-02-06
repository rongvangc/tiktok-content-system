from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Any, Dict

from app.workers.celery_app import celery_app
from app.config import settings
from app.db.database import SessionLocal
from app.models.tts_audio import TTSAudio

logger = logging.getLogger(__name__)


@celery_app.task(
    name="app.workers.tts_tasks.generate_tts_task",
    bind=True,
    max_retries=2,
    default_retry_delay=15,
    acks_late=True,
)
def generate_tts_task(
    self,
    tts_audio_id: int,
    text: str,
    voice_name: str,
    speed_rate: float,
) -> Dict[str, Any]:
    """Generate a TTS audio file and update the corresponding DB record.

    Parameters
    ----------
    tts_audio_id:
        Primary key of the :class:`TTSAudio` row to update.
    text:
        Input text to synthesize.
    voice_name:
        TTS voice identifier (e.g. ``"vi-VN-Standard-A"``).
    speed_rate:
        Playback speed multiplier (1.0 = normal).

    Returns
    -------
    dict  {"tts_audio_id": int, "status": str, "file_path": str}
    """
    from app.services.tts_service import TTSService

    # ------------------------------------------------------------------
    # Prepare output directory and file path
    # ------------------------------------------------------------------
    audio_dir = Path(settings.media_root) / "audio"
    audio_dir.mkdir(parents=True, exist_ok=True)
    output_path = audio_dir / f"tts_{tts_audio_id}.mp3"

    db = SessionLocal()

    try:
        # Mark status as processing
        record: TTSAudio | None = db.query(TTSAudio).filter(TTSAudio.id == tts_audio_id).first()
        if record is None:
            logger.error("TTSAudio record %d not found", tts_audio_id)
            return {
                "tts_audio_id": tts_audio_id,
                "status": "failed",
                "file_path": "",
            }

        record.status = "processing"
        db.commit()

        # ------------------------------------------------------------------
        # Generate the audio file
        # ------------------------------------------------------------------
        tts_service = TTSService()
        result = tts_service.generate_audio(
            text=text,
            voice_name=voice_name,
            speed_rate=speed_rate,
            output_path=str(output_path),
        )

        # Update DB record on success
        duration_sec = result.get("duration_sec", 0) if isinstance(result, dict) else 0
        record.file_path = str(output_path)
        record.duration_sec = duration_sec
        record.status = "completed"
        db.commit()

        logger.info(
            "TTS generation completed: tts_audio_id=%d, path=%s",
            tts_audio_id,
            output_path,
        )
        return {
            "tts_audio_id": tts_audio_id,
            "status": "completed",
            "file_path": str(output_path),
        }

    except Exception as exc:
        db.rollback()
        logger.error(
            "TTS generation failed for tts_audio_id=%d: %s",
            tts_audio_id,
            exc,
            exc_info=True,
        )

        # Best-effort status update to "failed"
        try:
            record = db.query(TTSAudio).filter(TTSAudio.id == tts_audio_id).first()
            if record is not None:
                record.status = "failed"
                db.commit()
        except Exception:
            db.rollback()
            logger.exception("Failed to mark TTSAudio %d as failed", tts_audio_id)

        # Let Celery retry if retries remain
        raise self.retry(exc=exc)

    finally:
        db.close()
