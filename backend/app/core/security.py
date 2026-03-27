"""
Security and authentication utilities.
"""
import time
from typing import Optional
from datetime import datetime, timedelta, timezone

from jose import jwt, JWTError
from fastapi import HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import httpx
import structlog

from app.core.config import get_settings

logger = structlog.get_logger()
settings = get_settings()
security = HTTPBearer(auto_error=False)

# Cache for JWKS keys
_jwks_cache: dict = {}
_jwks_cache_time: float = 0
JWKS_CACHE_TTL = 3600  # 1 hour


async def get_jwks() -> dict:
    """Fetch and cache Azure AD JWKS keys."""
    global _jwks_cache, _jwks_cache_time

    if _jwks_cache and (time.time() - _jwks_cache_time) < JWKS_CACHE_TTL:
        return _jwks_cache

    jwks_url = (
        f"https://login.microsoftonline.com/{settings.azure_tenant_id}"
        f"/discovery/v2.0/keys"
    )
    async with httpx.AsyncClient() as client:
        response = await client.get(jwks_url)
        _jwks_cache = response.json()
        _jwks_cache_time = time.time()
        return _jwks_cache


def create_dev_token(user_id: str, email: str, name: str, role: str = "developer") -> str:
    """Create a development JWT token for local testing."""
    payload = {
        "sub": user_id,
        "email": email,
        "name": name,
        "role": role,
        "iss": "code-analysis-dev",
        "aud": "code-analysis-api",
        "exp": datetime.now(timezone.utc) + timedelta(hours=24),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, settings.app_secret_key, algorithm="HS256")


async def validate_token(token: str) -> dict:
    """Validate JWT token (Azure AD or session JWT)."""
    try:
        # Always try our own signed session JWT first (HS256, aud=code-analysis-api)
        # This covers: dev tokens AND tokens issued by /api/auth/microsoft
        try:
            payload = jwt.decode(
                token,
                settings.app_secret_key,
                algorithms=["HS256"],
                audience="code-analysis-api",
            )
            return payload
        except JWTError:
            pass

        # Azure AD token validation (RS256) — supports id_tokens (v2.0) and v1.0 tokens
        if settings.azure_tenant_id:
            jwks = await get_jwks()
            header = jwt.get_unverified_header(token)
            key = None
            for k in jwks.get("keys", []):
                if k["kid"] == header.get("kid"):
                    key = k
                    break

            if key:
                # Peek at unverified claims to decide issuer/audience to use
                unverified = jwt.get_unverified_claims(token)
                token_aud = unverified.get("aud", "")
                token_iss = unverified.get("iss", "")

                # id_token: aud=clientId, iss=login.microsoftonline.com/.../v2.0
                # v1 access_token: aud=clientId, iss=sts.windows.net/...
                # Graph access_token: aud=00000003-... (we reject these — wrong token type)
                if token_aud == "00000003-0000-0000-c000-000000000000":
                    raise JWTError(
                        "Received a Microsoft Graph access token. "
                        "Please send the id_token instead."
                    )

                # Build candidate (issuer, audience) pairs to try
                candidates = []
                if "login.microsoftonline.com" in token_iss or "v2.0" in token_iss:
                    candidates.append((
                        f"https://login.microsoftonline.com/{settings.azure_tenant_id}/v2.0",
                        settings.azure_client_id,
                    ))
                if "sts.windows.net" in token_iss:
                    candidates.append((
                        f"https://sts.windows.net/{settings.azure_tenant_id}/",
                        settings.azure_client_id,
                    ))
                # Fallback: try both
                if not candidates:
                    candidates = [
                        (
                            f"https://login.microsoftonline.com/{settings.azure_tenant_id}/v2.0",
                            settings.azure_client_id,
                        ),
                        (
                            f"https://sts.windows.net/{settings.azure_tenant_id}/",
                            settings.azure_client_id,
                        ),
                    ]

                for issuer, audience in candidates:
                    try:
                        payload = jwt.decode(
                            token,
                            key,
                            algorithms=["RS256"],
                            audience=audience,
                            issuer=issuer,
                        )
                        return payload
                    except JWTError:
                        continue

        raise JWTError("No valid key found")

    except JWTError as e:
        logger.warning("Token validation failed", error=str(e))
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )


class CurrentUser:
    """Represents the authenticated current user."""

    def __init__(self, user_id: str, email: str, name: str, role: str):
        self.user_id = user_id
        self.email = email
        self.name = name
        self.role = role

    @property
    def is_admin(self) -> bool:
        return self.role == "admin"

    @property
    def is_developer(self) -> bool:
        return self.role in ("admin", "developer")


async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> CurrentUser:
    """Dependency to get the current authenticated user."""
    if not credentials:
        # In development, return a default dev user
        if settings.is_development:
            return CurrentUser(
                user_id="dev-user-001",
                email="developer@example.com",
                name="Dev User",
                role="admin",
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = await validate_token(credentials.credentials)

    # Determine whether this is an Azure AD token (iss contains microsoftonline or sts.windows.net)
    issuer = payload.get("iss", "")
    is_azure_ad_token = (
        "microsoftonline" in issuer
        or "login.microsoft" in issuer
        or "sts.windows.net" in issuer
    )

    # All Azure AD sign-ins are registered as admin
    if is_azure_ad_token:
        role = "admin"
    else:
        role = payload.get("role", "viewer")

    # Microsoft tokens use "preferred_username" or "upn" for email
    email = (
        payload.get("email")
        or payload.get("preferred_username")
        or payload.get("upn")
        or ""
    )
    name = payload.get("name", "") or email.split("@")[0]

    return CurrentUser(
        user_id=payload.get("sub", ""),
        email=email,
        name=name,
        role=role,
    )


def require_role(required_role: str):
    """Dependency factory to require a specific role."""
    async def role_checker(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        role_hierarchy = {"admin": 3, "developer": 2, "viewer": 1}
        if role_hierarchy.get(user.role, 0) < role_hierarchy.get(required_role, 0):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Requires '{required_role}' role or higher",
            )
        return user
    return role_checker


async def ensure_user_exists(user: CurrentUser, db: AsyncSession) -> None:
    """
    Upsert the authenticated user into the users table.
    Must be called before any write that references user.user_id as a foreign key.
    """
    from app.models.models import User  # local import to avoid circular deps

    existing = await db.get(User, user.user_id)
    if existing is None:
        db.add(User(
            id=user.user_id,
            external_id=user.user_id,
            email=user.email or f"{user.user_id}@dev.local",
            name=user.name or user.user_id,
            role=user.role,
        ))
        await db.flush()
        logger.info("Auto-created user record", user_id=user.user_id)
