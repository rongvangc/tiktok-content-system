from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import Optional

from app.db.database import get_db
from app.schemas.research import (
    ScrapeRequest,
    ScrapeResponse,
    DouyinVideoResponse,
    DouyinVideoListResponse,
    ManualVideoCreate,
    CategoryScrapeRequest,
)
from app.models.douyin_video import DouyinVideo

router = APIRouter()


@router.post("/scrape", response_model=ScrapeResponse)
async def start_scrape(
    request: ScrapeRequest,
    db: Session = Depends(get_db),
):
    """Start a Douyin scraping job by keyword."""
    from app.config import settings
    if not settings.douyin_scraper_enabled:
        return ScrapeResponse(
            task_id="",
            status="disabled",
            message="Douyin scraping is disabled. Use manual import instead.",
        )
    from app.workers.scraper_tasks import scrape_douyin_task

    task = scrape_douyin_task.delay(
        keyword=request.keyword,
        category=request.category,
        max_results=request.max_results,
    )
    return ScrapeResponse(task_id=task.id, status="started", message=f"Scraping '{request.keyword}' started")


@router.post("/scrape/category", response_model=ScrapeResponse)
async def scrape_by_category(
    request: CategoryScrapeRequest,
    db: Session = Depends(get_db),
):
    """Start a Douyin scraping job by category with multiple keywords."""
    from app.config import settings
    if not settings.douyin_scraper_enabled:
        return ScrapeResponse(
            task_id="",
            status="disabled",
            message="Douyin scraping is disabled. Use manual import instead.",
        )
    from app.workers.scraper_tasks import scrape_category_task

    task = scrape_category_task.delay(
        category=request.category,
        keywords=request.keywords,
        max_results_per_keyword=request.max_results_per_keyword,
    )
    return ScrapeResponse(task_id=task.id, status="started", message=f"Scraping category '{request.category}' started")


@router.get("/scrape/status/{task_id}")
async def scrape_status(task_id: str):
    """Check status of a scraping job."""
    from app.workers.celery_app import celery_app as _celery

    result = _celery.AsyncResult(task_id)

    # Map Celery states to frontend-friendly values
    celery_status = result.status  # PENDING, STARTED, SUCCESS, FAILURE, RETRY, REVOKED
    if celery_status in ("PENDING", "RECEIVED"):
        status = "pending"
    elif celery_status == "STARTED":
        status = "running"
    elif celery_status == "SUCCESS":
        status = "completed"
    elif celery_status in ("FAILURE", "REVOKED"):
        status = "failed"
    elif celery_status == "RETRY":
        status = "running"
    else:
        status = "running"

    response: dict = {
        "task_id": task_id,
        "status": status,
    }

    if result.ready() and result.successful():
        res = result.result or {}
        response["total"] = res.get("scraped_count", 0)
        response["message"] = f"Scraped {res.get('scraped_count', 0)} videos"
    elif result.failed():
        response["message"] = str(result.result) if result.result else "Task failed"

    return response


@router.post("/videos/manual", response_model=DouyinVideoResponse)
async def add_video_manually(
    video_data: ManualVideoCreate,
    db: Session = Depends(get_db),
):
    """Manually add a Douyin video's metadata."""
    video = DouyinVideo(
        douyin_url=video_data.douyin_url,
        title=video_data.title,
        description=video_data.description,
        hashtags=video_data.hashtags or [],
        views=video_data.views or 0,
        likes=video_data.likes or 0,
        comments=video_data.comments or 0,
        shares=video_data.shares or 0,
        duration_sec=video_data.duration_sec or 0,
        category=video_data.category,
        format_type=video_data.format_type,
        hook_style=video_data.hook_style,
        thumbnail_url=video_data.thumbnail_url,
        video_url=video_data.video_url,
    )
    db.add(video)
    db.commit()
    db.refresh(video)
    return video


@router.get("/videos", response_model=DouyinVideoListResponse)
async def list_videos(
    category: Optional[str] = Query(None),
    format_type: Optional[str] = Query(None),
    sort_by: str = Query("engagement_score", regex="^(views|likes|engagement_score|scraped_at)$"),
    order: str = Query("desc", regex="^(asc|desc)$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """List scraped Douyin videos with filters and sorting."""
    query = db.query(DouyinVideo)

    if category:
        query = query.filter(DouyinVideo.category == category)
    if format_type:
        query = query.filter(DouyinVideo.format_type == format_type)

    # Sorting
    sort_column = getattr(DouyinVideo, sort_by, DouyinVideo.views)
    if order == "desc":
        query = query.order_by(sort_column.desc())
    else:
        query = query.order_by(sort_column.asc())

    total = query.count()
    videos = query.offset((page - 1) * page_size).limit(page_size).all()

    return DouyinVideoListResponse(
        videos=videos,
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/videos/{video_id}", response_model=DouyinVideoResponse)
async def get_video(
    video_id: int,
    db: Session = Depends(get_db),
):
    """Get a single Douyin video's metadata."""
    video = db.query(DouyinVideo).filter(DouyinVideo.id == video_id).first()
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")
    return video


@router.delete("/videos/{video_id}")
async def delete_video(
    video_id: int,
    db: Session = Depends(get_db),
):
    """Delete a Douyin video record."""
    video = db.query(DouyinVideo).filter(DouyinVideo.id == video_id).first()
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")
    db.delete(video)
    db.commit()
    return {"message": "Video deleted"}
