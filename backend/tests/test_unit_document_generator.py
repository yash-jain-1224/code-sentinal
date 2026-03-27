"""
Unit tests for the document_generator service (DOCX + PDF generation).
Verifies both formats can be produced without errors from representative plan data.
"""
import pytest
from app.services.document_generator import mod_docx_generator, mod_pdf_generator


# ── Shared test data ──────────────────────────────────────────────────────────

def _plan_data(**overrides) -> dict:
    base = {
        "project_name": "My Test Project",
        "transformation_type": "Refactor To Microservices",
        "target_cloud": "Azure",
        "migration_steps": [
            {
                "step": 1,
                "phase": "Preparation",
                "title": "Set up CI/CD pipeline",
                "description": "Configure GitHub Actions workflows.",
                "effort": "2 days",
                "duration": "1 week",
                "owner": "DevOps Engineer",
                "dependencies": [],
                "files_involved": ["Dockerfile", ".github/workflows/ci.yml"],
                "sub_tasks": [
                    {
                        "task": "Write CI workflow",
                        "command_or_code": "name: CI\non: push\njobs:\n  test:\n    runs-on: ubuntu-latest",
                        "notes": "Needs secrets configured",
                    }
                ],
                "acceptance_criteria": ["Pipeline passes on main branch"],
                "risks": ["Runner quota limits"],
            },
            {
                "step": 2,
                "phase": "Hardening",
                "title": "Add security headers",
                "description": "Install helmet middleware.",
                "effort": "3 hours",
                "duration": "1 day",
                "owner": "Backend Developer",
                "dependencies": [1],           # ← integer deps — previous crash case
                "files_involved": ["server.js"],
                "sub_tasks": [],
                "acceptance_criteria": ["curl -I shows security headers"],
                "risks": [],
            },
        ],
        "target_architecture": {
            "description": "Microservices on Azure Container Apps.",
            "components": [
                {"name": "API Gateway", "description": "Azure API Management"},
                {"name": "Auth Service", "description": "Azure AD B2C"},
            ],
            "patterns": ["CQRS", "Event Sourcing"],
        },
        "service_mapping": [
            {
                "current": "Monolith DB",
                "target": "PostgreSQL",
                "cloud_service": "Azure Database for PostgreSQL",
                "rationale": "Managed, scalable",
            }
        ],
        "cost_considerations": {
            "estimated_monthly_cost": "$350",
            "cost_drivers": ["Container Apps compute", "PostgreSQL"],
            "optimization_tips": ["Use reserved instances"],
        },
        "risks_and_mitigation": [
            {
                "risk": "Data migration complexity",
                "likelihood": "medium",
                "impact": "high",
                "mitigation": "Use schema migration scripts",
                "owner": "DBA",
            }
        ],
        "timeline_estimate": {
            "total_duration": "8 weeks",
            "phases": [
                {"phase": "Sprint 1", "duration": "2 weeks", "milestones": ["CI/CD live"]},
            ],
        },
    }
    base.update(overrides)
    return base


# ── DOCX tests ────────────────────────────────────────────────────────────────

def test_docx_generates_bytes():
    data = _plan_data()
    result = mod_docx_generator.generate(data)
    assert isinstance(result, bytes)
    assert len(result) > 1000  # a real DOCX is never tiny


def test_docx_magic_bytes():
    """DOCX files are ZIP archives — first 4 bytes are PK\x03\x04."""
    data = _plan_data()
    result = mod_docx_generator.generate(data)
    assert result[:4] == b"PK\x03\x04"


def test_docx_integer_dependencies_no_crash():
    """Regression: dependencies list of ints used to raise TypeError."""
    data = _plan_data()
    data["migration_steps"][1]["dependencies"] = [1, 2, 3]
    result = mod_docx_generator.generate(data)
    assert len(result) > 1000


def test_docx_empty_steps():
    data = _plan_data(migration_steps=[])
    result = mod_docx_generator.generate(data)
    assert isinstance(result, bytes)
    assert len(result) > 100


def test_docx_empty_risks():
    data = _plan_data(risks_and_mitigation=[])
    result = mod_docx_generator.generate(data)
    assert isinstance(result, bytes)


def test_docx_none_service_mapping():
    data = _plan_data(service_mapping=None)
    result = mod_docx_generator.generate(data)
    assert isinstance(result, bytes)


def test_docx_no_cost_data():
    data = _plan_data(cost_considerations={})
    result = mod_docx_generator.generate(data)
    assert isinstance(result, bytes)


def test_docx_all_transformation_types():
    for ttype in ["Lift And Shift", "Replatform", "Refactor To Microservices", "Cloud Native"]:
        data = _plan_data(transformation_type=ttype)
        result = mod_docx_generator.generate(data)
        assert len(result) > 100, f"Empty DOCX for {ttype}"


def test_docx_sub_tasks_rendered():
    """Ensure sub-tasks with code don't crash the renderer."""
    data = _plan_data()
    data["migration_steps"][0]["sub_tasks"] = [
        {"task": "Run migration", "command_or_code": "alembic upgrade head", "notes": ""},
        {"task": "No command sub-task", "notes": "Just a note"},
    ]
    result = mod_docx_generator.generate(data)
    assert len(result) > 1000


def test_docx_step_without_optional_fields():
    """Steps with only required fields should not crash."""
    data = _plan_data(migration_steps=[
        {"step": 1, "title": "Minimal step", "description": "Does something."},
    ])
    result = mod_docx_generator.generate(data)
    assert isinstance(result, bytes)


# ── PDF tests ─────────────────────────────────────────────────────────────────

def test_pdf_generates_bytes():
    data = _plan_data()
    result = mod_pdf_generator.generate(data)
    assert isinstance(result, bytes)
    assert len(result) > 500


def test_pdf_magic_bytes():
    """PDF files start with %PDF."""
    data = _plan_data()
    result = mod_pdf_generator.generate(data)
    assert result[:4] == b"%PDF"


def test_pdf_empty_steps():
    data = _plan_data(migration_steps=[])
    result = mod_pdf_generator.generate(data)
    assert isinstance(result, bytes)


def test_pdf_all_transformation_types():
    for ttype in ["Lift And Shift", "Replatform", "Refactor To Microservices", "Cloud Native"]:
        data = _plan_data(transformation_type=ttype)
        result = mod_pdf_generator.generate(data)
        assert len(result) > 100, f"Empty PDF for {ttype}"


def test_pdf_none_fields_no_crash():
    data = _plan_data(service_mapping=None, risks_and_mitigation=None)
    result = mod_pdf_generator.generate(data)
    assert isinstance(result, bytes)
