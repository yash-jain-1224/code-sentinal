"""
Integration tests for the Reports API.
"""
import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_list_reports(client: AsyncClient, seeded_report):
    r = await client.get(f"/api/reports?project_id={seeded_report.project_id}")
    assert r.status_code == 200
    body = r.json()
    assert "reports" in body
    ids = [rep["id"] for rep in body["reports"]]
    assert seeded_report.id in ids


@pytest.mark.asyncio
async def test_get_report(client: AsyncClient, seeded_report):
    r = await client.get(f"/api/reports/{seeded_report.id}")
    assert r.status_code == 200
    body = r.json()
    assert body["id"] == seeded_report.id
    assert body["title"] == seeded_report.title


@pytest.mark.asyncio
async def test_get_report_not_found(client: AsyncClient, seeded_project):
    r = await client.get("/api/reports/nonexistent-report-id")
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_get_report_content_html(client: AsyncClient, seeded_report):
    r = await client.get(f"/api/reports/{seeded_report.id}/content")
    assert r.status_code == 200


@pytest.mark.asyncio
async def test_list_all_reports_no_filter(client: AsyncClient, seeded_report):
    r = await client.get("/api/reports")
    assert r.status_code == 200
    body = r.json()
    assert isinstance(body["reports"], list)
