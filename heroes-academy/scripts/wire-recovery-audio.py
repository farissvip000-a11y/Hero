#!/usr/bin/env python3
"""Meeting 005 integration fix: wire generated clips into recovery steps.

17 recovery lessons (science/ICT/foundation/is-2-3) had audioKeys=[]
and audioStatus='none' even though Team 2 generated clips for every
step title+body (present in TEXT_TO_KEY as gen_* keys, status
generated-pending). Without audioKeys the lesson renders no sound
button at all — Fariss's «الأصوات واقفة» persisted for those lessons.

This wires audioKeys=[titleKey, bodyKey] from TEXT_TO_KEY (exact
normalized-text match only; never guesses), sets audioSource='tts'
(the generated-pending label + trial gate govern playback honestly),
and removes the now-false audioStatus/audioNoticeAr «قيد التسجيل».
Quran steps are never touched (reciter clips only, already wired).
Idempotent: steps that already have audioKeys are left alone.
"""
import glob
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def norm(t: str) -> str:
    return re.sub(r"\s+", " ", t.strip()).rstrip(".!؟?").strip()


def text_to_key() -> dict:
    src = (ROOT / "src/audio/clips.ts").read_text(encoding="utf-8")
    i = src.find("export const TEXT_TO_KEY")
    j = src.find("=", i)
    k = src.find(";\n", j)
    return json.loads(src[j + 1:k].strip())["ar"]


def main():
    ttk = text_to_key()
    wired_lessons = wired_steps = skipped = 0
    for path in sorted(glob.glob(str(ROOT / "src/content/recovery/lessons/*.json"))):
        if "bank" in path or path.endswith("index.json"):
            continue
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        changed = False
        for step in data.get("steps", []):
            if step.get("audioKeys"):
                continue
            if step.get("contentCategory") == "quran" or step.get("audioSource") == "quran-reciter":
                continue
            keys = []
            for field in ("titleAr", "bodyAr"):
                text = step.get(field)
                key = ttk.get(norm(text)) if text else None
                if key and key not in keys:
                    keys.append(key)
            if not keys:
                skipped += 1
                print(f"  SKIP {data['id']}/{step.get('id')}: no exact TEXT_TO_KEY match")
                continue
            step["audioKeys"] = keys
            step["audioSource"] = "tts"  # generated-pending, honest label in UI
            step.pop("audioStatus", None)
            step.pop("audioNoticeAr", None)
            wired_steps += 1
            changed = True
        # Lesson-level «قيد التسجيل» notice/source is false once every
        # step speaks through a generated clip.
        if data.get("steps") and all(s.get("audioKeys") for s in data["steps"]):
            if data.get("audioSource") == "none":
                data["audioSource"] = "tts"
                changed = True
            if data.pop("audioNoticeAr", None) is not None:
                changed = True
            if data.pop("audioStatus", None) is not None:
                changed = True
        # Declare every referenced key in assets.audioKeys (validator
        # contract: no undeclared audio).
        referenced = []
        for step in data.get("steps", []):
            for k in step.get("audioKeys") or []:
                if k not in referenced:
                    referenced.append(k)
        if referenced:
            assets = data.setdefault("assets", {})
            declared = assets.get("audioKeys") or []
            merged = declared + [k for k in referenced if k not in declared]
            if merged != declared:
                assets["audioKeys"] = merged
                changed = True
        if changed:
            Path(path).write_text(
                json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
            wired_lessons += 1
            print(f"wired {data['id']}")
    print(f"wire-recovery-audio: lessons={wired_lessons} steps={wired_steps} skipped={skipped}")


if __name__ == "__main__":
    main()
