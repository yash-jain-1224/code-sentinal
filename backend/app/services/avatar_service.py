"""
Azure AI Foundry Avatar Service.

Integrates with Azure's text-to-speech avatar API to produce video-avatar
responses using the "Lisa" character.  The service:

  1. Accepts a text script (from the conversational LLM).
  2. Sends it to Azure AI Foundry to synthesize a video avatar clip.
  3. Returns the resulting video URL or raw bytes.

If the avatar endpoint is not configured the service gracefully falls back
to returning audio-only (TTS) or plain text.
"""
from __future__ import annotations

import asyncio
import json
import uuid
from typing import Optional

import httpx
import structlog

from app.core.config import get_settings

logger = structlog.get_logger()
settings = get_settings()


class AvatarService:
    """Manages Azure AI Foundry avatar synthesis sessions."""

    def __init__(self):
        self.endpoint = settings.azure_avatar_endpoint.rstrip("/")
        self.key = settings.azure_avatar_key
        self.region = settings.azure_avatar_region
        self.character = settings.azure_avatar_character
        self.style = settings.azure_avatar_style
        self.voice = settings.azure_avatar_voice
        self._client: httpx.AsyncClient | None = None

    @property
    def is_configured(self) -> bool:
        return bool(self.endpoint and self.key)

    def _get_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(
                timeout=httpx.Timeout(120.0, connect=30.0),
            )
        return self._client

    # ── Public API ─────────────────────────────────────────

    async def synthesize_avatar_video(
        self,
        text: str,
        *,
        character: str | None = None,
        style: str | None = None,
        voice: str | None = None,
    ) -> dict:
        """
        Submit a batch synthesis job and return the result payload.

        Returns dict with keys:
          - status: "completed" | "failed" | "unavailable"
          - video_url: str | None   (publicly accessible URL)
          - audio_url: str | None
          - duration_ms: int | None
          - error: str | None
        """
        if not self.is_configured:
            logger.warning("Avatar service not configured — returning text-only")
            return {
                "status": "unavailable",
                "video_url": None,
                "audio_url": None,
                "duration_ms": None,
                "error": "Avatar endpoint not configured",
                "text": text,
            }

        char = character or self.character
        stl = style or self.style
        vce = voice or self.voice

        job_id = str(uuid.uuid4())
        url = (
            f"{self.endpoint}/avatar/batchsyntheses/{job_id}"
            f"?api-version=2024-08-01"
        )

        payload = {
            "synthesisConfig": {
                "voice": vce,
            },
            "inputKind": "PlainText",
            "inputs": [
                {"content": text},
            ],
            "avatarConfig": {
                "talkingAvatarCharacter": char,
                "talkingAvatarStyle": stl,
                # VP9 + WebM is required for transparent (alpha-channel) background.
                # H264/MP4 does not support alpha — use a solid colour instead if
                # you ever need to switch back to H264.
                "videoFormat": "webm",
                "videoCodec": "vp9",
                "subtitleType": "soft_embedded",
                "backgroundColor": "#00000000",  # transparent
            },
        }

        headers = {
            "Ocp-Apim-Subscription-Key": self.key,
            "Content-Type": "application/json",
        }

        client = self._get_client()

        try:
            # 1. Create the batch synthesis job
            resp = await client.put(url, headers=headers, json=payload)
            resp.raise_for_status()

            # 2. Poll until the job completes (or timeout after ~90s)
            poll_url = url
            for _ in range(30):
                await asyncio.sleep(3)
                poll_resp = await client.get(poll_url, headers=headers)
                poll_resp.raise_for_status()
                data = poll_resp.json()
                status = data.get("status", "").lower()

                if status == "succeeded":
                    outputs = data.get("outputs", {})
                    return {
                        "status": "completed",
                        "video_url": outputs.get("result"),
                        "audio_url": None,
                        "duration_ms": None,
                        "error": None,
                        "text": text,
                    }
                elif status in ("failed", "cancelled"):
                    error_msg = data.get("properties", {}).get("error", {}).get("message", "Unknown error")
                    logger.error("Avatar synthesis failed", job_id=job_id, error=error_msg)
                    return {
                        "status": "failed",
                        "video_url": None,
                        "audio_url": None,
                        "duration_ms": None,
                        "error": error_msg,
                        "text": text,
                    }
                # else still running — continue polling

            return {
                "status": "failed",
                "video_url": None,
                "audio_url": None,
                "duration_ms": None,
                "error": "Avatar synthesis timed out",
                "text": text,
            }

        except httpx.HTTPStatusError as exc:
            logger.error("Avatar HTTP error", status=exc.response.status_code, body=exc.response.text[:500])
            return {
                "status": "failed",
                "video_url": None,
                "audio_url": None,
                "duration_ms": None,
                "error": f"HTTP {exc.response.status_code}: {exc.response.text[:200]}",
                "text": text,
            }
        except Exception as exc:
            logger.error("Avatar synthesis exception", error=str(exc))
            return {
                "status": "failed",
                "video_url": None,
                "audio_url": None,
                "duration_ms": None,
                "error": str(exc),
                "text": text,
            }

    async def get_ice_token(self) -> dict:
        """
        Retrieve an ICE token for real-time avatar WebRTC streaming.
        Used by the frontend to establish a live avatar session.
        """
        if not self.is_configured:
            return {"error": "Avatar service not configured"}

        url = f"{self.endpoint}/avatar/relaytoken?api-version=2024-08-01"
        headers = {"Ocp-Apim-Subscription-Key": self.key}

        client = self._get_client()
        try:
            resp = await client.get(url, headers=headers)
            resp.raise_for_status()
            return resp.json()
        except Exception as exc:
            logger.error("Failed to get ICE token", error=str(exc))
            return {"error": str(exc)}

    async def close(self):
        if self._client and not self._client.is_closed:
            await self._client.aclose()


# Singleton
avatar_service = AvatarService()
