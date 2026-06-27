import re

path = '/Users/sagaryadav/threat-modeling/tachi/juice-shop-output/threats.md'

with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

# Normalize finding IDs (e.g. S01 -> S-1, LLM01 -> LLM-1)
content = re.sub(r'\b(S|T|R|I|D|E|AG|LLM|OI|MI)0*(\d+)\b', r'\1-\2', content)

# Replace H1 section headers with standard H2 numbered headers
content = content.replace('# Section 1: System Overview', '## 1. System Overview')
content = content.replace('# Section 2: Trust Boundaries', '## 2. Trust Boundaries')
content = content.replace('# Section 3: STRIDE Threats', '## 3. STRIDE Threat Tables')
content = content.replace('# Section 4: AI Threats', '## 4. AI Threat Tables')
content = content.replace('# Section 4a: Correlated Findings', '## 4a. Correlated Findings')
content = content.replace('# Section 5: Coverage Matrix', '## 5. Coverage Matrix')
content = content.replace('# Section 6: Risk Summary', '## 6. Risk Summary')
content = content.replace('# Section 7: Recommended Actions', '## 7. Recommended Actions')
content = content.replace('# Section 8: Delta Summary', '## 8. Delta Summary')

# Also replace without Section prefix
content = content.replace('## 3. STRIDE Findings', '## 3. STRIDE Threat Tables')
content = content.replace('## 4. AI Threat Findings', '## 4. AI Threat Tables')
content = content.replace('## 4a. Cross-Component Correlations', '## 4a. Correlated Findings')

# Replace STRIDE H2 subheaders with H3 headers matching template
content = content.replace('## Spoofing\n', '### Spoofing (S)\n')
content = content.replace('## Tampering\n', '### Tampering (T)\n')
content = content.replace('## Repudiation\n', '### Repudiation (R)\n')
content = content.replace('## Information Disclosure\n', '### Information Disclosure (I)\n')
content = content.replace('## Denial of Service\n', '### Denial of Service (D)\n')
content = content.replace('## Elevation of Privilege\n', '### Elevation of Privilege (E)\n')

# Replace AI H2 subheaders with H3 headers matching template
content = content.replace('## Agentic Threats (AG)\n', '### Agentic Threats (AG)\n')
content = content.replace('## LLM Threats (LLM)\n', '### LLM Threats (LLM)\n')

lines = content.split('\n')

# First pass: parse the Component mapping from Section 1
components_meta = {}
in_overview = False
for line in lines:
    if line.startswith('## 1. System Overview'):
        in_overview = True
    elif line.startswith('## 2. Trust Boundaries'):
        in_overview = False
    if in_overview:
        # Match table rows
        if line.startswith('|') and '---' not in line:
            parts = [p.strip() for p in line.split('|')[1:-1]]
            if len(parts) >= 3:
                name = parts[0]
                if name.lower() in ('component', 'component name'):
                    continue
                dfd_type = parts[1]
                maestro = parts[2]
                components_meta[name] = {
                    'dfd_type': dfd_type,
                    'maestro': maestro if maestro else 'Unclassified'
                }

# Helper to calculate risk level
def get_risk_level(likelihood, impact):
    l = likelihood.upper()
    i = impact.upper()
    if i == 'CRITICAL':
        return 'Critical'
    if i == 'HIGH':
        if l == 'HIGH': return 'Critical'
        elif l == 'MEDIUM': return 'High'
        else: return 'Medium'
    elif i == 'MEDIUM':
        if l == 'HIGH': return 'High'
        elif l == 'MEDIUM': return 'Medium'
        else: return 'Low'
    elif i == 'LOW':
        if l == 'HIGH': return 'Medium'
        elif l == 'MEDIUM': return 'Low'
        else: return 'Note'
    return 'Medium'

# Save parsed findings for recommended actions lookup
findings_db = {}

new_lines = []
current_section = None

i = 0
while i < len(lines):
    line = lines[i]
    if line.startswith('## 3. STRIDE Threat Tables'):
        current_section = 'stride'
    elif line.startswith('## 4. AI Threat Tables'):
        current_section = 'ai'
    elif line.startswith('## 7. Recommended Actions'):
        current_section = 'recommended'
    elif line.startswith('## '):
        current_section = None

    if current_section in ('stride', 'ai', 'recommended') and line.startswith('|') and ('id' in line.lower() or 'finding id' in line.lower()):
        # We found a table header! Let's parse and rewrite the whole table.
        header_line = line
        sep_line = lines[i+1]
        
        # Collect rows
        table_rows = []
        j = i + 2
        while j < len(lines) and lines[j].strip().startswith('|'):
            table_rows.append(lines[j])
            j += 1
        
        # Parse column headers to match indices
        headers = [h.strip().lower() for h in header_line.split('|')[1:-1]]
        
        # Build mapping of header name -> index
        idx_map = {}
        for idx, h in enumerate(headers):
            if 'id' in h:
                idx_map['id'] = idx
            elif 'status' in h:
                idx_map['status'] = idx
            elif 'component' in h:
                idx_map['component'] = idx
            elif 'threat' in h or 'action' in h or 'description' in h:
                idx_map['threat'] = idx
            elif 'likelihood' in h:
                idx_map['likelihood'] = idx
            elif 'impact' in h:
                idx_map['impact'] = idx
            elif 'risk' in h:
                idx_map['risk_level'] = idx
            elif 'mitigation' in h:
                idx_map['mitigation'] = idx
            elif 'owasp' in h or 'reference' in h:
                idx_map['owasp'] = idx
                
        new_header = ""
        new_sep = ""
        new_data_rows = []
        
        if current_section == 'stride':
            new_header = "| ID | Status | Component | MAESTRO Layer | Agentic Pattern | Threat | Likelihood | Impact | Risk Level | Mitigation |"
            new_sep = "|---|---|---|---|---|---|---|---|---|---|"
            for row in table_rows:
                parts = [p.strip() for p in row.split('|')[1:-1]]
                fid = parts[idx_map['id']] if 'id' in idx_map else ''
                status = parts[idx_map['status']] if 'status' in idx_map else '[NEW]'
                component = parts[idx_map['component']] if 'component' in idx_map else ''
                threat = parts[idx_map['threat']] if 'threat' in idx_map else ''
                likelihood = parts[idx_map['likelihood']] if 'likelihood' in idx_map else 'Medium'
                impact = parts[idx_map['impact']] if 'impact' in idx_map else 'Medium'
                
                # Risk level
                if 'risk_level' in idx_map and idx_map['risk_level'] < len(parts):
                    risk_level = parts[idx_map['risk_level']]
                else:
                    risk_level = get_risk_level(likelihood, impact)
                    
                mitigation = parts[idx_map['mitigation']] if 'mitigation' in idx_map else ''
                maestro = components_meta.get(component, {}).get('maestro', 'Unclassified')
                pattern = '—'
                
                likelihood = likelihood.upper()
                impact = impact.upper()
                risk_level = risk_level.title()
                
                # Store in database
                findings_db[fid] = {
                    'component': component,
                    'threat': threat,
                    'risk_level': risk_level,
                    'mitigation': mitigation
                }
                
                new_data_rows.append(f"| {fid} | {status} | {component} | {maestro} | {pattern} | {threat} | {likelihood} | {impact} | {risk_level} | {mitigation} |")
                
        elif current_section == 'ai':
            new_header = "| ID | Status | Component | MAESTRO Layer | Agentic Pattern | Threat | OWASP Reference | Likelihood | Impact | Risk Level | Mitigation |"
            new_sep = "|---|---|---|---|---|---|---|---|---|---|---|"
            for row in table_rows:
                parts = [p.strip() for p in row.split('|')[1:-1]]
                fid = parts[idx_map['id']] if 'id' in idx_map else ''
                status = parts[idx_map['status']] if 'status' in idx_map else '[NEW]'
                component = parts[idx_map['component']] if 'component' in idx_map else ''
                threat = parts[idx_map['threat']] if 'threat' in idx_map else ''
                likelihood = parts[idx_map['likelihood']] if 'likelihood' in idx_map else 'Medium'
                impact = parts[idx_map['impact']] if 'impact' in idx_map else 'Medium'
                
                # Risk level
                if 'risk_level' in idx_map and idx_map['risk_level'] < len(parts):
                    risk_level = parts[idx_map['risk_level']]
                else:
                    risk_level = get_risk_level(likelihood, impact)
                    
                owasp = parts[idx_map['owasp']] if ('owasp' in idx_map and idx_map['owasp'] < len(parts)) else '—'
                mitigation = parts[idx_map['mitigation']] if 'mitigation' in idx_map else ''
                maestro = components_meta.get(component, {}).get('maestro', 'Unclassified')
                pattern = '—'
                
                likelihood = likelihood.upper()
                impact = impact.upper()
                risk_level = risk_level.title()
                if owasp == 'None' or not owasp:
                    owasp = '—'
                    
                # Store in database
                findings_db[fid] = {
                    'component': component,
                    'threat': threat,
                    'risk_level': risk_level,
                    'mitigation': mitigation
                }
                
                new_data_rows.append(f"| {fid} | {status} | {component} | {maestro} | {pattern} | {threat} | {owasp} | {likelihood} | {impact} | {risk_level} | {mitigation} |")
                
        elif current_section == 'recommended':
            new_header = "| Finding ID | Status | Component | Threat | Risk Level | Mitigation |"
            new_sep = "|---|---|---|---|---|---|"
            for row in table_rows:
                parts = [p.strip() for p in row.split('|')[1:-1]]
                fid = parts[idx_map['id']] if 'id' in idx_map else ''
                status = parts[idx_map['status']] if 'status' in idx_map else '[NEW]'
                component = parts[idx_map['component']] if 'component' in idx_map else ''
                
                # Recommended action can be mapped from threat, action, or mitigation depending on columns
                # Let's check what's in idx_map['threat']
                recommended_action = parts[idx_map['threat']] if 'threat' in idx_map else ''
                
                # Check if we have mapped details from database
                db_info = findings_db.get(fid, {})
                threat = db_info.get('threat', recommended_action)
                risk_level = db_info.get('risk_level', parts[idx_map['risk_level']] if 'risk_level' in idx_map else 'Medium')
                mitigation = db_info.get('mitigation', recommended_action)
                
                new_data_rows.append(f"| {fid} | {status} | {component} | {threat} | {risk_level} | {mitigation} |")
                
        new_lines.append(new_header)
        new_lines.append(new_sep)
        new_lines.extend(new_data_rows)
        
        i = j - 1 # advance index to end of table
    else:
        new_lines.append(line)
    i += 1

output_content = '\n'.join(new_lines)
with open(path, 'w', encoding='utf-8') as f:
    f.write(output_content + '\n')

print("Formatted successfully.")
