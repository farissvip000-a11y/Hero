#!/usr/bin/env python3
"""Cycle 3: build per-subject content packs as fetched web assets.

Source of truth stays src/content/*.json (tests/validators read them).
This script emits minified, content-hashed packs into public/content/
(copied by expo export to dist/content/, served + SW runtime-cached)
and writes src/content/packs-manifest.json (small; bundled in JS) so
the web loader knows the hashed filenames. Native builds ignore the
packs (loader.native.ts requires the source JSONs directly).
"""
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src" / "content"
OUT = ROOT / "public" / "content"

PACKS = {
    "arabic": ["arabicLetters", "arabicWords", "harakat", "arabicPhonics", "similarLetters", "dictation", "arabicFluency", "phonicsGames"],
    "math": ["mathExercises", "wordProblems"],
    "english": ["englishLetters", "englishTopics", "englishPhonics", "englishReading", "englishWriting", "englishDialogues", "englishProduction"],
    "curriculum": ["curriculum", "curriculumArabic", "curriculumMath", "weeklyPlan"],
    "misc": ["stories", "skills"],
}
KEY_FILE = {
    "arabicLetters": "arabic-letters.json", "arabicWords": "arabic-words.json",
    "harakat": "harakat.json", "arabicPhonics": "arabic-phonics.json",
    "similarLetters": "similar-letters.json", "dictation": "dictation.json",
    "arabicFluency": "arabic-fluency.json", "phonicsGames": "phonics-games.json", "mathExercises": "math-exercises.json",
    "wordProblems": "word-problems.json", "englishLetters": "english-letters.json",
    "englishTopics": "english-topics.json", "englishPhonics": "english-phonics.json",
    "englishReading": "english-reading.json", "englishWriting": "english-writing.json",
    "englishDialogues": "english-dialogues.json", "englishProduction": "english-production.json",
    "curriculum": "curriculum.json", "curriculumArabic": "curriculum-arabic.json",
    "curriculumMath": "curriculum-math.json", "weeklyPlan": "weekly-plan.json",
    "stories": "stories.json", "skills": "skills.json",
}


def emit(name: str, payload: dict) -> dict:
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    h = hashlib.sha256(raw).hexdigest()
    fname = f"{name}.{h[:8]}.json"
    (OUT / fname).write_bytes(raw)
    return {"file": fname, "bytes": len(raw), "sha256": h}


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.json"):
        old.unlink()
    manifest = {}
    for pack, keys in PACKS.items():
        payload = {k: json.loads((SRC / KEY_FILE[k]).read_text(encoding="utf-8")) for k in keys}
        manifest[pack] = emit(pack, payload)
    # Recovery pack: index + every lesson/bank doc (banks merged by loader).
    lessons_dir = SRC / "recovery" / "lessons"
    index = json.loads((lessons_dir / "index.json").read_text(encoding="utf-8"))
    docs = {}
    for p in sorted(lessons_dir.glob("*.json")):
        if p.name == "index.json":
            continue
        docs[p.stem] = json.loads(p.read_text(encoding="utf-8"))
    manifest["recovery"] = emit("recovery", {"index": index, "docs": docs})
    (SRC / "packs-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    total = sum(v["bytes"] for v in manifest.values())
    print(f"content packs: {len(manifest)} packs, {total} bytes total -> {OUT}")
    for k, v in manifest.items():
        print(f"  {k}: {v['file']} {v['bytes']}B")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
