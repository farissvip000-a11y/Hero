#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Publish gate (meeting 004 B §4): subjects.json must match structures.json
entry-by-entry — any deletion, reorder, or title distortion fails the build.
Also: built entries have real routes, coming entries have none, foundation
never claims a book lesson, regeneration is byte-identical."""
import hashlib
import json
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BOOK = ROOT / "src/content/book"
errors = []


def chk(cond, msg):
    if not cond:
        errors.append(msg)


structures = json.loads((BOOK / "structures.json").read_text(encoding="utf-8"))
subjects_doc = json.loads((BOOK / "subjects.json").read_text(encoding="utf-8"))
foundation = json.loads((BOOK / "foundation.json").read_text(encoding="utf-8"))
src = {s["id"]: s for s in structures["subjects"]}

chk(subjects_doc["generatedFrom"].endswith(
    hashlib.sha256((BOOK / "structures.json").read_bytes()).hexdigest()),
    "generatedFrom hash != structures.json sha256")
chk([s["id"] for s in subjects_doc["subjects"]] ==
    ["arabic", "math", "english", "science", "islamic", "ict", "art"],
    "subject order changed (history must stay out, PE pending)")
expected_counts = {"arabic": 25, "math": 41, "science": 36, "islamic": 26,
                   "english": 96, "ict": 22, "art": 15}
total = 0
seen_ids = set()
for subj in subjects_doc["subjects"]:
    sid = subj["id"]
    flat = [(u, l) for u in subj["units"] for l in u["lessons"]]
    chk(len(flat) == expected_counts[sid], f"{sid} entries {len(flat)} != {expected_counts[sid]}")
    total += len(flat)
    src_flat = [(u, l) for u in src[sid]["units"] for l in u["lessons"]]
    chk(len(flat) == len(src_flat), f"{sid} count vs structures mismatch")
    for i, ((u, l), (su, sl)) in enumerate(zip(flat, src_flat), 1):
        chk(u["n"] == su["n"] and u["titleAsPrinted"] == su["title"],
            f"{sid} unit mismatch at entry {i}")
        chk(l["unit"] == su["n"] and l["n"] == sl["n"],
            f"{sid} order mismatch at entry {i}: {l['id']}")
        chk(l["titleAsPrinted"] == sl["title"],
            f"{sid} {l['id']} title distorted: {l['titleAsPrinted']!r} != {sl['title']!r}")
        chk(l["page"] == sl.get("page"), f"{sid} {l['id']} page mismatch")
        chk(l["bookOrder"] == i, f"{sid} {l['id']} bookOrder {l['bookOrder']} != {i}")
        chk(l["id"] not in seen_ids, f"duplicate canonical id {l['id']}")
        seen_ids.add(l["id"])
        chk(l["status"] in ("built", "coming"), f"{l['id']} bad status {l['status']}")
        if l["status"] == "built":
            chk(bool(l["route"]), f"{l['id']} built without route")
        else:
            chk(l["route"] is None, f"{l['id']} coming with fake route {l['route']}")
        chk("coversBookLesson" not in l, f"{l['id']} coversBookLesson forbidden (A-7)")
chk(total == 261, f"total entries {total} != 261")
chk(subjects_doc["totalEntries"] == 261, "totalEntries field != 261")

# Math 5.5 restored in position, honest coming
math = next(s for s in subjects_doc["subjects"] if s["id"] == "math")
m55 = [l for u in math["units"] for l in u["lessons"] if (l["unit"], l["n"]) == (5, 5)]
chk(len(m55) == 1 and m55[0]["titleAsPrinted"] == "تمرين عام" and m55[0]["status"] == "coming",
    "math 5.5 تمرين عام missing/not coming")
# Art appendix visible, not a lesson
art = next(s for s in subjects_doc["subjects"] if s["id"] == "art")
chk(art["units"][-1]["lessons"][-1]["kind"] == "appendix", "art appendix kind missing")
# Islamic children: 8 surahs, all built (meeting 005 Team 3: complete
# official-reciter Alafasy set, 283 ayahs + independent basmala)
isl = next(s for s in subjects_doc["subjects"] if s["id"] == "islamic")
children = [c for u in isl["units"] for l in u["lessons"] for c in l.get("children", [])]
chk(len(children) == 8, f"islamic surah children {len(children)} != 8")
chk([c["id"] for c in children if c["status"] == "built"] ==
    ["is-1-h1", "is-1-h2", "is-1-h3", "is-1-h4", "is-1-h5",
     "is-1-t1", "is-1-t2", "is-1-t3"],
    "islamic built surahs must be all 8 in book order (meeting 005)")
# Foundation separate, never covers a book lesson
for sid, lessons in foundation["subjects"].items():
    for l in lessons:
        chk("coversBookLesson" not in l, f"foundation {l['id']} claims book lesson")
        chk(l["id"] not in seen_ids, f"foundation {l['id']} inside book order")
# Weekly plan ids must resolve to real curriculum lessons, in book order (A-6)
plan = json.loads((ROOT / "src/content/weekly-plan.json").read_text(encoding="utf-8"))
ar_ids = [f"ar-u{u}-l{n}" for u in range(1, 6) for n in range(1, 6)]
ma_ids = [l["aliases"][0] for u in math["units"] for l in u["lessons"] if l["status"] == "built"]
plan_ar = [x for w in plan["weeks"] for x in w["arabic"]]
plan_ma = [x for w in plan["weeks"] for x in w["math"]]
chk(plan_ar == ar_ids, "weekly-plan arabic ids not book order / unresolved")
chk(plan_ma == ma_ids, "weekly-plan math ids not book order / unresolved")
# Registry must not claim foundation lessons as full-loop book coverage (A-7)
registry = json.loads((ROOT / "src/content/skill-registry.json").read_text(encoding="utf-8"))
for e in registry["entries"]:
    if e["skillId"] in ("en-1-1", "en-1-3", "ma-1-1", "ma-1-4", "ma-1-6", "ma-6-1"):
        chk(e["status"] != "full-loop",
            f"registry {e['skillId']} still inflated full-loop (A-7)")
# Regeneration byte-identical (no hand edits)
before = {f: (BOOK / f).read_bytes() for f in
          ("subjects.json", "foundation.json", "subjects-meta.json", "book-lookup.json")}
subprocess.run([sys.executable, str(ROOT / "scripts/build-book-index.py")],
               check=True, capture_output=True)
for f, data in before.items():
    chk((BOOK / f).read_bytes() == data, f"{f} not byte-identical after regeneration")

if errors:
    print("BOOK ORDER FAIL:")
    [print(" -", e) for e in errors]
    sys.exit(1)
built = subjects_doc["builtEntries"]
print(f"BOOK ORDER OK: 261/261 entries in textbook order, {built} built, {261 - built} coming, "
      "titles verbatim, math 5.5 restored, weekly-plan + registry honest")
