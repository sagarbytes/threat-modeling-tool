#!/usr/bin/env python3
"""Tachi Automated Architecture Discovery Pipeline

Performs Repository Ingestion -> Language/Framework Detection -> AST & Heuristic Extraction ->
IR Graph Compilation -> Markdown ARD Generation.
Uses only Python standard libraries to maintain zero-dependency portability.
"""

from __future__ import annotations

import argparse
import ast
import json
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path


# =============================================================================
# 1. Constants & Ingestion Policies
# =============================================================================

# Folders to completely ignore during ingestion
EXCLUDED_DIRS = {
    "node_modules", "venv", ".venv", ".git", ".github", "build", "dist",
    "target", "vendor", "__pycache__", ".idea", ".vscode", "bin", "obj",
    "out", "coverage", "tests", "test", "mocks", ".cursor", ".junie",
    ".codeium", ".continue", ".claude", ".ai", ".windsurf", ".aider",
    ".copilot", ".gitlab", ".dependabot", ".zap", "vagrant", ".well-known",
    ".ssh", ".gnupg", ".docker", ".npm", ".cache", ".local", ".config",
    "codefixes", "fixtures",
}


# Extensions to ignore during file ingestion
EXCLUDED_EXTS = {
    ".bin", ".exe", ".pyc", ".png", ".jpg", ".jpeg", ".gif", ".svg", ".ico",
    ".pdf", ".zip", ".tar.gz", ".mp4", ".wav", ".mp3", ".woff", ".woff2",
    ".ttf", ".eot", ".map", ".min.js", ".min.css", ".class", ".o"
}

# Regex patterns for the Combined Promotion Heuristic (GAP 1: SQLi / Command injection check)
UNSAFE_SQL_PATTERNS = [
    # python / js string interpolations inside query statements
    re.compile(r"(select|insert|update|delete)\s+.*?\s+(from|into|set)\s+.*?=\s*['\"]?\s*[\+\{]"),
    # Go fmt.Sprintf or string additions in queries
    re.compile(r"(\".*?(select|insert|update|delete).*?%s.*?\")", re.IGNORECASE),
    re.compile(r"(\".*?(select|insert|update|delete).*?\"\s*\+\s*\w+)", re.IGNORECASE),
    # f-string SQL queries
    re.compile(r"f['\"].*?(select|insert|update|delete).*?\{.*?\}", re.IGNORECASE),
    # JS template string queries
    re.compile(r"`.*?(select|insert|update|delete).*?\$\{.*?\}`", re.IGNORECASE),
    # .format() inside query/execute calls
    re.compile(r"\.(execute|query|raw)\b.*?\.format\(", re.IGNORECASE),
    # Broad SQL concatenation (any SQL string literal concatenated with +)
    re.compile(r"(['\"].*?(select|insert|update|delete).*?['\"]\s*\+\s*|\+\s*['\"].*?(select|insert|update|delete).*?['\"])", re.IGNORECASE),
]

UNSAFE_EXEC_PATTERNS = [
    # python subprocess.Popen/call with shell=True and formatting
    re.compile(r"(subprocess\.(Popen|call|run|check_output)\(.*shell\s*=\s*True)"),
    # JS/TS child_process exec with template strings
    re.compile(r"(exec\(.*?\$\{.*?\}\s*\))"),
    # Go exec.Command / exec.CommandContext with string formatting
    re.compile(r"(exec\.Command\(.*?Sprintf|exec\.Command\(.*?\s*\+\s*)"),
]


# =============================================================================
# 2. Schema / IR Classes
# =============================================================================

class TachiArchitectureIR:
    """Canonical Architecture Graph IR Representation."""

    def __init__(self, project_name: str, has_iac: bool = True):
        self.schema_version = "1.0"
        self.metadata = {
            "project_name": project_name,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "detected_languages": [],
            "detected_frameworks": [],
            "has_iac": has_iac
        }
        self.components = []
        self.trust_boundaries = []
        self.data_flows = []
        self.infrastructure = {
            "containers": [],
            "networks": []
        }

    def add_component(self, component: dict) -> None:
        # Standardize structure
        component.setdefault("id", f"node-{len(self.components)}")
        component.setdefault("technologyStack", [])
        component.setdefault("source_files", [])
        component.setdefault("endpoints", [])
        component.setdefault("client_calls", [])
        component.setdefault("database_queries", [])
        component.setdefault("promoted_code", [])
        self.components.append(component)

    def add_trust_boundary(self, boundary: dict) -> None:
        boundary.setdefault("id", f"boundary-{len(self.trust_boundaries)}")
        boundary.setdefault("containedNodeIds", [])
        boundary.setdefault("defaultToWorstCaseStance", False)
        boundary.setdefault("ambiguitySource", "none")
        self.trust_boundaries.append(boundary)

    def to_dict(self) -> dict:
        return {
            "schema_version": self.schema_version,
            "metadata": self.metadata,
            "components": self.components,
            "trust_boundaries": self.trust_boundaries,
            "data_flows": self.data_flows,
            "infrastructure": self.infrastructure
        }


# =============================================================================
# 3. Parser Engines
# =============================================================================

class CodeScanner:
    """Core code scanning and AST parser module."""

    def __init__(self, target_dir: Path):
        self.target_dir = target_dir
        self.file_index: list[Path] = []
        self.detected_languages: set[str] = set()
        self.detected_frameworks: set[str] = set()
        self.has_iac = False

    def is_dir_excluded(self, dir_name: str) -> bool:
        """Determines if a directory should be excluded from scanning and component discovery."""
        name_lower = dir_name.lower()
        if dir_name in EXCLUDED_DIRS or name_lower in EXCLUDED_DIRS:
            return True
        if name_lower.startswith("."):
            return True
        return False

    def detect_secondary_datastores(self, content: str, file_suffix: str) -> list[str]:
        """Detect imports of embedded or secondary datastores in code files."""
        detected = []
        content_lower = content.lower()
        
        # Mapping from package/import name to component DB name
        embedded_db_libs = {
            "marsdb": "MarsDB NoSQL Database",
            "nedb": "NeDB Embedded Database",
            "sqlite3": "SQLite Database",
            "leveldown": "LevelDown Database",
            "pouchdb": "PouchDB Database",
            "lowdb": "LowDB Database",
            "lokijs": "LokiJS Database",
            "tingodb": "TingoDB Database",
            "rxdb": "RxDB Database",
            "redis": "Redis Store",
            "memcached": "Memcached Store"
        }
        
        for lib, db_name in embedded_db_libs.items():
            if file_suffix in (".js", ".ts", ".jsx", ".tsx"):
                pattern1 = rf"\bimport\s+.*?\s+from\s*['\"]{lib}['\"]"
                pattern2 = rf"\brequire\s*\(\s*['\"]{lib}['\"]\s*\)"
                if re.search(pattern1, content, re.IGNORECASE) or re.search(pattern2, content, re.IGNORECASE):
                    detected.append(db_name)
            elif file_suffix == ".py":
                pattern1 = rf"\bimport\s+{lib}\b"
                pattern2 = rf"\bfrom\s+{lib}\s+import\b"
                if re.search(pattern1, content, re.IGNORECASE) or re.search(pattern2, content, re.IGNORECASE):
                    detected.append(db_name)
            elif file_suffix == ".go":
                pattern = rf"['\"].*?/{lib}['\"]"
                if re.search(pattern, content, re.IGNORECASE) or rf'"{lib}"' in content_lower:
                    detected.append(db_name)
        return detected

    def ingest_repository(self) -> None:
        """Crawl workspace matching ingestion and exclusion parameters."""
        for root, dirs, files in os.walk(self.target_dir):
            # Apply directory exclusions using custom check
            dirs[:] = [d for d in dirs if not self.is_dir_excluded(d)]
            
            for file in files:
                filepath = Path(root) / file
                if filepath.suffix.lower() in EXCLUDED_EXTS:
                    continue
                self.file_index.append(filepath)

    def detect_languages_and_frameworks(self) -> None:
        """Identify target languages and key architecture paradigms."""
        for filepath in self.file_index:
            suffix = filepath.suffix.lower()
            if suffix == ".py":
                self.detected_languages.add("Python")
            elif suffix in (".js", ".jsx"):
                self.detected_languages.add("JavaScript")
            elif suffix in (".ts", ".tsx"):
                self.detected_languages.add("TypeScript")
            elif suffix == ".go":
                self.detected_languages.add("Go")
            elif suffix == ".java":
                self.detected_languages.add("Java")
            elif suffix == ".rs":
                self.detected_languages.add("Rust")
            
            # Framework manifest checks
            if filepath.name == "package.json":
                self.detected_frameworks.add("npm/Node.js")
                content = self.safe_read_file(filepath)
                if "react" in content.lower():
                    self.detected_frameworks.add("React")
                if "express" in content.lower():
                    self.detected_frameworks.add("Express")
                if "next" in content.lower():
                    self.detected_frameworks.add("Next.js")
            elif filepath.name == "requirements.txt" or filepath.name == "pyproject.toml":
                content = self.safe_read_file(filepath)
                if "fastapi" in content.lower():
                    self.detected_frameworks.add("FastAPI")
                if "flask" in content.lower():
                    self.detected_frameworks.add("Flask")
                if "django" in content.lower():
                    self.detected_frameworks.add("Django")
            elif filepath.name == "go.mod":
                self.detected_frameworks.add("Go Module")
                content = self.safe_read_file(filepath)
                if "gin-gonic" in content.lower():
                    self.detected_frameworks.add("Gin")

            # Infrastructure check
            if filepath.name in ("docker-compose.yml", "docker-compose.yaml", "Dockerfile") or suffix == ".tf":
                self.has_iac = True

    def safe_read_file(self, filepath: Path) -> str:
        try:
            return filepath.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            return ""

    def run_ast_extraction(self) -> list[dict]:
        """Exhaustive pass executing language-specific AST and pattern parsers."""
        components = []
        
        # Partition repo by directories to discover discrete components (e.g. frontend/ backend/)
        # Default fallback: single component
        subdirs = [d for d in self.target_dir.iterdir() if d.is_dir() and not self.is_dir_excluded(d.name)]
        
        # Expand container subdirectories (e.g. services/, packages/, apps/, modules/) to their children
        expanded_subdirs = []
        container_names = {"services", "packages", "apps", "modules"}
        for d in subdirs:
            if d.name.lower() in container_names:
                try:
                    for child in d.iterdir():
                        if child.is_dir() and not self.is_dir_excluded(child.name):
                            expanded_subdirs.append(child)
                except Exception:
                    expanded_subdirs.append(d)
            else:
                expanded_subdirs.append(d)
        subdirs = expanded_subdirs

        # Helper check to see if a directory contains a manifest file
        def has_manifest(d: Path) -> bool:
            manifest_names = {"package.json", "go.mod", "requirements.txt", "pyproject.toml", "setup.py", "Cargo.toml"}
            try:
                for item in d.iterdir():
                    if item.is_file() and item.name in manifest_names:
                        return True
            except Exception:
                pass
            return False

        # Check if we should partition by subdirectory
        should_partition = False
        if subdirs:
            recognized_names = {
                "frontend", "backend", "src", "api", "app", "services", "web",
                "client", "server", "packages", "apps", "gateway", "modules"
            }
            # Check 1: Do any subdirs have names in the expanded recognized list?
            if any(d.name.lower() in recognized_names for d in subdirs):
                should_partition = True
            # Check 2: Do any subdirs contain a manifest file?
            elif any(has_manifest(d) for d in subdirs):
                should_partition = True

        if should_partition:
            for subdir in subdirs:
                if subdir.name.startswith("."): continue
                comps = self.parse_component_directory(subdir)
                if comps:
                    components.extend(comps)
            
            # Handle orphan root files (files directly in target_dir)
            root_files = [f for f in self.file_index if f.parent == self.target_dir]
            if root_files:
                root_comps = self.parse_component_directory(self.target_dir, custom_files=root_files, custom_name=self.target_dir.resolve().name)
                if root_comps:
                    components.extend(root_comps)
        else:
            comps = self.parse_component_directory(self.target_dir)
            if comps:
                components.extend(comps)

        return components

    def parse_component_directory(self, comp_dir: Path, custom_files: list[Path] | None = None, custom_name: str | None = None) -> list[dict] | None:
        """Parse files within a specific sub-hierarchy representing a single component."""
        if custom_files is not None:
            comp_files = custom_files
        else:
            comp_files = [f for f in self.file_index if comp_dir in f.parents or f == comp_dir]
            
        if not comp_files:
            return None

        comp_name = custom_name if custom_name is not None else (comp_dir.name if comp_dir != self.target_dir else self.target_dir.resolve().name)
        # Determine component type from manifest and file heuristic
        comp_type = "backend_service"
        tech_stack = []

        is_frontend = any(f.name in ("package.json", "index.html") and ("react" in self.safe_read_file(f).lower() or "next" in self.safe_read_file(f).lower()) for f in comp_files)
        if is_frontend or comp_name.lower() in ("frontend", "fe", "ui", "client"):
            comp_type = "frontend"
            tech_stack.append("Frontend")
        
        # Build endpoints, clients and checks
        endpoints = []
        client_calls = []
        database_queries = []
        promoted_code = []
        promoted_code_omitted = []
        secondary_dbs: dict[str, list[str]] = {}  # db_name -> list of source files that triggered detection

        for f in comp_files:
            content = self.safe_read_file(f)
            rel_path = str(f.relative_to(self.target_dir))
            
            # Detect secondary datastores
            dbs = self.detect_secondary_datastores(content, f.suffix)
            for db in dbs:
                secondary_dbs.setdefault(db, []).append(rel_path)
            
            # Check for unsafe patterns (Combined Promotion Heuristic - GAP 1)
            omitted = self.check_unsafe_patterns(f, content, rel_path, promoted_code)
            if omitted > 0:
                promoted_code_omitted.append(
                    f"{omitted} additional unsafe patterns in file {rel_path} were detected but not included in full."
                )

            if f.suffix == ".py":
                self.parse_python_file(f, content, rel_path, endpoints, client_calls, database_queries)
            elif f.suffix in (".js", ".ts", ".jsx", ".tsx"):
                self.parse_js_ts_file(f, content, rel_path, endpoints, client_calls, database_queries)
            elif f.suffix == ".go":
                self.parse_go_file(f, content, rel_path, endpoints, client_calls, database_queries)

        if not tech_stack:
            if any(f.suffix == ".py" for f in comp_files):
                tech_stack.append("Python")
            if any(f.suffix == ".go" for f in comp_files):
                tech_stack.append("Go")
            if any(f.suffix in (".js", ".ts") for f in comp_files):
                tech_stack.append("Node.js")

        # Check rate-limiting details
        has_rate_limit_import = False
        is_global = False
        notes = []

        for f in comp_files:
            file_content = self.safe_read_file(f)
            # General patterns for rate limiting imports
            if re.search(r"\b(express-rate-limit|slowapi|gin-limit|ratelimit|limiter|slowdown)\b", file_content, re.IGNORECASE):
                has_rate_limit_import = True
            # Global application detection
            if re.search(r"(app|router|engine)\.(use|middleware)\s*\(\s*(rateLimit|limiter|rate_limit|SlowDown)", file_content, re.IGNORECASE):
                is_global = True

        total_endpoints = len(endpoints)
        protected_endpoints = sum(1 for ep in endpoints if ep.get("rate_limited"))

        if has_rate_limit_import and not is_global and total_endpoints > 0:
            notes.append(
                f"Rate limiting detected but not applied globally — {protected_endpoints} route(s) protected out of {total_endpoints} total endpoints discovered"
            )

        # Check if the folder itself contains any manifest files (Issue 1 Safeguard 3)
        contains_manifest = False
        manifest_names = {"package.json", "go.mod", "requirements.txt", "pyproject.toml", "setup.py", "Cargo.toml"}
        try:
            for item in comp_dir.iterdir():
                if item.is_file() and item.name in manifest_names:
                    contains_manifest = True
                    break
        except Exception:
            pass

        # Check if parent is a deployable container directory (Issue 1 Safeguard 3)
        is_deployable_container = False
        if comp_dir != self.target_dir:
            parent_name = comp_dir.parent.name.lower()
            if parent_name in ("services", "packages", "apps", "gateways", "workers"):
                is_deployable_container = True

        primary_comp = {
            "name": comp_name,
            "type": comp_type,
            "technologyStack": tech_stack,
            "source_files": [str(f.relative_to(self.target_dir)) for f in comp_files[:50]], # Cap list size
            "endpoints": endpoints,
            "client_calls": client_calls,
            "database_queries": database_queries,
            "promoted_code": promoted_code,
            "promoted_code_omitted": promoted_code_omitted,
            "notes": notes,
            "has_manifest": contains_manifest,
            "is_deployable_container": is_deployable_container
        }

        comps_to_return = [primary_comp]

        # Spawn a database component node for each secondary datastore detected via import scanning.
        # This is the only consumer of secondary_dbs; no ORM-to-DB edge linking is performed here.
        for db_name, db_source_files in secondary_dbs.items():
            comps_to_return.append({
                "name": db_name,
                "type": "database",
                "technologyStack": [],
                "source_files": db_source_files,
                "endpoints": [],
                "client_calls": [],
                "database_queries": [],
                "promoted_code": [],
                "promoted_code_omitted": [],
                "notes": [],
                "has_manifest": False,
                "is_deployable_container": False,
            })

        return comps_to_return

    def is_test_file(self, rel_path: str) -> bool:
        path_str = rel_path.replace("\\", "/").lower()
        parts = path_str.split("/")
        if any(p in ("__tests__", "test", "spec", "tests", "specs") for p in parts):
            return True
        filename = parts[-1]
        if (filename.endswith(".spec.ts") or 
            filename.endswith(".spec.js") or 
            filename.endswith(".spec.tsx") or 
            filename.endswith(".spec.jsx") or 
            filename.endswith(".test.ts") or 
            filename.endswith(".test.js") or 
            filename.endswith(".test.tsx") or 
            filename.endswith(".test.jsx") or 
            filename.endswith("_test.py") or 
            filename.startswith("test_") or
            filename.endswith("_test.go") or
            "_test." in filename or
            ".test." in filename):
            return True
        return False

    def is_translation_file(self, rel_path: str) -> bool:
        path_str = rel_path.replace("\\", "/").lower()
        parts = path_str.split("/")
        if any(p in ("i18n", "locales", "lang", "locale", "translations") for p in parts):
            return True
        return False

    def is_source_code_file(self, filepath: Path) -> bool:
        suffix = filepath.suffix.lower()
        return suffix in (".py", ".js", ".ts", ".jsx", ".tsx", ".go")

    def is_inside_test_block(self, lines: list[str], idx: int) -> bool:
        start_look = max(0, idx - 40)
        for i in range(idx, start_look - 1, -1):
            line = lines[i].strip()
            if re.search(r"\b(it|describe|test)\s*\(\s*['\"`]", line):
                return True
            if re.search(r"\bdef\s+test_", line):
                return True
        return False

    def looks_like_secret(self, val: str) -> bool:
        # Common secret prefixes/markers (case-insensitive)
        secret_prefixes = ("sk_", "aiza", "-----begin", "ghp_", "xox", "0x")
        val_lower = val.lower()
        if any(val_lower.startswith(p) for p in secret_prefixes):
            return True
        
        # Check for spaces
        if " " in val:
            return False
            
        # Exclude common snake_case/kebab-case identifiers
        if re.match(r"^[a-z0-9_-]+$", val):
            if val.count("_") + val.count("-") >= 2:
                if not re.match(r"^[a-f0-9]{32,64}$", val):
                    return False

        # Exclude uppercase snake_case/kebab-case translation-key-style strings
        if re.match(r"^[A-Z0-9_-]+$", val):
            if val.count("_") + val.count("-") >= 1:
                return False

        # Random/long check
        if len(val) >= 12:
            has_lower = any(c.islower() for c in val)
            has_upper = any(c.isupper() for c in val)
            has_digit = any(c.isdigit() for c in val)
            has_symbol = any(not c.isalnum() for c in val)
            
            diversity_count = sum([has_lower, has_upper, has_digit, has_symbol])
            if len(val) >= 20 and diversity_count >= 2:
                return True
            if len(val) >= 12 and diversity_count >= 3:
                return True
            if len(val) >= 32:
                return True

        return False

    def check_unsafe_patterns(self, filepath: Path, content: str, rel_path: str, promoted_code: list) -> int:
        """Inspects for unsafe SQL, Command execution, weak crypto, hardcoded secrets, or NoSQL injection, and promotes source file details."""
        lines = content.splitlines()
        matched_lines = set()
        file_promotions = []

        # Keywords and patterns for the security checks
        weak_crypto_pattern = re.compile(r"(\bmd5\b|\bsha1\b|createHash\s*\(\s*['\"](?:md5|sha1)['\"]\))", re.IGNORECASE)
        
        # Hardcoded secrets regex pattern: variable containing keyword assigned to quoted string literal or byte array
        hardcoded_secret_pattern = re.compile(
            r"\b\w*(key|secret|token|privatekey|apikey|password|credential)\w*\s*(?::\s*\w+|\b\w+\b)?\s*(?:=|\bconst\b|:=)\s*(?:\[\]byte\()?['\"`]([^'\"`]{6,})['\"`]\)?",
            re.IGNORECASE
        )
        
        nosql_operator_pattern = re.compile(r"\$(where|regex|gt|lt|ne|or|gte|lte|and|not|in)\b", re.IGNORECASE)
        
        # Security keywords for Detector 1 proximity
        security_keywords = ["password", "passwd", "pwd", "hash", "auth", "credential", "login", "secret"]
        
        # Request object references for Detector 3 proximity
        user_input_keywords = ["req.", "request", "params", "query", "body", "c.Param", "c.Query", "c.JSON"]

        is_source = self.is_source_code_file(filepath)
        is_test = self.is_test_file(rel_path)
        is_translation = self.is_translation_file(rel_path)

        for idx, line in enumerate(lines):
            line_no = idx + 1
            if line_no in matched_lines:
                continue

            # 1. Existing SQL Injection check
            matched = False
            for pattern in UNSAFE_SQL_PATTERNS:
                if pattern.search(line):
                    start = max(0, idx - 3)
                    end = min(len(lines), idx + 4)
                    snippet = "\n".join(lines[start:end])
                    file_promotions.append({
                        "source_file": rel_path,
                        "reason": f"Potential SQL Injection: Dynamic concatenation in query construction at line {line_no}",
                        "content": snippet
                    })
                    matched_lines.add(line_no)
                    matched = True
                    break

            if matched:
                continue

            # 2. Existing Command execution check
            for pattern in UNSAFE_EXEC_PATTERNS:
                if pattern.search(line):
                    start = max(0, idx - 3)
                    end = min(len(lines), idx + 4)
                    snippet = "\n".join(lines[start:end])
                    file_promotions.append({
                        "source_file": rel_path,
                        "reason": f"Potential Remote Command Execution: Dynamic subprocess argument formatting at line {line_no}",
                        "content": snippet
                    })
                    matched_lines.add(line_no)
                    matched = True
                    break

            if matched:
                continue

            # 3. Detector 1: Weak Cryptography check
            if is_source and not is_test and not is_translation and not self.is_inside_test_block(lines, idx):
                if weak_crypto_pattern.search(line):
                    # Proximity check: ±5 lines around matching line for security context keywords
                    start_win = max(0, idx - 5)
                    end_win = min(len(lines), idx + 6)
                    window_content = "\n".join(lines[start_win:end_win]).lower()
                    for lib_term in ("hashlib", "createhash", "create_hash"):
                        window_content = window_content.replace(lib_term, "")
                    has_local_security_context = any(kw in window_content for kw in security_keywords)
                    if has_local_security_context:
                        start = max(0, idx - 3)
                        end = min(len(lines), idx + 4)
                        snippet = "\n".join(lines[start:end])
                        file_promotions.append({
                            "source_file": rel_path,
                            "reason": f"Potential Weak Cryptography: Weak hash function (MD5/SHA1) used in security-relevant context at line {line_no}",
                            "content": snippet
                        })
                        matched_lines.add(line_no)
                        continue

            # 4. Detector 2: Hardcoded Secret check
            if is_source and not is_test and not is_translation and not self.is_inside_test_block(lines, idx):
                secret_match = hardcoded_secret_pattern.search(line)
                if secret_match:
                    val = secret_match.group(2)
                    if "${" not in val and not any(term in val for term in ("process.env", "os.environ", "getenv", "config.get")):
                        if self.looks_like_secret(val):
                            start = max(0, idx - 3)
                            end = min(len(lines), idx + 4)
                            snippet = "\n".join(lines[start:end])
                            file_promotions.append({
                                "source_file": rel_path,
                                "reason": f"Potential Hardcoded Secret: Sensitive keyword assigned to literal string at line {line_no}",
                                "content": snippet
                            })
                            matched_lines.add(line_no)
                            continue

            # 5. Detector 3: NoSQL Injection check
            if is_source and not is_test and not is_translation and not self.is_inside_test_block(lines, idx):
                if nosql_operator_pattern.search(line):
                    # Proximity check: ±5 lines around matching line for user input variable keywords
                    start_win = max(0, idx - 5)
                    end_win = min(len(lines), idx + 6)
                    window_content = "\n".join(lines[start_win:end_win]).lower()
                    has_user_input_near = any(kw.lower() in window_content for kw in user_input_keywords)
                    if has_user_input_near:
                        # Requiring operator within query method context to prevent sentences triggers
                        if re.search(r"\b(find|update|delete|count|aggregate)\w*\s*\(\s*\{[^)]*\$[a-z]+", window_content):
                            start = max(0, idx - 3)
                            end = min(len(lines), idx + 4)
                            snippet = "\n".join(lines[start:end])
                            file_promotions.append({
                                "source_file": rel_path,
                                "reason": f"Potential NoSQL Injection: Unsanitized input used with MongoDB operator at line {line_no}",
                                "content": snippet
                            })
                            matched_lines.add(line_no)
                            continue

        if len(file_promotions) > 5:
            promoted_code.extend(file_promotions[:5])
            return len(file_promotions) - 5
        else:
            promoted_code.extend(file_promotions)
            return 0

    def parse_python_file(self, filepath: Path, content: str, rel_path: str, endpoints: list, client_calls: list, database_queries: list) -> None:
        """Fully compliant Python AST router and query extraction."""
        try:
            tree = ast.parse(content)
        except Exception:
            return  # skip malformed Python

        for node in ast.walk(tree):
            # Route decorators (FastAPI/Flask)
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                for decorator in node.decorator_list:
                    # FastAPI style routing decorators: @app.get("/path"), @router.post(...)
                    if isinstance(decorator, ast.Call) and isinstance(decorator.func, ast.Attribute):
                        attr = decorator.func.attr
                        if attr in ("get", "post", "put", "delete", "patch", "route"):
                            if decorator.args and isinstance(decorator.args[0], ast.Constant):
                                dec_text = ast.get_source_segment(content, decorator) or ""
                                is_rate_limited = any(term in dec_text.lower() for term in ("ratelimit", "limiter", "limit"))
                                endpoints.append({
                                    "path": decorator.args[0].value,
                                    "method": attr.upper(),
                                    "auth_required": self.infer_auth_required(node, content),
                                    "rate_limited": is_rate_limited,
                                    "source_file": rel_path,
                                    "line_number": decorator.lineno
                                })
            
            # Database raw execute calls (SQLAlchemy, psycopg2)
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
                if node.func.attr in ("execute", "raw", "query"):
                    database_queries.append({
                        "target_db_id": "inferred-db-client",
                        "query_type": "inferred-raw-execution",
                        "source_file": rel_path,
                        "line_number": node.lineno
                    })

            # Outbound calls (requests, httpx)
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
                if isinstance(node.func.value, ast.Name) and node.func.value.id in ("requests", "httpx", "client"):
                    if node.func.attr in ("get", "post", "put", "delete", "request"):
                        target_url = "inferred-endpoint"
                        if node.args and isinstance(node.args[0], ast.Constant):
                            target_url = node.args[0].value
                        client_calls.append({
                            "target_url": target_url,
                            "method": node.func.attr.upper(),
                            "protocol": "https" if "https" in str(target_url) else "http",
                            "source_file": rel_path,
                            "line_number": node.lineno
                        })

    def parse_js_ts_file(self, filepath: Path, content: str, rel_path: str, endpoints: list, client_calls: list, database_queries: list) -> None:
        """Regex-based Express, Axios, and raw database endpoint mapping."""
        # Endpoint routes: app.get('/path', ...), router.post('/path', ...)
        route_matches = re.finditer(r"(app|router)\.(get|post|put|delete)\s*\(\s*['\"`]([^'\"`]+)['\"`]", content)
        for m in route_matches:
            snippet = content[m.start():m.start() + 250]
            callback_index = len(snippet)
            for marker in ("=>", "function", "(req,", "(res,", "next"):
                idx = snippet.find(marker)
                if idx != -1:
                    callback_index = min(callback_index, idx)
            route_decl = snippet[:callback_index]
            is_rate_limited = any(term in route_decl.lower() for term in ("ratelimit", "limiter", "limit"))

            endpoints.append({
                "path": m.group(3),
                "method": m.group(2).upper(),
                "auth_required": "auth" in content.lower() or "passport" in content.lower(),
                "rate_limited": is_rate_limited,
                "source_file": rel_path,
                "line_number": content[:m.start()].count("\n") + 1
            })

        # Outbound client calls: axios
        axios_matches = re.finditer(r"\baxios\.(get|post|put|delete|patch)\s*\(\s*['\"`]([^'\"`]+)['\"`]", content)
        for m in axios_matches:
            client_calls.append({
                "target_url": m.group(2),
                "method": m.group(1).upper(),
                "protocol": "https" if "https" in m.group(2) else "http",
                "source_file": rel_path,
                "line_number": content[:m.start()].count("\n") + 1
            })

        # Database queries: db.query(...), connection.execute(...)
        db_matches = re.finditer(r"(db|conn|connection|prisma|sequelize)\.(query|execute)\s*\(", content)
        for m in db_matches:
            database_queries.append({
                "target_db_id": "inferred-db-client",
                "query_type": "js-query-call",
                "source_file": rel_path,
                "line_number": content[:m.start()].count("\n") + 1
            })

    def parse_go_file(self, filepath: Path, content: str, rel_path: str, endpoints: list, client_calls: list, database_queries: list) -> None:
        """Regex-based Go/Gin router and dynamic client extractor."""
        # Gin engine route mappings: r.GET("/path", ...), router.POST(...)
        gin_matches = re.finditer(r"\b(r|router|group|engine)\.(GET|POST|PUT|DELETE)\s*\(\s*\"([^\"]+)\"", content)
        for m in gin_matches:
            snippet = content[m.start():m.start() + 250]
            is_rate_limited = any(term in snippet.lower() for term in ("ratelimit", "limiter", "limit"))
            endpoints.append({
                "path": m.group(3),
                "method": m.group(2).upper(),
                "auth_required": "auth" in content.lower() or "middleware" in content.lower(),
                "rate_limited": is_rate_limited,
                "source_file": rel_path,
                "line_number": content[:m.start()].count("\n") + 1
            })

        # Go stdlib Handlers: http.HandleFunc("/path", ...)
        http_matches = re.finditer(r"http\.HandleFunc\s*\(\s*\"([^\"]+)\"", content)
        for m in http_matches:
            endpoints.append({
                "path": m.group(1),
                "method": "ANY",
                "auth_required": "auth" in content.lower(),
                "rate_limited": False,
                "source_file": rel_path,
                "line_number": content[:m.start()].count("\n") + 1
            })

        # Go DB Query execution: db.Query(...), db.Exec(...)
        db_matches = re.finditer(r"\b(db|tx)\.(Query|QueryRow|Exec)\s*\(", content)
        for m in db_matches:
            database_queries.append({
                "target_db_id": "inferred-go-db-client",
                "query_type": "go-query-call",
                "source_file": rel_path,
                "line_number": content[:m.start()].count("\n") + 1
            })

    # Recognised auth-check decorator name fragments (matched case-insensitively against
    # the literal decorator text so that @login_required, @jwt_required, @auth.login_required,
    # @requires_auth, etc. all match without needing an exhaustive allowlist).
    _AUTH_DECORATOR_PATTERN = re.compile(
        r"\b(login_required|jwt_required|token_required|auth_required|requires_auth|"
        r"permission_required|authenticated|requires_permission|auth\.login_required)\b",
        re.IGNORECASE,
    )

    # Recognised auth-check function/method call names.  Matched against AST Call nodes
    # so string literals containing these words are never examined.
    _AUTH_CALL_NAMES: frozenset[str] = frozenset({
        "verify_jwt_token", "decode_token", "verify_token", "validate_token",
        "get_current_user", "get_jwt_identity", "jwt_required", "login_required",
        "check_auth", "verify_auth", "require_auth", "requires_auth",
        "authenticate", "verify_request", "check_permissions",
    })

    def infer_auth_required(self, node: ast.FunctionDef | ast.AsyncFunctionDef, content: str) -> bool:
        """Infer authentication requirements from STRUCTURAL evidence only.

        Fires only on:
          1. A recognised auth decorator on the function (e.g. @login_required,
             @jwt_required, @auth.login_required).
          2. A Call node inside the function body whose callee name/attribute
             matches a known auth-check function.
          3. A direct request.headers['Authorization'] / request.headers.get('Authorization')
             access inside the function body.

        Explicitly does NOT fire on auth-related vocabulary that appears only
        inside string literals, byte strings, docstrings, f-string parts, or
        comments — those are content/data, not control flow.
        """
        # ── 1. Decorator check ───────────────────────────────────────────────────
        for decorator in node.decorator_list:
            dec_src = ast.get_source_segment(content, decorator) or ""
            if self._AUTH_DECORATOR_PATTERN.search(dec_src):
                return True

        # ── 2. AST-walk function body for structural auth evidence ────────────────
        # We deliberately skip string/bytes constants so that prompt text, docstrings,
        # and error messages containing the word "Authentication" do not trigger.
        for child in ast.walk(node):
            # Skip the function node itself (handled separately above)
            if child is node:
                continue

            # ── 2a. Call-node inspection ──────────────────────────────────────────
            if isinstance(child, ast.Call):
                func = child.func
                # Direct call: verify_jwt_token(...), check_auth(...)
                if isinstance(func, ast.Name) and func.id in self._AUTH_CALL_NAMES:
                    return True
                # Attribute call: auth.verify(...), jwt.decode(...)
                if isinstance(func, ast.Attribute) and func.attr in self._AUTH_CALL_NAMES:
                    return True
                # request.headers.get('Authorization', ...)
                if (
                    isinstance(func, ast.Attribute)
                    and func.attr == "get"
                    and isinstance(func.value, ast.Attribute)
                    and func.value.attr.lower() == "headers"
                    and child.args
                    and isinstance(child.args[0], ast.Constant)
                    and isinstance(child.args[0].value, str)
                    and child.args[0].value.lower() == "authorization"
                ):
                    return True

            # ── 2b. Subscript header access: request.headers['Authorization'] ─────
            if isinstance(child, ast.Subscript):
                if (
                    isinstance(child.value, ast.Attribute)
                    and child.value.attr.lower() == "headers"
                    and isinstance(child.slice, ast.Constant)
                    and isinstance(child.slice.value, str)
                    and child.slice.value.lower() == "authorization"
                ):
                    return True

        return False


# =============================================================================
# 4. Linker & Trust Boundary Engine
# =============================================================================

class ArchitectureGraphLinker:
    """Builds global data flows and boundaries from component IR outputs."""

    def __init__(self, ir: TachiArchitectureIR):
        self.ir = ir

    def link_data_flows(self) -> None:
        """Correlate client calls to backend handler paths to create edge flows."""
        flow_id_counter = 1
        seen_flows = set()

        for source_comp in self.ir.components:
            for call in source_comp.get("client_calls", []):
                target_url = call["target_url"]
                
                # Check all endpoints across components for match
                for target_comp in self.ir.components:
                    if target_comp["id"] == source_comp["id"]:
                        continue # omit self-loops
                        
                    for endpoint in target_comp.get("endpoints", []):
                        if self.match_paths(target_url, endpoint["path"]):
                            data_description = f"Invokes {endpoint['method']} {endpoint['path']}"
                            flow_sig = (source_comp["id"], target_comp["id"], data_description)
                            
                            if flow_sig not in seen_flows:
                                seen_flows.add(flow_sig)
                                self.ir.data_flows.append({
                                    "id": f"flow-{flow_id_counter}",
                                    "source_id": source_comp["id"],
                                    "target_id": target_comp["id"],
                                    "protocol": call["protocol"],
                                    "data_description": data_description,
                                    "source_file": call["source_file"],
                                    "line_number": call["line_number"]
                                })
                                flow_id_counter += 1

    def match_paths(self, client_url: str, endpoint_path: str) -> bool:
        """Heuristically check if a client URL path maps to a target endpoint route."""
        c_path = client_url.split("?")[0].strip().strip("/")
        e_path = endpoint_path.split("?")[0].strip().strip("/")
        
        if not c_path or not e_path:
            return False
            
        c_parts = c_path.split("/")
        e_parts = e_path.split("/")
        
        # Suffix matching for host/url prefixes
        if len(c_parts) > len(e_parts):
            c_parts = c_parts[-len(e_parts):]
        elif len(e_parts) > len(c_parts):
            return False
            
        for cp, ep in zip(c_parts, e_parts):
            cp_lower = cp.lower()
            ep_lower = ep.lower()
            if ep_lower.startswith(":") or (ep_lower.startswith("{") and ep_lower.endswith("}")):
                continue # dynamic segment matches anything
            if cp_lower != ep_lower:
                return False
        return True

    def establish_trust_boundaries(self) -> None:
        """Creates network/authentication boundaries with fallbacks for missing IaC."""
        frontend_ids = [c["id"] for c in self.ir.components if c["type"] == "frontend"]
        backend_ids = [c["id"] for c in self.ir.components if c["type"] in ("backend_service", "api")]
        database_ids = [c["id"] for c in self.ir.components if c["type"] == "database"]

        self.ir.add_trust_boundary({
            "name": "External User Access Zone",
            "type": "network",
            "containedNodeIds": frontend_ids,
            "defaultToWorstCaseStance": False,
            "ambiguitySource": "none"
        })

        default_worst_case = not self.ir.metadata["has_iac"]
        ambiguity = "no_iac_fallback" if default_worst_case else "none"

        self.ir.add_trust_boundary({
            "name": "Internal Service VPC Zone",
            "type": "network",
            "containedNodeIds": backend_ids + database_ids,
            "defaultToWorstCaseStance": default_worst_case,
            "ambiguitySource": ambiguity,
            "metadata": {
                "description": "VPC boundaries inferred from code port bindings (no IaC found). Defaulting to worst-case untrusted network topology." if default_worst_case else "Verified VPC boundary via IaC."
            }
        })


# =============================================================================
# 5. Markdown ARD Template Engine
# =============================================================================

class MarkdownArdGenerator:
    """Generates the compliant <architecture-input> Markdown text from IR graph."""

    def __init__(self, ir: TachiArchitectureIR):
        self.ir = ir

    # ------------------------------------------------------------------ #
    # Section 5a helpers: Evidence-Strength Mapping                       #
    # ------------------------------------------------------------------ #

    @staticmethod
    def _comp_confidence(comp: dict) -> str:
        """Derive High / Medium / Low confidence for a component.

        Mapping (per Section 5a of the approved design):
          High   — two or more independent corroborating signals.
          Medium — a single direct signal (no corroboration).
          Low    — heuristic / naming-only, no structural confirmation.
        """
        comp_type = comp.get("type", "")

        if comp_type == "database":
            return "Medium"

        has_manifest = comp.get("has_manifest", False)
        has_endpoints = bool(comp.get("endpoints"))

        corroborating_signals = sum([
            bool(has_manifest),
            bool(has_endpoints),
        ])

        if corroborating_signals >= 2:
            return "High"
        elif corroborating_signals == 1:
            return "Medium"
        else:
            return "Low"

    @staticmethod
    def _low_conf_block(lines: list, message: str) -> None:
        """Append a Section-5a Low-confidence blockquote warning block."""
        lines.append("> ⚠️ **Low confidence — heuristically inferred. Manual review required.**")
        if message:
            lines.append(f"> {message}")

    def generate_ard(self) -> str:
        lines = []
        
        # TOPOLOGY_CONFIDENCE annotation at the top
        if not self.ir.metadata["has_iac"]:
            lines.append("<!-- [TOPOLOGY_CONFIDENCE: INFERRED_FROM_CODEBASE (NO_IAC_CONFIGURATIONS_DETECTED)] -->")
            lines.append("> [!WARNING]")
            lines.append("> **Topology Confidence**: Inferred from codebase due to missing IaC descriptors. Defaulting to worst-case untrusted network stances.")
            lines.append("")

        lines.append("# System Architecture Reference Document (ARD)")
        lines.append("")

        # 1. Components
        lines.append("## 1. Components")
        lines.append("")
        
        # Group components by types
        frontend_comps = [c for c in self.ir.components if c["type"] == "frontend"]
        backend_comps = [c for c in self.ir.components if c["type"] in ("backend_service", "api")]
        database_comps = [c for c in self.ir.components if c["type"] == "database"]
        other_comps = [c for c in self.ir.components if c["type"] not in ("frontend", "backend_service", "api", "database")]

        if frontend_comps:
            lines.append("### Frontend Applications")
            lines.append("")
            for comp in frontend_comps:
                conf = self._comp_confidence(comp)
                conf_suffix = "" if conf == "High" else " *(single-signal — verify)*" if conf == "Medium" else ""
                lines.append(f"#### {comp['name']}{conf_suffix}")
                if conf == "Low":
                    self._low_conf_block(lines, "Component boundary inferred from directory name only.")
                lines.append(f"* **Technology Stack**: {', '.join(comp['technologyStack'])}")
                if comp.get("notes"):
                    for note in comp["notes"]:
                        lines.append(f"* **Architecture Note**: {note}")
                lines.append("")

        if backend_comps:
            lines.append("### Backend Services")
            lines.append("")
            for comp in backend_comps:
                conf = self._comp_confidence(comp)
                conf_suffix = "" if conf == "High" else " *(single-signal — verify)*" if conf == "Medium" else ""
                lines.append(f"#### {comp['name']}{conf_suffix}")
                if conf == "Low":
                    self._low_conf_block(lines, "Component boundary inferred from directory name only.")
                lines.append(f"* **Technology Stack**: {', '.join(comp['technologyStack'])}")
                
                if comp.get("notes"):
                    for note in comp["notes"]:
                        lines.append(f"* **Architecture Note**: {note}")

                eps = comp.get("endpoints", [])
                if eps:
                    lines.append("* **Exposed API Endpoints**:")
                    for ep in eps:
                        auth_indicator = "Auth Required" if ep["auth_required"] else "No Auth"
                        lines.append(f"  - `{ep['method']} {ep['path']}` ({auth_indicator}) *(single-signal — verify)* [File: `{ep['source_file']}:{ep['line_number']}`]")
                lines.append("")

        if database_comps:
            lines.append("### Databases")
            lines.append("")
            for comp in database_comps:
                conf = self._comp_confidence(comp)
                conf_suffix = "" if conf == "High" else " *(single-signal — verify)*" if conf == "Medium" else ""
                lines.append(f"#### {comp['name']}{conf_suffix}")
                if conf == "Low":
                    self._low_conf_block(lines, "Component boundary inferred from directory name only.")
                lines.append(f"* **Technology Stack**: {', '.join(comp['technologyStack'])}")
                if comp.get("notes"):
                    for note in comp["notes"]:
                        lines.append(f"* **Architecture Note**: {note}")
                lines.append("")

        if other_comps:
            lines.append("### Other Infrastructure Components")
            lines.append("")
            for comp in other_comps:
                conf = self._comp_confidence(comp)
                conf_suffix = "" if conf == "High" else " *(single-signal — verify)*" if conf == "Medium" else ""
                lines.append(f"#### {comp['name']}{conf_suffix}")
                if conf == "Low":
                    self._low_conf_block(lines, "Component boundary inferred from directory name only.")
                lines.append(f"* **Technology Stack**: {', '.join(comp['technologyStack'])}")
                if comp.get("notes"):
                    for note in comp["notes"]:
                        lines.append(f"* **Architecture Note**: {note}")
                lines.append("")

        # 2. Trust Boundaries
        lines.append("## 2. Trust Boundaries")
        lines.append("")
        for tb in self.ir.trust_boundaries:
            is_fallback = tb.get("ambiguitySource") == "no_iac_fallback"
            conf_prefix = "[Low confidence] " if is_fallback else "[High confidence] "
            lines.append(f"### {conf_prefix}Boundary: {tb['name']} (Type: `{tb['type']}`)")
            if is_fallback:
                self._low_conf_block(
                    lines,
                    "Network boundary inferred from codebase structure. No IaC found to verify."
                )
            contained_names = [c['name'] for c in self.ir.components if c['id'] in tb['containedNodeIds']]
            lines.append(f"* **Contained Components**: {', '.join(contained_names)}")
            lines.append(f"* **Stance Policy**: `defaultToWorstCase = {str(tb['defaultToWorstCaseStance']).lower()}` (Source: `{tb['ambiguitySource']}`)")
            if tb.get("metadata", {}).get("description"):
                lines.append(f"* **Details**: {tb['metadata']['description']}")
            lines.append("")

        # 3. Data Flows
        lines.append("## 3. Data Flows")
        lines.append("")
        if self.ir.data_flows:
            lines.append("| ID | Source | Target | Protocol | Flow Description | Confidence | File Link |")
            lines.append("|---|---|---|---|---|---|---|")
            for df in self.ir.data_flows:
                src_name = next((c["name"] for c in self.ir.components if c["id"] == df["source_id"]), "Unknown")
                tgt_name = next((c["name"] for c in self.ir.components if c["id"] == df["target_id"]), "Unknown")
                protocol = df["protocol"]
                is_low = protocol == "in-process" or "inferred" in df.get("data_description", "").lower()
                flow_conf = "Low" if is_low else "Medium"
                lines.append(
                    f"| `{df['id']}` | {src_name} | {tgt_name} | `{protocol}` "
                    f"| {df['data_description']} | {flow_conf} "
                    f"| `{df['source_file']}:{df['line_number']}` |"
                )
        else:
            lines.append("*No data flows could be linked statically between client calls and endpoint APIs.*")
        lines.append("")

        # Promoted code snippet (Combined Heuristic - GAP 1)
        has_promoted = False
        for comp in self.ir.components:
            if comp.get("promoted_code"):
                if not has_promoted:
                    lines.append("## 4. Promoted Findings")
                    lines.append("")
                    has_promoted = True
                
                lines.append(f"### Component: {comp['name']}")
                lines.append("")
                for pc in comp["promoted_code"]:
                    lines.append(f"> [!WARNING]")
                    lines.append(f"> **Security Review Promoted Source Snippet**:")
                    lines.append(f"> Reason: *{pc['reason']}*")
                    ext = Path(pc["source_file"]).suffix.lower()
                    lang = ""
                    if ext == ".py":
                        lang = "python"
                    elif ext in (".js", ".jsx"):
                        lang = "javascript"
                    elif ext in (".ts", ".tsx"):
                        lang = "typescript"
                    elif ext == ".go":
                        lang = "go"
                    elif ext in (".json", ".jsonld"):
                        lang = "json"
                    elif ext in (".yml", ".yaml"):
                        lang = "yaml"
                    
                    lines.append(f"> ```{lang}")
                    for content_line in pc["content"].splitlines():
                        lines.append(f"> {content_line}")
                    lines.append("> ```")
                if comp.get("promoted_code_omitted"):
                    for msg in comp["promoted_code_omitted"]:
                        lines.append(f"> *Note: {msg}*")
                lines.append("")

        return "\n".join(lines)


# =============================================================================
# 6. Main Runner CLI
# =============================================================================

def run_discovery(args: argparse.Namespace) -> int:
    target_path = Path(args.target_dir)
    if not target_path.exists():
        print(f"::error::Target directory does not exist: {target_path}", file=sys.stderr)
        return 1

    project_name = target_path.resolve().name
    print(f"Ingesting repository: {target_path}...", file=sys.stderr)
    
    scanner = CodeScanner(target_path)
    scanner.ingest_repository()
    scanner.detect_languages_and_frameworks()
    
    print(f"Languages detected: {list(scanner.detected_languages)}", file=sys.stderr)
    print(f"Frameworks detected: {list(scanner.detected_frameworks)}", file=sys.stderr)
    
    # Compile IR Graph
    ir = TachiArchitectureIR(project_name, has_iac=scanner.has_iac)
    ir.metadata["detected_languages"] = list(scanner.detected_languages)
    ir.metadata["detected_frameworks"] = list(scanner.detected_frameworks)

    components = scanner.run_ast_extraction()

    for comp in components:
        ir.add_component(comp)

    # Link routes and network connections
    linker = ArchitectureGraphLinker(ir)
    linker.link_data_flows()
    linker.establish_trust_boundaries()

    # Generate output
    if args.ir_output:
        ir_file = Path(args.ir_output)
        with open(ir_file, "w", encoding="utf-8") as f:
            json.dump(ir.to_dict(), f, indent=2)
        print(f"Architecture Graph IR saved to {ir_file}", file=sys.stderr)

    # Compile ARD
    generator = MarkdownArdGenerator(ir)
    ard_markdown = generator.generate_ard()

    if args.output:
        output_file = Path(args.output)
        output_file.parent.mkdir(parents=True, exist_ok=True)
        with open(output_file, "w", encoding="utf-8") as f:
            f.write(ard_markdown)
        print(f"Generated ARD markdown saved to {output_file}", file=sys.stderr)
    else:
        print(ard_markdown)

    return 0


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Tachi Architecture Discovery Tool (Phase 3)"
    )
    parser.add_argument(
        "--target-dir",
        default=".",
        help="Target repository directory to analyze (default: current directory)"
    )
    parser.add_argument(
        "--output",
        help="Output file path for generated Markdown ARD"
    )
    parser.add_argument(
        "--ir-output",
        help="Output JSON file path to save Intermediate Representation Graph"
    )
    sys.exit(run_discovery(parser.parse_args()))


if __name__ == "__main__":
    main()
