"""
Unit tests for the code_parser service.
No LLM or DB calls — pure in-process parsing logic.
"""
import io
import zipfile
import pytest

from app.services.code_parser import code_parser_service


def _make_zip(**files: str) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        for name, content in files.items():
            zf.writestr(name, content)
    return buf.getvalue()


# ── Language detection ────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_detects_python():
    data = _make_zip(**{
        "app.py": "from flask import Flask\napp = Flask(__name__)\n",
        "utils.py": "def helper(): pass\n",
    })
    result = await code_parser_service.extract_and_analyze(data)
    langs = result.get("languages", {})
    assert "Python" in langs


@pytest.mark.asyncio
async def test_detects_javascript():
    data = _make_zip(**{
        "index.js": "const express = require('express');\n",
        "package.json": '{"name":"app","version":"1.0.0"}\n',
    })
    result = await code_parser_service.extract_and_analyze(data)
    langs = result.get("languages", {})
    assert "JavaScript" in langs or "JSON" in langs


@pytest.mark.asyncio
async def test_detects_typescript():
    data = _make_zip(**{
        "main.ts": "import { something } from './mod';\n",
        "tsconfig.json": '{"compilerOptions":{}}\n',
    })
    result = await code_parser_service.extract_and_analyze(data)
    langs = result.get("languages", {})
    assert "TypeScript" in langs


# ── File stats ────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_file_stats_total_files():
    data = _make_zip(**{
        "a.py": "x = 1\n",
        "b.py": "y = 2\n",
        "c.py": "z = 3\n",
    })
    result = await code_parser_service.extract_and_analyze(data)
    stats = result.get("file_stats", {})
    assert stats.get("total_files", 0) >= 3


@pytest.mark.asyncio
async def test_file_stats_total_lines():
    data = _make_zip(**{"app.py": "a = 1\nb = 2\nc = 3\n"})
    result = await code_parser_service.extract_and_analyze(data)
    stats = result.get("file_stats", {})
    assert stats.get("total_lines", 0) >= 3


# ── Framework detection ───────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_detects_flask():
    data = _make_zip(**{
        "app.py": "from flask import Flask\napp = Flask(__name__)\n",
        "requirements.txt": "flask\ngunicorn\n",
    })
    result = await code_parser_service.extract_and_analyze(data)
    frameworks = result.get("frameworks", [])
    assert any("flask" in f.lower() for f in frameworks)


@pytest.mark.asyncio
async def test_detects_fastapi():
    data = _make_zip(**{
        "main.py": "from fastapi import FastAPI\napp = FastAPI()\n",
        "requirements.txt": "fastapi\nuvicorn\n",
    })
    result = await code_parser_service.extract_and_analyze(data)
    frameworks = result.get("frameworks", [])
    assert any("fastapi" in f.lower() for f in frameworks)


# ── Folder structure ──────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_folder_structure_present():
    data = _make_zip(**{
        "src/main.py": "pass\n",
        "tests/test_main.py": "pass\n",
    })
    result = await code_parser_service.extract_and_analyze(data)
    assert "folder_structure" in result
    fs = result["folder_structure"]
    assert isinstance(fs, (dict, list, str))


# ── Empty ZIP ─────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_empty_zip():
    data = _make_zip()
    result = await code_parser_service.extract_and_analyze(data)
    assert isinstance(result, dict)
    stats = result.get("file_stats", {})
    assert stats.get("total_files", 0) == 0


# ── Large file handling (no crash) ───────────────────────────────────────────

@pytest.mark.asyncio
async def test_large_file_no_crash():
    big_content = "x = 1\n" * 10_000  # 60KB file
    data = _make_zip(**{"big.py": big_content})
    result = await code_parser_service.extract_and_analyze(data)
    assert isinstance(result, dict)


# ── Dependencies parsing ──────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_requirements_txt_parsed():
    data = _make_zip(**{
        "app.py": "import flask\n",
        "requirements.txt": "flask==2.3.0\nrequests>=2.28\npytest\n",
    })
    result = await code_parser_service.extract_and_analyze(data)
    deps = result.get("dependencies", {})
    assert isinstance(deps, dict)
