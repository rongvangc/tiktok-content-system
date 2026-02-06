from pydantic_settings import BaseSettings
from typing import List
import json


class Settings(BaseSettings):
    # Database
    database_url: str = "postgresql://tiktok_user:tiktok_pass_dev@localhost:5432/tiktok_content"

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # Backend
    backend_secret_key: str = "dev-secret-key-change-in-production"
    backend_host: str = "0.0.0.0"
    backend_port: int = 8000
    backend_cors_origins: str = '["http://localhost:3000"]'

    # Google Cloud TTS
    google_application_credentials: str = ""
    google_cloud_project: str = ""

    # Douyin
    douyin_cookies: str = ""
    douyin_scraper_enabled: bool = False

    # Media storage
    media_root: str = "./media"

    # Auth
    access_token_expire_minutes: int = 60 * 24  # 24 hours
    algorithm: str = "HS256"

    @property
    def cors_origins(self) -> List[str]:
        try:
            return json.loads(self.backend_cors_origins)
        except (json.JSONDecodeError, TypeError):
            return ["http://localhost:3000"]

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


settings = Settings()
