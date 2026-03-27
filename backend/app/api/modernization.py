"""
Modernization API endpoints.
"""
from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks, Query
from fastapi.responses import HTMLResponse, Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db, async_session_factory
from app.core.security import CurrentUser, get_current_user, require_role
from app.models.models import Project, ModernizationPlan, ProjectStatus
from app.services.analysis_orchestrator import analysis_orchestrator
from app.schemas.schemas import (
    ModernizationRequest, ModernizationPlanResponse,
    ModernizationListResponse, MessageResponse,
)
import structlog

logger = structlog.get_logger()
router = APIRouter(prefix="/modernize", tags=["Modernization"])


async def _run_modernization_background(
    project_id: str,
    transformation_type: str,
    target_cloud: str,
):
    """Background task to run modernization planning."""
    async with async_session_factory() as db:
        try:
            await analysis_orchestrator.run_modernization(
                project_id, transformation_type, target_cloud, db
            )
            await db.commit()
        except Exception as e:
            await db.rollback()
            logger.error("Modernization failed", project_id=project_id, error=str(e))


@router.post("", response_model=MessageResponse)
async def trigger_modernization(
    request: ModernizationRequest,
    background_tasks: BackgroundTasks,
    user: CurrentUser = Depends(require_role("developer")),
    db: AsyncSession = Depends(get_db),
):
    """
    Trigger modernization planning for a project.
    Requires analysis to be completed first.

    Returns 409 if a plan with the same (transformation_type, target_cloud)
    already exists and is not in a failed state — includes the existing
    plan_id so the client can redirect to it directly.
    """
    project = await db.get(Project, request.project_id)
    if not project or project.owner_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )

    if project.status != ProjectStatus.COMPLETED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Analysis must be completed before running modernization. "
                   f"Current status: {project.status}",
        )

    # Check for an existing non-failed plan with the same combination
    existing_result = await db.execute(
        select(ModernizationPlan)
        .where(
            ModernizationPlan.project_id == request.project_id,
            ModernizationPlan.transformation_type == request.transformation_type.value,
            ModernizationPlan.target_cloud == request.target_cloud.value,
            ModernizationPlan.status != "failed",
        )
        .order_by(ModernizationPlan.created_at.desc())
        .limit(1)
    )
    existing_plan = existing_result.scalar_one_or_none()

    if existing_plan is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "message": (
                    f"A modernization plan for '{request.transformation_type.value}' "
                    f"targeting '{request.target_cloud.value}' already exists."
                ),
                "plan_id": existing_plan.id,
                "status": existing_plan.status,
            },
        )

    background_tasks.add_task(
        _run_modernization_background,
        request.project_id,
        request.transformation_type.value,
        request.target_cloud.value,
    )

    return MessageResponse(
        message="Modernization planning has been queued.",
        success=True,
    )


@router.get("/{project_id}", response_model=ModernizationListResponse)
async def list_modernization_plans(
    project_id: str,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List modernization plans for a project."""
    project = await db.get(Project, project_id)
    if not project or project.owner_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )

    result = await db.execute(
        select(ModernizationPlan)
        .where(ModernizationPlan.project_id == project_id)
        .order_by(ModernizationPlan.created_at.desc())
    )
    plans = result.scalars().all()

    return ModernizationListResponse(
        plans=[ModernizationPlanResponse.model_validate(p) for p in plans],
        total=len(plans),
    )


@router.get("/{project_id}/{plan_id}", response_model=ModernizationPlanResponse)
async def get_modernization_plan(
    project_id: str,
    plan_id: str,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get a specific modernization plan."""
    project = await db.get(Project, project_id)
    if not project or project.owner_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )

    plan = await db.get(ModernizationPlan, plan_id)
    if not plan or plan.project_id != project_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Modernization plan not found",
        )

    return ModernizationPlanResponse.model_validate(plan)


@router.get("/{project_id}/{plan_id}/report")
async def get_modernization_report(
    project_id: str,
    plan_id: str,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get the modernization plan report as HTML."""
    project = await db.get(Project, project_id)
    if not project or project.owner_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )

    plan = await db.get(ModernizationPlan, plan_id)
    if not plan or plan.project_id != project_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Plan not found",
        )

    if not plan.report_content:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Report not yet generated",
        )

    return HTMLResponse(content=plan.report_content)


@router.get("/{project_id}/{plan_id}/download")
async def download_modernization_plan(
    project_id: str,
    plan_id: str,
    format: str = Query("docx", pattern="^(docx|pdf)$"),
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Download the modernization plan as a DOCX or PDF document.
    """
    project = await db.get(Project, project_id)
    if not project or project.owner_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )

    plan = await db.get(ModernizationPlan, plan_id)
    if not plan or plan.project_id != project_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Modernization plan not found",
        )

    if plan.status != "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Modernization plan is not yet completed.",
        )

    # Build the data dict expected by the generators
    data = {
        "project_name": project.name,
        "transformation_type": plan.transformation_type,
        "target_cloud": plan.target_cloud,
        "migration_steps": plan.migration_steps,
        "target_architecture": plan.target_architecture,
        "service_mapping": plan.service_mapping,
        "cost_considerations": plan.cost_considerations,
        "risks_and_mitigation": plan.risks_and_mitigation,
        "timeline_estimate": plan.timeline_estimate,
    }

    from app.services.document_generator import mod_docx_generator, mod_pdf_generator

    safe_name = project.name.replace(" ", "_")[:40]

    if format == "docx":
        content_bytes = mod_docx_generator.generate(data)
        media_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        filename = f"{safe_name}_Modernization_Plan.docx"
    else:
        content_bytes = mod_pdf_generator.generate(data)
        media_type = "application/pdf"
        filename = f"{safe_name}_Modernization_Plan.pdf"

    return Response(
        content=content_bytes,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
