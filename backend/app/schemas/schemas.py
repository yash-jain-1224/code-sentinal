"""
Pydantic schemas for API request/response models.
"""
from pydantic import BaseModel, Field
from typing import Optional, Any
from datetime import datetime
from enum import Enum


# ========== Enums ==========

class ProjectStatusEnum(str, Enum):
    CREATED = "created"
    UPLOADING = "uploading"
    UPLOADED = "uploaded"
    QUEUED = "queued"
    PROCESSING = "processing"
    ANALYZING = "analyzing"
    COMPLETED = "completed"
    FAILED = "failed"


class ReportFormatEnum(str, Enum):
    HTML = "html"
    MARKDOWN = "markdown"
    PDF = "pdf"
    DOCX = "docx"


class TransformationTypeEnum(str, Enum):
    LIFT_AND_SHIFT = "lift_and_shift"
    REPLATFORM = "replatform"
    REFACTOR_MICROSERVICES = "refactor_microservices"
    CLOUD_NATIVE = "cloud_native"


class CloudProviderEnum(str, Enum):
    AZURE = "azure"
    AWS = "aws"
    GCP = "gcp"
    MICROSOFT_ECOSYSTEM = "microsoft_ecosystem"


# ========== User Schemas ==========

class UserBase(BaseModel):
    email: str
    name: str
    role: str = "developer"


class UserResponse(UserBase):
    id: str
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class UserProfileResponse(BaseModel):
    id: str
    email: str
    name: str
    role: str
    project_count: int = 0
    report_count: int = 0


# ========== Project Schemas ==========

class ProjectCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=2000)


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=2000)


class ProjectResponse(BaseModel):
    id: str
    name: str
    description: Optional[str]
    status: str
    file_name: Optional[str]
    file_size: Optional[int]
    total_files: Optional[int]
    languages_detected: Optional[list[str]]
    frameworks_detected: Optional[list[str]]
    code_quality_score: Optional[float]
    security_score: Optional[float]
    cloud_readiness_score: Optional[float]
    performance_score: Optional[float]
    error_message: Optional[str]
    created_at: datetime
    updated_at: datetime
    analysis_started_at: Optional[datetime]
    analysis_completed_at: Optional[datetime]

    class Config:
        from_attributes = True


class ProjectListResponse(BaseModel):
    projects: list[ProjectResponse]
    total: int
    page: int
    page_size: int


# ========== Upload Schemas ==========

class UploadResponse(BaseModel):
    project_id: str
    file_name: str
    file_size: int
    status: str
    message: str


# ========== Report Schemas ==========

class ReportResponse(BaseModel):
    id: str
    project_id: str
    report_type: str
    format: str
    title: str
    summary: Optional[str] = None
    executive_summary: Optional[Any] = None
    tech_stack: Optional[Any] = None
    security_findings: Optional[Any] = None
    code_quality: Optional[Any] = None
    cloud_readiness: Optional[Any] = None
    deployment_strategy: Optional[Any] = None
    recommendations: Optional[Any] = None
    performance_analysis: Optional[Any] = None
    folder_structure: Optional[Any] = None
    version: int = 1
    created_at: datetime

    class Config:
        from_attributes = True


class ReportListResponse(BaseModel):
    reports: list[ReportResponse]
    total: int


class ReportContentResponse(BaseModel):
    id: str
    title: str
    format: str
    content: str
    created_at: datetime


# ========== Analysis Schemas ==========

class AnalysisRequest(BaseModel):
    project_id: str


class AnalysisStatusResponse(BaseModel):
    job_id: str
    project_id: str
    status: str
    progress: float
    current_step: Optional[str]
    started_at: Optional[datetime]
    completed_at: Optional[datetime]
    error_message: Optional[str]


# ========== Modernization Schemas ==========

class ModernizationRequest(BaseModel):
    project_id: str
    transformation_type: TransformationTypeEnum
    target_cloud: CloudProviderEnum = CloudProviderEnum.AZURE


class ModernizationPlanResponse(BaseModel):
    id: str
    project_id: str
    transformation_type: str
    target_cloud: str
    executive_overview: Optional[dict[str, Any]] = None
    migration_steps: Optional[list[dict[str, Any]]] = None
    file_level_changes: Optional[list[dict[str, Any]]] = None
    target_architecture: Optional[dict[str, Any]] = None
    service_mapping: Optional[list[dict[str, Any]]] = None
    infrastructure_as_code: Optional[dict[str, Any]] = None
    ci_cd_pipeline: Optional[dict[str, Any]] = None
    cost_considerations: Optional[dict[str, Any]] = None
    risks_and_mitigation: Optional[list[dict[str, Any]]] = None
    timeline_estimate: Optional[dict[str, Any]] = None
    testing_strategy: Optional[dict[str, Any]] = None
    team_and_skills: Optional[dict[str, Any]] = None
    status: str
    error_message: Optional[str] = None
    created_at: datetime
    completed_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class ModernizationListResponse(BaseModel):
    plans: list[ModernizationPlanResponse]
    total: int


# ========== Auth Schemas ==========

class TokenRequest(BaseModel):
    """For development token generation."""
    email: str
    name: str
    role: str = "developer"


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int = 86400


# ========== Dashboard Schemas ==========

class DashboardStats(BaseModel):
    total_projects: int
    projects_completed: int
    projects_in_progress: int
    projects_failed: int
    total_reports: int
    avg_quality_score: Optional[float]
    avg_security_score: Optional[float]
    avg_cloud_readiness: Optional[float]
    avg_performance_score: Optional[float]


class RecentActivity(BaseModel):
    project_id: str
    project_name: str
    action: str
    timestamp: datetime
    status: str


# ========== Generic Schemas ==========

class MessageResponse(BaseModel):
    message: str
    success: bool = True


class ErrorResponse(BaseModel):
    detail: str
    error_code: Optional[str] = None
