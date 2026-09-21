"""Unit tests for the unified tachi_run.py wrapper script."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
import pytest
from unittest.mock import patch, MagicMock

# Add scripts directory to path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
import tachi_run


@pytest.fixture
def mock_env():
    """Backup and restore environment variables."""
    old_env = dict(os.environ)
    os.environ.clear()
    yield os.environ
    os.environ.clear()
    os.environ.update(old_env)


def test_non_interactive_no_args(mock_env):
    """Verify that non-interactive execution fails when neither codebase nor ARD is specified."""
    # Setup args: no input path, no interactive
    mock_args = argparse_mock(codebase=None, ard=None, interactive=False)
    
    with patch("sys.stdin.isatty", return_value=False), \
         patch("argparse.ArgumentParser.parse_args", return_value=mock_args):
        ret = tachi_run.main()
        assert ret == 1


def test_missing_api_key(mock_env):
    """Verify that missing API keys for selected provider cause a clean, loud failure."""
    mock_args = argparse_mock(
        codebase=None,
        ard="test-ard.md",
        provider="openai",
        model="gpt-4o",
        output_dir="test-out",
        yes=True,
        interactive=False
    )

    with patch("sys.stdin.isatty", return_value=False), \
         patch("argparse.ArgumentParser.parse_args", return_value=mock_args), \
         patch("pathlib.Path.is_file", return_value=True), \
         patch("pathlib.Path.is_dir", return_value=True), \
         patch("pathlib.Path.stat", return_value=MagicMock(st_size=1000)), \
         patch("pathlib.Path.mkdir"):
        # Ensure API key is missing
        if "OPENAI_API_KEY" in os.environ:
            del os.environ["OPENAI_API_KEY"]
        if "LLM_API_KEY" in os.environ:
            del os.environ["LLM_API_KEY"]
            
        ret = tachi_run.main()
        assert ret == 1


def test_codebase_discovery_decline_review(mock_env):
    """Verify that in codebase mode, if the user declines to proceed after discovery, it exits cleanly."""
    mock_args = argparse_mock(
        codebase="test-dir",
        ard=None,
        provider="openai",
        model="gpt-4o",
        output_dir="test-out",
        yes=False,
        interactive=True
    )
    os.environ["OPENAI_API_KEY"] = "test-key"

    # Mock inputs:
    # 1. Decline review: "n"
    inputs = ["n"]

    with patch("sys.stdin.isatty", return_value=True), \
         patch("argparse.ArgumentParser.parse_args", return_value=mock_args), \
         patch("pathlib.Path.is_file", return_value=True), \
         patch("pathlib.Path.is_dir", return_value=True), \
         patch("pathlib.Path.stat", return_value=MagicMock(st_size=1000)), \
         patch("pathlib.Path.mkdir"), \
         patch("builtins.input", side_effect=inputs) as mock_input, \
         patch("subprocess.run") as mock_sub:
        
        # Simulating tachi_arch_discovery success
        mock_sub.return_value = MagicMock(returncode=0, stdout="ARD generated")
        
        ret = tachi_run.main()
        assert ret == 0
        assert mock_input.call_count == 1
        assert "proceed to threat modeling" in mock_input.call_args[0][0]


def test_missing_xml_tags_loud_failure(mock_env):
    """Verify that if orchestrator response is missing threats.md XML tags, parser fails loudly."""
    mock_args = argparse_mock(
        codebase=None,
        ard="test-ard.md",
        provider="openai",
        model="gpt-4o",
        output_dir="test-out",
        yes=True,
        interactive=False
    )
    os.environ["OPENAI_API_KEY"] = "test-key"

    with patch("sys.stdin.isatty", return_value=False), \
         patch("argparse.ArgumentParser.parse_args", return_value=mock_args), \
         patch("pathlib.Path.is_file", return_value=True), \
         patch("pathlib.Path.is_dir", return_value=True), \
         patch("pathlib.Path.stat", return_value=MagicMock(st_size=1000)), \
         patch("pathlib.Path.mkdir"), \
         patch("pathlib.Path.read_text", return_value="dummy architecture content"), \
         patch("shutil.copy2"), \
         patch("subprocess.run") as mock_sub:
        
        # Mock LLM response with NO tags
        mock_sub.return_value = MagicMock(
            returncode=0,
            stdout="Raw output without any XML tags"
        )
        
        # Read raw threats output file
        with patch("pathlib.Path.write_text"), \
             patch("pathlib.Path.unlink"), \
             patch("pathlib.Path.read_text", return_value="No XML tags here"):
            ret = tachi_run.main()
            assert ret == 1


def test_malformed_sarif_json_loud_failure(mock_env):
    """Verify that if risk-scores.sarif generated output is malformed JSON, it fails loudly."""
    mock_args = argparse_mock(
        codebase=None,
        ard="test-ard.md",
        provider="openai",
        model="gpt-4o",
        output_dir="test-out",
        yes=True,
        interactive=False
    )
    os.environ["OPENAI_API_KEY"] = "test-key"

    # Orchestrator response with threats.md and threat-report.md
    orchestrator_stdout = (
        '<file path="threats.md">\n'
        '---\nschema_version: "1.4"\ndate: "2026-06-23"\n---\n'
        '## 3. STRIDE Threat Tables\n'
        '</file>\n'
        '<file path="threat-report.md">\n'
        'Draft report\n'
        '</file>'
    )
    
    # Risk scorer response with risk-scores.md
    risk_scorer_stdout = (
        '<file path="risk-scores.md">\n# Risk Scores\n</file>\n'
    )

    with patch("sys.stdin.isatty", return_value=False), \
         patch("argparse.ArgumentParser.parse_args", return_value=mock_args), \
         patch("pathlib.Path.is_file", return_value=True), \
         patch("pathlib.Path.is_dir", return_value=True), \
         patch("pathlib.Path.stat", return_value=MagicMock(st_size=1000)), \
         patch("pathlib.Path.mkdir"), \
         patch("shutil.copy2"), \
         patch("subprocess.run") as mock_sub:
        
        # Return success for all runs, but return truncated JSON for generate-risk-scores-sarif
        def mock_run_side_effect(cmd, **kwargs):
            cmd_str = " ".join(cmd)
            if "tachi_llm_client.py" in cmd_str:
                if "orchestrator.md" in cmd_str:
                    # Write threats raw output
                    Path("test-out/raw_threats_output.txt").write_text(orchestrator_stdout, encoding="utf-8")
                    return MagicMock(returncode=0)
                elif "risk-scorer.md" in cmd_str:
                    # Write risk raw output
                    Path("test-out/raw_risk_output.txt").write_text(risk_scorer_stdout, encoding="utf-8")
                    return MagicMock(returncode=0)
            elif "generate-threats-sarif.py" in cmd_str:
                Path("test-out/threats.sarif").write_text("{}", encoding="utf-8")
                return MagicMock(returncode=0)
            elif "generate-risk-scores-sarif.py" in cmd_str:
                # Write malformed JSON to trigger the backstop check
                Path("test-out/risk-scores.sarif").write_text("{ // truncated", encoding="utf-8")
                return MagicMock(returncode=0)
            return MagicMock(returncode=0)

        mock_sub.side_effect = mock_run_side_effect

        # Mocking writing/reading of files on disk
        fake_files = {}
        def mock_read_text(self, *args, **kwargs):
            p = str(self)
            return fake_files.get(p, "dummy content")

        def mock_write_text(self, text, *args, **kwargs):
            p = str(self)
            fake_files[p] = text

        with patch("pathlib.Path.read_text", mock_read_text), \
             patch("pathlib.Path.write_text", mock_write_text), \
             patch("pathlib.Path.unlink"):
            
            # Setup inputs
            fake_files[str(Path("test-ard.md").resolve())] = "architecture content"
            fake_files[str(Path("test-out/architecture.md"))] = "architecture content"
            
            ret = tachi_run.main()
            # Must return 1 due to JSON validation failure on risk-scores.sarif
            assert ret == 1


def test_full_pipeline_success(mock_env):
    """Verify end-to-end execution of the pipeline, writing all 7 artifacts on success with 2 LLM calls."""
    mock_args = argparse_mock(
        codebase=None,
        ard="test-ard.md",
        provider="openai",
        model="gpt-4o",
        output_dir="test-out",
        yes=True,
        interactive=False
    )
    os.environ["OPENAI_API_KEY"] = "test-key"

    # Call 1 Orchestrator response: threats.md + threat-report.md + attack trees
    orchestrator_stdout = (
        '<file path="threats.md">\n'
        '---\nschema_version: "1.4"\ndate: "2026-06-23"\n---\n'
        '## 3. STRIDE Threat Tables\n'
        '</file>\n'
        '<file path="threat-report.md">\n'
        '# Final Report\n'
        '</file>\n'
        '<file path="attack-trees/s-1-attack-tree.md">\n'
        '```mermaid\nflowchart TD\n```\n'
        '</file>'
    )
    
    # Call 2 Risk Scorer response: only risk-scores.md
    risk_scorer_stdout = (
        '<file path="risk-scores.md">\n# Risk Scores\n</file>\n'
    )

    with patch("sys.stdin.isatty", return_value=False), \
         patch("argparse.ArgumentParser.parse_args", return_value=mock_args), \
         patch("pathlib.Path.is_file", return_value=True), \
         patch("pathlib.Path.is_dir", return_value=True), \
         patch("pathlib.Path.stat", return_value=MagicMock(st_size=1000)), \
         patch("pathlib.Path.mkdir"), \
         patch("shutil.copy2"), \
         patch("subprocess.run") as mock_sub:
        
        def mock_run_side_effect(cmd, **kwargs):
            cmd_str = " ".join(cmd)
            if "tachi_llm_client.py" in cmd_str:
                if "orchestrator.md" in cmd_str:
                    Path("test-out/raw_threats_output.txt").write_text(orchestrator_stdout, encoding="utf-8")
                elif "risk-scorer.md" in cmd_str:
                    Path("test-out/raw_risk_output.txt").write_text(risk_scorer_stdout, encoding="utf-8")
            elif "generate-threats-sarif.py" in cmd_str:
                Path("test-out/threats.sarif").write_text("{}", encoding="utf-8")
            elif "generate-risk-scores-sarif.py" in cmd_str:
                Path("test-out/risk-scores.sarif").write_text('{"$schema": "sarif-2.1.0", "version": "2.1.0", "runs": []}', encoding="utf-8")
            return MagicMock(returncode=0)

        mock_sub.side_effect = mock_run_side_effect

        fake_files = {}
        def mock_read_text(self, *args, **kwargs):
            p = str(self)
            return fake_files.get(p, "dummy content")

        def mock_write_text(self, text, *args, **kwargs):
            p = str(self)
            fake_files[p] = text

        with patch("pathlib.Path.read_text", mock_read_text), \
             patch("pathlib.Path.write_text", mock_write_text), \
             patch("pathlib.Path.unlink"):
            
            fake_files[str(Path("test-ard.md").resolve())] = "architecture content"
            fake_files[str(Path("test-out/architecture.md"))] = "architecture content"
            
            ret = tachi_run.main()
            assert ret == 0
            
            # Check final written files are present in mocked filesystem
            assert str(Path("test-out/threats.md")) in fake_files
            assert str(Path("test-out/risk-scores.md")) in fake_files
            assert str(Path("test-out/risk-scores.sarif")) in fake_files
            assert str(Path("test-out/threat-report.md")) in fake_files
            assert str(Path("test-out/attack-trees/s-1-attack-tree.md")) in fake_files
            
            # Check contents
            assert "STRIDE Threat Tables" in fake_files[str(Path("test-out/threats.md"))]
            assert "Risk Scores" in fake_files[str(Path("test-out/risk-scores.md"))]
            assert "Final Report" in fake_files[str(Path("test-out/threat-report.md"))]
            assert "flowchart TD" in fake_files[str(Path("test-out/attack-trees/s-1-attack-tree.md"))]


def test_deterministic_risk_scores_sarif_generation(tmp_path):
    """Verify programmatic generation of risk-scores.sarif from markdown fixtures with no LLM involvement."""
    # Write mock threats.md and risk-scores.md to temp directory
    threats_md = tmp_path / "threats.md"
    risk_scores_md = tmp_path / "risk-scores.md"
    risk_scores_sarif = tmp_path / "risk-scores.sarif"

    threats_content = """## 1. System Overview

### Components
| Component | Type | MAESTRO Layer | Description |
|-----------|------|---------------|-------------|
| WebServer | Process | Client | Web server component |

## 3. STRIDE Threat Tables

### 3.1 Spoofing (S)
| ID | Status | Component | MAESTRO Layer | Agentic Pattern | Threat | Likelihood | Impact | Risk Level | Mitigation |
|----|--------|-----------|---------------|-----------------|--------|------------|--------|------------|------------|
| S-1 | [NEW] | WebServer | Client | None | Spoofing threat details | 3 | 3 | High | Enable authentication |

## 4. AI Threat Tables

### 4.1 Agentic Threats (AG)
| ID | Status | Component | MAESTRO Layer | Agentic Pattern | Threat | OWASP Reference | Likelihood | Impact | Risk Level | Mitigation |
|----|--------|-----------|---------------|-----------------|--------|-----------------|------------|--------|------------|------------|
| AG-1 | [NEW] | WebServer | Client | None | Agentic threat details | None | 3 | 3 | High | Enable controls |
"""

    risk_scores_content = """# Risk Scores

## 2. Scored Threat Table
| ID | Component | Threat | CVSS | Exploitability | Scalability | Reachability | Composite | Severity | SLA | Disposition |
|---|---|---|---|---|---|---|---|---|---|---|
| S-1 | WebServer | Spoofing threat details | 7.5 | 0.8 | 0.9 | 1.0 | 7.5 | High | 30 days | Fix |
| AG-1 | WebServer | Agentic threat details | 8.0 | 0.9 | 0.9 | 1.0 | 8.0 | High | 30 days | Fix |

## 3. Dimensional Breakdown

### S-1: Spoofing threat details
**Component**: WebServer
**Category**: Spoofing
**MAESTRO Layer**: Client
**CVSS Vector**: CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N
*Score source: fresh*

### AG-1: Agentic threat details
**Component**: WebServer
**Category**: Agentic
**MAESTRO Layer**: Client
**CVSS Vector**: CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H
*Score source: fresh*

## 4. Governance Fields
| ID | Owner | SLA | Disposition | Review Date |
|---|---|---|---|---|
| S-1 | Alice | 30 days | Fix | 2026-12-31 |
| AG-1 | Bob | 30 days | Fix | 2026-12-31 |
"""

    threats_md.write_text(threats_content, encoding="utf-8")
    risk_scores_md.write_text(risk_scores_content, encoding="utf-8")

    # Run the generator script using the current python executable
    import subprocess
    script_path = Path(__file__).resolve().parents[2] / "scripts" / "generate-risk-scores-sarif.py"
    
    cmd = [
        sys.executable,
        str(script_path),
        "--risk-md", str(risk_scores_md),
        "--threats-md", str(threats_md),
        "--output", str(risk_scores_sarif)
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    assert res.returncode == 0, f"Generator script failed: {res.stderr}"

    # Verify SARIF file was created and is valid JSON
    assert risk_scores_sarif.is_file()
    sarif_data = json.loads(risk_scores_sarif.read_text(encoding="utf-8"))

    # Assert basic SARIF properties
    assert sarif_data["version"] == "2.1.0"
    assert sarif_data["$schema"].endswith("sarif-schema-2.1.0.json")
    assert len(sarif_data["runs"]) > 0
    
    # Check that findings parsed correctly and exist in results
    results = sarif_data["runs"][0]["results"]
    assert len(results) == 2
    
    finding_ids = {r["partialFingerprints"]["findingId/v1"] for r in results}
    assert finding_ids == {"S-1", "AG-1"}


def test_non_interactive_success(mock_env):
    """Verify that tachi_run succeeds in non-interactive mode when all required arguments are present."""
    mock_args = argparse_mock(
        codebase=None,
        ard="test-ard.md",
        provider="openai",
        model="gpt-4o",
        output_dir="test-out",
        non_interactive=True,
        interactive=False
    )
    os.environ["OPENAI_API_KEY"] = "test-key"

    # Orchestrator response mock data
    orchestrator_stdout = (
        '<file path="threats.md">\n---\nschema_version: "1.4"\n---\n</file>\n'
        '<file path="threat-report.md">\n# Report\n</file>'
    )
    risk_scorer_stdout = '<file path="risk-scores.md">\n# Risk Scores\n</file>'

    with patch("sys.stdin.isatty", return_value=False), \
         patch("argparse.ArgumentParser.parse_args", return_value=mock_args), \
         patch("pathlib.Path.is_file", return_value=True), \
         patch("pathlib.Path.is_dir", return_value=True), \
         patch("pathlib.Path.stat", return_value=MagicMock(st_size=1000)), \
         patch("pathlib.Path.mkdir"), \
         patch("shutil.copy2"), \
         patch("subprocess.run") as mock_sub:

        def mock_run_side_effect(cmd, **kwargs):
            cmd_str = " ".join(cmd)
            if "tachi_llm_client.py" in cmd_str:
                if "orchestrator.md" in cmd_str:
                    Path("test-out/raw_threats_output.txt").write_text(orchestrator_stdout, encoding="utf-8")
                elif "risk-scorer.md" in cmd_str:
                    Path("test-out/raw_risk_output.txt").write_text(risk_scorer_stdout, encoding="utf-8")
            elif "generate-threats-sarif.py" in cmd_str:
                Path("test-out/threats.sarif").write_text("{}", encoding="utf-8")
            elif "generate-risk-scores-sarif.py" in cmd_str:
                Path("test-out/risk-scores.sarif").write_text('{"runs": []}', encoding="utf-8")
            return MagicMock(returncode=0)

        mock_sub.side_effect = mock_run_side_effect

        fake_files = {}
        def mock_read_text(self, *args, **kwargs):
            return fake_files.get(str(self), "dummy content")

        def mock_write_text(self, text, *args, **kwargs):
            fake_files[str(self)] = text

        with patch("pathlib.Path.read_text", mock_read_text), \
             patch("pathlib.Path.write_text", mock_write_text), \
             patch("pathlib.Path.unlink"):
            
            fake_files[str(Path("test-ard.md").resolve())] = "architecture content"
            fake_files[str(Path("test-out/architecture.md"))] = "architecture content"

            ret = tachi_run.main()
            assert ret == 0


def test_non_interactive_missing_required_flag(mock_env):
    """Verify that tachi_run fails immediately in non-interactive mode if any required argument is missing."""
    # Missing provider
    mock_args = argparse_mock(
        codebase=None,
        ard="test-ard.md",
        provider=None,
        model="gpt-4o",
        output_dir="test-out",
        non_interactive=True,
        interactive=False
    )
    with patch("sys.stdin.isatty", return_value=False), \
         patch("argparse.ArgumentParser.parse_args", return_value=mock_args):
        ret = tachi_run.main()
        assert ret == 1


def argparse_mock(**kwargs):
    """Helper to mock argparse.Namespace objects."""
    args = MagicMock()
    args.codebase = kwargs.get("codebase", None)
    args.ard = kwargs.get("ard", None)
    args.provider = kwargs.get("provider", None)
    args.model = kwargs.get("model", None)
    args.api_key = kwargs.get("api_key", None)
    args.output_dir = kwargs.get("output_dir", None)
    args.yes = kwargs.get("yes", False)
    args.skip_review = kwargs.get("skip_review", False)
    args.interactive = kwargs.get("interactive", False)
    args.non_interactive = kwargs.get("non_interactive", False)
    args.input_type = kwargs.get("input_type", None)
    args.input_path = kwargs.get("input_path", None)
    args.base_url = kwargs.get("base_url", None)
    args.api_version = kwargs.get("api_version", None)
    return args
