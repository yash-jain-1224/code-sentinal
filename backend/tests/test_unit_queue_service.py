"""
Unit tests for app/services/queue_service.py
Tests the InMemoryQueue class and factory function.
"""
import asyncio
import pytest
from unittest.mock import AsyncMock, MagicMock

from app.services.queue_service import InMemoryQueue


# ---------------------------------------------------------------------------
# InMemoryQueue – basic send / receive / handler
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_send_message_put_in_queue():
    q = InMemoryQueue()
    await q.send_message({"type": "analysis", "project_id": "p1"})
    assert q._queue.qsize() == 1


@pytest.mark.asyncio
async def test_register_handler_stores_callable():
    q = InMemoryQueue()
    handler = lambda msg: None
    q.register_handler("analysis", handler)
    assert q._handlers.get("analysis") is handler


@pytest.mark.asyncio
async def test_handler_invoked_for_matching_type():
    q = InMemoryQueue()
    received = []

    async def my_handler(msg):
        received.append(msg)

    q.register_handler("analysis", my_handler)
    await q.send_message({"type": "analysis", "project_id": "p1"})

    # Run processing until the queue is drained
    processing_task = asyncio.create_task(q.start_processing())
    # Give the event loop time to process one message
    await asyncio.sleep(0.1)
    await q.stop()
    processing_task.cancel()
    try:
        await processing_task
    except asyncio.CancelledError:
        pass

    assert len(received) == 1
    assert received[0]["project_id"] == "p1"


@pytest.mark.asyncio
async def test_no_handler_does_not_crash():
    """Messages with no registered handler should be silently skipped."""
    q = InMemoryQueue()
    await q.send_message({"type": "unknown_type", "data": "x"})

    processing_task = asyncio.create_task(q.start_processing())
    await asyncio.sleep(0.1)
    await q.stop()
    processing_task.cancel()
    try:
        await processing_task
    except asyncio.CancelledError:
        pass
    # If we reached here without exception the test passes


@pytest.mark.asyncio
async def test_stop_sets_running_false():
    q = InMemoryQueue()
    assert q._running is False
    # Start the queue in the background then stop it
    task = asyncio.create_task(q.start_processing())
    await asyncio.sleep(0.05)
    await q.stop()
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass
    assert q._running is False


@pytest.mark.asyncio
async def test_handler_exception_does_not_stop_processing():
    """A handler that raises should not kill the queue processor."""
    q = InMemoryQueue()
    calls = []

    async def bad_handler(msg):
        calls.append(msg)
        raise RuntimeError("boom")

    q.register_handler("fail", bad_handler)
    await q.send_message({"type": "fail"})

    task = asyncio.create_task(q.start_processing())
    await asyncio.sleep(0.1)
    await q.stop()
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass

    # Handler should have been called despite raising
    assert len(calls) == 1


@pytest.mark.asyncio
async def test_multiple_messages_processed_in_order():
    q = InMemoryQueue()
    results = []

    async def handler(msg):
        results.append(msg["seq"])

    q.register_handler("seq", handler)
    for i in range(5):
        await q.send_message({"type": "seq", "seq": i})

    task = asyncio.create_task(q.start_processing())
    await asyncio.sleep(0.2)
    await q.stop()
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass

    assert results == list(range(5))


# ---------------------------------------------------------------------------
# create_queue_service factory
# ---------------------------------------------------------------------------

def test_create_queue_service_returns_in_memory_by_default(monkeypatch):
    """Without an Azure connection string the factory should return InMemoryQueue."""
    import app.services.queue_service as qs_module

    # Patch the *module-level* settings object that the factory function reads
    fake_settings = MagicMock()
    fake_settings.azure_servicebus_connection_string = None
    monkeypatch.setattr(qs_module, "settings", fake_settings)

    result = qs_module.create_queue_service()
    assert isinstance(result, InMemoryQueue)
