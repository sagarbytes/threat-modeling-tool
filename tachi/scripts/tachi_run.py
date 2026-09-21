#!/usr/bin/env python3
"""Tachi Unified Run Wrapper Script

Chains architecture discovery (tachi_arch_discovery.py), threat modeling
(orchestrator.md via tachi_llm_client.py), risk scoring (risk-scorer.md via
tachi_llm_client.py), and report generation (threat-report.md via
tachi_llm_client.py) into a single unified entry point.
"""

from __future__ import annotations

import argparse
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

# Setup paths relative to the script location
SCRIPT_DIR = Path(__file__).resolve().parent
TACHI_DIR = SCRIPT_DIR.parent
DEFAULT_OUTPUT_DIR = Path("tachi-output")

# Prompt agent file paths relative to TACHI_DIR
ORCHESTRATOR_AGENT = TACHI_DIR / ".claude/agents/tachi/orchestrator.md"
RISK_SCORER_AGENT = TACHI_DIR / ".claude/agents/tachi/risk-scorer.md"
THREAT_REPORT_AGENT = TACHI_DIR / ".claude/agents/tachi/threat-report.md"

# Executable script paths relative to SCRIPT_DIR
DISCOVERY_SCRIPT = SCRIPT_DIR / "tachi_arch_discovery.py"
LLM_CLIENT_SCRIPT = SCRIPT_DIR / "tachi_llm_client.py"
SARIF_GENERATOR_SCRIPT = SCRIPT_DIR / "generate-threats-sarif.py"
RISK_SARIF_GENERATOR_SCRIPT = SCRIPT_DIR / "generate-risk-scores-sarif.py"
COMBINED_REPORT_SCRIPT = SCRIPT_DIR / "generate_combined_report.py"

# Provider details and default models
PROVIDER_API_KEYS = {
    "anthropic": "ANTHROPIC_API_KEY",
    "openai": "OPENAI_API_KEY",
    "gemini": "GEMINI_API_KEY",
    "azure-openai": "AZURE_OPENAI_API_KEY",
    "openrouter": "OPENROUTER_API_KEY",
    "ollama": "OLLAMA_API_KEY",
    "openai-compatible": "OPENAI_COMPATIBLE_API_KEY",
}

# Providers that use the OpenAI wire format and therefore support a custom base URL.
# anthropic, gemini, and ollama use their own SDKs/protocols — never forward
# OPENAI_BASE_URL to them.
_OPENAI_WIRE_PROVIDERS = {"openai", "openai-compatible", "azure-openai", "openrouter"}

PROVIDER_DEFAULT_MODELS = {
    # Available models on this account (confirmed via /v1/models):
    #   claude-sonnet-4-5-20250929 | claude-sonnet-4-6
    #   claude-opus-4-1-20250805   | claude-opus-4-5-20251101 | claude-opus-4-6 | claude-opus-4-7 | claude-opus-4-8
    #   claude-haiku-4-5-20251001  | claude-fable-5
    "anthropic": "claude-sonnet-4-6",
    "openai": "gpt-4o",
    "gemini": "gemini-1.5-pro",
    "azure-openai": "gpt-4o",
    # OpenRouter model IDs use the format: provider/model-name
    # Valid examples: anthropic/claude-sonnet-4-5, openai/gpt-4o, google/gemini-pro
    "openrouter": "anthropic/claude-sonnet-4-5",
    "ollama": "llama3",
    "openai-compatible": "gpt-4o",
}


def load_env_file() -> None:
    """Load variables from .env file into os.environ if not already present."""
    env_file = TACHI_DIR / ".env"
    if env_file.is_file():
        try:
            with env_file.open("r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith("#"):
                        if "=" in line:
                            key, val = line.split("=", 1)
                            key = key.strip()
                            val = val.strip().strip("'\"")
                            if key and key not in os.environ:
                                os.environ[key] = val
        except Exception as e:
            print(f"Warning: Failed to load .env file: {e}", file=sys.stderr)


def detect_available_providers() -> list[tuple[str, str]]:
    """Detect LLM providers with available API keys in environment."""
    available = []
    # Check for general LLM_API_KEY first as a generic fallback
    has_generic_key = "LLM_API_KEY" in os.environ

    for provider, key_name in PROVIDER_API_KEYS.items():
        # Ollama runs locally, so key is always optional/available
        if provider == "ollama" or key_name in os.environ or has_generic_key:
            available.append((provider, key_name))
    return available


def prompt_user_selection(options: list[str], prompt_msg: str, default: str | None = None) -> str:
    """Prompt the user to select from a list of options."""
    while True:
        display_options = []
        for idx, opt in enumerate(options, 1):
            if opt == default:
                display_options.append(f"{idx}) {opt} (default)")
            else:
                display_options.append(f"{idx}) {opt}")

        print(prompt_msg)
        for opt_str in display_options:
            print(f"  {opt_str}")

        choice = input("Enter number or name: ").strip()
        if not choice and default:
            return default

        # Try to parse index
        try:
            val = int(choice)
            if 1 <= val <= len(options):
                return options[val - 1]
        except ValueError:
            pass

        # Try to match name
        for opt in options:
            if choice.lower() == opt.lower():
                return opt

        print("Invalid selection. Please try again.\n")



def parse_xml_tags(content: str) -> dict[str, str]:
    """Parse output text and extract file paths wrapped in <file path="..."> tags.
    
    Handles both properly closed tags and truncated responses (no closing </file> tag).
    Splits on opening <file path=...> tags and extracts content for each block.
    """
    res = {}
    # Split on opening <file path="..."> tags
    # This approach works even when </file> closing tags are missing (truncated response)
    blocks = re.split(r'<file\s+path="([^"]+)">', content)
    # blocks[0] is content before first tag (ignored)
    # blocks[1], blocks[3], blocks[5], ... are the path captures
    # blocks[2], blocks[4], blocks[6], ... are the content after each path
    i = 1
    while i + 1 < len(blocks):
        path_clean = blocks[i].strip()
        body_raw = blocks[i + 1]
        # Strip closing </file> tag if present
        body_clean = re.sub(r'\s*</file>\s*$', '', body_raw, flags=re.DOTALL).strip()
        if path_clean and body_clean:
            res[path_clean] = body_clean
        i += 2
    return res


def run_command(cmd: list[str], description: str) -> str:
    """Run a system command and return its stdout, failing loudly on error."""
    print(f"\n>>> Running: {description}...")
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print(f"::error::Command failed: {' '.join(cmd)}", file=sys.stderr)
        if res.stdout:
            print(f"Stdout:\n{res.stdout}", file=sys.stderr)
        if res.stderr:
            print(f"Stderr:\n{res.stderr}", file=sys.stderr)
        sys.exit(res.returncode)
    return res.stdout


def main() -> int:
    load_env_file()

    parser = argparse.ArgumentParser(
        description="Unified Tachi Threat Modeling Run Runner."
    )
    group = parser.add_mutually_exclusive_group(required=False)
    group.add_argument(
        "--codebase", "-c",
        help="Path to codebase directory to analyze (runs discovery discovery phase first)"
    )
    group.add_argument(
        "--ard", "-a",
        help="Path to an existing Architecture Reference Document (ARD) markdown file"
    )

    group.add_argument(
        "--url", "-u",
        help="Git repository URL to analyze"
    )

    parser.add_argument("--provider", "-p", help="LLM Provider name")
    parser.add_argument("--model", "-m", help="LLM Model identifier")
    parser.add_argument("--api-key", "-k", help="API Key for the provider (overrides environment)")
    parser.add_argument("--output-dir", "-o", help="Target output directory for threat artifacts")
    parser.add_argument("--yes", "-y", action="store_true", help="Bypass cost confirmation prompt")
    parser.add_argument("--skip-review", action="store_true", help="Bypass ARD review prompt in codebase mode")
    parser.add_argument("--interactive", "-i", action="store_true", help="Force interactive prompts for inputs")
    parser.add_argument("--non-interactive", action="store_true", help="Bypass all prompts and exit on missing fields")
    parser.add_argument("--input-type", choices=["directory", "ard", "url"], help="Type of input source (directory, ARD, or URL)")
    parser.add_argument("--input-path", help="Path or URL to the input source")
    parser.add_argument("--base-url", help="Custom base endpoint URL for LLM calls")
    parser.add_argument("--api-version", help="API version string (Azure OpenAI)")

    args = parser.parse_args()

    # Resolve aliases/alternatives for input settings
    codebase_path = args.codebase
    ard_path = args.ard
    url_path = args.url

    if args.input_type or args.input_path:
        if not args.input_type or not args.input_path:
            print("::error::Both --input-type and --input-path must be specified together.", file=sys.stderr)
            return 1
        if args.codebase or args.ard or args.url:
            print("::error::Cannot combine --input-type/--input-path with --codebase/--ard/--url.", file=sys.stderr)
            return 1
        if args.input_type == "directory":
            codebase_path = args.input_path
        elif args.input_type == "ard":
            ard_path = args.input_path
        elif args.input_type == "url":
            url_path = args.input_path

    temp_clone_dir = None
    if url_path:
        print(f"Cloning repository URL: {url_path} ...")
        temp_clone_dir = tempfile.mkdtemp(prefix="tachi_git_")
        clone_cmd = ["git", "clone", "--depth", "1", url_path, temp_clone_dir]
        try:
            run_command(clone_cmd, f"Git clone '{url_path}'")
        except Exception as e:
            print(f"::error::Failed to clone git repository '{url_path}': {e}", file=sys.stderr)
            shutil.rmtree(temp_clone_dir, ignore_errors=True)
            return 1

        codebase_path = temp_clone_dir

    # Enforce non-interactive validation checks
    if args.non_interactive:
        missing = []
        if not codebase_path and not ard_path:
            missing.append("--codebase/--ard/--url or --input-type/--input-path")
        if not args.provider:
            missing.append("--provider")
        if not args.model:
            missing.append("--model")
        if not args.output_dir:
            missing.append("--output-dir")
        if missing:
            print(f"::error::Missing required flags for non-interactive mode: {', '.join(missing)}", file=sys.stderr)
            if temp_clone_dir:
                shutil.rmtree(temp_clone_dir, ignore_errors=True)
            return 1

    # Determine if we should run interactively
    is_interactive = not args.non_interactive and (
        args.interactive or (not codebase_path and not ard_path and sys.stdin.isatty())
    )

    if not codebase_path and not ard_path and not is_interactive:
        print("::error::Non-interactive execution requires either --codebase, --ard, --url, or --input-path.", file=sys.stderr)
        if temp_clone_dir:
            shutil.rmtree(temp_clone_dir, ignore_errors=True)
        return 1

    # Ensure system prompts exist
    for agent_path in (ORCHESTRATOR_AGENT, RISK_SCORER_AGENT, THREAT_REPORT_AGENT):
        if not agent_path.is_file():
            print(f"::error::Required prompt agent file not found: {agent_path}", file=sys.stderr)
            if temp_clone_dir:
                shutil.rmtree(temp_clone_dir, ignore_errors=True)
            return 1

    # Ensure scripts exist
    for script_path in (DISCOVERY_SCRIPT, LLM_CLIENT_SCRIPT, SARIF_GENERATOR_SCRIPT, RISK_SARIF_GENERATOR_SCRIPT, COMBINED_REPORT_SCRIPT):
        if not script_path.is_file():
            print(f"::error::Required helper script not found: {script_path}", file=sys.stderr)
            if temp_clone_dir:
                shutil.rmtree(temp_clone_dir, ignore_errors=True)
            return 1

    # 1. Resolve Mode & Paths
    scan_mode = None
    target_path = ""

    if is_interactive:
        if codebase_path:
            scan_mode = "codebase"
            target_path = codebase_path
        elif ard_path:
            scan_mode = "ard"
            target_path = ard_path
        else:
            mode_choice = prompt_user_selection(
                ["Codebase (Scan directory)", "ARD (Use existing markdown ARD)", "Git Repository URL"],
                "Select Tachi input mode:",
                "Codebase (Scan directory)"
            )
            if "URL" in mode_choice:
                repo_url = input("Enter Git Repository URL: ").strip()
                if not repo_url:
                    print("URL is required.")
                    return 1
                temp_clone_dir = tempfile.mkdtemp(prefix="tachi_git_")
                clone_cmd = ["git", "clone", "--depth", "1", repo_url, temp_clone_dir]
                run_command(clone_cmd, f"Git clone '{repo_url}'")
                scan_mode = "codebase"
                target_path = temp_clone_dir
            elif "Codebase" in mode_choice:
                scan_mode = "codebase"
                target_path = input("Enter codebase directory path [default: .]: ").strip() or "."
            else:
                scan_mode = "ard"
                while True:
                    target_path = input("Enter existing ARD file path: ").strip()
                    if target_path:
                        break
                    print("Path is required.")

        # Resolve output directory
        if args.output_dir:
            output_dir = Path(args.output_dir)
        else:
            output_dir_str = input(f"Enter output directory [default: {DEFAULT_OUTPUT_DIR}]: ").strip()
            output_dir = Path(output_dir_str) if output_dir_str else DEFAULT_OUTPUT_DIR
    else:
        # Non-interactive mode path resolution
        scan_mode = "codebase" if codebase_path else "ard"
        target_path = codebase_path if codebase_path else ard_path
        output_dir = Path(args.output_dir) if args.output_dir else DEFAULT_OUTPUT_DIR

    # Validate target existence
    target_path_resolved = Path(target_path).resolve()
    if scan_mode == "codebase":
        if not target_path_resolved.is_dir():
            print(f"::error::Target codebase directory does not exist: {target_path}", file=sys.stderr)
            if temp_clone_dir:
                shutil.rmtree(temp_clone_dir, ignore_errors=True)
            return 1
    else:
        if not target_path_resolved.is_file():
            print(f"::error::Existing ARD file does not exist: {target_path}", file=sys.stderr)
            if temp_clone_dir:
                shutil.rmtree(temp_clone_dir, ignore_errors=True)
            return 1

    # 2. Resolve Provider, Model, and API Key
    provider = args.provider
    model = args.model
    api_key = args.api_key

    detected_providers = detect_available_providers()
    detected_names = [p[0] for p in detected_providers]

    if is_interactive:
        # Prompt for provider if not set
        if not provider:
            default_p = "openai"
            if detected_names:
                if "anthropic" in detected_names:
                    default_p = "anthropic"
                else:
                    default_p = detected_names[0]
            
            all_providers = list(PROVIDER_API_KEYS.keys())
            provider = prompt_user_selection(all_providers, "Select LLM Provider:", default_p)

        # Prompt for model if not set
        if not model:
            default_model = PROVIDER_DEFAULT_MODELS.get(provider, "gpt-4o")
            model = input(f"Enter model identifier [default: {default_model}]: ").strip() or default_model

        # Prompt for API key if not set and not in env
        env_key_name = PROVIDER_API_KEYS.get(provider)
        has_env_key = env_key_name in os.environ or "LLM_API_KEY" in os.environ
        if not api_key and provider != "ollama" and not has_env_key:
            api_key = input(f"Enter {env_key_name} (will not be saved to disk): ").strip()
    else:
        # Non-interactive fallback selection
        if not provider:
            if "anthropic" in detected_names:
                provider = "anthropic"
            elif "openai" in detected_names:
                provider = "openai"
            elif detected_names:
                provider = detected_names[0]
            else:
                provider = "openai"  # default hard fallback

        if not model:
            model = PROVIDER_DEFAULT_MODELS.get(provider, "gpt-4o")

    if model:
        model = model.strip().replace(" ", "-").lower()


    # API Key check validation
    env_key_name = PROVIDER_API_KEYS.get(provider)
    resolved_api_key = api_key
    if not resolved_api_key and env_key_name:
        resolved_api_key = os.environ.get(env_key_name) or os.environ.get("LLM_API_KEY")
        # openai-compatible shares the same proxy key as openai in most setups
        if not resolved_api_key and provider == "openai-compatible":
            resolved_api_key = os.environ.get("OPENAI_API_KEY")

    if provider != "ollama" and not resolved_api_key:
        print(f"::error::Missing API Key for provider '{provider}'. Ensure {env_key_name} or LLM_API_KEY is set in environment or .env.", file=sys.stderr)
        return 1

    # 3. Create output directory
    output_dir.mkdir(parents=True, exist_ok=True)
    (output_dir / "attack-trees").mkdir(parents=True, exist_ok=True)

    # 4. Discovery Phase (for codebase mode)
    ard_path = None
    if scan_mode == "codebase":
        ard_path = output_dir / "architecture_discovered.md"
        discovery_cmd = [
            sys.executable,
            str(DISCOVERY_SCRIPT),
            "--target-dir", str(target_path_resolved),
            "--output", str(ard_path)
        ]
        run_command(discovery_cmd, f"Architecture Discovery on '{target_path_resolved}'")

        if not ard_path.is_file() or ard_path.stat().st_size == 0:
            print("::error::Architecture discovery failed to produce a valid ARD.", file=sys.stderr)
            return 1

        print(f"Architecture Reference Document (ARD) generated successfully: {ard_path}")

        # Review prompt
        if is_interactive and not args.skip_review:
            review_resp = input("\nPlease review the generated ARD before proceeding. Do you want to proceed to threat modeling? (y/N): ").strip().lower()
            if review_resp not in ("y", "yes"):
                print(f"Execution stopped. You can find the generated ARD at: {ard_path}")
                return 0
    else:
        # ARD Mode
        ard_path = target_path_resolved
        line_count = 0
        try:
            with ard_path.open("r", encoding="utf-8") as f:
                line_count = sum(1 for _ in f)
        except Exception:
            pass
        print(f"Using existing ARD file: {ard_path} ({ard_path.stat().st_size} bytes, {line_count} lines)")

    # 5. Cost Notice / Confirmation
    if is_interactive and not args.yes:
        cost_notice = (
            f"\n[COST WARNING]\n"
            f"Threat modeling will perform 2 separate LLM API calls using provider '{provider}' and model '{model}':\n"
            f"  1. Threat Orchestration (orchestrator.md) — produces threats.md, threat-report.md, and attack trees\n"
            f"  2. Risk Scoring (risk-scorer.md) — produces risk-scores.md\n"
            f"This can consume a large amount of tokens depending on the size of your architecture.\n"
            f"Do you want to proceed? (y/N): "
        )
        confirm = input(cost_notice).strip().lower()
        if confirm not in ("y", "yes"):
            print("Threat modeling aborted.")
            return 0
    else:
        print(f"\nProceeding with threat modeling using provider '{provider}' and model '{model}' (2 separate LLM calls).")

    # 6. Copy ARD to output directory as architecture.md
    copied_ard_path = output_dir / "architecture.md"
    try:
        shutil.copy2(ard_path, copied_ard_path)
    except Exception as e:
        print(f"::error::Failed to copy ARD to output directory: {e}", file=sys.stderr)
        return 1

    # Read architecture content for orchestration inputs
    try:
        architecture_content = copied_ard_path.read_text(encoding="utf-8")
    except Exception as e:
        print(f"::error::Failed to read architecture.md: {e}", file=sys.stderr)
        return 1

    # Prepare base LLM invocation arguments
    base_client_args = [
        sys.executable,
        str(LLM_CLIENT_SCRIPT),
        "--provider", provider,
        "--model", model,
        "--timeout", "600"
    ]
    if resolved_api_key:
        base_client_args += ["--api-key", resolved_api_key]
    # Only forward a custom base URL to providers that actually use the OpenAI wire
    # format.  OPENAI_BASE_URL must never be sent to the Anthropic / Gemini / Ollama
    # providers — they use their own SDKs and will reject or silently misroute the call.
    if provider in ("openai", "openai-compatible", "azure-openai"):
        base_url_resolved = args.base_url or os.environ.get("OPENAI_BASE_URL") or os.environ.get("OPENAI_API_BASE")
    elif provider == "openrouter":
        base_url_resolved = args.base_url or os.environ.get("OPENROUTER_BASE_URL") or None
    else:
        # For non-OpenAI-wire providers only honour an explicit --base-url CLI flag;
        # never pick it up from OPENAI_* environment variables.
        base_url_resolved = args.base_url or None
    if base_url_resolved:
        base_client_args += ["--base-url", base_url_resolved]
    if args.api_version:
        base_client_args += ["--api-version", args.api_version]

    today = datetime.date.today().isoformat()
    run_id = datetime.datetime.now().strftime("%Y-%m-%dT%H-%M-%S")

    # --------------------------------------------------------------------------
    # Call 1: Threat Orchestration (orchestrator.md)
    # --------------------------------------------------------------------------
    temp_orchestrator_user = output_dir / "temp_orchestrator_user_prompt.txt"
    raw_threats_output = output_dir / "raw_threats_output.txt"

    orchestrator_instructions = f"""You are the Tachi Orchestrator Agent.
Please analyze the following architecture description and generate the threat model artifacts.

Because this is a zero-dependency headless invocation, you must output threats.md, threats.sarif, and threat-report.md in a single response, along with any required attack tree files in the format `<file path="attack-trees/{{finding-id}}.md">`.
Please wrap the content of each file in XML-style tags as shown below. Do not wrap the whole response in any additional markdown code blocks.
CRITICAL REQUIREMENT: DO NOT output any preamble, introductory narrative, or chain-of-thought analysis. You MUST start your response immediately with <file path="threats.md">.

CRITICAL REQUIREMENT: For threats.md, do NOT use lists or text bullet-points for threat findings. You MUST use markdown tables exactly as defined in the template below. The headings must match the template exactly so that automated scripts can parse them.

CRITICAL REQUIREMENT: FORCE EVIDENCE-GROUNDED FINDINGS & PROMOTED FINDINGS INVENTORY
The input architecture description document contains a "## 5. Promoted Findings" section listing specific, evidence-backed code-level findings with file paths and line numbers. These are NOT optional background context — they are primary evidence that MUST be incorporated into the STRIDE analysis.

To ensure complete coverage and prevent dropping or skipping any findings, you MUST follow this mechanical/structural inventory and mapping process:

1. Inventory Counting: BEFORE writing any STRIDE or AI threat table, you MUST first produce an explicit inventory list by scanning the entire "## 5. Promoted Findings" section of the input document from top to bottom. Count the exact total number of distinct promoted findings present in the input. You must not skip or stop scanning before the end of the section. This calculated number of distinct findings is your TOTAL.
2. Produce a "## 0. Promoted Findings Inventory" section at the very beginning of threats.md (placed before "## 1. System Overview").
3. Enumerate Every Finding: In this section, write an explicit inventory list containing exactly one line per distinct Promoted Finding in the following format:
   `[Finding N of TOTAL] <file>:<line> — <one-line description> — Assigned to STRIDE category: <category>`
   (where TOTAL is the total count you calculated in Step 1, and N goes from 1 to TOTAL sequentially. You must list EVERY single finding from all components across the entire document. Do not stop listing or truncate the list under any circumstances).
4. Table Checklist mapping: Every single line in this inventory MUST correspond to exactly one STRIDE or AI threat table entry in Section 3 or 4. The inventory functions as a checklist that you must satisfy. For example, if your inventory has 20 findings, your tables in Section 3 and 4 MUST have 20 rows in total, with each row citing its corresponding finding ID and specific file/line. DO NOT silently skip or merge multiple distinct findings into a single table entry. If multiple findings are of the same vulnerability type/class in different files or lines, they must result in separate STRIDE table entries, each citing their own specific file and line.
5. Allowance for False Positives: Obvious false-positive-looking promoted snippets (e.g. a checksum/hash utility unrelated to authentication, or a log-message string concatenation) MUST still be listed in the inventory and assigned to a category. However, in the STRIDE table, they MAY be assigned a Low or Note-level risk rating with a brief justification in the threat/mitigation columns rather than being forced into an inflated finding. Completeness means every single finding from the input is accounted for and dispositioned, not that every finding must be rated High or Critical regardless of actual relevance. Do not manufacture false urgency, but do not drop or ignore any findings.
6. Grounding STRIDE/AI Threats: Ground each corresponding table entry in the specific evidence, citing the exact file path and line number in the Threat and/or Mitigation columns.
7. Populate the "Affected Assets" table with meaningful values (e.g., [credentials], [pii], [database], [user_sessions]) for all evidence-grounded findings rather than defaulting to an empty list [].
   - You MUST include the '## Affected Assets' section at the very end of threats.md, listing every single finding ID. DO NOT skip, truncate, or omit the '## Affected Assets' table under any circumstances.
   - If you are at risk of running out of available output length before completing all required sections, prioritize in this order:
     1. HIGHEST PRIORITY — never truncate: the '## 0. Promoted Findings Inventory' section must always be complete, listing every finding.
     2. HIGH PRIORITY — never truncate: STRIDE/AI table rows mapping each inventory item to a category; keep Mitigation text concise (1 sentence) if space is limited, but do not omit a row.
     3. MEDIUM PRIORITY — may shorten if needed: threat-report.md's narrative prose sections (Executive Summary, Cross-Cutting Themes) — keep these brief rather than detailed if space is constrained.
     4. LOWEST PRIORITY — may simplify if needed: attack tree Mermaid diagrams — use simpler, shorter node chains (3-4 steps) rather than elaborate multi-branch trees if space is constrained, but still produce one per Critical/High finding.

#### Example of "## 0. Promoted Findings Inventory" Section structure:

## 0. Promoted Findings Inventory
[Finding 1 of 3] routes/trackOrder.ts:18 — NoSQL injection vulnerability — Assigned to STRIDE category: Tampering
[Finding 2 of 3] lib/insecurity.ts:23 — Hardcoded RSA private key — Assigned to STRIDE category: Information Disclosure
[Finding 3 of 3] Gruntfile.js:78 — Unrelated MD5 checksum calculation (False Positive) — Assigned to STRIDE category: Information Disclosure

#### Example of Unacceptable (Generic) vs. Acceptable (Evidence-Grounded) Threats:

* UNACCEPTABLE (Generic description, no file/line reference, no specific impact):
| ID | Status | Component | MAESTRO Layer | Agentic Pattern | Threat | Likelihood | Impact | Risk Level | Mitigation |
|----|--------|-----------|---------------|-----------------|--------|------------|--------|------------|------------|
| T-1 | open | backend | API | - | Unauthorized database alteration | Medium | High | High | Implement validation. |

* ACCEPTABLE (Grounded in a Promoted Finding with specific file path, line number, and mitigation):
| ID | Status | Component | MAESTRO Layer | Agentic Pattern | Threat | Likelihood | Impact | Risk Level | Mitigation |
|----|--------|-----------|---------------|-----------------|--------|------------|--------|------------|------------|
| T-1 | open | routes | API | - | Potential NoSQL Injection: Unsanitized input used with MongoDB operator in routes/trackOrder.ts:18 allows attackers to alter database queries. | High | Critical | Critical | Sanitize input parameters or use parameter binding instead of string concatenation in routes/trackOrder.ts:18. |

<file path="threats.md">
---
schema_version: "1.4"
date: "{today}"
input_format: "Free-text"
classification: "confidential"
run_id: "{run_id}"
baseline:
  source: null
  date: null
  finding_count: null
  run_id: null
coverage_gate:
  status: "pass"
  gaps: []
---

## 0. Promoted Findings Inventory
[Explicit inventory list of all Promoted Findings in the "[Finding N of TOTAL] <file>:<line> — <one-line description> — Assigned to STRIDE/AI category: <category>" format exactly]

## 1. System Overview

### Components
| Component | Type | MAESTRO Layer | Description |
|-----------|------|---------------|-------------|
[List all components here]

### Data Flows
| Source | Destination | Data | Protocol |
|--------|-------------|------|----------|
[List all data flows here if any, otherwise leave table empty]

### Technologies
| Category | Technology | Version (if known) |
|----------|------------|--------------------|
[List all technologies here]

## 2. Trust Boundaries

### Trust Zones
| Zone | Trust Level | Components |
|------|-------------|------------|
[List trust zones here]

### Boundary Crossings
| Crossing | From Zone | To Zone | Components | Controls |
|----------|-----------|---------|------------|----------|
[List boundary crossings if any, otherwise leave table empty]

## 3. STRIDE Threat Tables

### 3.1 Spoofing (S)
| ID | Status | Component | MAESTRO Layer | Agentic Pattern | Threat | Likelihood | Impact | Risk Level | Mitigation |
|----|--------|-----------|---------------|-----------------|--------|------------|--------|------------|------------|
[List Spoofing findings here using S-1, S-2, etc. format]

### 3.2 Tampering (T)
| ID | Status | Component | MAESTRO Layer | Agentic Pattern | Threat | Likelihood | Impact | Risk Level | Mitigation |
|----|--------|-----------|---------------|-----------------|--------|------------|--------|------------|------------|
[List Tampering findings here using T-1, T-2, etc. format]

### 3.3 Repudiation (R)
| ID | Status | Component | MAESTRO Layer | Agentic Pattern | Threat | Likelihood | Impact | Risk Level | Mitigation |
|----|--------|-----------|---------------|-----------------|--------|------------|--------|------------|------------|
[List Repudiation findings here using R-1, R-2, etc. format]

### 3.4 Information Disclosure (I)
| ID | Status | Component | MAESTRO Layer | Agentic Pattern | Threat | Likelihood | Impact | Risk Level | Mitigation |
|----|--------|-----------|---------------|-----------------|--------|------------|--------|------------|------------|
[List Information Disclosure findings here using I-1, I-2, etc. format]

### 3.5 Denial of Service (D)
| ID | Status | Component | MAESTRO Layer | Agentic Pattern | Threat | Likelihood | Impact | Risk Level | Mitigation |
|----|--------|-----------|---------------|-----------------|--------|------------|--------|------------|------------|
[List Denial of Service findings here using D-1, D-2, etc. format]

### 3.6 Elevation of Privilege (E)
| ID | Status | Component | MAESTRO Layer | Agentic Pattern | Threat | Likelihood | Impact | Risk Level | Mitigation |
|----|--------|-----------|---------------|-----------------|--------|------------|--------|------------|------------|
[List Elevation of Privilege findings here using E-1, E-2, etc. format]

## 4. AI Threat Tables

### 4.1 Agentic Threats (AG)
| ID | Status | Component | MAESTRO Layer | Agentic Pattern | Threat | OWASP Reference | Likelihood | Impact | Risk Level | Mitigation |
|----|--------|-----------|---------------|-----------------|--------|-----------------|------------|--------|------------|------------|
[List Agentic findings here using AG-1, AG-2, etc. format]

### 4.2 LLM Threats (LLM)
| ID | Status | Component | MAESTRO Layer | Agentic Pattern | Threat | OWASP Reference | Likelihood | Impact | Risk Level | Mitigation |
|----|--------|-----------|---------------|-----------------|--------|-----------------|------------|--------|------------|------------|
[List LLM findings here using LLM-1, LLM-2, etc. format]

## 4a. Correlated Findings
[List correlated findings if any, otherwise write: "No cross-agent correlations detected."]

| Group | Findings | Component | Threat Summary | Risk Level |
|-------|----------|-----------|----------------|------------|

## 5. Coverage Matrix
| Component | S | T | R | I | D | E | AG | LLM | Total |
|-----------|---|---|---|---|---|---|----|-----|-------|
[Deduplicated findings matrix table]

## 6. Risk Summary
| Risk Level | Count | Percentage |
|------------|-------|------------|
[Summary table of risks]

## 7. Recommended Actions
| Finding ID | Status | Category | Pattern | Component | MAESTRO Layer | Threat | Risk Level | Mitigation |
|------------|--------|----------|---------|-----------|---------------|--------|------------|------------|
[List all findings sorted by risk descending, referencing the countermeasure details]

## Affected Assets
| Finding ID | Affected Assets |
|------------|-----------------|
[List each finding ID and empty bracket list [], or asset list like [pii] if applicable]
</file>

<file path="threat-report.md">
---
schema_version: "1.1"
date: "{today}"
source_file: "architecture.md"
finding_count: [count]
risk_distribution:
  Critical: [count]
  High: [count]
  Medium: [count]
  Low: [count]
---
## 1. Executive Summary
...
[Your complete threat-report.md output following the templates/tachi/output-schemas/threat-report.md schema exactly]
</file>

CRITICAL REQUIREMENT: ATTACK TREE FLOWCHARTS
For each threat identified as Critical or High severity, you MUST generate a separate attack tree file.
Wrap each file in XML-style tags with the path format `<file path="attack-trees/{{finding-id}}.md">`.
Each attack tree file MUST contain a Mermaid flowchart illustrating the exact logical steps an attacker would take to exploit that specific vulnerability.

#### Example of an Attack Tree File structure:

<file path="attack-trees/T-1.md">
# Attack Tree: NoSQL Injection in routes/trackOrder.ts:18
Finding ID: T-1
Severity: Critical

```mermaid
flowchart TD
    A[Attacker identifies trackOrder endpoint] --> B[Craft malicious HTTP request with NoSQL payload]
    B --> C[Pass MongoDB operators via req.params.id]
    C --> D[routes/trackOrder.ts:18 executes unsanitized query]
    D --> E[Bypass authentication or access other user orders]
```
</file>

Here is the input architecture description content:
---
<architecture-input>
{architecture_content}
</architecture-input>
---
"""

    try:
        temp_orchestrator_user.write_text(orchestrator_instructions, encoding="utf-8")
    except Exception as e:
        print(f"::error::Failed to write temp orchestrator prompt: {e}", file=sys.stderr)
        return 1

    provider_ceilings = {
        "anthropic": 64000,
        "openai": 16384,
        "gemini": 8192,
        "azure-openai": 16384,
        "openrouter": 64000,
        "ollama": 4096,
        "openai-compatible": 4096,
    }
    orchestrator_max_tokens = provider_ceilings.get(provider, 4096)

    orchestrator_cmd = base_client_args + [
        "--max-tokens", str(orchestrator_max_tokens),
        "--system-prompt", str(ORCHESTRATOR_AGENT),
        "--user-prompt", str(temp_orchestrator_user),
        "--output", str(raw_threats_output)
    ]
    run_command(orchestrator_cmd, "Threat Modeling Orchestrator Agent (Call 1/2)")

    # Read and parse orchestrator output
    try:
        raw_threats = raw_threats_output.read_text(encoding="utf-8")
    except Exception as e:
        print(f"::error::Failed to read raw threats output: {e}", file=sys.stderr)
        return 1

    threats_files = parse_xml_tags(raw_threats)
    if "threats.md" not in threats_files or "threat-report.md" not in threats_files:
        found_keys = list(threats_files.keys()) if threats_files else []
        missing = [f for f in ["threats.md", "threat-report.md"] if f not in threats_files]
        raw_preview = raw_threats[:500].replace("\n", "\\n") if raw_threats else "(empty)"
        print(
            f"::error::Required XML tags missing from LLM response.\n"
            f"  Missing files: {missing}\n"
            f"  Found files: {found_keys}\n"
            f"  Response size: {len(raw_threats)} bytes\n"
            f"  Response preview (first 500 chars): {raw_preview}",
            file=sys.stderr,
        )
        return 1

    # Save parsed files from Call 1 (threats.md, threat-report.md, and any attack-trees)
    threats_md_path = output_dir / "threats.md"
    try:
        for file_path_rel, file_content in threats_files.items():
            if file_path_rel in ("threats.md", "threat-report.md") or file_path_rel.startswith("attack-trees/"):
                full_path = output_dir / file_path_rel
                full_path.parent.mkdir(parents=True, exist_ok=True)
                if file_path_rel in ("threats.md", "threat-report.md"):
                    file_content = re.sub(r'date:\s*["\']\d{4}-\d{2}-\d{2}["\']', f'date: "{today}"', file_content)
                full_path.write_text(file_content + "\n", encoding="utf-8")
                print(f"Generated {file_path_rel} successfully.")
        
        # Read the finalized threats.md content to use for risk scorer
        threats_md_content = threats_md_path.read_text(encoding="utf-8")
    except Exception as e:
        print(f"::error::Failed to write Call 1 files: {e}", file=sys.stderr)
        return 1

    # Cleanup temp orchestrator prompts
    if temp_orchestrator_user.is_file():
        temp_orchestrator_user.unlink()

    # Local Step: threats.sarif generation
    threats_sarif_path = output_dir / "threats.sarif"
    sarif_cmd = [
        sys.executable,
        str(SARIF_GENERATOR_SCRIPT),
        str(threats_md_path),
        str(threats_sarif_path)
    ]
    run_command(sarif_cmd, "Deterministic Threats SARIF Generation")

    if not threats_sarif_path.is_file() or threats_sarif_path.stat().st_size == 0:
        print("::error::Failed to generate threats.sarif programmatically.", file=sys.stderr)
        return 1

    # --------------------------------------------------------------------------
    # Call 2: Risk Scoring (risk-scorer.md)
    # --------------------------------------------------------------------------
    temp_risk_user = output_dir / "temp_risk_user_prompt.txt"
    raw_risk_output = output_dir / "raw_risk_output.txt"

    risk_instructions = f"""You are the Tachi Risk Scorer Agent.
Please transform the following threats.md data into quantitative risk scores.

Because this is a zero-dependency headless invocation, you must output `risk-scores.md` in your response.
Please wrap the content in XML-style tags as shown below. Do not wrap the whole response in any additional markdown code blocks.

<file path="risk-scores.md">
# Risk Scores
...
[Risk scoring report content following the templates/tachi/output-schemas/risk-scores.md schema exactly]
</file>

Here is the input threats.md content:
---
{threats_md_content}
---
"""

    try:
        temp_risk_user.write_text(risk_instructions, encoding="utf-8")
    except Exception as e:
        print(f"::error::Failed to write temp risk scorer prompt: {e}", file=sys.stderr)
        return 1

    risk_cmd = base_client_args + [
        "--max-tokens", "16384",
        "--system-prompt", str(RISK_SCORER_AGENT),
        "--user-prompt", str(temp_risk_user),
        "--output", str(raw_risk_output)
    ]
    run_command(risk_cmd, "Risk Scorer Agent (Call 2/2)")

    try:
        raw_risk = raw_risk_output.read_text(encoding="utf-8")
    except Exception as e:
        print(f"::error::Failed to read raw risk output: {e}", file=sys.stderr)
        return 1

    risk_files = parse_xml_tags(raw_risk)
    if "risk-scores.md" not in risk_files:
        print("::error::Required XML tags <file path=\"risk-scores.md\"> are missing or malformed in LLM response.", file=sys.stderr)
        return 1

    # Save risk-scores.md
    risk_md_path = output_dir / "risk-scores.md"
    try:
        risk_md_content = risk_files["risk-scores.md"]
        # Enforce date substitution
        risk_md_content = re.sub(r'date:\s*["\']\d{4}-\d{2}-\d{2}["\']', f'date: "{today}"', risk_md_content)
        risk_md_path.write_text(risk_md_content + "\n", encoding="utf-8")
        print("Generated risk-scores.md successfully.")
    except Exception as e:
        print(f"::error::Failed to write risk scorer files: {e}", file=sys.stderr)
        return 1

    # Programmatic SARIF generation using generate-risk-scores-sarif.py
    risk_sarif_path = output_dir / "risk-scores.sarif"
    risk_sarif_cmd = [
        sys.executable,
        str(RISK_SARIF_GENERATOR_SCRIPT),
        "--risk-md", str(risk_md_path),
        "--threats-md", str(threats_md_path),
        "--output", str(risk_sarif_path)
    ]
    run_command(risk_sarif_cmd, "Deterministic Risk Scores SARIF Generation")

    if not risk_sarif_path.is_file() or risk_sarif_path.stat().st_size == 0:
        print("::error::Failed to generate risk-scores.sarif programmatically.", file=sys.stderr)
        return 1

    # Validate SARIF JSON output as a defensive backstop
    try:
        sarif_json_content = risk_sarif_path.read_text(encoding="utf-8")
        json.loads(sarif_json_content)
        print("Validated risk-scores.sarif JSON successfully.")
    except (json.JSONDecodeError, Exception) as e:
        print(f"::error::The generated risk-scores.sarif is not valid JSON.\nDetails: {e}", file=sys.stderr)
        return 1

    # --------------------------------------------------------------------------
    # Step 3: Combined Client Report (deterministic, no LLM call)
    # --------------------------------------------------------------------------
    combined_report_cmd = [
        sys.executable,
        str(COMBINED_REPORT_SCRIPT),
        "--output-dir", str(output_dir),
    ]
    run_command(combined_report_cmd, "Combined Client Report Generation")

    combined_report_path = output_dir / "combined-report.md"
    if not combined_report_path.is_file() or combined_report_path.stat().st_size == 0:
        # Non-fatal — log a warning but don't fail the scan
        print("Warning: combined-report.md was not generated. Scan outputs are still complete.", file=sys.stderr)
    else:
        print(f"Generated combined-report.md successfully.")

    # Cleanup temp cloned git repository if present
    if temp_clone_dir:
        shutil.rmtree(temp_clone_dir, ignore_errors=True)

    print(f"\nAll 8 threat modeling artifacts have been generated under directory: {output_dir}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
