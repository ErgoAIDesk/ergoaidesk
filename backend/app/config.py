"""Konfigurasi dari variabel lingkungan. Tidak ada rahasia di kode sumber atau frontend."""
import os
import secrets
from dataclasses import dataclass
from pathlib import Path


def _bool(v: str | None, default=False) -> bool:
    return default if v is None else v.strip().lower() in {"1", "true", "yes", "on"}


_RUNTIME_SECRET = secrets.token_urlsafe(48)  # hanya pengembangan; berubah setiap proses dijalankan


@dataclass(frozen=True)
class Settings:
    env: str
    database_url: str
    secret_key: str
    access_token_minutes: int
    cors_origins: tuple[str, ...]
    web_dir: Path
    serve_web: bool
    max_body_bytes: int
    login_max_failures: int
    login_window_seconds: int

    @property
    def jwt_secret(self) -> str:
        if self.secret_key:
            if len(self.secret_key) < 32:
                raise RuntimeError("SECRET_KEY minimal 32 karakter.")
            return self.secret_key
        if self.env == "production":
            raise RuntimeError("SECRET_KEY wajib diatur pada ENV=production.")
        return _RUNTIME_SECRET  # token tidak bertahan setelah server restart


def get_settings() -> Settings:
    """Dibaca dari lingkungan setiap dipanggil (murah) agar mudah diuji."""
    e = os.environ.get
    return Settings(
        env=e("ENV", "development"),
        database_url=e("DATABASE_URL", "sqlite:///./ergo_ai_desk.db"),
        secret_key=e("SECRET_KEY", ""),
        access_token_minutes=int(e("ACCESS_TOKEN_MINUTES", "120")),
        cors_origins=tuple(o.strip() for o in e("CORS_ORIGINS", "").split(",") if o.strip()),
        web_dir=Path(e("WEB_DIR", str(Path(__file__).resolve().parents[2] / "web"))),
        serve_web=_bool(e("SERVE_WEB"), True),
        max_body_bytes=int(e("MAX_BODY_BYTES", str(128 * 1024))),
        login_max_failures=int(e("LOGIN_MAX_FAILURES", "8")),
        login_window_seconds=int(e("LOGIN_WINDOW_SECONDS", "900")),
    )
