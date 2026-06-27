import subprocess
import sys
import os
import re
import datetime

# File paths
env_file = '/Users/sagaryadav/threat-modeling/tachi/.env'
llm_client = '/Users/sagaryadav/threat-modeling/tachi/scripts/tachi_llm_client.py'
system_prompt_path = '/Users/sagaryadav/threat-modeling/tachi/.claude/agents/tachi/orchestrator.md'
user_prompt_path = '/Users/sagaryadav/threat-modeling/sentrix-architecture.md'
raw_output_path = '/Users/sagaryadav/threat-modeling/sentrix-output/raw_threats_output.txt'
output_dir = '/Users/sagaryadav/threat-modeling/sentrix-output'

# Load env variables
env = os.environ.copy()
if os.path.exists(env_file):
    with open(env_file, 'r') as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith('#'):
                key, val = line.split('=', 1)
                env[key.strip()] = val.strip()

# Create output dir if not exists
os.makedirs(output_dir, exist_ok=True)

# Create a temporary user prompt that wraps architecture and specifies the XML tags output format
temp_user_prompt = '/Users/sagaryadav/threat-modeling/sentrix-output/temp_threats_user_prompt.txt'
with open(user_prompt_path, 'r', encoding='utf-8') as f:
    architecture_content = f.read()

today = datetime.date.today().isoformat()
run_id = datetime.datetime.now().strftime("%Y-%m-%dT%H-%M-%S")

prompt_instructions = f"""You are the Tachi Orchestrator Agent.
Please analyze the following architecture description and generate the threat model artifacts.

Because this is a zero-dependency headless invocation, you must output threats.md, threats.sarif, and threat-report.md in a single response, along with any required attack tree files in the format `<file path="attack-trees/{{finding-id}}.md">`.
Please wrap the content of each file in XML-style tags as shown below. Do not wrap the whole response in any additional markdown code blocks.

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
source_file: "sentrix-architecture.md"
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

with open(temp_user_prompt, 'w', encoding='utf-8') as f:
    f.write(prompt_instructions)

print("Invoking tachi_llm_client.py for threat modeling...")
cmd = [
    sys.executable,
    llm_client,
    "--provider", "openai",
    "--model", "gpt-4o",
    "--max-tokens", "16384",
    "--system-prompt", system_prompt_path,
    "--user-prompt", temp_user_prompt,
    "--output", raw_output_path,
    "--timeout", "600"
]

base_url_resolved = env.get("OPENAI_BASE_URL") or env.get("OPENAI_API_BASE")
if base_url_resolved:
    cmd += ["--base-url", base_url_resolved]

res = subprocess.run(cmd, env=env, capture_output=True, text=True)
if res.returncode != 0:
    print(f"Error running LLM client: {res.stderr}")
    sys.exit(1)

print("LLM response received. Parsing files...")
with open(raw_output_path, 'r', encoding='utf-8') as f:
    raw_content = f.read()

# Regular expression to extract file path and content
file_re = re.compile(r'<file\s+path="([^"]+)">\s*(.*?)\s*</file>', re.DOTALL)
matches = file_re.findall(raw_content)

if not matches:
    print("Warning: No <file path=\"...\"> tags found. Saving raw output as threats.md.")
    with open(os.path.join(output_dir, 'threats.md'), 'w', encoding='utf-8') as f:
        f.write(raw_content)
else:
    for path_rel, content in matches:
        full_path = os.path.join(output_dir, path_rel)
        os.makedirs(os.path.dirname(full_path), exist_ok=True)
        if path_rel in ('threats.md', 'threat-report.md'):
            content = re.sub(r'date:\s*["\']\d{4}-\d{2}-\d{2}["\']', f'date: "{today}"', content)
        with open(full_path, 'w', encoding='utf-8') as f:
            f.write(content.strip() + '\n')
        print(f"Wrote file: {path_rel}")

# Clean up temp prompt
if os.path.exists(temp_user_prompt):
    os.remove(temp_user_prompt)

# Generate threats.sarif deterministically from threats.md
print("Generating threats.sarif from threats.md...")
sarif_cmd = [
    sys.executable,
    '/Users/sagaryadav/threat-modeling/tachi/scripts/generate-threats-sarif.py',
    os.path.join(output_dir, 'threats.md'),
    os.path.join(output_dir, 'threats.sarif')
]
res_sarif = subprocess.run(sarif_cmd, capture_output=True, text=True)
if res_sarif.returncode != 0:
    print(f"Warning: Failed to generate threats.sarif: {res_sarif.stderr}")
else:
    print("Wrote file: threats.sarif")

print("Threat modeling complete.")
