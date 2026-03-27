#!/usr/bin/env bash
az cognitiveservices model list --location eastus2 --kind OpenAI -o json 2>/dev/null | python3 -c "
import json, sys
data = json.load(sys.stdin)
models = sorted(set((m['model']['name'], m['model']['version']) for m in data))
print('=== GPT-5 Models in eastus2 ===')
found = False
for name, ver in models:
    if 'gpt-5' in name.lower() or 'gpt5' in name.lower():
        print(f'  {name}  |  version: {ver}')
        found = True
if not found:
    print('  (none found)')
print()
print('=== All Available Models in eastus2 ===')
for name, ver in models:
    print(f'  {name}  |  version: {ver}')
"
