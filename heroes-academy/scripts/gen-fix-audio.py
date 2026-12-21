#!/usr/bin/env python3
"""
Fix-round audio generation (2026-12-21, Fariss: «الصوت في حاجات ما فيها»).

Generates, with the SAME legacy voices as the existing library
(ar-EG-SalmaNeural -10%, en-US-AriaNeural -5%, opus 12k mono):
  1. Number clips num_0..num_999 (spelled Arabic number words).
  2. Math prompt fragment clips frag_* (template text between numbers),
     so ANY generated math prompt can be spoken compositionally:
     fragments + number clips in sequence (see speakMathText).
  3. Full-prompt clips for small bounded templates (after/before/
     between/make-ten/count/unit-fractions) for natural reading.
  4. Non-math gaps from AUDIO-MATRIX: hero lines, letter standalone
     words, English dialogues/decode, poem vocab, home header.

Every new clip is registered status 'pending' (legacy TTS voice,
pronunciation unverified — Fariss's listening gate unchanged).
Quran guard applies: no Quran text is ever synthesized here.

Run: ~/workspace/tools/tts-venv/bin/python scripts/gen-fix-audio.py
"""
import asyncio
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets" / "audio"
CLIPS_TS = ROOT / "src" / "audio" / "clips.ts"
REVIEW = ROOT / "src" / "audio" / "review-status.json"
CACHE = Path.home() / "workspace" / "tools" / "heroes-audio-cache"
CACHE.mkdir(parents=True, exist_ok=True)
ASSETS.mkdir(parents=True, exist_ok=True)

AR_VOICE = "ar-EG-SalmaNeural"
EN_VOICE = "en-US-AriaNeural"
AR_RATE = "-10%"
EN_RATE = "-5%"

sys.path.insert(0, str(ROOT / "scripts"))
from quran_guard import quran_guard_refuse  # noqa: E402
import importlib.util as _ilu  # noqa: E402

_spec = _ilu.spec_from_file_location("generate_audio", ROOT / "scripts" / "generate-audio.py")
_ga = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(_ga)
PROXY = _ga.prepare_network()


def normalize(text: str) -> str:
    t = re.sub(r"\s+", " ", text.strip())
    t = re.sub(r"(\d)\s*-\s*(\d)", r"\1 − \2", t)
    t = re.sub(r"[.!؟?]+$", "", t).strip()
    return t


def h8(s: str) -> str:
    return hashlib.sha1(s.encode("utf-8")).hexdigest()[:8]


# ---------------------------------------------------------------- numbers
UNITS = ["صفر", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة"]
TEENS = ["عشرة", "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر",
         "ستة عشر", "سبعة عشر", "ثمانية عشر", "تسعة عشر"]
TENS = {2: "عشرون", 3: "ثلاثون", 4: "أربعون", 5: "خمسون", 6: "ستون", 7: "سبعون", 8: "ثمانون", 9: "تسعون"}
HUNDREDS = {1: "مئة", 2: "مئتان", 3: "ثلاثمئة", 4: "أربعمئة", 5: "خمسمئة", 6: "ستمئة", 7: "سبعمئة", 8: "ثمانمئة", 9: "تسعمئة"}


def num_words(n: int) -> str:
    if n < 10:
        return UNITS[n]
    if n < 20:
        return TEENS[n - 10]
    if n < 100:
        t, u = divmod(n, 10)
        return TENS[t] if u == 0 else f"{UNITS[u]} و{TENS[t]}"
    h, r = divmod(n, 100)
    return HUNDREDS[h] if r == 0 else f"{HUNDREDS[h]} و{num_words(r)}"


# ---------------------------------------------------------------- templates
EXTRA_TEMPLATES = [
    "ما العدد الذي يأتي بعد ${a} مباشرة؟",
    "ما العدد الذي يأتي قبل ${a} مباشرة؟",
    "الساعة الآن ${hour} ونصف. ما رقم الساعة؟",
    "عقرب الساعات على ${hour} وعقرب الدقائق على 12. ما الساعة؟",
    "كم زاوية (ركنًا) في المثلث؟", "كم ضلعًا في المثلث؟",
    "كم زاوية (ركنًا) في المربع؟", "كم ضلعًا في المربع؟",
    "كم زاوية (ركنًا) في المستطيل؟", "كم ضلعًا في المستطيل؟",
    "كم زاوية (ركنًا) في المخمس؟", "كم ضلعًا في المخمس؟",
    "كم زاوية (ركنًا) في المسدس؟", "كم ضلعًا في المسدس؟",
    "عند سامي ${a} كرة. اشترى ${b} كرات جديدة، ثم أعطى صديقه ${c} كرات. كم كرة بقيت معه؟",
    "في الصندوق ${a} قلمًا. أخذت نورة ${c} أقلام. كم قلمًا بقي في الصندوق؟ (ابدأ بالمجموع الكلي)",
    "وزّع ${total} تفاحة بالتساوي على ${groups} أطفال. كم تفاحة لكل طفل؟",
    "عندنا ${groups} مجموعات، في كل مجموعة ${each} نجوم. كم نجمة في الكل؟",
    "انظر إلى الصورة: ${a} تفاحات ثم ${b} تفاحات أخرى. اكتب المجموع.",
    "انظر إلى الصورة: ${x} تفاحة، أكلنا ${y}. اكتب الباقي.",
    "جمعت ليلى ${a} صدفة ثم وجدت ${b} صدفات أخرى. كم صدفة معها؟",
    "كان مع عمر ${a} كرة، أعطى ${b} منها لصديقه. كم بقي معه؟",
    "في كل صف ${b} طلاب، وعندنا ${a} صفوف. كم طالبًا في الكل؟",
    "نقسم ${a} حلوى بالتساوي على ${b} أطفال. كم حلوى لكل طفل؟",
    "ما نصف العدد ${a}؟", "ما ربع العدد ${a}؟",
    "في الكسر ${a}/${b}، ما البسط؟", "في الكسر ${a}/${b}، ما المقام؟",
    "ما رقم الآحاد في العدد ${a}؟", "ما رقم المئات في العدد ${a}؟",
    "ما قيمة الرقم في خانة الآحاد في العدد ${n}؟",
    "ما قيمة الرقم في خانة العشرات في العدد ${n}؟",
    "ما قيمة الرقم في خانة المئات في العدد ${n}؟",
    "أيهما أصغر: ${a} أم ${b}؟",
]

OPERATORS = {"+": "زائد", "−": "ناقص", "-": "ناقص", "×": "في", "=": "يساوي", "؟": "كم", "/": "على"}
SEG_SPLIT = re.compile(r"(\d+|[+\-−×=؟/])")


def fragments_of(template: str) -> list[str]:
    t = re.sub(r"\$\{[^}]+\}", "0", template)
    frags = []
    for seg in SEG_SPLIT.split(t):
        if not seg or seg.isdigit() or seg in OPERATORS:
            continue
        f = seg.strip().strip("؟.:،").strip()
        if f:
            frags.append(f)
    return frags


def collect_templates() -> list[str]:
    tmpls = list(EXTRA_TEMPLATES)
    for fname in ("mathGen.ts", "mathDeep.ts"):
        s = (ROOT / "src" / "engine" / fname).read_text(encoding="utf-8")
        tmpls += re.findall(r"(?:prompt|promptAr):\s*`([^`]+)`", s)
        tmpls += re.findall(r"(?:prompt|promptAr):\s*'([^']+)'", s)
    out = []
    for t in tmpls:
        # expand simple ternaries with literal alternatives
        m = re.search(r"\$\{[^}]*\?\s*'([^']+)'\s*:\s*'([^']+)'[^}]*\}", t)
        if m:
            out.append(t[: m.start()] + m.group(1) + t[m.end():])
            out.append(t[: m.start()] + m.group(2) + t[m.end():])
        else:
            out.append(t)
    return sorted(set(out))


# ---------------------------------------------------------------- clip plan
def build_plan(existing_t2k: dict) -> list[dict]:
    plan: list[dict] = []

    def add(key, lang, text, synth=None, t2k_text=None):
        quran_guard_refuse(key=key, text=synth or text)
        plan.append({"key": key, "lang": lang, "text": text,
                     "synth": synth or text, "t2k": t2k_text if t2k_text is not None else text})

    # 1) numbers 0..999
    for n in range(1000):
        add(f"num_{n}", "ar", str(n), synth=num_words(n), t2k_text=None)

    # 2) fragments + operators
    frags: set[str] = set()
    for t in collect_templates():
        frags.update(fragments_of(t))
    for f in sorted(frags):
        if normalize(f) in existing_t2k["ar"]:
            continue
        add(f"frag_{h8(f)}", "ar", f)
    for op, word in OPERATORS.items():
        add(f"frag_op_{h8(op)}", "ar", op, synth=word, t2k_text=op)

    # 3) bounded full prompts
    full: list[str] = []
    for a in range(0, 20):
        full.append(f"ما العدد الذي يأتي بعد {a} مباشرة؟")
    for a in range(1, 21):
        full.append(f"ما العدد الذي يأتي قبل {a} مباشرة؟")
    for a in range(0, 19):
        full.append(f"ما العدد الذي يأتي بين {a} و {a + 2}؟")
    for a in range(5, 10):
        full.append(f"كم نحتاج لنكمل العشرة؟ {a} + ؟ = 10")
    full.append("كم عدد الأشياء في الصورة؟ عدّ ببطء واحدًا واحدًا.")
    full.append("كم عدد النجوم في الصورة؟")
    frac_names = {2: "نصف", 3: "ثلث", 4: "ربع", 5: "خمس", 6: "سدس", 7: "سبع", 8: "ثمن", 9: "تسع"}
    for b in range(2, 10):
        for d in range(2, 10):
            if b != d:
                full.append(f"أيهما أكبر: 1/{b} أم 1/{d}؟ اختر مقام الكسر الأكبر.")
                full.append(f"أيهما أكبر: 1/{b} أم 1/{d}؟ (اكتب المقام الأصغر)")
    for text in full:
        if normalize(text) in existing_t2k["ar"]:
            continue
        synth = text
        synth = re.sub(r"1/(\d)", lambda m: frac_names[int(m.group(1))], synth)
        add(f"math_{h8(text)}", "ar", text, synth=synth)

    # 4) non-math gaps (AUDIO-MATRIX still-silent, minus poem verses/fluency)
    still = json.loads(Path("/tmp/still-silent.json").read_text(encoding="utf-8"))
    skip_screens = ("arabic/fluency",)
    verse_texts = {
        "في مسائي في صباحي في غدوي ورواحي", "يا ابنة اليوم ويا أم الغد",
        "رعد وبرق قد ظهر والريح تعبث بالشجر",
        "عاد الربيع إلى الدنيا بموكبه فازينت واكتست بالسندس الشجر",
        "أحببت نورك يا قمر فوق الربى تحت الشجر",
        "أنت حر فامش حرا تحت خفق العلم", "تعيش بلادي ويحيا الوطن",
        "تتبّع الحرف بإصبعك بهدوء",  # fixed in code per-letter
    }
    for row in still:
        if row["screen"].startswith(skip_screens) or row["text"] in verse_texts:
            continue
        lang = row["lang"]
        if normalize(row["text"]) in existing_t2k[lang]:
            continue
        add(f"fix_{lang}_{h8(row['text'])}", lang, row["text"])

    add("fix_ar_home_header", "ar", "مرحبًا يا بطل! تابع خطوتك التالية")
    return plan


# ---------------------------------------------------------------- synthesis
async def synth_one(sem: asyncio.Semaphore, clip: dict) -> tuple[str, bool, str]:
    import edge_tts

    key = clip["key"]
    out = ASSETS / f"{key}.ogg"
    if out.exists() and out.stat().st_size > 0:
        return key, True, "exists"
    mp3 = CACHE / f"{key}.mp3"
    async with sem:
        try:
            if not mp3.exists():
                voice = AR_VOICE if clip["lang"] == "ar" else EN_VOICE
                rate = AR_RATE if clip["lang"] == "ar" else EN_RATE
                await edge_tts.Communicate(clip["synth"], voice, rate=rate, proxy=PROXY).save(str(mp3))
            subprocess.run(
                ["ffmpeg", "-y", "-v", "error", "-i", str(mp3), "-c:a", "libopus",
                 "-b:a", "12k", "-ac", "1", "-ar", "16000", str(out)],
                check=True,
            )
            return key, True, "ok"
        except Exception as e:  # noqa: BLE001
            return key, False, str(e)[:120]


def register(plan: list[dict], ok_keys: set[str]) -> None:
    src = CLIPS_TS.read_text(encoding="utf-8")
    m = re.search(r"export const TEXT_TO_KEY[^=]*= (\{.*?\});\n", src, re.S)
    t2k = json.loads(m.group(1))
    existing_keys = set(re.findall(r'^\s*"([^"]+)": require\(', src, re.M))

    new_entries = []
    for clip in plan:
        if clip["key"] not in ok_keys or clip["key"] in existing_keys:
            continue
        new_entries.append(f'  "{clip["key"]}": require(\'../../assets/audio/{clip["key"]}.ogg\'),')
        if clip["t2k"] is not None:
            t2k[clip["lang"]][normalize(clip["t2k"])] = clip["key"]
    # Rewrite TEXT_TO_KEY first (offsets from m), then insert CLIPS entries.
    src = src[: m.start(1)] + json.dumps(t2k, ensure_ascii=False) + src[m.end(1):]
    if new_entries:
        src = src.replace("\n};\nexport const KEY_ALIAS", "\n" + "\n".join(new_entries) + "\n};\nexport const KEY_ALIAS", 1)
    count = len(existing_keys) + len(new_entries)
    src = re.sub(r"export const CLIP_COUNT = \d+;", f"export const CLIP_COUNT = {count};", src)
    CLIPS_TS.write_text(src, encoding="utf-8")

    review = json.loads(REVIEW.read_text(encoding="utf-8"))
    statuses = review.setdefault("statuses", {})
    for clip in plan:
        if clip["key"] in ok_keys and clip["key"] not in statuses:
            statuses[clip["key"]] = "pending"
    review["updatedAt"] = "2026-12-21"
    REVIEW.write_text(json.dumps(review, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"registered {len(new_entries)} new clips; CLIP_COUNT={count}")


async def main() -> int:
    src = CLIPS_TS.read_text(encoding="utf-8")
    m = re.search(r"export const TEXT_TO_KEY[^=]*= (\{.*?\});\n", src, re.S)
    t2k = json.loads(m.group(1))
    plan = build_plan(t2k)
    print(f"plan: {len(plan)} clips")
    sem = asyncio.Semaphore(10)
    results = await asyncio.gather(*(synth_one(sem, c) for c in plan))
    ok = {k for k, good, _ in results if good}
    bad = [(k, why) for k, good, why in results if not good]
    print(f"synth ok={len(ok)} failed={len(bad)}")
    for k, why in bad[:10]:
        print("FAIL", k, why)
    register(plan, ok)
    subprocess.run([sys.executable, str(ROOT / "scripts" / "build-clips-keys.py")], check=True)
    return 0 if not bad else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
