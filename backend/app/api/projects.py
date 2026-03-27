"""
Projects API endpoints.
"""
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import Optional

from app.core.database import get_db
from app.core.security import CurrentUser, get_current_user, require_role, ensure_user_exists
from app.models.models import Project, Report, ProjectStatus
from app.schemas.schemas import (
    ProjectCreate, ProjectUpdate, ProjectResponse,
    ProjectListResponse, MessageResponse, DashboardStats,
)

router = APIRouter(prefix="/projects", tags=["Projects"])


@router.get("", response_model=ProjectListResponse)
async def list_projects(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status_filter: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all projects for the current user."""
    query = select(Project).where(Project.owner_id == user.user_id)

    if status_filter:
        query = query.where(Project.status == status_filter)

    if search:
        query = query.where(Project.name.ilike(f"%{search}%"))

    # Count total
    count_query = select(func.count()).select_from(
        query.subquery()
    )
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    # Paginate
    query = query.order_by(Project.created_at.desc())
    query = query.offset((page - 1) * page_size).limit(page_size)

    result = await db.execute(query)
    projects = result.scalars().all()

    return ProjectListResponse(
        projects=[ProjectResponse.model_validate(p) for p in projects],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
async def create_project(
    project_data: ProjectCreate,
    user: CurrentUser = Depends(require_role("developer")),
    db: AsyncSession = Depends(get_db),
):
    """Create a new project."""
    await ensure_user_exists(user, db)
    project = Project(
        name=project_data.name,
        description=project_data.description,
        owner_id=user.user_id,
        status=ProjectStatus.CREATED.value,
    )
    db.add(project)
    await db.flush()
    await db.refresh(project)

    return ProjectResponse.model_validate(project)


@router.get("/stats", response_model=DashboardStats)
async def get_dashboard_stats(
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get dashboard statistics for the current user."""
    base_query = select(Project).where(Project.owner_id == user.user_id)

    # Total projects
    total_result = await db.execute(
        select(func.count()).select_from(base_query.subquery())
    )
    total_projects = total_result.scalar() or 0

    # Completed
    completed_result = await db.execute(
        select(func.count()).where(
            Project.owner_id == user.user_id,
            Project.status == ProjectStatus.COMPLETED.value,
        )
    )
    completed = completed_result.scalar() or 0

    # In progress
    in_progress_result = await db.execute(
        select(func.count()).where(
            Project.owner_id == user.user_id,
            Project.status.in_([
                ProjectStatus.QUEUED.value,
                ProjectStatus.PROCESSING.value,
                ProjectStatus.ANALYZING.value,
            ]),
        )
    )
    in_progress = in_progress_result.scalar() or 0

    # Failed
    failed_result = await db.execute(
        select(func.count()).where(
            Project.owner_id == user.user_id,
            Project.status == ProjectStatus.FAILED.value,
        )
    )
    failed = failed_result.scalar() or 0

    # Total reports
    reports_result = await db.execute(
        select(func.count()).select_from(Report).join(Project).where(
            Project.owner_id == user.user_id
        )
    )
    total_reports = reports_result.scalar() or 0

    # Average scores
    avg_result = await db.execute(
        select(
            func.avg(Project.code_quality_score),
            func.avg(Project.security_score),
            func.avg(Project.cloud_readiness_score),
            func.avg(Project.performance_score),
        ).where(
            Project.owner_id == user.user_id,
            Project.status == ProjectStatus.COMPLETED.value,
        )
    )
    avgs = avg_result.first()

    return DashboardStats(
        total_projects=total_projects,
        projects_completed=completed,
        projects_in_progress=in_progress,
        projects_failed=failed,
        total_reports=total_reports,
        avg_quality_score=round(avgs[0], 1) if avgs[0] else None,
        avg_security_score=round(avgs[1], 1) if avgs[1] else None,
        avg_cloud_readiness=round(avgs[2], 1) if avgs[2] else None,
        avg_performance_score=round(avgs[3], 1) if avgs[3] else None,
    )


@router.get("/{project_id}", response_model=ProjectResponse)
async def get_project(
    project_id: str,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get a specific project by ID."""
    project = await db.get(Project, project_id)
    if not project or project.owner_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )
    return ProjectResponse.model_validate(project)


@router.put("/{project_id}", response_model=ProjectResponse)
async def update_project(
    project_id: str,
    update_data: ProjectUpdate,
    user: CurrentUser = Depends(require_role("developer")),
    db: AsyncSession = Depends(get_db),
):
    """Update a project."""
    project = await db.get(Project, project_id)
    if not project or project.owner_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )

    if update_data.name is not None:
        project.name = update_data.name
    if update_data.description is not None:
        project.description = update_data.description

    await db.flush()
    await db.refresh(project)

    return ProjectResponse.model_validate(project)


@router.delete("/{project_id}", response_model=MessageResponse)
async def delete_project(
    project_id: str,
    user: CurrentUser = Depends(require_role("developer")),
    db: AsyncSession = Depends(get_db),
):
    """Delete a project and all associated data."""
    from sqlalchemy import delete as sql_delete
    from app.models.models import Report, ModernizationPlan, AnalysisJob

    project = await db.get(Project, project_id)
    if not project or project.owner_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )

    # Explicitly delete children first to avoid FK constraint errors
    await db.execute(sql_delete(AnalysisJob).where(AnalysisJob.project_id == project_id))
    await db.execute(sql_delete(ModernizationPlan).where(ModernizationPlan.project_id == project_id))
    await db.execute(sql_delete(Report).where(Report.project_id == project_id))
    await db.delete(project)
    await db.commit()

    return MessageResponse(message="Project deleted successfully")
