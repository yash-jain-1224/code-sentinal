"""
Integration tests for the Modernization API.
"""
import pytest
from unittest.mock import patch, AsyncMock
from httpx import AsyncClient
from app.models.models import ProjectStatus


@pytest.mark.asyncio
async def test_list_plans_empty(client: AsyncClient, seeded_project):
    r = await client.get(f"/api/modernize/{seeded_project.id}")
    assert r.status_code == 200
    body = r.json()
    assert "plans" in body


@pytest.mark.asyncio
async def test_list_plans_with_seed(client: AsyncClient, seeded_project, seeded_plan):
    r = await client.get(f"/api/modernize/{seeded_project.id}")
    assert r.status_code == 200
    body = r.json()
    ids = [p["id"] for p in body["plans"]]
    assert seeded_plan.id in ids


@pytest.mark.asyncio
async def test_get_plan(client: AsyncClient, seeded_project, seeded_plan):
    r = await client.get(f"/api/modernize/{seeded_project.id}/{seeded_plan.id}")
    assert r.status_code == 200
    body = r.json()
    assert body["id"] == seeded_plan.id
    assert body["transformation_type"] == "refactor_microservices"
    assert body["target_cloud"] == "azure"


@pytest.mark.asyncio
async def test_get_plan_not_found(client: AsyncClient, seeded_project):
    r = await client.get(f"/api/modernize/{seeded_project.id}/nonexistent-plan")
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_trigger_modernization_queues(client: AsyncClient, seeded_project):
    """Triggering modernization on a COMPLETED project should queue successfully."""
    with patch(
        "app.api.modernization._run_modernization_background",
        new_callable=AsyncMock,
    ):
        r = await client.post("/api/modernize", json={
            "project_id": seeded_project.id,
            "transformation_type": "lift_and_shift",
            "target_cloud": "azure",
        })
    assert r.status_code == 200
    body = r.json()
    assert body.get("success") is True


@pytest.mark.asyncio
async def test_trigger_modernization_project_not_found(client: AsyncClient):
    r = await client.post("/api/modernize", json={
        "project_id": "does-not-exist",
        "transformation_type": "replatform",
        "target_cloud": "aws",
    })
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_trigger_modernization_requires_completed_project(
    client: AsyncClient, db_session, seeded_project
):
    """A project still in PROCESSING state should reject the modernization request."""
    from sqlalchemy import update
    from app.models.models import Project
    await db_session.execute(
        update(Project)
        .where(Project.id == seeded_project.id)
        .values(status=ProjectStatus.PROCESSING.value)
    )
    await db_session.commit()

    r = await client.post("/api/modernize", json={
        "project_id": seeded_project.id,
        "transformation_type": "cloud_native",
        "target_cloud": "gcp",
    })
    assert r.status_code == 400

    # restore
    await db_session.execute(
        update(Project)
        .where(Project.id == seeded_project.id)
        .values(status=ProjectStatus.COMPLETED.value)
    )
    await db_session.commit()


@pytest.mark.asyncio
async def test_download_plan_docx(client: AsyncClient, seeded_project, seeded_plan):
    r = await client.get(
        f"/api/modernize/{seeded_project.id}/{seeded_plan.id}/download?format=docx"
    )
    assert r.status_code == 200
    assert r.headers["content-type"].startswith(
        "application/vnd.openxmlformats-officedocument"
    )
    assert len(r.content) > 1000
    assert r.content[:4] == b"PK\x03\x04"  # DOCX magic bytes


@pytest.mark.asyncio
async def test_download_plan_pdf(client: AsyncClient, seeded_project, seeded_plan):
    r = await client.get(
        f"/api/modernize/{seeded_project.id}/{seeded_plan.id}/download?format=pdf"
    )
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/pdf"
    assert r.content[:4] == b"%PDF"


@pytest.mark.asyncio
async def test_download_plan_invalid_format(client: AsyncClient, seeded_project, seeded_plan):
    r = await client.get(
        f"/api/modernize/{seeded_project.id}/{seeded_plan.id}/download?format=xlsx"
    )
    assert r.status_code == 422


@pytest.mark.asyncio
async def test_download_plan_not_completed(client: AsyncClient, db_session, seeded_project, seeded_plan):
    from sqlalchemy import update
    from app.models.models import ModernizationPlan
    await db_session.execute(
        update(ModernizationPlan)
        .where(ModernizationPlan.id == seeded_plan.id)
        .values(status="in_progress")
    )
    await db_session.commit()

    r = await client.get(
        f"/api/modernize/{seeded_project.id}/{seeded_plan.id}/download?format=docx"
    )
    assert r.status_code == 400

    # restore
    await db_session.execute(
        update(ModernizationPlan)
        .where(ModernizationPlan.id == seeded_plan.id)
        .values(status="completed")
    )
    await db_session.commit()
