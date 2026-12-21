#!/usr/bin/env python3
"""Build phonics-games.config.json from decodability-checked lists only.

Inputs (read-only): Heroes content JSONs + decodability/decodable-words.json
+ src/audio/review-status.json (human approval registry).
Audio honesty: a letter clip is 'approved' only when review-status says
'approved'; everything else ships as 'recording-pending' with the label
«قيد التسجيل». Quran audio is never touched by these games.
"""
import json
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
CONTENT = REPO / "src/content"
AUDIO = REPO / "src/audio"
DECODABILITY = REPO / "scripts/decodability"


def load(p):
    return json.loads(Path(p).read_text(encoding="utf-8"))


def main():
    decodable = load(DECODABILITY / "decodable-words.json")
    letters = load(CONTENT / "arabic-letters.json")
    words = load(CONTENT / "arabic-words.json")
    review = load(AUDIO / "review-status.json")["statuses"]
    approved = {k for k, v in review.items() if v == "approved"}

    letter_entries = []
    for les in letters:
        clip = les["audioKey"]
        distractors = list(dict.fromkeys(
            (les.get("similarShape") or []) + (les.get("similarSound") or [])))
        if len(distractors) < 3:  # pad with neighbouring letters (need 3+ for 4 options)
            order = [x["letter"] for x in letters]
            i = order.index(les["letter"])
            for d in (1, 2, 3, 4):
                cand = order[(i + d) % len(order)]
                if cand not in distractors and cand != les["letter"]:
                    distractors.append(cand)
                if len(distractors) >= 3:
                    break
        letter_entries.append({
            "id": f"pg-{les['id']}",  # pg- prefix: content validator requires globally unique ids
            "letter": les["letter"],
            "nameAr": les["name"],
            "sound": {
                "clipKey": clip,
                "audioState": "approved" if clip in approved else "recording-pending",
                **({} if clip in approved else {"pendingLabelAr": "قيد التسجيل"}),
                "tapTargetDp": 56,
            },
            "distractors": distractors[:4],
        })

    by_word = {w["word"]: w for w in words}
    words_by_level = {}
    for lv in ("1", "2", "3", "4"):
        entries = []
        for rec in decodable.get(f"words:{lv}", []):
            w = by_word.get(rec["word"])
            if not w:
                continue
            entries.append({
                "id": f"pg-{w['id']}",
                "word": w["word"],
                "vocalized": rec["vocalized"],
                "syllables": w.get("syllables", []),
                "emoji": w.get("emoji", "⭐"),
                "meaningAr": w.get("meaningAr", ""),
                "level": w["level"],
            })
        words_by_level[lv] = entries

    cfg = {
        "direction": "rtl",
        "minTapTargetDp": 56,
        "generatedFrom": "scripts/decodability/decodable-words.json (CAMeL-checked, scout round 6)",
        "letters": letter_entries,
        "wordsByLevel": words_by_level,
    }
    out = CONTENT / "phonics-games.json"
    out.write_text(json.dumps(cfg, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"letters={len(letter_entries)} "
          f"approvedClips={sum(1 for l in letter_entries if l['sound']['audioState']=='approved')} "
          f"wordsByLevel={ {k: len(v) for k, v in words_by_level.items()} }")


if __name__ == "__main__":
    main()
