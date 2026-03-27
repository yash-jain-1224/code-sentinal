"""
Database models for the Code Analysis Platform.
"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Column, String, Integer, Float, Text, DateTime, Boolean, ForeignKey, Enum as SAEnum, JSON
)
from sqlalchemy.orm import relationship
import enum

from app.core.database import Base


def generate_uuid() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    # Return naive UTC datetime — compatible with both SQLite and PostgreSQL
    # TIMESTAMP WITHOUT TIME ZONE columns (asyncpg requires naive datetimes)
    return datetime.utcnow()


class ProjectStatus(str, enum.Enum):
    CREATED = "created"
    UPLOADING = "uploading"
    UPLOADED = "uploaded"
    QUEUED = "queued"
    PROCESSING = "processing"
    ANALYZING = "analyzing"
    COMPLETED = "completed"
    FAILED = "failed"


class ReportFormat(str, enum.Enum):
    HTML = "html"
    MARKDOWN = "markdown"
    PDF = "pdf"
    DOCX = "docx"


class UserRole(str, enum.Enum):
    ADMIN = "admin"
    DEVELOPER = "developer"
    VIEWER = "viewer"


class TransformationType(str, enum.Enum):
    LIFT_AND_SHIFT = "lift_and_shift"
    REPLATFORM = "replatform"
    REFACTOR_MICROSERVICES = "refactor_microservices"
    CLOUD_NATIVE = "cloud_native"


class CloudProvider(str, enum.Enum):
    AZURE = "azure"
    AWS = "aws"
    GCP = "gcp"
    MICROSOFT_ECOSYSTEM = "microsoft_ecosystem"


class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True, default=generate_uuid)
    external_id = Column(String, unique=True, index=True, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    name = Column(String, nullable=False)
    role = Column(String, default=UserRole.DEVELOPER.value)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=utc_now)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now)

    # Relationships
    projects = relationship("Project", back_populates="owner", cascade="all, delete-orphan")


class Project(Base):
    __tablename__ = "projects"

    id = Column(String, primary_key=True, default=generate_uuid)
    name = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    owner_id = Column(String, ForeignKey("users.id"), nullable=False)
    status = Column(String, default=ProjectStatus.CREATED.value)

    # File metadata
    file_name = Column(String, nullable=True)
    file_size = Column(Integer, nullable=True)
    blob_path = Column(String, nullable=True)

    # Analysis metadata
    total_files = Column(Integer, nullable=True)
    languages_detected = Column(JSON, nullable=True)
    frameworks_detected = Column(JSON, nullable=True)
    dependencies = Column(JSON, nullable=True)

    # Scores
    code_quality_score = Column(Float, nullable=True)
    security_score = Column(Float, nullable=True)
    cloud_readiness_score = Column(Float, nullable=True)
    performance_score = Column(Float, nullable=True)

    # Error tracking
    error_message = Column(Text, nullable=True)

    # Timestamps
    created_at = Column(DateTime, default=utc_now)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now)
    analysis_started_at = Column(DateTime, nullable=True)
    analysis_completed_at = Column(DateTime, nullable=True)

    # Relationships
    owner = relationship("User", back_populates="projects")
    reports = relationship("Report", back_populates="project", cascade="all, delete-orphan")
    modernization_plans = relationship("ModernizationPlan", back_populates="project", cascade="all, delete-orphan")


class Report(Base):
    __tablename__ = "reports"

    id = Column(String, primary_key=True, default=generate_uuid)
    project_id = Column(String, ForeignKey("projects.id"), nullable=False)
    report_type = Column(String, nullable=False)  # "analysis" or "modernization"
    format = Column(String, default=ReportFormat.HTML.value)

    # Content
    title = Column(String, nullable=False)
    summary = Column(Text, nullable=True)
    content = Column(Text, nullable=True)  # Full report content (HTML/MD)
    blob_path = Column(String, nullable=True)

    # Analysis results (JSON)
    executive_summary = Column(JSON, nullable=True)
    folder_structure = Column(JSON, nullable=True)
    tech_stack = Column(JSON, nullable=True)
    security_findings = Column(JSON, nullable=True)
    code_quality = Column(JSON, nullable=True)
    cloud_readiness = Column(JSON, nullable=True)
    deployment_strategy = Column(JSON, nullable=True)
    recommendations = Column(JSON, nullable=True)
    performance_analysis = Column(JSON, nullable=True)
    # Raw code-parser outputs (preserved for document generation)
    languages = Column(JSON, nullable=True)
    file_stats = Column(JSON, nullable=True)
    frameworks = Column(JSON, nullable=True)
    structural = Column(JSON, nullable=True)

    # Metadata
    version = Column(Integer, default=1)
    created_at = Column(DateTime, default=utc_now)

    # Relationships
    project = relationship("Project", back_populates="reports")


class ModernizationPlan(Base):
    __tablename__ = "modernization_plans"

    id = Column(String, primary_key=True, default=generate_uuid)
    project_id = Column(String, ForeignKey("projects.id"), nullable=False)

    transformation_type = Column(String, nullable=False)
    target_cloud = Column(String, default=CloudProvider.AZURE.value)

    # Plan content
    executive_overview = Column(JSON, nullable=True)
    migration_steps = Column(JSON, nullable=True)
    file_level_changes = Column(JSON, nullable=True)
    target_architecture = Column(JSON, nullable=True)
    service_mapping = Column(JSON, nullable=True)
    infrastructure_as_code = Column(JSON, nullable=True)
    ci_cd_pipeline = Column(JSON, nullable=True)
    cost_considerations = Column(JSON, nullable=True)
    risks_and_mitigation = Column(JSON, nullable=True)
    timeline_estimate = Column(JSON, nullable=True)
    testing_strategy = Column(JSON, nullable=True)
    team_and_skills = Column(JSON, nullable=True)

    # Report
    report_content = Column(Text, nullable=True)
    report_blob_path = Column(String, nullable=True)

    # Metadata
    status = Column(String, default="pending")
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utc_now)
    completed_at = Column(DateTime, nullable=True)

    # Relationships
    project = relationship("Project", back_populates="modernization_plans")


class AnalysisJob(Base):
    __tablename__ = "analysis_jobs"

    id = Column(String, primary_key=True, default=generate_uuid)
    project_id = Column(String, ForeignKey("projects.id"), nullable=False)
    job_type = Column(String, nullable=False)  # "analysis" or "modernization"

    status = Column(String, default="pending")
    progress = Column(Float, default=0.0)
    current_step = Column(String, nullable=True)

    # Metadata
    started_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)
    error_message = Column(Text, nullable=True)
    result_data = Column(JSON, nullable=True)

    created_at = Column(DateTime, default=utc_now)
