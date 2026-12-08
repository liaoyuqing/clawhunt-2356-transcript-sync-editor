"""配置只来自环境变量，仓库内不保存任何连接串或口令。"""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = (
        "postgresql+psycopg://postgres:postgres@127.0.0.1:5432/clawhunt2356"
    )
    redis_url: str = "redis://127.0.0.1:6379/3"
    api_prefix: str = "/api/v1"
    # 音频保留期（天）：超过后原始录音置灰，转写稿仍可编辑
    audio_retention_days: int = 180


settings = Settings()
