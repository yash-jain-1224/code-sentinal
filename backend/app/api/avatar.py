"""
Avatar & Conversational AI API endpoints.

Provides:
  POST /api/avatar/chat           — conversational turn (returns text + report updates)
  POST /api/avatar/synthesize     — generate video avatar clip from text
  GET  /api/avatar/ice-token      — ICE token for real-time WebRTC avatar
  POST /api/avatar/explain        — explain a report section (avatar narration)
  POST /api/avatar/update-report  — apply an AI-driven update to a report section
  GET  /api/avatar/config         — avatar configuration for the frontend
"""
from __future__ import annotations

import json
import uuid
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
import structlog

from app.core.database import get_db
from app.core.security import CurrentUser, get_current_user
from app.core.config import get_settings
from app.models.models import Project, Report
from app.services.conversation_service import conversation_service
from app.services.avatar_service import avatar_service
from app.api.ws import broadcast_report_update

logger = structlog.get_logger()
settings = get_settings()
router = APIRouter(prefix="/avatar", tags=["Avatar & AI Assistant"])


# ── Request / Response Models ─────────────────────────────

class ChatRequest(BaseModel):
    report_id: str
    message: str
    session_id: Optional[str] = None
    skip_video: bool = True  # skip slow batch synthesis by default


class ChatResponse(BaseModel):
    session_id: str
    reply_text: str
    avatar_script: str
    intent: str
    report_updates: list[dict] = []
    sections_affected: list[str] = []
    confidence: float = 1.0
    avatar_video: Optional[dict] = None


class SynthesizeRequest(BaseModel):
    text: str
    character: Optional[str] = None
    style: Optional[str] = None
    voice: Optional[str] = None


class ExplainRequest(BaseModel):
    report_id: str
    section: str  # e.g. "security_findings", "executive_summary"
    synthesize_video: bool = False


class ExplainResponse(BaseModel):
    section: str
    explanation: str
    avatar_video: Optional[dict] = None


class ReportUpdateRequest(BaseModel):
    report_id: str
    section: str
    instruction: str
    session_id: Optional[str] = None


class ReportUpdateResponse(BaseModel):
    report_id: str
    section: str
    updated_data: Any
    avatar_script: str
    avatar_video: Optional[dict] = None


class AvatarConfigResponse(BaseModel):
    enabled: bool
    character: str
    style: str
    voice: str
    supports_realtime: bool


# ── Helpers ───────────────────────────────────────────────

def _build_report_context(report: Report) -> dict:
    """Build a context dict for the conversation service from a Report."""
    project = getattr(report, "project", None)
    return {
        "project_name": project.name if project else (report.title or "Unknown"),
        "executive_summary": report.executive_summary or {},
        "tech_stack": report.tech_stack or {},
        "security_findings": report.security_findings or {},
        "code_quality": report.code_quality or {},
        "cloud_readiness": report.cloud_readiness or {},
        "deployment_strategy": report.deployment_strategy or {},
        "recommendations": report.recommendations or [],
        "performance_analysis": report.performance_analysis or {},
        "languages": getattr(report, "languages", None) or {},
        "frameworks": getattr(report, "frameworks", None) or [],
    }


async def _get_report(report_id: str, user: CurrentUser, db: AsyncSession) -> Report:
    result = await db.execute(
        select(Report)
        .options(selectinload(Report.project))
        .join(Project)
        .where(Report.id == report_id, Project.owner_id == user.user_id)
    )
    report = result.scalar_one_or_none()
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")
    return report


SECTION_COLUMNS = {
    "executive_summary",
    "tech_stack",
    "security_findings",
    "code_quality",
    "cloud_readiness",
    "deployment_strategy",
    "recommendations",
    "performance_analysis",
    "folder_structure",
}


# ── Endpoints ─────────────────────────────────────────────

@router.get("/config", response_model=AvatarConfigResponse)
async def get_avatar_config(user: CurrentUser = Depends(get_current_user)):
    """Return avatar configuration for the frontend."""
    return AvatarConfigResponse(
        enabled=avatar_service.is_configured,
        character=settings.azure_avatar_character,
        style=settings.azure_avatar_style,
        voice=settings.azure_avatar_voice,
        supports_realtime=avatar_service.is_configured,
    )


@router.post("/chat", response_model=ChatResponse)
async def chat_with_avatar(
    body: ChatRequest,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Send a conversational message and receive a structured response.
    The response may include report_updates that the frontend can apply.
    """
    report = await _get_report(body.report_id, user, db)
    context = _build_report_context(report)

    session_id = body.session_id or str(uuid.uuid4())

    try:
        result = await conversation_service.chat(
            session_id=session_id,
            user_message=body.message,
            report_context=context,
        )
    except Exception as e:
        logger.error("Chat failed", error=str(e))
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI assistant temporarily unavailable",
        )

    # If there are report updates and the intent is update_report, apply them
    if result.intent == "update_report" and result.report_updates:
        for update in result.report_updates:
            section = update.get("section", "")
            if section in SECTION_COLUMNS:
                data = update.get("data")
                if data is not None:
                    setattr(report, section, data)
                    logger.info("Report section updated via chat", section=section, report_id=report.id)
        try:
            await db.commit()
            await db.refresh(report)
            # Broadcast the update to connected WebSocket clients
            await broadcast_report_update(
                report.id,
                result.sections_affected,
                {s: getattr(report, s, None) for s in result.sections_affected if s in SECTION_COLUMNS},
            )
        except Exception as e:
            await db.rollback()
            logger.error("Failed to persist report updates", error=str(e))

    # Optionally synthesize avatar video for the response
    avatar_video = None
    if not body.skip_video and avatar_service.is_configured and result.avatar_script:
        try:
            avatar_video = await avatar_service.synthesize_avatar_video(result.avatar_script)
        except Exception as e:
            logger.warning("Avatar synthesis skipped", error=str(e))

    return ChatResponse(
        session_id=session_id,
        reply_text=result.reply_text,
        avatar_script=result.avatar_script,
        intent=result.intent,
        report_updates=result.report_updates,
        sections_affected=result.sections_affected,
        confidence=result.confidence,
        avatar_video=avatar_video,
    )


@router.post("/explain", response_model=ExplainResponse)
async def explain_section(
    body: ExplainRequest,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get a natural-language explanation of a report section."""
    report = await _get_report(body.report_id, user, db)
    context = _build_report_context(report)

    section_data = getattr(report, body.section, None)
    if section_data is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Section '{body.section}' not found in report",
        )

    try:
        explanation = await conversation_service.explain_report(
            section_key=body.section,
            section_data=section_data,
            report_context=context,
        )
    except Exception as e:
        logger.error("Explain failed", error=str(e))
        raise HTTPException(status_code=503, detail="AI assistant unavailable")

    avatar_video = None
    if body.synthesize_video and avatar_service.is_configured:
        try:
            avatar_video = await avatar_service.synthesize_avatar_video(explanation)
        except Exception:
            pass

    return ExplainResponse(
        section=body.section,
        explanation=explanation,
        avatar_video=avatar_video,
    )


@router.post("/update-report", response_model=ReportUpdateResponse)
async def update_report_section(
    body: ReportUpdateRequest,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Apply an AI-driven update to a specific report section.
    The LLM interprets the user instruction and returns updated section data.
    """
    if body.section not in SECTION_COLUMNS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid section. Must be one of: {', '.join(sorted(SECTION_COLUMNS))}",
        )

    report = await _get_report(body.report_id, user, db)
    context = _build_report_context(report)
    current_data = getattr(report, body.section, None) or {}

    try:
        updated_data = await conversation_service.generate_report_update(
            user_instruction=body.instruction,
            section_key=body.section,
            current_section_data=current_data,
            report_context=context,
        )
    except Exception as e:
        logger.error("Report update generation failed", error=str(e))
        raise HTTPException(status_code=503, detail="AI assistant unavailable")

    # Persist the update
    setattr(report, body.section, updated_data)
    try:
        await db.commit()
        await db.refresh(report)
        # Broadcast via WebSocket
        await broadcast_report_update(
            report.id,
            [body.section],
            {body.section: updated_data},
        )
    except Exception as e:
        await db.rollback()
        logger.error("Failed to persist update", error=str(e))
        raise HTTPException(status_code=500, detail="Failed to save report update")

    # Generate avatar script
    avatar_script = (
        f"I've updated the {body.section.replace('_', ' ')} section based on your instructions. "
        "The changes are now reflected in your report."
    )

    avatar_video = None
    if avatar_service.is_configured:
        try:
            avatar_video = await avatar_service.synthesize_avatar_video(avatar_script)
        except Exception:
            pass

    return ReportUpdateResponse(
        report_id=report.id,
        section=body.section,
        updated_data=updated_data,
        avatar_script=avatar_script,
        avatar_video=avatar_video,
    )


@router.post("/synthesize")
async def synthesize_video(
    body: SynthesizeRequest,
    user: CurrentUser = Depends(get_current_user),
):
    """Synthesize an avatar video from text."""
    result = await avatar_service.synthesize_avatar_video(
        body.text,
        character=body.character,
        style=body.style,
        voice=body.voice,
    )
    return result


# ── Async (non-blocking) video synthesis ─────────────────────────────────────

import asyncio as _asyncio
_synthesis_jobs: dict[str, dict] = {}   # job_id → {"status", "video_url", "error"}


class AsyncSynthesizeRequest(BaseModel):
    text: str
    character: Optional[str] = None
    style: Optional[str] = None
    voice: Optional[str] = None


@router.post("/synthesize-async")
async def synthesize_video_async(
    body: AsyncSynthesizeRequest,
    user: CurrentUser = Depends(get_current_user),
):
    """
    Fire-and-forget video synthesis. Returns a job_id immediately.
    The client polls GET /api/avatar/synthesize-status/{job_id} for completion.
    """
    job_id = str(uuid.uuid4())
    _synthesis_jobs[job_id] = {"status": "running", "video_url": None, "error": None}

    async def _run():
        try:
            result = await avatar_service.synthesize_avatar_video(
                body.text,
                character=body.character,
                style=body.style,
                voice=body.voice,
            )
            if result.get("status") == "completed":
                _synthesis_jobs[job_id] = {"status": "completed", "video_url": result.get("video_url"), "error": None}
            else:
                _synthesis_jobs[job_id] = {"status": "failed", "video_url": None, "error": result.get("error")}
        except Exception as exc:
            _synthesis_jobs[job_id] = {"status": "failed", "video_url": None, "error": str(exc)}

    _asyncio.create_task(_run())
    return {"job_id": job_id, "status": "running"}


@router.get("/synthesize-status/{job_id}")
async def get_synthesis_status(
    job_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    """Poll the status of an async video synthesis job."""
    job = _synthesis_jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    # Clean up completed jobs after they're read
    if job["status"] in ("completed", "failed"):
        _synthesis_jobs.pop(job_id, None)
    return job


@router.get("/ice-token")
async def get_ice_token(user: CurrentUser = Depends(get_current_user)):
    """Get an ICE token for real-time avatar WebRTC streaming."""
    token = await avatar_service.get_ice_token()
    if "error" in token:
        raise HTTPException(status_code=503, detail=token["error"])
    return token


# ── TTS endpoint — fast audio synthesis via Azure Speech REST ────────────────

class TTSRequest(BaseModel):
    text: str = Field(..., max_length=1000)
    voice: str = Field(default="en-US-JennyNeural")


@router.post("/tts")
async def synthesize_tts(
    body: TTSRequest,
    user: CurrentUser = Depends(get_current_user),
):
    """
    Synthesize speech from text using Azure TTS REST API.
    Returns audio/mpeg (MP3) bytes directly — no batch job, responds in <1 s.
    """
    import httpx
    from fastapi.responses import Response

    if not settings.azure_avatar_key or not settings.azure_avatar_region:
        raise HTTPException(status_code=503, detail="TTS service not configured")

    region = settings.azure_avatar_region
    url = f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1"

    # Sanitise text for SSML
    safe_text = (
        body.text
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )

    ssml = (
        f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">'
        f'<voice name="{body.voice}">{safe_text}</voice>'
        f'</speak>'
    )

    headers = {
        "Ocp-Apim-Subscription-Key": settings.azure_avatar_key,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(url, headers=headers, content=ssml.encode("utf-8"))
            resp.raise_for_status()
            return Response(
                content=resp.content,
                media_type="audio/mpeg",
                headers={"Cache-Control": "no-store"},
            )
    except httpx.HTTPStatusError as exc:
        logger.error("TTS HTTP error", status=exc.response.status_code, body=exc.response.text[:300])
        raise HTTPException(status_code=502, detail=f"TTS service error: {exc.response.status_code}")
    except Exception as exc:
        logger.error("TTS exception", error=str(exc))
        raise HTTPException(status_code=503, detail="TTS service temporarily unavailable")


# ── STT token endpoint — issues a short-lived Azure Speech token for browser SDK ──

@router.get("/stt-token")
async def get_stt_token(user: CurrentUser = Depends(get_current_user)):
    """
    Exchange the subscription key for a short-lived (10-minute) Azure Speech token.
    The browser uses this token with the Azure Speech SDK for mic-to-text,
    so the subscription key is never exposed client-side.
    """
    import httpx

    if not settings.azure_avatar_key or not settings.azure_avatar_region:
        raise HTTPException(status_code=503, detail="Speech service not configured")

    region = settings.azure_avatar_region
    token_url = f"https://{region}.api.cognitive.microsoft.com/sts/v1.0/issueToken"

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                token_url,
                headers={"Ocp-Apim-Subscription-Key": settings.azure_avatar_key},
            )
            resp.raise_for_status()
            return {
                "token": resp.text,
                "region": region,
            }
    except httpx.HTTPStatusError as exc:
        logger.error("STT token error", status=exc.response.status_code)
        raise HTTPException(status_code=502, detail="Failed to obtain speech token")
    except Exception as exc:
        logger.error("STT token exception", error=str(exc))
        raise HTTPException(status_code=503, detail="Speech token service unavailable")


# ── Idle / greeting video — synthesized once, cached for instant playback ────

_idle_video_cache: dict[str, str | None] = {"url": None, "status": "idle"}
# status: "idle" | "synthesizing" | "ready" | "failed"

IDLE_SCRIPT = (
    "Hi! I'm Lisa, your AI report assistant. "
    "Ask me anything about your code analysis report and I'll help you understand it."
)


@router.get("/idle-video")
async def get_idle_video(user: CurrentUser = Depends(get_current_user)):
    """
    Returns a cached idle/greeting video URL for Lisa.
    On first call, triggers background synthesis and returns status='synthesizing'.
    On subsequent calls once ready, returns status='ready' with the video_url.
    """
    # Already ready — return immediately
    if _idle_video_cache["status"] == "ready":
        return {"status": "ready", "video_url": _idle_video_cache["url"]}

    # Already being synthesized — tell the client to keep polling
    if _idle_video_cache["status"] == "synthesizing":
        return {"status": "synthesizing", "video_url": None}

    # Kick off synthesis in the background
    _idle_video_cache["status"] = "synthesizing"

    async def _synthesize():
        result = await avatar_service.synthesize_avatar_video(IDLE_SCRIPT)
        if result.get("status") == "completed" and result.get("video_url"):
            _idle_video_cache["url"] = result["video_url"]
            _idle_video_cache["status"] = "ready"
            logger.info("Idle video cached", url=result["video_url"])
        else:
            _idle_video_cache["status"] = "failed"
            logger.warning("Idle video synthesis failed", error=result.get("error"))

    import asyncio as _aio
    _aio.create_task(_synthesize())

    return {"status": "synthesizing", "video_url": None}
