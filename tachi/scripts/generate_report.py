import subprocess
import sys
import os
import re
import datetime
import argparse

def main():
    parser = argparse.ArgumentParser(description="Tachi Threat Report CLI helper")
    parser.add_argument("--threats", default="/Users/sagaryadav/threat-modeling/tachi/juice-shop-output/threats.md", help="Path to threats.md file")
    parser.add_argument("--output-dir", default="/Users/sagaryadav/threat-modeling/tachi/juice-shop-output", help="Directory where outputs should be saved")
    args = parser.parse_args()

    # File paths
    env_file = '/Users/sagaryadav/threat-modeling/tachi/.env'
    llm_client = '/Users/sagaryadav/threat-modeling/tachi/scripts/tachi_llm_client.py'
    system_prompt_path = '/Users/sagaryadav/threat-modeling/tachi/.claude/agents/tachi/threat-report.md'
    
    user_prompt_path = args.threats
    output_dir = args.output_dir
    raw_output_path = os.path.join(output_dir, 'raw_report_output.txt')

    if not os.path.exists(user_prompt_path):
        print(f"Error: threats.md file not found at {user_prompt_path}")
        sys.exit(1)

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

    # Create a temporary user prompt that wraps threats.md and specifies the XML tags output format
    temp_user_prompt = os.path.join(output_dir, 'temp_report_user_prompt.txt')
    with open(user_prompt_path, 'r', encoding='utf-8') as f:
        threats_content = f.read()

    today = datetime.date.today().isoformat()

    prompt_instructions = f"""You are the Tachi Threat Report Agent.
Please transform the following threats.md data into the narrative threat report.

Because this is a zero-dependency headless invocation, you must output both `threat-report.md` and all standalone Mermaid attack trees (for Critical and High findings: S-1, T-1, T-2, I-1, D-1, AG-1, LLM-1) in a single response.
Please wrap the content of each file in XML-style tags as shown below. Do not wrap the whole response in any additional markdown code blocks.

<file path="threat-report.md">
---
schema_version: "1.1"
date: "{today}"
source_file: "threats.md"
finding_count: [count]
risk_distribution:
  Critical: [count]
  High: [count]
  Medium: [count]
  Low: [count]
attack_tree_count: [count]
baseline_source: null
baseline_date: null
delta_counts: null
---
## 1. Executive Summary
...
[Rest of narrative report content following the templates/tachi/output-schemas/threat-report.md schema exactly]
</file>

<file path="attack-trees/s-1-attack-tree.md">
```mermaid
flowchart TD
...
```
</file>

[And so on for other Critical/High findings if any exist in the threat model]

Here is the input threats.md content:
---
{threats_content}
---
"""

    with open(temp_user_prompt, 'w', encoding='utf-8') as f:
        f.write(prompt_instructions)

    print(f"Invoking tachi_llm_client.py for report generation on {user_prompt_path}...")
    cmd = [
        sys.executable,
        llm_client,
        "--provider", "openai",
        "--model", "gpt-4o",
        "--system-prompt", system_prompt_path,
        "--user-prompt", temp_user_prompt,
        "--output", raw_output_path
    ]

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
        print("Warning: No <file path=\"...\"> tags found. Saving raw output as threat-report.md.")
        # Fallback to saving whole response
        modified_raw = re.sub(r'date:\s*["\']\d{4}-\d{2}-\d{2}["\']', f'date: "{today}"', raw_content)
        with open(os.path.join(output_dir, 'threat-report.md'), 'w', encoding='utf-8') as f:
            f.write(modified_raw)
    else:
        # Ensure attack-trees directory exists
        os.makedirs(os.path.join(output_dir, 'attack-trees'), exist_ok=True)
        for path_rel, content in matches:
            full_path = os.path.join(output_dir, path_rel)
            # Ensure parent directory exists
            os.makedirs(os.path.dirname(full_path), exist_ok=True)
            if path_rel == 'threat-report.md':
                content = re.sub(r'date:\s*["\']\d{4}-\d{2}-\d{2}["\']', f'date: "{today}"', content)
            with open(full_path, 'w', encoding='utf-8') as f:
                f.write(content.strip() + '\n')
            print(f"Wrote file: {path_rel}")

    # Clean up temp prompt
    if os.path.exists(temp_user_prompt):
        os.remove(temp_user_prompt)

    print("Report and attack trees generation complete.")

if __name__ == "__main__":
    main()
