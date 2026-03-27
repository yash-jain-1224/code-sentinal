"""
Integration tests for the Upload API.
"""
import io
import zipfile
import pytest
from httpx import AsyncClient
from unittest.mock import patch, AsyncMock


def _zip_bytes(**files: str) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        for name, content in files.items():
            zf.writestr(name, content)
    return buf.getvalue()


@pytest.mark.asyncio
async def test_upload_zip_queues_analysis(client: AsyncClient, seeded_project):
    """A valid ZIP upload to an existing project should succeed."""
    content = _zip_bytes(**{"app.py": "print('hello')\n"})
    with patch(
        "app.services.storage.storage_service.upload_file",
        new_callable=AsyncMock,
        return_value="https://fake.blob/uploads/test.zip",
    ):
        r = await client.post(
            "/api/upload",
            data={"project_id": seeded_project.id},
            files={"file": ("project.zip", content, "application/zip")},
        )
    assert r.status_code in (200, 202)
    body = r.json()
    assert body.get("success") is True or "project_id" in body


@pytest.mark.asyncio
async def test_upload_non_zip_rejected(client: AsyncClient, seeded_project):
    """Non-ZIP files should be rejected with 400."""
    content = b"I am a text file, not a zip"
    r = await client.post(
        "/api/upload",
        data={"project_id": seeded_project.id},
        files={"file": ("file.txt", content, "text/plain")},
    )
    assert r.status_code == 400


@pytest.mark.asyncio
async def test_upload_project_not_found(client: AsyncClient):
    content = _zip_bytes(**{"app.py": "pass\n"})
    r = await client.post(
        "/api/upload",
        data={"project_id": "nonexistent-project-id"},
        files={"file": ("project.zip", content, "application/zip")},
    )
    assert r.status_code == 404
