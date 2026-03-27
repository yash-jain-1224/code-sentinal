"""
Analysis API endpoints.
"""
from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db, async_session_factory
from app.core.security import CurrentUser, get_current_user, require_role
from app.models.models import Project, AnalysisJob, ProjectStatus
from app.services.analysis_orchestrator import analysis_orchestrator
from app.schemas.schemas import (
    AnalysisRequest, AnalysisStatusResponse, MessageResponse,
)
import structlog

logger = structlog.get_logger()
router = APIRouter(prefix="/analyze", tags=["Analysis"])


async def _run_analysis_background(project_id: str):
    """Background task to run analysis."""
    async with async_session_factory() as db:
        try:
            await analysis_orchestrator.run_analysis(project_id, db)
            await db.commit()
        except Exception as e:
            await db.rollback()
            logger.error("Background analysis failed", project_id=project_id, error=str(e))
            # Update project status to failed
            try:
                project = await db.get(Project, project_id)
                if project:
                    project.status = ProjectStatus.FAILED.value
                    project.error_message = str(e)
                    await db.commit()
            except Exception:
                pass


@router.post("", response_model=MessageResponse)
async def trigger_analysis(
    request: AnalysisRequest,
    background_tasks: BackgroundTasks,
    user: CurrentUser = Depends(require_role("developer")),
    db: AsyncSession = Depends(get_db),
):
    """
    Trigger code analysis for a project.
    The analysis runs asynchronously in the background.
    """
    project = await db.get(Project, request.project_id)
    if not project or project.owner_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )

    if not project.blob_path:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No file uploaded for this project. Please upload a ZIP file first.",
        )

    if project.status in (ProjectStatus.PROCESSING.value, ProjectStatus.ANALYZING.value):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Analysis is already in progress for this project.",
        )

    # Update status to queued
    project.status = ProjectStatus.QUEUED.value
    project.error_message = None
    await db.flush()

    # Start background analysis
    background_tasks.add_task(_run_analysis_background, request.project_id)

    logger.info("Analysis triggered", project_id=request.project_id)

    return MessageResponse(
        message="Analysis has been queued. Check the project status for updates.",
        success=True,
    )


@router.get("/{project_id}/status", response_model=AnalysisStatusResponse)
async def get_analysis_status(
    project_id: str,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get the current analysis status for a project."""
    project = await db.get(Project, project_id)
    if not project or project.owner_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )

    # Get latest analysis job
    result = await db.execute(
        select(AnalysisJob)
        .where(AnalysisJob.project_id == project_id)
        .order_by(AnalysisJob.created_at.desc())
        .limit(1)
    )
    job = result.scalar_one_or_none()

    if not job:
        return AnalysisStatusResponse(
            job_id="",
            project_id=project_id,
            status=project.status,
            progress=0.0,
            current_step=None,
            started_at=None,
            completed_at=None,
            error_message=project.error_message,
        )

    return AnalysisStatusResponse(
        job_id=job.id,
        project_id=project_id,
        status=job.status,
        progress=job.progress,
        current_step=job.current_step,
        started_at=job.started_at,
        completed_at=job.completed_at,
        error_message=job.error_message,
    )


@router.post("/{project_id}/rerun", response_model=MessageResponse)
async def rerun_analysis(
    project_id: str,
    background_tasks: BackgroundTasks,
    user: CurrentUser = Depends(require_role("developer")),
    db: AsyncSession = Depends(get_db),
):
    """Re-run analysis for a completed or failed project."""
    project = await db.get(Project, project_id)
    if not project or project.owner_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )

    if not project.blob_path:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No file uploaded.",
        )

    if project.status in (ProjectStatus.PROCESSING.value, ProjectStatus.ANALYZING.value, ProjectStatus.QUEUED.value):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Analysis is already in progress.",
        )

    project.status = ProjectStatus.QUEUED.value
    project.error_message = None
    await db.flush()

    background_tasks.add_task(_run_analysis_background, project_id)

    return MessageResponse(
        message="Analysis re-run has been queued.",
        success=True,
    )
