#!/usr/bin/env python3
"""Regenerate src/content/recovery/meta.json (light lesson index for the
home screen) from the lesson files, in index.ts order. Round 7 bundle
split: home must not import full lesson JSONs."""
import json, pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
idx = json.loads((root/'src/content/recovery/lessons/index.json').read_text(encoding='utf-8'))
files = idx['lessons'] if isinstance(idx, dict) else idx
meta = []
for f in files:
    d = json.loads((root/f'src/content/recovery/lessons/{f}.json').read_text(encoding='utf-8'))
    meta.append({'id': d['id'], 'titleAr': d['titleAr'], 'subject': d['subject'], 'skillId': d['skillId'], 'objectiveAr': d['objectiveAr'], 'audioKeys': d.get('assets', {}).get('audioKeys', [])})
out = root/'src/content/recovery/meta.json'
out.write_text(json.dumps({'lessons': meta}, ensure_ascii=False, indent=1), encoding='utf-8')
print(f'recovery meta: {len(meta)} lessons')
