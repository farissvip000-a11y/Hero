#!/usr/bin/env python3
"""Build src/audio/review-groups.json for the in-app human audio review flow.

Parses AUDIO-REVIEW.md (the round-2 human listening checklist: 8 groups of
core clips) and enriches each entry with the expected spoken text from
src/audio/clip-meta.json. The output is bundled into the app so a parent /
reviewer can listen to every core clip inside the app, mark a verdict, and
export the rejected queue — see app/parent-audio-review.tsx and
src/engine/audioReview.ts.

Some letter-sound keys appear in two groups on purpose (comparative
listening); group entries keep those duplicates, while `totalUniqueKeys`
counts distinct keys (751 at generation time).
"""

import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REVIEW_MD = ROOT / "AUDIO-REVIEW.md"
CLIP_META = ROOT / "src" / "audio" / "clip-meta.json"
REGENERATED = ROOT / "src" / "audio" / "regenerated-clips.json"
OUT = ROOT / "src" / "audio" / "review-groups.json"

# "## ١) أصوات الحروف العربية وأسماؤها (84)" — Arabic-Indic or Western digit.
GROUP_RE = re.compile(r"^##\s*([0-9٠-٩]+)\)\s*(.+?)\s*\((\d+)\)\s*$")
# "- [ ] `ar_letter_01` — «ألف، أسد» — الحكم: ______"
CLIP_RE = re.compile(r"^- \[[ xX]\]\s*`([^`]+)`\s*—\s*«([^»]*)»")

ARABIC_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")


def main() -> int:
    meta = json.loads(CLIP_META.read_text(encoding="utf-8"))

    regenerated = {}
    if REGENERATED.exists():
        regen_data = json.loads(REGENERATED.read_text(encoding="utf-8"))
        file_ts = regen_data.get("regeneratedAt")
        keys = regen_data.get("keys", {})
        if isinstance(keys, list):
            regenerated = {k: file_ts for k in keys}
        elif isinstance(keys, dict):
            regenerated = {k: (v if isinstance(v, str) else file_ts) for k, v in keys.items()}
    text_by_key = {c["key"]: c.get("text", "") for c in meta.get("clips", [])}

    groups = []
    current = None
    for line in REVIEW_MD.read_text(encoding="utf-8").splitlines():
        m = GROUP_RE.match(line)
        if m:
            num = int(m.group(1).translate(ARABIC_DIGITS))
            current = {
                "id": f"group-{num}",
                "number": num,
                "titleAr": m.group(2).strip(),
                "declaredCount": int(m.group(3)),
                "clips": [],
            }
            groups.append(current)
            continue
        if line.startswith("## "):
            current = None  # e.g. "ما لا تغطيه هذه القائمة" — not a clip group
            continue
        m = CLIP_RE.match(line)
        if m and current is not None:
            key, md_text = m.group(1), m.group(2).strip()
            # Prefer the clip-meta spoken text (what the file actually says);
            # fall back to the checklist text.
            expected = text_by_key.get(key) or md_text
            entry = {"key": key, "expectedText": expected}
            if key in regenerated:
                entry["regenerated"] = True
                entry["regeneratedAt"] = regenerated[key]
            current["clips"].append(entry)

    if len(groups) != 8:
        print(f"ERROR: expected 8 groups, found {len(groups)}", file=sys.stderr)
        return 1

    unique_keys = []
    seen = set()
    problems = []
    for g in groups:
        if len(g["clips"]) != g["declaredCount"]:
            problems.append(
                f"{g['id']}: parsed {len(g['clips'])} clips, heading declares {g['declaredCount']}"
            )
        for c in g["clips"]:
            if c["key"] not in text_by_key:
                problems.append(f"{g['id']}: key {c['key']} missing from clip-meta.json")
            if c["key"] not in seen:
                seen.add(c["key"])
                unique_keys.append(c["key"])

    out = {
        "version": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "source": "AUDIO-REVIEW.md + src/audio/clip-meta.json (scripts/build-review-groups.py)",
        "totalUniqueKeys": len(unique_keys),
        "totalEntries": sum(len(g["clips"]) for g in groups),
        "groups": groups,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    print(f"wrote {OUT.relative_to(ROOT)}")
    for g in groups:
        print(f"  {g['id']}: {g['titleAr']} — {len(g['clips'])} entries")
    print(f"total entries: {out['totalEntries']}, unique keys: {out['totalUniqueKeys']}")
    if problems:
        print("WARNINGS:")
        for p in problems:
            print(f"  - {p}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
