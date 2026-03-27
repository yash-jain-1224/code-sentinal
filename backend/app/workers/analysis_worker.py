"""
Analysis worker for processing queued analysis jobs.
Can be run as a standalone service or within the main application.
"""
import asyncio
import json
import structlog

from app.core.database import async_session_factory
from app.services.analysis_orchestrator import analysis_orchestrator
from app.services.queue_service import queue_service

logger = structlog.get_logger()


async def handle_analysis_message(message: dict):
    """Handle an analysis job message from the queue."""
    project_id = message.get("project_id")
    if not project_id:
        logger.error("Missing project_id in message")
        return

    logger.info("Processing analysis job", project_id=project_id)

    async with async_session_factory() as db:
        try:
            result = await analysis_orchestrator.run_analysis(project_id, db)
            await db.commit()
            logger.info("Analysis completed", project_id=project_id, result=result)
        except Exception as e:
            await db.rollback()
            logger.error("Analysis failed", project_id=project_id, error=str(e))


async def handle_modernization_message(message: dict):
    """Handle a modernization job message from the queue."""
    project_id = message.get("project_id")
    transformation_type = message.get("transformation_type")
    target_cloud = message.get("target_cloud", "azure")

    if not project_id or not transformation_type:
        logger.error("Missing required fields in message")
        return

    logger.info(
        "Processing modernization job",
        project_id=project_id,
        type=transformation_type,
    )

    async with async_session_factory() as db:
        try:
            result = await analysis_orchestrator.run_modernization(
                project_id, transformation_type, target_cloud, db
            )
            await db.commit()
            logger.info("Modernization completed", project_id=project_id, result=result)
        except Exception as e:
            await db.rollback()
            logger.error("Modernization failed", project_id=project_id, error=str(e))


async def start_worker():
    """Start the analysis worker."""
    logger.info("Starting analysis worker...")

    # Register message handlers
    queue_service.register_handler("analysis", handle_analysis_message)
    queue_service.register_handler("modernization", handle_modernization_message)

    # Start processing
    await queue_service.start_processing()


if __name__ == "__main__":
    asyncio.run(start_worker())
