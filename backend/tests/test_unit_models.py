"""
Unit tests — models, schemas, config, security utilities.
"""
import pytest
from datetime import datetime, timezone

from app.models.models import (
    Project, Report, AnalysisJob, ModernizationPlan,
    ProjectStatus, ReportFormat, TransformationType, CloudProvider,
    generate_uuid, utc_now,
)
from app.schemas.schemas import (
    ModernizationRequest, ProjectCreate, ProjectResponse,
)
from app.core.config import get_settings


# ── generate_uuid ─────────────────────────────────────────────────────────────

def test_generate_uuid_is_string():
    uid = generate_uuid()
    assert isinstance(uid, str)
    assert len(uid) == 36  # UUID4 with dashes


def test_generate_uuid_unique():
    ids = {generate_uuid() for _ in range(100)}
    assert len(ids) == 100


# ── utc_now ───────────────────────────────────────────────────────────────────

def test_utc_now_returns_naive_datetime():
    dt = utc_now()
    assert isinstance(dt, datetime)
    assert dt.tzinfo is None  # naive — required by asyncpg


# ── ProjectStatus enum ────────────────────────────────────────────────────────

def test_project_status_values():
    assert ProjectStatus.CREATED.value == "created"
    assert ProjectStatus.COMPLETED.value == "completed"
    assert ProjectStatus.FAILED.value == "failed"


def test_transformation_type_values():
    assert TransformationType.LIFT_AND_SHIFT.value == "lift_and_shift"
    assert TransformationType.REFACTOR_MICROSERVICES.value == "refactor_microservices"
    assert TransformationType.CLOUD_NATIVE.value == "cloud_native"


def test_cloud_provider_values():
    assert CloudProvider.AZURE.value == "azure"
    assert CloudProvider.AWS.value == "aws"
    assert CloudProvider.GCP.value == "gcp"


# ── Pydantic schemas ──────────────────────────────────────────────────────────

def test_project_create_schema():
    p = ProjectCreate(name="My Project", description="desc")
    assert p.name == "My Project"
    assert p.description == "desc"


def test_project_create_requires_name():
    with pytest.raises(Exception):
        ProjectCreate()  # name is required


def test_modernization_request_schema():
    r = ModernizationRequest(
        project_id="abc",
        transformation_type=TransformationType.REPLATFORM,
        target_cloud=CloudProvider.AWS,
    )
    assert r.project_id == "abc"
    assert r.transformation_type == TransformationType.REPLATFORM
    assert r.target_cloud == CloudProvider.AWS


def test_modernization_request_invalid_type():
    with pytest.raises(Exception):
        ModernizationRequest(
            project_id="abc",
            transformation_type="not_a_real_type",
            target_cloud=CloudProvider.AZURE,
        )


# ── Settings / config ─────────────────────────────────────────────────────────

def test_settings_default_env():
    s = get_settings()
    assert s.app_env in ("development", "production", "test")


def test_settings_is_development(monkeypatch):
    monkeypatch.setenv("APP_ENV", "development")
    from importlib import reload
    import app.core.config as cfg_mod
    reload(cfg_mod)
    s = cfg_mod.Settings()
    assert s.is_development is True


def test_settings_cors_origins_parsed():
    from app.core.config import Settings
    s = Settings(APP_CORS_ORIGINS="http://a.com,http://b.com")  # type: ignore[call-arg]
    assert "http://a.com" in s.cors_origins
    assert "http://b.com" in s.cors_origins


# ── Model defaults ────────────────────────────────────────────────────────────

# ── Model column defaults (SQLAlchemy defaults fire on DB INSERT, not on
#    Python construction, so we inspect the column definition directly) ───────

def test_project_model_status_column_default():
    col = Project.__table__.columns["status"]
    assert col.default.arg == ProjectStatus.CREATED.value


def test_report_model_format_column_default():
    col = Report.__table__.columns["format"]
    assert col.default.arg == ReportFormat.HTML.value


def test_modernization_plan_status_column_default():
    col = ModernizationPlan.__table__.columns["status"]
    assert col.default.arg == "pending"


def test_analysis_job_status_column_default():
    col = AnalysisJob.__table__.columns["status"]
    assert col.default.arg == "pending"


def test_analysis_job_progress_column_default():
    col = AnalysisJob.__table__.columns["progress"]
    assert col.default.arg == 0.0
