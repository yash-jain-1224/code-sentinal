"""
Shared pytest fixtures for the Code Analysis Platform test suite.

Uses an in-memory SQLite database so no external services are required.
All HTTP tests go through the FastAPI TestClient (ASGI transport via httpx).
"""
import asyncio
import io
import zipfile
import os
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from unittest.mock import AsyncMock, MagicMock, patch

# ── Point to an in-memory SQLite DB before importing the app ─────────────────
os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///:memory:")
os.environ.setdefault("LLM_API_KEY", "test-key")
os.environ.setdefault("LLM_API_BASE_URL", "http://localhost:11434/v1")
os.environ.setdefault("AZURE_STORAGE_CONNECTION_STRING", "")

from app.main import app
from app.core.database import Base, get_db
from app.core.security import get_current_user, CurrentUser
from app.models.models import (
    User, Project, Report, AnalysisJob, ModernizationPlan,
    ProjectStatus, ReportFormat,
)

# ── In-memory engine (shared across the session) ─────────────────────────────
TEST_DB_URL = "sqlite+aiosqlite:///:memory:"

@pytest.fixture(scope="session")
def event_loop():
    """Use a single event loop for the whole test session."""
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()


@pytest_asyncio.fixture(scope="session")
async def engine():
    eng = create_async_engine(TEST_DB_URL, connect_args={"check_same_thread": False})
    async with eng.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield eng
    await eng.dispose()


@pytest_asyncio.fixture()
async def db_session(engine):
    """Fresh transaction per test — rolled back on teardown."""
    factory = async_sessionmaker(engine, expire_on_commit=False)
    async with factory() as session:
        yield session
        await session.rollback()


# ── Test user & project helpers ───────────────────────────────────────────────
DEV_USER = CurrentUser(
    user_id="test-user-001",
    email="test@example.com",
    name="Test User",
    role="admin",
)


@pytest_asyncio.fixture()
async def seeded_project(db_session: AsyncSession):
    """A persisted project owned by DEV_USER."""
    project = Project(
        id="proj-0001",
        name="Test Project",
        description="Integration test project",
        owner_id=DEV_USER.user_id,
        status=ProjectStatus.COMPLETED.value,
        total_files=10,
        languages_detected=["Python"],
        frameworks_detected=["FastAPI"],
        code_quality_score=85.0,
        security_score=78.0,
        cloud_readiness_score=72.0,
    )
    db_session.add(project)
    await db_session.commit()
    yield project
    await db_session.delete(project)
    await db_session.commit()


@pytest_asyncio.fixture()
async def seeded_report(db_session: AsyncSession, seeded_project: Project):
    report = Report(
        id="report-0001",
        project_id=seeded_project.id,
        report_type="analysis",
        format=ReportFormat.HTML.value,
        title="Test Report",
        summary="Summary text",
        content="<h1>Report</h1>",
        executive_summary={"summary": "ok", "key_findings": [], "overall_health": "good"},
        tech_stack={"languages": {"Python": {}}, "frameworks": ["FastAPI"]},
        security_findings={"score": 78, "vulnerabilities": []},
        code_quality={"score": 85, "issues": []},
        cloud_readiness={"cloud_readiness": {"score": 72}},
        deployment_strategy={"recommended_strategy": "containerisation"},
        recommendations={"recommendations": []},
        languages={"Python": {"file_count": 10, "line_count": 1000, "percentage": 100}},
        file_stats={"total_files": 10, "total_lines": 1000},
        frameworks=["FastAPI"],
        structural={"architecture_pattern": "layered"},
    )
    db_session.add(report)
    await db_session.commit()
    yield report
    await db_session.delete(report)
    await db_session.commit()


@pytest_asyncio.fixture()
async def seeded_plan(db_session: AsyncSession, seeded_project: Project):
    plan = ModernizationPlan(
        id="plan-0001",
        project_id=seeded_project.id,
        transformation_type="refactor_microservices",
        target_cloud="azure",
        status="completed",
        executive_overview={
            "summary": "Refactor to microservices on Azure.",
            "strategy": "refactor_microservices",
            "target_cloud": "azure",
            "total_effort": "6-8 weeks",
            "key_challenges": [],
            "recommended_team": "2 devs + 1 DevOps",
        },
        migration_steps=[
            {
                "step": 1, "phase": "Prep", "title": "Setup CI/CD",
                "description": "Configure GitHub Actions",
                "effort": "2 days", "duration": "1 week",
                "owner": "DevOps", "dependencies": [],
                "files_involved": ["Dockerfile"],
                "sub_tasks": [{"task": "Write workflow", "command_or_code": "...", "notes": ""}],
                "acceptance_criteria": ["Pipeline green"],
                "risks": [],
            }
        ],
        file_level_changes=[],
        target_architecture={"description": "Microservices", "components": [], "patterns": []},
        service_mapping=[],
        cost_considerations={"estimated_monthly_cost": "$200", "cost_drivers": [], "optimization_tips": []},
        risks_and_mitigation=[],
        timeline_estimate={"total_duration": "6-8 weeks", "phases": []},
        testing_strategy={"strategy": "TDD", "test_types": []},
        team_and_skills={"team_size": 3, "roles": []},
    )
    db_session.add(plan)
    await db_session.commit()
    yield plan
    await db_session.delete(plan)
    await db_session.commit()


# ── HTTP client with auth bypass ──────────────────────────────────────────────
@pytest_asyncio.fixture()
async def client(db_session: AsyncSession):
    """AsyncClient wired to the app with auth & DB overridden."""
    app.dependency_overrides[get_current_user] = lambda: DEV_USER
    app.dependency_overrides[get_db] = lambda: db_session

    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
    ) as ac:
        yield ac

    app.dependency_overrides.clear()


# ── Sample ZIP fixture ────────────────────────────────────────────────────────
@pytest.fixture()
def sample_zip() -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("app.py", "from flask import Flask\napp = Flask(__name__)\n")
        zf.writestr("requirements.txt", "flask\nrequests\n")
        zf.writestr("README.md", "# Test project\n")
    return buf.getvalue()
