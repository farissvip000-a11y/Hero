#!/usr/bin/env python3
"""Generate src/audio/review-gate.json: the small gate-only slice of
review-status.json (statuses + partial keys + note) that ships in the
initial bundle. Full per-clip evidence stays in review-status.json and
loads lazily via src/audio/reviewEvidence.ts (budget: initial JS gzip).
Regenerate whenever review-status.json changes (publish-web.sh does)."""
import json
from pathlib import Path
root = Path(__file__).resolve().parent.parent
src = json.loads((root / 'src/audio/review-status.json').read_text(encoding='utf-8'))
evidence = src.get('evidence') or {}
gate = {
    'note': src.get('note', ''),
    'updatedAt': src.get('updatedAt', ''),
    'statuses': src.get('statuses') or {},
    'partialKeys': sorted(k for k, v in evidence.items() if isinstance(v, dict) and v.get('partial') is True),
}
out = root / 'src/audio/review-gate.json'
out.write_text(json.dumps(gate, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(f"review-gate.json: {len(gate['statuses'])} statuses, {len(gate['partialKeys'])} partial")
