#!/usr/bin/env python3
"""generate_combined_report.py

Deterministically assembles combined-report.md from all scan artifacts:
  - threat-report.md  (executive summary, architecture overview, remediation roadmap, methodology)
  - threats.md        (STRIDE/AI finding tables, promoted findings inventory)
  - risk-scores.md    (scored threat table, per-finding dimensional breakdown, governance table)
  - attack-trees/*.md (mermaid diagrams embedded inline per Critical/High finding)

No LLM calls are made. All content is extracted via regex/section parsing.
"""

from __future__ import annotations

import argparse
import datetime
import os
import re
import subprocess
import sys
from pathlib import Path



# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def read_file(path: Path) -> str:
    """Return file content or empty string if file does not exist."""
    try:
        return path.read_text(encoding="utf-8")
    except Exception:
        return ""


def strip_yaml_frontmatter(text: str) -> str:
    """Remove YAML frontmatter delimited by --- lines."""
    pattern = re.compile(r"^\s*---\s*\n.*?\n---\s*\n", re.DOTALL)
    return pattern.sub("", text, count=1).lstrip()


def get_target_name(meta: dict, output_dir: Path) -> str:
    """Extract a clean, professional target application or repository name."""
    if meta.get("target_system"):
        return meta["target_system"]
    if meta.get("project_name"):
        return meta["project_name"]
    dirname = output_dir.name
    clean = re.sub(r"-outputs-threat model$", "", dirname, flags=re.IGNORECASE)
    clean = re.sub(r"-output$", "", clean, flags=re.IGNORECASE)
    clean = re.sub(r"-scan$", "", clean, flags=re.IGNORECASE)
    clean = clean.replace("-", " ").replace("_", " ").strip()
    if not clean or clean.lower() in ("tachi", "output"):
        return "Target Application Architecture"
    if "juiceshop" in clean.lower() or "juice shop" in clean.lower():
        return "OWASP Juice Shop Web Application"
    return f"{clean.title()} Target System"


def get_target_input_source(meta: dict, threats_md: str) -> str:
    """Determine which of the 3 target input modes was used for this scan."""
    inp = meta.get("input_format", "").lower()
    src = meta.get("source", "").lower()

    if "git" in inp or "git" in src or "github" in src or "http" in src:
        return "`Git Repository URL`"
    if "ard" in inp or "architecture" in inp or "markdown" in inp:
        return "`ARD (Use existing markdown ARD)`"

    return "`Codebase (Scan directory)` *(Default)*"



def format_pfi_table(pfi_text: str) -> str:
    """Format raw Promoted Findings Inventory lines into a structured markdown table."""
    if not pfi_text or not pfi_text.strip():
        return "*No promoted findings inventoried.*"

    lines = pfi_text.strip().splitlines()
    table_rows = []

    pattern = re.compile(
        r"\[Finding\s+(\d+)\s+of\s+\d+\]\s+([^—\n]+?)\s*—\s*(.*?)\s*—\s*Assigned to STRIDE category:\s*(.*)",
        re.IGNORECASE
    )

    for line in lines:
        line_str = line.strip()
        if not line_str or line_str.startswith("#") or line_str.startswith(">"):
            continue
        m = pattern.match(line_str)
        if m:
            idx = m.group(1).strip()
            loc = m.group(2).strip()
            desc = m.group(3).strip()
            cat = m.group(4).strip()
            table_rows.append(f"| **{idx}** | `{loc}` | {desc} | **{cat}** |")
        else:
            if line_str.startswith("[Finding"):
                clean_line = re.sub(r"^\[Finding\s+\d+\s+of\s+\d+\]\s*", "", line_str)
                parts = [p.strip() for p in clean_line.split("—")]
                if len(parts) >= 2:
                    loc = parts[0]
                    desc = " — ".join(parts[1:])
                    table_rows.append(f"| • | `{loc}` | {desc} | Unclassified |")

    if table_rows:
        headers = [
            "| # | Source Location & Line | Finding Description | STRIDE Category |",
            "|---|------------------------|---------------------|-----------------|"
        ]
        return "\n".join(headers + table_rows)

    return pfi_text



def extract_section(text: str, heading: str, next_headings: list[str] | None = None) -> str:
    """
    Extract content under a markdown heading (any level).
    Stops at the next heading of equal or higher level, or at EOF.
    heading: the exact heading text to search for, e.g. '## 1. Executive Summary'
    next_headings: optional list of explicit stop patterns.
    """
    # Escape for regex
    esc = re.escape(heading.lstrip("#").strip())
    heading_level = len(heading) - len(heading.lstrip("#"))
    level_pat = "#" * heading_level
    pattern = re.compile(
        rf"(?m)^{re.escape(level_pat)}\s+{esc}\s*\n(.*?)(?=^#{{{1},{heading_level}}}[\s#]|\Z)",
        re.DOTALL,
    )
    m = pattern.search(text)
    if m:
        return m.group(1).strip()
    # Fallback: loose match (heading text anywhere in line)
    loose = re.compile(
        rf"(?m)^(#{{{heading_level}}})\s+.*{esc}.*\n(.*?)(?=^#{{1,{heading_level}}}[\s#]|\Z)",
        re.DOTALL,
    )
    m2 = loose.search(text)
    if m2:
        return m2.group(2).strip()
    return ""


def extract_between(text: str, start_pattern: str, stop_pattern: str) -> str:
    """Return text between two regex patterns (exclusive)."""
    m_start = re.search(start_pattern, text, re.MULTILINE)
    if not m_start:
        return ""
    m_stop = re.search(stop_pattern, text[m_start.end():], re.MULTILINE)
    if m_stop:
        return text[m_start.end(): m_start.end() + m_stop.start()].strip()
    return text[m_start.end():].strip()


def extract_heading_block(text: str, heading_regex: str) -> str:
    """
    Extract a section by regex-matching the heading line, then consuming
    everything until the next heading of equal or lesser depth or EOF.
    """
    m = re.search(heading_regex, text, re.MULTILINE)
    if not m:
        return ""
    level = len(m.group(0).split()[0])  # count leading #s
    start = m.end()
    stop_pat = re.compile(rf"(?m)^#{{1,{level}}}[\s#]")
    m_stop = stop_pat.search(text, start)
    if m_stop:
        return text[start: m_stop.start()].strip()
    return text[start:].strip()


def severity_badge(level: str) -> str:
    """Return an emoji badge for a severity level."""
    return {
        "critical": "🔴 **CRITICAL**",
        "high": "🟠 **HIGH**",
        "medium": "🟡 **MEDIUM**",
        "low": "🟢 **LOW**",
        "note": "🔵 **NOTE**",
    }.get(level.lower(), f"**{level.upper()}**")


def parse_risk_table(risk_md: str) -> list[dict]:
    """
    Parse the scored threat table from risk-scores.md.
    Header-aware: reads column names from the header row and maps by name,
    so it handles any column count or order.
    """
    table_section = extract_heading_block(risk_md, r"^##\s+2\.\s+Scored Threat Table")
    findings = []
    severity_words = {"critical", "high", "medium", "low", "note"}
    header_cols: list[str] = []

    for line in table_section.splitlines():
        line = line.strip()
        if not line.startswith("|"):
            continue
        # Skip divider rows
        if re.match(r"^\|[-\s|]+\|$", line):
            continue
        parts = [p.strip() for p in line.split("|")[1:-1]]
        if len(parts) < 2:
            continue
        # Detect header row
        first = parts[0].lower().replace(" ", "")
        if not header_cols or first == "id":
            header_cols = [p.lower().replace(" ", "").replace("/", "").replace("-", "") for p in parts]
            continue
        if len(parts) < 4:
            continue

        def col(*names: str) -> str:
            for name in names:
                n = name.lower().replace(" ", "")
                for i, h in enumerate(header_cols):
                    if h == n or n in h:
                        if i < len(parts):
                            return parts[i]
            return ""

        finding_id = col("id") or parts[0]
        category = col("category") or ""
        component = col("component", "comp") or ""
        maestro = col("maestrolayer", "maestro", "layer") or ""
        cvss = col("cvss") or ""
        exploit = col("exploit", "exploitability") or ""
        scal = col("scale", "scal", "scalability") or ""
        reach = col("reach", "reachability") or ""
        composite = col("composite") or ""
        severity = col("severity", "severityband", "band") or ""
        assets = col("affectedassets", "assets") or ""

        # Safety net: if severity is not a known word (e.g. reads SLA "7d" or "24h")
        if severity.lower() not in severity_words:
            for p in parts:
                if p.lower() in severity_words:
                    severity = p
                    break

        # If composite is non-numeric, find the value immediately before the severity column
        try:
            float(composite)
        except (ValueError, TypeError):
            for i, p in enumerate(parts):
                if p.lower() in severity_words and i > 0:
                    composite = parts[i - 1]
                    break

        findings.append({
            "id": finding_id, "category": category, "component": component,
            "maestro": maestro, "cvss": cvss, "exploit": exploit,
            "scal": scal, "reach": reach, "composite": composite,
            "severity": severity, "assets": assets,
        })
    return findings


def parse_risk_dimensional_sections(risk_md: str) -> dict[str, str]:
    """
    Extract per-finding dimensional breakdown sections from risk-scores.md §3.
    Returns dict: finding_id → section text.
    """
    section3 = extract_heading_block(risk_md, r"^##\s+3\.\s+Dimensional Breakdown")
    result: dict[str, str] = {}
    # Each sub-section starts with ### FINDING-ID — ...
    sub_pat = re.compile(r"(?m)^###\s+([\w-]+)\s+—", re.MULTILINE)
    matches = list(sub_pat.finditer(section3))
    for i, m in enumerate(matches):
        fid = m.group(1).strip()
        start = m.end()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(section3)
        result[fid] = section3[start:end].strip()
    return result


def get_attack_tree_mermaid(attack_trees_dir: Path, finding_id: str) -> str:
    """Load and return the mermaid source from an attack tree file, or empty string."""
    # Attack tree files are named like T-13.md or I-4.md
    candidate = attack_trees_dir / f"{finding_id}.md"
    if not candidate.is_file():
        return ""
    content = read_file(candidate)
    # Extract mermaid block
    m = re.search(r"```mermaid\s*(.*?)```", content, re.DOTALL)
    if m:
        return m.group(1).strip()
    return ""


def parse_threats_tables(threats_md: str) -> dict[str, str]:
    """
    Extract the full STRIDE and AI threat tables from threats.md.
    Returns a dict of section_name → table content.
    """
    tables = {}
    # Match all ### 3.x / 4.x subsections
    sub_pat = re.compile(r"(?m)^(#{2,4})\s+((?:\d+\.)?\d+\.?\s+.+?)(?:\s*\(.*?\))?\s*\n")
    matches = list(sub_pat.finditer(threats_md))
    for i, m in enumerate(matches):
        level_str = m.group(1)
        level = len(level_str)
        name = m.group(2).strip()
        # Only pick STRIDE/AI/Recommended sections
        if not re.match(r"^(3\.|4\.|7\.)", name):
            continue
        start = m.end()
        # find next heading of same or higher level
        stop_pat = re.compile(rf"(?m)^#{{{1},{level}}}[\s#]")
        m_stop = stop_pat.search(threats_md, start)
        end = m_stop.start() if m_stop else len(threats_md)
        tables[name] = threats_md[start:end].strip()
    return tables


def extract_governance_table(risk_md: str) -> str:
    """Extract the governance fields table from risk-scores.md §4."""
    return extract_heading_block(risk_md, r"^##\s+4\.\s+Governance Fields")


def extract_scoring_methodology(risk_md: str) -> str:
    """Extract the scoring methodology section from risk-scores.md §5."""
    return extract_heading_block(risk_md, r"^##\s+5\.\s+Scoring Methodology")


def parse_metadata(threats_md: str, risk_md: str) -> dict:
    """Extract scan metadata from YAML frontmatter."""
    meta = {
        "date": datetime.date.today().isoformat(),
        "classification": "confidential",
        "schema_version": "1.4",
        "run_id": "",
        "finding_count": 0,
        "risk_distribution": {},
        "scoring_weights": {},
    }
    # Strip ```yaml ... ``` fences some LLMs wrap around frontmatter
    def strip_fences(text: str) -> str:
        text = re.sub(r"^```ya?ml\s*\n", "", text, flags=re.MULTILINE)
        text = re.sub(r"\n```\s*$", "", text, flags=re.MULTILINE)
        return text

    threats_stripped = strip_fences(threats_md)
    risk_stripped = strip_fences(risk_md)

    # From threats.md frontmatter
    fm_m = re.search(r"^---\s*\n(.*?)\n---\s*", threats_stripped, re.DOTALL | re.MULTILINE)
    if fm_m:
        fm = fm_m.group(1)
        for key, field in [("date", "date"), ("classification", "classification"),
                           ("schema_version", "schema_version"), ("run_id", "run_id")]:
            m = re.search(rf'{field}:\s*["\']?([^"\'\'\n]+)["\']?', fm)
            if m:
                meta[key] = m.group(1).strip()

    # From risk-scores.md: scoring weights
    fm_r = re.search(r"^---\s*\n(.*?)\n---\s*", risk_stripped, re.DOTALL | re.MULTILINE)
    if fm_r:
        fm = fm_r.group(1)
        weights = {}
        for w in ["cvss_base", "exploitability", "scalability", "reachability"]:
            m = re.search(rf"{w}:\s*([\d.]+)", fm)
            if m:
                weights[w] = float(m.group(1))
        if weights:
            meta["scoring_weights"] = weights

    return meta


def parse_risk_summary(risk_md: str) -> dict:
    """Extract severity distribution from risk-scores.md, handling multiple formats."""
    severity_words = {"critical", "high", "medium", "low", "note"}
    summary: dict[str, str] = {}

    # Try specific heading patterns only — do NOT fall back to whole-doc scan
    # (whole-doc scan picks up numeric data rows from dimensional breakdown)
    patterns = [
        r"^###\s+Severity Distribution",
        r"\*\*Severity Distribution",
    ]
    section = ""
    for pat in patterns:
        section = extract_heading_block(risk_md, pat)
        if section:
            break
    if not section:
        return summary  # caller will derive counts from risk_rows

    for line in section.splitlines():
        line = line.strip()
        if not line.startswith("|") or re.match(r"^\|[-\s|]+\|$", line):
            continue
        parts = [p.strip() for p in line.split("|")[1:-1]]
        if len(parts) < 2:
            continue
        label = re.sub(r"[^a-zA-Z]", "", parts[0]).lower()
        if label in severity_words:
            key = label.capitalize()
            # Only accept pure numeric counts
            count = parts[1].strip()
            if re.match(r"^\d+$", count):
                summary[key] = count
    return summary


# ---------------------------------------------------------------------------
# Report Builder
# ---------------------------------------------------------------------------

def build_combined_report(output_dir: Path) -> str:
    """Assemble the full combined-report.md content string."""

    # ── File paths
    threats_path = output_dir / "threats.md"
    report_path = output_dir / "threat-report.md"
    risk_path = output_dir / "risk-scores.md"
    arch_path = output_dir / "architecture.md"
    if not arch_path.is_file():
        arch_path = output_dir / "architecture_discovered.md"
    attack_trees_dir = output_dir / "attack-trees"

    # ── Raw content
    threats_md = read_file(threats_path)
    report_md = read_file(report_path)
    risk_md = read_file(risk_path)
    arch_md = read_file(arch_path)

    # ── Parse metadata
    meta = parse_metadata(threats_md, risk_md)
    risk_rows = parse_risk_table(risk_md)
    risk_dimensional = parse_risk_dimensional_sections(risk_md)
    gov_table = extract_governance_table(risk_md)
    scoring_method = extract_scoring_methodology(risk_md)

    # Group findings by severity
    critical = [r for r in risk_rows if r["severity"].lower() == "critical"]
    high = [r for r in risk_rows if r["severity"].lower() == "high"]
    medium = [r for r in risk_rows if r["severity"].lower() == "medium"]
    low_note = [r for r in risk_rows if r["severity"].lower() in ("low", "note")]

    # Derive severity distribution directly from parsed rows (most reliable)
    risk_summary = {
        "Critical": str(len(critical)),
        "High": str(len(high)),
        "Medium": str(len(medium)),
        "Low": str(len([r for r in risk_rows if r["severity"].lower() == "low"])),
        "Note": str(len([r for r in risk_rows if r["severity"].lower() == "note"])),
    }

    finding_count = len(risk_rows)
    today = meta.get("date", datetime.date.today().isoformat())

    # ── Extract narrative sections
    exec_summary = extract_heading_block(report_md.strip(), r"^##\s+1\.\s+Executive Summary")
    arch_overview = extract_heading_block(report_md.strip(), r"^##\s+2\.\s+Architecture")
    remediation = extract_heading_block(report_md.strip(), r"^##\s+6\.\s+Remediation Roadmap")
    methodology_limits = extract_heading_block(report_md.strip(), r"^##\s+7\.\s+Methodology")

    # Risk exec summary from risk-scores.md §1 narrative
    risk_exec = extract_heading_block(risk_md.strip(), r"^##\s+1\.\s+Executive Summary")

    # Promoted findings inventory
    pfi_section = extract_heading_block(threats_md, r"^##\s+0\.\s+Promoted Findings Inventory")

    # ── Assemble sections of the report
    lines: list[str] = []

    target_name = get_target_name(meta, output_dir)
    target_input_source = get_target_input_source(meta, threats_md)

    # ═══ COVER PAGE ═══════════════════════════════════════════════════════════
    lines.append("<!-- combined-report.md — Auto-generated by tachi. Do not hand-edit. -->")
    lines.append("")
    lines.append("---")
    lines.append("")
    lines.append('<div align="center">')
    lines.append("")
    lines.append("# Threat Modeling & Security Risk Assessment")
    lines.append(f"### **Target Assessment Scope:** `{target_name}`")
    lines.append("")
    lines.append("</div>")
    lines.append("")
    lines.append("| Assessment Executive Metadata | Specification / Value |")
    lines.append("|-------------------------------|-----------------------|")
    lines.append(f"| **Target Application / Repository** | `{target_name}` |")
    lines.append(f"| **Target Input Source** | {target_input_source} |")
    lines.append(f"| **Assessment Date** | {today} |")
    lines.append(f"| **Data Classification** | `{meta.get('classification', 'confidential').upper()}` |")
    lines.append(f"| **Total Scored Findings** | **{finding_count}** |")
    lines.append(f"| **Threat Modeling Framework** | `OWASP STRIDE & MAESTRO Security Model` |")
    lines.append(f"| **Assessment Execution Run ID** | `{meta.get('run_id', 'N/A')}` |")
    lines.append(f"| **Engine & Schema Version** | `v{meta.get('schema_version', '1.4')}` |")
    lines.append("")
    lines.append("### 📊 Severity Distribution Breakdown")
    lines.append("")
    lines.append("| Severity Band | Count | Governance Action SLA |")
    lines.append("|---------------|-------|-----------------------|")
    lines.append(f"| {severity_badge('Critical')} | **{risk_summary.get('Critical', '0')}** | Immediate Emergency Fix (**24 Hours**) |")
    lines.append(f"| {severity_badge('High')} | **{risk_summary.get('High', '0')}** | High Priority Fix (**7 Days**) |")
    lines.append(f"| {severity_badge('Medium')} | **{risk_summary.get('Medium', '0')}** | Standard Remediation (**30 Days**) |")
    lines.append(f"| {severity_badge('Low')} | **{risk_summary.get('Low', '0')}** | Routine Maintenance (**90 Days**) |")
    lines.append(f"| {severity_badge('Note')} | **{risk_summary.get('Note', '0')}** | Informational / Guidance |")
    lines.append("")
    lines.append("---")
    lines.append("")
    lines.append("> [!NOTE]")
    lines.append("> ### 📐 Risk Scoring Notation, Formulas & Scaling Matrix")
    lines.append("> ")
    lines.append("> All security findings are evaluated using a multi-dimensional risk scoring model combining intrinsic CVSS v3.1 base metrics with contextual environmental threat vectors.")
    lines.append("> ")
    lines.append("> #### **1. Composite Risk Score Calculation Formula**")
    lines.append("> $$\\text{Composite Score} = (0.35 \\times \\text{CVSS}) + (0.30 \\times \\text{Exploitability}) + (0.15 \\times \\text{Scalability}) + (0.20 \\times \\text{Reachability})$$")
    lines.append("> ")
    lines.append("> #### **2. Metric Component Scaling ($0.0 - 10.0$)**")
    lines.append("> - **CVSS Base Score ($35\\%$)**: Intrinsic severity score based on CVSS v3.1 standard (Attack Vector, Privileges Required, Scope, Impact).")
    lines.append("> - **Exploitability Metric ($30\\%$)**: Rates technical skill requirements, prerequisite access barriers, automation capability, and detection difficulty.")
    lines.append("> - **Scalability Metric ($15\\%$)**: Rates attack repeatability across targets, concurrent blast radius, and compute resource bounds.")
    lines.append("> - **Reachability Metric ($20\\%$)**: Rates network perimeter location, trust boundary positioning, and architectural defense-in-depth controls.")
    lines.append("> ")
    lines.append("> #### **3. Severity Classification Matrix**")
    lines.append("> | Severity Band | Composite Score Range | Action Required & SLA |")
    lines.append("> |---------------|-----------------------|-----------------------|")
    lines.append("> | 🔴 **CRITICAL** | **9.0 – 10.0** | Emergency mitigation required within **24 Hours** |")
    lines.append("> | 🟠 **HIGH** | **7.0 – 8.9** | Scheduled engineering fix required within **7 Days** |")
    lines.append("> | 🟡 **MEDIUM** | **4.0 – 6.9** | Standard sprint backlog item; fix within **30 Days** |")
    lines.append("> | 🟢 **LOW** | **0.1 – 3.9** | Review during routine maintenance (**90 Days**) |")
    lines.append("> | 🔵 **NOTE** | **0.0** | Informational security best practice |")
    lines.append("")
    lines.append("---")
    lines.append("")

    # ═══ 1. EXECUTIVE SUMMARY ══════════════════════════════════════════════════
    lines.append("## 1. Executive Summary")
    lines.append("")
    if exec_summary:
        lines.append(exec_summary)
    else:
        lines.append("*Executive summary not available.*")
    lines.append("")
    lines.append("---")
    lines.append("")

    # ═══ 2. ARCHITECTURE & ATTACK SURFACE ══════════════════════════════════════
    lines.append("## 2. Architecture & Attack Surface Overview")
    lines.append("")
    if arch_overview:
        lines.append(arch_overview)
    else:
        lines.append("*Architecture overview not available.*")
    lines.append("")
    lines.append("---")
    lines.append("")

    # ═══ 3. RISK SCORE SUMMARY ══════════════════════════════════════════════════
    lines.append("## 3. Risk Score Summary")
    lines.append("")
    if risk_exec:
        lines.append(risk_exec)
    lines.append("")
    if risk_rows:
        lines.append("### All Findings — Sorted by Risk Score")
        lines.append("")
        lines.append("| ID | Category | Component | CVSS | Exploit | Scal. | Reach | Composite | Severity | Affected Assets |")
        lines.append("|----|----------|-----------|------|---------|-------|-------|-----------|----------|-----------------|")
        for r in risk_rows:
            sev_str = severity_badge(r["severity"])
            lines.append(
                f"| {r['id']} | {r['category']} | {r['component']} | {r['cvss']} | "
                f"{r['exploit']} | {r['scal']} | {r['reach']} | **{r['composite']}** | {sev_str} | {r['assets']} |"
            )
        lines.append("")
        lines.append(
            "> **Composite formula:** `0.35 × CVSS + 0.30 × Exploitability + 0.15 × Scalability + 0.20 × Reachability`"
        )
    lines.append("")
    lines.append("---")
    lines.append("")

    # ═══ 4. CRITICAL FINDINGS ════════════════════════════════════════════════════
    if critical:
        lines.append("## 4. 🔴 Critical Findings")
        lines.append("")
        lines.append(
            "> These findings represent immediate, high-confidence risks requiring urgent remediation."
        )
        lines.append("")
        for r in critical:
            fid = r["id"]
            lines.append(f"### {fid} — {r['category']} — Composite Score {r['composite']}")
            lines.append("")
            lines.append(f"| Field | Value |")
            lines.append(f"|-------|-------|")
            lines.append(f"| **Severity** | {severity_badge(r['severity'])} |")
            lines.append(f"| **Component** | `{r['component']}` |")
            lines.append(f"| **MAESTRO Layer** | {r['maestro']} |")
            lines.append(f"| **CVSS Base Score** | {r['cvss']} |")
            lines.append(f"| **Exploitability** | {r['exploit']} |")
            lines.append(f"| **Scalability** | {r['scal']} |")
            lines.append(f"| **Reachability** | {r['reach']} |")
            lines.append(f"| **Composite Score** | **{r['composite']}** |")
            lines.append(f"| **Affected Assets** | {r['assets']} |")
            lines.append("")

            # Dimensional detail
            dim = risk_dimensional.get(fid, "")
            if dim:
                lines.append("**Dimensional Analysis:**")
                lines.append("")
                lines.append(dim)
                lines.append("")

            # Attack tree
            at_mermaid = get_attack_tree_mermaid(attack_trees_dir, fid)
            if at_mermaid:
                lines.append("**Attack Tree:**")
                lines.append("")
                lines.append("```mermaid")
                lines.append(at_mermaid)
                lines.append("```")
                lines.append("")

            lines.append("---")
            lines.append("")

    # ═══ 5. HIGH FINDINGS ════════════════════════════════════════════════════════
    if high:
        lines.append("## 5. 🟠 High Findings")
        lines.append("")
        lines.append(
            "> High-severity findings that should be addressed within the remediation SLA (typically 7 days)."
        )
        lines.append("")
        for r in high:
            fid = r["id"]
            lines.append(f"### {fid} — {r['category']} — Composite Score {r['composite']}")
            lines.append("")
            lines.append(f"| Field | Value |")
            lines.append(f"|-------|-------|")
            lines.append(f"| **Severity** | {severity_badge(r['severity'])} |")
            lines.append(f"| **Component** | `{r['component']}` |")
            lines.append(f"| **MAESTRO Layer** | {r['maestro']} |")
            lines.append(f"| **CVSS Base Score** | {r['cvss']} |")
            lines.append(f"| **Exploitability** | {r['exploit']} |")
            lines.append(f"| **Scalability** | {r['scal']} |")
            lines.append(f"| **Reachability** | {r['reach']} |")
            lines.append(f"| **Composite Score** | **{r['composite']}** |")
            lines.append(f"| **Affected Assets** | {r['assets']} |")
            lines.append("")

            dim = risk_dimensional.get(fid, "")
            if dim:
                lines.append("**Dimensional Analysis:**")
                lines.append("")
                lines.append(dim)
                lines.append("")

            at_mermaid = get_attack_tree_mermaid(attack_trees_dir, fid)
            if at_mermaid:
                lines.append("**Attack Tree:**")
                lines.append("")
                lines.append("```mermaid")
                lines.append(at_mermaid)
                lines.append("```")
                lines.append("")

            lines.append("---")
            lines.append("")

    # ═══ 6. MEDIUM FINDINGS (abbreviated) ════════════════════════════════════════
    if medium:
        lines.append("## 6. 🟡 Medium Findings")
        lines.append("")
        lines.append("| ID | Category | Component | CVSS | Composite | Affected Assets |")
        lines.append("|----|----------|-----------|------|-----------|-----------------|")
        for r in medium:
            lines.append(
                f"| {r['id']} | {r['category']} | {r['component']} | {r['cvss']} | **{r['composite']}** | {r['assets']} |"
            )
        lines.append("")

        for r in medium:
            fid = r["id"]
            dim = risk_dimensional.get(fid, "")
            if dim:
                lines.append(f"**{fid} — Dimensional Analysis:**")
                lines.append("")
                lines.append(dim)
                lines.append("")
        lines.append("---")
        lines.append("")

    # ═══ 7. LOW / NOTE FINDINGS ══════════════════════════════════════════════════
    if low_note:
        lines.append("## 7. 🟢 Low & Note Findings")
        lines.append("")
        lines.append(
            "> These findings have been retained and dispositioned. "
            "They are primarily SAST false positives or low-risk observations."
        )
        lines.append("")
        lines.append("| ID | Category | Component | CVSS | Composite | Severity | Affected Assets |")
        lines.append("|----|----------|-----------|------|-----------|----------|-----------------|")
        for r in low_note:
            sev_str = severity_badge(r["severity"])
            lines.append(
                f"| {r['id']} | {r['category']} | {r['component']} | {r['cvss']} | "
                f"{r['composite']} | {sev_str} | {r['assets']} |"
            )
        lines.append("")
        lines.append("---")
        lines.append("")

    # ═══ 8. REMEDIATION ROADMAP ══════════════════════════════════════════════════
    lines.append("## 8. Remediation Roadmap")
    lines.append("")
    if remediation:
        lines.append(remediation)
    else:
        lines.append("*Remediation roadmap not available.*")
    lines.append("")
    lines.append("---")
    lines.append("")

    # ═══ 9. GOVERNANCE SLA TABLE ══════════════════════════════════════════════════
    lines.append("## 9. Governance & SLA")
    lines.append("")
    if gov_table:
        lines.append(gov_table)
    else:
        lines.append("*Governance table not available.*")
    lines.append("")
    lines.append("---")
    lines.append("")

    # ═══ 10. PROMOTED FINDINGS INVENTORY ══════════════════════════════════════════
    if pfi_section:
        lines.append("## 10. Promoted Findings Inventory")
        lines.append("")
        lines.append(
            "> Structured catalog of source-code security findings inventoried during static & architectural analysis."
        )
        lines.append("")
        lines.append(format_pfi_table(pfi_section))
        lines.append("")
        lines.append("---")
        lines.append("")

    # ═══ 11. SCORING METHODOLOGY ══════════════════════════════════════════════════
    lines.append("## 11. Scoring Methodology")
    lines.append("")
    if scoring_method:
        lines.append(scoring_method)
    else:
        lines.append("*Scoring methodology not available.*")
    lines.append("")
    lines.append("---")
    lines.append("")

    # ═══ 12. METHODOLOGY, COVERAGE & LIMITATIONS ══════════════════════════════════
    lines.append("## 12. Methodology, Coverage & Limitations")
    lines.append("")
    if methodology_limits:
        lines.append(methodology_limits)
    else:
        lines.append("*Methodology and limitations section not available.*")
    lines.append("")
    lines.append("---")
    lines.append("")

    # ═══ FOOTER ════════════════════════════════════════════════════════════════════
    lines.append(
        f"*This combined report was auto-generated by tachi on {today}. "
        "Classification: CONFIDENTIAL. Do not distribute without authorisation.*"
    )
    lines.append("")

    return "\n".join(lines)


# ---------------------------------------------------------------------------
# Entry Point
# ---------------------------------------------------------------------------

def main() -> int:
    parser = argparse.ArgumentParser(
        description="Generate a combined client-deliverable threat modeling report."
    )
    parser.add_argument(
        "--output-dir",
        required=True,
        help="Path to tachi output directory containing threats.md, risk-scores.md, etc.",
    )
    parser.add_argument(
        "--output-file",
        default=None,
        help="Override output file path. Defaults to <output-dir>/combined-report.md.",
    )
    args = parser.parse_args()

    output_dir = Path(args.output_dir).resolve()
    if not output_dir.is_dir():
        print(f"::error::Output directory does not exist: {output_dir}", file=sys.stderr)
        return 1

    output_file = Path(args.output_file).resolve() if args.output_file else output_dir / "combined-report.md"

    # Sanity check — need at least threats.md
    if not (output_dir / "threats.md").is_file():
        print(f"::error::threats.md not found in {output_dir}", file=sys.stderr)
        return 1

    try:
        report_content = build_combined_report(output_dir)
        output_file.write_text(report_content, encoding="utf-8")
        print(f"Generated combined-report.md successfully: {output_file}")

        # Attempt PDF generation via npx md-to-pdf if available
        try:
            pdf_path = output_file.with_suffix(".pdf")
            print(f"Attempting PDF compilation for {output_file.name}...")
            res = subprocess.run(
                ["npx", "-y", "md-to-pdf", str(output_file)],
                capture_output=True,
                text=True,
                timeout=60
            )
            if res.returncode == 0 and pdf_path.is_file():
                print(f"Generated combined-report.pdf successfully: {pdf_path}")
            else:
                print(f"PDF generation skipped or completed with status {res.returncode}")
        except Exception as pdf_err:
            print(f"Note: PDF generation skipped ({pdf_err}). combined-report.md is ready.")

        return 0
    except Exception as e:
        print(f"::error::Failed to generate combined report: {e}", file=sys.stderr)
        import traceback
        traceback.print_exc()
        return 1


if __name__ == "__main__":
    sys.exit(main())

