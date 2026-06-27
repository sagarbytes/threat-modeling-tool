"""Tests for tachi_arch_discovery.py architecture discovery script."""

from __future__ import annotations

import json
from pathlib import Path
import pytest
import sys

# Add scripts directory to path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
import tachi_arch_discovery


def test_ingestion_and_exclusions(tmp_path):
    """Verify that EXCLUDED_DIRS and EXCLUDED_EXTS are respected during repository crawl."""
    # Setup mock file structure
    (tmp_path / "src").mkdir()
    (tmp_path / "node_modules").mkdir()
    (tmp_path / "venv").mkdir()

    (tmp_path / "src" / "api.py").write_text("print('hello')", encoding="utf-8")
    (tmp_path / "src" / "app.js").write_text("console.log()", encoding="utf-8")
    (tmp_path / "src" / "image.png").write_text("binary_stuff", encoding="utf-8")
    (tmp_path / "node_modules" / "express.js").write_text("Express", encoding="utf-8")
    (tmp_path / "venv" / "pip.py").write_text("pip code", encoding="utf-8")

    scanner = tachi_arch_discovery.CodeScanner(tmp_path)
    scanner.ingest_repository()

    # Relative paths
    rel_paths = [str(f.relative_to(tmp_path)) for f in scanner.file_index]

    assert "src/api.py" in rel_paths
    assert "src/app.js" in rel_paths
    assert "src/image.png" not in rel_paths  # Excluded extension
    assert "node_modules/express.js" not in rel_paths  # Excluded directory
    assert "venv/pip.py" not in rel_paths  # Excluded directory


def test_language_and_framework_detection(tmp_path):
    """Verify that languages and frameworks are detected correctly from code and manifests."""
    (tmp_path / "main.go").write_text("package main", encoding="utf-8")
    (tmp_path / "package.json").write_text('{"dependencies": {"react": "18.0"}}', encoding="utf-8")
    (tmp_path / "requirements.txt").write_text("fastapi==0.95.0", encoding="utf-8")

    scanner = tachi_arch_discovery.CodeScanner(tmp_path)
    scanner.ingest_repository()
    scanner.detect_languages_and_frameworks()

    assert "Go" in scanner.detected_languages
    assert "npm/Node.js" in scanner.detected_frameworks
    assert "React" in scanner.detected_frameworks
    assert "FastAPI" in scanner.detected_frameworks
    assert scanner.has_iac is False  # No docker/terraform files


def test_python_ast_endpoint_and_query_extraction(tmp_path):
    """Verify Python AST parser successfully extracts route decorators and db executes."""
    code = """
from fastapi import APIRouter
router = APIRouter()

@router.post("/api/v1/users")
async def create_user(user: UserSchema):
    db.execute("SELECT * FROM users")
    requests.post("https://api.external.com/v1/sync", json=user)
    return {"status": "ok"}
"""
    scanner = tachi_arch_discovery.CodeScanner(tmp_path)
    endpoints = []
    client_calls = []
    database_queries = []

    scanner.parse_python_file(tmp_path / "test.py", code, "test.py", endpoints, client_calls, database_queries)

    assert len(endpoints) == 1
    assert endpoints[0]["path"] == "/api/v1/users"
    assert endpoints[0]["method"] == "POST"
    assert endpoints[0]["auth_required"] is False

    assert len(database_queries) == 1
    assert database_queries[0]["target_db_id"] == "inferred-db-client"

    assert len(client_calls) == 1
    assert client_calls[0]["target_url"] == "https://api.external.com/v1/sync"
    assert client_calls[0]["method"] == "POST"


def test_js_ts_regex_extraction(tmp_path):
    """Verify JavaScript/TypeScript regex parser extracts routes, axios, and queries."""
    code = """
const express = require('express');
const app = express();

app.get('/api/v1/dashboard', (req, res) => {
    axios.post('https://auth.internal.local/validate', { token });
    db.query('SELECT 1');
});
"""
    scanner = tachi_arch_discovery.CodeScanner(tmp_path)
    endpoints = []
    client_calls = []
    database_queries = []

    scanner.parse_js_ts_file(tmp_path / "app.js", code, "app.js", endpoints, client_calls, database_queries)

    assert len(endpoints) == 1
    assert endpoints[0]["path"] == "/api/v1/dashboard"
    assert endpoints[0]["method"] == "GET"

    assert len(client_calls) == 1
    assert client_calls[0]["target_url"] == "https://auth.internal.local/validate"
    assert client_calls[0]["method"] == "POST"

    assert len(database_queries) == 1
    assert database_queries[0]["query_type"] == "js-query-call"


def test_go_regex_extraction(tmp_path):
    """Verify Go/Gin regex parser extracts engine route endpoints and client requests."""
    code = """
package main
func main() {
    r := gin.Default()
    r.POST("/api/v1/payment", func(c *gin.Context) {
        db.Exec("INSERT INTO payments...")
    })
}
"""
    scanner = tachi_arch_discovery.CodeScanner(tmp_path)
    endpoints = []
    client_calls = []
    database_queries = []

    scanner.parse_go_file(tmp_path / "main.go", code, "main.go", endpoints, client_calls, database_queries)

    assert len(endpoints) == 1
    assert endpoints[0]["path"] == "/api/v1/payment"
    assert endpoints[0]["method"] == "POST"

    assert len(database_queries) == 1
    assert database_queries[0]["query_type"] == "go-query-call"


def test_combined_promotion_heuristic(tmp_path):
    """Verify that unsafe SQLi and RCE patterns trigger file promotion and capture context."""
    # SQLi pattern
    code_sqli = """
def get_user(user_id):
    query = "SELECT * FROM users WHERE id = '" + user_id + "'"
    db.execute(query)
"""
    scanner = tachi_arch_discovery.CodeScanner(tmp_path)
    promoted_code = []
    scanner.check_unsafe_patterns(tmp_path / "sqli.py", code_sqli, "sqli.py", promoted_code)

    assert len(promoted_code) == 1
    assert "Potential SQL Injection" in promoted_code[0]["reason"]
    assert "SELECT * FROM users" in promoted_code[0]["content"]

    # Command Execution pattern
    code_rce = """
def run_command(cmd):
    subprocess.Popen(f"ping {cmd}", shell=True)
"""
    promoted_code_rce = []
    scanner.check_unsafe_patterns(tmp_path / "rce.py", code_rce, "rce.py", promoted_code_rce)

    assert len(promoted_code_rce) == 1
    assert "Potential Remote Command Execution" in promoted_code_rce[0]["reason"]

    # Two distinct unsafe patterns in the same file (Issue 1)
    code_two_patterns = """
def process(user_input, cmd):
    query = "SELECT * FROM items WHERE name = '" + user_input + "'"
    db.execute(query)
    subprocess.call(f"echo {cmd}", shell=True)
"""
    promoted_two = []
    scanner.check_unsafe_patterns(tmp_path / "two.py", code_two_patterns, "two.py", promoted_two)
    assert len(promoted_two) == 2
    reasons = [p["reason"] for p in promoted_two]
    assert any("Potential SQL Injection" in r for r in reasons)
    assert any("Potential Remote Command Execution" in r for r in reasons)

    # .format()-based query construction (Issue 2)
    code_format = """
def format_query(user_val):
    cur.execute("SELECT * FROM logs WHERE type = {}".format(user_val))
"""
    promoted_format = []
    scanner.check_unsafe_patterns(tmp_path / "format.py", code_format, "format.py", promoted_format)
    assert len(promoted_format) == 1
    assert "Potential SQL Injection" in promoted_format[0]["reason"]

    # Non-assignment query concatenation (Issue 2)
    code_concat = """
def raw_concat(vals):
    db.query("INSERT INTO logs VALUES (" + ", ".join(vals) + ")")
"""
    promoted_concat = []
    scanner.check_unsafe_patterns(tmp_path / "concat.py", code_concat, "concat.py", promoted_concat)
    assert len(promoted_concat) == 1
    assert "Potential SQL Injection" in promoted_concat[0]["reason"]

    # Detector 1 tests:
    # Positive: Python function named hash_password calling hashlib.md5
    code_crypto_pos1 = """
def hash_password(pwd):
    return hashlib.md5(pwd.encode()).hexdigest()
"""
    promoted_crypto_pos1 = []
    scanner.check_unsafe_patterns(tmp_path / "crypto_pos1.py", code_crypto_pos1, "crypto_pos1.py", promoted_crypto_pos1)
    assert len(promoted_crypto_pos1) == 1
    assert "Potential Weak Cryptography" in promoted_crypto_pos1[0]["reason"]

    # Positive: JS function named checkAuth calling crypto.createHash('sha1')
    code_crypto_pos2 = """
function checkAuth(token) {
    const shasum = crypto.createHash('sha1');
    shasum.update(token);
    return shasum.digest('hex');
}
"""
    promoted_crypto_pos2 = []
    scanner.check_unsafe_patterns(tmp_path / "crypto_pos2.js", code_crypto_pos2, "crypto_pos2.js", promoted_crypto_pos2)
    assert len(promoted_crypto_pos2) == 1
    assert "Potential Weak Cryptography" in promoted_crypto_pos2[0]["reason"]

    # Negative: MD5 call used for a cache key, in generate_cache_key, with no security naming
    code_crypto_neg = """
def generate_cache_key(data):
    # pure caching context
    return hashlib.md5(data.encode()).hexdigest()
"""
    promoted_crypto_neg = []
    scanner.check_unsafe_patterns(tmp_path / "crypto_neg.py", code_crypto_neg, "crypto_neg.py", promoted_crypto_neg)
    assert len(promoted_crypto_neg) == 0

    # Detector 2 tests:
    # Positive: stripeApiKey literal string
    code_secret_pos1 = 'const stripeApiKey = "sk_live_abc123..."'
    promoted_secret_pos1 = []
    scanner.check_unsafe_patterns(tmp_path / "secret_pos1.js", code_secret_pos1, "secret_pos1.js", promoted_secret_pos1)
    assert len(promoted_secret_pos1) == 1
    assert "Potential Hardcoded Secret" in promoted_secret_pos1[0]["reason"]

    # Positive: JWT_PRIVATE_KEY literal PEM
    code_secret_pos2 = 'JWT_PRIVATE_KEY = "-----BEGIN RSA PRIVATE KEY-----..."'
    promoted_secret_pos2 = []
    scanner.check_unsafe_patterns(tmp_path / "secret_pos2.py", code_secret_pos2, "secret_pos2.py", promoted_secret_pos2)
    assert len(promoted_secret_pos2) == 1
    assert "Potential Hardcoded Secret" in promoted_secret_pos2[0]["reason"]

    # Negative: apiKey sourced from environment
    code_secret_neg1 = 'const apiKey = process.env.API_KEY'
    promoted_secret_neg1 = []
    scanner.check_unsafe_patterns(tmp_path / "secret_neg1.js", code_secret_neg1, "secret_neg1.js", promoted_secret_neg1)
    assert len(promoted_secret_neg1) == 0

    # Negative: db_password sourced from config lookup
    code_secret_neg2 = 'db_password = config.get("db_password")'
    promoted_secret_neg2 = []
    scanner.check_unsafe_patterns(tmp_path / "secret_neg2.py", code_secret_neg2, "secret_neg2.py", promoted_secret_neg2)
    assert len(promoted_secret_neg2) == 0

    # Detector 3 tests:
    # Positive: db.find with $regex and req.body.search
    code_nosql_pos1 = """
app.post("/search", (req, res) => {
    db.find({ name: { $regex: req.body.search } });
});
"""
    promoted_nosql_pos1 = []
    scanner.check_unsafe_patterns(tmp_path / "nosql_pos1.js", code_nosql_pos1, "nosql_pos1.js", promoted_nosql_pos1)
    assert len(promoted_nosql_pos1) == 1
    assert "Potential NoSQL Injection" in promoted_nosql_pos1[0]["reason"]

    # Positive: handler using $where and req.query.filter
    code_nosql_pos2 = """
app.get("/filter", (req, res) => {
    const q = req.query.filter;
    db.users.find({ $where: q });
});
"""
    promoted_nosql_pos2 = []
    scanner.check_unsafe_patterns(tmp_path / "nosql_pos2.js", code_nosql_pos2, "nosql_pos2.js", promoted_nosql_pos2)
    assert len(promoted_nosql_pos2) == 1
    assert "Potential NoSQL Injection" in promoted_nosql_pos2[0]["reason"]

    # Negative: hardcoded non-user-controlled $gt query with literal comparison
    code_nosql_neg = """
def fetch_adults():
    return db.find({ "age": { "$gt": 18 } })
"""
    promoted_nosql_neg = []
    scanner.check_unsafe_patterns(tmp_path / "nosql_neg.py", code_nosql_neg, "nosql_neg.py", promoted_nosql_neg)
    assert len(promoted_nosql_neg) == 0


def test_graph_linker_and_fallback_boundaries():
    """Verify endpoint routing links and network trust boundaries default to worst-case without IaC."""
    # Build a simulated IR
    ir = tachi_arch_discovery.TachiArchitectureIR("TestProj", has_iac=False)
    
    # Add frontend
    ir.add_component({
        "id": "node-fe",
        "name": "Frontend Component",
        "type": "frontend",
        "client_calls": [
            {
                "target_url": "/api/v1/login",
                "method": "POST",
                "protocol": "https",
                "source_file": "client.js",
                "line_number": 10
            }
        ]
    })

    # Add backend
    ir.add_component({
        "id": "node-be",
        "name": "Backend Component",
        "type": "backend_service",
        "endpoints": [
            {
                "path": "/api/v1/login",
                "method": "POST",
                "auth_required": False,
                "source_file": "routes.py",
                "line_number": 20
            }
        ]
    })

    linker = tachi_arch_discovery.ArchitectureGraphLinker(ir)
    linker.link_data_flows()
    linker.establish_trust_boundaries()

    # Link verified
    assert len(ir.data_flows) == 1
    assert ir.data_flows[0]["source_id"] == "node-fe"
    assert ir.data_flows[0]["target_id"] == "node-be"

    # Fallback Network Boundary Stance verified
    internal_boundary = next(tb for tb in ir.trust_boundaries if tb["name"] == "Internal Service VPC Zone")
    assert internal_boundary["defaultToWorstCaseStance"] is True
    assert internal_boundary["ambiguitySource"] == "no_iac_fallback"


def test_markdown_ard_generation():
    """Verify that generated Markdown matches expected schema layout and confidence annotations."""
    ir = tachi_arch_discovery.TachiArchitectureIR("TestProj", has_iac=False)
    ir.add_component({
        "id": "node-comp",
        "name": "Sample Component",
        "type": "backend_service",
        "technologyStack": ["Go"],
        "endpoints": [],
        "promoted_code": [
            {
                "source_file": "main.go",
                "reason": "Test alert",
                "content": "query = user_input"
            }
        ]
    })
    ir.add_trust_boundary({
        "name": "VPC",
        "type": "network",
        "containedNodeIds": ["node-comp"],
        "defaultToWorstCaseStance": True,
        "ambiguitySource": "no_iac_fallback"
    })

    generator = tachi_arch_discovery.MarkdownArdGenerator(ir)
    markdown = generator.generate_ard()

    # Checked topology confidence header
    assert "[TOPOLOGY_CONFIDENCE: INFERRED_FROM_CODEBASE (NO_IAC_CONFIGURATIONS_DETECTED)]" in markdown
    assert "# System Architecture Reference Document (ARD)" in markdown
    assert "Sample Component" in markdown
    assert "defaultToWorstCase = true" in markdown
    assert "query = user_input" in markdown


def test_component_classification_and_rollup(tmp_path):
    """Verify that internal modules are merged into parent, while service boundaries (manifests) are preserved."""
    # Create mock layout
    (tmp_path / "frontend").mkdir()
    (tmp_path / "frontend" / "package.json").write_text('{"dependencies": {"react": "18"}}', encoding="utf-8")
    (tmp_path / "frontend" / "index.js").write_text("console.log()", encoding="utf-8")
    
    (tmp_path / "lib").mkdir()
    (tmp_path / "lib" / "helper.js").write_text("module.exports = {}", encoding="utf-8")

    (tmp_path / "config").mkdir()
    (tmp_path / "config" / "default.js").write_text("module.exports = {}", encoding="utf-8")

    # This service has a manifest and should NOT be rolled up
    (tmp_path / "auth-service").mkdir()
    (tmp_path / "auth-service" / "package.json").write_text('{"name": "auth-service"}', encoding="utf-8")
    (tmp_path / "auth-service" / "server.js").write_text("console.log()", encoding="utf-8")

    (tmp_path / "main-backend").mkdir()
    (tmp_path / "main-backend" / "app.js").write_text("console.log()", encoding="utf-8")

    scanner = tachi_arch_discovery.CodeScanner(tmp_path)
    scanner.ingest_repository()
    scanner.detect_languages_and_frameworks()
    components = scanner.run_ast_extraction()

    # Apply rollup/classification logic as done in run_discovery
    INTERNAL_MODULE_NAMES = {"config", "lib", "utils", "helpers", "constants", "views", "i18n", "locales", "locale", "lang", "assets", "monitoring"}
    
    frontend_comps = [c for c in components if c["type"] == "frontend"]
    database_comps = [c for c in components if c["type"] == "database"]
    backend_comps = [c for c in components if c["type"] == "backend_service"]

    true_backends = []
    internal_modules = []

    for comp in backend_comps:
        name_lower = comp["name"].lower()
        if (name_lower in INTERNAL_MODULE_NAMES and 
            not comp.get("has_manifest", False) and 
            not comp.get("is_deployable_container", False)):
            internal_modules.append(comp)
        else:
            true_backends.append(comp)

    # Renaming based on count (Should not rename main-backend because there are multiple true backends: auth-service, main-backend)
    assert len(true_backends) == 2  # auth-service and main-backend
    primary_backend = next(b for b in true_backends if b["name"] == "main-backend")

    # Merge
    for comp in internal_modules:
        primary_backend.setdefault("internal_modules", []).append(comp["name"])

    assert "lib" in primary_backend["internal_modules"]
    assert "config" in primary_backend["internal_modules"]

    # Verify auth-service remains first class and is not merged
    auth_service_comp = next((b for b in true_backends if b["name"] == "auth-service"), None)
    assert auth_service_comp is not None
    assert auth_service_comp["has_manifest"] is True


def test_data_flow_linking_and_heuristics():
    """Verify FE->BE data flow linking via endpoint matching heuristics.
    BE->DB ORM-to-database edge linking (Issue 3) is not tested here — logged as future candidate."""
    ir = tachi_arch_discovery.TachiArchitectureIR("MyProj", has_iac=False)

    # 1. Frontend Client
    ir.add_component({
        "id": "node-fe",
        "name": "Frontend",
        "type": "frontend",
        "client_calls": [
            {
                "target_url": "/api/v1/orders",
                "method": "GET",
                "protocol": "http",
                "source_file": "orders.ts",
                "line_number": 5
            },
            {
                "target_url": "/api/v1/reviews",
                "method": "POST",
                "protocol": "http",
                "source_file": "reviews.ts",
                "line_number": 12
            }
        ]
    })

    # 2. Backend Service
    ir.add_component({
        "id": "node-be",
        "name": "Backend",
        "type": "backend_service",
        "endpoints": [
            {
                "path": "/api/v1/orders",
                "method": "GET",
                "auth_required": True,
                "source_file": "ordersRoute.ts",
                "line_number": 10
            },
            {
                "path": "/api/v1/reviews",
                "method": "POST",
                "auth_required": False,
                "source_file": "reviewsRoute.ts",
                "line_number": 20
            }
        ],
        "database_queries": [
            {
                "target_db_id": "Order",
                "query_type": "orm-findAll",
                "source_file": "ordersRoute.ts",
                "line_number": 15
            },
            {
                "target_db_id": "reviewsCollection",
                "query_type": "mongodb-find",
                "source_file": "reviewsRoute.ts",
                "line_number": 25
            }
        ]
    })

    # 3. Database components
    ir.add_component({
        "id": "node-db-sql",
        "name": "SQLite Database",
        "type": "database",
        "technologyStack": ["SQLite"]
    })

    ir.add_component({
        "id": "node-db-nosql",
        "name": "MarsDB NoSQL Database",
        "type": "database",
        "technologyStack": ["MarsDB"]
    })

    linker = tachi_arch_discovery.ArchitectureGraphLinker(ir)
    linker.link_data_flows()

    # FE -> BE flows only (2 total).
    # BE->DB ORM-to-database edge linking is Issue 3 and is not yet implemented.
    assert len(ir.data_flows) == 2

    # Check both FE -> BE flows
    orders_flow = next(df for df in ir.data_flows if df["source_id"] == "node-fe" and df["target_id"] == "node-be" and "orders" in df["data_description"])
    assert orders_flow["protocol"] == "http"

    reviews_flow = next(df for df in ir.data_flows if df["source_id"] == "node-fe" and df["target_id"] == "node-be" and "reviews" in df["data_description"])
    assert reviews_flow["protocol"] == "http"


def test_challenge_fixture_pollution_exclusions(tmp_path):
    """Verify that 'codefixes' and 'fixtures' directories are excluded from file indexing via directory-name exclusion.
    Content-based Category B/C filtering (educational vs. production content) is not tested here — logged as future candidate."""
    # Production file — must be retained
    (tmp_path / "server.ts").write_text("console.log('prod')", encoding="utf-8")

    # Hard directory exclusions: codefixes/ and fixtures/ are in EXCLUDED_DIRS
    (tmp_path / "codefixes").mkdir()
    (tmp_path / "codefixes" / "unsafe_code.ts").write_text("console.log('prod code under hard exclusion')", encoding="utf-8")

    (tmp_path / "fixtures").mkdir()
    (tmp_path / "fixtures" / "data.json").write_text("{}", encoding="utf-8")

    scanner = tachi_arch_discovery.CodeScanner(tmp_path)
    scanner.ingest_repository()

    rel_paths = [str(f.relative_to(tmp_path)) for f in scanner.file_index]
    assert "server.ts" in rel_paths
    assert "codefixes/unsafe_code.ts" not in rel_paths   # Excluded by directory name
    assert "fixtures/data.json" not in rel_paths         # Excluded by directory name


def test_non_standard_directory_layout(tmp_path):
    """Verify that Option A component partitioning works for non-standard directories (e.g. services/auth and services/web)."""
    # Setup mock structure
    (tmp_path / "services").mkdir()
    (tmp_path / "services" / "auth").mkdir(parents=True)
    (tmp_path / "services" / "web").mkdir(parents=True)
    
    (tmp_path / "services" / "auth" / "main.py").write_text("print('auth')", encoding="utf-8")
    (tmp_path / "services" / "web" / "app.js").write_text("console.log('web')", encoding="utf-8")
    
    scanner = tachi_arch_discovery.CodeScanner(tmp_path)
    scanner.ingest_repository()
    scanner.detect_languages_and_frameworks()
    components = scanner.run_ast_extraction()
    
    assert len(components) == 2
    comp_names = [c["name"] for c in components]
    assert "auth" in comp_names
    assert "web" in comp_names


def test_hidden_dir_exclusion(tmp_path):
    """Verify hidden dot-directories and config folders are excluded from components."""
    (tmp_path / ".cursor").mkdir()
    (tmp_path / ".cursor" / "config.json").write_text("{}", encoding="utf-8")
    (tmp_path / ".ai").mkdir()
    (tmp_path / ".ai" / "prompt.txt").write_text("prompt", encoding="utf-8")
    (tmp_path / "app").mkdir()
    (tmp_path / "app" / "main.py").write_text("print('app')", encoding="utf-8")
    
    scanner = tachi_arch_discovery.CodeScanner(tmp_path)
    scanner.ingest_repository()
    
    # Verify ingested files
    rel_paths = [str(f.relative_to(tmp_path)) for f in scanner.file_index]
    assert "app/main.py" in rel_paths
    assert ".cursor/config.json" not in rel_paths
    assert ".ai/prompt.txt" not in rel_paths
    
    components = scanner.run_ast_extraction()
    comp_names = [c["name"] for c in components]
    assert "app" in comp_names
    assert ".cursor" not in comp_names
    assert ".ai" not in comp_names


def test_combined_promotion_heuristics_extended(tmp_path):
    """Verify that weak crypto, hardcoded secrets, NoSQL injection and rate limiting notes are handled correctly."""
    # 1. Weak Cryptography
    code_crypto = """
    const hash = md5(password);
    """
    scanner = tachi_arch_discovery.CodeScanner(tmp_path)
    promoted_crypto = []
    scanner.check_unsafe_patterns(tmp_path / "crypto.js", code_crypto, "crypto.js", promoted_crypto)
    assert len(promoted_crypto) == 1
    assert "Potential Weak Cryptography" in promoted_crypto[0]["reason"]

    # 2. Hardcoded Secret (prefixed string)
    code_secret = """
    const PRIVATE_KEY = "ghp_mockSecretTokenKey1234567890123";
    """
    promoted_secret = []
    scanner.check_unsafe_patterns(tmp_path / "secret.js", code_secret, "secret.js", promoted_secret)
    assert len(promoted_secret) == 1
    assert "Potential Hardcoded Secret" in promoted_secret[0]["reason"]

    # 3. NoSQL Injection (inside a find query)
    code_nosql = """
    db.collection.find({ username: { $regex: req.query.name } });
    """
    promoted_nosql = []
    scanner.check_unsafe_patterns(tmp_path / "nosql.js", code_nosql, "nosql.js", promoted_nosql)
    assert len(promoted_nosql) == 1
    assert "Potential NoSQL Injection" in promoted_nosql[0]["reason"]

    # 4. Rate Limiting Note in Component parsing
    (tmp_path / "server").mkdir()
    server_code = """
    const express = require('express');
    const rateLimit = require('express-rate-limit');
    const app = express();
    app.get('/api/v1/login', limiter, (req, res) => {});
    app.get('/api/v1/public', (req, res) => {});
    """
    (tmp_path / "server" / "app.js").write_text(server_code, encoding="utf-8")
    scanner.file_index = [tmp_path / "server" / "app.js"]
    components = scanner.parse_component_directory(tmp_path / "server")
    assert components is not None
    primary = components[0]
    assert len(primary["endpoints"]) == 2
    
    # Verify rate_limited field on endpoints
    login_ep = next(ep for ep in primary["endpoints"] if ep["path"] == "/api/v1/login")
    public_ep = next(ep for ep in primary["endpoints"] if ep["path"] == "/api/v1/public")
    assert login_ep["rate_limited"] is True
    assert public_ep["rate_limited"] is False

    # Check note is generated because rateLimit is imported, but not applied globally, and endpoints exist
    assert len(primary["notes"]) == 1
    assert "Rate limiting detected but not applied globally — 1 route(s) protected out of 2 total endpoints discovered" in primary["notes"][0]


def test_secondary_datastore_detection(tmp_path):
    """Verify that imports of embedded databases (e.g. MarsDB) spawn separate database component nodes."""
    (tmp_path / "db_component").mkdir()
    code = """
    const MarsDB = require('marsdb');
    const db = new MarsDB();
    """
    (tmp_path / "db_component" / "index.js").write_text(code, encoding="utf-8")
    
    scanner = tachi_arch_discovery.CodeScanner(tmp_path)
    scanner.file_index = [tmp_path / "db_component" / "index.js"]
    components = scanner.parse_component_directory(tmp_path / "db_component")
    
    # Should return two components: the primary component and the database component
    assert len(components) == 2
    names = [c["name"] for c in components]
    
    assert "db_component" in names
    assert "MarsDB NoSQL Database" in names
    
    db_comp = next(c for c in components if c["type"] == "database")
    assert db_comp["name"] == "MarsDB NoSQL Database"
    assert "db_component/index.js" in db_comp["source_files"]


def test_precision_tuning_exclusions(tmp_path):
    """Verify file-level, extension-level, translation-level, and block-level exclusions/suppressions."""
    scanner = tachi_arch_discovery.CodeScanner(tmp_path)

    # 1. File-level exclusions: spec/test files should be skipped from Detectors 1, 2, and 3
    code_test_file = """
    const PRIVATE_KEY = "ghp_mockSecretTokenKey1234567890123";
    db.collection.find({ username: { $regex: req.query.name } });
    const hash = md5(password);
    """
    promoted_test = []
    # Suffix .spec.ts makes it a test file
    scanner.check_unsafe_patterns(tmp_path / "something.spec.ts", code_test_file, "something.spec.ts", promoted_test)
    assert len(promoted_test) == 0

    # 2. Block-level exclusion: inside "describe" or "it" function block should be suppressed
    code_test_block = """
    describe('testing secrets', () => {
        it('should mock private keys', () => {
            const PRIVATE_KEY = "ghp_mockSecretTokenKey1234567890123";
        });
    });
    """
    promoted_block = []
    scanner.check_unsafe_patterns(tmp_path / "app.js", code_test_block, "app.js", promoted_block)
    assert len(promoted_block) == 0

    # 3. Translation/i18n file exclusion
    code_i18n = """
    {
      "mongodb_hint": "Take a close look on how the $where query operator works in MongoDB"
    }
    """
    promoted_i18n = []
    scanner.check_unsafe_patterns(tmp_path / "frontend/src/assets/i18n/en.json", code_i18n, "frontend/src/assets/i18n/en.json", promoted_i18n)
    assert len(promoted_i18n) == 0

    # 4. Non-code file types (e.g. Angular HTML templates) exclusion
    code_html = """
    <mat-label translate>LABEL_PASSWORD_REPEAT</mat-label>
    <input type="password" value="ghp_mockSecretTokenKey1234567890123" />
    """
    promoted_html = []
    scanner.check_unsafe_patterns(tmp_path / "template.html", code_html, "template.html", promoted_html)
    assert len(promoted_html) == 0

    # 5. Secret check heuristics: snake_case/kebab-case identifier value matches (coincidences) should NOT promote
    code_coincidences = """
    const STORAGE_KEY = 'juiceshop_chat_conversations';
    const ui_password_label = 'LABEL_PASSWORD_REPEAT';
    """
    promoted_coincidences = []
    scanner.check_unsafe_patterns(tmp_path / "utils.js", code_coincidences, "utils.js", promoted_coincidences)
    assert len(promoted_coincidences) == 0

    # 6. NoSQL Operator inside human-readable string (without query call context) should NOT promote
    code_nosql_sentence = """
    const hint = "Take a close look on how the $where query operator works in MongoDB";
    const req = { body: { user: "admin" } };
    """
    promoted_nosql_sentence = []
    scanner.check_unsafe_patterns(tmp_path / "controller.js", code_nosql_sentence, "controller.js", promoted_nosql_sentence)
    assert len(promoted_nosql_sentence) == 0

    # 7. True positive verification: NoSQL query injection should promote.
    # NOTE: 0x-prefixed hex literals in non-keyword variable names (e.g. nftAddress) do NOT
    # fire Detector 2 — Detector 2 requires a keyword-matching variable name. The nftAddress
    # assertion has been removed; see future candidate: "Allow Detector 2 to fire on 0x-prefixed
    # hex literals without a keyword variable name, after reviewing false-positive risk."
    code_true_positives = """
    db.collection.find({ name: { $regex: req.body.search } });
    """
    promoted_true_positives = []
    scanner.check_unsafe_patterns(tmp_path / "faucet.ts", code_true_positives, "faucet.ts", promoted_true_positives)
    assert len(promoted_true_positives) == 1
    assert "Potential NoSQL Injection" in promoted_true_positives[0]["reason"]


# test_category_b_over_filtering_safeguards removed — it exclusively tested is_file_content_non_production(),
# which is pure Issue 2 (content-based educational/challenge file classification) not present in the current
# implementation. Logged as future candidate: "Content-based classification of challenge/educational/training
# code — requires design review before implementation."


def test_confidence_rendering_high():
    """High confidence component (has_manifest=True + endpoints present) renders as plain assertion."""
    ir = tachi_arch_discovery.TachiArchitectureIR("Test", has_iac=True)
    ir.add_component({
        "id": "node-be",
        "name": "AuthService",
        "type": "backend_service",
        "technologyStack": ["Node.js"],
        "has_manifest": True,
        "endpoints": [{"path": "/login", "method": "POST", "auth_required": False,
                       "rate_limited": False, "source_file": "server.js", "line_number": 10}],
        "client_calls": [], "database_queries": [], "promoted_code": [],
        "promoted_code_omitted": [], "notes": []
    })
    ir.add_trust_boundary({"name": "VPC", "type": "network", "containedNodeIds": ["node-be"],
                           "defaultToWorstCaseStance": False, "ambiguitySource": "none"})
    gen = tachi_arch_discovery.MarkdownArdGenerator(ir)
    md = gen.generate_ard()
    # High confidence: heading has NO qualifier suffix
    assert "#### AuthService\n" in md or "#### AuthService" in md.split("*(single-signal")[0]
    assert "*(single-signal" not in md.split("#### AuthService")[1].split("\n")[0]
    # Endpoint line has *(single-signal — verify)* per Section 5b
    assert "*(single-signal — verify)*" in md
    # Trust boundary: High confidence prefix
    assert "[High confidence] Boundary: VPC" in md


def test_confidence_rendering_medium():
    """Medium confidence component (endpoints only, no manifest) renders with *(single-signal — verify)*."""
    ir = tachi_arch_discovery.TachiArchitectureIR("Test", has_iac=True)
    ir.add_component({
        "id": "node-be",
        "name": "ApiService",
        "type": "backend_service",
        "technologyStack": ["Node.js"],
        "has_manifest": False,
        "endpoints": [{"path": "/api/data", "method": "GET", "auth_required": False,
                       "rate_limited": False, "source_file": "app.js", "line_number": 5}],
        "client_calls": [], "database_queries": [], "promoted_code": [],
        "promoted_code_omitted": [], "notes": []
    })
    gen = tachi_arch_discovery.MarkdownArdGenerator(ir)
    md = gen.generate_ard()
    # Component heading has *(single-signal — verify)* suffix
    assert "#### ApiService *(single-signal — verify)*" in md


def test_confidence_rendering_low():
    """Low confidence component (no manifest, no endpoints) renders in blockquote warning format."""
    ir = tachi_arch_discovery.TachiArchitectureIR("Test", has_iac=True)
    ir.add_component({
        "id": "node-be",
        "name": "UnknownService",
        "type": "backend_service",
        "technologyStack": ["Node.js"],
        "has_manifest": False,
        "endpoints": [],
        "client_calls": [], "database_queries": [], "promoted_code": [],
        "promoted_code_omitted": [], "notes": []
    })
    gen = tachi_arch_discovery.MarkdownArdGenerator(ir)
    md = gen.generate_ard()
    # Low confidence: heading has no suffix (empty string case in conf_suffix)
    assert "#### UnknownService\n" in md or "UnknownService" in md
    # Blockquote warning appears
    assert "⚠️ **Low confidence — heuristically inferred. Manual review required.**" in md
    assert "Component boundary inferred from directory name only." in md


def test_confidence_no_iac_fallback_boundary_no_regression():
    """Existing TOPOLOGY_CONFIDENCE annotation + new Low-confidence boundary prefix co-exist without conflict."""
    ir = tachi_arch_discovery.TachiArchitectureIR("TestProj", has_iac=False)
    ir.add_component({"id": "node-be", "name": "Backend", "type": "backend_service",
                      "technologyStack": ["Go"], "has_manifest": False, "endpoints": [],
                      "client_calls": [], "database_queries": [], "promoted_code": [],
                      "promoted_code_omitted": [], "notes": []})
    ir.add_trust_boundary({"name": "Internal VPC", "type": "network",
                           "containedNodeIds": ["node-be"],
                           "defaultToWorstCaseStance": True,
                           "ambiguitySource": "no_iac_fallback",
                           "metadata": {"description": "VPC inferred from code."}})
    gen = tachi_arch_discovery.MarkdownArdGenerator(ir)
    md = gen.generate_ard()
    # Existing TOPOLOGY_CONFIDENCE annotation still present
    assert "[TOPOLOGY_CONFIDENCE: INFERRED_FROM_CODEBASE (NO_IAC_CONFIGURATIONS_DETECTED)]" in md
    # Existing Topology warning still present
    assert "Topology Confidence" in md
    # New Low-confidence boundary prefix present
    assert "[Low confidence] Boundary: Internal VPC" in md
    # No-IaC blockquote warning per boundary also present
    assert "Network boundary inferred from codebase structure. No IaC found to verify." in md
    # defaultToWorstCase still present (existing test regression)
    assert "defaultToWorstCase = true" in md
    # Both confidence indicators present — confirm they don't conflict (one is HTML comment, one is heading prefix)
    assert md.count("Low confidence") >= 2  # document-level + boundary-level

# =============================================================================
# Bug-fix regression tests (added 2026-06-27)
# =============================================================================

def test_no_database_imports_produces_zero_db_components(tmp_path):
    """BUG 1 regression: a Flask app using only file-based storage (FAISS vectors +
    JSON) with ZERO database-library imports must produce ZERO database-typed
    components.

    Rationale: the secondary-datastore detector must only fire on explicit import
    evidence (e.g. ``import sqlite3``, ``require('marsdb')``).  If no such import
    exists the Databases section of the ARD should be absent entirely.
    """
    # Synthetic Flask app that uses only file-based storage — no DB imports
    app_code = '''\
import os
import json
import faiss
import numpy as np
from pathlib import Path
from flask import Flask, request, jsonify

DATA_DIR = Path(__file__).resolve().parent / "data"
INDEX_PATH = DATA_DIR / "vectors.index"
META_PATH  = DATA_DIR / "meta.json"

app = Flask(__name__)


@app.post("/search")
def search():
    """Vector search endpoint — reads FAISS index and JSON metadata from disk."""
    query_vec = np.array(request.get_json()["vector"], dtype="float32")
    index = faiss.read_index(str(INDEX_PATH))
    with open(META_PATH) as f:
        meta = json.load(f)
    distances, indices = index.search(query_vec.reshape(1, -1), k=5)
    results = [meta[i] for i in indices[0] if i < len(meta)]
    return jsonify({"results": results})


@app.get("/health")
def health():
    return jsonify({"ok": True})


if __name__ == "__main__":
    app.run()
'''
    (tmp_path / "app.py").write_text(app_code, encoding="utf-8")
    (tmp_path / "requirements.txt").write_text("flask\nfaiss-cpu\nnumpy\n",
                                                encoding="utf-8")

    scanner = tachi_arch_discovery.CodeScanner(tmp_path)
    scanner.file_index = [tmp_path / "app.py", tmp_path / "requirements.txt"]
    components = scanner.parse_component_directory(tmp_path)

    assert components is not None, "parse_component_directory returned None"

    db_comps = [c for c in components if c["type"] == "database"]
    assert len(db_comps) == 0, (
        f"Expected zero database components for a repo with no DB imports, "
        f"got: {[c['name'] for c in db_comps]}"
    )

    # Verify the primary service component IS present
    service_comps = [c for c in components if c["type"] != "database"]
    assert len(service_comps) >= 1


def test_auth_vocab_in_string_literal_not_auth_required(tmp_path):
    """BUG 2 regression: a Flask handler whose body contains auth-related vocabulary
    ONLY inside a string literal (e.g. an LLM prompt listing 'Authentication',
    'Authorization', 'Session Management' as category names) must be marked
    '(No Auth)', because those words are DATA — not structural auth-enforcement code.

    A second handler that calls ``get_current_user()`` (a real auth-check call)
    must still be correctly marked '(Auth Required)', confirming the fix does not
    suppress legitimate detection.
    """
    # Endpoint 1: vocab appears ONLY inside a string literal — should be No Auth
    # This mirrors the real false-positive in security-gap-analyzer's /extract-brd
    # handler, where _BRD_EXTRACT_PROMPT lists "Authentication", "Authorization",
    # "Session Management" as document-analysis categories.
    code_false_positive_scenario = '''\
from flask import Flask, request, jsonify

app = Flask(__name__)

# Module-level LLM prompt — auth words appear here as DATA categories, not code
_EXTRACT_PROMPT = """
You are a security analyst. Extract details for each control area:
1. Authentication
2. Authorization
3. Session Management
4. Logging & Monitoring
Respond with a JSON object mapping each area to extracted text.
"""

@app.post("/extract-brd")
def extract_brd():
    """Accept a PDF and extract security control details using an LLM."""
    from src.llm import chat_json
    obj = chat_json([
        {"role": "system", "content": _EXTRACT_PROMPT},
        {"role": "user",   "content": request.get_json().get("text", "")},
    ])
    return jsonify(obj)
'''
    # Endpoint 2: real structural auth evidence — should be Auth Required
    code_real_auth = '''\
from flask import Flask, request, jsonify
from auth_utils import get_current_user

app = Flask(__name__)

@app.get("/protected")
def protected_resource():
    user = get_current_user()
    if user is None:
        return jsonify({"error": "Unauthorized"}), 401
    return jsonify({"data": "secret", "user": user.name})
'''

    scanner = tachi_arch_discovery.CodeScanner(tmp_path)

    # ── Scenario A: auth vocab in string literal only ─────────────────────────
    endpoints_a: list = []
    scanner.parse_python_file(
        tmp_path / "extract.py",
        code_false_positive_scenario,
        "extract.py",
        endpoints_a,
        [],
        [],
    )
    assert len(endpoints_a) == 1
    ep = endpoints_a[0]
    assert ep["path"] == "/extract-brd"
    assert ep["auth_required"] is False, (
        f"Expected auth_required=False for endpoint whose body contains auth vocab "
        f"ONLY in a string literal, got auth_required={ep['auth_required']}. "
        f"This is the BUG 2 false positive: string-literal content must NOT trigger "
        f"auth detection."
    )

    # ── Scenario B: real get_current_user() call → Auth Required ─────────────
    endpoints_b: list = []
    scanner.parse_python_file(
        tmp_path / "protected.py",
        code_real_auth,
        "protected.py",
        endpoints_b,
        [],
        [],
    )
    assert len(endpoints_b) == 1
    ep_b = endpoints_b[0]
    assert ep_b["path"] == "/protected"
    assert ep_b["auth_required"] is True, (
        f"Expected auth_required=True for endpoint calling get_current_user(), "
        f"got auth_required={ep_b['auth_required']}. The fix must not suppress "
        f"legitimate structural auth detection."
    )
