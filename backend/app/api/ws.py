"""
WebSocket endpoints:
  • /ws/analysis/{project_id}   — live analysis status
  • /ws/upload/{project_id}     — live storage-upload progress
  • /ws/modernize/{project_id}  — live modernization-plan status

The upload endpoint is fed by the storage service via the in-process
`upload_progress` registry — no database round-trips required.
The modernize endpoint polls the ModernizationPlan table and pushes
status updates until the plan reaches completed/failed.
"""
import asyncio
from typing import Dict, List, Optional, Set
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query
from sqlalchemy import select
import structlog

from app.core.database import async_session_factory
from app.core.security import validate_token, CurrentUser
from app.core.config import get_settings
from app.models.models import Project, AnalysisJob, ModernizationPlan

logger = structlog.get_logger()
settings = get_settings()
router = APIRouter()


# ── Connection manager (shared by analysis + upload WS) ──────────────────────

class ConnectionManager:
    """Manages active WebSocket connections per project."""

    def __init__(self):
        self._connections: Dict[str, Set[WebSocket]] = {}

    async def connect(self, project_id: str, ws: WebSocket):
        await ws.accept()
        self._connections.setdefault(project_id, set()).add(ws)
        logger.info("WS connected", project_id=project_id, total=len(self._connections[project_id]))

    def disconnect(self, project_id: str, ws: WebSocket):
        conns = self._connections.get(project_id)
        if conns:
            conns.discard(ws)
            if not conns:
                del self._connections[project_id]
        logger.info("WS disconnected", project_id=project_id)

    async def broadcast(self, project_id: str, data: dict):
        conns = self._connections.get(project_id)
        if not conns:
            return
        dead: List[WebSocket] = []
        for ws in list(conns):
            try:
                await ws.send_json(data)
            except Exception:
                dead.append(ws)
        for ws in dead:
            conns.discard(ws)

    def has_subscribers(self, project_id: str) -> bool:
        return bool(self._connections.get(project_id))


manager = ConnectionManager()
upload_manager = ConnectionManager()
modernize_manager = ConnectionManager()

# ── In-process upload-progress registry ──────────────────────────────────────
# Maps project_id → {"bytes_done": int, "total_bytes": int, "phase": str}
# Written by the storage service; read by the upload WS endpoint.

_upload_progress: Dict[str, dict] = {}


def set_upload_progress(project_id: str, bytes_done: int, total_bytes: int, phase: str = "uploading"):
    """Called by the storage service to record progress for a project."""
    _upload_progress[project_id] = {
        "bytes_done": bytes_done,
        "total_bytes": total_bytes,
        "phase": phase,
    }


def clear_upload_progress(project_id: str):
    _upload_progress.pop(project_id, None)


def get_upload_progress(project_id: str) -> dict:
    return _upload_progress.get(project_id, {"bytes_done": 0, "total_bytes": 0, "phase": "waiting"})


# ── Auth helper ───────────────────────────────────────────────────────────────

async def _authenticate_ws(token: Optional[str]) -> Optional[CurrentUser]:
    if not token:
        if settings.is_development:
            return CurrentUser(
                user_id="dev-user-001",
                email="developer@example.com",
                name="Dev User",
                role="admin",
            )
        return None
    try:
        payload = await validate_token(token)
        return CurrentUser(
            user_id=payload.get("sub", ""),
            email=payload.get("email", ""),
            name=payload.get("name", ""),
            role=payload.get("role", "viewer"),
        )
    except Exception:
        return None


# ── Analysis status payload ───────────────────────────────────────────────────

async def _get_status_payload(project_id: str) -> dict:
    async with async_session_factory() as db:
        project = await db.get(Project, project_id)
        if not project:
            return {"type": "error", "detail": "Project not found"}

        result = await db.execute(
            select(AnalysisJob)
            .where(AnalysisJob.project_id == project_id)
            .order_by(AnalysisJob.created_at.desc())
            .limit(1)
        )
        job = result.scalar_one_or_none()

        payload: dict = {
            "type": "status",
            "project_id": project_id,
            "project_status": project.status,
            "error_message": project.error_message,
        }

        if job:
            payload.update({
                "job_id": job.id,
                "status": job.status,
                "progress": job.progress,
                "current_step": job.current_step,
                "started_at": job.started_at.isoformat() if job.started_at else None,
                "completed_at": job.completed_at.isoformat() if job.completed_at else None,
                "error_message": job.error_message or project.error_message,
            })
        else:
            payload.update({
                "job_id": "",
                "status": project.status,
                "progress": 0.0,
                "current_step": None,
                "started_at": None,
                "completed_at": None,
            })

        return payload


# ── Analysis WebSocket ────────────────────────────────────────────────────────

@router.websocket("/ws/analysis/{project_id}")
async def analysis_status_ws(
    websocket: WebSocket,
    project_id: str,
    token: Optional[str] = Query(None),
):
    """Stream analysis status updates for a project."""
    user = await _authenticate_ws(token)
    if not user:
        await websocket.close(code=4001, reason="Authentication required")
        return

    async with async_session_factory() as db:
        project = await db.get(Project, project_id)
        if not project or project.owner_id != user.user_id:
            await websocket.close(code=4004, reason="Project not found")
            return

    await manager.connect(project_id, websocket)

    try:
        payload = await _get_status_payload(project_id)
        await websocket.send_json(payload)

        last_progress = payload.get("progress")
        last_status = payload.get("status")

        while True:
            try:
                msg = await asyncio.wait_for(websocket.receive_text(), timeout=1.5)
                if msg == "ping":
                    await websocket.send_json({"type": "pong"})
                    continue
            except asyncio.TimeoutError:
                pass

            payload = await _get_status_payload(project_id)
            cur_progress = payload.get("progress")
            cur_status = payload.get("status")

            if cur_progress != last_progress or cur_status != last_status:
                await websocket.send_json(payload)
                last_progress = cur_progress
                last_status = cur_status

            if cur_status in ("completed", "failed"):
                await websocket.send_json(payload)
                await websocket.close(code=1000, reason=f"Analysis {cur_status}")
                break

    except WebSocketDisconnect:
        pass
    except Exception as e:
        logger.warning("WS analysis error", project_id=project_id, error=str(e))
    finally:
        manager.disconnect(project_id, websocket)


# ── Upload-progress WebSocket ─────────────────────────────────────────────────

@router.websocket("/ws/upload/{project_id}")
async def upload_progress_ws(
    websocket: WebSocket,
    project_id: str,
    token: Optional[str] = Query(None),
):
    """
    Stream live byte-level storage-upload progress for a project.

    The client connects immediately after the multipart POST begins.
    The server pushes JSON every 250 ms:
      {
        "type": "upload_progress",
        "project_id": "<id>",
        "bytes_done": 12345678,
        "total_bytes": 30687717,
        "percent": 40.2,
        "phase": "uploading" | "waiting" | "done" | "failed"
      }
    Closes with code 1000 once phase == "done" or "failed".
    """
    user = await _authenticate_ws(token)
    if not user:
        await websocket.close(code=4001, reason="Authentication required")
        return

    # Verify project exists and is owned by this user
    async with async_session_factory() as db:
        project = await db.get(Project, project_id)
        if not project or project.owner_id != user.user_id:
            await websocket.close(code=4004, reason="Project not found")
            return

    await upload_manager.connect(project_id, websocket)
    logger.info("Upload WS connected", project_id=project_id)

    try:
        # Push updates at ~4 Hz until the upload completes or client disconnects
        while True:
            try:
                msg = await asyncio.wait_for(websocket.receive_text(), timeout=0.25)
                if msg == "ping":
                    await websocket.send_json({"type": "pong"})
                    continue
            except asyncio.TimeoutError:
                pass

            prog = get_upload_progress(project_id)
            total = prog["total_bytes"]
            done  = prog["bytes_done"]
            phase = prog["phase"]
            pct   = round((done / total * 100), 1) if total > 0 else 0.0

            await websocket.send_json({
                "type": "upload_progress",
                "project_id": project_id,
                "bytes_done": done,
                "total_bytes": total,
                "percent": pct,
                "phase": phase,
            })

            if phase in ("done", "failed"):
                await websocket.close(code=1000, reason=f"Upload {phase}")
                break

    except WebSocketDisconnect:
        pass
    except Exception as e:
        logger.warning("WS upload error", project_id=project_id, error=str(e))
    finally:
        upload_manager.disconnect(project_id, websocket)
        clear_upload_progress(project_id)


# ── Modernize-plan status helpers ─────────────────────────────────────────────

async def _get_modernize_payload(project_id: str) -> dict:
    """Return the latest ModernizationPlan status for a project."""
    async with async_session_factory() as db:
        result = await db.execute(
            select(ModernizationPlan)
            .where(ModernizationPlan.project_id == project_id)
            .order_by(ModernizationPlan.created_at.desc())
            .limit(1)
        )
        plan = result.scalar_one_or_none()
        if not plan:
            return {
                "type": "modernize_status",
                "project_id": project_id,
                "plan_id": None,
                "status": "pending",
                "error_message": None,
            }
        return {
            "type": "modernize_status",
            "project_id": project_id,
            "plan_id": plan.id,
            "status": plan.status,
            "transformation_type": plan.transformation_type,
            "target_cloud": plan.target_cloud,
            "error_message": plan.error_message,
            "created_at": plan.created_at.isoformat() if plan.created_at else None,
            "completed_at": plan.completed_at.isoformat() if plan.completed_at else None,
        }


# ── Modernize-plan WebSocket ──────────────────────────────────────────────────

@router.websocket("/ws/modernize/{project_id}")
async def modernize_status_ws(
    websocket: WebSocket,
    project_id: str,
    token: Optional[str] = Query(None),
):
    """
    Stream modernization-plan status updates for a project.

    Pushes JSON whenever the latest plan's status changes:
      {
        "type": "modernize_status",
        "project_id": "<id>",
        "plan_id": "<id>" | null,
        "status": "pending" | "in_progress" | "completed" | "failed",
        "transformation_type": "...",
        "target_cloud": "...",
        "error_message": null | "...",
        "created_at": "...",
        "completed_at": null | "..."
      }
    Closes with code 1000 once status is "completed" or "failed".
    """
    user = await _authenticate_ws(token)
    if not user:
        await websocket.close(code=4001, reason="Authentication required")
        return

    async with async_session_factory() as db:
        project = await db.get(Project, project_id)
        if not project or project.owner_id != user.user_id:
            await websocket.close(code=4004, reason="Project not found")
            return

    await modernize_manager.connect(project_id, websocket)
    logger.info("Modernize WS connected", project_id=project_id)

    try:
        payload = await _get_modernize_payload(project_id)
        await websocket.send_json(payload)
        last_status = payload.get("status")
        last_plan_id = payload.get("plan_id")

        while True:
            try:
                msg = await asyncio.wait_for(websocket.receive_text(), timeout=1.5)
                if msg == "ping":
                    await websocket.send_json({"type": "pong"})
                    continue
            except asyncio.TimeoutError:
                pass

            payload = await _get_modernize_payload(project_id)
            cur_status = payload.get("status")
            cur_plan_id = payload.get("plan_id")

            if cur_status != last_status or cur_plan_id != last_plan_id:
                await websocket.send_json(payload)
                last_status = cur_status
                last_plan_id = cur_plan_id

            if cur_status in ("completed", "failed"):
                # Send one final authoritative message then close
                await websocket.send_json(payload)
                await websocket.close(code=1000, reason=f"Plan {cur_status}")
                break

    except WebSocketDisconnect:
        pass
    except Exception as e:
        logger.warning("WS modernize error", project_id=project_id, error=str(e))
    finally:
        modernize_manager.disconnect(project_id, websocket)


# ── Report Update Broadcast (for AI Avatar real-time updates) ─────────────────

report_update_manager = ConnectionManager()


async def broadcast_report_update(report_id: str, sections: list[str], data: dict):
    """
    Broadcast a report section update to all connected clients.
    Called by the avatar API after applying report modifications.
    """
    payload = {
        "type": "report_update",
        "report_id": report_id,
        "sections_updated": sections,
        "data": data,
        "timestamp": asyncio.get_event_loop().time(),
    }
    await report_update_manager.broadcast(report_id, payload)


@router.websocket("/ws/report/{report_id}")
async def report_updates_ws(
    websocket: WebSocket,
    report_id: str,
    token: Optional[str] = Query(None),
):
    """
    WebSocket endpoint for real-time report update notifications.
    The AI avatar sends updates through this channel when report
    sections are modified.
    """
    user = await _authenticate_ws(token)
    if not user:
        await websocket.close(code=4001, reason="Authentication required")
        return

    await report_update_manager.connect(report_id, websocket)
    logger.info("Report WS connected", report_id=report_id)

    try:
        await websocket.send_json({"type": "connected", "report_id": report_id})

        while True:
            try:
                msg = await asyncio.wait_for(websocket.receive_text(), timeout=2.0)
                if msg == "ping":
                    await websocket.send_json({"type": "pong"})
            except asyncio.TimeoutError:
                # No message — just keep the connection alive
                pass

    except WebSocketDisconnect:
        pass
    except Exception as e:
        logger.warning("WS report error", report_id=report_id, error=str(e))
    finally:
        report_update_manager.disconnect(report_id, websocket)
