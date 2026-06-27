import os

path = '/Users/sagaryadav/threat-modeling/tachi/juice-shop-output/threats.md'
if os.path.exists(path):
    content = open(path, 'r', encoding='utf-8').read().strip()
    # Remove leading ```markdown or ```
    if content.startswith('```markdown'):
        content = content[len('```markdown'):].strip()
    elif content.startswith('```'):
        content = content[3:].strip()
    # Remove trailing ``` and anything after
    if '```' in content:
        parts = content.split('```')
        content = parts[0].strip()
    with open(path, 'w', encoding='utf-8') as f:
        f.write(content + '\n')
    print("Cleaned successfully.")
else:
    print("File not found.")
