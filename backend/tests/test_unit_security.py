"""
Unit tests for app/core/security.py
Covers: create_dev_token, CurrentUser, require_role, validate_token (dev mode).
"""
import pytest
from unittest.mock import AsyncMock, patch, MagicMock
from fastapi import HTTPException
from jose import jwt

from app.core.security import (
    create_dev_token,
    validate_token,
    CurrentUser,
    require_role,
    ensure_user_exists,
)
from app.core.config import get_settings

settings = get_settings()


# ---------------------------------------------------------------------------
# create_dev_token
# ---------------------------------------------------------------------------

def test_create_dev_token_is_string():
    token = create_dev_token("u1", "u@ex.com", "User One")
    assert isinstance(token, str)


def test_create_dev_token_decodes_correctly():
    token = create_dev_token("u1", "u@ex.com", "User One", role="admin")
    payload = jwt.decode(
        token,
        settings.app_secret_key,
        algorithms=["HS256"],
        audience="code-analysis-api",
    )
    assert payload["sub"] == "u1"
    assert payload["email"] == "u@ex.com"
    assert payload["name"] == "User One"
    assert payload["role"] == "admin"


def test_create_dev_token_default_role():
    token = create_dev_token("u2", "u2@ex.com", "User Two")
    payload = jwt.decode(
        token,
        settings.app_secret_key,
        algorithms=["HS256"],
        audience="code-analysis-api",
    )
    assert payload["role"] == "developer"


# ---------------------------------------------------------------------------
# validate_token (dev mode)
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_validate_token_dev_mode_success():
    token = create_dev_token("u1", "u@ex.com", "User One", role="viewer")
    payload = await validate_token(token)
    assert payload["sub"] == "u1"


@pytest.mark.asyncio
async def test_validate_token_invalid_raises_401():
    with pytest.raises(HTTPException) as exc_info:
        await validate_token("totally.invalid.token")
    assert exc_info.value.status_code == 401


# ---------------------------------------------------------------------------
# CurrentUser
# ---------------------------------------------------------------------------

def test_current_user_is_admin():
    u = CurrentUser("id", "e@e.com", "Name", "admin")
    assert u.is_admin is True
    assert u.is_developer is True


def test_current_user_is_developer():
    u = CurrentUser("id", "e@e.com", "Name", "developer")
    assert u.is_admin is False
    assert u.is_developer is True


def test_current_user_is_viewer():
    u = CurrentUser("id", "e@e.com", "Name", "viewer")
    assert u.is_admin is False
    assert u.is_developer is False


# ---------------------------------------------------------------------------
# require_role
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_require_role_sufficient_role():
    checker = require_role("viewer")
    user = CurrentUser("id", "e@e.com", "Name", "developer")
    result = await checker(user)
    assert result is user


@pytest.mark.asyncio
async def test_require_role_insufficient_role_raises_403():
    checker = require_role("admin")
    user = CurrentUser("id", "e@e.com", "Name", "viewer")
    with pytest.raises(HTTPException) as exc_info:
        await checker(user)
    assert exc_info.value.status_code == 403


# ---------------------------------------------------------------------------
# ensure_user_exists
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_ensure_user_exists_creates_user_when_missing():
    mock_db = AsyncMock()
    mock_db.get = AsyncMock(return_value=None)  # user not found

    user = CurrentUser("new-id", "new@ex.com", "New User", "developer")
    await ensure_user_exists(user, mock_db)

    mock_db.add.assert_called_once()
    mock_db.flush.assert_awaited_once()


@pytest.mark.asyncio
async def test_ensure_user_exists_skips_existing_user():
    mock_db = AsyncMock()
    mock_db.get = AsyncMock(return_value=MagicMock())  # user exists

    user = CurrentUser("existing-id", "ex@ex.com", "Ex User", "admin")
    await ensure_user_exists(user, mock_db)

    mock_db.add.assert_not_called()
    mock_db.flush.assert_not_awaited()
