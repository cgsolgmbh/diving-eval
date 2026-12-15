"""FastAPI Application Entry Point."""

import logging
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
from app.config import settings
from app.auth.entra_id import auth
from app.api.routes import athletes, piste, competitions, judges, admin

# Configure logging
logging.basicConfig(level=settings.log_level)
logger = logging.getLogger(__name__)

# Create FastAPI app
app = FastAPI(
    title="Diving Evaluation v3",
    description="Modern platform diving evaluation system",
    version="3.0.0",
)

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Health check endpoint
@app.get("/health")
async def health_check():
    """Simple health check endpoint."""
    return {
        "status": "healthy",
        "app": "Diving Evaluation v3",
        "environment": settings.app_env,
    }


from pydantic import BaseModel

class LoginRequest(BaseModel):
    email: str
    password: Optional[str] = None

# Auth endpoint
@app.post("/api/auth/login")
async def login(request: LoginRequest):
    """
    Login endpoint - returns JWT token.
    Accepts JSON body with email and optional password.
    """
    return await auth.login(request.email, request.password)


# Include API routers
app.include_router(athletes.router, prefix="/api", tags=["Athletes"])
app.include_router(piste.router, prefix="/api", tags=["Piste"])
app.include_router(competitions.router, prefix="/api", tags=["Competitions"])
app.include_router(judges.router, prefix="/api", tags=["Judges"])
app.include_router(admin.router, prefix="/api", tags=["Admin"])


@app.on_event("startup")
async def startup_event():
    """Initialize app on startup."""
    logger.info("🚀 Diving Evaluation v3 starting up...")
    logger.info(f"Environment: {settings.app_env}")
    logger.info(f"Debug mode: {settings.app_debug}")


@app.on_event("shutdown")
async def shutdown_event():
    """Cleanup on shutdown."""
    logger.info("🛑 Diving Evaluation v3 shutting down...")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=settings.app_debug,
        log_level=settings.log_level.lower(),
    )
