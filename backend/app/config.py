from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_ENV = Path(__file__).resolve().parent.parent.parent / ".env"
BACKEND_ENV = Path(__file__).resolve().parent.parent / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=[str(ROOT_ENV), str(BACKEND_ENV)],
        env_file_encoding="utf-8",
        extra="ignore",
    )

    DATABASE_URL: str = "sqlite:///./dukaanvoice.db"
    JWT_SECRET_KEY: str = "dev-insecure-secret-change-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    OPENAI_API_KEY: str = ""
    OPENAI_TRANSCRIBE_MODEL: str = "gpt-4o-transcribe"
    OPENAI_FALLBACK_TRANSCRIBE_MODEL: str = "whisper-1"
    OPENAI_CHAT_MODEL: str = "gpt-4o-mini"

    AUDIO_RETENTION_MINUTES: int = 0
    WHATSAPP_ACCESS_TOKEN: str = ""
    WHATSAPP_PHONE_NUMBER_ID: str = ""
    WHATSAPP_API_VERSION: str = "v20.0"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def is_sqlite(self) -> bool:
        return not self.DATABASE_URL or self.DATABASE_URL.startswith("sqlite")

    @property
    def openai_configured(self) -> bool:
        key = (self.OPENAI_API_KEY or "").strip()
        return bool(key) and not key.startswith("your-") and key != "sk-..."

    @property
    def whatsapp_configured(self) -> bool:
        return bool((self.WHATSAPP_ACCESS_TOKEN or "").strip()) and bool(
            (self.WHATSAPP_PHONE_NUMBER_ID or "").strip()
        )


@lru_cache()
def get_settings() -> Settings:
    return Settings()
