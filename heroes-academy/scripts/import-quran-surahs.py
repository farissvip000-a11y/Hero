#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Import the complete official-reciter Quran set into Heroes Academy
(meeting 005, Team 3).

ABSOLUTE RULE (Fariss 2026-12-20): Quran audio is an official reciter
recording ONLY (Mishary Rashid Alafasy, ar.alafasy via AlQuran Cloud) —
never AI/TTS, never spliced. This script copies the verified source set
(283 ayahs + independent basmala, SHA-256 fingerprints 284/284, Tanzil
Uthmani 1.1 display text) into the app and builds the 7 missing lessons
in book order. It is idempotent: re-run it after any clips.ts /
clip-meta.json regeneration (e.g. Team 2 TTS work) to re-apply the
Quran entries without touching anything else.

Status discipline (gate-bypass rule «اتجاوزها لو اجتمعت دقتها»):
  - New ayah clips: 'machine-verified' with the honest label
    «تحقق آلي — قبول فارس معلّق» (fingerprint + duration + ASR screening
    + Tanzil text evidence; Fariss's ear is the final gate).
  - The 3 ear-priority ayahs (77:13, 78:32, 79:4) stay 'pending'
    forever here — NEVER machine-verified; they play only on the
    PIN-gated parent screen (src/audio/quranParentReview.ts) until
    Fariss listens and approves.

Clips are lazy per-ayah (runtime cache on first play, no precache);
per-surah MB is printed at the end.
"""
import hashlib
import json
import os
import re
import shutil
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = Path(os.path.expanduser(
    "~/workspace/goals/fariss/hidden_files/sources/quran-audio"))
ASSETS = ROOT / "assets" / "audio"
AUDIO = ROOT / "src" / "audio"
LESSONS = ROOT / "src" / "content" / "recovery" / "lessons"

RECITER = "مشاري راشد العفاسي"
TERMS = ("AlQuran Cloud / Islamic Network terms (read 2026-12-20): recitations "
         "remain the reciters' copyright; stream/embed/download permitted for "
         "personal and educational use; commercial use may draw a removal "
         "request. Attribution: reciter + AlQuran Cloud (alquran.cloud).")
MV_NOTE = ("تحقق آلي — قبول فارس معلّق (بصمة SHA-256 + مدة + فرز ASR + نص "
           "Tanzil العثماني حرفيًا — QURAN_AYAH_VERIFICATION.md؛ السماع "
           "البشري النهائي لفارس)")
PENDING_NOTE = ("آية أولوية سماع فارس — تبقى pending حتى يسمعها بنفسه؛ "
                "لا تُوسم machine-verified أبدًا (دليل ASR على حرفها "
                "المميز أضعف — QURAN_AYAH_VERIFICATION.md §3)")
PRIORITY = {(77, 13), (78, 32), (79, 4)}

# lesson id, surah, name (plain), name (vocalized, genitive), kind, skillId
SURAHS = [
    ("is-1-h2", 84, "الانشقاق", "ٱلْإِنْشِقَاقِ", "حفظ", "is-quran-al-inshiqaq"),
    ("is-1-h3", 81, "التكوير", "ٱلتَّكْوِيرِ", "حفظ", "is-quran-at-takwir"),
    ("is-1-h4", 83, "المطففين", "ٱلْمُطَفِّفِينَ", "حفظ", "is-quran-al-mutaffifin"),
    ("is-1-h5", 80, "عبس", "عَبَسَ", "حفظ", "is-quran-abasa"),
    ("is-1-t1", 78, "النبأ", "ٱلنَّبَإِ", "تلاوة", "is-quran-an-naba"),
    ("is-1-t2", 79, "النازعات", "ٱلنَّازِعَاتِ", "تلاوة", "is-quran-an-naziat"),
    ("is-1-t3", 77, "المرسلات", "ٱلْمُرْسَلَاتِ", "تلاوة", "is-quran-al-mursalat"),
]
EASTERN = "٠١٢٣٤٥٦٧٨٩"


def east(n):
    return "".join(EASTERN[int(d)] for d in str(n))


def key_of(surah, ayah):
    return "quran_basmala" if (surah, ayah) == (1, 1) else f"quran_{surah:03d}_{ayah:03d}"


def sha256(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def load(p):
    return json.loads(Path(p).read_text(encoding="utf-8"))


def dump(p, data, indent=1):
    Path(p).write_text(json.dumps(data, ensure_ascii=False, indent=indent) + "\n",
                       encoding="utf-8")


def main():
    manifest = load(SRC_DIR / "QURAN_AUDIO_MANIFEST.json")
    tanzil = ET.parse(SRC_DIR / "tanzil-uthmani-v1.1.xml").getroot()
    texts = {}
    for sura in tanzil.findall("sura"):
        sn = int(sura.get("index"))
        for aya in sura.findall("aya"):
            texts[(sn, int(aya.get("index")))] = aya.get("text")
    basmala = texts[(1, 1)]

    clips = manifest["clips"]
    assert len(clips) == 284, f"source set must be 284, got {len(clips)}"

    # ---- 1) copy + fingerprint-verify every file -------------------------
    copied = verified = 0
    per_surah_bytes = {}
    for c in clips:
        src = SRC_DIR / c["file"]
        assert sha256(src) == c["sha256"], f"source fingerprint mismatch: {c['file']}"
        key = key_of(c["surah"], c["ayah"])
        dest = ASSETS / f"{key}.mp3"
        if not dest.exists() or sha256(dest) != c["sha256"]:
            shutil.copyfile(src, dest)
            copied += 1
        assert sha256(dest) == c["sha256"], f"app fingerprint mismatch: {key}"
        verified += 1
        per_surah_bytes[c["surah"]] = per_surah_bytes.get(c["surah"], 0) + dest.stat().st_size
    print(f"files: {verified}/284 fingerprint-verified in app ({copied} newly copied)")

    by_key = {key_of(c["surah"], c["ayah"]): c for c in clips}

    def status_of(c):
        return "pending" if (c["surah"], c["ayah"]) in PRIORITY else "machine-verified"

    # ---- 2) clips.ts keys -------------------------------------------------
    clips_ts_path = AUDIO / "clips.ts"
    clips_ts = clips_ts_path.read_text(encoding="utf-8")
    existing = set(re.findall(r'"([A-Za-z0-9_\-]+)":\s*require', clips_ts))
    missing = [k for k in by_key if k not in existing]
    if missing:
        lines = [
            "  // Meeting 005 (Team 3): complete official-reciter Quran set — "
            "283 ayahs + independent basmala, Mishary Rashid Alafasy "
            "(ar.alafasy via AlQuran Cloud), SHA-256 verified against the "
            "source registry. NEVER TTS/synthetic (Fariss 2026-12-20). "
            "generate-audio.py must preserve quran_* lines; "
            "scripts/import-quran-surahs.py re-applies them idempotently.",
        ]
        for k in sorted(missing):
            lines.append(f'  "{k}": require(\'../../assets/audio/{k}.mp3\'),')
        anchor = "  // Round 7 listening pack"
        if anchor in clips_ts:
            clips_ts = clips_ts.replace(anchor, "\n".join(lines) + "\n" + anchor, 1)
        else:
            clips_ts = clips_ts.replace("\n};", "\n" + "\n".join(lines) + "\n};", 1)
    total_keys = len(re.findall(r'"([A-Za-z0-9_\-]+)":\s*require', clips_ts))
    clips_ts = re.sub(r"export const CLIP_COUNT = \d+;",
                      f"export const CLIP_COUNT = {total_keys};", clips_ts, count=1)
    clips_ts_path.write_text(clips_ts, encoding="utf-8")
    print(f"clips.ts: +{len(missing)} quran keys, CLIP_COUNT={total_keys}")

    # ---- 3) clip-meta.json ------------------------------------------------
    meta_path = AUDIO / "clip-meta.json"
    meta = load(meta_path)
    meta_by_key = {c["key"]: c for c in meta["clips"]}
    added = 0
    for key in sorted(by_key):
        c = by_key[key]
        text = texts[(c["surah"], c["ayah"])]
        st = status_of(c)
        entry = meta_by_key.get(key)
        if entry is None:
            entry = {"key": key}
            meta["clips"].append(entry)
            meta_by_key[key] = entry
            added += 1
        entry.update({
            "file": f"{key}.mp3",
            "language": "ar",
            "text": text,
            "allTexts": [text],
            "expectedPronunciation": (
                f"تلاوة الآية {c['ayah']} من سورة {c['surah_name']} بصوت القارئ "
                f"{RECITER} (مرتل، حفص) — نص العرض Tanzil العثماني حرفيًا"
                if key != "quran_basmala" else entry.get("expectedPronunciation", "")),
            "rate": "reciter",
            "voice": f"{RECITER} (قارئ رسمي)",
            "category": "quran-recitation",
            "subcategory": "basmala" if key == "quran_basmala" else "ayah",
            "reciter": RECITER,
            "sourceUrl": c["api_url"],
            "terms": c["terms"],
            "reviewStatus": st,
            "durationSec": c["duration_s"],
            "sizeBytes": (ASSETS / f"{key}.mp3").stat().st_size,
            "sha256": c["sha256"],
        })
        if st == "machine-verified":
            entry.setdefault("machineVerified", MV_NOTE)
            entry.pop("earPriority", None)
        else:
            entry.pop("machineVerified", None)
            entry["earPriority"] = PENDING_NOTE
    dump(meta_path, meta)
    quran_meta = [c for c in meta["clips"] if c["key"].startswith("quran_")]
    print(f"clip-meta.json: {len(quran_meta)} quran entries (+{added} new), "
          f"{sum(1 for c in quran_meta if c['reviewStatus'] == 'pending')} pending (ear-priority)")

    # ---- 4) app QURAN_AUDIO_MANIFEST.json ---------------------------------
    man_path = AUDIO / "QURAN_AUDIO_MANIFEST.json"
    man = load(man_path)
    man_by_key = {c["key"]: c for c in man["clips"]}
    for key in sorted(by_key):
        c = by_key[key]
        st = status_of(c)
        entry = man_by_key.get(key)
        if entry is None:
            entry = {"key": key}
            man["clips"].append(entry)
            man_by_key[key] = entry
        entry.update({
            "file": f"{key}.mp3",
            "category": "quran-recitation",
            "subcategory": "basmala" if key == "quran_basmala" else "ayah",
            "reciter": RECITER,
            "source": c["api_url"],
            "terms": c["terms"],
            "sha256": c["sha256"],
            "durationSec": c["duration_s"],
            "sizeBytes": (ASSETS / f"{key}.mp3").stat().st_size,
            "reviewStatus": st,
        })
        if st == "machine-verified":
            entry.setdefault("machineVerified", MV_NOTE)
            entry.pop("earPriority", None)
        else:
            entry.pop("machineVerified", None)
            entry["earPriority"] = PENDING_NOTE
    man["clips"].sort(key=lambda e: e["key"])
    man["generated"] = "2026-12-22"
    man["status"] = ("تحقق آلي — قبول فارس معلّق (٢٨٣ آية + بسملة مستقلة؛ "
                     "الآيات ٧٧:١٣ و٧٨:٣٢ و٧٩:٤ pending بانتظار سماع فارس)")
    dump(man_path, man)
    print(f"QURAN_AUDIO_MANIFEST.json: {len(man['clips'])} clips")

    # ---- 5) review-status.json --------------------------------------------
    rs_path = AUDIO / "review-status.json"
    rs = load(rs_path)
    exceptions = rs.setdefault("exceptions", {})
    for key in sorted(by_key):
        c = by_key[key]
        if (c["surah"], c["ayah"]) in PRIORITY:
            exceptions.pop(key, None)  # pending = absent in compact format
        else:
            exceptions[key] = "machine-verified"
    rs["total"] = total_keys
    rs["updatedAt"] = datetime.now(timezone(timedelta(hours=2))).isoformat(timespec="seconds")
    dump(rs_path, rs)
    mv = sum(1 for k, v in exceptions.items() if v == "machine-verified" and k.startswith("quran_"))
    print(f"review-status.json: {mv} quran machine-verified, 3 ear-priority pending, total={total_keys}")

    # ---- 6) durations for the queue safety timeout ------------------------
    durations = {k: by_key[k]["duration_s"] for k in sorted(by_key)}
    dump(AUDIO / "quran-durations.json", durations)
    print(f"quran-durations.json: {len(durations)} durations")

    # ---- 7) lessons --------------------------------------------------------
    for lesson_id, surah, name, name_voc, kind, skill_id in SURAHS:
        build_lesson(lesson_id, surah, name, name_voc, kind, skill_id, texts, basmala)
    index_path = LESSONS / "index.json"
    index = load(index_path)
    ids = [i for i in index["lessons"] if i not in {s[0] for s in SURAHS}]
    pos = ids.index("is-1-h1") + 1
    index["lessons"] = ids[:pos] + [s[0] for s in SURAHS] + ids[pos:]
    dump(index_path, index)
    print(f"lessons/index.json: {len(index['lessons'])} lessons (7 quran in book order after is-1-h1)")

    # ---- 8) skills.json -----------------------------------------------------
    skills_path = ROOT / "src" / "content" / "skills.json"
    skills = load(skills_path)
    have = {s["id"] for s in skills}
    for lesson_id, surah, name, name_voc, kind, skill_id in SURAHS:
        if skill_id in have:
            continue
        skills.append({
            "id": skill_id,
            "domain": "islamic",
            "titleAr": f"{kind} سورة {name}",
            "order": 0,
            "prerequisites": [],
            "route": "/recovery/subject/quran",
            "descriptionAr": (
                f"{'يحفظ' if kind == 'حفظ' else 'يتلو'} سورة {name} آية آية "
                f"بالاستماع لقارئ رسمي فقط (لا صوت اصطناعي أبدًا) والترديد "
                f"والتكرار — درس Recovery {lesson_id} (تحقق آلي، قبول فارس معلّق)"),
            "legacyIds": [],
        })
    dump(skills_path, skills)
    print(f"skills.json: {len(skills)} skills")

    # ---- 9) recovery index.ts loaders ---------------------------------------
    idx_ts_path = ROOT / "src" / "content" / "recovery" / "index.ts"
    idx_ts = idx_ts_path.read_text(encoding="utf-8")
    loader_lines = []
    for lesson_id, *_ in SURAHS:
        if f"'{lesson_id}':" not in idx_ts:
            loader_lines.append(f"  '{lesson_id}': () => import('./lessons/{lesson_id}.json'),")
            loader_lines.append(f"  '{lesson_id}.bank': () => import('./lessons/{lesson_id}.bank.json'),")
    if loader_lines:
        anchor = "  'is-2-3': () => import('./lessons/is-2-3.json'),"
        assert anchor in idx_ts
        idx_ts = idx_ts.replace(anchor, "\n".join(loader_lines) + "\n" + anchor, 1)
        idx_ts_path.write_text(idx_ts, encoding="utf-8")
    print(f"recovery/index.ts: +{len(loader_lines) // 2} lesson loaders")

    # ---- sizes ---------------------------------------------------------------
    print("per-surah audio (lazy per-ayah, runtime-cached; no precache):")
    names = {77: "المرسلات", 78: "النبأ", 79: "النازعات", 80: "عبس",
             81: "التكوير", 83: "المطففين", 84: "الانشقاق", 91: "الشمس", 1: "البسملة"}
    for sn in (91, 84, 81, 83, 80, 78, 79, 77, 1):
        print(f"  {names[sn]} ({sn}): {per_surah_bytes[sn] / 1048576:.2f} MB")
    print(f"  TOTAL quran audio on disk: {sum(per_surah_bytes.values()) / 1048576:.2f} MB "
          f"(first load unchanged — clips load per-ayah on play)")


def chunks(total, parts=4):
    base, rem = divmod(total, parts)
    out, start = [], 1
    for i in range(parts):
        size = base + (1 if i < rem else 0)
        out.append((start, start + size - 1))
        start += size
    return out


def build_lesson(lesson_id, surah, name, name_voc, kind, skill_id, texts, basmala):
    total = max(a for (s, a) in texts if s == surah)
    ayahs = [(n, texts[(surah, n)]) for n in range(1, total + 1)]
    reciter = {"reciterAr": RECITER,
               "sourceUrl": f"https://api.alquran.cloud/v1/surah/{surah}/ar.alafasy",
               "terms": TERMS}
    memorize = kind == "حفظ"
    steps = []
    for i, (lo, hi) in enumerate(chunks(total)):
        part = ayahs[lo - 1:hi]
        has_pending = any((surah, n) in PRIORITY for n, _ in part)
        if i == 0:
            body = ("نَبْدَأُ بِٱلْبَسْمَلَةِ: ٱسْمَعْهَا بِصَوْتِ ٱلْقَارِئِ وَرَدِّدْهَا. "
                    "ثُمَّ ٱسْمَعْ كُلَّ آيَةٍ بِصَوْتِ ٱلْقَارِئِ، وَٱلْمِسْ رَقْمَهَا لِتَسْمَعَهَا "
                    "وَحْدَهَا. ٱسْتَعْمِلْ زِرَّ ٱلتَّكْرَارِ لِتَسْمَعَ ٱلْآيَةَ مَرَّاتٍ حَتَّى تَثْبُتَ.")
        elif i == 3:
            body = ("ٱسْمَعْ وَرَدِّدِ ٱلْآيَاتِ ٱلْأَخِيرَةَ. ثُمَّ ٱسْمَعِ ٱلسُّورَةَ كُلَّهَا "
                    "مِنَ ٱلْأَوَّلِ بِزِرِّ «ٱلسُّورَةُ كَامِلَةً»، وَقُلْهَا مَعَ ٱلْقَارِئِ.")
        else:
            body = ("ٱسْمَعْ كُلَّ آيَةٍ بِصَوْتِ ٱلْقَارِئِ، ثُمَّ رَدِّدْهَا. إِذَا نَسِيتَ كَلِمَةً، "
                    "ٱسْمَعِ ٱلْآيَةَ مَرَّةً أُخْرَى، أَوْ كَرِّرْهَا بِزِرِّ ٱلتَّكْرَارِ.")
        if has_pending:
            body += (" آيَةٌ وَاحِدَةٌ فِي هَٰذِهِ ٱلْخُطْوَةِ تَنْتَظِرُ ٱلِٱعْتِمَادَ، "
                     "فَلَا صَوْتَ لَهَا بَعْدُ — ٱقْرَأْهَا بِعَيْنَيْكَ وَتَابِعْ.")
        step = {
            "type": "teach",
            "id": f"t{i + 1}",
            "titleAr": (f"ٱسْمَعْ وَرَدِّدْ: ٱلْآيَاتُ {east(lo)}–{east(hi)}" if i < 3
                        else f"ٱلسُّورَةُ كَامِلَةً: ٱلْآيَاتُ {east(lo)}–{east(hi)}"),
            "bodyAr": body,
            "visual": {"kind": "quran-ayahs",
                       "ayahs": [{"n": n, "text": t, "audioKey": key_of(surah, n)}
                                 for n, t in part]},
            "audioKeys": [key_of(surah, n) for n, _ in part],
            "audioSource": "quran-reciter",
            "contentCategory": "quran",
            "quranText": " ".join(t for _, t in part),
            "quranRef": f"سورة {name} ({east(surah)}): الآيات {east(lo)}–{east(hi)}",
            "reciter": reciter,
            "fallbackVisual": {"kind": "ayah-highlight"},
        }
        if i == 0:
            step["basmalaAr"] = basmala
            step["basmalaAudioKey"] = "quran_basmala"
        steps.append(step)

    practice, bank = build_items(lesson_id, surah, name, name_voc, ayahs, reciter)
    pool_a = [it["id"] for it in bank if "-A-" in it["id"]]
    pool_b = [it["id"] for it in bank if "-B-" in it["id"]]

    def core(pool):
        picked = []
        for tag, want in (("ترتيب", 4), ("إكمال", 3), ("تمييز", 3)):
            picked += [it["id"] for it in bank
                       if it["id"] in pool and it["skillTag"] == tag][:want]
        return picked

    source_extra = ("؛ سورة عبس مذكورة في فهرس الكتاب ولم تُطبع في نسخة الوحدة "
                    "الأولى المتاحة، فنصها من Tanzil حرفيًا بانتظار مقارنة المصحف"
                    if surah == 80 else "")
    lesson = {
        "id": lesson_id,
        "subject": "quran",
        "titleAr": f"{'حِفْظُ' if memorize else 'تِلَاوَةُ'} سُورَةِ {name_voc}",
        "objectiveAr": (
            f"يَحْفَظُ ٱلطِّفْلُ سُورَةَ {name_voc} آيَةً آيَةً بِٱلِٱسْتِمَاعِ إِلَى "
            f"قَارِئٍ رَسْمِيٍّ وَٱلتَّرْدِيدِ وَٱلتَّكْرَارِ، حَتَّى يَقُولَهَا كَامِلَةً."
            if memorize else
            f"يَتْلُو ٱلطِّفْلُ سُورَةَ {name_voc} آيَةً آيَةً بِٱلِٱسْتِمَاعِ إِلَى "
            f"قَارِئٍ رَسْمِيٍّ وَٱلتَّرْدِيدِ خَلْفَهُ بِصَوْتٍ وَاضِحٍ."),
        "skillId": skill_id,
        "sourceAr": (
            f"كتاب التربية الإسلامية رابع (الطبعة الأولى ٢٠٢١م) — الوحدة الأولى: "
            f"سور من القرآن الكريم، ص٢ ({kind}: {name}){source_extra}؛ نص الآيات "
            f"Tanzil العثماني ١.١ حرفيًا (CC BY 3.0)؛ التلاوة بصوت القارئ {RECITER} "
            f"عبر AlQuran Cloud — تحقق آلي آية-آية (بصمة + مدة + فرز ASR)، قبول "
            f"فارس النهائي معلّق؛ البسملة عنوان مستقل غير مرقّم كما في الكتاب، ولها "
            f"مقطع مستقل بصوت العفاسي (الفاتحة ١:١) بقرار فارس 2026-12-21"),
        "version": 1,
        "bankVersion": 1,
        "audioSource": "quran-reciter",
        "trialLabelAr": "تحقق آلي — قبول فارس معلّق",
        "steps": steps,
        "practice": practice,
        "assessment": {
            "passScore": 9, "total": 10,
            "poolHints": {"a": pool_a, "b": pool_b},
            "coreHints": {"a": core(pool_a), "b": core(pool_b)},
            "drawPolicy": "exposure-aware-engine",
            "bankFile": f"{lesson_id}.bank.json",
        },
        "reward": {"stars": 3, "messageAr": "أَحْسَنْتَ يَا بَطَلُ!"},
        "feedback": {
            "successAr": ["أَحْسَنْتَ يَا بَطَلُ!", "رَائِعٌ! حَفِظْتَ ٱلْآيَةَ.",
                          "مُمْتَازٌ! قُلْتَهَا صَحِيحَةً."],
            "retryAr": ["قَرِيبٌ! ٱسْمَعِ ٱلْآيَةَ مَرَّةً أُخْرَى.",
                        "رَدِّدْ مَعَ ٱلْقَارِئِ بِهُدُوءٍ.",
                        "حَاوِلْ مَرَّةً أُخْرَى يَا بَطَلُ."],
            "testNeutralAr": "أَحْسَنْتَ ٱلْمُحَاوَلَةَ.",
            "belowPassAr": "لَعِبْتَ جَيِّدًا! لِنَتَدَرَّبْ قَلِيلًا ثُمَّ نَلْعَبُ مَرَّةً أُخْرَى.",
        },
        "parentTipAr": (
            f"استمعوا معًا لآيات من سورة {name} بصوت القارئ {RECITER}، وليردد الطفل "
            f"بعده، واستعملوا زر التكرار لتثبيت كل آية. صوت التلاوة يعمل في النسخة "
            f"التجريبية بعد تحقق آلي من مطابقة كل آية (موسوم «تحقق آلي — قبول فارس "
            f"معلّق»)؛ استمعوا مع طفلكم وأبلغوا عن أي ملاحظة قبل القبول النهائي."),
        "assets": {"images": [],
                   "audioKeys": ["quran_basmala"] + [key_of(surah, n) for n, _ in ayahs]},
        "matrixSkillId": lesson_id,
    }
    # Compact JSON: long surahs must fit the 48KB lesson+bank budget
    # (validate-recovery.py); these files are generated — edit via this script.
    for path, data in ((LESSONS / f"{lesson_id}.json", lesson),
                       (LESSONS / f"{lesson_id}.bank.json",
                        {"lessonId": lesson_id, "bankVersion": 1, "bank": bank})):
        path.write_text(json.dumps(data, ensure_ascii=False,
                                   separators=(",", ":")) + "\n", encoding="utf-8")
    size = (LESSONS / f"{lesson_id}.json").stat().st_size + \
        (LESSONS / f"{lesson_id}.bank.json").stat().st_size
    print(f"lesson {lesson_id} ({name}, {total} ayahs): lesson+bank {size} bytes "
          f"({'OK' if size <= 48000 else 'OVER 48KB BUDGET'})")


def build_items(lesson_id, surah, name, name_voc, ayahs, reciter):
    """Practice (6) + bank (32) mirroring is-1-h1: order/completion/listen.
    Pending ear-priority ayahs and duplicate-text ayahs never serve as
    correct answers or audio, so no item can play a blocked clip."""
    text_count = {}
    for _, t in ayahs:
        text_count[t] = text_count.get(t, 0) + 1
    eligible = [(n, t) for n, t in ayahs
                if (surah, n) not in PRIORITY and text_count[t] == 1]
    by_n = dict(ayahs)

    def spread(pool, count, offset=0):
        if len(pool) <= count:
            return pool[:count]
        step = len(pool) / count
        return [pool[int(offset + i * step) % len(pool)] for i in range(count)]

    def distractors(correct_text, pool, seed):
        out, seen = [], {correct_text}
        for j in range(len(pool)):
            cand = pool[(seed + j * 7) % len(pool)][1]
            if cand not in seen:
                out.append(cand)
                seen.add(cand)
            if len(out) == 3:
                return out
        raise AssertionError("not enough distinct distractors")

    def options(correct, wrongs, slot):
        labels = wrongs[:]
        labels.insert(slot % 4, correct)
        opts = [{"labelAr": lab, "id": f"o{i + 1}"} for i, lab in enumerate(labels)]
        return opts, f"o{slot % 4 + 1}"

    def order_item(n, slot, pool=None):
        correct = by_n[n + 1]
        wrongs = distractors(correct, pool or eligible, n)
        opts, cid = options(correct, wrongs, slot)
        return {
            "kind": "order-sequence",
            "promptAr": f"مَا ٱلْآيَةُ ٱلَّتِي تَأْتِي بَعْدَ ٱلْآيَةِ {east(n)}؟",
            "options": opts, "correctId": cid, "skillTag": "ترتيب",
            "audioKey": key_of(surah, n + 1), "audioSource": "quran-reciter",
            "contentCategory": "quran",
            "quranRef": f"سورة {name} ({east(surah)}): الآية {east(n + 1)}",
        }

    def completion_item(n, t, slot, pool=None):
        words = t.split(" ")
        correct = words[-1]
        last_words = []
        seen = {correct}
        for m, mt in (pool or eligible):
            lw = mt.split(" ")[-1]
            if lw not in seen and m != n:
                last_words.append(lw)
                seen.add(lw)
            if len(last_words) == 3:
                break
        opts, cid = options(correct, last_words, slot)
        return {
            "kind": "tap-target",
            "promptAr": f"أَكْمِلِ ٱلْآيَةَ: {' '.join(words[:-1])}...",
            "options": opts, "correctId": cid, "skillTag": "إكمال",
            "audioKey": key_of(surah, n), "audioSource": "quran-reciter",
            "contentCategory": "quran",
            "quranRef": f"سورة {name} ({east(surah)}): الآية {east(n)}",
        }

    def listen_item(n, t, slot, pool=None):
        wrongs = distractors(t, pool or eligible, n + 3)
        opts, cid = options(t, wrongs, slot)
        return {
            "kind": "tap-target",
            "promptAr": f"ٱلْمِسْ نَصَّ ٱلْآيَةِ {east(n)} مِنْ سُورَةِ {name_voc}.",
            "options": opts, "correctId": cid, "skillTag": "تمييز",
            "audioKey": key_of(surah, n), "audioSource": "quran-reciter",
            "contentCategory": "quran",
            "quranRef": f"سورة {name} ({east(surah)}): الآية {east(n)}",
        }

    order_pool = [(n, t) for n, t in eligible
                  if n < len(ayahs) and (surah, n + 1) not in PRIORITY
                  and text_count[by_n[n + 1]] == 1]
    completion_pool = [(n, t) for n, t in eligible if len(t.split(" ")) >= 3]

    bank = []
    slot = 0
    for pool_name, offset in (("A", 0), ("B", 5)):
        for i, (n, _) in enumerate(spread(order_pool, 6, offset)):
            bank.append({"id": f"{lesson_id}-{pool_name}-O{i + 1}",
                         **order_item(n, slot)}); slot += 1
        for i, (n, t) in enumerate(spread(completion_pool, 5, offset + 2)):
            bank.append({"id": f"{lesson_id}-{pool_name}-C{i + 1}",
                         **completion_item(n, t, slot)}); slot += 1
        for i, (n, t) in enumerate(spread(eligible, 5, offset + 4)):
            bank.append({"id": f"{lesson_id}-{pool_name}-D{i + 1}",
                         **listen_item(n, t, slot)}); slot += 1

    def practice_item(pid, item, with_audio_meta):
        out = {"id": pid, "kind": item["kind"], "promptAr": item["promptAr"],
               "options": item["options"], "correctId": item["correctId"],
               "skillTag": item["skillTag"]}
        if with_audio_meta:
            n = int(item["audioKey"].rsplit("_", 1)[1])
            out.update({"audioKey": item["audioKey"],
                        "audioSource": "quran-reciter",
                        "contentCategory": "quran",
                        "quranText": by_n[n],
                        "quranRef": item["quranRef"],
                        "reciter": reciter})
        keep = [item["correctId"]] + [o["id"] for o in item["options"]
                                      if o["id"] != item["correctId"]][:1]
        out["scaffold"] = {"hintVisual": "ayah-highlight", "reduceTo": 2,
                           "workedExampleStep": "t1", "keepIds": keep}
        return out

    # Practice labels/prompts pass validate-recovery's hamzat-wasl check,
    # whose regex false-positives on vocalized «قَالَ»/«ٱلْجِبَالُ» inside
    # verbatim Tanzil text — practice items therefore draw only from
    # ayahs whose text does not trip it (bank items are not wasl-checked;
    # teach-step ayah rows are not labelAr). Text itself stays verbatim.
    wasl_pat = re.compile(r'(?<![\u0621-\u064A\u0671])ا[\u064B-\u0652]?ل')
    safe = [(n, t) for n, t in eligible if not wasl_pat.search(t)]
    safe_order = [(n, t) for n, t in order_pool
                  if not wasl_pat.search(by_n[n + 1])]
    safe_completion = [(n, t) for n, t in completion_pool
                       if not wasl_pat.search(t)]
    p_listen = spread(safe, 2, 1)
    p_order = spread(safe_order, 2, 3)
    p_completion = spread(safe_completion, 2, 6)
    practice = [
        practice_item("p1", {**listen_item(*p_listen[0], 1, safe),
                             "promptAr": "ٱسْمَعِ ٱلْآيَةَ، ثُمَّ ٱلْمِسْ نَصَّهَا."}, True),
        practice_item("p2", order_item(p_order[0][0], 2, safe), False),
        practice_item("p3", completion_item(*p_completion[0], 0, safe), True),
        practice_item("p4", {**listen_item(*p_listen[1], 3, safe),
                             "promptAr": "ٱسْمَعِ ٱلْآيَةَ، ثُمَّ ٱلْمِسْ نَصَّهَا."}, True),
        practice_item("p5", order_item(p_order[1][0], 1, safe), False),
        practice_item("p6", completion_item(*p_completion[1], 2, safe), True),
    ]
    # practice order items carry no audio (mirror is-1-h1): drop audio fields
    for p in practice:
        if p["skillTag"] == "ترتيب":
            for f in ("audioKey", "audioSource", "contentCategory", "quranRef"):
                p.pop(f, None)
    return practice, bank


if __name__ == "__main__":
    sys.exit(main())
