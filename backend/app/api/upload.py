"""
File upload API endpoints.

The /quick endpoint now:
 1. Creates the project record immediately (201) so the client has a project_id.
 2. Returns 202 with the project_id + "uploading" status right away.
 3. Runs the actual Azure Blob upload + analysis in a background asyncio Task,
    broadcasting byte-level progress via the /ws/upload/<id> WebSocket so
    the browser can show a live storage-upload progress bar.

This eliminates the 500 / timeout error because the HTTP response is sent long
before the blob upload finishes.
"""
import asyncio
import io
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db, async_session_factory
from app.core.security import CurrentUser, get_current_user, require_role, ensure_user_exists
from app.core.config import get_settings
from app.models.models import Project, ProjectStatus
from app.services.storage import storage_service
from app.schemas.schemas import UploadResponse
import structlog

logger = structlog.get_logger()
router = APIRouter(prefix="/upload", tags=["Upload"])
settings = get_settings()

# Chunk size for reading the incoming multipart stream (1 MB — smaller chunks
# mean the event loop stays responsive and the browser sees upload progress
# updates more frequently)
_CHUNK_SIZE = 1 * 1024 * 1024


async def _read_upload_streaming(file: UploadFile, max_bytes: int) -> bytes:
    """Read UploadFile in chunks; raise 413 if limit exceeded."""
    buf = io.BytesIO()
    total = 0
    while True:
        chunk = await file.read(_CHUNK_SIZE)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"File too large. Maximum size is {settings.max_upload_size_mb} MB",
            )
        buf.write(chunk)
    return buf.getvalue()


# ── Background task: upload to storage + run analysis ────────────────────────

async def _upload_and_analyse(
    project_id: str,
    owner_id: str,
    content: bytes,
    file_name: str,
    blob_path: str,
):
    """
    Background task that:
      1. Streams the file bytes to Azure Blob, reporting progress to the
         upload WS via the in-process registry.
      2. Marks the project as QUEUED and kicks off analysis.

    Any failure is written to the project record so the UI can show it.
    """
    from app.api.ws import set_upload_progress, clear_upload_progress

    total = len(content)
    set_upload_progress(project_id, 0, total, "uploading")
    logger.info("Background upload started", project_id=project_id, bytes=total)

    # ── 1. Upload ────────────────────────────────────────────────────────────
    try:
        async def _progress(done: int, total_bytes: int):
            set_upload_progress(project_id, done, total_bytes, "uploading")

        full_path = await storage_service.upload_file(
            container=settings.azure_storage_container_uploads,
            blob_path=blob_path,
            data=content,
            content_type="application/zip",
            on_progress=_progress,
        )
        set_upload_progress(project_id, total, total, "done")
        logger.info("Background upload finished", project_id=project_id)

    except Exception as e:
        logger.error("Background upload failed", project_id=project_id, error=str(e))
        set_upload_progress(project_id, 0, total, "failed")
        async with async_session_factory() as db:
            project = await db.get(Project, project_id)
            if project:
                project.status = ProjectStatus.FAILED.value
                project.error_message = f"Storage upload failed: {e}"
                await db.commit()
        return

    # ── 2. Update project → queued ───────────────────────────────────────────
    async with async_session_factory() as db:
        project = await db.get(Project, project_id)
        if not project:
            return
        project.file_name = file_name
        project.file_size = total
        project.blob_path = full_path
        project.status = ProjectStatus.QUEUED.value
        project.error_message = None
        await db.commit()

    # Brief yield so the WS client sees the "done" phase before analysis starts
    await asyncio.sleep(0.5)
    clear_upload_progress(project_id)

    # ── 3. Run analysis ──────────────────────────────────────────────────────
    async with async_session_factory() as db:
        try:
            from app.services.analysis_orchestrator import analysis_orchestrator
            await analysis_orchestrator.run_analysis(project_id, db)
            await db.commit()
        except Exception as e:
            await db.rollback()
            logger.error("Post-upload analysis failed", project_id=project_id, error=str(e))
            try:
                async with async_session_factory() as db2:
                    project = await db2.get(Project, project_id)
                    if project:
                        project.status = ProjectStatus.FAILED.value
                        project.error_message = str(e)
                        await db2.commit()
            except Exception:
                pass


# ── /upload  (standard: separate create → upload → trigger) ──────────────────

@router.post("", response_model=UploadResponse)
async def upload_code(
    file: UploadFile = File(...),
    project_id: str = Form(...),
    user: CurrentUser = Depends(require_role("developer")),
    db: AsyncSession = Depends(get_db),
):
    """Upload a ZIP file to an existing project (created separately)."""
    await ensure_user_exists(user, db)

    project = await db.get(Project, project_id)
    if not project or project.owner_id != user.user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    if not file.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No file provided")
    if not file.filename.lower().endswith(".zip"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only ZIP files are accepted")

    content = await _read_upload_streaming(file, settings.max_upload_bytes)
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty file")
    if content[:4] != b"PK\x03\x04":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid ZIP file format")

    blob_path = f"{user.user_id}/{project_id}/code.zip"
    try:
        full_path = await storage_service.upload_file(
            container=settings.azure_storage_container_uploads,
            blob_path=blob_path,
            data=content,
            content_type="application/zip",
        )
    except Exception as e:
        logger.error("Upload failed", error=str(e))
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to upload file to storage",
        )

    project.file_name = file.filename
    project.file_size = len(content)
    project.blob_path = full_path
    project.status = ProjectStatus.UPLOADED.value
    project.error_message = None
    await db.flush()

    logger.info("File uploaded", project_id=project_id, file_name=file.filename)
    return UploadResponse(
        project_id=project_id,
        file_name=file.filename,
        file_size=len(content),
        status=ProjectStatus.UPLOADED.value,
        message="File uploaded successfully. You can now trigger analysis.",
    )


# ── /upload/quick  (one-shot: create + upload + analyse) ─────────────────────

@router.post("/quick", status_code=status.HTTP_202_ACCEPTED)
async def quick_upload(
    file: UploadFile = File(...),
    project_name: str = Form(...),
    user: CurrentUser = Depends(require_role("developer")),
    db: AsyncSession = Depends(get_db),
):
    """
    Quick upload — returns 202 immediately with project_id + status="uploading".

    The actual Azure Blob upload and analysis run as a background asyncio Task,
    pushing byte-level progress to the /ws/upload/<project_id> WebSocket.
    The frontend connects to that socket before this POST returns.
    """
    await ensure_user_exists(user, db)

    if not file.filename or not file.filename.lower().endswith(".zip"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only ZIP files are accepted")

    # Read entire multipart body into memory now (this is fast — it's already
    # buffered by uvicorn/starlette on the server side).
    content = await _read_upload_streaming(file, settings.max_upload_bytes)
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty file")
    if content[:4] != b"PK\x03\x04":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid ZIP file format")

    # Create project record immediately so we have an ID to return
    project = Project(
        name=project_name,
        owner_id=user.user_id,
        status=ProjectStatus.UPLOADING.value,
    )
    db.add(project)
    await db.flush()
    await db.refresh(project)
    project_id = str(project.id)

    # Commit *now* so the project row is visible before the WS client connects
    await db.commit()

    blob_path = f"{user.user_id}/{project_id}/code.zip"

    # Kick off blob upload + analysis as a fire-and-forget asyncio task.
    # The HTTP response is returned immediately — no timeout possible.
    asyncio.create_task(
        _upload_and_analyse(
            project_id=project_id,
            owner_id=user.user_id,
            content=content,
            file_name=file.filename,
            blob_path=blob_path,
        )
    )

    logger.info(
        "Quick upload accepted — background task started",
        project_id=project_id,
        file_name=file.filename,
        file_size=len(content),
    )

    return {
        "project_id": project_id,
        "project_name": project_name,
        "file_name": file.filename,
        "file_size": len(content),
        "status": ProjectStatus.UPLOADING.value,
        "message": "Upload started in the background. Connect to /ws/upload/<project_id> for live progress.",
    }
