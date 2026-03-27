"""
Integration tests for the Auth API endpoints.
"""
import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_health_check(client: AsyncClient):
    r = await client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body.get("status") == "healthy"


@pytest.mark.asyncio
async def test_get_dev_token(client: AsyncClient):
    r = await client.post("/api/auth/dev-token", json={
        "email": "dev@example.com",
        "name": "Dev User",
        "role": "developer",
    })
    assert r.status_code == 200
    body = r.json()
    assert "access_token" in body
    assert body["token_type"] == "bearer"


@pytest.mark.asyncio
async def test_get_dev_token_admin_role(client: AsyncClient):
    r = await client.post("/api/auth/dev-token", json={
        "email": "admin@example.com",
        "name": "Admin User",
        "role": "admin",
    })
    assert r.status_code == 200


@pytest.mark.asyncio
async def test_get_current_user(client: AsyncClient):
    r = await client.get("/api/auth/me")
    assert r.status_code == 200
    body = r.json()
    assert "email" in body


@pytest.mark.asyncio
async def test_dev_token_missing_email(client: AsyncClient):
    r = await client.post("/api/auth/dev-token", json={
        "name": "No Email",
        "role": "developer",
    })
    assert r.status_code == 422  # validation error
