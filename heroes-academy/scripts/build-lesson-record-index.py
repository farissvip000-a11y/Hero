#!/usr/bin/env python3
"""Build the subject -> lesson -> element picker index for Fariss's
self-recording studio (meeting 005, Team 4).

Sources (single source of truth = the lesson content the child sees):
  - src/content/curriculum-arabic.json / curriculum-math.json (65 lessons)
  - src/content/recovery/lessons/*.json (27 lessons incl. foundation)
  - src/content/book/subjects.json (subject titles/order, built lessons)
  - src/audio/clips.ts TEXT_TO_KEY (element text -> bundled clip key)

Output: src/content/studio/lesson-record-index.json (lazy chunk: only
the parent studio route imports it).

Quran guard (absolute, Fariss 2026-12-20): the Quran memorization
lesson (is-1-h1) is excluded entirely, and any element whose clip key
is quran_* or whose field is an ayah field is dropped. Official
reciter audio only — his voice never attaches to Quran.

Regenerate after content or clips change:
  python3 scripts/build-lesson-record-index.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Speakable fields -> picker kind label. Anything not listed (ids,
# sources, notices, emoji, answers metadata) never enters the index.
FIELD_KIND = {
    "title": "عنوان الدرس",
    "titleAr": "عنوان الدرس",
    "titleEn": "عنوان الدرس",
    "objectiveAr": "هدف الدرس",
    "objectivesAr": "هدف الدرس",
    "explanationAr": "شرح الدرس",
    "methodAr": "طريقة الحل",
    "visualAr": "وصف الشكل",
    "bodyAr": "نص الدرس",
    "bodyEn": "نص الدرس",
    "sentencesDiacritized": "جملة الدرس",
    "diacritized": "بيت النشيد",
    "word": "كلمة مفردات",
    "meaningAr": "معنى كلمة",
    "exampleAr": "مثال",
    "promptAr": "سؤال",
    "promptEn": "سؤال",
    "options": "خيار إجابة",
    "labelAr": "خيار إجابة",
    "labelEn": "خيار إجابة",
    "stepsAr": "خطوة حل",
    "audioText": "نص إملاء",
    "sentence": "جملة إملاء",
    "expressionAr": "تعبير",
    "hadithText": "نص الحديث",
    "wordAr": "كلمة الدرس",
    "wordEn": "كلمة الدرس",
    "textAr": "نص الدرس",
    "textEn": "نص الدرس",
    "hintAr": "تلميح",
    "feedbackAr": "تعليق",
    "correctAr": "تعليق",
    "gentleAr": "تعليق",
}
# Never recordable fields even if they look speakable.
FORBIDDEN_FIELD = re.compile(r"ayah|quran|surah|source|notice|emoji|reciter", re.I)
QURAN_LESSONS = {"is-1-h1"}
MAX_TEXT_LEN = 600


def normalize(text: str) -> str:
    """Mirror normalizeSpokenText() in src/audio/speak.ts."""
    text = re.sub(r"\s+", " ", text.strip())
    text = re.sub(r"[.!؟?]+$", "", text)
    return text.strip()


def load_text_to_key() -> dict:
    src = (ROOT / "src/audio/clips.ts").read_text(encoding="utf-8")
    m = re.search(r"export const TEXT_TO_KEY[^=]*=\s*(\{.*\});\s*$", src, re.S)
    if not m:
        raise SystemExit("TEXT_TO_KEY not found in src/audio/clips.ts")
    return json.loads(m.group(1))


def lang_of(text: str) -> str:
    arabic = len(re.findall(r"[؀-ۿ]", text))
    latin = len(re.findall(r"[A-Za-z]", text))
    return "en" if latin > arabic else "ar"


def collect(node, out: list, field: str = ""):
    """Recursively collect (text, kindAr) from whitelisted fields."""
    if isinstance(node, dict):
        for k, v in node.items():
            if FORBIDDEN_FIELD.search(k):
                continue
            collect(v, out, k)
    elif isinstance(node, list):
        for v in node:
            collect(v, out, field)
    elif isinstance(node, str):
        kind = FIELD_KIND.get(field)
        if not kind:
            return
        text = node.strip()
        if not text or len(text) > MAX_TEXT_LEN:
            return
        if not re.search(r"[؀-ۿA-Za-z0-9]", text):
            return
        out.append((text, kind))


def lesson_elements(lesson: dict, text_to_key: dict) -> list:
    raw: list = []
    collect(lesson, raw)
    seen = set()
    elements = []
    for text, kind in raw:
        norm = normalize(text)
        if norm in seen:
            continue
        seen.add(norm)
        lang = lang_of(text)
        clip_key = text_to_key.get(lang, {}).get(norm)
        if clip_key and clip_key.startswith("quran_"):
            continue  # absolute Quran guard
        elements.append({"t": text, "k": kind, "l": lang, "c": clip_key})
    return elements


def main():
    text_to_key = load_text_to_key()
    subjects_doc = json.loads((ROOT / "src/content/book/subjects.json").read_text(encoding="utf-8"))
    subject_meta = {s["id"]: s for s in subjects_doc["subjects"]}
    # Route-id -> book lesson id/title for curriculum lessons.
    alias = {}
    for s in subjects_doc["subjects"]:
        for u in s["units"]:
            for l in u["lessons"]:
                for a in l.get("aliases", []):
                    alias[a] = (s["id"], l["id"], l["titleAsPrinted"])
                alias[l["id"]] = (s["id"], l["id"], l["titleAsPrinted"])

    lessons_by_subject: dict[str, list] = {}

    def add(subject_id, lesson_id, title_ar, lesson_obj, order):
        if lesson_id in QURAN_LESSONS:
            return
        elements = lesson_elements(lesson_obj, text_to_key)
        if not elements:
            return
        lessons_by_subject.setdefault(subject_id, []).append(
            {"id": lesson_id, "titleAr": title_ar, "order": order, "elements": elements}
        )

    # Curriculum lessons (arabic 25 + math 40 built).
    for fname in ("curriculum-arabic.json", "curriculum-math.json"):
        doc = json.loads((ROOT / "src/content" / fname).read_text(encoding="utf-8"))
        order = 0
        for unit in doc["units"]:
            for lesson in unit["lessons"]:
                order += 1
                subject_id, book_id, book_title = alias.get(
                    lesson["id"], ("arabic" if "arabic" in fname else "math", lesson["id"], lesson.get("title", lesson["id"]))
                )
                add(subject_id, lesson["id"], lesson.get("title") or book_title, lesson, order)

    # Recovery lessons (science/islamic/ict built + foundation tracks).
    index = json.loads((ROOT / "src/content/recovery/lessons/index.json").read_text(encoding="utf-8"))
    for order, lesson_id in enumerate(index["lessons"], start=100):
        path = ROOT / f"src/content/recovery/lessons/{lesson_id}.json"
        if not path.exists():
            continue
        lesson = json.loads(path.read_text(encoding="utf-8"))
        subject_id = lesson.get("subject", "arabic")
        if subject_id == "quran":
            continue  # absolute Quran guard
        add(subject_id, lesson_id, lesson.get("titleAr", lesson_id), lesson, order)

    subjects = []
    for sid in ("arabic", "math", "science", "islamic", "ict", "english"):
        lessons = sorted(lessons_by_subject.get(sid, []), key=lambda l: l["order"])
        if not lessons:
            continue
        meta = subject_meta.get(sid, {})
        subjects.append(
            {
                "id": sid,
                "titleAr": meta.get("titleAr", sid),
                "icon": meta.get("icon", "📚"),
                "lessons": [
                    {"id": l["id"], "titleAr": l["titleAr"], "elements": l["elements"]}
                    for l in lessons
                ],
            }
        )

    total_lessons = sum(len(s["lessons"]) for s in subjects)
    total_elements = sum(len(l["elements"]) for s in subjects for l in s["lessons"])
    with_clip = sum(1 for s in subjects for l in s["lessons"] for e in l["elements"] if e["c"])
    out = {
        "generatedFrom": "lesson content JSON + clips.ts TEXT_TO_KEY — regenerate: python3 scripts/build-lesson-record-index.py",
        "noteAr": "فهرس عناصر قابلة للتسجيل بصوت فارس. درس القرآن مستبعد كليًا: قارئ رسمي فقط.",
        "totalLessons": total_lessons,
        "totalElements": total_elements,
        "elementsWithClip": with_clip,
        "subjects": subjects,
    }
    out_path = ROOT / "src/content/studio/lesson-record-index.json"
    out_path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"lessons={total_lessons} elements={total_elements} withClip={with_clip} "
          f"bytes={out_path.stat().st_size} -> {out_path.relative_to(ROOT)}")
    for s in subjects:
        print(f"  {s['id']}: {len(s['lessons'])} lessons, "
              f"{sum(len(l['elements']) for l in s['lessons'])} elements")


if __name__ == "__main__":
    main()
