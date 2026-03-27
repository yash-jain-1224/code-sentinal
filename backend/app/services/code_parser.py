"""
Code parsing and analysis service.
Extracts metadata from uploaded ZIP files.
"""
import os
import zipfile
import tempfile
import json
from pathlib import Path
from typing import Optional
from collections import defaultdict
import chardet
import structlog

logger = structlog.get_logger()

# Directories and files to skip in all walking operations
SKIP_DIRS: set[str] = {
    "node_modules", ".git", "__pycache__", ".venv", "venv",
    ".idea", ".vscode", "dist", "build", ".next", "target",
    "bin", "obj", ".gradle", ".mvn", "__MACOSX",
}
SKIP_FILES: set[str] = {".DS_Store", "Thumbs.db", "desktop.ini"}

# File extensions to language mapping
LANGUAGE_MAP = {
    # Systems / compiled
    ".c": "C",
    ".h": "C",
    ".cpp": "C++",
    ".cxx": "C++",
    ".cc": "C++",
    ".hpp": "C++",
    ".hxx": "C++",
    ".cs": "C#",
    ".csx": "C#",
    ".java": "Java",
    ".go": "Go",
    ".rs": "Rust",
    ".swift": "Swift",
    ".m": "Objective-C",
    ".mm": "Objective-C++",
    ".kt": "Kotlin",
    ".kts": "Kotlin",
    ".scala": "Scala",
    ".dart": "Dart",
    ".zig": "Zig",
    ".nim": "Nim",
    ".v": "V",
    ".d": "D",
    # Scripting
    ".py": "Python",
    ".pyw": "Python",
    ".pyx": "Cython",
    ".js": "JavaScript",
    ".mjs": "JavaScript",
    ".cjs": "JavaScript",
    ".ts": "TypeScript",
    ".mts": "TypeScript",
    ".cts": "TypeScript",
    ".tsx": "TypeScript (React)",
    ".jsx": "JavaScript (React)",
    ".rb": "Ruby",
    ".php": "PHP",
    ".pl": "Perl",
    ".pm": "Perl",
    ".lua": "Lua",
    ".r": "R",
    ".R": "R",
    ".jl": "Julia",
    ".groovy": "Groovy",
    ".gvy": "Groovy",
    # Functional
    ".hs": "Haskell",
    ".lhs": "Haskell",
    ".ex": "Elixir",
    ".exs": "Elixir",
    ".erl": "Erlang",
    ".hrl": "Erlang",
    ".fs": "F#",
    ".fsx": "F#",
    ".fsi": "F#",
    ".ml": "OCaml",
    ".mli": "OCaml",
    ".clj": "Clojure",
    ".cljs": "ClojureScript",
    ".lisp": "Common Lisp",
    ".cl": "Common Lisp",
    ".rkt": "Racket",
    ".elm": "Elm",
    # Legacy / enterprise
    ".cob": "COBOL",
    ".cbl": "COBOL",
    ".cpy": "COBOL",
    ".f": "Fortran",
    ".f90": "Fortran",
    ".f95": "Fortran",
    ".for": "Fortran",
    ".pas": "Pascal",
    ".pp": "Pascal",
    ".ada": "Ada",
    ".adb": "Ada",
    ".ads": "Ada",
    ".abap": "ABAP",
    ".rpgle": "RPG",
    ".vb": "Visual Basic",
    ".vbs": "VBScript",
    ".bas": "BASIC",
    # Web / markup
    ".html": "HTML",
    ".htm": "HTML",
    ".css": "CSS",
    ".scss": "SCSS",
    ".sass": "SASS",
    ".less": "LESS",
    ".vue": "Vue",
    ".svelte": "Svelte",
    # Data / query
    ".sql": "SQL",
    ".plsql": "PL/SQL",
    ".graphql": "GraphQL",
    ".gql": "GraphQL",
    ".proto": "Protocol Buffers",
    # Shells / scripting
    ".sh": "Shell",
    ".bash": "Bash",
    ".zsh": "Zsh",
    ".fish": "Fish",
    ".ps1": "PowerShell",
    ".psm1": "PowerShell",
    ".bat": "Batch",
    ".cmd": "Batch",
    # Config / IaC
    ".yml": "YAML",
    ".yaml": "YAML",
    ".json": "JSON",
    ".jsonc": "JSON",
    ".xml": "XML",
    ".xsl": "XML",
    ".toml": "TOML",
    ".ini": "INI",
    ".cfg": "INI",
    ".tf": "Terraform",
    ".tfvars": "Terraform",
    ".bicep": "Bicep",
    ".dockerfile": "Docker",
    # Documentation
    ".md": "Markdown",
    ".rst": "reStructuredText",
    ".tex": "LaTeX",
    ".adoc": "AsciiDoc",
    # Mobile
    ".kt": "Kotlin",
    ".swift": "Swift",
    ".dart": "Dart",
    # Data science
    ".ipynb": "Jupyter Notebook",
    ".rmd": "R Markdown",
    # Assembly
    ".asm": "Assembly",
    ".s": "Assembly",
    # Misc
    ".sol": "Solidity",
    ".move": "Move",
    ".wasm": "WebAssembly",
    ".wat": "WebAssembly",
}

# Framework detection patterns
FRAMEWORK_PATTERNS = {
    "package.json": {
        "react": "React",
        "next": "Next.js",
        "vue": "Vue.js",
        "nuxt": "Nuxt.js",
        "angular": "Angular",
        "svelte": "Svelte",
        "express": "Express.js",
        "nestjs": "NestJS",
        "fastify": "Fastify",
        "electron": "Electron",
        "gatsby": "Gatsby",
        "remix": "Remix",
    },
    "requirements.txt": {
        "django": "Django",
        "flask": "Flask",
        "fastapi": "FastAPI",
        "tornado": "Tornado",
        "celery": "Celery",
        "pandas": "Pandas",
        "numpy": "NumPy",
        "tensorflow": "TensorFlow",
        "pytorch": "PyTorch",
        "scikit-learn": "scikit-learn",
    },
    "pom.xml": {
        "spring-boot": "Spring Boot",
        "spring-cloud": "Spring Cloud",
        "hibernate": "Hibernate",
        "quarkus": "Quarkus",
        "micronaut": "Micronaut",
    },
    "build.gradle": {
        "spring-boot": "Spring Boot",
        "android": "Android",
    },
    "Gemfile": {
        "rails": "Ruby on Rails",
        "sinatra": "Sinatra",
    },
    "go.mod": {
        "gin": "Gin",
        "echo": "Echo",
        "fiber": "Fiber",
        "chi": "Chi",
    },
    "Cargo.toml": {
        "actix": "Actix",
        "rocket": "Rocket",
        "tokio": "Tokio",
        "warp": "Warp",
        "axum": "Axum",
    },
    "mix.exs": {
        "phoenix": "Phoenix",
        "ecto": "Ecto",
        "absinthe": "Absinthe",
    },
    "build.sbt": {
        "akka": "Akka",
        "play": "Play Framework",
    },
    "pubspec.yaml": {
        "flutter": "Flutter",
    },
    "*.csproj": {
        "aspnet": "ASP.NET",
        "blazor": "Blazor",
        "maui": "MAUI",
        "entityframework": "Entity Framework",
    },
    "composer.json": {
        "laravel": "Laravel",
        "symfony": "Symfony",
        "wordpress": "WordPress",
    },
    "cabal.project": {
        "servant": "Servant",
        "yesod": "Yesod",
    },
}

# Files that indicate specific configurations
CONFIG_FILES = {
    "Dockerfile": "Docker",
    "docker-compose.yml": "Docker Compose",
    "docker-compose.yaml": "Docker Compose",
    ".github/workflows": "GitHub Actions",
    "azure-pipelines.yml": "Azure DevOps",
    "Jenkinsfile": "Jenkins",
    ".gitlab-ci.yml": "GitLab CI",
    "terraform": "Terraform",
    "kubernetes": "Kubernetes",
    "k8s": "Kubernetes",
    "helm": "Helm",
    ".env": "Environment Config",
    "nginx.conf": "Nginx",
    "webpack.config.js": "Webpack",
    "vite.config.ts": "Vite",
    "tsconfig.json": "TypeScript",
    "babel.config.js": "Babel",
    ".eslintrc": "ESLint",
    "prettier.config": "Prettier",
    "jest.config": "Jest",
    "pytest.ini": "Pytest",
    "setup.py": "Python Setuptools",
    "pyproject.toml": "Python Project",
}

# Secret patterns for detection
SECRET_PATTERNS = [
    "password",
    "passwd",
    "secret",
    "api_key",
    "apikey",
    "access_key",
    "auth_token",
    "credentials",
    "private_key",
    "token",
    "connection_string",
    "database_url",
    "db_password",
]


class CodeParserService:
    """Parses and analyzes source code from ZIP files."""

    def extract_and_analyze_sync(self, zip_data: bytes) -> dict:
        """
        Synchronous version — meant to be called via run_in_executor
        so heavy I/O (os.walk, file reads, chardet) runs in a thread pool
        instead of blocking the async event loop.
        """
        return self._do_extract_and_analyze(zip_data)

    async def extract_and_analyze(self, zip_data: bytes) -> dict:
        """
        Extract ZIP file and perform structural analysis.
        Returns a structured analysis result.
        """
        return self._do_extract_and_analyze(zip_data)

    def _do_extract_and_analyze(self, zip_data: bytes) -> dict:
        """Core implementation shared by sync and async entry points."""
        with tempfile.TemporaryDirectory() as temp_dir:
            zip_path = os.path.join(temp_dir, "code.zip")
            with open(zip_path, "wb") as f:
                f.write(zip_data)

            # Extract ZIP
            extract_dir = os.path.join(temp_dir, "extracted")
            os.makedirs(extract_dir, exist_ok=True)

            try:
                with zipfile.ZipFile(zip_path, "r") as zf:
                    zf.extractall(extract_dir)
            except zipfile.BadZipFile:
                return {"error": "Invalid ZIP file"}

            # Analyze
            result = {
                "folder_structure": self._get_folder_structure(extract_dir),
                "languages": self._detect_languages(extract_dir),
                "frameworks": self._detect_frameworks(extract_dir),
                "dependencies": self._extract_dependencies(extract_dir),
                "config_files": self._detect_config_files(extract_dir),
                "file_stats": self._get_file_stats(extract_dir),
                "secret_findings": self._scan_for_secrets(extract_dir),
                "code_samples": self._extract_code_samples(extract_dir),
                "architecture_hints": self._detect_architecture(extract_dir),
            }

            return result

    def _get_folder_structure(self, root_dir: str, max_depth: int = 5) -> dict:
        """Get folder structure as a tree."""
        def build_tree(path: str, depth: int = 0) -> dict:
            if depth >= max_depth:
                return {"name": os.path.basename(path), "type": "directory", "children": ["..."]}

            result = {
                "name": os.path.basename(path) or "root",
                "type": "directory",
                "children": [],
            }

            try:
                entries = sorted(os.listdir(path))
                for entry in entries:
                    if entry in SKIP_DIRS or entry in SKIP_FILES:
                        continue
                    full_path = os.path.join(path, entry)
                    if os.path.isdir(full_path):
                        result["children"].append(build_tree(full_path, depth + 1))
                    else:
                        file_node = {
                            "name": entry,
                            "type": "file",
                            "size": os.path.getsize(full_path),
                        }
                        # Embed text content for viewable file types (max 256 KB)
                        text_exts = {
                            ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
                            ".py", ".java", ".kt", ".scala", ".go", ".rs",
                            ".c", ".cpp", ".h", ".cs", ".rb", ".php",
                            ".swift", ".dart", ".r",
                            ".html", ".htm", ".css", ".scss", ".less",
                            ".json", ".yaml", ".yml", ".toml", ".xml",
                            ".env", ".ini", ".cfg", ".conf",
                            ".md", ".mdx", ".txt", ".rst",
                            ".sh", ".bash", ".zsh", ".fish",
                            ".sql", ".graphql", ".gql",
                            ".vue", ".svelte",
                            ".dockerfile", "", # Dockerfile / Makefile (no ext)
                        }
                        _, ext = os.path.splitext(entry)
                        if ext.lower() in text_exts or entry.lower() in {
                            "dockerfile", "makefile", "jenkinsfile", "procfile",
                            ".gitignore", ".gitattributes", ".editorconfig",
                            "requirements.txt", "pipfile", "gemfile",
                        }:
                            try:
                                fsize = os.path.getsize(full_path)
                                if fsize <= 256 * 1024:  # 256 KB limit
                                    with open(full_path, "r", encoding="utf-8", errors="replace") as fh:
                                        file_node["content"] = fh.read()
                            except Exception:
                                pass
                        result["children"].append(file_node)
            except PermissionError:
                pass

            return result

        return build_tree(root_dir)

    def _detect_languages(self, root_dir: str) -> dict:
        """Detect programming languages and their usage percentages."""
        lang_counts = defaultdict(int)
        lang_lines = defaultdict(int)
        total_files = 0

        for dirpath, dirnames, filenames in os.walk(root_dir):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]

            for filename in filenames:
                if filename in SKIP_FILES:
                    continue
                ext = os.path.splitext(filename)[1].lower()
                if ext in LANGUAGE_MAP:
                    lang = LANGUAGE_MAP[ext]
                    lang_counts[lang] += 1
                    total_files += 1

                    # Count lines — use errors="replace" instead of chardet
                    # to avoid the expensive double-read per file
                    filepath = os.path.join(dirpath, filename)
                    try:
                        with open(filepath, "r", encoding="utf-8", errors="replace") as f:
                            lines = sum(1 for _ in f)
                            lang_lines[lang] += lines
                    except Exception:
                        pass

        # Calculate percentages
        result = {}
        for lang in lang_counts:
            result[lang] = {
                "file_count": lang_counts[lang],
                "line_count": lang_lines.get(lang, 0),
                "percentage": round((lang_counts[lang] / total_files * 100) if total_files > 0 else 0, 1),
            }

        return dict(sorted(result.items(), key=lambda x: x[1]["file_count"], reverse=True))

    def _detect_frameworks(self, root_dir: str) -> list[str]:
        """Detect frameworks from dependency files."""
        frameworks = set()

        for dirpath, dirnames, filenames in os.walk(root_dir):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
            for filename in filenames:
                if filename in SKIP_FILES:
                    continue
                if filename in FRAMEWORK_PATTERNS:
                    filepath = os.path.join(dirpath, filename)
                    try:
                        with open(filepath, "r", errors="ignore") as f:
                            content = f.read().lower()
                        for pattern, framework in FRAMEWORK_PATTERNS[filename].items():
                            if pattern.lower() in content:
                                frameworks.add(framework)
                    except Exception:
                        pass

        return sorted(list(frameworks))

    def _extract_dependencies(self, root_dir: str) -> dict:
        """Extract dependency information from various package files."""
        dependencies = {}

        for dirpath, dirnames, filenames in os.walk(root_dir):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
            for filename in filenames:
                if filename in SKIP_FILES:
                    continue
                filepath = os.path.join(dirpath, filename)
                rel_path = os.path.relpath(filepath, root_dir)

                if filename == "package.json":
                    try:
                        with open(filepath, "r") as f:
                            pkg = json.load(f)
                        dependencies[rel_path] = {
                            "type": "npm",
                            "dependencies": pkg.get("dependencies", {}),
                            "devDependencies": pkg.get("devDependencies", {}),
                        }
                    except Exception:
                        pass

                elif filename == "requirements.txt":
                    try:
                        with open(filepath, "r") as f:
                            deps = [
                                line.strip() for line in f
                                if line.strip() and not line.startswith("#")
                            ]
                        dependencies[rel_path] = {
                            "type": "pip",
                            "dependencies": deps,
                        }
                    except Exception:
                        pass

                elif filename == "pom.xml":
                    try:
                        with open(filepath, "r") as f:
                            content = f.read()
                        dependencies[rel_path] = {
                            "type": "maven",
                            "raw_content": content[:5000],
                        }
                    except Exception:
                        pass

                elif filename == "go.mod":
                    try:
                        with open(filepath, "r") as f:
                            content = f.read()
                        dependencies[rel_path] = {
                            "type": "go",
                            "raw_content": content[:5000],
                        }
                    except Exception:
                        pass

                elif filename == "Cargo.toml":
                    try:
                        with open(filepath, "r") as f:
                            content = f.read()
                        dependencies[rel_path] = {
                            "type": "cargo",
                            "raw_content": content[:5000],
                        }
                    except Exception:
                        pass

                elif filename == "Gemfile":
                    try:
                        with open(filepath, "r") as f:
                            content = f.read()
                        dependencies[rel_path] = {
                            "type": "bundler",
                            "raw_content": content[:5000],
                        }
                    except Exception:
                        pass

        return dependencies

    def _detect_config_files(self, root_dir: str) -> list[str]:
        """Detect configuration and infrastructure files."""
        found_configs = set()

        for dirpath, dirnames, filenames in os.walk(root_dir):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
            for filename in filenames:
                if filename in SKIP_FILES:
                    continue
                for config_name, config_type in CONFIG_FILES.items():
                    if filename.lower().startswith(config_name.lower()):
                        found_configs.add(config_type)

            for dirname in dirnames:
                for config_name, config_type in CONFIG_FILES.items():
                    if dirname.lower() == config_name.lower():
                        found_configs.add(config_type)

        return sorted(list(found_configs))

    def _get_file_stats(self, root_dir: str) -> dict:
        """Get file statistics."""
        total_files = 0
        total_size = 0
        total_lines = 0
        file_types = defaultdict(int)

        for dirpath, dirnames, filenames in os.walk(root_dir):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]

            for filename in filenames:
                if filename in SKIP_FILES:
                    continue
                filepath = os.path.join(dirpath, filename)
                total_files += 1
                try:
                    size = os.path.getsize(filepath)
                    total_size += size
                except Exception:
                    pass

                ext = os.path.splitext(filename)[1].lower() or "(no extension)"
                file_types[ext] += 1

                # Count lines for text files
                if ext in LANGUAGE_MAP:
                    try:
                        with open(filepath, "r", errors="ignore") as f:
                            total_lines += sum(1 for _ in f)
                    except Exception:
                        pass

        return {
            "total_files": total_files,
            "total_size_bytes": total_size,
            "total_size_mb": round(total_size / (1024 * 1024), 2),
            "total_lines": total_lines,
            "file_types": dict(sorted(file_types.items(), key=lambda x: x[1], reverse=True)[:20]),
        }

    def _scan_for_secrets(self, root_dir: str) -> list[dict]:
        """Scan for potential hardcoded secrets."""
        findings = []
        # Only scan code files
        code_extensions = set(LANGUAGE_MAP.keys()) | {".env", ".cfg", ".ini", ".conf", ".config"}

        for dirpath, dirnames, filenames in os.walk(root_dir):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]

            for filename in filenames:
                if filename in SKIP_FILES:
                    continue
                ext = os.path.splitext(filename)[1].lower()
                if ext not in code_extensions and filename not in {".env", ".env.local", ".env.production"}:
                    continue

                filepath = os.path.join(dirpath, filename)
                rel_path = os.path.relpath(filepath, root_dir)

                try:
                    with open(filepath, "r", errors="ignore") as f:
                        for line_num, line in enumerate(f, 1):
                            line_lower = line.lower().strip()
                            for pattern in SECRET_PATTERNS:
                                if pattern in line_lower and "=" in line:
                                    # Check if it's likely a real value (not a comment or empty)
                                    value_part = line.split("=", 1)
                                    if len(value_part) > 1:
                                        value = value_part[1].strip().strip("\"'")
                                        if value and len(value) > 3 and not value.startswith("${") and not value.startswith("your-"):
                                            findings.append({
                                                "file": rel_path,
                                                "line": line_num,
                                                "pattern": pattern,
                                                "severity": "HIGH",
                                                "description": f"Potential hardcoded {pattern} detected",
                                            })
                                    break  # One finding per line
                            if len(findings) >= 100:
                                break
                except Exception:
                    pass

        return findings[:100]  # Limit to 100 findings

    def _extract_code_samples(self, root_dir: str, max_samples: int = 20) -> list[dict]:
        """Extract representative code samples for LLM analysis."""
        samples = []
        # Priority files to sample
        priority_patterns = [
            "main", "app", "index", "server", "config", "routes",
            "controller", "service", "model", "repository", "handler",
        ]

        all_code_files = []
        for dirpath, dirnames, filenames in os.walk(root_dir):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]

            for filename in filenames:
                if filename in SKIP_FILES:
                    continue
                ext = os.path.splitext(filename)[1].lower()
                if ext in LANGUAGE_MAP:
                    filepath = os.path.join(dirpath, filename)
                    rel_path = os.path.relpath(filepath, root_dir)
                    name_lower = filename.lower()

                    # Calculate priority score
                    priority = 0
                    for pattern in priority_patterns:
                        if pattern in name_lower:
                            priority += 1

                    all_code_files.append((filepath, rel_path, priority))

        # Sort by priority (higher first), then take top samples
        all_code_files.sort(key=lambda x: x[2], reverse=True)

        for filepath, rel_path, _ in all_code_files[:max_samples]:
            try:
                with open(filepath, "r", encoding="utf-8", errors="replace") as f:
                    content = f.read(10000)  # Max 10KB per sample

                samples.append({
                    "path": rel_path,
                    "language": LANGUAGE_MAP.get(os.path.splitext(filepath)[1].lower(), "Unknown"),
                    "content": content,
                    "size": os.path.getsize(filepath),
                })
            except Exception:
                pass

        return samples

    def _detect_architecture(self, root_dir: str) -> dict:
        """Detect architecture patterns from folder structure."""
        hints = {
            "patterns": [],
            "layers": [],
            "modules": [],
        }

        # Common architecture patterns
        top_level_dirs = set()
        try:
            entries = os.listdir(root_dir)
            # Handle single directory wrapping
            if len(entries) == 1 and os.path.isdir(os.path.join(root_dir, entries[0])):
                root_dir = os.path.join(root_dir, entries[0])
                entries = os.listdir(root_dir)

            top_level_dirs = {e.lower() for e in entries if os.path.isdir(os.path.join(root_dir, e))}
        except Exception:
            pass

        # Detect patterns
        if {"src", "test"} & top_level_dirs or {"src", "tests"} & top_level_dirs:
            hints["patterns"].append("Standard project layout")

        if {"controllers", "models", "views"} & top_level_dirs or {"controller", "model", "view"} & top_level_dirs:
            hints["patterns"].append("MVC (Model-View-Controller)")

        if {"api", "services", "repositories"} & top_level_dirs or {"api", "service", "repository"} & top_level_dirs:
            hints["patterns"].append("Layered Architecture")

        if {"domain", "application", "infrastructure"} & top_level_dirs:
            hints["patterns"].append("Clean Architecture / DDD")

        if {"cmd", "internal", "pkg"} & top_level_dirs:
            hints["patterns"].append("Go Standard Layout")

        # Detect microservice indicators
        docker_compose_exists = False
        for dirpath, _, filenames in os.walk(root_dir):
            if "docker-compose.yml" in filenames or "docker-compose.yaml" in filenames:
                docker_compose_exists = True
                break

        if docker_compose_exists:
            hints["patterns"].append("Docker Compose (possible microservices)")

        # Detect layers
        layer_dirs = {
            "api": "API Layer",
            "controllers": "Controller Layer",
            "services": "Service Layer",
            "repositories": "Repository Layer",
            "models": "Model Layer",
            "middleware": "Middleware Layer",
            "utils": "Utility Layer",
            "config": "Configuration Layer",
            "tests": "Test Layer",
        }

        for dir_name, layer_name in layer_dirs.items():
            if dir_name in top_level_dirs:
                hints["layers"].append(layer_name)

        # Detect modules
        src_dir = os.path.join(root_dir, "src")
        if os.path.isdir(src_dir):
            try:
                modules = [
                    d for d in os.listdir(src_dir)
                    if os.path.isdir(os.path.join(src_dir, d))
                    and not d.startswith(".")
                ]
                hints["modules"] = modules[:20]
            except Exception:
                pass

        return hints


# Singleton
code_parser_service = CodeParserService()
