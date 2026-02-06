from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
import os
import uuid

from app.db.database import get_db
from app.schemas.assembly import (
    RenderRequest,
    RenderResponse,
    VideoProjectResponse,
    VideoProjectListResponse,
)
from app.models.video_project import VideoProject
from app.config import settings

router = APIRouter()


@router.post("/upload-clip")
async def upload_clip(
    file: UploadFile = File(...),
):
    """Upload a video clip for use in assembly."""
    allowed_types = {"video/mp4", "video/quicktime", "video/x-msvideo", "video/webm"}
    if file.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail=f"File type {file.content_type} not allowed")

    file_ext = os.path.splitext(file.filename)[1] or ".mp4"
    filename = f"{uuid.uuid4()}{file_ext}"
    file_path = os.path.join(settings.media_root, "clips", filename)

    os.makedirs(os.path.dirname(file_path), exist_ok=True)
    with open(file_path, "wb") as f:
        content = await file.read()
        f.write(content)

    return {
        "filename": filename,
        "file_path": file_path,
        "size_bytes": len(content),
    }


@router.post("/render", response_model=RenderResponse)
async def start_render(
    request: RenderRequest,
    db: Session = Depends(get_db),
):
    """Start a video assembly/render job (async via Celery)."""
    project = VideoProject(
        idea_id=request.idea_id,
        script_id=request.script_id,
        tts_audio_id=request.tts_audio_id,
        source_clips=request.source_clips or [],
        overlay_config=request.overlay_config or {},
        output_resolution="1080x1920",
        output_bitrate="8M",
        status="rendering",
        transformative_score=0,
    )
    db.add(project)
    db.commit()
    db.refresh(project)

    from app.workers.assembly_tasks import render_video_task

    task = render_video_task.delay(project_id=project.id)

    project.celery_task_id = task.id
    db.commit()

    return RenderResponse(
        project_id=project.id,
        task_id=task.id,
        status="rendering",
        message="Video rendering started",
    )


@router.get("/status/{project_id}", response_model=VideoProjectResponse)
async def get_render_status(
    project_id: int,
    db: Session = Depends(get_db),
):
    """Check the status of a video render job."""
    project = db.query(VideoProject).filter(VideoProject.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Video project not found")
    return project


@router.get("/download/{project_id}")
async def download_video(
    project_id: int,
    db: Session = Depends(get_db),
):
    """Download the final rendered video."""
    project = db.query(VideoProject).filter(VideoProject.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Video project not found")
    if project.status != "ready":
        raise HTTPException(status_code=400, detail=f"Video not ready. Current status: {project.status}")
    if not project.output_file_path or not os.path.exists(project.output_file_path):
        raise HTTPException(status_code=404, detail="Video file not found on disk")

    return FileResponse(
        project.output_file_path,
        media_type="video/mp4",
        filename=f"tiktok_video_{project_id}.mp4",
    )


@router.get("", response_model=VideoProjectListResponse)
async def list_projects(
    status: str = None,
    db: Session = Depends(get_db),
):
    """List all video projects."""
    query = db.query(VideoProject)
    if status:
        query = query.filter(VideoProject.status == status)

    projects = query.order_by(VideoProject.created_at.desc()).all()
    return VideoProjectListResponse(projects=projects, total=len(projects))


@router.delete("/{project_id}")
async def delete_project(
    project_id: int,
    db: Session = Depends(get_db),
):
    """Delete a video project and its output file."""
    project = db.query(VideoProject).filter(VideoProject.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Video project not found")

    if project.output_file_path and os.path.exists(project.output_file_path):
        os.remove(project.output_file_path)

    db.delete(project)
    db.commit()
    return {"message": "Video project deleted"}
