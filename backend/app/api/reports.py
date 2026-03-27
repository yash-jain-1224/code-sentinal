"""
Reports API endpoints.
"""
from fastapi import APIRouter, Depends, HTTPException, status, Query
from fastapi.responses import HTMLResponse, PlainTextResponse, Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import Optional
from pydantic import BaseModel
import structlog

from app.core.database import get_db
from app.core.security import CurrentUser, get_current_user
from app.models.models import Project, Report
from app.schemas.schemas import (
    ReportResponse, ReportListResponse, ReportContentResponse,
)

logger = structlog.get_logger()
router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("", response_model=ReportListResponse)
async def list_reports(
    project_id: Optional[str] = Query(None),
    report_type: Optional[str] = Query(None),
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List reports for the current user's projects."""
    try:
        query = (
            select(Report)
            .join(Project)
            .where(Project.owner_id == user.user_id)
        )

        if project_id:
            query = query.where(Report.project_id == project_id)

        if report_type:
            query = query.where(Report.report_type == report_type)

        query = query.order_by(Report.created_at.desc())

        result = await db.execute(query)
        reports = result.scalars().all()

        validated = []
        for r in reports:
            try:
                validated.append(ReportResponse.model_validate(r))
            except Exception as e:
                logger.warning("Skipping malformed report", report_id=getattr(r, 'id', '?'), error=str(e))

        return ReportListResponse(
            reports=validated,
            total=len(validated),
        )
    except Exception as e:
        logger.error("Failed to list reports", error=str(e))
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve reports: {str(e)}",
        )


@router.get("/{report_id}", response_model=ReportResponse)
async def get_report(
    report_id: str,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get a specific report."""
    result = await db.execute(
        select(Report)
        .join(Project)
        .where(Report.id == report_id, Project.owner_id == user.user_id)
    )
    report = result.scalar_one_or_none()

    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Report not found",
        )

    return ReportResponse.model_validate(report)


@router.get("/{report_id}/content")
async def get_report_content(
    report_id: str,
    format: Optional[str] = Query("html"),
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get report content in the specified format."""
    # Try to find report in requested format
    result = await db.execute(
        select(Report)
        .join(Project)
        .where(
            Report.id == report_id,
            Project.owner_id == user.user_id,
        )
    )
    report = result.scalar_one_or_none()

    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Report not found",
        )

    if not report.content:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Report content not available",
        )

    if report.format == "html" or format == "html":
        return HTMLResponse(content=report.content)
    elif report.format == "markdown" or format == "markdown":
        return PlainTextResponse(content=report.content, media_type="text/markdown")
    else:
        return ReportContentResponse(
            id=report.id,
            title=report.title,
            format=report.format,
            content=report.content,
            created_at=report.created_at,
        )


@router.get("/{report_id}/download")
async def download_report(
    report_id: str,
    format: str = Query("html"),
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Download report in the specified format (html, markdown, pdf, docx)."""
    # Always fetch the HTML report as our source of truth
    # Eagerly load the project so _build_report_data can use project-level fields
    result = await db.execute(
        select(Report)
        .options(selectinload(Report.project))
        .join(Project)
        .where(Report.id == report_id, Project.owner_id == user.user_id)
    )
    report = result.scalar_one_or_none()

    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Report not found",
        )

    # For PDF / DOCX, we generate on-the-fly from the stored data
    if format == "pdf":
        # Generate enterprise-grade PDF from structured report data
        report_data = _build_report_data(report)
        try:
            from app.services.document_generator import pdf_generator
            pdf_bytes = pdf_generator.generate(report_data)
            return Response(
                content=pdf_bytes,
                media_type="application/pdf",
                headers={
                    "Content-Disposition": f'attachment; filename="report-{report.id}.pdf"',
                },
            )
        except Exception as e:
            logger.error("PDF generation failed", error=str(e))
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"PDF generation failed: {str(e)}",
            )

    elif format == "docx":
        # Build data dict from stored JSON columns
        report_data = _build_report_data(report)
        try:
            from app.services.document_generator import docx_generator
            docx_bytes = docx_generator.generate(report_data)
            return Response(
                content=docx_bytes,
                media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                headers={
                    "Content-Disposition": f'attachment; filename="report-{report.id}.docx"',
                },
            )
        except Exception as e:
            logger.error("DOCX generation failed", error=str(e))
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"DOCX generation failed: {str(e)}",
            )

    # Existing formats
    if not report.content:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Report content not available",
        )

    if format == "markdown":
        # Try to find a markdown version for the same project
        md_result = await db.execute(
            select(Report)
            .join(Project)
            .where(
                Report.project_id == report.project_id,
                Report.report_type == report.report_type,
                Report.format == "markdown",
                Project.owner_id == user.user_id,
            )
            .order_by(Report.created_at.desc())
            .limit(1)
        )
        md_report = md_result.scalar_one_or_none()
        content = md_report.content if md_report and md_report.content else report.content
        return PlainTextResponse(
            content=content,
            media_type="text/markdown",
            headers={
                "Content-Disposition": f'attachment; filename="report-{report.id}.md"'
            },
        )

    # Default: HTML
    return HTMLResponse(
        content=report.content,
        headers={
            "Content-Disposition": f'attachment; filename="report-{report.id}.html"'
        },
    )


@router.get("/{report_id}/formats")
async def get_available_formats(
    report_id: str,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return the list of downloadable formats for a report."""
    result = await db.execute(
        select(Report)
        .join(Project)
        .where(Report.id == report_id, Project.owner_id == user.user_id)
    )
    report = result.scalar_one_or_none()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")

    formats = []
    if report.content:
        formats.append({"format": "html", "label": "HTML", "available": True})
        formats.append({"format": "pdf", "label": "PDF", "available": True})
    formats.append({"format": "docx", "label": "DOCX (Word)", "available": True})
    # Check if markdown version exists
    md_result = await db.execute(
        select(Report)
        .where(
            Report.project_id == report.project_id,
            Report.report_type == report.report_type,
            Report.format == "markdown",
        )
        .limit(1)
    )
    if md_result.scalar_one_or_none():
        formats.append({"format": "markdown", "label": "Markdown", "available": True})
    return {"report_id": report_id, "formats": formats}


# ─── File Insight ──────────────────────────────────────────────────────────────

class FileInsightRequest(BaseModel):
    file_path: str
    file_content: str


class FileInsightResponse(BaseModel):
    file_path: str
    what_it_does: str
    what_needs_to_change: list[str]
    complexity: str  # "low" | "medium" | "high"
    key_responsibilities: list[str]


@router.post("/{report_id}/file-insight", response_model=FileInsightResponse)
async def get_file_insight(
    report_id: str,
    body: FileInsightRequest,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Given a file path and its content (from the report's folder_structure),
    use the LLM to explain what the file does and what improvements are needed.
    """
    # Verify the user owns the report
    result = await db.execute(
        select(Report)
        .join(Project)
        .where(Report.id == report_id, Project.owner_id == user.user_id)
    )
    report = result.scalar_one_or_none()
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")

    # Truncate content to avoid hitting token limits
    content_snippet = body.file_content[:4000] if body.file_content else ""

    # Pull in overall analysis context for richer recommendations
    rec_context = ""
    if report.recommendations:
        try:
            recs = report.recommendations
            if isinstance(recs, list):
                rec_context = "\n".join(
                    r.get("description", str(r)) if isinstance(r, dict) else str(r)
                    for r in recs[:5]
                )
        except Exception:
            pass

    security_context = ""
    if report.security_findings:
        try:
            vulns = report.security_findings.get("vulnerabilities", [])[:3]  # type: ignore[union-attr]
            security_context = "\n".join(
                v.get("description", str(v)) if isinstance(v, dict) else str(v)
                for v in vulns
            )
        except Exception:
            pass

    prompt = f"""You are a senior software engineer reviewing a codebase file.

File: {body.file_path}

Content:
```
{content_snippet}
```
{"...content truncated..." if len(body.file_content) > 4000 else ""}

Overall codebase recommendations:
{rec_context or "N/A"}

Security concerns in the codebase:
{security_context or "N/A"}

Return a JSON object with:
{{
    "what_it_does": "2-4 sentence clear description of this file's role and purpose",
    "key_responsibilities": ["concise bullet: specific responsibility of this file"],
    "what_needs_to_change": [
        "Specific, actionable change needed in this file (reference line numbers or patterns if possible)"
    ],
    "complexity": "low|medium|high"
}}

Be specific and reference actual code patterns, function names, or imports you can see. Return valid JSON only."""

    from app.services.llm_service import llm_service
    import json

    messages = [
        {
            "role": "system",
            "content": (
                "You are a senior software engineer performing a code review. "
                "Analyse the provided file and return concise, actionable insights. "
                "Return valid JSON only."
            ),
        },
        {"role": "user", "content": prompt},
    ]

    try:
        raw = await llm_service._call_llm(
            messages,
            max_tokens=1200,
            response_format={"type": "json_object"},
        )
        data = json.loads(raw)
    except Exception as e:
        logger.error("File insight LLM call failed", file=body.file_path, error=str(e))
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="LLM service unavailable. Please try again shortly.",
        )

    return FileInsightResponse(
        file_path=body.file_path,
        what_it_does=data.get("what_it_does", "Unable to analyse this file."),
        what_needs_to_change=data.get("what_needs_to_change", []),
        complexity=data.get("complexity", "medium"),
        key_responsibilities=data.get("key_responsibilities", []),
    )


def _build_report_data(report: Report) -> dict:
    """
    Build the data dictionary from a Report model for document generation.

    Data sourcing priority (highest to lowest):
      1. Dedicated columns added in the model update
         (report.languages, report.file_stats, report.frameworks, report.structural)
      2. Fallback keys nested inside report.tech_stack (legacy reports)
      3. Project-level columns (languages_detected, frameworks_detected, total_files)
         — available when the report was loaded with selectinload(Report.project)
    """
    # ── Project metadata ──────────────────────────────────
    project: Optional[Project] = getattr(report, "project", None)
    project_name = ""
    if project:
        project_name = project.name or ""

    # Also try to extract name from the title as a fallback
    if not project_name:
        title = report.title or ""
        for prefix in ("Enterprise Assessment Report - ", "Enterprise Assessment Report – "):
            if title.startswith(prefix):
                project_name = title[len(prefix):]
                break
        if not project_name:
            project_name = title

    # ── JSON columns ─────────────────────────────────────
    ts = report.tech_stack or {}
    cloud = report.cloud_readiness or {}
    perf = report.performance_analysis or {}

    # ── languages ─────────────────────────────────────────
    # Priority: dedicated column → nested in tech_stack → Project.languages_detected
    languages: dict = {}
    if isinstance(getattr(report, "languages", None), dict):
        languages = report.languages  # type: ignore[assignment]
    elif isinstance(ts, dict) and isinstance(ts.get("languages"), dict):
        languages = ts["languages"]
    elif project and isinstance(project.languages_detected, list):
        # Convert list → dict with placeholder percentages
        languages = {lang: 0 for lang in project.languages_detected}

    # ── frameworks ────────────────────────────────────────
    frameworks: list = []
    if isinstance(getattr(report, "frameworks", None), list):
        frameworks = report.frameworks  # type: ignore[assignment]
    elif isinstance(ts, dict) and isinstance(ts.get("frameworks"), list):
        frameworks = ts["frameworks"]
    elif project and isinstance(project.frameworks_detected, list):
        frameworks = project.frameworks_detected

    # ── file_stats ────────────────────────────────────────
    file_stats: dict = {}
    if isinstance(getattr(report, "file_stats", None), dict):
        file_stats = report.file_stats  # type: ignore[assignment]
    elif isinstance(ts, dict) and isinstance(ts.get("file_stats"), dict):
        file_stats = ts["file_stats"]
    elif project:
        # Reconstruct minimal stats from Project columns
        file_stats = {
            "total_files": project.total_files or 0,
            "analyzed_files": project.total_files or 0,
        }

    # ── structural ────────────────────────────────────────
    structural: dict = {}
    if isinstance(getattr(report, "structural", None), dict):
        structural = report.structural  # type: ignore[assignment]
    elif isinstance(ts, dict) and isinstance(ts.get("structural"), dict):
        structural = ts["structural"]

    return {
        "project_name": project_name or "Unknown Project",
        "executive_summary": report.executive_summary or {},
        "folder_structure": report.folder_structure,
        "tech_stack": ts,
        "security_findings": report.security_findings or {},
        "code_quality": report.code_quality or {},
        "cloud_readiness": cloud,
        "deployment_strategy": report.deployment_strategy or {},
        "recommendations": report.recommendations or [],
        "performance": perf,
        "file_stats": file_stats,
        "languages": languages,
        "frameworks": frameworks,
        "structural": structural,
    }
