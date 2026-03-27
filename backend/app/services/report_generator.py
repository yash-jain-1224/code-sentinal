"""
Report generation service.
Generates enterprise-grade HTML, Markdown, and PDF-optimized reports
with a comprehensive 22-section template for code assessment & modernisation.
"""
import json
import html as html_mod
from typing import Any
from datetime import datetime, timezone
import structlog

logger = structlog.get_logger()

# ─── Utility helpers ─────────────────────────────────────

def _safe(val: Any, default: str = "N/A") -> str:
    if val is None:
        return default
    if isinstance(val, (list, dict)):
        return json.dumps(val, default=str)
    return str(val)


def _esc(val: Any, default: str = "N/A") -> str:
    return html_mod.escape(_safe(val, default))


def _fmt_num(val: Any, default: str = "N/A") -> str:
    if val is None:
        return default
    try:
        return f"{int(val):,}"
    except (ValueError, TypeError):
        return str(val)


def _score_class(score: Any) -> str:
    if isinstance(score, (int, float)):
        if score >= 70:
            return "good"
        if score >= 40:
            return "fair"
        return "poor"
    return ""


def _severity_class(sev: str) -> str:
    sev = (sev or "medium").lower()
    return {"critical": "critical", "high": "high", "medium": "medium", "low": "low"}.get(sev, "medium")


# ═══════════════════════════════════════════════════════════
# CSS shared between analysis and modernization reports
# ═══════════════════════════════════════════════════════════

REPORT_CSS = """
:root {
    --primary: #3b82f6;
    --primary-dark: #1d4ed8;
    --primary-light: #dbeafe;
    --accent: #8b5cf6;
    --success: #10b981;
    --success-bg: #ecfdf5;
    --warning: #f59e0b;
    --warning-bg: #fffbeb;
    --danger: #ef4444;
    --danger-bg: #fef2f2;
    --info: #06b6d4;
    --info-bg: #ecfeff;
    --gray-50: #f9fafb;
    --gray-100: #f3f4f6;
    --gray-200: #e5e7eb;
    --gray-300: #d1d5db;
    --gray-400: #9ca3af;
    --gray-500: #6b7280;
    --gray-600: #4b5563;
    --gray-700: #374151;
    --gray-800: #1f2937;
    --gray-900: #111827;
}
*, *::before, *::after { margin: 0; padding: 0; box-sizing: border-box; }
body {
    font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, 'Helvetica Neue', sans-serif;
    font-size: 15px;
    line-height: 1.7;
    color: var(--gray-800);
    background: var(--gray-50);
}
.container { max-width: 1200px; margin: 0 auto; padding: 2rem; }
a { color: var(--primary); text-decoration: none; }
a:hover { text-decoration: underline; }

/* Cover / Header */
.cover {
    background: linear-gradient(135deg, var(--primary-dark) 0%, var(--accent) 100%);
    color: #fff;
    padding: 3.5rem 2.5rem;
    border-radius: 16px;
    margin-bottom: 2.5rem;
    position: relative;
    overflow: hidden;
}
.cover::after {
    content: '';
    position: absolute;
    top: -50%; right: -30%;
    width: 600px; height: 600px;
    background: rgba(255,255,255,0.04);
    border-radius: 50%;
}
.cover h1 { font-size: 2rem; font-weight: 700; letter-spacing: -0.02em; margin-bottom: 0.4rem; position: relative; z-index: 1; }
.cover .subtitle { font-size: 1.15rem; opacity: 0.92; margin-bottom: 1.2rem; position: relative; z-index: 1; }
.cover .meta { font-size: 0.85rem; opacity: 0.75; position: relative; z-index: 1; }
.cover .meta span { margin-right: 1.5rem; }

/* Score Cards */
.scores { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 1.25rem; margin-bottom: 2.5rem; }
.score-card {
    background: #fff; border-radius: 14px; padding: 1.5rem; text-align: center;
    box-shadow: 0 1px 3px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.06);
    border: 1px solid var(--gray-100);
}
.score-card .label { color: var(--gray-500); font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.06em; font-weight: 600; }
.score-card .value { font-size: 2.6rem; font-weight: 800; margin: 0.3rem 0; line-height: 1.1; }
.score-card .value.good { color: var(--success); }
.score-card .value.fair { color: var(--warning); }
.score-card .value.poor { color: var(--danger); }
.score-card .desc { font-size: 0.78rem; color: var(--gray-400); }

/* Sections */
.section {
    background: #fff; border-radius: 14px; padding: 2rem 2.25rem; margin-bottom: 1.75rem;
    box-shadow: 0 1px 3px rgba(0,0,0,0.08); border: 1px solid var(--gray-100);
    page-break-inside: avoid;
}
.section h2 {
    font-size: 1.35rem; font-weight: 700; margin-bottom: 1rem; padding-bottom: 0.6rem;
    border-bottom: 2px solid var(--gray-100); color: var(--gray-900);
    display: flex; align-items: center; gap: 0.5rem;
}
.section h3 { font-size: 1.05rem; font-weight: 600; margin: 1.5rem 0 0.6rem; color: var(--gray-700); }
.section h4 { font-size: 0.92rem; font-weight: 600; margin: 1.25rem 0 0.5rem; color: var(--gray-600); }
.section p, .section li { font-size: 0.93rem; color: var(--gray-700); }
.section ul, .section ol { padding-left: 1.5rem; margin: 0.5rem 0; }
.section li { margin-bottom: 0.35rem; }

/* Tables */
table { width: 100%; border-collapse: collapse; margin: 1rem 0; font-size: 0.9rem; }
th, td { padding: 0.65rem 1rem; text-align: left; border-bottom: 1px solid var(--gray-200); }
th { background: var(--gray-50); font-weight: 600; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--gray-500); }
tr:hover { background: var(--gray-50); }

/* Badges */
.badge { display: inline-block; padding: 0.2rem 0.65rem; border-radius: 9999px; font-size: 0.72rem; font-weight: 600; letter-spacing: 0.03em; }
.badge-critical { background: var(--danger-bg); color: var(--danger); }
.badge-high { background: #fff7ed; color: #ea580c; }
.badge-medium { background: var(--warning-bg); color: var(--warning); }
.badge-low { background: var(--success-bg); color: var(--success); }
.badge-info { background: var(--primary-light); color: var(--primary); }
.badge-pass { background: var(--success-bg); color: var(--success); }
.badge-partial { background: var(--warning-bg); color: var(--warning); }
.badge-fail { background: var(--danger-bg); color: var(--danger); }

/* Finding cards */
.finding {
    padding: 1rem 1.25rem; border-left: 4px solid var(--gray-300);
    margin: 0.6rem 0; background: var(--gray-50); border-radius: 0 10px 10px 0;
}
.finding.critical { border-left-color: var(--danger); background: #fef2f2; }
.finding.high { border-left-color: #ea580c; background: #fff7ed; }
.finding.medium { border-left-color: var(--warning); background: #fffbeb; }
.finding.low { border-left-color: var(--success); background: #ecfdf5; }
.finding .title { font-weight: 600; margin-bottom: 0.2rem; font-size: 0.93rem; }
.finding .desc { font-size: 0.87rem; color: var(--gray-600); line-height: 1.55; }

/* Grids */
.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 1.25rem; }
.grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 1.25rem; }
.grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1rem; }

/* Callout / Info box */
.callout { padding: 1rem 1.25rem; border-radius: 10px; margin: 1rem 0; font-size: 0.9rem; line-height: 1.6; }
.callout-info { background: var(--info-bg); border-left: 4px solid var(--info); }
.callout-warning { background: var(--warning-bg); border-left: 4px solid var(--warning); }
.callout-danger { background: var(--danger-bg); border-left: 4px solid var(--danger); }
.callout-success { background: var(--success-bg); border-left: 4px solid var(--success); }

/* Recommendation card */
.rec-card {
    display: flex; gap: 1rem; padding: 1rem 1.25rem; margin: 0.5rem 0;
    background: var(--gray-50); border-radius: 10px; border: 1px solid var(--gray-200);
}
.rec-card .priority { min-width: 60px; text-align: center; padding-top: 0.2rem; }
.rec-card .content { flex: 1; }
.rec-card .content strong { font-size: 0.93rem; }
.rec-card .content p { font-size: 0.87rem; color: var(--gray-600); margin-top: 0.2rem; }
.rec-card .meta { font-size: 0.78rem; color: var(--gray-400); margin-top: 0.3rem; }

/* Progress / bar */
.progress-bar { height: 8px; background: var(--gray-200); border-radius: 4px; overflow: hidden; margin: 0.5rem 0; }
.progress-bar .fill { height: 100%; border-radius: 4px; }
.progress-bar .fill.good { background: var(--success); }
.progress-bar .fill.fair { background: var(--warning); }
.progress-bar .fill.poor { background: var(--danger); }

/* Step (migration) */
.step {
    display: flex; gap: 1rem; padding: 1rem 1.25rem;
    margin: 0.6rem 0; background: var(--gray-50); border-radius: 10px;
    border-left: 4px solid var(--accent);
}
.step-number {
    min-width: 40px; height: 40px; background: var(--accent); color: #fff;
    border-radius: 50%; display: flex; align-items: center;
    justify-content: center; font-weight: 700; font-size: 0.95rem;
}

/* Risk card */
.risk {
    padding: 1rem 1.25rem; margin: 0.5rem 0;
    background: #fef2f2; border-radius: 10px; border-left: 4px solid var(--danger);
}
.risk strong { font-size: 0.93rem; }
.risk p { font-size: 0.87rem; color: var(--gray-600); }

/* TOC */
.toc { columns: 2; column-gap: 2rem; list-style: none; padding-left: 0; margin: 0; }
.toc li { break-inside: avoid; margin-bottom: 0.5rem; font-size: 0.9rem; }

/* Footer */
.footer {
    text-align: center; padding: 2.5rem 1rem; color: var(--gray-400); font-size: 0.82rem;
    border-top: 1px solid var(--gray-200); margin-top: 1rem;
}

/* Responsive */
@media (max-width: 768px) {
    .grid-2, .grid-3, .grid-4 { grid-template-columns: 1fr; }
    .scores { grid-template-columns: 1fr 1fr; }
    .toc { columns: 1; list-style: none; padding-left: 0; }
    .cover { padding: 2rem 1.5rem; }
    .section { padding: 1.5rem; }
}

/* Print / PDF optimised */
@media print {
    body { background: #fff; font-size: 12px; }
    .container { max-width: 100%; padding: 0; }
    .cover { border-radius: 0; page-break-after: always; }
    .section { box-shadow: none; border: 1px solid var(--gray-200); break-inside: avoid; }
    .scores { break-inside: avoid; }
    .no-print { display: none !important; }
    a { color: var(--gray-800); text-decoration: none; }
    table { font-size: 11px; }
}
"""


# ═══════════════════════════════════════════════════════════
# Main Report Generator class
# ═══════════════════════════════════════════════════════════

class ReportGenerator:
    """Generates enterprise-grade reports in HTML and Markdown."""

    _SECTION_TITLES = [
        ("1", "Executive Summary"),
        ("2", "Table of Contents"),
        ("3", "Project Overview & Scope"),
        ("4", "Codebase Statistics"),
        ("5", "Technology Stack Analysis"),
        ("6", "Architecture Assessment"),
        ("7", "Code Quality Analysis"),
        ("7a", "File-Level Upgrade Requirements"),
        ("8", "Security Assessment"),
        ("9", "Performance & Scalability"),
        ("10", "Cloud Readiness Assessment"),
        ("11", "12-Factor App Compliance"),
        ("12", "Dependency Analysis"),
        ("13", "CI/CD & DevOps Assessment"),
        ("14", "Containerization Readiness"),
        ("15", "Testing & QA Assessment"),
        ("16", "Documentation Assessment"),
        ("17", "Deployment Strategy"),
        ("18", "Modernization Recommendations"),
        ("19", "Risk Assessment"),
        ("20", "Effort & Cost Estimation"),
        ("21", "Prioritised Action Plan"),
        ("22", "Appendix"),
    ]

    # ─── PUBLIC: generate_html_report ──────────────────────

    def generate_html_report(self, data: dict) -> str:
        """Generate the full 22-section enterprise HTML report."""
        project_name = data.get("project_name", "Unknown Project")
        now = datetime.now(timezone.utc)

        exec_summary = data.get("executive_summary") or {}
        tech_stack = data.get("tech_stack") or {}
        security = data.get("security_findings") or {}
        quality = data.get("code_quality") or {}
        cloud = data.get("cloud_readiness") or {}
        deployment = data.get("deployment_strategy") or {}
        recommendations = data.get("recommendations") or []
        performance = data.get("performance") or {}
        file_stats = data.get("file_stats") or {}
        languages = data.get("languages") or {}
        frameworks = data.get("frameworks") or []
        structural = data.get("structural") or {}

        quality_score = quality.get("score", "N/A")
        security_score = security.get("score", "N/A")
        cloud_readiness_inner = cloud.get("cloud_readiness", cloud)
        cloud_score = cloud_readiness_inner.get("score", "N/A") if isinstance(cloud_readiness_inner, dict) else "N/A"
        perf_score = performance.get("performance", {}).get("score", performance.get("score", "N/A"))

        file_upgrades = data.get("file_upgrades") or []
        quick_wins = exec_summary.get("quick_wins") or []
        critical_issues = exec_summary.get("critical_issues") or []
        strengths = exec_summary.get("strengths") or []

        sections_html = "".join([
            self._section_exec_summary(exec_summary),
            self._section_toc(),
            self._section_project_overview(data, file_stats, now),
            self._section_codebase_stats(file_stats, languages),
            self._section_tech_stack(tech_stack, languages, frameworks),
            self._section_architecture(tech_stack, structural),
            self._section_code_quality(quality),
            self._section_file_upgrades(file_upgrades),
            self._section_security(security),
            self._section_performance(performance),
            self._section_cloud_readiness(cloud),
            self._section_twelve_factor(cloud),
            self._section_dependency_analysis(tech_stack),
            self._section_cicd(cloud),
            self._section_containerization(cloud),
            self._section_testing(tech_stack, quality),
            self._section_documentation(quality, tech_stack),
            self._section_deployment(deployment),
            self._section_modernization_recs(recommendations, exec_summary),
            self._section_risk_assessment(exec_summary, security, quality, performance),
            self._section_effort_estimation(exec_summary, recommendations),
            self._section_action_plan(recommendations),
            self._section_appendix(data),
        ])

        html = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Enterprise Assessment Report – {_esc(project_name)}</title>
    <style>{REPORT_CSS}</style>
</head>
<body>
<div class="container">

    <div class="cover">
        <h1>📊 Enterprise Code Assessment Report</h1>
        <div class="subtitle">{_esc(project_name)}</div>
        <div class="meta">
            <span>Generated: {now.strftime("%B %d, %Y at %H:%M UTC")}</span>
            <span>Files: {_fmt_num(file_stats.get('total_files'))}</span>
            <span>Lines: {_fmt_num(file_stats.get('total_lines'))}</span>
            <span>Languages: {len(languages)}</span>
        </div>
    </div>

    <div class="scores">
        <div class="score-card">
            <div class="label">Code Quality</div>
            <div class="value {_score_class(quality_score)}">{quality_score}</div>
            <div class="desc">out of 100</div>
        </div>
        <div class="score-card">
            <div class="label">Security</div>
            <div class="value {_score_class(security_score)}">{security_score}</div>
            <div class="desc">out of 100</div>
        </div>
        <div class="score-card">
            <div class="label">Cloud Readiness</div>
            <div class="value {_score_class(cloud_score)}">{cloud_score}</div>
            <div class="desc">out of 100</div>
        </div>
        <div class="score-card">
            <div class="label">Performance</div>
            <div class="value {_score_class(perf_score)}">{perf_score}</div>
            <div class="desc">out of 100</div>
        </div>
        <div class="score-card">
            <div class="label">Overall Health</div>
            <div class="value {self._health_class(exec_summary.get('overall_health', 'fair'))}">{_esc(exec_summary.get('overall_health', 'N/A')).replace('_', ' ').title()}</div>
            <div class="desc">Risk: {_esc(exec_summary.get('risk_level', 'N/A'))}</div>
        </div>
    </div>

    {sections_html}

    <div class="footer">
        <p><strong>Code Analysis &amp; Modernization Platform</strong></p>
        <p>Report generated on {now.strftime("%Y-%m-%d %H:%M:%S UTC")}</p>
        <p style="margin-top:0.5rem;">This report is confidential and intended solely for the recipient organisation.</p>
    </div>

</div>
</body>
</html>"""
        return html

    # ─── Section helpers ───────────────────────────────────

    def _sh(self, num: str, title: str, emoji: str = "📌") -> str:
        return f'<h2 id="section-{num}">{emoji} {num}. {title}</h2>'

    def _health_class(self, health: str) -> str:
        if health in ("good", "excellent"):
            return "good"
        if health in ("fair", "needs_improvement"):
            return "fair"
        return "poor"

    # 1 – Executive Summary
    def _section_exec_summary(self, es: dict) -> str:
        findings = "".join(f"<li>{_esc(f)}</li>" for f in es.get("key_findings", []))
        recs = "".join(f"<li>{_esc(r)}</li>" for r in es.get("top_recommendations", []))

        # Critical issues table
        critical_issues = es.get("critical_issues") or []
        ci_rows = ""
        for ci in critical_issues:
            if isinstance(ci, dict):
                urgency = (ci.get("urgency") or "").lower()
                urg_cls = "badge-critical" if urgency == "immediate" else "badge-medium" if urgency == "short-term" else "badge-low"
                ci_rows += f"""<tr>
                    <td><strong>{_esc(ci.get('issue',''))}</strong></td>
                    <td style="font-size:0.85rem;">{_esc(ci.get('description',''))}</td>
                    <td style="font-size:0.85rem;">{_esc(ci.get('impact',''))}</td>
                    <td><span class="badge {urg_cls}">{_esc(ci.get('urgency','N/A')).title()}</span></td>
                </tr>"""

        # Quick wins
        quick_wins = es.get("quick_wins") or []
        qw_html = ""
        if quick_wins:
            qw_items = "".join(f"<li>{_esc(q)}</li>" for q in quick_wins)
            qw_html = f'<h3>⚡ Quick Wins (can be done today)</h3><ul class="quick-wins">{qw_items}</ul>'

        # Strengths
        strengths = es.get("strengths") or []
        str_html = ""
        if strengths:
            str_items = "".join(f"<li>{_esc(s)}</li>" for s in strengths)
            str_html = f'<h3>✅ Strengths</h3><ul>{str_items}</ul>'

        # Technical debt
        td_html = ""
        td = es.get("technical_debt_assessment")
        if td:
            td_html = f'<h3>🏚️ Technical Debt Assessment</h3><div class="callout callout-warning">{_esc(td)}</div>'

        ci_table_html = ""
        if ci_rows:
            ci_table_html = f"""<h3>🚨 Critical Issues</h3>
            <table>
                <tr><th>Issue</th><th>Description</th><th>Business Impact</th><th>Urgency</th></tr>
                {ci_rows}
            </table>"""

        return f"""
<div class="section">
    {self._sh("1", "Executive Summary", "📋")}
    <p style="font-size:1rem;line-height:1.8;">{_esc(es.get('summary', 'Analysis complete. See individual sections for details.'))}</p>
    <div class="grid-2" style="margin-top:1.5rem;">
        <div><h3>Key Findings</h3><ul>{findings or '<li>No findings recorded.</li>'}</ul></div>
        <div><h3>Top Recommendations</h3><ul>{recs or '<li>No recommendations recorded.</li>'}</ul></div>
    </div>
    <div style="margin-top:1rem;" class="grid-3">
        <div class="callout callout-info"><strong>Overall Health:</strong> {_esc(es.get('overall_health', 'N/A')).replace('_',' ').title()}</div>
        <div class="callout callout-warning"><strong>Risk Level:</strong> {_esc(es.get('risk_level', 'N/A')).title()}</div>
        <div class="callout callout-success"><strong>Est. Effort:</strong> {_esc(es.get('estimated_effort', 'N/A'))}</div>
    </div>
    {ci_table_html}
    {str_html}
    {qw_html}
    {td_html}
</div>"""

    # 2 – Table of Contents
    def _section_toc(self) -> str:
        items = "".join(f'<li><a href="#section-{n}">{n}. {t}</a></li>' for n, t in self._SECTION_TITLES)
        return f'<div class="section">{self._sh("2", "Table of Contents", "📑")}<ul class="toc">{items}</ul></div>'

    # 3 – Project Overview
    def _section_project_overview(self, data: dict, fs: dict, now: datetime) -> str:
        return f"""
<div class="section">
    {self._sh("3", "Project Overview & Scope", "🔍")}
    <table>
        <tr><td style="width:200px;font-weight:600;">Project Name</td><td>{_esc(data.get('project_name'))}</td></tr>
        <tr><td style="font-weight:600;">Report Date</td><td>{now.strftime("%B %d, %Y")}</td></tr>
        <tr><td style="font-weight:600;">Total Files</td><td>{_fmt_num(fs.get('total_files'))}</td></tr>
        <tr><td style="font-weight:600;">Total Lines of Code</td><td>{_fmt_num(fs.get('total_lines'))}</td></tr>
        <tr><td style="font-weight:600;">Languages Detected</td><td>{len(data.get('languages', {}))}</td></tr>
        <tr><td style="font-weight:600;">Frameworks Detected</td><td>{', '.join(data.get('frameworks', [])) or 'N/A'}</td></tr>
    </table>
    <h3>Scope</h3>
    <p>This report provides a comprehensive enterprise-grade assessment covering code quality, security posture,
    performance characteristics, cloud readiness, architecture patterns, dependency health, CI/CD maturity,
    containerisation feasibility, and a prioritised modernisation roadmap.</p>
</div>"""

    # 4 – Codebase Statistics
    def _section_codebase_stats(self, fs: dict, languages: dict) -> str:
        lang_rows = ""
        for lang, info in languages.items():
            if isinstance(info, dict):
                lang_rows += f"<tr><td>{_esc(lang)}</td><td>{_fmt_num(info.get('file_count'))}</td><td>{_fmt_num(info.get('line_count'))}</td><td>{_esc(info.get('percentage', 'N/A'))}%</td></tr>"
        if not lang_rows:
            lang_rows = "<tr><td colspan='4'>No language data available.</td></tr>"
        by_ext = fs.get("by_extension", {})
        ext_rows = ""
        for ext, count in sorted(by_ext.items(), key=lambda x: x[1], reverse=True)[:15]:
            ext_rows += f"<tr><td>{_esc(ext)}</td><td>{_fmt_num(count)}</td></tr>"
        return f"""
<div class="section">
    {self._sh("4", "Codebase Statistics", "📈")}
    <div class="grid-4" style="margin-bottom:1.5rem;">
        <div class="callout callout-info" style="text-align:center;"><strong>{_fmt_num(fs.get('total_files'))}</strong><br>Files</div>
        <div class="callout callout-info" style="text-align:center;"><strong>{_fmt_num(fs.get('total_lines'))}</strong><br>Lines</div>
        <div class="callout callout-info" style="text-align:center;"><strong>{len(languages)}</strong><br>Languages</div>
        <div class="callout callout-info" style="text-align:center;"><strong>{_fmt_num(fs.get('total_size_bytes', fs.get('total_size')))}</strong><br>Bytes</div>
    </div>
    <h3>Language Breakdown</h3>
    <table><tr><th>Language</th><th>Files</th><th>Lines</th><th>%</th></tr>{lang_rows}</table>
    {"<h3>Files by Extension</h3><table><tr><th>Extension</th><th>Count</th></tr>" + ext_rows + "</table>" if ext_rows else ""}
</div>"""

    # 5 – Technology Stack
    def _section_tech_stack(self, ts: dict, languages: dict, frameworks: list) -> str:
        stack = ts.get("tech_stack", {})
        categories = ""
        if isinstance(stack, dict):
            for cat, items in stack.items():
                if isinstance(items, list) and items:
                    tags = "".join(f'<span class="badge badge-info" style="margin:2px;">{_esc(i)}</span>' for i in items)
                    categories += f"<h4>{_esc(cat).replace('_',' ').title()}</h4><div>{tags}</div>"
        fw_tags = "".join(f'<span class="badge badge-info" style="margin:2px;">{_esc(f)}</span>' for f in frameworks) if frameworks else "<p>None detected</p>"
        return f"""
<div class="section">
    {self._sh("5", "Technology Stack Analysis", "🛠️")}
    <div class="grid-2">
        <div>
            <h3>Detected Frameworks &amp; Libraries</h3><div>{fw_tags}</div>
            <h3>Primary Language</h3><p><strong>{_esc(ts.get('primary_language', 'N/A'))}</strong></p>
        </div>
        <div><h3>Stack Categories</h3>{categories or '<p>No stack categories identified.</p>'}</div>
    </div>
</div>"""

    # 6 – Architecture Assessment
    def _section_architecture(self, ts: dict, structural: dict) -> str:
        arch = ts.get("architecture_details", {}) if isinstance(ts.get("architecture_details"), dict) else {}
        patterns = ts.get("code_patterns", {}) if isinstance(ts.get("code_patterns"), dict) else {}
        design_found = patterns.get("design_patterns_found", [])
        anti_found = patterns.get("anti_patterns_found", [])
        layers = arch.get("layers", [])
        layers_html = ", ".join(str(l) for l in layers) if layers else "N/A"
        modules = structural.get("module_breakdown", [])
        module_rows = ""
        for m in modules[:20]:
            if isinstance(m, dict):
                module_rows += f"<tr><td>{_esc(m.get('name'))}</td><td>{_esc(m.get('purpose'))}</td><td>{_fmt_num(m.get('files'))}</td></tr>"
        return f"""
<div class="section">
    {self._sh("6", "Architecture Assessment", "🏗️")}
    <div class="grid-2">
        <div>
            <h3>Architecture Pattern</h3><p><strong>{_esc(arch.get('pattern', structural.get('architecture_pattern', 'N/A')))}</strong></p>
            <h3>Communication Style</h3><p>{_esc(arch.get('communication', 'N/A'))}</p>
            <h3>Layers</h3><p>{layers_html}</p>
        </div>
        <div>
            <h3>Complexity</h3><p>{_esc(structural.get('complexity_assessment', 'N/A')).replace('_',' ').title()}</p>
            <h3>Organisation Quality</h3><p>{_esc(structural.get('organization_quality', 'N/A')).replace('_',' ').title()}</p>
            <h3>Project Type</h3><p>{_esc(structural.get('project_type', 'N/A')).replace('_',' ').title()}</p>
        </div>
    </div>
    {"<h3>Design Patterns Found</h3><ul>" + "".join(f"<li>{_esc(p)}</li>" for p in design_found) + "</ul>" if design_found else ""}
    {"<h3>Anti-Patterns Found</h3>" + "".join(f'<div class="finding medium"><div class="title">{_esc(p)}</div></div>' for p in anti_found) if anti_found else ""}
    {"<h3>Module Breakdown</h3><table><tr><th>Module</th><th>Purpose</th><th>Files</th></tr>" + module_rows + "</table>" if module_rows else ""}
</div>"""

    # 7 – Code Quality
    def _section_code_quality(self, quality: dict) -> str:
        smells_html = ""
        for s in quality.get("code_smells", []):
            if isinstance(s, dict):
                sev = _severity_class(s.get("severity"))
                fix_html = ""
                if s.get("fix"):
                    fix_html = f'<div class="callout callout-info" style="margin-top:0.5rem;padding:0.5rem 0.75rem;font-size:0.83rem;"><strong>🔧 Fix:</strong> {_esc(s["fix"])}</div>'
                smells_html += f"""<div class="finding {sev}">
                    <div class="title">{_esc(s.get('type', 'Unknown'))} <span class="badge badge-{sev}">{_esc(s.get('severity', 'medium')).upper()}</span></div>
                    <div class="desc">{_esc(s.get('description', ''))}</div>
                    {f'<div class="desc" style="margin-top:0.3rem;font-size:0.82rem;color:var(--gray-500);">📁 <strong>Location:</strong> {_esc(s.get("location"))}</div>' if s.get("location") else ""}
                    {fix_html}
                </div>"""

        anti_patterns_html = ""
        for ap in quality.get("anti_patterns", []):
            if isinstance(ap, dict):
                anti_patterns_html += f"""<div class="finding medium">
                    <div class="title">⚠️ {_esc(ap.get('pattern', 'Unknown'))}</div>
                    <div class="desc">{_esc(ap.get('description', ''))}</div>
                    {f'<div class="desc" style="font-size:0.82rem;color:var(--gray-500);">📁 <strong>Affected:</strong> {_esc(ap.get("location"))}</div>' if ap.get("location") else ""}
                    {f'<div class="callout callout-info" style="margin-top:0.4rem;padding:0.4rem 0.75rem;font-size:0.83rem;"><strong>🔧 Refactoring:</strong> {_esc(ap["refactoring_approach"])}</div>' if ap.get("refactoring_approach") else ""}
                </div>"""

        missing_bp = quality.get("missing_best_practices") or []
        mbp_html = ""
        if missing_bp:
            mbp_html = "<h3>Missing Best Practices</h3><ul>" + "".join(f"<li>{_esc(m)}</li>" for m in missing_bp) + "</ul>"

        positive = quality.get("positive_aspects") or []
        pos_html = ""
        if positive:
            pos_html = "<h3>✅ What's Done Well</h3><ul>" + "".join(f"<li>{_esc(p)}</li>" for p in positive) + "</ul>"

        return f"""
<div class="section">
    {self._sh("7", "Code Quality Analysis", "✨")}
    <div class="grid-4" style="margin-bottom:1rem;">
        <div class="callout callout-info" style="text-align:center;"><strong>{quality.get('score', 'N/A')}</strong><br>Score</div>
        <div class="callout callout-info" style="text-align:center;"><strong>{_esc(quality.get('maintainability', 'N/A')).title()}</strong><br>Maintainability</div>
        <div class="callout callout-info" style="text-align:center;"><strong>{_esc(quality.get('readability', 'N/A')).title()}</strong><br>Readability</div>
        <div class="callout callout-info" style="text-align:center;"><strong>{_esc(quality.get('documentation_level', 'N/A')).title()}</strong><br>Documentation</div>
    </div>
    {pos_html}
    <h3>Code Smells &amp; Issues ({len(quality.get('code_smells', []))})</h3>
    {smells_html or '<div class="callout callout-success">No significant code smells detected. ✅</div>'}
    {"<h3>Anti-Patterns (" + str(len(quality.get('anti_patterns', []))) + ")</h3>" + anti_patterns_html if anti_patterns_html else ""}
    {mbp_html}
</div>"""

    # 7a – File-Level Upgrade Requirements
    def _section_file_upgrades(self, file_upgrades: list) -> str:
        if not file_upgrades:
            return ""

        # Sort by priority
        priority_order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
        sorted_upgrades = sorted(
            [f for f in file_upgrades if isinstance(f, dict)],
            key=lambda x: priority_order.get((x.get("upgrade_priority") or "low").lower(), 3),
        )

        cards_html = ""
        for fu in sorted_upgrades:
            pri = (fu.get("upgrade_priority") or "medium").lower()
            badge_cls = {"critical": "badge-critical", "high": "badge-critical", "medium": "badge-medium", "low": "badge-low"}.get(pri, "badge-info")
            border_color = {"critical": "var(--danger)", "high": "#ea580c", "medium": "var(--warning)", "low": "var(--success)"}.get(pri, "var(--gray-300)")

            issues_html = ""
            if fu.get("current_issues"):
                issues_html = "<ul style='margin:0.4rem 0;'>" + "".join(f"<li style='font-size:0.85rem;color:var(--gray-600);'>{_esc(i)}</li>" for i in fu["current_issues"]) + "</ul>"

            changes_html = ""
            for ch in fu.get("required_changes", []):
                if isinstance(ch, dict):
                    ch_pri = (ch.get("priority") or "medium").lower()
                    ch_badge = {"critical": "badge-critical", "high": "badge-critical", "medium": "badge-medium", "low": "badge-low"}.get(ch_pri, "badge-info")
                    code_hint = ""
                    if ch.get("code_hint"):
                        code_hint = f'<pre style="background:var(--gray-800);color:#e2e8f0;padding:0.6rem 0.8rem;border-radius:6px;font-size:0.78rem;margin-top:0.4rem;overflow-x:auto;white-space:pre-wrap;">{_esc(ch["code_hint"])}</pre>'
                    changes_html += f"""<div style="margin:0.5rem 0;padding:0.6rem 0.8rem;background:var(--gray-50);border-radius:8px;border:1px solid var(--gray-200);">
                        <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.2rem;">
                            <span class="badge {ch_badge}">{_esc(ch_pri).upper()}</span>
                            <span style="font-size:0.8rem;font-weight:600;color:var(--gray-600);">{_esc(ch.get('type','').replace('_',' ').title())}</span>
                            <span style="font-size:0.75rem;color:var(--gray-400);margin-left:auto;">⏱ {_esc(ch.get('effort',''))}</span>
                        </div>
                        <p style="font-size:0.87rem;color:var(--gray-700);margin:0;">{_esc(ch.get('description',''))}</p>
                        {code_hint}
                    </div>"""

            cards_html += f"""<div style="border:1px solid var(--gray-200);border-left:4px solid {border_color};border-radius:10px;padding:1rem 1.25rem;margin-bottom:1rem;page-break-inside:avoid;">
                <div style="display:flex;align-items:center;gap:0.75rem;margin-bottom:0.6rem;flex-wrap:wrap;">
                    <span class="badge {badge_cls}">{_esc(pri).upper()}</span>
                    <code style="font-size:0.88rem;font-weight:700;color:var(--primary-dark);background:var(--primary-light);padding:0.2rem 0.5rem;border-radius:4px;">{_esc(fu.get('file',''))}</code>
                    <span style="font-size:0.75rem;color:var(--gray-400);">{_esc(fu.get('language',''))}</span>
                </div>
                {issues_html}
                {changes_html}
            </div>"""

        # Summary table
        summary_rows = ""
        for fu in sorted_upgrades[:50]:
            pri = (fu.get("upgrade_priority") or "medium").lower()
            badge_cls = {"critical": "badge-critical", "high": "badge-critical", "medium": "badge-medium", "low": "badge-low"}.get(pri, "badge-info")
            change_count = len(fu.get("required_changes", []))
            summary_rows += f"<tr><td><code style='font-size:0.82rem;'>{_esc(fu.get('file',''))}</code></td><td>{_esc(fu.get('language',''))}</td><td><span class='badge {badge_cls}'>{_esc(pri).upper()}</span></td><td>{change_count}</td></tr>"

        return f"""
<div class="section">
    {self._sh("7a", "File-Level Upgrade Requirements", "📂")}
    <div class="callout callout-warning">
        <strong>{len(sorted_upgrades)} files require changes.</strong>
        Review each file below for specific, actionable upgrade instructions.
    </div>
    <h3>Summary Table</h3>
    <table>
        <tr><th>File</th><th>Language</th><th>Priority</th><th>Changes</th></tr>
        {summary_rows or '<tr><td colspan="4">No file upgrades identified.</td></tr>'}
    </table>
    <h3>Detailed File-Level Changes</h3>
    {cards_html or '<div class="callout callout-success">No file-level changes required. ✅</div>'}
</div>"""

    # 8 – Security Assessment
    def _section_security(self, security: dict) -> str:
        vulns = security.get("vulnerabilities", [])
        vulns_html = ""
        for v in vulns:
            if isinstance(v, dict):
                sev = _severity_class(v.get("severity"))
                cve_html = ""
                if v.get("cve_reference"):
                    cve_html = f'<span style="font-size:0.75rem;color:var(--gray-400);margin-left:0.5rem;">🔗 {_esc(v["cve_reference"])}</span>'
                file_html = ""
                if v.get("affected_file"):
                    file_html = f'<div class="desc" style="margin-top:0.3rem;font-size:0.82rem;">📁 <strong>Affected:</strong> <code>{_esc(v["affected_file"])}</code></div>'
                fix_html = ""
                if v.get("recommendation"):
                    fix_html = f'<div class="callout callout-success" style="margin-top:0.5rem;padding:0.5rem 0.75rem;font-size:0.83rem;"><strong>🔧 Fix:</strong> {_esc(v["recommendation"])}</div>'
                vulns_html += f"""<div class="finding {sev}">
                    <div class="title">
                        <span class="badge badge-{sev}">{_esc(v.get('severity', 'medium')).upper()}</span>
                        {_esc(v.get('type', 'Unknown'))}
                        {f' <span style="font-size:0.78rem;color:var(--gray-400);">(OWASP: {_esc(v.get("owasp_category"))})</span>' if v.get('owasp_category') else ''}
                        {cve_html}
                    </div>
                    <div class="desc" style="margin-top:0.4rem;">{_esc(v.get('description', ''))}</div>
                    {file_html}
                    {fix_html}
                </div>"""

        secrets = security.get("hardcoded_secrets", [])
        secrets_html = ""
        if secrets:
            secrets_html = '<h3>🔑 Hardcoded Secrets</h3><table><tr><th>File</th><th>Type</th><th>Severity</th><th>Line Hint</th></tr>'
            for s in secrets:
                if isinstance(s, dict):
                    secrets_html += f"<tr><td><code>{_esc(s.get('file'))}</code></td><td>{_esc(s.get('type'))}</td><td><span class='badge badge-high'>{_esc(s.get('severity', 'HIGH'))}</span></td><td style='font-size:0.82rem;color:var(--gray-500);'>{_esc(s.get('line_hint',''))}</td></tr>"
            secrets_html += "</table>"

        auth_html = ""
        auth_concerns = security.get("authentication_concerns", [])
        if auth_concerns:
            auth_html = "<h3>🔐 Authentication Concerns</h3><ul>" + "".join(f"<li>{_esc(c)}</li>" for c in auth_concerns) + "</ul>"

        data_html = ""
        data_concerns = security.get("data_handling_concerns", [])
        if data_concerns:
            data_html = "<h3>🗄️ Data Handling Concerns</h3><ul>" + "".join(f"<li>{_esc(c)}</li>" for c in data_concerns) + "</ul>"

        input_val = security.get("input_validation_issues", [])
        input_html = ""
        if input_val:
            input_html = "<h3>🛡️ Input Validation Issues</h3><ul>" + "".join(f"<li>{_esc(i)}</li>" for i in input_val) + "</ul>"

        dep_vulns = security.get("dependency_vulnerabilities", [])
        dep_html = ""
        if dep_vulns:
            dep_html = "<h3>📦 Dependency Vulnerabilities</h3>" + "".join(f'<div class="finding high"><div class="desc">{_esc(d)}</div></div>' for d in dep_vulns)

        score = security.get('score')
        score_cls = 'callout-success' if isinstance(score, (int,float)) and score >= 70 else 'callout-danger' if isinstance(score, (int,float)) and score < 40 else 'callout-warning'
        return f"""
<div class="section">
    {self._sh("8", "Security Assessment", "🔒")}
    <div class="callout {score_cls}">
        <strong>Security Score: {security.get('score', 'N/A')} / 100</strong>
        — {len(vulns)} vulnerabilit{'y' if len(vulns)==1 else 'ies'} found,
        {len(secrets)} hardcoded secret{'s' if len(secrets)!=1 else ''} detected.
    </div>
    <h3>Vulnerabilities ({len(vulns)})</h3>
    {vulns_html or '<div class="callout callout-success">No vulnerabilities detected. ✅</div>'}
    {secrets_html}{auth_html}{data_html}{input_html}{dep_html}
</div>"""

    # 9 – Performance & Scalability
    def _section_performance(self, perf: dict) -> str:
        perf_inner = perf.get("performance", {}) if isinstance(perf.get("performance"), dict) else {}
        perf_score = perf_inner.get("score", perf.get("score", "N/A"))
        bottlenecks = perf_inner.get("bottlenecks", [])
        optimizations = perf_inner.get("optimization_opportunities", [])
        resource_concerns = perf_inner.get("resource_usage_concerns", [])
        scalability = perf.get("scalability", {})
        scale_rows = ""
        if isinstance(scalability, dict):
            for k, v in scalability.items():
                scale_rows += f"<tr><td>{_esc(k).replace('_',' ').title()}</td><td>{_esc(v)}</td></tr>"
        bn_html = ""
        for b in bottlenecks:
            if isinstance(b, dict):
                bn_html += f"""<div class="finding medium">
                    <div class="title">{_esc(b.get('type', 'Unknown'))} — {_esc(b.get('location', ''))}</div>
                    <div class="desc"><strong>Impact:</strong> {_esc(b.get('impact', ''))}</div>
                    <div class="desc"><strong>Fix:</strong> {_esc(b.get('recommendation', ''))}</div>
                </div>"""
        score_cls = 'callout-success' if isinstance(perf_score, (int,float)) and perf_score >= 70 else 'callout-danger' if isinstance(perf_score, (int,float)) and perf_score < 40 else 'callout-warning'
        return f"""
<div class="section">
    {self._sh("9", "Performance & Scalability", "⚡")}
    <div class="callout {score_cls}">
        <strong>Performance Score: {perf_score} / 100</strong>
        — {len(bottlenecks)} bottleneck{'s' if len(bottlenecks)!=1 else ''} identified.
    </div>
    <h3>Performance Bottlenecks ({len(bottlenecks)})</h3>
    {bn_html or '<div class="callout callout-success">No major bottlenecks identified. ✅</div>'}
    {"<h3>Optimisation Opportunities</h3><ul>" + "".join(f"<li>{_esc(o)}</li>" for o in optimizations) + "</ul>" if optimizations else ""}
    {"<h3>Resource Usage Concerns</h3><ul>" + "".join(f"<li>{_esc(r)}</li>" for r in resource_concerns) + "</ul>" if resource_concerns else ""}
    {"<h3>Scalability Assessment</h3><table><tr><th>Aspect</th><th>Status</th></tr>" + scale_rows + "</table>" if scale_rows else ""}
</div>"""

    # 10 – Cloud Readiness
    def _section_cloud_readiness(self, cloud: dict) -> str:
        cr = cloud.get("cloud_readiness", cloud)
        score = cr.get("score", "N/A") if isinstance(cr, dict) else "N/A"
        return f"""
<div class="section">
    {self._sh("10", "Cloud Readiness Assessment", "☁️")}
    <div class="callout {'callout-success' if isinstance(score, (int,float)) and score >= 70 else 'callout-warning'}">
        <strong>Cloud Readiness Score: {score} / 100</strong>
    </div>
    <p>The cloud readiness assessment evaluates the application against key cloud-native principles including
    the 12-Factor methodology, containerisation feasibility, and infrastructure-as-code adoption.</p>
</div>"""

    # 11 – 12-Factor Compliance
    def _section_twelve_factor(self, cloud: dict) -> str:
        cr = cloud.get("cloud_readiness", cloud)
        twelve = cr.get("twelve_factor_compliance", {}) if isinstance(cr, dict) else {}
        rows = ""
        for factor, status in twelve.items():
            badge = "pass" if status == "pass" else ("partial" if status == "partial" else "fail")
            rows += f"<tr><td>{_esc(factor).replace('_',' ').title()}</td><td><span class='badge badge-{badge}'>{_esc(status).upper()}</span></td></tr>"
        return f"""
<div class="section">
    {self._sh("11", "12-Factor App Compliance", "✅")}
    {f'<table><tr><th>Factor</th><th>Status</th></tr>{rows}</table>' if rows else '<p>12-Factor compliance data not available.</p>'}
</div>"""

    # 12 – Dependency Analysis
    def _section_dependency_analysis(self, ts: dict) -> str:
        dep = ts.get("dependency_analysis", {}) if isinstance(ts.get("dependency_analysis"), dict) else {}
        outdated = dep.get("outdated_concerns", [])
        sec_concerns = dep.get("security_concerns", [])
        heavy = dep.get("heavy_dependencies", [])
        return f"""
<div class="section">
    {self._sh("12", "Dependency Analysis", "📦")}
    <div class="callout callout-info"><strong>Total Dependencies:</strong> {dep.get('total_dependencies', 'N/A')}</div>
    {"<h3>Outdated Dependency Concerns</h3><ul>" + "".join(f"<li>{_esc(o)}</li>" for o in outdated) + "</ul>" if outdated else ""}
    {"<h3>Security Concerns</h3>" + "".join(f'<div class="finding high"><div class="desc">{_esc(s)}</div></div>' for s in sec_concerns) if sec_concerns else ""}
    {"<h3>Heavy / Large Dependencies</h3><ul>" + "".join(f"<li>{_esc(h)}</li>" for h in heavy) + "</ul>" if heavy else ""}
    {('<div class="callout callout-success">No significant dependency issues found. ✅</div>' if not outdated and not sec_concerns and not heavy else '')}
</div>"""

    # 13 – CI/CD
    def _section_cicd(self, cloud: dict) -> str:
        cicd = cloud.get("ci_cd", {}) if isinstance(cloud.get("ci_cd"), dict) else {}
        gaps = cicd.get("gaps", [])
        recs = cicd.get("recommendations", [])
        return f"""
<div class="section">
    {self._sh("13", "CI/CD & DevOps Assessment", "🔄")}
    <h3>Current Setup</h3><p>{_esc(cicd.get('current_setup', 'No CI/CD configuration detected.'))}</p>
    {"<h3>Gaps</h3><ul>" + "".join(f"<li>{_esc(g)}</li>" for g in gaps) + "</ul>" if gaps else ""}
    {"<h3>Recommendations</h3><ul>" + "".join(f"<li>{_esc(r)}</li>" for r in recs) + "</ul>" if recs else ""}
</div>"""

    # 14 – Containerization
    def _section_containerization(self, cloud: dict) -> str:
        c = cloud.get("containerization", {}) if isinstance(cloud.get("containerization"), dict) else {}
        recs = c.get("recommendations", [])
        return f"""
<div class="section">
    {self._sh("14", "Containerization Readiness", "🐳")}
    <div class="grid-2">
        <div><h3>Feasibility</h3><p><strong>{_esc(c.get('feasibility', 'N/A')).replace('_',' ').title()}</strong></p></div>
        <div><h3>Dockerfile Present</h3><p>{'✅ Yes' if c.get('dockerfile_exists') else '❌ No'}</p></div>
    </div>
    {"<h3>Recommendations</h3><ul>" + "".join(f"<li>{_esc(r)}</li>" for r in recs) + "</ul>" if recs else ""}
</div>"""

    # 15 – Testing
    def _section_testing(self, ts: dict, quality: dict) -> str:
        patterns = ts.get("code_patterns", {}) if isinstance(ts.get("code_patterns"), dict) else {}
        coverage = patterns.get("testing_coverage_estimate", "unknown")
        cov_cls = 'callout-success' if coverage == 'high' else 'callout-warning' if coverage == 'medium' else 'callout-danger'
        cov_msg = ('Excellent test coverage detected.' if coverage == 'high'
                   else 'Moderate test coverage. Consider increasing unit and integration tests.' if coverage == 'medium'
                   else 'Low or no test coverage detected. Strongly recommend adding automated tests before modernisation.')
        return f"""
<div class="section">
    {self._sh("15", "Testing & QA Assessment", "🧪")}
    <h3>Estimated Test Coverage</h3><p><strong>{_esc(coverage).replace('_',' ').title()}</strong></p>
    <div class="callout {cov_cls}">{cov_msg}</div>
</div>"""

    # 16 – Documentation
    def _section_documentation(self, quality: dict, ts: dict) -> str:
        doc_level = quality.get("documentation_level", "unknown")
        doc_cls = 'callout-success' if doc_level in ('thorough','adequate') else 'callout-warning' if doc_level == 'minimal' else 'callout-danger'
        doc_msg = ('Documentation is thorough and well-maintained.' if doc_level == 'thorough'
                   else 'Documentation is adequate but could be improved.' if doc_level == 'adequate'
                   else 'Documentation is minimal. Recommend adding README, API docs, and inline comments.' if doc_level == 'minimal'
                   else 'No documentation detected. This is a significant risk for maintainability.')
        return f"""
<div class="section">
    {self._sh("16", "Documentation Assessment", "📚")}
    <h3>Documentation Level</h3><p><strong>{_esc(doc_level).replace('_',' ').title()}</strong></p>
    <div class="callout {doc_cls}">{doc_msg}</div>
</div>"""

    # 17 – Deployment Strategy
    def _section_deployment(self, deployment: dict) -> str:
        if not isinstance(deployment, dict):
            deployment = {}
        alternatives = deployment.get("alternatives", [])
        infra = deployment.get("infrastructure_requirements", [])
        return f"""
<div class="section">
    {self._sh("17", "Deployment Strategy", "🚀")}
    <h3>Recommended Strategy</h3><p><strong>{_esc(deployment.get('recommended', 'N/A')).replace('_',' ').title()}</strong></p>
    {"<h3>Alternative Strategies</h3><ul>" + "".join(f"<li>{_esc(a)}</li>" for a in alternatives) + "</ul>" if alternatives else ""}
    {"<h3>Infrastructure Requirements</h3><ul>" + "".join(f"<li>{_esc(i)}</li>" for i in infra) + "</ul>" if infra else ""}
</div>"""

    # 18 – Modernization Recommendations
    def _section_modernization_recs(self, recs: list, es: dict) -> str:
        recs_html = ""
        if isinstance(recs, list):
            for r in recs:
                if isinstance(r, dict):
                    p = (r.get("priority") or "medium").lower()
                    badge_cls = {"high": "badge-critical", "medium": "badge-medium", "low": "badge-low"}.get(p, "badge-info")
                    recs_html += f"""<div class="rec-card">
                        <div class="priority"><span class="badge {badge_cls}">{_esc(p).upper()}</span></div>
                        <div class="content">
                            <strong>{_esc(r.get('category', ''))}</strong>
                            <p>{_esc(r.get('description', ''))}</p>
                            <div class="meta">Effort: {_esc(r.get('effort', 'N/A'))} {f"| Impact: {_esc(r.get('impact'))}" if r.get('impact') else ''}</div>
                        </div>
                    </div>"""
        return f"""
<div class="section">
    {self._sh("18", "Modernization Recommendations", "💡")}
    {recs_html or '<div class="callout callout-info">No specific modernisation recommendations at this time.</div>'}
</div>"""

    # 19 – Risk Assessment
    def _section_risk_assessment(self, es: dict, security: dict, quality: dict, perf: dict) -> str:
        risk = es.get("risk_level", "medium")
        risk_cls = "callout-danger" if risk in ("high", "critical") else "callout-warning" if risk == "medium" else "callout-success"
        perf_inner = perf.get("performance", {}) if isinstance(perf.get("performance"), dict) else {}
        vuln_count = len(security.get('vulnerabilities', []))
        secret_count = len(security.get('hardcoded_secrets', []))
        smell_count = len(quality.get('code_smells', []))
        bottleneck_count = len(perf_inner.get('bottlenecks', []))
        return f"""
<div class="section">
    {self._sh("19", "Risk Assessment", "⚠️")}
    <div class="callout {risk_cls}"><strong>Overall Risk Level: {_esc(risk).title()}</strong></div>
    <h3>Risk Factors</h3>
    <table>
        <tr><th>Category</th><th>Issues Found</th><th>Risk Impact</th></tr>
        <tr><td>🔒 Security Vulnerabilities</td><td>{vuln_count}</td><td>{'High' if vuln_count > 3 else 'Medium' if vuln_count > 0 else 'Low'}</td></tr>
        <tr><td>🔑 Hardcoded Secrets</td><td>{secret_count}</td><td>{'Critical' if secret_count > 0 else 'None'}</td></tr>
        <tr><td>🐛 Code Smells</td><td>{smell_count}</td><td>{'High' if smell_count > 10 else 'Medium' if smell_count > 3 else 'Low'}</td></tr>
        <tr><td>⚡ Performance Bottlenecks</td><td>{bottleneck_count}</td><td>{'High' if bottleneck_count > 3 else 'Medium' if bottleneck_count > 0 else 'Low'}</td></tr>
    </table>
    <p style="margin-top:1rem;">See individual sections for detailed risk mitigation strategies.</p>
</div>"""

    # 20 – Effort & Cost Estimation
    def _section_effort_estimation(self, es: dict, recs: list) -> str:
        recs = recs or []
        high_count = sum(1 for r in recs if isinstance(r, dict) and (r.get("priority") or "").lower() == "high")
        med_count = sum(1 for r in recs if isinstance(r, dict) and (r.get("priority") or "").lower() == "medium")
        low_count = sum(1 for r in recs if isinstance(r, dict) and (r.get("priority") or "").lower() == "low")
        return f"""
<div class="section">
    {self._sh("20", "Effort & Cost Estimation", "💰")}
    <div class="callout callout-info"><strong>Estimated Modernisation Effort:</strong> {_esc(es.get('estimated_effort', 'See recommendations for details.'))}</div>
    <h3>Recommendation Breakdown</h3>
    <table>
        <tr><th>Priority</th><th>Count</th><th>Typical Effort</th></tr>
        <tr><td><span class="badge badge-critical">HIGH</span></td><td>{high_count}</td><td>Immediate action (1-2 sprints)</td></tr>
        <tr><td><span class="badge badge-medium">MEDIUM</span></td><td>{med_count}</td><td>Near-term (2-4 sprints)</td></tr>
        <tr><td><span class="badge badge-low">LOW</span></td><td>{low_count}</td><td>Backlog / future improvements</td></tr>
    </table>
</div>"""

    # 21 – Prioritised Action Plan
    def _section_action_plan(self, recs: list) -> str:
        if not isinstance(recs, list) or not recs:
            return f'<div class="section">{self._sh("21", "Prioritised Action Plan", "📋")}<div class="callout callout-info">No specific action items at this time.</div></div>'
        priority_order = {"high": 0, "medium": 1, "low": 2}
        sorted_recs = sorted(
            [r for r in recs if isinstance(r, dict)],
            key=lambda r: priority_order.get((r.get("priority") or "medium").lower(), 1),
        )
        rows = ""
        for i, r in enumerate(sorted_recs, 1):
            p = (r.get("priority") or "medium").lower()
            badge_cls = {"high": "badge-critical", "medium": "badge-medium", "low": "badge-low"}.get(p, "badge-info")
            rows += f"<tr><td>{i}</td><td><span class='badge {badge_cls}'>{_esc(p).upper()}</span></td><td>{_esc(r.get('category', ''))}</td><td>{_esc(r.get('description', ''))}</td><td>{_esc(r.get('effort', 'N/A'))}</td></tr>"
        return f"""
<div class="section">
    {self._sh("21", "Prioritised Action Plan", "📋")}
    <table>
        <tr><th>#</th><th>Priority</th><th>Category</th><th>Action</th><th>Effort</th></tr>
        {rows}
    </table>
</div>"""

    # 22 – Appendix
    def _section_appendix(self, data: dict) -> str:
        folder = data.get("folder_structure")
        folder_html = ""
        if folder:
            folder_html = f'<h3>Folder Structure</h3><pre style="background:var(--gray-50);padding:1rem;border-radius:8px;overflow-x:auto;font-size:0.82rem;max-height:400px;overflow-y:auto;">{_esc(json.dumps(folder, indent=2, default=str)[:5000])}</pre>'
        return f"""
<div class="section">
    {self._sh("22", "Appendix", "📎")}
    {folder_html}
    <h3>Report Methodology</h3>
    <p>This report was generated using automated static analysis, AI-powered code review, and
    pattern matching against industry best practices including OWASP Top 10, 12-Factor App methodology,
    and cloud-native principles. Scores are calculated on a 0-100 scale where 70+ is good, 40-69 is fair,
    and below 40 needs improvement.</p>
    <h3>Disclaimer</h3>
    <p style="font-size:0.85rem;color:var(--gray-500);">This automated assessment provides guidance based on static analysis and AI inference.
    It should be supplemented with manual code review, dynamic security testing, and performance profiling
    for production-critical decisions.</p>
</div>"""

    # ═══════════════════════════════════════════════════════
    # Markdown Report
    # ═══════════════════════════════════════════════════════

    def generate_markdown_report(self, data: dict) -> str:
        """Generate a comprehensive Markdown report."""
        project_name = data.get("project_name", "Unknown Project")
        now = datetime.now(timezone.utc)
        es = data.get("executive_summary") or {}
        ts = data.get("tech_stack") or {}
        sec = data.get("security_findings") or {}
        quality = data.get("code_quality") or {}
        cloud = data.get("cloud_readiness") or {}
        recs = data.get("recommendations") or []
        perf = data.get("performance") or {}
        fs = data.get("file_stats") or {}
        languages = data.get("languages") or {}
        frameworks = data.get("frameworks") or []

        cr = cloud.get("cloud_readiness", cloud)
        cloud_score = cr.get("score", "N/A") if isinstance(cr, dict) else "N/A"

        md = f"""# Enterprise Code Assessment Report – {project_name}

*Generated on {now.strftime("%B %d, %Y at %H:%M UTC")}*

---

## Score Overview

| Metric | Score |
|--------|-------|
| Code Quality | {quality.get('score', 'N/A')} / 100 |
| Security | {sec.get('score', 'N/A')} / 100 |
| Cloud Readiness | {cloud_score} / 100 |
| Overall Health | {es.get('overall_health', 'N/A')} |
| Risk Level | {es.get('risk_level', 'N/A')} |
| Total Files | {fs.get('total_files', 'N/A')} |
| Total Lines | {fs.get('total_lines', 'N/A')} |

---

## 1. Executive Summary

{es.get('summary', 'No summary available.')}

### Key Findings
"""
        for f in es.get('key_findings', []):
            md += f"- {f}\n"
        md += "\n### Top Recommendations\n"
        for r in es.get('top_recommendations', []):
            md += f"- {r}\n"

        md += f"""
---

## 5. Technology Stack

**Primary Language:** {ts.get('primary_language', 'N/A')}

| Language | Files | Lines | % |
|----------|-------|-------|---|
"""
        for lang, info in languages.items():
            if isinstance(info, dict):
                md += f"| {lang} | {info.get('file_count', 'N/A')} | {info.get('line_count', 'N/A')} | {info.get('percentage', 'N/A')}% |\n"
        md += f"\n**Frameworks:** {', '.join(frameworks) if frameworks else 'None'}\n"

        md += f"""
---

## 7. Code Quality

- **Score:** {quality.get('score', 'N/A')} / 100
- **Maintainability:** {quality.get('maintainability', 'N/A')}
- **Readability:** {quality.get('readability', 'N/A')}
- **Documentation:** {quality.get('documentation_level', 'N/A')}

"""
        for s in quality.get('code_smells', []):
            if isinstance(s, dict):
                md += f"- **[{s.get('severity', 'N/A').upper()}]** {s.get('type', '')}: {s.get('description', '')}\n"

        md += f"""
---

## 8. Security Assessment

- **Score:** {sec.get('score', 'N/A')} / 100

"""
        for v in sec.get('vulnerabilities', []):
            if isinstance(v, dict):
                md += f"- **[{v.get('severity', 'N/A').upper()}]** {v.get('type', '')}: {v.get('description', '')}\n"
                if v.get('recommendation'):
                    md += f"  - *Fix:* {v['recommendation']}\n"

        md += f"""
---

## 9. Performance & Scalability

"""
        perf_inner = perf.get('performance', {})
        for b in (perf_inner.get('bottlenecks', []) if isinstance(perf_inner, dict) else []):
            if isinstance(b, dict):
                md += f"- **{b.get('type', '')}** at {b.get('location', '')}: {b.get('impact', '')}\n"

        md += f"""
---

## 18. Recommendations

"""
        for i, r in enumerate(recs, 1):
            if isinstance(r, dict):
                md += f"{i}. **[{(r.get('priority', 'medium')).upper()}]** {r.get('category', '')}: {r.get('description', '')} (Effort: {r.get('effort', 'N/A')})\n"

        md += f"\n---\n\n*Generated by Code Analysis & Modernisation Platform*\n"
        return md

    # ═══════════════════════════════════════════════════════
    # Modernization Report
    # ═══════════════════════════════════════════════════════

    # ── Modernization Report helpers ──────────────────────

    def _mod_sh(self, num: str, title: str, icon: str = "") -> str:
        """Section heading for modernization report."""
        return f'<h2 id="ms{num}" style="color:var(--accent);border-bottom:2px solid var(--accent);padding-bottom:0.4rem;margin-bottom:1.2rem;">{icon} {_esc(title)}</h2>'

    def _mod_badge(self, label: str, colour: str = "#8b5cf6") -> str:
        return f'<span style="display:inline-block;padding:2px 10px;border-radius:12px;background:{colour};color:#fff;font-size:0.75rem;font-weight:700;letter-spacing:0.05em;">{_esc(label).upper()}</span>'

    def _complexity_colour(self, c: str) -> str:
        return {"high": "#ef4444", "medium": "#f59e0b", "low": "#10b981"}.get((c or "medium").lower(), "#6b7280")

    def _impact_colour(self, c: str) -> str:
        return {"critical": "#ef4444", "high": "#f97316", "medium": "#f59e0b", "low": "#10b981"}.get((c or "medium").lower(), "#6b7280")

    # ── Section: Executive Overview ────────────────────────
    def _mod_section_overview(self, overview: dict) -> str:
        if not isinstance(overview, dict):
            return ""
        challenges_html = "".join(f"<li>{_esc(c)}</li>" for c in overview.get("key_challenges", []))
        success_html = "".join(f"<li>✅ {_esc(s)}</li>" for s in overview.get("success_criteria", []))
        prereqs_html = "".join(f"<li>📌 {_esc(p)}</li>" for p in overview.get("prerequisites", []))
        return f"""
<div class="section">
    {self._mod_sh("1", "Executive Overview", "🎯")}
    <div style="background:linear-gradient(135deg,#ede9fe,#f5f3ff);border-left:4px solid var(--accent);padding:1.2rem 1.5rem;border-radius:0 8px 8px 0;margin-bottom:1.5rem;">
        <p style="font-size:1.05rem;line-height:1.8;">{_esc(overview.get('strategy_rationale', 'N/A'))}</p>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:1rem;margin-bottom:1.5rem;">
        <div style="background:#fff;border:1px solid var(--gray-200);border-radius:10px;padding:1rem;text-align:center;">
            <div style="font-size:2rem;font-weight:800;color:var(--accent);">{_esc(overview.get('total_estimated_effort','N/A'))}</div>
            <div style="color:var(--gray-500);font-size:0.85rem;margin-top:0.3rem;">Total Effort</div>
        </div>
        <div style="background:#fff;border:1px solid var(--gray-200);border-radius:10px;padding:1rem;text-align:center;">
            <div style="font-size:1.1rem;font-weight:700;color:var(--accent);">{_esc(overview.get('team_size_recommendation','N/A'))}</div>
            <div style="color:var(--gray-500);font-size:0.85rem;margin-top:0.3rem;">Recommended Team</div>
        </div>
    </div>
    {"<h3>⚠️ Key Challenges</h3><ul>" + challenges_html + "</ul>" if challenges_html else ""}
    {"<h3>✅ Success Criteria</h3><ul>" + success_html + "</ul>" if success_html else ""}
    {"<h3>📌 Prerequisites</h3><ul>" + prereqs_html + "</ul>" if prereqs_html else ""}
</div>"""

    # ── Section: Migration Steps ────────────────────────────
    def _mod_section_steps(self, steps: list) -> str:
        if not steps:
            return f'<div class="section">{self._mod_sh("2", "Migration Steps", "📋")}<p>No migration steps defined.</p></div>'
        steps_html = ""
        for s in steps:
            if not isinstance(s, dict):
                continue
            files_html = ""
            if s.get("files_involved"):
                files_html = "<div style='margin-top:0.6rem;'><strong>📁 Files Involved:</strong> " + \
                    " ".join(f'<code style="background:var(--gray-100);padding:1px 6px;border-radius:4px;font-size:0.8rem;">{_esc(f)}</code>' for f in s["files_involved"]) + "</div>"
            subtasks_html = ""
            for st in (s.get("sub_tasks") or []):
                if isinstance(st, dict):
                    code_block = ""
                    if st.get("command_or_code"):
                        code_block = f'<pre style="background:#1e1e2e;color:#cdd6f4;padding:0.8rem 1rem;border-radius:6px;overflow-x:auto;font-size:0.8rem;margin:0.4rem 0;">{_esc(st["command_or_code"])}</pre>'
                    subtasks_html += f"""<div style="border-left:3px solid var(--gray-300);padding:0.5rem 0 0.5rem 1rem;margin-bottom:0.6rem;">
                        <div style="font-weight:600;color:var(--gray-700);">▸ {_esc(st.get('task',''))}</div>
                        {code_block}
                        {"<div style='color:var(--gray-500);font-size:0.82rem;font-style:italic;margin-top:0.2rem;'>💡 " + _esc(st['notes']) + "</div>" if st.get('notes') else ""}
                    </div>"""
            criteria_html = ""
            if s.get("acceptance_criteria"):
                criteria_html = "<div style='margin-top:0.8rem;'><strong>✅ Acceptance Criteria:</strong><ul style='margin-top:0.3rem;'>" + \
                    "".join(f"<li style='color:var(--success);'>{_esc(c)}</li>" for c in s["acceptance_criteria"]) + "</ul></div>"
            risks_html = ""
            if s.get("risks"):
                risks_html = "<div style='margin-top:0.6rem;'><strong>⚠️ Step Risks:</strong><ul style='margin-top:0.3rem;'>" + \
                    "".join(f"<li style='color:var(--danger);font-size:0.88rem;'>{_esc(r)}</li>" for r in s["risks"]) + "</ul></div>"
            phase_badge = f'<span style="background:var(--primary-light);color:var(--primary-dark);border-radius:10px;padding:2px 10px;font-size:0.78rem;font-weight:600;">{_esc(s.get("phase",""))}</span>' if s.get("phase") else ""
            steps_html += f"""
<div style="border:1px solid var(--gray-200);border-radius:12px;padding:1.5rem;margin-bottom:1.2rem;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,0.04);">
    <div style="display:flex;align-items:flex-start;gap:1rem;">
        <div style="min-width:2.8rem;height:2.8rem;background:linear-gradient(135deg,#6d28d9,#8b5cf6);color:#fff;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:1.1rem;flex-shrink:0;">{s.get('step','?')}</div>
        <div style="flex:1;">
            <div style="display:flex;align-items:center;gap:0.6rem;flex-wrap:wrap;margin-bottom:0.5rem;">
                <strong style="font-size:1.05rem;color:var(--gray-900);">{_esc(s.get('title',''))}</strong>
                {phase_badge}
            </div>
            <p style="color:var(--gray-600);line-height:1.7;margin-bottom:0.8rem;">{_esc(s.get('description',''))}</p>
            <div style="display:flex;gap:1.5rem;flex-wrap:wrap;font-size:0.85rem;color:var(--gray-500);margin-bottom:0.8rem;">
                <span>⏱️ <strong>Effort:</strong> {_esc(s.get('effort','N/A'))}</span>
                <span>📅 <strong>Duration:</strong> {_esc(s.get('duration','N/A'))}</span>
                <span>👤 <strong>Owner:</strong> {_esc(s.get('owner','N/A'))}</span>
            </div>
            {files_html}
            {"<h4 style='margin:0.8rem 0 0.4rem;color:var(--gray-700);'>Sub-tasks</h4>" + subtasks_html if subtasks_html else ""}
            {criteria_html}
            {risks_html}
        </div>
    </div>
</div>"""
        return f'<div class="section">{self._mod_sh("2", "Migration Steps", "📋")}{steps_html}</div>'

    # ── Section: File-Level Changes ─────────────────────────
    def _mod_section_file_changes(self, file_changes: list) -> str:
        if not file_changes:
            return ""
        action_colours = {"modify": "#3b82f6", "create": "#10b981", "delete": "#ef4444", "rename": "#f59e0b"}
        cards_html = ""
        for fc in file_changes:
            if not isinstance(fc, dict):
                continue
            action = (fc.get("action") or "modify").lower()
            a_colour = action_colours.get(action, "#6b7280")
            changes_html = ""
            for ch in (fc.get("specific_changes") or []):
                if not isinstance(ch, dict):
                    continue
                before = ch.get("before_hint", "")
                after = ch.get("after_hint", "")
                diff_html = ""
                if before or after:
                    diff_html = f"""<div style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem;margin-top:0.5rem;">
                        {"<div><div style='font-size:0.75rem;color:var(--danger);font-weight:600;margin-bottom:2px;'>BEFORE</div><pre style='background:#fff5f5;border:1px solid #fecaca;padding:0.5rem;border-radius:4px;font-size:0.78rem;overflow-x:auto;'>" + _esc(before) + "</pre></div>" if before else ""}
                        {"<div><div style='font-size:0.75rem;color:var(--success);font-weight:600;margin-bottom:2px;'>AFTER</div><pre style='background:#f0fdf4;border:1px solid #bbf7d0;padding:0.5rem;border-radius:4px;font-size:0.78rem;overflow-x:auto;'>" + _esc(after) + "</pre></div>" if after else ""}
                    </div>"""
                p = (ch.get("priority") or "medium").lower()
                p_colour = self._impact_colour(p)
                changes_html += f"""<div style="border-top:1px solid var(--gray-100);padding-top:0.7rem;margin-top:0.7rem;">
                    <div style="display:flex;align-items:center;gap:0.6rem;margin-bottom:0.3rem;">
                        <span style="background:{p_colour};color:#fff;border-radius:8px;padding:1px 8px;font-size:0.72rem;font-weight:700;">{_esc(p).upper()}</span>
                        <span style="font-weight:600;color:var(--gray-700);">{_esc(ch.get('change_type',''))}</span>
                    </div>
                    <p style="color:var(--gray-600);font-size:0.88rem;">{_esc(ch.get('description',''))}</p>
                    {diff_html}
                </div>"""
            cards_html += f"""
<div style="border:1px solid var(--gray-200);border-radius:10px;padding:1.2rem 1.5rem;margin-bottom:1rem;background:#fff;">
    <div style="display:flex;align-items:center;gap:0.8rem;margin-bottom:0.6rem;">
        <span style="background:{a_colour};color:#fff;border-radius:6px;padding:2px 8px;font-size:0.75rem;font-weight:700;">{_esc(action).upper()}</span>
        <code style="background:var(--gray-100);padding:3px 8px;border-radius:5px;font-size:0.85rem;color:var(--gray-800);">{_esc(fc.get('file',''))}</code>
    </div>
    <p style="color:var(--gray-600);font-size:0.9rem;margin-bottom:0.3rem;">{_esc(fc.get('reason',''))}</p>
    {changes_html}
</div>"""
        return f'<div class="section">{self._mod_sh("3", "File-Level Changes", "📝")}{cards_html}</div>'

    # ── Section: Target Architecture ────────────────────────
    def _mod_section_architecture(self, arch: dict) -> str:
        if not isinstance(arch, dict):
            return ""
        components = arch.get("components", [])
        comp_html = ""
        if components:
            for c in components:
                if isinstance(c, str):
                    comp_html += f'<li>{_esc(c)}</li>'
                elif isinstance(c, dict):
                    comp_html += f"""<div style="border:1px solid var(--gray-200);border-radius:8px;padding:1rem;background:#fff;margin-bottom:0.8rem;">
                        <div style="display:flex;align-items:center;gap:0.6rem;margin-bottom:0.4rem;">
                            <strong style="color:var(--gray-800);">{_esc(c.get('name',''))}</strong>
                            {"<span style='background:var(--info-bg);color:var(--info);border-radius:6px;padding:1px 8px;font-size:0.75rem;font-weight:600;'>" + _esc(c.get('type','')) + "</span>" if c.get('type') else ""}
                        </div>
                        {"<p style='color:var(--gray-600);font-size:0.88rem;margin-bottom:0.3rem;'>" + _esc(c.get('description','')) + "</p>" if c.get('description') else ""}
                        {"<p style='font-size:0.82rem;color:var(--gray-500);'>☁️ Cloud Service: <strong>" + _esc(c.get('cloud_equivalent','')) + "</strong></p>" if c.get('cloud_equivalent') else ""}
                        {"<p style='font-size:0.82rem;color:var(--gray-500);'>📈 Scaling: " + _esc(c.get('scaling_strategy','')) + "</p>" if c.get('scaling_strategy') else ""}
                    </div>"""
        details_html = ""
        for label, key in [("Data Flow 🔄", "data_flow"), ("Networking 🌐", "networking"), ("Security Model 🔒", "security_model")]:
            if arch.get(key):
                details_html += f'<div style="margin-bottom:0.8rem;"><strong>{label}:</strong><p style="color:var(--gray-600);margin-top:0.3rem;">{_esc(arch[key])}</p></div>'
        return f"""<div class="section">
    {self._mod_sh("4", "Target Architecture", "🏗️")}
    <div style="background:var(--primary-light);border-left:4px solid var(--primary);padding:1rem 1.5rem;border-radius:0 8px 8px 0;margin-bottom:1.2rem;">
        <p><strong>Pattern:</strong> {_esc(arch.get('pattern','N/A'))}</p>
        <p style="margin-top:0.4rem;">{_esc(arch.get('description',''))}</p>
    </div>
    {details_html}
    {"<h3>Components</h3>" + comp_html if comp_html else ""}
</div>"""

    # ── Section: Service Mapping ─────────────────────────────
    def _mod_section_services(self, services: list) -> str:
        if not services:
            return ""
        rows = ""
        for s in services:
            if not isinstance(s, dict):
                continue
            mc = (s.get("migration_complexity") or "medium").lower()
            mc_colour = self._complexity_colour(mc)
            dmr = s.get("data_migration_required")
            dmr_badge = f'<span style="color:{"var(--danger)" if dmr else "var(--success)"};">{"⚠️ Yes" if dmr else "✅ No"}</span>'
            config_html = ""
            if s.get("config_changes"):
                config_html = "<ul style='margin:0.3rem 0 0 1rem;font-size:0.82rem;'>" + "".join(f"<li>{_esc(cc)}</li>" for cc in s["config_changes"]) + "</ul>"
            rows += f"""<tr>
                <td><code style="font-size:0.85rem;">{_esc(s.get('current',''))}</code></td>
                <td><code style="font-size:0.85rem;">{_esc(s.get('target',''))}</code></td>
                <td style="font-weight:600;color:var(--primary-dark);">{_esc(s.get('cloud_service',''))}</td>
                <td><span style="background:{mc_colour};color:#fff;border-radius:6px;padding:1px 8px;font-size:0.75rem;font-weight:700;">{_esc(mc).upper()}</span></td>
                <td>{dmr_badge}</td>
                <td style="font-size:0.85rem;">{_esc(s.get('rationale',''))}{config_html}</td>
            </tr>"""
        return f"""<div class="section">
    {self._mod_sh("5", "Service Mapping", "🔄")}
    <div style="overflow-x:auto;">
        <table>
            <tr><th>Current</th><th>Target</th><th>Cloud Service</th><th>Complexity</th><th>Data Migration</th><th>Rationale &amp; Config Changes</th></tr>
            {rows}
        </table>
    </div>
</div>"""

    # ── Section: Infrastructure as Code ─────────────────────
    def _mod_section_iac(self, iac: dict) -> str:
        if not isinstance(iac, dict) or not iac:
            return ""
        resources_html = "".join(f"<li>{_esc(r)}</li>" for r in (iac.get("key_resources") or []))
        snippet_html = ""
        if iac.get("sample_snippet"):
            snippet_html = f'<h3 style="margin-top:1rem;">📄 Sample Snippet</h3><pre style="background:#1e1e2e;color:#cdd6f4;padding:1rem;border-radius:8px;overflow-x:auto;font-size:0.82rem;">{_esc(iac["sample_snippet"])}</pre>'
        return f"""<div class="section">
    {self._mod_sh("6", "Infrastructure as Code", "🏗️")}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:1rem;margin-bottom:1rem;">
        <div style="background:var(--info-bg);border:1px solid var(--info);border-radius:8px;padding:1rem;">
            <strong style="color:var(--info);">Recommended Tool</strong>
            <p style="font-size:1.1rem;font-weight:700;color:var(--gray-800);margin-top:0.3rem;">{_esc(iac.get('tool','N/A'))}</p>
        </div>
        {"<div style='background:var(--gray-50);border:1px solid var(--gray-200);border-radius:8px;padding:1rem;'><strong>Repo Structure</strong><p style='font-size:0.88rem;color:var(--gray-600);margin-top:0.3rem;'>" + _esc(iac.get('repository_structure','N/A')) + "</p></div>" if iac.get('repository_structure') else ""}
    </div>
    {"<h3>Key Resources to Provision</h3><ul>" + resources_html + "</ul>" if resources_html else ""}
    {snippet_html}
</div>"""

    # ── Section: CI/CD Pipeline ──────────────────────────────
    def _mod_section_cicd(self, cicd: dict) -> str:
        if not isinstance(cicd, dict) or not cicd:
            return ""
        stages_html = ""
        for stage in (cicd.get("pipeline_stages") or []):
            if not isinstance(stage, dict):
                continue
            tools_html = " ".join(f'<code style="background:var(--gray-100);padding:1px 6px;border-radius:4px;font-size:0.8rem;">{_esc(t)}</code>' for t in (stage.get("tools") or []))
            sample_html = ""
            if stage.get("sample_config"):
                sample_html = f'<pre style="background:#1e1e2e;color:#cdd6f4;padding:0.7rem;border-radius:6px;font-size:0.78rem;overflow-x:auto;margin-top:0.5rem;">{_esc(stage["sample_config"])}</pre>'
            stages_html += f"""<div style="border-left:4px solid var(--primary);padding:0.8rem 1rem;margin-bottom:0.8rem;background:#fff;border-radius:0 8px 8px 0;">
                <strong style="color:var(--primary-dark);">{_esc(stage.get('stage',''))}</strong>
                <p style="color:var(--gray-600);font-size:0.88rem;margin:0.3rem 0;">{_esc(stage.get('description',''))}</p>
                {tools_html}
                {sample_html}
            </div>"""
        return f"""<div class="section">
    {self._mod_sh("7", "CI/CD Pipeline", "⚙️")}
    <div style="background:var(--primary-light);border-radius:8px;padding:0.8rem 1.2rem;margin-bottom:1rem;">
        <strong>Recommended Tool:</strong> {_esc(cicd.get('recommended_tool','N/A'))}
    </div>
    {stages_html or '<p>No pipeline stages defined.</p>'}
</div>"""

    # ── Section: Cost Considerations ─────────────────────────
    def _mod_section_costs(self, costs: dict) -> str:
        if not isinstance(costs, dict):
            return ""
        breakdown = costs.get("cost_breakdown") or []
        breakdown_html = ""
        if breakdown:
            rows = "".join(f"<tr><td>{_esc(b.get('service',''))}</td><td style='font-weight:600;'>{_esc(b.get('estimated_cost',''))}</td><td style='font-size:0.85rem;color:var(--gray-500);'>{_esc(b.get('notes',''))}</td></tr>" for b in breakdown if isinstance(b, dict))
            breakdown_html = f"<h3>Cost Breakdown</h3><table><tr><th>Service</th><th>Est. Monthly Cost</th><th>Notes</th></tr>{rows}</table>"
        drivers_html = "".join(f"<li>{_esc(d)}</li>" for d in (costs.get("cost_drivers") or []))
        tips_html = "".join(f"<li>💡 {_esc(t)}</li>" for t in (costs.get("optimization_tips") or []))
        return f"""<div class="section">
    {self._mod_sh("8", "Cost Considerations", "💰")}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:1rem;margin-bottom:1.5rem;">
        <div style="background:var(--success-bg);border:1px solid var(--success);border-radius:10px;padding:1.2rem;text-align:center;">
            <div style="font-size:1.6rem;font-weight:800;color:var(--success);">{_esc(costs.get('estimated_monthly_cost','N/A'))}</div>
            <div style="color:var(--gray-500);font-size:0.82rem;margin-top:0.3rem;">Estimated Monthly Cost</div>
        </div>
        <div style="background:var(--warning-bg);border:1px solid var(--warning);border-radius:10px;padding:1.2rem;text-align:center;">
            <div style="font-size:1.3rem;font-weight:700;color:var(--warning);">{_esc(costs.get('one_time_migration_cost','N/A'))}</div>
            <div style="color:var(--gray-500);font-size:0.82rem;margin-top:0.3rem;">One-Time Migration Cost</div>
        </div>
    </div>
    {breakdown_html}
    {"<h3>Cost Drivers</h3><ul>" + drivers_html + "</ul>" if drivers_html else ""}
    {"<h3>Optimization Tips</h3><ul style='color:var(--success);'>" + tips_html + "</ul>" if tips_html else ""}
    {"<div style='margin-top:1rem;padding:0.8rem 1rem;background:var(--gray-50);border-radius:8px;border:1px solid var(--gray-200);'><strong>vs. Current Infrastructure:</strong> " + _esc(costs.get('cost_comparison','N/A')) + "</div>" if costs.get('cost_comparison') else ""}
</div>"""

    # ── Section: Risks & Mitigation ──────────────────────────
    def _mod_section_risks(self, risks: list) -> str:
        if not risks:
            return ""
        cat_icons = {"Technical": "🔧", "Operational": "⚙️", "Organisational": "👥", "Data": "🗄️", "Security": "🔒"}
        cards_html = ""
        for r in risks:
            if not isinstance(r, dict):
                continue
            impact = (r.get("impact") or "medium").lower()
            i_colour = self._impact_colour(impact)
            prob = (r.get("probability") or "medium").lower()
            cat = r.get("category", "Technical")
            icon = cat_icons.get(cat, "⚠️")
            cards_html += f"""<div style="border:1px solid var(--gray-200);border-radius:10px;padding:1.2rem 1.5rem;margin-bottom:1rem;background:#fff;border-left:4px solid {i_colour};">
                <div style="display:flex;align-items:center;gap:0.7rem;flex-wrap:wrap;margin-bottom:0.6rem;">
                    <span style="font-size:1.1rem;">{icon}</span>
                    <strong style="color:var(--gray-800);font-size:1rem;">{_esc(r.get('risk',''))}</strong>
                    <span style="background:{i_colour};color:#fff;border-radius:8px;padding:1px 8px;font-size:0.72rem;font-weight:700;">IMPACT: {_esc(impact).upper()}</span>
                    <span style="background:var(--gray-200);color:var(--gray-700);border-radius:8px;padding:1px 8px;font-size:0.72rem;font-weight:600;">PROB: {_esc(prob).upper()}</span>
                    <span style="background:var(--info-bg);color:var(--info);border-radius:8px;padding:1px 8px;font-size:0.72rem;">{_esc(cat)}</span>
                </div>
                <p style="color:var(--gray-600);margin-bottom:0.7rem;">{_esc(r.get('description',''))}</p>
                <div style="background:var(--success-bg);border-radius:6px;padding:0.6rem 0.8rem;margin-bottom:0.5rem;">
                    <strong style="color:var(--success);">✅ Mitigation:</strong> <span style="font-size:0.9rem;">{_esc(r.get('mitigation','N/A'))}</span>
                </div>
                {"<div style='background:var(--warning-bg);border-radius:6px;padding:0.6rem 0.8rem;margin-bottom:0.5rem;'><strong style='color:var(--warning);'>🔄 Contingency:</strong> <span style='font-size:0.9rem;'>" + _esc(r['contingency']) + "</span></div>" if r.get('contingency') else ""}
                {"<div style='font-size:0.82rem;color:var(--gray-500);'>👤 Owner: <strong>" + _esc(r['owner']) + "</strong></div>" if r.get('owner') else ""}
            </div>"""
        return f'<div class="section">{self._mod_sh("9", "Risks & Mitigation", "⚠️")}{cards_html}</div>'

    # ── Section: Timeline ────────────────────────────────────
    def _mod_section_timeline(self, timeline: dict) -> str:
        if not isinstance(timeline, dict):
            return ""
        phases = timeline.get("phases") or []
        milestones = timeline.get("milestones") or []
        critical_path = timeline.get("critical_path") or []
        phases_html = ""
        for ph in phases:
            if not isinstance(ph, dict):
                continue
            deliverables_html = "".join(f"<li>{_esc(d)}</li>" for d in (ph.get("deliverables") or []))
            pct = 0
            try:
                sw = int(ph.get("start_week", 1))
                ew = int(ph.get("end_week", sw))
                total = int(timeline.get("total_duration", "12").split()[0]) if timeline.get("total_duration") else 12
                pct = min(100, int(((ew - sw + 1) / max(total, 1)) * 100))
            except Exception:
                pct = 20
            phases_html += f"""<div style="border:1px solid var(--gray-200);border-radius:8px;padding:1rem 1.2rem;margin-bottom:0.8rem;background:#fff;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem;">
                    <strong style="color:var(--gray-800);">{_esc(ph.get('name',''))}</strong>
                    <span style="font-size:0.82rem;color:var(--gray-500);">Week {_esc(str(ph.get('start_week','?')))} – {_esc(str(ph.get('end_week','?')))} ({_esc(ph.get('duration',''))})</span>
                </div>
                <div style="background:var(--gray-100);border-radius:6px;height:6px;overflow:hidden;margin-bottom:0.6rem;">
                    <div style="background:linear-gradient(90deg,#6d28d9,#8b5cf6);height:100%;width:{pct}%;border-radius:6px;"></div>
                </div>
                {"<ul style='font-size:0.85rem;color:var(--gray-600);'>" + deliverables_html + "</ul>" if deliverables_html else ""}
            </div>"""
        milestones_html = ""
        for m in milestones:
            if not isinstance(m, dict):
                continue
            milestones_html += f"""<div style="display:flex;align-items:flex-start;gap:0.8rem;margin-bottom:0.8rem;">
                <div style="min-width:2.2rem;background:var(--accent);color:#fff;border-radius:6px;padding:3px 6px;text-align:center;font-size:0.78rem;font-weight:700;">W{_esc(str(m.get('week','?')))}</div>
                <div>
                    <strong style="color:var(--gray-800);">{_esc(m.get('name',''))}</strong>
                    <p style="font-size:0.85rem;color:var(--gray-600);">{_esc(m.get('description',''))}</p>
                    {"<p style='font-size:0.8rem;color:var(--success);'>🚦 Go/No-Go: " + _esc(m['go_no_go_criteria']) + "</p>" if m.get('go_no_go_criteria') else ""}
                </div>
            </div>"""
        cp_html = "".join(f"<li>🔴 {_esc(c)}</li>" for c in critical_path)
        return f"""<div class="section">
    {self._mod_sh("10", "Timeline", "📅")}
    <div style="background:linear-gradient(135deg,#ede9fe,#f5f3ff);border-radius:10px;padding:1rem 1.5rem;margin-bottom:1.5rem;text-align:center;">
        <div style="font-size:2rem;font-weight:800;color:var(--accent);">{_esc(timeline.get('total_duration','N/A'))}</div>
        <div style="color:var(--gray-500);">Total Duration</div>
    </div>
    {"<h3>Phases</h3>" + phases_html if phases_html else ""}
    {"<h3>Milestones</h3>" + milestones_html if milestones_html else ""}
    {"<h3 style='color:var(--danger);'>🔴 Critical Path</h3><ul>" + cp_html + "</ul>" if cp_html else ""}
</div>"""

    # ── Section: Testing Strategy ────────────────────────────
    def _mod_section_testing(self, testing: dict) -> str:
        if not isinstance(testing, dict) or not testing:
            return ""
        sections = [
            ("🔬 Pre-Migration Tests", "pre_migration"),
            ("🔄 During Migration Tests", "during_migration"),
            ("✅ Post-Migration Acceptance Tests", "post_migration"),
        ]
        content_html = ""
        for label, key in sections:
            items = testing.get(key) or []
            if items:
                content_html += f'<h3>{label}</h3><ul>' + "".join(f"<li>{_esc(i)}</li>" for i in items) + "</ul>"
        rollback = testing.get("rollback_plan", "")
        if rollback:
            content_html += f'<div style="background:var(--danger-bg);border:1px solid var(--danger);border-radius:8px;padding:1rem 1.2rem;margin-top:1rem;"><strong style="color:var(--danger);">🔄 Rollback Plan</strong><p style="margin-top:0.5rem;color:var(--gray-700);">{_esc(rollback)}</p></div>'
        return f'<div class="section">{self._mod_sh("11", "Testing Strategy", "🧪")}{content_html}</div>'

    # ── Section: Team & Skills ───────────────────────────────
    def _mod_section_team(self, team: dict) -> str:
        if not isinstance(team, dict) or not team:
            return ""
        skills_html = "".join(f"<li>🎯 {_esc(s)}</li>" for s in (team.get("required_skills") or []))
        training_html = "".join(f"<li>📚 {_esc(t)}</li>" for t in (team.get("training_recommendations") or []))
        return f"""<div class="section">
    {self._mod_sh("12", "Team & Skills", "👥")}
    {"<h3>Required Skills</h3><ul>" + skills_html + "</ul>" if skills_html else ""}
    {"<h3>Training Recommendations</h3><ul>" + training_html + "</ul>" if training_html else ""}
    {"<div style='background:var(--info-bg);border:1px solid var(--info);border-radius:8px;padding:1rem 1.2rem;margin-top:1rem;'><strong style='color:var(--info);'>🤝 External Support:</strong><p style='margin-top:0.4rem;'>" + _esc(team.get('external_support','')) + "</p></div>" if team.get('external_support') else ""}
</div>"""

    # ── Main Modernization Report ────────────────────────────
    def generate_modernization_report(self, data: dict) -> str:
        """Generate a comprehensive, detailed modernization plan report (HTML)."""
        project_name = data.get("project_name", "Unknown Project")
        transformation = data.get("transformation_type", "Unknown")
        target_cloud = data.get("target_cloud", "Unknown")
        now = datetime.now(timezone.utc)

        overview   = data.get("executive_overview") or {}
        steps      = data.get("migration_steps") or []
        file_chgs  = data.get("file_level_changes") or []
        arch       = data.get("target_architecture") or {}
        services   = data.get("service_mapping") or []
        iac        = data.get("infrastructure_as_code") or {}
        cicd       = data.get("ci_cd_pipeline") or {}
        costs      = data.get("cost_considerations") or {}
        risks      = data.get("risks_and_mitigation") or []
        timeline   = data.get("timeline_estimate") or {}
        testing    = data.get("testing_strategy") or {}
        team       = data.get("team_and_skills") or {}

        # TOC
        toc_items = [
            ("ms1", "Executive Overview"), ("ms2", "Migration Steps"), ("ms3", "File-Level Changes"),
            ("ms4", "Target Architecture"), ("ms5", "Service Mapping"), ("ms6", "Infrastructure as Code"),
            ("ms7", "CI/CD Pipeline"), ("ms8", "Cost Considerations"), ("ms9", "Risks & Mitigation"),
            ("ms10", "Timeline"), ("ms11", "Testing Strategy"), ("ms12", "Team & Skills"),
        ]
        toc_html = "".join(f'<li><a href="#{anchor}">{label}</a></li>' for anchor, label in toc_items)

        # Stats bar
        step_count = len(steps)
        file_count = len(file_chgs)
        risk_count = len(risks)
        total_dur  = (timeline.get("total_duration", "N/A") if isinstance(timeline, dict) else "N/A")

        html = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Modernization Plan – {_esc(project_name)}</title>
    <style>
{REPORT_CSS}
.mod-stat {{ background:#fff;border:1px solid var(--gray-200);border-radius:10px;padding:1rem;text-align:center; }}
.mod-stat .val {{ font-size:2rem;font-weight:800;color:var(--accent); }}
.mod-stat .lbl {{ color:var(--gray-500);font-size:0.82rem;margin-top:0.2rem; }}
    </style>
</head>
<body>
<div class="container">
    <!-- Cover -->
    <div class="cover" style="background:linear-gradient(135deg,#4c1d95,#7c3aed,#8b5cf6);">
        <div style="display:inline-block;background:rgba(255,255,255,0.15);border-radius:8px;padding:4px 14px;font-size:0.82rem;margin-bottom:1rem;">MODERNIZATION PLAN</div>
        <h1 style="font-size:2.4rem;margin-bottom:0.5rem;">🚀 {_esc(project_name)}</h1>
        <div class="subtitle" style="opacity:0.85;font-size:1.05rem;margin-bottom:1.2rem;">Cloud Modernization &amp; Migration Roadmap</div>
        <div class="meta">
            <span>Strategy: <strong>{_esc(transformation).replace('_',' ').title()}</strong></span>
            <span>Target Cloud: <strong>{_esc(target_cloud).replace('_',' ').title()}</strong></span>
            <span>Generated: <strong>{now.strftime('%Y-%m-%d')}</strong></span>
        </div>
    </div>

    <!-- Stats Bar -->
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:1rem;margin-bottom:2rem;">
        <div class="mod-stat"><div class="val">{step_count}</div><div class="lbl">Migration Steps</div></div>
        <div class="mod-stat"><div class="val">{file_count}</div><div class="lbl">Files to Change</div></div>
        <div class="mod-stat"><div class="val">{risk_count}</div><div class="lbl">Identified Risks</div></div>
        <div class="mod-stat"><div class="val" style="font-size:1.4rem;">{_esc(total_dur)}</div><div class="lbl">Total Duration</div></div>
    </div>

    <!-- Table of Contents -->
    <div class="section" style="background:var(--gray-50);border:1px solid var(--gray-200);">
        <h2 style="margin-bottom:0.8rem;font-size:1.1rem;">📑 Table of Contents</h2>
        <ol style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:0.3rem 2rem;">{toc_html}</ol>
    </div>

    {self._mod_section_overview(overview)}
    {self._mod_section_steps(steps)}
    {self._mod_section_file_changes(file_chgs)}
    {self._mod_section_architecture(arch)}
    {self._mod_section_services(services)}
    {self._mod_section_iac(iac)}
    {self._mod_section_cicd(cicd)}
    {self._mod_section_costs(costs)}
    {self._mod_section_risks(risks)}
    {self._mod_section_timeline(timeline)}
    {self._mod_section_testing(testing)}
    {self._mod_section_team(team)}

    <div class="footer">
        <p><strong>Code Analysis &amp; Modernization Platform</strong></p>
        <p>{now.strftime('%Y-%m-%d %H:%M:%S UTC')}</p>
        <p style="margin-top:0.3rem;font-size:0.8rem;opacity:0.7;">This plan was generated using AI-powered analysis. Review and validate all steps with your team before execution.</p>
    </div>
</div>
</body>
</html>"""
        return html


# Singleton
report_generator = ReportGenerator()
