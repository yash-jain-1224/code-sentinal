"""
Storage service for Azure Blob Storage with local fallback.

Uses the native *async* Azure SDK client so uploads never block the event loop
and are not subject to the synchronous thread-pool timeout that caused the
500 errors on large files.  Progress callbacks allow the WS endpoint to stream
live byte-level progress to the browser.
"""
import os
import asyncio
from typing import Optional, Callable, Awaitable
from pathlib import Path
import structlog

from app.core.config import get_settings

logger = structlog.get_logger()
settings = get_settings()

# Local storage fallback directory
LOCAL_STORAGE_DIR = Path("./local_storage")

# ── Async Azure client configuration ─────────────────────────────────────────
# Raise connection timeout to 60 s and read/write timeout to 300 s so that
# even very large blobs (≥ 500 MB) have time to transfer without timing out.
_AZURE_TRANSPORT_TIMEOUT = 300          # seconds per individual network op
_AZURE_CONNECTION_TIMEOUT = 60          # seconds to establish TCP connection
_UPLOAD_CHUNK_SIZE   = 8 * 1024 * 1024  # 8 MB blocks  (Azure max 100 MB)
_UPLOAD_CONCURRENCY  = 8               # parallel block uploads
_DOWNLOAD_CHUNK_SIZE = 8 * 1024 * 1024  # 8 MB download blocks


# Type alias for an async progress callback: receives (bytes_done, total_bytes)
ProgressCallback = Optional[Callable[[int, int], Awaitable[None]]]


class StorageService:
    """Handles file storage operations (Azure Blob or local filesystem)."""

    def __init__(self):
        self.use_azure = bool(settings.azure_storage_connection_string)
        self._async_client = None   # AsyncBlobServiceClient (lazy init)

        if not self.use_azure:
            LOCAL_STORAGE_DIR.mkdir(parents=True, exist_ok=True)
            logger.info("Using local filesystem storage", path=str(LOCAL_STORAGE_DIR))

    # ── Async client (lazy) ──────────────────────────────────────────────────

    def _get_async_client(self):
        """Lazily create and return the async Azure BlobServiceClient."""
        if self._async_client is None and self.use_azure:
            from azure.storage.blob.aio import BlobServiceClient as AsyncBlobServiceClient
            from azure.core.pipeline.transport import AioHttpTransport

            transport = AioHttpTransport(
                connection_timeout=_AZURE_CONNECTION_TIMEOUT,
                read_timeout=_AZURE_TRANSPORT_TIMEOUT,
            )
            self._async_client = AsyncBlobServiceClient.from_connection_string(
                settings.azure_storage_connection_string,
                transport=transport,
                # Retry up to 5 times with exponential backoff (built-in)
                retry_total=5,
                retry_connect=3,
                retry_read=3,
            )
        return self._async_client

    # ── Container bootstrap ──────────────────────────────────────────────────

    async def _ensure_container_async(self, container_name: str) -> None:
        """Create the blob container if it does not already exist."""
        client = self._get_async_client()
        try:
            await client.create_container(container_name)
            logger.info("Blob container created", container=container_name)
        except Exception as e:
            err = str(e).lower()
            if "containeralreadyexists" in err or "409" in err or "already exists" in err:
                pass  # expected — container already there
            else:
                raise

    # ── Public API ───────────────────────────────────────────────────────────

    async def upload_file(
        self,
        container: str,
        blob_path: str,
        data: bytes,
        content_type: str = "application/octet-stream",
        on_progress: ProgressCallback = None,
    ) -> str:
        """Upload bytes to storage, optionally streaming progress via callback."""
        if self.use_azure:
            return await self._upload_azure(container, blob_path, data, content_type, on_progress)
        return await self._upload_local(container, blob_path, data, on_progress)

    # ── Azure upload ─────────────────────────────────────────────────────────

    async def _upload_azure(
        self,
        container: str,
        blob_path: str,
        data: bytes,
        content_type: str,
        on_progress: ProgressCallback,
    ) -> str:
        from azure.storage.blob import ContentSettings
        from azure.storage.blob.aio import BlobClient as AsyncBlobClient

        await self._ensure_container_async(container)

        client = self._get_async_client()
        blob_client: AsyncBlobClient = client.get_blob_client(container=container, blob=blob_path)

        total = len(data)

        async def _async_progress(current: int, total_bytes: Optional[int]) -> None:
            """Async progress hook — called by the SDK after each uploaded chunk."""
            if on_progress:
                await on_progress(current, total_bytes or total)

        async with blob_client:
            await blob_client.upload_blob(
                data,
                overwrite=True,
                blob_type="BlockBlob",
                content_settings=ContentSettings(content_type=content_type),
                max_concurrency=_UPLOAD_CONCURRENCY,
                length=total,
                progress_hook=_async_progress if on_progress else None,
            )

        # Final progress notification
        if on_progress:
            await on_progress(total, total)

        logger.info(
            "File uploaded to Azure Blob",
            container=container,
            path=blob_path,
            bytes=total,
        )
        return f"{container}/{blob_path}"

    # ── Local upload ─────────────────────────────────────────────────────────

    async def _upload_local(
        self,
        container: str,
        blob_path: str,
        data: bytes,
        on_progress: ProgressCallback,
    ) -> str:
        full_path = LOCAL_STORAGE_DIR / container / blob_path
        full_path.parent.mkdir(parents=True, exist_ok=True)

        total = len(data)
        chunk = _UPLOAD_CHUNK_SIZE
        written = 0

        # Write in chunks so the event loop stays responsive & progress fires
        with full_path.open("wb") as fh:
            while written < total:
                end = min(written + chunk, total)
                fh.write(data[written:end])
                written = end
                if on_progress:
                    await on_progress(written, total)
                await asyncio.sleep(0)  # yield to event loop

        logger.info("File uploaded to local storage", path=str(full_path))
        return f"{container}/{blob_path}"

    # ── Download ─────────────────────────────────────────────────────────────

    async def download_file(self, container: str, blob_path: str) -> bytes:
        if self.use_azure:
            return await self._download_azure(container, blob_path)
        return await self._download_local(container, blob_path)

    async def _download_azure(self, container: str, blob_path: str) -> bytes:
        client = self._get_async_client()
        blob_client = client.get_blob_client(container=container, blob=blob_path)
        async with blob_client:
            stream = await blob_client.download_blob(max_concurrency=8)
            return await stream.readall()

    async def _download_local(self, container: str, blob_path: str) -> bytes:
        full_path = LOCAL_STORAGE_DIR / container / blob_path
        if not full_path.exists():
            raise FileNotFoundError(f"File not found: {full_path}")
        return full_path.read_bytes()

    # ── Delete ───────────────────────────────────────────────────────────────

    async def delete_file(self, container: str, blob_path: str) -> bool:
        if self.use_azure:
            return await self._delete_azure(container, blob_path)
        return await self._delete_local(container, blob_path)

    async def _delete_azure(self, container: str, blob_path: str) -> bool:
        client = self._get_async_client()
        blob_client = client.get_blob_client(container=container, blob=blob_path)
        async with blob_client:
            await blob_client.delete_blob()
        return True

    async def _delete_local(self, container: str, blob_path: str) -> bool:
        full_path = LOCAL_STORAGE_DIR / container / blob_path
        if full_path.exists():
            full_path.unlink()
            return True
        return False

    # ── Exists ───────────────────────────────────────────────────────────────

    async def file_exists(self, container: str, blob_path: str) -> bool:
        if self.use_azure:
            client = self._get_async_client()
            blob_client = client.get_blob_client(container=container, blob=blob_path)
            async with blob_client:
                try:
                    await blob_client.get_blob_properties()
                    return True
                except Exception:
                    return False
        full_path = LOCAL_STORAGE_DIR / container / blob_path
        return full_path.exists()

    # ── SAS URL ──────────────────────────────────────────────────────────────

    async def get_file_url(self, container: str, blob_path: str) -> str:
        if self.use_azure:
            from azure.storage.blob import generate_blob_sas, BlobSasPermissions
            from datetime import datetime, timedelta, timezone

            client = self._get_async_client()
            sas_token = generate_blob_sas(
                account_name=client.account_name,
                container_name=container,
                blob_name=blob_path,
                account_key=client.credential.account_key,
                permission=BlobSasPermissions(read=True),
                expiry=datetime.now(timezone.utc) + timedelta(hours=1),
            )
            return f"{client.url}{container}/{blob_path}?{sas_token}"
        return f"/storage/{container}/{blob_path}"


# Singleton
storage_service = StorageService()
