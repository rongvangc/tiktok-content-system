from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
import os

from app.db.database import get_db
from app.schemas.tts import TTSGenerateRequest, TTSAudioResponse, TTSAudioListResponse
from app.models.tts_audio import TTSAudio
from app.models.script import Script
from app.config import settings

router = APIRouter()


@router.post("/generate", response_model=TTSAudioResponse)
async def generate_tts(
    request: TTSGenerateRequest,
    db: Session = Depends(get_db),
):
    """Generate Vietnamese TTS audio from a script (async via Celery)."""
    script = db.query(Script).filter(Script.id == request.script_id).first()
    if not script:
        raise HTTPException(status_code=404, detail="Script not found")

    # Create a placeholder record
    tts_audio = TTSAudio(
        script_id=request.script_id,
        voice_name=request.voice_name or "vi-VN-Standard-A",
        voice_gender=request.voice_gender or "female",
        speed_rate=request.speed_rate or 1.0,
        file_path="",
        duration_sec=0,
        is_selected=False,
        status="pending",
    )
    db.add(tts_audio)
    db.commit()
    db.refresh(tts_audio)

    # Dispatch Celery task
    from app.workers.tts_tasks import generate_tts_task

    task = generate_tts_task.delay(
        tts_audio_id=tts_audio.id,
        text=script.content_text,
        voice_name=tts_audio.voice_name,
        speed_rate=tts_audio.speed_rate,
    )

    tts_audio.celery_task_id = task.id
    db.commit()

    return tts_audio


@router.get("/audio", response_model=TTSAudioListResponse)
async def list_tts_audio(
    script_id: int,
    db: Session = Depends(get_db),
):
    """List all TTS audio files for a script."""
    audios = db.query(TTSAudio).filter(TTSAudio.script_id == script_id).all()
    return TTSAudioListResponse(audios=audios, total=len(audios))


@router.get("/audio/{audio_id}", response_model=TTSAudioResponse)
async def get_tts_audio(
    audio_id: int,
    db: Session = Depends(get_db),
):
    """Get TTS audio metadata."""
    audio = db.query(TTSAudio).filter(TTSAudio.id == audio_id).first()
    if not audio:
        raise HTTPException(status_code=404, detail="TTS audio not found")
    return audio


@router.get("/audio/{audio_id}/download")
async def download_tts_audio(
    audio_id: int,
    db: Session = Depends(get_db),
):
    """Download TTS audio file."""
    audio = db.query(TTSAudio).filter(TTSAudio.id == audio_id).first()
    if not audio:
        raise HTTPException(status_code=404, detail="TTS audio not found")
    if not audio.file_path or not os.path.exists(audio.file_path):
        raise HTTPException(status_code=404, detail="Audio file not found on disk")
    return FileResponse(audio.file_path, media_type="audio/mpeg", filename=f"tts_{audio_id}.mp3")


@router.patch("/audio/{audio_id}/select", response_model=TTSAudioResponse)
async def select_tts_audio(
    audio_id: int,
    db: Session = Depends(get_db),
):
    """Mark a TTS audio as the selected variant for its script."""
    audio = db.query(TTSAudio).filter(TTSAudio.id == audio_id).first()
    if not audio:
        raise HTTPException(status_code=404, detail="TTS audio not found")

    # Deselect all others for the same script
    db.query(TTSAudio).filter(
        TTSAudio.script_id == audio.script_id,
        TTSAudio.id != audio_id,
    ).update({"is_selected": False})

    audio.is_selected = True
    db.commit()
    db.refresh(audio)
    return audio


@router.delete("/audio/{audio_id}")
async def delete_tts_audio(
    audio_id: int,
    db: Session = Depends(get_db),
):
    """Delete a TTS audio record and file."""
    audio = db.query(TTSAudio).filter(TTSAudio.id == audio_id).first()
    if not audio:
        raise HTTPException(status_code=404, detail="TTS audio not found")

    if audio.file_path and os.path.exists(audio.file_path):
        os.remove(audio.file_path)

    db.delete(audio)
    db.commit()
    return {"message": "TTS audio deleted"}
