# Phase 3 Delivery Report: Automated Architecture Discovery Pipeline

This report details the implementation of the Phase 3 objective: **Repository Ingestion -> Language Detection -> AST/Heuristic Extraction -> Graph IR Generation -> Generated ARD** pipeline.

---

## 1. Files Changed / Added

The following files were added or modified in the repository:

*   **`scripts/tachi_arch_discovery.py`** [NEW]
    *   The primary discovery tool. Implements the entire five-stage pipeline: walks the codebase under ingestion policies, detects languages and framework configurations, parses route/endpoint definitions and outbound calls via AST/regex, links data flows, maps trust boundaries, and renders the compliant Markdown ARD.
    *   *Note*: A minor modification was made to check both `ast.FunctionDef` and `ast.AsyncFunctionDef` nodes to support asynchronous endpoint handlers (e.g., FastAPI routes).
*   **`tests/scripts/test_tachi_arch_discovery.py`** [NEW]
    *   A comprehensive unit test suite containing 8 distinct tests validating repository crawler filtering, language/framework detection, language-specific AST and regex extractors (Python/FastAPI, JS/Express, Go/Gin), the Combined Promotion Heuristic (SQLi/RCE), trust boundary mapping with no-IaC worst-case fallback, and final Markdown compilation.

---

## 2. Pipeline Structure

All five pipeline stages are fully implemented within the executable script `scripts/tachi_arch_discovery.py`:

1.  **Repository Ingestion**: Implemented in `CodeScanner.ingest_repository`. Walks the target directory recursively, filtering directories matching `EXCLUDED_DIRS` (e.g., `.venv`, `node_modules`, `tests`) and file extensions matching `EXCLUDED_EXTS` (e.g., binary formats, media assets).
2.  **Language Detection**: Implemented in `CodeScanner.detect_languages_and_frameworks`. Inspects file suffixes (`.py`, `.js`, `.ts`, `.go`, etc.) and reads manifests (`package.json`, `requirements.txt`, `go.mod`) to dynamically populate `detected_languages` and `detected_frameworks`.
3.  **AST & Heuristic Extraction**: Implemented in `CodeScanner.run_ast_extraction` and language-specific methods (`parse_python_file`, `parse_js_ts_file`, `parse_go_file`). Performs node parsing on source files to extract exposed routes, outbound client calls, and database query executions.
4.  **Architecture Graph Generation**: Implemented in `TachiArchitectureIR` (schema structure) and `ArchitectureGraphLinker`. Integrates component-level metadata, performs path-matching between outbound client calls and route paths to construct data flow edges, and maps network zones.
5.  **Generated ARD Rendering**: Implemented in `MarkdownArdGenerator.generate_ard`. Translates the generated in-memory graph IR into a structured Markdown ARD conforming to the existing `<architecture-input>` specification.

---

## 3. IR Schema Conformance

The in-memory and output JSON matches the approved IR Specification exactly:
*   **Schema version**: `"1.0"`.
*   **Component Representation**: Emits components with proper `id`, `name`, `type` (`frontend`, `backend_service`, etc.), `technologyStack`, `source_files`, `endpoints`, `client_calls`, `database_queries`, and `promoted_code`.
*   **Trust Boundaries**: Emits trust boundaries with `id`, `name`, `type` (`network`, `authentication`), `containedNodeIds`, `defaultToWorstCaseStance` (boolean), and `ambiguitySource` (`none` or `no_iac_fallback`).
*   **Data Flows**: Emits flows with `id`, `source_id`, `target_id`, `protocol`, `data_description`, `source_file`, and `line_number`.
*   **Discovery Source Tracking**: Endpoints, client calls, database queries, and data flows record the defining `source_file` and `line_number` to trace back to code.

*Deviations/Omissions*: The `infrastructure` object is present in the schema but is left empty (ports, environments) since scanning code ASTs does not retrieve runtime container metrics.

---

## 4. Constraint Compliance

*   **`scripts/tachi_llm_client.py`**: **NOT modified** (retains original structure).
*   **Orchestrator prompt file (`agents/orchestrator.md`)**: **NOT modified**.
*   **Agent prompt files**: **NOT modified** (all STRIDE, LLM, and AG prompt files remain untouched).

---

## 5. Combined Promotion Heuristic

Implemented in `CodeScanner.check_unsafe_patterns`. Inspects the source lines of every scanned file against `UNSAFE_SQL_PATTERNS` (e.g., dynamic concatenations inside `SELECT` strings) and `UNSAFE_EXEC_PATTERNS` (e.g., `subprocess.run(..., shell=True)` with string formatting).

### Example of File Triggering Promotion
When a mock endpoint `temp_test_promo/main.py` containing an unsafe SQL concatenation was analyzed:
```python
from fastapi import APIRouter
router = APIRouter()

@router.get("/api/v1/user/{user_id}")
async def get_user(user_id: str):
    query = "SELECT * FROM users WHERE id = '" + user_id + "'"
    db.execute(query)
    return {"status": "ok"}
```
It matched `UNSAFE_SQL_PATTERNS[0]`, promoting the file context directly into the ARD under its component section:
```markdown
> [!WARNING]
> **Security Review Promoted Source Snippet**:
> Reason: *Potential SQL Injection: Dynamic concatenation in query construction at line 6*
> ```python
> @router.get("/api/v1/user/{user_id}")
> async def get_user(user_id: str):
>     query = "SELECT * FROM users WHERE id = '" + user_id + "'"
>     db.execute(query)
>     return {"status": "ok"}
> ```
```

### Example of File Staying Summarized
For a clean file like `stacks/fastapi-react/scaffold/backend/app/main.py`, which only sets up FastAPI routing:
```python
def create_app() -> FastAPI:
    app = FastAPI(title="App", version="0.1.0", lifespan=lifespan)
    register_middleware(app)
    app.include_router(api_router, prefix="/api/v1")
    @app.get("/health")
    async def health_check() -> dict[str, str]:
        return {"status": "ok"}
    return app
```
No promotion rules matched, so it stayed summarized. Only its route endpoint was registered:
```markdown
* **Exposed API Endpoints**:
  - `GET /health` (No Auth) [File: `backend/app/main.py:35`]
```

---

## 6. No-IaC Fallback & Framework-Drift Handling

Implemented according to Phase 2 GAP 2 decisions:
*   When IaC files (`Dockerfile`, `docker-compose.yml`, `.tf` files) are detected in the repository, `has_iac` is set to `True`, trust boundaries default to `defaultToWorstCase = false`, and `ambiguitySource` is `"none"`.
*   When no IaC files are detected, `has_iac` is `False`. The tool automatically:
    1.  Prepends the exact `TOPOLOGY_CONFIDENCE` annotation at the top of the ARD:
        `<!-- [TOPOLOGY_CONFIDENCE: INFERRED_FROM_CODEBASE (NO_IAC_CONFIGURATIONS_DETECTED)] -->`
    2.  Appends the exact `[AMBIGUITY WARNING]` callout:
        `> [!WARNING]`
        `> **Topology Confidence**: Inferred from codebase due to missing IaC descriptors. Defaulting to worst-case untrusted network stances.`
    3.  Sets the trust boundary stance to:
        `defaultToWorstCase = true` (Source: `no_iac_fallback`)

---

## 7. Generated ARD Output

Below is a complete, real Generated ARD produced by running `scripts/tachi_arch_discovery.py` on the `stacks/fastapi-react/scaffold/backend` sub-directory (which has no IaC descriptors):

```markdown
<!-- [TOPOLOGY_CONFIDENCE: INFERRED_FROM_CODEBASE (NO_IAC_CONFIGURATIONS_DETECTED)] -->
> [!WARNING]
> **Topology Confidence**: Inferred from codebase due to missing IaC descriptors. Defaulting to worst-case untrusted network stances.

# System Architecture Overview

## 1. Components

### app (Type: `backend_service`)
* **Technology Stack**: Python
* **Exposed API Endpoints**:
  - `GET /health` (No Auth) [File: `app/main.py:35`]
### alembic (Type: `backend_service`)
* **Technology Stack**: Python

## 2. Trust Boundaries

### Boundary: External User Access Zone (Type: `network`)
* **Contained Components**: 
* **Stance Policy**: `defaultToWorstCase = false` (Source: `none`)

### Boundary: Internal Service VPC Zone (Type: `network`)
* **Contained Components**: app, alembic
* **Stance Policy**: `defaultToWorstCase = true` (Source: `no_iac_fallback`)
* **Details**: VPC boundaries inferred from code port bindings (no IaC found). Defaulting to worst-case untrusted network topology.

## 3. Data Flows

*No data flows could be linked statically between client calls and endpoint APIs.*
```

---

## 8. One-Time Confidence Sanity Check

> [!IMPORTANT]
> **Orchestrator Sanity Check Status**: The live API request to run this generated ARD through the unmodified orchestrator **has not yet been executed** due to a lack of LLM provider API credentials in the environment. Specifically, there is no `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, or `OPENAI_API_KEY` exported in the shell environment.
>
> Once API keys are exported or supplied to the environment, a single run of `scripts/tachi_llm_client.py` using `agents/orchestrator.md` as the system prompt can be executed to sanity check how the agent harness reasons over the `defaultToWorstCase = true` and `[TOPOLOGY_CONFIDENCE]` annotations.

---

## 9. Known Gaps or Deviations

*   **Static Endpoint Call Matching**: Path matching between client calls (e.g. `axios.get('/api/users')`) and backend endpoints (e.g. `@app.get('/api/users')`) uses basic path segmentation and ignores dynamic parameter formats like nested query variables or string-based base URL prefixes.
*   **Infrastructure Graph details**: The JSON IR schema defines container and port mapping blocks (`infrastructure`) which are currently populated as stub lists since they cannot be statically inferred from pure Python AST or framework routes.
*   **Dynamic Query Construction Blind Spots**: The Combined Promotion Heuristic scanner uses regex pattern matching to identify unsafe SQL construction. It cannot achieve semantic/data-flow coverage. The following dynamic query patterns are **NOT** covered by the current regex heuristic scanner and will **NOT** trigger promotion:
    *   *ORM Method Chaining / Query Builders*: Safe or unsafe ORM method builds (e.g., `db.select().where("id = " + val)`) are not parsed or flagged if they don't use raw query/execute commands or match standard query prefixes.
    *   *Dynamic String Assembly Across Lines*: Multi-statement string construction (e.g., creating a list of conditions and joining them over multiple lines, or appending string fragments conditionally) is not tracked across lines.
    *   *External SQL Templates*: SQL queries loaded dynamically from external `.sql` files, database schema tables, or Jinja templates at runtime cannot be parsed.
    *   *Complex / Indirect Variable Formatting*: String formatting operations that happen far from the database execution sink (e.g. helper functions returning a formatted query string) are not correlated to the database execute call.
*   **Weak Cryptographic Hash Usage Limitations**:
    *   *Detection Strategy*: Scans for case-insensitive occurrences of weak hashing identifiers (`md5`, `sha1`, or `createHash('md5')`/`createHash('sha1')`).
    *   *Proximity Rule*: Employs a $\pm 5$-line search window surrounding the matching line. If any of the case-insensitive keywords (`password`, `passwd`, `pwd`, `hash`, `auth`, `credential`, `login`, `secret`) appear within this window (excluding standard library wrappers like `hashlib`, `createhash`, `create_hash`), it triggers promotion.
    *   *Tradeoff Reasoning*: A $\pm 5$-line window was chosen over a whole-file scope to minimize false positives in files that perform both security-related actions (e.g., reading an auth header) and unrelated hashing (e.g., generating file/caching checksums). A window of $\pm 5$ lines is large enough to capture the variables in the surrounding block, local function definition parameters, or immediately preceding comments, but tight enough to verify local context.
    *   *Expected False Positives*:
        *   Non-security hashing (like calculating file/commit digests or computing key names for cache caches/lookup tables) that happens to be implemented within a function containing security terms in its arguments or comments (e.g., `def cache_user_session(user_id, password_hash)` calling `md5(user_id)`).
        *   Security-relevant code that uses MD5/SHA1 safely (e.g., MD5 used as a non-cryptographic checksum/UID generator inside authentication handlers, or SHA1 used for Git commit hashes in metadata services).
    *   *Known False Negatives*:
        *   Weak hashing algorithms not in the pattern (e.g., MD4, SHA-0, MD2, or legacy ciphers like DES/RC4).
        *   Security-relevant hash calculations where the naming context does not contain any of the listed substrings (e.g., `function register(user, credentials) { return md5(user.sec); }` where no keywords match).
        *   Indirect or dynamic hash instantiation (e.g., `const algo = 'm' + 'd' + '5'; crypto.createHash(algo);`).

*   **Hardcoded Secrets assigned as Literal Values Limitations**:
    *   *Detection Strategy*: Scans for assignments (covering Python `=`, Go `:=`/`=`, and JS/TS `const`/`let`/`var`/type-annotated assignments) where the variable/constant name matches secret substrings (case-insensitive `KEY`, `SECRET`, `TOKEN`, `PRIVATEKEY`, `APIKEY`, `PASSWORD`, `CREDENTIAL`) and the RHS is a single-line quoted literal of length $\ge 6$ (excluding references, function calls, process environment retrievals, or config/settings lookups).
    *   *Proximity Rule*: Same-line check. Only matching lines containing both the variable name and the direct literal assignment are evaluated.
    *   *Tradeoff Reasoning*: Same-line constraint is chosen because variable assignment is a localized syntactic construct in almost all mainstream programming languages. Spanning multi-line checks would drastically increase false positives (e.g., matching a variable name on one line and a string literal on another unrelated line).
    *   *Expected False Positives*:
        *   Hardcoded placeholder or test credentials that pose no threat to production (e.g., `const testApiKey = "placeholder_key"`).
        *   Non-sensitive strings containing keywords (e.g., `const requestToken = "completed"` or `const signupPasswordLabel = "Password"`).
    *   *Known False Negatives*:
        *   Secrets of length less than 6 characters (e.g., `db_password = "123"`).
        *   Multi-line string literals (e.g., multiline PEM keys defined using Python triple quotes `"""` or JS/Go multiline backtick strings when the closing quote is on a separate line).
        *   Indirect assignments where the secret is stored in an array, object, or variable first, and then assigned later (e.g., `const keys = ["sk_live_123"]; const apiKey = keys[0];`).

*   **NoSQL Injection-Prone Query Operators Limitations**:
    *   *Detection Strategy*: Detects MongoDB-style query operators (e.g., `$regex`, `$where`, `$gt`, `$lt`, `$ne`, `$or`, `$and`, `$in`) used as keys/values in query code block syntax.
    *   *Proximity Rule*: Employs a $\pm 5$-line search window around the query operator to identify references to user input objects (e.g., `req.body`, `req.query`, `req.params`, `req.`, `request`, `params`, `c.Param`, `c.Query`, `c.JSON`).
    *   *Tradeoff Reasoning*: A local $\pm 5$-line window was chosen over full-file or data-flow analysis to balance simplicity and accuracy. True data-flow tracking is extremely complex to implement statically across multiple languages. A local $\pm 5$-line window handles common patterns where the request parameter is mapped directly into the database query expression (e.g. `db.find({ name: { $regex: req.query.search } })`).
    *   *Expected False Positives*:
        *   Matches inside configuration files, localization files, documentation, or string datasets (like Juice Shop's `i18n` translation files) that contain text matching the MongoDB operators and request words in close proximity.
        *   Queries that explicitly and safely validate or cast user inputs prior to query execution but contain the raw request parameters within the $\pm 5$-line window.
    *   *Known False Negatives*:
        *   Vulnerable queries where the request parameter is processed, renamed, or extracted into an intermediate variable outside the $\pm 5$-line window (e.g. `const searchVal = req.query.q;` at the top of a long function, followed by `db.find({ field: { $regex: searchVal } })` 10 lines later).
        *   Non-operator NoSQL vulnerabilities, such as when queries are vulnerable to logical injection without using explicit operators (e.g., raw object injection where input is passed as the entire query object: `db.find(req.body)`).
