"""
Document generator service — enterprise-grade PDF and DOCX reports.

Design goals:
 * DOCX: proper styles, no double-numbering in TOC, running header/footer
         with "Page X of Y" via XML field codes, coloured section headings.
 * PDF:  ReportLab Platypus, dark-blue cover page with score tiles,
         blue section banners, running header+footer on every content page.
 * Both: identical 22-section structure matching the HTML report.
"""
from __future__ import annotations

import io
import json
from typing import Any
from datetime import datetime, timezone

import structlog

logger = structlog.get_logger()

# ──────────────────────────────────────────────────────────────────────────────
# Shared helpers
# ──────────────────────────────────────────────────────────────────────────────

def _s(val: Any, default: str = "N/A") -> str:
    if val is None:
        return default
    if isinstance(val, (list, dict)):
        return json.dumps(val, default=str)
    return str(val)


# ReportLab-safe text helper.
# LLM-generated text may contain arbitrary HTML/XML tags and bare & < > chars
# that cause ReportLab's XML paragraph parser to raise.  The safest approach is
# to strip ALL tags and XML-escape the remaining plain text.
import re as _re

_STRIP_TAGS = _re.compile(r'<[^>]+>')

def _rl(val: Any, default: str = "N/A") -> str:
    """
    Return a ReportLab-safe plain-text string from *val*.

    All HTML/XML tags are stripped; the remaining text is XML-escaped so that
    bare '&', '<', and '>' do not break ReportLab's Paragraph XML parser.
    """
    text = _s(val, default)
    # Strip every tag
    text = _STRIP_TAGS.sub('', text)
    # XML-escape special chars
    text = text.replace('&', '&amp;')
    text = text.replace('<', '&lt;')
    text = text.replace('>', '&gt;')
    return text

def _n(val: Any, default: str = "N/A") -> str:
    if val is None:
        return default
    try:
        return f"{int(val):,}"
    except (ValueError, TypeError):
        return str(val)

def _score_label(score: Any) -> str:
    if isinstance(score, (int, float)):
        if score >= 70:
            return "Good"
        if score >= 40:
            return "Fair"
        return "Needs Improvement"
    return "N/A"

def _clean(val: Any) -> str:
    return _s(val).replace("_", " ").title()

def _extract(data: dict) -> dict:
    """Normalise the heterogeneous report data dict."""
    ts    = data.get("tech_stack") or {}
    cloud = data.get("cloud_readiness") or {}
    perf  = data.get("performance") or {}
    cr    = cloud.get("cloud_readiness", cloud) if isinstance(cloud, dict) else cloud
    cloud_score  = cr.get("score", "N/A") if isinstance(cr, dict) else "N/A"
    perf_inner   = perf.get("performance", {}) if isinstance(perf.get("performance"), dict) else {}
    perf_score   = perf_inner.get("score", perf.get("score", "N/A"))
    return dict(
        project_name  = data.get("project_name", "Unknown Project"),
        now           = datetime.now(timezone.utc),
        es            = data.get("executive_summary") or {},
        ts            = ts,
        sec           = data.get("security_findings") or {},
        quality       = data.get("code_quality") or {},
        cloud         = cloud,
        cr            = cr if isinstance(cr, dict) else {},
        cloud_score   = cloud_score,
        recs          = data.get("recommendations") or [],
        perf          = perf,
        perf_inner    = perf_inner,
        perf_score    = perf_score,
        fs            = data.get("file_stats") or {},
        languages     = data.get("languages") or {},
        frameworks    = data.get("frameworks") or [],
        structural    = data.get("structural") or {},
        deployment    = data.get("deployment_strategy") or {},
        folder_structure = data.get("folder_structure"),
    )

# ══════════════════════════════════════════════════════════════════════════════
# DOCX Generator
# ══════════════════════════════════════════════════════════════════════════════

class DocxGenerator:
    _BLUE  = (0x1D, 0x4E, 0xD8)
    _DARK  = (0x1F, 0x29, 0x37)
    _GRAY  = (0x6B, 0x72, 0x80)
    _LIGHT = (0x9C, 0xA3, 0xAF)
    _GREEN = (0x05, 0x96, 0x69)
    _AMBER = (0xD9, 0x77, 0x06)
    _RED   = (0xDC, 0x26, 0x26)
    _WHITE = (0xFF, 0xFF, 0xFF)

    _SECTIONS = [
        "Executive Summary", "Project Overview & Scope", "Codebase Statistics",
        "Technology Stack Analysis", "Architecture Assessment", "Code Quality Analysis",
        "Security Assessment", "Performance & Scalability", "Cloud Readiness Assessment",
        "12-Factor App Compliance", "Dependency Analysis", "CI/CD & DevOps Assessment",
        "Containerization Readiness", "Testing & QA Assessment", "Documentation Assessment",
        "Deployment Strategy", "Modernization Recommendations", "Risk Assessment",
        "Effort & Cost Estimation", "Prioritised Action Plan", "Appendix",
    ]

    def generate(self, data: dict) -> bytes:
        from docx import Document
        from docx.shared import Pt, Cm, RGBColor
        from docx.enum.text import WD_ALIGN_PARAGRAPH
        from docx.oxml.ns import qn
        from docx.oxml import OxmlElement

        d = _extract(data)
        doc = Document()

        # Page margins
        for sec in doc.sections:
            sec.top_margin    = Cm(2.2)
            sec.bottom_margin = Cm(2.5)
            sec.left_margin   = Cm(2.54)
            sec.right_margin  = Cm(2.54)
            sec.header_distance = Cm(1.0)
            sec.footer_distance = Cm(1.2)

        # Style overrides
        normal = doc.styles["Normal"]
        normal.font.name = "Calibri"
        normal.font.size = Pt(10.5)
        normal.font.color.rgb = RGBColor(*self._DARK)
        normal.paragraph_format.space_after = Pt(4)

        for lvl, sz in [(1, 20), (2, 14), (3, 11)]:
            hs = doc.styles[f"Heading {lvl}"]
            hs.font.name = "Calibri"
            hs.font.size = Pt(sz)
            hs.font.bold = True
            hs.font.color.rgb = RGBColor(*self._BLUE)
            hs.paragraph_format.space_before = Pt(14 if lvl == 1 else 10)
            hs.paragraph_format.space_after  = Pt(6)

        # Running header + footer
        self._add_header_footer(doc, d["project_name"])

        # ── Cover page ──────────────────────────────
        self._cover(doc, d)
        doc.add_page_break()

        # ── Score Overview ──────────────────────────
        p = doc.add_heading("Score Overview", level=1)
        for run in p.runs:
            run.font.color.rgb = RGBColor(*self._BLUE)
        self._divider(doc)
        self._score_table(doc, d)
        doc.add_paragraph()

        # ── Table of Contents ───────────────────────
        p = doc.add_heading("Table of Contents", level=1)
        for run in p.runs:
            run.font.color.rgb = RGBColor(*self._BLUE)
        self._divider(doc)
        for i, title in enumerate(self._SECTIONS, 1):
            p = doc.add_paragraph(style="List Bullet")
            run = p.add_run(f"{i}.  {title}")
            run.font.size = Pt(10)
            run.font.color.rgb = RGBColor(*self._DARK)
        doc.add_page_break()

        # ── Sections 1-21 ───────────────────────────
        self._sec_exec_summary(doc, d)
        self._sec_project_overview(doc, d)
        self._sec_codebase_stats(doc, d)
        self._sec_tech_stack(doc, d)
        self._sec_architecture(doc, d)
        doc.add_page_break()
        self._sec_code_quality(doc, d)
        self._sec_security(doc, d)
        doc.add_page_break()
        self._sec_performance(doc, d)
        self._sec_cloud_readiness(doc, d)
        self._sec_twelve_factor(doc, d)
        doc.add_page_break()
        self._sec_dependencies(doc, d)
        self._sec_cicd(doc, d)
        self._sec_containerization(doc, d)
        self._sec_testing(doc, d)
        self._sec_documentation(doc, d)
        doc.add_page_break()
        self._sec_deployment(doc, d)
        self._sec_modernization(doc, d)
        self._sec_risk(doc, d)
        self._sec_effort(doc, d)
        doc.add_page_break()
        self._sec_action_plan(doc, d)
        self._sec_appendix(doc, d)

        buf = io.BytesIO()
        doc.save(buf)
        return buf.getvalue()

    # ── Section writers ────────────────────────────────────

    def _h(self, doc, num: int, title: str):
        from docx.shared import RGBColor
        p = doc.add_heading(f"{num}. {title}", level=1)
        for run in p.runs:
            run.font.color.rgb = RGBColor(*self._BLUE)
        self._divider(doc)

    def _h2(self, doc, title: str):
        from docx.shared import RGBColor
        p = doc.add_heading(title, level=2)
        for run in p.runs:
            run.font.color.rgb = RGBColor(*self._BLUE)

    def _h3(self, doc, title: str):
        from docx.shared import RGBColor
        p = doc.add_heading(title, level=3)
        for run in p.runs:
            run.font.color.rgb = RGBColor(*self._BLUE)

    def _kv(self, doc, rows):
        """Bold-key, plain-value two-column info table."""
        from docx.shared import Cm, Pt, RGBColor
        tbl = doc.add_table(rows=len(rows), cols=2)
        tbl.style = "Light Shading Accent 1"
        for i, (k, v) in enumerate(rows):
            cells = tbl.rows[i].cells
            cells[0].text = str(k)
            if cells[0].paragraphs[0].runs:
                cells[0].paragraphs[0].runs[0].bold = True
                cells[0].paragraphs[0].runs[0].font.color.rgb = RGBColor(*self._DARK)
            cells[1].text = str(v)
        for row in tbl.rows:
            row.cells[0].width = Cm(5.5)
        doc.add_paragraph()

    def _table(self, doc, headers, rows):
        """Styled data table with blue header row."""
        from docx.shared import Pt, RGBColor
        from docx.oxml import OxmlElement
        from docx.oxml.ns import qn
        if not rows:
            return
        tbl = doc.add_table(rows=1 + len(rows), cols=len(headers))
        tbl.style = "Light Shading Accent 1"
        hcells = tbl.rows[0].cells
        for i, h in enumerate(headers):
            hcells[i].text = str(h)
            for run in hcells[i].paragraphs[0].runs:
                run.bold = True
                run.font.size = Pt(9)
                run.font.color.rgb = RGBColor(*self._WHITE)
            tc_pr = hcells[i]._tc.get_or_add_tcPr()
            shd = OxmlElement("w:shd")
            shd.set(qn("w:val"),   "clear")
            shd.set(qn("w:color"), "auto")
            shd.set(qn("w:fill"),  "1E40AF")
            tc_pr.append(shd)
        for ri, row_data in enumerate(rows):
            cells = tbl.rows[ri + 1].cells
            for ci, val in enumerate(row_data):
                cells[ci].text = str(val)
                for run in cells[ci].paragraphs[0].runs:
                    run.font.size = Pt(9)
        doc.add_paragraph()

    def _callout(self, doc, text: str, good: bool = False):
        from docx.shared import Pt, RGBColor
        from docx.oxml import OxmlElement
        from docx.oxml.ns import qn
        p = doc.add_paragraph()
        p.paragraph_format.left_indent  = Pt(18)
        p.paragraph_format.space_before = Pt(4)
        p.paragraph_format.space_after  = Pt(8)
        pPr  = p._p.get_or_add_pPr()
        pBdr = OxmlElement("w:pBdr")
        left = OxmlElement("w:left")
        left.set(qn("w:val"),   "single")
        left.set(qn("w:sz"),    "12")
        left.set(qn("w:space"), "6")
        left.set(qn("w:color"), "059669" if good else "1D4ED8")
        pBdr.append(left)
        pPr.append(pBdr)
        run = p.add_run(text)
        run.font.size = Pt(9.5)
        run.font.color.rgb = RGBColor(*(self._GREEN if good else self._DARK))

    def _divider(self, doc):
        from docx.shared import Pt
        from docx.oxml import OxmlElement
        from docx.oxml.ns import qn
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after  = Pt(4)
        pPr  = p._p.get_or_add_pPr()
        pBdr = OxmlElement("w:pBdr")
        bot  = OxmlElement("w:bottom")
        bot.set(qn("w:val"),   "single")
        bot.set(qn("w:sz"),    "4")
        bot.set(qn("w:space"), "1")
        bot.set(qn("w:color"), "1D4ED8")
        pBdr.append(bot)
        pPr.append(pBdr)

    def _bold_inline(self, doc, label: str, value: str):
        from docx.shared import Pt
        p = doc.add_paragraph()
        r = p.add_run(label)
        r.bold = True
        p.add_run(value)
        return p

    # ── Section content ────────────────────────────────────

    def _sec_exec_summary(self, doc, d):
        self._h(doc, 1, "Executive Summary")
        es = d["es"]
        doc.add_paragraph(_s(es.get("summary"), "Analysis complete."))
        if es.get("key_findings"):
            self._h2(doc, "Key Findings")
            for f in es["key_findings"]:
                doc.add_paragraph(str(f), style="List Bullet")
        if es.get("top_recommendations"):
            self._h2(doc, "Top Recommendations")
            for r in es["top_recommendations"]:
                doc.add_paragraph(str(r), style="List Bullet")
        p = doc.add_paragraph()
        p.add_run("Overall Health: ").bold = True
        p.add_run(_clean(es.get("overall_health", "N/A")) + "   ")
        p.add_run("Risk Level: ").bold = True
        p.add_run(_clean(es.get("risk_level", "N/A")) + "   ")
        p.add_run("Est. Effort: ").bold = True
        p.add_run(_s(es.get("estimated_effort", "N/A")))

    def _sec_project_overview(self, doc, d):
        self._h(doc, 2, "Project Overview & Scope")
        self._kv(doc, [
            ("Project Name",        _s(d["project_name"])),
            ("Report Date",         d["now"].strftime("%B %d, %Y")),
            ("Total Files",         _n(d["fs"].get("total_files"))),
            ("Total Lines of Code", _n(d["fs"].get("total_lines"))),
            ("Languages Detected",  str(len(d["languages"]))),
            ("Frameworks",          ", ".join(d["frameworks"]) or "N/A"),
        ])
        doc.add_paragraph(
            "This report provides a comprehensive enterprise-grade assessment covering code quality, "
            "security posture, performance, cloud readiness, architecture patterns, dependency health, "
            "CI/CD maturity, containerisation feasibility, and a prioritised modernisation roadmap."
        )

    def _sec_codebase_stats(self, doc, d):
        self._h(doc, 3, "Codebase Statistics")
        langs = d["languages"]
        if langs and isinstance(langs, dict):
            rows = []
            for lang, info in langs.items():
                if isinstance(info, dict):
                    rows.append([str(lang),
                                 _n(info.get("file_count")),
                                 _n(info.get("line_count")),
                                 f"{_s(info.get('percentage', 'N/A'))}%"])
            if rows:
                self._table(doc, ["Language", "Files", "Lines", "%"], rows)
                return
        self._callout(doc, "No detailed language breakdown available.")

    def _sec_tech_stack(self, doc, d):
        self._h(doc, 4, "Technology Stack Analysis")
        ts = d["ts"]
        self._bold_inline(doc, "Primary Language: ", _s(ts.get("primary_language", "N/A")))
        if d["frameworks"]:
            self._h2(doc, "Frameworks & Libraries")
            for fw in d["frameworks"]:
                doc.add_paragraph(str(fw), style="List Bullet")
        stack = ts.get("tech_stack", {})
        if isinstance(stack, dict):
            for cat, items in stack.items():
                if isinstance(items, list) and items:
                    self._h3(doc, _clean(cat))
                    for item in items:
                        doc.add_paragraph(str(item), style="List Bullet")
        arch = ts.get("architecture_details", {}) or {}
        if arch:
            self._h2(doc, "Architecture Overview")
            for k, v in arch.items():
                if v and not isinstance(v, (list, dict)):
                    self._bold_inline(doc, f"{_clean(k)}: ", str(v))

    def _sec_architecture(self, doc, d):
        self._h(doc, 5, "Architecture Assessment")
        ts = d["ts"]
        structural = d["structural"]
        arch = ts.get("architecture_details", {}) or {}
        patterns = ts.get("code_patterns", {}) or {}
        self._kv(doc, [
            ("Architecture Pattern",  _s(arch.get("pattern", structural.get("architecture_pattern", "N/A")))),
            ("Complexity",            _clean(structural.get("complexity_assessment", "N/A"))),
            ("Organisation Quality",  _clean(structural.get("organization_quality", "N/A"))),
            ("Project Type",          _clean(structural.get("project_type", "N/A"))),
            ("Communication Style",   _s(arch.get("communication", "N/A"))),
        ])
        for key, label in [("design_patterns_found", "Design Patterns Found"),
                            ("anti_patterns_found",  "Anti-Patterns Detected")]:
            items = patterns.get(key, [])
            if items:
                self._h2(doc, label)
                for item in items:
                    doc.add_paragraph(str(item), style="List Bullet")
        modules = structural.get("module_breakdown", [])
        if modules:
            self._h2(doc, "Module Breakdown")
            rows = []
            for m in modules[:20]:
                if isinstance(m, dict):
                    rows.append([_s(m.get("name")), _s(m.get("purpose")), _n(m.get("files"))])
            if rows:
                self._table(doc, ["Module", "Purpose", "Files"], rows)

    def _sec_code_quality(self, doc, d):
        self._h(doc, 6, "Code Quality Analysis")
        quality = d["quality"]
        q_score = quality.get("score")
        self._kv(doc, [
            ("Score",           f"{_s(q_score)} / 100  ({_score_label(q_score)})"),
            ("Maintainability", _clean(quality.get("maintainability", "N/A"))),
            ("Readability",     _clean(quality.get("readability", "N/A"))),
            ("Documentation",   _clean(quality.get("documentation_level", "N/A"))),
        ])
        smells = quality.get("code_smells", [])
        if smells:
            self._h2(doc, f"Code Smells & Issues ({len(smells)})")
            rows = []
            for s in smells:
                if isinstance(s, dict):
                    rows.append([
                        _s(s.get("severity", "medium")).upper(),
                        _s(s.get("type")),
                        _s(s.get("description")),
                        _s(s.get("location", "—")),
                    ])
            if rows:
                self._table(doc, ["Severity", "Type", "Description", "Location"], rows)
        else:
            self._callout(doc, "No significant code smells detected.", good=True)
        td = quality.get("technical_debt", "")
        if td:
            self._h2(doc, "Technical Debt Assessment")
            doc.add_paragraph(str(td))

    def _sec_security(self, doc, d):
        self._h(doc, 7, "Security Assessment")
        sec = d["sec"]
        s_score = sec.get("score")
        self._bold_inline(doc, f"Security Score: {_s(s_score)} / 100", f"  ({_score_label(s_score)})")
        vulns = sec.get("vulnerabilities", [])
        if vulns:
            self._h2(doc, f"Vulnerabilities ({len(vulns)})")
            rows = []
            for v in vulns:
                if isinstance(v, dict):
                    rows.append([
                        _s(v.get("severity", "medium")).upper(),
                        _s(v.get("type")),
                        _s(v.get("description")),
                        _s(v.get("recommendation")),
                    ])
            if rows:
                self._table(doc, ["Severity", "Type", "Description", "Recommendation"], rows)
        else:
            self._callout(doc, "No vulnerabilities detected.", good=True)
        secrets = sec.get("hardcoded_secrets", [])
        if secrets:
            self._h2(doc, f"Hardcoded Secrets ({len(secrets)})")
            rows = []
            for s in secrets:
                if isinstance(s, dict):
                    rows.append([_s(s.get("file")), _s(s.get("type")), _s(s.get("severity")).upper()])
            if rows:
                self._table(doc, ["File", "Type", "Severity"], rows)
        for key, label in [("authentication_concerns", "Authentication Concerns"),
                            ("data_handling_concerns", "Data Handling Concerns")]:
            items = sec.get(key, [])
            if items:
                self._h2(doc, label)
                for c in items:
                    doc.add_paragraph(str(c), style="List Bullet")

    def _sec_performance(self, doc, d):
        self._h(doc, 8, "Performance & Scalability")
        perf_inner = d["perf_inner"]
        perf_score = d["perf_score"]
        self._bold_inline(doc, f"Performance Score: {perf_score} / 100", f"  ({_score_label(perf_score)})")
        bottlenecks = perf_inner.get("bottlenecks", [])
        if bottlenecks:
            self._h2(doc, f"Performance Bottlenecks ({len(bottlenecks)})")
            rows = []
            for bk in bottlenecks:
                if isinstance(bk, dict):
                    rows.append([_s(bk.get("type")), _s(bk.get("location")),
                                 _s(bk.get("impact")), _s(bk.get("recommendation"))])
            if rows:
                self._table(doc, ["Type", "Location", "Impact", "Recommendation"], rows)
        for key, label in [("optimization_opportunities", "Optimisation Opportunities"),
                            ("resource_usage_concerns",   "Resource Usage Concerns")]:
            items = perf_inner.get(key, [])
            if items:
                self._h2(doc, label)
                for item in items:
                    doc.add_paragraph(str(item), style="List Bullet")
        scalability = d["perf"].get("scalability", {})
        if isinstance(scalability, dict) and scalability:
            self._h2(doc, "Scalability Assessment")
            self._table(doc, ["Aspect", "Status"],
                        [[_clean(k), _s(v)] for k, v in scalability.items()])

    def _sec_cloud_readiness(self, doc, d):
        self._h(doc, 9, "Cloud Readiness Assessment")
        cloud_score = d["cloud_score"]
        self._bold_inline(doc, f"Cloud Readiness Score: {cloud_score} / 100",
                          f"  ({_score_label(cloud_score)})")
        doc.add_paragraph(
            "The cloud readiness assessment evaluates the application against cloud-native principles "
            "including the 12-Factor methodology, containerisation feasibility, CI/CD maturity, "
            "and infrastructure-as-code adoption."
        )
        for key, label in [("blockers", "Cloud Migration Blockers"),
                            ("recommendations", "Cloud Recommendations")]:
            items = d["cloud"].get(key, [])
            if items:
                self._h2(doc, label)
                for item in items:
                    doc.add_paragraph(str(item), style="List Bullet")

    def _sec_twelve_factor(self, doc, d):
        self._h(doc, 10, "12-Factor App Compliance")
        twelve = d["cr"].get("twelve_factor_compliance", {}) if isinstance(d["cr"], dict) else {}
        if twelve and isinstance(twelve, dict):
            self._table(doc, ["Factor", "Status"],
                        [[_clean(f), _s(s).upper()] for f, s in twelve.items()])
        else:
            self._callout(doc, "12-Factor compliance data not available for this project.")

    def _sec_dependencies(self, doc, d):
        self._h(doc, 11, "Dependency Analysis")
        dep = d["ts"].get("dependency_analysis", {}) or {}
        self._bold_inline(doc, "Total Dependencies: ", _s(dep.get("total_dependencies", "N/A")))
        any_found = False
        for key, label in [("outdated_concerns", "Outdated Dependency Concerns"),
                            ("security_concerns", "Security Concerns"),
                            ("heavy_dependencies", "Heavy / Large Dependencies")]:
            items = dep.get(key, [])
            if items:
                any_found = True
                self._h2(doc, label)
                for item in items:
                    doc.add_paragraph(str(item), style="List Bullet")
        if not any_found:
            self._callout(doc, "No significant dependency issues found.", good=True)

    def _sec_cicd(self, doc, d):
        self._h(doc, 12, "CI/CD & DevOps Assessment")
        cicd = d["cloud"].get("ci_cd", {}) or {}
        self._bold_inline(doc, "Current Setup: ",
                          _s(cicd.get("current_setup", "No CI/CD configuration detected.")))
        for key, label in [("gaps", "Gaps Identified"), ("recommendations", "Recommendations")]:
            items = cicd.get(key, [])
            if items:
                self._h2(doc, label)
                for item in items:
                    doc.add_paragraph(str(item), style="List Bullet")

    def _sec_containerization(self, doc, d):
        self._h(doc, 13, "Containerization Readiness")
        container = d["cloud"].get("containerization", {}) or {}
        self._kv(doc, [
            ("Feasibility",        _clean(container.get("feasibility", "N/A"))),
            ("Dockerfile Present", "Yes" if container.get("dockerfile_exists") else "No"),
        ])
        c_recs = container.get("recommendations", [])
        if c_recs:
            self._h2(doc, "Recommendations")
            for r in c_recs:
                doc.add_paragraph(str(r), style="List Bullet")

    def _sec_testing(self, doc, d):
        self._h(doc, 14, "Testing & QA Assessment")
        test_patterns = d["ts"].get("code_patterns", {}) or {}
        coverage = test_patterns.get("testing_coverage_estimate", "unknown")
        self._bold_inline(doc, "Estimated Test Coverage: ", _clean(coverage))
        msg = {
            "high":   "Excellent test coverage. The project demonstrates strong testing discipline.",
            "medium": "Moderate test coverage. Recommend increasing unit and integration test breadth.",
            "low":    "Low or no test coverage. Strongly recommend adding automated tests before refactoring.",
        }.get(str(coverage).lower(), "Test coverage unknown. Conduct a coverage audit before proceeding.")
        self._callout(doc, msg)

    def _sec_documentation(self, doc, d):
        self._h(doc, 15, "Documentation Assessment")
        doc_level = d["quality"].get("documentation_level", "unknown")
        self._bold_inline(doc, "Documentation Level: ", _clean(doc_level))
        msg = {
            "thorough": "Documentation is thorough and well-maintained.",
            "adequate": "Documentation is adequate but can be improved.",
            "minimal":  "Documentation is minimal. Recommend adding README, API docs, and inline comments.",
            "none":     "No documentation detected. Significant risk for maintainability and onboarding.",
        }.get(str(doc_level).lower(), "Documentation level could not be determined.")
        self._callout(doc, msg)

    def _sec_deployment(self, doc, d):
        self._h(doc, 16, "Deployment Strategy")
        deployment = d["deployment"]
        if isinstance(deployment, dict) and deployment:
            self._bold_inline(doc, "Recommended Strategy: ",
                              _clean(deployment.get("recommended", "N/A")))
            for key, label in [("alternatives", "Alternative Strategies"),
                                ("infrastructure_requirements", "Infrastructure Requirements")]:
                items = deployment.get(key, [])
                if items:
                    self._h2(doc, label)
                    for item in items:
                        doc.add_paragraph(str(item), style="List Bullet")
        else:
            self._callout(doc, "No deployment strategy data available.")

    def _sec_modernization(self, doc, d):
        self._h(doc, 17, "Modernization Recommendations")
        recs = d["recs"]
        if isinstance(recs, list) and recs:
            rows = []
            for r in recs:
                if isinstance(r, dict):
                    rows.append([
                        _s(r.get("priority", "medium")).upper(),
                        _s(r.get("category")),
                        _s(r.get("description")),
                        _s(r.get("effort")),
                    ])
            if rows:
                self._table(doc, ["Priority", "Category", "Description", "Effort"], rows)
        else:
            self._callout(doc, "No specific modernisation recommendations at this time.")

    def _sec_risk(self, doc, d):
        self._h(doc, 18, "Risk Assessment")
        sec = d["sec"]; quality = d["quality"]
        perf_inner = d["perf_inner"]; es = d["es"]
        self._bold_inline(doc, "Overall Risk Level: ", _clean(es.get("risk_level", "N/A")))
        vuln_c   = len(sec.get("vulnerabilities", []))
        secret_c = len(sec.get("hardcoded_secrets", []))
        smell_c  = len(quality.get("code_smells", []))
        bn_c     = len(perf_inner.get("bottlenecks", []))
        def impact(count, t_high, t_med, is_secret=False):
            if is_secret:
                return "Critical" if count > 0 else "None"
            return "High" if count > t_high else ("Medium" if count > t_med else "Low")
        self._table(doc, ["Category", "Issues Found", "Risk Impact"], [
            ["Security Vulnerabilities", str(vuln_c),   impact(vuln_c,   3, 0)],
            ["Hardcoded Secrets",        str(secret_c), impact(secret_c, 0, 0, True)],
            ["Code Smells",              str(smell_c),  impact(smell_c,  10, 3)],
            ["Performance Bottlenecks",  str(bn_c),     impact(bn_c,     3, 0)],
        ])
        doc.add_paragraph("Refer to individual sections for detailed risk mitigation strategies.")

    def _sec_effort(self, doc, d):
        self._h(doc, 19, "Effort & Cost Estimation")
        es = d["es"]; recs = d["recs"] or []
        self._bold_inline(doc, "Estimated Modernisation Effort: ",
                          _s(es.get("estimated_effort", "See recommendations for details.")))
        h = sum(1 for r in recs if isinstance(r, dict) and (r.get("priority") or "").lower() == "high")
        m = sum(1 for r in recs if isinstance(r, dict) and (r.get("priority") or "").lower() == "medium")
        l = sum(1 for r in recs if isinstance(r, dict) and (r.get("priority") or "").lower() == "low")
        self._table(doc, ["Priority", "Count", "Typical Effort"], [
            ["HIGH",   str(h), "Immediate action (1-2 sprints)"],
            ["MEDIUM", str(m), "Near-term (2-4 sprints)"],
            ["LOW",    str(l), "Backlog / future improvements"],
        ])

    def _sec_action_plan(self, doc, d):
        self._h(doc, 20, "Prioritised Action Plan")
        recs = d["recs"]
        if isinstance(recs, list) and recs:
            porder = {"high": 0, "medium": 1, "low": 2}
            srecs = sorted(
                [r for r in recs if isinstance(r, dict)],
                key=lambda r: porder.get((r.get("priority") or "medium").lower(), 1),
            )
            rows = []
            for i, r in enumerate(srecs, 1):
                rows.append([
                    str(i),
                    _s(r.get("priority", "medium")).upper(),
                    _s(r.get("category")),
                    _s(r.get("description")),
                    _s(r.get("effort")),
                ])
            self._table(doc, ["#", "Priority", "Category", "Action", "Effort"], rows)
        else:
            self._callout(doc, "No specific action items at this time.")

    def _sec_appendix(self, doc, d):
        from docx.shared import Pt, RGBColor
        self._h(doc, 21, "Appendix")
        if d["folder_structure"]:
            self._h2(doc, "Folder Structure")
            fs_text = json.dumps(d["folder_structure"], indent=2, default=str)[:3000]
            p = doc.add_paragraph()
            run = p.add_run(fs_text)
            run.font.name = "Consolas"
            run.font.size = Pt(8)
            run.font.color.rgb = RGBColor(*self._DARK)
        self._h2(doc, "Report Methodology")
        doc.add_paragraph(
            "This report was generated using automated static analysis, AI-powered code review, "
            "and pattern matching against industry best practices including OWASP Top 10, "
            "12-Factor App methodology, and cloud-native principles. "
            "Scores are on a 0-100 scale: 70+ Good, 40-69 Fair, below 40 Needs Improvement."
        )
        self._h2(doc, "Disclaimer")
        doc.add_paragraph(
            "This automated assessment provides guidance based on static analysis and AI inference. "
            "It should be supplemented with manual code review, dynamic security testing, and "
            "performance profiling for production-critical decisions."
        )

    # ── Cover & utilities ──────────────────────────────────

    def _cover(self, doc, d):
        from docx.shared import Pt, RGBColor
        from docx.enum.text import WD_ALIGN_PARAGRAPH
        for _ in range(3):
            doc.add_paragraph()
        t = doc.add_paragraph()
        t.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = t.add_run("Enterprise Code Assessment Report")
        r.bold = True; r.font.size = Pt(28)
        r.font.color.rgb = RGBColor(*self._BLUE)
        doc.add_paragraph()
        s = doc.add_paragraph()
        s.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = s.add_run(str(d["project_name"]))
        r.bold = True; r.font.size = Pt(18)
        r.font.color.rgb = RGBColor(*self._DARK)
        doc.add_paragraph()
        meta = doc.add_paragraph()
        meta.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = meta.add_run(f"Generated: {d['now'].strftime('%B %d, %Y at %H:%M UTC')}")
        r.font.size = Pt(10)
        r.font.color.rgb = RGBColor(*self._GRAY)
        meta2 = doc.add_paragraph()
        meta2.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = meta2.add_run("  |  ".join([
            f"Files: {_n(d['fs'].get('total_files'))}",
            f"Lines: {_n(d['fs'].get('total_lines'))}",
            f"Languages: {len(d['languages'])}",
        ]))
        r.font.size = Pt(10)
        r.font.color.rgb = RGBColor(*self._LIGHT)
        doc.add_paragraph()
        conf = doc.add_paragraph()
        conf.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = conf.add_run("CONFIDENTIAL — For authorised recipients only")
        r.bold = True; r.font.size = Pt(9)
        r.font.color.rgb = RGBColor(*self._RED)

    def _score_table(self, doc, d):
        from docx.shared import Pt, RGBColor
        scores = [
            ("Code Quality",    d["quality"].get("score")),
            ("Security",        d["sec"].get("score")),
            ("Cloud Readiness", d["cloud_score"]),
            ("Performance",     d["perf_score"]),
        ]
        tbl = doc.add_table(rows=2, cols=4)
        tbl.style = "Light Shading Accent 1"
        for ci, (label, score) in enumerate(scores):
            sc = tbl.rows[0].cells[ci]
            sc.text = f"{score}" if score not in (None, "N/A") else "—"
            sc.paragraphs[0].alignment = 1
            for run in sc.paragraphs[0].runs:
                run.bold = True; run.font.size = Pt(16)
                if isinstance(score, (int, float)):
                    col = self._GREEN if score >= 70 else (self._AMBER if score >= 40 else self._RED)
                else:
                    col = self._GRAY
                run.font.color.rgb = RGBColor(*col)
            lc = tbl.rows[1].cells[ci]
            lc.text = label
            lc.paragraphs[0].alignment = 1
            for run in lc.paragraphs[0].runs:
                run.font.size = Pt(9)
                run.font.color.rgb = RGBColor(*self._GRAY)
        doc.add_paragraph()

    def _add_header_footer(self, doc, project_name: str):
        from docx.shared import Pt, RGBColor
        from docx.enum.text import WD_ALIGN_PARAGRAPH
        from docx.oxml.ns import qn
        from docx.oxml import OxmlElement

        section = doc.sections[0]

        # Header
        hdr = section.header
        hdr.is_linked_to_previous = False
        hp = hdr.paragraphs[0]
        hp.clear()
        hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        r = hp.add_run(f"Enterprise Code Assessment Report  |  {project_name}")
        r.font.size = Pt(8)
        r.font.color.rgb = RGBColor(*self._GRAY)
        pPr  = hp._p.get_or_add_pPr()
        pBdr = OxmlElement("w:pBdr")
        bot  = OxmlElement("w:bottom")
        bot.set(qn("w:val"),   "single")
        bot.set(qn("w:sz"),    "4")
        bot.set(qn("w:space"), "1")
        bot.set(qn("w:color"), "1D4ED8")
        pBdr.append(bot)
        pPr.append(pBdr)

        # Footer — "Page X of Y" centred
        ftr = section.footer
        ftr.is_linked_to_previous = False
        fp = ftr.paragraphs[0]
        fp.clear()
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER

        def _add_field(para, fld_name):
            run = OxmlElement("w:r")
            begin = OxmlElement("w:fldChar")
            begin.set(qn("w:fldCharType"), "begin")
            run.append(begin)
            para._p.append(run)

            run2 = OxmlElement("w:r")
            instr = OxmlElement("w:instrText")
            instr.set(qn("xml:space"), "preserve")
            instr.text = f" {fld_name} "
            run2.append(instr)
            para._p.append(run2)

            run3 = OxmlElement("w:r")
            end = OxmlElement("w:fldChar")
            end.set(qn("w:fldCharType"), "end")
            run3.append(end)
            para._p.append(run3)

        r1 = fp.add_run("Page ")
        r1.font.size = Pt(8); r1.font.color.rgb = RGBColor(*self._LIGHT)
        _add_field(fp, "PAGE")
        r2 = fp.add_run(" of ")
        r2.font.size = Pt(8); r2.font.color.rgb = RGBColor(*self._LIGHT)
        _add_field(fp, "NUMPAGES")

        # Second line
        fp2 = ftr.add_paragraph()
        fp2.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = fp2.add_run("CT Insider  —  Confidential")
        r.font.size = Pt(7); r.font.color.rgb = RGBColor(*self._LIGHT)


# ══════════════════════════════════════════════════════════════════════════════
# PDF Generator
# ══════════════════════════════════════════════════════════════════════════════

class PdfGenerator:
    _PRIMARY  = (0x1D/255, 0x4E/255, 0xD8/255)
    _DARK     = (0x1F/255, 0x29/255, 0x37/255)
    _GRAY     = (0x6B/255, 0x72/255, 0x80/255)
    _LIGHT    = (0x9C/255, 0xA3/255, 0xAF/255)
    _WHITE    = (1.0, 1.0, 1.0)
    _GREEN    = (0x05/255, 0x96/255, 0x69/255)
    _AMBER    = (0xD9/255, 0x77/255, 0x06/255)
    _RED      = (0xDC/255, 0x26/255, 0x26/255)
    _BG       = (0xF8/255, 0xFA/255, 0xFC/255)
    _HDR_TBL  = (0x1E/255, 0x40/255, 0xAF/255)
    _STRIPE   = (0xF1/255, 0xF5/255, 0xF9/255)
    _BORDER   = (0xE2/255, 0xE8/255, 0xF0/255)
    _COVER_BG = (0x0F/255, 0x17/255, 0x2A/255)

    def _sc(self, score):
        if isinstance(score, (int, float)):
            return self._GREEN if score >= 70 else (self._AMBER if score >= 40 else self._RED)
        return self._GRAY

    def _hex(self, t):
        return "#{:02x}{:02x}{:02x}".format(int(t[0]*255), int(t[1]*255), int(t[2]*255))

    def generate(self, data: dict) -> bytes:
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.units import cm, mm
        from reportlab.lib.colors import Color, HexColor
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_JUSTIFY
        from reportlab.platypus import (
            SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
            PageBreak, HRFlowable, KeepTogether,
        )

        W, H = A4
        buf  = io.BytesIO()

        C_PRI    = Color(*self._PRIMARY)
        C_DARK   = Color(*self._DARK)
        C_GRAY   = Color(*self._GRAY)
        C_LIGHT  = Color(*self._LIGHT)
        C_WHITE  = Color(*self._WHITE)
        C_GREEN  = Color(*self._GREEN)
        C_AMBER  = Color(*self._AMBER)
        C_RED    = Color(*self._RED)
        C_BG     = Color(*self._BG)
        C_HDR    = Color(*self._HDR_TBL)
        C_STRIPE = Color(*self._STRIPE)
        C_BORDER = Color(*self._BORDER)
        C_COVER  = Color(*self._COVER_BG)

        doc = SimpleDocTemplate(
            buf, pagesize=A4,
            topMargin=2.2*cm, bottomMargin=2.5*cm,
            leftMargin=2.0*cm, rightMargin=2.0*cm,
            title="Enterprise Code Assessment Report",
            author="Code Analysis Platform",
        )

        ss = getSampleStyleSheet()
        def ps(name, **kw):
            return ParagraphStyle(name, parent=ss["Normal"], **kw)

        # ── Styles ────────────────────────────────────
        S_CT  = ps("CT",  fontName="Helvetica-Bold", fontSize=30, leading=36,
                   textColor=C_WHITE, alignment=TA_CENTER, spaceAfter=6)
        S_CS  = ps("CS",  fontName="Helvetica",      fontSize=17, leading=22,
                   textColor=Color(0.82, 0.88, 0.97), alignment=TA_CENTER, spaceAfter=4)
        S_CM  = ps("CM",  fontName="Helvetica",      fontSize=9,  leading=13,
                   textColor=Color(0.62, 0.70, 0.88), alignment=TA_CENTER, spaceAfter=3)
        S_CC  = ps("CC",  fontName="Helvetica-Bold", fontSize=9,  leading=12,
                   textColor=Color(0.98, 0.58, 0.58), alignment=TA_CENTER)
        S_H1  = ps("H1",  fontName="Helvetica-Bold", fontSize=17, leading=22,
                   textColor=C_WHITE, spaceBefore=0, spaceAfter=0)
        S_H2  = ps("H2",  fontName="Helvetica-Bold", fontSize=12, leading=16,
                   textColor=C_DARK,  spaceBefore=10, spaceAfter=4)
        S_H3  = ps("H3",  fontName="Helvetica-Bold", fontSize=10, leading=13,
                   textColor=C_GRAY,  spaceBefore=7,  spaceAfter=3)
        S_B   = ps("B",   fontName="Helvetica",      fontSize=9.5, leading=14,
                   textColor=C_DARK,  spaceAfter=5,  alignment=TA_JUSTIFY)
        S_SM  = ps("SM",  fontName="Helvetica",      fontSize=8.5, leading=12,
                   textColor=C_DARK,  spaceAfter=3)
        S_BUL = ps("BUL", fontName="Helvetica",      fontSize=9.5, leading=13,
                   textColor=C_DARK,  leftIndent=14,  spaceAfter=3)
        S_CAL = ps("CAL", fontName="Helvetica",      fontSize=9,   leading=12.5,
                   textColor=C_DARK,  leftIndent=10,  spaceAfter=6,
                   backColor=C_BG,    borderPadding=(6,8,6,8))
        S_OK  = ps("OK",  fontName="Helvetica",      fontSize=9,   leading=12.5,
                   textColor=C_GREEN, leftIndent=10,  spaceAfter=6,
                   backColor=Color(0.94,0.99,0.97), borderPadding=(6,8,6,8))
        S_MO  = ps("MO",  fontName="Courier",        fontSize=7,   leading=9,
                   textColor=C_DARK,  backColor=C_BG, leftIndent=6, spaceAfter=4)
        S_TOC = ps("TOC", fontName="Helvetica",      fontSize=9.5, leading=14,
                   textColor=C_DARK,  spaceAfter=2)
        S_SV  = ps("SV",  fontName="Helvetica-Bold", fontSize=24,  leading=28,
                   alignment=TA_CENTER, spaceAfter=1)
        S_SL  = ps("SL",  fontName="Helvetica",      fontSize=8,   leading=10,
                   textColor=C_GRAY,  alignment=TA_CENTER, spaceAfter=1)
        S_SR  = ps("SR",  fontName="Helvetica",      fontSize=7.5, leading=10,
                   textColor=C_LIGHT, alignment=TA_CENTER, spaceAfter=0)

        # ── Table style ───────────────────────────────
        BASE = [
            ("FONTNAME",       (0,0), (-1,0),  "Helvetica-Bold"),
            ("FONTSIZE",       (0,0), (-1,0),  8.5),
            ("TEXTCOLOR",      (0,0), (-1,0),  C_WHITE),
            ("BACKGROUND",     (0,0), (-1,0),  C_HDR),
            ("FONTNAME",       (0,1), (-1,-1), "Helvetica"),
            ("FONTSIZE",       (0,1), (-1,-1), 8.5),
            ("TEXTCOLOR",      (0,1), (-1,-1), C_DARK),
            ("ROWBACKGROUNDS", (0,1), (-1,-1), [C_WHITE, C_STRIPE]),
            ("ALIGN",          (0,0), (-1,-1), "LEFT"),
            ("VALIGN",         (0,0), (-1,-1), "MIDDLE"),
            ("GRID",           (0,0), (-1,-1), 0.35, C_BORDER),
            ("TOPPADDING",     (0,0), (-1,-1), 5),
            ("BOTTOMPADDING",  (0,0), (-1,-1), 5),
            ("LEFTPADDING",    (0,0), (-1,-1), 7),
            ("RIGHTPADDING",   (0,0), (-1,-1), 7),
        ]

        def mktbl(hdrs, rows, cw=None):
            data = [[Paragraph(_rl(h), S_SM) for h in hdrs]]
            for r in rows:
                data.append([v if hasattr(v,"wrap") else Paragraph(_rl(v), S_SM) for v in r])
            t = Table(data, colWidths=cw, repeatRows=1, hAlign="LEFT", splitByRow=1)
            t.setStyle(TableStyle(BASE))
            return t

        def kvtbl(rows):
            data = [[Paragraph(f"<b>{_rl(k)}</b>", S_SM), Paragraph(_rl(v), S_SM)] for k,v in rows]
            t = Table(data, colWidths=[doc.width*0.30, doc.width*0.70],
                      hAlign="LEFT", splitByRow=1)
            t.setStyle(TableStyle([
                ("FONTNAME",       (0,0),(-1,-1),"Helvetica"),
                ("FONTSIZE",       (0,0),(-1,-1),8.5),
                ("TEXTCOLOR",      (0,0),(-1,-1),C_DARK),
                ("ROWBACKGROUNDS", (0,0),(-1,-1),[C_WHITE, C_STRIPE]),
                ("ALIGN",          (0,0),(-1,-1),"LEFT"),
                ("VALIGN",         (0,0),(-1,-1),"MIDDLE"),
                ("GRID",           (0,0),(-1,-1),0.35,C_BORDER),
                ("TOPPADDING",     (0,0),(-1,-1),5),
                ("BOTTOMPADDING",  (0,0),(-1,-1),5),
                ("LEFTPADDING",    (0,0),(-1,-1),7),
                ("RIGHTPADDING",   (0,0),(-1,-1),7),
            ]))
            return t

        def banner(num, title):
            label = f"{num}. {title}" if num else title
            t = Table([[Paragraph(
                f'<font color="#ffffff"><b>{label}</b></font>',
                ps(f"BN{num}", fontName="Helvetica-Bold", fontSize=13, leading=17,
                   textColor=C_WHITE))]],
                colWidths=[doc.width])
            t.setStyle(TableStyle([
                ("BACKGROUND",    (0,0),(-1,-1),C_HDR),
                ("LEFTPADDING",   (0,0),(-1,-1),10),
                ("TOPPADDING",    (0,0),(-1,-1),7),
                ("BOTTOMPADDING", (0,0),(-1,-1),7),
                ("RIGHTPADDING",  (0,0),(-1,-1),10),
            ]))
            return t

        def bul(text):
            return Paragraph(f"• {_rl(text)}", S_BUL)

        def cal(text, ok=False):
            return Paragraph(_rl(text), S_OK if ok else S_CAL)

        def sev_p(severity):
            c = {"critical":"#dc2626","high":"#ea580c",
                 "medium":"#d97706","low":"#059669"}.get(
                    (severity or "").lower(), "#6b7280")
            return Paragraph(f'<font color="{c}"><b>{_s(severity).upper()}</b></font>', S_SM)

        # ── Extract ───────────────────────────────────
        d    = _extract(data)
        proj = d["project_name"]
        now  = d["now"]

        # ── Page callbacks ────────────────────────────
        def on_cover(canvas, doc_obj):
            canvas.saveState()
            canvas.setFillColor(C_COVER)
            canvas.rect(0, 0, W, H, fill=1, stroke=0)
            canvas.setFillColor(C_PRI)
            canvas.rect(0, H*0.44, W, 3, fill=1, stroke=0)
            canvas.restoreState()

        def on_page(canvas, doc_obj):
            canvas.saveState()
            # Top rule
            canvas.setStrokeColor(C_PRI)
            canvas.setLineWidth(1.5)
            canvas.line(doc_obj.leftMargin, H-1.3*cm,
                        W-doc_obj.rightMargin, H-1.3*cm)
            # Header text
            canvas.setFont("Helvetica", 7.5)
            canvas.setFillColor(C_LIGHT)
            canvas.drawString(doc_obj.leftMargin,        H-1.1*cm, "Enterprise Code Assessment Report")
            canvas.drawRightString(W-doc_obj.rightMargin, H-1.1*cm, proj)
            # Bottom rule
            canvas.setLineWidth(0.4)
            canvas.setStrokeColor(C_BORDER)
            canvas.line(doc_obj.leftMargin, 1.8*cm,
                        W-doc_obj.rightMargin, 1.8*cm)
            # Footer
            canvas.setFont("Helvetica", 7.5)
            canvas.setFillColor(C_LIGHT)
            canvas.drawCentredString(W/2, 1.2*cm, f"Page {canvas.getPageNumber()}")
            canvas.drawString(doc_obj.leftMargin, 1.2*cm,
                              "CT Insider")
            canvas.restoreState()

        # ── Story ─────────────────────────────────────
        story = []

        # Cover
        story.append(Spacer(1, 5*cm))
        story.append(Paragraph("Enterprise Code Assessment Report", S_CT))
        story.append(Spacer(1, 0.6*cm))
        story.append(Paragraph(proj, S_CS))
        story.append(Spacer(1, 1.2*cm))
        story.append(Paragraph(f"Generated: {now.strftime('%B %d, %Y  at  %H:%M UTC')}", S_CM))
        story.append(Paragraph("  |  ".join([
            f"Files: {_n(d['fs'].get('total_files'))}",
            f"Lines: {_n(d['fs'].get('total_lines'))}",
            f"Languages: {len(d['languages'])}",
        ]), S_CM))
        story.append(Spacer(1, 2.5*cm))
        story.append(Paragraph("CONFIDENTIAL — For authorised recipients only", S_CC))

        # Score tiles
        sc_data = [
            ("Code Quality",    d["quality"].get("score")),
            ("Security",        d["sec"].get("score")),
            ("Cloud Readiness", d["cloud_score"]),
            ("Performance",     d["perf_score"]),
        ]
        sv_row, sl_row, sr_row = [], [], []
        for lbl, sc in sc_data:
            col = self._sc(sc)
            hx  = self._hex(col)
            val = str(sc) if sc not in (None,"N/A") else "—"
            sv_row.append(Paragraph(f'<font color="{hx}"><b>{val}</b></font>', S_SV))
            sl_row.append(Paragraph(lbl, S_SL))
            sr_row.append(Paragraph(_score_label(sc), S_SR))
        tile_tbl = Table([sv_row, sl_row, sr_row], colWidths=[doc.width/4]*4)
        tile_tbl.setStyle(TableStyle([
            ("ALIGN",         (0,0),(-1,-1),"CENTER"),
            ("VALIGN",        (0,0),(-1,-1),"MIDDLE"),
            ("BACKGROUND",    (0,0),(-1,-1),Color(0.09,0.14,0.28)),
            ("GRID",          (0,0),(-1,-1),0.4,Color(0.18,0.26,0.50)),
            ("TOPPADDING",    (0,0),(-1,0), 10),
            ("BOTTOMPADDING", (0,2),(-1,2), 10),
        ]))
        story.append(tile_tbl)
        story.append(PageBreak())

        # TOC
        story.append(banner("", "Table of Contents"))
        story.append(Spacer(1, 4*mm))
        toc_items = [
            "1. Executive Summary",               "2. Project Overview & Scope",
            "3. Codebase Statistics",              "4. Technology Stack Analysis",
            "5. Architecture Assessment",          "6. Code Quality Analysis",
            "7. Security Assessment",              "8. Performance & Scalability",
            "9. Cloud Readiness Assessment",       "10. 12-Factor App Compliance",
            "11. Dependency Analysis",             "12. CI/CD & DevOps Assessment",
            "13. Containerization Readiness",      "14. Testing & QA Assessment",
            "15. Documentation Assessment",        "16. Deployment Strategy",
            "17. Modernization Recommendations",   "18. Risk Assessment",
            "19. Effort & Cost Estimation",        "20. Prioritised Action Plan",
            "21. Appendix",                        "",
        ]
        toc_rows = []
        for i in range(0, len(toc_items), 2):
            toc_rows.append([
                Paragraph(toc_items[i],   S_TOC),
                Paragraph(toc_items[i+1] if i+1 < len(toc_items) else "", S_TOC),
            ])
        toc_tbl = Table(toc_rows, colWidths=[doc.width*0.5]*2)
        toc_tbl.setStyle(TableStyle([
            ("ROWBACKGROUNDS", (0,0),(-1,-1),[C_WHITE, C_STRIPE]),
            ("TOPPADDING",     (0,0),(-1,-1),4),
            ("BOTTOMPADDING",  (0,0),(-1,-1),4),
            ("LEFTPADDING",    (0,0),(-1,-1),4),
        ]))
        story.append(toc_tbl)
        story.append(PageBreak())

        # Helper
        def sec(num, title, fn):
            story.append(KeepTogether([banner(num, title), Spacer(1, 3*mm)]))
            fn()
            story.append(Spacer(1, 6*mm))

        # ── 1. Executive Summary ──────────────────────
        def s1():
            es = d["es"]
            story.append(Paragraph(_rl(es.get("summary"), "Analysis complete."), S_B))
            if es.get("key_findings"):
                story.append(Paragraph("Key Findings", S_H2))
                for f in es["key_findings"]:
                    story.append(bul(str(f)))
            if es.get("top_recommendations"):
                story.append(Paragraph("Top Recommendations", S_H2))
                for r in es["top_recommendations"]:
                    story.append(bul(str(r)))
            parts = []
            for lbl, key in [("Overall Health","overall_health"),
                              ("Risk Level","risk_level"),
                              ("Est. Effort","estimated_effort")]:
                v = es.get(key)
                if v:
                    parts.append(f"<b>{lbl}:</b> {_clean(v)}")
            if parts:
                story.append(Spacer(1, 3*mm))
                story.append(Paragraph("  |  ".join(parts), S_B))
        sec(1, "Executive Summary", s1)

        # ── 2. Project Overview ───────────────────────
        def s2():
            story.append(kvtbl([
                ("Project Name",        _s(proj)),
                ("Report Date",         now.strftime("%B %d, %Y")),
                ("Total Files",         _n(d["fs"].get("total_files"))),
                ("Total Lines of Code", _n(d["fs"].get("total_lines"))),
                ("Languages Detected",  str(len(d["languages"]))),
                ("Frameworks",          ", ".join(d["frameworks"]) or "N/A"),
            ]))
            story.append(Spacer(1, 3*mm))
            story.append(Paragraph(
                "This report provides a comprehensive enterprise-grade assessment covering code quality, "
                "security posture, performance, cloud readiness, architecture patterns, dependency health, "
                "CI/CD maturity, containerisation feasibility, and a prioritised modernisation roadmap.",
                S_B))
        sec(2, "Project Overview & Scope", s2)

        # ── 3. Codebase Statistics ────────────────────
        def s3():
            langs = d["languages"]
            if langs and isinstance(langs, dict):
                rows = []
                for lang, info in langs.items():
                    if isinstance(info, dict):
                        rows.append([str(lang), _n(info.get("file_count")),
                                     _n(info.get("line_count")),
                                     f"{_s(info.get('percentage','N/A'))}%"])
                if rows:
                    story.append(mktbl(["Language","Files","Lines","%"], rows,
                        cw=[doc.width*0.34, doc.width*0.2, doc.width*0.26, doc.width*0.2]))
                    return
            story.append(cal("No detailed language breakdown available."))
        sec(3, "Codebase Statistics", s3)

        # ── 4. Technology Stack ───────────────────────
        def s4():
            ts = d["ts"]
            story.append(Paragraph(
                f"<b>Primary Language:</b> {_s(ts.get('primary_language','N/A'))}", S_B))
            if d["frameworks"]:
                story.append(Paragraph("Frameworks & Libraries", S_H2))
                for fw in d["frameworks"]:
                    story.append(bul(str(fw)))
            stack = ts.get("tech_stack", {})
            if isinstance(stack, dict):
                for cat, items in stack.items():
                    if isinstance(items, list) and items:
                        story.append(Paragraph(_clean(cat), S_H3))
                        for item in items:
                            story.append(bul(str(item)))
            arch = ts.get("architecture_details", {}) or {}
            if arch:
                story.append(Paragraph("Architecture Overview", S_H2))
                for k, v in arch.items():
                    if v and not isinstance(v, (list, dict)):
                        story.append(Paragraph(f"<b>{_clean(k)}:</b> {_rl(v)}", S_B))
        sec(4, "Technology Stack Analysis", s4)

        # ── 5. Architecture ───────────────────────────
        def s5():
            ts = d["ts"]; structural = d["structural"]
            arch = ts.get("architecture_details", {}) or {}
            patterns = ts.get("code_patterns", {}) or {}
            story.append(kvtbl([
                ("Architecture Pattern", _s(arch.get("pattern", structural.get("architecture_pattern","N/A")))),
                ("Complexity",           _clean(structural.get("complexity_assessment","N/A"))),
                ("Organisation Quality", _clean(structural.get("organization_quality","N/A"))),
                ("Project Type",         _clean(structural.get("project_type","N/A"))),
                ("Communication Style",  _s(arch.get("communication","N/A"))),
            ]))
            for key, lbl in [("design_patterns_found","Design Patterns Found"),
                              ("anti_patterns_found","Anti-Patterns Detected")]:
                items = patterns.get(key, [])
                if items:
                    story.append(Paragraph(lbl, S_H2))
                    for item in items:
                        story.append(bul(str(item)))
            modules = structural.get("module_breakdown", [])
            if modules:
                story.append(Paragraph("Module Breakdown", S_H2))
                rows = [[_s(m.get("name")), _s(m.get("purpose")), _n(m.get("files"))]
                        for m in modules[:20] if isinstance(m, dict)]
                if rows:
                    story.append(mktbl(["Module","Purpose","Files"], rows,
                        cw=[doc.width*0.25, doc.width*0.55, doc.width*0.20]))
        sec(5, "Architecture Assessment", s5)
        story.append(PageBreak())

        # ── 6. Code Quality ───────────────────────────
        def s6():
            quality = d["quality"]
            q_score = quality.get("score")
            story.append(kvtbl([
                ("Score",           f"{_s(q_score)} / 100  ({_score_label(q_score)})"),
                ("Maintainability", _clean(quality.get("maintainability","N/A"))),
                ("Readability",     _clean(quality.get("readability","N/A"))),
                ("Documentation",   _clean(quality.get("documentation_level","N/A"))),
            ]))
            smells = quality.get("code_smells", [])
            if smells:
                story.append(Paragraph(f"Code Smells & Issues ({len(smells)})", S_H2))
                rows = []
                for s in smells:
                    if isinstance(s, dict):
                        rows.append([sev_p(s.get("severity")), _s(s.get("type")),
                                     Paragraph(_rl(s.get("description")), S_SM),
                                     Paragraph(_rl(s.get("location","—")), S_SM)])
                if rows:
                    story.append(mktbl(["Severity","Type","Description","Location"], rows,
                        cw=[doc.width*0.12, doc.width*0.20, doc.width*0.44, doc.width*0.24]))
            else:
                story.append(cal("No significant code smells detected.", ok=True))
            td = quality.get("technical_debt","")
            if td:
                story.append(Paragraph("Technical Debt Assessment", S_H2))
                story.append(Paragraph(str(td), S_B))
        sec(6, "Code Quality Analysis", s6)

        # ── 7. Security ───────────────────────────────
        def s7():
            sec_d = d["sec"]
            s_score = sec_d.get("score")
            story.append(Paragraph(
                f"<b>Security Score:</b> {_s(s_score)} / 100  ({_score_label(s_score)})", S_B))
            vulns = sec_d.get("vulnerabilities", [])
            if vulns:
                story.append(Paragraph(f"Vulnerabilities ({len(vulns)})", S_H2))
                rows = []
                for v in vulns:
                    if isinstance(v, dict):
                        rows.append([sev_p(v.get("severity")), _s(v.get("type")),
                                     Paragraph(_rl(v.get("description")), S_SM),
                                     Paragraph(_rl(v.get("recommendation")), S_SM)])
                if rows:
                    story.append(mktbl(["Severity","Type","Description","Recommendation"], rows,
                        cw=[doc.width*0.10, doc.width*0.17, doc.width*0.37, doc.width*0.36]))
            else:
                story.append(cal("No vulnerabilities detected.", ok=True))
            secrets = sec_d.get("hardcoded_secrets", [])
            if secrets:
                story.append(Paragraph(f"Hardcoded Secrets ({len(secrets)})", S_H2))
                rows = [[_s(s.get("file")), _s(s.get("type")), sev_p(s.get("severity"))]
                        for s in secrets if isinstance(s, dict)]
                if rows:
                    story.append(mktbl(["File","Type","Severity"], rows,
                        cw=[doc.width*0.50, doc.width*0.30, doc.width*0.20]))
            for key, lbl in [("authentication_concerns","Authentication Concerns"),
                              ("data_handling_concerns","Data Handling Concerns")]:
                items = sec_d.get(key, [])
                if items:
                    story.append(Paragraph(lbl, S_H2))
                    for c in items:
                        story.append(bul(str(c)))
        sec(7, "Security Assessment", s7)
        story.append(PageBreak())

        # ── 8. Performance ────────────────────────────
        def s8():
            pi = d["perf_inner"]; ps_v = d["perf_score"]
            story.append(Paragraph(
                f"<b>Performance Score:</b> {ps_v} / 100  ({_score_label(ps_v)})", S_B))
            bns = pi.get("bottlenecks", [])
            if bns:
                story.append(Paragraph(f"Performance Bottlenecks ({len(bns)})", S_H2))
                rows = []
                for bk in bns:
                    if isinstance(bk, dict):
                        rows.append([_s(bk.get("type")), _s(bk.get("location")),
                                     Paragraph(_rl(bk.get("impact")), S_SM),
                                     Paragraph(_rl(bk.get("recommendation")), S_SM)])
                if rows:
                    story.append(mktbl(["Type","Location","Impact","Recommendation"], rows,
                        cw=[doc.width*0.16, doc.width*0.18, doc.width*0.33, doc.width*0.33]))
            for key, lbl in [("optimization_opportunities","Optimisation Opportunities"),
                              ("resource_usage_concerns","Resource Usage Concerns")]:
                items = pi.get(key, [])
                if items:
                    story.append(Paragraph(lbl, S_H2))
                    for item in items:
                        story.append(bul(str(item)))
            scal = d["perf"].get("scalability", {})
            if isinstance(scal, dict) and scal:
                story.append(Paragraph("Scalability Assessment", S_H2))
                story.append(mktbl(["Aspect","Status"],
                    [[_clean(k), _s(v)] for k,v in scal.items()],
                    cw=[doc.width*0.5, doc.width*0.5]))
        sec(8, "Performance & Scalability", s8)

        # ── 9. Cloud Readiness ────────────────────────
        def s9():
            cs = d["cloud_score"]
            story.append(Paragraph(
                f"<b>Cloud Readiness Score:</b> {cs} / 100  ({_score_label(cs)})", S_B))
            story.append(Paragraph(
                "The cloud readiness assessment evaluates the application against cloud-native "
                "principles including the 12-Factor methodology, containerisation feasibility, "
                "CI/CD maturity, and infrastructure-as-code adoption.", S_B))
            for key, lbl in [("blockers","Cloud Migration Blockers"),
                              ("recommendations","Cloud Recommendations")]:
                items = d["cloud"].get(key, [])
                if items:
                    story.append(Paragraph(lbl, S_H2))
                    for item in items:
                        story.append(bul(str(item)))
        sec(9, "Cloud Readiness Assessment", s9)

        # ── 10. 12-Factor ─────────────────────────────
        def s10():
            twelve = d["cr"].get("twelve_factor_compliance", {}) if isinstance(d["cr"], dict) else {}
            if twelve and isinstance(twelve, dict):
                rows = []
                for factor, status in twelve.items():
                    c = ("#059669" if status=="pass"
                         else "#d97706" if status=="partial" else "#dc2626")
                    rows.append([_clean(factor),
                                 Paragraph(f'<font color="{c}"><b>{_s(status).upper()}</b></font>', S_SM)])
                story.append(mktbl(["Factor","Status"], rows,
                    cw=[doc.width*0.65, doc.width*0.35]))
            else:
                story.append(cal("12-Factor compliance data not available."))
        sec(10, "12-Factor App Compliance", s10)
        story.append(PageBreak())

        # ── 11. Dependencies ──────────────────────────
        def s11():
            dep = d["ts"].get("dependency_analysis", {}) or {}
            story.append(Paragraph(
                f"<b>Total Dependencies:</b> {_s(dep.get('total_dependencies','N/A'))}", S_B))
            any_found = False
            for key, lbl in [("outdated_concerns","Outdated Dependency Concerns"),
                              ("security_concerns","Security Concerns"),
                              ("heavy_dependencies","Heavy / Large Dependencies")]:
                items = dep.get(key, [])
                if items:
                    any_found = True
                    story.append(Paragraph(lbl, S_H2))
                    for item in items:
                        story.append(bul(str(item)))
            if not any_found:
                story.append(cal("No significant dependency issues found.", ok=True))
        sec(11, "Dependency Analysis", s11)

        # ── 12. CI/CD ─────────────────────────────────
        def s12():
            cicd = d["cloud"].get("ci_cd", {}) or {}
            story.append(Paragraph(
                f"<b>Current Setup:</b> {_s(cicd.get('current_setup','No CI/CD configuration detected.'))}", S_B))
            for key, lbl in [("gaps","Gaps Identified"),("recommendations","Recommendations")]:
                items = cicd.get(key, [])
                if items:
                    story.append(Paragraph(lbl, S_H2))
                    for item in items:
                        story.append(bul(str(item)))
        sec(12, "CI/CD & DevOps Assessment", s12)

        # ── 13. Containerization ──────────────────────
        def s13():
            cont = d["cloud"].get("containerization", {}) or {}
            story.append(kvtbl([
                ("Feasibility",        _clean(cont.get("feasibility","N/A"))),
                ("Dockerfile Present", "Yes" if cont.get("dockerfile_exists") else "No"),
            ]))
            c_recs = cont.get("recommendations", [])
            if c_recs:
                story.append(Paragraph("Recommendations", S_H2))
                for r in c_recs:
                    story.append(bul(str(r)))
        sec(13, "Containerization Readiness", s13)

        # ── 14. Testing ───────────────────────────────
        def s14():
            tp  = d["ts"].get("code_patterns", {}) or {}
            cov = tp.get("testing_coverage_estimate", "unknown")
            story.append(Paragraph(f"<b>Estimated Test Coverage:</b> {_clean(cov)}", S_B))
            story.append(cal({
                "high":   "Excellent test coverage. Strong testing discipline.",
                "medium": "Moderate test coverage. Increase unit and integration tests.",
                "low":    "Low or no test coverage. Add automated tests before refactoring.",
            }.get(str(cov).lower(), "Coverage unknown — audit before proceeding.")))
        sec(14, "Testing & QA Assessment", s14)

        # ── 15. Documentation ─────────────────────────
        def s15():
            dl = d["quality"].get("documentation_level", "unknown")
            story.append(Paragraph(f"<b>Documentation Level:</b> {_clean(dl)}", S_B))
            story.append(cal({
                "thorough": "Documentation is thorough and well-maintained.",
                "adequate": "Documentation is adequate but can be improved.",
                "minimal":  "Minimal documentation. Recommend README, API docs, and inline comments.",
                "none":     "No documentation detected. High risk for maintainability.",
            }.get(str(dl).lower(), "Documentation level could not be determined.")))
        sec(15, "Documentation Assessment", s15)

        # ── 16. Deployment ────────────────────────────
        def s16():
            dep = d["deployment"]
            if isinstance(dep, dict) and dep:
                story.append(Paragraph(
                    f"<b>Recommended Strategy:</b> {_clean(dep.get('recommended','N/A'))}", S_B))
                for key, lbl in [("alternatives","Alternative Strategies"),
                                  ("infrastructure_requirements","Infrastructure Requirements")]:
                    items = dep.get(key, [])
                    if items:
                        story.append(Paragraph(lbl, S_H2))
                        for item in items:
                            story.append(bul(str(item)))
            else:
                story.append(cal("No deployment strategy data available."))
        sec(16, "Deployment Strategy", s16)
        story.append(PageBreak())

        # ── 17. Modernization Recommendations ─────────
        def s17():
            recs = d["recs"]
            if isinstance(recs, list) and recs:
                rows = []
                for r in recs:
                    if isinstance(r, dict):
                        pri = (r.get("priority") or "medium").lower()
                        c = ("#dc2626" if pri=="high" else "#d97706" if pri=="medium" else "#059669")
                        rows.append([
                            Paragraph(f'<font color="{c}"><b>{pri.upper()}</b></font>', S_SM),
                            _s(r.get("category")),
                            Paragraph(_rl(r.get("description")), S_SM),
                            _s(r.get("effort")),
                        ])
                if rows:
                    story.append(mktbl(["Priority","Category","Description","Effort"], rows,
                        cw=[doc.width*0.11, doc.width*0.19, doc.width*0.50, doc.width*0.20]))
            else:
                story.append(cal("No specific modernisation recommendations at this time."))
        sec(17, "Modernization Recommendations", s17)

        # ── 18. Risk Assessment ───────────────────────
        def s18():
            sec_d = d["sec"]; qual = d["quality"]
            pi    = d["perf_inner"]; es = d["es"]
            story.append(Paragraph(
                f"<b>Overall Risk Level:</b> {_clean(es.get('risk_level','N/A'))}", S_B))
            vc  = len(sec_d.get("vulnerabilities", []))
            sc  = len(sec_d.get("hardcoded_secrets", []))
            smc = len(qual.get("code_smells", []))
            bc  = len(pi.get("bottlenecks", []))
            def ip(count, th, tm, is_sec=False):
                if is_sec:
                    return "Critical" if count > 0 else "None"
                return "High" if count > th else ("Medium" if count > tm else "Low")
            def ip_p(v):
                c = ("#dc2626" if v in ("Critical","High")
                     else "#d97706" if v=="Medium" else "#059669")
                return Paragraph(f'<font color="{c}"><b>{v}</b></font>', S_SM)
            story.append(mktbl(["Category","Issues Found","Risk Impact"], [
                ["Security Vulnerabilities", str(vc),  ip_p(ip(vc, 3, 0))],
                ["Hardcoded Secrets",        str(sc),  ip_p(ip(sc, 0, 0, True))],
                ["Code Smells",              str(smc), ip_p(ip(smc, 10, 3))],
                ["Performance Bottlenecks",  str(bc),  ip_p(ip(bc, 3, 0))],
            ], cw=[doc.width*0.45, doc.width*0.20, doc.width*0.35]))
            story.append(Paragraph(
                "Refer to individual sections for detailed risk mitigation strategies.", S_B))
        sec(18, "Risk Assessment", s18)

        # ── 19. Effort Estimation ─────────────────────
        def s19():
            es = d["es"]; recs = d["recs"] or []
            story.append(Paragraph(
                f"<b>Estimated Modernisation Effort:</b> {_s(es.get('estimated_effort','See recommendations.'))}", S_B))
            h = sum(1 for r in recs if isinstance(r,dict) and (r.get("priority") or "").lower()=="high")
            m = sum(1 for r in recs if isinstance(r,dict) and (r.get("priority") or "").lower()=="medium")
            l = sum(1 for r in recs if isinstance(r,dict) and (r.get("priority") or "").lower()=="low")
            story.append(mktbl(["Priority","Count","Typical Effort"], [
                [Paragraph('<font color="#dc2626"><b>HIGH</b></font>',   S_SM), str(h), "Immediate action (1-2 sprints)"],
                [Paragraph('<font color="#d97706"><b>MEDIUM</b></font>', S_SM), str(m), "Near-term (2-4 sprints)"],
                [Paragraph('<font color="#059669"><b>LOW</b></font>',    S_SM), str(l), "Backlog / future improvements"],
            ], cw=[doc.width*0.18, doc.width*0.12, doc.width*0.70]))
        sec(19, "Effort & Cost Estimation", s19)

        # ── 20. Action Plan ───────────────────────────
        def s20():
            recs = d["recs"]
            if isinstance(recs, list) and recs:
                porder = {"high":0,"medium":1,"low":2}
                srecs  = sorted([r for r in recs if isinstance(r,dict)],
                    key=lambda r: porder.get((r.get("priority") or "medium").lower(), 1))
                rows = []
                for i, r in enumerate(srecs, 1):
                    pri = (r.get("priority") or "medium").lower()
                    c = ("#dc2626" if pri=="high" else "#d97706" if pri=="medium" else "#059669")
                    rows.append([
                        str(i),
                        Paragraph(f'<font color="{c}"><b>{pri.upper()}</b></font>', S_SM),
                        _s(r.get("category")),
                        Paragraph(_rl(r.get("description")), S_SM),
                        _s(r.get("effort")),
                    ])
                story.append(mktbl(["#","Priority","Category","Action","Effort"], rows,
                    cw=[doc.width*0.05, doc.width*0.10, doc.width*0.18,
                        doc.width*0.50, doc.width*0.17]))
            else:
                story.append(cal("No specific action items at this time."))
        sec(20, "Prioritised Action Plan", s20)
        story.append(PageBreak())

        # ── 21. Appendix ──────────────────────────────
        def s21():
            if d["folder_structure"]:
                story.append(Paragraph("Folder Structure", S_H2))
                fs_t = json.dumps(d["folder_structure"], indent=2, default=str)[:3000]
                story.append(Paragraph(
                    fs_t.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;")
                        .replace("\n","<br/>").replace("  ","&nbsp;&nbsp;"),
                    S_MO))
            story.append(Paragraph("Report Methodology", S_H2))
            story.append(Paragraph(
                "This report was generated using automated static analysis, AI-powered code review, "
                "and pattern matching against industry best practices including OWASP Top 10, "
                "12-Factor App methodology, and cloud-native principles. "
                "Scores: 70+ Good, 40-69 Fair, below 40 Needs Improvement.", S_B))
            story.append(Paragraph("Disclaimer", S_H2))
            story.append(Paragraph(
                "This automated assessment provides guidance based on static analysis and AI inference. "
                "It should be supplemented with manual code review, dynamic testing, and performance "
                "profiling for production-critical decisions.", S_B))
        sec(21, "Appendix", s21)

        # ── Build PDF ─────────────────────────────────
        try:
            doc.build(story, onFirstPage=on_cover, onLaterPages=on_page)
        except Exception as e:
            logger.error("ReportLab PDF build failed", error=str(e))
            raise RuntimeError(f"PDF generation failed: {e}") from e

        return buf.getvalue()


# ══════════════════════════════════════════════════════════════════════════════
# Modernization Plan – DOCX Generator
# ══════════════════════════════════════════════════════════════════════════════

def _mod_extract(data: dict) -> dict:
    """Normalise the modernization plan data dict."""
    return dict(
        project_name        = data.get("project_name", "Unknown Project"),
        now                 = datetime.now(timezone.utc),
        transformation_type = (data.get("transformation_type") or "unknown").replace("_", " ").title(),
        target_cloud        = (data.get("target_cloud") or "unknown").replace("_", " ").title(),
        steps               = data.get("migration_steps") or [],
        architecture        = data.get("target_architecture") or {},
        services            = data.get("service_mapping") or [],
        costs               = data.get("cost_considerations") or {},
        risks               = data.get("risks_and_mitigation") or [],
        timeline            = data.get("timeline_estimate") or {},
    )


class ModernizationDocxGenerator:
    """Enterprise-grade DOCX for modernization plans."""

    _PURPLE = (0x6D, 0x28, 0xD9)
    _DARK   = (0x1F, 0x29, 0x37)
    _GRAY   = (0x6B, 0x72, 0x80)
    _LIGHT  = (0x9C, 0xA3, 0xAF)
    _GREEN  = (0x05, 0x96, 0x69)
    _AMBER  = (0xD9, 0x77, 0x06)
    _RED    = (0xDC, 0x26, 0x26)
    _WHITE  = (0xFF, 0xFF, 0xFF)

    _SECTIONS = [
        "Executive Overview",
        "Migration Strategy",
        "Migration Steps",
        "Target Architecture",
        "Service Mapping",
        "Cost Considerations",
        "Risks & Mitigation",
        "Timeline & Milestones",
        "Implementation Checklist",
        "Appendix",
    ]

    def generate(self, data: dict) -> bytes:
        from docx import Document
        from docx.shared import Pt, Cm, RGBColor
        from docx.enum.text import WD_ALIGN_PARAGRAPH
        from docx.oxml.ns import qn
        from docx.oxml import OxmlElement

        d = _mod_extract(data)
        doc = Document()

        # Page setup
        for sec in doc.sections:
            sec.top_margin = Cm(2.2)
            sec.bottom_margin = Cm(2.5)
            sec.left_margin = Cm(2.54)
            sec.right_margin = Cm(2.54)

        # Styles
        normal = doc.styles["Normal"]
        normal.font.name = "Calibri"
        normal.font.size = Pt(10.5)
        normal.font.color.rgb = RGBColor(*self._DARK)
        normal.paragraph_format.space_after = Pt(4)

        for lvl, sz in [(1, 20), (2, 14), (3, 11)]:
            hs = doc.styles[f"Heading {lvl}"]
            hs.font.name = "Calibri"
            hs.font.size = Pt(sz)
            hs.font.bold = True
            hs.font.color.rgb = RGBColor(*self._PURPLE)
            hs.paragraph_format.space_before = Pt(14 if lvl == 1 else 10)
            hs.paragraph_format.space_after = Pt(6)

        self._add_header_footer(doc, d["project_name"], d["transformation_type"])

        # ── Cover ────────────────────────────────────
        self._cover(doc, d)
        doc.add_page_break()

        # ── Table of Contents ────────────────────────
        p = doc.add_heading("Table of Contents", level=1)
        for run in p.runs:
            run.font.color.rgb = RGBColor(*self._PURPLE)
        self._divider(doc)
        for i, title in enumerate(self._SECTIONS, 1):
            p = doc.add_paragraph(style="List Bullet")
            run = p.add_run(f"{i}.  {title}")
            run.font.size = Pt(10)
            run.font.color.rgb = RGBColor(*self._DARK)
        doc.add_page_break()

        # ── Sections ─────────────────────────────────
        self._sec_executive_overview(doc, d)
        self._sec_migration_strategy(doc, d)
        self._sec_migration_steps(doc, d)
        doc.add_page_break()
        self._sec_target_architecture(doc, d)
        self._sec_service_mapping(doc, d)
        doc.add_page_break()
        self._sec_cost(doc, d)
        self._sec_risks(doc, d)
        doc.add_page_break()
        self._sec_timeline(doc, d)
        self._sec_checklist(doc, d)
        self._sec_appendix(doc, d)

        buf = io.BytesIO()
        doc.save(buf)
        return buf.getvalue()

    # ── Helpers ────────────────────────────────────────

    def _h(self, doc, num: int, title: str):
        from docx.shared import RGBColor
        p = doc.add_heading(f"{num}. {title}", level=1)
        for run in p.runs:
            run.font.color.rgb = RGBColor(*self._PURPLE)
        self._divider(doc)

    def _h2(self, doc, title: str):
        from docx.shared import RGBColor
        p = doc.add_heading(title, level=2)
        for run in p.runs:
            run.font.color.rgb = RGBColor(*self._PURPLE)

    def _bold_inline(self, doc, label: str, value: str):
        p = doc.add_paragraph()
        r = p.add_run(label)
        r.bold = True
        p.add_run(value)

    def _kv(self, doc, rows):
        from docx.shared import Cm, RGBColor
        tbl = doc.add_table(rows=len(rows), cols=2)
        tbl.style = "Light Shading Accent 1"
        for i, (k, v) in enumerate(rows):
            cells = tbl.rows[i].cells
            cells[0].text = str(k)
            if cells[0].paragraphs[0].runs:
                cells[0].paragraphs[0].runs[0].bold = True
            cells[1].text = str(v)
        for row in tbl.rows:
            row.cells[0].width = Cm(5.5)
        doc.add_paragraph()

    def _table(self, doc, headers, rows):
        from docx.shared import Pt, RGBColor
        from docx.oxml import OxmlElement
        from docx.oxml.ns import qn
        if not rows:
            return
        tbl = doc.add_table(rows=1 + len(rows), cols=len(headers))
        tbl.style = "Light Shading Accent 1"
        hcells = tbl.rows[0].cells
        for i, h in enumerate(headers):
            hcells[i].text = str(h)
            for run in hcells[i].paragraphs[0].runs:
                run.bold = True
                run.font.size = Pt(9)
                run.font.color.rgb = RGBColor(*self._WHITE)
            tc_pr = hcells[i]._tc.get_or_add_tcPr()
            shd = OxmlElement("w:shd")
            shd.set(qn("w:val"), "clear")
            shd.set(qn("w:color"), "auto")
            shd.set(qn("w:fill"), "6D28D9")
            tc_pr.append(shd)
        for ri, row_data in enumerate(rows):
            cells = tbl.rows[ri + 1].cells
            for ci, val in enumerate(row_data):
                cells[ci].text = str(val)
                for run in cells[ci].paragraphs[0].runs:
                    run.font.size = Pt(9)
        doc.add_paragraph()

    def _callout(self, doc, text: str, good: bool = False):
        from docx.shared import Pt, RGBColor
        from docx.oxml import OxmlElement
        from docx.oxml.ns import qn
        p = doc.add_paragraph()
        p.paragraph_format.left_indent = Pt(18)
        p.paragraph_format.space_before = Pt(4)
        p.paragraph_format.space_after = Pt(8)
        pPr = p._p.get_or_add_pPr()
        pBdr = OxmlElement("w:pBdr")
        left = OxmlElement("w:left")
        left.set(qn("w:val"), "single")
        left.set(qn("w:sz"), "12")
        left.set(qn("w:space"), "6")
        left.set(qn("w:color"), "059669" if good else "6D28D9")
        pBdr.append(left)
        pPr.append(pBdr)
        run = p.add_run(text)
        run.font.size = Pt(9.5)
        run.font.color.rgb = RGBColor(*(self._GREEN if good else self._DARK))

    def _divider(self, doc):
        from docx.shared import Pt
        from docx.oxml import OxmlElement
        from docx.oxml.ns import qn
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(4)
        pPr = p._p.get_or_add_pPr()
        pBdr = OxmlElement("w:pBdr")
        bot = OxmlElement("w:bottom")
        bot.set(qn("w:val"), "single")
        bot.set(qn("w:sz"), "4")
        bot.set(qn("w:space"), "1")
        bot.set(qn("w:color"), "6D28D9")
        pBdr.append(bot)
        pPr.append(pBdr)

    # ── Sections ───────────────────────────────────────

    def _sec_executive_overview(self, doc, d):
        self._h(doc, 1, "Executive Overview")
        doc.add_paragraph(
            f"This document outlines a comprehensive modernization plan for the "
            f'"{d["project_name"]}" project using the {d["transformation_type"]} strategy, '
            f"targeting {d['target_cloud']} as the primary cloud platform."
        )
        self._kv(doc, [
            ("Project", d["project_name"]),
            ("Strategy", d["transformation_type"]),
            ("Target Cloud", d["target_cloud"]),
            ("Report Date", d["now"].strftime("%B %d, %Y")),
            ("Migration Steps", str(len(d["steps"]))),
            ("Risks Identified", str(len(d["risks"]))),
            ("Total Duration", _s(d["timeline"].get("total_duration") if isinstance(d["timeline"], dict) else None)),
        ])

    def _sec_migration_strategy(self, doc, d):
        self._h(doc, 2, "Migration Strategy")
        strategies = {
            "Lift And Shift": (
                "The Lift & Shift strategy moves the application to the cloud with minimal modifications. "
                "This is the fastest path to cloud adoption, preserving existing architecture while "
                "gaining immediate benefits of cloud infrastructure — scalability, disaster recovery, "
                "and reduced on-premises maintenance."
            ),
            "Replatform": (
                "The Replatform strategy makes targeted optimisations during migration — swapping "
                "databases for managed services, adopting cloud-native storage, and leveraging platform "
                "features — while keeping the core application architecture intact."
            ),
            "Refactor To Microservices": (
                "The Microservices Refactoring strategy decomposes the monolithic application into "
                "independent, loosely-coupled services. Each service owns its data, can be deployed "
                "independently, and scales horizontally to meet demand."
            ),
            "Cloud Native": (
                "The Cloud-Native Rebuild strategy re-architects the application from the ground up "
                "using serverless functions, event-driven patterns, containers, and managed services "
                "for maximum cloud value and operational efficiency."
            ),
        }
        desc = strategies.get(d["transformation_type"], "Custom modernization strategy selected.")
        doc.add_paragraph(desc)
        self._h2(doc, "Target Cloud Platform")
        doc.add_paragraph(
            f"The target platform is {d['target_cloud']}. All service mappings, infrastructure "
            f"recommendations, and cost estimates in this plan are tailored to {d['target_cloud']} services."
        )

    def _sec_migration_steps(self, doc, d):
        self._h(doc, 3, "Migration Steps")
        steps = d["steps"]
        if not steps:
            self._callout(doc, "No migration steps defined.")
            return
        for i, step in enumerate(steps):
            if not isinstance(step, dict):
                continue
            phase = _s(step.get("phase", ""))
            title = _s(step.get("title", "Untitled"))
            step_num = step.get("step", i + 1)
            heading = f"Step {step_num}: {title}"
            if phase:
                heading += f"  [{phase}]"
            self._h2(doc, heading)
            doc.add_paragraph(_s(step.get("description", "No description.")))

            # Key-value metadata row
            parts = []
            if step.get("effort"):
                parts.append(("Effort", str(step["effort"])))
            if step.get("duration"):
                parts.append(("Duration", str(step["duration"])))
            if step.get("owner"):
                parts.append(("Owner", str(step["owner"])))
            if step.get("dependencies"):
                deps = step["dependencies"]
                # deps may be a list of ints (step numbers) or strings
                if isinstance(deps, list):
                    parts.append(("Dependencies", ", ".join(str(dep) for dep in deps)))
                else:
                    parts.append(("Dependencies", str(deps)))
            if parts:
                self._kv(doc, parts)

            # Files involved
            files = step.get("files_involved") or []
            if files:
                self._bold_inline(doc, "Files Involved: ", ", ".join(str(f) for f in files))

            # Sub-tasks
            sub_tasks = step.get("sub_tasks") or []
            if sub_tasks:
                self._h2(doc, "Sub-Tasks")
                for st in sub_tasks:
                    if not isinstance(st, dict):
                        doc.add_paragraph(str(st), style="List Bullet")
                        continue
                    task_label = _s(st.get("task", ""))
                    p = doc.add_paragraph(style="List Bullet")
                    run = p.add_run(task_label)
                    run.bold = True
                    cmd = st.get("command_or_code") or st.get("command") or ""
                    if cmd:
                        doc.add_paragraph(str(cmd), style="List Bullet 2")
                    notes = st.get("notes", "")
                    if notes:
                        p2 = doc.add_paragraph(style="List Bullet 2")
                        p2.add_run("Note: ").italic = True
                        p2.add_run(str(notes))

            # Acceptance criteria
            criteria = step.get("acceptance_criteria") or []
            if criteria:
                self._h2(doc, "Acceptance Criteria")
                for c in criteria:
                    doc.add_paragraph(str(c), style="List Bullet")

            # Step-level risks
            risks = step.get("risks") or []
            if risks:
                self._h2(doc, "Risks")
                for r in risks:
                    doc.add_paragraph(str(r), style="List Bullet")

            self._divider(doc)

    def _sec_target_architecture(self, doc, d):
        self._h(doc, 4, "Target Architecture")
        arch = d["architecture"]
        if isinstance(arch, dict):
            desc = arch.get("description")
            if desc:
                doc.add_paragraph(str(desc))
            components = arch.get("components", [])
            if components:
                self._h2(doc, "Components")
                rows = []
                for c in components:
                    if isinstance(c, str):
                        rows.append([c, "—"])
                    elif isinstance(c, dict):
                        rows.append([_s(c.get("name")), _s(c.get("description"))])
                if rows:
                    self._table(doc, ["Component", "Description"], rows)
            patterns = arch.get("patterns", [])
            if patterns:
                self._h2(doc, "Architecture Patterns")
                for p in patterns:
                    doc.add_paragraph(str(p), style="List Bullet")
        else:
            self._callout(doc, "No target architecture data available.")

    def _sec_service_mapping(self, doc, d):
        self._h(doc, 5, "Service Mapping")
        services = d["services"]
        if not services:
            self._callout(doc, "No service mappings available.")
            return
        rows = []
        for svc in services:
            if isinstance(svc, dict):
                rows.append([
                    _s(svc.get("current")),
                    _s(svc.get("target")),
                    _s(svc.get("cloud_service")),
                    _s(svc.get("rationale")),
                ])
        if rows:
            self._table(doc, ["Current Service", "Target Service", "Cloud Service", "Rationale"], rows)

    def _sec_cost(self, doc, d):
        self._h(doc, 6, "Cost Considerations")
        costs = d["costs"]
        if not isinstance(costs, dict) or not costs:
            self._callout(doc, "No cost data available.")
            return
        self._bold_inline(doc, "Estimated Monthly Cost: ",
                          _s(costs.get("estimated_monthly_cost")))
        drivers = costs.get("cost_drivers", [])
        if drivers:
            self._h2(doc, "Cost Drivers")
            for drv in drivers:
                doc.add_paragraph(str(drv), style="List Bullet")
        tips = costs.get("optimization_tips", [])
        if tips:
            self._h2(doc, "Optimization Tips")
            for tip in tips:
                doc.add_paragraph(str(tip), style="List Bullet")
        # Render any other keys
        skip = {"estimated_monthly_cost", "cost_drivers", "optimization_tips"}
        extra = [(k.replace("_", " ").title(), str(v)) for k, v in costs.items()
                 if k not in skip and not isinstance(v, (list, dict))]
        if extra:
            self._kv(doc, extra)

    def _sec_risks(self, doc, d):
        self._h(doc, 7, "Risks & Mitigation")
        risks = d["risks"]
        if not risks:
            self._callout(doc, "No risks identified.", good=True)
            return
        rows = []
        for r in risks:
            if isinstance(r, dict):
                rows.append([
                    _s(r.get("risk")),
                    _s(r.get("impact", "N/A")).upper(),
                    _s(r.get("probability", "N/A")).title(),
                    _s(r.get("mitigation")),
                ])
        if rows:
            self._table(doc, ["Risk", "Impact", "Probability", "Mitigation"], rows)

    def _sec_timeline(self, doc, d):
        self._h(doc, 8, "Timeline & Milestones")
        timeline = d["timeline"]
        if not isinstance(timeline, dict) or not timeline:
            self._callout(doc, "No timeline data available.")
            return
        total = timeline.get("total_duration")
        if total:
            self._bold_inline(doc, "Total Duration: ", str(total))
        phases = timeline.get("phases", [])
        if phases:
            self._h2(doc, "Phases")
            rows = []
            for p in phases:
                if isinstance(p, dict):
                    rows.append([
                        _s(p.get("name")),
                        _s(p.get("duration")),
                        _s(p.get("description")),
                    ])
                elif isinstance(p, str):
                    rows.append([p, "—", "—"])
            if rows:
                self._table(doc, ["Phase", "Duration", "Description"], rows)
        # Render any extra keys
        skip = {"total_duration", "phases"}
        extra = [(k.replace("_", " ").title(), str(v)) for k, v in timeline.items()
                 if k not in skip and not isinstance(v, (list, dict))]
        if extra:
            self._kv(doc, extra)

    def _sec_checklist(self, doc, d):
        self._h(doc, 9, "Implementation Checklist")
        checklist = [
            "Review and approve migration plan with stakeholders",
            "Set up target cloud environment and networking",
            "Configure CI/CD pipelines for the target platform",
            "Implement service mapping changes per Section 5",
            "Execute migration steps sequentially per Section 3",
            "Run integration and regression test suites",
            "Conduct performance and load testing",
            "Implement monitoring, alerting, and logging",
            "Execute cutover with rollback plan ready",
            "Decommission legacy infrastructure after stabilisation",
        ]
        for item in checklist:
            doc.add_paragraph(f"☐  {item}")

    def _sec_appendix(self, doc, d):
        self._h(doc, 10, "Appendix")
        self._h2(doc, "Methodology")
        doc.add_paragraph(
            "This modernization plan was generated using AI-powered analysis of the project's "
            "codebase, architecture, dependencies, and current cloud readiness posture. "
            "It should be reviewed by the engineering team and refined based on organisational "
            "constraints, compliance requirements, and business priorities."
        )
        self._h2(doc, "Disclaimer")
        doc.add_paragraph(
            "This automated plan provides strategic guidance based on static analysis and AI inference. "
            "Actual migration effort, cost, and timeline may vary based on infrastructure complexity, "
            "team capacity, and organisational factors not captured in static analysis."
        )

    # ── Cover ──────────────────────────────────────────

    def _cover(self, doc, d):
        from docx.shared import Pt, RGBColor
        from docx.enum.text import WD_ALIGN_PARAGRAPH
        for _ in range(3):
            doc.add_paragraph()
        t = doc.add_paragraph()
        t.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = t.add_run("Modernization Plan")
        r.bold = True
        r.font.size = Pt(28)
        r.font.color.rgb = RGBColor(*self._PURPLE)
        doc.add_paragraph()
        s = doc.add_paragraph()
        s.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = s.add_run(d["project_name"])
        r.bold = True
        r.font.size = Pt(18)
        r.font.color.rgb = RGBColor(*self._DARK)
        doc.add_paragraph()
        meta = doc.add_paragraph()
        meta.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = meta.add_run(
            f"Strategy: {d['transformation_type']}  |  Target: {d['target_cloud']}")
        r.font.size = Pt(11)
        r.font.color.rgb = RGBColor(*self._GRAY)
        meta2 = doc.add_paragraph()
        meta2.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = meta2.add_run(f"Generated: {d['now'].strftime('%B %d, %Y at %H:%M UTC')}")
        r.font.size = Pt(10)
        r.font.color.rgb = RGBColor(*self._LIGHT)
        doc.add_paragraph()
        conf = doc.add_paragraph()
        conf.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = conf.add_run("CONFIDENTIAL — For authorised recipients only")
        r.bold = True
        r.font.size = Pt(9)
        r.font.color.rgb = RGBColor(*self._RED)

    def _add_header_footer(self, doc, project_name: str, strategy: str):
        from docx.shared import Pt, RGBColor
        from docx.enum.text import WD_ALIGN_PARAGRAPH
        from docx.oxml.ns import qn
        from docx.oxml import OxmlElement

        section = doc.sections[0]
        hdr = section.header
        hdr.is_linked_to_previous = False
        hp = hdr.paragraphs[0]
        hp.clear()
        hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        r = hp.add_run(f"Modernization Plan  |  {project_name}  |  {strategy}")
        r.font.size = Pt(8)
        r.font.color.rgb = RGBColor(*self._GRAY)
        pPr = hp._p.get_or_add_pPr()
        pBdr = OxmlElement("w:pBdr")
        bot = OxmlElement("w:bottom")
        bot.set(qn("w:val"), "single")
        bot.set(qn("w:sz"), "4")
        bot.set(qn("w:space"), "1")
        bot.set(qn("w:color"), "6D28D9")
        pBdr.append(bot)
        pPr.append(pBdr)

        ftr = section.footer
        ftr.is_linked_to_previous = False
        fp = ftr.paragraphs[0]
        fp.clear()
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER

        def _add_field(para, fld_name):
            run = OxmlElement("w:r")
            begin = OxmlElement("w:fldChar")
            begin.set(qn("w:fldCharType"), "begin")
            run.append(begin)
            para._p.append(run)
            run2 = OxmlElement("w:r")
            instr = OxmlElement("w:instrText")
            instr.set(qn("xml:space"), "preserve")
            instr.text = f" {fld_name} "
            run2.append(instr)
            para._p.append(run2)
            run3 = OxmlElement("w:r")
            end = OxmlElement("w:fldChar")
            end.set(qn("w:fldCharType"), "end")
            run3.append(end)
            para._p.append(run3)

        r1 = fp.add_run("Page ")
        r1.font.size = Pt(8)
        r1.font.color.rgb = RGBColor(*self._LIGHT)
        _add_field(fp, "PAGE")
        r2 = fp.add_run(" of ")
        r2.font.size = Pt(8)
        r2.font.color.rgb = RGBColor(*self._LIGHT)
        _add_field(fp, "NUMPAGES")
        fp2 = ftr.add_paragraph()
        fp2.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = fp2.add_run("CT Insider  —  Confidential")
        r.font.size = Pt(7)
        r.font.color.rgb = RGBColor(*self._LIGHT)


# ══════════════════════════════════════════════════════════════════════════════
# Modernization Plan – PDF Generator
# ══════════════════════════════════════════════════════════════════════════════

class ModernizationPdfGenerator:
    """Enterprise-grade PDF for modernization plans using ReportLab."""

    _PRIMARY   = (0x6D/255, 0x28/255, 0xD9/255)
    _DARK      = (0x1F/255, 0x29/255, 0x37/255)
    _GRAY      = (0x6B/255, 0x72/255, 0x80/255)
    _LIGHT     = (0x9C/255, 0xA3/255, 0xAF/255)
    _WHITE     = (1.0, 1.0, 1.0)
    _GREEN     = (0x05/255, 0x96/255, 0x69/255)
    _AMBER     = (0xD9/255, 0x77/255, 0x06/255)
    _RED       = (0xDC/255, 0x26/255, 0x26/255)
    _BG        = (0xF8/255, 0xFA/255, 0xFC/255)
    _HDR_TBL   = (0x6D/255, 0x28/255, 0xD9/255)
    _STRIPE    = (0xF5/255, 0xF3/255, 0xFF/255)
    _BORDER    = (0xE2/255, 0xE8/255, 0xF0/255)
    _COVER_BG  = (0x12/255, 0x08/255, 0x2A/255)

    def generate(self, data: dict) -> bytes:
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.units import cm, mm
        from reportlab.lib.colors import Color
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_JUSTIFY
        from reportlab.platypus import (
            SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
            PageBreak, KeepTogether,
        )

        W, H = A4
        buf = io.BytesIO()
        d = _mod_extract(data)

        C_PRI    = Color(*self._PRIMARY)
        C_DARK   = Color(*self._DARK)
        C_GRAY   = Color(*self._GRAY)
        C_LIGHT  = Color(*self._LIGHT)
        C_WHITE  = Color(*self._WHITE)
        C_GREEN  = Color(*self._GREEN)
        C_HDR    = Color(*self._HDR_TBL)
        C_STRIPE = Color(*self._STRIPE)
        C_BORDER = Color(*self._BORDER)
        C_COVER  = Color(*self._COVER_BG)
        C_BG     = Color(*self._BG)

        doc = SimpleDocTemplate(
            buf, pagesize=A4,
            topMargin=2.2*cm, bottomMargin=2.5*cm,
            leftMargin=2.0*cm, rightMargin=2.0*cm,
            title="Modernization Plan",
            author="Code Analysis Platform",
        )

        ss = getSampleStyleSheet()
        def ps(name, **kw):
            return ParagraphStyle(name, parent=ss["Normal"], **kw)

        S_CT  = ps("CT",  fontName="Helvetica-Bold", fontSize=28, leading=34,
                   textColor=C_WHITE, alignment=TA_CENTER, spaceAfter=6)
        S_CS  = ps("CS",  fontName="Helvetica",      fontSize=16, leading=20,
                   textColor=Color(0.82, 0.78, 0.97), alignment=TA_CENTER, spaceAfter=4)
        S_CM  = ps("CM",  fontName="Helvetica",      fontSize=9,  leading=13,
                   textColor=Color(0.70, 0.62, 0.88), alignment=TA_CENTER, spaceAfter=3)
        S_CC  = ps("CC",  fontName="Helvetica-Bold", fontSize=9,  leading=12,
                   textColor=Color(0.98, 0.58, 0.58), alignment=TA_CENTER)
        S_H2  = ps("H2",  fontName="Helvetica-Bold", fontSize=12, leading=16,
                   textColor=C_DARK, spaceBefore=10, spaceAfter=4)
        S_B   = ps("B",   fontName="Helvetica",      fontSize=9.5, leading=14,
                   textColor=C_DARK, spaceAfter=5, alignment=TA_JUSTIFY)
        S_SM  = ps("SM",  fontName="Helvetica",      fontSize=8.5, leading=12,
                   textColor=C_DARK, spaceAfter=3)
        S_BUL = ps("BUL", fontName="Helvetica",      fontSize=9.5, leading=13,
                   textColor=C_DARK, leftIndent=14, spaceAfter=3)
        S_CAL = ps("CAL", fontName="Helvetica",      fontSize=9, leading=12.5,
                   textColor=C_DARK, leftIndent=10, spaceAfter=6,
                   backColor=C_BG, borderPadding=(6, 8, 6, 8))
        S_OK  = ps("OK",  fontName="Helvetica",      fontSize=9, leading=12.5,
                   textColor=C_GREEN, leftIndent=10, spaceAfter=6,
                   backColor=Color(0.94, 0.99, 0.97), borderPadding=(6, 8, 6, 8))
        S_TOC = ps("TOC", fontName="Helvetica",      fontSize=9.5, leading=14,
                   textColor=C_DARK, spaceAfter=2)

        BASE_TS = [
            ("FONTNAME",       (0,0), (-1,0),  "Helvetica-Bold"),
            ("FONTSIZE",       (0,0), (-1,0),  8.5),
            ("TEXTCOLOR",      (0,0), (-1,0),  C_WHITE),
            ("BACKGROUND",     (0,0), (-1,0),  C_HDR),
            ("FONTNAME",       (0,1), (-1,-1), "Helvetica"),
            ("FONTSIZE",       (0,1), (-1,-1), 8.5),
            ("TEXTCOLOR",      (0,1), (-1,-1), C_DARK),
            ("ROWBACKGROUNDS", (0,1), (-1,-1), [C_WHITE, C_STRIPE]),
            ("ALIGN",          (0,0), (-1,-1), "LEFT"),
            ("VALIGN",         (0,0), (-1,-1), "MIDDLE"),
            ("GRID",           (0,0), (-1,-1), 0.35, C_BORDER),
            ("TOPPADDING",     (0,0), (-1,-1), 5),
            ("BOTTOMPADDING",  (0,0), (-1,-1), 5),
            ("LEFTPADDING",    (0,0), (-1,-1), 7),
            ("RIGHTPADDING",   (0,0), (-1,-1), 7),
        ]

        def mktbl(hdrs, rows, cw=None):
            tdata = [[Paragraph(_rl(h), S_SM) for h in hdrs]]
            for r in rows:
                tdata.append([v if hasattr(v, "wrap") else Paragraph(_rl(v), S_SM) for v in r])
            t = Table(tdata, colWidths=cw, repeatRows=1, hAlign="LEFT", splitByRow=1)
            t.setStyle(TableStyle(BASE_TS))
            return t

        def kvtbl(rows):
            tdata = [[Paragraph(f"<b>{_rl(k)}</b>", S_SM), Paragraph(_rl(v), S_SM)] for k, v in rows]
            t = Table(tdata, colWidths=[doc.width*0.30, doc.width*0.70], hAlign="LEFT")
            t.setStyle(TableStyle([
                ("FONTNAME",       (0,0),(-1,-1), "Helvetica"),
                ("FONTSIZE",       (0,0),(-1,-1), 8.5),
                ("TEXTCOLOR",      (0,0),(-1,-1), C_DARK),
                ("ROWBACKGROUNDS", (0,0),(-1,-1), [C_WHITE, C_STRIPE]),
                ("GRID",           (0,0),(-1,-1), 0.35, C_BORDER),
                ("TOPPADDING",     (0,0),(-1,-1), 5),
                ("BOTTOMPADDING",  (0,0),(-1,-1), 5),
                ("LEFTPADDING",    (0,0),(-1,-1), 7),
                ("RIGHTPADDING",   (0,0),(-1,-1), 7),
            ]))
            return t

        def banner(num, title):
            label = f"{num}. {title}" if num else title
            t = Table([[Paragraph(
                f'<font color="#ffffff"><b>{label}</b></font>',
                ps(f"BN{num}", fontName="Helvetica-Bold", fontSize=13, leading=17, textColor=C_WHITE),
            )]], colWidths=[doc.width])
            t.setStyle(TableStyle([
                ("BACKGROUND",    (0,0),(-1,-1), C_HDR),
                ("LEFTPADDING",   (0,0),(-1,-1), 10),
                ("TOPPADDING",    (0,0),(-1,-1), 7),
                ("BOTTOMPADDING", (0,0),(-1,-1), 7),
            ]))
            return t

        def bul(text):
            return Paragraph(f"• {_rl(text)}", S_BUL)

        def cal(text, ok=False):
            return Paragraph(_rl(text), S_OK if ok else S_CAL)

        proj   = d["project_name"]
        now    = d["now"]
        t_type = d["transformation_type"]
        t_cloud = d["target_cloud"]

        # ── Page callbacks ────────────────────────────
        def on_cover(canvas, doc_obj):
            canvas.saveState()
            canvas.setFillColor(C_COVER)
            canvas.rect(0, 0, W, H, fill=1, stroke=0)
            canvas.setFillColor(C_PRI)
            canvas.rect(0, H*0.44, W, 3, fill=1, stroke=0)
            canvas.restoreState()

        def on_page(canvas, doc_obj):
            canvas.saveState()
            canvas.setStrokeColor(C_PRI)
            canvas.setLineWidth(1.5)
            canvas.line(doc_obj.leftMargin, H-1.3*cm, W-doc_obj.rightMargin, H-1.3*cm)
            canvas.setFont("Helvetica", 7.5)
            canvas.setFillColor(C_LIGHT)
            canvas.drawString(doc_obj.leftMargin, H-1.1*cm, "Modernization Plan")
            canvas.drawRightString(W-doc_obj.rightMargin, H-1.1*cm, f"{proj} — {t_type}")
            canvas.setLineWidth(0.4)
            canvas.setStrokeColor(C_BORDER)
            canvas.line(doc_obj.leftMargin, 1.8*cm, W-doc_obj.rightMargin, 1.8*cm)
            canvas.setFont("Helvetica", 7.5)
            canvas.setFillColor(C_LIGHT)
            canvas.drawCentredString(W/2, 1.2*cm, f"Page {canvas.getPageNumber()}")
            canvas.drawString(doc_obj.leftMargin, 1.2*cm, "CT Insider")
            canvas.restoreState()

        # ── Story ─────────────────────────────────────
        story = []

        # Cover
        story.append(Spacer(1, 5*cm))
        story.append(Paragraph("Modernization Plan", S_CT))
        story.append(Spacer(1, 0.6*cm))
        story.append(Paragraph(proj, S_CS))
        story.append(Spacer(1, 1.0*cm))
        story.append(Paragraph(f"Strategy: {t_type}  |  Target: {t_cloud}", S_CM))
        story.append(Paragraph(f"Generated: {now.strftime('%B %d, %Y  at  %H:%M UTC')}", S_CM))
        story.append(Spacer(1, 2.5*cm))
        story.append(Paragraph("CONFIDENTIAL — For authorised recipients only", S_CC))
        story.append(PageBreak())

        # TOC
        story.append(banner("", "Table of Contents"))
        story.append(Spacer(1, 4*mm))
        toc_items = [f"{i}. {t}" for i, t in enumerate([
            "Executive Overview", "Migration Strategy", "Migration Steps",
            "Target Architecture", "Service Mapping", "Cost Considerations",
            "Risks & Mitigation", "Timeline & Milestones", "Implementation Checklist",
            "Appendix",
        ], 1)]
        toc_rows = []
        for i in range(0, len(toc_items), 2):
            toc_rows.append([
                Paragraph(toc_items[i], S_TOC),
                Paragraph(toc_items[i+1] if i+1 < len(toc_items) else "", S_TOC),
            ])
        toc_tbl = Table(toc_rows, colWidths=[doc.width*0.5]*2)
        toc_tbl.setStyle(TableStyle([
            ("ROWBACKGROUNDS", (0,0),(-1,-1), [C_WHITE, C_STRIPE]),
            ("TOPPADDING",     (0,0),(-1,-1), 4),
            ("BOTTOMPADDING",  (0,0),(-1,-1), 4),
            ("LEFTPADDING",    (0,0),(-1,-1), 4),
        ]))
        story.append(toc_tbl)
        story.append(PageBreak())

        def sec(num, title, fn):
            story.append(KeepTogether([banner(num, title), Spacer(1, 3*mm)]))
            fn()
            story.append(Spacer(1, 6*mm))

        # 1. Executive Overview
        def s1():
            story.append(Paragraph(
                f'This document outlines a comprehensive modernization plan for the '
                f'"{proj}" project using the {t_type} strategy, '
                f'targeting {t_cloud} as the primary cloud platform.', S_B))
            story.append(kvtbl([
                ("Project", proj),
                ("Strategy", t_type),
                ("Target Cloud", t_cloud),
                ("Report Date", now.strftime("%B %d, %Y")),
                ("Migration Steps", str(len(d["steps"]))),
                ("Risks Identified", str(len(d["risks"]))),
                ("Total Duration", _s(d["timeline"].get("total_duration") if isinstance(d["timeline"], dict) else None)),
            ]))
        sec(1, "Executive Overview", s1)

        # 2. Migration Strategy
        def s2():
            strategies = {
                "Lift And Shift":
                    "The Lift &amp; Shift strategy moves the application to the cloud with minimal modifications.",
                "Replatform":
                    "The Replatform strategy makes targeted optimisations during migration.",
                "Refactor To Microservices":
                    "The Microservices Refactoring strategy decomposes the monolith into independent services.",
                "Cloud Native":
                    "The Cloud-Native Rebuild strategy re-architects the application for maximum cloud value.",
            }
            story.append(Paragraph(strategies.get(t_type, "Custom modernization strategy selected."), S_B))
            story.append(Paragraph(
                f"All service mappings and cost estimates are tailored to {t_cloud} services.", S_B))
        sec(2, "Migration Strategy", s2)

        # 3. Migration Steps
        def s3():
            steps = d["steps"]
            if not steps:
                story.append(cal("No migration steps defined."))
                return
            for i, step in enumerate(steps):
                if not isinstance(step, dict):
                    continue
                story.append(Paragraph(
                    f"<b>Step {step.get('step', i+1)}: {_s(step.get('title', 'Untitled'))}</b>", S_B))
                story.append(Paragraph(_rl(step.get("description", "")), S_B))
                parts = []
                if step.get("effort"):
                    parts.append(f"<b>Effort:</b> {_s(step['effort'])}")
                if step.get("duration"):
                    parts.append(f"<b>Duration:</b> {_s(step['duration'])}")
                if parts:
                    story.append(Paragraph("  |  ".join(parts), S_SM))
                story.append(Spacer(1, 3*mm))
        sec(3, "Migration Steps", s3)
        story.append(PageBreak())

        # 4. Target Architecture
        def s4():
            arch = d["architecture"]
            if isinstance(arch, dict):
                desc = arch.get("description")
                if desc:
                    story.append(Paragraph(str(desc), S_B))
                components = arch.get("components", [])
                if components:
                    story.append(Paragraph("Components", S_H2))
                    rows = []
                    for c in components:
                        if isinstance(c, str):
                            rows.append([c, "—"])
                        elif isinstance(c, dict):
                            rows.append([_s(c.get("name")), Paragraph(_rl(c.get("description")), S_SM)])
                    if rows:
                        story.append(mktbl(["Component", "Description"], rows,
                            cw=[doc.width*0.30, doc.width*0.70]))
            else:
                story.append(cal("No target architecture data available."))
        sec(4, "Target Architecture", s4)

        # 5. Service Mapping
        def s5():
            services = d["services"]
            if not services:
                story.append(cal("No service mappings available."))
                return
            rows = []
            for svc in services:
                if isinstance(svc, dict):
                    rows.append([
                        _s(svc.get("current")), _s(svc.get("target")),
                        _s(svc.get("cloud_service")),
                        Paragraph(_rl(svc.get("rationale")), S_SM),
                    ])
            if rows:
                story.append(mktbl(["Current", "Target", "Cloud Service", "Rationale"], rows,
                    cw=[doc.width*0.18, doc.width*0.18, doc.width*0.22, doc.width*0.42]))
        sec(5, "Service Mapping", s5)
        story.append(PageBreak())

        # 6. Cost Considerations
        def s6():
            costs = d["costs"]
            if not isinstance(costs, dict) or not costs:
                story.append(cal("No cost data available."))
                return
            story.append(Paragraph(
                f"<b>Estimated Monthly Cost:</b> {_s(costs.get('estimated_monthly_cost'))}", S_B))
            for key, lbl in [("cost_drivers", "Cost Drivers"), ("optimization_tips", "Optimization Tips")]:
                items = costs.get(key, [])
                if items:
                    story.append(Paragraph(lbl, S_H2))
                    for item in items:
                        story.append(bul(str(item)))
        sec(6, "Cost Considerations", s6)

        # 7. Risks & Mitigation
        def s7():
            risks = d["risks"]
            if not risks:
                story.append(cal("No risks identified.", ok=True))
                return
            rows = []
            for r in risks:
                if isinstance(r, dict):
                    imp = (r.get("impact") or "N/A").lower()
                    col = "#dc2626" if imp in ("high", "critical") else "#d97706" if imp == "medium" else "#059669"
                    rows.append([
                        Paragraph(_rl(r.get("risk")), S_SM),
                        Paragraph(f'<font color="{col}"><b>{_s(r.get("impact", "N/A")).upper()}</b></font>', S_SM),
                        _s(r.get("probability", "N/A")).title(),
                        Paragraph(_rl(r.get("mitigation")), S_SM),
                    ])
            if rows:
                story.append(mktbl(["Risk", "Impact", "Prob.", "Mitigation"], rows,
                    cw=[doc.width*0.22, doc.width*0.10, doc.width*0.10, doc.width*0.58]))
        sec(7, "Risks & Mitigation", s7)
        story.append(PageBreak())

        # 8. Timeline
        def s8():
            timeline = d["timeline"]
            if not isinstance(timeline, dict) or not timeline:
                story.append(cal("No timeline data available."))
                return
            total = timeline.get("total_duration")
            if total:
                story.append(Paragraph(f"<b>Total Duration:</b> {total}", S_B))
            phases = timeline.get("phases", [])
            if phases:
                story.append(Paragraph("Phases", S_H2))
                rows = []
                for p in phases:
                    if isinstance(p, dict):
                        rows.append([_s(p.get("name")), _s(p.get("duration")),
                                     Paragraph(_rl(p.get("description")), S_SM)])
                    elif isinstance(p, str):
                        rows.append([p, "—", "—"])
                if rows:
                    story.append(mktbl(["Phase", "Duration", "Description"], rows,
                        cw=[doc.width*0.25, doc.width*0.18, doc.width*0.57]))
        sec(8, "Timeline & Milestones", s8)

        # 9. Implementation Checklist
        def s9():
            checklist = [
                "Review and approve migration plan with stakeholders",
                "Set up target cloud environment and networking",
                "Configure CI/CD pipelines for the target platform",
                "Implement service mapping changes per Section 5",
                "Execute migration steps sequentially per Section 3",
                "Run integration and regression test suites",
                "Conduct performance and load testing",
                "Implement monitoring, alerting, and logging",
                "Execute cutover with rollback plan ready",
                "Decommission legacy infrastructure after stabilisation",
            ]
            for item in checklist:
                story.append(Paragraph(f"☐  {item}", S_B))
        sec(9, "Implementation Checklist", s9)

        # 10. Appendix
        def s10():
            story.append(Paragraph("Methodology", S_H2))
            story.append(Paragraph(
                "This modernization plan was generated using AI-powered analysis of the project's "
                "codebase, architecture, dependencies, and cloud readiness posture.", S_B))
            story.append(Paragraph("Disclaimer", S_H2))
            story.append(Paragraph(
                "This automated plan provides strategic guidance. Actual migration effort, cost, and "
                "timeline may vary based on infrastructure complexity and organisational factors.", S_B))
        sec(10, "Appendix", s10)

        try:
            doc.build(story, onFirstPage=on_cover, onLaterPages=on_page)
        except Exception as e:
            logger.error("Modernization PDF build failed", error=str(e))
            raise RuntimeError(f"Modernization PDF generation failed: {e}") from e

        return buf.getvalue()


# ── Singletons ────────────────────────────────────────────
docx_generator = DocxGenerator()
pdf_generator  = PdfGenerator()
mod_docx_generator = ModernizationDocxGenerator()
mod_pdf_generator  = ModernizationPdfGenerator()
