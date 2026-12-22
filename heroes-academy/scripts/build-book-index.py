#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate src/content/book/subjects.json + foundation.json from structures.json.

Meeting 004 (B §4): structures.json is ground truth (printed titles verbatim).
Built/coming status is honest: a book entry is `built` only when a real playable
lesson covers THAT entry (curriculum lesson or recovery lesson with matching id).
Foundation lessons never claim a book lesson (kills deviation A-7): they are
listed separately in foundation.json with `foundationFor`, never `coversBookLesson`.
Deterministic: regenerating yields byte-identical files.
"""
import hashlib
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
BOOK = ROOT / "src/content/book"
CONTENT = ROOT / "src/content"

# Display order on the one home (B §4): arabic, math, english, science, islamic, ict, art
SUBJECT_ORDER = ["arabic", "math", "english", "science", "islamic", "ict", "art"]
ICONS = {"arabic": "🔤", "math": "🔢", "english": "🌍", "science": "🔬",
         "islamic": "🕌", "ict": "💻", "art": "🎨"}
COLORS = {"arabic": "#6D28D9", "math": "#92400E", "english": "#0369A1",
          "science": "#047857", "islamic": "#065F46", "ict": "#1D4ED8", "art": "#BE185D"}

# Islamic unit 1: two printed index entries expand to 8 surahs (B §2).
# Meeting 005 (Team 3): all 8 surahs built — complete official-reciter
# (Alafasy) ayah set imported, lessons in book order.
ISLAMIC_CHILDREN = {
    1: [("is-1-h1", "حفظ سورة الشمس", "quran-memorize", "/recovery/lesson/is-1-h1"),
        ("is-1-h2", "حفظ سورة الانشقاق", "quran-memorize", "/recovery/lesson/is-1-h2"),
        ("is-1-h3", "حفظ سورة التكوير", "quran-memorize", "/recovery/lesson/is-1-h3"),
        ("is-1-h4", "حفظ سورة المطففين", "quran-memorize", "/recovery/lesson/is-1-h4"),
        ("is-1-h5", "حفظ سورة عبس", "quran-memorize", "/recovery/lesson/is-1-h5")],
    2: [("is-1-t1", "تلاوة سورة النبأ", "quran-recite", "/recovery/lesson/is-1-t1"),
        ("is-1-t2", "تلاوة سورة النازعات", "quran-recite", "/recovery/lesson/is-1-t2"),
        ("is-1-t3", "تلاوة سورة المرسلات", "quran-recite", "/recovery/lesson/is-1-t3")],
}


def built_route(subject_id, unit_n, lesson_n):
    """Real playable route covering this exact book entry, or None (قادم)."""
    if subject_id == "arabic":
        return f"/curriculum/ar-u{unit_n}-l{lesson_n}"
    if subject_id == "math":
        if (unit_n, lesson_n) == (5, 5):
            return None  # تمرين عام 5.5 restored in position, honest قادم (A-3)
        return f"/curriculum/m{unit_n}-{lesson_n}"
    if subject_id == "science" and (unit_n, lesson_n) in {
            (1, 1), (1, 2), (1, 3), (1, 4), (2, 1), (2, 2)}:
        return f"/recovery/lesson/sc-{unit_n}-{lesson_n}"
    if subject_id == "islamic" and (unit_n, lesson_n) == (2, 3):
        return "/recovery/lesson/is-2-3"
    if subject_id == "ict" and (unit_n, lesson_n) in {(1, 1), (3, 2)}:
        return f"/recovery/lesson/ict-{unit_n}-{lesson_n}"
    return None  # english SMILE 0/96, art 0/14, rest: honest قادم


def canonical_id(subject_id, unit_n, lesson_n):
    prefix = {"arabic": "ar", "math": "ma", "science": "sc", "islamic": "is",
              "english": "en", "ict": "ict", "art": "art"}[subject_id]
    return f"{prefix}-{unit_n}-{lesson_n}"


def aliases(subject_id, unit_n, lesson_n):
    """Old ids whose saved progress must migrate (A-10)."""
    if subject_id == "arabic":
        return [f"ar-u{unit_n}-l{lesson_n}", f"ar-u{unit_n}l{lesson_n}"]
    if subject_id == "math":
        return [f"m{unit_n}-{lesson_n}", f"m-u{unit_n}l{lesson_n}"]
    return []


def main():
    structures_raw = (BOOK / "structures.json").read_bytes()
    structures = json.loads(structures_raw)
    by_id = {s["id"]: s for s in structures["subjects"]}
    subjects = []
    total = built = 0
    for order, sid in enumerate(SUBJECT_ORDER, 1):
        src = by_id[sid]
        units = []
        book_order = 0
        for unit in src["units"]:
            lessons = []
            for lesson in unit["lessons"]:
                book_order += 1
                total += 1
                route = built_route(sid, unit["n"], lesson["n"])
                kind = "lesson"
                if sid == "art" and unit["n"] == 3 and lesson["n"] == 6:
                    kind = "appendix"  # نماذج من الصور — مرجع بصري لا درس
                entry = {
                    "id": canonical_id(sid, unit["n"], lesson["n"]),
                    "unit": unit["n"],
                    "n": lesson["n"],
                    "bookOrder": book_order,
                    "titleAsPrinted": lesson["title"],
                    "page": lesson.get("page"),
                    "kind": kind,
                    "status": "built" if route else "coming",
                    "route": route,
                    "aliases": aliases(sid, unit["n"], lesson["n"]),
                }
                if sid == "english":
                    entry["functionBookmap"] = lesson.get("function_bookmap")
                if sid == "islamic" and unit["n"] == 1 and lesson["n"] in ISLAMIC_CHILDREN:
                    entry["children"] = [
                        {"id": cid, "titleAr": title, "kind": ckind,
                         "status": "built" if croute else "coming", "route": croute}
                        for cid, title, ckind, croute in ISLAMIC_CHILDREN[lesson["n"]]
                    ]
                    # group entry is built only via its first child (الشمس)
                    entry["status"] = "built" if any(c["route"] for c in entry["children"]) else "coming"
                    entry["route"] = next((c["route"] for c in entry["children"] if c["route"]), None)
                if entry["status"] == "built":
                    built += 1
                lessons.append(entry)
            units.append({"n": unit["n"], "titleAsPrinted": unit["title"],
                          "page": unit.get("page"), "lessons": lessons})
        subjects.append({
            "id": sid, "titleAr": src["name"], "icon": ICONS[sid], "color": COLORS[sid],
            "bookOrder": order, "scope": "in", "editionAr": src.get("edition"),
            "lessonCount": book_order,
            "builtCount": sum(1 for u in units for l in u["lessons"] if l["status"] == "built"),
            "units": units,
        })
    out = {
        "generatedFrom": "structures.json@sha256:" + hashlib.sha256(structures_raw).hexdigest(),
        "noteAr": "مولَّد آليًا — لا يُحرَّر يدويًا. العناوين مطبوعة حرفيًا من الكتاب. التاريخ خارج النطاق بقرار فارس، والبدنية معلّقة تأكيده فلا تُعرض.",
        "totalEntries": total, "builtEntries": built, "subjects": subjects,
    }
    (BOOK / "subjects.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    # Foundation track (before the book, never inside it): recovery foundation
    # lessons + old skill worlds, as content nodes of their subject map.
    meta = json.loads((CONTENT / "recovery/meta.json").read_text(encoding="utf-8"))["lessons"]
    foundation_ids = {
        "arabic": ["ar-f01", "ar-f02", "ar-hamza-forms", "ar-ta-marbuta",
                   "ar-f03-blending", "ar-f04-words", "ar-f05-sentences", "ar-f06-dictation"],
        "math": ["ma-f01", "ma-f02", "ma-f03", "ma-f04-even-odd",
                 "ma-f05-compare-100", "ma-f06-place-value", "ma-f07-shapes"],
        "english": ["en-f01-letters", "en-f02-cvc"],
    }
    by_lesson = {l["id"]: l for l in meta}
    foundation = {"noteAr": "تأسيس قبل الكتاب — يهيئ للدروس ولا يغطي درس كتاب بعينه.",
                  "subjects": {}}
    for sid, ids in foundation_ids.items():
        foundation["subjects"][sid] = [
            {"id": i, "titleAr": by_lesson[i]["titleAr"],
             "route": f"/recovery/lesson/{i}", "foundationFor": sid}
            for i in ids if i in by_lesson
        ]
    (BOOK / "foundation.json").write_text(
        json.dumps(foundation, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    # Tiny lookup for lesson screens (breadcrumb + next) so the full
    # subjects.json stays out of the entry bundle (first-load budget).
    lookup = {}
    lookup_entries = []
    for subj in subjects:
        flat = [l for u in subj["units"] for l in u["lessons"]]
        for i, l in enumerate(flat):
            if l["status"] != "built" or not l["route"]:
                continue
            nxt = next((x for x in flat[i + 1:] if x["status"] == "built" and x["route"]), None)
            entry = {"c": f"{subj['titleAr']} ← الدرس {l['bookOrder']} من {subj['lessonCount']} ({l['unit']}.{l['n']})",
                     "n": nxt["route"] if nxt else f"/subject/{subj['id']}",
                     "l": bool(nxt)}
            idx = len(lookup_entries)
            lookup_entries.append(entry)
            for key in [l["id"], *l["aliases"], l["route"].split("/")[-1]]:
                lookup[key] = idx
    (BOOK / "book-lookup.json").write_text(json.dumps({"e": lookup_entries, "k": lookup}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    meta_out = {"subjects": [{k: s[k] for k in ("id", "titleAr", "icon", "color", "lessonCount", "builtCount")} for s in subjects]}
    (BOOK / "subjects-meta.json").write_text(json.dumps(meta_out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"subjects.json: {total} entries, {built} built, {total - built} coming; "
          + ", ".join(f"{s['id']} {s['builtCount']}/{s['lessonCount']}" for s in subjects))


if __name__ == "__main__":
    main()
