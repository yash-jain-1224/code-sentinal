"""
Main FastAPI application entry point.
Enterprise CT Insider.
"""
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import structlog
import time

from app.core.config import get_settings
from app.core.database import init_db, close_db, async_session_factory
from app.core.logging import setup_logging
from app.api import auth, projects, upload, analysis, reports, modernization, avatar
from app.api import ws as ws_api

settings = get_settings()
setup_logging("DEBUG" if settings.is_development else "INFO")
logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifecycle events."""
    logger.info("Starting application", env=settings.app_env)
    await init_db()
    logger.info("Database initialized")
    yield
    # Graceful shutdown of async services
    from app.services.avatar_service import avatar_service
    from app.services.conversation_service import conversation_service
    await avatar_service.close()
    await conversation_service.close()
    await close_db()
    logger.info("Application shutdown complete")


app = FastAPI(
    title="CT Insider",
    description=(
        "Enterprise-grade platform for automated code analysis, "
        "quality assessment, security scanning, and modernization planning."
    ),
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Request logging middleware
@app.middleware("http")
async def log_requests(request: Request, call_next):
    """Log all incoming requests with timing."""
    start_time = time.time()

    response = await call_next(request)

    process_time = time.time() - start_time
    logger.info(
        "Request processed",
        method=request.method,
        url=str(request.url.path),
        status_code=response.status_code,
        duration=f"{process_time:.3f}s",
    )

    response.headers["X-Process-Time"] = f"{process_time:.3f}"
    return response


# Global exception handler
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """Handle unhandled exceptions — include CORS headers so the browser can read the error."""
    logger.error(
        "Unhandled exception",
        error=str(exc),
        url=str(request.url),
        method=request.method,
    )
    origin = request.headers.get("origin", "")
    allowed = settings.cors_origins
    cors_origin = origin if origin in allowed else (allowed[0] if allowed else "*")
    return JSONResponse(
        status_code=500,
        content={
            "detail": "Internal server error",
            "error_code": "INTERNAL_ERROR",
        },
        headers={
            "Access-Control-Allow-Origin": cors_origin,
            "Access-Control-Allow-Credentials": "true",
        },
    )


# Register routers
app.include_router(auth.router, prefix="/api")
app.include_router(projects.router, prefix="/api")
app.include_router(upload.router, prefix="/api")
app.include_router(analysis.router, prefix="/api")
app.include_router(reports.router, prefix="/api")
app.include_router(modernization.router, prefix="/api")
app.include_router(avatar.router, prefix="/api")
app.include_router(ws_api.router)  # WebSocket routes (no /api prefix — uses /ws/...)


# Health check
@app.get("/health")
async def health_check():
    """Health check endpoint."""
    return {
        "status": "healthy",
        "version": "1.0.0",
        "environment": settings.app_env,
    }


@app.get("/health/detailed")
async def health_check_detailed():
    """Detailed health check — tests DB connectivity and key config."""
    from sqlalchemy import text

    checks: dict[str, str] = {}

    # Database
    try:
        async with async_session_factory() as session:
            await session.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except Exception as exc:
        checks["database"] = f"error: {exc}"

    # LLM config (just validate it is set, don't make a live call)
    checks["llm_api_base_url"] = "configured" if settings.llm_api_base_url else "missing"
    checks["llm_api_key"] = "configured" if settings.llm_api_key else "missing"
    checks["llm_model"] = settings.llm_model_name or "not set"

    # Storage
    checks["azure_storage"] = "configured" if settings.azure_storage_connection_string else "missing"

    overall = "healthy" if all(v not in ("missing",) and not v.startswith("error") for v in checks.values()) else "degraded"
    return {"status": overall, "version": "1.0.0", "checks": checks}


@app.get("/")
async def root():
    """Root endpoint with API information."""
    return {
        "name": "CT Insider",
        "version": "1.0.0",
        "docs": "/docs",
        "health": "/health",
    }
