"""
Authentication API endpoints.
"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel

from app.core.security import (
    CurrentUser, get_current_user, create_dev_token, validate_token,
    ensure_user_exists,
)
from app.core.config import get_settings
from app.core.database import get_db
from app.schemas.schemas import (
    TokenRequest, TokenResponse, UserProfileResponse, MessageResponse,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])
settings = get_settings()


class MicrosoftTokenRequest(BaseModel):
    access_token: str


@router.post("/microsoft", response_model=TokenResponse)
async def microsoft_login(
    request: MicrosoftTokenRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Exchange an MSAL-acquired Microsoft access token for a session JWT.
    All Microsoft sign-ins are registered/updated as admin in the DB.
    """
    # Validate the Azure AD token (id_token preferred)
    payload = await validate_token(request.access_token)

    # Extract user info from Microsoft token claims.
    # Use 'oid' (Azure AD object ID) as the stable user identifier —
    # 'sub' is pairwise (app-specific) in id_tokens.
    user_id = payload.get("oid") or payload.get("sub", "")
    email = (
        payload.get("email")
        or payload.get("preferred_username")
        or payload.get("upn")
        or payload.get("unique_name")
        or ""
    )
    name = payload.get("name", "") or email.split("@")[0]

    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid token: missing subject claim",
        )

    # Upsert user as admin — handles all three race conditions:
    #   1. Brand-new user (INSERT)
    #   2. Same id seen again (ON CONFLICT id → UPDATE)
    #   3. Same email with a different id from a previous login (ON CONFLICT email → UPDATE)
    from app.models.models import User
    from datetime import datetime

    now = datetime.utcnow()

    # First: try to find an existing record by email (handles id mismatch)
    result = await db.execute(select(User).where(User.email == email))
    existing_by_email = result.scalar_one_or_none()

    if existing_by_email is not None:
        # Reuse the existing record — update id/name/role in case they changed
        existing_by_email.id = user_id
        existing_by_email.external_id = user_id
        existing_by_email.name = name
        existing_by_email.role = "admin"
        existing_by_email.updated_at = now
        await db.commit()
        await db.refresh(existing_by_email)
    else:
        # Check by primary key too (in case email claim changed but id is the same)
        existing_by_id = await db.get(User, user_id)
        if existing_by_id is not None:
            existing_by_id.email = email
            existing_by_id.name = name
            existing_by_id.role = "admin"
            existing_by_id.updated_at = now
            await db.commit()
        else:
            # Genuinely new user
            db.add(User(
                id=user_id,
                external_id=user_id,
                email=email,
                name=name,
                role="admin",
            ))
            await db.commit()

    # Issue a signed session JWT
    session_token = create_dev_token(
        user_id=user_id,
        email=email,
        name=name,
        role="admin",
    )

    return TokenResponse(
        access_token=session_token,
        token_type="bearer",
        expires_in=86400,
    )


@router.post("/dev-token", response_model=TokenResponse)
async def get_dev_token(request: TokenRequest):
    """
    Generate a development JWT token (only available in development mode).
    """
    if not settings.is_development:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Dev tokens are only available in development mode",
        )

    token = create_dev_token(
        user_id=f"dev-{request.email.split('@')[0]}",
        email=request.email,
        name=request.name,
        role=request.role,
    )

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        expires_in=86400,
    )


@router.get("/me", response_model=UserProfileResponse)
async def get_current_user_profile(
    user: CurrentUser = Depends(get_current_user),
):
    """Get the current authenticated user's profile."""
    return UserProfileResponse(
        id=user.user_id,
        email=user.email,
        name=user.name,
        role=user.role,
    )


@router.get("/config")
async def get_auth_config():
    """
    Get authentication configuration for the frontend.
    Returns Azure AD settings needed for MSAL.js initialization.
    """
    frontend_url = settings.cors_origins[0] if settings.cors_origins else "http://localhost:5173"
    return {
        "authority": f"https://login.microsoftonline.com/{settings.azure_tenant_id}" if settings.azure_tenant_id else None,
        "clientId": settings.azure_client_id or None,
        "redirectUri": frontend_url,
        "scopes": [f"api://{settings.azure_client_id}/access" if settings.azure_client_id else "openid profile email"],
        "isDevelopment": settings.is_development,
    }
