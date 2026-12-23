from pathlib import Path
from typing import List
from zoneinfo import ZoneInfo

from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Database (MySQL)
    db_host: str = "127.0.0.1"
    db_port: int = 3306
    db_user: str = "root"
    db_password: str = ""
    db_name: str = "doubt_bridge"

    # Security
    secret_key: str = "doubt-bridge-dev-secret-change-in-production-9f8a7b6c5d4e3f2a1b"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 1440

    # Timezone
    app_timezone: str = "Asia/Kolkata"

    # AI (Google Gemini)
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    # Defaults
    default_doubt_alert_threshold: int = 10

    # Uploads
    upload_dir: str = "uploads"
    max_upload_size_mb: int = 8

    # CORS
    frontend_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Optional SMTP email channel
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = ""
    smtp_use_tls: bool = True

    @property
    def tz(self) -> ZoneInfo:
        return ZoneInfo(self.app_timezone)

    @property
    def upload_path(self) -> Path:
        path = Path(self.upload_dir)
        if not path.is_absolute():
            path = BASE_DIR / path
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def allowed_origins(self) -> List[str]:
        return [o.strip() for o in self.frontend_origins.split(",") if o.strip()]

    @property
    def database_url(self) -> str:
        from urllib.parse import quote_plus
        password = quote_plus(self.db_password)
        user = quote_plus(self.db_user)
        return (
            f"mysql+pymysql://{user}:{password}@{self.db_host}:{self.db_port}/"
            f"{self.db_name}?charset=utf8mb4"
        )

    @property
    def server_url_without_db(self) -> str:
        from urllib.parse import quote_plus
        password = quote_plus(self.db_password)
        user = quote_plus(self.db_user)
        return f"mysql+pymysql://{user}:{password}@{self.db_host}:{self.db_port}/?charset=utf8mb4"

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024


settings = Settings()
