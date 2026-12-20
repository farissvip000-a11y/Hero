#!/usr/bin/env python3
"""Generate src/audio/timings-gate.json from src/audio/timings.json.

Cycle 2 performance: approval.ts (pulled into the initial JS bundle via
speak.ts <- _layout) only needs three gate fields per clip key
(reviewStatus / alignmentMethod / textVersion). Importing the full
timings.json (432KB raw / ~32KB gzip) into the entry bundle wastes
first-load bytes; the full word timings are loaded lazily by SyncReader
(dynamic import) instead. timings.json stays the source of truth —
re-run this script whenever timings change (fix-anasheed-texts.py
callers included). The generated file is committed so builds stay
reproducible without a pre-build step.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src" / "audio" / "timings.json"
OUT = ROOT / "src" / "audio" / "timings-gate.json"
FIELDS = ("reviewStatus", "alignmentMethod", "textVersion")


def main() -> int:
    timings = json.loads(SRC.read_text(encoding="utf-8"))
    meta = {
        key: {f: entry[f] for f in FIELDS if entry.get(f) is not None}
        for key, entry in sorted(timings.items())
        if isinstance(entry, dict)
    }
    OUT.write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"timings-gate.json: {len(meta)} keys, {OUT.stat().st_size} bytes (source {SRC.stat().st_size})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
