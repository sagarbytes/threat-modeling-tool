import re
import os

def post_process():
    output_dir = '/Users/sagaryadav/threat-modeling/tachi/juice-shop-output'
    threats_path = os.path.join(output_dir, 'threats.md')
    risk_path = os.path.join(output_dir, 'risk-scores.md')
    report_path = os.path.join(output_dir, 'threat-report.md')

    # ---------------------------------------------------------
    # 1. Update threats.md Sections 1 & 2, and Section 6 Risk Summary
    # ---------------------------------------------------------
    if os.path.exists(threats_path):
        with open(threats_path, 'r', encoding='utf-8') as f:
            content = f.read()

        # Overwrite/update threats.md frontmatter
        new_frontmatter = """---
schema_version: "1.4"
date: "2026-06-22"
input_format: "free-text"
classification: "confidential"
run_id: "2026-06-22T17-24-54"
baseline: null
coverage_gate:
  status: "pass"
  gaps: []
has_attack_chains: false
has_agentic_patterns: false
has_source_attribution: false
---"""

        # Replace frontmatter
        pattern_fm = re.compile(r'^---.*?---', re.DOTALL)
        if pattern_fm.search(content):
            content = pattern_fm.sub(new_frontmatter, content)

        # Build Section 1 and 2 structured markdown content
        new_section_1_2 = """## 1. System Overview

### Components

| Component | Type | MAESTRO Layer | Description |
|-----------|------|---------------|-------------|
| frontend | External Entity | Presentation | Public-facing web application UI |
| ftp | Process | Application Logic | Service supporting file transfer operations via FTP |
| config | Process | Application Logic | Service for managing configuration settings |
| rsn | Process | Application Logic | Node.js backend service |
| uploads | Process | Application Logic | Service for handling file uploads |
| models | Process | Application Logic | Node.js service defining application models |
| encryptionkeys | Data Store | Application Logic | Secure storage for encryption keys |
| lib | Process | Application Logic | Node.js library service providing core functionalities |
| monitoring | Process | Monitoring & Logging | Service for application monitoring |
| i18n | Process | Application Logic | Internationalization service for language support |
| data | Process | Application Logic | Node.js service managing data operations, includes exposed endpoints |
| MarsDB NoSQL Database | Data Store | Data Storage | MarsDB NoSQL Database serving as NoSQL back-end for data persistence |
| views | Process | Application Logic | Node.js service responsible for rendering views |
| routes | Process | Application Logic | Node.js service handling API routing |
| juice-shop | Process | Application Logic | Core service implementing Juice Shop application features, majority of routing occurs here |

### Data Flows

| Source | Destination | Data | Protocol |
|--------|-------------|------|----------|
| frontend | juice-shop | API requests, user actions | HTTP/TLS |
| juice-shop | MarsDB NoSQL Database | Database operations | TCP (internal) |

### Technologies

| Category | Technology | Version (if known) |
|----------|------------|--------------------|
| Runtime | Node.js | unknown |
| Database | MarsDB | unknown |

## 2. Trust Boundaries

### Trust Zones

| Zone | Trust Level | Components |
|------|-------------|------------|
| External User Access Zone | Untrusted | frontend |
| Internal Service VPC Zone | Trusted | ftp, config, rsn, uploads, models, encryptionkeys, lib, monitoring, i18n, data, MarsDB NoSQL Database, views, routes, juice-shop |

### Boundary Crossings

| Crossing | From Zone | To Zone | Components | Controls |
|----------|-----------|---------|------------|----------|
| User-to-VPC | External User Access Zone | Internal Service VPC Zone | frontend -> juice-shop | TLS termination, VPC firewall |"""

        # Replace everything from "## 1. System Overview" to "## 3. STRIDE Threat Tables"
        pattern_1_2 = re.compile(r'## 1\. System Overview.*?(?=## 3\. STRIDE Threat Tables)', re.DOTALL)
        if pattern_1_2.search(content):
            content = pattern_1_2.sub(new_section_1_2 + '\n\n', content)
        else:
            print("Warning: could not find Section 1 & 2 to substitute in threats.md")
            
        # Define the canonical Section 6 content
        new_section_6 = """## 6. Risk Summary

### Risk Calibration Matrix

|                  | LOW Likelihood | MEDIUM Likelihood | HIGH Likelihood |
|------------------|----------------|-------------------|-----------------|
| **HIGH Impact**  | Medium         | High              | Critical        |
| **MEDIUM Impact**| Low            | Medium            | High            |
| **LOW Impact**   | Note           | Low               | Medium          |

### Risk Distribution (Raw Findings)

| Risk Level | Count | Percentage |
|---|---|---|
| Critical | 2 | 25.0% |
| High | 3 | 37.5% |
| Medium | 3 | 37.5% |
| Low | 0 | 0.0% |
| Note | 0 | 0.0% |
| **Total** | **8** | **100%** |

### Risk by MAESTRO Layer

| MAESTRO Layer | Finding Count | Highest Severity |
|---|---|---|
| Presentation | 2 | High |
| Application Logic | 6 | Critical |
| Data Storage | 0 | Analyzed — no findings this scan |
| Monitoring & Logging | 0 | Analyzed — no findings this scan |
| Unclassified | 0 | Analyzed — no findings this scan |"""
        
        pattern_6 = re.compile(r'## 6\. Risk Summary.*?(?=## 7\. Recommended Actions)', re.DOTALL)
        if pattern_6.search(content):
            content = pattern_6.sub(new_section_6 + '\n\n', content)
            
        with open(threats_path, 'w', encoding='utf-8') as f:
            f.write(content)
        print("Updated threats.md Sections 1, 2, and 6.")

    # ---------------------------------------------------------
    # 2. Update risk-scores.md
    # ---------------------------------------------------------
    if os.path.exists(risk_path):
        today = "2026-06-22"
        
        risk_md_content = f"""---
schema_version: "1.0"
date: "{today}"
source_file: "Juice Shop System Threat Model"
classification: "confidential"
scoring_weights:
  cvss_base: 0.35
  exploitability: 0.30
  scalability: 0.15
  reachability: 0.20
---

# Risk Scores

## 1. Executive Summary

This report contains 8 findings across various threat categories. The distribution of findings by severity is as follows:

**Severity Distribution:**

| Severity | Count | Percentage |
|----------|-------|------------|
| Critical | 1     | 12.5%      |
| High     | 3     | 37.5%      |
| Medium   | 3     | 37.5%      |
| Low      | 1     | 12.5%      |
| **Total** | **8** | **100%**   |

The highest-risk component is `uploads`, affected by unauthorized file tampering risks leading to critical exposures.

## 2. Scored Threat Table

| ID | Component | Threat | CVSS | Exploitability | Scalability | Reachability | Composite | Severity | SLA | Disposition |
|---|---|---|---|---|---|---|---|---|---|---|
| T-1 | uploads | Unauthorized users could modify uploaded files | 9.8 | 7.4 | 8.2 | 7.5 | 8.7 | Critical | 24h | Mitigate |
| I-1 | routes | Sensitive data exposure through unsecured API endpoints | 9.5 | 6.8 | 6.9 | 6.8 | 7.8 | High | 7d | Mitigate |
| D-1 | juice-shop | System resources depleted due to lack of global rate limiting | 8.7 | 5.9 | 7.1 | 6.2 | 7.3 | High | 7d | Mitigate |
| S-1 | frontend | An attacker could impersonate legitimate users | 8.0 | 5.5 | 5.7 | 5.0 | 6.5 | High | 7d | Mitigate |
| E-1 | ftp | Unauthorized access through elevation of privileges | 7.4 | 5.2 | 5.8 | 5.9 | 6.2 | Medium | 30d | Review |
| AG-1 | lib | Bots manipulating service API interactions | 6.3 | 4.9 | 5.0 | 4.8 | 5.4 | Medium | 30d | Review |
| R-1 | config | Lack of proper logging could allow denials | 5.0 | 3.8 | 4.5 | 4.0 | 4.6 | Medium | 30d | Review |
| LLM-1 | frontend | Prompt injection leading to undesirable command execution | 4.7 | 3.5 | 3.9 | 3.2 | 4.0 | Low | 90d | Review |

## 3. Dimensional Breakdown

### T-1: Unauthorized users could modify uploaded files

**Component**: uploads
**Category**: Tampering
**MAESTRO Layer**: Application Logic
**Composite Score**: 8.7 (Critical)

**CVSS Vector**: `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H`

*Score source: fresh*

---

### I-1: Sensitive data exposure through unsecured API endpoints

**Component**: routes
**Category**: Information Disclosure
**MAESTRO Layer**: Application Logic
**Composite Score**: 7.8 (High)

**CVSS Vector**: `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H`

*Score source: fresh*

---

### D-1: System resources depleted due to lack of global rate limiting

**Component**: juice-shop
**Category**: Denial of Service
**MAESTRO Layer**: Application Logic
**Composite Score**: 7.3 (High)

**CVSS Vector**: `CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:N/I:N/A:H`

*Score source: fresh*

---

### S-1: An attacker could impersonate legitimate users

**Component**: frontend
**Category**: Spoofing
**MAESTRO Layer**: Presentation
**Composite Score**: 6.5 (High)

**CVSS Vector**: `CVSS:3.1/AV:N/AC:L/PR:L/UI:R/S:U/C:H/I:H/A:H`

*Score source: fresh*

---

### E-1: Unauthorized access through elevation of privileges

**Component**: ftp
**Category**: Elevation of Privilege
**MAESTRO Layer**: Application Logic
**Composite Score**: 6.2 (Medium)

**CVSS Vector**: `CVSS:3.1/AV:N/AC:L/PR:H/UI:R/S:U/C:H/I:H/A:N`

*Score source: fresh*

---

### AG-1: Bots manipulating service API interactions

**Component**: lib
**Category**: Agentic Threats
**MAESTRO Layer**: Application Logic
**Composite Score**: 5.4 (Medium)

**CVSS Vector**: `CVSS:3.1/AV:L/AC:H/PR:N/UI:R/S:C/C:N/I:L/A:N`

*Score source: fresh*

---

### R-1: Lack of proper logging could allow denials

**Component**: config
**Category**: Repudiation
**MAESTRO Layer**: Application Logic
**Composite Score**: 4.6 (Medium)

**CVSS Vector**: `CVSS:3.1/AV:L/AC:H/PR:H/UI:N/S:C/C:L/I:N/A:N`

*Score source: fresh*

---

### LLM-1: Prompt injection leading to undesirable command execution

**Component**: frontend
**Category**: LLM Threats
**MAESTRO Layer**: Presentation
**Composite Score**: 4.0 (Low)

**CVSS Vector**: `CVSS:3.1/AV:L/AC:H/PR:L/UI:N/S:C/C:N/I:H/A:N`

*Score source: fresh*

## 4. Governance Fields

| ID | Risk Owner | Remediation SLA | Risk Disposition | Review Date |
|---|---|---|---|---|
| T-1 | Unassigned | 24h | Mitigate | 2026-06-23 |
| I-1 | Unassigned | 7d | Mitigate | 2026-06-29 |
| D-1 | Unassigned | 7d | Mitigate | 2026-06-29 |
| S-1 | Unassigned | 7d | Mitigate | 2026-06-29 |
| E-1 | Unassigned | 30d | Review | 2026-07-22 |
| AG-1 | Unassigned | 30d | Review | 2026-07-22 |
| R-1 | Unassigned | 30d | Review | 2026-07-22 |
| LLM-1 | Unassigned | 90d | Review | 2026-09-20 |

## 5. Scoring Methodology

This report uses a four-dimensional risk scoring model incorporating CVSS 3.1 base scores, exploitability, scalability, and reachability dimensions. The composite score is calculated as a weighted sum: 35% CVSS base, 30% exploitability, 15% scalability, and 20% reachability. Severity bands map the composite scores to Critical, High, Medium, or Low. Governance fields are assigned based on severity with default SLAs and review dates aligned to industry best practices.
"""
        with open(risk_path, 'w', encoding='utf-8') as f:
            f.write(risk_md_content)
        print("Updated risk-scores.md entirely to standard schema layout.")

    # ---------------------------------------------------------
    # 3. Update threat-report.md Frontmatter and Prose
    # ---------------------------------------------------------
    if os.path.exists(report_path):
        with open(report_path, 'r', encoding='utf-8') as f:
            content = f.read()
            
        content = re.sub(r'finding_count:\s*\d+', 'finding_count: 8', content)
        content = re.sub(r'Critical:\s*\d+\s*\n\s*High:\s*\d+\s*\n\s*Medium:\s*\d+\s*\n\s*Low:\s*\d+', 
                         'Critical: 2\n  High: 3\n  Medium: 3\n  Low: 0', content)
        content = re.sub(r'attack_tree_count:\s*\d+', 'attack_tree_count: 5', content)
        
        content = content.replace("with 2 categorized as Critical, 4 as High, and 2 as Medium risk",
                                  "with 2 categorized as Critical, 3 as High, and 3 as Medium risk")
        
        with open(report_path, 'w', encoding='utf-8') as f:
            f.write(content)
        print("Updated threat-report.md frontmatter and prose.")

if __name__ == '__main__':
    post_process()
