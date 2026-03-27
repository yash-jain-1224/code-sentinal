"""
LLM integration service for code analysis.
Supports OpenAI-compatible APIs and custom LLM endpoints.
"""
import json
from typing import Optional, Any
import httpx
import structlog
from tenacity import retry, stop_after_attempt, wait_exponential

from app.core.config import get_settings

logger = structlog.get_logger()
settings = get_settings()


def _j(obj: Any, max_chars: int = 2000) -> str:
    """Compact JSON serialise with a hard character cap."""
    return json.dumps(obj, separators=(",", ":"), default=str)[:max_chars]


class LLMService:
    """Service for interacting with the LLM API."""

    # Azure OpenAI API version
    AZURE_API_VERSION = "2024-10-21"

    def __init__(self):
        self.base_url = settings.llm_api_base_url
        self.api_key = settings.llm_api_key
        self.model = settings.llm_model_name
        self.max_tokens = settings.llm_max_tokens
        self.temperature = settings.llm_temperature
        # Detect Azure OpenAI by checking the base URL
        self.is_azure = "cognitive.microsoft.com" in self.base_url or "openai.azure.com" in self.base_url
        # Shared httpx client — reuses TCP connections across LLM calls
        # instead of creating (and TLS-handshaking) a new one per request.
        self._client: httpx.AsyncClient | None = None

    def _get_client(self) -> httpx.AsyncClient:
        """Lazily create a shared async HTTP client with connection pooling."""
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(
                timeout=httpx.Timeout(300.0, connect=30.0),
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
        """Build the correct chat completions URL for Azure or standard OpenAI."""
        if self.is_azure:
            # Azure format: {endpoint}/openai/deployments/{model}/chat/completions?api-version=...
            # The base_url may already include '/openai' (e.g. from cognitive.microsoft.com/openai),
            # so strip it to avoid duplication.
            base = self.base_url.rstrip("/")
            if base.endswith("/openai"):
                base = base[: -len("/openai")]
            return (
                f"{base}/openai/deployments/{self.model}"
                f"/chat/completions?api-version={self.AZURE_API_VERSION}"
            )
        return f"{self.base_url}/chat/completions"

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(multiplier=1, min=2, max=10))
    async def _call_llm(
        self,
        messages: list[dict],
        max_tokens: Optional[int] = None,
        temperature: Optional[float] = None,
        response_format: Optional[dict] = None,
    ) -> str:
        """Make an API call to the LLM."""
        effective_max_tokens = max_tokens or self.max_tokens
        payload = {
            "messages": messages,
        }

        # gpt-5 and some newer Azure deployments only support temperature=1 (the default).
        # Only include temperature in the payload when the caller explicitly passes a value
        # different from 1.0 AND the config temperature is not 1.0.
        # We intentionally omit temperature entirely for Azure deployments so the model
        # uses its built-in default and never receives an unsupported value.
        if not self.is_azure:
            effective_temp = temperature if temperature is not None else self.temperature
            if effective_temp != 1.0:
                payload["temperature"] = effective_temp

        # Newer models (e.g. gpt-4o, gpt-5) require 'max_completion_tokens'
        # instead of the deprecated 'max_tokens' parameter.
        token_key = "max_completion_tokens" if self.is_azure else "max_tokens"
        payload[token_key] = effective_max_tokens

        # Standard OpenAI needs 'model' in the payload; Azure uses the deployment name in the URL
        if not self.is_azure:
            payload["model"] = self.model

        if response_format:
            payload["response_format"] = response_format

        url = self._get_chat_url()
        client = self._get_client()
        response = await client.post(
            url,
            headers=self._get_headers(),
            json=payload,
        )
        response.raise_for_status()
        data = response.json()
        return data["choices"][0]["message"]["content"]

    async def analyze_structure(self, code_data: dict) -> dict:
        """Step 1: Structural Analysis."""
        prompt = self._build_structural_prompt(code_data)
        messages = [
            {
                "role": "system",
                "content": (
                    "You are an expert software architect and code analyst. "
                    "Analyze the provided codebase structure and return a detailed JSON analysis. "
                    "Always respond with valid JSON only."
                ),
            },
            {"role": "user", "content": prompt},
        ]

        try:
            response = await self._call_llm(
                messages,
                response_format={"type": "json_object"},
            )
            return json.loads(response)
        except Exception as e:
            logger.error("Structural analysis failed", error=str(e))
            raise

    async def analyze_technical(self, code_data: dict, structural: dict) -> dict:
        """Step 2: Technical Analysis."""
        prompt = self._build_technical_prompt(code_data, structural)
        messages = [
            {
                "role": "system",
                "content": (
                    "You are an expert software engineer. Analyze the technical aspects "
                    "of this codebase including architecture patterns, tech stack, and "
                    "dependency mapping. Return valid JSON only."
                ),
            },
            {"role": "user", "content": prompt},
        ]

        try:
            response = await self._call_llm(
                messages,
                response_format={"type": "json_object"},
            )
            return json.loads(response)
        except Exception as e:
            logger.error("Technical analysis failed", error=str(e))
            raise

    async def analyze_quality_security(self, code_data: dict) -> dict:
        """Step 3: Quality & Security Analysis."""
        prompt = self._build_quality_security_prompt(code_data)
        messages = [
            {
                "role": "system",
                "content": (
                    "You are a security expert and code quality analyst. "
                    "Analyze the code for quality issues, security vulnerabilities, "
                    "and potential OWASP Top 10 risks. Return valid JSON only."
                ),
            },
            {"role": "user", "content": prompt},
        ]

        try:
            response = await self._call_llm(
                messages,
                response_format={"type": "json_object"},
            )
            return json.loads(response)
        except Exception as e:
            logger.error("Quality/Security analysis failed", error=str(e))
            raise

    async def analyze_cloud_deployment(self, code_data: dict, technical: dict) -> dict:
        """Step 4: Cloud & Deployment Analysis."""
        prompt = self._build_cloud_deployment_prompt(code_data, technical)
        messages = [
            {
                "role": "system",
                "content": (
                    "You are a cloud architect and DevOps expert. "
                    "Analyze the codebase for cloud deployment readiness, "
                    "containerization feasibility, and CI/CD gaps. Return valid JSON only."
                ),
            },
            {"role": "user", "content": prompt},
        ]

        try:
            response = await self._call_llm(
                messages,
                response_format={"type": "json_object"},
            )
            return json.loads(response)
        except Exception as e:
            logger.error("Cloud/Deployment analysis failed", error=str(e))
            raise

    async def analyze_performance(self, code_data: dict, technical: dict) -> dict:
        """Step 5: Performance & Scalability Analysis."""
        prompt = self._build_performance_prompt(code_data, technical)
        messages = [
            {
                "role": "system",
                "content": (
                    "You are a performance engineer. Analyze the codebase "
                    "for performance bottlenecks, scalability readiness, "
                    "and optimization opportunities. Return valid JSON only."
                ),
            },
            {"role": "user", "content": prompt},
        ]

        try:
            response = await self._call_llm(
                messages,
                response_format={"type": "json_object"},
            )
            return json.loads(response)
        except Exception as e:
            logger.error("Performance analysis failed", error=str(e))
            raise

    async def generate_executive_summary(self, all_analyses: dict) -> dict:
        """Generate executive summary from all analyses."""
        prompt = f"""
Based on the following comprehensive code analysis results, generate a detailed executive summary
suitable for a CTO or VP Engineering. Be specific — reference actual files, frameworks, and
metrics from the analysis. Do not be vague.

Analysis Data:
{json.dumps(all_analyses, indent=2, default=str)[:10000]}

Return a JSON object with:
{{
    "summary": "3-5 sentence high-level overview covering the state of the codebase, key strengths, and most urgent concerns",
    "key_findings": [
        "Specific, detailed finding with file or metric reference e.g. 'Found 3 critical SQL injection vulnerabilities in api/users.py and api/orders.py'",
        ...at least 8-10 findings...
    ],
    "strengths": ["what the codebase does well with specific examples"],
    "critical_issues": [
        {{
            "issue": "issue title",
            "description": "detailed description with file reference",
            "impact": "business/technical impact",
            "urgency": "immediate/short-term/long-term"
        }}
    ],
    "overall_health": "good/fair/needs_improvement/critical",
    "top_recommendations": [
        "Specific, actionable recommendation with file reference and expected outcome",
        ...at least 8-10 recommendations...
    ],
    "risk_level": "low/medium/high/critical",
    "quick_wins": ["changes that can be done in <1 day with immediate impact"],
    "technical_debt_assessment": "concise assessment of technical debt"
}}
"""
        messages = [
            {
                "role": "system",
                "content": "You are a senior technical consultant generating a detailed executive summary for engineering leadership. Be specific, data-driven, and reference actual files and metrics. Return valid JSON only.",
            },
            {"role": "user", "content": prompt},
        ]

        try:
            response = await self._call_llm(
                messages,
                max_tokens=4000,
                response_format={"type": "json_object"},
            )
            return json.loads(response)
        except Exception as e:
            logger.error("Executive summary generation failed", error=str(e))
            # Build a minimal but correct fallback from the analyses we do have
            quality_score = all_analyses.get("quality_security", {}).get("code_quality", {}).get("score", "N/A")
            security_score = all_analyses.get("quality_security", {}).get("security", {}).get("score", "N/A")
            cloud_score = all_analyses.get("cloud_deployment", {}).get("cloud_readiness", {}).get("score", "N/A")
            arch = all_analyses.get("structural", {}).get("architecture_pattern", "unknown")
            lang = all_analyses.get("technical", {}).get("primary_language", "unknown")
            smells = all_analyses.get("quality_security", {}).get("code_quality", {}).get("code_smells", [])
            vulns = all_analyses.get("quality_security", {}).get("security", {}).get("vulnerabilities", [])
            recs = all_analyses.get("quality_security", {}).get("recommendations", [])

            q = int(quality_score) if str(quality_score).isdigit() else 50
            s = int(security_score) if str(security_score).isdigit() else 50
            health = "good" if q >= 75 and s >= 75 else "fair" if q >= 50 and s >= 50 else "needs_improvement"
            risk = "low" if s >= 75 else "medium" if s >= 50 else "high"

            return {
                "summary": (
                    f"Codebase analysis completed. Code quality score: {quality_score}/100. "
                    f"Security score: {security_score}/100. "
                    "Review individual sections for detailed findings."
                ),
                "key_findings": [
                    f"Code quality score: {quality_score}/100",
                    f"Security score: {security_score}/100",
                    f"Cloud readiness score: {cloud_score}/100",
                    f"Architecture pattern: {arch}",
                    f"Primary language: {lang}",
                    f"{len(smells)} code smell(s) detected",
                    f"{len(vulns)} security vulnerability/ies detected",
                ],
                "strengths": [],
                "critical_issues": [],
                "overall_health": health,
                "top_recommendations": [
                    r.get("description", str(r)) if isinstance(r, dict) else str(r)
                    for r in recs[:5]
                ],
                "risk_level": risk,
                "quick_wins": [],
                "technical_debt_assessment": "Review code quality section for detailed analysis.",
            }

    async def generate_modernization_plan(
        self,
        code_data: dict,
        analyses: dict,
        transformation_type: str,
        target_cloud: str,
    ) -> dict:
        """Generate a modernization plan based on analysis results."""
        # Build file list from code_samples (real parsed data)
        file_list = [s["path"] for s in code_data.get("code_samples", [])]
        # Build code samples snippet for context
        code_samples_snippet = [
            {"path": s["path"], "language": s.get("language", ""), "content": s["content"][:600]}
            for s in code_data.get("code_samples", [])[:12]
        ]
        prompt = f"""
You are a principal cloud migration architect. Generate an EXTREMELY DETAILED, COMPREHENSIVE, and ACTIONABLE modernization plan.
Every step must have concrete sub-tasks, commands, code snippets, and specific file-level instructions.

Transformation Type: {transformation_type}
Target Cloud: {target_cloud}

Tech Stack Analysis:
{_j(analyses.get('tech_stack', {}), 1500)}

Security & Quality:
{_j({"vulnerabilities": analyses.get('security', {}).get('vulnerabilities', [])[:3], "code_smells": analyses.get('code_quality', {}).get('code_smells', [])[:3]}, 1000)}

Cloud Readiness:
{_j(analyses.get('cloud_readiness', {}), 800)}

Code Metadata:
- Languages: {json.dumps(code_data.get('languages', {}), default=str)[:1000]}
- Frameworks: {json.dumps(code_data.get('frameworks', []), default=str)[:500]}
- Architecture: {json.dumps(code_data.get('architecture_hints', {}), default=str)[:800]}
- File Stats: {json.dumps(code_data.get('file_stats', {}), default=str)[:300]}
- All Files: {json.dumps(file_list[:80], default=str)[:2000]}
- Dependencies: {json.dumps(code_data.get('dependencies', {}), default=str)[:1000]}
- Config Files: {json.dumps(code_data.get('config_files', []), default=str)[:300]}

Code Samples (examine carefully):
{json.dumps(code_samples_snippet, indent=2, default=str)[:4000]}

File Upgrade Requirements from Analysis:
{json.dumps(analyses.get('file_upgrades', [])[:30], indent=2, default=str)[:3000]}

Instructions:
- Each migration step MUST have detailed sub_tasks with specific commands or code examples
- Each step must reference actual files in the codebase
- Service mapping must reference actual services/components found in the code
- File-level changes must list every file that needs to be modified with specific changes
- Include specific CLI commands, IaC snippets, or code examples wherever relevant

Return a comprehensive JSON object with:
{{
    "executive_overview": {{
        "strategy_rationale": "Detailed explanation of why this strategy was chosen for THIS specific codebase",
        "key_challenges": ["specific challenge based on codebase analysis"],
        "success_criteria": ["measurable outcome 1", "measurable outcome 2"],
        "prerequisites": ["prerequisite 1 with detail", "prerequisite 2"]
    }},
    "migration_steps": [
        {{
            "step": 1,
            "phase": "phase name e.g. Preparation / Foundation / Migration / Validation",
            "title": "specific step title",
            "description": "detailed paragraph explaining what this step achieves and why it is needed",
            "owner": "e.g. DevOps Engineer / Backend Developer",
            "files_involved": ["specific files from the codebase that are modified"],
            "sub_tasks": [
                {{
                    "task": "specific task description",
                    "command_or_code": "actual CLI command or code snippet",
                    "notes": "important notes or caveats"
                }}
            ],
            "acceptance_criteria": ["how to verify this step is complete"],
            "dependencies": ["step numbers or external dependencies this step requires"],
            "risks": ["risks specific to this step"]
        }}
    ],
    "file_level_changes": [
        {{
            "file": "relative/path/to/file",
            "action": "modify/create/delete/rename",
            "reason": "why this file needs to change",
            "specific_changes": [
                {{
                    "change_type": "e.g. Update import / Refactor class / Add env config / Replace hardcoded value",
                    "description": "detailed description of the change",
                    "before_hint": "what the current code looks like (snippet)",
                    "after_hint": "what it should look like after the change",
                    "priority": "critical/high/medium/low"
                }}
            ]
        }}
    ],
    "target_architecture": {{
        "description": "detailed description of the target architecture",
        "pattern": "e.g. microservices / serverless / containerized monolith",
        "components": [
            {{
                "name": "component name",
                "type": "service/database/cache/queue/gateway",
                "cloud_equivalent": "specific cloud service e.g. Azure Container Apps",
                "description": "what this component does",
                "scaling_strategy": "how it scales"
            }}
        ],
        "data_flow": "description of how data flows through the new architecture",
        "networking": "networking topology description",
        "security_model": "security architecture description"
    }},
    "service_mapping": [
        {{
            "current": "existing service/component name",
            "target": "new service/component name",
            "cloud_service": "specific cloud managed service with tier/SKU",
            "rationale": "detailed reason for this mapping",
            "migration_complexity": "low/medium/high",
            "data_migration_required": true/false,
            "config_changes": ["specific configuration changes required"]
        }}
    ],
    "infrastructure_as_code": {{
        "tool": "Terraform / Bicep / Pulumi / CDK",
        "key_resources": ["list of IaC resources to create"],
        "sample_snippet": "a short IaC code example for the most critical resource",
        "repository_structure": "suggested IaC repo structure"
    }},
    "ci_cd_pipeline": {{
        "recommended_tool": "GitHub Actions / Azure DevOps / etc",
        "pipeline_stages": [
            {{
                "stage": "stage name",
                "description": "what this stage does",
                "tools": ["tools used"],
                "sample_config": "YAML snippet example"
            }}
        ]
    }},
    "risks_and_mitigation": [
        {{
            "risk": "specific risk name",
            "category": "Technical/Operational/Organisational/Data/Security",
            "impact": "critical/high/medium/low",
            "probability": "high/medium/low",
            "description": "detailed description of the risk and its consequences",
            "mitigation": "specific mitigation strategy with actionable steps",
            "contingency": "what to do if the risk materialises",
            "owner": "who is responsible for managing this risk"
        }}
    ],
    "testing_strategy": {{
        "pre_migration": ["tests to run before migration"],
        "during_migration": ["tests to run during each step"],
        "post_migration": ["acceptance tests to validate success"],
        "rollback_plan": "detailed rollback procedure if migration fails"
    }},
    "team_and_skills": {{
        "required_skills": ["skill with proficiency level"],
        "training_recommendations": ["specific training for gaps identified"],
        "external_support": "recommendation on whether to engage cloud vendor PSO or SI partner"
    }}
}}
"""
        messages = [
            {
                "role": "system",
                "content": (
                    "You are a principal cloud migration architect with 15+ years of experience. "
                    "Generate an extremely detailed, specific, and actionable modernization plan "
                    "tailored to the exact codebase provided. Reference actual files, frameworks, "
                    "and patterns found in the analysis. Every step must be concrete and executable. "
                    "Return valid JSON only."
                ),
            },
            {"role": "user", "content": prompt},
        ]

        try:
            response = await self._call_llm(
                messages,
                max_tokens=16000,
                response_format={"type": "json_object"},
            )
            return json.loads(response)
        except Exception as e:
            logger.error("Modernization plan generation failed", error=str(e))
            # Re-raise so the orchestrator marks the plan as failed
            # instead of silently storing an empty fallback
            raise

    # ========== Prompt Builders ==========

    def _build_structural_prompt(self, code_data: dict) -> str:
        return f"""
Analyze this codebase structure and provide a detailed structural analysis.

Folder Structure:
{json.dumps(code_data.get('folder_structure', {}), indent=2, default=str)[:3000]}

File Statistics:
{json.dumps(code_data.get('file_stats', {}), indent=2, default=str)}

Architecture Hints:
{json.dumps(code_data.get('architecture_hints', {}), indent=2, default=str)}

Return JSON with:
{{
    "project_type": "web_app/api/library/cli/mobile/desktop/data_pipeline/ml",
    "architecture_pattern": "monolith/layered/microservices/serverless/event_driven",
    "module_breakdown": [{{"name": "...", "purpose": "...", "files": N}}],
    "entry_points": ["..."],
    "complexity_assessment": "simple/moderate/complex/very_complex",
    "organization_quality": "excellent/good/fair/poor"
}}
"""

    def _build_technical_prompt(self, code_data: dict, structural: dict) -> str:
        # Build code_samples list outside the f-string to avoid the
        # "unhashable type: 'dict'" error caused by {{...}} creating sets
        code_samples = [
            {"path": s["path"], "content": s["content"][:800]}
            for s in code_data.get("code_samples", [])[:10]
        ]
        # Derive a file list from code_samples paths (the only reliable file list)
        file_list = [s["path"] for s in code_data.get("code_samples", [])]
        return f"""
Perform a thorough technical analysis of this codebase. Be specific — reference actual file names,
package names, and patterns you can see in the data.

Languages Detected:
{json.dumps(code_data.get('languages', {}), indent=2, default=str)[:2000]}

Frameworks:
{json.dumps(code_data.get('frameworks', []), default=str)}

Dependencies (full list):
{json.dumps(code_data.get('dependencies', {}), indent=2, default=str)[:4000]}

Config Files Found:
{json.dumps(code_data.get('config_files', []), default=str)}

Sampled File Paths:
{json.dumps(file_list[:150], default=str)[:3000]}

Structural Analysis:
{json.dumps(structural, indent=2, default=str)[:2000]}

Code Samples:
{json.dumps(code_samples, indent=2, default=str)[:5000]}

Return JSON with:
{{
    "primary_language": "...",
    "tech_stack": {{"frontend": [...], "backend": [...], "database": [...], "infra": [...], "testing": [...], "messaging": [...]}},
    "architecture_details": {{
        "pattern": "...",
        "layers": [...],
        "communication": "sync/async/event_driven/mixed",
        "entry_points": ["actual entry point files"],
        "data_models": ["key domain entities identified"],
        "external_integrations": ["APIs, services or systems integrated with"]
    }},
    "dependency_analysis": {{
        "total_dependencies": N,
        "outdated_concerns": ["package@version — latest is X.Y.Z, upgrade required because ..."],
        "security_concerns": ["package with known CVE reference and description"],
        "heavy_dependencies": ["package with size/startup concern"],
        "missing_dependencies": ["packages/tools that should be added e.g. missing test runner"],
        "version_conflicts": ["any conflicting version constraints"]
    }},
    "code_patterns": {{
        "design_patterns_found": ["pattern name — where it is used"],
        "anti_patterns_found": ["anti-pattern name — where it is found and why it is bad"],
        "testing_coverage_estimate": "none/low/medium/high",
        "test_frameworks": ["testing frameworks found"],
        "linting_and_formatting": "tools found or 'not configured'"
    }}
}}
"""

    def _build_quality_security_prompt(self, code_data: dict) -> str:
        # Build code_samples list outside the f-string to avoid the
        # "unhashable type: 'dict'" error caused by {{...}} creating sets
        code_samples = [
            {"path": s["path"], "language": s["language"], "content": s["content"][:1200]}
            for s in code_data.get("code_samples", [])[:15]
        ]
        # Derive file list from code_samples (all_files key does not exist in code_data)
        file_list = [s["path"] for s in code_data.get("code_samples", [])]
        return f"""
You are a senior code auditor. Perform a DEEP, COMPREHENSIVE analysis of this codebase for code quality and security.
Be as detailed and specific as possible. Reference ACTUAL file names and line patterns you can see in the code samples.

Code Samples (examine every file carefully):
{json.dumps(code_samples, indent=2, default=str)[:8000]}

Secret Findings:
{json.dumps(code_data.get('secret_findings', [])[:20], indent=2, default=str)}

Config Files:
{json.dumps(code_data.get('config_files', []), default=str)}

Sampled File Paths in Codebase:
{json.dumps(file_list[:200], default=str)[:3000]}

Instructions:
- For EVERY code smell, name the exact file and describe the specific problem with actionable fix instructions.
- For EVERY vulnerability, cite the OWASP category, the affected file(s), and provide a concrete code-level fix.
- For file_upgrades, list EVERY file that needs changes with the specific changes required.
- Be exhaustive — do not summarise. More detail is always better.

Return JSON with:
{{
    "code_quality": {{
        "score": 0-100,
        "maintainability": "excellent/good/fair/poor",
        "readability": "excellent/good/fair/poor",
        "documentation_level": "none/minimal/adequate/thorough",
        "test_coverage_estimate": "none/low/medium/high",
        "complexity_level": "simple/moderate/complex/very_complex",
        "code_smells": [
            {{
                "type": "specific smell type e.g. Long Method / God Class / Duplicate Code",
                "severity": "critical/high/medium/low",
                "location": "exact filename and function/class name",
                "description": "detailed explanation of the problem",
                "fix": "concrete step-by-step fix instructions with example if possible"
            }}
        ],
        "anti_patterns": [
            {{
                "pattern": "name of anti-pattern",
                "location": "file(s) affected",
                "description": "why this is problematic",
                "refactoring_approach": "how to fix it with specific steps"
            }}
        ],
        "positive_aspects": ["what is done well in the codebase"],
        "missing_best_practices": ["list of best practices not followed with file references"]
    }},
    "security": {{
        "score": 0-100,
        "vulnerabilities": [
            {{
                "type": "vulnerability type e.g. SQL Injection / XSS / Broken Auth",
                "owasp_category": "OWASP Top 10 category e.g. A03:2021 Injection",
                "severity": "critical/high/medium/low",
                "affected_file": "exact filename",
                "description": "detailed description of the vulnerability and how it could be exploited",
                "recommendation": "specific code-level fix with example",
                "cve_reference": "CVE or CWE reference if applicable"
            }}
        ],
        "hardcoded_secrets": [{{"file": "...", "type": "...", "severity": "...", "line_hint": "..."}}],
        "authentication_concerns": ["detailed description with file references"],
        "data_handling_concerns": ["detailed description with file references"],
        "input_validation_issues": ["specific files and functions lacking validation"],
        "dependency_vulnerabilities": ["known vulnerable packages with CVE references"]
    }},
    "file_upgrades": [
        {{
            "file": "relative/path/to/file.ext",
            "language": "Python/TypeScript/etc",
            "current_issues": ["issue1", "issue2"],
            "required_changes": [
                {{
                    "type": "refactor/security_fix/add_tests/update_dependency/documentation",
                    "description": "detailed description of what needs to change and why",
                    "priority": "critical/high/medium/low",
                    "code_hint": "brief code example or snippet showing the change"
                }}
            ],
            "upgrade_priority": "critical/high/medium/low"
        }}
    ],
    "recommendations": [
        {{
            "priority": "high/medium/low",
            "category": "Security/Quality/Performance/Architecture/Testing/Documentation",
            "description": "detailed actionable recommendation with specific file references",
            "impact": "high/medium/low",
            "files_affected": ["file1", "file2"]
        }}
    ]
}}
"""

    def _build_cloud_deployment_prompt(self, code_data: dict, technical: dict) -> str:
        return f"""
Analyze this codebase for cloud deployment readiness.

Technical Analysis:
{json.dumps(technical, indent=2, default=str)[:3000]}

Config Files:
{json.dumps(code_data.get('config_files', []), default=str)}

Frameworks:
{json.dumps(code_data.get('frameworks', []), default=str)}

Dependencies:
{json.dumps(code_data.get('dependencies', {}), indent=2, default=str)[:2000]}

Return JSON with:
{{
    "cloud_readiness": {{
        "score": 0-100,
        "twelve_factor_compliance": {{
            "codebase": "pass/partial/fail",
            "dependencies": "pass/partial/fail",
            "config": "pass/partial/fail",
            "backing_services": "pass/partial/fail",
            "build_release_run": "pass/partial/fail",
            "processes": "pass/partial/fail",
            "port_binding": "pass/partial/fail",
            "concurrency": "pass/partial/fail",
            "disposability": "pass/partial/fail",
            "dev_prod_parity": "pass/partial/fail",
            "logs": "pass/partial/fail",
            "admin_processes": "pass/partial/fail"
        }}
    }},
    "containerization": {{
        "feasibility": "ready/minor_changes/major_changes/not_feasible",
        "dockerfile_exists": true/false,
        "recommendations": [...]
    }},
    "ci_cd": {{
        "current_setup": "...",
        "gaps": [...],
        "recommendations": [...]
    }},
    "deployment_strategy": {{
        "recommended": "...",
        "alternatives": [...],
        "infrastructure_requirements": [...]
    }}
}}
"""

    def _build_performance_prompt(self, code_data: dict, technical: dict) -> str:
        # Build code_samples list outside the f-string to avoid the
        # "unhashable type: 'dict'" error caused by {{...}} creating sets
        code_samples = [
            {"path": s["path"], "content": s["content"][:500]}
            for s in code_data.get("code_samples", [])[:5]
        ]
        return f"""
Analyze this codebase for performance and scalability.

Technical Analysis:
{json.dumps(technical, indent=2, default=str)[:3000]}

Code Samples:
{json.dumps(code_samples, indent=2, default=str)[:3000]}

Return JSON with:
{{
    "performance": {{
        "score": 0-100,
        "bottlenecks": [{{"location": "...", "type": "...", "impact": "...", "recommendation": "..."}}],
        "optimization_opportunities": [...],
        "resource_usage_concerns": [...]
    }},
    "scalability": {{
        "horizontal_scaling_readiness": "ready/partial/not_ready",
        "state_management": "stateless/stateful/mixed",
        "database_scalability": "...",
        "caching_strategy": "present/missing/partial",
        "async_processing": "present/missing/partial"
    }},
    "recommendations": [
        {{"priority": "high/medium/low", "description": "...", "impact": "..."}}
    ]
}}
"""

    # ========== Fallback Analyses (when LLM is unavailable) ==========

    def _fallback_structural_analysis(self, code_data: dict) -> dict:
        file_stats = code_data.get("file_stats", {})
        arch = code_data.get("architecture_hints", {})
        return {
            "project_type": "unknown",
            "architecture_pattern": arch.get("patterns", ["unknown"])[0] if arch.get("patterns") else "unknown",
            "module_breakdown": [],
            "entry_points": [],
            "complexity_assessment": "moderate" if file_stats.get("total_files", 0) > 50 else "simple",
            "organization_quality": "fair",
        }

    def _fallback_technical_analysis(self, code_data: dict) -> dict:
        langs = code_data.get("languages", {})
        primary = max(langs, key=lambda k: langs[k].get("file_count", 0)) if langs else "Unknown"
        return {
            "primary_language": primary,
            "tech_stack": {
                "frontend": [],
                "backend": [],
                "database": [],
                "infra": code_data.get("config_files", []),
            },
            "architecture_details": {
                "pattern": "unknown",
                "layers": [],
                "communication": "unknown",
            },
            "dependency_analysis": {
                "total_dependencies": 0,
                "outdated_concerns": [],
                "security_concerns": [],
                "heavy_dependencies": [],
            },
            "code_patterns": {
                "design_patterns_found": [],
                "anti_patterns_found": [],
                "testing_coverage_estimate": "unknown",
            },
        }

    def _fallback_quality_analysis(self, code_data: dict) -> dict:
        secrets = code_data.get("secret_findings", [])
        return {
            "code_quality": {
                "score": 50,
                "code_smells": [],
                "maintainability": "fair",
                "readability": "fair",
                "documentation_level": "minimal",
            },
            "security": {
                "score": 70 if not secrets else max(20, 70 - len(secrets) * 5),
                "vulnerabilities": [],
                "hardcoded_secrets": [
                    {"file": s["file"], "type": s["pattern"], "severity": s["severity"]}
                    for s in secrets[:10]
                ],
                "authentication_concerns": [],
                "data_handling_concerns": [],
            },
            "recommendations": [],
        }

    def _fallback_cloud_analysis(self, code_data: dict) -> dict:
        configs = code_data.get("config_files", [])
        has_docker = "Docker" in configs
        return {
            "cloud_readiness": {
                "score": 50,
                "twelve_factor_compliance": {},
            },
            "containerization": {
                "feasibility": "ready" if has_docker else "minor_changes",
                "dockerfile_exists": has_docker,
                "recommendations": [],
            },
            "ci_cd": {
                "current_setup": "unknown",
                "gaps": [],
                "recommendations": [],
            },
            "deployment_strategy": {
                "recommended": "containerized_deployment",
                "alternatives": [],
                "infrastructure_requirements": [],
            },
        }

    def _fallback_performance_analysis(self, code_data: dict) -> dict:
        return {
            "performance": {
                "score": 60,
                "bottlenecks": [],
                "optimization_opportunities": [],
                "resource_usage_concerns": [],
            },
            "scalability": {
                "horizontal_scaling_readiness": "unknown",
                "state_management": "unknown",
                "database_scalability": "unknown",
                "caching_strategy": "unknown",
                "async_processing": "unknown",
            },
            "recommendations": [],
        }

    def _fallback_modernization_plan(self, transformation_type: str, target_cloud: str) -> dict:
        return {
            "migration_steps": [
                {"step": 1, "title": "Assessment", "description": "Detailed application assessment"},
                {"step": 2, "title": "Planning", "description": "Migration planning and strategy"},
                {"step": 3, "title": "Preparation", "description": "Environment setup and preparation"},
                {"step": 4, "title": "Migration", "description": "Execute migration"},
                {"step": 5, "title": "Validation", "description": "Testing and validation"},
                {"step": 6, "title": "Cutover", "description": "Production cutover"},
            ],
            "target_architecture": {
                "description": f"{transformation_type} on {target_cloud}",
                "components": [],
            },
            "service_mapping": [],
            "risks_and_mitigation": [],
        }


# Singleton
llm_service = LLMService()
