"""
Integration tests for the Projects API.
"""
import pytest
from httpx import AsyncClient
from tests.conftest import DEV_USER


@pytest.mark.asyncio
async def test_list_projects_empty(client: AsyncClient):
    r = await client.get("/api/projects")
    assert r.status_code == 200
    body = r.json()
    assert "projects" in body
    assert "total" in body


@pytest.mark.asyncio
async def test_create_project(client: AsyncClient, db_session):
    r = await client.post("/api/projects", json={
        "name": "New Project",
        "description": "A test project",
    })
    assert r.status_code == 201
    body = r.json()
    assert body["name"] == "New Project"
    assert "id" in body
    assert body["status"] == "created"


@pytest.mark.asyncio
async def test_create_project_name_required(client: AsyncClient):
    r = await client.post("/api/projects", json={"description": "no name"})
    assert r.status_code == 422


@pytest.mark.asyncio
async def test_get_project(client: AsyncClient, seeded_project):
    r = await client.get(f"/api/projects/{seeded_project.id}")
    assert r.status_code == 200
    body = r.json()
    assert body["id"] == seeded_project.id
    assert body["name"] == seeded_project.name


@pytest.mark.asyncio
async def test_get_project_not_found(client: AsyncClient):
    r = await client.get("/api/projects/nonexistent-id")
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_list_projects_with_seed(client: AsyncClient, seeded_project):
    r = await client.get("/api/projects")
    assert r.status_code == 200
    body = r.json()
    ids = [p["id"] for p in body["projects"]]
    assert seeded_project.id in ids


@pytest.mark.asyncio
async def test_delete_project(client: AsyncClient, db_session):
    # Create one
    r = await client.post("/api/projects", json={"name": "To Delete"})
    assert r.status_code == 201
    pid = r.json()["id"]

    # Delete it
    r2 = await client.delete(f"/api/projects/{pid}")
    assert r2.status_code == 200

    # Confirm gone
    r3 = await client.get(f"/api/projects/{pid}")
    assert r3.status_code == 404


@pytest.mark.asyncio
async def test_delete_project_not_found(client: AsyncClient):
    r = await client.delete("/api/projects/does-not-exist")
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_list_projects_pagination(client: AsyncClient, db_session):
    r = await client.get("/api/projects?page=1&size=5")
    assert r.status_code == 200
    body = r.json()
    assert len(body["projects"]) <= 5


@pytest.mark.asyncio
async def test_list_projects_search(client: AsyncClient, seeded_project):
    r = await client.get(f"/api/projects?search={seeded_project.name[:5]}")
    assert r.status_code == 200
    body = r.json()
    assert any(p["id"] == seeded_project.id for p in body["projects"])
