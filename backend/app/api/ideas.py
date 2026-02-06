from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import Optional

from app.db.database import get_db
from app.schemas.ideas import IdeaCreate, IdeaUpdate, IdeaResponse, IdeaListResponse
from app.models.idea import Idea
from app.models.douyin_video import DouyinVideo
from app.services.analytics import calculate_engagement_score

router = APIRouter()


@router.get("/recommended", response_model=IdeaListResponse)
async def get_recommended_ideas(
    category: Optional[str] = Query(None),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """Get recommended content ideas based on top-performing Douyin videos."""
    query = db.query(DouyinVideo)
    if category:
        query = query.filter(DouyinVideo.category == category)

    videos = query.order_by(DouyinVideo.engagement_score.desc()).limit(limit).all()

    # Generate idea suggestions from top videos
    ideas = []
    for video in videos:
        existing_idea = db.query(Idea).filter(Idea.douyin_video_id == video.id).first()
        if existing_idea:
            ideas.append(existing_idea)
        else:
            idea = Idea(
                douyin_video_id=video.id,
                title=f"Inspired by: {video.title[:80]}",
                concept_brief="",
                hook_description=video.hook_style or "",
                structure_notes="",
                visual_style_notes="",
                transformative_checklist={
                    "changed_visuals": False,
                    "changed_examples": False,
                    "changed_structure": False,
                    "new_cta": False,
                    "added_original_footage": False,
                    "new_wording": False,
                },
                status="draft",
                engagement_score=video.engagement_score or 0,
            )
            ideas.append(idea)

    return IdeaListResponse(ideas=ideas, total=len(ideas))


@router.post("", response_model=IdeaResponse)
async def create_idea(
    idea_data: IdeaCreate,
    db: Session = Depends(get_db),
):
    """Create a new content idea."""
    if idea_data.douyin_video_id:
        video = db.query(DouyinVideo).filter(DouyinVideo.id == idea_data.douyin_video_id).first()
        if not video:
            raise HTTPException(status_code=404, detail="Douyin video not found")

    idea = Idea(
        douyin_video_id=idea_data.douyin_video_id,
        title=idea_data.title,
        concept_brief=idea_data.concept_brief or "",
        hook_description=idea_data.hook_description or "",
        structure_notes=idea_data.structure_notes or "",
        visual_style_notes=idea_data.visual_style_notes or "",
        transformative_checklist=idea_data.transformative_checklist or {},
        status="draft",
        engagement_score=idea_data.engagement_score or 0,
    )
    db.add(idea)
    db.commit()
    db.refresh(idea)
    return idea


@router.get("", response_model=IdeaListResponse)
async def list_ideas(
    status: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """List all content ideas."""
    query = db.query(Idea)
    if status:
        query = query.filter(Idea.status == status)

    total = query.count()
    ideas = query.order_by(Idea.created_at.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return IdeaListResponse(ideas=ideas, total=total)


@router.get("/{idea_id}", response_model=IdeaResponse)
async def get_idea(
    idea_id: int,
    db: Session = Depends(get_db),
):
    """Get a single idea."""
    idea = db.query(Idea).filter(Idea.id == idea_id).first()
    if not idea:
        raise HTTPException(status_code=404, detail="Idea not found")
    return idea


@router.patch("/{idea_id}", response_model=IdeaResponse)
async def update_idea(
    idea_id: int,
    idea_data: IdeaUpdate,
    db: Session = Depends(get_db),
):
    """Update an idea."""
    idea = db.query(Idea).filter(Idea.id == idea_id).first()
    if not idea:
        raise HTTPException(status_code=404, detail="Idea not found")

    update_data = idea_data.model_dump(exclude_unset=True)

    # Compliance check: if status is being set to "approved", verify transformative checklist
    if update_data.get("status") == "approved":
        checklist = update_data.get("transformative_checklist") or idea.transformative_checklist or {}
        checked_count = sum(1 for v in checklist.values() if v is True)
        if checked_count < 3:
            raise HTTPException(
                status_code=400,
                detail=f"At least 3 transformative items must be checked to approve an idea. Currently: {checked_count}/6",
            )

    for key, value in update_data.items():
        setattr(idea, key, value)

    db.commit()
    db.refresh(idea)
    return idea


@router.delete("/{idea_id}")
async def delete_idea(
    idea_id: int,
    db: Session = Depends(get_db),
):
    """Delete an idea."""
    idea = db.query(Idea).filter(Idea.id == idea_id).first()
    if not idea:
        raise HTTPException(status_code=404, detail="Idea not found")
    db.delete(idea)
    db.commit()
    return {"message": "Idea deleted"}
