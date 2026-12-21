#!/usr/bin/env python3
"""Regenerate src/content/studio/sample-manifest.json from the pronunciation
sample protocol manifest (153 clips). The protocol file is the source of
truth; the in-app copy is generated, never hand-edited (AUDIO_STUDIO_DESIGN §3).

Usage: python3 scripts/build-studio-manifest.py [protocol-manifest-path]
Default source: ~/workspace/goals/fariss/hidden_files/voice-packs/sample-manifest.json
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SRC = Path.home() / "workspace/goals/fariss/hidden_files/voice-packs/sample-manifest.json"
OUT = ROOT / "src/content/studio/sample-manifest.json"
KEEP = ["key", "appKey", "group", "order", "letter", "letterName", "haraka",
        "recordText", "text", "carrierFrame", "carrierWord", "performance", "durationRule"]


def main() -> int:
    src_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SRC
    src = json.loads(src_path.read_text(encoding="utf-8"))
    clips = sorted(src["clips"], key=lambda c: c["order"])
    assert len(clips) == 153, f"expected 153 clips, got {len(clips)}"
    assert [c["order"] for c in clips] == list(range(1, 154)), "orders must be 1..153"
    assert len({c["key"] for c in clips}) == 153, "clip keys must be unique"
    for c in clips:
        blob = (c["key"] + " " + str(c.get("appKey") or "")).lower()
        assert "quran" not in blob and "surah" not in blob, f"Quran clip in studio queue: {c['key']}"
    out = {
        "generatedFrom": "voice-packs/sample-manifest.json (pronunciation sample protocol, 153 clips) — regenerate with scripts/build-studio-manifest.py; do not hand-edit",
        "total": len(clips),
        "counts": src["counts"],
        "spotLetters": src["spotLetters"],
        "clips": [{k: c.get(k) for k in KEEP} for c in clips],
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"studio manifest written: {len(clips)} clips -> {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
