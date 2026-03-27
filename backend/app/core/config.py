"""
Core configuration module for the application.
"""
from pydantic_settings import BaseSettings
from pydantic import Field
from typing import Optional
from functools import lru_cache


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    # Application
    app_env: str = Field(default="development", alias="APP_ENV")
    app_secret_key: str = Field(default="dev-secret-key-change-me", alias="APP_SECRET_KEY")
    app_cors_origins: str = Field(default="http://localhost:5173", alias="APP_CORS_ORIGINS")
    max_upload_size_mb: int = Field(default=2048, alias="MAX_UPLOAD_SIZE_MB")

    # Azure AD / Entra ID
    azure_tenant_id: str = Field(default="", alias="AZURE_TENANT_ID")
    azure_client_id: str = Field(default="", alias="AZURE_CLIENT_ID")
    azure_client_secret: str = Field(default="", alias="AZURE_CLIENT_SECRET")

    # Azure Blob Storage
    azure_storage_connection_string: str = Field(default="", alias="AZURE_STORAGE_CONNECTION_STRING")
    azure_storage_container_uploads: str = Field(default="uploads", alias="AZURE_STORAGE_CONTAINER_UPLOADS")
    azure_storage_container_reports: str = Field(default="reports", alias="AZURE_STORAGE_CONTAINER_REPORTS")

    # Azure Cosmos DB
    azure_cosmos_endpoint: str = Field(default="", alias="AZURE_COSMOS_ENDPOINT")
    azure_cosmos_key: str = Field(default="", alias="AZURE_COSMOS_KEY")
    azure_cosmos_database: str = Field(default="codeanalysis", alias="AZURE_COSMOS_DATABASE")

    # Azure Service Bus
    azure_servicebus_connection_string: str = Field(default="", alias="AZURE_SERVICEBUS_CONNECTION_STRING")
    azure_servicebus_queue_name: str = Field(default="analysis-jobs", alias="AZURE_SERVICEBUS_QUEUE_NAME")

    # LLM Configuration
    llm_api_base_url: str = Field(default="http://localhost:11434/v1", alias="LLM_API_BASE_URL")
    llm_api_key: str = Field(default="", alias="LLM_API_KEY")
    llm_model_name: str = Field(default="gpt-4", alias="LLM_MODEL_NAME")
    llm_max_tokens: int = Field(default=4096, alias="LLM_MAX_TOKENS")
    llm_temperature: float = Field(default=0.1, alias="LLM_TEMPERATURE")

    # GPT-5.2 Chat Model (conversational AI for avatar interactions)
    # Default matches the Azure OpenAI deployment name (hyphens, not dots)
    llm_chat_model_name: str = Field(default="gpt-5-2-chat", alias="LLM_CHAT_MODEL_NAME")
    llm_chat_max_tokens: int = Field(default=4096, alias="LLM_CHAT_MAX_TOKENS")

    # Azure AI Foundry — Avatar (Text-to-Speech + Video Avatar)
    azure_avatar_endpoint: str = Field(default="", alias="AZURE_AVATAR_ENDPOINT")
    azure_avatar_key: str = Field(default="", alias="AZURE_AVATAR_KEY")
    azure_avatar_region: str = Field(default="eastus2", alias="AZURE_AVATAR_REGION")
    azure_avatar_character: str = Field(default="lisa", alias="AZURE_AVATAR_CHARACTER")
    azure_avatar_style: str = Field(default="graceful-sitting", alias="AZURE_AVATAR_STYLE")
    azure_avatar_voice: str = Field(default="en-US-JennyNeural", alias="AZURE_AVATAR_VOICE")

    # Database
    database_url: str = Field(
        default="sqlite+aiosqlite:///./code_analysis.db",
        alias="DATABASE_URL"
    )

    # Redis
    redis_url: str = Field(default="redis://localhost:6379/0", alias="REDIS_URL")

    # Azure Subscription / deployment metadata (informational)
    azure_subscription_id: Optional[str] = Field(default=None, alias="AZURE_SUBSCRIPTION_ID")
    backend_url: Optional[str] = Field(default=None, alias="BACKEND_URL")
    frontend_url: Optional[str] = Field(default=None, alias="FRONTEND_URL")

    # Application Insights
    appinsights_key: Optional[str] = Field(default=None, alias="APPINSIGHTS_INSTRUMENTATIONKEY")
    appinsights_connection_string: Optional[str] = Field(default=None, alias="APPINSIGHTS_CONNECTION_STRING")

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.app_cors_origins.split(",")]

    @property
    def is_development(self) -> bool:
        return self.app_env == "development"

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024

    class Config:
        env_file = ".env"
        case_sensitive = False
        extra = "ignore"


@lru_cache()
def get_settings() -> Settings:
    """Get cached application settings."""
    return Settings()
