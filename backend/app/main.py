"""FastAPI Application Entry Point.

In production (Azure App Service) the same app also serves the built React frontend from ./static
(copied there by the deploy script), so API and UI share one origin and one Entra sign-in.
"""

import logging
from pathlib import Path
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from app.config import settings
from app.auth.entra_id import auth, get_signed_in_user, is_easyauth
from app.api.routes import athletes, people, piste, piste_evaluation, piste_soc, competitions, judges, admin

logging.basicConfig(level=settings.log_level)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Diving Evaluation v3",
    description="Springboard & platform diving evaluation (Swiss Aquatics)",
    version="3.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class LoginRequest(BaseModel):
    email: str
    password: Optional[str] = None


@app.get("/health")
@app.get("/api/health")
async def health_check():
    return {"status": "ok", "app": "Diving Evaluation v3", "auth_mode": "easyauth" if is_easyauth() else "dev"}


@app.get("/api/auth/config")
async def auth_config():
    """Public: tells the frontend which login flow to use."""
    return {
        "mode": "easyauth" if is_easyauth() else "dev",
        "login_url": "/.auth/login/aad?post_login_redirect_uri=/",
        "logout_url": "/.auth/logout?post_logout_redirect_uri=/",
    }


@app.get("/api/auth/me")
async def auth_me(user: dict = Depends(get_signed_in_user)):
    """Currently signed-in user incl. role ("none" = signed in but no access)."""
    return {"status": "success", "data": user}


@app.post("/api/auth/login")
@app.post("/login")
async def login(request: LoginRequest):
    """Dev-mode mock login (disabled when AUTH_MODE=easyauth)."""
    return await auth.login(request.email, request.password)


app.include_router(athletes.router, prefix="/api", tags=["Athletes"])
app.include_router(people.router, prefix="/api", tags=["People"])
app.include_router(piste.router, prefix="/api", tags=["Piste"])
app.include_router(piste_evaluation.router, prefix="/api", tags=["Piste"])
app.include_router(piste_soc.router, prefix="/api", tags=["Piste"])
app.include_router(competitions.router, prefix="/api", tags=["Competitions"])
app.include_router(judges.router, prefix="/api", tags=["Judges"])
app.include_router(admin.router, prefix="/api", tags=["Admin"])


# ---------------------------------------------------------------------------
# Built frontend (production): /assets/* static files, every other non-API path -> index.html (SPA routing)
# ---------------------------------------------------------------------------
STATIC_DIR = Path(__file__).resolve().parent.parent / "static"

if (STATIC_DIR / "index.html").exists():
    if (STATIC_DIR / "assets").exists():
        app.mount("/assets", StaticFiles(directory=STATIC_DIR / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")
        candidate = (STATIC_DIR / full_path).resolve()
        if full_path and candidate.is_file() and STATIC_DIR in candidate.parents:
            return FileResponse(candidate)
        return FileResponse(STATIC_DIR / "index.html", headers={"Cache-Control": "no-cache"})
else:
    @app.get("/")
    async def root():
        return {"message": "Diving Evaluation v3 API", "version": "3.0.0"}


@app.on_event("startup")
async def startup_event():
    logger.info("Diving Evaluation v3 starting up")
    logger.info(f"Environment: {settings.app_env} | auth: {settings.auth_mode} | frontend bundled: {(STATIC_DIR / 'index.html').exists()}")
