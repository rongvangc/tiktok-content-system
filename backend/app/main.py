from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import os

from app.config import settings
from app.api import research, ideas, scripts, tts, assembly, publish

app = FastAPI(
    title="TikTok Content System",
    description="Semi-automated system for creating TikTok content inspired by Douyin trends",
    version="1.0.0",
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount media directory for serving files
media_path = os.path.abspath(settings.media_root)
os.makedirs(media_path, exist_ok=True)
app.mount("/media", StaticFiles(directory=media_path), name="media")

# Register routers
app.include_router(research.router, prefix="/api/research", tags=["Research"])
app.include_router(ideas.router, prefix="/api/ideas", tags=["Ideas"])
app.include_router(scripts.router, prefix="/api/scripts", tags=["Scripts"])
app.include_router(tts.router, prefix="/api/tts", tags=["TTS"])
app.include_router(assembly.router, prefix="/api/assembly", tags=["Assembly"])
app.include_router(publish.router, prefix="/api/publish", tags=["Publishing"])


@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "tiktok-content-system",
        "version": "1.0.0",
    }
