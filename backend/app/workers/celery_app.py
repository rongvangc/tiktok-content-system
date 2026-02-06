import os

from celery import Celery

from app.config import settings

# Resolve broker/backend URL from settings or environment variable
_redis_url = os.environ.get("REDIS_URL", None) or settings.redis_url

celery_app = Celery(
    "tiktok_content_worker",
    broker=_redis_url,
    backend=_redis_url,
)

# ---------------------------------------------------------------------------
# Celery configuration
# ---------------------------------------------------------------------------
celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    task_acks_late=True,
    # Prevent the prefetch of more than one task at a time so that
    # acks_late actually provides fair scheduling under load.
    worker_prefetch_multiplier=1,
    # Store results for 24 hours, then let Redis expire them.
    result_expires=86400,
)

# Auto-discover task modules inside the app.workers package.
# Explicit imports help avoid missed task registration in Docker.
celery_app.conf.imports = (
    "app.workers.scraper_tasks",
    "app.workers.tts_tasks",
    "app.workers.assembly_tasks",
)
celery_app.autodiscover_tasks(["app.workers"])
