"""
Unit tests for app/workers/analysis_worker.py
Tests message handling functions in isolation (no DB / orchestrator calls).
"""
import asyncio
import pytest
from unittest.mock import AsyncMock, patch, MagicMock


# ---------------------------------------------------------------------------
# handle_analysis_message
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_handle_analysis_message_missing_project_id():
    """Should log an error and return early when project_id is absent."""
    from app.workers.analysis_worker import handle_analysis_message
    # Should not raise even without project_id
    await handle_analysis_message({})


@pytest.mark.asyncio
async def test_handle_analysis_message_calls_orchestrator():
    """Happy path: orchestrator.run_analysis should be awaited."""
    from app.workers import analysis_worker

    mock_db = AsyncMock()
    mock_ctx = MagicMock()
    mock_ctx.__aenter__ = AsyncMock(return_value=mock_db)
    mock_ctx.__aexit__ = AsyncMock(return_value=False)

    with patch.object(
        analysis_worker, "async_session_factory", return_value=mock_ctx
    ), patch.object(
        analysis_worker.analysis_orchestrator, "run_analysis", new_callable=AsyncMock,
        return_value={"status": "done"}
    ) as mock_run:
        await analysis_worker.handle_analysis_message({"project_id": "p-123"})
        mock_run.assert_awaited_once_with("p-123", mock_db)
        mock_db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_handle_analysis_message_rollback_on_error():
    """When orchestrator raises, db.rollback should be called."""
    from app.workers import analysis_worker

    mock_db = AsyncMock()
    mock_ctx = MagicMock()
    mock_ctx.__aenter__ = AsyncMock(return_value=mock_db)
    mock_ctx.__aexit__ = AsyncMock(return_value=False)

    with patch.object(
        analysis_worker, "async_session_factory", return_value=mock_ctx
    ), patch.object(
        analysis_worker.analysis_orchestrator, "run_analysis",
        new_callable=AsyncMock, side_effect=RuntimeError("oops")
    ):
        await analysis_worker.handle_analysis_message({"project_id": "p-err"})
        mock_db.rollback.assert_awaited_once()


# ---------------------------------------------------------------------------
# handle_modernization_message
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_handle_modernization_message_missing_fields():
    """Should log and return early when required fields are missing."""
    from app.workers.analysis_worker import handle_modernization_message
    await handle_modernization_message({"project_id": "p1"})   # missing transformation_type
    await handle_modernization_message({"transformation_type": "rehost"})  # missing project_id


@pytest.mark.asyncio
async def test_handle_modernization_message_calls_orchestrator():
    """Happy path: orchestrator.run_modernization should be awaited."""
    from app.workers import analysis_worker

    mock_db = AsyncMock()
    mock_ctx = MagicMock()
    mock_ctx.__aenter__ = AsyncMock(return_value=mock_db)
    mock_ctx.__aexit__ = AsyncMock(return_value=False)

    with patch.object(
        analysis_worker, "async_session_factory", return_value=mock_ctx
    ), patch.object(
        analysis_worker.analysis_orchestrator, "run_modernization",
        new_callable=AsyncMock, return_value={"status": "done"}
    ) as mock_run:
        await analysis_worker.handle_modernization_message(
            {"project_id": "p1", "transformation_type": "rehost", "target_cloud": "azure"}
        )
        mock_run.assert_awaited_once_with("p1", "rehost", "azure", mock_db)
        mock_db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_handle_modernization_message_rollback_on_error():
    """When orchestrator raises, db.rollback should be called."""
    from app.workers import analysis_worker

    mock_db = AsyncMock()
    mock_ctx = MagicMock()
    mock_ctx.__aenter__ = AsyncMock(return_value=mock_db)
    mock_ctx.__aexit__ = AsyncMock(return_value=False)

    with patch.object(
        analysis_worker, "async_session_factory", return_value=mock_ctx
    ), patch.object(
        analysis_worker.analysis_orchestrator, "run_modernization",
        new_callable=AsyncMock, side_effect=ValueError("bad input")
    ):
        await analysis_worker.handle_modernization_message(
            {"project_id": "p1", "transformation_type": "rehost"}
        )
        mock_db.rollback.assert_awaited_once()


# ---------------------------------------------------------------------------
# start_worker
# ---------------------------------------------------------------------------

def test_start_worker_registers_handlers_and_starts():
    """start_worker should register both handlers then call start_processing.

    Run via asyncio.run() to avoid pytest-asyncio event loop teardown issues
    on Python 3.9 when the test patches async generator fixtures.
    """
    import asyncio
    from app.workers import analysis_worker

    mock_qs = MagicMock()
    mock_qs.register_handler = MagicMock()

    async def fake_start():
        return None

    mock_qs.start_processing = fake_start

    with patch.object(analysis_worker, "queue_service", mock_qs):
        asyncio.run(analysis_worker.start_worker())

    calls = [c[0][0] for c in mock_qs.register_handler.call_args_list]
    assert "analysis" in calls
    assert "modernization" in calls
