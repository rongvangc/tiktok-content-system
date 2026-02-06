from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import Optional

from app.db.database import get_db
from app.schemas.scripts import ScriptCreate, ScriptUpdate, ScriptResponse, ScriptListResponse
from app.models.script import Script
from app.models.idea import Idea

router = APIRouter()


@router.post("", response_model=ScriptResponse)
async def create_script(
    script_data: ScriptCreate,
    db: Session = Depends(get_db),
):
    """Create a new Vietnamese script."""
    if script_data.idea_id:
        idea = db.query(Idea).filter(Idea.id == script_data.idea_id).first()
        if not idea:
            raise HTTPException(status_code=404, detail="Idea not found")

    word_count = len(script_data.content_text.split())
    # Estimate: ~2.5 words per second for Vietnamese
    estimated_duration = int(word_count / 2.5)

    script = Script(
        idea_id=script_data.idea_id,
        content_text=script_data.content_text,
        word_count=word_count,
        estimated_duration_sec=estimated_duration,
        status="draft",
    )
    db.add(script)
    db.commit()
    db.refresh(script)
    return script


@router.get("", response_model=ScriptListResponse)
async def list_scripts(
    idea_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """List all scripts."""
    query = db.query(Script)
    if idea_id:
        query = query.filter(Script.idea_id == idea_id)
    if status:
        query = query.filter(Script.status == status)

    total = query.count()
    scripts = query.order_by(Script.created_at.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return ScriptListResponse(scripts=scripts, total=total)


@router.get("/{script_id}", response_model=ScriptResponse)
async def get_script(
    script_id: int,
    db: Session = Depends(get_db),
):
    """Get a script by ID."""
    script = db.query(Script).filter(Script.id == script_id).first()
    if not script:
        raise HTTPException(status_code=404, detail="Script not found")
    return script


@router.patch("/{script_id}", response_model=ScriptResponse)
async def update_script(
    script_id: int,
    script_data: ScriptUpdate,
    db: Session = Depends(get_db),
):
    """Update a script."""
    script = db.query(Script).filter(Script.id == script_id).first()
    if not script:
        raise HTTPException(status_code=404, detail="Script not found")

    update_data = script_data.model_dump(exclude_unset=True)

    if "content_text" in update_data:
        update_data["word_count"] = len(update_data["content_text"].split())
        update_data["estimated_duration_sec"] = int(update_data["word_count"] / 2.5)

    for key, value in update_data.items():
        setattr(script, key, value)

    db.commit()
    db.refresh(script)
    return script


@router.delete("/{script_id}")
async def delete_script(
    script_id: int,
    db: Session = Depends(get_db),
):
    """Delete a script."""
    script = db.query(Script).filter(Script.id == script_id).first()
    if not script:
        raise HTTPException(status_code=404, detail="Script not found")
    db.delete(script)
    db.commit()
    return {"message": "Script deleted"}
