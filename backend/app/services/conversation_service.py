"""
Conversational AI service for the avatar assistant.

Uses GPT-5.2-chat (or the configured chat model) to:
  • Understand natural-language user instructions
  • Generate context-aware report modifications
  • Produce concise spoken scripts for the avatar
  • Drive real-time report section updates
"""
from __future__ import annotations

import json
from typing import Any, Optional

import httpx
import structlog
from tenacity import retry, stop_after_attempt, wait_exponential

from app.core.config import get_settings

logger = structlog.get_logger()
settings = get_settings()


# ── Structured intent result ─────────────────────────────

class ConversationResult:
    """Structured output from a conversation turn."""

    def __init__(
        self,
        *,
        reply_text: str,
        avatar_script: str,
        intent: str = "general",
        report_updates: list[dict] | None = None,
        sections_affected: list[str] | None = None,
        confidence: float = 1.0,
    ):
        self.reply_text = reply_text
        self.avatar_script = avatar_script
        self.intent = intent
        self.report_updates = report_updates or []
        self.sections_affected = sections_affected or []
        self.confidence = confidence

    def to_dict(self) -> dict:
        return {
            "reply_text": self.reply_text,
            "avatar_script": self.avatar_script,
            "intent": self.intent,
            "report_updates": self.report_updates,
            "sections_affected": self.sections_affected,
            "confidence": self.confidence,
        }


# ── Report section mapping ────────────────────────────────

REPORT_SECTIONS = {
    "executive_summary": "Executive Summary",
    "tech_stack": "Technology Stack Analysis",
    "security_findings": "Security Assessment",
    "code_quality": "Code Quality Analysis",
    "cloud_readiness": "Cloud Readiness Assessment",
    "deployment_strategy": "Deployment Strategy",
    "recommendations": "Modernization Recommendations",
    "performance_analysis": "Performance & Scalability",
    "folder_structure": "Project Structure",
}


class ConversationService:
    """
    Drives multi-turn conversations with the GPT-5.2-chat model,
    grounded on report context.
    """

    # Use the same Azure OpenAI API version as LLMService
    AZURE_API_VERSION = "2024-10-21"

    def __init__(self):
        self.base_url = settings.llm_api_base_url
        self.api_key = settings.llm_api_key
        self.model = settings.llm_chat_model_name
        self.max_tokens = settings.llm_chat_max_tokens
        self.is_azure = "cognitive.microsoft.com" in self.base_url or "openai.azure.com" in self.base_url
        self._client: httpx.AsyncClient | None = None

        # In-memory conversation histories keyed by session_id
        # Production: swap with Redis/Cosmos persistence
        self._histories: dict[str, list[dict]] = {}

    def _get_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(
                timeout=httpx.Timeout(180.0, connect=30.0),
                limits=httpx.Limits(max_connections=10, max_keepalive_connections=5),
            )
        return self._client

    def _get_headers(self) -> dict:
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            if self.is_azure:
                headers["api-key"] = self.api_key
            else:
                headers["Authorization"] = f"Bearer {self.api_key}"
        return headers

    def _get_chat_url(self) -> str:
        if self.is_azure:
            base = self.base_url.rstrip("/")
            if base.endswith("/openai"):
                base = base[: -len("/openai")]
            return (
                f"{base}/openai/deployments/{self.model}"
                f"/chat/completions?api-version={self.AZURE_API_VERSION}"
            )
        return f"{self.base_url}/chat/completions"

    # ── Low-level LLM call ───────────────────────────────

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(multiplier=1, min=2, max=10))
    async def _call_chat(
        self,
        messages: list[dict],
        *,
        max_tokens: int | None = None,
        response_format: dict | None = None,
    ) -> str:
        payload: dict[str, Any] = {"messages": messages}

        token_key = "max_completion_tokens" if self.is_azure else "max_tokens"
        payload[token_key] = max_tokens or self.max_tokens

        if not self.is_azure:
            payload["model"] = self.model

        if response_format:
            payload["response_format"] = response_format

        url = self._get_chat_url()
        client = self._get_client()
        resp = await client.post(url, headers=self._get_headers(), json=payload)
        resp.raise_for_status()
        return resp.json()["choices"][0]["message"]["content"]

    # ── Conversation management ───────────────────────────

    def start_session(self, session_id: str, report_context: dict) -> None:
        """Initialise a conversation session with report context."""
        system_prompt = self._build_system_prompt(report_context)
        self._histories[session_id] = [{"role": "system", "content": system_prompt}]

    def end_session(self, session_id: str) -> None:
        self._histories.pop(session_id, None)

    async def chat(
        self,
        session_id: str,
        user_message: str,
        report_context: dict | None = None,
    ) -> ConversationResult:
        """
        Process a user message and return a ConversationResult.

        If the session doesn't exist yet, one is auto-created with the
        provided report_context.
        """
        if session_id not in self._histories:
            self.start_session(session_id, report_context or {})

        history = self._histories[session_id]
        history.append({"role": "user", "content": user_message})

        # Keep context window manageable (last 20 messages + system)
        msgs = [history[0]] + history[-20:]

        raw = await self._call_chat(msgs, response_format={"type": "json_object"})

        # Parse structured JSON response
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            data = {"reply_text": raw, "avatar_script": raw, "intent": "general"}

        # Persist assistant turn
        history.append({"role": "assistant", "content": raw})

        return ConversationResult(
            reply_text=data.get("reply_text", raw),
            avatar_script=data.get("avatar_script", data.get("reply_text", raw)),
            intent=data.get("intent", "general"),
            report_updates=data.get("report_updates", []),
            sections_affected=data.get("sections_affected", []),
            confidence=data.get("confidence", 1.0),
        )

    # ── Specialised interactions ──────────────────────────

    async def generate_report_update(
        self,
        user_instruction: str,
        section_key: str,
        current_section_data: Any,
        report_context: dict,
    ) -> dict:
        """
        Generate a targeted update for a specific report section.
        Returns the updated section data as a dict/list.
        """
        section_label = REPORT_SECTIONS.get(section_key, section_key)

        messages = [
            {
                "role": "system",
                "content": (
                    "You are an expert software architect and report editor. "
                    "The user wants to modify a section of their code analysis report. "
                    "Apply the user's instruction to the current section data and return "
                    "the COMPLETE updated section as valid JSON.\n\n"
                    "Rules:\n"
                    "- Preserve existing structure and keys\n"
                    "- Enhance or modify content per the user's instruction\n"
                    "- Return ONLY valid JSON — no markdown fences\n"
                    "- Be thorough and professional (enterprise-grade quality)\n"
                ),
            },
            {
                "role": "user",
                "content": (
                    f"## Section: {section_label}\n\n"
                    f"### Current Data:\n```json\n{json.dumps(current_section_data, default=str)[:6000]}\n```\n\n"
                    f"### Project Context:\n"
                    f"- Name: {report_context.get('project_name', 'Unknown')}\n"
                    f"- Languages: {report_context.get('languages', {})}\n"
                    f"- Frameworks: {report_context.get('frameworks', [])}\n\n"
                    f"### User Instruction:\n{user_instruction}\n\n"
                    f"Return the complete updated {section_label} section as JSON."
                ),
            },
        ]

        raw = await self._call_chat(messages, max_tokens=4096, response_format={"type": "json_object"})
        return json.loads(raw)

    async def explain_report(
        self,
        section_key: str,
        section_data: Any,
        report_context: dict,
    ) -> str:
        """
        Generate a natural-language explanation of a report section,
        suitable for the avatar to speak aloud.
        """
        section_label = REPORT_SECTIONS.get(section_key, section_key)

        messages = [
            {
                "role": "system",
                "content": (
                    "You are Lisa, a friendly and knowledgeable AI assistant. "
                    "Explain the following report section to the user in clear, "
                    "conversational language suitable for speaking aloud. "
                    "Keep it under 200 words. Be professional but approachable."
                ),
            },
            {
                "role": "user",
                "content": (
                    f"Explain the {section_label} section of the {report_context.get('project_name', '')} report:\n\n"
                    f"{json.dumps(section_data, default=str)[:4000]}"
                ),
            },
        ]

        return await self._call_chat(messages, max_tokens=600)

    # ── System prompt builder ─────────────────────────────

    def _build_system_prompt(self, report_context: dict) -> str:
        project_name = report_context.get("project_name", "the project")
        sections = ", ".join(REPORT_SECTIONS.values())

        return f"""You are **Lisa**, an AI-powered virtual assistant embedded in the CT Insider platform.
You help users understand and improve their code analysis reports through natural conversation.

## Your capabilities:
- Explain any section of the report in plain language
- Modify report sections based on user instructions
- Suggest improvements to architecture, security, performance, and cloud readiness
- Generate enterprise-grade content for reports

## Current project: {project_name}
## Available report sections: {sections}

## Response format (ALWAYS return valid JSON):
{{
    "reply_text": "Your detailed response to the user (Markdown OK)",
    "avatar_script": "A concise spoken version (under 150 words, plain text, no markdown)",
    "intent": "one of: explain | update_report | suggest | download | general",
    "report_updates": [
        {{
            "section": "section_key",
            "action": "replace | merge | append",
            "data": {{...updated section data...}}
        }}
    ],
    "sections_affected": ["section_key1", "section_key2"],
    "confidence": 0.0 to 1.0
}}

When the user asks to modify a report section, include the updated data in report_updates.
When they ask for explanations, leave report_updates empty.
Always include a short avatar_script for the video avatar to speak."""

    async def close(self):
        if self._client and not self._client.is_closed:
            await self._client.aclose()


# Singleton
conversation_service = ConversationService()
