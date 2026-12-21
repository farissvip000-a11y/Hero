#!/usr/bin/env python3
"""
Audio QA for Heroes Academy (round 2, prompt 3).

What this does (automated checks only — it does NOT listen to pronunciation):
  1. Parses src/audio/clips.ts (CLIPS key->file, KEY_ALIAS, TEXT_TO_KEY text->key).
  2. Verifies every referenced .ogg exists, is non-empty, and decodes.
     Decode method: ffprobe (codec/duration) + full ffmpeg decode to null,
     run in parallel. If ffmpeg/ffprobe are unavailable, falls back to parsing
     Ogg/Opus headers (magic bytes + OpusHead + last-page granule duration
     estimate) and says so in the report.
  3. Reports orphan files (on disk, unreferenced), duplicate file-content
     hashes shared by different texts, dangling TEXT_TO_KEY/KEY_ALIAS targets,
     clips with no text mapping, and suspicious durations.
  4. Emits:
       - audio-qa-report.json          (machine-readable QA results)
       - src/audio/clip-meta.json      (per-clip metadata for review tooling)
       - src/audio/review-status.json  (human-review status per clip;
                                        existing statuses are preserved)
       - AUDIO-REVIEW.md               (human listening checklist, core clips)
  5. Prints a human-readable summary. Exit code 1 on hard failures
     (missing / empty / undecodable clips), 0 otherwise.

Usage:  python3 scripts/audio-qa.py [--no-decode] [--jobs N] [--reset-review]
Human pronunciation review is tracked in review-status.json; this script
never marks a clip as reviewed.
"""
import argparse
import hashlib
import json
import re
import shutil
import struct
import subprocess
import sys
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLIPS_TS = ROOT / "src" / "audio" / "clips.ts"
AUDIO_DIR = ROOT / "assets" / "audio"
CONTENT = ROOT / "src" / "content"
REPORT_JSON = ROOT / "audio-qa-report.json"
META_JSON = ROOT / "src" / "audio" / "clip-meta.json"
REVIEW_JSON = ROOT / "src" / "audio" / "review-status.json"

# Previous clip-meta entries (for carrying Quran reciter attribution
# forward across regeneration — see the quran_ branch in main()).
PREV_META_BY_KEY = {}
if META_JSON.is_file():
    try:
        _prev = json.loads(META_JSON.read_text(encoding="utf-8")).get("clips", [])
        PREV_META_BY_KEY = {e.get("key"): e for e in _prev if isinstance(e, dict)}
    except Exception:  # noqa: BLE001
        PREV_META_BY_KEY = {}
REVIEW_MD = ROOT / "AUDIO-REVIEW.md"

FATHA = "َ"  # U+064E
HARAKA_LESSON_NAMES = {
    "haraka-1": "fatha", "haraka-2": "damma", "haraka-3": "kasra",
    "haraka-4": "sukun", "haraka-5": "shadda", "haraka-6": "maddAlif",
    "haraka-7": "maddWaw", "haraka-8": "maddYa", "haraka-9": "tanween",
}
EN_TOPIC_PREFIXES = (
    "en_animals_", "en_body_", "en_clothes_", "en_colors_", "en_days_",
    "en_family_", "en_food_", "en_greetings_", "en_home_", "en_months_",
    "en_numbers_", "en_school_",
)


# ------------------------------------------------------------------- parsing
def parse_clips_ts():
    src = CLIPS_TS.read_text(encoding="utf-8")
    clips = dict(re.findall(
        r'"([^"]+)":\s*require\(\'\.\./\.\./assets/audio/([^\']+)\'\)', src))

    def extract_json(name):
        i = src.find(f"export const {name}")
        j = src.find("= {", i) + 2  # skip any {…} in the type annotation
        obj, _ = json.JSONDecoder().raw_decode(src[j:])
        return obj

    key_alias = extract_json("KEY_ALIAS")
    text_to_key = extract_json("TEXT_TO_KEY")
    return clips, key_alias, text_to_key


def build_text_index(text_to_key):
    """key -> (lang, [texts in insertion order]); first text is the primary."""
    index = {}
    for lang in ("ar", "en"):
        for text, key in (text_to_key.get(lang) or {}).items():
            if key not in index:
                index[key] = (lang, [])
            index[key][1].append(text)
    return index


def category_of(key):
    """Return (category, subcategory) derived from the clip key."""
    if key.startswith(("ar_sound_", "ar_name_", "ar_letter_")):
        sub = ("letter-sound-fatha" if key.startswith("ar_sound_")
               else "letter-name" if key.startswith("ar_name_") else "letter-and-word")
        return "arabic-letter-sounds", sub
    if key.startswith("ar_haraka_"):
        return "harakat", key.rsplit("_", 1)[-1]
    if key.startswith(("haraka_desc_", "haraka_ex_", "haraka_prompt_")):
        lesson = next((v for k, v in HARAKA_LESSON_NAMES.items() if k in key), "lesson")
        return "harakat", lesson
    if key.startswith("ph_ph-tanween"):
        return "harakat", "tanween"
    if key.startswith("ph_ph-shadda"):
        return "harakat", "shadda"
    if key.startswith("ph_ph-sukoon"):
        return "harakat", "sukun"
    if key.startswith("ph_ph-long-vowels"):
        return "harakat", "madd"
    if key.startswith(("ph_", "phstage_")):
        return "arabic-phonics", key.split("-")[1] if "-" in key else "stage"
    if key.startswith("sim_"):
        return "similar-letters", "discrimination-prompt"
    if key.startswith("ar_prompt_wordpic_"):
        return "arabic-words", "word-picture-prompt"
    if key.startswith("ar_word_"):
        return "arabic-words", "word"
    if key.startswith(("ar_story_", "ar_storyq_", "ar_storysen_")):
        sub = ("full-story" if key.startswith("ar_story_")
               else "story-with-question" if key.startswith("ar_storyq_") else "story-sentence")
        return "stories", sub
    if key.startswith("dict_"):
        return "dictation", "dictation-item"
    if key.startswith(("ar_num_", "ar_math_", "ar_wp_", "shop_q_")):
        sub = ("number" if key.startswith("ar_num_")
               else "word-problem" if key.startswith("ar_wp_")
               else "shop-question" if key.startswith("shop_q_") else "math-prompt")
        return "math", sub
    if key.startswith("ar_prompt_"):
        return "arabic-prompts", "exercise-prompt"
    if key.startswith(("ar_instr_", "ar_phrase_", "ar_assess_")):
        return "instructions-and-feedback", "instruction"
    if key.startswith("en_letter_"):
        return "english-letter-sounds", "letter-word-sentence"
    if key.startswith("en_name_"):
        return "english-letter-sounds", "letter-name"
    if key.startswith("en_word_"):
        return "english-words", "letter-word"
    if key.startswith(EN_TOPIC_PREFIXES):
        return ("english-sentences", "topic-example") if key.endswith("_ex") \
            else ("english-words", "topic-word")
    if key.startswith("ensightw_"):
        return "english-words", "sight-word"
    if key.startswith("ensight_"):
        return "english-sentences", "sight-word-sentence"
    if key.startswith("enread_full_"):
        return "english-sentences", "reading-text-full"
    if key.startswith("enread_"):
        return "english-sentences", "reading-sentence"
    if key.startswith("enph_"):
        return "english-phonics", key.split("-")[1] if "-" in key else "drill"
    if key.startswith("enwrite_"):
        return "english-writing", "writing-answer"
    if key.startswith("en_prompt_"):
        return "english-prompts", "exercise-prompt"
    return "other", "other"


def expected_pronunciation(key, texts):
    primary = texts[0] if texts else ""
    if key.startswith("ar_sound_") and primary:
        fatha_form = primary + FATHA
        if fatha_form in texts:
            return f"{fatha_form} — صوت الحرف بالفتحة (النص الأساسي «{primary}» ويُركّب بالفتحة)"
    if not primary:
        return "— لا يوجد نص مربوط بهذا المفتاح (راجع التقرير)"
    return f"{primary} — يُنطق كما هو مكتوب تمامًا"


# ------------------------------------------------------------------- decoding
def probe_ffmpeg(path):
    """Full decode check. Returns (ok, duration_sec, codec, error)."""
    try:
        pr = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries",
             "format=duration:stream=codec_name,sample_rate,channels",
             "-of", "json", str(path)],
            capture_output=True, text=True, timeout=30)
        info = json.loads(pr.stdout or "{}")
        duration = float(info.get("format", {}).get("duration") or 0)
        streams = info.get("streams") or [{}]
        codec = streams[0].get("codec_name", "")
        dec = subprocess.run(
            ["ffmpeg", "-v", "error", "-i", str(path), "-f", "null", "-"],
            capture_output=True, text=True, timeout=60)
        if dec.returncode != 0:
            return False, duration, codec, (dec.stderr or "ffmpeg decode failed").strip()[:300]
        return True, duration, codec, ""
    except Exception as e:  # noqa: BLE001 - report, don't crash the QA run
        return False, 0.0, "", f"{type(e).__name__}: {e}"[:300]


def probe_ogg_fallback(path):
    """Header-only check when ffmpeg is unavailable (stated honestly in report)."""
    try:
        data = path.read_bytes()
        if len(data) < 64 or not data.startswith(b"OggS"):
            return False, 0.0, "", "missing OggS magic"
        if b"OpusHead" not in data[:200]:
            return False, 0.0, "", "missing OpusHead"
        # duration estimate: last page granule position / 48000 (Opus is 48kHz)
        idx = data.rfind(b"OggS")
        duration = 0.0
        if idx >= 0 and idx + 14 <= len(data):
            granule = struct.unpack("<q", data[idx + 6:idx + 14])[0]
            if granule > 0:
                duration = granule / 48000.0
        return True, duration, "opus(header-only)", ""
    except Exception as e:  # noqa: BLE001
        return False, 0.0, "", f"{type(e).__name__}: {e}"[:300]


# ------------------------------------------------------------------- review
def load_json(name):
    return json.loads((CONTENT / name).read_text(encoding="utf-8"))


def core_review_groups(clips, text_index):
    """Grouped core clips for human listening. Returns [(title, note, [keys])]."""
    keys = set(clips)
    groups = []

    def pick(pred):
        return sorted(k for k in keys if pred(k))

    groups.append((
        "١) أصوات الحروف العربية وأسماؤها",
        "صوت الحرف بالفتحة (ar_sound) هو أساس القراءة؛ تحقق من وضوح الصوت وعدم الخلط بين الحروف المتقاربة. "
        "ملاحظة: مقاطع ar_sound مُركّبة بصيغة الفتحة (مثل «بَ»)، ومفتاح الفتحة ar_haraka_*_fatha اسم بديل لها.",
        pick(lambda k: k.startswith(("ar_sound_", "ar_name_", "ar_letter_")))))

    haraka_order = ["damma", "kasra", "sukun", "shadda", "maddAlif", "maddWaw", "maddYa"]
    haraka_keys = []
    for sub in haraka_order:
        haraka_keys += pick(lambda k, s=sub: k.startswith("ar_haraka_") and k.endswith("_" + s))
    haraka_keys += pick(lambda k: k.startswith(("haraka_desc_", "haraka_ex_")))
    haraka_keys += pick(lambda k: k.startswith(("ph_ph-tanween", "ph_ph-shadda",
                                                "ph_ph-sukoon", "ph_ph-long-vowels")))
    groups.append((
        "٢) الحركات: الفتحة والضمة والكسرة والسكون والشدة والمد والتنوين",
        "الفتحة في المجموعة (١). هنا: ضمة/كسرة/سكون/شدة/مد بالألف والواو والياء لكل حرف، "
        "ثم أمثلة دروس الحركات، ثم تدريبات التنوين والشدة والسكون والمد من منهج الصوتيات. "
        "تحقق خصوصًا من طول المد، ووضوح الشدة، ونطق التنوين (ً ٍ ٌ) في آخر الكلمة.",
        haraka_keys))

    similar = load_json("similar-letters.json")
    letters = load_json("arabic-letters.json")
    letter_to_idx = {l["letter"]: i + 1 for i, l in enumerate(letters)}
    confusable_sounds = []
    for g in similar.get("soundGroups", []):
        for ch in g.get("letters", []):
            if ch in letter_to_idx:
                confusable_sounds.append(f"ar_sound_{letter_to_idx[ch]:02d}")
    sim_keys = pick(lambda k: k.startswith("sim_")) + sorted(set(confusable_sounds))
    groups.append((
        "٣) الحروف المتشابهة صوتًا وشكلًا",
        "مطالبات التمييز (sim_prompt) ثم أصوات الحروف المتقاربة صوتيًا (س/ص، ت/ط، ذ/ز/ظ، د/ض، ق/ك، ح/هـ…). "
        "أصوات الحروف هنا مكررة من المجموعة (١) عمدًا للاستماع المقارن.",
        sim_keys))

    words = load_json("arabic-words.json")
    # Resolve each word through the text map: a word whose spoken text already
    # had a clip (e.g. «باب» = madd-alif example haraka_ex_haraka-6_3) shares
    # that clip instead of owning an ar_word_* key.
    text_to_key_rev = {t: k for k, (_, ts) in text_index.items() for t in ts}
    sudanese_keys = []
    for w in words:
        if w.get("sudanese"):
            k = text_to_key_rev.get(w["word"])
            if k:
                sudanese_keys.append(k)
    groups.append((
        "٤) الكلمات السودانية",
        "كلمات من حياة الطفل السودانية (حقل sudanese في المحتوى، ٧٦ كلمة). الصوت الحالي عربي مصري (ar-EG)؛ "
        "تحقق أن نطق هذه الكلمات مقبول تربويًا، وعلّم أي كلمة تحتاج تسجيلًا سودانيًا. "
        "ملاحظة: «باب» تشارك مقطع مثال المد بالألف (haraka_ex_haraka-6_3) لأن النص المنطوق واحد.",
        sorted(set(sudanese_keys))))

    stories = load_json("stories.json")
    story_keys = [f"ar_storysen_{s['id'].split('-')[-1]}_0" for s in stories
                  if f"ar_storysen_{s['id'].split('-')[-1]}_0" in keys]
    seen_levels = set()
    for s in stories:
        if s.get("level") not in seen_levels:
            seen_levels.add(s.get("level"))
            k = f"ar_story_{s['id'].split('-')[-1]}"
            if k in keys:
                story_keys.append(k)
    groups.append((
        "٥) عينات القصص",
        "الجملة الأولى من كل قصة (٣٠) + قصة كاملة من كل مستوى (١/٢/٣). تحقق من التزامن بين الصوت والنص المعروض ومن إيقاع القراءة.",
        story_keys))

    groups.append((
        "٦) أصوات الحروف الإنجليزية",
        "الحرف وكلمته وجملته (en_letter)، اسم الحرف (en_name)، وتدريبات أصوات الحروف من الصوتيات.",
        pick(lambda k: k.startswith(("en_letter_", "en_name_", "enph_enph-letter-sounds")))))

    topic_word_keys = pick(lambda k: k.startswith(EN_TOPIC_PREFIXES) and not k.endswith("_ex"))
    groups.append((
        "٧) الكلمات الإنجليزية",
        "كلمة كل حرف (en_word)، الكلمات البصرية (ensightw)، وكلمات الموضوعات الاثني عشر.",
        pick(lambda k: k.startswith(("en_word_", "ensightw_"))) + topic_word_keys))

    en_sent = pick(lambda k: k.startswith("ensight_"))
    en_sent += pick(lambda k: re.match(r"enread_enread-l\d-\d+_0$", k))
    en_sent += ["enread_full_enread-l1-1", "enread_full_enread-l2-1", "enread_full_enread-l3-1"]
    topic_ex_first = []
    for p in EN_TOPIC_PREFIXES:
        ex = pick(lambda k, pp=p: k.startswith(pp) and k.endswith("_ex"))
        if ex:
            topic_ex_first.append(ex[0])
    groups.append((
        "٨) الجمل الإنجليزية",
        "جمل الكلمات البصرية، الجملة الأولى من كل نص قراءة + نص كامل من كل مستوى، ومثال من كل موضوع.",
        [k for k in en_sent + topic_ex_first if k in keys]))

    return groups


HAND_START = "<!-- HAND-NOTES:START — ملاحظات بشرية محفوظة، لا تُحذف عند التجديد -->"
HAND_END = "<!-- HAND-NOTES:END -->"


def extract_hand_notes():
    """Preserve the human hand-notes section across regeneration (QA-003:
    a regen once deleted Fariss's 3/10 rating block). Marked section wins;
    otherwise salvage the owner-rating blockquote as the initial notes."""
    if not REVIEW_MD.exists():
        return []
    old = REVIEW_MD.read_text(encoding="utf-8")
    if HAND_START in old and HAND_END in old:
        body = old.split(HAND_START, 1)[1].split(HAND_END, 1)[0].strip("\n")
        return [HAND_START] + body.splitlines() + [HAND_END]
    salvaged = [ln for ln in old.splitlines() if ln.startswith("> **تقييم المالك")]
    if salvaged:
        return [HAND_START] + salvaged + [HAND_END]
    return [HAND_START, HAND_END]


def write_review_md(groups, text_index, statuses, generated_at):
    total_unique = len({k for _, _, ks in groups for k in ks})
    lines = [
        "# مراجعة الصوت البشرية — أكاديمية الأبطال (الجولة الثانية)",
        "",
        "> **لم تتم أي مراجعة استماع بشرية بعد.** كل المقاطع حالتها `pending` في "
        "`src/audio/review-status.json`. الفحص الآلي (`scripts/audio-qa.py`) يتحقق من وجود الملفات وفكّ ترميزها فقط، "
        "ولا يستطيع الحكم على صحة النطق. هذه القائمة هي خطة الاستماع البشري المطلوبة قبل أي ادعاء بجودة النطق.",
        "",
    ] + extract_hand_notes() + [
        f"- تاريخ التوليد: {generated_at}",
        f"- عدد المقاطع الأساسية للمراجعة: {total_unique} مفتاحًا فريدًا في {len(groups)} مجموعات "
        "(بعض أصوات الحروف تتكرر بين المجموعتين ١ و٣ للاستماع المقارن).",
        "- طريقة المراجعة: استمع لكل مقطع، ضع علامة ✓ إن كان النطق صحيحًا وواضحًا لطفل، "
        "واكتب في خانة الحكم أي ملاحظة (حرف خاطئ، مدّ قصير، تشكيل ناقص…).",
        "- بعد المراجعة: حدّث `src/audio/review-status.json` (approved / needs-fix) أو أعد تشغيل "
        "`python3 scripts/audio-qa.py` لتجديد هذه القائمة من ملف الحالة.",
        "- لاستبدال مقطع واحد بتسجيل أفضل: `python3 scripts/replace-clip.py <key> <file>` (انظر AUDIO.md).",
        "",
    ]
    for title, note, group_keys in groups:
        lines += [f"## {title} ({len(group_keys)})", "", f"_{note}_", ""]
        for k in group_keys:
            lang, texts = text_index.get(k, ("ar", []))
            text = texts[0] if texts else "—"
            status = statuses.get(k, "pending")
            box = "x" if status == "approved" else " "
            verdict = "" if status == "pending" else f" [{status}]"
            lines.append(f"- [{box}] `{k}` — «{text}» — الحكم: ______{verdict}")
        lines.append("")
    lines += [
        "## ما لا تغطيه هذه القائمة",
        "",
        "- بقية المقاطع (تعليمات الشاشات، مطالبات الرياضيات والألعاب، الإملاء، الصوتيات العربية) "
        "موجودة في `src/audio/clip-meta.json` ويمكن مراجعتها لاحقًا بنفس الطريقة؛ الأولوية للمقاطع الأساسية أعلاه.",
        "- التزامن الدقيق بين الصوت وإبراز الكلمة على الشاشة يحتاج اختبارًا على جهاز حقيقي (انظر AUDIO.md).",
        "",
    ]
    REVIEW_MD.write_text("\n".join(lines), encoding="utf-8")
    return total_unique


# ------------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--no-decode", action="store_true",
                    help="skip decode checks (existence/hash only)")
    ap.add_argument("--jobs", type=int, default=8, help="parallel decode workers")
    ap.add_argument("--reset-review", action="store_true",
                    help="reset all review statuses to pending (default: preserve)")
    args = ap.parse_args()

    generated_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    clips, key_alias, text_to_key = parse_clips_ts()
    text_index = build_text_index(text_to_key)

    have_ffmpeg = bool(shutil.which("ffmpeg") and shutil.which("ffprobe"))
    if args.no_decode:
        method = "skipped (--no-decode): existence/size/hash only"
    elif have_ffmpeg:
        method = "ffprobe (codec/duration) + full ffmpeg decode to null, parallel"
    else:
        method = "Ogg/Opus header parse only (ffmpeg unavailable) — NOT a full decode"

    # --- per-file checks
    results = {}

    def check(item):
        key, fname = item
        path = AUDIO_DIR / fname
        rec = {"key": key, "file": fname, "exists": path.is_file(),
               "sizeBytes": 0, "sha256": "", "durationSec": 0.0,
               "codec": "", "decoded": False, "error": ""}
        if not rec["exists"]:
            rec["error"] = "missing file"
            return rec
        data = path.read_bytes()
        rec["sizeBytes"] = len(data)
        rec["sha256"] = hashlib.sha256(data).hexdigest()
        if rec["sizeBytes"] == 0:
            rec["error"] = "empty file"
            return rec
        if args.no_decode:
            rec["decoded"] = True
            return rec
        ok, dur, codec, err = probe_ffmpeg(path) if have_ffmpeg else probe_ogg_fallback(path)
        rec.update({"decoded": ok, "durationSec": round(dur, 3),
                    "codec": codec, "error": err})
        return rec

    with ThreadPoolExecutor(max_workers=max(1, args.jobs)) as ex:
        for rec in ex.map(check, sorted(clips.items())):
            results[rec["key"]] = rec

    # --- cross checks
    on_disk = {p.name for p in AUDIO_DIR.glob("*.ogg")}
    referenced = set(clips.values())
    orphans = sorted(on_disk - referenced)
    missing = sorted(k for k, r in results.items() if not r["exists"])
    empty = sorted(k for k, r in results.items() if r["exists"] and r["sizeBytes"] == 0)
    decode_failed = sorted(k for k, r in results.items()
                           if r["exists"] and r["sizeBytes"] > 0 and not r["decoded"])
    dangling_text = sorted({k for lang in text_to_key.values() for k in lang.values()
                            if k not in clips})
    dangling_alias = sorted({v for v in key_alias.values() if v not in clips})
    alias_shadowing = sorted(k for k in key_alias if k in clips)
    no_text = sorted(k for k in clips if k not in text_index)

    by_hash = defaultdict(list)
    for k, r in results.items():
        if r["sha256"]:
            by_hash[r["sha256"]].append(k)
    duplicate_hashes = []
    for h, ks in sorted(by_hash.items()):
        if len(ks) < 2:
            continue
        texts = {text_index.get(k, ("", [""]))[1][0] if text_index.get(k, ("", []))[1] else ""
                 for k in ks}
        duplicate_hashes.append({
            "sha256": h, "keys": sorted(ks), "distinctPrimaryTexts": sorted(texts),
            "differentTexts": len(texts) > 1})
    dupes_diff_text = [d for d in duplicate_hashes if d["differentTexts"]]

    suspicious = sorted(
        k for k, r in results.items()
        if r["decoded"] and not args.no_decode and (r["durationSec"] < 0.2 or r["durationSec"] > 60))

    total_size = sum(r["sizeBytes"] for r in results.values())
    total_dur = round(sum(r["durationSec"] for r in results.values()), 1)
    cat_counter = Counter(category_of(k)[0] for k in clips)
    lang_counter = Counter(text_index.get(k, ("ar", []))[0] for k in clips)
    codec_counter = Counter(r["codec"] for r in results.values() if r["codec"])

    hard_fail = bool(missing or empty or decode_failed)
    report = {
        "generatedAt": generated_at,
        "method": method,
        "humanReviewNote": "Automated QA only. No human has listened to these clips yet; "
                           "pronunciation correctness is NOT verified by this report.",
        "summary": {
            "clipsReferenced": len(clips),
            "filesOnDisk": len(on_disk),
            "decodedOk": sum(1 for r in results.values() if r["decoded"]),
            "missing": len(missing), "empty": len(empty),
            "decodeFailed": len(decode_failed),
            "orphanFiles": len(orphans),
            "duplicateHashGroups": len(duplicate_hashes),
            "duplicateHashDifferentTexts": len(dupes_diff_text),
            "danglingTextKeys": len(dangling_text),
            "danglingAliasTargets": len(dangling_alias),
            "clipsWithoutText": len(no_text),
            "suspiciousDurations": len(suspicious),
            "totalSizeBytes": total_size,
            "totalSizeMB": round(total_size / 1048576, 2),
            "totalDurationSec": total_dur,
            "totalDurationMin": round(total_dur / 60, 1),
            "byCategory": dict(sorted(cat_counter.items())),
            "byLanguage": dict(sorted(lang_counter.items())),
            "byCodec": dict(sorted(codec_counter.items())),
            "result": "FAIL" if hard_fail else "PASS",
        },
        "missing": missing, "empty": empty,
        "decodeFailed": [{"key": k, "error": results[k]["error"]} for k in decode_failed],
        "orphanFiles": orphans,
        "duplicateHashes": duplicate_hashes,
        "danglingTextKeys": dangling_text,
        "danglingAliasTargets": dangling_alias,
        "aliasShadowingRealClips": alias_shadowing,
        "clipsWithoutText": no_text,
        "suspiciousDurations": [
            {"key": k, "durationSec": results[k]["durationSec"]} for k in suspicious],
    }
    REPORT_JSON.write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")

    # --- review statuses (preserve human verdicts across runs)
    statuses = {}
    evidence = {}
    if REVIEW_JSON.is_file() and not args.reset_review:
        try:
            _prev_review = json.loads(REVIEW_JSON.read_text(encoding="utf-8"))
            statuses = _prev_review.get("statuses", {})
            evidence = _prev_review.get("evidence", {})
        except Exception:  # noqa: BLE001
            statuses = {}
            evidence = {}
    for k in clips:
        statuses.setdefault(k, "pending")
    # 'machine-verified' (Fariss's bypass rule «اتجاوزها لو اجتمعت
    # دقتها») requires a per-clip evidence entry (source + license/
    # human evidence + ASR/checks) for non-Quran clips; Quran clips
    # require official-reciter metadata + machineVerified evidence in
    # clip-meta (enforced by check-quran-audio.py). A machine-verified
    # status WITHOUT evidence would falsely imply a convergence that
    # was never recorded — reset it to pending, loudly.
    for k, v in list(statuses.items()):
        if v == "machine-verified" and not k.startswith("quran_") and k not in evidence:
            print(f"WARNING: machine-verified on non-Quran clip {k} without evidence — reset to pending")
            statuses[k] = "pending"
    statuses = {k: statuses[k] for k in sorted(clips)}
    evidence = {k: evidence[k] for k in sorted(evidence) if k in clips}
    REVIEW_JSON.write_text(json.dumps({
        "version": 1,
        "note": "Human listening-review status per clip. Allowed: pending | approved | "
                "needs-fix | replaced-pending-review | machine-verified (converged machine "
                "verification under Fariss's bypass rule «اتجاوزها لو اجتمعت دقتها» — plays in "
                "TRIAL lessons/builds only, labeled «تحقق آلي — اعتماد فارس النهائي عند عودته», "
                "NOT human approval; Fariss's listening acceptance remains his and his own "
                "recordings override). machine-verified requires a per-clip entry in "
                "'evidence' below (source + license/human evidence + ASR/checks). Quran "
                "machine-verified = official-reciter clips only (ayah-match + hashes + "
                "attribution in clip-meta/QURAN_AUDIO_MANIFEST); unverified Quran is blocked "
                "everywhere. 2026-12-21 audio gate fix: 27 ar_name letter-name clips "
                "machine-verified (26 razunat MIT human set + Qaida qaaf partial «تحقق آلي "
                "جزئي», ASR «فف»/«قف» disclosed); ar_name_16 (طاء) stays pending/held (old TTS "
                "clip, undocumented source). Qaida 80 harakat/madd/shadda slices (754879f) "
                "recorded machine-verified with slice evidence. Automated QA (audio-qa.py) "
                "preserves statuses+evidence and never approves; replace-clip.py sets "
                "'replaced-pending-review' (not trial-playable until convergence evidence "
                "is recorded).",
        "updatedAt": generated_at,
        "statuses": statuses,
        "evidence": evidence,
    }, ensure_ascii=False, indent=1), encoding="utf-8")

    # --- per-clip metadata
    # Human-recording overrides (no-distortion: clip-meta must not claim a
    # TTS voice for human clips). Letter-name clips ar_name_* (except held
    # ar_name_16 طاء / ar_name_21 قاف) are human recordings from
    # razunatmohammed88-cyber/arabic-alphabet-audio (MIT ©2025), integrated
    # 2026-12-20 as machine-verified trial clips; reviewStatus stays
    # 'pending' until Fariss listens.
    HUMAN_VOICE_OVERRIDES = {
        f"ar_name_{i:02d}": {
            "voice": "human-recording (repo author, Android 15 metadata)",
            "source": "razunatmohammed88-cyber/arabic-alphabet-audio (MIT ©2025)",
            "trialLabel": "تحقق آلي — اعتماد فارس النهائي عند عودته",
            "rate": None,
        }
        for i in range(1, 29) if i not in (16, 21)
    }
    # Qaaf (ar_name_21): Qaida Noorania 01024.mp3, named human reciter,
    # CC BY-SA 4.0 (director decision, Scout C dossier). ASR readings
    # «فف»/«قف» (ق→ف/خ near-confusion) -> partial machine verification.
    # Taa' (ar_name_16) stays the old TTS clip, pending Fariss's batch:
    # no candidate converges (ASR hears isolated طاء as «بو» from 3 voices).
    HUMAN_VOICE_OVERRIDES["ar_name_21"] = {
        "voice": "Mufti Mohammed Ghiyas Mohiuddin (Qaida Noorania, human reciter)",
        "source": "tahaaljabre/qaida-noorania-audio 01024.mp3 (CC BY-SA 4.0, Qamar Apps)",
        "trialLabel": "تحقق آلي جزئي — فشل تطابق ASR («فف»/«قف»)، اعتماد فارس النهائي عند عودته؛ لا يُدّعى تطابق ولا اعتماد",
        "rate": None,
    }
    HUMAN_VOICE_OVERRIDES["ar_name_16"] = {
        "source": "مقطع سابق لدمج المجموعة البشرية — مصدره غير موثّق بعد",
        "trialLabel": "محجوب بانتظار فارس: سماعه واستبداله أو اعتماده — لا يُقدَّم كصوت بشري معتمد",
    }
    # Qaida 80 converged slices (754879f): human reciter slices, never
    # the old TTS voice. Winners come from qaida-manifest.json.
    _qaida_manifest = ROOT / "src" / "audio" / "qaida-manifest.json"
    if _qaida_manifest.is_file():
        try:
            _qaida = json.loads(_qaida_manifest.read_text(encoding="utf-8"))
            for _k, _w in (_qaida.get("winners") or {}).items():
                HUMAN_VOICE_OVERRIDES[_k] = {
                    "voice": "Mufti Mohammed Ghiyas Mohiuddin (Qaida Noorania, human reciter)",
                    "source": f"tahaaljabre/qaida-noorania-audio {_w.get('source_file', '')} (CC BY-SA 4.0, Qamar Apps)",
                    "trialLabel": "تحقق آلي — اعتماد فارس النهائي عند عودته",
                    "rate": None,
                }
        except Exception:  # noqa: BLE001
            pass
    # Preserve curated clip texts that TEXT_TO_KEY does not carry
    # (Quran ayah/basmala texts live in QURAN_AUDIO_MANIFEST.json):
    # regenerating with "" would silently wipe them (2026-12-21).
    _prior_meta = {}
    _prior_path = ROOT / "src" / "audio" / "clip-meta.json"
    if _prior_path.is_file():
        try:
            _prior_meta = {e.get("key"): e for e in json.loads(_prior_path.read_text(encoding="utf-8")).get("clips", [])}
        except Exception:  # noqa: BLE001
            _prior_meta = {}
    meta_clips = []
    for k in sorted(clips):
        lang, texts = text_index.get(k, ("ar", []))
        if not texts and _prior_meta.get(k, {}).get("text"):
            texts = _prior_meta[k].get("allTexts") or [_prior_meta[k]["text"]]
        cat, sub = category_of(k)
        r = results[k]
        entry = {
            "key": k, "file": clips[k], "language": lang,
            "text": texts[0] if texts else "",
            "allTexts": texts,
            "expectedPronunciation": expected_pronunciation(k, texts),
            "rate": "-10%" if lang == "ar" else "-5%",
            "voice": "ar-EG-SalmaNeural" if lang == "ar" else "en-US-AriaNeural",
            "category": cat, "subcategory": sub,
            "reviewStatus": statuses[k],
            "durationSec": r["durationSec"], "sizeBytes": r["sizeBytes"],
            "sha256": r["sha256"],
        }
        if k in HUMAN_VOICE_OVERRIDES:
            entry.update(HUMAN_VOICE_OVERRIDES[k])
        # Machine-verified evidence note (bypass rule): mirror the
        # review-status evidence into clip-meta so the convergence is
        # visible wherever clip metadata surfaces. Never an approval.
        if statuses.get(k) == "machine-verified" and not k.startswith("quran_"):
            _ev = evidence.get(k) or {}
            _asr = _ev.get("asr") or {}
            _checks = _ev.get("checks") or {}
            _heard = _asr.get("heard") or _checks.get("asr_heard") or ""
            entry["machineVerified"] = (
                f"{_ev.get('label', 'تحقق آلي — اعتماد فارس النهائي عند عودته')} "
                f"(المصدر: {_ev.get('source', '')}؛ ASR: «{_heard}»؛ "
                f"الأدلة الكاملة في review-status.json evidence[{k}]؛ السماع البشري لفارس)"
            )
        # Quran reciter metadata (reciter/source/terms/machineVerified)
        # is authored by the verification pipeline, not derivable here —
        # carry it forward from the previous clip-meta so regeneration
        # can never strip attribution from a recitation clip.
        if k.startswith("quran_"):
            prev = PREV_META_BY_KEY.get(k, {})
            for field in ("reciter", "sourceUrl", "terms", "machineVerified",
                          "voice", "expectedPronunciation", "category", "subcategory", "rate"):
                if prev.get(field):
                    entry[field] = prev[field]
        meta_clips.append(entry)
    META_JSON.write_text(json.dumps({
        "version": 1, "generatedAt": generated_at,
        "note": "Generated by scripts/audio-qa.py from src/audio/clips.ts. "
                "reviewStatus mirrors src/audio/review-status.json; 'pending' means "
                "no human has listened yet.",
        "clips": meta_clips,
    }, ensure_ascii=False, indent=1), encoding="utf-8")

    groups = core_review_groups(clips, text_index)
    core_unique = write_review_md(groups, text_index, statuses, generated_at)

    # --- printed summary
    s = report["summary"]
    print("=== Heroes Academy audio QA ===")
    print(f"method: {method}")
    print(f"clips referenced: {s['clipsReferenced']} | files on disk: {s['filesOnDisk']} "
          f"| decoded OK: {s['decodedOk']}")
    print(f"missing: {s['missing']} | empty: {s['empty']} | decode failed: {s['decodeFailed']} "
          f"| orphans: {s['orphanFiles']}")
    print(f"duplicate-hash groups: {s['duplicateHashGroups']} "
          f"(different texts: {s['duplicateHashDifferentTexts']})")
    print(f"dangling text keys: {s['danglingTextKeys']} | dangling alias targets: "
          f"{s['danglingAliasTargets']} | clips without text: {s['clipsWithoutText']}")
    print(f"total size: {s['totalSizeMB']} MB | total duration: {s['totalDurationMin']} min "
          f"| suspicious durations: {s['suspiciousDurations']}")
    print(f"by language: {s['byLanguage']} | by codec: {s['byCodec']}")
    print(f"core human-review checklist: {core_unique} unique clips in {len(groups)} groups "
          f"(all pending — no human review done)")
    for d in dupes_diff_text[:10]:
        print(f"  DUPE-DIFF-TEXT {d['keys']} texts={d['distinctPrimaryTexts']}")
    for k in missing[:10]:
        print(f"  MISSING {k}")
    for k in decode_failed[:10]:
        print(f"  DECODE-FAIL {k}: {results[k]['error']}")
    print(f"report: {REPORT_JSON.relative_to(ROOT)} | meta: {META_JSON.relative_to(ROOT)} "
          f"| review: {REVIEW_MD.name}")
    print(f"RESULT: {s['result']}")
    return 1 if hard_fail else 0


if __name__ == "__main__":
    sys.exit(main())
