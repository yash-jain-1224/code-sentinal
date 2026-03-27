"""
Analysis orchestrator service.
Coordinates the full analysis pipeline.
"""
import asyncio
import json
from datetime import datetime, timezone
from typing import Optional
import structlog

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.models.models import (
    Project, Report, AnalysisJob, ModernizationPlan,
    ProjectStatus, ReportFormat,
)
from app.services.storage import storage_service
from app.services.code_parser import code_parser_service
from app.services.llm_service import llm_service
from app.services.report_generator import report_generator
from app.core.config import get_settings

logger = structlog.get_logger()
settings = get_settings()


class AnalysisOrchestrator:
    """Orchestrates the full code analysis pipeline."""

    async def run_analysis(self, project_id: str, db: AsyncSession) -> dict:
        """
        Run the complete analysis pipeline for a project.
        
        Steps:
        1. Download ZIP from storage
        2. Parse and extract code metadata
        3. Run LLM analysis (5 steps)
        4. Generate executive summary
        5. Create reports
        6. Update project status
        """
        project = await db.get(Project, project_id)
        if not project:
            raise ValueError(f"Project {project_id} not found")

        # Create analysis job
        job = AnalysisJob(
            project_id=project_id,
            job_type="analysis",
            status="running",
            started_at=datetime.utcnow(),
        )
        db.add(job)

        try:
            # Update project status
            project.status = ProjectStatus.ANALYZING.value
            project.analysis_started_at = datetime.utcnow()
            await db.flush()

            # Step 0: Download and parse ZIP
            await self._update_job(job, 5, "Downloading source code...", db)
            zip_data = await storage_service.download_file(
                settings.azure_storage_container_uploads,
                project.blob_path.replace(f"{settings.azure_storage_container_uploads}/", ""),
            )

            await self._update_job(job, 15, "Parsing source code...", db)
            code_data = await asyncio.get_event_loop().run_in_executor(
                None, code_parser_service.extract_and_analyze_sync, zip_data
            )

            if "error" in code_data:
                raise ValueError(f"Code parsing failed: {code_data['error']}")

            # Update project with parsed data
            file_stats = code_data.get("file_stats", {})
            project.total_files = file_stats.get("total_files", 0)
            project.languages_detected = list(code_data.get("languages", {}).keys())
            project.frameworks_detected = code_data.get("frameworks", [])
            project.dependencies = code_data.get("dependencies", {})
            await db.flush()

            # Step 1: Structural + Quality/Security in parallel
            # (quality_security only needs code_data, not structural output)
            await self._update_job(job, 25, "Analyzing code structure & quality...", db)
            structural, quality_security = await asyncio.gather(
                llm_service.analyze_structure(code_data),
                llm_service.analyze_quality_security(code_data),
            )

            # Step 2: Technical Analysis (needs structural)
            await self._update_job(job, 45, "Performing technical analysis...", db)
            technical = await llm_service.analyze_technical(code_data, structural)

            # Step 3: Cloud + Performance in parallel (both need technical)
            await self._update_job(job, 65, "Assessing cloud readiness & performance...", db)
            cloud_deployment, performance = await asyncio.gather(
                llm_service.analyze_cloud_deployment(code_data, technical),
                llm_service.analyze_performance(code_data, technical),
            )

            # Generate Executive Summary
            await self._update_job(job, 90, "Generating executive summary...", db)
            all_analyses = {
                "structural": structural,
                "technical": technical,
                "quality_security": quality_security,
                "cloud_deployment": cloud_deployment,
                "performance": performance,
            }
            executive_summary = await llm_service.generate_executive_summary(all_analyses)

            # Update project scores
            quality = quality_security.get("code_quality", {})
            security = quality_security.get("security", {})
            cloud = cloud_deployment.get("cloud_readiness", {})

            project.code_quality_score = quality.get("score")
            project.security_score = security.get("score")
            project.cloud_readiness_score = cloud.get("score")
            project.performance_score = performance.get("performance", {}).get("score")

            # Step 6: Generate Report
            await self._update_job(job, 95, "Generating reports...", db)

            # Create report record
            report = Report(
                project_id=project_id,
                report_type="analysis",
                format=ReportFormat.HTML.value,
                title=f"Enterprise Assessment Report - {project.name}",
                summary=executive_summary.get("summary", ""),
                executive_summary=executive_summary,
                folder_structure=code_data.get("folder_structure"),
                tech_stack=technical,
                security_findings=quality_security.get("security"),
                code_quality=quality_security.get("code_quality"),
                cloud_readiness=cloud_deployment,
                deployment_strategy=cloud_deployment.get("deployment_strategy"),
                recommendations=quality_security.get("recommendations"),
                performance_analysis=performance,
                # Preserve raw code-parser outputs for document generation
                languages=code_data.get("languages"),
                file_stats=file_stats,
                frameworks=code_data.get("frameworks"),
                structural=structural,
            )

            # Generate HTML content (full 22-section enterprise report)
            report_content = report_generator.generate_html_report({
                "project_name": project.name,
                "executive_summary": executive_summary,
                "folder_structure": code_data.get("folder_structure"),
                "tech_stack": technical,
                "security_findings": quality_security.get("security"),
                "code_quality": quality_security.get("code_quality"),
                "cloud_readiness": cloud_deployment,
                "deployment_strategy": cloud_deployment.get("deployment_strategy"),
                "recommendations": quality_security.get("recommendations"),
                "performance": performance,
                "file_stats": file_stats,
                "languages": code_data.get("languages"),
                "frameworks": code_data.get("frameworks"),
                "structural": structural,
            })
            report.content = report_content

            # Store report in blob storage
            report_blob_path = f"{project.owner_id}/{project_id}/analysis_report.html"
            await storage_service.upload_file(
                settings.azure_storage_container_reports,
                report_blob_path,
                report_content.encode("utf-8"),
                "text/html",
            )
            report.blob_path = f"{settings.azure_storage_container_reports}/{report_blob_path}"

            db.add(report)

            # Mark as completed
            project.status = ProjectStatus.COMPLETED.value
            project.analysis_completed_at = datetime.utcnow()
            await self._update_job(job, 100, "Analysis completed!", db)
            job.status = "completed"
            job.completed_at = datetime.utcnow()
            job.result_data = {
                "report_id": report.id,
                "scores": {
                    "quality": project.code_quality_score,
                    "security": project.security_score,
                    "cloud_readiness": project.cloud_readiness_score,
                },
            }

            await db.flush()

            logger.info("Analysis completed", project_id=project_id)
            return {
                "status": "completed",
                "report_id": report.id,
                "scores": job.result_data["scores"],
            }

        except Exception as e:
            logger.error("Analysis failed", project_id=project_id, error=str(e))
            project.status = ProjectStatus.FAILED.value
            project.error_message = str(e)
            job.status = "failed"
            job.error_message = str(e)
            job.completed_at = datetime.utcnow()
            await db.flush()
            raise

    async def run_modernization(
        self,
        project_id: str,
        transformation_type: str,
        target_cloud: str,
        db: AsyncSession,
    ) -> dict:
        """Run modernization planning for a project."""
        project = await db.get(Project, project_id)
        if not project:
            raise ValueError(f"Project {project_id} not found")

        # Get latest analysis report
        result = await db.execute(
            select(Report)
            .where(Report.project_id == project_id, Report.report_type == "analysis")
            .order_by(Report.created_at.desc())
            .limit(1)
        )
        report = result.scalar_one_or_none()

        if not report:
            raise ValueError("No analysis report found. Run analysis first.")

        # ── Create a pending plan record immediately so the frontend can poll ──
        plan = ModernizationPlan(
            project_id=project_id,
            transformation_type=transformation_type,
            target_cloud=target_cloud,
            status="in_progress",
        )
        db.add(plan)
        await db.flush()

        try:
            # ── Re-download + re-parse the ZIP so the LLM gets real code data ──
            logger.info("Downloading source code for modernization", project_id=project_id)
            blob_name = project.blob_path.replace(
                f"{settings.azure_storage_container_uploads}/", "", 1
            )
            zip_data = await storage_service.download_file(
                settings.azure_storage_container_uploads,
                blob_name,
            )
            logger.info("Parsing source code for modernization", project_id=project_id)
            code_data = await asyncio.get_event_loop().run_in_executor(
                None, code_parser_service.extract_and_analyze_sync, zip_data
            )

            if "error" in code_data:
                raise ValueError(f"Code parsing failed: {code_data['error']}")

            # Merge in everything from the stored report so the LLM has
            # both live code samples AND prior analysis results
            analyses = {
                "tech_stack": report.tech_stack or {},
                "security": report.security_findings or {},
                "code_quality": report.code_quality or {},
                "cloud_readiness": report.cloud_readiness or {},
                "performance": report.performance_analysis or {},
                "file_upgrades": (report.code_quality or {}).get("file_upgrades", []),
            }

            # Generate modernization plan via LLM (raises on failure)
            plan_data = await llm_service.generate_modernization_plan(
                code_data, analyses, transformation_type, target_cloud
            )

            # Persist all plan fields
            plan.executive_overview    = plan_data.get("executive_overview")
            plan.migration_steps       = plan_data.get("migration_steps")
            plan.file_level_changes    = plan_data.get("file_level_changes")
            plan.target_architecture   = plan_data.get("target_architecture")
            plan.service_mapping       = plan_data.get("service_mapping")
            plan.infrastructure_as_code = plan_data.get("infrastructure_as_code")
            plan.ci_cd_pipeline        = plan_data.get("ci_cd_pipeline")
            plan.cost_considerations   = plan_data.get("cost_considerations")
            plan.risks_and_mitigation  = plan_data.get("risks_and_mitigation")
            plan.timeline_estimate     = plan_data.get("timeline_estimate")
            plan.testing_strategy      = plan_data.get("testing_strategy")
            plan.team_and_skills       = plan_data.get("team_and_skills")
            plan.status                = "completed"
            plan.completed_at          = datetime.utcnow()

            # Generate modernization report content
            mod_report_content = report_generator.generate_modernization_report({
                "project_name": project.name,
                "transformation_type": transformation_type,
                "target_cloud": target_cloud,
                **plan_data,
            })
            plan.report_content = mod_report_content

            await db.flush()

            logger.info(
                "Modernization plan generated",
                project_id=project_id,
                type=transformation_type,
                cloud=target_cloud,
                plan_id=plan.id,
            )

            return {"plan_id": plan.id, "status": "completed"}

        except Exception as e:
            logger.error(
                "Modernization plan generation failed",
                project_id=project_id,
                error=str(e),
            )
            plan.status = "failed"
            plan.error_message = str(e)
            await db.flush()
            raise

    async def _update_job(
        self, job: AnalysisJob, progress: float, step: str, db: AsyncSession
    ):
        """Update job progress."""
        job.progress = progress
        job.current_step = step
        await db.flush()
        logger.info("Analysis progress", job_id=job.id, progress=progress, step=step)


# Singleton
analysis_orchestrator = AnalysisOrchestrator()
