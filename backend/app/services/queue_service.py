"""
Queue service for managing analysis jobs.
Supports Azure Service Bus and in-memory queue for local development.
"""
import asyncio
import json
from typing import Optional, Callable, Any
from datetime import datetime, timezone
import structlog

from app.core.config import get_settings

logger = structlog.get_logger()
settings = get_settings()


class InMemoryQueue:
    """Simple in-memory queue for local development."""

    def __init__(self):
        self._queue: asyncio.Queue = asyncio.Queue()
        self._handlers: dict[str, Callable] = {}
        self._running = False

    async def send_message(self, message: dict):
        """Add a message to the queue."""
        await self._queue.put(message)
        logger.info("Message sent to in-memory queue", message_type=message.get("type"))

    def register_handler(self, message_type: str, handler: Callable):
        """Register a handler for a specific message type."""
        self._handlers[message_type] = handler
        logger.info("Handler registered", message_type=message_type)

    async def start_processing(self):
        """Start processing messages from the queue."""
        self._running = True
        logger.info("In-memory queue processor started")
        while self._running:
            try:
                message = await asyncio.wait_for(self._queue.get(), timeout=1.0)
                msg_type = message.get("type", "unknown")
                handler = self._handlers.get(msg_type)
                if handler:
                    try:
                        await handler(message)
                    except Exception as e:
                        logger.error("Message handler failed", type=msg_type, error=str(e))
                else:
                    logger.warning("No handler for message type", type=msg_type)
            except asyncio.TimeoutError:
                continue
            except Exception as e:
                logger.error("Queue processing error", error=str(e))
                await asyncio.sleep(1)

    async def stop(self):
        """Stop the queue processor."""
        self._running = False
        logger.info("In-memory queue processor stopped")


class AzureServiceBusQueue:
    """Azure Service Bus queue integration."""

    def __init__(self):
        self._client = None
        self._sender = None
        self._receiver = None
        self._handlers: dict[str, Callable] = {}
        self._running = False

    def _get_client(self):
        if self._client is None:
            from azure.servicebus.aio import ServiceBusClient
            self._client = ServiceBusClient.from_connection_string(
                settings.azure_servicebus_connection_string
            )
        return self._client

    async def send_message(self, message: dict):
        """Send a message to Azure Service Bus."""
        from azure.servicebus import ServiceBusMessage

        client = self._get_client()
        async with client.get_queue_sender(settings.azure_servicebus_queue_name) as sender:
            sb_message = ServiceBusMessage(json.dumps(message))
            await sender.send_messages(sb_message)
            logger.info("Message sent to Azure Service Bus", type=message.get("type"))

    def register_handler(self, message_type: str, handler: Callable):
        """Register a handler for a specific message type."""
        self._handlers[message_type] = handler

    async def start_processing(self):
        """Start processing messages from Azure Service Bus."""
        client = self._get_client()
        self._running = True

        async with client.get_queue_receiver(settings.azure_servicebus_queue_name) as receiver:
            logger.info("Azure Service Bus receiver started")
            while self._running:
                try:
                    messages = await receiver.receive_messages(
                        max_wait_time=5,
                        max_message_count=10,
                    )
                    for msg in messages:
                        try:
                            body = json.loads(str(msg))
                            msg_type = body.get("type", "unknown")
                            handler = self._handlers.get(msg_type)
                            if handler:
                                await handler(body)
                            await receiver.complete_message(msg)
                        except Exception as e:
                            logger.error("Message processing failed", error=str(e))
                            await receiver.abandon_message(msg)
                except Exception as e:
                    logger.error("Service Bus receiver error", error=str(e))
                    await asyncio.sleep(5)

    async def stop(self):
        """Stop the queue processor."""
        self._running = False
        if self._client:
            await self._client.close()


def create_queue_service():
    """Factory to create the appropriate queue service."""
    if settings.azure_servicebus_connection_string:
        logger.info("Using Azure Service Bus queue")
        return AzureServiceBusQueue()
    logger.info("Using in-memory queue (development mode)")
    return InMemoryQueue()


# Singleton
queue_service = create_queue_service()
