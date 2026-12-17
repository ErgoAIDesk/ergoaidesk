"""Ergo AI Desk API. Jalankan: uvicorn app.main:app --reload  (dari folder backend/)."""
import mimetypes
import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import get_settings
from .db import Base, engine, ensure_columns
from .routers import auth, sessions

mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("text/javascript", ".js")
log = logging.getLogger("ergo")

CSP = ("default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
       "media-src 'self' blob:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'")


def create_app() -> FastAPI:
    s = get_settings()
    s.jwt_secret  # gagal cepat bila konfigurasi rahasia tidak aman
    Base.metadata.create_all(engine)
    ensure_columns(engine)
    app = FastAPI(title="Ergo AI Desk API", version="0.1.0", docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None)

    if s.cors_origins:
        app.add_middleware(CORSMiddleware, allow_origins=list(s.cors_origins), allow_methods=["GET", "POST", "PATCH", "DELETE"], allow_headers=["Authorization", "Content-Type"], max_age=600)

    @app.middleware("http")
    async def guard(request: Request, call_next):
        cl = request.headers.get("content-length")
        if request.url.path.startswith("/api") and cl and cl.isdigit() and int(cl) > s.max_body_bytes:
            return JSONResponse({"detail": "Permintaan terlalu besar."}, status_code=413)
        resp = await call_next(request)
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("Referrer-Policy", "no-referrer")
        resp.headers.setdefault("Permissions-Policy", "camera=(self), microphone=(), geolocation=()")
        if not request.url.path.startswith("/api/docs") and not request.url.path.startswith("/api/openapi"):
            resp.headers.setdefault("Content-Security-Policy", CSP)
        if request.url.path.startswith("/api") and "Cache-Control" not in resp.headers:
            resp.headers["Cache-Control"] = "no-store"
        return resp

    @app.exception_handler(Exception)
    async def unhandled(request: Request, exc: Exception):
        log.exception("Galat tak tertangani")  # detail hanya di log server, tidak ke klien
        return JSONResponse({"detail": "Terjadi kesalahan pada server."}, status_code=500)

    @app.get("/api/v1/health", tags=["meta"])
    def health():
        return {"status": "ok", "version": "0.1.0"}

    app.include_router(auth.router, prefix="/api/v1")
    app.include_router(sessions.router, prefix="/api/v1")

    if s.serve_web and s.web_dir.is_dir():
        app.mount("/", StaticFiles(directory=s.web_dir, html=True), name="web")
    return app


app = create_app()
